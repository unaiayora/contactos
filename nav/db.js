// Base de datos EN EL MÓVIL: SQLite compilado a WebAssembly (sql.js), guardado en IndexedDB.
// Imita la API de node:sqlite (prepare().get/all/run, exec, isTransaction) para que el motor
// de la app (cola, seguimiento, panel…) funcione sin cambios.
import { fijarDb, prepararEsquema, getDb } from '../src/db-comun.js';

export { getDb, tx, getSistema, setSistema, ESQUEMA, PLANTILLAS_INICIALES } from '../src/db-comun.js';

const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

class Adaptador {
  constructor(raw, alCambiar) {
    this.raw = raw;
    this.alCambiar = alCambiar;
    this.enTx = false;
  }

  get isTransaction() {
    return this.enTx;
  }

  exec(sql) {
    const s = sql.trim().toUpperCase();
    this.raw.exec(sql);
    if (s.startsWith('BEGIN')) this.enTx = true;
    else if (s.startsWith('COMMIT') || s.startsWith('ROLLBACK')) {
      this.enTx = false;
      if (s.startsWith('COMMIT')) this.alCambiar();
    } else if (!s.startsWith('SELECT') && !s.startsWith('PRAGMA')) this.alCambiar();
  }

  prepare(sql) {
    const raw = this.raw;
    const yo = this;
    const conSentencia = (params, fn) => {
      const st = raw.prepare(sql);
      try {
        if (params.length) st.bind(params.map(norm));
        return fn(st);
      } finally {
        st.free();
      }
    };
    return {
      get: (...p) => conSentencia(p, (st) => (st.step() ? st.getAsObject() : undefined)),
      all: (...p) => conSentencia(p, (st) => {
        const filas = [];
        while (st.step()) filas.push(st.getAsObject());
        return filas;
      }),
      run: (...p) => {
        conSentencia(p, (st) => { st.step(); });
        const changes = raw.getRowsModified();
        const lastInsertRowid = raw.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
        if (changes && !yo.enTx) yo.alCambiar();
        return { changes, lastInsertRowid };
      },
    };
  }

  close() {
    this.raw.close();
  }
}

// ── Guardado en IndexedDB ──
const NOMBRE_IDB = 'automatizador';
const abrirIdb = () => new Promise((ok, mal) => {
  const r = indexedDB.open(NOMBRE_IDB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('datos');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => mal(r.error);
});
async function idb(modo, fn) {
  const base = await abrirIdb();
  return new Promise((ok, mal) => {
    const t = base.transaction('datos', modo);
    const req = fn(t.objectStore('datos'));
    t.oncomplete = () => { base.close(); ok(req?.result); };
    t.onerror = () => { base.close(); mal(t.error); };
  });
}
const leerGuardado = () => idb('readonly', (s) => s.get('db'));
const escribirGuardado = (bytes) => idb('readwrite', (s) => s.put(bytes, 'db'));

let SQL = null;
let escuchando = false;
let adaptador = null;
let pendiente = null;
let guardando = Promise.resolve();
const hayIdb = () => typeof indexedDB !== 'undefined';

/** Guarda ya (si hay cambios sin guardar). */
export function guardarAhora() {
  clearTimeout(pendiente);
  pendiente = null;
  if (!adaptador || !hayIdb() || !adaptador.sucio || adaptador.enTx) return guardando;
  adaptador.sucio = false;
  const bytes = adaptador.raw.export(); // sql.js reabre la base al exportar: se reactivan las claves ajenas
  adaptador.raw.exec('PRAGMA foreign_keys = ON;');
  guardando = guardando.then(() => escribirGuardado(bytes)).catch((e) => {
    adaptador.sucio = true;
    console.error('[db] No se pudo guardar en el móvil:', e);
  });
  return guardando;
}

function marcarCambio() {
  adaptador.sucio = true;
  clearTimeout(pendiente);
  pendiente = setTimeout(guardarAhora, 400);
}

/**
 * Arranca la base de datos del navegador: carga sql.js y la copia guardada en el móvil.
 * Con `bytes` arranca desde esa copia (para recuperar una copia de seguridad).
 */
export async function iniciarDb({ bytes, cargarSql = globalThis.initSqlJs, rutaWasm = 'vendor/' } = {}) {
  if (!SQL) SQL = await cargarSql({ locateFile: (f) => rutaWasm + f });
  try { getDb().close(); } catch { /* no había ninguna */ }
  const datos = bytes ?? (hayIdb() ? await leerGuardado() : null);
  const raw = new SQL.Database(datos ? new Uint8Array(datos) : undefined);
  raw.exec('PRAGMA foreign_keys = ON;');
  adaptador = new Adaptador(raw, marcarCambio);
  prepararEsquema(adaptador);
  fijarDb(adaptador);
  if (bytes) { adaptador.sucio = true; await guardarAhora(); }
  if (typeof document !== 'undefined' && !escuchando) {
    escuchando = true;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarAhora(); });
    addEventListener('pagehide', () => { guardarAhora(); });
  }
  return adaptador;
}

/** Copia completa de la base de datos (archivo SQLite). */
export function exportarBytes() {
  const bytes = adaptador.raw.export();
  adaptador.raw.exec('PRAGMA foreign_keys = ON;');
  return bytes;
}

/** Comprueba que un archivo es una copia válida de esta app antes de sustituir los datos. */
export function validarCopia(bytes) {
  let prueba;
  try {
    prueba = new SQL.Database(new Uint8Array(bytes));
    const tablas = prueba.exec("SELECT name FROM sqlite_master WHERE type = 'table'")[0]?.values.flat() || [];
    if (!['contactos', 'tareas', 'plantillas'].every((t) => tablas.includes(t))) throw new Error();
    return prueba.exec('SELECT COUNT(*) FROM contactos')[0].values[0][0];
  } catch {
    throw new Error('Ese archivo no es una copia de esta app');
  } finally {
    prueba?.close();
  }
}
