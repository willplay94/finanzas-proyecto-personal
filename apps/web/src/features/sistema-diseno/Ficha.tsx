import type { ReactNode } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Etiqueta } from '@/components/ui/titulos'

// Ayudantes de presentación del catálogo: ficha de componente y bloque de ejemplo.
// Solo se componen con primitivas reales de components/ui/.

export function Ficha({
  id,
  titulo,
  uso,
  archivo,
  children,
}: {
  id: string
  titulo: string
  uso: string
  archivo: string
  children: ReactNode
}) {
  return (
    <Card id={id} tabIndex={-1} className="scroll-mt-28 outline-none">
      <CardHeader>
        <CardTitle nivel={3}>{titulo}</CardTitle>
        <CardDescription>{uso}</CardDescription>
        <code className="font-mono text-xs text-muted-foreground">{archivo}</code>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">{children}</CardContent>
    </Card>
  )
}

export function Ejemplo({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Etiqueta>{nombre}</Etiqueta>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}
