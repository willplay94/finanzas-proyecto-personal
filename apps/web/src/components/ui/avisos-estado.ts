import type { VarianteAviso } from './use-aviso.ts'

// Estado puro de los avisos flotantes (ver aviso.tsx): separado del componente para
// poder probarlo con `node --test`. Los avisos PERSISTENTES (los que el usuario debe
// leer: «otra compra», fijos repetidos, errores del mes) no se cierran solos, no los
// borra `limpiar()` al empezar otra acción y no se descartan nunca por haber demasiados.

export interface AvisoItem {
  id: number
  variante: VarianteAviso
  mensaje: string
  persistente: boolean
}

export interface CambioAvisos {
  items: AvisoItem[]
  /** Avisos que dejan de estar visibles (para cancelar sus temporizadores). */
  quitados: AvisoItem[]
}

export function agregarAviso(previos: readonly AvisoItem[], nuevo: AvisoItem, maximo: number): CambioAvisos {
  // Un aviso idéntico ya visible se sustituye (reinicia su temporizador).
  const quitados = previos.filter((a) => a.variante === nuevo.variante && a.mensaje === nuevo.mensaje)
  const items = previos.filter((a) => !quitados.includes(a))
  items.push(nuevo)
  // Solo se descartan transitorios (el más antiguo primero, nunca el recién llegado):
  // un persistente es algo que el usuario debe leer y solo se va con su botón de
  // cerrar, así que si todos lo son el máximo se supera antes que perder uno.
  while (items.length > maximo) {
    const i = items.findIndex((a, pos) => !a.persistente && pos < items.length - 1)
    if (i === -1) break
    quitados.push(...items.splice(i, 1))
  }
  return { items, quitados }
}

/** Retira el aviso (persistente o no) con ese mensaje exacto, p. ej. al resolverse lo que anunciaba. */
export function sinAvisoConMensaje(previos: readonly AvisoItem[], mensaje: string): CambioAvisos {
  return { items: previos.filter((a) => a.mensaje !== mensaje), quitados: previos.filter((a) => a.mensaje === mensaje) }
}

export function sinTransitorios(previos: readonly AvisoItem[]): CambioAvisos {
  return { items: previos.filter((a) => a.persistente), quitados: previos.filter((a) => !a.persistente) }
}
