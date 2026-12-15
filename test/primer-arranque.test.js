// Sin APP_PASSWORD: la contraseña se crea desde la app en el primer arranque.
process.env.SIN_ENV_FILE = '1';
delete process.env.APP_PASSWORD;
process.env.SESSION_SECRET = 'secreto-de-prueba';

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const { iniciarDb } = await import('../src/db.js');
const { crearApp } = await import('../src/server.js');
const { getAjustes } = await import('../src/ajustes.js');

let servidor;
let base;
let cookie = '';
before(async () => {
  iniciarDb(':memory:');
  servidor = crearApp().listen(0);
  await new Promise((r) => servidor.once('listening', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

const pedir = (ruta, { method = 'GET', body } = {}) =>
  fetch(base + ruta, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });

test('primer arranque: crear contraseña, entrar, cambiarla', async () => {
  let s = await (await pedir('/api/sesion')).json();
  assert.deepEqual(s, { activa: false, configurada: false });
  assert.equal((await pedir('/api/login', { method: 'POST', body: { password: 'loquesea' } })).status, 401);

  assert.equal((await pedir('/api/configurar', { method: 'POST', body: { password: 'corta' } })).status, 400);
  let r = await pedir('/api/configurar', { method: 'POST', body: { password: 'mi-clave-larga', nombre: 'Diego' } });
  assert.equal(r.status, 200);
  cookie = r.headers.get('set-cookie').split(';')[0];
  assert.equal(getAjustes().mi_nombre, 'Diego');
  s = await (await pedir('/api/sesion')).json();
  assert.deepEqual(s, { activa: true, configurada: true });

  // Nadie más puede "configurar" otra vez
  assert.equal((await pedir('/api/configurar', { method: 'POST', body: { password: 'otra-clave-larga' } })).status, 409);

  // Cambiar contraseña invalida la sesión anterior
  const vieja = cookie;
  assert.equal((await pedir('/api/password', { method: 'POST', body: { actual: 'mala', nueva: 'nueva-clave-1' } })).status, 401);
  r = await pedir('/api/password', { method: 'POST', body: { actual: 'mi-clave-larga', nueva: 'nueva-clave-1' } });
  assert.equal(r.status, 200);
  cookie = vieja;
  assert.equal((await pedir('/api/hoy')).status, 401);
  r = await pedir('/api/login', { method: 'POST', body: { password: 'nueva-clave-1' } });
  assert.equal(r.status, 200);
});

test('la guía es pública (sin contraseña)', async () => {
  for (const ruta of ['/guia', '/instalar']) {
    const r = await fetch(base + ruta);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Mete tus contactos de WhatsApp/);
  }
});
