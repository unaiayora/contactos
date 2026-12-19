// Copia de seguridad en formato JSON (todas las tablas de trabajo) y recuperación.
// La usan la descarga de "Copia completa" y las copias automáticas diarias de la versión en la nube.
import { getDb, tx } from './db.js';
import { limpiarCacheAjustes } from './ajustes.js';

// Orden de inserción (los contactos antes que lo que depende de ellos).
export const TABLAS_COPIA = ['contactos', 'plantillas', 'ajustes', 'mensajes', 'tareas', 'actividades', 'dias', 'analisis'];

export function exportarDatos(now = Date.now()) {
  const db = getDb();
  const copia = { app: 'automatizador-contactos', version: 1, creada: new Date(now).toISOString() };
  for (const t of TABLAS_COPIA) copia[t] = db.prepare(`SELECT * FROM ${t}`).all();
  for (const t of ['dias', 'analisis']) if (!copia[t].length) delete copia[t];
  return copia;
}

/** Comprueba que es una copia de esta app. Devuelve el número de contactos que trae. */
export function validarDatos(copia) {
  if (!copia || typeof copia !== 'object' || !Array.isArray(copia.contactos) || !Array.isArray(copia.tareas)) {
    throw new Error('Ese archivo no es una copia de esta app');
  }
  return copia.contactos.length;
}

/** Sustituye TODOS los datos de trabajo por los de la copia (en una sola transacción). */
export function restaurarDatos(copia) {
  const n = validarDatos(copia);
  const db = getDb();
  const columnas = Object.fromEntries(
    TABLAS_COPIA.map((t) => [t, new Set(db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name))]),
  );
  tx(() => {
    for (const t of [...TABLAS_COPIA].reverse()) db.prepare(`DELETE FROM ${t}`).run();
    for (const t of TABLAS_COPIA) {
      for (const fila of copia[t] || []) {
        const cols = Object.keys(fila).filter((c) => columnas[t].has(c));
        if (!cols.length) continue;
        db.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => fila[c]));
      }
    }
  });
  limpiarCacheAjustes();
  return n;
}
