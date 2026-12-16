// Sirve la carpeta web/ en local para probarla como en GitHub Pages (bajo /contactos/).
//   node scripts/construir-web.js && node scripts/servir-web.js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const PREFIJO = '/contactos/';
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml' };
const puerto = Number(process.env.PORT || 3001);

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/') { res.writeHead(302, { Location: PREFIJO }); return res.end(); }
  if (!url.pathname.startsWith(PREFIJO)) { res.writeHead(404); return res.end('No encontrado'); }
  let f = path.join(raiz, decodeURIComponent(url.pathname.slice(PREFIJO.length)));
  if (!f.startsWith(raiz)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('No encontrado'); }
  res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}).listen(puerto, () => console.log(`Web en http://localhost:${puerto}${PREFIJO}`));
