// Porte de traducirError() en js/login.js (legacy): mismos mensajes
// en español para los errores comunes de Supabase Auth y de red.
export function traducirErrorAuth(err: unknown): string {
  const original = err instanceof Error ? err.message : String(err ?? '')
  const mensaje = original.toLowerCase()

  if (mensaje.includes('invalid login credentials') || mensaje.includes('invalid credentials')) {
    return 'Email o contraseña incorrectos. Revísalos e inténtalo de nuevo.'
  }
  if (mensaje.includes('email not confirmed')) {
    return 'Todavía no has confirmado tu email. Revisa tu bandeja de entrada.'
  }
  if (mensaje.includes('user not found') || mensaje.includes('no user found')) {
    return 'No existe una cuenta con ese email.'
  }
  if (mensaje.includes('too many requests') || mensaje.includes('rate limit')) {
    return 'Demasiados intentos seguidos. Espera un momento y vuelve a intentarlo.'
  }
  if (mensaje.includes('email address') && mensaje.includes('invalid')) {
    return 'El formato del email no es válido.'
  }
  if (mensaje.includes('same password') || mensaje.includes('should be different')) {
    return 'La nueva contraseña tiene que ser distinta de la actual.'
  }
  if (
    mensaje.includes('password') &&
    (mensaje.includes('short') || mensaje.includes('weak') || mensaje.includes('6 characters'))
  ) {
    return 'La contraseña es demasiado corta o débil.'
  }
  if (
    mensaje.includes('failed to fetch') ||
    mensaje.includes('network') ||
    mensaje.includes('networkerror')
  ) {
    return 'Sin conexión. Verifica tu conexión a internet y vuelve a intentarlo.'
  }
  if (mensaje.includes('timeout') || mensaje.includes('timed out')) {
    return 'El servidor tardó demasiado en responder. Vuelve a intentarlo en un momento.'
  }
  if (
    mensaje.includes('service unavailable') ||
    mensaje.includes('503') ||
    mensaje.includes('502')
  ) {
    return 'El servicio está temporalmente inaccesible. Vuelve a intentarlo en unos minutos.'
  }
  return `No pudimos iniciar sesión: ${original || 'error desconocido'}.`
}
