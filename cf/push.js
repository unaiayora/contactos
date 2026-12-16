// Avisos al móvil en Cloudflare (Web Push): llegan aunque la app esté cerrada.
// Las suscripciones de cada comercial se guardan en su propia base de datos (tabla push_subs).
import { config } from './config.js';
import { getDb } from './db.js';
import { enviarPush } from './webpush.js';
import { contexto } from './contexto.js';

let espia = null;
let fetchImpl = (...a) => fetch(...a);
export function espiarNotificaciones(fn) { espia = fn; }
export function usarFetchPush(fn) { fetchImpl = fn; }
export function configurarPush() { return pushConfigurado(); }
export const pushConfigurado = () => !!(config.vapid.publicKey && config.vapid.privateKey);

export function guardarSuscripcion(sub) {
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys?.p256dh || !sub.keys?.auth) {
    throw new Error('Suscripción no válida');
  }
  getDb()
    .prepare('INSERT INTO push_subs (endpoint, datos, creado_en) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET datos = excluded.datos')
    .run(sub.endpoint, JSON.stringify(sub), Date.now());
}

export function borrarSuscripcion(endpoint) {
  getDb().prepare('DELETE FROM push_subs WHERE endpoint = ?').run(String(endpoint || ''));
}

export const numSuscripciones = () => getDb().prepare('SELECT COUNT(*) AS n FROM push_subs').get().n;

export async function notificar({ titulo, cuerpo, url = '/#/hoy', tag }) {
  const payload = { titulo, cuerpo, url, tag };
  if (espia) return espia(payload);
  if (!pushConfigurado()) return;
  const subs = getDb().prepare('SELECT endpoint, datos FROM push_subs').all();
  await Promise.all(subs.map(async (s) => {
    try {
      const estado = await enviarPush(JSON.parse(s.datos), payload, config.vapid, { fetchImpl });
      if (estado === 404 || estado === 410) borrarSuscripcion(s.endpoint);
      else if (estado >= 400) console.error('[push] El servicio respondió', estado);
    } catch (e) {
      console.error('[push]', e.message);
    }
  }));
}

/** "Dispara y olvida": en Cloudflare se espera al final de la petición para que no se corte. */
export function avisar(n) {
  const p = notificar(n).catch((e) => console.error('[push]', e.message));
  contexto()?.pendientes.push(p);
}
