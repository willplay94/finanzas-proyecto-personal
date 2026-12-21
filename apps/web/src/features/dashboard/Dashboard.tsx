import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Pencil, Trash2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirmacion'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { NativeSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { tipografia } from '@/components/ui/tipografia'
import { useAviso, type OpcionesAviso } from '@/components/ui/use-aviso'
import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'
import { Cifra, Etiqueta, TituloGrupo, TituloPagina, TituloSeccion } from '@/components/ui/titulos'
import { formatearFecha } from '@/lib/fechas'
import {
  admiteBorradoDeCuotas,
  describirPlanBorrado,
  estadoConfigDelPlan,
  mensajeBorradoCompletado,
  textoSoloEstaCuota,
  type PlanBorradoCuotas,
} from '@/lib/finanzas/cuotas-borrado'
import { parsearCuotas } from '@/lib/finanzas/cuotas'
import {
  cargarCategoriasGasto,
  cargarCategoriasIngreso,
  cargarTarjetas,
} from '@/lib/finanzas/fijos-servicio'
import {
  alternarPagadoGasto,
  alternarRecibidoIngreso,
  consultarBorradoCuotas,
  eliminarGasto,
  eliminarGastoYSiguientes,
  eliminarIngreso,
  type MesIncompleto,
} from '@/lib/finanzas/movimientos-servicio'
import { AVISO_GASTO_DE_PLAN_ANUAL, esGastoDePlanAnual } from '@/lib/finanzas/anuales'
import { totalMontos } from '@/lib/finanzas/fijos'
import { mensajeFijosRepetidos } from '@/lib/finanzas/fijos'
import {
  aniosParaNuevoMes,
  evaluarMesNuevo,
  motivoBloqueoNuevoMes,
  periodoYaExiste,
  sugerirMesNuevo,
  type EvaluacionMesNuevo,
} from '@/lib/finanzas/nuevo-mes'
import { nombreMes } from '@/lib/finanzas/periodo'
import {
  asegurarPeriodoExiste,
  avisoMesDejadoIncompleto,
  avisoMesIncompleto,
  cargarPeriodos,
  completarMes as completarMesServicio,
  mensajeCuotasPendientes,
  mensajeMesIncompleto,
} from '@/lib/finanzas/periodos-servicio'
import { calcularBalanceLocal, tasaAhorro } from '@/lib/finanzas/resumen'
import {
  obtenerBalanceMensual,
  obtenerGastosMes,
  obtenerIngresosMes,
} from '@/lib/finanzas/resumen-servicio'
import type { BalanceMensual, GastoMes, IngresoMes } from '@/lib/finanzas/resumen'
import type { Categoria, Periodo, Tarjeta } from '@/lib/finanzas/tipos'
import { formatearMoneda, formatearPorcentaje } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

import { FiltrosMovimientos } from './FiltrosMovimientos.tsx'
import {
  FILTROS_GASTOS_INICIALES,
  FILTROS_INGRESOS_INICIALES,
  filtrarGastos,
  filtrarIngresos,
  hayFiltrosGastoActivos,
  hayFiltrosIngresoActivos,
  opcionesGastos,
  opcionesIngresos,
  type FiltrosGastos,
  type FiltrosIngresos,
} from './filtros-movimientos.ts'
import { GastoForm, IngresoForm } from './MovimientosFormularios.tsx'
import { useMesIncompleto } from './use-mes-incompleto.ts'

// Dashboard del período: KPIs desde balance_mensual (con contraste de
// paridad local solo en consola) y tablas de gastos e ingresos agrupadas en
// Fijos/Variables, con crear, editar, eliminar y marcar pagado/recibido.
export function Dashboard({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [periodos, setPeriodos] = useState<Periodo[]>([])
  const [elegido, setElegido] = useState('')
  const [balance, setBalance] = useState<BalanceMensual | null>(null)
  const [balanceLocal, setBalanceLocal] = useState<BalanceMensual | null>(null)
  const [gastos, setGastos] = useState<GastoMes[]>([])
  const [ingresos, setIngresos] = useState<IngresoMes[]>([])
  const [catsGasto, setCatsGasto] = useState<Categoria[]>([])
  const [catsIngreso, setCatsIngreso] = useState<Categoria[]>([])
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>([])
  const [formGasto, setFormGasto] = useState<GastoMes | 'nuevo' | null>(null)
  const [formIngreso, setFormIngreso] = useState<IngresoMes | 'nuevo' | null>(null)
  const aviso = useAviso()
  const confirmar = useConfirmacion()
  // Fallo de la carga inicial (estado de contenido, no aviso flotante).
  const [errorInicial, setErrorInicial] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [creando, setCreando] = useState(false)
  // Mes en carga: mientras dura no se muestran datos de otro período.
  const [cargandoMes, setCargandoMes] = useState(false)
  const [errorMes, setErrorMes] = useState<string | null>(null)
  const [notaBalance, setNotaBalance] = useState<string | null>(null)
  // Diálogo «+ Nuevo mes»: null = cerrado.
  const [nuevoMes, setNuevoMes] = useState<{ anio: number; mes: number; anios: number[] } | null>(null)
  const [errorNuevoMes, setErrorNuevoMes] = useState<string | null>(null)
  // Casilla «Entiendo y quiero crearlo» (solo con un mes anterior al último período).
  const [entiendeAnterior, setEntiendeAnterior] = useState(false)
  // Mes de ESTA sesión que se creó pero quedó a medias: solo con él se ofrece «Completar el mes».
  // Vive en un contexto por encima de las pantallas: sobrevive a cambiar de pantalla.
  // El mensaje del aviso persistente de ese fallo se retira al completar el mes (o se sustituye si vuelve a fallar).
  const { mesIncompleto, setMesIncompleto, avisoFalloMes } = useMesIncompleto()
  const [completando, setCompletando] = useState(false)
  // Eliminar un gasto con cuotas. `plan` es lo que se muestra y lo que se ejecuta si el
  // usuario confirma «Esta y las siguientes»; es null si no se pudo consultar (entonces
  // solo se ofrece «Solo esta cuota»).
  const [borradoCuotas, setBorradoCuotas] = useState<{
    gasto: GastoBorrableMes
    plan: PlanBorradoCuotas | null
  } | null>(null)
  const [borrandoCuotas, setBorrandoCuotas] = useState(false)
  const [errorBorradoCuotas, setErrorBorradoCuotas] = useState<string | null>(null)

  const [anioSel, mesSel] = elegido.split('-').map(Number)

  // Petición vigente del mes: cada carga toma un número; si al volver ya hay
  // una más reciente (el usuario cambió de período), la respuesta se descarta
  // para que un mes lento no pise los datos del mes elegido.
  const peticionMes = useRef(0)

  const cargarMes = useCallback(
    async (anio: number, mes: number, silencioso = false) => {
      const db = requerirSupabase()
      const peticion = ++peticionMes.current
      // Tras guardar/borrar en el mismo mes se refresca sin ocultar las tablas
      // (así se conservan los filtros); al cambiar de mes sí se muestra la carga.
      if (!silencioso) setCargandoMes(true)
      setErrorMes(null)
      // Las tablas son imprescindibles; el balance de la RPC no: si solo
      // falla el balance se muestran las tablas con el cálculo local.
      const [tablas, rpc] = await Promise.all([
        Promise.all([obtenerGastosMes(db, userId, anio, mes), obtenerIngresosMes(db, userId, anio, mes)]).then(
          (r) => ({ ok: true as const, r }),
          (err: unknown) => ({ ok: false as const, err }),
        ),
        obtenerBalanceMensual(db, userId, anio, mes).then(
          (b) => ({ ok: true as const, b }),
          (err: unknown) => ({ ok: false as const, err }),
        ),
      ])
      if (peticion !== peticionMes.current) return
      setCargandoMes(false)
      if (!tablas.ok) {
        // Nunca datos de otro mes: se vacía y se explica el fallo.
        setGastos([])
        setIngresos([])
        setBalance(null)
        setBalanceLocal(null)
        setNotaBalance(null)
        setErrorMes(tablas.err instanceof Error ? tablas.err.message : String(tablas.err))
        return
      }
      const [g, i] = tablas.r
      const local = calcularBalanceLocal(g, i)
      setGastos(g)
      setIngresos(i)
      setBalanceLocal(local)
      if (rpc.ok) {
        setBalance(rpc.b)
        setNotaBalance(null)
      } else {
        setBalance(null)
        const motivo = rpc.err instanceof Error ? rpc.err.message : String(rpc.err)
        setNotaBalance(`No se pudo obtener el balance del servidor (${motivo}). Se muestran los totales calculados desde las tablas.`)
      }
    },
    [userId],
  )

  // Al cambiar de período se vacían los datos del anterior antes de pedir
  // los nuevos: nunca se ve un mes bajo el título de otro.
  const vaciarMes = useCallback(() => {
    setGastos([])
    setIngresos([])
    setBalance(null)
    setBalanceLocal(null)
    setNotaBalance(null)
    setErrorMes(null)
    setCargandoMes(true)
  }, [])

  const cambiarPeriodo = useCallback(
    (valor: string) => {
      setElegido(valor)
      const [a, m] = valor.split('-').map(Number)
      if (!a || !m) return
      vaciarMes()
      void cargarMes(a, m)
    },
    [cargarMes, vaciarMes],
  )

  const recargarTodo = useCallback(
    async (anio: number, mes: number, silencioso = false) => {
      const db = requerirSupabase()
      const peticion = ++peticionMes.current
      const [lista, cg, ci, t] = await Promise.all([
        cargarPeriodos(db, userId),
        cargarCategoriasGasto(db, userId),
        cargarCategoriasIngreso(db, userId),
        cargarTarjetas(db, userId),
      ])
      setPeriodos(lista)
      setCatsGasto(cg)
      setCatsIngreso(ci)
      setTarjetas(t)
      // Si el usuario cambió de período mientras tanto, no se le devuelve al anterior.
      if (peticion !== peticionMes.current) return
      if (lista.some((p) => p.anio === anio && p.mes === mes)) {
        setElegido(`${anio}-${mes}`)
        if (!silencioso) vaciarMes()
        await cargarMes(anio, mes, silencioso)
      }
    },
    [userId, cargarMes, vaciarMes],
  )

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const db = requerirSupabase()
        const peticion = ++peticionMes.current
        const [lista, cg, ci, t] = await Promise.all([
          cargarPeriodos(db, userId),
          cargarCategoriasGasto(db, userId),
          cargarCategoriasIngreso(db, userId),
          cargarTarjetas(db, userId),
        ])
        if (!activa) return
        setPeriodos(lista)
        setCatsGasto(cg)
        setCatsIngreso(ci)
        setTarjetas(t)
        const primero = lista[0]
        if (primero && peticion === peticionMes.current) {
          setElegido(`${primero.anio}-${primero.mes}`)
          await cargarMes(primero.anio, primero.mes)
        }
      } catch (err) {
        if (activa) setErrorInicial(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [userId, cargarMes])

  // Paridad pendiente de comprobar: el cálculo local debe coincidir con balance_mensual.
  // No se muestra al usuario; solo queda constancia en consola cuando difiere.
  useEffect(() => {
    if (!balance || !balanceLocal) return
    if (
      balance.total_ingresos !== balanceLocal.total_ingresos ||
      balance.total_gastos !== balanceLocal.total_gastos ||
      balance.balance !== balanceLocal.balance
    ) {
      console.warn('Paridad: el cálculo local difiere de balance_mensual', { rpc: balance, local: balanceLocal })
    }
  }, [balance, balanceLocal])

  async function refrescar(mensaje?: string, opciones?: OpcionesAviso) {
    if (mensaje) aviso.exito(mensaje, opciones)
    if (anioSel && mesSel) await recargarTodo(anioSel, mesSel, true)
  }

  // Tras un fallo al guardar puede haberse creado el período: se refresca la lista
  // antes de permitir el reintento.
  async function refrescarPeriodos() {
    setPeriodos(await cargarPeriodos(requerirSupabase(), userId))
  }

  // Avisos del mes que el usuario debe leer sí o sí: no se cierran solos ni los borra la
  // siguiente acción. Un mes creado a medias se recuerda para ofrecer «Completar el mes».
  function avisarDelMes(avisos: string[], incompleto: MesIncompleto | null) {
    for (const a of avisos) aviso.info(a, { persistente: true })
    if (incompleto) {
      setMesIncompleto(incompleto)
      mostrarFalloDelMes(incompleto)
    }
  }

  // Un solo aviso de fallo a la vez: el nuevo sustituye al anterior.
  function mostrarFalloDelMes(incompleto: MesIncompleto) {
    retirarFalloDelMes()
    const mensaje = avisoMesIncompleto(nombreMes(incompleto.mes), incompleto.anio, incompleto.errores)
    avisoFalloMes.current = mensaje
    aviso.error(mensaje, { persistente: true })
  }

  function retirarFalloDelMes() {
    if (avisoFalloMes.current !== null) aviso.retirar(avisoFalloMes.current)
    avisoFalloMes.current = null
  }

  async function conErrores(accion: () => Promise<void>) {
    aviso.limpiar()
    try {
      await accion()
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : String(err))
    }
  }

  async function pedirEliminarGasto(g: GastoMes) {
    if (esGastoDePlanAnual(g)) {
      aviso.info(AVISO_GASTO_DE_PLAN_ANUAL)
      return
    }
    if (admiteBorradoDeCuotas(g)) {
      // Con cuotas: se consulta qué se borraría y eso es lo que se muestra y se ejecuta.
      const gasto: GastoBorrableMes = { ...g, anio_periodo: anioSel ?? 0, mes_periodo: mesSel ?? 0 }
      let plan: PlanBorradoCuotas | null = null
      try {
        plan = await consultarBorradoCuotas(requerirSupabase(), userId, gasto)
      } catch {
        plan = null
      }
      setErrorBorradoCuotas(null)
      setBorradoCuotas({ gasto, plan })
      return
    }
    const ok = await confirmar({
      titulo: `¿Eliminar el gasto «${g.nombre}»?`,
      descripcion: 'Esta acción no se puede deshacer.',
      textoConfirmar: 'Eliminar',
      destructivo: true,
    })
    if (!ok) return
    await eliminarGasto(requerirSupabase(), g.id)
    await refrescar('Gasto eliminado')
  }

  async function eliminarCuotas(alcance: 'solo_esta' | 'esta_y_siguientes') {
    if (!borradoCuotas) return
    const { gasto, plan } = borradoCuotas
    setBorrandoCuotas(true)
    setErrorBorradoCuotas(null)
    let mensaje: string
    let opciones: OpcionesAviso | undefined
    try {
      const db = requerirSupabase()
      if (alcance === 'solo_esta' || !plan) {
        await eliminarGasto(db, gasto.id)
        mensaje = 'Cuota eliminada.'
      } else {
        const r = await eliminarGastoYSiguientes(db, userId, gasto, plan)
        mensaje = mensajeBorradoCompletado(r)
        // Si no se borró ninguna configuración, el usuario debe leerlo: no se cierra solo.
        if (r.configsBorradas === 0) opciones = { persistente: true }
      }
    } catch (err) {
      setErrorBorradoCuotas(err instanceof Error ? err.message : String(err))
      setBorrandoCuotas(false)
      // Si algo se alcanzó a borrar, la lista debe reflejarlo.
      if (anioSel && mesSel) {
        recargarTodo(anioSel, mesSel, true).catch((e: unknown) =>
          aviso.error(`No se pudo actualizar la lista: ${e instanceof Error ? e.message : String(e)}`),
        )
      }
      return
    }
    setBorrandoCuotas(false)
    setBorradoCuotas(null)
    await conErrores(() => refrescar(mensaje, opciones))
  }

  // Solo existe para el mes de esta sesión que se creó con errores. Es segura de repetir
  // (se omite lo ya creado por nombre y por gasto_anual_id) y no salta cuotas.
  async function completarMesIncompleto() {
    if (!mesIncompleto) return
    const { anio, mes } = mesIncompleto
    setCompletando(true)
    setErrorNuevoMes(null)
    try {
      const r = await completarMesServicio(requerirSupabase(), userId, anio, mes)
      for (const rep of r.repetidos) aviso.info(mensajeFijosRepetidos(rep), { persistente: true })
      if (r.errores.length > 0) {
        setMesIncompleto({ anio, mes, errores: r.errores })
        mostrarFalloDelMes({ anio, mes, errores: r.errores })
        // Los pendientes no se descartan aunque el mes siga a medias.
        if (r.pendientes.length > 0) aviso.error(`Revisa: ${mensajeCuotasPendientes(r.pendientes)}.`, { persistente: true })
      } else {
        retirarFalloDelMes()
        setMesIncompleto(null)
        setNuevoMes(null)
        if (r.pendientes.length > 0) {
          // No se puede afirmar «sin duplicar ni saltar cuotas»: queda una cuota por corregir a mano.
          aviso.error(`Mes completado, pero ${mensajeCuotasPendientes(r.pendientes)}.`, { persistente: true })
        } else {
          aviso.exito(`Mes completado: ${nombreMes(mes)} ${anio}`)
        }
      }
      try {
        await recargarTodo(anio, mes)
      } catch (errRecarga) {
        aviso.error(
          `No se pudo actualizar la pantalla: ${errRecarga instanceof Error ? errRecarga.message : String(errRecarga)}. Recarga la página.`,
        )
      }
    } catch (err) {
      setErrorNuevoMes(err instanceof Error ? err.message : String(err))
    } finally {
      setCompletando(false)
    }
  }

  // Salida explícita: el usuario renuncia a «Completar el mes» y se hace cargo a mano.
  // Libera el bloqueo de «Crear mes» y deja un aviso persistente en lugar del anterior.
  function dejarMesIncompleto() {
    if (!mesIncompleto) return
    const { anio, mes } = mesIncompleto
    retirarFalloDelMes()
    setMesIncompleto(null)
    setErrorNuevoMes(null)
    const mensaje = avisoMesDejadoIncompleto(nombreMes(mes), anio)
    avisoFalloMes.current = mensaje
    aviso.error(mensaje, { persistente: true })
  }

  function abrirNuevoMes() {
    setErrorNuevoMes(null)
    setEntiendeAnterior(false)
    const hoy = new Date()
    const sugerido = sugerirMesNuevo(periodos, hoy)
    setNuevoMes({ ...sugerido, anios: aniosParaNuevoMes(sugerido, hoy) })
  }

  async function confirmarNuevoMes() {
    if (!nuevoMes) return
    const { anio, mes } = nuevoMes
    // Una lista desactualizada no debe permitir «crear» algo que ya está.
    if (periodoYaExiste(periodos, anio, mes)) return
    // Con un mes a medias no se crea otro (la UI lo deshabilita, esto es la red).
    if (mesIncompleto) return
    // Un mes anterior al último período exige la casilla (la UI la deshabilita, esto es la red).
    if (evaluarMesNuevo(periodos, anio, mes).tipo === 'anterior' && !entiendeAnterior) return
    setCreando(true)
    setErrorNuevoMes(null)
    try {
      // asegurarPeriodoExiste devuelve yaExistia si el período YA existía y false solo
      // cuando lo ha creado (y ha intentado duplicar fijos, cuotas y anuales). Si algún
      // bloque falló, el mes NO se anuncia como creado con éxito: se dice qué falló y se
      // ofrece «Completar el mes» en este mismo diálogo.
      const { yaExistia, repetidos, pendientes, errores } = await asegurarPeriodoExiste(requerirSupabase(), periodos, userId, anio, mes)
      for (const rep of repetidos) aviso.info(mensajeFijosRepetidos(rep), { persistente: true })
      if (yaExistia) aviso.info(`${nombreMes(mes)} ${anio} ya existía: no se creó nada.`)
      else if (errores.length === 0 && pendientes.length > 0) {
        aviso.error(`Nuevo mes iniciado: ${nombreMes(mes)} ${anio}, pero ${mensajeCuotasPendientes(pendientes)}.`, {
          persistente: true,
        })
      } else if (errores.length === 0) aviso.exito(`Nuevo mes iniciado: ${nombreMes(mes)} ${anio}`)
      else {
        avisarDelMes([], { anio, mes, errores })
        if (pendientes.length > 0) aviso.error(`Revisa: ${mensajeCuotasPendientes(pendientes)}.`, { persistente: true })
        setErrorNuevoMes(null)
      }
      // El diálogo solo se cierra si el mes quedó completo.
      if (errores.length === 0) setNuevoMes(null)
      // El mes ya está creado: si recargar falla, el error se ve como aviso
      // flotante, no en el diálogo.
      try {
        await recargarTodo(anio, mes)
      } catch (errRecarga) {
        aviso.error(
          `El mes se creó, pero no se pudo actualizar la pantalla: ${
            errRecarga instanceof Error ? errRecarga.message : String(errRecarga)
          }. Recarga la página.`,
        )
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setErrorNuevoMes(
        `${msg}. Revisa el selector de período por si el mes llegó a crearse antes de reintentar.`,
      )
      // Se refresca la lista para que el selector refleje lo que sí se creó.
      try {
        setPeriodos(await cargarPeriodos(requerirSupabase(), userId))
      } catch {
        /* el error original ya está a la vista */
      }
    } finally {
      setCreando(false)
    }
  }

  if (cargando) return <p className="text-muted-foreground">Cargando tus períodos…</p>
  if (errorInicial !== null) {
    return (
      <p role="alert" className="text-sm text-destructive">
        No se pudieron cargar tus períodos: {errorInicial}
      </p>
    )
  }

  // Con la RPC caída se usa el balance local; sin datos del mes, nada.
  const balanceMostrado = balance ?? balanceLocal
  const tasa = balanceMostrado && !errorMes ? tasaAhorro(balanceMostrado) : null
  const ctx = { userId, periodos, tarjetas, mesIncompleto }
  // KPIs y tablas se ocultan mientras carga el mes o si su carga falló.
  const sinDatos = cargandoMes || errorMes !== null
  const yaExisteElegido = nuevoMes ? periodoYaExiste(periodos, nuevoMes.anio, nuevoMes.mes) : false
  const evaluacionNuevoMes = nuevoMes ? evaluarMesNuevo(periodos, nuevoMes.anio, nuevoMes.mes) : null

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <TituloPagina>
            {anioSel && mesSel ? `${nombreMes(mesSel)} ${anioSel}` : 'Sin períodos todavía'}
          </TituloPagina>
          <p className="mt-1 text-muted-foreground">
            {tasa !== null
              ? `Tasa de ahorro del mes: ${formatearPorcentaje(tasa)}`
              : 'Sin ingresos registrados este mes'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {periodos.length > 0 && (
            <NativeSelect
              aria-label="Período"
              value={elegido}
              onChange={(e) => cambiarPeriodo(e.target.value)}
            >
              {periodos.map((p) => (
                <option key={`${p.anio}-${p.mes}`} value={`${p.anio}-${p.mes}`}>
                  {nombreMes(p.mes)} {p.anio}
                </option>
              ))}
            </NativeSelect>
          )}
          <Button variant="outline" disabled={creando} onClick={abrirNuevoMes}>
            + Nuevo mes
          </Button>
        </div>
      </header>

      {periodos.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Todavía no hay meses creados</CardTitle>
            <CardDescription>
              Con «+ Nuevo mes» eliges el mes a crear: se duplican tus gastos e ingresos
              fijos y avanzan las cuotas igual que en la app actual.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div aria-busy={cargandoMes} className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Kpi titulo="Ingresos" valor={sinDatos ? null : balanceMostrado?.total_ingresos ?? 0} tono="success" />
            <Kpi titulo="Gastos" valor={sinDatos ? null : balanceMostrado?.total_gastos ?? 0} tono="destructive" />
            <Kpi
              titulo="Balance"
              valor={sinDatos ? null : balanceMostrado?.balance ?? 0}
              tono={tonoDeSigno(balanceMostrado?.balance ?? 0)}
            />
          </div>
          {!sinDatos && (
            <p className="text-sm text-muted-foreground">
              {notaBalance !== null && `${notaBalance} `}
              Tarjeta {formatearMoneda(balanceMostrado?.total_gastos_tarjeta ?? 0)} · Sin tarjeta{' '}
              {formatearMoneda(balanceMostrado?.total_gastos_sin_tarjeta ?? 0)}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setFormGasto('nuevo')}>+ Nuevo gasto</Button>
            <Button variant="secondary" onClick={() => setFormIngreso('nuevo')}>
              + Nuevo ingreso
            </Button>
          </div>

          <DialogFormulario
            abierto={formGasto !== null}
            titulo={formGasto === 'nuevo' ? 'Nuevo gasto' : 'Editar gasto'}
            onCerrar={() => setFormGasto(null)}
          >
            {formGasto !== null && (
              <GastoForm
                key={formGasto === 'nuevo' ? 'nuevo' : formGasto.id}
                ctx={ctx}
                inicial={formGasto === 'nuevo' ? null : formGasto}
                categorias={catsGasto}
                tarjetas={tarjetas}
                onAvisosMes={avisarDelMes}
                onGuardado={async (msg) => {
                  setFormGasto(null)
                  await conErrores(() => refrescar(msg))
                }}
                onFallo={refrescarPeriodos}
              />
            )}
          </DialogFormulario>
          <DialogFormulario
            abierto={formIngreso !== null}
            titulo={formIngreso === 'nuevo' ? 'Nuevo ingreso' : 'Editar ingreso'}
            onCerrar={() => setFormIngreso(null)}
          >
            {formIngreso !== null && (
              <IngresoForm
                key={formIngreso === 'nuevo' ? 'nuevo' : formIngreso.id}
                ctx={ctx}
                inicial={formIngreso === 'nuevo' ? null : formIngreso}
                categorias={catsIngreso}
                onAvisosMes={avisarDelMes}
                onGuardado={async (msg) => {
                  setFormIngreso(null)
                  await conErrores(() => refrescar(msg))
                }}
                onFallo={refrescarPeriodos}
              />
            )}
          </DialogFormulario>

          {sinDatos ? (
            <Card>
              <CardContent className="flex min-h-[28rem] flex-col items-center justify-center gap-3 text-center">
                {errorMes !== null ? (
                  <>
                    <p role="alert" className="text-sm text-destructive">
                      No se pudieron cargar los movimientos de {nombreMes(mesSel ?? 1)} {anioSel}: {errorMes}
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => anioSel && mesSel && void cargarMes(anioSel, mesSel)}
                    >
                      Reintentar
                    </Button>
                  </>
                ) : (
                  <p role="status" className="text-sm text-muted-foreground">
                    Cargando {nombreMes(mesSel ?? 1)} {anioSel}…
                  </p>
                )}
              </CardContent>
            </Card>
          ) : (
          <>
          <SeccionIngresos
            key={`ingresos-${elegido}`}
            ingresos={ingresos}
            onEditar={setFormIngreso}
            onEliminar={(i) =>
              void conErrores(async () => {
                const ok = await confirmar({
                  titulo: `¿Eliminar el ingreso «${i.nombre}»?`,
                  descripcion: 'Esta acción no se puede deshacer.',
                  textoConfirmar: 'Eliminar',
                  destructivo: true,
                })
                if (!ok) return
                await eliminarIngreso(requerirSupabase(), i.id)
                await refrescar('Ingreso eliminado')
              })
            }
            onAlternar={(i, valor) =>
              void conErrores(async () => {
                await alternarRecibidoIngreso(requerirSupabase(), i.id, valor)
                await refrescar()
              })
            }
          />
          <SeccionGastos
            key={`gastos-${elegido}`}
            gastos={gastos}
            onEditar={setFormGasto}
            onEliminar={(g) => void conErrores(() => pedirEliminarGasto(g))}
            onAlternar={(g, valor) =>
              void conErrores(async () => {
                await alternarPagadoGasto(requerirSupabase(), g.id, valor)
                await refrescar()
              })
            }
          />
          </>
          )}
          </div>
        </>
      )}

      <DialogFormulario abierto={nuevoMes !== null} titulo="Nuevo mes" onCerrar={() => setNuevoMes(null)}>
        {nuevoMes !== null && (
          <NuevoMesForm
            nuevoMes={nuevoMes}
            creando={creando}
            mesIncompleto={mesIncompleto}
            completando={completando}
            onCompletar={() => void completarMesIncompleto()}
            onDejar={dejarMesIncompleto}
            yaExisteElegido={yaExisteElegido}
            evaluacion={evaluacionNuevoMes}
            entiende={entiendeAnterior}
            onEntiende={setEntiendeAnterior}
            errorNuevoMes={errorNuevoMes}
            onCambiar={(v) => {
              setNuevoMes(v)
              setEntiendeAnterior(false)
            }}
            onCrear={() => void confirmarNuevoMes()}
          />
        )}
      </DialogFormulario>

      <ConfirmDialog
        abierto={borradoCuotas !== null}
        titulo={
          borradoCuotas ? `¿Eliminar la cuota ${borradoCuotas.gasto.cuotas} de «${borradoCuotas.gasto.nombre}»?` : ''
        }
        descripcion={borradoCuotas && <DescripcionBorradoCuotas borrado={borradoCuotas} periodos={periodos} />}
        textoConfirmar={
          borradoCuotas && borradoCuotas.plan !== null && !borradoCuotas.plan.ambiguo
            ? 'Esta y las siguientes'
            : 'Solo esta cuota'
        }
        textoEnCurso="Eliminando…"
        destructivo
        enCurso={borrandoCuotas}
        error={errorBorradoCuotas}
        accionSecundaria={
          borradoCuotas && borradoCuotas.plan !== null && !borradoCuotas.plan.ambiguo
            ? { texto: 'Solo esta cuota', onClick: () => void eliminarCuotas('solo_esta') }
            : undefined
        }
        onConfirmar={() =>
          void eliminarCuotas(
            borradoCuotas && borradoCuotas.plan !== null && !borradoCuotas.plan.ambiguo
              ? 'esta_y_siguientes'
              : 'solo_esta',
          )
        }
        onCancelar={() => setBorradoCuotas(null)}
      />
    </div>
  )
}

// Texto del diálogo de borrado de una cuota: dice exactamente qué se borrará (con los
// recuentos del plan que se ejecutará) y qué queda fuera, sin prometer lo que no hace.
function DescripcionBorradoCuotas({
  borrado,
  periodos,
}: {
  borrado: { gasto: GastoBorrableMes; plan: PlanBorradoCuotas | null }
  periodos: Periodo[]
}) {
  const { gasto, plan } = borrado
  const cuota = parsearCuotas(gasto.cuotas)
  const sigAnio = gasto.mes_periodo >= 12 ? gasto.anio_periodo + 1 : gasto.anio_periodo
  const sigMes = gasto.mes_periodo >= 12 ? 1 : gasto.mes_periodo + 1
  const resaltado = 'font-medium text-foreground'
  if (plan === null) {
    return (
      <div className="flex flex-col gap-2">
        <p>
          No pude consultar las cuotas siguientes ni la configuración de fijos, así que por seguridad solo puedo borrar
          esta cuota. Borra las demás una a una o desde Gastos fijos.
        </p>
        <p>
          <strong className={resaltado}>Solo esta cuota:</strong> borra únicamente la cuota de este mes.
        </p>
      </div>
    )
  }
  const texto = describirPlanBorrado(plan, gasto.nombre)
  const soloEsta = textoSoloEstaCuota({
    esUltima: !!cuota && cuota.actual >= cuota.total,
    siguienteMesExiste: periodoYaExiste(periodos, sigAnio, sigMes),
    config: estadoConfigDelPlan(plan),
  })
  if (plan.ambiguo) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-warning">{texto.ambiguo}</p>
        <p>
          <strong className={resaltado}>Solo esta cuota:</strong> {soloEsta}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p>
        <strong className={resaltado}>Solo esta cuota:</strong> {soloEsta}
      </p>
      <p>
        <strong className={resaltado}>Esta y las siguientes:</strong> {texto.queSeBorra} Las cuotas de meses anteriores
        no se tocan.
      </p>
      {texto.noTocado !== null && <p className="text-warning">{texto.noTocado}</p>}
    </div>
  )
}

function NuevoMesForm({
  nuevoMes,
  creando,
  mesIncompleto,
  completando,
  onCompletar,
  onDejar,
  yaExisteElegido,
  evaluacion,
  entiende,
  onEntiende,
  errorNuevoMes,
  onCambiar,
  onCrear,
}: {
  nuevoMes: { anio: number; mes: number; anios: number[] }
  creando: boolean
  mesIncompleto: MesIncompleto | null
  completando: boolean
  onCompletar: () => void
  onDejar: () => void
  yaExisteElegido: boolean
  evaluacion: EvaluacionMesNuevo | null
  entiende: boolean
  onEntiende: (v: boolean) => void
  errorNuevoMes: string | null
  onCambiar: (v: { anio: number; mes: number; anios: number[] }) => void
  onCrear: () => void
}) {
  const ocupado = creando || completando
  const bloqueo = motivoBloqueoNuevoMes(mesIncompleto, nombreMes)
  const { cancelar, alCambiar } = useModalFormulario(ocupado)
  return (
    <form
      className="flex flex-col gap-4"
      onChange={alCambiar}
      onSubmit={(e) => {
        e.preventDefault()
        onCrear()
      }}
    >
      {mesIncompleto !== null && (
        <div role="alert" className="flex flex-col gap-3 rounded-md border border-destructive bg-destructive/10 p-3 text-sm">
          <p className="font-medium text-destructive">
            {mensajeMesIncompleto(nombreMes(mesIncompleto.mes), mesIncompleto.anio, mesIncompleto.errores)}
          </p>
          <p>
            «Completar el mes» vuelve a intentar lo que faltó sin duplicar nada de lo ya creado ni saltar cuotas.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={ocupado} onClick={onCompletar}>
              {completando ? 'Completando…' : 'Completar el mes'}
            </Button>
            <Button type="button" variant="ghost" disabled={ocupado} onClick={onDejar}>
              Dejar así, lo reviso a mano
            </Button>
          </div>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Se crea el período elegido, se duplican tus gastos e ingresos fijos, avanzan las cuotas y se retiran las ya
        completadas.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Mes">
          <NativeSelect
            value={nuevoMes.mes}
            disabled={ocupado}
            onChange={(e) => onCambiar({ ...nuevoMes, mes: Number(e.target.value) })}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {nombreMes(m)}
              </option>
            ))}
          </NativeSelect>
        </Campo>
        <Campo etiqueta="Año">
          <NativeSelect
            value={nuevoMes.anio}
            disabled={ocupado}
            onChange={(e) => onCambiar({ ...nuevoMes, anio: Number(e.target.value) })}
          >
            {nuevoMes.anios.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </NativeSelect>
        </Campo>
      </div>
      {yaExisteElegido && (
        <p role="alert" className="text-sm text-destructive">
          {nombreMes(nuevoMes.mes)} {nuevoMes.anio} ya existe: elige otro mes.
        </p>
      )}
      {evaluacion?.tipo === 'anterior' && evaluacion.ultimo && (
        <div role="alert" className="flex flex-col gap-3 rounded-md border border-destructive bg-destructive/10 p-3 text-sm">
          <p className="font-medium text-destructive">
            Este mes es anterior a tu último período ({nombreMes(evaluacion.ultimo.mes)} {evaluacion.ultimo.anio}). Al
            crearlo, tus cuotas avanzarán una vez más y quedarán un mes adelantadas.
          </p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-primary"
              checked={entiende}
              disabled={creando}
              onChange={(e) => onEntiende(e.target.checked)}
            />
            <span>Entiendo y quiero crearlo</span>
          </label>
        </div>
      )}
      {evaluacion?.tipo === 'hueco' && evaluacion.ultimo && (
        <p role="status" className="rounded-md border border-border bg-muted p-3 text-sm text-muted-foreground">
          Se salta {evaluacion.mesesSaltados} {evaluacion.mesesSaltados === 1 ? 'mes' : 'meses'} desde tu último
          período ({nombreMes(evaluacion.ultimo.mes)} {evaluacion.ultimo.anio}). Los meses intermedios quedarán sin
          crear.
        </p>
      )}
      {bloqueo !== null && (
        <p role="status" className="text-sm text-muted-foreground">
          {bloqueo}
        </p>
      )}
      {errorNuevoMes !== null && (
        <p role="alert" className="text-sm text-destructive">
          {errorNuevoMes}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" disabled={ocupado} onClick={cancelar}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={ocupado || bloqueo !== null || yaExisteElegido || (evaluacion?.tipo === 'anterior' && !entiende)}
        >
          {creando ? 'Creando…' : 'Crear mes'}
        </Button>
      </div>
    </form>
  )
}

// Gasto del mes con su período (el dashboard ya sabe cuál es) para planificar el borrado de cuotas.
type GastoBorrableMes = GastoMes & { anio_periodo: number; mes_periodo: number }

type TonoKpi = 'success' | 'destructive' | 'neutro'

const CLASE_TONO_KPI: Record<TonoKpi, string> = {
  success: 'text-success',
  destructive: 'text-destructive',
  neutro: '',
}

function tonoDeSigno(valor: number): TonoKpi {
  if (valor > 0) return 'success'
  if (valor < 0) return 'destructive'
  return 'neutro'
}

function Kpi({ titulo, valor, tono = 'neutro' }: { titulo: string; valor: number | null; tono?: TonoKpi }) {
  return (
    <Card>
      <CardHeader>
        <Etiqueta>{titulo}</Etiqueta>
        <Cifra className={valor === null ? 'text-muted-foreground' : CLASE_TONO_KPI[tono]}>
          {valor === null ? '—' : formatearMoneda(valor)}
        </Cifra>
      </CardHeader>
    </Card>
  )
}

function SeccionGastos({
  gastos,
  onEditar,
  onEliminar,
  onAlternar,
}: {
  gastos: GastoMes[]
  onEditar: (g: GastoMes) => void
  onEliminar: (g: GastoMes) => void
  onAlternar: (g: GastoMes, valor: boolean) => void
}) {
  // Filtros locales: se reinician al cambiar de período (key en el padre).
  // Filtran el array completo antes de separar Fijos/Variables/Otros.
  const [filtros, setFiltros] = useState<FiltrosGastos>(FILTROS_GASTOS_INICIALES)
  const opciones = useMemo(() => opcionesGastos(gastos), [gastos])
  const visibles = useMemo(() => filtrarGastos(gastos, filtros), [gastos, filtros])
  const activos = hayFiltrosGastoActivos(filtros)
  const fijos = visibles.filter((g) => g.gasto_fijo_variable === 'Fijo')
  const variables = visibles.filter((g) => g.gasto_fijo_variable === 'Variable')
  const otros = visibles.filter(
    (g) => g.gasto_fijo_variable !== 'Fijo' && g.gasto_fijo_variable !== 'Variable',
  )
  const tabla = (filas: GastoMes[]) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nombre</TableHead>
          <TableHead>Monto</TableHead>
          <TableHead>Categoría</TableHead>
          <TableHead>Tarjeta</TableHead>
          <TableHead>Cuotas</TableHead>
          <TableHead>Prioridad</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Pagado</TableHead>
          <TableHead>Acciones</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filas.map((g) => (
          <TableRow key={g.id}>
            <TableCell>
              {g.nombre}
              {esGastoDePlanAnual(g) ? (
                <Badge variant="outline" className="ml-1.5">Anual</Badge>
              ) : null}
            </TableCell>
            <TableCell className="font-mono">{formatearMoneda(g.monto)}</TableCell>
            <TableCell>
              <Badge>{g.tipo_de_gasto || '—'}</Badge>
            </TableCell>
            <TableCell>
              {g.gastos_con_tarjeta ? <Badge variant="outline">{g.gastos_con_tarjeta}</Badge> : '—'}
            </TableCell>
            <TableCell>{g.cuotas ?? '—'}</TableCell>
            <TableCell>
              <Badge variant="outline">{g.prioridad || '—'}</Badge>
            </TableCell>
            <TableCell>{formatearFecha(g.fecha_gasto)}</TableCell>
            <TableCell>
              <Switch
                activo={g.recaudado_pagado}
                etiqueta={`Marcar ${g.nombre} como pagado`}
                onCambiar={(v) => onAlternar(g, v)}
              />
            </TableCell>
            <TableCell>
              <span className="flex gap-1">
                <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${g.nombre}`} onClick={() => onEditar(g)}>
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title={esGastoDePlanAnual(g) ? 'Eliminar desde Gastos anuales' : 'Eliminar'}
                  aria-label={
                    esGastoDePlanAnual(g)
                      ? `${g.nombre} proviene de un plan anual: elimínalo desde Gastos anuales`
                      : `Eliminar ${g.nombre}`
                  }
                  aria-disabled={esGastoDePlanAnual(g) || undefined}
                  className={esGastoDePlanAnual(g) ? 'opacity-50' : undefined}
                  onClick={() => onEliminar(g)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )

  return (
    <Card>
      <CardHeader>
        <TituloSeccion>
          Gastos del mes{' '}
          <span className="text-sm font-normal text-muted-foreground">({gastos.length})</span>
        </TituloSeccion>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {gastos.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay gastos registrados</p>
        ) : (
          <>
            <FiltrosMovimientos
              tipo="gastos"
              filtros={filtros}
              opciones={opciones}
              activos={activos}
              onCambiar={setFiltros}
              onLimpiar={() => setFiltros(FILTROS_GASTOS_INICIALES)}
            />
            {activos && (
              <p className="text-xs text-muted-foreground">
                Mostrando {visibles.length} de {gastos.length} movimientos
              </p>
            )}
            {visibles.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay resultados para los filtros aplicados</p>
            ) : (
              <div className="flex flex-col gap-8">
                <GruposMovimientos
                  grupos={[
                    { titulo: 'Fijos', filas: fijos },
                    { titulo: 'Variables', filas: variables },
                    { titulo: 'Otros', filas: otros },
                  ]}
                  tabla={tabla}
                  filtrado={activos}
                />
              </div>
            )}
            <div className="flex flex-col gap-1 border-t border-border pt-3">
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-muted-foreground">Total general</span>
                <span className={tipografia.cifraTotal}>{formatearMoneda(totalMontos(gastos))}</span>
              </p>
              {activos && (
                <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground">
                  <span>Total filtrado</span>
                  <span className="font-mono">{formatearMoneda(totalMontos(visibles))}</span>
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function SeccionIngresos({
  ingresos,
  onEditar,
  onEliminar,
  onAlternar,
}: {
  ingresos: IngresoMes[]
  onEditar: (i: IngresoMes) => void
  onEliminar: (i: IngresoMes) => void
  onAlternar: (i: IngresoMes, valor: boolean) => void
}) {
  // Filtros locales: se reinician al cambiar de período (key en el padre).
  // Filtran el array completo antes de separar Fijos/Variables/Otros.
  const [filtros, setFiltros] = useState<FiltrosIngresos>(FILTROS_INGRESOS_INICIALES)
  const opciones = useMemo(() => opcionesIngresos(ingresos), [ingresos])
  const visibles = useMemo(() => filtrarIngresos(ingresos, filtros), [ingresos, filtros])
  const activos = hayFiltrosIngresoActivos(filtros)
  const fijos = visibles.filter((i) => i.ingreso_fijo_variable === 'Fijo')
  const variables = visibles.filter((i) => i.ingreso_fijo_variable === 'Variable')
  const otros = visibles.filter(
    (i) => i.ingreso_fijo_variable !== 'Fijo' && i.ingreso_fijo_variable !== 'Variable',
  )
  const tabla = (filas: IngresoMes[]) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nombre</TableHead>
          <TableHead>Monto</TableHead>
          <TableHead>Categoría</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Recibido</TableHead>
          <TableHead>Acciones</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filas.map((i) => (
          <TableRow key={i.id}>
            <TableCell>{i.nombre}</TableCell>
            <TableCell className="font-mono">{formatearMoneda(i.monto)}</TableCell>
            <TableCell>
              <Badge>{i.tipo_de_ingreso || '—'}</Badge>
            </TableCell>
            <TableCell>{formatearFecha(i.fecha_ingreso)}</TableCell>
            <TableCell>
              <Switch
                activo={i.recaudado_pagado}
                etiqueta={`Marcar ${i.nombre} como recibido`}
                onCambiar={(v) => onAlternar(i, v)}
              />
            </TableCell>
            <TableCell>
              <span className="flex gap-1">
                <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${i.nombre}`} onClick={() => onEditar(i)}>
                  <Pencil aria-hidden />
                </Button>
                <Button variant="ghost" size="icon" title="Eliminar" aria-label={`Eliminar ${i.nombre}`} onClick={() => onEliminar(i)}>
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )

  return (
    <Card>
      <CardHeader>
        <TituloSeccion>
          Ingresos del mes{' '}
          <span className="text-sm font-normal text-muted-foreground">({ingresos.length})</span>
        </TituloSeccion>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {ingresos.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay ingresos registrados</p>
        ) : (
          <>
            <FiltrosMovimientos
              tipo="ingresos"
              filtros={filtros}
              opciones={opciones}
              activos={activos}
              onCambiar={setFiltros}
              onLimpiar={() => setFiltros(FILTROS_INGRESOS_INICIALES)}
            />
            {activos && (
              <p className="text-xs text-muted-foreground">
                Mostrando {visibles.length} de {ingresos.length} movimientos
              </p>
            )}
            {visibles.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay resultados para los filtros aplicados</p>
            ) : (
              <div className="flex flex-col gap-8">
                <GruposMovimientos
                  grupos={[
                    { titulo: 'Fijos', filas: fijos },
                    { titulo: 'Variables', filas: variables },
                    { titulo: 'Otros', filas: otros },
                  ]}
                  tabla={tabla}
                  filtrado={activos}
                />
              </div>
            )}
            <div className="flex flex-col gap-1 border-t border-border pt-3">
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-muted-foreground">Total general</span>
                <span className={tipografia.cifraTotal}>{formatearMoneda(totalMontos(ingresos))}</span>
              </p>
              {activos && (
                <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground">
                  <span>Total filtrado</span>
                  <span className="font-mono">{formatearMoneda(totalMontos(visibles))}</span>
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

// Grupo Fijos/Variables/Otros: título de nivel 3 con conteo y subtotal a la
// derecha, y una línea que lo separa visualmente de la tabla y del grupo siguiente.
function GruposMovimientos<T extends { monto: number }>({
  grupos,
  tabla,
  filtrado,
}: {
  grupos: { titulo: string; filas: T[] }[]
  tabla: (filas: T[]) => ReactNode
  filtrado: boolean
}) {
  return (
    <>
      {grupos
        .filter((g) => g.filas.length > 0)
        .map((g) => (
          <GrupoMovimientos key={g.titulo} titulo={g.titulo} filas={g.filas} filtrado={filtrado}>
            {tabla(g.filas)}
          </GrupoMovimientos>
        ))}
    </>
  )
}

function GrupoMovimientos<T extends { monto: number }>({
  titulo,
  filas,
  filtrado,
  children,
}: {
  titulo: string
  filas: T[]
  filtrado: boolean
  children: ReactNode
}) {
  const idTitulo = useId()
  return (
    <section aria-labelledby={idTitulo} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
        <TituloGrupo id={idTitulo}>{titulo}</TituloGrupo>
        <p className="flex items-baseline gap-3">
          <span className={tipografia.etiqueta}>
            {filas.length} {filas.length === 1 ? 'movimiento' : 'movimientos'}
            {filtrado && ' · filtrado'}
          </span>
          <span className={tipografia.cifraGrupo}>{formatearMoneda(totalMontos(filas))}</span>
        </p>
      </div>
      {children}
    </section>
  )
}
