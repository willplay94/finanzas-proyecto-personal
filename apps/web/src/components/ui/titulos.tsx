import * as React from 'react'

import { cn } from '@/lib/utils'

import { tipografia } from './tipografia'

// Componentes de la escala tipográfica (ver tipografia.ts). Cada uno fija
// la etiqueta semántica correcta: un h1 por pantalla, h2 para secciones,
// h3 para grupos. `className` se fusiona y gana sobre la escala.

type Props<T extends HTMLElement> = React.HTMLAttributes<T>

const TituloPagina = React.forwardRef<HTMLHeadingElement, Props<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h1 ref={ref} className={cn(tipografia.pagina, className)} {...props} />
  ),
)
TituloPagina.displayName = 'TituloPagina'

const TituloSeccion = React.forwardRef<HTMLHeadingElement, Props<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h2 ref={ref} className={cn(tipografia.seccion, className)} {...props} />
  ),
)
TituloSeccion.displayName = 'TituloSeccion'

const TituloGrupo = React.forwardRef<HTMLHeadingElement, Props<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn(tipografia.grupo, className)} {...props} />
  ),
)
TituloGrupo.displayName = 'TituloGrupo'

const Etiqueta = React.forwardRef<HTMLParagraphElement, Props<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn(tipografia.etiqueta, className)} {...props} />
  ),
)
Etiqueta.displayName = 'Etiqueta'

const Cifra = React.forwardRef<HTMLParagraphElement, Props<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn(tipografia.cifra, className)} {...props} />
  ),
)
Cifra.displayName = 'Cifra'

export { TituloPagina, TituloSeccion, TituloGrupo, Etiqueta, Cifra }
