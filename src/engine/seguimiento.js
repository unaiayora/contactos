// Motor de la lista "Seguimiento":
//  1) Al añadir un contacto, el 1er mensaje sale enseguida (automático por API, o listo para un toque).
//  2) Si no responde, siguen saliendo mensajes en piloto automático (uno por paso, cada X días).
//  3) Si termina la secuencia sin respuesta -> pasa a "Posible cliente".
//  4) Si responde -> se para el piloto automático, se avisa al móvil, se espera a que termine
//     la conversación y entonces se le pregunta qué hacer (decisión).
import { getDb, tx } from '../db.js';
import { getAjustes } from '../ajustes.js';
import { DIA, HORA, fechaLocal } from '../time.js';
import { plantillasDe, renderizar, primerNombre } from '../plantillas.js';
import { obtenerContacto, registrarMensaje, cancelarTareasPendientes, ErrorUsuario, LISTAS } from '../contactos.js';
import { cloudConfigurado } from '../whatsapp/cloud.js';
import { avisar } from '../push.js';

const nombreCorto = (c) => c.nombre || `+${c.telefono}`;

/** Canal con el que se mandará una tarea: 'api' (automático) o 'enlace' (un toque del comercial). */
export function canalPara(tipo, plantilla, contacto) {
  const aj = getAjustes();
  const auto = tipo === 'seguimiento' ? aj.envio_auto_seguimiento : aj.envio_auto_reactivacion;
  // Las plantillas de Meta llevan {{1}} = nombre: sin nombre no se puede enviar por API.
  if (auto && cloudConfigurado() && plantilla?.api_nombre && primerNombre(contacto.nombre)) return 'api';
  return 'enlace';
}

export function crearTarea({ contacto, tipo, paso = 0, plantilla, now }) {
  const aj = getAjustes();
  const texto = renderizar(plantilla.texto, contacto, aj);
  const canal = canalPara(tipo, plantilla, contacto);
  const r = getDb()
    .prepare(
      `INSERT INTO tareas (contacto_id, tipo, paso, fecha, canal, plantilla_id, texto, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(contacto.id, tipo, paso, fechaLocal(now), canal, plantilla.id, texto, now);
  return getDb().prepare('SELECT * FROM tareas WHERE id = ?').get(r.lastInsertRowid);
}

/** Mete un contacto en Seguimiento y arranca la secuencia (el 1er mensaje se prepara al momento). */
export function iniciarSeguimiento(contactoId, now = Date.now()) {
  return tx(() => {
    cancelarTareasPendientes(contactoId);
    getDb()
      .prepare(
        `UPDATE contactos SET lista = 'seguimiento', seg_estado = 'activa', seg_paso = 0,
           seg_inicio = ?, seg_proximo = ?, decision_motivo = NULL, decision_desde = NULL
         WHERE id = ?`,
      )
      .run(now, now, contactoId);
    procesarSeguimientos(now, contactoId);
    return obtenerContacto(contactoId);
  });
}

function moverAPosible(c) {
  getDb()
    .prepare(
      `UPDATE contactos SET lista = 'posible', seg_estado = NULL, seg_proximo = NULL,
         decision_motivo = NULL, decision_desde = NULL
       WHERE id = ?`,
    )
    .run(c.id);
}

/**
 * Revisa los contactos en piloto automático cuyo siguiente paso ya toca y crea la tarea
 * (que la API enviará sola, o que aparecerá en "Hoy" para enviarla con un toque).
 * Devuelve cuántos contactos se han movido a "Posible cliente" por terminar la secuencia.
 */
export function procesarSeguimientos(now = Date.now(), soloContactoId = null) {
  const db = getDb();
  const pasos = plantillasDe('seguimiento');
  const filas = soloContactoId
    ? db
        .prepare("SELECT * FROM contactos WHERE id = ? AND lista = 'seguimiento' AND seg_estado = 'activa' AND seg_proximo <= ?")
        .all(soloContactoId, now)
    : db.prepare("SELECT * FROM contactos WHERE lista = 'seguimiento' AND seg_estado = 'activa' AND seg_proximo <= ?").all(now);
  let finalizados = 0;
  for (const c of filas) {
    if (c.seg_paso >= pasos.length) {
      moverAPosible(c);
      finalizados++;
      continue;
    }
    const pendiente = db
      .prepare("SELECT 1 FROM tareas WHERE contacto_id = ? AND tipo = 'seguimiento' AND estado = 'pendiente'")
      .get(c.id);
    if (pendiente) continue;
    crearTarea({ contacto: c, tipo: 'seguimiento', paso: c.seg_paso + 1, plantilla: pasos[c.seg_paso], now });
  }
  return finalizados;
}

/** Marca una tarea como enviada y hace avanzar la secuencia / el contador. */
export function marcarEnviada(tareaId, { canal, wamid = null, now = Date.now() } = {}) {
  return tx(() => {
    const db = getDb();
    const t = db.prepare('SELECT * FROM tareas WHERE id = ?').get(Number(tareaId));
    if (!t) throw new ErrorUsuario('Tarea no encontrada', 404);
    if (t.estado !== 'pendiente') return t;
    const canalFinal = canal || t.canal;
    db.prepare("UPDATE tareas SET estado = 'enviado', canal = ?, hecho_en = ?, error = NULL WHERE id = ?").run(
      canalFinal,
      now,
      t.id,
    );
    registrarMensaje({
      contactoId: t.contacto_id,
      direccion: 'saliente',
      canal: canalFinal,
      texto: t.texto,
      wamid,
      estado: wamid ? 'sent' : null,
      ts: now,
    });
    if (t.tipo === 'seguimiento') avanzarSecuencia(t.contacto_id, t.paso, now);
    return db.prepare('SELECT * FROM tareas WHERE id = ?').get(t.id);
  });
}

function avanzarSecuencia(contactoId, pasoHecho, now) {
  const c = obtenerContacto(contactoId);
  if (!c || c.lista !== 'seguimiento' || c.seg_estado !== 'activa') return;
  const aj = getAjustes();
  const total = plantillasDe('seguimiento').length;
  const espera = pasoHecho >= total ? aj.espera_final_dias : aj.dias_entre_seguimientos;
  getDb()
    .prepare('UPDATE contactos SET seg_paso = MAX(seg_paso, ?), seg_proximo = ? WHERE id = ?')
    .run(pasoHecho, now + espera * DIA, contactoId);
}

/** Saltar una tarea. En Seguimiento cuenta como "paso hecho sin enviar" para no bloquear la secuencia. */
/**
 * Saltar una tarea. En reactivación, motivo 'reciente' = "hablamos hace poco": se apunta como
 * contactado hoy (sin contar para el objetivo), así no vuelve a salir hasta dentro de 3 meses.
 * Sin motivo, el contacto sigue en la base y puede volver a salir otro día.
 */
export function saltarTarea(tareaId, now = Date.now(), { motivo } = {}) {
  return tx(() => {
    const db = getDb();
    const t = db.prepare('SELECT * FROM tareas WHERE id = ?').get(Number(tareaId));
    if (!t) throw new ErrorUsuario('Tarea no encontrada', 404);
    if (t.estado !== 'pendiente') return t;
    db.prepare("UPDATE tareas SET estado = 'saltado', hecho_en = ? WHERE id = ?").run(now, t.id);
    if (t.tipo === 'seguimiento') avanzarSecuencia(t.contacto_id, t.paso, now);
    if (t.tipo === 'reactivacion' && motivo === 'reciente') {
      db.prepare('UPDATE contactos SET ultimo_contacto = MAX(COALESCE(ultimo_contacto, 0), ?) WHERE id = ?').run(now, t.contacto_id);
    }
    return db.prepare('SELECT * FROM tareas WHERE id = ?').get(t.id);
  });
}

/** Deshacer un "enviado" hecho por error (solo envíos por enlace del mismo día). */
export function deshacerTarea(tareaId) {
  return tx(() => {
    const db = getDb();
    const t = db.prepare('SELECT * FROM tareas WHERE id = ?').get(Number(tareaId));
    if (!t) throw new ErrorUsuario('Tarea no encontrada', 404);
    if (!['enviado', 'saltado'].includes(t.estado) || t.canal === 'api') {
      throw new ErrorUsuario('Esta tarea no se puede deshacer');
    }
    if (t.estado === 'enviado') {
      db.prepare(
        "DELETE FROM mensajes WHERE contacto_id = ? AND direccion = 'saliente' AND canal = 'enlace' AND creado_en = ? AND wamid IS NULL",
      ).run(t.contacto_id, t.hecho_en);
      recalcularFechas(t.contacto_id);
    }
    db.prepare("UPDATE tareas SET estado = 'pendiente', hecho_en = NULL WHERE id = ?").run(t.id);
    if (t.tipo === 'seguimiento') {
      db.prepare(
        "UPDATE contactos SET seg_paso = ?, seg_proximo = ? WHERE id = ? AND lista = 'seguimiento' AND seg_estado = 'activa'",
      ).run(t.paso - 1, t.creado_en, t.contacto_id);
    }
    return db.prepare('SELECT * FROM tareas WHERE id = ?').get(t.id);
  });
}

function recalcularFechas(contactoId) {
  getDb()
    .prepare(
      `UPDATE contactos SET
        ultimo_contacto = (SELECT MAX(creado_en) FROM mensajes WHERE contacto_id = contactos.id),
        ultimo_entrante = (SELECT MAX(creado_en) FROM mensajes WHERE contacto_id = contactos.id AND direccion = 'entrante'),
        ultimo_saliente = (SELECT MAX(creado_en) FROM mensajes WHERE contacto_id = contactos.id AND direccion = 'saliente')
       WHERE id = ?`,
    )
    .run(contactoId);
}

/**
 * El contacto ha respondido.
 * - origen 'webhook': llegó por la API -> se espera a que termine la conversación antes de pedir decisión.
 * - origen 'manual': lo marcó el comercial -> la decisión queda pendiente al momento.
 */
export function registrarRespuesta(contactoId, { now = Date.now(), origen = 'manual', texto = null, wamid = null, ts = now } = {}) {
  return tx(() => {
    const db = getDb();
    const c = obtenerContacto(contactoId);
    if (!c) throw new ErrorUsuario('Contacto no encontrado', 404);
    if (texto !== null || origen === 'manual') {
      registrarMensaje({
        contactoId,
        direccion: 'entrante',
        canal: origen === 'manual' ? 'manual' : 'api',
        texto: texto ?? '(Respondió — marcado a mano)',
        wamid,
        ts,
      });
    }
    // Si respondió antes de que le escribiéramos hoy, ya no hace falta reactivarlo.
    cancelarTareasPendientes(contactoId, 'reactivacion');

    const fresco = obtenerContacto(contactoId);
    if (fresco.lista === 'seguimiento' && fresco.seg_estado === 'activa') {
      cancelarTareasPendientes(contactoId, 'seguimiento');
      if (origen === 'manual') {
        db.prepare(
          "UPDATE contactos SET seg_estado = 'decidir', seg_proximo = NULL, decision_motivo = 'fin_conversacion', decision_desde = ? WHERE id = ?",
        ).run(now, contactoId);
      } else {
        db.prepare("UPDATE contactos SET seg_estado = 'respondido', seg_proximo = NULL WHERE id = ?").run(contactoId);
        avisar({
          titulo: `💬 ${nombreCorto(c)} ha respondido`,
          cuerpo: texto ? String(texto).slice(0, 140) : 'Responde cuando puedas. El piloto automático se ha parado.',
          url: `/#/contacto/${c.id}`,
          tag: `resp-${c.id}`,
        });
      }
    }
    return obtenerContacto(contactoId);
  });
}

/** Conversaciones de Seguimiento que llevan X horas en silencio -> pedir decisión. */
export function procesarFinConversacion(now = Date.now()) {
  const aj = getAjustes();
  const limite = now - aj.horas_fin_conversacion * HORA;
  const filas = getDb()
    .prepare(
      `SELECT * FROM contactos WHERE seg_estado = 'respondido'
         AND MAX(COALESCE(ultimo_entrante, 0), COALESCE(ultimo_saliente, 0)) <= ?`,
    )
    .all(limite);
  for (const c of filas) {
    getDb()
      .prepare("UPDATE contactos SET seg_estado = 'decidir', decision_motivo = 'fin_conversacion', decision_desde = ? WHERE id = ?")
      .run(now, c.id);
    avisar({
      titulo: `🤔 ¿Qué hacemos con ${nombreCorto(c)}?`,
      cuerpo: 'La conversación ha terminado. Decide si sigue en seguimiento, pasa a posible cliente o es cliente.',
      url: `/#/contacto/${c.id}`,
      tag: `decidir-${c.id}`,
    });
  }
  return filas.length;
}

export const DECISIONES = {
  seguimiento: 'Empezar seguimiento automático',
  reanudar: 'Reanudar piloto automático',
  manual: 'Seguir en seguimiento (lo llevo yo)',
  posible: 'Pasar a posible cliente',
  cliente: 'Es cliente',
  baja: 'No volver a escribir (baja)',
};

/** El comercial decide qué hacer con un contacto. */
export function decidir(contactoId, accion, now = Date.now()) {
  const c = obtenerContacto(contactoId);
  if (!c) throw new ErrorUsuario('Contacto no encontrado', 404);
  if (!DECISIONES[accion]) throw new ErrorUsuario('Decisión no válida');
  if (accion === 'seguimiento') return iniciarSeguimiento(contactoId, now);
  return tx(() => {
    const db = getDb();
    if (accion === 'reanudar') {
      const aj = getAjustes();
      db.prepare(
        `UPDATE contactos SET lista = 'seguimiento', seg_estado = 'activa', seg_proximo = ?,
           decision_motivo = NULL, decision_desde = NULL WHERE id = ?`,
      ).run(now + aj.dias_entre_seguimientos * DIA, contactoId);
    } else if (accion === 'manual') {
      cancelarTareasPendientes(contactoId, 'seguimiento');
      db.prepare(
        `UPDATE contactos SET lista = 'seguimiento', seg_estado = 'manual', seg_proximo = NULL,
           decision_motivo = NULL, decision_desde = NULL WHERE id = ?`,
      ).run(contactoId);
    } else {
      cambiarLista(contactoId, accion);
    }
    return obtenerContacto(contactoId);
  });
}

/** Cambia de lista limpiando el estado de seguimiento cuando toca. */
export function cambiarLista(contactoId, lista, now = Date.now()) {
  if (!LISTAS.includes(lista)) throw new ErrorUsuario('Lista no válida');
  if (lista === 'seguimiento') return iniciarSeguimiento(contactoId, now);
  return tx(() => {
    if (lista === 'baja') cancelarTareasPendientes(contactoId);
    else cancelarTareasPendientes(contactoId, 'seguimiento');
    getDb()
      .prepare(
        `UPDATE contactos SET lista = ?, seg_estado = NULL, seg_proximo = NULL,
           decision_motivo = NULL, decision_desde = NULL WHERE id = ?`,
      )
      .run(lista, contactoId);
    return obtenerContacto(contactoId);
  });
}

/** El comercial ha hablado con él por su cuenta (llamada, en persona…): reinicia el reloj de 3 meses. */
export function marcarHablado(contactoId, now = Date.now()) {
  return tx(() => {
    registrarMensaje({ contactoId, direccion: 'saliente', canal: 'manual', texto: '(Contacto registrado a mano)', ts: now });
    // Si le tocaba reactivación hoy, cuenta como hecha para el objetivo del día.
    getDb()
      .prepare(
        "UPDATE tareas SET estado = 'enviado', canal = 'manual', hecho_en = ? WHERE contacto_id = ? AND tipo = 'reactivacion' AND estado = 'pendiente'",
      )
      .run(now, contactoId);
    return obtenerContacto(contactoId);
  });
}
