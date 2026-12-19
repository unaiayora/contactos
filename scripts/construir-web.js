// Construye la versión SIN SERVIDOR (carpeta web/) que se publica gratis en GitHub Pages.
// Es la misma app y el mismo motor (src/), pero con la base de datos dentro del móvil (sql.js)
// gracias a un "import map" que cambia unos pocos módulos por los de nav/.
//   node scripts/construir-web.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const salida = path.join(raiz, 'web');
const de = (...p) => path.join(raiz, ...p);

fs.rmSync(salida, { recursive: true, force: true });
fs.cpSync(de('public'), salida, { recursive: true });
fs.cpSync(de('src'), path.join(salida, 'src'), { recursive: true });
fs.cpSync(de('nav'), path.join(salida, 'nav'), { recursive: true });
fs.mkdirSync(path.join(salida, 'public'));
for (const f of ['factura.js', 'nombres.js']) fs.copyFileSync(de('public', f), path.join(salida, 'public', f));
fs.mkdirSync(path.join(salida, 'vendor'));
for (const f of ['sql-wasm.js', 'sql-wasm.wasm']) {
  fs.copyFileSync(de('node_modules', 'sql.js', 'dist', f), path.join(salida, 'vendor', f));
}
fs.writeFileSync(path.join(salida, '.nojekyll'), '');

const mapa = {
  imports: {
    express: './nav/express.js',
    './src/db.js': './nav/db.js',
    './src/config.js': './nav/config.js',
    './src/push.js': './nav/push.js',
    './src/copia.js': './nav/copia.js',
  },
};
const MODO = '<script>window.MODO_LOCAL = true;</script>';
const inyectar = (archivo, extra = '') => {
  const f = path.join(salida, archivo);
  const html = fs.readFileSync(f, 'utf8');
  const ancla = '<link rel="manifest"';
  if (!html.includes(ancla)) throw new Error(`No encuentro dónde inyectar en ${archivo}`);
  fs.writeFileSync(f, html.replace(ancla, `${MODO}\n  ${extra}${ancla}`));
};
inyectar('index.html', `<script type="importmap">${JSON.stringify(mapa)}</script>\n  <script src="vendor/sql-wasm.js"></script>\n  `);
inyectar('guia.html');

// Versión nueva de la caché del service worker en cada publicación.
const version = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const sw = path.join(salida, 'sw.js');
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("'automatizador-v1'", `'automatizador-${version}'`));

console.log(`Web construida en ${path.relative(raiz, salida)}/ (versión ${version})`);
