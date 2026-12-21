import { useCallback, useSyncExternalStore } from 'react'

import { aplicarTema, leerModoOscuro } from '@/lib/tema'

// Estado del tema compartido entre el AppShell y Ajustes: la lógica sigue en
// lib/tema.ts (localStorage + clase .light); este hook solo la expone como store
// para que todos los conmutadores montados se mantengan sincronizados.

const EVENTO = 'finanzas:tema'

function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO, aviso)
  window.addEventListener('storage', aviso)
  return () => {
    window.removeEventListener(EVENTO, aviso)
    window.removeEventListener('storage', aviso)
  }
}

export function useTema() {
  const oscuro = useSyncExternalStore(suscribir, leerModoOscuro, () => true)
  const cambiarTema = useCallback((valor: boolean) => {
    aplicarTema(valor)
    window.dispatchEvent(new Event(EVENTO))
  }, [])
  return { oscuro, cambiarTema }
}
