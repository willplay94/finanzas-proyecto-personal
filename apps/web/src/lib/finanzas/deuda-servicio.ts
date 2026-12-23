import type { SupabaseClient } from '@supabase/supabase-js'

import type { GastoConCuotas } from './deuda.ts'

// Lectura de los gastos con cuotas para la pantalla Deuda: solo lectura,
// paginada (PostgREST limita las filas por respuesta) y sin resultados
// parciales: si cualquier pagina falla se lanza el error.

export const TAM_PAGINA = 1000

export async function cargarGastosConCuotas(
  db: SupabaseClient,
  userId: string,
  tamPagina: number = TAM_PAGINA,
): Promise<GastoConCuotas[]> {
  const todas: GastoConCuotas[] = []
  // Se avanza por las filas realmente recibidas (el servidor puede devolver
  // menos que tamPagina por su max_rows) y solo termina una pagina vacia.
  for (let desde = 0; ; ) {
    const { data, error } = await db
      .from('gastos')
      .select(
        'id, nombre, monto, cuotas, recaudado_pagado, tipo_de_gasto, gastos_con_tarjeta, anio_periodo, mes_periodo, gasto_anual_id',
      )
      .eq('user_id', userId)
      .not('cuotas', 'is', null)
      .order('id')
      .range(desde, desde + tamPagina - 1)
    if (error) throw new Error(`Error cargando gastos con cuotas: ${error.message}`)
    const pagina = (data ?? []) as GastoConCuotas[]
    if (pagina.length === 0) return todas
    todas.push(...pagina)
    desde += pagina.length
  }
}
