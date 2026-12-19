// Panel de indicadores: actividad comercial, conversiones, previsión del mes y rendimiento de WhatsApp.
import { getDb } from './db.js';
import { getAjustes } from './ajustes.js';
import { DIA, fechaLocal, sumarDias, diaSemana, laborablesEntre, inicioDia } from './time.js';
import { contarElegibles } from './engine/cola.js';

/** Intervalo de Wilson (90 %) para una proporción: más honesto que el % a secas con pocos datos. */
export function wilson(exitos, n, z = 1.645) {
  if (!n) return { p: null, lo: null, hi: null, n: 0, exitos };
  const p = exitos / n;
  const den = 1 + (z * z) / n;
  const centro = (p + (z * z) / (2 * n)) / den;
  const margen = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return { p, lo: Math.max(0, centro - margen), hi: Math.min(1, centro + margen), n, exitos };
}

/** P(X >= k) con X ~ Poisson(lambda) */
export function poissonAlMenos(k, lambda) {
  if (k <= 0) return 1;
  if (lambda <= 0) return 0;
  let term = Math.exp(-lambda);
  let acum = term;
  for (let i = 1; i < k; i++) {
    term *= lambda / i;
    acum += term;
  }
  return Math.max(0, Math.min(1, 1 - acum));
}

/** Cuantil q de una Poisson(lambda) */
export function poissonCuantil(q, lambda) {
  if (lambda <= 0) return 0;
  let k = 0;
  let term = Math.exp(-lambda);
  let acum = term;
  while (acum < q && k < 10000) {
    k++;
    term *= lambda / k;
    acum += term;
  }
  return k;
}

function contarActividades(desde, hasta) {
  const filas = getDb()
    .prepare(
      `SELECT tipo, COUNT(*) AS n, COALESCE(SUM(importe), 0) AS importe
       FROM actividades WHERE fecha >= ? AND fecha <= ? GROUP BY tipo`,
    )
    .all(desde, hasta);
  const r = { visita: 0, factura: 0, contrato: 0, importe: 0, directos: 0, diferidos: 0 };
  for (const f of filas) {
    r[f.tipo] = f.n;
    if (f.tipo === 'contrato') r.importe = f.importe;
  }
  // Lo que se apunta en "Mi ley" (contadores del día) cuenta igual que los registros sueltos
  const c = getDb()
    .prepare('SELECT COALESCE(SUM(v),0) AS v, COALESCE(SUM(f),0) AS f, COALESCE(SUM(d),0) AS d, COALESCE(SUM(df),0) AS df FROM dias WHERE fecha >= ? AND fecha <= ?')
    .get(desde, hasta);
  r.visita += c.v;
  r.factura += c.f;
  r.directos = c.d;
  r.diferidos = c.df;
  r.contrato += c.d + c.df;
  return r;
}

/** Mes comercial: con inicio el día 27, "enero" va del 27 de diciembre al 26 de enero. Con 1, el mes natural. */
export function mesComercial(fecha, diaInicio = 1) {
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const di = Math.min(Math.max(Number(diaInicio) || 1, 1), 28);
  let [y, m, d] = fecha.split('-').map(Number);
  if (di > 1 && d >= di) { m++; if (m > 12) { m = 1; y++; } }
  const p2 = (n) => String(n).padStart(2, '0');
  const primero = `${y}-${p2(m)}-01`;
  const sig = m === 12 ? `${y + 1}-01-01` : `${y}-${p2(m + 1)}-01`;
  const [ya, ma] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const inicio = di > 1 ? `${ya}-${p2(ma)}-${p2(di)}` : primero;
  const fin = di > 1 ? `${y}-${p2(m)}-${p2(di - 1)}` : sumarDias(sig, -1);
  return { inicio, fin, nombre: `${MESES[m - 1]} ${y}` };
}

const lunesDe = (fecha) => sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));

export function calcularPanel(now = Date.now()) {
  const db = getDb();
  const aj = getAjustes();
  const hoy = fechaLocal(now);
  const { inicio: inicioMes, fin: finMes, nombre: nombreMes } = mesComercial(hoy, aj.dia_inicio_mes);
  const lunes = lunesDe(hoy);
  const hace30 = sumarDias(hoy, -29);
  const hace90 = sumarDias(hoy, -89);

  const actHoy = contarActividades(hoy, hoy);
  const actSemana = contarActividades(lunes, hoy);
  const actMes = contarActividades(inicioMes, hoy);
  const act90 = contarActividades(hace90, hoy);

  // Conversiones (últimos 90 días para tener muestra suficiente)
  const conversion = {
    visita_factura: wilson(Math.min(act90.factura, act90.visita), act90.visita),
    factura_contrato: wilson(Math.min(act90.contrato, act90.factura), act90.factura),
    visita_contrato: wilson(Math.min(act90.contrato, act90.visita), act90.visita),
  };

  // Previsión de contratos a fin de mes (ritmo = contratos/día laborable de los últimos 30 días)
  const lab30 = Math.max(laborablesEntre(hace30, hoy, aj), 1);
  const contratos30 = contarActividades(hace30, hoy).contrato;
  const ritmo = contratos30 / lab30;
  const manana = sumarDias(hoy, 1);
  const restantes = manana <= finMes ? laborablesEntre(manana, finMes, aj) : 0;
  const lambda = ritmo * restantes;
  const objetivo = aj.objetivo_contratos_mes;
  const faltanContratos = Math.max(objetivo - actMes.contrato, 0);
  const comisionMedia = actMes.contrato ? actMes.importe / actMes.contrato : aj.comision_media;
  const pVisitaContrato = conversion.visita_contrato.p;
  const prevision = {
    ritmoDiario: ritmo,
    diasLaborablesRestantes: restantes,
    diasLaborablesMes: laborablesEntre(inicioMes, finMes, aj),
    esperados: actMes.contrato + lambda,
    rango: [actMes.contrato + poissonCuantil(0.1, lambda), actMes.contrato + poissonCuantil(0.9, lambda)],
    probObjetivo: objetivo ? poissonAlMenos(faltanContratos, lambda) : null,
    faltanContratos,
    contratosDiaNecesarios: restantes ? faltanContratos / restantes : null,
    visitasNecesarias: pVisitaContrato ? Math.ceil(faltanContratos / pVisitaContrato) : null,
    comisionEsperada: comisionMedia ? (actMes.contrato + lambda) * comisionMedia : null,
  };

  // WhatsApp: reactivación (últimos 30 días) y respuesta en los 7 días siguientes
  const desde30 = inicioDia(hace30);
  const react = db
    .prepare(
      `SELECT COUNT(*) AS enviados,
         SUM(CASE WHEN EXISTS (
           SELECT 1 FROM mensajes m WHERE m.contacto_id = t.contacto_id AND m.direccion = 'entrante'
             AND m.creado_en > t.hecho_en AND m.creado_en <= t.hecho_en + ?) THEN 1 ELSE 0 END) AS respondidos
       FROM tareas t WHERE t.tipo = 'reactivacion' AND t.estado = 'enviado' AND t.hecho_en >= ?`,
    )
    .get(7 * DIA, desde30);

  // Seguimiento: en qué paso responde la gente (últimos 90 días)
  const desde90 = inicioDia(hace90);
  const pasos = db
    .prepare(
      `SELECT t.paso, COUNT(*) AS enviados,
         SUM(CASE WHEN EXISTS (
           SELECT 1 FROM mensajes m WHERE m.contacto_id = t.contacto_id AND m.direccion = 'entrante'
             AND m.creado_en > t.hecho_en
             AND m.creado_en <= COALESCE((SELECT MIN(t2.hecho_en) FROM tareas t2 WHERE t2.contacto_id = t.contacto_id
                    AND t2.tipo = 'seguimiento' AND t2.estado = 'enviado' AND t2.hecho_en > t.hecho_en), t.hecho_en + ?)
         ) THEN 1 ELSE 0 END) AS respondidos
       FROM tareas t WHERE t.tipo = 'seguimiento' AND t.estado = 'enviado' AND t.hecho_en >= ?
       GROUP BY t.paso ORDER BY t.paso`,
    )
    .all(7 * DIA, desde90);

  // Racha de días laborables cumpliendo el objetivo de mensajes
  const porDia = Object.fromEntries(
    db
      .prepare("SELECT fecha, COUNT(*) AS n FROM tareas WHERE tipo = 'reactivacion' AND estado = 'enviado' AND fecha >= ? GROUP BY fecha")
      .all(sumarDias(hoy, -120))
      .map((f) => [f.fecha, f.n]),
  );
  let racha = 0;
  for (let f = sumarDias(hoy, -1), i = 0; i < 120; i++, f = sumarDias(f, -1)) {
    if (!aj.dias_laborables.includes(diaSemana(f))) continue;
    if ((porDia[f] || 0) >= aj.objetivo_diario) racha++;
    else break;
  }
  if ((porDia[hoy] || 0) >= aj.objetivo_diario) racha++;

  // Serie de las últimas 8 semanas
  const serieSemanal = [];
  for (let i = 7; i >= 0; i--) {
    const ini = sumarDias(lunes, -7 * i);
    const fin = sumarDias(ini, 6);
    const a = contarActividades(ini, fin);
    const mensajes = db
      .prepare("SELECT COUNT(*) AS n FROM tareas WHERE estado = 'enviado' AND fecha >= ? AND fecha <= ?")
      .get(ini, fin).n;
    serieSemanal.push({ inicio: ini, visitas: a.visita, facturas: a.factura, contratos: a.contrato, mensajes });
  }

  const base = Object.fromEntries(
    db.prepare('SELECT lista, COUNT(*) AS n FROM contactos GROUP BY lista').all().map((f) => [f.lista, f.n]),
  );

  return {
    hoy,
    mes: { inicio: inicioMes, fin: finMes, nombre: nombreMes },
    objetivos: {
      contratos_mes: aj.objetivo_contratos_mes,
      visitas_semana: aj.objetivo_visitas_semana,
      mensajes_dia: aj.objetivo_diario,
    },
    actividad: { hoy: actHoy, semana: actSemana, mes: actMes },
    conversion,
    prevision,
    whatsapp: {
      reactivacion: { enviados: react.enviados || 0, respondidos: react.respondidos || 0, tasa: wilson(react.respondidos || 0, react.enviados || 0) },
      seguimientoPorPaso: pasos.map((p) => ({ ...p, tasa: p.enviados ? p.respondidos / p.enviados : null })),
      racha,
    },
    serieSemanal,
    base: {
      seguimiento: base.seguimiento || 0,
      posible: base.posible || 0,
      cliente: base.cliente || 0,
      baja: base.baja || 0,
      elegibles: contarElegibles(now),
    },
  };
}

export function registrarActividad({ tipo, fecha, contacto_id = null, importe = null, notas = '' }, now = Date.now()) {
  if (!['visita', 'factura', 'contrato'].includes(tipo)) throw new Error('Tipo de actividad no válido');
  const f = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : fechaLocal(now);
  const imp = importe === null || importe === '' || importe === undefined ? null : Number(importe);
  if (imp !== null && !Number.isFinite(imp)) throw new Error('Importe no válido');
  const r = getDb()
    .prepare('INSERT INTO actividades (tipo, fecha, contacto_id, importe, notas, creado_en) VALUES (?, ?, ?, ?, ?, ?)')
    .run(tipo, f, contacto_id ? Number(contacto_id) : null, imp, String(notas || '').slice(0, 500), now);
  return getDb().prepare('SELECT * FROM actividades WHERE id = ?').get(r.lastInsertRowid);
}

export function ultimasActividades(limite = 30) {
  return getDb()
    .prepare(
      `SELECT a.*, c.nombre AS contacto_nombre FROM actividades a
       LEFT JOIN contactos c ON c.id = a.contacto_id
       ORDER BY a.fecha DESC, a.id DESC LIMIT ?`,
    )
    .all(Math.min(Number(limite) || 30, 200));
}
