import { config } from './config.js';

/**
 * Normaliza un teléfono al formato que usa WhatsApp (solo dígitos, con prefijo de país).
 * "600 11 22 33" -> "34600112233", "+34 600..." -> "34600...", "0034600..." -> "34600..."
 */
export function normalizarTelefono(raw, prefijo = config.prefijoPais) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  const conMas = s.startsWith('+');
  let d = s.replace(/\D/g, '');
  if (!d) return null;
  if (!conMas && d.startsWith('00')) d = d.slice(2);
  else if (!conMas && d.length === 9) d = prefijo + d;
  if (d.length < 8 || d.length > 15) return null;
  return d;
}

export function formatearTelefono(d) {
  if (!d) return '';
  if (d.startsWith('34') && d.length === 11) {
    return `+34 ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)} ${d.slice(9)}`;
  }
  return `+${d}`;
}
