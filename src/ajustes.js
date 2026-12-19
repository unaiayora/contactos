import { getDb } from './db.js';
import { TARIFAS_EJEMPLO, IMPUESTOS_POR_DEFECTO, limpiarTarifas } from '../public/factura.js';

/** Valores por defecto. Todo se puede cambiar desde la pantalla de Ajustes. */
export const AJUSTES_POR_DEFECTO = {
  mi_nombre: 'Diego',
  // Reactivación de la base ("posible cliente")
  objetivo_diario: 30,
  meses_sin_contacto: 3,
  reactivar_clientes: false,
  // Horario en el que se puede escribir (también define los días laborables del panel)
  dias_laborables: [1, 2, 3, 4, 5], // 0=domingo … 6=sábado
  hora_inicio: 10,
  hora_fin: 20,
  // Seguimiento
  dias_entre_seguimientos: 1,
  espera_final_dias: 1,
  horas_fin_conversacion: 12,
  // Envío automático por la API oficial (solo si la API está conectada)
  envio_auto_seguimiento: true,
  envio_auto_reactivacion: false,
  limite_api_24h: 200,
  pausa_min_seg: 45,
  pausa_max_seg: 150,
  // Panel
  objetivo_contratos_mes: 20,
  objetivo_visitas_semana: 25,
  dia_inicio_mes: 27, // mes comercial: del 27 al 26 (1 = mes natural)
  // Análisis de facturas
  tarifas: TARIFAS_EJEMPLO,
  iva: IMPUESTOS_POR_DEFECTO.iva,
  impuesto_electrico: IMPUESTOS_POR_DEFECTO.impuesto_electrico,
  alquiler_contador_dia: IMPUESTOS_POR_DEFECTO.alquiler_contador_dia,
  comision_media: 0,
  // Avisos
  aviso_resumen_manana: true,
  aviso_recordatorio_tarde: true,
  hora_recordatorio: 18,
  aviso_mensajes_otros: true,
};

const TIPOS = {
  mi_nombre: 'texto',
  objetivo_diario: [1, 250],
  meses_sin_contacto: [1, 24],
  reactivar_clientes: 'bool',
  dias_laborables: 'dias',
  hora_inicio: [0, 23],
  hora_fin: [1, 24],
  dias_entre_seguimientos: [1, 14],
  espera_final_dias: [0, 30],
  horas_fin_conversacion: [1, 168],
  envio_auto_seguimiento: 'bool',
  envio_auto_reactivacion: 'bool',
  limite_api_24h: [1, 100000],
  pausa_min_seg: [5, 3600],
  pausa_max_seg: [5, 3600],
  objetivo_contratos_mes: [0, 10000],
  objetivo_visitas_semana: [0, 10000],
  dia_inicio_mes: [1, 28],
  tarifas: 'tarifas',
  iva: [0, 30],
  impuesto_electrico: [0, 30],
  alquiler_contador_dia: [0, 2],
  comision_media: [0, 100000],
  aviso_resumen_manana: 'bool',
  aviso_recordatorio_tarde: 'bool',
  hora_recordatorio: [0, 23],
  aviso_mensajes_otros: 'bool',
};

// Caché por base de datos (en Cloudflare hay una por comercial).
let caches = new WeakMap();

export function getAjustes() {
  const db = getDb();
  const cache = caches.get(db);
  if (cache) return cache;
  const filas = getDb().prepare('SELECT clave, valor FROM ajustes').all();
  const guardados = Object.fromEntries(filas.map((f) => [f.clave, JSON.parse(f.valor)]));
  const nuevo = { ...AJUSTES_POR_DEFECTO, ...guardados };
  caches.set(db, nuevo);
  return nuevo;
}

export function limpiarCacheAjustes() {
  caches = new WeakMap();
}

/** Valida y guarda. Devuelve los ajustes resultantes. Lanza Error con mensaje legible si algo no es válido. */
export function guardarAjustes(cambios) {
  const limpios = {};
  for (const [k, v] of Object.entries(cambios || {})) {
    const tipo = TIPOS[k];
    if (!tipo) continue;
    if (tipo === 'texto') limpios[k] = String(v ?? '').slice(0, 60).trim();
    else if (tipo === 'bool') limpios[k] = Boolean(v);
    else if (tipo === 'tarifas') limpios[k] = limpiarTarifas(v);
    else if (tipo === 'dias') {
      if (!Array.isArray(v)) throw new Error('Días laborables no válidos');
      limpios[k] = [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
    } else {
      const n = Number(v);
      if (!Number.isFinite(n) || n < tipo[0] || n > tipo[1]) throw new Error(`Valor no válido para ${k}`);
      limpios[k] = n;
    }
  }
  const final = { ...getAjustes(), ...limpios };
  if (final.hora_fin <= final.hora_inicio) throw new Error('La hora de fin debe ser posterior a la de inicio');
  if (final.pausa_max_seg < final.pausa_min_seg) throw new Error('La pausa máxima debe ser mayor que la mínima');
  const st = getDb().prepare(
    'INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
  );
  for (const [k, v] of Object.entries(limpios)) st.run(k, JSON.stringify(v));
  limpiarCacheAjustes();
  return getAjustes();
}
