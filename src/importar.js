// Importación de contactos desde CSV (Excel/Google) o vCard (.vcf, lo que exporta la agenda del móvil).
import { getDb, tx } from './db.js';
import { normalizarTelefono } from './phone.js';
import { localAUtc } from './time.js';
import { LISTAS } from './contactos.js';

function separarCsv(linea, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (q) {
      if (ch === '"' && linea[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const sinAcentos = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const COLUMNAS = {
  nombre: ['nombre', 'name', 'nombre completo', 'full name', 'contacto', 'first name'],
  apellidos: ['apellidos', 'apellido', 'last name'],
  telefono: ['telefono', 'tel', 'movil', 'phone', 'numero', 'whatsapp', 'phone 1 - value', 'mobile phone', 'celular'],
  lista: ['lista', 'estado', 'carpeta', 'tipo'],
  ultimo: ['ultimo contacto', 'ultimo_contacto', 'fecha', 'ultima conversacion', 'last contact', 'fecha ultimo contacto'],
  notas: ['notas', 'nota', 'notes', 'comentarios', 'observaciones'],
};

/** Acepta dd/mm/aaaa, dd-mm-aaaa, aaaa-mm-dd (con o sin hora). */
export function parsearFecha(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return localAUtc(+m[1], +m[2], +m[3], 12);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return localAUtc(y, +m[2], +m[1], 12);
  }
  return null;
}

function listaDe(valor, porDefecto) {
  const v = sinAcentos(String(valor || ''));
  if (!v) return porDefecto;
  if (v.startsWith('segui')) return 'seguimiento';
  if (v.startsWith('client')) return 'cliente';
  if (v.startsWith('baja') || v.includes('no molestar')) return 'baja';
  if (v.startsWith('posible') || v === 'base' || v === 'normal') return 'posible';
  return porDefecto;
}

export function leerCsv(texto) {
  const lineas = String(texto).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lineas.length) return [];
  const sep = [';', ',', '\t'].sort((a, b) => lineas[0].split(b).length - lineas[0].split(a).length)[0];
  const cab = separarCsv(lineas[0], sep).map(sinAcentos);
  const idx = {};
  for (const [campo, alias] of Object.entries(COLUMNAS)) {
    idx[campo] = cab.findIndex((c) => alias.includes(c));
  }
  let datos = lineas.slice(1);
  if (idx.telefono === -1) {
    // Sin cabecera reconocible: asumimos "nombre;telefono"
    idx.nombre = 0;
    idx.telefono = 1;
    datos = lineas;
  }
  return datos.map((l) => {
    const c = separarCsv(l, sep);
    const nombre = [c[idx.nombre] || '', idx.apellidos >= 0 ? c[idx.apellidos] || '' : ''].join(' ').trim();
    return {
      nombre,
      telefono: c[idx.telefono],
      lista: idx.lista >= 0 ? c[idx.lista] : '',
      ultimo: idx.ultimo >= 0 ? c[idx.ultimo] : '',
      notas: idx.notas >= 0 ? c[idx.notas] : '',
    };
  });
}

export function leerVcf(texto) {
  const out = [];
  const desplegado = String(texto).replace(/\r?\n[ \t]/g, '');
  for (const bloque of desplegado.split(/BEGIN:VCARD/i).slice(1)) {
    const lineas = bloque.split(/\r?\n/);
    let nombre = '';
    const tels = [];
    for (const l of lineas) {
      const [k, ...resto] = l.split(':');
      const v = resto.join(':').trim();
      const clave = k.toUpperCase();
      if (clave.startsWith('FN')) nombre = decodificarQP(v, clave);
      else if (clave === 'N' || clave.startsWith('N;')) {
        if (!nombre) nombre = decodificarQP(v, clave).split(';').filter(Boolean).reverse().join(' ');
      }
      else if (clave.startsWith('TEL')) tels.push({ v, movil: /CELL|MOBILE|WHATSAPP/i.test(clave) });
    }
    const tel = (tels.find((t) => t.movil) || tels[0])?.v;
    if (tel) out.push({ nombre, telefono: tel, lista: '', ultimo: '', notas: '' });
  }
  return out;
}

function decodificarQP(v, clave) {
  if (!/QUOTED-PRINTABLE/i.test(clave)) return v;
  try {
    const bytes = v.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return new TextDecoder('utf-8').decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));
  } catch {
    return v;
  }
}

/**
 * Importa filas. Los teléfonos repetidos no se duplican: se completa el nombre/fecha si faltaban.
 * Los contactos importados como "seguimiento" NO arrancan el piloto automático (se importan como posible
 * cliente salvo que se pida explícitamente); así una importación masiva nunca dispara cientos de mensajes.
 */
export function importar({ formato, contenido, lista = 'posible' }, now = Date.now()) {
  const porDefecto = LISTAS.includes(lista) && lista !== 'seguimiento' ? lista : 'posible';
  const filas = formato === 'vcf' ? leerVcf(contenido) : leerCsv(contenido);
  const res = { leidos: filas.length, creados: 0, actualizados: 0, invalidos: 0, errores: [] };
  const db = getDb();
  tx(() => {
    const buscar = db.prepare('SELECT * FROM contactos WHERE telefono = ?');
    const insertar = db.prepare(
      'INSERT INTO contactos (nombre, telefono, lista, notas, origen, creado_en, ultimo_contacto) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    filas.forEach((f, i) => {
      const tel = normalizarTelefono(f.telefono);
      if (!tel) {
        res.invalidos++;
        if (res.errores.length < 20) res.errores.push(`Fila ${i + 1}: teléfono no válido (${f.telefono || 'vacío'})`);
        return;
      }
      const ultimo = parsearFecha(f.ultimo);
      let l = listaDe(f.lista, porDefecto);
      if (l === 'seguimiento') l = 'posible';
      const existente = buscar.get(tel);
      if (existente) {
        db.prepare(
          `UPDATE contactos SET
             nombre = CASE WHEN nombre = '' THEN ? ELSE nombre END,
             ultimo_contacto = CASE WHEN ? IS NOT NULL AND (ultimo_contacto IS NULL OR ultimo_contacto < ?) THEN ? ELSE ultimo_contacto END,
             notas = CASE WHEN notas = '' THEN ? ELSE notas END
           WHERE id = ?`,
        ).run(String(f.nombre || '').slice(0, 120), ultimo, ultimo, ultimo, String(f.notas || '').slice(0, 4000), existente.id);
        res.actualizados++;
      } else {
        insertar.run(String(f.nombre || '').slice(0, 120), tel, l, String(f.notas || '').slice(0, 4000), 'importado', now, ultimo);
        res.creados++;
      }
    });
  });
  return res;
}

const csvCampo = (v) => {
  const s = String(v ?? '');
  return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function exportarCsv() {
  const filas = getDb().prepare('SELECT * FROM contactos ORDER BY id').all();
  const fecha = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');
  const lineas = ['nombre;telefono;lista;ultimo_contacto;notas'];
  for (const c of filas) lineas.push([c.nombre, `+${c.telefono}`, c.lista, fecha(c.ultimo_contacto), c.notas].map(csvCampo).join(';'));
  return '﻿' + lineas.join('\r\n');
}
