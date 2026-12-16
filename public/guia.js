// Guía: muestra los pasos de Android o iPhone según el móvil (se puede cambiar a mano).
(() => {
  document.body.dataset.modo = window.MODO_NUBE ? 'nube' : window.MODO_LOCAL ? 'local' : 'servidor';
  const detectado = /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'iphone' : 'android';
  const elegir = (movil) => {
    document.body.dataset.movil = movil;
    document.querySelectorAll('[data-movil]').forEach((b) => {
      if (b.tagName === 'BUTTON') b.classList.toggle('activo', b.dataset.movil === movil);
    });
    try { localStorage.setItem('guia-movil', movil); } catch { /* sin almacenamiento */ }
  };
  let guardado = null;
  try { guardado = localStorage.getItem('guia-movil'); localStorage.setItem('guia-vista', '1'); } catch { /* nada */ }
  elegir(guardado || detectado);
  document.querySelectorAll('button[data-movil]').forEach((b) => b.addEventListener('click', () => elegir(b.dataset.movil)));
})();
