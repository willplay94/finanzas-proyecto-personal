// Navegación de la app nueva (lógica pura, sin React: testeable con node --test).
// La pantalla activa vive en `location.hash` con la forma `#/fijos`, de modo que
// recargar la conserva y Atrás/Adelante funcionan. Sin Asistente IA ni Uso de IA:
// la IA se desmontó por decisión de William (2026-11-14).

export type PantallaId =
  | 'dashboard'
  | 'fijos'
  | 'tarjetas'
  | 'anuales'
  | 'deuda'
  | 'ajustes'
  | 'analytics'
  | 'usuarios'
  | 'sistema-diseno'

export interface PantallaMeta {
  id: PantallaId
  label: string
  soloAdmin: boolean
}

export const PANTALLAS: readonly PantallaMeta[] = [
  { id: 'dashboard', label: 'Dashboard', soloAdmin: false },
  { id: 'tarjetas', label: 'Tarjetas', soloAdmin: false },
  { id: 'fijos', label: 'Elementos fijos', soloAdmin: false },
  { id: 'deuda', label: 'Suscripciones y deuda', soloAdmin: false },
  { id: 'anuales', label: 'Gastos anuales', soloAdmin: false },
  { id: 'analytics', label: 'Analytics', soloAdmin: false },
  { id: 'ajustes', label: 'Ajustes', soloAdmin: false },
  { id: 'usuarios', label: 'Usuarios', soloAdmin: true },
  { id: 'sistema-diseno', label: 'Sistema de diseño', soloAdmin: true },
]

export const PANTALLA_INICIAL: PantallaId = 'dashboard'
export const NOMBRE_APP = 'Finanzas Personales'

function esPantallaId(valor: string): valor is PantallaId {
  return PANTALLAS.some((p) => p.id === valor)
}

/**
 * Pantalla que corresponde a un `location.hash` (`#/fijos`, `#fijos` o vacío).
 * Hash desconocido, vacío, o pantalla restringida a administradores sin serlo,
 * caen en el Dashboard.
 */
export function pantallaDeHash(hash: string, esAdmin: boolean): PantallaId {
  const limpio = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? ''
  if (!esPantallaId(limpio)) return PANTALLA_INICIAL
  const meta = PANTALLAS.find((p) => p.id === limpio)
  if (meta?.soloAdmin && !esAdmin) return PANTALLA_INICIAL
  return limpio
}

export function hashDePantalla(id: PantallaId): string {
  return `#/${id}`
}

export function tituloDePantalla(id: PantallaId): string {
  const label = PANTALLAS.find((p) => p.id === id)?.label ?? 'Dashboard'
  return `${label} · ${NOMBRE_APP}`
}
