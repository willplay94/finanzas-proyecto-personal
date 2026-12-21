import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BdMemoria, USER, config, datosCelular } from './bd-memoria.pruebas.ts'
import * as borrado from './cuotas-borrado.ts'
import * as fijos from './fijos.ts'
import * as nuevoMes from './nuevo-mes.ts'
import * as servicio from './movimientos-servicio.ts'
import * as periodosSrv from './periodos-servicio.ts'
import type { GastoFijoConfig } from './tipos.ts'

// Decisión del maestro tras tres revisiones: la app NUNCA fusiona compras por su
// cuenta. Hace lo que hacía el legacy (un duplicado visible es preferible a una
// deuda perdida) y avisa. Estas pruebas se escribieron ANTES de la corrección.

const TARJETAS = [
  { id: 'ta', nombre: 'A', dia_corte: 28 },
  { id: 'tb', nombre: 'B', dia_corte: 28 },
] as never

function ctxDe(bd: BdMemoria) {
  return { userId: USER, periodos: bd.tablas.periodos as never, tarjetas: TARJETAS }
}

function gastoDe(id: string, nombre: string, cuotas: string | null, anio: number, mes: number, extra = {}) {
  return { id, user_id: USER, nombre, cuotas, monto: 100000, anio_periodo: anio, mes_periodo: mes, ...extra }
}

async function crearMeses(bd: BdMemoria, desde: [number, number], cuantos: number): Promise<void> {
  let [anio, mes] = desde
  for (let i = 0; i < cuantos; i++) {
    await periodosSrv.asegurarPeriodoExiste(bd.cliente(), bd.tablas.periodos as never, USER, anio, mes)
    mes++
    if (mes > 12) {
      mes = 1
      anio++
    }
  }
}

function cuotasDe(bd: BdMemoria, nombre: string, filtro: (g: Record<string, unknown>) => boolean = () => true): string[] {
  return bd.tablas.gastos!.filter((g) => g.nombre === nombre && filtro(g)).map((g) => String(g.cuotas)).sort()
}

const MODOS = ['insercion', 'invertido'] as const
const ctxEne = { userId: USER, anio: 2027, mes: 1 }

// ------------------------------------------------------------ 1. creación de meses

for (const modo of MODOS) {
  test(`P1 [${modo}]: dos configuraciones idénticas generan UNA cuota cada una (sin fusión) y se retiran al completarse`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3'))
    await crearMeses(bd, [2027, 1], 4)
    assert.deepEqual(cuotasDe(bd, 'TV'), ['2/3', '2/3', '3/3', '3/3'])
    assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  })

  test(`P1 [${modo}]: con un solo gasto en el mes de origen tampoco se fusionan (el legacy no lo hacía)`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
    bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3'))
    bd.tablas.gastos!.push(gastoDe('g1', 'TV', '1/3', 2026, 12))
    await crearMeses(bd, [2027, 1], 3)
    assert.deepEqual(cuotasDe(bd, 'TV'), ['1/3', '2/3', '2/3', '3/3', '3/3'])
  })
}

test('P1: el plan genera una cuota por cada configuración, sin consultar ningún mes de origen', () => {
  const configs = [config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3')] as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(configs, new Set(), ctxEne)
  assert.equal(plan.aInsertar.length, 2)
  assert.deepEqual(plan.aActualizarCuota, [{ id: 'c1', cuotas: '2/3' }, { id: 'c2', cuotas: '2/3' }])
})

test('P1: dos configuraciones idénticas devuelven el aviso con su cantidad (servicio)', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '2/6'), config('c2', 'TV', '2/6'), config('c3', 'Gym', null))
  const r = await periodosSrv.duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  assert.deepEqual(r.repetidos, [{ nombre: 'TV', cantidad: 2 }])
  assert.equal(
    fijos.mensajeFijosRepetidos({ nombre: 'TV', cantidad: 2 }),
    'Tienes 2 gastos fijos iguales llamados «TV». Se generó una cuota por cada uno. Si es un duplicado, borra el sobrante en Gastos fijos.',
  )
})

test('P1: tres configuraciones idénticas: N = 3', () => {
  const configs = ['c1', 'c2', 'c3'].map((id) => config(id, 'TV', '1/3')) as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(configs, new Set(), ctxEne)
  assert.equal(plan.aInsertar.length, 3)
  assert.deepEqual(plan.repetidos, [{ nombre: 'TV', cantidad: 3 }])
})

test('P1: no hay aviso si el nombre ya estaba en el mes (no se generó nada) ni si es otra compra distinta', () => {
  const dos = [config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3')] as unknown as GastoFijoConfig[]
  assert.deepEqual(fijos.planificarDuplicacionGastosFijos(dos, new Set(['TV']), ctxEne).repetidos, [])
  const distintas = [config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3', { monto: 5 })] as unknown as GastoFijoConfig[]
  assert.deepEqual(fijos.planificarDuplicacionGastosFijos(distintas, new Set(), ctxEne).repetidos, [])
})

test('P1: la puesta al día de un reintento NO toca nada con dos o más configuraciones del mismo nombre (idénticas o no)', () => {
  const idem = [config('a', 'Celular', '2/6'), config('b', 'Celular', '2/6')] as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(idem, new Set(['Celular']), ctxEne, new Map([['Celular', ['3/6']]]))
  assert.deepEqual(plan.aActualizarCuota, [])
  assert.deepEqual(plan.omitidos, ['Celular', 'Celular'])
})

test('P1: con UNA configuración y un gasto inequívoco el reintento sí la pone al día', () => {
  const una = [config('a', 'Celular', '2/6')] as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(una, new Set(['Celular']), ctxEne, new Map([['Celular', ['3/6']]]))
  assert.deepEqual(plan.aActualizarCuota, [{ id: 'a', cuotas: '3/6' }])
})

test('P1 (servicio): reintento con dos configuraciones idénticas tras fallar la actualización no duplica gastos, pero las configs siguen atrasadas y se devuelven como pendientes (el mes siguiente repetiría cuota si no se corrigen)', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('a', 'TV', '2/6'), config('b', 'TV', '2/6'))
  bd.fallos.add('config_gastos_fijos.update')
  assert.equal((await periodosSrv.duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)).errores.length, 1)
  assert.deepEqual(cuotasDe(bd, 'TV'), ['3/6', '3/6'])
  const c = await periodosSrv.completarMes(bd.cliente(), USER, 2027, 1)
  assert.deepEqual(cuotasDe(bd, 'TV'), ['3/6', '3/6'], 'no duplica')
  assert.deepEqual(c.errores, [])
  assert.deepEqual(c.pendientes, ['TV'], 'config atrasada que no se pudo poner al día: se devuelve, no se calla')
  assert.deepEqual(bd.tablas.config_gastos_fijos!.map((x) => x.cuotas), ['2/6', '2/6'], 'ambiguo: no se toca (queda como el legacy)')
})

// ------------------------------------------------------------ 2. crear con cuotas

const mensajeReutilizada = (nombre: string) =>
  `Ya existía «${nombre}» en tus gastos fijos con la misma cuota; se usó esa configuración en vez de crear otra. Si era una compra distinta, añádela en Gastos fijos.`

test('P2: se reutiliza solo si es inequívoco (una config, misma identidad, ningún otro gasto igual en ningún período) y se avisa', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'))
  const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
  assert.equal(bd.tablas.config_gastos_fijos![0]!.id, 'c1')
  assert.deepEqual(r.avisos, [mensajeReutilizada('Celular')])
})

test('P2: otro monto, otra tarjeta u otra categoría NO se reutiliza aunque no haya otro gasto: se inserta otra y se avisa', async () => {
  for (const variante of [{ monto: 60000 }, { gastos_con_tarjeta: 'B' }, { tipo_de_gasto: 'Ocio' }]) {
    const bd = new BdMemoria()
    bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
    bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6', { gastos_con_tarjeta: 'A' }))
    const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), { ...datosCelular, gastos_con_tarjeta: 'A', ...variante }, () => true)
    if (r.estado !== 'creado') throw new Error('no creado')
    assert.equal(bd.tablas.config_gastos_fijos!.length, 2, JSON.stringify(variante))
    assert.equal(bd.tablas.config_gastos_fijos!.find((c) => c.id === 'c1')!.monto, 100000, 'la primera no se pisa')
    assert.deepEqual(r.avisos, [fijos.mensajeOtraCompra({ nombre: 'Celular', cuotas: '1/6' })], JSON.stringify(variante))
  }
})

test('P2: otro gasto con ese nombre y cuota en OTRO período (cualquiera) impide reutilizar', async () => {
  for (const mes of [10, 11, 12]) {
    const bd = new BdMemoria()
    bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
    bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'))
    bd.tablas.gastos!.push(gastoDe('g0', 'Celular', '1/6', 2026, mes))
    const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
    if (r.estado !== 'creado') throw new Error('no creado')
    assert.equal(bd.tablas.config_gastos_fijos!.length, 2, `mes ${mes}`)
    assert.deepEqual(r.avisos, [fijos.mensajeOtraCompra({ nombre: 'Celular', cuotas: '1/6' })])
  }
})

test('P2: con dos configuraciones del mismo nombre no se adivina: se inserta otra y se avisa', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'), config('c2', 'Celular', '1/6'))
  const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
  if (r.estado !== 'creado') throw new Error('no creado')
  assert.equal(bd.tablas.config_gastos_fijos!.length, 3)
  assert.equal(r.avisos.length, 1)
})

test('P2 (puras): decidirConfigCuotas compara total, cuota, monto, tarjeta y categoría', () => {
  const nuevo = { nombre: 'Celular', cuotas: '1/6', monto: 100000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: null }
  const c = (extra = {}) => ({ id: 'c1', nombre: 'Celular', cuotas: '1/6', monto: 100000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: null, ...extra })
  assert.deepEqual(fijos.decidirConfigCuotas([c()], nuevo, 0), { accion: 'actualizar', id: 'c1' })
  assert.equal(fijos.decidirConfigCuotas([c()], nuevo, 1).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c({ monto: 1 })], nuevo, 0).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c({ gastos_con_tarjeta: 'A' })], nuevo, 0).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c({ tipo_de_gasto: 'Ocio' })], nuevo, 0).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c({ cuotas: '1/12' })], nuevo, 0).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c({ cuotas: '2/6' })], nuevo, 0).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c(), c({ id: 'c2' })], nuevo, 0).accion, 'insertar')
  assert.equal(fijos.decidirConfigCuotas([c({ gastos_con_tarjeta: '' })], nuevo, 0).accion, 'actualizar', '«» y null son «sin tarjeta»')
  assert.deepEqual(fijos.decidirConfigCuotas([], nuevo, 0), { accion: 'insertar', otra: null })
})

// ------------------------------------------------------------ escenarios de la entrega

test('(i) compra normal 1/3: reutiliza nada, una config, tres cuotas mes a mes y se retira', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), { ...datosCelular, nombre: 'Nevera', cuotas: '1/3' }, () => true)
  if (r.estado !== 'creado') throw new Error('no creado')
  assert.deepEqual(r.avisos, [])
  await crearMeses(bd, [2027, 1], 3)
  assert.deepEqual(cuotasDe(bd, 'Nevera'), ['1/3', '2/3', '3/3'])
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
})

test('(ii) dos compras idénticas 1/3: segunda con aviso, cada una sus 3 cuotas, aviso al crear el mes', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const datos = { ...datosCelular, nombre: 'Televisor', cuotas: '1/3' }
  const r1 = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datos, () => true)
  const r2 = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datos, () => true)
  if (r1.estado !== 'creado' || r2.estado !== 'creado') throw new Error('no creado')
  assert.deepEqual(r1.avisos, [])
  assert.equal(r2.avisos.length, 1)
  const ene = await periodosSrv.asegurarPeriodoExiste(bd.cliente(), bd.tablas.periodos as never, USER, 2027, 1)
  assert.deepEqual(ene.repetidos, [{ nombre: 'Televisor', cantidad: 2 }])
  await crearMeses(bd, [2027, 2], 2)
  assert.deepEqual(cuotasDe(bd, 'Televisor'), ['1/3', '1/3', '2/3', '2/3', '3/3', '3/3'])
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
})

test('(iii) dos «Mercado 1/2» en meses distintos con distinta tarjeta: no se pisan, las dos siguen', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 11 }, { user_id: USER, anio: 2026, mes: 12 })
  const m = { ...datosCelular, nombre: 'Mercado', cuotas: '1/2', monto: 50000 }
  const r1 = await servicio.crearGasto(bd.cliente(), ctxDe(bd), { ...m, gastos_con_tarjeta: 'A', fecha_gasto: '2026-11-05' }, () => true)
  const r2 = await servicio.crearGasto(bd.cliente(), ctxDe(bd), { ...m, gastos_con_tarjeta: 'B', fecha_gasto: '2026-12-05' }, () => true)
  if (r1.estado !== 'creado' || r2.estado !== 'creado') throw new Error('no creado')
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
  assert.equal(r2.avisos.length, 1)
  assert.deepEqual(
    bd.tablas.config_gastos_fijos!.map((c) => [c.cuotas, c.gastos_con_tarjeta]),
    [['1/2', 'A'], ['1/2', 'B']],
  )
})

test('(iv) «solo esta cuota» sobre 1/6 y volver a crear la misma compra: reutiliza la config con aviso y sigue la cadena', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const r1 = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
  if (r1.estado !== 'creado') throw new Error('no creado')
  await servicio.eliminarGasto(bd.cliente(), r1.gasto.id) // «solo esta cuota»
  const r2 = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
  if (r2.estado !== 'creado') throw new Error('no creado')
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
  assert.deepEqual(r2.avisos, [mensajeReutilizada('Celular')])
  await crearMeses(bd, [2027, 1], 6) // 2/6..6/6 y, en el sexto mes, la retirada de la config
  assert.deepEqual(cuotasDe(bd, 'Celular'), ['1/6', '2/6', '3/6', '4/6', '5/6', '6/6'])
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
})

// ------------------------------------------------------------ 3. borrado de cuotas

const g = (id: string, nombre: string, cuotas: string | null, anio: number, mes: number, extra = {}) => ({
  id,
  nombre,
  cuotas,
  anio_periodo: anio,
  mes_periodo: mes,
  ...extra,
})
const cfg = (id: string, nombre: string, cuotas: string | null) => ({ id, nombre, cuotas })

test('P3: dos configuraciones que encajan con la cadena -> ambiguo (solo esta cuota)', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const plan = borrado.planificarBorradoCuotas(a, [a, g('x', 'TV', '3/6', 2027, 1)], [cfg('c1', 'TV', '3/6'), cfg('c2', 'TV', '3/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.configIds, [])
  assert.deepEqual(plan.gastoIds, ['a'])
})

test('P3: un gasto fuera de la cadena con el mismo nombre y total (posterior, anterior o del mismo mes) -> ambiguo', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const fuera = [
    g('f1', 'TV', '5/6', 2027, 1), // posterior que no sigue la progresión
    g('f2', 'TV', '4/6', 2026, 11), // anterior que no sigue la progresión
    g('f3', 'TV', '3/6', 2026, 12), // mismo mes, otra cuota
  ]
  for (const f of fuera) {
    const plan = borrado.planificarBorradoCuotas(a, [a, f], [cfg('c', 'TV', '2/6')], 'esta_y_siguientes')
    assert.equal(plan.ambiguo, true, f.id)
    assert.deepEqual(plan.configIds, [], f.id)
  }
})

test('P3: una cuota ANTERIOR de la misma cadena (sigue la progresión) no hace ambiguo el borrado', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const plan = borrado.planificarBorradoCuotas(a, [a, g('p', 'TV', '1/6', 2026, 11), g('x', 'TV', '3/6', 2027, 1)], [cfg('c', 'TV', '3/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, false)
  assert.deepEqual(plan.gastoIds, ['a', 'x'])
  assert.deepEqual(plan.configIds, ['c'])
})

test('P3: el plan expone si existe alguna configuración con ese nombre y total (también si es ambiguo)', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const sin = borrado.planificarBorradoCuotas(a, [a], [], 'esta_y_siguientes')
  assert.equal(sin.hayConfigDelNombre, false)
  const otroTotal = borrado.planificarBorradoCuotas(a, [a], [cfg('c', 'TV', '1/12')], 'esta_y_siguientes')
  assert.equal(otroTotal.hayConfigDelNombre, false)
  const de = borrado.planificarBorradoCuotas(a, [a], [cfg('c', 'TV', '2/6')], 'esta_y_siguientes')
  assert.equal(de.hayConfigDelNombre, true)
  const ambiguo = borrado.planificarBorradoCuotas(a, [a, g('b', 'TV', '2/6', 2026, 12)], [cfg('c', 'TV', '2/6')], 'esta_y_siguientes')
  assert.equal(ambiguo.ambiguo, true)
  assert.equal(ambiguo.hayConfigDelNombre, true)
})

test('P3: «solo esta cuota» distingue tres casos veraces según la configuración', () => {
  const base = { esUltima: false, siguienteMesExiste: false }
  const de = borrado.textoSoloEstaCuota({ ...base, config: 'de_la_cadena' })
  assert.match(de, /el próximo mes que crees aparecerá la cuota siguiente/)
  const otra = borrado.textoSoloEstaCuota({ ...base, config: 'otra_posible' })
  assert.match(otra, /no puedo asegurar que sea de esta compra/)
  assert.match(otra, /se seguirán generando cuotas/)
  assert.match(otra, /Gastos fijos/)
  assert.doesNotMatch(otra, /No encuentro esta compra/)
  const ninguna = borrado.textoSoloEstaCuota({ ...base, config: 'ninguna' })
  assert.match(ninguna, /No encuentro esta compra en tus gastos fijos, así que no se generará una cuota siguiente/)
})

test('P3: estadoConfigDelPlan traduce el plan a los tres casos (ambiguo con config del nombre no es «ninguna»)', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const ambiguoConConfig = borrado.planificarBorradoCuotas(a, [a, g('b', 'TV', '2/6', 2026, 12)], [cfg('c', 'TV', '2/6')], 'esta_y_siguientes')
  assert.equal(borrado.estadoConfigDelPlan(ambiguoConConfig), 'otra_posible')
  const ambiguoSin = borrado.planificarBorradoCuotas(a, [a, g('b', 'TV', '2/6', 2026, 12)], [], 'esta_y_siguientes')
  assert.equal(borrado.estadoConfigDelPlan(ambiguoSin), 'ninguna')
  const cadena = borrado.planificarBorradoCuotas(a, [a], [cfg('c', 'TV', '2/6')], 'esta_y_siguientes')
  assert.equal(borrado.estadoConfigDelPlan(cadena), 'de_la_cadena')
  const noCadena = borrado.planificarBorradoCuotas(a, [a], [cfg('c', 'TV', '4/6')], 'esta_y_siguientes')
  assert.equal(borrado.estadoConfigDelPlan(noCadena), 'otra_posible')
})

// ------------------------------------------------------------ 4. mes incompleto

test('P4: con un mes incompleto no se puede crear otro: motivo «Primero completa MES AÑO»', () => {
  const nombre = (m: number) => ['', 'Enero', 'Febrero'][m]!
  assert.equal(nuevoMes.motivoBloqueoNuevoMes(null, nombre), null)
  assert.equal(nuevoMes.motivoBloqueoNuevoMes({ anio: 2027, mes: 2 }, nombre), 'Primero completa Febrero 2027.')
  // Desde un formulario hay que indicar la salida.
  assert.equal(
    nuevoMes.motivoBloqueoNuevoMes({ anio: 2027, mes: 2 }, nombre, true),
    'Primero completa Febrero 2027: abre «+ Nuevo mes» y pulsa «Completar el mes» o «Dejar así, lo reviso a mano».',
  )
})

test('P4: el aviso del mes a medias no promete una vía que desaparece al recargar', () => {
  const t = periodosSrv.avisoMesIncompleto('Enero', 2027, ['x', 'y'])
  assert.match(t, /^El mes Enero 2027 se creó, pero falló: x · y/)
  assert.match(t, /Pulsa «Completar el mes» ahora, antes de recargar la página; si ya recargaste, revisa a mano tus gastos fijos, ingresos fijos y anuales de ese mes/)
  assert.doesNotMatch(t, /Abre «\+ Nuevo mes» para completarlo\.$/)
})

// ------------------------------------------------------------ 5. cuarta revisión: mensajes veraces

test('R4-1: el plan devuelve como pendiente la config atrasada que no puede ponerse al día (dos con el mismo nombre)', () => {
  const dos = [config('a', 'TV', '2/6'), config('b', 'TV', '2/6')] as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(dos, new Set(['TV']), ctxEne, new Map([['TV', ['3/6', '3/6']]]))
  assert.deepEqual(plan.pendientes, ['TV'], 'una sola vez por nombre')
  // Una sola config inequívoca se pone al día: no hay pendiente.
  const una = [config('a', 'TV', '2/6')] as unknown as GastoFijoConfig[]
  assert.deepEqual(fijos.planificarDuplicacionGastosFijos(una, new Set(['TV']), ctxEne, new Map([['TV', ['3/6']]])).pendientes, [])
  // Otro total o sin gasto relacionado: tampoco es pendiente (no hay evidencia de atraso).
  assert.deepEqual(fijos.planificarDuplicacionGastosFijos(dos, new Set(['TV']), ctxEne, new Map([['TV', ['3/12']]])).pendientes, [])
  assert.deepEqual(fijos.planificarDuplicacionGastosFijos(dos, new Set(['TV']), ctxEne, new Map()).pendientes, [])
})

test('R4-1: textos de pendientes: «Mes completado, pero revisa…» y «si no la corriges, el próximo mes puede repetirse»', () => {
  assert.equal(
    periodosSrv.mensajeCuotasPendientes(['TV', 'Gym']),
    'revisa en Gastos fijos la cuota de: TV, Gym; si no la corriges, el próximo mes puede repetirse',
  )
})

test('R4-2: si falla el insert de la configuración NO se dice que se registraron las dos por separado', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '3/6'))
  bd.fallos.add('config_gastos_fijos.insert')
  const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(r.avisoConfig, 'fallo_insert')
  assert.deepEqual(r.avisos, [])
})

test('R4-3: el aviso de config no registrada es veraz según el motivo y nombra el gasto', () => {
  assert.equal(
    fijos.mensajeConfigNoRegistrada('Celular', 'fallo_insert'),
    'El gasto «Celular» se guardó, pero no se pudo registrar en tus gastos fijos: las cuotas siguientes no se generarán solas. Añádelo a mano en Gastos fijos.',
  )
  assert.equal(
    fijos.mensajeConfigNoRegistrada('Celular', 'fallo_update'),
    'El gasto «Celular» se guardó. Ya existía en tus gastos fijos, pero no se pudo actualizar esa configuración: revisa en Gastos fijos que su monto, tarjeta y categoría sean correctos. No lo añadas de nuevo.',
  )
  assert.equal(
    fijos.mensajeConfigNoRegistrada('Celular', 'fallo_lectura'),
    'El gasto «Celular» se guardó, pero no se pudo comprobar tus gastos fijos. Revisa en Gastos fijos si «Celular» aparece con sus cuotas; añádelo a mano solo si no está.',
  )
})

test('R4-3: crearGasto distingue el motivo del fallo de la config (insert, update, lectura de configs y de gastos)', async () => {
  const casos: Array<[string, boolean, string]> = [
    ['config_gastos_fijos.insert', false, 'fallo_insert'],
    ['config_gastos_fijos.update', true, 'fallo_update'],
    ['config_gastos_fijos.select', false, 'fallo_lectura'],
    ['gastos.select', false, 'fallo_lectura'],
  ]
  for (const [fallo, conConfigIgual, esperado] of casos) {
    const bd = new BdMemoria()
    bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
    if (conConfigIgual) bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'))
    bd.fallos.add(fallo)
    const r = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
    assert.equal(r.estado, 'creado', fallo)
    if (r.estado !== 'creado') return
    assert.equal(r.avisoConfig, esperado, fallo)
  }
  // Sin fallos: no hay aviso.
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const ok = await servicio.crearGasto(bd.cliente(), ctxDe(bd), datosCelular, () => true)
  if (ok.estado === 'creado') assert.equal(ok.avisoConfig, null)
})

test('R4-4: texto de «Dejar así»: aviso persistente de revisión a mano', () => {
  assert.equal(
    periodosSrv.avisoMesDejadoIncompleto('Enero', 2027),
    'Enero 2027 quedó incompleto: revisa a mano tus gastos fijos, ingresos fijos y anuales de ese mes.',
  )
})

test('R4-5: si falla el insert de gastos, no se avisa de «repetidos» (no se generó ninguna cuota)', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3'))
  bd.fallos.add('gastos.insert')
  const r = await periodosSrv.duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  assert.equal(r.errores.length, 1)
  assert.deepEqual(r.repetidos, [])
})

test('R4-6: con un mes incompleto pendiente, un formulario que exigiría crear otro mes no guarda nada', async () => {
  const bd = new BdMemoria()
  const ctx = { ...ctxDe(bd), mesIncompleto: { anio: 2027, mes: 2 } }
  await assert.rejects(
    servicio.crearGasto(bd.cliente(), ctx, datosCelular, () => true),
    /Primero completa Febrero 2027: abre «\+ Nuevo mes» y pulsa «Completar el mes» o «Dejar así, lo reviso a mano»\./,
  )
  assert.equal(bd.tablas.periodos!.length, 0)
  assert.equal(bd.tablas.gastos!.length, 0)
  // Si el mes del movimiento ya existe no hay que crear nada y se guarda con normalidad.
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const ok = await servicio.crearGasto(bd.cliente(), { ...ctxDe(bd), mesIncompleto: { anio: 2027, mes: 2 } }, datosCelular, () => true)
  assert.equal(ok.estado, 'creado')
})

test('R4-7: el aviso de configuración reutilizada dice qué hacer si era otra compra', () => {
  assert.match(fijos.mensajeConfigReutilizada('Celular'), /Si era una compra distinta, añádela en Gastos fijos\.$/)
})
