// Configuración en Cloudflare: se rellena con las variables y secretos del Worker (aplicarEnv).
export const config = {
  root: '',
  port: 0,
  dataDir: '',
  appPassword: '',
  sessionSecret: '',
  publicUrl: '',
  tz: 'Europe/Madrid',
  prefijoPais: '34',
  isProd: true,
  nube: true,
  wa: { token: '', phoneNumberId: '', wabaId: '', appSecret: '', verifyToken: '', apiVersion: 'v27.0' },
  vapid: { publicKey: '', privateKey: '', subject: 'mailto:avisos@contactos.app' },
};

export function aplicarEnv(env = {}) {
  config.sessionSecret = env.SESSION_SECRET || config.sessionSecret;
  config.vapid.publicKey = env.VAPID_PUBLIC_KEY || config.vapid.publicKey;
  config.vapid.privateKey = env.VAPID_PRIVATE_KEY || config.vapid.privateKey;
  if (env.VAPID_SUBJECT) config.vapid.subject = env.VAPID_SUBJECT;
  if (env.ZONA_HORARIA) config.tz = env.ZONA_HORARIA;
  if (env.PUBLIC_URL) config.publicUrl = env.PUBLIC_URL;
}
