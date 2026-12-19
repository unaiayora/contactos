// "Mi ley de ventas" (la herramienta de Diego) dentro del Panel: contadores del día,
// estadística con su "ley" (1 factura cada N visitas, 1 contrato cada N facturas) e histórico.
// Mismos cálculos que su app; los datos se guardan en la cuenta (tabla `dias`).

const DOW = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DOWS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESC = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const KEYS = ['v', 'f', 'd', 'df'];

const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const parse = (s) => { const a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dm = (d) => `${d.getDate()} ${MESC[d.getMonth()]}`;
export function nf(n, dec) {
  if (n == null || !Number.isFinite(n)) return '–';
  return n.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: dec == null ? 1 : dec });
}

/** Estado de la vista (se conserva mientras la app está abierta). */
export const ley = { dias: {}, sel: iso(new Date()), per: 'mes', off: 0, bsel: null, goal: 20, inicioMes: 27 };

export const val = (fecha, k) => +(ley.dias[fecha]?.[k] || 0);

// ── periodos ──
function cmOf(s) {
  const d = parse(s);
  const di = ley.inicioMes;
  let y = d.getFullYear(); let m = d.getMonth();
  if (di > 1 && d.getDate() >= di) m++;
  const l = new Date(y, m, 1);
  return { key: `${l.getFullYear()}-${p2(l.getMonth() + 1)}`, label: `${MES[l.getMonth()]} ${l.getFullYear()}`, short: `${MESC[l.getMonth()]} ${String(l.getFullYear()).slice(2)}` };
}
function periodAt(per, ref, off = 0) {
  if (per === 'sem') {
    const s = addDays(ref, -((ref.getDay() + 6) % 7) + 7 * off); const e = addDays(s, 6);
    return { s: iso(s), e: iso(e), label: `${dm(s)} – ${dm(e)}`, sub: 'Semana natural (lun–dom)' };
  }
  if (per === 'mes') {
    const di = ley.inicioMes;
    const y = ref.getFullYear(); let m = ref.getMonth();
    if (di > 1 && ref.getDate() >= di) m++;
    m += off;
    const l = new Date(y, m, 1);
    const s = di > 1 ? new Date(y, m - 1, di) : new Date(y, m, 1);
    const e = di > 1 ? new Date(y, m, di - 1) : new Date(y, m + 1, 0);
    return { s: iso(s), e: iso(e), label: `${MES[l.getMonth()]} ${l.getFullYear()}`, sub: `${di > 1 ? 'Mes comercial' : 'Mes'}: ${dm(s)} – ${dm(e)}` };
  }
  const ks = Object.keys(ley.dias).sort();
  return { s: ks[0] || '0000-00-00', e: ks.at(-1) || '9999-99-99', label: 'Todo el histórico', sub: ks.length ? `Desde el ${dm(parse(ks[0]))} ${parse(ks[0]).getFullYear()}` : 'Sin datos' };
}
function agg(s, e) {
  const a = { v: 0, f: 0, d: 0, df: 0, n: 0 };
  for (const [k, o] of Object.entries(ley.dias)) {
    if (k < s || k > e) continue;
    a.v += o.v || 0; a.f += o.f || 0; a.d += o.d || 0; a.df += o.df || 0;
    if ((o.v || 0) > 0) a.n++;
  }
  return a;
}
function rat(a) {
  const r = (x, y) => (y > 0 ? x / y : null);
  return { vf: r(a.v, a.f), fc: r(a.f, a.d), vc: r(a.v, a.d), vt: r(a.v, a.d + a.df), pf: a.v > 0 ? (a.f / a.v) * 100 : null, pc: a.f > 0 ? (a.d / a.f) * 100 : null, vd: r(a.v, a.n), tot: a.d + a.df };
}
function delta(cur, prev, lowerBetter) {
  if (cur == null || prev == null) return '';
  const d = cur - prev;
  if (Math.abs(d) < 0.05) return '<span class="delta">= igual que antes</span>';
  const good = lowerBetter ? d < 0 : d > 0;
  return `<span class="delta ${good ? 'good' : 'bad'}">${d < 0 ? '▼ ' : '▲ '}${nf(Math.abs(d))} vs. periodo anterior</span>`;
}

// ── vistas ──
function counter(k, label, hint, cls, big) {
  const n = val(ley.sel, k);
  return `<div class="ctr ${cls}${big ? ' big' : ''}"><div class="ctr-l"><b>${label}</b><span>${hint}</span></div>
    <div class="ctr-r"><button class="mn" data-ley="dec" data-k="${k}" aria-label="Quitar uno de ${label}">−</button>
    <input class="ctr-num" type="number" inputmode="numeric" min="0" data-ley-num="${k}" value="${n}" aria-label="${label}">
    <button class="pl" data-ley="inc" data-k="${k}" aria-label="Sumar uno a ${label}">+</button></div></div>`;
}

export function vistaDia() {
  const d = parse(ley.sel);
  const isToday = ley.sel === iso(new Date());
  const wk = periodAt('sem', d); const mo = periodAt('mes', d);
  const aw = agg(wk.s, wk.e); const am = agg(mo.s, mo.e);
  return `<div class="daynav"><button class="arrow" data-ley="prev" aria-label="Día anterior">‹</button>
      <div class="dayhead"><div class="dow">${DOW[d.getDay()]}</div><div class="dmy">${d.getDate()} de ${MES[d.getMonth()].toLowerCase()} de ${d.getFullYear()}</div></div>
      <button class="arrow" data-ley="next" aria-label="Día siguiente">›</button></div>
    <div class="daytools"><button class="chip${isToday ? ' on' : ''}" data-ley="today">Hoy</button>
      <input type="date" data-ley-pick value="${ley.sel}" aria-label="Ir a otra fecha"></div>
    <h2 class="ley-h">Venta directa</h2>
    ${counter('v', 'Visitas', 'puertas que has tocado', '', true)}
    ${counter('f', 'Facturas vistas', 'te enseñan la factura', 'f')}
    ${counter('d', 'Contratos directos', 'cerrados de esas facturas', 'd')}
    <h2 class="ley-h">Diferido (online)</h2>
    ${counter('df', 'Contratos diferidos', 'los que cierras online', 'x')}
    <div class="tarjeta ley-resumen"><div class="fila entre"><span class="meta">Esta semana</span><b>${aw.v} visitas · ${aw.d + aw.df} contratos</b></div>
      <div class="fila entre"><span class="meta">${mo.label}</span><b>${am.v} visitas · ${am.d + am.df} contratos</b></div></div>`;
}

function lawRow(title, n, unit, sub, dl) {
  const none = /–/.test(n);
  return `<div class="law-row"><div class="law-t">${title}</div>${none ? '<div class="law-n"><b class="none">–</b></div>' : `<div class="law-n"><span class="law-p">1 cada</span><b>${n}</b><span class="law-u">${unit}</span></div>`}<div class="law-s"><span>${sub}</span>${dl || ''}</div></div>`;
}
function buckets(P) {
  const out = [];
  if (ley.per === 'todo') {
    const map = {};
    for (const k of Object.keys(ley.dias).sort()) {
      const c = cmOf(k);
      const b = map[c.key] || (map[c.key] = { key: c.key, label: c.short, full: c.label, o: { v: 0, f: 0, d: 0, df: 0 } });
      for (const x of KEYS) b.o[x] += ley.dias[k][x] || 0;
    }
    return Object.keys(map).sort().map((k) => map[k]);
  }
  for (let d = parse(P.s), e = parse(P.e); d <= e; d = addDays(d, 1)) {
    const k = iso(d); const o = ley.dias[k] || {};
    out.push({ key: k, label: String(d.getDate()), full: `${DOWS[d.getDay()]} ${dm(d)}`, we: d.getDay() === 0 || d.getDay() === 6, o: { v: o.v || 0, f: o.f || 0, d: o.d || 0, df: o.df || 0 } });
  }
  return out;
}
export function textoSimulador(g) {
  const all = rat(agg('0000-00-00', '9999-99-99'));
  return all.vc
    ? `Con tu ley histórica necesitas unas <b>${nf(g * all.vc, 0)} visitas</b> y <b>${nf(g * all.fc, 0)} facturas</b>${all.vd ? ` (unos <b>${nf((g * all.vc) / all.vd, 0)} días</b> de trabajo)` : ''}.`
    : 'Aún no hay contratos directos para calcular.';
}

export function vistaEstadistica() {
  const P = periodAt(ley.per, new Date(), ley.off);
  const Q = ley.per === 'todo' ? null : periodAt(ley.per, new Date(), ley.off - 1);
  const a = agg(P.s, P.e); const r = rat(a); const b = Q ? rat(agg(Q.s, Q.e)) : null;
  const has = a.v > 0 || a.f > 0 || a.d > 0 || a.df > 0;
  const seg = `<div class="seg" role="tablist">${[['sem', 'Semana'], ['mes', 'Mes'], ['todo', 'Total']].map(([p, t]) => `<button data-ley="per" data-p="${p}" class="${ley.per === p ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const nav = `<div class="pernav"><button class="arrow" data-ley="poff" data-n="-1" aria-label="Periodo anterior"${ley.per === 'todo' ? ' disabled' : ''}>‹</button><div class="perl"><b>${P.label}</b><span>${P.sub}</span></div><button class="arrow" data-ley="poff" data-n="1" aria-label="Periodo siguiente"${ley.per === 'todo' || ley.off >= 0 ? ' disabled' : ''}>›</button></div>`;
  if (!has) return `${seg}${nav}<div class="tarjeta vacio-ley">Todavía no hay datos en este periodo. Apunta visitas, facturas y contratos en «Mi día» y aquí aparece tu ley.</div>`;
  const law = `<div class="tarjeta law">
    ${lawRow('Facturas que ves', nf(r.vf), 'visitas', `De cada 100 visitas, ${nf(r.pf)} te enseñan factura`, b ? delta(r.vf, b.vf, true) : '')}
    ${lawRow('Contratos directos', nf(r.fc), 'facturas', `De cada 100 facturas, ${nf(r.pc)} acaban en contrato`, b ? delta(r.fc, b.fc, true) : '')}
    ${lawRow('Contratos por visita', nf(r.vc, 0), 'visitas', `Solo directos${r.vt != null ? ` · con diferidos: 1 cada ${nf(r.vt, 0)}` : ''}`, b ? delta(r.vc, b.vc, true) : '')}</div>`;
  const tiles = `<div class="tiles">${[['Visitas', nf(a.v, 0)], ['Facturas', nf(a.f, 0)], ['Directos', nf(a.d, 0)], ['Diferidos', nf(a.df, 0)], ['Total contratos', nf(r.tot, 0)], ['Visitas / día', nf(r.vd, 0)]].map(([t, v]) => `<div class="tile"><span>${t}</span><b>${v}</b></div>`).join('')}</div>`;
  const flow = `<div class="tarjeta"><div class="flow"><div class="st"><b>${nf(a.v, 0)}</b><span>visitas</span></div><div class="ar"><b>${nf(r.pf)}%</b>→</div><div class="st"><b>${nf(a.f, 0)}</b><span>facturas</span></div><div class="ar"><b>${nf(r.pc)}%</b>→</div><div class="st"><b>${nf(a.d, 0)}</b><span>directos</span></div></div></div>`;
  const bk = buckets(P); const mx = Math.max(1, ...bk.map((x) => x.o.v));
  if (ley.bsel != null && !bk.some((x) => x.key === ley.bsel)) ley.bsel = null;
  const chart = `<div class="chart" role="group" aria-label="Visitas por ${ley.per === 'todo' ? 'mes' : 'día'}">${bk.map((x, i) => {
    const tot = x.o.d + x.o.df; const show = bk.length <= 14 || i % 5 === 0;
    return `<button class="bar${x.we ? ' we' : ''}${ley.bsel === x.key ? ' sel' : ''}" data-ley="bsel" data-key="${x.key}" aria-label="${x.full}: ${x.o.v} visitas, ${tot} contratos"><span class="bc">${tot > 0 ? tot : ''}</span><span class="bk"><span class="fill" style="height:${(x.o.v / mx) * 100}%"></span></span><span class="bl">${show ? x.label : ''}</span></button>`;
  }).join('')}</div>`;
  const sb = bk.find((x) => x.key === ley.bsel);
  const det = sb ? `<b>${sb.full}</b> · ${sb.o.v} visitas · ${sb.o.f} facturas · ${sb.o.d} directos · ${sb.o.df} diferidos` : 'Toca una barra para ver el detalle. El número de arriba es el total de contratos.';
  return `${seg}${nav}
    <h2 class="ley-h">Tu ley</h2>${law}
    <h2 class="ley-h">Embudo</h2>${flow}
    <h2 class="ley-h">Cifras</h2>${tiles}
    <h2 class="ley-h">${ley.per === 'todo' ? 'Visitas por mes comercial' : 'Visitas por día'}</h2><div class="tarjeta">${chart}<div class="bdet">${det}</div></div>
    <h2 class="ley-h">Simulador</h2><div class="tarjeta"><div class="sim"><label for="ley-goal">Quiero</label><input id="ley-goal" type="number" inputmode="numeric" min="1" value="${ley.goal}"><span>contratos directos</span></div><div class="sim-out" id="ley-simout">${textoSimulador(ley.goal)}</div></div>`;
}

export function vistaHistorico() {
  const ks = Object.keys(ley.dias).sort().reverse();
  const tools = `<div class="tools"><button class="btn" data-ley="csv"${ks.length ? '' : ' disabled'}>⬇️ Excel (CSV)</button>
    <label class="btn"><input type="file" accept=".json,application/json" data-ley-importar hidden>📥 Importar «Mi ley de ventas»</label></div>
    <div class="meta" style="margin-top:6px">Si usabas la app «Mi ley de ventas», en ella pulsa <b>Copia de seguridad</b> y sube aquí ese archivo: se pasan todos tus días.</div>`;
  if (!ks.length) return `${tools}<div class="tarjeta vacio-ley">Aún no hay días registrados.</div>`;
  const groups = []; let cur = null;
  for (const k of ks) {
    const c = cmOf(k);
    if (!cur || cur.key !== c.key) { cur = { key: c.key, label: c.label, days: [] }; groups.push(cur); }
    cur.days.push(k);
  }
  let html = tools;
  for (const g of groups) {
    const a = agg(g.days.at(-1), g.days[0]); const r = rat(a);
    html += `<div class="mh"><b>${g.label}</b><span>${nf(a.v, 0)} visitas · ${nf(r.tot, 0)} contratos · 1 factura/${nf(r.vf)} · 1 contr./${nf(r.fc)} fact.</span></div>
      <div class="rows"><div class="row hd"><span>Día</span><span>Vis.</span><span>Fac.</span><span>Dir.</span><span>Dif.</span></div>`;
    for (const k of g.days) {
      const d = parse(k); const o = ley.dias[k];
      const c = (x) => `<span class="${o[x] ? '' : 'z'}">${o[x] != null ? o[x] : '–'}</span>`;
      html += `<button class="row" data-ley="edit" data-date="${k}"><span>${DOWS[d.getDay()]} ${d.getDate()}</span>${c('v')}${c('f')}${c('d')}${c('df')}</button>`;
    }
    html += '</div>';
  }
  return `${html}<div class="meta" style="margin-top:10px">Toca un día para corregirlo. Vis. = visitas · Fac. = facturas · Dir. = contratos directos · Dif. = contratos diferidos.</div>`;
}

export function csvLey() {
  const rows = ['Fecha;Día;Visitas;Facturas;Directos;Diferidos;Mes comercial'];
  for (const k of Object.keys(ley.dias).sort()) {
    const o = ley.dias[k]; const d = parse(k);
    rows.push([k, DOW[d.getDay()], o.v || 0, o.f || 0, o.d || 0, o.df || 0, cmOf(k).label].join(';'));
  }
  return `\ufeff${rows.join('\n')}`;
}

/** Cambia el valor de un día en memoria. Devuelve el objeto del día (o null si queda vacío). */
export function poner(fecha, k, n) {
  const o = { ...(ley.dias[fecha] || {}) };
  o[k] = Math.max(0, Math.round(+n) || 0);
  if (KEYS.every((x) => !o[x])) { delete ley.dias[fecha]; return null; }
  ley.dias[fecha] = o;
  return o;
}

/** Mueve la vista según el botón pulsado. Devuelve true si hay que repintar. */
export function navegar(accion, el) {
  if (accion === 'prev' || accion === 'next') ley.sel = iso(addDays(parse(ley.sel), accion === 'prev' ? -1 : 1));
  else if (accion === 'today') ley.sel = iso(new Date());
  else if (accion === 'per') { ley.per = el.dataset.p; ley.off = 0; ley.bsel = null; }
  else if (accion === 'poff') { ley.off = Math.min(0, ley.off + Number(el.dataset.n)); ley.bsel = null; }
  else if (accion === 'bsel') ley.bsel = ley.bsel === el.dataset.key ? null : el.dataset.key;
  else return false;
  return true;
}
