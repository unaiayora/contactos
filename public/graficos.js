// Gráficos del panel: barras verticales de una sola serie (múltiplos pequeños) con tooltip,
// y barras horizontales para embudos. Sin librerías.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function techo(max) {
  if (max <= 4) return 4;
  const pot = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pot >= max) return m * pot;
  return 10 * pot;
}

/**
 * Barras verticales. datos: [{ etiqueta, valor, detalle }]
 * Devuelve HTML; llamar a activarTooltips(contenedor) después de insertarlo.
 */
export function barras(datos, { alto = 130, formato = (v) => String(v) } = {}) {
  const ancho = 300;
  const izq = 24;
  const abajo = 18;
  const arriba = 6;
  const max = techo(Math.max(...datos.map((d) => d.valor), 0));
  const h = alto - abajo - arriba;
  const paso = (ancho - izq) / datos.length;
  const grosor = Math.min(paso - 2, Math.max(8, paso * 0.62));
  const y = (v) => arriba + h - (v / max) * h;
  const lineas = [0, max / 2, max]
    .map((v) => `<line class="rejilla" x1="${izq}" x2="${ancho}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${izq - 4}" y="${y(v) + 3}" text-anchor="end">${formato(v)}</text>`)
    .join('');
  const marcas = datos
    .map((d, i) => {
      const x = izq + i * paso + (paso - grosor) / 2;
      const alturaBarra = (d.valor / max) * h;
      const yTop = arriba + h - alturaBarra;
      const r = Math.min(4, grosor / 2, alturaBarra);
      // Extremo superior redondeado (4px), base recta sobre la línea base
      const ruta = alturaBarra > 0
        ? `M${x},${arriba + h} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + grosor - r} Q${x + grosor},${yTop} ${x + grosor},${yTop + r} V${arriba + h} Z`
        : '';
      const mostrarEtq = datos.length <= 8 && (i % (datos.length > 6 ? 2 : 1) === 0 || i === datos.length - 1);
      const tip = `${d.detalle || d.etiqueta}: ${formato(d.valor)}`;
      return `${ruta ? `<path class="barra" d="${ruta}"/>` : ''}
        ${mostrarEtq ? `<text class="eje" x="${x + grosor / 2}" y="${alto - 4}" text-anchor="middle">${esc(d.etiqueta)}</text>` : ''}
        <rect class="zona" x="${izq + i * paso}" y="${arriba}" width="${paso}" height="${h}" data-tip="${esc(tip)}" data-x="${x + grosor / 2}" data-y="${yTop}"/>`;
    })
    .join('');
  return `<div class="grafico"><svg viewBox="0 0 ${ancho} ${alto}" role="img">${lineas}${marcas}</svg></div>`;
}

export function activarTooltips(raiz) {
  raiz.querySelectorAll('.grafico').forEach((g) => {
    const svg = g.querySelector('svg');
    let tip = null;
    const quitar = () => {
      tip?.remove();
      tip = null;
      g.querySelectorAll('.barra.activa').forEach((b) => b.classList.remove('activa'));
    };
    const mostrar = (zona) => {
      quitar();
      const vb = svg.viewBox.baseVal;
      const escala = svg.getBoundingClientRect().width / vb.width;
      tip = document.createElement('div');
      tip.className = 'tooltip';
      tip.textContent = zona.dataset.tip;
      tip.style.left = `${Number(zona.dataset.x) * escala}px`;
      tip.style.top = `${Number(zona.dataset.y) * escala}px`;
      g.appendChild(tip);
      const barra = zona.previousElementSibling?.previousElementSibling;
      if (barra?.classList.contains('barra')) barra.classList.add('activa');
    };
    g.querySelectorAll('.zona').forEach((z) => {
      z.addEventListener('pointerenter', () => mostrar(z));
      z.addEventListener('pointerdown', () => mostrar(z));
    });
    g.addEventListener('pointerleave', quitar);
  });
}

/** Barras horizontales (embudo / comparación). filas: [{ etiqueta, valor, texto }] */
export function barrasH(filas) {
  const max = Math.max(...filas.map((f) => f.valor), 1);
  return filas
    .map(
      (f) => `<div class="hbarra"><span>${esc(f.etiqueta)}</span>
        <div class="pista"><div style="width:${Math.max((f.valor / max) * 100, f.valor ? 1.5 : 0)}%"></div></div>
        <span class="v">${esc(f.texto ?? f.valor)}</span></div>`,
    )
    .join('');
}

/** Anillo de progreso (objetivo del día). */
export function anillo(hechos, objetivo) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const p = objetivo ? Math.min(hechos / objetivo, 1) : 0;
  return `<svg class="anillo" viewBox="0 0 92 92" role="img" aria-label="${hechos} de ${objetivo}">
    <circle class="pista" cx="46" cy="46" r="${r}" fill="none" stroke-width="9"/>
    ${p > 0 ? `<circle class="valor" cx="46" cy="46" r="${r}" fill="none" stroke-width="9" stroke-linecap="round"
      stroke-dasharray="${c * p} ${c}" transform="rotate(-90 46 46)"/>` : ''}
    <text x="46" y="52" text-anchor="middle" font-size="18">${Math.round(p * 100)}%</text>
  </svg>`;
}
