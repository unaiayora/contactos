// Acceso con contraseña única (la app es de un solo usuario). Sesión firmada en cookie, 60 días.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { getSistema, setSistema } from './db.js';

const COOKIE = 'sid';
const DURACION = 60 * 24 * 3600 * 1000;

function obtenerSecreto() {
  if (config.sessionSecret) return config.sessionSecret;
  // Sin SESSION_SECRET: se genera uno y se guarda junto a los datos (sobrevive reinicios).
  const f = path.join(config.dataDir, '.session-secret');
  try {
    return fs.readFileSync(f, 'utf8').trim();
  } catch {
    const s = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.writeFileSync(f, s, { mode: 0o600 });
    return s;
  }
}

let secreto = null;
// La firma incluye la contraseña guardada: al cambiarla se cierran todas las sesiones abiertas.
const firmar = (datos) =>
  crypto
    .createHmac('sha256', (secreto ??= obtenerSecreto()) + (config.appPassword ? '' : getSistema('password_hash', '')))
    .update(datos)
    .digest('base64url');

export function crearSesion(res) {
  const exp = Date.now() + DURACION;
  const datos = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  res.cookie(COOKIE, `${datos}.${firmar(datos)}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProd,
    maxAge: DURACION,
    path: '/',
  });
}

export function cerrarSesion(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

function leerCookie(req) {
  const raw = req.headers.cookie || '';
  for (const parte of raw.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function sesionValida(req) {
  const c = leerCookie(req);
  if (!c) return false;
  const [datos, firma] = c.split('.');
  if (!datos || !firma) return false;
  const esperada = firmar(datos);
  const a = Buffer.from(firma);
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    return JSON.parse(Buffer.from(datos, 'base64url').toString()).exp > Date.now();
  } catch {
    return false;
  }
}

/** ¿Hay ya contraseña? (en APP_PASSWORD o creada en el primer arranque desde la app) */
export function hayPassword() {
  return Boolean(config.appPassword || getSistema('password_hash'));
}

/** La contraseña viene del entorno (APP_PASSWORD) y no se puede cambiar desde la app. */
export const passwordDelEntorno = () => Boolean(config.appPassword);

export function guardarPassword(nueva) {
  const pw = String(nueva || '');
  if (pw.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres');
  const sal = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, sal, 32);
  setSistema('password_hash', `${sal.toString('hex')}:${hash.toString('hex')}`);
}

export function passwordCorrecta(intento) {
  if (config.appPassword) {
    const a = crypto.createHash('sha256').update(String(intento || '')).digest();
    const b = crypto.createHash('sha256').update(config.appPassword).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const guardada = getSistema('password_hash');
  if (!guardada) return false;
  const [salHex, hashHex] = guardada.split(':');
  const calculado = crypto.scryptSync(String(intento || ''), Buffer.from(salHex, 'hex'), 32);
  return crypto.timingSafeEqual(calculado, Buffer.from(hashHex, 'hex'));
}

// Freno a ataques de fuerza bruta: 8 intentos fallidos por IP cada 15 min.
const fallos = new Map();
export function bloqueado(ip) {
  const f = fallos.get(ip);
  if (!f) return false;
  if (Date.now() - f.desde > 15 * 60_000) {
    fallos.delete(ip);
    return false;
  }
  return f.n >= 8;
}
export function apuntarFallo(ip) {
  const f = fallos.get(ip);
  if (!f || Date.now() - f.desde > 15 * 60_000) fallos.set(ip, { n: 1, desde: Date.now() });
  else f.n++;
}
export function limpiarFallos(ip) {
  fallos.delete(ip);
}

export function requiereSesion(req, res, next) {
  if (sesionValida(req)) return next();
  res.status(401).json({ error: 'Sesión caducada. Vuelve a entrar.' });
}
