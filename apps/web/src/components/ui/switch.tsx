import { cn } from '@/lib/utils'

import { anilloFoco } from './foco'

// Interruptor del sistema de diseño (boton role=switch, sin dependencia).
export function Switch({
  activo,
  onCambiar,
  etiqueta,
  deshabilitado = false,
}: {
  activo: boolean
  onCambiar: (valor: boolean) => void
  etiqueta: string
  deshabilitado?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={() => onCambiar(!activo)}
      className={cn(
        'inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
        anilloFoco,
        activo ? 'bg-primary-fondo' : 'bg-input',
      )}
    >
      <span
        className={cn(
          'block size-4 rounded-full bg-card shadow transition-transform motion-reduce:transition-none',
          activo ? 'translate-x-5' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}
