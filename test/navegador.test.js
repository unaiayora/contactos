// Prueba la versión "sin servidor" (la que se publica en GitHub Pages): el mismo motor y las mismas
// rutas, pero con sql.js y los módulos de nav/ en lugar de node:sqlite, Express y Web Push.
// Se sustituyen los módulos igual que hace el import map de la web.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const raiz = new URL('../', import.meta.url);
const u = (p) => new URL(p, raiz).href;
const MAPA = {
  [u('src/db.js')]: u('nav/db.js'),
  [u('src/config.js')]: u('nav/config.js'),
  [u('src/push.js')]: u('nav/push.js'),
  [u('src/copia.js')]: u('nav/copia.js'),
};
registerHooks({
  resolve(especificador, contexto, siguiente) {
    if (especificador === 'express' && contexto.parentURL?.startsWith(u('src/'))) return { url: u('nav/express.js'), shortCircuit: true };
    const r = siguiente(especificador, contexto);
    return MAPA[r.url] ? { ...r, url: MAPA[r.url] } : r;
  },
});

const { default: initSqlJs } = await import('sql.js');
const servidor = await import('../nav/servidor.js');
const rutaWasm = fileURLToPath(new URL('node_modules/sql.js/dist/', raiz));
await servidor.arrancar({ cargarSql: initSqlJs, rutaWasm });

test('versión del móvil: bienvenida, contactos, cola, saltar y copia', async () => {
  const { pedir, descargar, recuperar } = servidor;
  assert.deepEqual(await pedir('GET', '/sesion'), { activa: true, configurada: false, local: true });
  await pedir('POST', '/configurar', { nombre: 'Diego' });
  assert.equal((await pedir('GET', '/sesion')).configurada, true);

  const nuevo = await pedir('POST', '/contactos', { nombre: 'Laura Pérez', telefono: '699 55 44 33', lista: 'seguimiento' });
  assert.match(nuevo.tarea.texto, /Hola Laura, soy Diego/);
  assert.match(nuevo.tarea.enlace, /wa\.me\/34699554433/);

  const csv = 'nombre;telefono\n' + Array.from({ length: 30 }, (_, i) => `Persona ${i};6110000${String(i).padStart(2, '0')}`).join('\n');
  const imp = await pedir('POST', '/importar', { formato: 'csv', contenido: csv, lista: 'posible' });
  assert.equal(imp.creados, 30);

  const hoy = await pedir('GET', '/hoy');
  assert.equal(hoy.totalContactos, 31);
  if (hoy.progreso.laborable) {
    assert.ok(hoy.reactivacion.length > 0);
    const t = hoy.reactivacion[0];
    await pedir('POST', `/tareas/${t.id}/saltar`, { motivo: 'reciente' });
    const c = await pedir('GET', `/contactos/${t.contacto.id}`);
    assert.ok(c.contacto.ultimo_contacto > Date.now() - 60_000);
  }
  await assert.rejects(() => pedir('POST', '/contactos', { telefono: '123' }), /tel/i);

  const csvOut = await descargar('/exportar/contactos.csv');
  assert.match(csvOut.nombre, /^contactos-.*\.csv$/);
  assert.match(csvOut.datos, /Laura Pérez/);

  const copia = await descargar('/exportar/copia');
  assert.ok(copia.datos.length > 1000);
  await pedir('DELETE', `/contactos/${nuevo.contacto.id}`);
  assert.equal((await pedir('GET', '/hoy')).totalContactos, 30);
  assert.equal(await recuperar(copia.datos), 31);
  assert.equal((await pedir('GET', '/hoy')).totalContactos, 31);
  await assert.rejects(() => recuperar(new TextEncoder().encode('no soy una base de datos')), /no es una copia/);
});
