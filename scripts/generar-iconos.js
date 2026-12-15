// Genera los iconos PNG de la app (mismo dibujo que public/icons/icono.svg) sin dependencias.
// Uso: node scripts/generar-iconos.js
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const destino = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const FONDO = [0x0f, 0x76, 0x6e];
const RAYO = [0xfb, 0xbf, 0x24];
const POLI = [[286, 64], [128, 292], [236, 292], [208, 448], [384, 212], [276, 212]];

function dentroPoligono(x, y) {
  let dentro = false;
  for (let i = 0, j = POLI.length - 1; i < POLI.length; j = i++) {
    const [xi, yi] = POLI[i];
    const [xj, yj] = POLI[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

function dentroRedondeado(x, y, r, completo) {
  if (completo) return x >= 0 && y >= 0 && x <= 512 && y <= 512;
  const cx = Math.min(Math.max(x, r), 512 - r);
  const cy = Math.min(Math.max(y, r), 512 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

const crcTabla = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTabla[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function trozo(tipo, datos) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(datos.length);
  const td = Buffer.concat([Buffer.from(tipo), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(tam, { completo = false, escalaRayo = 1 } = {}) {
  const S = 4; // supermuestreo para bordes suaves
  const filas = [];
  for (let py = 0; py < tam; py++) {
    const fila = Buffer.alloc(1 + tam * 4);
    for (let px = 0; px < tam; px++) {
      let fondo = 0;
      let rayo = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = ((px + (sx + 0.5) / S) / tam) * 512;
          const y = ((py + (sy + 0.5) / S) / tam) * 512;
          if (dentroRedondeado(x, y, 112, completo)) {
            fondo++;
            const rx = 256 + (x - 256) / escalaRayo;
            const ry = 256 + (y - 256) / escalaRayo;
            if (dentroPoligono(rx, ry)) rayo++;
          }
        }
      }
      const n = S * S;
      const a = fondo / n;
      const t = fondo ? rayo / fondo : 0;
      const o = 1 + px * 4;
      for (let k = 0; k < 3; k++) fila[o + k] = Math.round(FONDO[k] * (1 - t) + RAYO[k] * t);
      fila[o + 3] = Math.round(a * 255);
    }
    filas.push(fila);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0);
  ihdr.writeUInt32BE(tam, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo('IHDR', ihdr),
    trozo('IDAT', zlib.deflateSync(Buffer.concat(filas))),
    trozo('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(destino, { recursive: true });
fs.writeFileSync(path.join(destino, 'icono-192.png'), png(192));
fs.writeFileSync(path.join(destino, 'icono-512.png'), png(512, { completo: true, escalaRayo: 0.8 }));
fs.writeFileSync(path.join(destino, 'icono-180.png'), png(180, { completo: true }));
console.log('Iconos generados en', destino);
