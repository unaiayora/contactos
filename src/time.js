// Utilidades de fecha/hora en la zona horaria del comercial (por defecto Europe/Madrid).
import { config } from './config.js';

export const MIN = 60_000;
export const HORA = 60 * MIN;
export const DIA = 24 * HORA;

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.tz,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23', weekday: 'short',
});

/** Partes de la fecha local. dow: 0=domingo … 6=sábado */
export function partes(ms) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second, dow: DOW.indexOf(p.weekday) };
}

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' en hora local */
export function fechaLocal(ms) {
  const p = partes(ms);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** Convierte una hora local (zona del comercial) a epoch ms UTC. */
export function localAUtc(y, m, d, h = 0, min = 0) {
  const objetivo = Date.UTC(y, m - 1, d, h, min);
  let guess = objetivo;
  for (let i = 0; i < 3; i++) {
    const p = partes(guess);
    const comoUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    const diff = objetivo - comoUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function parseFecha(fecha) {
  const [y, m, d] = fecha.split('-').map(Number);
  return { y, m, d };
}

export function sumarDias(fecha, n) {
  const { y, m, d } = parseFecha(fecha);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function diaSemana(fecha) {
  const { y, m, d } = parseFecha(fecha);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function esLaborable(fecha, aj) {
  return aj.dias_laborables.includes(diaSemana(fecha));
}

export function inicioDia(fecha) {
  const { y, m, d } = parseFecha(fecha);
  return localAUtc(y, m, d, 0, 0);
}

/** ¿Está este instante dentro de la ventana de envío (día laborable y horario)? */
export function enVentana(ms, aj) {
  const p = partes(ms);
  return aj.dias_laborables.includes(p.dow) && p.h >= aj.hora_inicio && p.h < aj.hora_fin;
}

/** Primer instante >= ms que cae dentro de la ventana de envío. */
export function siguienteMomentoEnvio(ms, aj) {
  const hoy = fechaLocal(ms);
  for (let i = 0; i < 15; i++) {
    const f = sumarDias(hoy, i);
    if (!esLaborable(f, aj)) continue;
    const { y, m, d } = parseFecha(f);
    const ini = localAUtc(y, m, d, aj.hora_inicio);
    const fin = localAUtc(y, m, d, aj.hora_fin);
    if (ms < fin) return Math.max(ms, ini);
  }
  return ms; // ventana mal configurada (sin días laborables): no bloquear
}

/** Días laborables entre dos fechas (ambas incluidas). */
export function laborablesEntre(desde, hasta, aj) {
  let n = 0;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (esLaborable(f, aj)) n++;
  return n;
}
