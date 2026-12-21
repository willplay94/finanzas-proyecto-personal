import type { ReactNode } from 'react'

import { tipografia } from './tipografia'

// Campos con etiqueta visible del sistema de diseño.
//  - <Campo etiqueta>: etiqueta envolvente (formularios en modal); el control queda
//    asociado de forma implícita.
//  - <CampoFiltro id etiqueta>: etiqueta overline encima del control (barras de
//    filtros); el control debe llevar el mismo `id`. El nombre accesible es la
//    etiqueta visible: no añadas `aria-label` al control.

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{etiqueta}</span>
      {children}
    </label>
  )
}

export function CampoFiltro({
  id,
  etiqueta,
  children,
}: {
  id: string
  etiqueta: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={tipografia.etiqueta}>
        {etiqueta}
      </label>
      {children}
    </div>
  )
}
