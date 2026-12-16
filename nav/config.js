// Configuración de la versión que funciona entera en el móvil (sin servidor).
const base = typeof location !== 'undefined' ? new URL('.', location.href).href.replace(/\/$/, '') : 'http://localhost';

export const config = {
  root: '',
  port: 0,
  dataDir: '',
  appPassword: 'local', // sin contraseña: los datos solo están en este móvil
  sessionSecret: '',
  publicUrl: base,
  tz: 'Europe/Madrid',
  prefijoPais: '34',
  isProd: true,
  local: true,
  wa: { token: '', phoneNumberId: '', wabaId: '', appSecret: '', verifyToken: '', apiVersion: 'v27.0' },
  vapid: { publicKey: '', privateKey: '', subject: '' },
};
