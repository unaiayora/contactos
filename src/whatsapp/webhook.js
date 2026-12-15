// Webhooks de WhatsApp (API oficial, modo coexistencia). Campos que se procesan:
//  - messages            -> mensajes que le escriben los clientes (y estados de entrega)
//  - smb_message_echoes  -> mensajes que él escribe desde la app del móvil
//  - history             -> historial de ~6 meses al conectar (para saber el último contacto)
//  - smb_app_state_sync  -> agenda de contactos de la app
import crypto from 'node:crypto';
import { config } from '../config.js';
import { getDb, tx, setSistema } from '../db.js';
import { getAjustes } from '../ajustes.js';
import { DIA, MIN } from '../time.js';
import { asegurarContacto, obtenerContacto, registrarMensaje } from '../contactos.js';
import { registrarRespuesta, cambiarLista, marcarEnviada } from '../engine/seguimiento.js';
import { avisar } from '../push.js';

export function verificarFirma(rawBody, cabecera) {
  if (!config.wa.appSecret || !rawBody || typeof cabecera !== 'string') return false;
  const esperado = 'sha256=' + crypto.createHmac('sha256', config.wa.appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(esperado);
  const b = Buffer.from(cabecera);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const RE_BAJA = /^\s*(baja|stop|darme de baja|no me escribas|no me escribáis|no quiero (más|mas) mensajes)\s*[.!]*\s*$/i;

function textoDe(m) {
  if (!m) return '';
  if (m.text?.body) return m.text.body;
  if (m.button?.text) return m.button.text;
  if (m.interactive?.button_reply?.title) return m.interactive.button_reply.title;
  if (m.interactive?.list_reply?.title) return m.interactive.list_reply.title;
  if (m.edit?.message) return textoDe(m.edit.message);
  const tipos = { image: '📷 Foto', document: '📄 Documento', audio: '🎤 Audio', video: '🎬 Vídeo', sticker: 'Sticker', location: '📍 Ubicación', contacts: '👤 Contacto', reaction: `Reacción ${m.reaction?.emoji || ''}` };
  return tipos[m.type] || `[${m.type || 'mensaje'}]`;
}

const tsDe = (m, now) => {
  const n = Number(m?.timestamp);
  return Number.isFinite(n) && n > 0 ? n * 1000 : now;
};

const nombreCorto = (c) => c.nombre || `+${c.telefono}`;

function pedirDecisionNuevo(c, now) {
  getDb()
    .prepare("UPDATE contactos SET decision_motivo = 'nuevo_contacto', decision_desde = ? WHERE id = ? AND decision_motivo IS NULL")
    .run(now, c.id);
  avisar({
    titulo: `🆕 Nuevo contacto: ${nombreCorto(c)}`,
    cuerpo: '¿Lo pasas a Seguimiento o lo dejas como posible cliente?',
    url: `/#/contacto/${c.id}`,
    tag: `nuevo-${c.id}`,
  });
}

/** Si la conversación se reanuda, la decisión de "fin de conversación" vuelve a esperar. */
function reabrirConversacion(c) {
  if (c.seg_estado === 'decidir' && c.decision_motivo === 'fin_conversacion') {
    getDb()
      .prepare("UPDATE contactos SET seg_estado = 'respondido', decision_motivo = NULL, decision_desde = NULL WHERE id = ?")
      .run(c.id);
  }
}

function procesarEntrante(m, nombres, now) {
  const tel = m.from;
  if (!tel) return;
  if (m.id && getDb().prepare('SELECT 1 FROM mensajes WHERE wamid = ?').get(m.id)) return; // reintento de Meta
  if (m.type === 'reaction' || m.type === 'unsupported') return;
  const ts = tsDe(m, now);
  const texto = textoDe(m);
  const { contacto, nuevo } = asegurarContacto(tel, nombres[tel] || '', 'whatsapp', now);
  const estadoPrevio = contacto;

  if (RE_BAJA.test(texto)) {
    registrarMensaje({ contactoId: contacto.id, direccion: 'entrante', canal: 'api', texto, wamid: m.id, ts });
    cambiarLista(contacto.id, 'baja', now);
    avisar({ titulo: `🚫 ${nombreCorto(contacto)} ha pedido la baja`, cuerpo: 'No se le volverá a escribir automáticamente.', url: `/#/contacto/${contacto.id}` });
    return;
  }

  reabrirConversacion(estadoPrevio);
  registrarRespuesta(contacto.id, { now, origen: 'webhook', texto, wamid: m.id, ts });

  if (nuevo) pedirDecisionNuevo(contacto, now);
  else if (!(estadoPrevio.lista === 'seguimiento' && estadoPrevio.seg_estado === 'activa') && getAjustes().aviso_mensajes_otros) {
    avisar({
      titulo: `💬 ${nombreCorto(contacto)}`,
      cuerpo: texto.slice(0, 140),
      url: `/#/contacto/${contacto.id}`,
      tag: `msg-${contacto.id}`,
    });
  }
}

/** Mensaje que él mandó desde la app del móvil. */
function procesarEco(m, now) {
  const tel = m.to;
  if (!tel) return;
  if (m.id && getDb().prepare('SELECT 1 FROM mensajes WHERE wamid = ?').get(m.id)) return;
  if (['revoke', 'edit', 'reaction'].includes(m.type)) return;
  const ts = tsDe(m, now);
  const texto = textoDe(m);
  const { contacto, nuevo } = asegurarContacto(tel, '', 'whatsapp', now);
  const db = getDb();

  // ¿Era una tarea pendiente (p.ej. la abrió con el enlace y la envió)? -> se confirma sola.
  const tarea = db
    .prepare("SELECT id FROM tareas WHERE contacto_id = ? AND estado = 'pendiente' AND canal = 'enlace' ORDER BY tipo = 'seguimiento' DESC LIMIT 1")
    .get(contacto.id);
  if (tarea) {
    marcarEnviada(tarea.id, { canal: 'movil', wamid: m.id, now: ts });
  } else {
    // ¿Ya la marcó como enviada al pulsar el enlace? -> asociamos el id para no duplicar.
    const reciente = db
      .prepare(
        "SELECT id FROM mensajes WHERE contacto_id = ? AND direccion = 'saliente' AND canal = 'enlace' AND wamid IS NULL AND creado_en >= ? ORDER BY creado_en DESC LIMIT 1",
      )
      .get(contacto.id, ts - 30 * MIN);
    if (reciente) db.prepare('UPDATE mensajes SET wamid = ? WHERE id = ?').run(m.id || null, reciente.id);
    else registrarMensaje({ contactoId: contacto.id, direccion: 'saliente', canal: 'movil', texto, wamid: m.id, ts });
    // Les escribió a mano: lo que tocara de reactivación hoy cuenta como hecho.
    db.prepare(
      "UPDATE tareas SET estado = 'enviado', canal = 'movil', hecho_en = ? WHERE contacto_id = ? AND tipo = 'reactivacion' AND estado = 'pendiente'",
    ).run(ts, contacto.id);
    // En Seguimiento automático: no mandar otro mensaje automático el mismo día.
    if (contacto.lista === 'seguimiento' && contacto.seg_estado === 'activa') {
      db.prepare('UPDATE contactos SET seg_proximo = MAX(COALESCE(seg_proximo, 0), ?) WHERE id = ?').run(
        ts + getAjustes().dias_entre_seguimientos * DIA,
        contacto.id,
      );
    }
  }
  reabrirConversacion(obtenerContacto(contacto.id));
  if (nuevo) pedirDecisionNuevo(contacto, now);
}

function procesarHistorial(h, now) {
  if (h?.errors?.length) {
    setSistema('historial_error', { codigo: h.errors[0].code, mensaje: h.errors[0].title || h.errors[0].message, en: now });
    return;
  }
  if (h?.metadata) setSistema('historial_progreso', { fase: h.metadata.phase, progreso: h.metadata.progress, en: now });
  for (const th of h?.threads || []) {
    const tel = th.id || th.context?.wa_id;
    if (!tel) continue;
    const { contacto } = asegurarContacto(tel, '', 'historial', now);
    for (const m of th.messages || []) {
      if (!m || m.type === 'reaction') continue;
      registrarMensaje({
        contactoId: contacto.id,
        direccion: m.from === tel ? 'entrante' : 'saliente',
        canal: 'historial',
        texto: textoDe(m),
        wamid: m.id || null,
        ts: tsDe(m, now),
      });
    }
  }
}

function procesarAgenda(s, now) {
  if (s?.type !== 'contact' || s.action !== 'add') return;
  const tel = s.contact?.phone_number;
  if (!tel) return;
  const nombre = s.contact.full_name || s.contact.first_name || '';
  try {
    const { contacto, nuevo } = asegurarContacto(tel, nombre, 'agenda', now);
    if (!nuevo && nombre && contacto.nombre !== nombre && contacto.origen !== 'manual') {
      getDb().prepare('UPDATE contactos SET nombre = ? WHERE id = ?').run(nombre.slice(0, 120), contacto.id);
    }
  } catch {
    /* teléfono no válido: se ignora */
  }
}

const ORDEN_ESTADO = { sent: 1, delivered: 2, read: 3, played: 4 };

function procesarEstado(s, now) {
  if (!s?.id) return;
  const db = getDb();
  const actual = db.prepare('SELECT id, estado FROM mensajes WHERE wamid = ?').get(s.id);
  if (!actual) return;
  if (s.status === 'failed') {
    db.prepare("UPDATE mensajes SET estado = 'failed' WHERE id = ?").run(actual.id);
    const err = s.errors?.[0];
    setSistema('api_ultimo_error', { mensaje: err?.title || err?.message || 'Mensaje no entregado', codigo: err?.code ?? null, en: now });
    return;
  }
  if ((ORDEN_ESTADO[s.status] || 0) > (ORDEN_ESTADO[actual.estado] || 0)) {
    db.prepare('UPDATE mensajes SET estado = ? WHERE id = ?').run(s.status, actual.id);
  }
}

/** Procesa el cuerpo completo de un webhook de Meta. */
export function procesarWebhook(payload, now = Date.now()) {
  if (payload?.object !== 'whatsapp_business_account') return;
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      try {
        tx(() => {
          switch (change.field) {
            case 'messages': {
              const nombres = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']));
              for (const m of v.messages || []) procesarEntrante(m, nombres, now);
              for (const s of v.statuses || []) procesarEstado(s, now);
              break;
            }
            case 'smb_message_echoes':
              for (const m of v.message_echoes || []) procesarEco(m, now);
              break;
            case 'history':
              for (const h of v.history || []) procesarHistorial(h, now);
              break;
            case 'smb_app_state_sync':
              for (const s of v.state_sync || []) procesarAgenda(s, now);
              break;
            default:
              break;
          }
        });
      } catch (e) {
        console.error(`[webhook] Error procesando ${change.field}:`, e);
      }
    }
  }
}
