import * as React from 'react'

import { cn } from '@/lib/utils'

import { anilloFoco } from './foco'

// Select nativo del sistema de diseño (sin dependencia nueva): mismas
// clases/token que Input para que formularios y selectores se vean iguales.
// `select-nativo` (index.css) pinta las opciones con --popover: sin él, con
// bg-transparent la lista nativa salía blanca sobre texto claro en tema oscuro.
const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'select-nativo flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
      anilloFoco,
      className,
    )}
    {...props}
  />
))
NativeSelect.displayName = 'NativeSelect'

export { NativeSelect }
