import { createContext, useContext, type MutableRefObject } from 'react'

import type { MesIncompleto } from '@/lib/finanzas/movimientos-servicio'

// Contexto del mes de ESTA sesión que se creó a medias. Vive por encima de las
// pantallas para que sobreviva a la navegación (el aviso persistente sigue ofreciendo
// «Completar el mes» al volver al Dashboard). Se pierde al recargar la página.
// Separado del proveedor para que el fast refresh funcione (ver mes-incompleto.tsx).

export interface ApiMesIncompleto {
  mesIncompleto: MesIncompleto | null
  setMesIncompleto: (mes: MesIncompleto | null) => void
  /** Mensaje del aviso persistente vigente de ese fallo (para poder retirarlo). */
  avisoFalloMes: MutableRefObject<string | null>
}

export const ContextoMesIncompleto = createContext<ApiMesIncompleto | null>(null)

export function useMesIncompleto(): ApiMesIncompleto {
  const api = useContext(ContextoMesIncompleto)
  if (api === null) throw new Error('useMesIncompleto requiere <MesIncompletoProvider> sobre las pantallas.')
  return api
}
