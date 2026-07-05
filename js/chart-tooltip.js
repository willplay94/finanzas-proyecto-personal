/* ============================================================
   chart-tooltip.js — tooltips dinámicos para gráficos SVG
   Usa event delegation en document (los SVG se inyectan via
   innerHTML, así que los listeners individuales se pierden).
   Respeta prefers-reduced-motion.
   ============================================================ */
(function () {
  'use strict';

  let tooltipEl = null;
  const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = reducedMQ.matches;
  reducedMQ.addEventListener('change', (e) => { isReducedMotion = e.matches; });

  // Crea el div del tooltip si no existe
  function ensureTooltip() {
    if (tooltipEl && document.body.contains(tooltipEl)) return tooltipEl;
    tooltipEl = document.createElement('div');
    tooltipEl.id = 'chart-tooltip';
    document.body.appendChild(tooltipEl);
    return tooltipEl;
  }

  // Polyfill seguro para closest() — funciona en SVG y HTML.
  // Element.closest() no existe en SVGElement en algunos navegadores (Safari < 16).
  function closestTooltip(el) {
    let node = el;
    while (node && node !== document && node.nodeType === 1) {
      if (node.getAttribute && node.getAttribute('data-tooltip')) return node;
      node = node.parentNode;
    }
    return null;
  }

  // Inicializa los listeners delegados
  function init() {
    const tt = ensureTooltip();

    // Mostrar tooltip al entrar a un elemento con data-tooltip
    document.addEventListener('mouseover', (e) => {
      const target = closestTooltip(e.target);
      if (!target) return;
      const text = target.getAttribute('data-tooltip');
      if (!text) return;
      tt.textContent = text;
      tt.classList.add('visible');
      if (isReducedMotion) tt.style.transition = 'none';
    });

    // Mover el tooltip siguiendo el cursor
    document.addEventListener('mousemove', (e) => {
      if (!tt.classList.contains('visible')) return;
      const offset = 14;
      let x = e.clientX + offset;
      let y = e.clientY + offset;
      // Evitar que se salga de la ventana
      const rect = tt.getBoundingClientRect();
      if (x + rect.width > window.innerWidth) x = e.clientX - rect.width - offset;
      if (y + rect.height > window.innerHeight) y = e.clientY - rect.height - offset;
      tt.style.left = x + 'px';
      tt.style.top = y + 'px';
    });

    // Ocultar al salir del elemento (usa relatedTarget para no ocultar
    // cuando el mouse se mueve entre hijos del mismo elemento)
    document.addEventListener('mouseout', (e) => {
      const target = closestTooltip(e.target);
      if (!target) return;
      const related = e.relatedTarget;
      if (related && target.contains(related)) return; // sigue dentro
      tt.classList.remove('visible');
    });

    // Limpiar al cambiar de página (multi-page app)
    window.addEventListener('beforeunload', () => {
      if (tooltipEl) tooltipEl.remove();
      tooltipEl = null;
    });
  }

  // Inicializar cuando el DOM esté listo
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();