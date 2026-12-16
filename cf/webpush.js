// Web Push sin dependencias, con WebCrypto (funciona en Cloudflare Workers y en Node).
// Cifrado del mensaje: RFC 8291 (aes128gcm). Identificación del servidor: VAPID, RFC 8292.
const te = new TextEncoder();

export const b64u = {
  a: (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  de: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0)),
};

const unir = (...partes) => {
  const total = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) { total.set(p, i); i += p.length; }
  return total;
};

async function hmac(clave, datos) {
  const k = await crypto.subtle.importKey('raw', clave, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, datos));
}

/** Token VAPID (JWT ES256) para el servicio de push del navegador. */
export async function cabeceraVapid(endpoint, { publicKey, privateKey, subject }, ahora = Date.now()) {
  const pub = b64u.de(publicKey);
  const clave = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: b64u.a(pub.slice(1, 33)), y: b64u.a(pub.slice(33, 65)), d: privateKey, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const cab = b64u.a(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const datos = b64u.a(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: subject })));
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clave, te.encode(`${cab}.${datos}`));
  return `vapid t=${cab}.${datos}.${b64u.a(firma)}, k=${publicKey}`;
}

/** Cifra el contenido para una suscripción (aes128gcm). */
export async function cifrar(sub, texto) {
  const uaPublic = b64u.de(sub.keys.p256dh);
  const auth = b64u.de(sub.keys.auth);
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, par.privateKey, 256));

  const prkClave = await hmac(auth, compartido);
  const ikm = await hmac(prkClave, unir(te.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, unir(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, unir(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const clave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, clave, unir(te.encode(texto), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return unir(salt, rs, new Uint8Array([asPublic.length]), asPublic, cifrado);
}

/** Envía una notificación. Devuelve el código HTTP del servicio de push. */
export async function enviarPush(sub, contenido, vapid, { ttl = 6 * 3600, fetchImpl = fetch } = {}) {
  const cuerpo = await cifrar(sub, typeof contenido === 'string' ? contenido : JSON.stringify(contenido));
  const r = await fetchImpl(sub.endpoint, {
    method: 'POST',
    headers: {
      TTL: String(ttl),
      Urgency: 'normal',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      Authorization: await cabeceraVapid(sub.endpoint, vapid),
    },
    body: cuerpo,
  });
  return r.status;
}
