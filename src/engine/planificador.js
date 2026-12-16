// Bucle que mueve todo: cada 30 s revisa colas, secuencias, conversaciones terminadas y envíos.
import { getDb, getSistema, setSistema } from '../db.js';
import { getAjustes } from '../ajustes.js';
import { fechaLocal, partes, enVentana, esLaborable } from '../time.js';
import { asegurarColaDelDia, progresoHoy } from './cola.js';
import { procesarSeguimientos, procesarFinConversacion } from './seguimiento.js';
import { procesarEnviosApi } from '../whatsapp/envios.js';
import { avisar } from '../push.js';

function avisosDelDia(now) {
  const aj = getAjustes();
  const hoy = fechaLocal(now);
  if (!esLaborable(hoy, aj)) return;
  const db = getDb();
  const p = partes(now);

  if (aj.aviso_resumen_manana && enVentana(now, aj) && getSistema('aviso_manana') !== hoy) {
    setSistema('aviso_manana', hoy);
    const prog = progresoHoy(now);
    const seg = db.prepare("SELECT COUNT(*) AS n FROM tareas WHERE tipo = 'seguimiento' AND estado = 'pendiente' AND canal = 'enlace'").get().n;
    const dec = db.prepare('SELECT COUNT(*) AS n FROM contactos WHERE decision_motivo IS NOT NULL').get().n;
    const partesTxt = [`${prog.pendientes} reactivaciones`];
    if (seg) partesTxt.push(`${seg} seguimientos`);
    if (dec) partesTxt.push(`${dec} decisiones pendientes`);
    avisar({ titulo: '☀️ Tu lista de hoy está lista', cuerpo: `Hoy tienes ${partesTxt.join(', ')}.`, url: '/#/hoy', tag: 'resumen' });
  }

  if (aj.aviso_recordatorio_tarde && p.h >= aj.hora_recordatorio && getSistema('aviso_tarde') !== hoy) {
    setSistema('aviso_tarde', hoy);
    const prog = progresoHoy(now);
    if (prog.faltan > 0 && prog.pendientes > 0) {
      avisar({
        titulo: `⏰ Te faltan ${prog.faltan} para el objetivo`,
        cuerpo: `Llevas ${prog.hechos} de ${prog.objetivo}. ¡Un último empujón!`,
        url: '/#/hoy',
        tag: 'recordatorio',
      });
    }
  }
}

const ocupado = new WeakSet(); // por base de datos (una por comercial en Cloudflare)

export async function tick(now = Date.now()) {
  const db = getDb();
  if (ocupado.has(db)) return;
  ocupado.add(db);
  try {
    asegurarColaDelDia(now);
    procesarSeguimientos(now);
    procesarFinConversacion(now);
    avisosDelDia(now);
    await procesarEnviosApi(now);
  } catch (e) {
    console.error('[planificador]', e);
  } finally {
    ocupado.delete(db);
  }
}

let timer = null;
export function arrancarPlanificador(intervaloMs = 30_000) {
  if (timer) return;
  tick();
  timer = setInterval(() => tick(), intervaloMs);
  timer.unref?.();
}

export function pararPlanificador() {
  clearInterval(timer);
  timer = null;
}
