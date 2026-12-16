// Sustituto mínimo de Express para el navegador: permite usar las mismas rutas de
// src/routes/api.js sin servidor. Solo implementa lo que usa la app.
function compilar(ruta) {
  const nombres = [];
  const re = new RegExp(`^${ruta.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, (_, n) => { nombres.push(n); return '([^/]+)'; })}$`);
  return { re, nombres };
}

function Router() {
  const rutas = [];
  const r = {};
  for (const metodo of ['get', 'post', 'put', 'patch', 'delete']) {
    r[metodo] = (ruta, ...manejadores) => {
      rutas.push({ metodo: metodo.toUpperCase(), ...compilar(ruta), manejador: manejadores.at(-1) });
      return r;
    };
  }
  r.use = () => r;
  r.rutas = rutas;

  /** Atiende una petición y devuelve { status, cuerpo, cabeceras }. */
  r.atender = async (metodo, url, cuerpo) => {
    const u = new URL(url, 'http://local');
    const ruta = rutas.find((x) => x.metodo === metodo && x.re.test(u.pathname));
    if (!ruta) return { status: 404, cuerpo: { error: 'No encontrado' }, cabeceras: {} };
    const m = u.pathname.match(ruta.re);
    const req = {
      method: metodo,
      body: cuerpo,
      query: Object.fromEntries(u.searchParams),
      params: Object.fromEntries(ruta.nombres.map((n, i) => [n, decodeURIComponent(m[i + 1])])),
      protocol: 'https',
      get: () => '',
    };
    const out = { status: 200, cuerpo: undefined, cabeceras: {} };
    const res = {
      status(n) { out.status = n; return res; },
      setHeader(k, v) { out.cabeceras[k.toLowerCase()] = v; return res; },
      json(d) { out.cuerpo = d; return res; },
      send(d) { out.cuerpo = d; return res; },
    };
    try {
      await ruta.manejador(req, res, () => {});
    } catch (err) {
      if (err?.status) return { status: err.status, cuerpo: { error: err.message }, cabeceras: {} };
      console.error(err);
      return { status: 500, cuerpo: { error: 'Error interno. Inténtalo de nuevo.' }, cabeceras: {} };
    }
    return out;
  };
  return r;
}

const express = { Router };
export default express;
export { Router };
