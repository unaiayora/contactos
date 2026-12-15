// Notificaciones push al móvil (Web Push, funciona con la app instalada en Android e iPhone).
import webpush from 'web-push';
import { config } from './config.js';
import { getDb } from './db.js';

let configurado = false;
/** Se llama al arrancar, después de preparar las claves (del .env o generadas automáticamente). */
export function configurarPush() {
  configurado = false;
  if (!config.vapid.publicKey || !config.vapid.privateKey) return false;
  try {
    webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
    configurado = true;
  } catch (e) {
    console.error('[push] Claves VAPID no válidas:', e.message);
  }
  return configurado;
}

/** Para tests: permite capturar las notificaciones en lugar de enviarlas. */
let espia = null;
export function espiarNotificaciones(fn) {
  espia = fn;
}

export function pushConfigurado() {
  return configurado;
}

export function guardarSuscripcion(sub) {
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
    throw new Error('Suscripción no válida');
  }
  getDb()
    .prepare(
      'INSERT INTO push_subs (endpoint, datos, creado_en) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET datos = excluded.datos',
    )
    .run(sub.endpoint, JSON.stringify(sub), Date.now());
}

export function borrarSuscripcion(endpoint) {
  getDb().prepare('DELETE FROM push_subs WHERE endpoint = ?').run(String(endpoint || ''));
}

export function numSuscripciones() {
  return getDb().prepare('SELECT COUNT(*) AS n FROM push_subs').get().n;
}

/** Envía una notificación a todos los dispositivos suscritos. Nunca lanza. */
export async function notificar({ titulo, cuerpo, url = '/#/hoy', tag }) {
  const payload = { titulo, cuerpo, url, tag };
  if (espia) {
    espia(payload);
    return;
  }
  if (!configurado) return;
  const subs = getDb().prepare('SELECT endpoint, datos FROM push_subs').all();
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(JSON.parse(s.datos), JSON.stringify(payload), { TTL: 6 * 3600 });
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) borrarSuscripcion(s.endpoint);
        else console.error('[push] Error enviando:', e.statusCode || '', e.message);
      }
    }),
  );
}

/** Versión "dispara y olvida" para usar desde el motor síncrono. */
export function avisar(n) {
  notificar(n).catch((e) => console.error('[push]', e.message));
}
