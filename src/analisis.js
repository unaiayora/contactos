// Análisis de facturas guardados (comparativas que el comercial revisa y envía).
import { getDb } from './db.js';

const MAX = 200_000;

function fila(r) {
  if (!r) return null;
  return { id: r.id, contacto_id: r.contacto_id, contacto_nombre: r.contacto_nombre ?? null, cliente: r.cliente, ahorro_anual: r.ahorro_anual, creado_en: r.creado_en, actualizado_en: r.actualizado_en, datos: r.datos ? JSON.parse(r.datos) : undefined };
}

export function listarAnalisis({ contacto } = {}) {
  const db = getDb();
  const sql = `SELECT a.id, a.contacto_id, a.cliente, a.ahorro_anual, a.creado_en, a.actualizado_en, c.nombre AS contacto_nombre
    FROM analisis a LEFT JOIN contactos c ON c.id = a.contacto_id`;
  const filas = contacto ? db.prepare(`${sql} WHERE a.contacto_id = ? ORDER BY a.creado_en DESC`).all(Number(contacto))
    : db.prepare(`${sql} ORDER BY a.creado_en DESC LIMIT 200`).all();
  return filas.map(fila);
}

export function obtenerAnalisis(id) {
  return fila(getDb().prepare(`SELECT a.*, c.nombre AS contacto_nombre FROM analisis a LEFT JOIN contactos c ON c.id = a.contacto_id WHERE a.id = ?`).get(Number(id)));
}

function limpiar(b) {
  const datos = JSON.stringify(b?.datos ?? {});
  if (datos.length > MAX) throw new Error('El análisis es demasiado grande');
  const contacto = b?.contacto_id ? Number(b.contacto_id) : null;
  if (contacto && !getDb().prepare('SELECT 1 AS ok FROM contactos WHERE id = ?').get(contacto)) throw new Error('Ese contacto no existe');
  const ahorro = Number(b?.ahorro_anual);
  return { contacto, cliente: String(b?.cliente || '').trim().slice(0, 120), ahorro: Number.isFinite(ahorro) ? ahorro : null, datos };
}

export function guardarAnalisis(b, id = null, now = Date.now()) {
  const x = limpiar(b);
  const db = getDb();
  if (id) {
    const r = db.prepare('UPDATE analisis SET contacto_id = ?, cliente = ?, ahorro_anual = ?, datos = ?, actualizado_en = ? WHERE id = ?')
      .run(x.contacto, x.cliente, x.ahorro, x.datos, now, Number(id));
    if (!r.changes) throw new Error('Ese análisis ya no existe');
    return obtenerAnalisis(id);
  }
  const r = db.prepare('INSERT INTO analisis (contacto_id, cliente, ahorro_anual, datos, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?)')
    .run(x.contacto, x.cliente, x.ahorro, x.datos, now, now);
  return obtenerAnalisis(r.lastInsertRowid);
}

export function borrarAnalisis(id) {
  getDb().prepare('DELETE FROM analisis WHERE id = ?').run(Number(id));
}
