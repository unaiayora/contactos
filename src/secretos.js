// Configuración cero: si no se han definido en el entorno, genera (una sola vez) el secreto de
// sesión y las claves de notificaciones push y los guarda DENTRO de la base de datos.
// Así viajan con la copia de seguridad: en un alojamiento sin disco (Render Free) se recuperan
// al reiniciar y ni se cierra la sesión ni dejan de llegar los avisos.
// Se llama después de iniciarDb().
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';
import { config } from './config.js';
import { getSistema, setSistema } from './db.js';

export function prepararSecretos() {
  let s = getSistema('secretos', null);
  if (!s) {
    // Versiones anteriores los guardaban en DATA_DIR/secretos.json: se migran.
    try {
      s = JSON.parse(fs.readFileSync(path.join(config.dataDir, 'secretos.json'), 'utf8'));
    } catch {
      s = {};
    }
  }
  const antes = JSON.stringify(s);

  if (!config.sessionSecret) {
    s.sessionSecret ||= crypto.randomBytes(32).toString('hex');
    config.sessionSecret = s.sessionSecret;
  }
  if (!config.vapid.publicKey || !config.vapid.privateKey) {
    if (!s.vapid?.publicKey) s.vapid = webpush.generateVAPIDKeys();
    config.vapid.publicKey = s.vapid.publicKey;
    config.vapid.privateKey = s.vapid.privateKey;
  }
  if (JSON.stringify(s) !== antes || !getSistema('secretos', null)) setSistema('secretos', s);
}
