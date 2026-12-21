import { parsearCuotas } from './cuotas.ts'

// Decisión pura de qué filas se borran al eliminar un gasto con cuotas.
//
//  - 'solo_esta': únicamente ese gasto del mes (igual que el legacy). La
//    configuración de fijos no se toca: el mes siguiente aparece la cuota siguiente.
//  - 'esta_y_siguientes': borra de raíz lo que queda de LA MISMA COMPRA:
//      1. el gasto elegido;
//      2. los gastos posteriores del mismo nombre exacto y mismo total que siguen la
//         progresión exacta de la cadena: cuota.actual - elegido.actual == meses de
//         diferencia entre períodos;
//      3. las configuraciones de config_gastos_fijos de la cadena: mismo nombre y total
//         y cuota actual igual a la ÚLTIMA cuota de la cadena (la del gasto más avanzado
//         que se borra, o la del elegido si no hay posteriores). Es la relación que deja
//         la creación de períodos: tras generar el gasto n/N, la config guarda n/N.
//         Las demás configs del mismo nombre y total NO se borran y se cuentan en
//         `configsNoTocadas` para que el diálogo lo diga.
//      4. AMBIGÜEDAD: no se adivina nada. `ambiguo` es true (y el plan se reduce al
//         gasto elegido, solo esa cuota) si
//           - en algún período hay más de un gasto de la cadena (compras gemelas), o
//           - existe algún gasto con el mismo nombre y total FUERA de la cadena (en
//             cualquier mes: otra compra que podría compartir configuración), o
//           - hay más de una configuración que encaja con la cadena (borrarlas todas
//             podría borrar la de otra compra).
// Los gastos que provienen de un plan anual (gasto_anual_id) nunca se incluyen.

export type AlcanceBorradoCuotas = 'solo_esta' | 'esta_y_siguientes'

export interface GastoBorrable {
  id: string
  nombre: string
  cuotas: string | null
  anio_periodo: number
  mes_periodo: number
  gasto_anual_id?: string | null
}

export interface ConfigBorrable {
  id: string
  nombre: string
  cuotas: string | null
}

export interface PlanBorradoCuotas {
  /** Ids de gastos a borrar: el elegido y, si procede, los posteriores. */
  gastoIds: string[]
  /** Ids de config_gastos_fijos a borrar. */
  configIds: string[]
  /** Cuántas cuotas posteriores ya creadas se borran (sin contar la elegida). */
  posteriores: number
  /** Configs con el mismo nombre y total que NO son de la cadena y no se borran. */
  configsNoTocadas: number
  /** Existe alguna configuración con ese nombre y total (sea o no de esta cadena). */
  hayConfigDelNombre: boolean
  /** No se puede asociar nada con seguridad (ver arriba): solo se borra la cuota elegida. */
  ambiguo: boolean
}

function soloElegido(gasto: GastoBorrable, hayConfigDelNombre = false): PlanBorradoCuotas {
  return { gastoIds: [gasto.id], configIds: [], posteriores: 0, configsNoTocadas: 0, hayConfigDelNombre, ambiguo: false }
}

export function planificarBorradoCuotas(
  gasto: GastoBorrable,
  candidatos: GastoBorrable[],
  configs: ConfigBorrable[],
  alcance: AlcanceBorradoCuotas,
): PlanBorradoCuotas {
  const cuota = parsearCuotas(gasto.cuotas)
  if (alcance === 'solo_esta' || !cuota || gasto.gasto_anual_id) return soloElegido(gasto)
  const periodo = gasto.anio_periodo * 12 + gasto.mes_periodo
  const mismasPorNombreYTotal = configs.filter(
    (c) => c.nombre === gasto.nombre && parsearCuotas(c.cuotas)?.total === cuota.total,
  )
  const hayConfigDelNombre = mismasPorNombreYTotal.length > 0
  const mismos = candidatos.filter((c) => {
    if (c.id === gasto.id || c.nombre !== gasto.nombre || c.gasto_anual_id) return false
    return parsearCuotas(c.cuotas)?.total === cuota.total
  })
  const mesesDe = (c: GastoBorrable): number => c.anio_periodo * 12 + c.mes_periodo - periodo
  const sigueLaCadena = (c: GastoBorrable): boolean => (parsearCuotas(c.cuotas)?.actual ?? 0) - cuota.actual === mesesDe(c)

  const cadena = mismos.filter(sigueLaCadena)
  const fueraDeLaCadena = mismos.filter((c) => !sigueLaCadena(c))
  // Más de un gasto de la cadena en un mismo período (el del elegido incluido): gemelas.
  const porPeriodo = new Map<number, number>([[0, 1]])
  for (const c of cadena) porPeriodo.set(mesesDe(c), (porPeriodo.get(mesesDe(c)) ?? 0) + 1)
  const gemelas = [...porPeriodo.values()].some((n) => n > 1)

  const posteriores = cadena.filter((c) => mesesDe(c) > 0)
  const ultima = posteriores.reduce((max, c) => Math.max(max, parsearCuotas(c.cuotas)?.actual ?? 0), cuota.actual)
  const deLaCadena = mismasPorNombreYTotal.filter((c) => parsearCuotas(c.cuotas)?.actual === ultima)
  if (gemelas || fueraDeLaCadena.length > 0 || deLaCadena.length > 1) {
    return { ...soloElegido(gasto, hayConfigDelNombre), ambiguo: true }
  }
  return {
    gastoIds: [gasto.id, ...posteriores.map((c) => c.id)],
    configIds: deLaCadena.map((c) => c.id),
    posteriores: posteriores.length,
    configsNoTocadas: mismasPorNombreYTotal.length - deLaCadena.length,
    hayConfigDelNombre,
    ambiguo: false,
  }
}

// --- Textos del diálogo y del resultado (puros, para poder probarlos) ---

export interface TextoPlanBorrado {
  /** Qué se borrará exactamente (n cuotas, m configuraciones). Vacío si el plan es ambiguo. */
  queSeBorra: string
  /** Aviso de lo que queda fuera, o null si no queda nada. */
  noTocado: string | null
  /** Explicación de la ambigüedad (compras gemelas), o null. */
  ambiguo: string | null
}

export function describirPlanBorrado(plan: PlanBorradoCuotas, nombre: string): TextoPlanBorrado {
  if (plan.ambiguo) {
    return {
      queSeBorra: '',
      noTocado: null,
      ambiguo: `Hay varias compras iguales llamadas «${nombre}»; por seguridad solo puedo borrar esta cuota. Borra las demás una a una o desde Gastos fijos.`,
    }
  }
  const n = plan.gastoIds.length
  const m = plan.configIds.length
  const cuotas = n === 1 ? 'Se borrará 1 cuota' : `Se borrarán ${n} cuotas`
  const configs = `${m} ${m === 1 ? 'configuración' : 'configuraciones'} de fijos`
  const queSeBorra = `${cuotas} y ${configs}.${m > 0 ? ' Esa configuración deja de generar cuotas nuevas.' : ''}`
  const fuera = plan.configsNoTocadas
  const noTocado =
    fuera === 0
      ? null
      : fuera === 1
        ? `Queda 1 configuración de «${nombre}» que no puedo asociar con seguridad a esta compra y no se tocará; revísala en Gastos fijos.`
        : `Quedan ${fuera} configuraciones de «${nombre}» que no puedo asociar con seguridad a esta compra y no se tocarán; revísalas en Gastos fijos.`
  return { queSeBorra, noTocado, ambiguo: null }
}

/** Mensaje de éxito de «Esta y las siguientes», construido con los recuentos reales. */
export function mensajeBorradoCompletado(r: { gastosBorrados: number; configsBorradas: number }): string {
  const n = r.gastosBorrados
  const cuotas = `${n} ${n === 1 ? 'cuota' : 'cuotas'}`
  if (r.configsBorradas > 0) {
    const m = r.configsBorradas
    return `Compra eliminada: ${cuotas} y ${m} ${m === 1 ? 'configuración' : 'configuraciones'} de fijos.`
  }
  return `${n === 1 ? 'Se eliminó' : 'Se eliminaron'} ${cuotas}. No se borró ninguna configuración de fijos: si la compra sigue apareciendo al crear meses, revísala en Gastos fijos.`
}

/** Qué se sabe de la configuración de fijos de la compra, para no prometer lo que no es cierto. */
export type EstadoConfigCompra = 'de_la_cadena' | 'otra_posible' | 'ninguna'

export function estadoConfigDelPlan(plan: Pick<PlanBorradoCuotas, 'configIds' | 'hayConfigDelNombre'>): EstadoConfigCompra {
  if (plan.configIds.length > 0) return 'de_la_cadena'
  return plan.hayConfigDelNombre ? 'otra_posible' : 'ninguna'
}

/** Texto de «Solo esta cuota»: solo promete la cuota siguiente cuando es verdad. */
export function textoSoloEstaCuota(c: { esUltima: boolean; siguienteMesExiste: boolean; config: EstadoConfigCompra }): string {
  const base = 'Borra únicamente la cuota de este mes.'
  if (c.esUltima) return `${base} Es la última cuota de la compra.`
  if (c.siguienteMesExiste) return `${base} Las cuotas ya creadas en otros meses no se tocan.`
  if (c.config === 'de_la_cadena') {
    return `${base} La compra sigue en tus gastos fijos y el próximo mes que crees aparecerá la cuota siguiente.`
  }
  if (c.config === 'otra_posible') {
    return `${base} Hay una configuración con este nombre en tus gastos fijos, pero no puedo asegurar que sea de esta compra; se seguirán generando cuotas por ella. Revísala en Gastos fijos.`
  }
  return `${base} No encuentro esta compra en tus gastos fijos, así que no se generará una cuota siguiente por sí sola.`
}

/** Un gasto admite «esta y las siguientes» si tiene cuotas n/N y no viene de un plan anual. */
export function admiteBorradoDeCuotas(gasto: { cuotas: string | null; gasto_anual_id?: string | null }): boolean {
  return parsearCuotas(gasto.cuotas) !== null && !gasto.gasto_anual_id
}
