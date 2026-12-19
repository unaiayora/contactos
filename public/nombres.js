// Lo comparten el servidor (mensajes) y la app (estudios de factura).
// Etiquetas que se ponen delante del nombre en la agenda ("Cli Anabel", "PC Victor Grancasa"):
// no forman parte del nombre y no deben salir en el mensaje.
const PREFIJOS = new Set([
  'cli', 'clie', 'clien', 'client', 'cliente', 'clientes', 'cte', 'cl', 'pc', 'pcli', 'pos', 'posible', 'pot', 'potencial',
  'prov', 'proveedor', 'ex', 'excli', 'excliente', 'baja', 'seg', 'segui', 'seguimiento', 'react', 'contacto', 'luz', 'gas',
  'sr', 'sra', 'srta', 'don', 'dona', 'doña', 'dña', 'd', 'dª', 'dr', 'dra', 'vip', 'nuevo', 'nueva', 'ok', 'tlf', 'tel', 'tfno', 'movil', 'móvil',
]);
const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Nombre de pila para los mensajes: quita etiquetas y deja solo el primer nombre. "PC Victor Grancasa" → "Victor". */
export function primerNombre(nombre) {
  const partes = String(nombre || '')
    .replace(/[^\p{L}\p{M}\s'.:-]/gu, ' ') // fuera emojis, números y símbolos
    .split(/[\s:]+/)
    .map((p) => p.replace(/^[.'-]+|[.'-]+$/g, ''))
    .filter(Boolean);
  const p = partes.find((x) => !PREFIJOS.has(sinAcentos(x).toLowerCase()) && !PREFIJOS.has(x.toLowerCase())) || '';
  if (!p) return '';
  // "VICTOR" o "victor" → "Victor"; "MªJosé" se respeta
  const base = p === p.toUpperCase() || p === p.toLowerCase() ? p.toLowerCase() : p;
  return base[0].toUpperCase() + base.slice(1);
}

/** "PC Victor Grancasa" → "Victor Grancasa" (quita solo las etiquetas). */
export function nombreLimpio(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/);
  while (partes.length > 1 && PREFIJOS.has(sinAcentos(partes[0].replace(/[.:]+$/, '')).toLowerCase())) partes.shift();
  return partes.join(' ');
}
