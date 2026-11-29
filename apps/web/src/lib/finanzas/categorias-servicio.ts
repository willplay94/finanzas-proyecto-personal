import type { SupabaseClient } from '@supabase/supabase-js'

import { TABLA_POR_TIPO, USO_POR_TIPO, contarUsos, type TipoCategoria } from './categorias.ts'
import type { Categoria } from './tipos.ts'

// Datos de Ajustes > Categorias, fiel a js/categorias-page.js: se cargan
// todas las categorias (tambien inactivas) con su conteo de uso, renombrar
// propaga en cascada a gastos/ingresos y eliminar reasigna primero.

function lanzarSiError(error: { message: string } | null, contexto: string): void {
  if (error) throw new Error(`${contexto}: ${error.message}`)
}

export interface DatosCategorias {
  gasto: Categoria[]
  ingreso: Categoria[]
  usosGasto: Map<string, number>
  usosIngreso: Map<string, number>
}

export async function cargarDatosCategorias(
  db: SupabaseClient,
  userId: string,
): Promise<DatosCategorias> {
  const [resGasto, resIngreso, resUsoG, resUsoI] = await Promise.all([
    db.from('categorias_gasto').select('*').eq('user_id', userId).order('nombre'),
    db.from('categorias_ingreso').select('*').eq('user_id', userId).order('nombre'),
    db.from('gastos').select('tipo_de_gasto').eq('user_id', userId),
    db.from('ingresos').select('tipo_de_ingreso').eq('user_id', userId),
  ])
  lanzarSiError(resGasto.error, 'Error cargando categorías de gasto')
  lanzarSiError(resIngreso.error, 'Error cargando categorías de ingreso')
  lanzarSiError(resUsoG.error, 'Error contando uso de categorías de gasto')
  lanzarSiError(resUsoI.error, 'Error contando uso de categorías de ingreso')

  return {
    gasto: (resGasto.data ?? []) as Categoria[],
    ingreso: (resIngreso.data ?? []) as Categoria[],
    usosGasto: contarUsos(
      ((resUsoG.data ?? []) as Array<{ tipo_de_gasto: string | null }>).map((r) => r.tipo_de_gasto),
    ),
    usosIngreso: contarUsos(
      ((resUsoI.data ?? []) as Array<{ tipo_de_ingreso: string | null }>).map(
        (r) => r.tipo_de_ingreso,
      ),
    ),
  }
}

async function renombrarUsosCategoria(
  db: SupabaseClient,
  userId: string,
  tipo: TipoCategoria,
  nombreViejo: string,
  nombreNuevo: string,
): Promise<boolean> {
  const meta = USO_POR_TIPO[tipo]
  const { error } = await db
    .from(meta.tabla)
    .update({ [meta.col]: nombreNuevo })
    .eq('user_id', userId)
    .eq(meta.col, nombreViejo)
  return !error
}

export interface ResultadoGuardarCategoria {
  mensaje: string
  cascadaIncompleta: boolean
}

export async function guardarCategoria(
  db: SupabaseClient,
  userId: string,
  tipo: TipoCategoria,
  id: string | null,
  nombre: string,
  color: string,
  nombreAnterior: string | null,
): Promise<ResultadoGuardarCategoria> {
  const tabla = TABLA_POR_TIPO[tipo]
  if (id) {
    const { error } = await db.from(tabla).update({ nombre, color }).eq('id', id)
    lanzarSiError(error, 'Error al actualizar la categoría')
    if (nombreAnterior && nombreAnterior !== nombre) {
      const ok = await renombrarUsosCategoria(db, userId, tipo, nombreAnterior, nombre)
      return ok
        ? {
            mensaje: `Categoría "${nombreAnterior}" → "${nombre}" actualizada en todos los registros`,
            cascadaIncompleta: false,
          }
        : {
            mensaje: 'Categoría renombrada, pero algunos registros no se actualizaron',
            cascadaIncompleta: true,
          }
    }
    return { mensaje: 'Categoría actualizada', cascadaIncompleta: false }
  }

  const { error } = await db
    .from(tabla)
    .insert({ user_id: userId, nombre, color, activa: true })
  lanzarSiError(error, 'Error al crear la categoría')
  return { mensaje: 'Categoría creada', cascadaIncompleta: false }
}

export async function cambiarActivaCategoria(
  db: SupabaseClient,
  tipo: TipoCategoria,
  id: string,
  activa: boolean,
): Promise<void> {
  const { error } = await db
    .from(TABLA_POR_TIPO[tipo])
    .update({ activa })
    .eq('id', id)
  lanzarSiError(error, 'Error al cambiar el estado')
}

// Si hay registros usando la categoria se reasignan primero (a otra
// categoria o a sin-categoria); si la reasignacion falla no se elimina.
export async function eliminarCategoria(
  db: SupabaseClient,
  userId: string,
  tipo: TipoCategoria,
  id: string,
  nombre: string,
  destino: string | null,
  conteo: number,
): Promise<void> {
  const meta = USO_POR_TIPO[tipo]
  if (conteo > 0) {
    const { error } = await db
      .from(meta.tabla)
      .update({ [meta.col]: destino })
      .eq('user_id', userId)
      .eq(meta.col, nombre)
    if (error) {
      throw new Error('Error al reasignar los registros. No se eliminó la categoría.')
    }
  }
  const { error } = await db.from(TABLA_POR_TIPO[tipo]).delete().eq('id', id)
  lanzarSiError(error, 'Error al eliminar la categoría')
}
