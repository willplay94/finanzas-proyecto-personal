// Preferencia de tema como en el legacy: localStorage "darkMode"
// ("true" = oscuro por defecto) y clase en el documento. En la app
// nueva el tema oscuro es :root y el claro es la clase .light.

const CLAVE = 'darkMode'

export function leerModoOscuro(): boolean {
  try {
    const guardado = window.localStorage.getItem(CLAVE)
    return guardado === null ? true : guardado === 'true'
  } catch {
    return true
  }
}

export function aplicarTema(oscuro: boolean): void {
  document.documentElement.classList.toggle('light', !oscuro)
  try {
    window.localStorage.setItem(CLAVE, String(oscuro))
  } catch {
    // Sin almacenamiento disponible el tema vale solo para esta sesion.
  }
}

export function aplicarTemaGuardado(): void {
  document.documentElement.classList.toggle('light', !leerModoOscuro())
}
