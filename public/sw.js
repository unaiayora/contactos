// Service worker: notificaciones push + caché básica de la app (las llamadas /api nunca se cachean).
const CACHE = 'automatizador-v1';
const BASICOS = ['./', 'index.html', 'styles.css', 'app.js', 'graficos.js', 'ley.js', 'facturas.js', 'factura.js', 'nombres.js', 'manifest.webmanifest', 'icons/icono.svg', 'icons/icono-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/api/') || url.pathname.includes('/webhook')) return;
  // Red primero; si no hay conexión, lo guardado.
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copia = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copia));
        }
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))),
  );
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'Aviso', cuerpo: e.data?.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Automatizador', {
      body: d.cuerpo || '',
      icon: 'icons/icono-192.png',
      badge: 'icons/icono-192.png',
      tag: d.tag || undefined,
      renotify: Boolean(d.tag),
      data: { url: d.url || './#/hoy' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL(String(e.notification.data?.url || './#/hoy').replace(/^\/#/, './#'), self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      for (const c of cs) {
        if (c.url.startsWith(self.registration.scope)) {
          c.navigate(destino);
          return c.focus();
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});
