// Análisis de facturas de luz (2.0TD, la de casas y pequeños negocios).
// 1) leerFactura(texto): saca del texto de la factura los datos que hacen falta (potencias, consumos por
//    periodo, días, importe…). Nunca inventa: lo que no encuentra queda vacío y se avisa.
// 2) calcular(datos, tarifa, impuestos): cuánto habría pagado con otra tarifa y el ahorro.
// Lo usan la app (en el navegador) y las pruebas (en Node).

export const IMPUESTOS_POR_DEFECTO = {
  iva: 21, // %
  impuesto_electrico: 5.11269632, // %
  alquiler_contador_dia: 0.02663, // €/día (≈0,81 €/mes, contador digital de alquiler)
};

export const TARIFAS_EJEMPLO = [
  { id: 'ejemplo-fija', nombre: 'Tarifa fija 24 h (ejemplo)', comercializadora: '', potencia: [0.087, 0.035], energia: [0.129, 0.129, 0.129], cuota_mes: 0, notas: 'Precio único todo el día. Cambia estos precios por los de tu tarifa.' },
  { id: 'ejemplo-3p', nombre: 'Tarifa 3 periodos (ejemplo)', comercializadora: '', potencia: [0.09, 0.04], energia: [0.18, 0.12, 0.085], cuota_mes: 0, notas: 'Punta, llano y valle. Cambia estos precios por los de tu tarifa.' },
];

const r2 = (n) => Math.round(n * 100) / 100;
const num = (x) => (Number.isFinite(+x) ? +x : 0);

/** Valida y limpia la lista de tarifas que se guarda en Ajustes. */
export function limpiarTarifas(lista) {
  if (!Array.isArray(lista)) throw new Error('Tarifas no válidas');
  const precio = (x, max) => {
    const n = Number(String(x ?? '').replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > max) throw new Error('Hay un precio de tarifa no válido');
    return n;
  };
  return lista.slice(0, 30).map((t, i) => {
    const nombre = String(t?.nombre || '').trim().slice(0, 80);
    if (!nombre) throw new Error('Cada tarifa necesita un nombre');
    const e = (t.energia || []).slice(0, 3).map((x) => precio(x, 5));
    while (e.length < 3) e.push(e[0] ?? 0);
    const p = (t.potencia || []).slice(0, 2).map((x) => precio(x, 5));
    while (p.length < 2) p.push(p[0] ?? 0);
    return {
      id: String(t.id || `t${Date.now().toString(36)}${i}`).replace(/[^\w-]/g, '').slice(0, 40),
      nombre,
      comercializadora: String(t.comercializadora || '').trim().slice(0, 60),
      potencia: p,
      energia: e,
      cuota_mes: precio(t.cuota_mes || 0, 500),
      notas: String(t.notas || '').trim().slice(0, 300),
    };
  });
}

// ───────────────────────── lectura ─────────────────────────
const N = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)`;

/** "1.234,56" → 1234.56 · "4,6" → 4.6 · "4.600" (kW) → 4.6 */
export function numeroES(s, { miles = true } = {}) {
  let t = String(s).trim();
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t) && miles) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const COMERCIALIZADORAS = [
  'Iberdrola', 'Curenergía', 'Endesa', 'Energía XXI', 'Naturgy', 'Comercializadora Regulada', 'Repsol', 'TotalEnergies', 'Holaluz',
  'Octopus', 'Factor Energía', 'Audax', 'Podo', 'Lucera', 'Som Energia', 'EDP', 'Baser', 'Cide HC', 'Gana Energía', 'Aldro',
  'Fenie', 'Imagina Energía', 'Nexus', 'Plenitude', 'Visalia', 'Iberdrola Clientes', 'Energya VM', 'Pepeenergy', 'Esfera',
];

function fecha(s) {
  const m = String(s).match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  const d = new Date(Date.UTC(y, +m[2] - 1, +m[1]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Saca los datos de la factura a partir de su texto (PDF o foto pasada por OCR). */
export function leerFactura(texto) {
  const t = String(texto || '').replace(/\u00a0/g, ' ');
  const lineas = t.split(/\r?\n/).map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  const todo = lineas.join('\n');
  const datos = {
    titular: '', cups: '', comercializadora: '', tarifa_acceso: '', desde: '', hasta: '', dias: null,
    potencia: [null, null], consumo: [null, null, null], total: null, alquiler: null, otros: 0,
  };
  const encontrados = [];

  const cups = todo.match(/\bES(?:[\s-]?\d){16}[\s-]?[A-Z]{2}(?:[\s-]?\d[\s-]?[A-Z])?\b/);
  if (cups) { datos.cups = cups[0].replace(/[\s-]/g, ''); encontrados.push('cups'); }

  const tit = todo.match(/titular(?:\s+del\s+contrato)?\s*[:\-]?\s*([A-ZÁÉÍÓÚÑÜ][A-Za-zÁÉÍÓÚÑÜáéíóúñü.,' -]{2,60})/i);
  if (tit) datos.titular = tit[1].replace(/\s+(NIF|DNI|CIF|CUPS|Dirección).*$/i, '').trim();

  const com = COMERCIALIZADORAS.find((c) => new RegExp(c.replace(/\s/g, '\\s?'), 'i').test(todo));
  if (com) datos.comercializadora = com;

  const acc = todo.match(/\b([236])[.,]?(0|1)\s?TD\b/i);
  if (acc) datos.tarifa_acceso = `${acc[1]}.${acc[2]}TD`;

  // Periodo y días
  const per = todo.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\s*(?:-|–|a|al|hasta(?: el)?)\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i);
  if (per) {
    const a = fecha(per[1]); const b = fecha(per[2]);
    if (a && b && b > a) {
      datos.desde = a.toISOString().slice(0, 10);
      datos.hasta = b.toISOString().slice(0, 10);
      datos.dias = Math.round((b - a) / 864e5);
    }
  }
  const diasExplicitos = [...todo.matchAll(/(\d{1,3})\s*d[ií]as/gi)].map((m) => +m[1]).filter((n) => n >= 10 && n <= 100);
  if (diasExplicitos.length) {
    const freq = {};
    for (const n of diasExplicitos) freq[n] = (freq[n] || 0) + 1;
    datos.dias = +Object.entries(freq).sort((x, y) => y[1] - x[1])[0][0];
  }
  if (datos.dias) encontrados.push('dias');

  // Potencia contratada (kW, nunca kWh)
  const kw = (re) => {
    for (const l of lineas) {
      const m = l.match(re);
      if (m) { const n = numeroES(m[1], { miles: false }); if (n && n < 100) return n; }
    }
    return null;
  };
  datos.potencia[0] = kw(new RegExp(String.raw`(?:potencia[^\n]{0,40}?(?:P1|punta)|(?:P1|punta)[^\n]{0,15}potencia|^P1\b)[^\d\n]{0,25}${N}\s*kW(?!h)`, 'i'));
  datos.potencia[1] = kw(new RegExp(String.raw`(?:potencia[^\n]{0,40}?(?:P2|valle)|(?:P2|valle)[^\n]{0,15}potencia|^P2\b)[^\d\n]{0,25}${N}\s*kW(?!h)`, 'i'));
  const generica = kw(new RegExp(String.raw`potencia[^\n]{0,40}?${N}\s*kW(?!h)`, 'i'));
  if (datos.potencia[0] == null && generica != null) datos.potencia[0] = generica;
  if (datos.potencia[1] == null && datos.potencia[0] != null) datos.potencia[1] = datos.potencia[0];
  if (datos.potencia[0] != null) encontrados.push('potencia');

  // Consumo por periodo (kWh)
  const kwh = (re) => {
    for (const l of lineas) {
      if (/potencia|lectura|anterior|actual\b/i.test(l) && !/consumo|energ/i.test(l)) continue;
      const m = l.match(re);
      if (m) { const n = numeroES(m[1]); if (n != null && n < 1e6) return n; }
    }
    return null;
  };
  datos.consumo[0] = kwh(new RegExp(String.raw`(?:\bP1\b|punta)[^\n]{0,40}?${N}\s*kWh`, 'i'));
  datos.consumo[1] = kwh(new RegExp(String.raw`(?:\bP2\b|llano)[^\n]{0,40}?${N}\s*kWh`, 'i'));
  datos.consumo[2] = kwh(new RegExp(String.raw`(?:\bP3\b|valle)[^\n]{0,40}?${N}\s*kWh`, 'i'));
  const totalKwh = kwh(new RegExp(String.raw`(?:consumo|energ[ií]a)\s*(?:total|consumida|activa)?[^\n]{0,30}?${N}\s*kWh`, 'i'));
  const algunPeriodo = datos.consumo.some((x) => x != null);
  if (!algunPeriodo && totalKwh != null) datos.consumo = [totalKwh, 0, 0];
  else datos.consumo = datos.consumo.map((x) => x ?? 0);
  if (algunPeriodo || totalKwh != null) encontrados.push('consumo');
  datos.soloTotal = !algunPeriodo && totalKwh != null;

  // Importe total
  const euros = (re) => {
    for (const l of lineas) {
      const m = l.match(re);
      if (m) { const n = numeroES(m[1]); if (n != null && n > 0 && n < 100000) return n; }
    }
    return null;
  };
  datos.total = euros(new RegExp(String.raw`(?:total\s*(?:a\s*pagar|factura|importe(?:\s*factura)?)|importe\s*total(?:\s*factura)?|total\s*(?:a\s*)?cobrar)[^\d\n]{0,30}${N}\s*€?`, 'i'))
    ?? euros(new RegExp(String.raw`^total\b[^\d\n]{0,20}${N}\s*€`, 'i'));
  if (datos.total != null) encontrados.push('total');

  const alq = lineas.find((l) => /alquiler/i.test(l) && /€|eur/i.test(l));
  if (alq) {
    const nums = [...alq.matchAll(new RegExp(String.raw`${N}\s*(?:€|eur)`, 'gi'))].map((m) => numeroES(m[1]));
    const v = nums.at(-1);
    if (v != null && v < 50) datos.alquiler = v;
  }

  const faltan = [];
  if (!datos.dias) faltan.push('los días facturados');
  if (datos.potencia[0] == null) faltan.push('la potencia contratada');
  if (!encontrados.includes('consumo')) faltan.push('el consumo (kWh)');
  if (datos.total == null) faltan.push('el importe total');
  datos.potencia = datos.potencia.map((x) => x ?? 0);
  return { datos, encontrados, faltan };
}

// ───────────────────────── cálculo ─────────────────────────
/** Lo que costaría la factura con `tarifa`, con los mismos consumos y días. */
export function calcular(datos, tarifa, impuestos = IMPUESTOS_POR_DEFECTO) {
  const imp = { ...IMPUESTOS_POR_DEFECTO, ...impuestos };
  const dias = num(datos.dias);
  const kW = [num(datos.potencia?.[0]), num(datos.potencia?.[1])];
  const kWh = [num(datos.consumo?.[0]), num(datos.consumo?.[1]), num(datos.consumo?.[2])];
  const totalKwh = kWh[0] + kWh[1] + kWh[2];

  const lineasPotencia = kW.map((k, i) => ({ periodo: `P${i + 1}`, kW: k, precio: num(tarifa.potencia[i]), dias, importe: k * num(tarifa.potencia[i]) * dias }));
  const lineasEnergia = kWh.map((k, i) => ({ periodo: `P${i + 1}`, kWh: k, precio: num(tarifa.energia[i]), importe: k * num(tarifa.energia[i]) }));
  const potencia = lineasPotencia.reduce((s, l) => s + l.importe, 0);
  const energia = lineasEnergia.reduce((s, l) => s + l.importe, 0);
  const cuota = (num(tarifa.cuota_mes) * 12 * dias) / 365;
  // Impuesto eléctrico: % sobre potencia + energía, con el mínimo legal de 1 €/MWh
  const ie = Math.max(((potencia + energia) * num(imp.impuesto_electrico)) / 100, totalKwh * 0.001);
  const contador = datos.alquiler != null && datos.alquiler !== '' ? num(datos.alquiler) : num(imp.alquiler_contador_dia) * dias;
  const otros = num(datos.otros);
  const base = potencia + energia + cuota + ie + contador + otros;
  const iva = (base * num(imp.iva)) / 100;
  const total = base + iva;

  const actual = datos.total != null && datos.total !== '' ? num(datos.total) : null;
  const ahorro = actual != null ? actual - total : null;
  return {
    dias,
    totalKwh,
    lineasPotencia,
    lineasEnergia,
    potencia: r2(potencia),
    energia: r2(energia),
    cuota: r2(cuota),
    impuestoElectrico: r2(ie),
    contador: r2(contador),
    otros: r2(otros),
    iva: r2(iva),
    total: r2(total),
    actual: actual != null ? r2(actual) : null,
    ahorro: ahorro != null ? r2(ahorro) : null,
    ahorroPct: ahorro != null && actual > 0 ? ahorro / actual : null,
    ahorroAnual: ahorro != null && dias > 0 ? r2((ahorro * 365) / dias) : null,
    precioMedioActual: actual != null && totalKwh > 0 ? actual / totalKwh : null,
    precioMedioNuevo: totalKwh > 0 ? total / totalKwh : null,
    impuestos: imp,
  };
}

/** Datos mínimos para poder calcular. Devuelve la lista de lo que falta. */
export function faltaParaCalcular(datos) {
  const f = [];
  if (!(num(datos.dias) > 0)) f.push('días facturados');
  if (!(num(datos.potencia?.[0]) > 0)) f.push('potencia contratada');
  if (!(num(datos.consumo?.[0]) + num(datos.consumo?.[1]) + num(datos.consumo?.[2]) > 0)) f.push('consumo');
  return f;
}
