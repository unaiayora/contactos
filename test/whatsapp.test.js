import './_preparar.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { config } from '../src/config.js';
import { iniciarDb, getDb, setSistema } from '../src/db.js';
import { limpiarCacheAjustes, guardarAjustes } from '../src/ajustes.js';
import { crearContacto, obtenerContacto, porTelefono } from '../src/contactos.js';
import { iniciarSeguimiento } from '../src/engine/seguimiento.js';
import { asegurarColaDelDia, progresoHoy } from '../src/engine/cola.js';
import { procesarWebhook, verificarFirma } from '../src/whatsapp/webhook.js';
import { procesarEnviosApi } from '../src/whatsapp/envios.js';
import { usarFetch } from '../src/whatsapp/cloud.js';
import { espiarNotificaciones } from '../src/push.js';
import { DIA, HORA } from '../src/time.js';

const T0 = Date.UTC(2026, 11, 15, 10, 0); // martes 11:00 Madrid
let avisos = [];

beforeEach(() => {
  iniciarDb(':memory:');
  limpiarCacheAjustes();
  avisos = [];
  espiarNotificaciones((n) => avisos.push(n));
  config.wa.token = '';
  config.wa.phoneNumberId = '';
});

const envolver = (field, value) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: 'WABA', changes: [{ field, value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '34911000000', phone_number_id: 'PNID' }, ...value } }] }],
});

const entrante = (from, texto, id, ts, nombre = '') =>
  envolver('messages', {
    contacts: [{ wa_id: from, profile: { name: nombre } }],
    messages: [{ from, id, timestamp: String(Math.floor(ts / 1000)), type: 'text', text: { body: texto } }],
  });

test('verifica la firma HMAC de Meta', () => {
  const cuerpo = Buffer.from('{"a":1}');
  const firma = 'sha256=' + crypto.createHmac('sha256', 'app-secret-prueba').update(cuerpo).digest('hex');
  assert.equal(verificarFirma(cuerpo, firma), true);
  assert.equal(verificarFirma(cuerpo, 'sha256=' + '0'.repeat(64)), false);
  assert.equal(verificarFirma(cuerpo, undefined), false);
});

test('mensaje entrante de un número nuevo crea el contacto y pide decisión', () => {
  procesarWebhook(entrante('34655000111', 'Hola, me pasó tu número Juan', 'wamid.A', T0, 'Marta Gil'), T0);
  const c = porTelefono('34655000111');
  assert.equal(c.nombre, 'Marta Gil');
  assert.equal(c.decision_motivo, 'nuevo_contacto');
  assert.equal(c.ultimo_entrante, T0 - (T0 % 1000));
  assert.ok(avisos.some((a) => /Nuevo contacto: Marta Gil/.test(a.titulo)));
  // Reintento del mismo webhook: no duplica
  procesarWebhook(entrante('34655000111', 'Hola, me pasó tu número Juan', 'wamid.A', T0, 'Marta Gil'), T0);
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM mensajes').get().n, 1);
});

test('respuesta en Seguimiento para el piloto automático y la conversación reabierta vuelve a esperar', () => {
  const c = crearContacto({ nombre: 'Sara', telefono: '34655000222' }, T0);
  iniciarSeguimiento(c.id, T0);
  procesarWebhook(entrante('34655000222', 'Vale, ¿qué necesitas?', 'wamid.B', T0 + HORA), T0 + HORA);
  assert.equal(obtenerContacto(c.id).seg_estado, 'respondido');
  assert.equal(getDb().prepare("SELECT COUNT(*) AS n FROM tareas WHERE estado = 'pendiente'").get().n, 0);
  assert.ok(avisos.some((a) => /Sara ha respondido/.test(a.titulo)));
});

test('"BAJA" da de baja al contacto', () => {
  const c = crearContacto({ nombre: 'Leo', telefono: '34655000333' }, T0);
  iniciarSeguimiento(c.id, T0);
  procesarWebhook(entrante('34655000333', 'Baja', 'wamid.C', T0), T0);
  assert.equal(obtenerContacto(c.id).lista, 'baja');
  assert.equal(getDb().prepare("SELECT COUNT(*) AS n FROM tareas WHERE estado = 'pendiente'").get().n, 0);
});

test('mensaje que él envía desde el móvil (eco) confirma la tarea pendiente y cuenta para el objetivo', () => {
  guardarAjustes({ objetivo_diario: 3 });
  const c = crearContacto({ nombre: 'Rosa', telefono: '34655000444', ultimo_contacto: T0 - 200 * DIA }, T0);
  asegurarColaDelDia(T0);
  assert.equal(progresoHoy(T0).pendientes, 1);
  procesarWebhook(
    envolver('smb_message_echoes', {
      message_echoes: [{ from: '34911000000', to: '34655000444', id: 'wamid.E', timestamp: String(Math.floor((T0 + HORA) / 1000)), type: 'text', text: { body: 'Hola Rosa!' } }],
    }),
    T0 + HORA,
  );
  assert.equal(progresoHoy(T0 + HORA).hechos, 1);
  const m = getDb().prepare('SELECT * FROM mensajes WHERE contacto_id = ?').get(c.id);
  assert.equal(m.wamid, 'wamid.E');
  assert.equal(m.canal, 'movil');
});

test('historial y agenda sincronizados rellenan el último contacto', () => {
  const ts = Math.floor((T0 - 40 * DIA) / 1000);
  procesarWebhook(
    envolver('smb_app_state_sync', {
      state_sync: [{ type: 'contact', contact: { full_name: 'Pepe Ruiz', first_name: 'Pepe', phone_number: '34655000555' }, action: 'add', metadata: { timestamp: '1' } }],
    }),
    T0,
  );
  procesarWebhook(
    envolver('history', {
      history: [{
        metadata: { phase: 1, chunk_order: 1, progress: 50 },
        threads: [{ id: '34655000555', messages: [
          { from: '34655000555', id: 'h1', timestamp: String(ts), type: 'text', text: { body: 'hola' }, history_context: { status: 'READ' } },
          { from: '34911000000', id: 'h2', timestamp: String(ts + 60), type: 'text', text: { body: 'buenas' }, history_context: { status: 'READ' } },
        ] }],
      }],
    }),
    T0,
  );
  const c = porTelefono('34655000555');
  assert.equal(c.nombre, 'Pepe Ruiz');
  assert.equal(c.ultimo_entrante, ts * 1000);
  assert.equal(c.ultimo_saliente, (ts + 60) * 1000);
  assert.equal(c.decision_motivo, null, 'el historial no genera avisos');
  assert.equal(avisos.length, 0);
});

test('envío automático por la API con plantilla, pausa entre envíos y estados', async () => {
  config.wa.token = 'TOKEN';
  config.wa.phoneNumberId = 'PNID';
  getDb().prepare("UPDATE plantillas SET api_nombre = 'seguimiento_1' WHERE tipo = 'seguimiento'").run();
  const llamadas = [];
  usarFetch(async (url, opts) => {
    llamadas.push({ url, body: JSON.parse(opts.body) });
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.api${llamadas.length}` }] }) };
  });
  const a = crearContacto({ nombre: 'Juan García', telefono: '34655000666' }, T0);
  const b = crearContacto({ nombre: 'Lola', telefono: '34655000777' }, T0);
  iniciarSeguimiento(a.id, T0);
  iniciarSeguimiento(b.id, T0);
  const r1 = await procesarEnviosApi(T0);
  assert.equal(r1.ok, true);
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].url, 'https://graph.facebook.com/v27.0/PNID/messages');
  assert.deepEqual(llamadas[0].body.template, {
    name: 'seguimiento_1',
    language: { code: 'es' },
    components: [{ type: 'body', parameters: [{ type: 'text', text: 'Juan' }] }],
  });
  // Pausa anti-bloqueo: no envía el segundo enseguida
  assert.equal(await procesarEnviosApi(T0 + 1000), null);
  const r2 = await procesarEnviosApi(T0 + 10 * 60_000);
  assert.equal(r2.ok, true);
  assert.equal(obtenerContacto(a.id).seg_paso, 1);
  // Estado de entrega
  procesarWebhook(envolver('messages', { statuses: [{ id: 'wamid.api1', status: 'read', timestamp: '1', recipient_id: '34655000666' }] }), T0);
  procesarWebhook(envolver('messages', { statuses: [{ id: 'wamid.api1', status: 'delivered', timestamp: '2', recipient_id: '34655000666' }] }), T0);
  assert.equal(getDb().prepare("SELECT estado FROM mensajes WHERE wamid = 'wamid.api1'").get().estado, 'read');
  // Fuera de horario no envía
  setSistema('api_proximo_envio', 0);
  iniciarSeguimiento(crearContacto({ nombre: 'Noche', telefono: '34655000888' }, T0).id, T0);
  assert.equal(await procesarEnviosApi(Date.UTC(2026, 11, 15, 22, 0)), null);
});

test('si la API falla, la tarea pasa a envío con un toque', async () => {
  config.wa.token = 'TOKEN';
  config.wa.phoneNumberId = 'PNID';
  getDb().prepare("UPDATE plantillas SET api_nombre = 'seg' WHERE tipo = 'seguimiento'").run();
  usarFetch(async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'Template not approved', code: 132001 } }) }));
  const a = crearContacto({ nombre: 'Ana', telefono: '34655000999' }, T0);
  iniciarSeguimiento(a.id, T0);
  await procesarEnviosApi(T0);
  setSistema('api_proximo_envio', 0);
  await procesarEnviosApi(T0 + 5 * 60_000);
  const t = getDb().prepare("SELECT * FROM tareas WHERE contacto_id = ? AND estado = 'pendiente'").get(a.id);
  assert.equal(t.canal, 'enlace');
  assert.match(t.error, /Template not approved/);
});

test('sin nombre no se usa la API (la plantilla necesita {{1}})', () => {
  config.wa.token = 'TOKEN';
  config.wa.phoneNumberId = 'PNID';
  getDb().prepare("UPDATE plantillas SET api_nombre = 'seg' WHERE tipo = 'seguimiento'").run();
  const a = crearContacto({ nombre: '', telefono: '34655001000' }, T0);
  iniciarSeguimiento(a.id, T0);
  assert.equal(getDb().prepare('SELECT canal FROM tareas WHERE contacto_id = ?').get(a.id).canal, 'enlace');
});
