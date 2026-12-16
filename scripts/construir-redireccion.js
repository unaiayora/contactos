// El enlace antiguo (GitHub Pages) lleva a la versión en la nube, que es la buena.
//   node scripts/construir-redireccion.js   → carpeta web/
import fs from 'node:fs';

const DESTINO = 'https://contactos.guitarunai.workers.dev';
const pagina = (ruta) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tu app de contactos</title><meta http-equiv="refresh" content="0; url=${DESTINO}${ruta}">
<script>location.replace(${JSON.stringify(DESTINO + ruta)} + location.hash);</script></head>
<body style="font-family:system-ui;padding:24px">La app se ha mudado: <a href="${DESTINO}${ruta}">${DESTINO}${ruta}</a></body></html>
`;
fs.rmSync('web', { recursive: true, force: true });
fs.mkdirSync('web');
fs.writeFileSync('web/index.html', pagina('/'));
fs.writeFileSync('web/guia.html', pagina('/guia'));
fs.writeFileSync('web/.nojekyll', '');
// El service worker antiguo se da de baja solo para que no siga mostrando la versión vieja.
fs.writeFileSync('web/sw.js', "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister().then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))));\n");
console.log(`Redirección a ${DESTINO} construida en web/`);
