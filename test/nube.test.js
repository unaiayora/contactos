// Prueba la versión en la nube (cf/worker.js) sin Cloudflare: el Durable Object usa un almacén
// falso con node:sqlite que imita storage.sql de Cloudflare, y se cambian los módulos igual que
// hace scripts/construir-nube.js.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import webpush from 'web-push';

const raiz = new URL('../', import.meta.url);
const u = (p) => new URL(p, raiz).href;
const MAPA = {
  [u('src/db.js')]: u('cf/db.js'),
  [u('src/config.js')]: u('cf/config.js'),
  [u('src/push.js')]: u('cf/push.js'),
  [u('src/copia.js')]: u('cf/copia.js'),
};
const DO_FALSO = 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
registerHooks({
  resolve(especificador, contexto, siguiente) {
    if (especificador === 'cloudflare:workers') return { url: DO_FALSO, shortCircuit: true };
    if (especificador === 'express') return { url: u('nav/express.js'), shortCircuit: true };
    const r = siguiente(especificador, contexto);
    return MAPA[r.url] ? { ...r, url: MAPA[r.url] } : r;
  },
});

const { default: worker, Comercial } = await import('../cf/worker.js');
const { espiarNotificaciones } = await import('../cf/push.js');

/** Imita ctx.storage de un Durable Object con SQLite. */
function almacen() {
  const db = new DatabaseSync(':memory:');
  let alarma = null;
  const valor = (v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v);
  return {
    sql: {
      exec(q, ...p) {
        const st = db.prepare(q);
        let filas = [];
        let escritas = 0;
        if (st.columns().length) filas = st.all(...p.map(valor));
        else escritas = Number(st.run(...p.map(valor)).changes);
        return { toArray: () => filas, one: () => filas[0], rowsWritten: escritas };
      },
    },
    transactionSync(fn) {
      db.exec('BEGIN');
      try {
        const r = fn();
        db.exec('COMMIT');
        return r;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    getAlarm: async () => alarma,
    setAlarm: async (t) => { alarma = t; },
    deleteAlarm: async () => { alarma = null; },
    deleteAll: async () => { for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) db.exec(`DROP TABLE "${name}"`); },
  };
}

const vapid = webpush.generateVAPIDKeys();
const objetos = new Map();
const env = {
  SESSION_SECRET: 'secreto-de-prueba-'.repeat(4),
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  ADMIN_CLAVE: 'clave-admin-de-prueba',
  ASSETS: { fetch: async () => new Response('app') },
  COMERCIAL: {
    idFromName: (n) => n,
    get: (id) => {
      if (!objetos.has(id)) objetos.set(id, new Comercial({ storage: almacen() }, env));
      return objetos.get(id);
    },
  },
};

async function pedir(metodo, ruta, { cuerpo, cookie, cabeceras = {} } = {}) {
  const r = await worker.fetch(new Request(`https://contactos.test/api${ruta}`, {
    method: metodo,
    headers: { ...(metodo !== 'GET' ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...cabeceras },
    body: metodo !== 'GET' ? JSON.stringify(cuerpo ?? {}) : undefined,
  }), env);
  const texto = await r.text();
  let datos;
  try { datos = JSON.parse(texto); } catch { datos = texto; }
  const sc = r.headers.get('set-cookie');
  return { status: r.status, datos, cookie: sc ? sc.split(';')[0] : null, cabeceras: r.headers };
}

const csv = (n, prefijo = '6') => 'nombre,telefono\n' + Array.from({ length: n }, (_, i) => `Cliente ${i},${prefijo}${String(i).padStart(8, '0')}`).join('\n');

test('cuentas: registro, entrar, errores y sesión', async () => {
  assert.deepEqual((await pedir('GET', '/sesion')).datos, { activa: false, configurada: true, nube: true });
  const reg = await pedir('POST', '/registro', { cuerpo: { email: ' Diego@Ejemplo.ES ', nombre: 'Diego Pérez', password: 'clave-larga' } });
  assert.equal(reg.status, 201);
  assert.match(reg.cookie, /^sid=/);
  const s = await pedir('GET', '/sesion', { cookie: reg.cookie });
  assert.deepEqual(s.datos, { activa: true, configurada: true, nube: true, email: 'diego@ejemplo.es', nombre: 'Diego Pérez' });

  assert.equal((await pedir('POST', '/registro', { cuerpo: { email: 'diego@ejemplo.es', nombre: 'Otro', password: 'clave-larga' } })).status, 409);
  assert.equal((await pedir('POST', '/registro', { cuerpo: { email: 'no-es-email', nombre: 'x', password: 'clave-larga' } })).status, 400);
  assert.equal((await pedir('POST', '/registro', { cuerpo: { email: 'corta@ejemplo.es', nombre: 'x', password: 'corta' } })).status, 400);
  assert.equal((await pedir('POST', '/login', { cuerpo: { email: 'diego@ejemplo.es', password: 'mala-clave' } })).status, 401);
  assert.equal((await pedir('POST', '/login', { cuerpo: { email: 'nadie@ejemplo.es', password: 'clave-larga' } })).status, 401);
  assert.equal(objetos.get('nadie@ejemplo.es').existe(), false, 'un email sin cuenta no crea datos');
  const login = await pedir('POST', '/login', { cuerpo: { email: 'DIEGO@ejemplo.es', password: 'clave-larga' } });
  assert.equal(login.status, 200);

  // el nombre de los mensajes es el de pila
  const aj = await pedir('GET', '/ajustes', { cookie: login.cookie });
  assert.equal(aj.datos.ajustes.mi_nombre, 'Diego');
  assert.equal(aj.datos.cuenta.email, 'diego@ejemplo.es');
  assert.equal(aj.datos.estado.push, true);

  // sin sesión, cookie inventada o sin JSON: fuera
  assert.equal((await pedir('GET', '/hoy')).status, 401);
  const falsa = `sid=${Buffer.from(JSON.stringify({ e: 'diego@ejemplo.es', v: 1, x: Date.now() + 1e9 })).toString('base64url')}.firmafalsa`;
  assert.equal((await pedir('GET', '/hoy', { cookie: falsa })).status, 401);
  const r = await worker.fetch(new Request('https://contactos.test/api/contactos', { method: 'POST', headers: { cookie: login.cookie }, body: 'nombre=x' }), env);
  assert.equal(r.status, 415);
});

test('cada comercial ve solo sus datos', async () => {
  const a = (await pedir('POST', '/registro', { cuerpo: { email: 'ana@ejemplo.es', nombre: 'Ana', password: 'clave-de-ana' } })).cookie;
  const b = (await pedir('POST', '/registro', { cuerpo: { email: 'luis@ejemplo.es', nombre: 'Luis', password: 'clave-de-luis' } })).cookie;
  const imp = await pedir('POST', '/importar', { cookie: a, cuerpo: { formato: 'csv', contenido: csv(45), lista: 'reactivacion' } });
  assert.equal(imp.datos.creados, 45);
  await pedir('POST', '/contactos', { cookie: b, cuerpo: { nombre: 'Marta Ruiz', telefono: '699112233', lista: 'seguimiento' } });

  const ca = await pedir('GET', '/contactos', { cookie: a });
  const cb = await pedir('GET', '/contactos', { cookie: b });
  assert.equal(ca.datos.total, 45);
  assert.equal(cb.datos.total, 1);
  assert.equal(cb.datos.contactos[0].nombre, 'Marta Ruiz');

  const hoyA = await pedir('GET', '/hoy', { cookie: a });
  const hoyB = await pedir('GET', '/hoy', { cookie: b });
  assert.equal(hoyA.datos.totalContactos, 45);
  assert.equal(hoyB.datos.seguimiento.length, 1);
  assert.match(hoyB.datos.seguimiento[0].texto, /soy Luis/);
});

test('copias automáticas: diaria, recuperar y copia de antes', async () => {
  const c = (await pedir('POST', '/login', { cuerpo: { email: 'ana@ejemplo.es', password: 'clave-de-ana' } })).cookie;
  const obj = objetos.get('ana@ejemplo.es');

  // la alarma revisa, guarda la copia del día y se vuelve a programar
  await obj.ctx.storage.setAlarm(null);
  await obj.alarm();
  assert.ok((await obj.ctx.storage.getAlarm()) > Date.now());
  let lista = (await pedir('GET', '/copias', { cookie: c })).datos;
  assert.equal(lista.copias.length, 1);
  assert.equal(lista.copias[0].tipo, 'diaria');
  assert.equal(lista.copias[0].contactos, 45);
  await obj.alarm(); // la del día no se repite
  assert.equal((await pedir('GET', '/copias', { cookie: c })).datos.copias.length, 1);

  // descargar
  const desc = await pedir('GET', `/copias/${lista.copias[0].id}`, { cookie: c });
  assert.match(desc.cabeceras.get('content-disposition'), /copia-contactos-/);
  assert.equal(desc.datos.contactos.length, 45);

  // borrar algo y recuperar
  await pedir('DELETE', '/contactos/1', { cookie: c });
  assert.equal((await pedir('GET', '/contactos', { cookie: c })).datos.total, 44);
  const rec = await pedir('POST', `/copias/${lista.copias[0].id}/recuperar`, { cookie: c });
  assert.equal(rec.datos.contactos, 45);
  assert.equal((await pedir('GET', '/contactos', { cookie: c })).datos.total, 45);
  lista = (await pedir('GET', '/copias', { cookie: c })).datos;
  assert.ok(lista.copias.some((x) => x.tipo === 'antes' && x.contactos === 44), 'se guarda cómo estaba antes de recuperar');

  // recuperar desde un archivo descargado
  const archivo = (await pedir('GET', '/exportar/copia.json', { cookie: c })).datos;
  await pedir('DELETE', '/contactos/2', { cookie: c });
  assert.equal((await pedir('POST', '/recuperar', { cookie: c, cuerpo: archivo })).datos.contactos, 45);
  assert.equal((await pedir('POST', '/recuperar', { cookie: c, cuerpo: { cualquier: 'cosa' } })).status, 400);
});

test('contraseña: cambiarla cierra las otras sesiones; restablecer con la clave de administración', async () => {
  const vieja = (await pedir('POST', '/login', { cuerpo: { email: 'luis@ejemplo.es', password: 'clave-de-luis' } })).cookie;
  assert.equal((await pedir('POST', '/password', { cookie: vieja, cuerpo: { actual: 'mal', nueva: 'nueva-clave-1' } })).status, 400);
  const cambio = await pedir('POST', '/password', { cookie: vieja, cuerpo: { actual: 'clave-de-luis', nueva: 'nueva-clave-1' } });
  assert.equal(cambio.status, 200);
  assert.equal((await pedir('GET', '/sesion', { cookie: vieja })).datos.activa, false);
  assert.equal((await pedir('GET', '/sesion', { cookie: cambio.cookie })).datos.activa, true, 'el móvil que la cambia sigue dentro');

  assert.equal((await pedir('POST', '/admin/restablecer', { cuerpo: { email: 'luis@ejemplo.es', nueva: 'otra-clave-2' } })).status, 401);
  const adm = await pedir('POST', '/admin/restablecer', { cuerpo: { email: 'luis@ejemplo.es', nueva: 'otra-clave-2' }, cabeceras: { authorization: 'Bearer clave-admin-de-prueba' } });
  assert.equal(adm.status, 200);
  assert.equal((await pedir('POST', '/login', { cuerpo: { email: 'luis@ejemplo.es', password: 'otra-clave-2' } })).status, 200);
  // sus datos siguen ahí
  const c = (await pedir('POST', '/login', { cuerpo: { email: 'luis@ejemplo.es', password: 'otra-clave-2' } })).cookie;
  assert.equal((await pedir('GET', '/contactos', { cookie: c })).datos.total, 1);

  // borrar la cuenta (solo administración)
  const borrar = (cab) => pedir('POST', '/admin/borrar', { cuerpo: { email: 'luis@ejemplo.es' }, cabeceras: cab });
  assert.equal((await borrar({})).status, 401);
  assert.equal((await borrar({ authorization: 'Bearer clave-admin-de-prueba' })).status, 200);
  assert.equal((await pedir('POST', '/login', { cuerpo: { email: 'luis@ejemplo.es', password: 'otra-clave-2' } })).status, 401);
});

test('avisos: suscribir el móvil y prueba de notificación', async () => {
  const c = (await pedir('POST', '/login', { cuerpo: { email: 'ana@ejemplo.es', password: 'clave-de-ana' } })).cookie;
  assert.equal((await pedir('GET', '/push/clave', { cookie: c })).datos.clave, vapid.publicKey);
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'BPq', auth: 'a1' } };
  assert.equal((await pedir('POST', '/push/suscribir', { cookie: c, cuerpo: sub })).status, 200);
  assert.equal((await pedir('GET', '/ajustes', { cookie: c })).datos.estado.dispositivos, 1);
  const vistos = [];
  espiarNotificaciones((n) => vistos.push(n));
  try {
    await pedir('POST', '/push/prueba', { cookie: c });
  } finally {
    espiarNotificaciones(null);
  }
  assert.equal(vistos.length, 1);
  assert.match(vistos[0].titulo, /Notificaciones activadas/);
});

test('la app y la guía se sirven como archivos estáticos', async () => {
  const r = await worker.fetch(new Request('https://contactos.test/'), env);
  assert.equal(await r.text(), 'app');
});

test('Mi ley de ventas y estudios de factura', async () => {
  const c = (await pedir('POST', '/registro', { cuerpo: { email: 'ley@ejemplo.es', nombre: 'Diego', password: 'clave-de-ley' } })).cookie;
  assert.equal((await pedir('PUT', '/ley/dias/2026-12-01', { cookie: c, cuerpo: { v: 20, f: 6, d: 2, df: 1 } })).status, 200);
  assert.equal((await pedir('PUT', '/ley/dias/mal', { cookie: c, cuerpo: { v: 1 } })).status, 400);
  const imp = await pedir('POST', '/ley/importar', { cookie: c, cuerpo: { app: 'mi-ley-de-ventas', version: 1, days: { '2026-11-30': { v: 10, f: 3, d: 1, df: 0 }, malo: { v: 1 } } } });
  assert.equal(imp.datos.dias, 1);
  const { dias } = (await pedir('GET', '/ley/dias', { cookie: c })).datos;
  assert.deepEqual(dias['2026-12-01'], { v: 20, f: 6, d: 2, df: 1 });
  assert.deepEqual(dias['2026-11-30'], { v: 10, f: 3, d: 1, df: 0 });
  // poner todo a 0 borra el día
  await pedir('PUT', '/ley/dias/2026-11-30', { cookie: c, cuerpo: { v: 0 } });
  assert.equal((await pedir('GET', '/ley/dias', { cookie: c })).datos.dias['2026-11-30'], undefined);

  // objetivo de 30 y nombre limpio en los mensajes
  const n = await pedir('POST', '/contactos', { cookie: c, cuerpo: { nombre: 'PC Victor Grancasa', telefono: '611223344', lista: 'seguimiento' } });
  assert.match(n.datos.tarea.texto, /^Hola Victor, soy Diego/);
  assert.equal((await pedir('GET', '/ajustes', { cookie: c })).datos.ajustes.objetivo_diario, 30);

  // tarifas y estudio guardado
  const aj = await pedir('PUT', '/ajustes', { cookie: c, cuerpo: { tarifas: [{ nombre: 'Mi tarifa', potencia: [0.08, 0.03], energia: [0.12, 0.12, 0.12] }] } });
  assert.equal(aj.datos.ajustes.tarifas[0].nombre, 'Mi tarifa');
  assert.equal((await pedir('PUT', '/ajustes', { cookie: c, cuerpo: { tarifas: [{ nombre: '', potencia: [1], energia: [1] }] } })).status, 400);
  const e = await pedir('POST', '/analisis', { cookie: c, cuerpo: { contacto_id: n.datos.contacto.id, cliente: 'Victor', ahorro_anual: 300, datos: { factura: { dias: 30 } } } });
  assert.equal(e.status, 201);
  assert.equal((await pedir('GET', `/analisis?contacto=${n.datos.contacto.id}`, { cookie: c })).datos.analisis.length, 1);
  assert.equal((await pedir('GET', `/analisis/${e.datos.analisis.id}`, { cookie: c })).datos.analisis.datos.factura.dias, 30);
  // y entra en la copia de seguridad
  const copia = (await pedir('GET', '/exportar/copia.json', { cookie: c })).datos;
  assert.equal(copia.analisis.length, 1);
  assert.equal(copia.dias.length, 1);
});
