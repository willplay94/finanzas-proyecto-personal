// ==================== SIDEBAR SHARED LOGIC ====================
// This file is loaded on every page that has the sidebar layout.

// Detect if we are in the pages/ subfolder
function _getBasePath() {
  const path = window.location.pathname;
  return path.includes('/pages/') ? '../' : '';
}

// Initialize sidebar interactions (call after sidebar HTML is injected)
async function inicializarSidebar() {
  const basePath = _getBasePath();

  // Highlight active sidebar item based on current page
  const currentFile = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.sidebar-nav-item[data-page-file]').forEach(item => {
    const pageFile = item.getAttribute('data-page-file');
    if (pageFile === currentFile) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  // Cerrar sesion
  document.getElementById('btn-cerrar-sesion').addEventListener('click', async () => {
    await db.auth.signOut();
    window.location.href = basePath + 'login.html';
  });

  // Dark mode toggle
  const toggle = document.getElementById('dark-mode-toggle');
  if (toggle) {
    const isDark = localStorage.getItem('darkMode') !== 'false';
    toggle.checked = isDark;
    document.body.classList.toggle('light-mode', !isDark);

    toggle.addEventListener('change', (e) => {
      document.body.classList.toggle('light-mode', !e.target.checked);
      localStorage.setItem('darkMode', e.target.checked);
    });
  }

  // Sidebar navigation links
  document.querySelectorAll('.sidebar-nav-item[data-page-file]').forEach(item => {
    if (item.classList.contains('disabled')) return;
    item.addEventListener('click', () => {
      const pageFile = item.getAttribute('data-page-file');
      const href = item.getAttribute('data-href');
      window.location.href = href;
    });
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
      }
    });
  });
}

// Shared sidebar HTML generator
function getSidebarHTML() {
  const basePath = _getBasePath();
  const pagesPath = basePath ? '' : 'pages/';

  return `
    <h1 class="sidebar-title">FINANZAS<br>PERSONALES</h1>
    <nav class="sidebar-nav">
      <button class="sidebar-nav-item" data-page-file="index.html" data-href="${basePath}index.html">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
        Dashboard
      </button>
      <button class="sidebar-nav-item disabled" data-page-file="analytics.html" data-href="${pagesPath}analytics.html">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
        Analytics
      </button>
      <button class="sidebar-nav-item" data-page-file="gastos-fijos.html" data-href="${pagesPath}gastos-fijos.html">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        Elementos fijos
      </button>
      <button class="sidebar-nav-item" data-page-file="control-deuda.html" data-href="${pagesPath}control-deuda.html">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        Control de suscripciones y deuda
      </button>
      <button class="sidebar-nav-item" data-page-file="gastos-anuales.html" data-href="${pagesPath}gastos-anuales.html">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/></svg>
        Gastos anuales
      </button>
      <button class="sidebar-nav-item" id="btn-nuevo-mes">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
        Nuevo mes
      </button>
      <button class="sidebar-nav-item" id="btn-eliminar-mes">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
        Eliminar mes
      </button>
      <hr class="sidebar-divider">
      <button class="sidebar-nav-item disabled" data-page-file="settings.html" data-href="${pagesPath}settings.html">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        Settings
      </button>
      <div class="sidebar-nav-item">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        Dark Mode
        <label class="toggle-switch">
          <input type="checkbox" id="dark-mode-toggle" checked>
          <span class="toggle-slider"></span>
        </label>
      </div>
    </nav>
  `;
}
