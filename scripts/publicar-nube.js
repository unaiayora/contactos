// Publica la versión en la nube en Cloudflare (gratis) y crea las claves la primera vez.
//   node scripts/publicar-nube.js      (antes, una sola vez: npx wrangler login)
// Las claves (sesiones, avisos y administración) se generan aquí y van directas a Cloudflare;
// solo la de administración y la dirección se guardan en .nube-admin (no se sube a GitHub).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import webpush from 'web-push';

const wrangler = (args, input) => {
  const r = spawnSync('npx', ['wrangler', ...args], { input, encoding: 'utf8', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`wrangler ${args[0]} falló:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
};

const quien = spawnSync('npx', ['wrangler', 'whoami'], { encoding: 'utf8', shell: process.platform === 'win32' });
if (/not authenticated/i.test(quien.stdout + quien.stderr)) {
  console.error('Primero conecta tu cuenta de Cloudflare: npx wrangler login');
  process.exit(1);
}

console.log('Publicando…');
const salida = wrangler(['deploy']);
const url = salida.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
if (!url) throw new Error(`No encuentro la dirección en la salida:\n${salida}`);

const existentes = new Set(JSON.parse(wrangler(['secret', 'list', '--format', 'json'])).map((s) => s.name));
const ponerSecreto = (nombre, valor) => { wrangler(['secret', 'put', nombre], valor); console.log(`  clave ${nombre} creada`); };

let admin = null;
try { admin = JSON.parse(fs.readFileSync('.nube-admin', 'utf8')); } catch { /* primera vez */ }
if (!existentes.has('SESSION_SECRET')) ponerSecreto('SESSION_SECRET', crypto.randomBytes(32).toString('hex'));
if (!existentes.has('VAPID_PUBLIC_KEY') || !existentes.has('VAPID_PRIVATE_KEY')) {
  const k = webpush.generateVAPIDKeys();
  ponerSecreto('VAPID_PUBLIC_KEY', k.publicKey);
  ponerSecreto('VAPID_PRIVATE_KEY', k.privateKey);
}
if (!existentes.has('VAPID_SUBJECT')) ponerSecreto('VAPID_SUBJECT', url);
if (!existentes.has('ADMIN_CLAVE') || !admin?.clave) {
  admin = { url, clave: crypto.randomBytes(24).toString('hex') };
  ponerSecreto('ADMIN_CLAVE', admin.clave);
}
admin.url = url;
fs.writeFileSync('.nube-admin', JSON.stringify(admin, null, 2), { mode: 0o600 });

console.log(`\nListo: ${url}\nGuía para el equipo: ${url}/guia`);
