// Copia de seguridad automática en GitHub, para alojamientos gratuitos sin disco (Render Free).
//
// La base de datos se guarda comprimida como archivo adjunto de una "release" de un repositorio
// PRIVADO de GitHub (no crece el historial de git). Se guardan las 5 últimas copias.
//  - Al arrancar, si no hay base de datos local, se descarga la más reciente.
//  - Mientras funciona, sube una copia si hubo cambios (como mucho cada COPIA_MINUTOS).
//  - Al apagarse (Render avisa con SIGTERM), sube los últimos cambios.
//
// Variables: COPIA_GITHUB_TOKEN (token fine-grained con "Contents: read and write" SOLO en ese
// repositorio) y COPIA_GITHUB_REPO (p. ej. usuario/contactos-diego-datos).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { getDb } from './db.js';

const ETIQUETA = 'copias';
const PREFIJO = 'copia-';
const GUARDAR = 5;

let fetchImpl = (...a) => fetch(...a);
export const usarFetchCopia = (fn) => { fetchImpl = fn; };

const cfg = () => ({
  token: (process.env.COPIA_GITHUB_TOKEN || '').trim(),
  repo: (process.env.COPIA_GITHUB_REPO || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''),
  minutos: Math.max(Number(process.env.COPIA_MINUTOS) || 2, 1),
});
export const copiaConfigurada = () => { const c = cfg(); return !!(c.token && /^[\w.-]+\/[\w.-]+$/.test(c.repo)); };

const estado = { ultima: null, error: null, cambiosSubidos: -1, enCurso: null };
export const estadoCopia = () => ({ activa: copiaConfigurada(), repo: cfg().repo || null, ultima: estado.ultima, error: estado.error });

async function gh(ruta, { method = 'GET', body, headers = {}, base = 'https://api.github.com' } = {}) {
  const r = await fetchImpl(base + ruta, {
    method,
    headers: {
      Authorization: `Bearer ${cfg().token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'automatizador-contactos',
      ...headers,
    },
    body,
  });
  if (r.status === 404) return null;
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).message; } catch { /* sin cuerpo */ }
    throw new Error(`GitHub ${r.status}${msg ? `: ${msg}` : ''}`);
  }
  if (r.status === 204) return {};
  const tipo = r.headers.get('content-type') || '';
  return tipo.includes('json') ? r.json() : Buffer.from(await r.arrayBuffer());
}

async function obtenerRelease(crear) {
  const { repo } = cfg();
  let rel = await gh(`/repos/${repo}/releases/tags/${ETIQUETA}`);
  if (!rel && crear) {
    rel = await gh(`/repos/${repo}/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: ETIQUETA,
        name: 'Copias de seguridad automáticas',
        body: 'Copias de la base de datos del automatizador. No borrar.',
        make_latest: 'false',
      }),
    });
    if (!rel) throw new Error(`No encuentro el repositorio ${repo} (¿existe y el token tiene acceso?)`);
  }
  return rel;
}

async function listarCopias(rel) {
  const assets = (await gh(`/repos/${cfg().repo}/releases/${rel.id}/assets?per_page=100`)) || [];
  return assets.filter((a) => a.name.startsWith(PREFIJO)).sort((a, b) => b.name.localeCompare(a.name));
}

/**
 * Al arrancar: si no hay base de datos local, descarga la copia más reciente.
 * Si GitHub falla, lanza error: es mejor no arrancar que arrancar vacía y pisar las copias buenas.
 */
export async function restaurarCopia(archivoDb) {
  if (!copiaConfigurada()) return 'sin-configurar';
  if (fs.existsSync(archivoDb)) return 'local';
  const rel = await obtenerRelease(false);
  if (!rel) return 'sin-copias';
  const [ultima] = await listarCopias(rel);
  if (!ultima) return 'sin-copias';
  const datos = await gh(`/repos/${cfg().repo}/releases/assets/${ultima.id}`, { headers: { Accept: 'application/octet-stream' } });
  if (!datos) throw new Error('No se pudo descargar la copia');
  fs.mkdirSync(path.dirname(archivoDb), { recursive: true });
  fs.writeFileSync(archivoDb, zlib.gunzipSync(datos));
  estado.ultima = Date.now();
  return ultima.name;
}

const cambiosActuales = () => getDb().prepare('SELECT total_changes() AS n').get().n;

/** Sube una copia si hubo cambios desde la última (o siempre, con forzar). */
export function hacerCopia({ forzar = false, now = Date.now() } = {}) {
  if (!copiaConfigurada()) return Promise.resolve(false);
  if (estado.enCurso) return estado.enCurso;
  const cambios = cambiosActuales();
  if (!forzar && cambios === estado.cambiosSubidos) return Promise.resolve(false);
  estado.enCurso = (async () => {
    const tmp = path.join(os.tmpdir(), `automatizador-${process.pid}-${now}.db`);
    try {
      getDb().exec(`VACUUM INTO '${tmp.replaceAll("'", "''")}'`);
      const gz = zlib.gzipSync(fs.readFileSync(tmp), { level: 9 });
      const rel = await obtenerRelease(true);
      const nombre = `${PREFIJO}${new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}-${String(now % 1000).padStart(3, '0')}.db.gz`;
      await gh(`/repos/${cfg().repo}/releases/${rel.id}/assets?name=${encodeURIComponent(nombre)}`, {
        method: 'POST',
        base: 'https://uploads.github.com',
        headers: { 'Content-Type': 'application/gzip' },
        body: gz,
      });
      const copias = await listarCopias(rel);
      for (const vieja of copias.slice(GUARDAR)) {
        await gh(`/repos/${cfg().repo}/releases/assets/${vieja.id}`, { method: 'DELETE' }).catch(() => {});
      }
      estado.cambiosSubidos = cambios;
      estado.ultima = now;
      estado.error = null;
      return true;
    } catch (err) {
      estado.error = { en: now, mensaje: err.message };
      console.error('Copia en GitHub:', err.message);
      return false;
    } finally {
      fs.rmSync(tmp, { force: true });
      estado.enCurso = null;
    }
  })();
  return estado.enCurso;
}

let timer = null;
/** Comprueba cada minuto; sube si hay cambios y han pasado COPIA_MINUTOS desde la última. */
export function arrancarCopias() {
  if (!copiaConfigurada() || timer) return;
  estado.cambiosSubidos = cambiosActuales(); // lo recién restaurado ya está en GitHub
  timer = setInterval(() => {
    if (Date.now() - (estado.ultima || 0) >= cfg().minutos * 60_000) hacerCopia();
  }, 60_000);
  timer.unref?.();
  // Render avisa con SIGTERM antes de apagar o reiniciar: guardar lo último y salir.
  for (const senal of ['SIGTERM', 'SIGINT']) {
    process.once(senal, async () => {
      console.log('Apagando: guardando copia…');
      await hacerCopia();
      process.exit(0);
    });
  }
}

/** Para tests. */
export function reiniciarEstadoCopia() {
  Object.assign(estado, { ultima: null, error: null, cambiosSubidos: -1, enCurso: null });
}
