// Cola diaria de reactivación: los contactos de la base ("posible cliente") que llevan
// X meses (por defecto 3) sin hablar con él. Cada día se preparan N (objetivo diario),
// del que más tiempo lleva sin contacto al que menos. Al enviarle el mensaje sale de la cola
// y su reloj vuelve a cero. Las tareas no hechas caducan al día siguiente (y vuelven a entrar).
import { getDb, tx } from '../db.js';
import { getAjustes } from '../ajustes.js';
import { DIA, fechaLocal, esLaborable } from '../time.js';
import { plantillasDe } from '../plantillas.js';
import { crearTarea } from './seguimiento.js';

const MES = 30.4375 * DIA;

function listasReactivables(aj) {
  return aj.reactivar_clientes ? ['posible', 'cliente'] : ['posible'];
}

export function limiteSinContacto(now, aj = getAjustes()) {
  return now - aj.meses_sin_contacto * MES;
}

/** Cuántos contactos de la base cumplen ahora mismo la condición de "+X meses sin hablar". */
export function contarElegibles(now = Date.now()) {
  const aj = getAjustes();
  const listas = listasReactivables(aj);
  return getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM contactos c
       WHERE lista IN (${listas.map(() => '?').join(',')})
         AND (ultimo_contacto IS NULL OR ultimo_contacto <= ?)
         AND NOT EXISTS (SELECT 1 FROM tareas t WHERE t.contacto_id = c.id AND t.estado = 'pendiente')`,
    )
    .get(...listas, limiteSinContacto(now, aj)).n;
}

/** Añade tareas de reactivación para hoy hasta llegar a `total`. Devuelve cuántas se han añadido. */
export function rellenarCola(total, now = Date.now()) {
  return tx(() => {
    const db = getDb();
    const aj = getAjustes();
    const hoy = fechaLocal(now);
    const ya = db
      .prepare("SELECT COUNT(*) AS n FROM tareas WHERE tipo = 'reactivacion' AND fecha = ? AND estado != 'caducado' AND estado != 'cancelado'")
      .get(hoy).n;
    const faltan = total - ya;
    if (faltan <= 0) return 0;
    const variantes = plantillasDe('reactivacion');
    if (!variantes.length) return 0;
    const listas = listasReactivables(aj);
    const candidatos = db
      .prepare(
        `SELECT * FROM contactos c
         WHERE lista IN (${listas.map(() => '?').join(',')})
           AND (ultimo_contacto IS NULL OR ultimo_contacto <= ?)
           AND NOT EXISTS (SELECT 1 FROM tareas t WHERE t.contacto_id = c.id AND t.estado = 'pendiente')
           AND NOT EXISTS (SELECT 1 FROM tareas t WHERE t.contacto_id = c.id AND t.tipo = 'reactivacion' AND t.fecha = ?)
         ORDER BY COALESCE(ultimo_contacto, 0) ASC, creado_en ASC, id ASC
         LIMIT ?`,
      )
      .all(...listas, limiteSinContacto(now, aj), hoy, faltan);
    for (const c of candidatos) {
      const plantilla = variantes[Math.floor(Math.random() * variantes.length)];
      crearTarea({ contacto: c, tipo: 'reactivacion', plantilla, now });
    }
    return candidatos.length;
  });
}

/**
 * Se llama a menudo: caduca lo de días anteriores y mantiene la cola del día completa hasta el objetivo
 * (si importa contactos a media mañana o alguien responde antes de escribirle, se rellena sola).
 * Lo enviado o saltado hoy cuenta, así que nunca se pasa del objetivo.
 */
export function asegurarColaDelDia(now = Date.now()) {
  const db = getDb();
  const aj = getAjustes();
  const hoy = fechaLocal(now);
  db.prepare("UPDATE tareas SET estado = 'caducado' WHERE tipo = 'reactivacion' AND estado = 'pendiente' AND fecha < ?").run(hoy);
  if (!esLaborable(hoy, aj)) return 0;
  return rellenarCola(aj.objetivo_diario, now);
}

/** Progreso del objetivo del día. */
export function progresoHoy(now = Date.now()) {
  const db = getDb();
  const aj = getAjustes();
  const hoy = fechaLocal(now);
  const f = db
    .prepare(
      `SELECT
         SUM(CASE WHEN estado = 'enviado' THEN 1 ELSE 0 END) AS hechos,
         SUM(CASE WHEN estado = 'pendiente' THEN 1 ELSE 0 END) AS pendientes,
         SUM(CASE WHEN estado = 'saltado' THEN 1 ELSE 0 END) AS saltados
       FROM tareas WHERE tipo = 'reactivacion' AND fecha = ?`,
    )
    .get(hoy);
  const hechos = f.hechos || 0;
  return {
    fecha: hoy,
    objetivo: aj.objetivo_diario,
    hechos,
    pendientes: f.pendientes || 0,
    saltados: f.saltados || 0,
    faltan: Math.max(aj.objetivo_diario - hechos, 0),
    laborable: esLaborable(hoy, aj),
  };
}
