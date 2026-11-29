import { parsearCuotas } from './cuotas.ts'
import type { GastoFijoConfig, IngresoFijoConfig, Periodo } from './tipos.ts'

// Capa de calculo de Analytics portada fielmente de js/datos-graficos.js,
// sobre datos explicitos (sin cache global). No incluye obtenerAgregadosIA:
// la IA esta desmontada y analytics calcula todo localmente.

export const PERIODOS_CARGA_ANALYTICS = 24
export const PERIODOS_CALC_ANALYTICS = 12

export const MES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export const COLORES_CATEGORIAS = [
  '#3B82F6', '#A78BFA', '#F59E0B', '#F43F5E', '#10B981',
  '#93C5FD', '#FACC15', '#1D4ED8', '#A855F7', '#EC4899',
  '#14B8A6', '#52525B',
]

export function colorCategoria(index: number): string {
  return COLORES_CATEGORIAS[index % COLORES_CATEGORIAS.length] ?? '#3B82F6'
}

export interface PeriodoHistorico extends Periodo {
  key: string
  label: string
}

export interface GastoHistorico {
  nombre: string
  monto: number
  tipo_de_gasto: string | null
  gasto_fijo_variable: string
  gastos_con_tarjeta: string | null
  cuotas: string | null
  mes_periodo: number
  anio_periodo: number
}

export interface IngresoHistorico {
  nombre: string
  monto: number
  mes_periodo: number
  anio_periodo: number
}

export interface DatosHistoricos {
  /** En orden cronologico ascendente. */
  periodos: PeriodoHistorico[]
  gastos: GastoHistorico[]
  ingresos: IngresoHistorico[]
  configGastosFijos: GastoFijoConfig[]
  configIngresosFijos: IngresoFijoConfig[]
}

export function clavePeriodo(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, '0')}`
}

export function etiquetaPeriodo(anio: number, mes: number): string {
  return `${MES_CORTO[mes - 1]} ${String(anio).slice(2)}`
}

export function normalizarNombre(s: string | null): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function gastosDe(d: DatosHistoricos, p: Periodo): GastoHistorico[] {
  return d.gastos.filter((g) => g.anio_periodo === p.anio && g.mes_periodo === p.mes)
}

function ingresosDe(d: DatosHistoricos, p: Periodo): IngresoHistorico[] {
  return d.ingresos.filter((i) => i.anio_periodo === p.anio && i.mes_periodo === p.mes)
}

function suma(arr: ReadonlyArray<{ monto: number }>): number {
  return arr.reduce((s, r) => s + Number(r.monto || 0), 0)
}

function ultimos(d: DatosHistoricos, n: number): PeriodoHistorico[] {
  return d.periodos.slice(-n)
}

export interface FilaSerie extends PeriodoHistorico {
  ingresos: number
  gastos: number
  balance: number
  acumulado: number
  tasaAhorro: number | null
}

// El acumulado se calcula sobre TODOS los periodos cargados y luego se
// recorta: la primera fila devuelta no reinicia en 0.
export function serieMensual(d: DatosHistoricos, n = PERIODOS_CALC_ANALYTICS): FilaSerie[] {
  let acumulado = 0
  const full = d.periodos.map((p) => {
    const ing = suma(ingresosDe(d, p))
    const gas = suma(gastosDe(d, p))
    const bal = ing - gas
    acumulado += bal
    return {
      ...p,
      ingresos: ing,
      gastos: gas,
      balance: bal,
      acumulado,
      tasaAhorro: ing > 0 ? (bal / ing) * 100 : null,
    }
  })
  return full.slice(-n)
}

export interface ValorCategorizado {
  label: string
  value: number
  color: string
}

export function gastosPorCategoria(
  d: DatosHistoricos,
  periodos: readonly Periodo[],
  top = 0,
): ValorCategorizado[] {
  const map = new Map<string, number>()
  for (const p of periodos) {
    for (const g of gastosDe(d, p)) {
      const k = g.tipo_de_gasto || 'Sin categoría'
      map.set(k, (map.get(k) ?? 0) + Number(g.monto || 0))
    }
  }
  let entries = [...map.entries()].sort((a, b) => b[1] - a[1])
  if (top > 0) entries = entries.slice(0, top)
  return entries.map(([label, value], i) => ({ label, value, color: colorCategoria(i) }))
}

export interface FilaRanking extends ValorCategorizado {
  promedio: number
  actual: number
  anterior: number
  deltaPct: number | null
  esNuevo: boolean
}

export function rankingCategorias(
  d: DatosHistoricos,
  n = PERIODOS_CALC_ANALYTICS,
  top = 5,
): FilaRanking[] {
  const ultN = ultimos(d, n)
  if (!ultN.length) return []
  const totales = new Map<string, number>()
  for (const p of ultN) {
    for (const g of gastosDe(d, p)) {
      const k = g.tipo_de_gasto || 'Sin categoría'
      totales.set(k, (totales.get(k) ?? 0) + Number(g.monto || 0))
    }
  }
  const actual = d.periodos[d.periodos.length - 1]
  const anterior = d.periodos.length >= 2 ? d.periodos[d.periodos.length - 2] : undefined
  const porPeriodo = (p: Periodo | undefined) => {
    const m = new Map<string, number>()
    if (p) {
      for (const g of gastosDe(d, p)) {
        const k = g.tipo_de_gasto || 'Sin categoría'
        m.set(k, (m.get(k) ?? 0) + Number(g.monto || 0))
      }
    }
    return m
  }
  const catActual = porPeriodo(actual)
  const catAnterior = porPeriodo(anterior)

  return [...totales.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([cat, total], i) => {
      const cur = catActual.get(cat) ?? 0
      const prev = catAnterior.get(cat) ?? 0
      let deltaPct: number | null = null
      let esNuevo = false
      if (anterior) {
        if (prev === 0 && cur > 0) esNuevo = true
        else if (prev > 0 && cur !== prev) deltaPct = ((cur - prev) / prev) * 100
      }
      return {
        label: cat,
        value: total,
        color: colorCategoria(i),
        promedio: total / ultN.length,
        actual: cur,
        anterior: prev,
        deltaPct,
        esNuevo,
      }
    })
}

export interface DatasetApilado {
  label: string
  data: number[]
  color: string
}

export function barrasApiladasCategorias(
  d: DatosHistoricos,
  nMeses = 6,
  top = 6,
): { labels: string[]; datasets: DatasetApilado[] } {
  const periodos = ultimos(d, nMeses)
  if (!periodos.length) return { labels: [], datasets: [] }
  const totales = new Map<string, number>()
  for (const p of periodos) {
    for (const g of gastosDe(d, p)) {
      const k = g.tipo_de_gasto || 'Sin categoría'
      totales.set(k, (totales.get(k) ?? 0) + Number(g.monto || 0))
    }
  }
  const topCats = [...totales.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map((e) => e[0])

  const datasets: DatasetApilado[] = topCats.map((cat, i) => ({
    label: cat,
    data: periodos.map((p) =>
      suma(gastosDe(d, p).filter((g) => (g.tipo_de_gasto || 'Sin categoría') === cat)),
    ),
    color: colorCategoria(i),
  }))
  const otras = periodos.map((p) =>
    suma(gastosDe(d, p).filter((g) => !topCats.includes(g.tipo_de_gasto || 'Sin categoría'))),
  )
  if (otras.some((v) => v > 0)) datasets.push({ label: 'Otras', data: otras, color: '#52525B' })
  return { labels: periodos.map((p) => p.label), datasets }
}

export function tarjetaVsEfectivo(
  d: DatosHistoricos,
  periodos: readonly Periodo[],
): ValorCategorizado[] {
  let tarjeta = 0
  let efectivo = 0
  for (const p of periodos) {
    for (const g of gastosDe(d, p)) {
      if (g.gastos_con_tarjeta) tarjeta += Number(g.monto || 0)
      else efectivo += Number(g.monto || 0)
    }
  }
  return [
    { label: 'Tarjeta', value: tarjeta, color: '#3B82F6' },
    { label: 'Efectivo', value: efectivo, color: '#A78BFA' },
  ]
}

export function fijoVsVariable(
  d: DatosHistoricos,
  periodos: readonly Periodo[],
): ValorCategorizado[] {
  let fijos = 0
  let variables = 0
  for (const p of periodos) {
    for (const g of gastosDe(d, p)) {
      if (g.gasto_fijo_variable === 'Fijo') fijos += Number(g.monto || 0)
      else variables += Number(g.monto || 0)
    }
  }
  return [
    { label: 'Fijos', value: fijos, color: '#3B82F6' },
    { label: 'Variables', value: variables, color: '#A78BFA' },
  ]
}

export interface KpisAnalytics {
  proyeccion: {
    valor: number
    ingresosFijos: number
    gastosFijos: number
    promVariables: number
    suficienteHistoria: boolean
  }
  tasaAhorroProm: number | null
  gastoPromMensual: number
  categoriaLider: { label: string; value: number } | null
}

export function kpisAnalytics(d: DatosHistoricos): KpisAnalytics {
  const ultimos12 = serieMensual(d, PERIODOS_CALC_ANALYTICS)
  const ingFijos = suma(d.configIngresosFijos)
  const gasFijos = suma(d.configGastosFijos)
  const ult3 = ultimos(d, 3)
  const promVariables = ult3.length
    ? ult3.reduce(
        (s, p) => s + suma(gastosDe(d, p).filter((g) => g.gasto_fijo_variable === 'Variable')),
        0,
      ) / ult3.length
    : 0

  const conTasa = ultimos12.filter((s) => s.tasaAhorro !== null)
  const conMovimiento = ultimos12.filter((s) => s.gastos > 0)

  const porCat = new Map<string, number>()
  for (const p of ultimos(d, PERIODOS_CALC_ANALYTICS)) {
    for (const g of gastosDe(d, p)) {
      const k = g.tipo_de_gasto || 'Sin categoría'
      porCat.set(k, (porCat.get(k) ?? 0) + Number(g.monto || 0))
    }
  }
  const lider = [...porCat.entries()].sort((a, b) => b[1] - a[1])[0]

  return {
    proyeccion: {
      valor: ingFijos - (gasFijos + promVariables),
      ingresosFijos: ingFijos,
      gastosFijos: gasFijos,
      promVariables,
      suficienteHistoria: d.periodos.length >= 3,
    },
    tasaAhorroProm: conTasa.length
      ? conTasa.reduce((s, x) => s + (x.tasaAhorro ?? 0), 0) / conTasa.length
      : null,
    gastoPromMensual: conMovimiento.length
      ? conMovimiento.reduce((s, x) => s + x.gastos, 0) / conMovimiento.length
      : 0,
    categoriaLider: lider ? { label: lider[0], value: lider[1] } : null,
  }
}

export interface FilaComparativa {
  cat: string
  color: string
  cur: number
  prev: number
  deltaPct: number | null
  esNuevo: boolean
}

export function comparativa(d: DatosHistoricos): FilaComparativa[] | null {
  if (d.periodos.length < 2) return null
  const actual = d.periodos[d.periodos.length - 1]!
  const anterior = d.periodos[d.periodos.length - 2]!
  const porPeriodo = (p: Periodo) => {
    const m = new Map<string, number>()
    for (const g of gastosDe(d, p)) {
      const k = g.tipo_de_gasto || 'Sin categoría'
      m.set(k, (m.get(k) ?? 0) + Number(g.monto || 0))
    }
    return m
  }
  const catActual = porPeriodo(actual)
  const catAnterior = porPeriodo(anterior)
  const cats = [...new Set([...catActual.keys(), ...catAnterior.keys()])]
    .map((c) => ({ cat: c, cur: catActual.get(c) ?? 0, prev: catAnterior.get(c) ?? 0 }))
    .sort((a, b) => b.cur - a.cur)
  return cats.map(({ cat, cur, prev }, i) => {
    const delta = cur - prev
    let deltaPct: number | null = null
    let esNuevo = false
    if (prev === 0 && cur > 0) esNuevo = true
    else if (prev > 0 && delta !== 0) deltaPct = (delta / prev) * 100
    return { cat, color: colorCategoria(i), cur, prev, deltaPct, esNuevo }
  })
}

export function historico(d: DatosHistoricos, n = PERIODOS_CALC_ANALYTICS): FilaSerie[] {
  return serieMensual(d, n).slice().reverse()
}

export interface FilaTopGasto {
  nombre: string
  monto: number
  categoria: string
  cuotas: string | null
  label: string
}

export function topGastos(
  d: DatosHistoricos,
  n = PERIODOS_CALC_ANALYTICS,
  top = 10,
): FilaTopGasto[] {
  const keys = new Set(ultimos(d, n).map((p) => p.key))
  return d.gastos
    .filter((g) => keys.has(clavePeriodo(g.anio_periodo, g.mes_periodo)))
    .slice()
    .sort((a, b) => Number(b.monto) - Number(a.monto))
    .slice(0, top)
    .map((g) => ({
      nombre: g.nombre,
      monto: Number(g.monto),
      categoria: g.tipo_de_gasto || 'Sin categoría',
      cuotas: g.cuotas || null,
      label: etiquetaPeriodo(g.anio_periodo, g.mes_periodo),
    }))
}

interface GrupoNombre {
  nombre: string
  items: GastoHistorico[]
  periodos: Set<string>
  conCuotas: boolean
  total: number
  count: number
  meses: number
  promedio: number
}

function gruposPorNombre(d: DatosHistoricos): GrupoNombre[] {
  const keys = new Set(ultimos(d, PERIODOS_CALC_ANALYTICS).map((p) => p.key))
  const map = new Map<string, GrupoNombre>()
  for (const g of d.gastos) {
    if (!keys.has(clavePeriodo(g.anio_periodo, g.mes_periodo))) continue
    const k = normalizarNombre(g.nombre)
    if (!k) continue
    let grp = map.get(k)
    if (!grp) {
      grp = { nombre: g.nombre, items: [], periodos: new Set(), conCuotas: false, total: 0, count: 0, meses: 0, promedio: 0 }
      map.set(k, grp)
    }
    grp.items.push(g)
    grp.periodos.add(clavePeriodo(g.anio_periodo, g.mes_periodo))
    if (g.cuotas) grp.conCuotas = true
  }
  return [...map.values()].map((grp) => {
    const total = suma(grp.items)
    return { ...grp, total, count: grp.items.length, meses: grp.periodos.size, promedio: total / grp.items.length }
  })
}

function tendenciaGrupo(grp: GrupoNombre): number | null {
  const porMes = new Map<string, number[]>()
  for (const g of grp.items) {
    const k = clavePeriodo(g.anio_periodo, g.mes_periodo)
    const arr = porMes.get(k) ?? []
    arr.push(Number(g.monto || 0))
    porMes.set(k, arr)
  }
  const keys = [...porMes.keys()].sort()
  if (keys.length < 2) return null
  const prom = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length
  const primero = prom(porMes.get(keys[0]!)!)
  const ultimo = prom(porMes.get(keys[keys.length - 1]!)!)
  if (primero === 0) return null
  return ((ultimo - primero) / primero) * 100
}

export interface FilaRecurrente {
  nombre: string
  meses: number
  promedio: number
  total: number
  tendenciaPct: number | null
  conCuotas: boolean
}

export function recurrentes(d: DatosHistoricos, minMeses = 3, top = 15): FilaRecurrente[] {
  return gruposPorNombre(d)
    .filter((g) => g.meses >= minMeses)
    .sort((a, b) => b.total - a.total)
    .slice(0, top)
    .map((g) => ({
      nombre: g.nombre,
      meses: g.meses,
      promedio: g.promedio,
      total: g.total,
      tendenciaPct: tendenciaGrupo(g),
      conCuotas: g.conCuotas,
    }))
}

export interface FilaHormiga {
  nombre: string
  count: number
  promedio: number
  total: number
}

export function hormiga(d: DatosHistoricos, top = 10): FilaHormiga[] {
  const serie = serieMensual(d, PERIODOS_CALC_ANALYTICS).filter((s) => s.gastos > 0)
  const promMensual = serie.length ? serie.reduce((s, x) => s + x.gastos, 0) / serie.length : 0
  const umbral = promMensual * 0.05
  return gruposPorNombre(d)
    .filter((g) => g.count >= 5 && g.promedio > 0 && g.promedio <= umbral && !g.conCuotas)
    .sort((a, b) => b.total - a.total)
    .slice(0, top)
    .map((g) => ({ nombre: g.nombre, count: g.count, promedio: g.promedio, total: g.total }))
}

export interface FilaInusual {
  nombre: string
  categoria: string
  monto: number
  medianaCategoria: number
  desvioPct: number
  esNuevo: boolean
}

export function inusuales(d: DatosHistoricos): FilaInusual[] {
  const activo = d.periodos[d.periodos.length - 1]
  if (!activo) return []
  if (d.periodos.length - 1 < 2) return []

  const histPorCat = new Map<string, { montos: number[]; meses: Set<string> }>()
  const nombresVistos = new Set<string>()
  for (const g of d.gastos) {
    const k = clavePeriodo(g.anio_periodo, g.mes_periodo)
    if (k === activo.key) continue
    const cat = g.tipo_de_gasto || 'Sin categoría'
    let h = histPorCat.get(cat)
    if (!h) {
      h = { montos: [], meses: new Set() }
      histPorCat.set(cat, h)
    }
    h.montos.push(Number(g.monto || 0))
    h.meses.add(k)
    nombresVistos.add(normalizarNombre(g.nombre))
  }

  const mediana = (montos: number[]): number => {
    if (!montos.length) return 0
    const ordenados = [...montos].sort((a, b) => a - b)
    const mid = Math.floor(ordenados.length / 2)
    return ordenados.length % 2 ? ordenados[mid]! : (ordenados[mid - 1]! + ordenados[mid]!) / 2
  }

  const resultado: FilaInusual[] = []
  for (const g of gastosDe(d, activo)) {
    const cat = g.tipo_de_gasto || 'Sin categoría'
    const h = histPorCat.get(cat)
    if (!h || h.meses.size < 2 || h.montos.length === 0) continue
    const medCat = mediana(h.montos)
    const monto = Number(g.monto)
    if (medCat <= 0 || monto <= medCat * 1.5 || monto - medCat < 20000) continue
    resultado.push({
      nombre: g.nombre,
      categoria: cat,
      monto,
      medianaCategoria: medCat,
      desvioPct: (monto / medCat - 1) * 100,
      esNuevo: !nombresVistos.has(normalizarNombre(g.nombre)),
    })
  }
  return resultado.sort((a, b) => b.desvioPct - a.desvioPct).slice(0, 10)
}

export interface CuotasFuturas {
  meses: Array<{ label: string; total: number; count: number }>
  deudaPendiente: number
  activas: number
  detalle: Array<{
    nombre: string
    montoMensual: number
    cuotaActual: number
    cuotaTotal: number
    mesesRestantes: number
    pendienteTotal: number
  }>
}

export function cuotasFuturas(d: DatosHistoricos, hoy: Date = new Date()): CuotasFuturas {
  const conCuotas = d.configGastosFijos
    .map((c) => ({ cfg: c, parsed: parsearCuotas(c.cuotas) }))
    .filter((x) => x.parsed !== null && x.parsed.total > x.parsed.actual)

  const activo = d.periodos[d.periodos.length - 1]
  const meses: CuotasFuturas['meses'] = []
  for (let m = 1; m <= 6; m++) {
    let mes = (activo ? activo.mes : hoy.getMonth() + 1) + m
    let anio = activo ? activo.anio : hoy.getFullYear()
    while (mes > 12) {
      mes -= 12
      anio++
    }
    const aplican = conCuotas.filter((c) => c.parsed!.total - c.parsed!.actual >= m)
    meses.push({
      label: etiquetaPeriodo(anio, mes),
      total: suma(aplican.map((c) => c.cfg)),
      count: aplican.length,
    })
  }
  return {
    meses,
    deudaPendiente: conCuotas.reduce(
      (s, c) => s + Number(c.cfg.monto || 0) * (c.parsed!.total - c.parsed!.actual),
      0,
    ),
    activas: conCuotas.length,
    detalle: conCuotas.map((c) => ({
      nombre: c.cfg.nombre,
      montoMensual: Number(c.cfg.monto || 0),
      cuotaActual: c.parsed!.actual,
      cuotaTotal: c.parsed!.total,
      mesesRestantes: c.parsed!.total - c.parsed!.actual,
      pendienteTotal: Number(c.cfg.monto || 0) * (c.parsed!.total - c.parsed!.actual),
    })),
  }
}
