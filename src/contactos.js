import { getDb } from './db.js';
import { normalizarTelefono } from './phone.js';

export const LISTAS = ['seguimiento', 'posible', 'cliente', 'baja'];

export class ErrorUsuario extends Error {
  constructor(msg, status = 400) {
    super(msg);
    this.status = status;
  }
}

export function obtenerContacto(id) {
  return getDb().prepare('SELECT * FROM contactos WHERE id = ?').get(Number(id)) || null;
}

export function porTelefono(tel) {
  const t = normalizarTelefono(tel);
  if (!t) return null;
  return getDb().prepare('SELECT * FROM contactos WHERE telefono = ?').get(t) || null;
}

/** Crea un contacto. Lanza ErrorUsuario si el teléfono no es válido o ya existe. */
export function crearContacto(datos, now = Date.now()) {
  const telefono = normalizarTelefono(datos.telefono);
  if (!telefono) throw new ErrorUsuario('Teléfono no válido');
  const lista = LISTAS.includes(datos.lista) ? datos.lista : 'posible';
  const existente = getDb().prepare('SELECT id FROM contactos WHERE telefono = ?').get(telefono);
  if (existente) throw new ErrorUsuario('Ya existe un contacto con ese teléfono', 409);
  const r = getDb()
    .prepare(
      `INSERT INTO contactos (nombre, telefono, lista, notas, origen, creado_en, ultimo_contacto)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      String(datos.nombre || '').trim().slice(0, 120),
      telefono,
      lista,
      String(datos.notas || '').slice(0, 4000),
      datos.origen || 'manual',
      now,
      datos.ultimo_contacto ?? null,
    );
  return obtenerContacto(r.lastInsertRowid);
}

/** Devuelve el contacto de ese teléfono, creándolo si no existe. */
export function asegurarContacto(tel, nombre, origen, now = Date.now()) {
  const existente = porTelefono(tel);
  if (existente) {
    if (!existente.nombre && nombre) {
      getDb().prepare('UPDATE contactos SET nombre = ? WHERE id = ?').run(String(nombre).slice(0, 120), existente.id);
      existente.nombre = nombre;
    }
    return { contacto: existente, nuevo: false };
  }
  const contacto = crearContacto({ telefono: tel, nombre: nombre || '', lista: 'posible', origen }, now);
  return { contacto, nuevo: true };
}

/**
 * Guarda un mensaje en el historial y actualiza las fechas de último contacto.
 * Devuelve el id del mensaje, o null si ya existía (mismo wamid).
 */
export function registrarMensaje({ contactoId, direccion, canal, texto = '', wamid = null, estado = null, ts }) {
  const db = getDb();
  if (wamid && db.prepare('SELECT 1 FROM mensajes WHERE wamid = ?').get(wamid)) return null;
  const r = db
    .prepare(
      'INSERT INTO mensajes (contacto_id, direccion, canal, texto, wamid, estado, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(contactoId, direccion, canal, String(texto).slice(0, 4096), wamid, estado, ts);
  const campo = direccion === 'entrante' ? 'ultimo_entrante' : 'ultimo_saliente';
  db.prepare(
    `UPDATE contactos SET
       ultimo_contacto = MAX(COALESCE(ultimo_contacto, 0), ?),
       ${campo} = MAX(COALESCE(${campo}, 0), ?)
     WHERE id = ?`,
  ).run(ts, ts, contactoId);
  return r.lastInsertRowid;
}

export function cancelarTareasPendientes(contactoId, tipo = null) {
  const db = getDb();
  if (tipo) {
    db.prepare("UPDATE tareas SET estado = 'cancelado' WHERE contacto_id = ? AND estado = 'pendiente' AND tipo = ?").run(
      contactoId,
      tipo,
    );
  } else {
    db.prepare("UPDATE tareas SET estado = 'cancelado' WHERE contacto_id = ? AND estado = 'pendiente'").run(contactoId);
  }
}

export function buscarContactos({ q = '', lista = '', limite = 50, desde = 0 } = {}) {
  const where = [];
  const params = [];
  if (lista === 'decidir') where.push('decision_motivo IS NOT NULL');
  else if (LISTAS.includes(lista)) {
    where.push('lista = ?');
    params.push(lista);
  }
  const texto = String(q || '').trim();
  if (texto) {
    const digitos = texto.replace(/\D/g, '');
    if (digitos.length >= 3) {
      where.push('(nombre LIKE ? OR telefono LIKE ?)');
      params.push(`%${texto}%`, `%${digitos}%`);
    } else {
      where.push('nombre LIKE ?');
      params.push(`%${texto}%`);
    }
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) AS n FROM contactos ${w}`).get(...params).n;
  const filas = db
    .prepare(
      `SELECT * FROM contactos ${w}
       ORDER BY (decision_motivo IS NOT NULL) DESC, COALESCE(ultimo_contacto, creado_en) DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, Math.min(Number(limite) || 50, 200), Math.max(Number(desde) || 0, 0));
  return { total, contactos: filas };
}
