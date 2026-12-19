// Versión en la nube (Cloudflare Workers, plan gratuito).
// - Un solo enlace para todo el equipo: cada comercial crea su cuenta (email + contraseña).
// - Cada comercial tiene su propio Durable Object con su base de datos SQLite: nadie ve los datos de otro.
// - Cada Durable Object se despierta solo cada 5 minutos (alarma): revisa seguimientos, manda los avisos
//   al móvil aunque la app esté cerrada y guarda una copia de seguridad diaria.
// El motor (cola, seguimiento, panel, importación) y las rutas son los mismos de src/.
import { DurableObject } from 'cloudflare:workers';
import { api } from '../src/routes/api.js';
import { AdaptadorDO, usarProveedorDb, prepararEsquema } from './db.js';
import { contexto, conDb } from './contexto.js';
import { aplicarEnv } from './config.js';
import { tick } from '../src/engine/planificador.js';
import { guardarAjustes } from '../src/ajustes.js';
import { exportarDatos, restaurarDatos, validarDatos } from '../src/copias-datos.js';
import { fechaLocal } from '../src/time.js';
import { b64u } from './webpush.js';

usarProveedorDb(() => contexto()?.db);

const te = new TextEncoder();
const COOKIE = 'sid';
const DURACION_SESION = 365 * 24 * 3600 * 1000;
const CADA = 5 * 60_000; // revisión automática
const COPIAS_DIARIAS = 14;
const MAX_COPIA = 1_900_000; // límite de tamaño de una fila en Durable Objects (2 MB)

// ───────────────────────── utilidades ─────────────────────────
const json = (datos, status = 200, cabeceras = {}) =>
  new Response(JSON.stringify(datos), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cabeceras } });
const error = (mensaje, status = 400) => json({ error: mensaje }, status);

export const normalizarEmail = (e) => String(e || '').trim().toLowerCase();
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;

function leerCookie(request) {
  for (const parte of (request.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}
const cookieSesion = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DURACION_SESION / 1000}`;
const cookieBorrar = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/** Lee el token sin comprobar la firma (solo para saber a qué comercial va; lo comprueba su Durable Object). */
export function leerToken(token) {
  try {
    const [datos] = String(token || '').split('.');
    const p = JSON.parse(new TextDecoder().decode(b64u.de(datos)));
    return typeof p.e === 'string' ? p : null;
  } catch {
    return null;
  }
}

async function hmac(secreto, texto) {
  const k = await crypto.subtle.importKey('raw', te.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u.a(await crypto.subtle.sign('HMAC', k, te.encode(texto)));
}

function iguales(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

async function hashPassword(password, salHex) {
  const sal = salHex ? Uint8Array.from(salHex.match(/../g), (h) => parseInt(h, 16)) : crypto.getRandomValues(new Uint8Array(16));
  const clave = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100_000 }, clave, 256);
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return { sal: hex(sal), hash: hex(bits) };
}

async function comprimir(texto) {
  return new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}
async function descomprimir(bytes) {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// ───────────────────────── Worker (puerta de entrada) ─────────────────────────
const comercial = (env, email) => env.COMERCIAL.get(env.COMERCIAL.idFromName(normalizarEmail(email)));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    aplicarEnv(env);
    const ruta = url.pathname.slice(4);
    const metodo = request.method;

    // Las peticiones que cambian algo solo se aceptan en JSON desde la propia app (protección CSRF).
    if (metodo !== 'GET' && !(request.headers.get('content-type') || '').includes('application/json')) {
      return error('Petición no válida', 415);
    }

    try {
      if (ruta === '/registro' || ruta === '/login') {
        const cuerpo = await request.json().catch(() => ({}));
        const email = normalizarEmail(cuerpo.email);
        if (!emailValido(email)) return error('Escribe un email válido');
        return comercial(env, email).fetch(new Request(`https://do${ruta}`, { method: 'POST', body: JSON.stringify({ ...cuerpo, email }) }));
      }
      if (ruta === '/logout') return json({ ok: true }, 200, { 'set-cookie': cookieBorrar() });
      if (ruta.startsWith('/admin/')) {
        const clave = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
        if (!env.ADMIN_CLAVE || !iguales(clave, env.ADMIN_CLAVE)) return error('No autorizado', 401);
        const cuerpo = await request.json().catch(() => ({}));
        return comercial(env, cuerpo.email).fetch(new Request(`https://do${ruta}`, { method: 'POST', body: JSON.stringify(cuerpo), headers: { 'x-admin': '1' } }));
      }

      const sesion = leerToken(leerCookie(request));
      if (!sesion) {
        if (ruta === '/sesion') return json({ activa: false, configurada: true, nube: true });
        return error('Sesión caducada. Vuelve a entrar.', 401);
      }
      return comercial(env, sesion.e).fetch(request);
    } catch (e) {
      console.error(e);
      return error('Error interno. Inténtalo de nuevo.', 500);
    }
  },
};

// ───────────────────────── Durable Object: un comercial ─────────────────────────
export class Comercial extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    aplicarEnv(env);
    this.env = env;
    this.db = new AdaptadorDO(ctx.storage);
    // Al despertar: tablas nuevas y cambios de versiones anteriores (todo es "si no existe").
    if (this.existe()) this.prepararTablas();
  }

  /** ¿Este objeto tiene ya una cuenta creada? (no escribe nada si no existe) */
  existe() {
    return !!this.db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'cuenta'").get()
      && !!this.db.prepare('SELECT 1 AS ok FROM cuenta WHERE id = 1').get();
  }

  cuenta() {
    return this.db.prepare('SELECT * FROM cuenta WHERE id = 1').get();
  }

  prepararTablas() {
    prepararEsquema(this.db);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cuenta (
        id INTEGER PRIMARY KEY CHECK (id = 1), email TEXT NOT NULL, nombre TEXT NOT NULL,
        sal TEXT NOT NULL, hash TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, creada INTEGER NOT NULL,
        fallos INTEGER NOT NULL DEFAULT 0, fallos_desde INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS copias_auto (
        id TEXT PRIMARY KEY, tipo TEXT NOT NULL, creada INTEGER NOT NULL, contactos INTEGER NOT NULL,
        bytes INTEGER NOT NULL, datos BLOB NOT NULL
      );
    `);
  }

  async token(c) {
    const datos = b64u.a(te.encode(JSON.stringify({ e: c.email, v: c.version, x: Date.now() + DURACION_SESION })));
    return `${datos}.${await hmac(this.env.SESSION_SECRET, datos)}`;
  }

  /** Devuelve la cuenta si la cookie es válida (firma, versión de contraseña y caducidad). */
  async sesion(request) {
    if (!this.existe()) return null;
    const t = leerCookie(request);
    const [datos, firma] = String(t || '').split('.');
    if (!datos || !firma || !iguales(firma, await hmac(this.env.SESSION_SECRET, datos))) return null;
    const p = leerToken(t);
    const c = this.cuenta();
    if (!p || p.e !== c.email || p.v !== c.version || !(p.x > Date.now())) return null;
    return c;
  }

  async programar() {
    if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + CADA);
  }

  // ── cuentas ──
  async registrar({ email, nombre, password }) {
    nombre = String(nombre || '').trim().slice(0, 60);
    if (!nombre) return error('Escribe tu nombre');
    if (String(password || '').length < 8) return error('La contraseña debe tener al menos 8 caracteres');
    if (this.existe()) return error('Ya hay una cuenta con ese email. Pulsa «Ya tengo cuenta» y entra con tu contraseña.', 409);
    this.prepararTablas();
    const { sal, hash } = await hashPassword(String(password));
    this.db.prepare('INSERT INTO cuenta (id, email, nombre, sal, hash, creada) VALUES (1, ?, ?, ?, ?, ?)').run(email, nombre, sal, hash, Date.now());
    await conDb(this.db, async () => {
      guardarAjustes({ mi_nombre: nombre.split(/\s+/)[0] });
      await tick();
    });
    await this.programar();
    return json({ ok: true }, 201, { 'set-cookie': cookieSesion(await this.token(this.cuenta())) });
  }

  async login({ password }) {
    const mal = () => error('Email o contraseña incorrectos', 401);
    if (!this.existe()) return mal();
    const c = this.cuenta();
    const ahora = Date.now();
    if (c.fallos >= 8 && ahora - c.fallos_desde < 15 * 60_000) return error('Demasiados intentos. Espera 15 minutos.', 429);
    const { hash } = await hashPassword(String(password || ''), c.sal);
    if (!iguales(hash, c.hash)) {
      const reinicio = ahora - c.fallos_desde >= 15 * 60_000;
      this.db.prepare('UPDATE cuenta SET fallos = ?, fallos_desde = ? WHERE id = 1').run(reinicio ? 1 : c.fallos + 1, reinicio ? ahora : c.fallos_desde);
      return mal();
    }
    this.db.prepare('UPDATE cuenta SET fallos = 0 WHERE id = 1').run();
    await this.programar();
    return json({ ok: true }, 200, { 'set-cookie': cookieSesion(await this.token(c)) });
  }

  async cambiarPassword(c, nueva) {
    if (String(nueva || '').length < 8) return error('La contraseña debe tener al menos 8 caracteres');
    const { sal, hash } = await hashPassword(String(nueva));
    this.db.prepare('UPDATE cuenta SET sal = ?, hash = ?, version = version + 1, fallos = 0 WHERE id = 1').run(sal, hash);
    return this.cuenta();
  }

  // ── copias automáticas ──
  async guardarCopia(tipo, now = Date.now()) {
    return conDb(this.db, async () => {
      const datos = exportarDatos(now);
      const gz = await comprimir(JSON.stringify(datos));
      if (gz.byteLength > MAX_COPIA) throw new Error('La copia es demasiado grande para guardarla en la nube; descárgala.');
      const id = tipo === 'diaria' ? fechaLocal(now) : `antes-${now}`;
      this.db.prepare('INSERT OR REPLACE INTO copias_auto (id, tipo, creada, contactos, bytes, datos) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, tipo, now, datos.contactos.length, gz.byteLength, gz);
      const guardar = tipo === 'diaria' ? COPIAS_DIARIAS : 3;
      this.db.prepare('DELETE FROM copias_auto WHERE tipo = ? AND id NOT IN (SELECT id FROM copias_auto WHERE tipo = ? ORDER BY creada DESC LIMIT ?)').run(tipo, tipo, guardar);
      return id;
    });
  }

  async copiaDiaria(now = Date.now()) {
    if (this.db.prepare('SELECT 1 AS ok FROM copias_auto WHERE id = ?').get(fechaLocal(now))) return;
    try {
      await this.guardarCopia('diaria', now);
      this.db.prepare("DELETE FROM sistema WHERE clave = 'copia_error'").run();
    } catch (e) {
      this.db.prepare("INSERT OR REPLACE INTO sistema (clave, valor) VALUES ('copia_error', ?)").run(JSON.stringify(e.message));
    }
  }

  listaCopias() {
    const err = this.db.prepare("SELECT valor FROM sistema WHERE clave = 'copia_error'").get();
    return {
      copias: this.db.prepare('SELECT id, tipo, creada, contactos, bytes FROM copias_auto ORDER BY creada DESC').all(),
      error: err ? JSON.parse(err.valor) : null,
    };
  }

  async leerCopia(id) {
    const fila = this.db.prepare('SELECT datos FROM copias_auto WHERE id = ?').get(String(id));
    if (!fila) return null;
    return JSON.parse(await descomprimir(fila.datos));
  }

  async recuperar(copia) {
    validarDatos(copia);
    await this.guardarCopia('antes'); // por si se arrepiente: copia de lo que había justo antes
    return conDb(this.db, async () => {
      const n = restaurarDatos(copia);
      await tick();
      return n;
    });
  }

  // ── alarma: cada 5 minutos ──
  async alarm() {
    if (!this.existe()) return;
    try {
      await conDb(this.db, () => tick());
      await this.copiaDiaria();
    } finally {
      await this.ctx.storage.setAlarm(Date.now() + CADA);
    }
  }

  // ── peticiones ──
  async fetch(request) {
    const url = new URL(request.url);
    const ruta = url.pathname.replace(/^\/api/, '');
    const metodo = request.method;
    try {
      if (ruta === '/registro') return await this.registrar(await request.json());
      if (ruta === '/login') return await this.login(await request.json());
      if (ruta === '/admin/restablecer' && request.headers.get('x-admin')) {
        if (!this.existe()) return error('No hay ninguna cuenta con ese email', 404);
        const { nueva } = await request.json();
        await this.cambiarPassword(this.cuenta(), nueva);
        return json({ ok: true });
      }

      if (ruta === '/admin/borrar' && request.headers.get('x-admin')) {
        if (!this.existe()) return error('No hay ninguna cuenta con ese email', 404);
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
        return json({ ok: true });
      }
      const c = await this.sesion(request);
      if (!c) {
        if (ruta === '/sesion') return json({ activa: false, configurada: true, nube: true }, 200, { 'set-cookie': cookieBorrar() });
        return error('Sesión caducada. Vuelve a entrar.', 401);
      }
      await this.programar();
      const cuerpo = metodo === 'GET' ? undefined : await request.json().catch(() => ({}));

      if (ruta === '/sesion') return json({ activa: true, configurada: true, nube: true, email: c.email, nombre: c.nombre });
      if (ruta === '/password' && metodo === 'POST') {
        const { hash } = await hashPassword(String(cuerpo.actual || ''), c.sal);
        if (!iguales(hash, c.hash)) return error('La contraseña actual no es correcta');
        const nueva = await this.cambiarPassword(c, cuerpo.nueva);
        if (nueva instanceof Response) return nueva;
        return json({ ok: true }, 200, { 'set-cookie': cookieSesion(await this.token(nueva)) }); // este móvil sigue dentro
      }
      if (ruta === '/copias' && metodo === 'GET') return json(this.listaCopias());
      if (ruta === '/copias' && metodo === 'POST') {
        try {
          await this.guardarCopia('diaria');
        } catch (e) {
          return error(e.message);
        }
        return json(this.listaCopias());
      }
      let m = ruta.match(/^\/copias\/([\w-]+)$/);
      if (m && metodo === 'GET') {
        const copia = await this.leerCopia(m[1]);
        if (!copia) return error('Esa copia ya no existe', 404);
        return json(copia, 200, { 'content-disposition': `attachment; filename="copia-contactos-${m[1]}.json"` });
      }
      m = ruta.match(/^\/copias\/([\w-]+)\/recuperar$/);
      if (m && metodo === 'POST') {
        const copia = await this.leerCopia(m[1]);
        if (!copia) return error('Esa copia ya no existe', 404);
        return json({ ok: true, contactos: await this.recuperar(copia) });
      }
      if (ruta === '/recuperar' && metodo === 'POST') {
        try {
          return json({ ok: true, contactos: await this.recuperar(cuerpo) });
        } catch (e) {
          return error(e.message);
        }
      }
      // Resto de rutas: las mismas de la versión con servidor (src/routes/api.js).
      return await conDb(this.db, async () => {
        const r = await api.atender(metodo, ruta + url.search, cuerpo);
        if (metodo !== 'GET' && r.status < 400) await tick(); // la cola y los seguimientos se recalculan al momento
        if (ruta === '/ajustes' && metodo === 'GET' && r.cuerpo) {
          r.cuerpo.cuenta = { email: c.email, nombre: c.nombre };
          r.cuerpo.copias = this.listaCopias();
        }
        const cab = { 'cache-control': 'no-store', ...r.cabeceras };
        if (typeof r.cuerpo === 'string') return new Response(r.cuerpo, { status: r.status, headers: { 'content-type': 'text/plain; charset=utf-8', ...cab } });
        return json(r.cuerpo ?? {}, r.status, cab);
      });
    } catch (e) {
      console.error(e);
      return error('Error interno. Inténtalo de nuevo.', 500);
    }
  }
}

