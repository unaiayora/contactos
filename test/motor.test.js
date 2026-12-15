import './_preparar.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarDb, getDb } from '../src/db.js';
import { limpiarCacheAjustes, guardarAjustes } from '../src/ajustes.js';
import { normalizarTelefono, formatearTelefono } from '../src/phone.js';
import { renderizar } from '../src/plantillas.js';
import { siguienteMomentoEnvio, fechaLocal, partes, DIA, HORA } from '../src/time.js';
import { getAjustes } from '../src/ajustes.js';
import { crearContacto, obtenerContacto } from '../src/contactos.js';
import {
  iniciarSeguimiento, procesarSeguimientos, marcarEnviada, registrarRespuesta, procesarFinConversacion,
  decidir, saltarTarea, deshacerTarea, marcarHablado,
} from '../src/engine/seguimiento.js';
import { asegurarColaDelDia, progresoHoy, contarElegibles } from '../src/engine/cola.js';
import { espiarNotificaciones } from '../src/push.js';

// Martes 15/12/2026 a las 11:00 (hora de Madrid = UTC+1)
const T0 = Date.UTC(2026, 11, 15, 10, 0);
let avisos = [];

beforeEach(() => {
  iniciarDb(':memory:');
  limpiarCacheAjustes();
  avisos = [];
  espiarNotificaciones((n) => avisos.push(n));
});

const pendientes = (contactoId, tipo) =>
  getDb().prepare("SELECT * FROM tareas WHERE contacto_id = ? AND estado = 'pendiente' AND tipo = ?").all(contactoId, tipo);

test('normaliza teléfonos españoles', () => {
  assert.equal(normalizarTelefono('600 11 22 33'), '34600112233');
  assert.equal(normalizarTelefono('+34 600-11-22-33'), '34600112233');
  assert.equal(normalizarTelefono('0034600112233'), '34600112233');
  assert.equal(normalizarTelefono('+44 7700 900123'), '447700900123');
  assert.equal(normalizarTelefono('123'), null);
  assert.equal(normalizarTelefono(''), null);
  assert.equal(formatearTelefono('34600112233'), '+34 600 11 22 33');
});

test('renderiza plantillas con y sin nombre', () => {
  const aj = { mi_nombre: 'Diego' };
  assert.equal(renderizar('Hola {nombre}, soy {mi_nombre}', { nombre: 'maría lópez' }, aj), 'Hola María, soy Diego');
  assert.equal(renderizar('Hola {nombre}, soy {mi_nombre}', { nombre: '' }, aj), 'Hola, soy Diego');
  assert.equal(renderizar('¡Buenas, {nombre}! Qué tal', { nombre: '' }, aj), '¡Buenas! Qué tal');
  assert.equal(renderizar('{nombre}, te escribo', { nombre: '' }, aj), 'Te escribo');
});

test('la ventana de envío salta fines de semana y noches', () => {
  const aj = getAjustes();
  const sabado = Date.UTC(2026, 11, 19, 10, 0);
  const sig = siguienteMomentoEnvio(sabado, aj);
  assert.equal(fechaLocal(sig), '2026-12-21');
  assert.equal(partes(sig).h, 10);
  const nocheMartes = Date.UTC(2026, 11, 15, 21, 30); // 22:30 Madrid
  assert.equal(fechaLocal(siguienteMomentoEnvio(nocheMartes, aj)), '2026-12-16');
  assert.equal(siguienteMomentoEnvio(T0, aj), T0);
});

test('Seguimiento: sin respuesta recorre los 5 pasos y pasa a Posible cliente', () => {
  const c = crearContacto({ nombre: 'Ana Pérez', telefono: '600000001' }, T0);
  iniciarSeguimiento(c.id, T0);
  let t = T0;
  for (let paso = 1; paso <= 5; paso++) {
    const tareas = pendientes(c.id, 'seguimiento');
    assert.equal(tareas.length, 1, `debe haber tarea en el paso ${paso}`);
    assert.equal(tareas[0].paso, paso);
    assert.equal(tareas[0].canal, 'enlace');
    if (paso === 1) assert.match(tareas[0].texto, /Hola Ana, soy Diego/);
    marcarEnviada(tareas[0].id, { now: t });
    // Antes de que pase el intervalo no se crea nada nuevo
    procesarSeguimientos(t + HORA);
    assert.equal(pendientes(c.id, 'seguimiento').length, 0);
    t += DIA;
    procesarSeguimientos(t);
  }
  const fin = obtenerContacto(c.id);
  assert.equal(fin.lista, 'posible');
  assert.equal(fin.seg_estado, null);
  assert.equal(pendientes(c.id, 'seguimiento').length, 0);
  const n = getDb().prepare("SELECT COUNT(*) AS n FROM mensajes WHERE contacto_id = ? AND direccion = 'saliente'").get(c.id).n;
  assert.equal(n, 5);
});

test('Seguimiento: si responde (marcado a mano) se para y pide decisión', () => {
  const c = crearContacto({ nombre: 'Luis', telefono: '600000002' }, T0);
  iniciarSeguimiento(c.id, T0);
  marcarEnviada(pendientes(c.id, 'seguimiento')[0].id, { now: T0 });
  procesarSeguimientos(T0 + DIA);
  assert.equal(pendientes(c.id, 'seguimiento').length, 1);
  registrarRespuesta(c.id, { now: T0 + DIA + HORA, origen: 'manual' });
  const r = obtenerContacto(c.id);
  assert.equal(r.seg_estado, 'decidir');
  assert.equal(r.decision_motivo, 'fin_conversacion');
  assert.equal(pendientes(c.id, 'seguimiento').length, 0, 'se cancela el siguiente mensaje');
  decidir(c.id, 'cliente', T0 + 2 * DIA);
  const d = obtenerContacto(c.id);
  assert.equal(d.lista, 'cliente');
  assert.equal(d.decision_motivo, null);
});

test('Seguimiento: respuesta por WhatsApp espera al fin de la conversación y avisa', () => {
  const c = crearContacto({ nombre: 'Eva', telefono: '600000003' }, T0);
  iniciarSeguimiento(c.id, T0);
  marcarEnviada(pendientes(c.id, 'seguimiento')[0].id, { now: T0 });
  registrarRespuesta(c.id, { now: T0 + HORA, origen: 'webhook', texto: 'Hola! sí, me interesa', wamid: 'w1' });
  assert.equal(obtenerContacto(c.id).seg_estado, 'respondido');
  assert.equal(avisos.length, 1);
  assert.match(avisos[0].titulo, /Eva ha respondido/);
  // A las 6 h aún no se pide decisión (ajuste por defecto: 12 h de silencio)
  assert.equal(procesarFinConversacion(T0 + 7 * HORA), 0);
  assert.equal(procesarFinConversacion(T0 + 14 * HORA), 1);
  assert.equal(obtenerContacto(c.id).seg_estado, 'decidir');
  assert.match(avisos.at(-1).titulo, /Qué hacemos con Eva/);
  // Seguir en seguimiento llevándolo él: sin piloto automático
  decidir(c.id, 'manual', T0 + DIA);
  procesarSeguimientos(T0 + 10 * DIA);
  assert.equal(pendientes(c.id, 'seguimiento').length, 0);
  // Reanudar el piloto automático: continúa por el paso 2
  decidir(c.id, 'reanudar', T0 + DIA);
  procesarSeguimientos(T0 + 3 * DIA);
  assert.equal(pendientes(c.id, 'seguimiento')[0].paso, 2);
});

test('Saltar y deshacer tareas', () => {
  const c = crearContacto({ nombre: 'Pau', telefono: '600000004' }, T0);
  iniciarSeguimiento(c.id, T0);
  const t1 = pendientes(c.id, 'seguimiento')[0];
  marcarEnviada(t1.id, { now: T0 });
  deshacerTarea(t1.id);
  assert.equal(pendientes(c.id, 'seguimiento').length, 1);
  assert.equal(obtenerContacto(c.id).seg_paso, 0);
  assert.equal(obtenerContacto(c.id).ultimo_contacto, null);
  saltarTarea(t1.id, T0);
  assert.equal(obtenerContacto(c.id).seg_paso, 1);
});

test('Cola diaria: elige a los de +3 meses, del más antiguo al más reciente, y cuenta el objetivo', () => {
  guardarAjustes({ objetivo_diario: 5 });
  const hace = (dias) => T0 - dias * DIA;
  const ids = [];
  ids.push(crearContacto({ nombre: 'Reciente', telefono: '611000001', ultimo_contacto: hace(10) }, T0).id);
  ids.push(crearContacto({ nombre: 'Cuatro meses', telefono: '611000002', ultimo_contacto: hace(120) }, T0).id);
  ids.push(crearContacto({ nombre: 'Un año', telefono: '611000003', ultimo_contacto: hace(365) }, T0).id);
  ids.push(crearContacto({ nombre: 'Sin fecha', telefono: '611000004' }, T0).id);
  ids.push(crearContacto({ nombre: 'Cliente', telefono: '611000005', lista: 'cliente', ultimo_contacto: hace(200) }, T0).id);
  ids.push(crearContacto({ nombre: 'Baja', telefono: '611000006', lista: 'baja', ultimo_contacto: hace(200) }, T0).id);
  for (let i = 0; i < 10; i++) crearContacto({ nombre: `Base ${i}`, telefono: `62200000${i}`, ultimo_contacto: hace(100 + i) }, T0);

  assert.equal(contarElegibles(T0), 13);
  assert.equal(asegurarColaDelDia(T0), 5);
  assert.equal(asegurarColaDelDia(T0 + HORA), 0, 'solo se genera una vez al día');
  const cola = getDb()
    .prepare("SELECT c.nombre FROM tareas t JOIN contactos c ON c.id = t.contacto_id WHERE t.tipo = 'reactivacion' ORDER BY t.id")
    .all()
    .map((r) => r.nombre);
  assert.deepEqual(cola.slice(0, 2), ['Sin fecha', 'Un año']);
  assert.ok(!cola.includes('Reciente') && !cola.includes('Cliente') && !cola.includes('Baja'));

  const primera = getDb().prepare("SELECT id FROM tareas WHERE tipo = 'reactivacion' ORDER BY id LIMIT 1").get();
  marcarEnviada(primera.id, { now: T0 + HORA });
  const p = progresoHoy(T0 + HORA);
  assert.equal(p.hechos, 1);
  assert.equal(p.faltan, 4);
  assert.equal(contarElegibles(T0 + HORA), 13 - 5, 'los de la cola y el ya enviado no cuentan');

  // Al día siguiente lo no hecho caduca y se genera una cola nueva
  asegurarColaDelDia(T0 + DIA);
  const caducadas = getDb().prepare("SELECT COUNT(*) AS n FROM tareas WHERE estado = 'caducado'").get().n;
  assert.equal(caducadas, 4);
  assert.equal(progresoHoy(T0 + DIA).pendientes, 5);
});

test('Hablar con alguien a mano cuenta para el objetivo y reinicia su reloj', () => {
  guardarAjustes({ objetivo_diario: 2 });
  const c = crearContacto({ nombre: 'Viejo', telefono: '633000001', ultimo_contacto: T0 - 200 * DIA }, T0);
  asegurarColaDelDia(T0);
  marcarHablado(c.id, T0 + HORA);
  assert.equal(progresoHoy(T0 + HORA).hechos, 1);
  assert.equal(obtenerContacto(c.id).ultimo_contacto, T0 + HORA);
});

test('Saltar «hablamos hace poco» saca al contacto 3 meses y la cola se rellena con otro', () => {
  guardarAjustes({ objetivo_diario: 1 });
  const a = crearContacto({ nombre: 'A', telefono: '655000001', ultimo_contacto: T0 - 300 * DIA }, T0);
  crearContacto({ nombre: 'B', telefono: '655000002', ultimo_contacto: T0 - 200 * DIA }, T0);
  asegurarColaDelDia(T0);
  const tA = pendientes(a.id, 'reactivacion')[0];
  saltarTarea(tA.id, T0 + HORA, { motivo: 'reciente' });
  assert.equal(obtenerContacto(a.id).ultimo_contacto, T0 + HORA);
  assert.equal(progresoHoy(T0 + HORA).hechos, 0, 'no cuenta para el objetivo');
  asegurarColaDelDia(T0 + HORA);
  const cola = getDb().prepare("SELECT c.nombre FROM tareas t JOIN contactos c ON c.id = t.contacto_id WHERE t.estado = 'pendiente'").all().map((r) => r.nombre);
  assert.deepEqual(cola, ['B']);
  assert.equal(contarElegibles(T0 + 2 * DIA), 0, 'A no vuelve a salir');
});

test('Cola: no se genera en fin de semana', () => {
  crearContacto({ nombre: 'X', telefono: '644000001' }, T0);
  const sabado = Date.UTC(2026, 11, 19, 10, 0);
  assert.equal(asegurarColaDelDia(sabado), 0);
});
