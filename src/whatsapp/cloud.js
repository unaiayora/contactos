// Cliente mínimo de la API oficial de WhatsApp (Cloud API de Meta), modo coexistencia.
import { config } from '../config.js';

const BASE = 'https://graph.facebook.com';

/** ¿Hay credenciales para ENVIAR por la API? */
export function cloudConfigurado() {
  return Boolean(config.wa.token && config.wa.phoneNumberId);
}

/** ¿Están configurados los webhooks (para RECIBIR respuestas automáticamente)? */
export function webhooksConfigurados() {
  return Boolean(config.wa.appSecret && config.wa.verifyToken);
}

let fetchImpl = (...a) => fetch(...a);
/** Para tests. */
export function usarFetch(fn) {
  fetchImpl = fn;
}

async function llamar(ruta, cuerpo) {
  const r = await fetchImpl(`${BASE}/${config.wa.apiVersion}/${ruta}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.wa.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(j?.error?.error_user_msg || j?.error?.message || `HTTP ${r.status}`);
    err.codigo = j?.error?.code;
    err.status = r.status;
    throw err;
  }
  return j;
}

/**
 * Envía una plantilla aprobada. `parametros` rellena {{1}}, {{2}}… del cuerpo, en orden.
 * Devuelve el id del mensaje (wamid).
 */
export async function enviarPlantilla({ telefono, plantilla, idioma = 'es', parametros = [] }) {
  if (!cloudConfigurado()) throw new Error('La API de WhatsApp no está configurada');
  const template = { name: plantilla, language: { code: idioma } };
  if (parametros.length) {
    template.components = [{ type: 'body', parameters: parametros.map((t) => ({ type: 'text', text: String(t) })) }];
  }
  const j = await llamar(`${config.wa.phoneNumberId}/messages`, {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: `+${telefono}`,
    type: 'template',
    template,
  });
  return j?.messages?.[0]?.id || null;
}

/** Envía texto libre (solo válido si el cliente escribió en las últimas 24 h). */
export async function enviarTexto({ telefono, texto }) {
  if (!cloudConfigurado()) throw new Error('La API de WhatsApp no está configurada');
  const j = await llamar(`${config.wa.phoneNumberId}/messages`, {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: `+${telefono}`,
    type: 'text',
    text: { body: texto },
  });
  return j?.messages?.[0]?.id || null;
}

/**
 * Pide a Meta que sincronice contactos o historial de la app WhatsApp Business (coexistencia).
 * Solo se puede hacer UNA vez por cada tipo y en las 24 h siguientes al alta.
 * tipo: 'smb_app_state_sync' (contactos) | 'history' (historial de ~6 meses)
 */
export async function pedirSincronizacion(tipo) {
  if (!['smb_app_state_sync', 'history'].includes(tipo)) throw new Error('Tipo de sincronización no válido');
  return llamar(`${config.wa.phoneNumberId}/smb_app_data`, { messaging_product: 'whatsapp', sync_type: tipo });
}

/** Enlace "click to chat": abre WhatsApp con el mensaje ya escrito. */
export function enlaceWhatsApp(telefono, texto) {
  return `https://wa.me/${telefono}?text=${encodeURIComponent(texto || '')}`;
}
