import * as React from 'react'

import { cn } from '@/lib/utils'

import { TooltipPanel } from './tooltip-panel'

// Tooltip sin librerías ni portal. Se muestra con ratón (hover) y con teclado (foco),
// se cierra con Escape sin perder el foco y con blur/mouseleave. El contenido es
// React; el disparador recibe aria-describedby solo mientras el tooltip está visible.
// Riesgo: se posiciona encima del disparador sin detección de bordes; en extremos
// puede salir del contenedor (no se recoloca).

export interface TooltipContexto {
  id: string
  describedBy: string | undefined
}

export interface TooltipProps {
  contenido: React.ReactNode
  children: (contexto: TooltipContexto) => React.ReactNode
  className?: string
}

export function Tooltip({ contenido, children, className }: TooltipProps) {
  const id = React.useId()
  const [abierto, setAbierto] = React.useState(false)

  return (
    <div
      className={cn('relative min-w-0', className)}
      onMouseEnter={() => setAbierto(true)}
      onMouseLeave={() => setAbierto(false)}
      onFocus={() => setAbierto(true)}
      onBlur={() => setAbierto(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setAbierto(false)
      }}
    >
      {children({ id, describedBy: abierto ? id : undefined })}
      {abierto ? (
        <TooltipPanel id={id} className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2">
          {contenido}
        </TooltipPanel>
      ) : null}
    </div>
  )
}
