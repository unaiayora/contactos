// Configuración cero: si no se han definido en el entorno, genera y guarda (una sola vez)
// el secreto de sesión y las claves de notificaciones push dentro de DATA_DIR.
// Así la app se puede desplegar y entregar sin tocar ningún archivo .env.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';
import { config } from './config.js';

export function prepararSecretos() {
  const archivo = path.join(config.dataDir, 'secretos.json');
  let s = {};
  try {
    s = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  } catch {
    s = {};
  }
  let cambiado = false;

  if (!config.sessionSecret) {
    if (!s.sessionSecret) {
      s.sessionSecret = crypto.randomBytes(32).toString('hex');
      cambiado = true;
    }
    config.sessionSecret = s.sessionSecret;
  }

  if (!config.vapid.publicKey || !config.vapid.privateKey) {
    if (!s.vapid?.publicKey) {
      s.vapid = webpush.generateVAPIDKeys();
      cambiado = true;
    }
    config.vapid.publicKey = s.vapid.publicKey;
    config.vapid.privateKey = s.vapid.privateKey;
  }

  if (cambiado) {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.writeFileSync(archivo, JSON.stringify(s, null, 2), { mode: 0o600 });
  }
}
