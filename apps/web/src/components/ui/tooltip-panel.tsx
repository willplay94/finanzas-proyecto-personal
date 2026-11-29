import * as React from 'react'

import { cn } from '@/lib/utils'

// Presentación compartida de los tooltips: panel role="tooltip", sin eventos de ratón.
// El posicionamiento lo decide quien lo usa (className/style).
export function TooltipPanel({
  id,
  className,
  style,
  children,
}: {
  id: string
  className?: string
  style?: React.CSSProperties
  children: React.ReactNode
}) {
  return (
    <div
      role="tooltip"
      id={id}
      style={style}
      className={cn(
        'pointer-events-none z-50 w-max max-w-56 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md',
        className,
      )}
    >
      {children}
    </div>
  )
}
