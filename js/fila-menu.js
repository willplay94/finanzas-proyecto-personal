/* ============================================================
   fila-menu.js — menú contextual al hacer click en una fila
   de las tablas de gastos/ingresos.

   Usa event delegation en document (las tablas se re-renderizan
   via innerHTML al filtrar, así que los listeners individuales
   se perderían). El popover es un único <div> anexado a <body>
   (NO dentro de .table-responsive, que tiene overflow-x: auto
   y lo recortaría).

   Las opciones del menú disparan `.click()` en el botón real de
   la fila (`.btn-editar`/`.btn-editar-ingreso`, `.btn-notas`,
   `.btn-eliminar`/`.btn-eliminar-ingreso`). Así se heredan el
   guard de gastos anuales, el confirm() de eliminación y las
   clases distintas entre gastos e ingresos.
   ============================================================ */
(function () {
  'use strict';

  let popoverEl = null;
  let filaActiva = null;

  // Crea el div del popover si no existe
  function ensurePopover() {
    if (popoverEl && document.body.contains(popoverEl)) return popoverEl;
    popoverEl = document.createElement('div');
    popoverEl.id = 'fila-menu';
    popoverEl.className = 'fila-menu';
    popoverEl.setAttribute('role', 'menu');
    popoverEl.innerHTML = `
      <button class="fila-menu-item" data-accion="editar" role="menuitem">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        <span>Editar</span>
      </button>
      <button class="fila-menu-item" data-accion="nota" role="menuitem">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
        <span>Agregar nota</span>
      </button>
      <button class="fila-menu-item fila-menu-item-danger" data-accion="eliminar" role="menuitem">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        <span>Eliminar</span>
      </button>
    `;
    document.body.appendChild(popoverEl);

    // Click en una opción del menú
    popoverEl.addEventListener('click', (e) => {
      const item = e.target.closest('.fila-menu-item');
      if (!item) return;
      const accion = item.dataset.accion;
      ejecutarAccion(accion);
      cerrarMenu();
    });

    return popoverEl;
  }

  // Dispara el click en el botón real de la fila según la acción
  function ejecutarAccion(accion) {
    if (!filaActiva || !document.body.contains(filaActiva)) return;
    const tr = filaActiva;
    let btn = null;
    if (accion === 'editar') {
      btn = tr.querySelector('.btn-editar, .btn-editar-ingreso');
    } else if (accion === 'nota') {
      btn = tr.querySelector('.btn-notas');
    } else if (accion === 'eliminar') {
      btn = tr.querySelector('.btn-eliminar, .btn-eliminar-ingreso');
    }
    if (btn) btn.click();
  }

  // Posiciona el popover en las coordenadas del click, clamp al viewport
  function posicionarPopover(x, y) {
    const pop = ensurePopover();
    pop.style.visibility = 'hidden';
    pop.style.display = 'block';
    const rect = pop.getBoundingClientRect();
    const margin = 8;
    let left = x;
    let top = y;
    if (left + rect.width > window.innerWidth - margin) {
      left = window.innerWidth - rect.width - margin;
    }
    if (top + rect.height > window.innerHeight - margin) {
      top = window.innerHeight - rect.height - margin;
    }
    left = Math.max(margin, left);
    top = Math.max(margin, top);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.visibility = 'visible';
  }

  function abrirMenu(tr, x, y) {
    filaActiva = tr;
    posicionarPopover(x, y);
  }

  function cerrarMenu() {
    if (popoverEl) {
      popoverEl.style.display = 'none';
      popoverEl.style.visibility = 'hidden';
    }
    filaActiva = null;
  }

  function menuAbierto() {
    return popoverEl && popoverEl.style.display === 'block';
  }

  // Listener delegado: click en cualquier celda de una fila con data-id
  document.addEventListener('click', (e) => {
    // Si el click cae en el propio popover, no hacer nada (lo maneja su listener)
    if (e.target.closest('#fila-menu')) return;

    // Cerrar si el click es fuera de una fila
    const tr = e.target.closest('tr[data-id]');
    if (!tr) {
      cerrarMenu();
      return;
    }

    // Excluir clicks en botones, links, inputs y el checkbox
    if (e.target.closest('button, a, input, .checkbox-container')) {
      cerrarMenu();
      return;
    }

    // Abrir el menú en la posición del click
    abrirMenu(tr, e.clientX, e.clientY);
  });

  // Cerrar con Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarMenu();
  });

  // Cerrar al hacer scroll o resize
  window.addEventListener('scroll', () => {
    if (menuAbierto()) cerrarMenu();
  }, true);
  window.addEventListener('resize', () => {
    if (menuAbierto()) cerrarMenu();
  });

  // Limpiar al cambiar de página (multi-page app)
  window.addEventListener('beforeunload', () => {
    if (popoverEl) popoverEl.remove();
    popoverEl = null;
  });
})();
