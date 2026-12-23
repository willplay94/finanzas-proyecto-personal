import type { SupabaseClient } from '@supabase/supabase-js'

import type { GastoFijoConfig } from './tipos.ts'

// Base de datos en memoria mínima para las pruebas de los servicios (no es una
// prueba). Imita lo que usan los servicios: from().select/insert/update/delete
// con eq/in/order, resultados {data,error} y fallos inyectables. No toca
// Supabase real. Respeta `order()`, un update manda la fila al final (como un
// heap de Postgres) y en modo 'invertido' las consultas sin `order` devuelven
// las filas al revés, para demostrar que el resultado no depende del orden.

export type Fila = Record<string, unknown>

export class BdMemoria {
  tablas: Record<string, Fila[]> = {
    periodos: [],
    gastos: [],
    ingresos: [],
    config_gastos_fijos: [],
    config_ingresos_fijos: [],
    gastos_anuales_plan: [],
  }
  /** Fallos por "tabla.operacion" que se consumen una sola vez. */
  fallos = new Set<string>()
  /** Fallo en la n-ésima llamada (1 = la primera) a "tabla.operacion"; el resto sí funcionan. */
  fallaEnLlamada = new Map<string, number>()
  llamadas = new Map<string, number>()
  /** 'invertido': las consultas sin order() devuelven las filas al revés. */
  modo: 'insercion' | 'invertido' = 'insercion'
  /** Se ejecuta una vez justo antes del próximo delete de esa tabla (otra pestaña). */
  antesDeBorrar = new Map<string, () => void>()
  /** Simula el max_rows del servidor: tope de filas por respuesta de select. */
  maxFilas: number | null = null
  private seq = 0

  from(tabla: string) {
    return new Consulta(this, tabla)
  }

  nuevoId(): string {
    return `id-${++this.seq}`
  }

  cliente(): SupabaseClient {
    return this as unknown as SupabaseClient
  }
}

class Consulta implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
  private filtros: Array<(f: Fila) => boolean> = []
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: Fila | Fila[] | null = null
  private devolver = false
  private orden: Array<{ col: string; asc: boolean }> = []
  private rango: [number, number] | null = null

  private bd: BdMemoria
  private tabla: string

  constructor(bd: BdMemoria, tabla: string) {
    this.bd = bd
    this.tabla = tabla
  }

  select() {
    if (this.op === 'insert' || this.op === 'delete') this.devolver = true
    return this
  }
  insert(p: Fila | Fila[]) {
    this.op = 'insert'
    this.payload = p
    return this
  }
  update(p: Fila) {
    this.op = 'update'
    this.payload = p
    return this
  }
  delete() {
    this.op = 'delete'
    return this
  }
  eq(col: string, val: unknown) {
    this.filtros.push((f) => f[col] === val)
    return this
  }
  in(col: string, vals: unknown[]) {
    this.filtros.push((f) => vals.includes(f[col]))
    return this
  }
  not(col: string, operador: string, val: unknown) {
    if (operador === 'is' && val === null) this.filtros.push((f) => f[col] != null)
    else throw new Error(`not(${operador}) no soportado en BdMemoria`)
    return this
  }
  range(desde: number, hasta: number) {
    this.rango = [desde, hasta]
    return this
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orden.push({ col, asc: opts?.ascending !== false })
    return this
  }

  then<R1, R2>(
    ok?: ((v: { data: unknown; error: { message: string } | null }) => R1 | PromiseLike<R1>) | null,
    ko?: ((e: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve(this.ejecutar()).then(ok, ko)
  }

  private ejecutar(): { data: unknown; error: { message: string } | null } {
    const clave = `${this.tabla}.${this.op}`
    if (this.bd.fallos.delete(clave)) return { data: null, error: { message: `fallo simulado ${clave}` } }
    const n = (this.bd.llamadas.get(clave) ?? 0) + 1
    this.bd.llamadas.set(clave, n)
    if (this.bd.fallaEnLlamada.get(clave) === n) {
      return { data: null, error: { message: `fallo simulado ${clave} (llamada ${n})` } }
    }
    const filas = this.bd.tablas[this.tabla]
    if (!filas) return { data: null, error: { message: `tabla ${this.tabla}` } }
    const coincide = (f: Fila) => this.filtros.every((fn) => fn(f))
    if (this.op === 'insert') {
      const lote = Array.isArray(this.payload) ? this.payload : [this.payload as Fila]
      const nuevas = lote.map((p) => ({ id: this.bd.nuevoId(), ...p }))
      filas.push(...nuevas)
      return { data: this.devolver ? nuevas : null, error: null }
    }
    if (this.op === 'update') {
      const tocadas = filas.filter(coincide)
      for (const f of tocadas) Object.assign(f, this.payload)
      // La fila actualizada pasa al final, como en un heap de Postgres.
      this.bd.tablas[this.tabla] = [...filas.filter((f) => !tocadas.includes(f)), ...tocadas]
      return { data: null, error: null }
    }
    if (this.op === 'delete') {
      const antes = this.bd.antesDeBorrar.get(this.tabla)
      if (antes) {
        this.bd.antesDeBorrar.delete(this.tabla)
        antes()
      }
      const filas = this.bd.tablas[this.tabla]!
      const borradas = filas.filter(coincide)
      this.bd.tablas[this.tabla] = filas.filter((f) => !coincide(f))
      return { data: this.devolver ? borradas.map((f) => ({ id: f.id })) : null, error: null }
    }
    let resultado = filas.filter(coincide).map((f) => ({ ...f }))
    if (this.orden.length > 0) {
      resultado.sort((a, b) => {
        for (const { col, asc } of this.orden) {
          const x = a[col] as string | number
          const y = b[col] as string | number
          if (x < y) return asc ? -1 : 1
          if (x > y) return asc ? 1 : -1
        }
        return 0
      })
    } else if (this.bd.modo === 'invertido') {
      resultado = resultado.reverse()
    }
    if (this.rango) resultado = resultado.slice(this.rango[0], this.rango[1] + 1)
    if (this.bd.maxFilas !== null) resultado = resultado.slice(0, this.bd.maxFilas)
    return { data: resultado, error: null }
  }
}

export const USER = 'u1'

export function config(id: string, nombre: string, cuotas: string | null, extra: Partial<GastoFijoConfig> = {}): Fila {
  return {
    id,
    user_id: USER,
    nombre,
    monto: 100000,
    tipo_de_gasto: 'Servicios',
    gastos_con_tarjeta: null,
    cuotas,
    prioridad: 'Media',
    ...extra,
  }
}

export const datosCelular = {
  nombre: 'Celular',
  monto: 100000,
  tipo_de_gasto: 'Servicios',
  gasto_fijo_variable: 'Fijo' as const,
  gastos_con_tarjeta: '',
  cuotas: '1/6',
  prioridad: 'Media',
  fecha_gasto: '2026-12-05',
}
