import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  clavePeriodo,
  comparativa,
  cuotasFuturas,
  etiquetaPeriodo,
  gastosPorCategoria,
  hormiga,
  inusuales,
  kpisAnalytics,
  rankingCategorias,
  recurrentes,
  serieMensual,
  topGastos,
  type DatosHistoricos,
  type GastoHistorico,
  type IngresoHistorico,
  type PeriodoHistorico,
} from './analytics.ts'

const periodo = (anio: number, mes: number): PeriodoHistorico => ({
  anio,
  mes,
  key: clavePeriodo(anio, mes),
  label: etiquetaPeriodo(anio, mes),
})

const gasto = (extra: Partial<GastoHistorico>): GastoHistorico => ({
  nombre: 'Gasto',
  monto: 0,
  tipo_de_gasto: 'Mercado',
  gasto_fijo_variable: 'Variable',
  gastos_con_tarjeta: null,
  cuotas: null,
  mes_periodo: 1,
  anio_periodo: 2026,
  ...extra,
})

const ingreso = (extra: Partial<IngresoHistorico>): IngresoHistorico => ({
  nombre: 'Salario',
  monto: 0,
  mes_periodo: 1,
  anio_periodo: 2026,
  ...extra,
})

function datos(extra: Partial<DatosHistoricos> = {}): DatosHistoricos {
  return {
    periodos: [periodo(2026, 1), periodo(2026, 2), periodo(2026, 3)],
    gastos: [
      gasto({ nombre: 'Mercado A', monto: 100000, mes_periodo: 1 }),
      gasto({ nombre: 'Mercado A', monto: 120000, mes_periodo: 2 }),
      gasto({ nombre: 'Mercado A', monto: 300000, mes_periodo: 3 }),
      gasto({ nombre: 'Arriendo', monto: 500000, tipo_de_gasto: 'Vivienda', gasto_fijo_variable: 'Fijo', mes_periodo: 3 }),
    ],
    ingresos: [
      ingreso({ monto: 1000000, mes_periodo: 1 }),
      ingreso({ monto: 1000000, mes_periodo: 2 }),
      ingreso({ monto: 1000000, mes_periodo: 3 }),
    ],
    configGastosFijos: [],
    configIngresosFijos: [],
    ...extra,
  }
}

test('serie mensual: acumulado continuo antes del recorte', () => {
  const serie = serieMensual(datos(), 2)
  assert.equal(serie.length, 2)
  assert.equal(serie[0]?.label, 'Feb 26')
  // 900k (ene) + 880k (feb) = 1.780M aunque la ventana devuelta empiece en feb.
  assert.equal(serie[0]?.acumulado, 1780000)
  assert.equal(serie[1]?.balance, 200000)
  assert.equal(serie[1]?.tasaAhorro, 20)
})

test('categorías y ranking con delta contra el mes anterior', () => {
  const d = datos()
  const porCat = gastosPorCategoria(d, d.periodos)
  assert.equal(porCat[0]?.label, 'Mercado')
  assert.equal(porCat[0]?.value, 520000)
  const ranking = rankingCategorias(d, 12, 5)
  const mercado = ranking.find((r) => r.label === 'Mercado')
  assert.equal(mercado?.actual, 300000)
  assert.equal(mercado?.anterior, 120000)
  assert.equal(mercado?.deltaPct, 150)
  const comp = comparativa(d)
  assert.equal(comp?.[0]?.cat, 'Vivienda')
  assert.equal(comp?.[0]?.esNuevo, true)
})

test('KPIs: proyección = fijos config menos variables promedio de 3 meses', () => {
  const d = datos({
    configGastosFijos: [
      { id: 'g1', nombre: 'Arriendo', monto: 500000, tipo_de_gasto: 'Vivienda', gastos_con_tarjeta: null, cuotas: null, prioridad: null },
    ],
    configIngresosFijos: [
      { id: 'i1', nombre: 'Salario', monto: 1000000, tipo_de_ingreso: 'Salario' },
    ],
  })
  const k = kpisAnalytics(d)
  // Variables: 100k + 120k + 300k sobre 3 meses.
  assert.equal(Math.round(k.proyeccion.promVariables), 173333)
  assert.equal(Math.round(k.proyeccion.valor), 1000000 - 500000 - 173333)
  assert.equal(k.categoriaLider?.label, 'Mercado')
})

test('top gastos, recurrentes e inusuales con mediana histórica', () => {
  const d = datos()
  assert.equal(topGastos(d)[0]?.monto, 500000)
  const rec = recurrentes(d)
  assert.equal(rec[0]?.nombre, 'Mercado A')
  assert.equal(rec[0]?.meses, 3)
  const inu = inusuales(d)
  // 300k supera 1.5x la mediana de Mercado (110k) y el piso de 20k.
  assert.equal(inu.length, 1)
  assert.equal(inu[0]?.nombre, 'Mercado A')
  assert.equal(inu[0]?.esNuevo, false)
})

test('hormiga: frecuentes y pequeños frente al 5% del gasto mensual', () => {
  const cafes: GastoHistorico[] = Array.from({ length: 6 }, (_, i) =>
    gasto({ nombre: 'Café', monto: 8000, mes_periodo: (i % 3) + 1, tipo_de_gasto: 'Gustos' }),
  )
  const filas = hormiga(datos({ gastos: [...datos().gastos, ...cafes] }))
  assert.equal(filas[0]?.nombre, 'Café')
  assert.equal(filas[0]?.count, 6)
})

test('cuotas futuras: solo activas con cuotas restantes, próximos 6 meses', () => {
  const d = datos({
    configGastosFijos: [
      { id: 'g1', nombre: 'Televisor', monto: 100000, tipo_de_gasto: 'Gustos', gastos_con_tarjeta: 'Nu', cuotas: '4/6', prioridad: null },
      { id: 'g2', nombre: 'Nevera', monto: 200000, tipo_de_gasto: 'Gustos', gastos_con_tarjeta: null, cuotas: '6/6', prioridad: null },
    ],
  })
  const c = cuotasFuturas(d)
  assert.equal(c.activas, 1)
  assert.equal(c.deudaPendiente, 200000)
  assert.equal(c.meses[0]?.label, 'Abr 26')
  assert.equal(c.meses[0]?.total, 100000)
  assert.equal(c.meses[2]?.total, 0)
})
