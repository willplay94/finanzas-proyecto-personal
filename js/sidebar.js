// ==================== SIDEBAR SHARED LOGIC ====================
// This file is loaded on every page that has the sidebar layout.

// Detect if we are in the pages/ subfolder
function _getBasePath() {
  const path = window.location.pathname;
  return path.includes('/pages/') ? '../' : '';
}

// Theme bootstrap (FOUC avoidance) lives in an inline <script> in each page's
// <head>, which sets `light-mode` on <html> before the first paint. Here we
// just keep <html> and <body> in sync once the body exists.

// Initialize sidebar interactions (call after sidebar HTML is injected)
async function inicializarSidebar() {
  const basePath = _getBasePath();

  // Sync persisted theme onto both <html> and <body>. <html> may already carry
  // the class from the head script; <body> needs it for component-level rules.
  const isDark = localStorage.getItem('darkMode') !== 'false';
  document.documentElement.classList.toggle('light-mode', !isDark);
  document.body.classList.toggle('light-mode', !isDark);

  // Highlight active sidebar item based on current page
  const currentFile = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.sb-link[data-page-file]').forEach(item => {
    const pageFile = item.getAttribute('data-page-file');
    item.classList.toggle('active', pageFile === currentFile);
  });

  // Close session
  const btnCerrar = document.getElementById('btn-cerrar-sesion');
  if (btnCerrar) {
    btnCerrar.addEventListener('click', async () => {
      await db.auth.signOut();
      window.location.href = basePath + 'login.html';
    });
  }

  // Theme toggle (compact button in sidebar foot)
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    actualizarBotonTema(themeBtn, isDark);
    themeBtn.addEventListener('click', () => {
      const currentlyDark = !document.body.classList.contains('light-mode');
      const nextDark = !currentlyDark;
      document.documentElement.classList.toggle('light-mode', !nextDark);
      document.body.classList.toggle('light-mode', !nextDark);
      localStorage.setItem('darkMode', String(nextDark));
      actualizarBotonTema(themeBtn, nextDark);
      // Notify other listeners (graficos may want to redraw)
      document.dispatchEvent(new CustomEvent('themechange', { detail: { dark: nextDark } }));
    });
  }

  // Desktop sidebar collapse/expand toggle (injected into .top-bar-left)
  const topBarLeft = document.querySelector('.top-bar-left');
  if (topBarLeft && !document.getElementById('btn-sidebar-toggle')) {
    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'btn-sidebar-toggle';
    toggleBtn.className = 'btn-hamburger btn-sidebar-toggle';
    toggleBtn.setAttribute('aria-label', 'Colapsar menú lateral');
    toggleBtn.setAttribute('aria-expanded', 'true');
    toggleBtn.innerHTML = _iconSidebarCollapse();
    // Insertar antes del elemento .user-email existente
    const userEmail = topBarLeft.querySelector('.user-email');
    if (userEmail) {
      topBarLeft.insertBefore(toggleBtn, userEmail);
    } else {
      topBarLeft.appendChild(toggleBtn);
    }

    const isCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
    document.documentElement.classList.toggle('sidebar-collapsed', isCollapsed);
    actualizarBotonSidebar(toggleBtn, isCollapsed);

    toggleBtn.addEventListener('click', () => {
      const next = !document.documentElement.classList.contains('sidebar-collapsed');
      document.documentElement.classList.toggle('sidebar-collapsed', next);
      localStorage.setItem('sidebarCollapsed', String(next));
      actualizarBotonSidebar(toggleBtn, next);
    });
  }

  // Sidebar navigation links
  document.querySelectorAll('.sb-link[data-page-file]').forEach(item => {
    if (item.classList.contains('disabled')) return;
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const href = item.getAttribute('data-href');
      if (href) window.location.href = href;
    });
  });

  // Mobile hamburger
  const hamburger = document.getElementById('btn-hamburger');
  let backdrop = document.querySelector('.sidebar-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    document.body.appendChild(backdrop);
  }
  const sidebarEl = document.getElementById('sidebar');
  if (hamburger && sidebarEl) {
    hamburger.addEventListener('click', () => {
      sidebarEl.classList.toggle('open');
      backdrop.classList.toggle('show');
    });
  }
  backdrop.addEventListener('click', () => {
    sidebarEl?.classList.remove('open');
    backdrop.classList.remove('show');
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('active');
    });
  });
}

function actualizarBotonTema(btn, isDark) {
  // Show the icon of the mode you'd switch TO, plus a label
  if (isDark) {
    btn.innerHTML = `${_iconSun()}<span>Claro</span>`;
    btn.setAttribute('aria-label', 'Cambiar a modo claro');
  } else {
    btn.innerHTML = `${_iconMoon()}<span>Oscuro</span>`;
    btn.setAttribute('aria-label', 'Cambiar a modo oscuro');
  }
}

// Sincroniza el icono del botón de colapso del sidebar según el estado.
// Colapsado → icono de expandir (panel abriéndose); expandido → icono de colapsar.
function actualizarBotonSidebar(btn, collapsed) {
  btn.innerHTML = collapsed ? _iconSidebarExpand() : _iconSidebarCollapse();
  btn.setAttribute('aria-label', collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral');
  btn.setAttribute('aria-expanded', String(!collapsed));
}

// Public helper for dashboard.js to update the sidebar balance card.
function actualizarSidebarBalance({ totalIngresos = 0, totalGastos = 0, etiquetaPeriodo = '' } = {}) {
  const card = document.querySelector('.sb-period-card');
  if (!card) return;
  const balance = totalIngresos - totalGastos;
  const numEl = card.querySelector('.num');
  const eyebrowEl = card.querySelector('.eyebrow');
  const pctEl = card.querySelector('.pct');
  if (numEl) numEl.textContent = formatearMontoCorto(balance);
  if (eyebrowEl && etiquetaPeriodo) eyebrowEl.textContent = etiquetaPeriodo;
  if (pctEl) {
    const pos = balance >= 0;
    pctEl.classList.toggle('neg', !pos);
    pctEl.innerHTML = `${pos ? _iconTrendUp() : _iconTrendDown()} ${pos ? 'Positivo' : 'En rojo'}`;
  }
}

function formatearMontoCorto(n) {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (typeof abs !== 'number' || isNaN(abs)) return '$0';
  return sign + '$' + abs.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// ==================== SIDEBAR HTML ====================

function getSidebarHTML() {
  const basePath = _getBasePath();
  const pagesPath = basePath ? '' : 'pages/';

  // El link "Usuarios" solo aparece para el admin. Cada pagina debe setear
  // window.SB_USER_EMAIL = session.user.email ANTES de llamar a getSidebarHTML().
  // Si nadie lo setea (ej. error de orden de scripts), el link se oculta.
  const userEmail = (typeof window !== 'undefined' && window.SB_USER_EMAIL) || '';
  const esAdmin = userEmail.toLowerCase() === 'willadrosi@gmail.com';

  const links = [
    { id: 'index.html',          href: basePath + 'index.html',                 label: 'Dashboard',                icon: _iconGrid(),     enabled: true },
    { id: 'asistente.html',      href: pagesPath + 'asistente.html',            label: 'Asistente IA',             icon: _iconChat(),     enabled: true },
    { id: 'uso-ia.html',         href: pagesPath + 'uso-ia.html',               label: 'Uso de IA',                icon: _iconActivity(), enabled: true },
    { id: 'analytics.html',      href: pagesPath + 'analytics.html',            label: 'Analytics',                icon: _iconBarChart(), enabled: true },
    { id: 'gastos-fijos.html',   href: pagesPath + 'gastos-fijos.html',         label: 'Elementos fijos',          icon: _iconRepeat(),   enabled: true },
    { id: 'control-deuda.html',  href: pagesPath + 'control-deuda.html',        label: 'Suscripciones y deuda',    icon: _iconCard(),     enabled: true },
    { id: 'gastos-anuales.html', href: pagesPath + 'gastos-anuales.html',       label: 'Gastos anuales',           icon: _iconCalendar(), enabled: true },
    { id: 'settings.html',       href: pagesPath + 'settings.html',             label: 'Ajustes',                  icon: _iconSettings(), enabled: true },
  ];

  // Link admin: se inserta despues de "Ajustes" solo si el usuario es admin.
  if (esAdmin) {
    links.push({
      id: 'usuarios.html',
      href: pagesPath + 'usuarios.html',
      label: 'Usuarios',
      icon: _iconUsers(),
      enabled: true,
    });
  }

  const linksHtml = links.map(l => `
    <button class="sb-link ${l.enabled ? '' : 'disabled'}"
            data-page-file="${l.id}" data-href="${l.href}">
      ${l.icon}<span>${l.label}</span>
      ${l.badge ? `<span class="sb-link-badge">${l.badge}</span>` : ''}
    </button>
  `).join('');

  return `
    <div class="sb-brand">
      <div class="sb-brand-mark">${_iconLogoMark()}</div>
      <div>
        <div class="sb-brand-name">Finanzas</div>
        <div class="sb-brand-sub">Personal · v2</div>
      </div>
    </div>

    <div>
      <div class="sb-section-title">Menú</div>
      <nav class="sb-nav">${linksHtml}</nav>
    </div>

    <div class="sb-period-card">
      <div class="eyebrow">Balance del período</div>
      <div class="num">$ —</div>
      <div class="pct"></div>
      <div class="sb-period-card-actions">
        <button class="btn btn-primary btn-sm" id="btn-nuevo-mes">+ Nuevo Mes</button>
      </div>
    </div>

    <div class="sb-foot">
      <button class="sb-eliminar-mes" id="btn-eliminar-mes">
        ${_iconTrash()}<span>Eliminar mes actual</span>
      </button>
      <div class="sb-foot-row">
        <span class="sb-foot-meta" style="padding:0;">v2.0 · Beta</span>
        <button class="theme-toggle" id="theme-toggle" type="button" aria-label="Cambiar tema"></button>
      </div>
    </div>
  `;
}

// ==================== ICONS (inline SVG) ====================

function _svgWrap(path, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}
function _iconGrid()      { return _svgWrap('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'); }
function _iconRepeat()    { return _svgWrap('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>'); }
function _iconCard()      { return _svgWrap('<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>'); }
function _iconCalendar()  { return _svgWrap('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'); }
function _iconBarChart()  { return _svgWrap('<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'); }
function _iconSettings()  { return _svgWrap('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'); }
function _iconTrendUp()   { return _svgWrap('<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>', 12); }
function _iconTrendDown() { return _svgWrap('<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>', 12); }
function _iconTrash()     { return _svgWrap('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', 14); }
function _iconLogoMark()  { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12 L9 12 L11 6 L14 18 L16 12 L21 12"/></svg>'; }
function _iconSun()       { return _svgWrap('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>', 14); }
function _iconMoon()      { return _svgWrap('<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>', 14); }
function _iconChat()      { return _svgWrap('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'); }
function _iconActivity()  { return _svgWrap('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'); }
function _iconUsers()     { return _svgWrap('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'); }

// Icono de colapso del sidebar (doble chevron hacia la izquierda)
function _iconSidebarCollapse() {
  return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/></svg>';
}
// Icono de expansión del sidebar (doble chevron hacia la derecha)
function _iconSidebarExpand() {
  return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>';
}
