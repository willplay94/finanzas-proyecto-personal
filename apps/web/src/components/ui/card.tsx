import * as React from 'react'

import { cn } from '@/lib/utils'

import { tipografia } from './tipografia'

const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('rounded-lg border border-border bg-card text-card-foreground', className)}
      {...props}
    />
  ),
)
Card.displayName = 'Card'

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...props} />
  ),
)
CardHeader.displayName = 'CardHeader'

interface CardTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  /** Nivel de encabezado: 2 = sección (por defecto), 3 = grupo/elemento dentro de una sección. */
  nivel?: 2 | 3
}

// Encabezado de tarjeta con la escala tipográfica (tipografia.ts). Para cifras
// de KPI usa `Cifra`, no CardTitle.
const CardTitle = React.forwardRef<HTMLHeadingElement, CardTitleProps>(
  ({ className, nivel = 2, ...props }, ref) => {
    const Tag = nivel === 3 ? 'h3' : 'h2'
    return (
      <Tag
        ref={ref}
        className={cn(nivel === 3 ? tipografia.grupo : tipografia.seccion, className)}
        {...props}
      />
    )
  },
)
CardTitle.displayName = 'CardTitle'

const CardDescription = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
  ),
)
CardDescription.displayName = 'CardDescription'

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('p-5 pt-0', className)} {...props} />
  ),
)
CardContent.displayName = 'CardContent'

export { Card, CardHeader, CardTitle, CardDescription, CardContent }
