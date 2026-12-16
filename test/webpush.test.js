// El cifrado de los avisos (cf/webpush.js) tiene que poder descifrarlo un navegador real.
// Se comprueba con http_ece (la librería que usa web-push) haciendo de móvil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import ece from 'http_ece';
import webpush from 'web-push';
import { cifrar, cabeceraVapid, enviarPush, b64u } from '../cf/webpush.js';

function movil() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return {
    ecdh,
    auth,
    sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: b64u.a(ecdh.getPublicKey()), auth: b64u.a(auth) } },
  };
}

test('el móvil descifra el aviso', async () => {
  const m = movil();
  const cuerpo = await cifrar(m.sub, JSON.stringify({ titulo: 'Hola ☀️', cuerpo: 'Tu lista está lista' }));
  const claro = ece.decrypt(Buffer.from(cuerpo), { version: 'aes128gcm', privateKey: m.ecdh, authSecret: m.auth });
  assert.deepEqual(JSON.parse(claro.toString()), { titulo: 'Hola ☀️', cuerpo: 'Tu lista está lista' });
});

test('la firma VAPID es válida con la clave pública', async () => {
  const k = webpush.generateVAPIDKeys();
  const cab = await cabeceraVapid('https://web.push.apple.com/xyz', { publicKey: k.publicKey, privateKey: k.privateKey, subject: 'https://contactos.example' });
  const [, jwt, clave] = cab.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(clave, k.publicKey);
  const [h, p, s] = jwt.split('.');
  const datos = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(datos.aud, 'https://web.push.apple.com');
  assert.ok(datos.exp > Date.now() / 1000);
  const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u.a(b64u.de(k.publicKey).slice(1, 33)), y: b64u.a(b64u.de(k.publicKey).slice(33)) }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
});

test('enviarPush manda las cabeceras correctas', async () => {
  const m = movil();
  const k = webpush.generateVAPIDKeys();
  let visto;
  const estado = await enviarPush(m.sub, { titulo: 'x' }, { ...k, subject: 'https://a.b' }, {
    fetchImpl: async (url, o) => { visto = { url, o }; return { status: 201 }; },
  });
  assert.equal(estado, 201);
  assert.equal(visto.url, m.sub.endpoint);
  assert.equal(visto.o.headers['Content-Encoding'], 'aes128gcm');
  assert.match(visto.o.headers.Authorization, /^vapid t=/);
});
