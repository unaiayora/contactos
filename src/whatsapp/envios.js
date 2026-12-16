// Trabajador de envíos automáticos por la API oficial.
// Protecciones anti-bloqueo: solo en horario/días laborables, pausa aleatoria entre envíos,
// tope de contactos distintos en 24 h y pausa automática si fallan varios seguidos.
import { getDb, getSistema, setSistema } from '../db.js';
import { getAjustes } from '../ajustes.js';
import { DIA, HORA, enVentana } from '../time.js';
import { primerNombre } from '../plantillas.js';
import { marcarEnviada } from '../engine/seguimiento.js';
import { cloudConfigurado, enviarPlantilla } from './cloud.js';
import { avisar } from '../push.js';

const enCurso = new WeakSet(); // por base de datos

export function enviosApiUltimas24h(now = Date.now()) {
  return getDb()
    .prepare("SELECT COUNT(DISTINCT contacto_id) AS n FROM tareas WHERE canal = 'api' AND estado = 'enviado' AND hecho_en > ?")
    .get(now - DIA).n;
}

export function estadoApi(now = Date.now()) {
  const pausaHasta = getSistema('api_pausada_hasta', 0);
  return {
    configurada: cloudConfigurado(),
    enviados24h: enviosApiUltimas24h(now),
    pausadaHasta: pausaHasta > now ? pausaHasta : null,
    ultimoError: getSistema('api_ultimo_error', null),
    enCola: getDb().prepare("SELECT COUNT(*) AS n FROM tareas WHERE canal = 'api' AND estado = 'pendiente'").get().n,
  };
}

/** Pasa una tarea de API a envío manual (por enlace) si no se puede enviar automáticamente. */
function pasarAEnlace(tareaId, motivo) {
  getDb().prepare("UPDATE tareas SET canal = 'enlace', error = ? WHERE id = ?").run(String(motivo).slice(0, 300), tareaId);
}

/** Envía como mucho UN mensaje por llamada, respetando pausas y límites. */
export async function procesarEnviosApi(now = Date.now()) {
  const db = getDb();
  if (enCurso.has(db)) return null;
  const aj = getAjustes();
  const pendientesApi = db.prepare("SELECT COUNT(*) AS n FROM tareas WHERE canal = 'api' AND estado = 'pendiente'").get().n;
  if (!pendientesApi) return null;
  if (!cloudConfigurado()) {
    db.prepare("UPDATE tareas SET canal = 'enlace' WHERE canal = 'api' AND estado = 'pendiente'").run();
    return null;
  }
  if (!enVentana(now, aj)) return null;
  if (getSistema('api_pausada_hasta', 0) > now) return null;
  if (getSistema('api_proximo_envio', 0) > now) return null;
  if (enviosApiUltimas24h(now) >= aj.limite_api_24h) return null;

  const t = db
    .prepare(
      `SELECT t.*, c.nombre, c.telefono, c.lista, p.api_nombre, p.api_idioma
       FROM tareas t JOIN contactos c ON c.id = t.contacto_id
       LEFT JOIN plantillas p ON p.id = t.plantilla_id
       WHERE t.canal = 'api' AND t.estado = 'pendiente'
       ORDER BY (t.tipo = 'seguimiento') DESC, t.creado_en ASC, t.id ASC LIMIT 1`,
    )
    .get();
  if (!t) return null;
  if (t.lista === 'baja') {
    db.prepare("UPDATE tareas SET estado = 'cancelado' WHERE id = ?").run(t.id);
    return null;
  }
  if (!t.api_nombre || !primerNombre(t.nombre)) {
    pasarAEnlace(t.id, 'Sin plantilla de Meta o sin nombre: envíalo con un toque');
    return null;
  }

  enCurso.add(db);
  try {
    db.prepare('UPDATE tareas SET intentos = intentos + 1 WHERE id = ?').run(t.id);
    const wamid = await enviarPlantilla({
      telefono: t.telefono,
      plantilla: t.api_nombre,
      idioma: t.api_idioma || 'es',
      parametros: [primerNombre(t.nombre)],
    });
    marcarEnviada(t.id, { canal: 'api', wamid, now });
    setSistema('api_fallos_seguidos', 0);
    const pausa = (aj.pausa_min_seg + Math.random() * (aj.pausa_max_seg - aj.pausa_min_seg)) * 1000;
    setSistema('api_proximo_envio', now + pausa);
    return { ok: true, tareaId: t.id, wamid };
  } catch (e) {
    const fallos = getSistema('api_fallos_seguidos', 0) + 1;
    setSistema('api_fallos_seguidos', fallos);
    setSistema('api_ultimo_error', { mensaje: e.message, codigo: e.codigo ?? null, en: now });
    db.prepare('UPDATE tareas SET error = ? WHERE id = ?').run(e.message.slice(0, 300), t.id);
    const intentos = t.intentos + 1;
    if (intentos >= 2) pasarAEnlace(t.id, `La API falló: ${e.message}`);
    setSistema('api_proximo_envio', now + 2 * 60_000);
    if (fallos >= 3) {
      setSistema('api_pausada_hasta', now + HORA);
      setSistema('api_fallos_seguidos', 0);
      avisar({
        titulo: '⚠️ Envíos automáticos en pausa',
        cuerpo: `La API de WhatsApp ha fallado 3 veces seguidas (${e.message}). Se reintenta en 1 hora.`,
        url: '/#/ajustes',
        tag: 'api-pausa',
      });
    }
    return { ok: false, tareaId: t.id, error: e.message };
  } finally {
    enCurso.delete(db);
  }
}
