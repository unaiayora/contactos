// Parte común de la base de datos: esquema, datos iniciales y utilidades.
// La usan la versión de servidor (node:sqlite, src/db.js) y la del navegador (sql.js, nav/db.js).
let db = null;
// En Cloudflare cada comercial tiene su propia base de datos: el proveedor devuelve la de la
// petición en curso (AsyncLocalStorage), así nunca se mezclan los datos de dos comerciales.
let proveedor = null;
export function usarProveedorDb(fn) {
  proveedor = fn;
}

export const ESQUEMA = `
CREATE TABLE IF NOT EXISTS contactos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL UNIQUE,
  lista TEXT NOT NULL DEFAULT 'posible' CHECK (lista IN ('seguimiento','posible','cliente','baja')),
  notas TEXT NOT NULL DEFAULT '',
  origen TEXT NOT NULL DEFAULT 'manual',
  creado_en INTEGER NOT NULL,
  ultimo_contacto INTEGER,
  ultimo_entrante INTEGER,
  ultimo_saliente INTEGER,
  -- Secuencia de seguimiento
  seg_estado TEXT CHECK (seg_estado IN ('activa','respondido','decidir','manual')),
  seg_paso INTEGER NOT NULL DEFAULT 0,
  seg_proximo INTEGER,
  seg_inicio INTEGER,
  -- Decisión pendiente para el comercial: 'fin_conversacion' | 'nuevo_contacto'
  decision_motivo TEXT,
  decision_desde INTEGER
);
CREATE INDEX IF NOT EXISTS ix_contactos_lista ON contactos(lista, ultimo_contacto);
CREATE INDEX IF NOT EXISTS ix_contactos_seg ON contactos(seg_estado, seg_proximo);

CREATE TABLE IF NOT EXISTS mensajes (
  id INTEGER PRIMARY KEY,
  contacto_id INTEGER NOT NULL REFERENCES contactos(id) ON DELETE CASCADE,
  direccion TEXT NOT NULL CHECK (direccion IN ('entrante','saliente')),
  canal TEXT NOT NULL,            -- api | enlace | movil | historial | manual
  texto TEXT NOT NULL DEFAULT '',
  wamid TEXT UNIQUE,
  estado TEXT,
  creado_en INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_mensajes_contacto ON mensajes(contacto_id, creado_en);

CREATE TABLE IF NOT EXISTS tareas (
  id INTEGER PRIMARY KEY,
  contacto_id INTEGER NOT NULL REFERENCES contactos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('seguimiento','reactivacion')),
  paso INTEGER NOT NULL DEFAULT 0,
  fecha TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','enviado','saltado','caducado','cancelado')),
  canal TEXT NOT NULL DEFAULT 'enlace',   -- enlace (lo envía él con un toque) | api (automático)
  plantilla_id INTEGER,
  texto TEXT NOT NULL DEFAULT '',
  error TEXT,
  intentos INTEGER NOT NULL DEFAULT 0,
  creado_en INTEGER NOT NULL,
  hecho_en INTEGER
);
CREATE INDEX IF NOT EXISTS ix_tareas_estado ON tareas(estado, tipo, fecha);
CREATE INDEX IF NOT EXISTS ix_tareas_contacto ON tareas(contacto_id, estado);

CREATE TABLE IF NOT EXISTS plantillas (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('seguimiento','reactivacion')),
  orden INTEGER NOT NULL DEFAULT 0,
  texto TEXT NOT NULL,
  api_nombre TEXT NOT NULL DEFAULT '',
  api_idioma TEXT NOT NULL DEFAULT 'es',
  activa INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS actividades (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('visita','factura','contrato')),
  fecha TEXT NOT NULL,
  contacto_id INTEGER REFERENCES contactos(id) ON DELETE SET NULL,
  importe REAL,
  notas TEXT NOT NULL DEFAULT '',
  creado_en INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_actividades_fecha ON actividades(fecha, tipo);

CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sistema (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
-- "Mi ley de ventas": lo que apunta cada día en la calle
CREATE TABLE IF NOT EXISTS dias (
  fecha TEXT PRIMARY KEY,
  v INTEGER NOT NULL DEFAULT 0,   -- visitas
  f INTEGER NOT NULL DEFAULT 0,   -- facturas vistas
  d INTEGER NOT NULL DEFAULT 0,   -- contratos directos
  df INTEGER NOT NULL DEFAULT 0,  -- contratos diferidos (online)
  actualizado_en INTEGER NOT NULL DEFAULT 0
);
-- Análisis de facturas (comparativas guardadas)
CREATE TABLE IF NOT EXISTS analisis (
  id INTEGER PRIMARY KEY,
  contacto_id INTEGER REFERENCES contactos(id) ON DELETE SET NULL,
  cliente TEXT NOT NULL DEFAULT '',
  ahorro_anual REAL,
  datos TEXT NOT NULL,
  creado_en INTEGER NOT NULL,
  actualizado_en INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subs (
  id INTEGER PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  datos TEXT NOT NULL,
  creado_en INTEGER NOT NULL
);
`;

export const PLANTILLAS_INICIALES = [
  ['seguimiento', 1, 'Hola {nombre}, soy {mi_nombre} 👋 Encantado de conocerte. Te dejo mi contacto para cualquier duda con tu factura de luz o gas. ¿Te parece si le echamos un vistazo a tu última factura para ver cuánto podrías ahorrar?'],
  ['seguimiento', 2, '¡Hola {nombre}! ¿Pudiste encontrar tu última factura de la luz? Con una foto me basta para decirte si estás pagando de más.'],
  ['seguimiento', 3, 'Hola {nombre}, revisando facturas esta semana he visto ahorros importantes solo ajustando la potencia contratada. ¿Quieres que mire la tuya? Sin compromiso.'],
  ['seguimiento', 4, 'Hola {nombre}, ¿qué tal? Solo quería saber si sigues interesado en revisar tu factura. Si ahora no es buen momento, dímelo y te escribo más adelante 🙂'],
  ['seguimiento', 5, 'Hola {nombre}, no quiero molestarte más 🙂 Guarda mi número para cuando lo necesites: luz, gas o placas, aquí estoy. ¡Un saludo!'],
  ['reactivacion', 1, 'Hola {nombre}, ¿qué tal todo? Soy {mi_nombre}. Hace tiempo que no hablamos y quería saber cómo vas con la factura de la luz. Si quieres, te la reviso sin compromiso y te digo si puedes pagar menos.'],
  ['reactivacion', 2, '¡Buenas, {nombre}! Soy {mi_nombre}, tu asesor de energía. Han cambiado varias tarifas estos meses, ¿te reviso la factura para ver si te compensa algún cambio?'],
  ['reactivacion', 3, 'Hola {nombre} 👋 Soy {mi_nombre}. ¿Cómo va todo? Esta semana estoy revisando facturas; si me mandas una foto de la tuya te digo en el día si puedes ahorrar.'],
];


/** Fija la conexión activa (DatabaseSync en Node o el adaptador de sql.js en el navegador). */
export function fijarDb(conexion) {
  db = conexion;
}

/** Crea las tablas y las plantillas de ejemplo si no existen. */
export function prepararEsquema(d) {
  d.exec(ESQUEMA);
  const n = d.prepare('SELECT COUNT(*) AS n FROM plantillas').get().n;
  if (n === 0) {
    const ins = d.prepare('INSERT INTO plantillas (tipo, orden, texto) VALUES (?, ?, ?)');
    for (const p of PLANTILLAS_INICIALES) ins.run(...p);
  }
  // Una vez: el objetivo diario pasa de 40 a 30 mensajes (si nadie lo había cambiado a otro número)
  if (!d.prepare("SELECT 1 AS ok FROM sistema WHERE clave = 'migr_objetivo30'").get()) {
    d.prepare("UPDATE ajustes SET valor = '30' WHERE clave = 'objetivo_diario' AND valor = '40'").run();
    d.prepare("INSERT INTO sistema (clave, valor) VALUES ('migr_objetivo30', 'true')").run();
  }
}

export function getDb() {
  const d = proveedor?.() ?? db;
  if (!d) throw new Error('Base de datos no iniciada');
  return d;
}

/** Ejecuta fn dentro de una transacción. */
export function tx(fn) {
  const d = getDb();
  if (d.transaccion) return d.transaccion(fn); // Durable Objects: transactionSync
  if (d.isTransaction) return fn();
  d.exec('BEGIN');
  try {
    const r = fn();
    d.exec('COMMIT');
    return r;
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
}

export function getSistema(clave, def = null) {
  const r = getDb().prepare('SELECT valor FROM sistema WHERE clave = ?').get(clave);
  return r ? JSON.parse(r.valor) : def;
}

export function setSistema(clave, valor) {
  getDb()
    .prepare('INSERT INTO sistema (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    .run(clave, JSON.stringify(valor));
}
