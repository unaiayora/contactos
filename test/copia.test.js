import './_preparar.js';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { iniciarDb, getDb } from '../src/db.js';
import { crearContacto } from '../src/contactos.js';
import { hacerCopia, restaurarCopia, usarFetchCopia, reiniciarEstadoCopia, estadoCopia } from '../src/copia.js';

// GitHub simulado: una release con archivos adjuntos.
const gh = { release: null, assets: [], sig: 1, fallar: false, llamadas: [] };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
usarFetchCopia(async (url, { method = 'GET', body, headers = {} } = {}) => {
  const u = new URL(url);
  gh.llamadas.push(`${method} ${u.host}${u.pathname}`);
  assert.equal(headers.Authorization, 'Bearer token-prueba');
  if (gh.fallar) return json({ message: 'Server Error' }, 500);
  const p = u.pathname;
  if (p === '/repos/yo/datos/releases/tags/copias') return gh.release ? json(gh.release) : json({ message: 'Not Found' }, 404);
  if (p === '/repos/yo/datos/releases' && method === 'POST') {
    gh.release = { id: 7, tag_name: JSON.parse(body).tag_name };
    return json(gh.release, 201);
  }
  if (u.host === 'uploads.github.com' && p === '/repos/yo/datos/releases/7/assets') {
    const a = { id: gh.sig++, name: u.searchParams.get('name'), datos: Buffer.from(body) };
    gh.assets.push(a);
    return json({ id: a.id, name: a.name }, 201);
  }
  if (p === '/repos/yo/datos/releases/7/assets') return json(gh.assets.map(({ id, name }) => ({ id, name })));
  const m = p.match(/^\/repos\/yo\/datos\/releases\/assets\/(\d+)$/);
  if (m && method === 'DELETE') {
    gh.assets = gh.assets.filter((a) => a.id !== Number(m[1]));
    return new Response(null, { status: 204 });
  }
  if (m) {
    const a = gh.assets.find((x) => x.id === Number(m[1]));
    return a ? new Response(a.datos, { headers: { 'content-type': 'application/octet-stream' } }) : json({}, 404);
  }
  return json({ message: `ruta no simulada ${p}` }, 404);
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copia-test-'));
before(() => {
  process.env.COPIA_GITHUB_TOKEN = 'token-prueba';
  process.env.COPIA_GITHUB_REPO = 'yo/datos';
  reiniciarEstadoCopia();
});

test('copia en GitHub: sube solo si hay cambios, guarda 5 y se recupera en un servidor nuevo', async () => {
  assert.equal(await restaurarCopia(path.join(dir, 'vacio.db')), 'sin-copias');

  iniciarDb(path.join(dir, 'a.db'));
  const T = Date.UTC(2026, 11, 16, 10);
  for (let i = 0; i < 7; i++) {
    crearContacto({ nombre: `Persona ${i}`, telefono: `61100000${i}` }, T);
    assert.equal(await hacerCopia({ now: T + i * 60_000 }), true);
  }
  assert.equal(await hacerCopia({ now: T + 10 * 60_000 }), false, 'sin cambios no sube nada');
  assert.equal(gh.assets.length, 5, 'se guardan las 5 últimas');
  assert.equal(estadoCopia().error, null);

  // Servidor nuevo sin disco: recupera la última copia con los 7 contactos.
  const b = path.join(dir, 'b', 'automatizador.db');
  const r = await restaurarCopia(b);
  assert.match(r, /^copia-20261216-1006/);
  iniciarDb(b);
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM contactos').get().n, 7);

  // Si ya hay base de datos local no se toca.
  assert.equal(await restaurarCopia(b), 'local');
});

test('si GitHub falla al arrancar, no se arranca vacío', async () => {
  gh.fallar = true;
  await assert.rejects(() => restaurarCopia(path.join(dir, 'c.db')), /GitHub 500/);
  crearContacto({ nombre: 'Otra', telefono: '622000001' });
  assert.equal(await hacerCopia(), false);
  assert.match(estadoCopia().error.mensaje, /GitHub 500/);
  gh.fallar = false;
});
