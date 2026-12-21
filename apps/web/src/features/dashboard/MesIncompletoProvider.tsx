import { useMemo, useRef, useState, type ReactNode } from 'react'

import type { MesIncompleto } from '@/lib/finanzas/movimientos-servicio'

import { ContextoMesIncompleto } from './use-mes-incompleto.ts'

export function MesIncompletoProvider({ children }: { children: ReactNode }) {
  const [mesIncompleto, setMesIncompleto] = useState<MesIncompleto | null>(null)
  const avisoFalloMes = useRef<string | null>(null)
  const valor = useMemo(() => ({ mesIncompleto, setMesIncompleto, avisoFalloMes }), [mesIncompleto])
  return <ContextoMesIncompleto.Provider value={valor}>{children}</ContextoMesIncompleto.Provider>
}
