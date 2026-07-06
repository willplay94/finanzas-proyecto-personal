// js/mi-cuenta.js
// Logica de la seccion "Mi cuenta" en pages/settings.html.
// Maneja dos modales:
//   1) Editar nombre  -> db.auth.updateUser({ data: { nombre } })
//   2) Cambiar contrasena -> re-auth + db.auth.updateUser({ password })
//
// Convenciones del proyecto:
//   - Sin build, sin bundler. Cargado como <script> despues de categorias-page.js
//     y utils.js. Por eso `db`, `mostrarToast` y `escaparHTML` ya son globales.
//   - Texto UI en espanol neutro (Colombia).
//   - Los modales usan la clase .modal-overlay del CSS global y se abren/cerran
//     alternando la clase .active (ver css/styles.css: ".modal-overlay { display:none }"
//     y ".modal-overlay.active { display:flex }").
//   - Decisiones de UX documentadas inline.

function inicializarMiCuenta(session, email) {
  const currentEmail = email || (session && session.user && session.user.email) || '';

  const btnEditarNombre   = document.getElementById('btn-editar-nombre');
  const btnCambiarContra  = document.getElementById('btn-cambiar-contrasena');

  // ---- Modal: Editar nombre ----
  const modalEditarNombre  = document.getElementById('modal-editar-nombre');
  const formEditarNombre   = document.getElementById('form-editar-nombre');
  const inputNombre        = document.getElementById('editar-nombre-input');
  const errorEditarNombre  = document.getElementById('editar-nombre-error');
  const btnCerrarEditar    = document.getElementById('btn-cerrar-modal-editar-nombre');
  const btnCancelarEditar  = document.getElementById('btn-cancelar-editar-nombre');
  const btnGuardarNombre   = document.getElementById('btn-guardar-nombre');

  // ---- Modal: Cambiar contrasena ----
  const modalCambiarContra    = document.getElementById('modal-cambiar-contrasena');
  const formCambiarContra     = document.getElementById('form-cambiar-contrasena');
  const inputContraActual     = document.getElementById('contrasena-actual');
  const inputContraNueva      = document.getElementById('contrasena-nueva');
  const inputContraRepetir    = document.getElementById('contrasena-repetir');
  const errorCambiarContra    = document.getElementById('cambiar-contrasena-error');
  const btnCerrarCambiar      = document.getElementById('btn-cerrar-modal-cambiar-contrasena');
  const btnCancelarCambiar    = document.getElementById('btn-cancelar-cambiar-contrasena');
  const btnConfirmarCambiar   = document.getElementById('btn-confirmar-cambiar-contrasena');

  if (!btnEditarNombre || !btnCambiarContra || !modalEditarNombre || !modalCambiarContra) {
    // La pagina no tiene la seccion esperada (p.ej. alguien reutilizo este script
    // en otra pagina). Salimos silenciosamente para no romper nada.
    return;
  }

  // ===== Apertura / cierre de modales =====
  function abrirModal(modal) {
    modal.classList.add('active');
    // Mover foco al primer input del modal para accesibilidad.
    const firstInput = modal.querySelector('input, textarea, select, button');
    if (firstInput) setTimeout(() => firstInput.focus(), 0);
  }

  function cerrarModal(modal) {
    modal.classList.remove('active');
  }

  // Click en el overlay (fondo oscuro) cierra, pero no cuando se hace click
  // dentro de la caja del modal. Patron estandar de este proyecto.
  function wireCierrePorOverlay(modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) cerrarModal(modal);
    });
  }

  // Escape cierra el modal abierto que este visible.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (modalEditarNombre.classList.contains('active')) cerrarModal(modalEditarNombre);
    if (modalCambiarContra.classList.contains('active')) cerrarModal(modalCambiarContra);
  });

  wireCierrePorOverlay(modalEditarNombre);
  wireCierrePorOverlay(modalCambiarContra);

  // ===== Wire botones principales =====
  btnEditarNombre.addEventListener('click', () => {
    // Pre-rellenar con el nombre actual guardado en user_metadata,
    // o como fallback la parte local-part del email.
    const metadata = (session && session.user && session.user.user_metadata) || {};
    const nombreActual = (metadata.nombre || currentEmail.split('@')[0] || '').toString();
    inputNombre.value = nombreActual;
    ocultarError(errorEditarNombre);
    abrirModal(modalEditarNombre);
  });

  btnCambiarContra.addEventListener('click', () => {
    formCambiarContra.reset();
    ocultarError(errorCambiarContra);
    abrirModal(modalCambiarContra);
  });

  // Cierre: botones X y Cancelar
  btnCerrarEditar.addEventListener('click',   () => cerrarModal(modalEditarNombre));
  btnCancelarEditar.addEventListener('click', () => cerrarModal(modalEditarNombre));
  btnCerrarCambiar.addEventListener('click',   () => cerrarModal(modalCambiarContra));
  btnCancelarCambiar.addEventListener('click', () => cerrarModal(modalCambiarContra));

  // ===== Submit: Editar nombre =====
  formEditarNombre.addEventListener('submit', async (e) => {
    e.preventDefault();
    // A1: anti-reentrada sincronica. Si el boton ya esta disabled, es un
    // segundo submit disparado por doble-click; lo ignoramos sin tocar nada.
    if (btnGuardarNombre.disabled) return;
    btnGuardarNombre.disabled = true;

    const nuevoNombre = (inputNombre.value || '').trim();
    if (!nuevoNombre) {
      mostrarError(errorEditarNombre, 'Escribe tu nombre.');
      inputNombre.focus();
      btnGuardarNombre.disabled = false;
      return;
    }
    if (nuevoNombre.length > 60) {
      mostrarError(errorEditarNombre, 'Maximo 60 caracteres.');
      inputNombre.focus();
      btnGuardarNombre.disabled = false;
      return;
    }

    const textoOriginal = btnGuardarNombre.textContent;
    btnGuardarNombre.textContent = 'Guardando...';

    try {
      const { data, error } = await db.auth.updateUser({ data: { nombre: nuevoNombre } });
      if (error) {
        mostrarError(errorEditarNombre, traducirErrorAuth(error));
        return;
      }
      // Actualizar el DOM del nombre mostrado en el header de la seccion.
      const nameEl = document.getElementById('profile-info-name');
      if (nameEl && data && data.user && data.user.user_metadata) {
        nameEl.textContent = data.user.user_metadata.nombre || nuevoNombre;
      } else if (nameEl) {
        nameEl.textContent = nuevoNombre;
      }
      // Refrescar `session` local para que futuras aperturas del modal
      // usen el valor recien guardado como prefill.
      if (data && data.user) {
        session = { ...session, user: data.user };
      }
      cerrarModal(modalEditarNombre);
      mostrarToast('Nombre actualizado');
    } catch (err) {
      console.error('Error al actualizar nombre:', err);
      mostrarError(errorEditarNombre, traducirErrorAuth(err));
    } finally {
      btnGuardarNombre.disabled = false;
      btnGuardarNombre.textContent = textoOriginal;
    }
  });

  // ===== Submit: Cambiar contrasena =====
  formCambiarContra.addEventListener('submit', async (e) => {
    e.preventDefault();
    // A1: anti-reentrada sincronica.
    if (btnConfirmarCambiar.disabled) return;
    btnConfirmarCambiar.disabled = true;

    const actual = inputContraActual.value;
    const nueva  = inputContraNueva.value;
    const repetir = inputContraRepetir.value;

    if (!actual) {
      mostrarError(errorCambiarContra, 'Escribe tu contrasena actual.');
      inputContraActual.focus();
      btnConfirmarCambiar.disabled = false;
      return;
    }
    if (!nueva || nueva.length < 6) {
      mostrarError(errorCambiarContra, 'La nueva contrasena debe tener al menos 6 caracteres.');
      inputContraNueva.focus();
      btnConfirmarCambiar.disabled = false;
      return;
    }
    if (nueva !== repetir) {
      mostrarError(errorCambiarContra, 'La nueva contrasena y su repeticion no coinciden.');
      inputContraRepetir.focus();
      btnConfirmarCambiar.disabled = false;
      return;
    }
    if (nueva === actual) {
      mostrarError(errorCambiarContra, 'La nueva contrasena tiene que ser distinta de la actual.');
      inputContraNueva.focus();
      btnConfirmarCambiar.disabled = false;
      return;
    }

    const textoOriginal = btnConfirmarCambiar.textContent;
    btnConfirmarCambiar.textContent = 'Cambiando...';

    try {
      // 1) Re-autenticar con la contrasena actual. Supabase no exige re-auth
      //    explicita para updateUser, pero validar la contrasena aca protege
      //    contra actualizaciones no autorizadas y nos da un mensaje claro si
      //    la actual es incorrecta.
      const { error: signInError } = await db.auth.signInWithPassword({
        email: currentEmail,
        password: actual,
      });
      if (signInError) {
        mostrarError(errorCambiarContra, 'La contrasena actual es incorrecta.');
        return;
      }

      // 2) Actualizar la contrasena.
      const { error: updateError } = await db.auth.updateUser({ password: nueva });
      if (updateError) {
        mostrarError(errorCambiarContra, traducirErrorAuth(updateError));
        return;
      }

      // 3) Exito.
      //    Decision de UX: mantenemos la sesion activa y solo mostramos un toast.
      //    Supabase sigue al usuario autenticado despues de updateUser({ password }),
      //    asi que no hace falta desloguear. Ademas, desloguar + redirigir al
      //    login seria un paso molesto para una accion que el propio usuario
      //    acaba de autorizar. Si en el futuro queres forzar re-login en todos
      //    los dispositivos, reemplazar este bloque por:
      //        await db.auth.signOut();
      //        window.location.href = '../login.html';
      cerrarModal(modalCambiarContra);
      formCambiarContra.reset();
      mostrarToast('Contrasena actualizada');
    } catch (err) {
      console.error('Error al cambiar contrasena:', err);
      mostrarError(errorCambiarContra, traducirErrorAuth(err));
    } finally {
      btnConfirmarCambiar.disabled = false;
      btnConfirmarCambiar.textContent = textoOriginal;
    }
  });
}

// ===== Helpers locales =====
function mostrarError(el, mensaje) {
  if (!el) return;
  el.textContent = mensaje;
  el.style.display = 'block';
}

function ocultarError(el) {
  if (!el) return;
  el.textContent = '';
  el.style.display = 'none';
}

// Version minima del patron de js/login.js. Mantenida local para que este
// modulo sea autonomo (no depende de login.js). Si en el futuro se centraliza
// la traduccion de errores, mover a js/utils.js.
function traducirErrorAuth(err) {
  const mensaje = (err && err.message ? err.message : String(err || '')).toLowerCase();

  if (mensaje.includes('invalid login credentials') || mensaje.includes('invalid credentials')) {
    return 'Email o contrasena incorrectos.';
  }
  if (mensaje.includes('user not found') || mensaje.includes('no user found')) {
    return 'No existe una cuenta con ese email.';
  }
  if (mensaje.includes('too many requests') || mensaje.includes('rate limit')) {
    return 'Demasiados intentos seguidos. Espera un momento y reintenta.';
  }
  if (mensaje.includes('password') &&
      (mensaje.includes('short') || mensaje.includes('weak') || mensaje.includes('6 characters'))) {
    return 'La contrasena es demasiado corta o debil.';
  }
  if (mensaje.includes('same password') || mensaje.includes('should be different')) {
    return 'La nueva contrasena tiene que ser distinta de la actual.';
  }
  if (mensaje.includes('failed to fetch') || mensaje.includes('network')) {
    return 'Sin conexion. Verifica tu internet y reintenta.';
  }
  if (mensaje.includes('timeout') || mensaje.includes('timed out')) {
    return 'El servidor tardo demasiado en responder. Reintenta en un momento.';
  }
  if (mensaje.includes('service unavailable') || mensaje.includes('503') || mensaje.includes('502')) {
    return 'El servicio esta temporalmente inaccesible. Reintenta en unos minutos.';
  }
  return (err && err.message) ? `No se pudo completar la accion: ${err.message}` : 'No se pudo completar la accion.';
}
