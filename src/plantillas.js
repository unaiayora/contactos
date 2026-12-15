import { getDb } from './db.js';

export function primerNombre(nombre) {
  const p = String(nombre || '').trim().split(/\s+/)[0] || '';
  return p ? p[0].toUpperCase() + p.slice(1) : '';
}

/** Sustituye {nombre}, {nombre_completo} y {mi_nombre}. Si no hay nombre, deja una frase natural. */
export function renderizar(texto, contacto, aj) {
  const nombre = primerNombre(contacto?.nombre);
  let t = String(texto)
    .replaceAll('{nombre_completo}', (contacto?.nombre || '').trim() || nombre)
    .replaceAll('{mi_nombre}', aj?.mi_nombre || '');
  if (nombre) return t.replaceAll('{nombre}', nombre);
  t = t
    .replace(/,?[ \t]*\{nombre\}/g, '')
    .replace(/,\s*([!?.])/g, '$1')
    .replace(/^[\s,]+/, '')
    .replace(/[ \t]{2,}/g, ' ');
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

export function plantillasDe(tipo) {
  return getDb()
    .prepare('SELECT * FROM plantillas WHERE tipo = ? AND activa = 1 ORDER BY orden, id')
    .all(tipo);
}

export function todasLasPlantillas() {
  return getDb().prepare('SELECT * FROM plantillas ORDER BY tipo, orden, id').all();
}

/** Reemplaza todas las plantillas de un tipo por la lista recibida (editor de Ajustes). */
export function guardarPlantillas(tipo, lista) {
  if (!['seguimiento', 'reactivacion'].includes(tipo)) throw new Error('Tipo de plantilla no válido');
  const limpias = (lista || [])
    .map((p) => ({
      texto: String(p.texto || '').trim().slice(0, 1024),
      api_nombre: String(p.api_nombre || '').trim().replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 512),
      api_idioma: String(p.api_idioma || 'es').trim().slice(0, 10) || 'es',
    }))
    .filter((p) => p.texto);
  if (!limpias.length) throw new Error('Debe haber al menos un mensaje');
  const db = getDb();
  // Se actualizan en su sitio (mismo id por posición) para que las tareas pendientes conserven su plantilla.
  const actuales = db.prepare('SELECT id FROM plantillas WHERE tipo = ? ORDER BY orden, id').all(tipo);
  const upd = db.prepare('UPDATE plantillas SET orden = ?, texto = ?, api_nombre = ?, api_idioma = ?, activa = 1 WHERE id = ?');
  const ins = db.prepare('INSERT INTO plantillas (tipo, orden, texto, api_nombre, api_idioma) VALUES (?, ?, ?, ?, ?)');
  limpias.forEach((p, i) => {
    if (actuales[i]) upd.run(i + 1, p.texto, p.api_nombre, p.api_idioma, actuales[i].id);
    else ins.run(tipo, i + 1, p.texto, p.api_nombre, p.api_idioma);
  });
  for (const sobra of actuales.slice(limpias.length)) db.prepare('DELETE FROM plantillas WHERE id = ?').run(sobra.id);
  return plantillasDe(tipo);
}
