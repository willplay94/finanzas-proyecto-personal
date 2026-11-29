import type { SupabaseClient } from '@supabase/supabase-js'

import type { Tarjeta } from './tipos.ts'

// CRUD de tarjetas, fiel a js/tarjetas-page.js: crear con activa=true,
// eliminar es baja logica (activa=false) y al renombrar se actualizan
// en cascada gastos y config_gastos_fijos.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

async function renombrarUsosTarjeta(
  db: SupabaseClient,
  userId: string,
  nombreViejo: string,
  nombreNuevo: string,
): Promise<boolean> {
  const [resGastos, resConfig] = await Promise.all([
    db
      .from('gastos')
      .update({ gastos_con_tarjeta: nombreNuevo })
      .eq('user_id', userId)
      .eq('gastos_con_tarjeta', nombreViejo),
    db
      .from('config_gastos_fijos')
      .update({ gastos_con_tarjeta: nombreNuevo })
      .eq('user_id', userId)
      .eq('gastos_con_tarjeta', nombreViejo),
  ])
  return !resGastos.error && !resConfig.error
}

export interface ResultadoGuardarTarjeta {
  mensaje: string
  cascadaIncompleta: boolean
}

export async function guardarTarjeta(
  db: SupabaseClient,
  userId: string,
  id: string | null,
  nombre: string,
  diaCorte: number,
  nombreAnterior: string | null,
): Promise<ResultadoGuardarTarjeta> {
  if (id) {
    const { error } = await db
      .from('tarjetas')
      .update({ nombre, dia_corte: diaCorte })
      .eq('id', id)
    lanzarSiError(error, 'Error al actualizar tarjeta')

    if (nombreAnterior && nombreAnterior !== nombre) {
      const ok = await renombrarUsosTarjeta(db, userId, nombreAnterior, nombre)
      return ok
        ? {
            mensaje: `Tarjeta "${nombreAnterior}" → "${nombre}" actualizada en todos los registros`,
            cascadaIncompleta: false,
          }
        : {
            mensaje: 'Tarjeta renombrada, pero algunos registros no se actualizaron',
            cascadaIncompleta: true,
          }
    }
    return { mensaje: 'Tarjeta actualizada', cascadaIncompleta: false }
  }

  const { error } = await db
    .from('tarjetas')
    .insert({ user_id: userId, nombre, dia_corte: diaCorte, activa: true })
  if (error) {
    const codigo = (error as { code?: string }).code
    if (codigo === '23505') throw new Error('Ya existe una tarjeta con ese nombre')
    lanzarSiError(error, 'Error al crear tarjeta')
  }
  return { mensaje: 'Tarjeta creada', cascadaIncompleta: false }
}

export async function eliminarTarjeta(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from('tarjetas').update({ activa: false }).eq('id', id)
  lanzarSiError(error, 'Error al eliminar tarjeta')
}

export type { Tarjeta }
