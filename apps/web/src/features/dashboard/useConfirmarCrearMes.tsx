import { useCallback } from 'react'

import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { evaluarMesNuevo } from '@/lib/finanzas/nuevo-mes'
import { nombreMes } from '@/lib/finanzas/periodo'
import type { Periodo } from '@/lib/finanzas/tipos'

// Pregunta única para CUALQUIER camino que vaya a crear un período (crear o editar un
// gasto o un ingreso). Usa evaluarMesNuevo(): mes normal → pregunta simple; mes anterior
// al último período → advertencia destacada de que las cuotas avanzarán una vez más y
// quedarán adelantadas (botón destructivo «Crear de todos modos»); hueco → una nota.
// Devuelve true si el usuario confirma; si cancela, quien la llama no guarda nada.
export function useConfirmarCrearMes(periodos: readonly Periodo[]): (anio: number, mes: number) => Promise<boolean> {
  const confirmar = useConfirmacion()
  return useCallback(
    (anio, mes) => {
      const evaluacion = evaluarMesNuevo(periodos, anio, mes)
      const ultimo = evaluacion.ultimo ? `${nombreMes(evaluacion.ultimo.mes)} ${evaluacion.ultimo.anio}` : ''
      const anterior = evaluacion.tipo === 'anterior'
      return confirmar({
        titulo: `¿Crear el mes ${nombreMes(mes)} ${anio}?`,
        descripcion: (
          <div className="flex flex-col gap-2">
            {anterior && (
              <p className="font-medium text-destructive">
                Este mes es anterior a tu último período ({ultimo}). Al crearlo, tus cuotas avanzarán una vez más y
                quedarán un mes adelantadas.
              </p>
            )}
            {evaluacion.tipo === 'hueco' && (
              <p>
                Se salta {evaluacion.mesesSaltados} {evaluacion.mesesSaltados === 1 ? 'mes' : 'meses'} desde tu último
                período ({ultimo}). Los meses intermedios quedarán sin crear.
              </p>
            )}
            <p>Se duplican tus fijos y avanzan las cuotas.</p>
          </div>
        ),
        textoConfirmar: anterior ? 'Crear de todos modos' : 'Crear mes',
        destructivo: anterior,
      })
    },
    [periodos, confirmar],
  )
}
