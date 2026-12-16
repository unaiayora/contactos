// Avisos en la versión sin servidor: notificaciones locales del propio móvil.
// Solo pueden salir mientras la app está abierta o en segundo plano reciente
// (sin servidor no hay forma de despertar el móvil con la app cerrada).
let espia = null;
export function espiarNotificaciones(fn) { espia = fn; }
export function configurarPush() { return true; }
export const pushConfigurado = () => typeof Notification !== 'undefined';
export function guardarSuscripcion() {}
export function borrarSuscripcion() {}
export const numSuscripciones = () => (typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 1 : 0);

export async function notificar({ titulo, cuerpo, url = './#/hoy', tag }) {
  if (url.startsWith('/#')) url = `.${url}`;
  if (espia) return espia({ titulo, cuerpo, url, tag });
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !tag?.startsWith('prueba')) return; // ya lo está viendo
  const reg = await navigator.serviceWorker?.ready;
  const opciones = { body: cuerpo || '', icon: 'icons/icono-192.png', badge: 'icons/icono-192.png', tag, data: { url } };
  if (reg) await reg.showNotification(titulo || 'Contactos', opciones);
  else new Notification(titulo || 'Contactos', opciones);
}

export function avisar(n) {
  notificar(n).catch((e) => console.error('[avisos]', e.message));
}
