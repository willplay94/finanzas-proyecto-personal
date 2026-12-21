import { CATEGORIA_GASTO_ANUAL } from './anuales.ts'
import { NOMBRES_CATEGORIA_SUSCRIPCION } from './deuda.ts'
import type { Categoria } from './tipos.ts'

// Logica pura de Ajustes (categorias y cuenta), fiel a
// js/categorias-page.js y js/mi-cuenta.js.

export type TipoCategoria = 'gasto' | 'ingreso'

export const TABLA_POR_TIPO: Record<TipoCategoria, string> = {
  gasto: 'categorias_gasto',
  ingreso: 'categorias_ingreso',
}

export const USO_POR_TIPO: Record<TipoCategoria, { tabla: string; col: string }> = {
  gasto: { tabla: 'gastos', col: 'tipo_de_gasto' },
  ingreso: { tabla: 'ingresos', col: 'tipo_de_ingreso' },
}

// Categorias que usan otros flujos (Gastos anuales, Control de deuda):
// no se pueden editar, eliminar ni desactivar. Solo aplica a gasto.
const CATEGORIAS_SISTEMA_GASTO: readonly string[] = [
  CATEGORIA_GASTO_ANUAL.toLowerCase(),
  ...NOMBRES_CATEGORIA_SUSCRIPCION,
]

export function esCategoriaSistema(nombre: string | null, tipo: TipoCategoria): boolean {
  if (!nombre) return false
  const lista = tipo === 'gasto' ? CATEGORIAS_SISTEMA_GASTO : []
  return lista.includes(nombre.trim().toLowerCase())
}

export function contarUsos(valores: ReadonlyArray<string | null>): Map<string, number> {
  const mapa = new Map<string, number>()
  for (const v of valores) {
    if (!v) continue
    mapa.set(v, (mapa.get(v) ?? 0) + 1)
  }
  return mapa
}

export function etiquetaUso(conteo: number, tipo: TipoCategoria): string {
  if (conteo === 0) return 'Sin uso'
  const sustantivo = tipo === 'gasto' ? 'gasto' : 'ingreso'
  return `${conteo} ${conteo === 1 ? sustantivo : sustantivo + 's'}`
}

export function validarCategoria(
  nombre: string,
  existentes: readonly Categoria[],
  idActual: string | null,
): string | null {
  const limpio = nombre.trim()
  if (!limpio) return 'El nombre es obligatorio'
  const duplicada = existentes.some(
    (c) => c.nombre.toLowerCase() === limpio.toLowerCase() && c.id !== idActual,
  )
  return duplicada ? 'Ya existe una categoría con ese nombre' : null
}

// -- Mi cuenta: mismas validaciones que js/mi-cuenta.js --

export function validarNombreUsuario(nombre: string): string | null {
  const limpio = nombre.trim()
  if (!limpio) return 'Escribe tu nombre.'
  if (limpio.length > 60) return 'Máximo 60 caracteres.'
  return null
}

export function nombreMostrado(nombreMetadata: string | null, email: string): string {
  return nombreMetadata || email.split('@')[0] || ''
}

export function validarCambioContrasena(
  actual: string,
  nueva: string,
  repetir: string,
): string | null {
  if (!actual) return 'Escribe tu contraseña actual.'
  if (!nueva || nueva.length < 6) {
    return 'La nueva contraseña debe tener al menos 6 caracteres.'
  }
  if (nueva !== repetir) return 'La nueva contraseña y su repetición no coinciden.'
  if (nueva === actual) return 'La nueva contraseña tiene que ser distinta de la actual.'
  return null
}
