import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
if (fs.existsSync(envPath) && !process.env.SIN_ENV_FILE) process.loadEnvFile(envPath);

const env = (k, d = '') => (process.env[k] ?? d).toString().trim();

export const config = {
  root,
  port: Number(env('PORT', '3000')),
  dataDir: env('DATA_DIR') || path.join(root, 'data'),
  appPassword: env('APP_PASSWORD'),
  sessionSecret: env('SESSION_SECRET'),
  publicUrl: env('PUBLIC_URL'),
  tz: env('ZONA_HORARIA', 'Europe/Madrid'),
  prefijoPais: env('PREFIJO_PAIS', '34'),
  isProd: env('NODE_ENV') === 'production',
  wa: {
    token: env('WA_TOKEN'),
    phoneNumberId: env('WA_PHONE_NUMBER_ID'),
    wabaId: env('WA_WABA_ID'),
    appSecret: env('WA_APP_SECRET'),
    verifyToken: env('WA_VERIFY_TOKEN'),
    apiVersion: env('WA_API_VERSION', 'v27.0'),
  },
  vapid: {
    publicKey: env('VAPID_PUBLIC_KEY'),
    privateKey: env('VAPID_PRIVATE_KEY'),
    subject: env('VAPID_SUBJECT', 'mailto:admin@example.com'),
  },
};
