// Borra la cuenta de un comercial y TODOS sus datos (no se puede deshacer).
//   node scripts/borrar-cuenta.js email@ejemplo.es
import fs from 'node:fs';

const [email] = process.argv.slice(2);
if (!email) { console.error('Uso: node scripts/borrar-cuenta.js email@ejemplo.es'); process.exit(1); }
const admin = JSON.parse(fs.readFileSync(new URL('../.nube-admin', import.meta.url), 'utf8'));
const r = await fetch(`${admin.url}/api/admin/borrar`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.clave}` },
  body: JSON.stringify({ email }),
});
const j = await r.json().catch(() => ({}));
if (!r.ok) { console.error(`No se pudo: ${j.error || r.status}`); process.exit(1); }
console.log(`Cuenta ${email} borrada.`);
