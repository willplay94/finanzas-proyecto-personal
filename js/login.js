// Verificar si ya hay sesion activa
async function verificarSesion() {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    window.location.href = 'index.html';
  }
}

// Manejar login
async function iniciarSesion(e) {
  e.preventDefault();

  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');
  const btnLogin = document.getElementById('btn-login');

  errorEl.style.display = 'none';
  errorEl.textContent = '';
  btnLogin.disabled = true;
  btnLogin.textContent = 'Ingresando...';

  try {
    const { error } = await db.auth.signInWithPassword({ email, password });

    if (error) {
      errorEl.textContent = traducirError(error);
      errorEl.style.display = 'block';
      return;
    }

    window.location.href = 'index.html';
  } catch (err) {
    // Errores de red u otros que el cliente lanza antes de llegar al servidor
    console.error('Error de login:', err);
    errorEl.textContent = traducirError(err);
    errorEl.style.display = 'block';
  } finally {
    btnLogin.disabled = false;
    btnLogin.textContent = 'Iniciar sesión';
  }
}

// Traduce errores comunes de Supabase Auth y de red al español.
// Recibe un Error o un objeto { message, status } de Supabase.
function traducirError(err) {
  const mensaje = (err?.message || String(err) || '').toLowerCase();

  // Credenciales
  if (mensaje.includes('invalid login credentials') ||
      mensaje.includes('invalid credentials')) {
    return 'Email o contraseña incorrectos. Revisalos e intentá de nuevo.';
  }

  // Email no confirmado
  if (mensaje.includes('email not confirmed')) {
    return 'Todavía no confirmaste tu email. Revisá tu casilla.';
  }

  // Usuario inexistente
  if (mensaje.includes('user not found') ||
      mensaje.includes('no user found')) {
    return 'No existe una cuenta con ese email.';
  }

  // Rate limit
  if (mensaje.includes('too many requests') ||
      mensaje.includes('rate limit')) {
    return 'Demasiados intentos seguidos. Esperá un momento y reintentá.';
  }

  // Email mal formado
  if (mensaje.includes('email address') && mensaje.includes('invalid')) {
    return 'El formato del email no es válido.';
  }

  // Contraseña muy corta o débil (este caso aparece más en signUp, pero lo dejamos por completitud)
  if (mensaje.includes('password') &&
      (mensaje.includes('short') || mensaje.includes('weak') || mensaje.includes('6 characters'))) {
    return 'La contraseña es demasiado corta o débil.';
  }

  // Errores de red
  if (mensaje.includes('failed to fetch') ||
      mensaje.includes('network') ||
      mensaje.includes('networkerror')) {
    return 'Sin conexión. Verificá tu internet y reintentá.';
  }

  // Server / timeout
  if (mensaje.includes('timeout') || mensaje.includes('timed out')) {
    return 'El servidor tardó demasiado en responder. Reintentá en un momento.';
  }

  // Caída del servicio
  if (mensaje.includes('service unavailable') ||
      mensaje.includes('503') ||
      mensaje.includes('502')) {
    return 'El servicio está temporalmente inaccesible. Reintentá en unos minutos.';
  }

  // Fallback con el mensaje original para debugging
  return `No pudimos iniciar sesión: ${err?.message || 'error desconocido'}.`;
}

// Inicializar
verificarSesion();
document.getElementById('form-login').addEventListener('submit', iniciarSesion);
