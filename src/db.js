// Base de datos en el servidor (SQLite integrado en Node).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fijarDb, prepararEsquema, getDb } from './db-comun.js';

export { getDb, tx, getSistema, setSistema, ESQUEMA, PLANTILLAS_INICIALES } from './db-comun.js';

export function iniciarDb(archivo) {
  try { getDb().close(); } catch { /* no había ninguna abierta */ }
  if (archivo !== ':memory:') fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const db = new DatabaseSync(archivo);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  prepararEsquema(db);
  fijarDb(db);
  return db;
}
