import './_preparar.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { iniciarDb } from '../src/db.js';
import { crearApp } from '../src/server.js';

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

const pedir = (ruta, { method = 'GET', body, headers = {} } = {}) =>
  fetch(base + ruta, {
    method,
    headers: { 'Content-Type': 'application/json', cookie, ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

test('la API exige sesión', async () => {
  const r = await pedir('/api/hoy');
  assert.equal(r.status, 401);
});

test('login incorrecto y correcto', async () => {
  assert.equal((await pedir('/api/login', { method: 'POST', body: { password: 'mala' } })).status, 401);
  const r = await pedir('/api/login', { method: 'POST', body: { password: 'clave-de-prueba' } });
  assert.equal(r.status, 200);
  cookie = r.headers.get('set-cookie').split(';')[0];
  assert.ok(cookie.startsWith('sid='));
});

test('flujo completo por HTTP: alta en seguimiento, hoy, enviar, panel, ajustes', async () => {
  let r = await pedir('/api/contactos', { method: 'POST', body: { nombre: 'Carlos Ruiz', telefono: '600 123 456', lista: 'seguimiento' } });
  assert.equal(r.status, 201);
  const { contacto, tarea } = await r.json();
  assert.equal(contacto.lista, 'seguimiento');
  assert.match(tarea.enlace, /^https:\/\/wa\.me\/34600123456\?text=Hola%20Carlos/);

  r = await pedir('/api/contactos', { method: 'POST', body: { nombre: 'Otro', telefono: '+34600123456' } });
  assert.equal(r.status, 409);

  const hoy = await (await pedir('/api/hoy')).json();
  assert.equal(hoy.seguimiento.length, 1);
  assert.equal(hoy.modo, 'semi');

  r = await pedir(`/api/tareas/${tarea.id}/enviado`, { method: 'POST', body: {} });
  assert.equal(r.status, 200);
  const det = await (await pedir(`/api/contactos/${contacto.id}`)).json();
  assert.equal(det.mensajes.length, 1);
  assert.equal(det.contacto.seg_paso, 1);

  r = await pedir('/api/actividades', { method: 'POST', body: { tipo: 'contrato', importe: 120, contacto_id: contacto.id } });
  assert.equal(r.status, 201);
  const panel = await (await pedir('/api/panel')).json();
  assert.equal(panel.actividad.hoy.contrato, 1);

  r = await pedir('/api/ajustes', { method: 'PUT', body: { objetivo_diario: 35, hora_inicio: 21, hora_fin: 9 } });
  assert.equal(r.status, 400);
  r = await pedir('/api/ajustes', { method: 'PUT', body: { objetivo_diario: 35 } });
  assert.equal((await r.json()).ajustes.objetivo_diario, 35);

  r = await pedir('/api/importar', { method: 'POST', body: { formato: 'csv', contenido: 'nombre;telefono\nA;611111111\nB;622222222' } });
  assert.equal((await r.json()).creados, 2);

  const lista = await (await pedir('/api/contactos?q=611')).json();
  assert.equal(lista.total, 1);
});

test('webhook: verificación y firma', async () => {
  let r = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=verify-prueba&hub.challenge=12345`);
  assert.equal(await r.text(), '12345');
  r = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=malo&hub.challenge=1`);
  assert.equal(r.status, 403);
  const cuerpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
  r = await fetch(`${base}/webhook`, { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=mal' } });
  assert.equal(r.status, 401);
  const firma = 'sha256=' + crypto.createHmac('sha256', 'app-secret-prueba').update(cuerpo).digest('hex');
  r = await fetch(`${base}/webhook`, { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': firma } });
  assert.equal(r.status, 200);
});
