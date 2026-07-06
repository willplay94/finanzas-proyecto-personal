// js/usuarios-page.js
// Logica de la pagina de gestion de usuarios (admin only).
// Todas las acciones pasan por la Edge Function `usuarios-admin`.
//
// Convenciones del proyecto:
//   - Sin build, sin bundler. Cargado como <script> despues de sidebar.js
//     y utils.js. `db`, `mostrarToast`, `escaparHTML` ya son globales.
//   - Texto UI en espanol neutro (Colombia). Sin "vos".
//   - Los modales usan la clase .modal-overlay del CSS global y se abren /
//     cierran alternando la clase .active (ver css/styles.css).
//   - El admin unico es willadrosi@gmail.com (validado en el front como
//     primer barrera; el server revalida en la Edge Function).

const ADMIN_EMAIL = 'willadrosi@gmail.com';

// Mantiene cache local de la lista actual para que editar/cambiar contrasena
// puedan mostrar el modal con el nombre/email del usuario clickeado.
let _usuariosCache = [];

// Estado de red: token de la sesion, reutilizado por cada llamada a la Edge.
let _accessToken = null;

// ID del usuario logueado. Se usa para impedir que el admin se desactive a si
// mismo desde la UI (primera barrera; el server revalida en la Edge Function).
let _sessionUserId = null;

async function inicializarPaginaUsuarios(session) {
  const email = (session && session.user && session.user.email) || '';

  // Banner de no-permisos (lo ocultamos por defecto).
  const noPerm = document.getElementById('usuarios-no-permisos');
  const contenido = document.getElementById('usuarios-contenido');

  if (email.toLowerCase() !== ADMIN_EMAIL) {
    if (noPerm) noPerm.style.display = '';
    if (contenido) contenido.style.display = 'none';
    // Redirigimos despues de 3s como pedido, pero sin cortar la sesion.
    setTimeout(() => { window.location.href = '../index.html'; }, 3000);
    return;
  }

  // Admin OK: ocultar banner, mostrar contenido.
  if (noPerm) noPerm.style.display = 'none';
  if (contenido) contenido.style.display = '';

  _accessToken = session.access_token;
  _sessionUserId = session.user.id;

  wireModalNuevoUsuario();
  wireModalEditarUsuario();
  wireModalCambiarPassword();

  await cargarUsuarios();
}

// ==================== EDGE FUNCTION HELPER ====================

async function llamarEdgeFunction(action, payload = {}) {
  // Refrescar la sesion antes de cada llamada: si el token vencio (Supabase
  // access_token tiene TTL corto), `db.auth.getSession()` devuelve el token
  // actualizado. Cae al token cacheado si la sesion no esta disponible por
  // algun motivo transitorio.
  const { data: sessionData } = await db.auth.getSession();
  const token = (sessionData && sessionData.session && sessionData.session.access_token) || _accessToken;

  const response = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/usuarios-admin`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'apikey': CONFIG.SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action, ...payload }),
  });

  // 401 = token invalido/expirado. No tiene sentido reintentar: la sesion
  // murio, asi que avisamos y mandamos al login. El usuario podra re-autenticarse
  // y volver a la pagina.
  if (response.status === 401) {
    mostrarToast('Tu sesión expiró. Redirigiendo al login…', 'error');
    setTimeout(() => { window.location.href = '../login.html'; }, 1500);
    const err = new Error('Sesión expirada');
    // N1: marcar para que los callers no muestren un segundo toast duplicado.
    err._yaNotificado = true;
    throw err;
  }

  // Intentar parsear el body como JSON siempre: tanto en exito como en error
  // la Edge Function responde con { ok, ... } o { error }.
  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    // Si no parsea, construimos un mensaje generico abajo.
  }

  if (!response.ok) {
    const msg = (data && data.error) ? data.error : 'Error del servidor';
    throw new Error(msg);
  }
  if (!data || data.ok === false) {
    throw new Error((data && data.error) ? data.error : 'Error del servidor');
  }
  return data;
}

// ==================== CARGA + RENDER ====================

async function cargarUsuarios() {
  const tbody = document.getElementById('usuarios-tbody');
  const emptyEl = document.getElementById('usuarios-empty');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="6" class="usuarios-loading">Cargando...</td></tr>';

  try {
    const data = await llamarEdgeFunction('listar');
    const usuarios = Array.isArray(data.usuarios) ? data.usuarios : [];
    _usuariosCache = usuarios;

    if (usuarios.length === 0) {
      tbody.innerHTML = '';
      if (emptyEl) emptyEl.style.display = '';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    tbody.innerHTML = usuarios.map(u => renderFilaUsuario(u)).join('');
    wireAccionesFilas();
  } catch (err) {
    console.error('Error listando usuarios:', err);
    tbody.innerHTML = '';
    if (emptyEl) {
      emptyEl.textContent = 'No se pudieron cargar los usuarios. Reintenta en un momento.';
      emptyEl.style.display = '';
    }
    // N1: no mostrar toast duplicado si ya fue notificado (ej. 401).
    if (!err._yaNotificado) mostrarToast(err.message || 'Error al cargar usuarios', 'error');
  }
}

function renderFilaUsuario(u) {
  const creado = formatearFechaHoraCorta(u.created_at);
  const ultimo = u.last_sign_in_at ? formatearFechaHoraCorta(u.last_sign_in_at) : 'Nunca';
  const estadoClass = u.estado === 'Activo' ? 'estado-activo' : 'estado-inactivo';

  // C1: el admin no puede desactivarse a si mismo. Doble check por id de
  // sesion + email canonico (defensa en profundidad; el server revalida).
  const esPropio = (u.id && _sessionUserId && u.id === _sessionUserId)
    || (u.email && u.email.toLowerCase() === ADMIN_EMAIL);

  let accionEstado;
  if (esPropio) {
    accionEstado = `<button class="btn btn-sm btn-danger" disabled title="No podés desactivar tu propia cuenta">Desactivar</button>`;
  } else if (u.estado === 'Activo') {
    accionEstado = `<button class="btn btn-sm btn-danger" data-accion="toggle" data-id="${escaparHTML(u.id)}" data-email="${escaparHTML(u.email)}" data-estado="Activo">Desactivar</button>`;
  } else {
    accionEstado = `<button class="btn btn-sm btn-primary" data-accion="toggle" data-id="${escaparHTML(u.id)}" data-email="${escaparHTML(u.email)}" data-estado="Desactivado">Reactivar</button>`;
  }

  return `
    <tr data-uid="${escaparHTML(u.id)}">
      <td>${escaparHTML(u.email)}</td>
      <td>${escaparHTML(u.nombre || '—')}</td>
      <td class="col-fecha">${escaparHTML(creado)}</td>
      <td class="col-fecha">${escaparHTML(ultimo)}</td>
      <td><span class="badge-estado ${estadoClass}">${escaparHTML(u.estado)}</span></td>
      <td class="col-acciones">
        <button class="btn btn-outline btn-sm" data-accion="editar" data-id="${escaparHTML(u.id)}">Editar</button>
        <button class="btn btn-outline btn-sm" data-accion="password" data-id="${escaparHTML(u.id)}">Cambiar contraseña</button>
        ${accionEstado}
      </td>
    </tr>
  `;
}

function wireAccionesFilas() {
  document.querySelectorAll('#usuarios-tbody [data-accion]').forEach(btn => {
    btn.addEventListener('click', () => {
      const accion = btn.getAttribute('data-accion');
      const id = btn.getAttribute('data-id');
      const usuario = _usuariosCache.find(u => u.id === id);
      if (!usuario) return;

      if (accion === 'editar') abrirModalEditar(usuario);
      else if (accion === 'password') abrirModalPassword(usuario);
      else if (accion === 'toggle') confirmarToggle(usuario);
    });
  });
}

function confirmarToggle(usuario) {
  const esActivo = usuario.estado === 'Activo';
  const verbo = esActivo ? 'desactivar' : 'reactivar';
  const msg = esActivo
    ? `¿Seguro que quieres desactivar a ${usuario.email}? No podrá iniciar sesión hasta que lo reactives.`
    : `¿Seguro que quieres reactivar a ${usuario.email}?`;

  if (!window.confirm(msg)) return;
  ejecutarToggle(usuario, !esActivo);
}

async function ejecutarToggle(usuario, activar) {
  try {
    await llamarEdgeFunction('toggle_estado', { id: usuario.id, activar });
    mostrarToast(activar ? 'Usuario reactivado' : 'Usuario desactivado');
    await cargarUsuarios();
  } catch (err) {
    console.error('Error al cambiar estado:', err);
    if (!err._yaNotificado) mostrarToast(err.message || 'No se pudo cambiar el estado', 'error');
  }
}

// ==================== MODAL: NUEVO USUARIO ====================

function wireModalNuevoUsuario() {
  const btnNuevo  = document.getElementById('btn-nuevo-usuario');
  const modal     = document.getElementById('modal-nuevo-usuario');
  const form      = document.getElementById('form-nuevo-usuario');
  const errorEl   = document.getElementById('nuevo-usuario-error');
  const btnCerrar = document.getElementById('btn-cerrar-modal-nuevo-usuario');
  const btnCancel = document.getElementById('btn-cancelar-nuevo-usuario');
  const btnSubmit = document.getElementById('btn-guardar-nuevo-usuario');

  if (!btnNuevo || !modal || !form) return;

  const abrir = () => {
    form.reset();
    ocultarErrorLocal(errorEl);
    modal.classList.add('active');
    setTimeout(() => document.getElementById('nuevo-usuario-email')?.focus(), 0);
  };
  const cerrar = () => modal.classList.remove('active');

  btnNuevo.addEventListener('click', abrir);
  btnCerrar.addEventListener('click', cerrar);
  btnCancel.addEventListener('click', cerrar);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrar(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // A1: anti-reentrada sincronica. Si el boton ya esta disabled, es un
    // segundo submit disparado por doble-click; lo ignoramos sin tocar nada.
    if (btnSubmit.disabled) return;
    btnSubmit.disabled = true;

    const email     = (document.getElementById('nuevo-usuario-email').value || '').trim();
    const nombre    = (document.getElementById('nuevo-usuario-nombre').value || '').trim();
    const password  = document.getElementById('nuevo-usuario-password').value || '';
    const repetir   = document.getElementById('nuevo-usuario-repetir').value || '';

    if (!email || !emailValido(email)) {
      mostrarErrorLocal(errorEl, 'Escribe un email válido.');
      btnSubmit.disabled = false;
      return;
    }
    if (!nombre) {
      mostrarErrorLocal(errorEl, 'Escribe el nombre del usuario.');
      btnSubmit.disabled = false;
      return;
    }
    if (nombre.length > 60) {
      mostrarErrorLocal(errorEl, 'El nombre no puede superar 60 caracteres.');
      btnSubmit.disabled = false;
      return;
    }
    if (password.length < 6) {
      mostrarErrorLocal(errorEl, 'La contraseña debe tener al menos 6 caracteres.');
      btnSubmit.disabled = false;
      return;
    }
    if (password !== repetir) {
      mostrarErrorLocal(errorEl, 'La contraseña y su repetición no coinciden.');
      btnSubmit.disabled = false;
      return;
    }

    setCargando(btnSubmit, true, 'Creando...');
    try {
      await llamarEdgeFunction('crear', { email, nombre, password });
      mostrarToast('Usuario creado');
      cerrar();
      await cargarUsuarios();
    } catch (err) {
      console.error('Error creando usuario:', err);
      mostrarErrorLocal(errorEl, err.message || 'No se pudo crear el usuario');
    } finally {
      setCargando(btnSubmit, false, 'Crear');
    }
  });

  // Escape cierra
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) cerrar();
  });
}

// ==================== MODAL: EDITAR USUARIO ====================

function wireModalEditarUsuario() {
  const modal     = document.getElementById('modal-editar-usuario');
  const form      = document.getElementById('form-editar-usuario');
  const errorEl   = document.getElementById('editar-usuario-error');
  const btnCerrar = document.getElementById('btn-cerrar-modal-editar-usuario');
  const btnCancel = document.getElementById('btn-cancelar-editar-usuario');
  const btnSubmit = document.getElementById('btn-guardar-editar-usuario');

  if (!modal || !form) return;

  const cerrar = () => modal.classList.remove('active');
  btnCerrar.addEventListener('click', cerrar);
  btnCancel.addEventListener('click', cerrar);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrar(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // A1: anti-reentrada sincronica.
    if (btnSubmit.disabled) return;
    btnSubmit.disabled = true;

    const id        = document.getElementById('editar-usuario-id').value;
    const emailEcho = document.getElementById('editar-usuario-email-echo').value;
    const nombre    = (document.getElementById('editar-usuario-nombre').value || '').trim();

    if (!nombre) {
      mostrarErrorLocal(errorEl, 'Escribe el nombre del usuario.');
      btnSubmit.disabled = false;
      return;
    }
    if (nombre.length > 60) {
      mostrarErrorLocal(errorEl, 'El nombre no puede superar 60 caracteres.');
      btnSubmit.disabled = false;
      return;
    }

    setCargando(btnSubmit, true, 'Guardando...');
    try {
      await llamarEdgeFunction('editar', { id, nombre });
      mostrarToast('Usuario actualizado');
      cerrar();
      await cargarUsuarios();
    } catch (err) {
      console.error('Error editando usuario:', err);
      mostrarErrorLocal(errorEl, err.message || 'No se pudo actualizar el usuario');
    } finally {
      setCargando(btnSubmit, false, 'Guardar');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) cerrar();
  });
}

function abrirModalEditar(usuario) {
  const modal     = document.getElementById('modal-editar-usuario');
  const errorEl   = document.getElementById('editar-usuario-error');
  if (!modal) return;

  document.getElementById('editar-usuario-id').value = usuario.id;
  document.getElementById('editar-usuario-email-echo').value = usuario.email;
  document.getElementById('editar-usuario-email').textContent = usuario.email;
  document.getElementById('editar-usuario-nombre').value = usuario.nombre || '';
  ocultarErrorLocal(errorEl);

  modal.classList.add('active');
  setTimeout(() => document.getElementById('editar-usuario-nombre')?.focus(), 0);
}

// ==================== MODAL: CAMBIAR CONTRASEÑA ====================

function wireModalCambiarPassword() {
  const modal     = document.getElementById('modal-cambiar-password');
  const form      = document.getElementById('form-cambiar-password');
  const errorEl   = document.getElementById('cambiar-password-error');
  const btnCerrar = document.getElementById('btn-cerrar-modal-cambiar-password');
  const btnCancel = document.getElementById('btn-cancelar-cambiar-password');
  const btnSubmit = document.getElementById('btn-guardar-cambiar-password');

  if (!modal || !form) return;

  const cerrar = () => modal.classList.remove('active');
  btnCerrar.addEventListener('click', cerrar);
  btnCancel.addEventListener('click', cerrar);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrar(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // A1: anti-reentrada sincronica.
    if (btnSubmit.disabled) return;
    btnSubmit.disabled = true;

    const id        = document.getElementById('cambiar-password-id').value;
    const password  = document.getElementById('cambiar-password-nueva').value || '';
    const repetir   = document.getElementById('cambiar-password-repetir').value || '';

    if (password.length < 6) {
      mostrarErrorLocal(errorEl, 'La contraseña debe tener al menos 6 caracteres.');
      btnSubmit.disabled = false;
      return;
    }
    if (password !== repetir) {
      mostrarErrorLocal(errorEl, 'La contraseña y su repetición no coinciden.');
      btnSubmit.disabled = false;
      return;
    }

    setCargando(btnSubmit, true, 'Actualizando...');
    try {
      await llamarEdgeFunction('cambiar_password', { id, password });
      mostrarToast('Contraseña actualizada');
      cerrar();
    } catch (err) {
      console.error('Error cambiando contraseña:', err);
      mostrarErrorLocal(errorEl, err.message || 'No se pudo cambiar la contraseña');
    } finally {
      setCargando(btnSubmit, false, 'Actualizar');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) cerrar();
  });
}

function abrirModalPassword(usuario) {
  const modal     = document.getElementById('modal-cambiar-password');
  const errorEl   = document.getElementById('cambiar-password-error');
  const form      = document.getElementById('form-cambiar-password');
  if (!modal) return;

  // Reset primero para limpiar restos de aperturas previas (incluido el id
  // hidden), y despues seteamos el id y el email del usuario seleccionado.
  form.reset();
  document.getElementById('cambiar-password-id').value = usuario.id;
  document.getElementById('cambiar-password-email').textContent = usuario.email;
  ocultarErrorLocal(errorEl);

  modal.classList.add('active');
  setTimeout(() => document.getElementById('cambiar-password-nueva')?.focus(), 0);
}

// ==================== HELPERS LOCALES ====================

function emailValido(email) {
  // Simple: contiene @ y un punto despues del @.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function mostrarErrorLocal(el, mensaje) {
  if (!el) return;
  el.textContent = mensaje;
  el.style.display = 'block';
}

function ocultarErrorLocal(el) {
  if (!el) return;
  el.textContent = '';
  el.style.display = 'none';
}

function setCargando(btn, cargando, texto) {
  if (!btn) return;
  if (cargando) {
    btn.disabled = true;
    btn.dataset.originalText = btn.textContent;
    btn.textContent = texto;
  } else {
    btn.disabled = false;
    btn.textContent = btn.dataset.originalText || texto;
  }
}

function formatearFechaHoraCorta(iso) {
  if (!iso) return '—';
  // Supabase devuelve timestamps en UTC ("...Z" o con offset). `new Date(...)`
  // los parsea correctamente y los muestra en el locale del navegador.
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
