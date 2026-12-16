// Base de datos en Cloudflare: cada comercial tiene su propio Durable Object con SQLite.
// El adaptador imita la API de node:sqlite (prepare().get/all/run, exec) para que el motor
// (cola, seguimiento, panel…) funcione igual. La conexión de cada petición la da el proveedor
// registrado en src/db-comun.js (AsyncLocalStorage), así nunca se mezclan comerciales.
export { getDb, tx, getSistema, setSistema, ESQUEMA, PLANTILLAS_INICIALES, usarProveedorDb, prepararEsquema } from '../src/db-comun.js';

const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

/** Separa un script SQL en sentencias (el esquema no tiene ';' dentro de textos). */
const partir = (sql) => sql.split(/;\s*(?:\n|$)/).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);

export class AdaptadorDO {
  constructor(storage) {
    this.storage = storage;
    this.sql = storage.sql;
    this.prof = 0;
  }

  get isTransaction() {
    return this.prof > 0;
  }

  /** Transacción real (si algo falla, se deshace todo). Anidadas: se unen a la de fuera. */
  transaccion(fn) {
    if (this.prof) return fn();
    this.prof++;
    try {
      return this.storage.transactionSync(fn);
    } finally {
      this.prof--;
    }
  }

  exec(sql) {
    for (const s of partir(sql)) {
      if (/^(BEGIN|COMMIT|ROLLBACK)\b/i.test(s)) continue; // en Durable Objects se usa transactionSync
      this.sql.exec(s);
    }
  }

  prepare(q) {
    const sql = this.sql;
    return {
      get: (...p) => sql.exec(q, ...p.map(norm)).toArray()[0],
      all: (...p) => sql.exec(q, ...p.map(norm)).toArray(),
      run: (...p) => {
        const c = sql.exec(q, ...p.map(norm));
        c.toArray();
        return { changes: c.rowsWritten, lastInsertRowid: sql.exec('SELECT last_insert_rowid() AS id').one().id };
      },
    };
  }

  close() {}
}

export function iniciarDb() {
  throw new Error('En Cloudflare la base de datos la crea cada Durable Object');
}
