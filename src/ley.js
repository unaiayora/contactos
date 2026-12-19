// "Mi ley de ventas" (la herramienta de Diego): lo que apunta cada día en la calle.
// v = visitas · f = facturas vistas · d = contratos directos · df = contratos diferidos (online)
import { getDb, tx } from './db.js';

export const CAMPOS_LEY = ['v', 'f', 'd', 'df'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const entero = (x) => Math.max(0, Math.min(100000, Math.round(Number(x)) || 0));

export function leerDias() {
  const out = {};
  for (const f of getDb().prepare('SELECT fecha, v, f, d, df FROM dias ORDER BY fecha').all()) {
    out[f.fecha] = { v: f.v, f: f.f, d: f.d, df: f.df };
  }
  return out;
}

/** Guarda los números de un día (si todo es 0, el día se borra). */
export function guardarDia(fecha, valores, now = Date.now()) {
  if (!FECHA.test(String(fecha))) throw new Error('Fecha no válida');
  const o = Object.fromEntries(CAMPOS_LEY.map((k) => [k, entero(valores?.[k])]));
  const db = getDb();
  if (CAMPOS_LEY.every((k) => !o[k])) {
    db.prepare('DELETE FROM dias WHERE fecha = ?').run(fecha);
    return null;
  }
  db.prepare(
    `INSERT INTO dias (fecha, v, f, d, df, actualizado_en) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(fecha) DO UPDATE SET v = excluded.v, f = excluded.f, d = excluded.d, df = excluded.df, actualizado_en = excluded.actualizado_en`,
  ).run(fecha, o.v, o.f, o.d, o.df, now);
  return o;
}

/** Importa la copia de la app "Mi ley de ventas" ({ app, version, days }). Sustituye esos días. */
export function importarLey(copia, now = Date.now()) {
  const src = copia?.days || copia?.dias;
  if (!src || typeof src !== 'object') throw new Error('Ese archivo no es una copia de «Mi ley de ventas»');
  let n = 0;
  tx(() => {
    for (const [fecha, o] of Object.entries(src)) {
      if (!FECHA.test(fecha) || !o || typeof o !== 'object') continue;
      if (guardarDia(fecha, o, now)) n++;
    }
  });
  if (!n) throw new Error('La copia no trae ningún día con datos');
  return n;
}
