import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BdMemoria, USER, config, datosCelular } from './bd-memoria.pruebas.ts'
import {
  cuotasPorNombre,
  decidirConfigCuotas,
  mensajeConfigReutilizada,
  mensajeFijosRepetidos,
  mensajeOtraCompra,
  planificarDuplicacionGastosFijos,
} from './fijos.ts'
import { consultarBorradoCuotas, crearGasto, eliminarGasto, eliminarGastoYSiguientes } from './movimientos-servicio.ts'
import { duplicarFijosAlNuevoMes } from './periodos-servicio.ts'
import type { GastoFijoConfig } from './tipos.ts'

// «Esta y las siguientes» ejecuta el plan que se mostró al usuario: se consulta y se confirma.
async function eliminarConPlan(bd: BdMemoria, gasto: Parameters<typeof eliminarGastoYSiguientes>[2]) {
  const plan = await consultarBorradoCuotas(bd.cliente(), USER, gasto)
  return eliminarGastoYSiguientes(bd.cliente(), USER, gasto, plan)
}

// --- A4: crear, borrar y volver a crear un gasto con cuotas ---

test('A4: crear Celular 1/6, borrarlo y crearlo otra vez deja UNA sola configuración', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }

  const r1 = await crearGasto(bd.cliente(), ctx, datosCelular, () => true)
  assert.equal(r1.estado, 'creado')
  if (r1.estado !== 'creado') return
  await eliminarGasto(bd.cliente(), r1.gasto.id)
  await crearGasto(bd.cliente(), ctx, datosCelular, () => true)

  assert.equal(bd.tablas.config_gastos_fijos!.length, 1, 'no debe haber dos configuraciones')
})

// Cambio (decisión del maestro tras la tercera revisión): ya no se fusiona. Antes esta prueba
// esperaba UN solo «Celular 2/6»; ahora cada configuración genera la suya (como el legacy) y
// se avisa, porque un duplicado visible es preferible a una deuda perdida.
test('A4: la consecuencia: dos configuraciones dan dos "Celular 2/6" el mes siguiente (y se avisa)', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'), config('c2', 'Celular', '1/6'))
  const r = await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  const celulares = bd.tablas.gastos!.filter((g) => g.nombre === 'Celular')
  assert.deepEqual(celulares.map((g) => g.cuotas), ['2/6', '2/6'])
  assert.deepEqual(r.repetidos, [{ nombre: 'Celular', cantidad: 2 }])
})

// Tercera revisión: se reutiliza SOLO si es inequívoco (una config, misma identidad: total, cuota,
// monto, tarjeta y categoría, y ningún otro gasto igual en ningún período) y siempre se avisa.
// Antes esta prueba cambiaba el monto de 90000 a 120000 y esperaba que se pisara la config; con
// otro monto ya no es la misma compra: se inserta otra y se avisa.
test('A4: si ya hay configuración idéntica y NO queda otro gasto igual, se reutiliza y se avisa (lo borré y lo recreé)', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'))
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }

  const r = await crearGasto(bd.cliente(), ctx, datosCelular, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
  assert.equal(bd.tablas.config_gastos_fijos![0]!.id, 'c1')
  assert.deepEqual(r.avisos, [mensajeConfigReutilizada('Celular')])
})

test('A4: con otro monto no es la misma compra: no se pisa la config, se inserta otra y se avisa', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6', { monto: 90000 }))
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }

  const r = await crearGasto(bd.cliente(), ctx, { ...datosCelular, monto: 120000 }, () => true)
  if (r.estado !== 'creado') throw new Error('no creado')
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
  assert.equal(bd.tablas.config_gastos_fijos!.find((c) => c.id === 'c1')!.monto, 90000)
  assert.deepEqual(r.avisos, [mensajeOtraCompra({ nombre: 'Celular', cuotas: '1/6' })])
})

test('A4/H1: si la configuración ya tiene su gasto en el mes, una segunda compra igual crea otra configuración y avisa', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6', { monto: 90000 }))
  bd.tablas.gastos!.push({ id: 'g1', user_id: USER, nombre: 'Celular', cuotas: '1/6', monto: 90000, anio_periodo: 2026, mes_periodo: 12 })
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }

  const r = await crearGasto(bd.cliente(), ctx, { ...datosCelular, monto: 120000 }, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
  assert.equal(bd.tablas.config_gastos_fijos!.find((c) => c.id === 'c1')!.monto, 90000, 'la primera compra no se pisa')
  assert.deepEqual(r.avisos, [mensajeOtraCompra({ nombre: 'Celular', cuotas: '1/6' })])
})

// Cambio respecto a la versión de hoy: antes «Celular 2/6» con config «Celular 4/6»
// (mismo total) no hacía nada y la compra nueva nunca volvía a aparecer. Ahora es
// otra compra: se inserta su propia config (como el legacy) y se avisa.
test('B1: una compra con el mismo nombre y total pero otra cuota NO se pierde: segunda config y aviso', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 10 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '3/6'))
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 10 }] as never, tarjetas: [] }

  const r = await crearGasto(bd.cliente(), ctx, { ...datosCelular, cuotas: '1/6', fecha_gasto: '2026-10-05' }, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
  assert.equal(bd.tablas.config_gastos_fijos!.find((c) => c.id === 'c1')!.cuotas, '3/6', 'la config previa no se toca')
  assert.deepEqual(r.avisos, [mensajeOtraCompra({ nombre: 'Celular', cuotas: '3/6' })])

  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2026, 11)
  const nov = bd.tablas.gastos!.filter((g) => g.mes_periodo === 11).map((g) => g.cuotas).sort()
  assert.deepEqual(nov, ['2/6', '4/6'], 'las dos compras siguen')
})

test('B1: «Celular 1/12» con una config «Celular 2/6» (otro total) NO pisa la existente', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '2/6'))
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }

  const r = await crearGasto(bd.cliente(), ctx, { ...datosCelular, monto: 50000, cuotas: '1/12' }, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
  const c1 = bd.tablas.config_gastos_fijos!.find((c) => c.id === 'c1')!
  assert.equal(c1.cuotas, '2/6')
  assert.equal(c1.monto, 100000)
  assert.equal(r.avisos.length, 1)
  assert.match(r.avisos[0]!, /Ya tienes otra compra «Celular» en cuotas \(2\/6\)\. Se registraron las dos por separado/)
})

test('B1: recrear exactamente la misma compra (nombre, total, cuota, monto, tarjeta y categoría) reutiliza la config y avisa', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }
  const r1 = await crearGasto(bd.cliente(), ctx, datosCelular, () => true)
  if (r1.estado !== 'creado') throw new Error('no creado')
  await eliminarGasto(bd.cliente(), r1.gasto.id)
  const r2 = await crearGasto(bd.cliente(), ctx, datosCelular, () => true)
  if (r2.estado !== 'creado') throw new Error('no creado')
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
  assert.deepEqual(r2.avisos, [mensajeConfigReutilizada('Celular')])
})

test('A4: un gasto con cuotas sin configuración previa la crea (igual que el legacy)', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }
  const r = await crearGasto(bd.cliente(), ctx, datosCelular, () => true)
  assert.equal(r.estado, 'creado')
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
  assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '1/6')
})

// --- A2: planificador ---

test('B2: dos configuraciones IDÉNTICAS insertan un gasto cada una (sin fusión), avanzan las dos y se avisa', () => {
  const configs = [config('c1', 'Celular', '1/6'), config('c2', 'Celular', '1/6')] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(configs, new Set(), { userId: USER, anio: 2027, mes: 1 })
  assert.equal(plan.aInsertar.length, 2)
  assert.deepEqual(plan.aInsertar.map((g) => g.cuotas), ['2/6', '2/6'])
  assert.deepEqual(plan.aActualizarCuota, [{ id: 'c1', cuotas: '2/6' }, { id: 'c2', cuotas: '2/6' }])
  assert.deepEqual(plan.repetidos, [{ nombre: 'Celular', cantidad: 2 }])
})

test('B2: configuraciones del mismo nombre pero distintas (otro total, otra cuota u otro monto) generan las dos', () => {
  const ctx = { userId: USER, anio: 2027, mes: 1 }
  for (const otra of [
    config('c2', 'Celular', '1/12'),
    config('c2', 'Celular', '4/6'),
    config('c2', 'Celular', '2/6', { monto: 80000 }),
    config('c2', 'Celular', '2/6', { tipo_de_gasto: 'Ocio' }),
    config('c2', 'Celular', '2/6', { gastos_con_tarjeta: 'Visa' }),
  ]) {
    const plan = planificarDuplicacionGastosFijos(
      [config('c1', 'Celular', '2/6'), otra] as unknown as GastoFijoConfig[],
      new Set(),
      ctx,
    )
    assert.equal(plan.aInsertar.length, 2, JSON.stringify(otra))
    assert.equal(plan.aActualizarCuota.length, 2)
    assert.deepEqual(plan.repetidos, [])
  }
})

test('B2: idénticas ya completadas se retiran todas a la vez', () => {
  const configs = [config('c1', 'Celular', '6/6'), config('c2', 'Celular', '6/6')] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(configs, new Set(), { userId: USER, anio: 2027, mes: 1 })
  assert.deepEqual(plan.aEliminarIds, ['c1', 'c2'])
  assert.equal(plan.aInsertar.length, 0)
})

test('A2: dos configuraciones distintas (nombres distintos) siguen duplicándose las dos', () => {
  const configs = [config('c1', 'Celular', '1/6'), config('c2', 'Netflix', null)] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(configs, new Set(), { userId: USER, anio: 2027, mes: 1 })
  assert.equal(plan.aInsertar.length, 2)
  assert.deepEqual(plan.repetidos, [])
})

test('A2: caso normal idéntico al legacy: avanza, retira completadas y respeta lo ya existente', () => {
  const configs = [
    config('a', 'Celular', '2/6'),
    config('b', 'Seguro', '6/6'),
    config('c', 'Gym', null),
    config('d', 'Ya existe', null),
  ] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(configs, new Set(['Ya existe']), { userId: USER, anio: 2027, mes: 1 })
  assert.deepEqual(plan.aInsertar.map((g) => [g.nombre, g.cuotas]), [['Celular', '3/6'], ['Gym', null]])
  assert.deepEqual(plan.aActualizarCuota, [{ id: 'a', cuotas: '3/6' }])
  assert.deepEqual(plan.aEliminarIds, ['b'])
  assert.deepEqual(plan.omitidos, ['Ya existe'])
})

test('A2: reintento tras fallo parcial adelanta la configuración rezagada en vez de repetir la cuota', () => {
  // Gasto 3/6 ya insertado en enero, pero la config se quedó en 2/6.
  const configs = [config('a', 'Celular', '2/6')] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(
    configs,
    new Set(['Celular']),
    { userId: USER, anio: 2027, mes: 1 },
    new Map([['Celular', ['3/6']]]),
  )
  assert.equal(plan.aInsertar.length, 0)
  assert.deepEqual(plan.aActualizarCuota, [{ id: 'a', cuotas: '3/6' }])
})

test('A2: si la config ya está al día o más adelantada, el reintento no la toca', () => {
  const alDia = planificarDuplicacionGastosFijos(
    [config('a', 'Celular', '3/6')] as unknown as GastoFijoConfig[],
    new Set(['Celular']),
    { userId: USER, anio: 2027, mes: 1 },
    new Map([['Celular', ['3/6']]]),
  )
  assert.deepEqual(alDia.aActualizarCuota, [])
  const adelantada = planificarDuplicacionGastosFijos(
    [config('a', 'Celular', '5/6')] as unknown as GastoFijoConfig[],
    new Set(['Celular']),
    { userId: USER, anio: 2027, mes: 1 },
    new Map([['Celular', ['3/6']]]),
  )
  assert.deepEqual(adelantada.aActualizarCuota, [])
})

test('A2: un gasto manual con otro total de cuotas no altera la configuración', () => {
  const plan = planificarDuplicacionGastosFijos(
    [config('a', 'Celular', '2/6')] as unknown as GastoFijoConfig[],
    new Set(['Celular']),
    { userId: USER, anio: 2027, mes: 1 },
    new Map([['Celular', ['5/12']]]),
  )
  assert.deepEqual(plan.aActualizarCuota, [])
})

test('A2 (servicio): reintento tras fallar la actualización de la config no repite la cuota el mes siguiente', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('a', 'Celular', '2/6'))

  // Enero: el gasto 3/6 se inserta pero falla la actualización de la config.
  bd.fallos.add('config_gastos_fijos.update')
  assert.equal((await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)).errores.length, 1)
  assert.equal(bd.tablas.gastos!.filter((g) => g.nombre === 'Celular').length, 1)
  assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '2/6')

  // Reintento de enero.
  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  assert.equal(bd.tablas.gastos!.filter((g) => g.nombre === 'Celular').length, 1, 'no duplica el de enero')
  assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '3/6')

  // Febrero: debe salir 4/6, no 3/6 repetida.
  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 2)
  const feb = bd.tablas.gastos!.filter((g) => g.mes_periodo === 2)
  assert.deepEqual(feb.map((g) => g.cuotas), ['4/6'])
})

test('A2 (servicio): crear el mes dos veces seguidas es idempotente (sin gastos duplicados)', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('a', 'Celular', '2/6'), config('b', 'Gym', null))
  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  assert.equal(bd.tablas.gastos!.length, 2)
  assert.equal(bd.tablas.config_gastos_fijos!.find((c) => c.id === 'a')!.cuotas, '3/6')
})

// --- A4(c): borrar un gasto no toca la configuración (igual que el legacy) ---

test('A4(c): eliminar un gasto no modifica config_gastos_fijos (comportamiento del legacy)', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6'))
  bd.tablas.gastos!.push({ id: 'g1', user_id: USER, nombre: 'Celular', cuotas: '1/6' })
  await eliminarGasto(bd.cliente(), 'g1')
  assert.equal(bd.tablas.gastos!.length, 0)
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
})

// --- Funciones puras de apoyo ---

// Cambio (tercera revisión): ahora se reutiliza solo con UNA config con ese nombre, idéntica (total,
// cuota, monto, tarjeta, categoría) y sin otro gasto igual. Las expectativas anteriores
// («2/6 con c1 y c2 → actualizar c1») dependían de que se eligiera una de varias.
test('decidirConfigCuotas: solo reutiliza la config si es la misma compra completa', () => {
  const nuevo = { nombre: 'Celular', cuotas: '1/6', monto: 100000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: null }
  const ex = (id: string, cuotas: string) => ({ id, nombre: 'Celular', cuotas, monto: 100000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: null })
  assert.deepEqual(decidirConfigCuotas([], nuevo, 0), { accion: 'insertar', otra: null })
  assert.deepEqual(decidirConfigCuotas([ex('c1', '1/6')], nuevo, 0), { accion: 'actualizar', id: 'c1' })
  assert.deepEqual(decidirConfigCuotas([ex('c1', '3/6')], nuevo, 0), { accion: 'insertar', otra: { nombre: 'Celular', cuotas: '3/6' } })
  assert.deepEqual(decidirConfigCuotas([ex('c1', '1/12')], nuevo, 0), { accion: 'insertar', otra: { nombre: 'Celular', cuotas: '1/12' } })
  assert.deepEqual(decidirConfigCuotas([ex('c1', '1/6'), ex('c2', '2/6')], nuevo, 0), {
    accion: 'insertar',
    otra: { nombre: 'Celular', cuotas: '1/6' },
  })
  assert.deepEqual(decidirConfigCuotas([ex('c1', '1/6')], { ...nuevo, nombre: 'Otro' }, 0), { accion: 'insertar', otra: null })
})

test('cuotasPorNombre conserva TODAS las cuotas de cada nombre (ya no gana la mayor)', () => {
  const m = cuotasPorNombre([
    { nombre: 'Celular', cuotas: '2/6' },
    { nombre: 'Celular', cuotas: '3/6' },
    { nombre: 'Gym', cuotas: null },
  ])
  assert.deepEqual(m.get('Celular'), ['2/6', '3/6'])
  assert.deepEqual(m.get('Gym'), [null])
})

test('mensajes de aviso', () => {
  assert.equal(
    mensajeFijosRepetidos({ nombre: 'Celular', cantidad: 3 }),
    'Tienes 3 gastos fijos iguales llamados «Celular». Se generó una cuota por cada uno. Si es un duplicado, borra el sobrante en Gastos fijos.',
  )
  assert.equal(
    mensajeConfigReutilizada('Celular'),
    'Ya existía «Celular» en tus gastos fijos con la misma cuota; se usó esa configuración en vez de crear otra. Si era una compra distinta, añádela en Gastos fijos.',
  )
})

// --- I2: la puesta al día de un reintento solo actúa si es inequívoca ---

test('I2: con dos compras del mismo nombre el reintento NO adelanta ninguna config', () => {
  const ctx = { userId: USER, anio: 2027, mes: 1 }
  const configs = [config('a', 'Celular', '2/6'), config('b', 'Celular', '2/12')] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(configs, new Set(['Celular']), ctx, new Map([['Celular', ['3/6']]]))
  assert.deepEqual(plan.aActualizarCuota, [])
  // Escenario de la auditoría: config B 2/6 no debe saltar a 5/6 por la cuota de A.
  const dos = [config('a', 'Celular', '4/6'), config('b', 'Celular', '2/6', { monto: 70000 })] as unknown as GastoFijoConfig[]
  const plan2 = planificarDuplicacionGastosFijos(dos, new Set(['Celular']), ctx, new Map([['Celular', ['5/6']]]))
  assert.deepEqual(plan2.aActualizarCuota, [])
})

test('I2: con varios gastos del mismo nombre en el mes, o un salto de más de una cuota, no se adelanta', () => {
  const ctx = { userId: USER, anio: 2027, mes: 1 }
  const configs = [config('a', 'Celular', '2/6')] as unknown as GastoFijoConfig[]
  assert.deepEqual(
    planificarDuplicacionGastosFijos(configs, new Set(['Celular']), ctx, new Map([['Celular', ['3/6', '5/6']]])).aActualizarCuota,
    [],
  )
  assert.deepEqual(
    planificarDuplicacionGastosFijos(configs, new Set(['Celular']), ctx, new Map([['Celular', ['5/6']]])).aActualizarCuota,
    [],
  )
})

// Cambio: ya no se fusiona, así que dos configuraciones idénticas son «dos configuraciones con
// ese nombre» y la puesta al día no se arriesga (antes se adelantaban las dos).
test('I2: dos configuraciones idénticas (mismo nombre): el reintento no adelanta ninguna', () => {
  const ctx = { userId: USER, anio: 2027, mes: 1 }
  const configs = [config('a', 'Celular', '2/6'), config('b', 'Celular', '2/6')] as unknown as GastoFijoConfig[]
  const plan = planificarDuplicacionGastosFijos(configs, new Set(['Celular']), ctx, new Map([['Celular', ['3/6']]]))
  assert.deepEqual(plan.aActualizarCuota, [])
})

// --- Recorridos completos mes a mes (el resultado no depende del orden de las filas) ---

function mesN(i: number): { anio: number; mes: number } {
  return { anio: 2027 + Math.floor(i / 12), mes: (i % 12) + 1 }
}

async function recorrer(bd: BdMemoria, meses: number): Promise<void> {
  for (let i = 0; i < meses; i++) {
    const { anio, mes } = mesN(i)
    await duplicarFijosAlNuevoMes(bd.cliente(), USER, anio, mes)
  }
}

function cuotasGeneradas(bd: BdMemoria, nombre: string, monto?: number): string[] {
  return bd.tablas
    .gastos!.filter((g) => g.nombre === nombre && (monto === undefined || g.monto === monto))
    .map((g) => String(g.cuotas))
    .sort()
}

const MODOS = ['insercion', 'invertido'] as const

for (const modo of MODOS) {
  test(`B2 [${modo}]: dos compras con el mismo nombre y OTRO TOTAL: se generan todas las cuotas de ambas`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(
      config('c1', 'Celular', '2/6', { monto: 100000 }),
      config('c2', 'Celular', '1/12', { monto: 50000 }),
    )
    await recorrer(bd, 14)
    assert.deepEqual(cuotasGeneradas(bd, 'Celular', 100000), ['3/6', '4/6', '5/6', '6/6'])
    assert.deepEqual(
      cuotasGeneradas(bd, 'Celular', 50000),
      ['10/12', '11/12', '12/12', '2/12', '3/12', '4/12', '5/12', '6/12', '7/12', '8/12', '9/12'],
    )
    assert.equal(bd.tablas.config_gastos_fijos!.length, 0, 'ambas se retiran al completarse')
  })

  test(`B2 [${modo}]: mismo nombre y total, OTRA CUOTA: ninguna se pierde ni se duplica`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '2/6'), config('c2', 'Celular', '4/6'))
    await recorrer(bd, 6)
    // A: 3,4,5,6 · B: 5,6
    assert.deepEqual(cuotasGeneradas(bd, 'Celular'), ['3/6', '4/6', '5/6', '5/6', '6/6', '6/6'])
    assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  })

  test(`B2 [${modo}]: mismo nombre, total y cuota pero OTRO MONTO: son dos compras`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(
      config('c1', 'Celular', '2/6', { monto: 100000 }),
      config('c2', 'Celular', '2/6', { monto: 80000 }),
    )
    await recorrer(bd, 6)
    assert.deepEqual(cuotasGeneradas(bd, 'Celular', 100000), ['3/6', '4/6', '5/6', '6/6'])
    assert.deepEqual(cuotasGeneradas(bd, 'Celular', 80000), ['3/6', '4/6', '5/6', '6/6'])
    assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  })

  test(`B2 [${modo}]: dos configuraciones IDÉNTICAS: una cuota cada una por mes hasta completar y NO resucitan después`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '2/6'), config('c2', 'Celular', '2/6'))
    await recorrer(bd, 7) // 4 cuotas + retirada + dos meses más
    assert.deepEqual(cuotasGeneradas(bd, 'Celular'), ['3/6', '3/6', '4/6', '4/6', '5/6', '5/6', '6/6', '6/6'])
    assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  })

  test(`B2 [${modo}]: el servicio informa de los fijos repetidos`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '2/6'), config('c2', 'Celular', '2/6'), config('c3', 'Gym', null))
    const r = await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
    assert.deepEqual(r.repetidos, [{ nombre: 'Celular', cantidad: 2 }])
    const sinRepetidos = new BdMemoria()
    sinRepetidos.tablas.config_gastos_fijos!.push(config('c3', 'Gym', null))
    assert.deepEqual((await duplicarFijosAlNuevoMes(sinRepetidos.cliente(), USER, 2027, 1)).repetidos, [])
  })

  test(`I2 [${modo}]: reintento con dos compras del mismo nombre no adelanta la config equivocada`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.config_gastos_fijos!.push(config('a', 'Celular', '4/6'), config('b', 'Celular', '2/6', { monto: 70000 }))
    // Primer intento: se insertan ambos gastos pero falla la primera actualización.
    bd.fallos.add('config_gastos_fijos.update')
    assert.equal((await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)).errores.length, 1)
    assert.deepEqual(cuotasGeneradas(bd, 'Celular'), ['3/6', '5/6'])
    // Reintento: hay dos compras con ese nombre, no se adelanta nada a ciegas.
    await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
    assert.deepEqual(cuotasGeneradas(bd, 'Celular'), ['3/6', '5/6'], 'no duplica')
    const porId = Object.fromEntries(bd.tablas.config_gastos_fijos!.map((c) => [c.id, c.cuotas]))
    assert.notEqual(porId.b, '5/6', 'B no salta a 5/6 por la cuota de A')
  })

  // Cambio (tercera revisión): con otra compra del mismo nombre y total «esta y las siguientes» ya
  // no se ofrece (es ambiguo: la configuración podría ser de la otra). Solo se borra esa cuota.
  test(`I1 [${modo}]: con otra compra del mismo nombre y total «esta y las siguientes» es ambiguo y no borra nada`, async () => {
    const bd = new BdMemoria()
    bd.modo = modo
    // Compra A (dic: 2/6) y compra B (dic: 4/6) con el mismo nombre y total.
    bd.tablas.config_gastos_fijos!.push(config('ca', 'Celular', '2/6'), config('cb', 'Celular', '4/6', { monto: 60000 }))
    bd.tablas.gastos!.push(
      { id: 'ga', user_id: USER, nombre: 'Celular', cuotas: '2/6', monto: 100000, anio_periodo: 2026, mes_periodo: 12 },
      { id: 'gb', user_id: USER, nombre: 'Celular', cuotas: '4/6', monto: 60000, anio_periodo: 2026, mes_periodo: 12 },
    )
    await recorrer(bd, 1) // enero: A 3/6, B 5/6
    const gastoA = { id: 'ga', nombre: 'Celular', cuotas: '2/6', anio_periodo: 2026, mes_periodo: 12 }
    const plan = await consultarBorradoCuotas(bd.cliente(), USER, gastoA)
    assert.equal(plan.ambiguo, true)
    await assert.rejects(() => eliminarGastoYSiguientes(bd.cliente(), USER, gastoA, plan), /varias compras iguales/)
    assert.equal(bd.tablas.gastos!.length, 4)
    assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
    // «Solo esta cuota» sí: la compra B y la A siguen su camino.
    await eliminarGasto(bd.cliente(), 'ga')
    await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 2)
    assert.ok(bd.tablas.gastos!.some((g) => g.mes_periodo === 2 && g.cuotas === '6/6'), 'B sigue su camino')
  })
}

test('B1 [servicio]: la compra «Celular 1/6» junto a una config 3/6 sigue apareciendo mes a mes', async () => {
  for (const modo of MODOS) {
    const bd = new BdMemoria()
    bd.modo = modo
    bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
    bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '3/6'))
    const ctx = { userId: USER, periodos: [{ anio: 2026, mes: 12 }] as never, tarjetas: [] }
    await crearGasto(bd.cliente(), ctx, datosCelular, () => true) // 1/6 en dic
    await recorrer(bd, 6)
    // Nueva compra: 2,3,4,5,6 · compra previa: 4,5,6
    assert.deepEqual(cuotasGeneradas(bd, 'Celular').filter((c) => c !== '1/6'), ['2/6', '3/6', '4/6', '4/6', '5/6', '5/6', '6/6', '6/6'])
  }
})

// --- Borrado con cuotas: «solo esta» frente a «esta y las siguientes» ---

function sembrarCelular(bd: BdMemoria): void {
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '2/6'))
  bd.tablas.gastos!.push(
    { id: 'g2', user_id: USER, nombre: 'Celular', cuotas: '2/6', anio_periodo: 2026, mes_periodo: 12 },
  )
}

const gastoElegido = { id: 'g2', nombre: 'Celular', cuotas: '2/6', anio_periodo: 2026, mes_periodo: 12 }

test('Borrado: tras «esta y las siguientes», crear el mes siguiente NO vuelve a generar el gasto', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  bd.tablas.gastos!.push({ id: 'g3', user_id: USER, nombre: 'Celular', cuotas: '3/6', anio_periodo: 2027, mes_periodo: 1 })
  // Con el gasto 3/6 ya creado, la config real guarda 3/6 (la última cuota generada).
  bd.tablas.config_gastos_fijos![0]!.cuotas = '3/6'
  const r = await eliminarConPlan(bd, gastoElegido)
  assert.deepEqual(r, { gastosBorrados: 2, configsBorradas: 1 })
  assert.equal(bd.tablas.gastos!.length, 0)
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 2)
  assert.equal(bd.tablas.gastos!.filter((x) => x.nombre === 'Celular').length, 0)
})

test('Borrado: tras «solo esta», crear el mes siguiente SÍ genera la cuota siguiente', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  await eliminarGasto(bd.cliente(), 'g2')
  await duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1)
  const celulares = bd.tablas.gastos!.filter((x) => x.nombre === 'Celular')
  assert.equal(celulares.length, 1)
  assert.equal(celulares[0]!.cuotas, '3/6')
})

test('Borrado: «esta y las siguientes» solo toca filas del usuario y respeta meses anteriores', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  bd.tablas.gastos!.push(
    { id: 'g1', user_id: USER, nombre: 'Celular', cuotas: '1/6', anio_periodo: 2026, mes_periodo: 11 },
    { id: 'o1', user_id: 'otro', nombre: 'Celular', cuotas: '3/6', anio_periodo: 2027, mes_periodo: 1 },
  )
  bd.tablas.config_gastos_fijos!.push({ ...config('co', 'Celular', '2/6'), user_id: 'otro' })
  await eliminarConPlan(bd, gastoElegido)
  assert.deepEqual(bd.tablas.gastos!.map((x) => x.id).sort(), ['g1', 'o1'])
  assert.deepEqual(bd.tablas.config_gastos_fijos!.map((x) => x.id), ['co'])
})

test('Borrado: si falla a mitad se informa de lo ya borrado y no se anuncia éxito', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  bd.tablas.gastos!.push({ id: 'g3', user_id: USER, nombre: 'Celular', cuotas: '3/6', anio_periodo: 2027, mes_periodo: 1 })
  bd.tablas.config_gastos_fijos![0]!.cuotas = '3/6'
  bd.fallos.add('gastos.delete')
  await assert.rejects(
    () => eliminarConPlan(bd, gastoElegido),
    /Ya se borró: 1 configuración\(es\) de fijos/,
  )
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  assert.equal(bd.tablas.gastos!.length, 2)
})

test('Borrado: un fallo al consultar no borra nada', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  bd.fallos.add('gastos.select')
  await assert.rejects(() => eliminarConPlan(bd, gastoElegido), /consultar/)
  assert.equal(bd.tablas.gastos!.length, 1)
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
})

test('crearGasto acepta una confirmación asíncrona para crear el mes', async () => {
  const bd = new BdMemoria()
  const ctx = { userId: USER, periodos: [] as never, tarjetas: [{ id: 't', nombre: 'Visa', dia_corte: 15 }] as never }
  const datos = { ...datosCelular, gastos_con_tarjeta: 'Visa', cuotas: '' }
  const no = await crearGasto(bd.cliente(), ctx, datos, async () => false)
  assert.equal(no.estado, 'cancelado')
  assert.equal(bd.tablas.gastos!.length, 0)
  const si = await crearGasto(bd.cliente(), ctx, datos, async () => true)
  assert.equal(si.estado, 'creado')
})

test('Borrado: si no se borran todas las filas pedidas (p. ej. RLS) se informa y no se anuncia éxito', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  // Config de otro usuario con el mismo id lógico no cuenta; simulamos que la BD
  // devuelve menos filas borradas de las pedidas ocultando la config del filtro.
  bd.tablas.config_gastos_fijos![0]!.user_id = USER
  const plan = await consultarBorradoCuotas(bd.cliente(), USER, gastoElegido)
  const original = bd.from.bind(bd)
  bd.from = (tabla: string) => {
    const c = original(tabla) as unknown as { select: (...a: unknown[]) => unknown }
    if (tabla === 'gastos') {
      const sel = c.select.bind(c)
      let esBorrado = false
      const d = (c as unknown as { delete: () => unknown }).delete.bind(c)
      ;(c as unknown as { delete: () => unknown }).delete = () => {
        esBorrado = true
        return d()
      }
      c.select = (...a: unknown[]) => {
        const r = sel(...a) as { then: PromiseLike<unknown>['then'] }
        if (!esBorrado) return r
        // Resultado vacío: RLS no dejó borrar nada.
        return { ...r, eq: () => r, in: () => r, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok) }
      }
    }
    return c as never
  }
  await assert.rejects(() => eliminarGastoYSiguientes(bd.cliente(), USER, gastoElegido, plan), /solo se borraron 0 de 1/)
})

test('Borrado: si otra pestaña ya borró filas, no se trata como fallo de permisos', async () => {
  const bd = new BdMemoria()
  sembrarCelular(bd)
  bd.tablas.gastos!.push({ id: 'g3', user_id: USER, nombre: 'Celular', cuotas: '3/6', anio_periodo: 2027, mes_periodo: 1 })
  bd.tablas.config_gastos_fijos![0]!.cuotas = '3/6'
  // Justo antes de borrar las cuotas posteriores, otra pestaña borra g3.
  bd.antesDeBorrar.set('gastos', () => {
    bd.tablas.gastos = bd.tablas.gastos!.filter((g) => g.id !== 'g3')
  })
  const r = await eliminarConPlan(bd, gastoElegido)
  assert.equal(r.configsBorradas, 1)
  assert.equal(bd.tablas.gastos!.length, 0)
})
