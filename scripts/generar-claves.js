// Genera las claves necesarias para el archivo .env:
//  - VAPID (notificaciones push al móvil)
//  - SESSION_SECRET (firma de la sesión)
//  - WA_VERIFY_TOKEN (para dar de alta el webhook en Meta)
// Uso: npm run claves
import crypto from 'node:crypto';
import webpush from 'web-push';

const v = webpush.generateVAPIDKeys();
console.log('# Copia estas líneas en tu archivo .env\n');
console.log(`VAPID_PUBLIC_KEY=${v.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${v.privateKey}`);
console.log(`SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}`);
console.log(`WA_VERIFY_TOKEN=${crypto.randomBytes(16).toString('hex')}`);
