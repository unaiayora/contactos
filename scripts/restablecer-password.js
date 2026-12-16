// Pone una contraseña nueva a un comercial que ha olvidado la suya (sus datos no se tocan).
//   node scripts/restablecer-password.js email@ejemplo.es NuevaClave123
// Usa la clave de administración guardada al publicar en .nube-admin (no se sube a GitHub).
import fs from 'node:fs';

const [email, nueva] = process.argv.slice(2);
if (!email || !nueva) {
  console.error('Uso: node scripts/restablecer-password.js email@ejemplo.es NuevaClave123');
  process.exit(1);
}
let admin;
try {
  admin = JSON.parse(fs.readFileSync(new URL('../.nube-admin', import.meta.url), 'utf8'));
} catch {
  console.error('No encuentro .nube-admin (se crea al publicar con scripts/publicar-nube.js).');
  process.exit(1);
}
const r = await fetch(`${admin.url}/api/admin/restablecer`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.clave}` },
  body: JSON.stringify({ email, nueva }),
});
const j = await r.json().catch(() => ({}));
if (!r.ok) {
  console.error(`No se pudo: ${j.error || r.status}`);
  process.exit(1);
}
console.log(`Hecho. ${email} ya puede entrar con la contraseña nueva.`);
