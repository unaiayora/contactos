import express from 'express';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { getAjustes, guardarAjustes } from '../ajustes.js';
import { formatearTelefono } from '../phone.js';
import { todasLasPlantillas, guardarPlantillas, plantillasDe } from '../plantillas.js';
import {
  crearContacto, obtenerContacto, buscarContactos, ErrorUsuario, LISTAS,
} from '../contactos.js';
import { normalizarTelefono } from '../phone.js';
import {
  iniciarSeguimiento, marcarEnviada, saltarTarea, deshacerTarea, registrarRespuesta,
  decidir, cambiarLista, marcarHablado, DECISIONES,
} from '../engine/seguimiento.js';
import { progresoHoy, rellenarCola, contarElegibles } from '../engine/cola.js';
import { tick } from '../engine/planificador.js';
import { estadoApi } from '../whatsapp/envios.js';
import { cloudConfigurado, webhooksConfigurados, enlaceWhatsApp, pedirSincronizacion } from '../whatsapp/cloud.js';
import { calcularPanel, registrarActividad, ultimasActividades } from '../stats.js';
import { importar, exportarCsv } from '../importar.js';
import { guardarSuscripcion, borrarSuscripcion, notificar, pushConfigurado, numSuscripciones } from '../push.js';
import { fechaLocal } from '../time.js';

import { estadoCopia, copiaConfigurada, hacerCopia } from '../copia.js';
import { exportarDatos, restaurarDatos } from '../copias-datos.js';
import { leerDias, guardarDia, importarLey } from '../ley.js';
import { listarAnalisis, obtenerAnalisis, guardarAnalisis, borrarAnalisis } from '../analisis.js';
export const api = express.Router();

const db = () => getDb();

function contactoPublico(c) {
  if (!c) return null;
  return { ...c, telefono_fmt: formatearTelefono(c.telefono) };
}

function tareaPublica(t, c) {
  return {
    id: t.id,
    tipo: t.tipo,
    paso: t.paso,
    estado: t.estado,
    canal: t.canal,
    texto: t.texto,
    error: t.error,
    hecho_en: t.hecho_en,
    creado_en: t.creado_en,
    enlace: enlaceWhatsApp(c.telefono, t.texto),
    contacto: {
      id: c.id,
      nombre: c.nombre,
      telefono: c.telefono,
      telefono_fmt: formatearTelefono(c.telefono),
      ultimo_contacto: c.ultimo_contacto,
      lista: c.lista,
    },
  };
}

function tareasCon(sqlWhere, ...params) {
  return db()
    .prepare(
      `SELECT t.*, c.id AS c_id, c.nombre AS c_nombre, c.telefono AS c_telefono, c.ultimo_contacto AS c_ultimo, c.lista AS c_lista
       FROM tareas t JOIN contactos c ON c.id = t.contacto_id WHERE ${sqlWhere}`,
    )
    .all(...params)
    .map((t) =>
      tareaPublica(t, { id: t.c_id, nombre: t.c_nombre, telefono: t.c_telefono, ultimo_contacto: t.c_ultimo, lista: t.c_lista }),
    );
}

// ───────────────────────────── HOY ─────────────────────────────
api.get('/hoy', (req, res) => {
  const now = Date.now();
  const hoy = fechaLocal(now);
  const totalPasos = plantillasDe('seguimiento').length;
  const decisiones = db()
    .prepare(
      `SELECT c.*, (SELECT texto FROM mensajes m WHERE m.contacto_id = c.id AND m.direccion = 'entrante'
                     ORDER BY creado_en DESC LIMIT 1) AS ultimo_texto
       FROM contactos c WHERE decision_motivo IS NOT NULL ORDER BY decision_desde ASC LIMIT 100`,
    )
    .all()
    .map(contactoPublico);
  const enConversacion = db()
    .prepare("SELECT * FROM contactos WHERE seg_estado = 'respondido' ORDER BY ultimo_entrante DESC LIMIT 100")
    .all()
    .map(contactoPublico);
  res.json({
    progreso: progresoHoy(now),
    decisiones,
    enConversacion,
    seguimiento: tareasCon("t.tipo = 'seguimiento' AND t.estado = 'pendiente' AND t.canal = 'enlace' ORDER BY t.creado_en"),
    reactivacion: tareasCon("t.tipo = 'reactivacion' AND t.estado = 'pendiente' AND t.canal = 'enlace' AND t.fecha = ? ORDER BY t.id", hoy),
    automaticos: tareasCon("t.estado = 'pendiente' AND t.canal = 'api' ORDER BY t.creado_en LIMIT 50"),
    hechos: tareasCon("t.estado IN ('enviado','saltado') AND t.hecho_en >= ? ORDER BY t.hecho_en DESC LIMIT 15", now - 12 * 3600_000),
    totalPasos,
    elegibles: contarElegibles(now),
    totalContactos: db().prepare('SELECT COUNT(*) AS n FROM contactos').get().n,
    seguimientoActivos: db().prepare("SELECT COUNT(*) AS n FROM contactos WHERE seg_estado = 'activa'").get().n,
    modo: cloudConfigurado() ? 'api' : 'semi',
  });
});

api.post('/hoy/mas', (req, res) => {
  const n = Math.min(Math.max(Number(req.body?.cantidad) || 10, 1), 100);
  const hoy = fechaLocal(Date.now());
  const ya = db()
    .prepare("SELECT COUNT(*) AS n FROM tareas WHERE tipo = 'reactivacion' AND fecha = ? AND estado NOT IN ('caducado','cancelado')")
    .get(hoy).n;
  res.json({ añadidos: rellenarCola(ya + n) });
});

api.post('/tareas/:id/enviado', (req, res) => {
  const t = marcarEnviada(req.params.id, { canal: 'enlace' });
  res.json({ ok: true, tarea: t });
});
api.post('/tareas/:id/saltar', (req, res) => res.json({ ok: true, tarea: saltarTarea(req.params.id, Date.now(), { motivo: req.body?.motivo }) }));
api.post('/tareas/:id/deshacer', (req, res) => res.json({ ok: true, tarea: deshacerTarea(req.params.id) }));
api.post('/tareas/:id/texto', (req, res) => {
  const texto = String(req.body?.texto || '').trim().slice(0, 4096);
  if (!texto) throw new ErrorUsuario('El mensaje no puede estar vacío');
  const r = db().prepare("UPDATE tareas SET texto = ? WHERE id = ? AND estado = 'pendiente'").run(texto, Number(req.params.id));
  if (!r.changes) throw new ErrorUsuario('La tarea ya no está pendiente');
  res.json({ ok: true });
});

// ─────────────────────────── CONTACTOS ───────────────────────────
api.get('/contactos', (req, res) => {
  const r = buscarContactos({ q: req.query.q, lista: req.query.lista, desde: req.query.desde, limite: req.query.limite });
  res.json({ total: r.total, contactos: r.contactos.map(contactoPublico) });
});

api.post('/contactos', (req, res) => {
  const b = req.body || {};
  const lista = LISTAS.includes(b.lista) ? b.lista : 'posible';
  let c = crearContacto({ nombre: b.nombre, telefono: b.telefono, notas: b.notas, lista: lista === 'seguimiento' ? 'posible' : lista });
  let tarea = null;
  if (lista === 'seguimiento') {
    c = iniciarSeguimiento(c.id);
    const t = db().prepare("SELECT * FROM tareas WHERE contacto_id = ? AND estado = 'pendiente' AND tipo = 'seguimiento'").get(c.id);
    if (t) tarea = tareaPublica(t, c);
  }
  res.status(201).json({ contacto: contactoPublico(c), tarea });
});

api.get('/contactos/:id', (req, res) => {
  const c = obtenerContacto(req.params.id);
  if (!c) throw new ErrorUsuario('Contacto no encontrado', 404);
  const mensajes = db()
    .prepare('SELECT * FROM mensajes WHERE contacto_id = ? ORDER BY creado_en DESC LIMIT 100')
    .all(c.id)
    .reverse();
  const tareas = tareasCon('t.contacto_id = ? ORDER BY t.creado_en DESC LIMIT 30', c.id);
  const actividades = db().prepare('SELECT * FROM actividades WHERE contacto_id = ? ORDER BY fecha DESC, id DESC').all(c.id);
  res.json({
    contacto: contactoPublico(c),
    mensajes,
    tareas,
    actividades,
    totalPasos: plantillasDe('seguimiento').length,
    enlace: enlaceWhatsApp(c.telefono, ''),
    decisiones: DECISIONES,
  });
});

api.patch('/contactos/:id', (req, res) => {
  const c = obtenerContacto(req.params.id);
  if (!c) throw new ErrorUsuario('Contacto no encontrado', 404);
  const b = req.body || {};
  const nombre = b.nombre !== undefined ? String(b.nombre).trim().slice(0, 120) : c.nombre;
  const notas = b.notas !== undefined ? String(b.notas).slice(0, 4000) : c.notas;
  let telefono = c.telefono;
  if (b.telefono !== undefined) {
    telefono = normalizarTelefono(b.telefono);
    if (!telefono) throw new ErrorUsuario('Teléfono no válido');
    const otro = db().prepare('SELECT id FROM contactos WHERE telefono = ? AND id != ?').get(telefono, c.id);
    if (otro) throw new ErrorUsuario('Ya existe otro contacto con ese teléfono', 409);
  }
  db().prepare('UPDATE contactos SET nombre = ?, notas = ?, telefono = ? WHERE id = ?').run(nombre, notas, telefono, c.id);
  res.json({ contacto: contactoPublico(obtenerContacto(c.id)) });
});

api.delete('/contactos/:id', (req, res) => {
  db().prepare('DELETE FROM contactos WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

api.post('/contactos/:id/lista', (req, res) => {
  const c = cambiarLista(Number(req.params.id), req.body?.lista);
  res.json({ contacto: contactoPublico(c) });
});
api.post('/contactos/:id/decidir', (req, res) => {
  const c = decidir(Number(req.params.id), req.body?.accion);
  res.json({ contacto: contactoPublico(c) });
});
api.post('/contactos/:id/respondio', (req, res) => {
  const c = registrarRespuesta(Number(req.params.id), { origen: 'manual' });
  res.json({ contacto: contactoPublico(c) });
});
api.post('/contactos/:id/hablado', (req, res) => {
  const c = marcarHablado(Number(req.params.id));
  res.json({ contacto: contactoPublico(c) });
});

// ───────────────────── IMPORTAR / EXPORTAR ─────────────────────
api.post('/importar', (req, res) => {
  const b = req.body || {};
  if (!b.contenido) throw new ErrorUsuario('El archivo está vacío');
  res.json(importar({ formato: b.formato === 'vcf' ? 'vcf' : 'csv', contenido: String(b.contenido), lista: b.lista }));
});

api.get('/exportar/contactos.csv', (req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="contactos-${fechaLocal(Date.now())}.csv"`);
  res.send(exportarCsv());
});

api.get('/exportar/copia.json', (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="copia-contactos-${fechaLocal(Date.now())}.json"`);
  res.json(exportarDatos());
});

api.post('/recuperar', (req, res) => {
  try {
    res.json({ ok: true, contactos: restaurarDatos(req.body) });
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
});

// ─────────────────────────── AJUSTES ───────────────────────────
function urlPublica(req) {
  return (config.publicUrl || process.env.RENDER_EXTERNAL_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

function estadoConexiones(req) {
  const base = urlPublica(req);
  return {
    api: estadoApi(),
    apiConfigurada: cloudConfigurado(),
    webhooksConfigurados: webhooksConfigurados(),
    webhookUrl: base ? `${base}/webhook` : null,
    push: pushConfigurado(),
    dispositivos: numSuscripciones(),
    copia: estadoCopia(),
  };
}

api.post('/sistema/copia', async (req, res) => {
  if (!copiaConfigurada()) throw new ErrorUsuario('La copia en GitHub no está configurada');
  const ok = await hacerCopia({ forzar: true });
  res.json({ ok, copia: estadoCopia() });
});

api.get('/ajustes', (req, res) => {
  res.json({ ajustes: getAjustes(), plantillas: todasLasPlantillas(), estado: estadoConexiones(req), passwordEditable: !config.appPassword });
});
api.put('/ajustes', (req, res) => {
  try {
    res.json({ ajustes: guardarAjustes(req.body || {}) });
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
});
api.put('/plantillas/:tipo', (req, res) => {
  try {
    res.json({ plantillas: guardarPlantillas(req.params.tipo, req.body?.plantillas) });
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
});

api.post('/whatsapp/sincronizar', async (req, res) => {
  const tipo = req.body?.tipo === 'history' ? 'history' : 'smb_app_state_sync';
  try {
    res.json({ ok: true, respuesta: await pedirSincronizacion(tipo) });
  } catch (e) {
    throw new ErrorUsuario(`WhatsApp respondió: ${e.message}`);
  }
});

api.post('/sistema/revisar', async (req, res) => {
  await tick();
  res.json({ ok: true });
});

// ─────────────────────────── PANEL ───────────────────────────
api.get('/panel', (req, res) => res.json(calcularPanel()));
api.get('/actividades', (req, res) => res.json({ actividades: ultimasActividades(req.query.limite) }));
api.post('/actividades', (req, res) => {
  try {
    res.status(201).json({ actividad: registrarActividad(req.body || {}) });
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
});
api.delete('/actividades/:id', (req, res) => {
  db().prepare('DELETE FROM actividades WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ───────────────────── MI LEY DE VENTAS ─────────────────────
api.get('/ley/dias', (req, res) => res.json({ dias: leerDias() }));
api.put('/ley/dias/:fecha', (req, res) => {
  try {
    res.json({ ok: true, dia: guardarDia(req.params.fecha, req.body || {}) });
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
});
api.post('/ley/importar', (req, res) => {
  try {
    res.json({ ok: true, dias: importarLey(req.body) });
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
});

// ─────────────────────── FACTURAS ───────────────────────
api.get('/analisis', (req, res) => res.json({ analisis: listarAnalisis({ contacto: req.query.contacto }) }));
api.get('/analisis/:id', (req, res) => {
  const a = obtenerAnalisis(req.params.id);
  if (!a) throw new ErrorUsuario('Ese análisis ya no existe', 404);
  res.json({ analisis: a });
});
api.post('/analisis', (req, res) => {
  try { res.status(201).json({ analisis: guardarAnalisis(req.body) }); } catch (e) { throw new ErrorUsuario(e.message); }
});
api.put('/analisis/:id', (req, res) => {
  try { res.json({ analisis: guardarAnalisis(req.body, req.params.id) }); } catch (e) { throw new ErrorUsuario(e.message); }
});
api.delete('/analisis/:id', (req, res) => {
  borrarAnalisis(req.params.id);
  res.json({ ok: true });
});

// ─────────────────────────── PUSH ───────────────────────────
api.get('/push/clave', (req, res) => res.json({ clave: pushConfigurado() ? config.vapid.publicKey : null }));
api.post('/push/suscribir', (req, res) => {
  try {
    guardarSuscripcion(req.body);
  } catch (e) {
    throw new ErrorUsuario(e.message);
  }
  res.json({ ok: true });
});
api.post('/push/desuscribir', (req, res) => {
  borrarSuscripcion(req.body?.endpoint);
  res.json({ ok: true });
});
api.post('/push/prueba', async (req, res) => {
  if (!pushConfigurado()) throw new ErrorUsuario('Faltan las claves VAPID en el servidor');
  await notificar({ titulo: '✅ Notificaciones activadas', cuerpo: 'Así te avisaré cuando alguien responda.', url: '/#/hoy' });
  res.json({ ok: true });
});
