// Construye la versión EN LA NUBE (Cloudflare Workers, gratis):
//  - web-nube/: la app (public/) con window.MODO_NUBE = true, servida como archivos estáticos.
//  - cf/dist/worker.js: el servidor. Es el mismo motor de src/, cambiando unos pocos módulos
//    (base de datos, configuración, avisos, copias, express) por los de cf/ y nav/express.js.
//   node scripts/construir-nube.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const de = (...p) => path.join(raiz, ...p);

// ── 1. Archivos de la app ──
const web = de('web-nube');
fs.rmSync(web, { recursive: true, force: true });
fs.cpSync(de('public'), web, { recursive: true });
const MODO = '<script>window.MODO_NUBE = true;</script>';
for (const archivo of ['index.html', 'guia.html']) {
  const f = path.join(web, archivo);
  const html = fs.readFileSync(f, 'utf8');
  const ancla = '<link rel="manifest"';
  if (!html.includes(ancla)) throw new Error(`No encuentro dónde inyectar en ${archivo}`);
  fs.writeFileSync(f, html.replace(ancla, `${MODO}\n  ${ancla}`));
}
// Lector de PDF de las facturas (pdf.js), servido desde la propia app
fs.mkdirSync(path.join(web, 'vendor'), { recursive: true });
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) fs.copyFileSync(de('node_modules', 'pdfjs-dist', 'build', f), path.join(web, 'vendor', f));
const version = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const sw = path.join(web, 'sw.js');
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("'automatizador-v1'", `'automatizador-${version}'`));
fs.writeFileSync(path.join(web, '_headers'), '/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n');

// ── 2. Servidor ──
const cambios = {
  [de('src', 'db.js')]: de('cf', 'db.js'),
  [de('src', 'config.js')]: de('cf', 'config.js'),
  [de('src', 'push.js')]: de('cf', 'push.js'),
  [de('src', 'copia.js')]: de('cf', 'copia.js'),
};
const cambiarModulos = {
  name: 'cambiar-modulos',
  setup(b) {
    b.onResolve({ filter: /^express$/ }, () => ({ path: de('nav', 'express.js') }));
    b.onResolve({ filter: /\.js$/ }, (a) => {
      if (!a.path.startsWith('.')) return undefined;
      const destino = path.resolve(a.resolveDir, a.path);
      return cambios[destino] ? { path: cambios[destino] } : undefined;
    });
  },
};
await build({
  entryPoints: [de('cf', 'worker.js')],
  outfile: de('cf', 'dist', 'worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['cloudflare:*', 'node:*'],
  plugins: [cambiarModulos],
  logLevel: 'warning',
});
console.log(`Nube construida: web-nube/ y cf/dist/worker.js (versión ${version})`);
