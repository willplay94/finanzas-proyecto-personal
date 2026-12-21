import { cn } from '@/lib/utils'

// Barra de progreso del sistema de diseño (sin dependencia nueva).
export function Progress({
  valor,
  className,
  etiqueta,
}: {
  valor: number
  className?: string
  etiqueta?: string
}) {
  const porcentaje = Math.max(0, Math.min(valor, 100))
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(porcentaje)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={etiqueta}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-secondary', className)}
    >
      <div
        className="h-full rounded-full bg-primary-fondo transition-all motion-reduce:transition-none"
        style={{ width: `${porcentaje}%` }}
      />
    </div>
  )
}
