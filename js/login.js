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
  btnLogin.disabled = true;
  btnLogin.textContent = 'Ingresando...';

  const { error } = await db.auth.signInWithPassword({ email, password });

  if (error) {
    errorEl.textContent = traducirError(error.message);
    errorEl.style.display = 'block';
    btnLogin.disabled = false;
    btnLogin.textContent = 'Iniciar Sesion';
    return;
  }

  window.location.href = 'index.html';
}

function traducirError(mensaje) {
  const errores = {
    'Invalid login credentials': 'Credenciales incorrectas. Verifica tu correo y contrasena.',
    'Email not confirmed': 'Tu correo no ha sido confirmado.',
    'Too many requests': 'Demasiados intentos. Espera unos minutos.',
  };
  return errores[mensaje] || 'Error al iniciar sesion. Intenta de nuevo.';
}

// Inicializar
verificarSesion();
document.getElementById('form-login').addEventListener('submit', iniciarSesion);
