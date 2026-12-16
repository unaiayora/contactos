// "Servidor" que funciona dentro del móvil: mismas rutas y mismo motor que la versión de servidor
// (src/routes/api.js), pero con la base de datos guardada en el propio navegador.
import { api } from '../src/routes/api.js';
import { iniciarDb, guardarAhora, exportarBytes, validarCopia, getSistema, setSistema } from './db.js';
import { guardarAjustes, limpiarCacheAjustes } from '../src/ajustes.js';
import { tick } from '../src/engine/planificador.js';
import { fechaLocal } from '../src/time.js';

let listo = null;
export function arrancar(opciones) {
  listo ||= (async () => {
    await iniciarDb(opciones);
    try { await navigator.storage?.persist?.(); } catch { /* no disponible */ }
    await tick();
    setInterval(() => tick(), 30_000).unref?.();
  })().catch((e) => { listo = null; throw e; });
  return listo;
}

const extras = {
  'GET /sesion': () => ({ activa: true, configurada: !!getSistema('configurado'), local: true }),
  'POST /configurar': (b) => {
    const nombre = String(b?.nombre || '').trim();
    if (!nombre) throw Object.assign(new Error('Escribe tu nombre'), { status: 400 });
    guardarAjustes({ mi_nombre: nombre });
    setSistema('configurado', true);
    return { ok: true };
  },
};

/** Equivalente a fetch('/api' + ruta): devuelve el JSON o lanza un Error con el mensaje. */
export async function pedir(metodo, ruta, cuerpo) {
  await arrancar();
  const extra = extras[`${metodo} ${ruta.split('?')[0]}`];
  if (extra) {
    const r = extra(cuerpo);
    await guardarAhora();
    return r;
  }
  const r = await api.atender(metodo, ruta, cuerpo);
  if (metodo !== 'GET') await tick(); // como el servidor: la cola y los seguimientos se recalculan al momento
  if (r.status >= 400) throw Object.assign(new Error(r.cuerpo?.error || 'Algo ha fallado'), { status: r.status });
  return r.cuerpo;
}

/** Archivos para descargar: { nombre, tipo, datos }. */
export async function descargar(ruta) {
  await arrancar();
  if (ruta === '/exportar/copia') {
    return { nombre: `contactos-copia-${fechaLocal(Date.now())}.sqlite`, tipo: 'application/vnd.sqlite3', datos: exportarBytes() };
  }
  const r = await api.atender('GET', ruta);
  if (r.status >= 400) throw new Error(r.cuerpo?.error || 'No se pudo descargar');
  const nombre = /filename="([^"]+)"/.exec(r.cabeceras['content-disposition'] || '')?.[1] || 'descarga.txt';
  const datos = typeof r.cuerpo === 'string' ? r.cuerpo : JSON.stringify(r.cuerpo, null, 2);
  return { nombre, tipo: r.cabeceras['content-type'] || 'application/json', datos };
}

/** Sustituye todos los datos por los de una copia descargada antes. Devuelve cuántos contactos trae. */
export async function recuperar(bytes) {
  await arrancar();
  const n = validarCopia(bytes);
  await iniciarDb({ bytes });
  limpiarCacheAjustes();
  setSistema('configurado', true);
  await guardarAhora();
  await tick();
  return n;
}
