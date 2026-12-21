import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BdMemoria, USER, config, datosCelular } from './bd-memoria.pruebas.ts'
import * as borrado from './cuotas-borrado.ts'
import * as fijos from './fijos.ts'
import * as servicio from './movimientos-servicio.ts'
import * as periodosSrv from './periodos-servicio.ts'
import type { GastoFijoConfig } from './tipos.ts'

// Segunda revisión de la lógica de cuotas (H1–H6 y menores). Cada prueba se
// escribió ANTES de la corrección y falló contra el código anterior.

const TARJETAS = [
  { id: 'ta', nombre: 'A', dia_corte: 28 },
  { id: 'tb', nombre: 'B', dia_corte: 28 },
] as never

function ctxDic(bd: BdMemoria) {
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

function cuotasDe(bd: BdMemoria, nombre: string): string[] {
  return bd.tablas.gastos!.filter((g) => g.nombre === nombre).map((g) => String(g.cuotas)).sort()
}

// ---------------------------------------------------------------- H1

// Corregido en la tercera revisión: el nombre y el contenido anteriores no probaban lo que decían
// (el gasto previo estaba siempre en el mismo período y no había variante de período). Ahora
// cubre de verdad otro monto, otra tarjeta, otra categoría y otro período.
test('H1: otra «Compra Falabella» 1/3 con otro monto, otra tarjeta, otra categoría u otro período NO pisa la configuración existente', async () => {
  const variantes: Array<Record<string, unknown>> = [
    { monto: 60000 },
    { gastos_con_tarjeta: 'B' },
    { tipo_de_gasto: 'Ocio' },
    {}, // todo igual: lo que cambia es el período del gasto previo
  ]
  for (const mesPrevio of [11, 12]) {
    for (const variante of variantes) {
      const etiqueta = `${JSON.stringify(variante)} con el gasto previo en el mes ${mesPrevio}`
      const bd = new BdMemoria()
      bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 11 }, { user_id: USER, anio: 2026, mes: 12 })
      bd.tablas.config_gastos_fijos!.push(config('c1', 'Compra Falabella', '1/3', { gastos_con_tarjeta: 'A' }))
      bd.tablas.gastos!.push(gastoDe('g1', 'Compra Falabella', '1/3', 2026, mesPrevio, { gastos_con_tarjeta: 'A' }))
      const datos = {
        ...datosCelular,
        nombre: 'Compra Falabella',
        cuotas: '1/3',
        gastos_con_tarjeta: 'A',
        ...variante,
      }
      const r = await servicio.crearGasto(bd.cliente(), ctxDic(bd), datos, () => true)
      assert.equal(r.estado, 'creado')
      if (r.estado !== 'creado') return
      assert.equal(bd.tablas.config_gastos_fijos!.length, 2, etiqueta)
      const c1 = bd.tablas.config_gastos_fijos!.find((c) => c.id === 'c1')!
      assert.equal(c1.monto, 100000, `la primera compra conserva su monto: ${etiqueta}`)
      assert.equal(c1.tipo_de_gasto, 'Servicios')
      assert.equal(c1.gastos_con_tarjeta, 'A')
      assert.match(r.avisos.join('|'), /Ya tienes otra compra «Compra Falabella» en cuotas \(1\/3\)/, etiqueta)
    }
  }
})

test('H1: dos televisores iguales (compra gemela real) generan cada uno sus N cuotas y se retiran al completarse', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  const datos = { ...datosCelular, nombre: 'Televisor', cuotas: '1/3' }
  for (let i = 0; i < 2; i++) {
    const r = await servicio.crearGasto(bd.cliente(), ctxDic(bd), datos, () => true)
    assert.equal(r.estado, 'creado')
  }
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2, 'una configuración por televisor')
  await crearMeses(bd, [2027, 1], 3)
  assert.deepEqual(cuotasDe(bd, 'Televisor'), ['1/3', '1/3', '2/3', '2/3', '3/3', '3/3'])
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
  await crearMeses(bd, [2027, 4], 1)
  assert.equal(cuotasDe(bd, 'Televisor').length, 6, 'no resucitan')
})

// Cambio: antes «recrear» con otro monto, categoría y tarjeta pisaba la config. Ahora solo se
// reutiliza si TODO coincide (la identidad de la compra); con algo distinto es otra compra.
test('H1: recrear con otro monto, categoría o tarjeta NO pisa la config: se inserta otra y se avisa', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '1/6', { monto: 90000, gastos_con_tarjeta: 'A' }))
  const datos = { ...datosCelular, monto: 120000, tipo_de_gasto: 'Ocio', gastos_con_tarjeta: 'B', prioridad: 'Alta' }
  const r = await servicio.crearGasto(bd.cliente(), ctxDic(bd), datos, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(bd.tablas.config_gastos_fijos!.length, 2)
  const c = bd.tablas.config_gastos_fijos!.find((x) => x.id === 'c1')!
  assert.deepEqual([c.monto, c.tipo_de_gasto, c.gastos_con_tarjeta, c.prioridad], [90000, 'Servicios', 'A', 'Media'])
  assert.equal(r.avisos.length, 1)
})

test('H1 (pura): decidirConfigCuotas solo reutiliza si no hay OTRO gasto con ese nombre y cuota (en ningún período)', () => {
  const nuevo = { nombre: 'Celular', cuotas: '1/6', monto: 100000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: null }
  const ex = [{ id: 'c1', ...nuevo }]
  assert.deepEqual(fijos.decidirConfigCuotas(ex, nuevo, 0), { accion: 'actualizar', id: 'c1' })
  assert.deepEqual(fijos.decidirConfigCuotas(ex, nuevo, 1), {
    accion: 'insertar',
    otra: { nombre: 'Celular', cuotas: '1/6' },
  })
})

test('H1 (pura): con dos configuraciones que encajan no se adivina cuál reutilizar: se inserta otra', () => {
  const nuevo = { nombre: 'Celular', cuotas: '1/6', monto: 100000, tipo_de_gasto: 'Servicios', gastos_con_tarjeta: null }
  const ex = [
    { id: 'c1', ...nuevo },
    { id: 'c2', ...nuevo },
  ]
  assert.equal(fijos.decidirConfigCuotas(ex, nuevo, 0).accion, 'insertar')
})

// ---------------------------------------------------------------- B2 / gemelas

const ctxEne = { userId: USER, anio: 2027, mes: 1 }

// Cambio (tercera revisión): ya no existe la regla de «gemelas según el mes de origen» ni la
// fusión. Las tres pruebas anteriores consagraban «con un solo gasto en el origen se fusiona»;
// ahora siempre se genera una cuota por configuración y solo se avisa.
test('B2/H1 (plan): configs idénticas generan todas su cuota, con o sin gastos en el mes de origen, y se avisa', () => {
  const configs = [config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3')] as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(configs, new Set(), ctxEne)
  assert.equal(plan.aInsertar.length, 2)
  assert.deepEqual(plan.repetidos, [{ nombre: 'TV', cantidad: 2 }])
})

test('B2/H1 (plan): 3 configs idénticas generan las 3', () => {
  const configs = [config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3'), config('c3', 'TV', '1/3')] as unknown as GastoFijoConfig[]
  const plan = fijos.planificarDuplicacionGastosFijos(configs, new Set(), ctxEne)
  assert.equal(plan.aInsertar.length, 3)
  assert.deepEqual(plan.repetidos, [{ nombre: 'TV', cantidad: 3 }])
})

test('B2/H1 (servicio): gemelas reales sembradas a mano recorren sus N cuotas cada una', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3'))
  bd.tablas.gastos!.push(gastoDe('g1', 'TV', '1/3', 2026, 12), gastoDe('g2', 'TV', '1/3', 2026, 12))
  await crearMeses(bd, [2027, 1], 4)
  assert.deepEqual(cuotasDe(bd, 'TV'), ['1/3', '1/3', '2/3', '2/3', '3/3', '3/3'])
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
})

test('B2/H1 (servicio): configuración duplicada con un solo gasto en el origen: dos cadenas (como el legacy), sin resurrección', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '1/3'), config('c2', 'TV', '1/3'))
  bd.tablas.gastos!.push(gastoDe('g1', 'TV', '1/3', 2026, 12))
  await crearMeses(bd, [2027, 1], 4)
  assert.deepEqual(cuotasDe(bd, 'TV'), ['1/3', '2/3', '2/3', '3/3', '3/3'])
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0)
})

// ---------------------------------------------------------------- B2 una sola escritura

test('B2: las configuraciones idénticas se avanzan con UNA escritura: no pueden quedar desparejadas', async () => {
  for (const n of [1, 2]) {
    const bd = new BdMemoria()
    bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '2/6'), config('c2', 'TV', '2/6'))
    bd.fallaEnLlamada.set('config_gastos_fijos.update', n)
    await periodosSrv.duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1).catch(() => undefined)
    const cuotas = new Set(bd.tablas.config_gastos_fijos!.map((c) => c.cuotas))
    assert.equal(cuotas.size, 1, `fallo en la escritura ${n}: ${JSON.stringify([...cuotas])}`)
  }
})

test('B2: las idénticas completadas se retiran con UN solo borrado', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('c1', 'TV', '3/3'), config('c2', 'TV', '3/3'))
  bd.fallaEnLlamada.set('config_gastos_fijos.delete', 2)
  await periodosSrv.duplicarFijosAlNuevoMes(bd.cliente(), USER, 2027, 1).catch(() => undefined)
  assert.equal(bd.tablas.config_gastos_fijos!.length, 0, 'ambas desaparecen juntas')
})

// ---------------------------------------------------------------- H2

function sembrarMesConTodo(bd: BdMemoria): void {
  bd.tablas.config_gastos_fijos!.push(config('a', 'Celular', '2/6'))
  bd.tablas.config_ingresos_fijos!.push({ id: 'i1', user_id: USER, nombre: 'Salario', monto: 5000000, tipo_de_ingreso: 'Salario' })
}

test('H2: si falla el bloque de gastos fijos, los ingresos fijos se duplican igual y el error se devuelve', async () => {
  const bd = new BdMemoria()
  sembrarMesConTodo(bd)
  bd.fallos.add('gastos.insert')
  const r = await periodosSrv.asegurarPeriodoExiste(bd.cliente(), [], USER, 2027, 1)
  assert.equal(r.yaExistia, false)
  assert.equal(r.errores.length, 1)
  assert.match(r.errores[0]!, /gastos fijos/)
  assert.equal(bd.tablas.periodos!.length, 1)
  assert.equal(bd.tablas.ingresos!.filter((i) => i.nombre === 'Salario').length, 1)
  assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '2/6', 'sin gasto insertado la config no avanza')
})

test('H2: si falla el bloque de ingresos, los gastos fijos y los anuales se procesan y se devuelven todos los errores', async () => {
  const bd = new BdMemoria()
  sembrarMesConTodo(bd)
  bd.fallos.add('ingresos.insert')
  bd.fallos.add('gastos_anuales_plan.select')
  const r = await periodosSrv.asegurarPeriodoExiste(bd.cliente(), [], USER, 2027, 1)
  assert.equal(r.errores.length, 2)
  assert.match(r.errores.join('|'), /ingresos fijos/)
  assert.match(r.errores.join('|'), /anuales/)
  assert.deepEqual(cuotasDe(bd, 'Celular'), ['3/6'])
})

test('H2: «Completar el mes» tras un fallo termina el trabajo y ejecutarlo dos veces no duplica ni salta cuotas', async () => {
  const bd = new BdMemoria()
  sembrarMesConTodo(bd)
  bd.fallos.add('gastos.insert')
  const r = await periodosSrv.asegurarPeriodoExiste(bd.cliente(), [], USER, 2027, 1)
  assert.equal(r.errores.length, 1)
  for (let i = 0; i < 2; i++) {
    const c = await periodosSrv.completarMes(bd.cliente(), USER, 2027, 1)
    assert.deepEqual(c.errores, [])
    assert.deepEqual(cuotasDe(bd, 'Celular'), ['3/6'])
    assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '3/6')
    assert.equal(bd.tablas.ingresos!.filter((x) => x.nombre === 'Salario').length, 1)
  }
  await crearMeses(bd, [2027, 2], 1)
  assert.deepEqual(cuotasDe(bd, 'Celular'), ['3/6', '4/6'], 'febrero no salta ni repite')
})

test('H2: tras fallar la actualización de la config, «Completar» la pone al día sin repetir la cuota', async () => {
  const bd = new BdMemoria()
  sembrarMesConTodo(bd)
  bd.fallos.add('config_gastos_fijos.update')
  const r = await periodosSrv.asegurarPeriodoExiste(bd.cliente(), [], USER, 2027, 1)
  assert.equal(r.errores.length, 1)
  assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '2/6')
  const c = await periodosSrv.completarMes(bd.cliente(), USER, 2027, 1)
  assert.deepEqual(c.errores, [])
  assert.deepEqual(cuotasDe(bd, 'Celular'), ['3/6'])
  assert.equal(bd.tablas.config_gastos_fijos![0]!.cuotas, '3/6')
})

// ---------------------------------------------------------------- H3 / H4 / H5 (puras)

const g = (id: string, nombre: string, cuotas: string | null, anio: number, mes: number, extra = {}) => ({
  id,
  nombre,
  cuotas,
  anio_periodo: anio,
  mes_periodo: mes,
  ...extra,
})
const cfg = (id: string, nombre: string, cuotas: string | null) => ({ id, nombre, cuotas })

test('H3: el mensaje de éxito usa los recuentos reales y, sin configuraciones borradas, lo dice y remite a Gastos fijos', () => {
  assert.equal(
    borrado.mensajeBorradoCompletado({ gastosBorrados: 3, configsBorradas: 1 }),
    'Compra eliminada: 3 cuotas y 1 configuración de fijos.',
  )
  assert.equal(
    borrado.mensajeBorradoCompletado({ gastosBorrados: 1, configsBorradas: 2 }),
    'Compra eliminada: 1 cuota y 2 configuraciones de fijos.',
  )
  const sin = borrado.mensajeBorradoCompletado({ gastosBorrados: 2, configsBorradas: 0 })
  assert.match(sin, /2 cuotas/)
  assert.match(sin, /No se borró ninguna configuración de fijos/)
  assert.match(sin, /Gastos fijos/)
  assert.doesNotMatch(sin, /y su configuración/)
})

// Cambio (tercera revisión): un gasto del mismo nombre y total fuera de la cadena hace el plan
// ambiguo (antes se listaba en `gastosNoTocados` y se borraba el resto).
test('H4: un gasto del mismo nombre y total fuera de la progresión hace el plan ambiguo (otro total no cuenta)', () => {
  const a2 = g('a2', 'Celular', '2/6', 2026, 11)
  const a3 = g('a3', 'Celular', '3/6', 2026, 12)
  const fuera = g('f', 'Celular', '5/6', 2026, 12)
  const otroTotal = g('o', 'Celular', '1/12', 2026, 12)
  const plan = borrado.planificarBorradoCuotas(a2, [a2, a3, fuera, otroTotal], [], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.gastoIds, ['a2'])
  const sinFuera = borrado.planificarBorradoCuotas(a2, [a2, a3, otroTotal], [], 'esta_y_siguientes')
  assert.equal(sinFuera.ambiguo, false)
  assert.deepEqual(sinFuera.gastoIds, ['a2', 'a3'])
})

test('H4: el texto del diálogo dice exactamente qué se borra y qué configuraciones quedan fuera, sin prometer lo que no hace', () => {
  const a2 = g('a2', 'Celular', '2/6', 2026, 11)
  const a3 = g('a3', 'Celular', '3/6', 2026, 12)
  const plan = borrado.planificarBorradoCuotas(a2, [a2, a3], [cfg('c1', 'Celular', '3/6'), cfg('c2', 'Celular', '1/6'), cfg('c3', 'Celular', '5/6')], 'esta_y_siguientes')
  const t = borrado.describirPlanBorrado(plan, 'Celular')
  assert.match(t.queSeBorra, /2 cuotas/)
  assert.match(t.queSeBorra, /1 configuración/)
  assert.equal(
    t.noTocado,
    'Quedan 2 configuraciones de «Celular» que no puedo asociar con seguridad a esta compra y no se tocarán; revísalas en Gastos fijos.',
  )
  const sinConfig = borrado.planificarBorradoCuotas(a2, [a2, a3], [], 'esta_y_siguientes')
  const t2 = borrado.describirPlanBorrado(sinConfig, 'Celular')
  assert.match(t2.queSeBorra, /0 configuraciones/)
  assert.doesNotMatch(t2.queSeBorra, /no vuelva a aparecer|no volverá/)
  assert.equal(t2.noTocado, null)
})

test('H5: si hay compras gemelas en el período elegido, «esta y las siguientes» no se ofrece (ambiguo)', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const b = g('b', 'TV', '2/6', 2026, 12)
  const a3 = g('a3', 'TV', '3/6', 2027, 1)
  const b3 = g('b3', 'TV', '3/6', 2027, 1)
  const plan = borrado.planificarBorradoCuotas(a, [a, b, a3, b3], [cfg('c1', 'TV', '3/6'), cfg('c2', 'TV', '3/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.gastoIds, ['a'])
  assert.deepEqual(plan.configIds, [])
  assert.match(borrado.describirPlanBorrado(plan, 'TV').ambiguo ?? '', /Hay varias compras iguales llamadas «TV»; por seguridad solo puedo borrar esta cuota\. Borra las demás una a una o desde Gastos fijos/)
})

test('H5: dos candidatos en un mismo período posterior (aunque no haya gemelos en el elegido) también es ambiguo', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const plan = borrado.planificarBorradoCuotas(a, [a, g('x', 'TV', '3/6', 2027, 1), g('y', 'TV', '3/6', 2027, 1)], [], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, true)
  assert.deepEqual(plan.gastoIds, ['a'])
})

test('H5: con un único gasto elegido y un candidato por período el comportamiento es el de siempre', () => {
  const a = g('a', 'TV', '2/6', 2026, 12)
  const plan = borrado.planificarBorradoCuotas(a, [a, g('x', 'TV', '3/6', 2027, 1)], [cfg('c', 'TV', '3/6')], 'esta_y_siguientes')
  assert.equal(plan.ambiguo, false)
  assert.deepEqual(plan.gastoIds, ['a', 'x'])
  assert.deepEqual(plan.configIds, ['c'])
})

test('menor: texto de «Solo esta cuota» solo promete la cuota siguiente cuando es verdad', () => {
  const t = borrado.textoSoloEstaCuota
  assert.match(t({ esUltima: false, siguienteMesExiste: false, config: 'de_la_cadena' }), /el próximo mes que crees aparecerá la cuota siguiente/i)
  assert.doesNotMatch(t({ esUltima: false, siguienteMesExiste: true, config: 'de_la_cadena' }), /aparecerá/)
  assert.match(t({ esUltima: false, siguienteMesExiste: true, config: 'de_la_cadena' }), /ya creadas en otros meses no se tocan/)
  const ultima = t({ esUltima: true, siguienteMesExiste: false, config: 'de_la_cadena' })
  assert.doesNotMatch(ultima, /aparecerá|cuota siguiente/)
  assert.doesNotMatch(t({ esUltima: false, siguienteMesExiste: false, config: 'ninguna' }), /aparecerá la cuota siguiente/)
  assert.doesNotMatch(t({ esUltima: false, siguienteMesExiste: false, config: 'otra_posible' }), /aparecerá la cuota siguiente|No encuentro/)
})

// ---------------------------------------------------------------- menor: plan confirmado

const gastoElegido = { id: 'g2', nombre: 'Celular', cuotas: '2/6', anio_periodo: 2026, mes_periodo: 12 }

function sembrarCadena(bd: BdMemoria): void {
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Celular', '3/6'))
  bd.tablas.gastos!.push(
    gastoDe('g2', 'Celular', '2/6', 2026, 12),
    gastoDe('g3', 'Celular', '3/6', 2027, 1),
  )
}

test('menor: eliminarGastoYSiguientes ejecuta el plan confirmado; si los datos cambiaron no borra nada', async () => {
  const bd = new BdMemoria()
  sembrarCadena(bd)
  const plan = await servicio.consultarBorradoCuotas(bd.cliente(), USER, gastoElegido)
  // Otra pestaña crea la cuota 4/6 de febrero y adelanta la config antes de confirmar.
  bd.tablas.gastos!.push(gastoDe('g4', 'Celular', '4/6', 2027, 2))
  bd.tablas.config_gastos_fijos![0]!.cuotas = '4/6'
  await assert.rejects(
    () => (servicio.eliminarGastoYSiguientes as (...a: unknown[]) => Promise<unknown>)(bd.cliente(), USER, gastoElegido, plan),
    /volver a abrir/,
  )
  assert.equal(bd.tablas.gastos!.length, 3)
  assert.equal(bd.tablas.config_gastos_fijos!.length, 1)
})

test('menor: con un plan confirmado idéntico se borra lo mostrado', async () => {
  const bd = new BdMemoria()
  sembrarCadena(bd)
  const plan = await servicio.consultarBorradoCuotas(bd.cliente(), USER, gastoElegido)
  const r = await (servicio.eliminarGastoYSiguientes as (...a: unknown[]) => Promise<unknown>)(bd.cliente(), USER, gastoElegido, plan)
  assert.deepEqual(r, { gastosBorrados: 2, configsBorradas: 1 })
  assert.equal(bd.tablas.gastos!.length, 0)
})

test('H5 (servicio): con gemelas no se borra nada aunque se pida «esta y las siguientes»', async () => {
  const bd = new BdMemoria()
  bd.tablas.gastos!.push(gastoDe('g2', 'Celular', '2/6', 2026, 12), gastoDe('g2b', 'Celular', '2/6', 2026, 12))
  const plan = await servicio.consultarBorradoCuotas(bd.cliente(), USER, gastoElegido)
  await assert.rejects(
    () => (servicio.eliminarGastoYSiguientes as (...a: unknown[]) => Promise<unknown>)(bd.cliente(), USER, gastoElegido, plan),
    /varias compras iguales/,
  )
  assert.equal(bd.tablas.gastos!.length, 2)
})

// ---------------------------------------------------------------- H6

const ingresoDatos = {
  nombre: 'Prima',
  monto: 1000000,
  tipo_de_ingreso: 'Salario',
  ingreso_fijo_variable: 'Variable',
  fecha_ingreso: '2026-12-15',
}

test('H6: crearIngreso en un mes que no existe pregunta; si se cancela no guarda nada ni crea el mes', async () => {
  const bd = new BdMemoria()
  const llamadas: Array<[number, number]> = []
  const r = await (servicio.crearIngreso as (...a: unknown[]) => Promise<unknown>)(bd.cliente(), ctxDic(bd), ingresoDatos, async (a: number, m: number) => {
    llamadas.push([a, m])
    return false
  })
  assert.deepEqual(r, { estado: 'cancelado' })
  assert.deepEqual(llamadas, [[2026, 12]])
  assert.equal(bd.tablas.ingresos!.length, 0)
  assert.equal(bd.tablas.periodos!.length, 0)
  const ok = (await (servicio.crearIngreso as (...a: unknown[]) => Promise<{ estado: string }>)(bd.cliente(), ctxDic(bd), ingresoDatos, () => true))
  assert.equal(ok.estado, 'creado')
  assert.equal(bd.tablas.periodos!.length, 1)
})

test('H6: crearGasto SIN tarjeta también pregunta antes de crear un mes', async () => {
  const bd = new BdMemoria()
  const r = await servicio.crearGasto(bd.cliente(), ctxDic(bd), { ...datosCelular, cuotas: '' }, () => false)
  assert.equal(r.estado, 'cancelado')
  assert.equal(bd.tablas.gastos!.length, 0)
  assert.equal(bd.tablas.periodos!.length, 0)
})

test('H6: no pregunta si el mes ya existe', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  let preguntas = 0
  const r = await servicio.crearGasto(bd.cliente(), ctxDic(bd), { ...datosCelular, cuotas: '' }, () => {
    preguntas++
    return false
  })
  assert.equal(r.estado, 'creado')
  assert.equal(preguntas, 0)
})

test('H6: actualizarGasto y actualizarIngreso que llevan a un mes inexistente preguntan y, si se cancela, no cambian nada', async () => {
  const bd = new BdMemoria()
  bd.tablas.periodos!.push({ user_id: USER, anio: 2026, mes: 12 })
  bd.tablas.gastos!.push(gastoDe('g1', 'Celular', null, 2026, 12, { fecha_gasto: '2026-12-05' }))
  bd.tablas.ingresos!.push({ id: 'i1', user_id: USER, nombre: 'Prima', monto: 1, anio_periodo: 2026, mes_periodo: 12 })
  const act = servicio.actualizarGasto as (...a: unknown[]) => Promise<unknown>
  const rg = await act(bd.cliente(), ctxDic(bd), 'g1', { ...datosCelular, cuotas: '', fecha_gasto: '2026-11-05' }, () => false)
  assert.deepEqual(rg, { estado: 'cancelado' })
  assert.equal(bd.tablas.gastos![0]!.mes_periodo, 12)
  const acti = servicio.actualizarIngreso as (...a: unknown[]) => Promise<unknown>
  const ri = await acti(bd.cliente(), ctxDic(bd), 'i1', { ...ingresoDatos, fecha_ingreso: '2026-11-15' }, () => false)
  assert.deepEqual(ri, { estado: 'cancelado' })
  assert.equal(bd.tablas.ingresos![0]!.mes_periodo, 12)
  assert.equal(bd.tablas.periodos!.length, 1, 'no se creó ningún mes')
})

// ---------------------------------------------------------------- menor: avisos que no se pierden

test('menor: si crearGasto falla tras crear el mes, los fijos repetidos y errores del mes viajan en el error', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_gastos_fijos!.push(config('c1', 'Gym', null), config('c2', 'Gym', null))
  bd.fallaEnLlamada.set('gastos.insert', 2) // 1.ª: fijos del mes · 2.ª: el gasto del usuario
  await assert.rejects(
    () => servicio.crearGasto(bd.cliente(), ctxDic(bd), { ...datosCelular, cuotas: '', fecha_gasto: '2027-01-05' }, () => true),
    (e: unknown) => {
      const avisos = (e as { avisos?: string[] }).avisos ?? []
      assert.match(avisos.join('|'), /Gym/)
      return true
    },
  )
})

test('menor: crearGasto devuelve los errores del mes creado a medias', async () => {
  const bd = new BdMemoria()
  bd.tablas.config_ingresos_fijos!.push({ id: 'i1', user_id: USER, nombre: 'Salario', monto: 1, tipo_de_ingreso: 'Salario' })
  bd.fallos.add('ingresos.insert')
  const r = await servicio.crearGasto(bd.cliente(), ctxDic(bd), { ...datosCelular, cuotas: '' }, () => true)
  assert.equal(r.estado, 'creado')
  if (r.estado !== 'creado') return
  assert.equal(r.mesIncompleto?.errores.length, 1)
  assert.match(r.mesIncompleto?.errores[0] ?? '', /ingresos fijos/)
  assert.deepEqual([r.mesIncompleto?.anio, r.mesIncompleto?.mes], [2026, 12])
})
