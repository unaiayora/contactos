import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { iniciarDb } from './db.js';
import { api } from './routes/api.js';
import { ErrorUsuario } from './contactos.js';
import {
  crearSesion, cerrarSesion, sesionValida, passwordCorrecta, bloqueado, apuntarFallo, limpiarFallos, requiereSesion,
  hayPassword, guardarPassword, passwordDelEntorno,
} from './auth.js';
import { guardarAjustes } from './ajustes.js';
import { prepararSecretos } from './secretos.js';
import { copiaConfigurada, restaurarCopia, arrancarCopias } from './copia.js';
import { configurarPush } from './push.js';
import { verificarFirma, procesarWebhook } from './whatsapp/webhook.js';
import { arrancarPlanificador } from './engine/planificador.js';

export function crearApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    next();
  });

  // ── Webhook de WhatsApp (Meta) ──
  app.get('/webhook', (req, res) => {
    const ok =
      req.query['hub.mode'] === 'subscribe' &&
      config.wa.verifyToken &&
      req.query['hub.verify_token'] === config.wa.verifyToken;
    if (ok) return res.status(200).type('text/plain').send(String(req.query['hub.challenge'] || ''));
    res.sendStatus(403);
  });
  app.post('/webhook', express.raw({ type: '*/*', limit: '5mb' }), (req, res) => {
    if (!config.wa.appSecret) return res.status(503).send('Falta WA_APP_SECRET');
    if (!verificarFirma(req.body, req.get('x-hub-signature-256'))) return res.sendStatus(401);
    res.sendStatus(200); // responder rápido; Meta reintenta si tardamos
    try {
      const payload = JSON.parse(req.body.toString('utf8'));
      setImmediate(() => procesarWebhook(payload));
    } catch (e) {
      console.error('[webhook] JSON no válido', e.message);
    }
  });

  app.use(express.json({ limit: '15mb' }));

  app.get('/health', (req, res) => res.json({ ok: true }));
  // Guía pública (sin contraseña): el enlace que se le pasa al comercial.
  app.get(['/guia', '/ayuda', '/instalar'], (req, res) => res.sendFile(path.join(config.root, 'public', 'guia.html'), { headers: { 'Cache-Control': 'no-cache' } }));

  // ── Sesión ──
  app.post('/api/login', (req, res) => {
    const ip = req.ip || 'desconocida';
    if (bloqueado(ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
    if (!passwordCorrecta(req.body?.password)) {
      apuntarFallo(ip);
      return res.status(401).json({ error: 'Contraseña incorrecta' });
    }
    limpiarFallos(ip);
    crearSesion(res);
    res.json({ ok: true });
  });
  app.post('/api/logout', (req, res) => {
    cerrarSesion(res);
    res.json({ ok: true });
  });
  app.get('/api/sesion', (req, res) => res.json({ activa: hayPassword() && sesionValida(req), configurada: hayPassword() }));

  // Primer arranque: crear la contraseña (solo si todavía no existe ninguna).
  app.post('/api/configurar', (req, res) => {
    const ip = req.ip || 'desconocida';
    if (bloqueado(ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
    if (hayPassword()) return res.status(409).json({ error: 'La app ya está configurada. Entra con tu contraseña.' });
    try {
      guardarPassword(req.body?.password);
    } catch (e) {
      apuntarFallo(ip);
      return res.status(400).json({ error: e.message });
    }
    const nombre = String(req.body?.nombre || '').trim();
    if (nombre) guardarAjustes({ mi_nombre: nombre });
    crearSesion(res);
    res.json({ ok: true });
  });

  app.post('/api/password', requiereSesion, (req, res) => {
    if (passwordDelEntorno()) return res.status(400).json({ error: 'La contraseña está fijada en el servidor (APP_PASSWORD).' });
    if (!passwordCorrecta(req.body?.actual)) return res.status(401).json({ error: 'La contraseña actual no es correcta' });
    try {
      guardarPassword(req.body?.nueva);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    crearSesion(res);
    res.json({ ok: true });
  });

  app.use('/api', requiereSesion, api);

  // ── App web (PWA) ──
  app.use(
    express.static(path.join(config.root, 'public'), {
      // Siempre revalidar (ETag): tras actualizar el servidor, el móvil coge la versión nueva.
      setHeaders(res) {
        res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );

  app.use('/api', (req, res) => res.status(404).json({ error: 'No encontrado' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ErrorUsuario) return res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo es demasiado grande' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Petición no válida' });
    console.error(err);
    res.status(500).json({ error: 'Error interno. Inténtalo de nuevo.' });
  });

  return app;
}

const esPrincipal = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(config.root, 'src', 'server.js');
if (esPrincipal) {
  const archivoDb = path.join(config.dataDir, 'automatizador.db');
  if (copiaConfigurada()) {
    try {
      const r = await restaurarCopia(archivoDb);
      console.log(r === 'local' ? 'Copia en GitHub activa (usando la base de datos local).' : r === 'sin-copias' ? 'Copia en GitHub activa (aún no hay copias).' : `Datos recuperados de la copia ${r}.`);
    } catch (err) {
      // Mejor no arrancar que arrancar vacía y pisar las copias buenas. Render reintentará.
      console.error(`No se pudo recuperar la copia de GitHub: ${err.message}`);
      process.exit(1);
    }
  } else if (process.env.RENDER && !process.env.RENDER_DISK) {
    console.warn('AVISO: sin COPIA_GITHUB_TOKEN/COPIA_GITHUB_REPO los datos se perderán al reiniciar el servidor gratuito.');
  }
  iniciarDb(archivoDb);
  prepararSecretos();
  configurarPush();
  if (!hayPassword()) console.log('Primer arranque: abre la app en el navegador para crear tu contraseña.');
  const app = crearApp();
  app.listen(config.port, () => {
    console.log(`Automatizador en marcha: http://localhost:${config.port}`);
  });
  arrancarPlanificador();
  arrancarCopias();
  mantenerDespierto();
}

/**
 * Render Free duerme el servidor tras 15 min sin visitas, y dormido no envía avisos ni prepara
 * la cola. Con MANTENER_DESPIERTO=1 se visita a sí mismo cada 10 min (las 750 h gratis al mes
 * alcanzan para un servicio encendido todo el mes).
 */
function mantenerDespierto() {
  const url = process.env.RENDER_EXTERNAL_URL || config.publicUrl;
  if (!['1', 'true', 'si', 'sí'].includes((process.env.MANTENER_DESPIERTO || '').toLowerCase()) || !url) return;
  setInterval(() => { fetch(`${url.replace(/\/$/, '')}/health`).catch(() => {}); }, 10 * 60_000).unref?.();
  console.log('Manteniendo el servidor despierto (visita cada 10 min).');
}
