import { barras, activarTooltips, barrasH, anillo } from './graficos.js';
import * as Ley from './ley.js';
import * as Fac from './facturas.js';
import { primerNombre, nombreLimpio } from './nombres.js';

// ───────────────────────── utilidades ─────────────────────────
const $ = (s, r = document) => r.querySelector(s);
/** true en la versión publicada en GitHub Pages: todo funciona dentro del móvil, sin servidor. */
const LOCAL = !!window.MODO_LOCAL;
const local = () => import('./nav/servidor.js');
/** true en la versión en la nube (Cloudflare): cuentas por comercial, avisos y copias automáticas. */
const NUBE = !!window.MODO_NUBE;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('es-ES');
const pct = (p) => (p === null || p === undefined ? '—' : p > 0 && p < 0.005 ? '<1 %' : `${Math.round(p * 100)} %`);
const euros = (v) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v || 0);
const iniciales = (n) => (String(n || '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('') || '#').toUpperCase();
const nombreDe = (c) => c.nombre || c.telefono_fmt || `+${c.telefono}`;

function haceCuanto(ms) {
  if (!ms) return 'sin registrar';
  const d = Date.now() - ms;
  const min = Math.round(d / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias === 1) return 'ayer';
  if (dias < 31) return `hace ${dias} días`;
  const meses = Math.floor(dias / 30.44);
  if (meses < 12) return `hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const anos = Math.floor(meses / 12);
  return `hace ${anos} ${anos === 1 ? 'año' : 'años'}`;
}
const fmtFechaHora = (ms) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
const fmtFecha = (f) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(`${f}T12:00:00`));
const hoyIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const I = {
  hoy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  contactos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-7"/></svg>',
  ajustes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.2-.8 1-1 1.2-.4.2-.7.1a8 8 0 0 1-2.4-1.5 9 9 0 0 1-1.6-2c-.2-.3 0-.5.1-.6l.5-.6.3-.5v-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.5 13.5 0 0 0 5.2 4.6c3 1.2 3 .8 3.6.7a3 3 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.1-.3-.2-.6-.4zM12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zm8.4-18.2A11.8 11.8 0 0 0 1.7 17.8L0 24l6.3-1.7a11.8 11.8 0 0 0 5.7 1.4A11.8 11.8 0 0 0 20.4 3.6z"/></svg>',
  mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  atras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  recargar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg>',
  visita: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  factura: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>',
  contrato: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  saltar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 4 10 8-10 8z"/><path d="M19 5v14"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  editar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>',
};

// ───────────────────────── API ─────────────────────────
async function api(ruta, { method = 'GET', body } = {}) {
  if (LOCAL) return (await local()).pedir(method, ruta, body);
  const r = await fetch(`api${ruta}`, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 && !['/login', '/registro', '/password'].includes(ruta)) {
    pintarLogin();
    throw new Error('Sesión caducada');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Algo ha fallado');
  return j;
}

/** Descarga un archivo (CSV de contactos o copia de seguridad). */
async function descargar(ruta) {
  if (!LOCAL) { location.href = `api${ruta === '/exportar/copia' ? '/exportar/copia.json' : ruta}`; return; }
  const { nombre, tipo, datos } = await (await local()).descargar(ruta);
  const url = URL.createObjectURL(new Blob([datos], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  if (ruta === '/exportar/copia') localStorage.setItem('ultima-copia', String(Date.now()));
}

// ───────────────────────── avisos en pantalla ─────────────────────────
let toastTimer;
function toast(texto, { deshacer } = {}) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(texto)}</span>${deshacer ? '<button type="button">Deshacer</button>' : ''}`;
  t.classList.remove('oculto');
  if (deshacer) t.querySelector('button').onclick = () => { t.classList.add('oculto'); deshacer(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('oculto'), deshacer ? 6000 : 3000);
}
const fallo = (e) => { if (e.message !== 'Sesión caducada') toast(`⚠️ ${e.message}`); };

function abrirModal(html) {
  const capa = $('#capa-modal');
  capa.innerHTML = `<div class="velo"><div class="hoja" role="dialog" aria-modal="true"><div class="asa"></div>${html}</div></div>`;
  capa.querySelector('.velo').addEventListener('click', (e) => { if (e.target.classList.contains('velo')) cerrarModal(); });
  capa.querySelector('input, textarea')?.focus();
}
const cerrarModal = () => { $('#capa-modal').innerHTML = ''; };

// ───────────────────────── estructura ─────────────────────────
const estado = { lista: '', q: '', contactos: [], total: 0, avisosHoy: 0 };

function pintarEstructura() {
  $('#raiz').innerHTML = `
    <main id="app"></main>
    <nav class="barra"><div class="dentro">
      <a href="#/hoy" data-nav="hoy">${I.hoy}<span>Hoy</span><span class="punto oculto" id="punto-hoy"></span></a>
      <a href="#/contactos" data-nav="contactos">${I.contactos}<span>Contactos</span></a>
      <a href="#/facturas" data-nav="facturas">${I.factura}<span>Facturas</span></a>
      <a href="#/panel" data-nav="panel">${I.panel}<span>Panel</span></a>
      <a href="#/ajustes" data-nav="ajustes">${I.ajustes}<span>Ajustes</span></a>
    </div></nav>`;
}

/** Nube: crear cuenta o entrar (cada comercial tiene la suya, con sus propios datos). */
function pintarCuenta(modo = localStorage.getItem('tiene-cuenta') ? 'entrar' : 'registro') {
  cerrarModal();
  const registro = modo === 'registro';
  $('#raiz').innerHTML = `
    <div class="login"><form class="tarjeta" data-form="${registro ? 'registro' : 'login'}">
      <div class="marca"><img src="icons/icono-192.png" alt=""><div><h1>${registro ? '¡Bienvenido! 👋' : 'Hola de nuevo 👋'}</h1><div class="meta">${registro ? 'Crea tu cuenta en 1 minuto. Es gratis.' : 'Entra con tu email y tu contraseña'}</div></div></div>
      ${esIOS() && !esInstalada() ? '<div class="aviso-caja" style="margin-bottom:6px"><b>En iPhone:</b> primero pulsa Compartir ⬆️ → «Añadir a pantalla de inicio» y abre la app desde el icono. Si no, no te llegarán los avisos.</div>' : ''}
      ${registro ? `<label class="campo">¿Cómo te llamas?<input type="text" name="nombre" autocomplete="name" placeholder="Diego García" required>
        <span class="ayuda">Sale en tus mensajes: «Hola Ana, soy Diego…»</span></label>` : ''}
      <label class="campo">Email<input type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" required></label>
      <label class="campo">${registro ? 'Crea una contraseña' : 'Contraseña'}<input type="password" name="password" autocomplete="${registro ? 'new-password' : 'current-password'}" ${registro ? 'minlength="8"' : ''} required>
        ${registro ? '<span class="ayuda">Mínimo 8 caracteres. Con ella entras desde cualquier móvil.</span>' : ''}</label>
      <button class="btn primario enorme" style="margin-top:16px">${registro ? 'Crear mi cuenta' : 'Entrar'}</button>
      <div class="error oculto"></div>
      <button type="button" class="btn fantasma ancho" style="margin-top:8px" data-accion="cambiar-cuenta" data-valor="${registro ? 'entrar' : 'registro'}">${registro ? 'Ya tengo cuenta → Entrar' : '¿Primera vez? Crear cuenta'}</button>
      ${registro ? '' : '<details class="extra" style="margin-top:6px"><summary>He olvidado la contraseña</summary><p class="meta">Pídesela a quien te pasó la app: puede ponerte una nueva en un minuto. Tus contactos no se pierden.</p></details>'}
      <a class="enlace-guia centrado" href="guia.html" target="_blank" rel="noopener">¿Qué es esto? Mira cómo funciona</a>
    </form></div>`;
  $(registro ? 'input[name=nombre]' : 'input[name=email]').focus();
}

function pintarLogin() {
  if (NUBE) return pintarCuenta('entrar');
  cerrarModal();
  $('#raiz').innerHTML = `
    <div class="login"><form class="tarjeta" data-form="login">
      <div class="marca"><img src="icons/icono-192.png" alt=""><div><h1>Automatizador</h1><div class="meta">Tus contactos de WhatsApp, en piloto automático</div></div></div>
      <label class="campo">Contraseña<input type="password" name="password" autocomplete="current-password" required></label>
      <button class="btn primario enorme" style="margin-top:16px">Entrar</button>
      <div class="error oculto"></div>
      <a class="enlace-guia centrado" href="guia.html">¿Primera vez? Mira cómo funciona</a>
    </form></div>`;
  $('input[name=password]').focus();
}

/** Primer arranque: la app aún no tiene contraseña. */
function pintarConfigurar() {
  cerrarModal();
  $('#raiz').innerHTML = `
    <div class="login"><form class="tarjeta" data-form="configurar">
      <div class="marca"><img src="icons/icono-192.png" alt=""><div><h1>¡Bienvenido! 👋</h1><div class="meta">Vamos a dejar tu app lista en 1 minuto</div></div></div>
      <label class="campo">¿Cómo te llamas?<input type="text" name="nombre" autocomplete="given-name" placeholder="Diego" required>
        <span class="ayuda">Sale en tus mensajes: «Hola Ana, soy Diego…»</span></label>
      ${LOCAL && esIOS() && !esInstalada() ? '<div class="aviso-caja" style="margin-top:12px"><b>Antes de empezar:</b> pulsa Compartir ⬆️ → «Añadir a pantalla de inicio» y abre la app desde el icono. En iPhone, lo que hagas aquí en Safari no pasa a la app.</div>' : ''}
      ${LOCAL ? '<p class="meta" style="margin-top:12px">🔒 Tus contactos se guardan solo en este móvil. No hace falta contraseña.</p>' : `<label class="campo">Crea tu contraseña<input type="password" name="password" autocomplete="new-password" minlength="8" required>
        <span class="ayuda">Mínimo 8 caracteres. La usarás para entrar.</span></label>
      <label class="campo">Repite la contraseña<input type="password" name="repetir" autocomplete="new-password" minlength="8" required></label>`}
      <button class="btn primario enorme" style="margin-top:18px">Empezar</button>
      <div class="error oculto"></div>
      <a class="enlace-guia centrado" href="guia.html" target="_blank" rel="noopener">¿Qué es esto? Mira cómo funciona</a>
    </form></div>`;
  $('input[name=nombre]').focus();
}

async function router() {
  if (!$('#app')) pintarEstructura();
  const [, vista = 'hoy', id] = (location.hash || '#/hoy').split('/');
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('activo', a.dataset.nav === (vista === 'contacto' ? 'contactos' : vista)));
  $('#app').innerHTML = '<div class="cargando">Cargando…</div>';
  window.scrollTo(0, 0);
  try {
    if (vista === 'contactos') await vistaContactos();
    else if (vista === 'contacto') await vistaContacto(id);
    else if (vista === 'panel') await vistaPanel(id);
    else if (vista === 'facturas') await vistaFacturas(id);
    else if (vista === 'ajustes') await vistaAjustes(id);
    else await vistaHoy();
  } catch (e) {
    if (e.message !== 'Sesión caducada') $('#app').innerHTML = `<div class="vacio"><span class="emoji">😕</span>${esc(e.message)}<br><br><button class="btn" data-accion="recargar">Reintentar</button></div>`;
  }
}
const recargarVista = () => router();

// ───────────────────────── HOY ─────────────────────────
const enlaceContacto = (c, texto) => `<a href="#/contacto/${c.id}" class="enlace-limpio">${esc(texto ?? nombreDe(c))}</a>`;

function tarjetaTarea(t, { totalPasos, destacada = false, posicion = '' } = {}) {
  const c = t.contacto;
  const meta = t.tipo === 'seguimiento'
    ? `Seguimiento · mensaje ${t.paso} de ${totalPasos}`
    : `Último contacto: ${haceCuanto(c.ultimo_contacto)}`;
  return `<div class="tarjeta tarea ${destacada ? 'siguiente' : ''}">
    ${destacada ? `<div class="etiqueta">Siguiente${posicion ? ` · ${posicion}` : ''}</div>` : ''}
    <div class="fila">
      <div class="avatar">${esc(iniciales(c.nombre))}</div>
      <div class="crece"><div class="nombre">${enlaceContacto(c)}</div><div class="meta">${esc(meta)}</div></div>
    </div>
    ${t.error ? `<div class="aviso-caja" style="margin-top:10px">${esc(t.error)}</div>` : ''}
    <div class="mensaje-previo ${destacada ? '' : 'recortado'}">${esc(t.texto)}</div>
    <a class="btn wa enorme" href="${esc(t.enlace)}" target="_blank" rel="noopener" data-accion="enviar" data-id="${t.id}" data-nombre="${esc(nombreDe(c))}">${I.wa} Enviar por WhatsApp</a>
    <div class="acciones-3">
      <button class="btn" data-accion="editar-tarea" data-id="${t.id}">${I.editar}<span>Editar</span></button>
      ${t.tipo === 'seguimiento'
        ? `<button class="btn" data-accion="respondio" data-id="${c.id}">${I.chat}<span>Respondió</span></button>`
        : `<button class="btn" data-accion="hablado" data-id="${c.id}">${I.check}<span>Ya hablé</span></button>`}
      <button class="btn" data-accion="saltar" data-id="${t.id}" data-tipo="${t.tipo}">${I.saltar}<span>Saltar</span></button>
    </div>
  </div>`;
}

function filaTarea(t) {
  const c = t.contacto;
  return `<div class="tarjeta compacta">
    <div class="avatar">${esc(iniciales(c.nombre))}</div>
    <div class="crece"><div class="nombre">${enlaceContacto(c, c.nombre || c.telefono_fmt)}</div><div class="meta">${esc(haceCuanto(c.ultimo_contacto))}</div></div>
    <a class="btn wa redondo" href="${esc(t.enlace)}" target="_blank" rel="noopener" data-accion="enviar" data-id="${t.id}" data-nombre="${esc(nombreDe(c))}" aria-label="Enviar a ${esc(nombreDe(c))}">${I.wa}</a>
  </div>`;
}

const MOTIVOS = { nuevo_contacto: 'Contacto nuevo: ¿dónde lo guardas?', fin_conversacion: 'Ha respondido. Cuando acabéis de hablar: ¿qué hacemos?' };
function botonesDecision(c) {
  const ops = c.decision_motivo === 'nuevo_contacto'
    ? [['seguimiento', '🔥 A Seguimiento', 'primario ancho'], ['posible', '📇 Posible cliente', ''], ['cliente', '✅ Es cliente', '']]
    : [['manual', '✋ Lo llevo yo', 'primario ancho'], ['reanudar', '🤖 Seguir automático', ''], ['posible', '📇 Posible cliente', ''], ['cliente', '✅ Es cliente', ''], ['baja', '🚫 Baja', 'peligro']];
  return `<div class="decision-grid">${ops.map(([v, t, cls]) => `<button class="btn ${cls}" data-accion="decidir" data-id="${c.id}" data-valor="${v}">${t}</button>`).join('')}</div>`;
}
function tarjetaDecision(c) {
  return `<div class="tarjeta">
    <div class="fila"><div class="avatar">${esc(iniciales(c.nombre))}</div>
      <div class="crece"><div class="nombre">${enlaceContacto(c)}</div><div class="meta">${esc(MOTIVOS[c.decision_motivo] || '')}</div></div>
      <a class="btn wa redondo" href="https://wa.me/${esc(c.telefono)}" target="_blank" rel="noopener" aria-label="Abrir chat">${I.wa}</a></div>
    ${c.ultimo_texto ? `<div class="mensaje-previo recortado">💬 ${esc(c.ultimo_texto)}</div>` : ''}
    ${botonesDecision(c)}
  </div>`;
}

// ── Instalar la app en el móvil ──
let eventoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; });
const esInstalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

function tarjetaInstalar() {
  if (esInstalada() || localStorage.getItem('instalar-oculto')) return '';
  const cuerpo = esIOS()
    ? 'Pulsa <b>Compartir</b> <span aria-hidden="true">⬆️</span> abajo en Safari y luego <b>«Añadir a pantalla de inicio»</b>. Así se abre como una app y recibes los avisos.'
    : eventoInstalar
      ? 'Tenla como una app más del móvil, con su icono y sus avisos.'
      : 'En Chrome: menú <b>⋮</b> → <b>«Instalar aplicación»</b> (o «Añadir a pantalla de inicio»).';
  return `<div class="tarjeta instalar"><div class="fila"><img src="icons/icono-192.png" alt="" class="icono-app">
    <div class="crece"><b>Instala la app en tu móvil</b><div class="meta">${cuerpo}</div></div></div>
    <div class="acciones">${eventoInstalar && !esIOS() ? '<button class="btn primario" data-accion="instalar">Instalar</button>' : ''}
    <button class="btn fantasma" data-accion="ocultar-instalar">Ahora no</button></div></div>`;
}

/** Lista de primeros pasos hasta que la app está lista para usarse. */
function tarjetaPrimerosPasos(d) {
  if (localStorage.getItem('pasos-ocultos')) return '';
  const permiso = 'Notification' in window ? Notification.permission : 'no';
  const instalar = esInstalada() ? '' : eventoInstalar && !esIOS()
    ? '<button class="btn mini primario" data-accion="instalar">Instalar</button>'
    : `<span class="meta">${esIOS() ? 'Compartir ⬆️ → «Añadir a pantalla de inicio»' : 'Menú ⋮ → «Instalar aplicación»'}</span>`;
  const pasos = [
    ['Instala la app en el móvil', esInstalada(), instalar],
    ...(LOCAL ? [] : [['Activa los avisos', permiso === 'granted', '<button class="btn mini" data-accion="activar-push">Activar</button>']]),
    ['Mete tus contactos', d.totalContactos > 0, '<a class="btn mini" href="#/ajustes/importar">Importar</a>'],
    ['Mira cómo funciona (5 min)', !!localStorage.getItem('guia-vista'), '<a class="btn mini" href="guia.html" target="_blank" rel="noopener">Ver guía</a>'],
  ];
  const hechos = pasos.filter((p) => p[1]).length;
  if (hechos === pasos.length) return '';
  return `<div class="tarjeta primeros-pasos"><div class="fila"><b class="crece">🚀 Primeros pasos</b><span class="meta">${hechos} de ${pasos.length}</span></div>
    ${pasos.map(([t, ok, accion], i) => `<div class="paso ${ok ? 'hecho' : ''}"><span class="marca">${ok ? '✓' : i + 1}</span><span class="crece">${t}</span>${ok ? '' : accion}</div>`).join('')}
    <button class="btn mini fantasma" data-accion="ocultar-pasos" style="margin-top:4px;padding-left:0">Ocultar</button></div>`;
}

async function vistaHoy() {
  const d = await api('/hoy');
  const p = d.progreso;
  const fecha = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const [primera, ...resto] = d.reactivacion;
  const avisos = d.decisiones.length + d.seguimiento.length;
  const punto = $('#punto-hoy');
  if (punto) { punto.textContent = avisos; punto.classList.toggle('oculto', !avisos); }
  const pctHoy = p.objetivo ? Math.min(p.hechos / p.objetivo, 1) : 0;

  let html = `<header class="cabecera fija"><div class="crece"><h1>Hoy</h1><div class="sub">${esc(fecha[0].toUpperCase() + fecha.slice(1))}</div></div>
    <div class="contador" aria-label="${p.hechos} de ${p.objetivo}"><b>${p.hechos}</b>/${p.objetivo}</div>
    <a class="icono-btn" href="guia.html#hoy" target="_blank" rel="noopener" aria-label="Ayuda" style="text-decoration:none;font-weight:700">?</a>
    <button class="icono-btn" data-accion="recargar" aria-label="Actualizar">${I.recargar}</button>
    <div class="progreso-fijo"><div style="width:${pctHoy * 100}%"></div></div></header>`;

  html += tarjetaPrimerosPasos(d);
  if (LOCAL && d.totalContactos > 0 && Date.now() - Number(localStorage.getItem('ultima-copia') || 0) > 7 * 864e5) {
    html += `<div class="tarjeta aviso-copia"><div class="fila"><span class="emoji-grande">💾</span><div class="crece"><b>Toca hacer tu copia de la semana</b>
      <div class="meta">Tus contactos están solo en este móvil. Guarda la copia en Drive, iCloud o mándatela por WhatsApp.</div></div></div>
      <button class="btn primario ancho" style="margin-top:10px" data-accion="descargar" data-ruta="/exportar/copia">Descargar copia</button></div>`;
  }

  html += `<div class="tarjeta"><div class="objetivo">${anillo(p.hechos, p.objetivo)}
    <div class="crece"><div class="grande">${p.hechos} <span class="meta" style="font-size:1rem">de ${p.objetivo}</span></div>
    <div>${p.faltan ? `Te faltan <b>${p.faltan}</b> para el objetivo de hoy` : '🎉 ¡Objetivo de hoy cumplido!'}</div>
    <div class="meta">${nf.format(d.elegibles)} contactos más llevan +3 meses sin hablar contigo</div></div></div>
    ${d.modo === 'semi' && !localStorage.getItem('ayuda-semi') ? `<div class="aviso-caja info" style="margin-top:12px">Pulsa <b>Enviar por WhatsApp</b>: se abre el chat con el mensaje escrito, lo envías y vuelves aquí. El contador se actualiza solo.<div><button class="btn mini fantasma" data-accion="ocultar-ayuda" style="padding-left:0">Entendido</button></div></div>` : ''}
  </div>`;

  if (d.decisiones.length) {
    html += `<section class="seccion"><div class="seccion-titulo"><h2>🤔 Tienes que decidir</h2><span class="cuenta">${d.decisiones.length}</span></div>
      <div class="lista-tarjetas">${d.decisiones.map(tarjetaDecision).join('')}</div></section>`;
  }
  if (d.enConversacion.length) {
    html += `<section class="seccion"><div class="seccion-titulo"><h2>💬 Han respondido</h2><span class="cuenta">${d.enConversacion.length}</span></div>
      <div class="lista-tarjetas">${d.enConversacion.map((c) => `<div class="tarjeta compacta">
        <div class="avatar">${esc(iniciales(c.nombre))}</div>
        <div class="crece"><div class="nombre">${enlaceContacto(c)}</div><div class="meta">Respondió ${esc(haceCuanto(c.ultimo_entrante))} · te preguntaré al terminar</div></div>
        <a class="btn wa redondo" href="https://wa.me/${esc(c.telefono)}" target="_blank" rel="noopener" aria-label="Abrir chat">${I.wa}</a></div>`).join('')}</div></section>`;
  }
  if (d.seguimiento.length) {
    html += `<section class="seccion"><div class="seccion-titulo"><h2>🔥 Seguimiento</h2><span class="cuenta">${d.seguimiento.length} por enviar</span></div>
      <div class="lista-tarjetas">${d.seguimiento.map((t) => tarjetaTarea(t, { totalPasos: d.totalPasos })).join('')}</div></section>`;
  }

  html += `<section class="seccion"><div class="seccion-titulo"><h2>📇 Reactivar (+3 meses)</h2><span class="cuenta">${d.reactivacion.length} en la cola</span></div>`;
  if (primera) {
    html += `<div class="lista-tarjetas">${tarjetaTarea(primera, { destacada: true, posicion: `quedan ${d.reactivacion.length}` })}${resto.map(filaTarea).join('')}</div>`;
  } else if (!p.laborable) {
    html += '<div class="tarjeta vacio"><span class="emoji">🌴</span>Hoy no es día laborable: no hay cola. ¡Descansa!</div>';
  } else if (!d.totalContactos) {
    html += `<div class="tarjeta vacio"><span class="emoji">📥</span><b>Aún no tienes contactos</b><br>Importa tu agenda o añade el primero.
      <div class="acciones" style="justify-content:center"><a class="btn primario" href="#/ajustes/importar">Importar contactos</a><a class="btn" href="#/contactos">Añadir uno</a></div></div>`;
  } else if (d.elegibles === 0) {
    html += '<div class="tarjeta vacio"><span class="emoji">✅</span>No queda nadie con más de 3 meses sin contacto. ¡Base al día!</div>';
  } else {
    html += `<div class="tarjeta vacio"><span class="emoji">${p.faltan ? '📭' : '🏆'}</span>${p.faltan ? 'La cola de hoy está vacía.' : '¡Has terminado la cola de hoy!'}</div>`;
  }
  if (p.laborable && d.elegibles > 0) {
    html += `<button class="btn ancho" style="margin-top:10px" data-accion="mas-cola">${I.mas} Añadir 10 más a la cola</button>`;
  }
  html += '</section>';

  if (d.automaticos.length) {
    html += `<section class="seccion"><div class="seccion-titulo"><h2>🤖 Saldrán solos</h2><span class="cuenta">${d.automaticos.length}</span></div>
      <div class="tarjeta"><div class="meta">Se envían por la API oficial en horario laborable, con pausas entre mensajes para evitar bloqueos.</div>
      ${d.automaticos.slice(0, 8).map((t) => `<div class="fila" style="margin-top:8px"><span class="crece nombre" style="font-weight:500">${esc(nombreDe(t.contacto))}</span><span class="chip">${t.tipo === 'seguimiento' ? `Seguimiento ${t.paso}` : 'Reactivación'}</span></div>`).join('')}</div></section>`;
  }
  if (d.hechos.length) {
    html += `<section class="seccion"><div class="seccion-titulo"><h2>Hecho hace poco</h2></div><div class="tarjeta lista-simple">
      ${d.hechos.map((t) => `<div class="fila">
        <span class="crece"><span class="nombre" style="font-weight:500">${esc(nombreDe(t.contacto))}</span>
        <span class="meta">${t.estado === 'saltado' ? 'Saltado' : t.canal === 'api' ? 'Enviado automático' : 'Enviado'} ${esc(haceCuanto(t.hecho_en))}</span></span>
        ${t.canal !== 'api' ? `<button class="btn mini" data-accion="deshacer" data-id="${t.id}">Deshacer</button>` : ''}</div>`).join('')}
    </div></section>`;
  }
  $('#app').innerHTML = html;
}

// ───────────────────────── CONTACTOS ─────────────────────────
const NOMBRES_LISTA = { seguimiento: 'Seguimiento', posible: 'Posible cliente', cliente: 'Cliente', baja: 'Baja' };
const chipLista = (l) => `<span class="chip ${l}">${NOMBRES_LISTA[l] || l}</span>`;

function filaContacto(c) {
  const extra = c.decision_motivo ? '<span class="chip aviso">Decidir</span>'
    : c.seg_estado === 'activa' ? '<span class="chip seguimiento">Automático</span>'
    : c.seg_estado === 'respondido' ? '<span class="chip aviso">Respondió</span>' : chipLista(c.lista);
  return `<a class="tarjeta compacta" href="#/contacto/${c.id}" style="text-decoration:none;color:inherit">
    <div class="avatar">${esc(iniciales(c.nombre))}</div>
    <div class="crece"><div class="nombre">${esc(c.nombre || c.telefono_fmt)}</div><div class="meta">${esc(c.nombre ? c.telefono_fmt : '')}${c.nombre ? ' · ' : ''}${esc(haceCuanto(c.ultimo_contacto))}</div></div>
    ${extra}</a>`;
}

async function cargarContactos(anadir = false) {
  const params = new URLSearchParams({ q: estado.q, lista: estado.lista, desde: anadir ? estado.contactos.length : 0, limite: 50 });
  const r = await api(`/contactos?${params}`);
  estado.contactos = anadir ? estado.contactos.concat(r.contactos) : r.contactos;
  estado.total = r.total;
  const cont = $('#lista-contactos');
  if (!cont) return;
  cont.innerHTML = estado.contactos.length
    ? estado.contactos.map(filaContacto).join('') + (estado.contactos.length < estado.total ? '<div class="acciones" style="justify-content:center"><button class="btn" data-accion="mas-contactos">Cargar más</button></div>' : '')
    : `<div class="vacio"><span class="emoji">🔎</span>${estado.q || estado.lista ? 'No hay contactos con ese filtro.' : 'Aún no hay contactos. Añade el primero con el botón + o impórtalos desde Ajustes.'}</div>`;
  $('#total-contactos').textContent = `${nf.format(r.total)} contactos`;
}

async function vistaContactos() {
  const filtros = [['', 'Todos'], ['decidir', 'Por decidir'], ['seguimiento', 'Seguimiento'], ['posible', 'Posible cliente'], ['cliente', 'Clientes'], ['baja', 'Baja']];
  $('#app').innerHTML = `
    <div class="cabecera fija"><div><h1>Contactos</h1><div class="sub" id="total-contactos"></div></div></div>
    <input type="search" id="buscar" placeholder="Buscar por nombre o teléfono" value="${esc(estado.q)}" autocomplete="off">
    <div class="filtros" style="margin-top:10px">${filtros.map(([v, t]) => `<button data-accion="filtro" data-valor="${v}" class="${estado.lista === v ? 'activo' : ''}">${t}</button>`).join('')}</div>
    <div id="lista-contactos" class="lista-tarjetas"><div class="cargando">Cargando…</div></div>
    <button class="fab" data-accion="nuevo-contacto" aria-label="Añadir contacto">${I.mas}</button>`;
  let t;
  $('#buscar').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { estado.q = e.target.value; cargarContactos().catch(fallo); }, 250);
  });
  await cargarContactos();
}

/** Selector de contactos del móvil (Chrome en Android). En iPhone no existe. */
const hayAgenda = () => 'contacts' in navigator && 'ContactsManager' in window;

async function elegirDeAgenda(form) {
  try {
    const [c] = await navigator.contacts.select(['name', 'tel'], { multiple: false });
    if (!c) return;
    if (c.name?.[0]) form.querySelector('[name=nombre]').value = c.name[0];
    if (c.tel?.[0]) form.querySelector('[name=telefono]').value = c.tel[0];
  } catch (err) { fallo(err); }
}

async function importarDeAgenda(form) {
  try {
    const elegidos = await navigator.contacts.select(['name', 'tel'], { multiple: true });
    const filas = elegidos.filter((c) => c.tel?.length).map((c) => `"${String(c.name?.[0] || '').replaceAll('"', '""')}";"${c.tel[0]}"`);
    if (!filas.length) return;
    const lista = form.querySelector('[name=lista]').value;
    const r = await api('/importar', { method: 'POST', body: { formato: 'csv', contenido: `nombre;telefono\n${filas.join('\n')}`, lista } });
    $('#resultado-importar').innerHTML = `✅ ${r.creados} nuevos · ${r.actualizados} ya existían · ${r.invalidos} con teléfono no válido`;
    toast(`${r.creados} contactos añadidos`);
  } catch (err) { fallo(err); }
}

function modalNuevoContacto() {
  abrirModal(`<form data-form="nuevo-contacto">
    <h2>Nuevo contacto</h2>
    ${hayAgenda() ? '<button type="button" class="btn ancho" data-accion="elegir-agenda" style="margin-top:8px">📱 Elegir de la agenda</button>' : ''}
    <label class="campo">Nombre<input type="text" name="nombre" autocomplete="off" placeholder="Nombre y apellidos"></label>
    <label class="campo">Teléfono<input type="tel" name="telefono" required placeholder="600 11 22 33" inputmode="tel"></label>
    <div class="campo" style="margin-top:12px;font-size:.85rem;color:var(--text-2);font-weight:600">¿Dónde lo guardas?</div>
    <div class="opciones">
      <label class="opcion"><input type="radio" name="lista" value="seguimiento" checked><span><span class="t">🔥 Seguimiento</span><br><span class="d">Está receptivo. Primer mensaje ahora y seguimiento automático hasta que responda.</span></span></label>
      <label class="opcion"><input type="radio" name="lista" value="posible"><span><span class="t">📇 Posible cliente</span><br><span class="d">A la base. Se le escribirá cuando lleve 3 meses sin hablar.</span></span></label>
      <label class="opcion"><input type="radio" name="lista" value="cliente"><span><span class="t">✅ Cliente</span><br><span class="d">Ya ha firmado contigo.</span></span></label>
    </div>
    <label class="campo">Notas<textarea name="notas" placeholder="Dónde le conociste, qué tarifa tiene…"></textarea></label>
    <div class="acciones"><button type="button" class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primario grande">Guardar</button></div>
  </form>`);
}

function modalPrimerMensaje(tarea) {
  abrirModal(`<h2>Primer mensaje listo</h2>
    <p class="meta">Para ${esc(nombreDe(tarea.contacto))}. Los siguientes saldrán en piloto automático hasta que responda.</p>
    <div class="mensaje-previo">${esc(tarea.texto)}</div>
    <div class="acciones"><a class="btn wa grande" href="${esc(tarea.enlace)}" target="_blank" rel="noopener" data-accion="enviar" data-id="${tarea.id}" data-nombre="${esc(nombreDe(tarea.contacto))}">${I.wa} Enviar por WhatsApp</a></div>
    <div class="acciones"><button class="btn fantasma" data-accion="cerrar-modal">Más tarde (queda en Hoy)</button></div>`);
}

// ───────────────────────── FICHA DE CONTACTO ─────────────────────────
function estadoSeguimiento(c, total) {
  if (c.lista !== 'seguimiento') return '';
  const pasos = Array.from({ length: total }, (_, i) => `<span class="${i < c.seg_paso ? 'hecho' : ''}"></span>`).join('');
  let txt = '';
  let botones = '';
  if (c.seg_estado === 'activa') {
    txt = c.seg_paso >= total
      ? `Secuencia terminada. Si no responde, pasará a posible cliente ${c.seg_proximo ? fmtFechaHora(c.seg_proximo) : 'pronto'}.`
      : `🤖 Piloto automático: ${c.seg_paso} de ${total} mensajes enviados.${c.seg_paso === 0 ? ' El primero está preparado (en «Hoy» o saliendo solo).' : c.seg_proximo ? ` Próximo: ${fmtFechaHora(c.seg_proximo)}.` : ''}`;
    botones = `<button class="btn mini" data-accion="respondio" data-id="${c.id}">Ha respondido</button><button class="btn mini" data-accion="decidir" data-id="${c.id}" data-valor="manual">Parar (lo llevo yo)</button>`;
  } else if (c.seg_estado === 'respondido') {
    txt = '💬 Ha respondido. Piloto automático parado. Cuando termine la conversación te preguntaré qué hacer.';
    botones = `<button class="btn mini" data-accion="pedir-decision" data-id="${c.id}">Decidir ya</button>`;
  } else if (c.seg_estado === 'manual') {
    txt = '✋ Lo llevas tú: no se envían mensajes automáticos.';
    botones = `<button class="btn mini" data-accion="decidir" data-id="${c.id}" data-valor="reanudar">Reanudar automático</button>`;
  } else if (c.seg_estado === 'decidir') {
    txt = 'Piloto automático parado. Decide qué hacer cuando acabéis de hablar.';
  }
  return `<div class="tarjeta"><h3>Seguimiento</h3><div class="pasos">${pasos}</div><div class="meta" style="margin-top:8px">${esc(txt)}</div><div class="acciones">${botones}</div></div>`;
}

async function vistaContacto(id) {
  const [d, { analisis: estudios }] = await Promise.all([api(`/contactos/${id}`), api(`/analisis?contacto=${id}`)]);
  const c = d.contacto;
  const canalTxt = { api: 'API', enlace: 'enlace', movil: 'móvil', historial: 'historial', manual: 'a mano' };
  $('#app').innerHTML = `
    <div class="cabecera fija"><button class="icono-btn" data-accion="volver" aria-label="Volver">${I.atras}</button>
      <div class="crece"><h1 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nombreDe(c))}</h1><div class="sub">${esc(c.telefono_fmt)}</div></div>
      <button class="icono-btn" data-accion="editar-contacto" data-id="${c.id}" aria-label="Editar">${I.editar}</button></div>
    <div class="fila" style="flex-wrap:wrap">${chipLista(c.lista)}<span class="meta">Último contacto: ${esc(haceCuanto(c.ultimo_contacto))}</span></div>
    <div class="acciones">
      <a class="btn wa grande" href="${esc(d.enlace)}" target="_blank" rel="noopener">${I.wa} Escribir</a>
      <a class="btn grande" href="tel:+${esc(c.telefono)}">${I.tel} Llamar</a>
    </div>
    ${c.decision_motivo ? `<div class="tarjeta" style="margin-top:14px"><h3>${esc(MOTIVOS[c.decision_motivo])}</h3><div class="acciones">${botonesDecision(c)}</div></div>` : ''}
    <div class="seccion lista-tarjetas">
      ${estadoSeguimiento(c, d.totalPasos)}
      <div class="tarjeta"><h3>¿Dónde lo tienes?</h3>
        <div class="selector-lista">${[['seguimiento', '🔥 Seguimiento'], ['posible', '📇 Posible cliente'], ['cliente', '✅ Cliente'], ['baja', '🚫 Baja']].map(([v, t]) =>
          `<button class="btn ${c.lista === v ? 'activo' : ''}" data-accion="mover-lista" data-id="${c.id}" data-valor="${v}" ${c.lista === v ? 'aria-pressed="true"' : ''}>${t}</button>`).join('')}</div>
        <div class="acciones"><button class="btn mini" data-accion="hablado" data-id="${c.id}">Hoy hemos hablado</button>
        ${c.lista !== 'seguimiento' ? `<button class="btn mini" data-accion="respondio" data-id="${c.id}">Me ha respondido</button>` : ''}</div>
      </div>
      <div class="tarjeta"><h3>Factura de luz</h3>
        ${estudios.map((x) => `<a class="fila entre estudio" href="#/facturas/${x.id}"><span>Estudio del ${new Date(x.creado_en).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span><b class="${x.ahorro_anual > 0 ? 'bueno' : 'malo'}">${x.ahorro_anual != null ? `${euros(x.ahorro_anual)}/año` : ''}</b></a>`).join('')}
        <button class="btn primario ancho" style="margin-top:8px" data-accion="factura-nueva" data-contacto="${c.id}" data-nombre="${esc(c.nombre)}">📄 Analizar su factura</button></div>
      <div class="tarjeta"><h3>Registrar</h3><div class="registrar" style="margin-top:8px">
        <button class="btn" data-accion="actividad" data-tipo="visita" data-contacto="${c.id}">${I.visita}Visita</button>
        <button class="btn" data-accion="actividad" data-tipo="factura" data-contacto="${c.id}">${I.factura}Factura vista</button>
        <button class="btn" data-accion="actividad" data-tipo="contrato" data-contacto="${c.id}">${I.contrato}Contrato</button></div>
        ${d.actividades.length ? `<div class="meta" style="margin-top:10px">${d.actividades.map((a) => `${fmtFecha(a.fecha)}: ${a.tipo}${a.importe ? ` (${euros(a.importe)})` : ''}`).join(' · ')}</div>` : ''}
      </div>
      <div class="tarjeta"><h3>Notas</h3><textarea data-cambio="notas" data-id="${c.id}" placeholder="Escribe aquí lo que quieras recordar">${esc(c.notas)}</textarea></div>
      <div class="tarjeta"><h3>Conversación</h3>
        ${d.mensajes.length ? `<div class="cronologia" style="margin-top:10px">${d.mensajes.map((m) => `<div class="burbuja ${m.direccion}">${esc(m.texto)}<span class="hora">${fmtFechaHora(m.creado_en)} · ${canalTxt[m.canal] || m.canal}${m.estado === 'read' ? ' · leído' : m.estado === 'failed' ? ' · ⚠️ no entregado' : ''}</span></div>`).join('')}</div>` : '<div class="meta" style="margin-top:6px">Sin mensajes registrados todavía.</div>'}
        ${d.mensajes.length >= 100 ? '<div class="meta" style="margin-top:6px">Se muestran los 100 últimos.</div>' : ''}
      </div>
      <div class="acciones" style="justify-content:center"><button class="btn peligro fantasma" data-accion="borrar-contacto" data-id="${c.id}">Eliminar contacto</button></div>
    </div>`;
}

function modalEditarContacto(c) {
  abrirModal(`<form data-form="editar-contacto" data-id="${c.id}"><h2>Editar contacto</h2>
    <label class="campo">Nombre<input type="text" name="nombre" value="${esc(c.nombre)}"></label>
    <label class="campo">Teléfono<input type="tel" name="telefono" value="+${esc(c.telefono)}" required></label>
    <div class="acciones"><button type="button" class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primario grande">Guardar</button></div></form>`);
}

const TITULOS_ACT = { visita: 'Visita', factura: 'Factura vista', contrato: 'Contrato firmado' };
function modalActividad(tipo, contactoId) {
  abrirModal(`<form data-form="actividad" data-tipo="${tipo}" data-contacto="${contactoId || ''}"><h2>${TITULOS_ACT[tipo]}</h2>
    <label class="campo">Fecha<input type="date" name="fecha" value="${hoyIso()}" required></label>
    ${tipo === 'contrato' ? '<label class="campo">Comisión (€, opcional)<input type="number" name="importe" min="0" step="0.01" inputmode="decimal"></label>' : ''}
    <label class="campo">Notas (opcional)<input type="text" name="notas" autocomplete="off"></label>
    <div class="acciones"><button type="button" class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primario grande">Registrar</button></div></form>`);
}

// ───────────────────────── PANEL ─────────────────────────
const SUBPANEL = [['dia', 'Mi día'], ['estadistica', 'Estadística'], ['historico', 'Histórico']];
let subPanel = 'dia';

async function vistaPanel(sub) {
  subPanel = SUBPANEL.some(([k]) => k === sub) ? sub : 'dia';
  const [{ dias }, d, act] = await Promise.all([api('/ley/dias'), api('/panel'), subPanel === 'estadistica' ? api('/actividades?limite=15') : null]);
  Ley.ley.dias = dias;
  Ley.ley.inicioMes = d.mes?.inicio ? Number(d.mes.inicio.slice(8)) : 1;
  $('#app').innerHTML = `
    <div class="cabecera fija"><div><h1>Panel</h1><div class="sub">Tu ley de ventas</div></div>
      <button class="icono-btn" data-accion="recargar" aria-label="Actualizar">${I.recargar}</button></div>
    <div class="seg seg-panel" role="tablist">${SUBPANEL.map(([k, t]) => `<a href="#/panel/${k}" class="${subPanel === k ? 'on' : ''}" role="tab" aria-selected="${subPanel === k}">${t}</a>`).join('')}</div>
    <div id="ley-cuerpo"></div>
    <div id="panel-extra"></div>`;
  pintarLey();
  if (subPanel === 'estadistica') {
    $('#panel-extra').innerHTML = seccionesPanel(d, act);
    activarTooltips($('#panel-extra'));
  }
}

function pintarLey() {
  const c = $('#ley-cuerpo');
  if (!c) return;
  c.innerHTML = subPanel === 'dia' ? Ley.vistaDia() : subPanel === 'estadistica' ? Ley.vistaEstadistica() : Ley.vistaHistorico();
}

// Guardado de los contadores: se agrupa por día (como en «Mi ley de ventas»)
const temporizadoresLey = {};
function guardarDiaLey(fecha) {
  clearTimeout(temporizadoresLey[fecha]);
  temporizadoresLey[fecha] = setTimeout(() => {
    const o = Ley.ley.dias[fecha] || { v: 0, f: 0, d: 0, df: 0 };
    api(`/ley/dias/${fecha}`, { method: 'PUT', body: o }).catch(fallo);
  }, 400);
}

function cambiarContador(k, n) {
  Ley.poner(Ley.ley.sel, k, n);
  guardarDiaLey(Ley.ley.sel);
  try { navigator.vibrate?.(12); } catch { /* sin vibración */ }
  pintarLey();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-ley]');
  if (!el) return;
  e.preventDefault();
  const a = el.dataset.ley;
  if (a === 'inc') return cambiarContador(el.dataset.k, Ley.val(Ley.ley.sel, el.dataset.k) + 1);
  if (a === 'dec') return Ley.val(Ley.ley.sel, el.dataset.k) > 0 && cambiarContador(el.dataset.k, Ley.val(Ley.ley.sel, el.dataset.k) - 1);
  if (a === 'edit') { Ley.ley.sel = el.dataset.date; location.hash = '#/panel/dia'; return; }
  if (a === 'csv') {
    const url = URL.createObjectURL(new Blob([Ley.csvLey()], { type: 'text/csv' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `mi-ley-de-ventas-${Ley.iso(new Date())}.csv` });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return;
  }
  if (Ley.navegar(a, el)) pintarLey();
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.matches('[data-ley-num]')) return cambiarContador(t.dataset.leyNum, t.value);
  if (t.matches('[data-ley-pick]') && t.value) { Ley.ley.sel = t.value; return pintarLey(); }
  if (t.id === 'ley-goal') { Ley.ley.goal = Math.max(1, Math.round(+t.value) || 1); return; }
  if (t.matches('[data-ley-importar]')) {
    const f = t.files?.[0];
    if (!f) return;
    try {
      let copia;
      try { copia = JSON.parse(await f.text()); } catch { throw new Error('Ese archivo no es una copia de «Mi ley de ventas»'); }
      const r = await api('/ley/importar', { method: 'POST', body: copia });
      toast(`Importados ${r.dias} días ✅`);
      recargarVista();
    } catch (err) { fallo(err); }
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'ley-goal') return;
  const g = Math.max(1, Math.round(+e.target.value) || 1);
  Ley.ley.goal = g;
  const o = $('#ley-simout');
  if (o) o.innerHTML = Ley.textoSimulador(g);
});

/** Lo del Panel que no estaba en «Mi ley de ventas»: objetivo y previsión, WhatsApp, base y semanas. */
function seccionesPanel(d, act) {
  const a = d.actividad;
  const pr = d.prevision;
  const obj = d.objetivos;
  const mesNombre = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(new Date());
  const progMes = obj.contratos_mes ? Math.min(a.mes.contrato / obj.contratos_mes, 1) : 0;
  const progSem = obj.visitas_semana ? Math.min(a.semana.visita / obj.visitas_semana, 1) : 0;
  const conv = (k, t) => {
    const w = d.conversion[k];
    return `<div class="kpi"><div class="etq">${t}</div><div class="num">${pct(w.p)}</div><div class="det">${w.n ? `entre ${pct(w.lo)} y ${pct(w.hi)} · ${w.exitos}/${w.n}` : 'sin datos aún'}</div></div>`;
  };
  const semanas = d.serieSemanal.map((s) => ({ ...s, etiqueta: fmtFecha(s.inicio).replace('.', '') }));
  const mult = [['visitas', 'Visitas'], ['facturas', 'Facturas vistas'], ['contratos', 'Contratos'], ['mensajes', 'Mensajes enviados']]
    .map(([k, t]) => `<div><h3>${t}</h3>${barras(semanas.map((s) => ({ etiqueta: s.etiqueta, valor: s[k], detalle: `Semana del ${s.etiqueta}` })))}</div>`)
    .join('');
  const wr = d.whatsapp.reactivacion;
  return `
    <section class="seccion"><div class="seccion-titulo"><h2>Objetivo · ${esc(d.mes?.nombre || 'del mes')}</h2><span class="cuenta">${pr.diasLaborablesRestantes} días laborables restantes</span></div>
      <div class="tarjeta">
        <div class="fila entre"><div><div class="meta">Contratos</div><div class="hero">${a.mes.contrato}<span class="meta" style="font-size:1.1rem"> / ${obj.contratos_mes}</span></div></div>
          ${pr.probObjetivo !== null ? `<div style="text-align:right"><div class="meta">Probabilidad de llegar</div><div class="hero">${pct(pr.probObjetivo)}</div></div>` : ''}</div>
        <div class="barra-progreso"><div style="width:${progMes * 100}%"></div></div>
        <div style="margin-top:12px">Previsión a fin de mes: <b>~${Math.round(pr.esperados)} contratos</b> <span class="meta">(lo normal sería entre ${pr.rango[0]} y ${pr.rango[1]})</span></div>
        ${pr.faltanContratos && pr.contratosDiaNecesarios !== null ? `<div class="meta" style="margin-top:4px">Para llegar necesitas ${nf.format(Math.round(pr.contratosDiaNecesarios * 10) / 10)} contratos por día laborable${pr.visitasNecesarias ? `, unas <b>${pr.visitasNecesarias} visitas</b> más a tu ritmo de cierre actual` : ''}.</div>` : ''}
        ${pr.comisionEsperada ? `<div class="meta" style="margin-top:4px">Comisión del mes: ${euros(a.mes.importe)} · prevista ${euros(pr.comisionEsperada)}</div>` : ''}
        <div class="meta" style="margin-top:8px;font-size:.75rem">Ritmo actual: ${nf.format(Math.round(pr.ritmoDiario * 100) / 100)} contratos por día laborable (últimos 30 días).</div>
      </div></section>

    <section class="seccion"><div class="seccion-titulo"><h2>Esta semana</h2></div>
      <div class="tarjeta"><div class="fila entre"><span>Visitas</span><b>${a.semana.visita} / ${obj.visitas_semana}</b></div>
        <div class="barra-progreso"><div style="width:${progSem * 100}%"></div></div>
        <div class="meta" style="margin-top:8px">${a.semana.factura} facturas vistas · ${a.semana.contrato} contratos</div></div></section>

    <section class="seccion"><div class="seccion-titulo"><h2>WhatsApp</h2><span class="cuenta">últimos 30 días</span></div>
      <div class="kpis">
        <div class="kpi"><div class="etq">Reactivaciones</div><div class="num">${nf.format(wr.enviados)}</div><div class="det">mensajes enviados</div></div>
        <div class="kpi"><div class="etq">Responden</div><div class="num">${pct(wr.tasa.p)}</div><div class="det">${wr.respondidos} en 7 días</div></div>
        <div class="kpi"><div class="etq">Racha</div><div class="num">${d.whatsapp.racha}</div><div class="det">días cumpliendo</div></div>
      </div>
      ${d.whatsapp.seguimientoPorPaso.length ? `<div class="tarjeta" style="margin-top:10px"><h3>Seguimiento: en qué mensaje responden</h3>
        ${barrasH(d.whatsapp.seguimientoPorPaso.map((p) => ({ etiqueta: `Mensaje ${p.paso}`, valor: p.tasa || 0, texto: `${pct(p.tasa)} de ${p.enviados}` })))}</div>` : ''}
    </section>

    <section class="seccion"><div class="seccion-titulo"><h2>Tu base de contactos</h2></div>
      <div class="tarjeta">${barrasH([
        { etiqueta: 'Seguimiento', valor: d.base.seguimiento, texto: nf.format(d.base.seguimiento) },
        { etiqueta: 'Posible cliente', valor: d.base.posible, texto: nf.format(d.base.posible) },
        { etiqueta: 'Clientes', valor: d.base.cliente, texto: nf.format(d.base.cliente) },
        { etiqueta: 'Baja', valor: d.base.baja, texto: nf.format(d.base.baja) },
      ])}<div class="meta" style="margin-top:10px">${nf.format(d.base.elegibles)} llevan más de 3 meses sin contacto.</div></div></section>

    <section class="seccion"><div class="seccion-titulo"><h2>Últimas 8 semanas</h2><button class="btn mini fantasma" data-accion="ver-tabla">Ver tabla</button></div>
      <div class="tarjeta"><div class="mult" id="graficos-semanas">${mult}</div>
      <table class="tabla oculto" id="tabla-semanas"><thead><tr><th>Semana</th><th>Visitas</th><th>Facturas</th><th>Contratos</th><th>Mensajes</th></tr></thead>
      <tbody>${semanas.map((s) => `<tr><td>${esc(s.etiqueta)}</td><td>${s.visitas}</td><td>${s.facturas}</td><td>${s.contratos}</td><td>${s.mensajes}</td></tr>`).join('')}</tbody></table></div></section>

    ${act?.actividades?.length ? `<section class="seccion"><div class="seccion-titulo"><h2>Últimos registros</h2></div>
      <div class="tarjeta">${act.actividades.length ? act.actividades.map((x) => `<div class="fila entre" style="padding:6px 0">
        <span class="crece"><b style="font-weight:600">${TITULOS_ACT[x.tipo]}</b><span class="meta"> · ${fmtFecha(x.fecha)}${x.contacto_nombre ? ` · ${esc(x.contacto_nombre)}` : ''}${x.importe ? ` · ${euros(x.importe)}` : ''}</span></span>
        <button class="btn mini fantasma" data-accion="borrar-actividad" data-id="${x.id}" aria-label="Borrar">✕</button></div>`).join('') : '<div class="meta">Registra tus visitas, facturas y contratos con los botones de arriba.</div>'}</div></section>
` : ''}`;
}

// ───────────────────────── FACTURAS ─────────────────────────
async function vistaFacturas(id) {
  if (!id) return void ($('#app').innerHTML = Fac.pantallaLista((await api('/analisis')).analisis));
  if (id === 'nueva' || id === 'editar') {
    const { ajustes } = await api('/ajustes');
    $('#app').innerHTML = Fac.pantallaEditor(ajustes);
    return;
  }
  const { analisis } = await api(`/analisis/${id}`);
  $('#app').innerHTML = Fac.pantallaInforme(analisis);
}

let ajustesFactura = null;
let tempFactura;
async function refrescarFactura() {
  ajustesFactura ||= (await api('/ajustes')).ajustes;
  const t = $('#factura-tarifas'); const r = $('#factura-resultado');
  if (t) t.innerHTML = Fac.listaTarifas(ajustesFactura);
  if (r) r.innerHTML = Fac.vistaPrevia(ajustesFactura);
}
document.addEventListener('input', (e) => {
  const form = e.target.closest('[data-factura-form]');
  if (!form) return;
  Fac.leerFormulario(form);
  clearTimeout(tempFactura);
  tempFactura = setTimeout(() => refrescarFactura().catch(fallo), 250);
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.matches('[data-factura-tarifa]')) {
    Fac.borrador.tarifaId = el.value;
    return refrescarFactura().catch(fallo);
  }
  if (!el.matches('[data-factura-archivo]')) return;
  const archivo = el.files?.[0];
  if (!archivo) return;
  const prog = $('#factura-progreso');
  const decir = (txt) => { prog.textContent = txt; prog.classList.remove('oculto'); };
  try {
    await Fac.leerArchivo(archivo, decir);
    ajustesFactura = (await api('/ajustes')).ajustes;
    $('#app').innerHTML = Fac.pantallaEditor(ajustesFactura);
  } catch (err) {
    decir(`⚠️ ${err.message}`);
  }
});

// ───────────────────────── AJUSTES ─────────────────────────
const DIAS = [[1, 'L'], [2, 'M'], [3, 'X'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];

/** Una tarifa en el editor de Ajustes → Tarifas. */
function filaTarifa(tf, i) {
  const n = (name, label, v, step = '0.000001') => `<label class="campo">${label}<input name="${name}" type="number" inputmode="decimal" step="${step}" min="0" value="${esc(v ?? '')}" required></label>`;
  return `<div class="tarifa-edit tarjeta" data-id="${esc(tf.id)}">
    <div class="fila entre"><b>Tarifa ${i + 1}</b><button type="button" class="btn mini fantasma peligro" data-accion="tarifa-quitar">Quitar</button></div>
    <label class="campo">Nombre<input name="nombre" value="${esc(tf.nombre)}" placeholder="Ej.: Plan Estable 24h" required></label>
    <label class="campo">Compañía<input name="comercializadora" value="${esc(tf.comercializadora)}" placeholder="Opcional"></label>
    <div class="meta" style="margin-top:8px">Energía (€/kWh). Si es precio único, pon el mismo en los tres.</div>
    <div class="rejilla-3">${n('e0', 'Punta', tf.energia[0])}${n('e1', 'Llano', tf.energia[1])}${n('e2', 'Valle', tf.energia[2])}</div>
    <div class="meta" style="margin-top:8px">Potencia (€ por kW y día)</div>
    <div class="rejilla-2">${n('p0', 'P1 punta', tf.potencia[0])}${n('p1', 'P2 valle', tf.potencia[1])}</div>
    <label class="campo">Cuota fija (€/mes)<input name="cuota_mes" type="number" inputmode="decimal" step="0.01" min="0" value="${esc(tf.cuota_mes || 0)}"></label>
    <label class="campo">Notas para el estudio<input name="notas" value="${esc(tf.notas)}" placeholder="Ej.: precio fijo 12 meses, sin permanencia"></label>
  </div>`;
}

function editorPlantillas(tipo, lista, ayuda) {
  return `<form data-form="plantillas" data-tipo="${tipo}"><div class="meta">${ayuda}</div>
    <div class="lista-plantillas">${lista.map((p, i) => filaPlantilla(tipo, p, i)).join('')}</div>
    <div class="acciones-2" style="margin-top:12px"><button type="button" class="btn" data-accion="anadir-plantilla" data-tipo="${tipo}">${I.mas} Añadir</button><button class="btn primario">Guardar</button></div></form>`;
}
function filaPlantilla(tipo, p, i) {
  return `<div class="plantilla" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
    <div class="fila entre"><b style="font-size:.85rem">${tipo === 'seguimiento' ? `Mensaje ${i + 1}${i === 0 ? ' (al añadirlo)' : ''}` : `Variante ${i + 1}`}</b>
    <button type="button" class="btn mini fantasma" data-accion="quitar-plantilla">Quitar</button></div>
    <textarea name="texto" rows="3">${esc(p.texto)}</textarea>
    <details style="margin-top:6px"><summary class="meta">Plantilla de Meta (para envío automático)</summary>
      <div class="rejilla-2"><label class="campo">Nombre en Meta<input type="text" name="api_nombre" value="${esc(p.api_nombre || '')}" placeholder="seguimiento_${i + 1}"></label>
      <label class="campo">Idioma<input type="text" name="api_idioma" value="${esc(p.api_idioma || 'es')}"></label></div></details>
  </div>`;
}

async function vistaAjustes(seccion) {
  const { ajustes: a, plantillas, estado: e, passwordEditable, cuenta, copias } = await api('/ajustes');
  const num = (k, t, extra = '') => `<label class="campo">${t}<input type="number" inputmode="numeric" name="${k}" value="${esc(a[k])}" ${extra}></label>`;
  const chk = (k, t, d = '') => `<label class="interruptor"><span><b style="font-weight:600">${t}</b>${d ? `<br><span class="meta">${d}</span>` : ''}</span><input type="checkbox" role="switch" name="${k}" ${a[k] ? 'checked' : ''}></label>`;
  const permiso = 'Notification' in window ? Notification.permission : 'no-soportado';
  const ultimoErr = e.api.ultimoError;
  const bloque = (id, titulo, resumen, cuerpo, abierto = false) => `<details class="bloque" id="b-${id}" ${abierto || seccion === id ? 'open' : ''}>
    <summary><span class="crece"><b>${titulo}</b><span class="meta">${resumen}</span></span><span class="flecha" aria-hidden="true">›</span></summary>
    <div class="bloque-cuerpo">${cuerpo}</div></details>`;
  const estadoPermiso = permiso === 'granted' ? '✅ Activadas en este móvil' : permiso === 'denied' ? '⛔ Bloqueadas en este navegador' : permiso === 'no-soportado' ? 'No compatibles aquí' : 'Sin activar';

  $('#app').innerHTML = `
    <header class="cabecera fija"><div class="crece"><h1>Ajustes</h1><div class="sub">Los cambios se guardan solos</div></div></header>
    <div class="lista-bloques">
    <a class="tarjeta enlace-ayuda" href="guia.html" target="_blank" rel="noopener"><span class="emoji-grande">📖</span><span class="crece"><b>Cómo funciona la app</b><span class="meta">Guía de 5 minutos: instalar, meter contactos, tu día</span></span><span class="flecha">›</span></a>
    ${tarjetaInstalar()}
    ${LOCAL ? '' : bloque('avisos-movil', '🔔 Notificaciones', estadoPermiso, `
      <div class="meta">Te aviso cuando alguien responde, cuando hay que decidir algo y con el resumen del día.
      ${esIOS() && !esInstalada() ? '<br><b>En iPhone:</b> primero añade la app a la pantalla de inicio y ábrela desde el icono.' : ''}</div>
      ${!e.push ? '<div class="aviso-caja" style="margin-top:10px">El servidor no tiene las notificaciones configuradas.</div>' : ''}
      <div class="meta" style="margin-top:8px">${e.dispositivos} dispositivo(s) recibiendo avisos</div>
      <div class="acciones-2"><button class="btn primario" data-accion="activar-push" ${!e.push ? 'disabled' : ''}>Activar aquí</button><button class="btn" data-accion="probar-push" ${!e.push ? 'disabled' : ''}>Probar</button></div>`, permiso !== 'granted')}

    ${bloque('objetivo', '🎯 Objetivo y horario', `${a.objetivo_diario} al día · ${a.meses_sin_contacto} meses · ${a.hora_inicio}-${a.hora_fin} h`, `<form data-form="ajustes">
      <label class="campo">Tu nombre (en los mensajes es {mi_nombre})<input type="text" name="mi_nombre" value="${esc(a.mi_nombre)}" autocomplete="name"></label>
      <div class="rejilla-2">${num('objetivo_diario', 'Mensajes al día', 'min="1" max="250"')}${num('meses_sin_contacto', 'Meses sin hablar', 'min="1" max="24"')}</div>
      <div class="campo" style="margin-top:12px">Días en los que se escribe</div>
      <div class="dias">${DIAS.map(([n, l]) => `<label><input type="checkbox" name="dias_laborables" value="${n}" ${a.dias_laborables.includes(n) ? 'checked' : ''}>${l}</label>`).join('')}</div>
      <div class="rejilla-2">${num('hora_inicio', 'Desde las', 'min="0" max="23"')}${num('hora_fin', 'Hasta las', 'min="1" max="24"')}</div>
      <div style="margin-top:8px">${chk('reactivar_clientes', 'Reactivar también a clientes', 'Los clientes con +3 meses sin hablar también entran en la cola.')}</div></form>`)}

    ${bloque('seguimiento', '🔥 Seguimiento', `Cada ${a.dias_entre_seguimientos} día(s) · fin tras ${a.horas_fin_conversacion} h sin hablar`, `<form data-form="ajustes">
      <div class="rejilla-2">${num('dias_entre_seguimientos', 'Días entre mensajes', 'min="1" max="14"')}${num('espera_final_dias', 'Espera tras el último', 'min="0" max="30"')}</div>
      ${num('horas_fin_conversacion', 'Horas sin mensajes para dar la conversación por terminada', 'min="1" max="168"')}
      ${LOCAL || NUBE ? '' : chk('envio_auto_seguimiento', 'Envío automático (con la API)', 'Con la API de WhatsApp conectada, los mensajes de seguimiento salen solos.')}</form>`)}

    ${bloque('msg-seguimiento', '💬 Mensajes de seguimiento', `${plantillas.filter((p) => p.tipo === 'seguimiento').length} mensajes`,
      editorPlantillas('seguimiento', plantillas.filter((p) => p.tipo === 'seguimiento'), 'Uno por paso. Usa {nombre} para el nombre del contacto y {mi_nombre} para el tuyo. Si no responde tras el último, pasa a posible cliente.'))}
    ${bloque('msg-reactivacion', '📇 Mensajes de reactivación', `${plantillas.filter((p) => p.tipo === 'reactivacion').length} variantes`,
      editorPlantillas('reactivacion', plantillas.filter((p) => p.tipo === 'reactivacion'), 'Se elige una al azar para cada contacto, así no todos reciben el mismo texto.'))}

    ${bloque('panel', '📊 Objetivos del panel', `${a.objetivo_contratos_mes} contratos/mes · ${a.objetivo_visitas_semana} visitas/semana`, `<form data-form="ajustes">
      <div class="rejilla-2">${num('objetivo_contratos_mes', 'Contratos al mes')}${num('objetivo_visitas_semana', 'Visitas a la semana')}</div>
      ${num('comision_media', 'Comisión media por contrato (€)', 'step="0.01" min="0" inputmode="decimal"')}
      ${num('dia_inicio_mes', 'El mes comercial empieza el día', 'min="1" max="28"')}<div class="meta">Con 27, «enero» va del 27 de diciembre al 26 de enero. Pon 1 para el mes natural.</div></form>`)}

    ${bloque('tarifas', '💶 Tarifas para los estudios', `${(a.tarifas || []).length} tarifa(s) · IVA ${a.iva} %`, `
      <div class="meta">Las tarifas que puedes ofrecer ahora. Salen al analizar una factura y eliges con cuál comparar. Cambia los precios cuando cambien.</div>
      <form data-form="tarifas"><div id="lista-tarifas">${(a.tarifas || []).map(filaTarifa).join('')}</div>
        <button type="button" class="btn ancho" style="margin-top:10px" data-accion="tarifa-nueva">＋ Añadir tarifa</button>
        <button class="btn primario ancho" style="margin-top:8px">Guardar tarifas</button></form>
      <form data-form="ajustes" style="margin-top:14px"><div class="meta">Impuestos (cámbialos solo si cambia la ley)</div>
        <div class="rejilla-3">${num('iva', 'IVA (%)', 'step="0.01" min="0" inputmode="decimal"')}${num('impuesto_electrico', 'Imp. eléctrico (%)', 'step="0.00000001" min="0" inputmode="decimal"')}${num('alquiler_contador_dia', 'Contador (€/día)', 'step="0.00001" min="0" inputmode="decimal"')}</div>
        <div class="meta">El alquiler del contador se usa solo si la factura no lo trae.</div></form>`)}

    ${LOCAL ? '' : bloque('avisos', '⏰ Recordatorios', a.aviso_resumen_manana ? 'Resumen por la mañana activado' : 'Resumen desactivado', `<form data-form="ajustes">
      ${chk('aviso_resumen_manana', 'Resumen al empezar el día')}
      ${chk('aviso_recordatorio_tarde', 'Recordatorio si no llegas al objetivo')}
      ${num('hora_recordatorio', 'Hora del recordatorio', 'min="0" max="23"')}
      ${chk('aviso_mensajes_otros', 'Avisarme de cualquier mensaje', 'También de contactos que no están en seguimiento (con la API conectada).')}</form>`)}

    ${bloque('importar', '📥 Importar contactos', 'Agenda del móvil (.vcf) o Excel (.csv)', `<form data-form="importar">
      <div class="meta">Saca la agenda del móvil a un archivo <b>.vcf</b> y súbelo aquí. También vale un Excel guardado como CSV. Los repetidos no se duplican.</div>
      <a class="enlace-guia" href="guia.html#contactos" target="_blank" rel="noopener">📖 Cómo sacar los contactos del móvil, paso a paso</a>
      <label class="subir"><input type="file" name="archivo" accept=".csv,.vcf,.txt,text/csv,text/vcard,text/x-vcard" required><span>📄 Elegir archivo</span></label>
      <label class="campo">Guardar como<select name="lista"><option value="posible">Posible cliente</option><option value="cliente">Cliente</option></select></label>
      <button class="btn primario ancho" style="margin-top:12px">Importar</button>
      ${hayAgenda() ? '<button type="button" class="btn ancho" style="margin-top:8px" data-accion="importar-agenda">📱 O elegir varios de la agenda</button>' : ''}<div id="resultado-importar" class="meta" style="margin-top:8px"></div></form>`)}

    ${LOCAL || NUBE ? '' : bloque('whatsapp', '📱 Conexión con WhatsApp', e.apiConfigurada ? 'API oficial (automático)' : 'Semiautomático (con un toque)', `
      <div class="meta">${e.apiConfigurada ? 'Los mensajes pueden salir solos y las respuestas se detectan automáticamente.' : 'Pulsas «Enviar» y WhatsApp se abre con el mensaje escrito. Para el modo automático hay que conectar la API oficial (guía ALTA-META en el repositorio).'}</div>
      <div class="meta" style="margin-top:6px">Respuestas automáticas: ${e.webhooksConfigurados ? '✅ activas' : '— no (marca «Respondió» a mano)'}</div>
      ${e.webhookUrl ? `<div class="meta" style="margin-top:6px">URL del webhook: <code class="copiable">${esc(e.webhookUrl)}</code></div>` : ''}
      ${e.apiConfigurada ? `<div class="meta" style="margin-top:6px">Enviados por API en 24 h: ${e.api.enviados24h} · en cola: ${e.api.enCola}${e.api.pausadaHasta ? ` · <b>en pausa hasta ${fmtFechaHora(e.api.pausadaHasta)}</b>` : ''}</div>` : ''}
      ${ultimoErr ? `<div class="aviso-caja" style="margin-top:8px">Último error (${fmtFechaHora(ultimoErr.en)}): ${esc(ultimoErr.mensaje)}</div>` : ''}
      <form data-form="ajustes">
      ${chk('envio_auto_reactivacion', 'Reactivación en automático', 'Si está apagado, la cola de reactivación la envías tú con un toque.')}
      <div class="rejilla-2">${num('limite_api_24h', 'Máx. por API en 24 h', 'min="1"')}${num('pausa_min_seg', 'Pausa mín. (seg)', 'min="5"')}</div>
      ${num('pausa_max_seg', 'Pausa máx. entre envíos (seg)', 'min="5"')}</form>
      ${e.apiConfigurada ? `<div class="meta" style="margin-top:10px">Justo después de conectar (máximo 24 h, una sola vez):</div>
        <div class="acciones-2"><button class="btn" data-accion="sincronizar" data-tipo="smb_app_state_sync">Importar agenda</button><button class="btn" data-accion="sincronizar" data-tipo="history">Importar historial</button></div>` : ''}`)}

    ${NUBE ? bloque('copias', '💾 Copias de seguridad', copias?.copias?.length ? `Automáticas · última ${haceCuanto(copias.copias.find((c) => c.tipo === 'diaria')?.creada || copias.copias[0].creada)}` : 'Automáticas, cada día', `
      <div class="meta">Todo se guarda en tu cuenta al momento: si pierdes o cambias de móvil, entras con tu email y lo tienes todo. Además, cada día se guarda sola una copia y se guardan las de los últimos 14 días, por si borras algo sin querer.</div>
      ${copias?.error ? `<div class="aviso-caja" style="margin-top:10px">⚠️ La última copia automática falló: ${esc(copias.error)}. Descarga una copia.</div>` : ''}
      <div class="lista-copias">${(copias?.copias || []).map((c) => `<div class="fila copia">
        <div class="crece"><b>${c.tipo === 'antes' ? '↩️ Antes de recuperar' : '📅 ' + esc(new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(c.creada)))}</b>
          <div class="meta">${nf.format(c.contactos)} contactos · ${esc(haceCuanto(c.creada))}</div></div>
        <button class="btn mini" data-accion="descargar" data-ruta="/copias/${esc(c.id)}" aria-label="Descargar">⬇️</button>
        <button class="btn mini" data-accion="recuperar-copia" data-id="${esc(c.id)}">Recuperar</button></div>`).join('') || '<div class="meta">La primera copia se guarda hoy.</div>'}</div>
      <button class="btn ancho" style="margin-top:10px" data-accion="copia-nube">☁️ Guardar copia ahora</button>
      <div class="acciones-2" style="margin-top:10px"><button class="btn" data-accion="descargar" data-ruta="/exportar/copia">⬇️ Descargar copia</button><button class="btn" data-accion="descargar" data-ruta="/exportar/contactos.csv">⬇️ Excel (CSV)</button></div>
      <form data-form="recuperar" style="margin-top:12px"><div class="meta">¿Tienes una copia descargada (.json)?</div><label class="subir"><input type="file" name="archivo" accept=".json,application/json" required><span>Elegir copia</span></label>
        <button class="btn ancho" style="margin-top:8px">♻️ Recuperar esta copia</button></form>`) : ''}
    ${NUBE ? bloque('cuenta', '👤 Tu cuenta', esc(cuenta?.email || ''), `
      <div class="meta">Entras con <b>${esc(cuenta?.email || '')}</b> desde cualquier móvil o el ordenador y ves lo mismo. Tus datos solo los ves tú.</div>
      <button class="btn primario ancho" style="margin-top:12px" data-accion="invitar">📲 Invitar a un compañero</button>
      <div class="meta" style="margin-top:6px">Le llega el enlace por WhatsApp; crea su propia cuenta y tiene sus propios contactos.</div>
      <form data-form="password" style="margin-top:14px">
        <label class="campo">Contraseña actual<input type="password" name="actual" autocomplete="current-password" required></label>
        <label class="campo">Nueva contraseña (mín. 8)<input type="password" name="nueva" autocomplete="new-password" minlength="8" required></label>
        <button class="btn ancho" style="margin-top:10px">Cambiar contraseña</button></form>
      <button class="btn ancho peligro" style="margin-top:14px" data-accion="salir">Cerrar sesión</button>`) : LOCAL ? bloque('cuenta', '💾 Copias de seguridad', localStorage.getItem('ultima-copia') ? `Última: ${haceCuanto(Number(localStorage.getItem('ultima-copia')))}` : 'Aún no has hecho ninguna', `
      <div class="meta">Tus datos están <b>solo en este móvil</b>. Descarga una copia cada semana y guárdala en Drive, iCloud o en un chat de WhatsApp contigo mismo. Si cambias de móvil o se borra algo, la recuperas aquí.</div>
      <button class="btn primario ancho" style="margin-top:12px" data-accion="descargar" data-ruta="/exportar/copia">⬇️ Descargar copia</button>
      <form data-form="recuperar"><label class="subir"><input type="file" name="archivo" accept=".sqlite,.db,application/octet-stream,application/vnd.sqlite3" required><span>Elegir copia</span></label>
        <button class="btn ancho" style="margin-top:8px">♻️ Recuperar esta copia</button></form>
      <button class="btn ancho" style="margin-top:14px" data-accion="descargar" data-ruta="/exportar/contactos.csv">⬇️ Contactos en Excel (CSV)</button>`) : bloque('cuenta', '🔐 Cuenta y copias', 'Contraseña, copias de seguridad, salir', `
      ${passwordEditable ? `<form data-form="password">
        <label class="campo">Contraseña actual<input type="password" name="actual" autocomplete="current-password" required></label>
        <label class="campo">Nueva contraseña (mín. 8)<input type="password" name="nueva" autocomplete="new-password" minlength="8" required></label>
        <button class="btn ancho" style="margin-top:10px">Cambiar contraseña</button></form>` : ''}
      <div class="aviso-caja ${e.copia.activa && !e.copia.error ? 'info' : ''}" style="margin-top:14px">${e.copia.activa
        ? (e.copia.error ? `⚠️ La última copia en la nube falló: ${esc(e.copia.error.mensaje)}` : `☁️ Copia automática en la nube activa${e.copia.ultima ? ` · última ${esc(haceCuanto(e.copia.ultima))}` : ''}`)
        : 'Sin copia automática en la nube. Descarga una copia de vez en cuando.'}
        ${e.copia.activa ? '<div><button class="btn mini fantasma" data-accion="copia-ahora" style="padding-left:0">Hacer copia ahora</button></div>' : ''}</div>
      <div class="acciones-2" style="margin-top:10px"><button class="btn" data-accion="descargar" data-ruta="/exportar/contactos.csv">⬇️ Contactos (CSV)</button><button class="btn" data-accion="descargar" data-ruta="/exportar/copia">⬇️ Copia completa</button></div>
      <button class="btn ancho peligro" style="margin-top:10px" data-accion="salir">Cerrar sesión</button>`)}
    </div>`;
  if (seccion) $(`#b-${CSS.escape(seccion)}`)?.scrollIntoView({ block: 'start' });
}

// ───────────────────────── notificaciones push ─────────────────────────
function claveAUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function activarPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Este navegador no admite notificaciones. En iPhone, añade primero la app a la pantalla de inicio.');
  }
  const { clave } = await api('/push/clave');
  if (!clave) throw new Error('El servidor no tiene configuradas las notificaciones');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') throw new Error('No has dado permiso para las notificaciones');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveAUint8(clave) }));
  await api('/push/suscribir', { method: 'POST', body: sub.toJSON() });
}

// ───────────────────────── acciones (delegación) ─────────────────────────
async function accion(el, e) {
  const { accion: a, id, valor, tipo } = el.dataset;
  switch (a) {
    case 'recargar': return recargarVista();
    case 'volver': return history.length > 1 ? history.back() : (location.hash = '#/contactos');
    case 'cerrar-modal': return cerrarModal();
    case 'instalar':
      if (eventoInstalar) { eventoInstalar.prompt(); await eventoInstalar.userChoice.catch(() => {}); eventoInstalar = null; }
      return recargarVista();
    case 'ocultar-instalar': localStorage.setItem('instalar-oculto', '1'); el.closest('.instalar')?.remove(); return;
    case 'ocultar-ayuda': localStorage.setItem('ayuda-semi', '1'); return recargarVista();
    case 'enviar': {
      // No se cancela el clic: el enlace abre WhatsApp con el mensaje escrito.
      const nombre = el.dataset.nombre;
      navigator.vibrate?.(15);
      api(`/tareas/${id}/enviado`, { method: 'POST', body: {} })
        .then(() => {
          cerrarModal();
          toast(`Enviado a ${nombre}`, { deshacer: () => api(`/tareas/${id}/deshacer`, { method: 'POST', body: {} }).then(recargarVista).catch(fallo) });
          setTimeout(recargarVista, 400);
        })
        .catch(fallo);
      return;
    }
    case 'saltar':
      if (el.dataset.tipo === 'reactivacion') {
        return abrirModal(`<h2>¿Por qué lo saltas?</h2>
          <div class="opciones-saltar">
            <button class="btn" data-accion="saltar-motivo" data-id="${id}" data-valor="reciente"><b>💬 Hablamos hace poco</b><span>No volverá a salir hasta dentro de 3 meses</span></button>
            <button class="btn" data-accion="saltar-motivo" data-id="${id}" data-valor=""><b>⏭️ Hoy no</b><span>Saldrá otro día</span></button>
            <button class="btn" data-accion="saltar-motivo" data-id="${id}" data-valor="baja"><b>🚫 No escribirle más</b><span>Pasa a Baja y no recibe más mensajes</span></button>
          </div>
          <button class="btn fantasma ancho" data-accion="cerrar-modal">Cancelar</button>`);
      }
      await api(`/tareas/${id}/saltar`, { method: 'POST', body: {} });
      toast('Saltado', { deshacer: () => api(`/tareas/${id}/deshacer`, { method: 'POST', body: {} }).then(recargarVista).catch(fallo) });
      return recargarVista();
    case 'saltar-motivo': {
      cerrarModal();
      if (valor === 'baja') {
        const tarea = await api(`/tareas/${id}/saltar`, { method: 'POST', body: {} });
        await api(`/contactos/${tarea.tarea.contacto_id}/lista`, { method: 'POST', body: { lista: 'baja' } });
        toast('Pasado a Baja. Te entra otro en su lugar.');
      } else if (valor === 'reciente') {
        await api(`/tareas/${id}/saltar`, { method: 'POST', body: { motivo: 'reciente' } });
        toast('Anotado. No saldrá en 3 meses; te entra otro.');
      } else {
        await api(`/tareas/${id}/saltar`, { method: 'POST', body: {} });
        toast('Saltado', { deshacer: () => api(`/tareas/${id}/deshacer`, { method: 'POST', body: {} }).then(recargarVista).catch(fallo) });
      }
      return recargarVista();
    }
    case 'mover-lista': {
      if (el.classList.contains('activo')) return;
      if (valor === 'seguimiento' && !confirm('Empieza el seguimiento automático: el primer mensaje te aparecerá en Hoy. ¿Seguimos?')) return;
      if (valor === 'baja' && !confirm('No volverá a recibir mensajes. ¿Seguimos?')) return;
      await api(`/contactos/${id}/lista`, { method: 'POST', body: { lista: valor } });
      toast(valor === 'seguimiento' ? '🔥 En seguimiento: el primer mensaje está en Hoy' : `Movido a ${NOMBRES_LISTA[valor]}`);
      return recargarVista();
    }
    case 'elegir-agenda': return elegirDeAgenda(el.closest('form'));
    case 'importar-agenda': return importarDeAgenda(el.closest('form'));
    case 'cambiar-cuenta': return pintarCuenta(valor);
    case 'factura-nueva': {
      const contacto = el.dataset.contacto;
      Fac.nuevoBorrador(contacto ? { contacto_id: Number(contacto), contacto_nombre: nombreLimpio(el.dataset.nombre || '') } : {});
      ajustesFactura = null;
      location.hash = '#/facturas/nueva';
      return;
    }
    case 'factura-guardar': {
      ajustesFactura ||= (await api('/ajustes')).ajustes;
      const estudio = Fac.estudioActual(ajustesFactura);
      if (!estudio) throw new Error('Completa los datos y elige una tarifa');
      const { analisis } = Fac.borrador.id
        ? await api(`/analisis/${Fac.borrador.id}`, { method: 'PUT', body: estudio })
        : await api('/analisis', { method: 'POST', body: estudio });
      toast('Estudio guardado ✅');
      location.hash = `#/facturas/${analisis.id}`;
      return;
    }
    case 'factura-editar': {
      const { analisis } = await api(`/analisis/${id}`);
      Fac.cargarBorrador(analisis);
      ajustesFactura = null;
      location.hash = '#/facturas/editar';
      return;
    }
    case 'factura-borrar':
      if (!confirm('¿Borrar este estudio?')) return;
      await api(`/analisis/${id}`, { method: 'DELETE' });
      toast('Estudio borrado');
      location.hash = '#/facturas';
      return;
    case 'factura-pdf': window.print(); return;
    case 'factura-whatsapp': {
      const { analisis: a } = await api(`/analisis/${id}`);
      let tel = '';
      let nombre = primerNombre(a.cliente);
      if (a.contacto_id) {
        const { contacto } = await api(`/contactos/${a.contacto_id}`).catch(() => ({}));
        if (contacto) { tel = contacto.telefono; nombre = primerNombre(contacto.nombre) || nombre; }
      }
      const texto = Fac.textoWhatsApp(a, nombre);
      window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
      return;
    }
    case 'tarifa-nueva': {
      const lista = $('#lista-tarifas');
      lista.insertAdjacentHTML('beforeend', filaTarifa({ id: '', nombre: '', comercializadora: '', potencia: ['', ''], energia: ['', '', ''], cuota_mes: 0, notas: '' }, lista.children.length));
      lista.lastElementChild.querySelector('input').focus();
      return;
    }
    case 'tarifa-quitar': el.closest('.tarifa-edit').remove(); return;
    case 'invitar': {
      const url = new URL('./', location.href).href;
      const texto = 'Te paso la app que uso para mis contactos de WhatsApp: te dice a quién escribir cada día y hace los seguimientos sola. Crea tu cuenta gratis aquí:';
      if (navigator.share) { await navigator.share({ title: 'App de contactos', text: texto, url }).catch(() => {}); return; }
      await navigator.clipboard?.writeText(`${texto} ${url}`);
      toast('Enlace copiado. Pégalo en WhatsApp 📋');
      return;
    }
    case 'copia-nube': {
      await api('/copias', { method: 'POST', body: {} });
      toast('Copia guardada en la nube ☁️');
      return recargarVista();
    }
    case 'recuperar-copia': {
      if (!confirm('Tus datos volverán a como estaban en esa copia. Antes se guarda una copia de cómo están ahora, por si te arrepientes. ¿Seguimos?')) return;
      const r = await api(`/copias/${id}/recuperar`, { method: 'POST', body: {} });
      toast(`Copia recuperada: ${r.contactos} contactos ✅`);
      location.hash = '#/hoy';
      return;
    }
    case 'copia-ahora': {
      const r = await api('/sistema/copia', { method: 'POST', body: {} });
      toast(r.ok ? 'Copia guardada ☁️' : 'No se pudo hacer la copia');
      return recargarVista();
    }
    case 'descargar':
      if (NUBE && el.dataset.ruta.startsWith('/copias/')) { location.href = `api${el.dataset.ruta}`; return; }
      await descargar(el.dataset.ruta);
      if (el.dataset.ruta === '/exportar/copia') { toast('Copia descargada 💾'); return recargarVista(); }
      return;
    case 'ocultar-pasos': localStorage.setItem('pasos-ocultos', '1'); el.closest('.primeros-pasos')?.remove(); return;
    case 'deshacer':
      await api(`/tareas/${id}/deshacer`, { method: 'POST', body: {} });
      return recargarVista();
    case 'editar-tarea': {
      const tarjeta = el.closest('.tarjeta');
      const texto = tarjeta.querySelector('.mensaje-previo').textContent;
      abrirModal(`<form data-form="texto-tarea" data-id="${id}"><h2>Editar mensaje</h2><p class="meta">Solo cambia este envío. Para cambiarlo siempre, ve a Ajustes.</p>
        <textarea name="texto" rows="6">${esc(texto)}</textarea>
        <div class="acciones"><button type="button" class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primario grande">Guardar</button></div></form>`);
      return;
    }
    case 'respondio':
      await api(`/contactos/${id}/respondio`, { method: 'POST', body: {} });
      toast('Anotado: ha respondido');
      return recargarVista();
    case 'hablado':
      await api(`/contactos/${id}/hablado`, { method: 'POST', body: {} });
      toast('Anotado: su contador de 3 meses vuelve a empezar');
      return recargarVista();
    case 'decidir':
      await api(`/contactos/${id}/decidir`, { method: 'POST', body: { accion: valor } });
      toast('Hecho');
      return recargarVista();
    case 'pedir-decision':
      abrirModal(`<h2>¿Qué hacemos?</h2><div class="acciones">${botonesDecision({ id, decision_motivo: 'fin_conversacion' })}</div>`);
      return;
    case 'mas-cola': {
      const r = await api('/hoy/mas', { method: 'POST', body: { cantidad: 10 } });
      toast(r.añadidos ? `Añadidos ${r.añadidos} contactos` : 'No hay más contactos que añadir');
      return recargarVista();
    }
    case 'filtro':
      estado.lista = valor;
      document.querySelectorAll('[data-accion=filtro]').forEach((b) => b.classList.toggle('activo', b === el));
      return cargarContactos();
    case 'mas-contactos': return cargarContactos(true);
    case 'nuevo-contacto': return modalNuevoContacto();
    case 'editar-contacto': {
      const d = await api(`/contactos/${id}`);
      return modalEditarContacto(d.contacto);
    }
    case 'borrar-contacto':
      if (!confirm('¿Eliminar este contacto y todo su historial? No se puede deshacer.')) return;
      await api(`/contactos/${id}`, { method: 'DELETE' });
      toast('Contacto eliminado');
      location.hash = '#/contactos';
      return;
    case 'actividad': return modalActividad(tipo, el.dataset.contacto);
    case 'borrar-actividad':
      await api(`/actividades/${id}`, { method: 'DELETE' });
      return recargarVista();
    case 'ver-tabla':
      $('#tabla-semanas').classList.toggle('oculto');
      $('#graficos-semanas').classList.toggle('oculto');
      el.textContent = $('#tabla-semanas').classList.contains('oculto') ? 'Ver tabla' : 'Ver gráficos';
      return;
    case 'anadir-plantilla': {
      const cont = el.closest('form').querySelector('.lista-plantillas');
      cont.insertAdjacentHTML('beforeend', filaPlantilla(tipo, { texto: '' }, cont.children.length));
      cont.lastElementChild.querySelector('textarea').focus();
      return;
    }
    case 'quitar-plantilla': el.closest('.plantilla').remove(); return;
    case 'activar-push':
      await activarPush();
      toast('Notificaciones activadas ✅');
      return recargarVista();
    case 'probar-push':
      await api('/push/prueba', { method: 'POST', body: {} });
      toast('Prueba enviada: debería llegarte en unos segundos');
      return;
    case 'sincronizar':
      if (!confirm('Solo se puede hacer una vez y en las 24 h siguientes a conectar la API. ¿Continuar?')) return;
      await api('/whatsapp/sincronizar', { method: 'POST', body: { tipo } });
      toast('Pedido a WhatsApp. Los datos irán llegando en los próximos minutos.');
      return;
    case 'salir':
      if (!confirm('¿Cerrar sesión en este móvil? Tus datos siguen guardados en tu cuenta.')) return;
      await api('/logout', { method: 'POST', body: {} });
      return pintarLogin();
    default:
      return undefined;
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-accion]');
  if (!el) return;
  if (el.tagName !== 'A') e.preventDefault();
  if (el.dataset.ocupado) return;
  el.dataset.ocupado = '1';
  Promise.resolve(accion(el, e)).catch(fallo).finally(() => { delete el.dataset.ocupado; });
});

let autoguardado;
document.addEventListener('change', (e) => {
  const f = e.target.closest('form[data-form=ajustes]');
  if (!f) return;
  clearTimeout(autoguardado);
  autoguardado = setTimeout(() => f.requestSubmit(), 350);
});

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-cambio]');
  if (!el) return;
  try {
    if (el.dataset.cambio === 'lista') {
      if (el.value === 'seguimiento' && !confirm('Empezará la secuencia de seguimiento automática con el primer mensaje. ¿Continuar?')) return recargarVista();
      await api(`/contactos/${el.dataset.id}/lista`, { method: 'POST', body: { lista: el.value } });
      toast('Lista cambiada');
      recargarVista();
    } else if (el.dataset.cambio === 'notas') {
      await api(`/contactos/${el.dataset.id}`, { method: 'PATCH', body: { notas: el.value } });
      toast('Notas guardadas');
    }
  } catch (err) { fallo(err); }
});

document.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const boton = f.querySelector('button:not([type=button])');
  if (boton) boton.disabled = true;
  const datos = Object.fromEntries(new FormData(f));
  try {
    switch (f.dataset.form) {
      case 'tarifas': {
        const tarifas = [...f.querySelectorAll('.tarifa-edit')].map((x) => {
          const v = (k) => x.querySelector(`[name=${k}]`).value;
          return { id: x.dataset.id, nombre: v('nombre'), comercializadora: v('comercializadora'), energia: [v('e0'), v('e1'), v('e2')], potencia: [v('p0'), v('p1')], cuota_mes: v('cuota_mes') || 0, notas: v('notas') };
        });
        await api('/ajustes', { method: 'PUT', body: { tarifas } });
        ajustesFactura = null;
        toast('Tarifas guardadas ✅');
        recargarVista();
        break;
      }
      case 'registro': {
        try {
          await api('/registro', { method: 'POST', body: datos });
          localStorage.setItem('tiene-cuenta', '1');
          pintarEstructura();
          location.hash = '#/hoy';
          await router();
        } catch (err) {
          const caja = f.querySelector('.error');
          caja.textContent = err.message;
          caja.classList.remove('oculto');
        }
        break;
      }
      case 'recuperar': {
        const archivo = f.querySelector('[name=archivo]').files[0];
        if (!archivo) break;
        if (NUBE) {
          let copia;
          try { copia = JSON.parse(await archivo.text()); } catch { throw new Error('Ese archivo no es una copia de esta app (tiene que ser el .json que descargaste)'); }
          if (!confirm('Se sustituirán TODOS tus datos por los de la copia. Antes se guarda una copia de cómo están ahora. ¿Seguimos?')) break;
          const r = await api('/recuperar', { method: 'POST', body: copia });
          toast(`Copia recuperada: ${r.contactos} contactos ✅`);
          location.hash = '#/hoy';
          break;
        }
        if (!confirm('Se sustituirán TODOS los datos de este móvil por los de la copia. ¿Seguimos?')) break;
        const n = await (await local()).recuperar(new Uint8Array(await archivo.arrayBuffer()));
        toast(`Copia recuperada: ${n} contactos ✅`);
        location.hash = '#/hoy';
        break;
      }
      case 'configurar': {
        const caja = f.querySelector('.error');
        try {
          if (!LOCAL && datos.password !== datos.repetir) throw new Error('Las contraseñas no coinciden');
          await api('/configurar', { method: 'POST', body: { password: datos.password, nombre: datos.nombre } });
          pintarEstructura();
          location.hash = '#/hoy';
          await router();
        } catch (err) {
          caja.textContent = err.message;
          caja.classList.remove('oculto');
        }
        break;
      }
      case 'password':
        await api('/password', { method: 'POST', body: datos });
        f.reset();
        toast(NUBE ? 'Contraseña cambiada ✅ En tus otros móviles tendrás que entrar con la nueva.' : 'Contraseña cambiada ✅');
        break;
      case 'login': {
        try {
          await api('/login', { method: 'POST', body: NUBE ? { email: datos.email, password: datos.password } : { password: datos.password } });
          localStorage.setItem('tiene-cuenta', '1');
          pintarEstructura();
          await router();
        } catch (err) {
          const caja = f.querySelector('.error');
          caja.textContent = err.message;
          caja.classList.remove('oculto');
        }
        break;
      }
      case 'nuevo-contacto': {
        const r = await api('/contactos', { method: 'POST', body: datos });
        if (r.tarea && r.tarea.canal === 'enlace') modalPrimerMensaje(r.tarea);
        else {
          cerrarModal();
          toast(r.tarea ? 'Guardado. El primer mensaje saldrá automáticamente.' : 'Contacto guardado');
        }
        if (location.hash.startsWith('#/contactos')) cargarContactos().catch(fallo);
        break;
      }
      case 'editar-contacto':
        await api(`/contactos/${f.dataset.id}`, { method: 'PATCH', body: datos });
        cerrarModal();
        toast('Guardado');
        recargarVista();
        break;
      case 'texto-tarea':
        await api(`/tareas/${f.dataset.id}/texto`, { method: 'POST', body: datos });
        cerrarModal();
        recargarVista();
        break;
      case 'actividad':
        await api('/actividades', { method: 'POST', body: { ...datos, tipo: f.dataset.tipo, contacto_id: f.dataset.contacto || null } });
        cerrarModal();
        toast(`${TITULOS_ACT[f.dataset.tipo]} registrada`);
        recargarVista();
        break;
      case 'ajustes': {
        const cuerpo = {};
        f.querySelectorAll('input[name]').forEach((i) => {
          if (i.name === 'dias_laborables') return;
          cuerpo[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Number(i.value) : i.value;
        });
        if (f.querySelector('input[name=dias_laborables]')) cuerpo.dias_laborables = [...f.querySelectorAll('input[name=dias_laborables]:checked')].map((i) => Number(i.value));
        await api('/ajustes', { method: 'PUT', body: cuerpo });
        toast('Guardado ✅');
        break;
      }
      case 'plantillas': {
        const lista = [...f.querySelectorAll('.plantilla')].map((p) => ({
          texto: p.querySelector('[name=texto]').value,
          api_nombre: p.querySelector('[name=api_nombre]').value,
          api_idioma: p.querySelector('[name=api_idioma]').value,
        }));
        await api(`/plantillas/${f.dataset.tipo}`, { method: 'PUT', body: { plantillas: lista } });
        toast('Mensajes guardados ✅');
        recargarVista();
        break;
      }
      case 'importar': {
        const archivo = f.querySelector('[name=archivo]').files[0];
        if (!archivo) break;
        const contenido = await archivo.text();
        const formato = /\.vcf$/i.test(archivo.name) || /BEGIN:VCARD/i.test(contenido.slice(0, 200)) ? 'vcf' : 'csv';
        const r = await api('/importar', { method: 'POST', body: { formato, contenido, lista: datos.lista } });
        $('#resultado-importar').innerHTML = `✅ ${r.creados} nuevos · ${r.actualizados} ya existían · ${r.invalidos} con teléfono no válido${r.errores.length ? `<br>${r.errores.map(esc).join('<br>')}` : ''}`;
        break;
      }
      default:
        break;
    }
  } catch (err) {
    fallo(err);
  } finally {
    if (boton) boton.disabled = false;
  }
});

// ───────────────────────── arranque ─────────────────────────
window.addEventListener('hashchange', () => { cerrarModal(); router(); });
document.addEventListener('visibilitychange', () => {
  // Al volver de WhatsApp, refrescar "Hoy" para ver el siguiente contacto.
  if (document.visibilityState === 'visible' && $('#app') && (location.hash || '#/hoy').startsWith('#/hoy') && !$('#capa-modal').innerHTML) {
    vistaHoy().catch(() => {});
  }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

(async () => {
  try {
    const { activa, configurada } = LOCAL ? await api('/sesion') : await fetch('api/sesion', { credentials: 'same-origin' }).then((r) => r.json());
    if (!configurada) return pintarConfigurar();
    if (!activa) return NUBE ? pintarCuenta() : pintarLogin();
    pintarEstructura();
    await router();
  } catch (err) {
    console.error(err);
    $('#raiz').innerHTML = LOCAL
      ? '<div class="vacio"><span class="emoji">⚠️</span>No se pudo abrir la app. Cierra y vuelve a abrir. Si sigue igual, actualiza el navegador.</div>'
      : '<div class="vacio"><span class="emoji">📡</span>Sin conexión con el servidor.</div>';
  }
})();
