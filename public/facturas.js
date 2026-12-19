// Pantallas de "Facturas": subir la factura, revisar los datos, elegir la tarifa y ver el informe.
// El informe es un borrador para el comercial: lo revisa y, si quiere, lo comparte o lo guarda en PDF.
import { leerFactura, calcular, faltaParaCalcular } from './factura.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = (n, dec = 2) => (n == null || !Number.isFinite(+n) ? '–' : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n));
const nfx = (n, dec = 2) => (n == null || !Number.isFinite(+n) ? '–' : (+n).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: dec }));
const pctx = (p) => (p == null ? '–' : `${Math.round(p * 1000) / 10} %`.replace('.', ','));
const fechaCorta = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const VACIO = () => ({ cliente: '', cups: '', comercializadora: '', tarifa_acceso: '2.0TD', desde: '', hasta: '', dias: '', potencia: ['', ''], consumo: ['', '', ''], total: '', alquiler: '', otros: '' });

/** Borrador en curso (se conserva al ir a Ajustes a cambiar una tarifa y volver). */
export const borrador = { id: null, contacto_id: null, contacto_nombre: '', datos: VACIO(), tarifaId: null, archivo: '', aviso: '' };

export function nuevoBorrador({ contacto_id = null, contacto_nombre = '' } = {}) {
  Object.assign(borrador, { id: null, contacto_id, contacto_nombre, datos: { ...VACIO(), cliente: contacto_nombre }, tarifaId: null, archivo: '', aviso: '' });
}

export function cargarBorrador(a) {
  const x = a.datos || {};
  Object.assign(borrador, { id: a.id, contacto_id: a.contacto_id, contacto_nombre: a.contacto_nombre || '', datos: { ...VACIO(), ...x.factura }, tarifaId: x.tarifa?.id || null, archivo: x.archivo || '', aviso: '' });
}

// ───────────────────── leer el archivo ─────────────────────
async function textoDePdf(archivo) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
  const lineas = [];
  for (let p = 1; p <= Math.min(doc.numPages, 6); p++) {
    const contenido = await (await doc.getPage(p)).getTextContent();
    // Agrupar los trozos de texto por renglón (misma altura) y ordenarlos de izquierda a derecha
    const filas = new Map();
    for (const it of contenido.items) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 3);
      if (!filas.has(y)) filas.set(y, []);
      filas.get(y).push(it);
    }
    for (const y of [...filas.keys()].sort((a, b) => b - a)) {
      lineas.push(filas.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(' '));
    }
  }
  return lineas.join('\n');
}

function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => mal(new Error('No se pudo cargar el lector de fotos. Revisa la conexión.')) });
    document.head.append(s);
  });
}

async function textoDeFoto(archivo, progreso) {
  if (!window.Tesseract) await cargarScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
  const r = await window.Tesseract.recognize(archivo, 'spa', {
    logger: (m) => { if (m.status === 'recognizing text') progreso?.(`Leyendo la foto… ${Math.round(m.progress * 100)} %`); },
  });
  return r.data.text;
}

/** Lee un PDF o una foto de factura y rellena el borrador. Devuelve el resumen de lo encontrado. */
export async function leerArchivo(archivo, progreso) {
  const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
  progreso?.(esPdf ? 'Leyendo el PDF…' : 'Preparando el lector de fotos…');
  const texto = esPdf ? await textoDePdf(archivo) : await textoDeFoto(archivo, progreso);
  if (!texto.trim()) throw new Error(esPdf ? 'Este PDF no tiene texto (es una imagen escaneada). Prueba a subir una foto o rellena los datos a mano.' : 'No he podido leer texto en la foto. Hazla con buena luz y de frente, o rellena los datos a mano.');
  const { datos, faltan } = leerFactura(texto);
  const d = borrador.datos;
  d.cliente = d.cliente || titularBonito(datos.titular);
  Object.assign(d, {
    cups: datos.cups || d.cups,
    comercializadora: datos.comercializadora || d.comercializadora,
    tarifa_acceso: datos.tarifa_acceso || d.tarifa_acceso,
    desde: datos.desde || d.desde,
    hasta: datos.hasta || d.hasta,
    dias: datos.dias ?? d.dias,
    potencia: datos.potencia.map((x, i) => (x || d.potencia[i] || '')),
    consumo: datos.consumo.map((x, i) => (x || x === 0 ? x : d.consumo[i])),
    total: datos.total ?? d.total,
    alquiler: datos.alquiler ?? d.alquiler,
  });
  borrador.archivo = archivo.name;
  borrador.aviso = faltan.length
    ? `No he encontrado ${faltan.join(', ')}. Rellénalo mirando la factura.`
    : 'He rellenado los datos de la factura. Revísalos antes de seguir.';
  if (datos.soloTotal) borrador.aviso += ' Solo venía el consumo total: si la factura lo trae por periodos (punta, llano, valle), repártelo.';
  return { faltan, texto };
}

const titularBonito = (t) => String(t || '').toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()).trim();

// ───────────────────── pantallas ─────────────────────
export function pantallaLista(analisis) {
  return `
    <div class="cabecera fija"><div><h1>Facturas</h1><div class="sub">Estudios de ahorro para tus clientes</div></div></div>
    <button class="btn primario enorme ancho" data-accion="factura-nueva">📄 Analizar una factura</button>
    <div class="acciones-2" style="margin-top:10px"><a class="btn" href="#/ajustes/tarifas">💶 Mis tarifas</a><a class="btn" href="guia.html#facturas" target="_blank" rel="noopener">❓ Cómo funciona</a></div>
    <section class="seccion"><div class="seccion-titulo"><h2>Estudios guardados</h2><span class="cuenta">${analisis.length}</span></div>
      ${analisis.length ? `<div class="tarjeta lista-simple">${analisis.map((a) => `<a class="fila entre estudio" href="#/facturas/${a.id}">
        <span class="crece"><b>${esc(a.cliente || a.contacto_nombre || 'Sin nombre')}</b><span class="meta"> · ${new Date(a.creado_en).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span></span>
        <b class="${a.ahorro_anual > 0 ? 'bueno' : 'malo'}">${a.ahorro_anual != null ? `${eur(a.ahorro_anual, 0)}/año` : ''}</b></a>`).join('')}</div>`
        : '<div class="tarjeta vacio-ley">Aún no has hecho ningún estudio. Pide al cliente una foto o el PDF de su última factura de luz y pulsa «Analizar una factura».</div>'}
    </section>`;
}

const campo = (nombre, etiqueta, valor, extra = '') => `<label class="campo">${etiqueta}<input name="${nombre}" value="${esc(valor ?? '')}" ${extra}></label>`;
const numCampo = (nombre, etiqueta, valor, paso = '0.01') => campo(nombre, etiqueta, valor, `type="number" inputmode="decimal" step="${paso}" min="0"`);

export function pantallaEditor(aj) {
  const d = borrador.datos;
  const tarifas = aj.tarifas || [];
  if (!tarifas.some((t) => t.id === borrador.tarifaId)) borrador.tarifaId = null;
  return `
    <div class="cabecera fija"><div><h1>${borrador.id ? 'Editar estudio' : 'Analizar factura'}</h1><div class="sub">${borrador.contacto_nombre ? `Para ${esc(borrador.contacto_nombre)}` : 'Revisa todo antes de enviarlo'}</div></div>
      <a class="icono-btn" href="#/facturas" aria-label="Volver">✕</a></div>

    <section class="seccion paso-factura"><div class="seccion-titulo"><h2>1 · Sube la factura</h2></div>
      <div class="tarjeta">
        <label class="subir-factura"><input type="file" accept="application/pdf,image/*" data-factura-archivo>
          <span class="icono-subir">📄</span><b>${borrador.archivo ? esc(borrador.archivo) : 'Elegir PDF o foto'}</b>
          <span class="meta">PDF de la comercializadora (lo más fiable) o una foto con buena luz</span></label>
        <div id="factura-progreso" class="meta oculto" role="status"></div>
        ${borrador.aviso ? `<div class="aviso-caja info" style="margin-top:10px">${esc(borrador.aviso)}</div>` : '<div class="meta" style="margin-top:8px">¿No tienes el archivo? Rellena los datos a mano aquí abajo.</div>'}
      </div></section>

    <section class="seccion"><div class="seccion-titulo"><h2>2 · Revisa los datos</h2></div>
      <form class="tarjeta" data-factura-form autocomplete="off">
        ${campo('cliente', 'Cliente', d.cliente, 'placeholder="Nombre del cliente"')}
        <div class="rejilla-2">${campo('comercializadora', 'Compañía actual', d.comercializadora)}${campo('tarifa_acceso', 'Peaje', d.tarifa_acceso)}</div>
        ${campo('cups', 'CUPS', d.cups, 'autocapitalize="characters"')}
        <div class="rejilla-2">${campo('desde', 'Desde', d.desde, 'type="date"')}${campo('hasta', 'Hasta', d.hasta, 'type="date"')}</div>
        ${numCampo('dias', 'Días facturados', d.dias, '1')}
        <h3 class="sub-form">Potencia contratada (kW)</h3>
        <div class="rejilla-2">${numCampo('potencia0', 'P1 · punta', d.potencia[0], '0.001')}${numCampo('potencia1', 'P2 · valle', d.potencia[1], '0.001')}</div>
        <h3 class="sub-form">Consumo (kWh)</h3>
        <div class="rejilla-3">${numCampo('consumo0', 'P1 · punta', d.consumo[0], '1')}${numCampo('consumo1', 'P2 · llano', d.consumo[1], '1')}${numCampo('consumo2', 'P3 · valle', d.consumo[2], '1')}</div>
        <h3 class="sub-form">Importes de su factura</h3>
        <div class="rejilla-2">${numCampo('total', 'Total que pagó (€)', d.total)}${numCampo('alquiler', 'Alquiler contador (€)', d.alquiler)}</div>
        ${numCampo('otros', 'Otros conceptos que seguiría pagando (€)', d.otros)}
        <div class="meta">Por ejemplo, un servicio de mantenimiento que no se quita. Déjalo vacío si no hay.</div>
      </form></section>

    <section class="seccion"><div class="seccion-titulo"><h2>3 · Elige la tarifa</h2><a class="btn mini fantasma" href="#/ajustes/tarifas">✏️ Editar tarifas</a></div>
      <div id="factura-tarifas">${listaTarifas(aj)}</div></section>

    <section class="seccion"><div class="seccion-titulo"><h2>4 · Resultado</h2></div>
      <div id="factura-resultado">${vistaPrevia(aj)}</div></section>`;
}

/** Lee el formulario al borrador. */
export function leerFormulario(form) {
  const f = Object.fromEntries(new FormData(form));
  const n = (x) => (x === '' || x == null ? '' : Number(x));
  Object.assign(borrador.datos, {
    cliente: f.cliente.trim(), comercializadora: f.comercializadora.trim(), tarifa_acceso: f.tarifa_acceso.trim(), cups: f.cups.trim().toUpperCase(),
    desde: f.desde, hasta: f.hasta, dias: n(f.dias),
    potencia: [n(f.potencia0), n(f.potencia1)], consumo: [n(f.consumo0), n(f.consumo1), n(f.consumo2)],
    total: n(f.total), alquiler: n(f.alquiler), otros: n(f.otros),
  });
  if (f.desde && f.hasta && !f.dias) {
    const dias = Math.round((new Date(f.hasta) - new Date(f.desde)) / 864e5);
    if (dias > 0) { borrador.datos.dias = dias; form.elements.dias.value = dias; }
  }
}

const impuestosDe = (aj) => ({ iva: aj.iva, impuesto_electrico: aj.impuesto_electrico, alquiler_contador_dia: aj.alquiler_contador_dia });

export function listaTarifas(aj) {
  const tarifas = aj.tarifas || [];
  if (!tarifas.length) return '<div class="tarjeta vacio-ley">No tienes tarifas. Añádelas en <a href="#/ajustes/tarifas">Ajustes → Tarifas</a>.</div>';
  const falta = faltaParaCalcular(borrador.datos);
  const res = falta.length ? [] : tarifas.map((t) => calcular(borrador.datos, t, impuestosDe(aj)));
  const mejor = res.length ? res.reduce((m, r, i) => (r.total < res[m].total ? i : m), 0) : -1;
  return `<div class="tarifas-elegir">${tarifas.map((t, i) => {
    const r = res[i];
    const sel = borrador.tarifaId === t.id;
    return `<label class="tarifa-op${sel ? ' sel' : ''}"><input type="radio" name="tarifa" value="${esc(t.id)}" data-factura-tarifa ${sel ? 'checked' : ''}>
      <span class="crece"><b>${esc(t.nombre)}</b>${i === mejor && res.length > 1 ? ' <span class="chip cliente">La más barata</span>' : ''}
        <span class="meta">${esc(t.comercializadora || '')}${t.comercializadora ? ' · ' : ''}${precioCorto(t)}</span></span>
      <span class="tarifa-cifra">${r ? `<b>${eur(r.total)}</b>${r.ahorro != null ? `<span class="${r.ahorro >= 0 ? 'bueno' : 'malo'}">${r.ahorro >= 0 ? 'ahorra' : 'paga más'} ${eur(Math.abs(r.ahorro))}</span>` : ''}` : ''}</span></label>`;
  }).join('')}</div>${falta.length ? `<div class="meta" style="margin-top:8px">Para comparar falta: ${falta.join(', ')}.</div>` : ''}`;
}

const precioCorto = (t) => {
  const e = t.energia; const unico = e[0] === e[1] && e[1] === e[2];
  return `${unico ? `${nfx(e[0], 4)} €/kWh` : `${nfx(e[0], 4)} / ${nfx(e[1], 4)} / ${nfx(e[2], 4)} €/kWh`} · pot. ${nfx(t.potencia[0], 4)} / ${nfx(t.potencia[1], 4)} €/kW·día`;
};

/** Datos completos del estudio (lo que se guarda). */
export function estudioActual(aj) {
  const tarifa = (aj.tarifas || []).find((t) => t.id === borrador.tarifaId);
  if (!tarifa || faltaParaCalcular(borrador.datos).length) return null;
  const resultado = calcular(borrador.datos, tarifa, impuestosDe(aj));
  return {
    contacto_id: borrador.contacto_id,
    cliente: borrador.datos.cliente,
    ahorro_anual: resultado.ahorroAnual,
    datos: { factura: { ...borrador.datos }, tarifa: { ...tarifa }, resultado, comercial: aj.mi_nombre || '', fecha: new Date().toISOString(), archivo: borrador.archivo },
  };
}

export function vistaPrevia(aj) {
  const falta = faltaParaCalcular(borrador.datos);
  if (falta.length) return `<div class="tarjeta vacio-ley">Completa ${falta.join(', ')} para ver la comparativa.</div>`;
  const e = estudioActual(aj);
  if (!e) return '<div class="tarjeta vacio-ley">Elige una tarifa para ver el estudio.</div>';
  return `${informeHTML(e.datos)}
    <div class="aviso-caja" style="margin-top:12px">Esto es un <b>borrador</b>: revisa las cifras. Cuando esté bien, guárdalo y podrás enviarlo o descargarlo en PDF.</div>
    <button class="btn primario enorme ancho" style="margin-top:12px" data-accion="factura-guardar">💾 Guardar estudio</button>`;
}

// ───────────────────── informe ─────────────────────
export function informeHTML(x) {
  const f = x.factura; const t = x.tarifa; const r = x.resultado;
  const ahorra = r.ahorro != null && r.ahorro > 0;
  const periodo = f.desde && f.hasta ? `${fechaCorta(f.desde)} – ${fechaCorta(f.hasta)}` : `${r.dias} días`;
  const filaPot = r.lineasPotencia.map((l) => `<tr><td>Potencia ${l.periodo}</td><td>${nfx(l.kW, 3)} kW × ${nfx(l.precio, 6)} €/kW·día × ${l.dias} días</td><td>${eur(l.importe)}</td></tr>`).join('');
  const filaEn = r.lineasEnergia.filter((l) => l.kWh > 0).map((l) => `<tr><td>Energía ${l.periodo}</td><td>${nfx(l.kWh, 0)} kWh × ${nfx(l.precio, 6)} €/kWh</td><td>${eur(l.importe)}</td></tr>`).join('');
  return `<article class="informe">
    <header class="inf-cab">
      <div><div class="inf-etq">Estudio de ahorro · Factura de luz</div><h2>${esc(f.cliente || 'Cliente')}</h2>
        <div class="inf-meta">${f.cups ? `CUPS ${esc(f.cups)} · ` : ''}${esc(f.tarifa_acceso || '')}${f.comercializadora ? ` · Hoy con ${esc(f.comercializadora)}` : ''}</div></div>
      <div class="inf-fecha">${new Date(x.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}${x.comercial ? `<br>Preparado por ${esc(x.comercial)}` : ''}</div>
    </header>

    <div class="inf-destacado ${ahorra ? 'si' : 'no'}">
      ${r.ahorro == null ? `<div class="inf-grande">${eur(r.total)}</div><div>pagaría con <b>${esc(t.nombre)}</b> por esta misma factura</div>`
        : ahorra ? `<div class="inf-etq">Ahorro estimado al año</div><div class="inf-grande">${eur(r.ahorroAnual, 0)}</div>
          <div>En esta factura: <b>${eur(r.ahorro)}</b> menos (${pctx(r.ahorroPct)}) con <b>${esc(t.nombre)}</b></div>`
        : `<div class="inf-etq">Sin ahorro con esta tarifa</div><div class="inf-grande">+${eur(-r.ahorro)}</div><div>pagaría de más en esta factura con <b>${esc(t.nombre)}</b></div>`}
    </div>

    <div class="inf-comparar">
      <div><span>Su factura actual</span><b>${eur(r.actual)}</b><small>${periodo}</small></div>
      <div class="flecha">→</div>
      <div class="nueva"><span>Con ${esc(t.nombre)}</span><b>${eur(r.total)}</b><small>mismos consumos y potencia</small></div>
    </div>

    <h3>Su consumo</h3>
    <table class="inf-tabla"><tbody>
      <tr><td>Periodo</td><td>${periodo}</td></tr>
      <tr><td>Potencia contratada</td><td>P1 ${nfx(f.potencia[0], 3)} kW · P2 ${nfx(f.potencia[1], 3)} kW</td></tr>
      <tr><td>Consumo</td><td>${nfx(r.totalKwh, 0)} kWh (punta ${nfx(f.consumo[0], 0)} · llano ${nfx(f.consumo[1], 0)} · valle ${nfx(f.consumo[2], 0)})</td></tr>
      ${r.precioMedioActual ? `<tr><td>Precio medio</td><td>Ahora ${nfx(r.precioMedioActual, 3)} €/kWh → ${nfx(r.precioMedioNuevo, 3)} €/kWh</td></tr>` : ''}
    </tbody></table>

    <h3>Cómo quedaría la factura con ${esc(t.nombre)}</h3>
    <table class="inf-tabla desglose"><tbody>
      ${filaPot}${filaEn}
      ${r.cuota ? `<tr><td>Cuota fija</td><td>${nfx(t.cuota_mes)} €/mes</td><td>${eur(r.cuota)}</td></tr>` : ''}
      <tr><td>Impuesto eléctrico</td><td>${nfx(r.impuestos.impuesto_electrico, 4)} %</td><td>${eur(r.impuestoElectrico)}</td></tr>
      <tr><td>Alquiler del contador</td><td></td><td>${eur(r.contador)}</td></tr>
      ${r.otros ? `<tr><td>Otros conceptos</td><td></td><td>${eur(r.otros)}</td></tr>` : ''}
      <tr><td>IVA</td><td>${nfx(r.impuestos.iva)} %</td><td>${eur(r.iva)}</td></tr>
      <tr class="total"><td>Total</td><td></td><td>${eur(r.total)}</td></tr>
    </tbody></table>

    <p class="inf-nota">Estimación hecha con los consumos y la potencia de la factura ${f.desde ? `del ${fechaCorta(f.desde)} al ${fechaCorta(f.hasta)}` : `de ${r.dias} días`}${t.comercializadora ? ` y los precios de ${esc(t.comercializadora)}` : ''} sin descuentos temporales. Impuestos vigentes: impuesto eléctrico ${nfx(r.impuestos.impuesto_electrico, 2)} % e IVA ${nfx(r.impuestos.iva)} %. El ahorro anual multiplica el de esta factura por los días del año: el real depende del consumo de cada mes.${t.notas ? ` ${esc(t.notas)}` : ''}</p>
  </article>`;
}

export function pantallaInforme(a) {
  return `
    <div class="cabecera fija no-imprimir"><div><h1>Estudio</h1><div class="sub">${esc(a.cliente || a.contacto_nombre || '')}</div></div>
      <a class="icono-btn" href="#/facturas" aria-label="Volver">✕</a></div>
    ${informeHTML(a.datos)}
    <div class="acciones-informe no-imprimir">
      <button class="btn wa grande" data-accion="factura-whatsapp" data-id="${a.id}">Enviar resumen por WhatsApp</button>
      <div class="acciones-2"><button class="btn" data-accion="factura-pdf">⬇️ Guardar en PDF</button><button class="btn" data-accion="factura-editar" data-id="${a.id}">✏️ Editar</button></div>
      ${a.contacto_id ? `<a class="btn fantasma ancho" href="#/contacto/${a.contacto_id}">Ver contacto</a>` : ''}
      <button class="btn fantasma peligro ancho" data-accion="factura-borrar" data-id="${a.id}">Borrar estudio</button>
    </div>`;
}

/** Texto para mandar al cliente por WhatsApp (el comercial lo ve antes de enviarlo). */
export function textoWhatsApp(a, primerNombre) {
  const r = a.datos.resultado; const t = a.datos.tarifa;
  const nombre = primerNombre ? ` ${primerNombre}` : '';
  if (r.ahorro != null && r.ahorro > 0) {
    return `Hola${nombre}, he revisado tu factura de luz. Con la tarifa ${t.nombre} esa misma factura te habría salido por ${eur(r.total)} en lugar de ${eur(r.actual)}: ${eur(r.ahorro)} menos, unos ${eur(r.ahorroAnual, 0)} al año. ¿Te lo explico y vemos cómo hacer el cambio?`;
  }
  return `Hola${nombre}, he revisado tu factura de luz con la tarifa ${t.nombre}: te saldría por ${eur(r.total)} (ahora pagas ${eur(r.actual)}). ¿Lo hablamos?`;
}
