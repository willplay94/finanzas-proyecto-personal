import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Pencil, Trash2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { NativeSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatearFecha } from '@/lib/fechas'
import {
  cargarCategoriasGasto,
  cargarCategoriasIngreso,
  cargarTarjetas,
} from '@/lib/finanzas/fijos-servicio'
import {
  alternarPagadoGasto,
  alternarRecibidoIngreso,
  eliminarGasto,
  eliminarIngreso,
} from '@/lib/finanzas/movimientos-servicio'
import { totalMontos } from '@/lib/finanzas/fijos'
import { nombreMes } from '@/lib/finanzas/periodo'
import { asegurarPeriodoExiste, cargarPeriodos } from '@/lib/finanzas/periodos-servicio'
import { calcularBalanceLocal, tasaAhorro } from '@/lib/finanzas/resumen'
import {
  obtenerBalanceMensual,
  obtenerGastosMes,
  obtenerIngresosMes,
} from '@/lib/finanzas/resumen-servicio'
import type { BalanceMensual, GastoMes, IngresoMes } from '@/lib/finanzas/resumen'
import type { Categoria, Periodo, Tarjeta } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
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

// Dashboard del período: KPIs desde balance_mensual (con contraste de
// paridad local) y tablas de gastos e ingresos agrupadas en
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
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [creando, setCreando] = useState(false)

  const [anioSel, mesSel] = elegido.split('-').map(Number)

  const cargarMes = useCallback(
    async (anio: number, mes: number) => {
      const db = requerirSupabase()
      const [g, i, b] = await Promise.all([
        obtenerGastosMes(db, userId, anio, mes),
        obtenerIngresosMes(db, userId, anio, mes),
        obtenerBalanceMensual(db, userId, anio, mes),
      ])
      setGastos(g)
      setIngresos(i)
      setBalance(b)
      setBalanceLocal(calcularBalanceLocal(g, i))
    },
    [userId],
  )

  const recargarTodo = useCallback(
    async (anio: number, mes: number) => {
      const db = requerirSupabase()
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
      if (lista.some((p) => p.anio === anio && p.mes === mes)) {
        setElegido(`${anio}-${mes}`)
        await cargarMes(anio, mes)
      }
    },
    [userId, cargarMes],
  )

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const db = requerirSupabase()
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
        if (primero) {
          setElegido(`${primero.anio}-${primero.mes}`)
          await cargarMes(primero.anio, primero.mes)
        }
      } catch (err) {
        if (activa) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [userId, cargarMes])

  async function refrescar(mensaje?: string) {
    if (mensaje) {
      setAviso(mensaje)
      setError(null)
    }
    if (anioSel && mesSel) await recargarTodo(anioSel, mesSel)
  }

  async function conErrores(accion: () => Promise<void>) {
    setError(null)
    try {
      await accion()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function crearMesActual() {
    const hoy = new Date()
    const anio = hoy.getFullYear()
    const mes = hoy.getMonth() + 1
    setCreando(true)
    await conErrores(async () => {
      await asegurarPeriodoExiste(requerirSupabase(), periodos, userId, anio, mes)
      setAviso(`Nuevo mes iniciado: ${nombreMes(mes)} ${anio}`)
      await recargarTodo(anio, mes)
    })
    setCreando(false)
  }

  if (cargando) return <p className="text-muted-foreground">Cargando tus períodos…</p>

  const coincide =
    balance !== null &&
    balanceLocal !== null &&
    balance.total_ingresos === balanceLocal.total_ingresos &&
    balance.total_gastos === balanceLocal.total_gastos &&
    balance.balance === balanceLocal.balance
  const tasa = balance ? tasaAhorro(balance) : null
  const ctx = { userId, periodos, tarjetas }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            {anioSel && mesSel ? `${nombreMes(mesSel)} ${anioSel}` : 'Sin períodos todavía'}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {tasa !== null
              ? `Tasa de ahorro del mes: ${tasa.toFixed(1)}%`
              : 'Sin ingresos registrados este mes'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {periodos.length > 0 && (
            <NativeSelect
              aria-label="Período"
              className="select-ventana-oscura"
              value={elegido}
              onChange={(e) => {
                setElegido(e.target.value)
                const [a, m] = e.target.value.split('-').map(Number)
                if (a && m) void conErrores(() => cargarMes(a, m))
              }}
            >
              {periodos.map((p) => (
                <option key={`${p.anio}-${p.mes}`} value={`${p.anio}-${p.mes}`}>
                  {nombreMes(p.mes)} {p.anio}
                </option>
              ))}
            </NativeSelect>
          )}
          <Button variant="outline" disabled={creando} onClick={() => void crearMesActual()}>
            {creando ? 'Creando…' : '+ Nuevo Mes'}
          </Button>
          <Button variant="ghost" onClick={() => void requerirSupabase().auth.signOut()}>
            Cerrar sesión
          </Button>
        </div>
      </header>

      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {aviso !== null && (
        <p role="status" className="text-sm text-success">
          {aviso}
        </p>
      )}

      {periodos.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Todavía no hay meses creados</CardTitle>
            <CardDescription>
              Con «+ Nuevo Mes» se crea el período actual y se duplican tus gastos e ingresos
              fijos, avanzando las cuotas igual que en la app actual.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Kpi titulo="Ingresos" valor={balance?.total_ingresos ?? 0} tono="success" />
            <Kpi titulo="Gastos" valor={balance?.total_gastos ?? 0} tono="destructive" />
            <Kpi titulo="Balance" valor={balance?.balance ?? 0} tono={tonoDeSigno(balance?.balance ?? 0)} />
          </div>
          <p className="text-sm text-muted-foreground">
            {coincide
              ? 'Paridad: el cálculo local del núcleo coincide con balance_mensual.'
              : 'Sin paridad todavía: el cálculo local difiere de balance_mensual; se muestra la RPC.'}{' '}
            Tarjeta {formatearMoneda(balance?.total_gastos_tarjeta ?? 0)} · Sin tarjeta{' '}
            {formatearMoneda(balance?.total_gastos_sin_tarjeta ?? 0)}
          </p>

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setFormGasto('nuevo')}>+ Nuevo Gasto</Button>
            <Button variant="secondary" onClick={() => setFormIngreso('nuevo')}>
              + Nuevo Ingreso
            </Button>
          </div>

          {formGasto === 'nuevo' && (
            <GastoForm
              key="nuevo"
              ctx={ctx}
              inicial={null}
              categorias={catsGasto}
              tarjetas={tarjetas}
              onCancelar={() => setFormGasto(null)}
              onGuardado={async (msg) => {
                setFormGasto(null)
                await conErrores(() => refrescar(msg))
              }}
            />
          )}
          {formIngreso === 'nuevo' && (
            <IngresoForm
              key="nuevo"
              ctx={ctx}
              inicial={null}
              categorias={catsIngreso}
              onCancelar={() => setFormIngreso(null)}
              onGuardado={async (msg) => {
                setFormIngreso(null)
                await conErrores(() => refrescar(msg))
              }}
            />
          )}

          <Dialog
            abierto={formGasto !== null && formGasto !== 'nuevo'}
            titulo="Editar gasto"
            onCerrar={() => setFormGasto(null)}
          >
            {formGasto !== null && formGasto !== 'nuevo' && (
              <GastoForm
                key={formGasto.id}
                enDialogo
                ctx={ctx}
                inicial={formGasto}
                categorias={catsGasto}
                tarjetas={tarjetas}
                onCancelar={() => setFormGasto(null)}
                onGuardado={async (msg) => {
                  setFormGasto(null)
                  await conErrores(() => refrescar(msg))
                }}
              />
            )}
          </Dialog>
          <Dialog
            abierto={formIngreso !== null && formIngreso !== 'nuevo'}
            titulo="Editar ingreso"
            onCerrar={() => setFormIngreso(null)}
          >
            {formIngreso !== null && formIngreso !== 'nuevo' && (
              <IngresoForm
                key={formIngreso.id}
                enDialogo
                ctx={ctx}
                inicial={formIngreso}
                categorias={catsIngreso}
                onCancelar={() => setFormIngreso(null)}
                onGuardado={async (msg) => {
                  setFormIngreso(null)
                  await conErrores(() => refrescar(msg))
                }}
              />
            )}
          </Dialog>

          <SeccionIngresos
            key={elegido}
            ingresos={ingresos}
            onEditar={setFormIngreso}
            onEliminar={(i) =>
              void conErrores(async () => {
                if (!window.confirm('Eliminar este ingreso?')) return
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
            key={elegido}
            gastos={gastos}
            onEditar={setFormGasto}
            onEliminar={(g) =>
              void conErrores(async () => {
                if (!window.confirm('Eliminar este gasto?')) return
                await eliminarGasto(requerirSupabase(), g.id)
                await refrescar('Gasto eliminado')
              })
            }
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
  )
}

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

function Kpi({ titulo, valor, tono = 'neutro' }: { titulo: string; valor: number; tono?: TonoKpi }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{titulo}</CardDescription>
        <CardTitle className={`font-mono text-xl ${CLASE_TONO_KPI[tono]}`}>{formatearMoneda(valor)}</CardTitle>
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
          <TableHead className="text-xs text-muted-foreground">Nombre</TableHead>
          <TableHead className="text-xs text-muted-foreground">Monto</TableHead>
          <TableHead className="text-xs text-muted-foreground">Categoría</TableHead>
          <TableHead className="text-xs text-muted-foreground">Tarjeta</TableHead>
          <TableHead className="text-xs text-muted-foreground">Cuotas</TableHead>
          <TableHead className="text-xs text-muted-foreground">Prioridad</TableHead>
          <TableHead className="text-xs text-muted-foreground">Fecha</TableHead>
          <TableHead className="text-xs text-muted-foreground">Pagado</TableHead>
          <TableHead className="text-xs text-muted-foreground">Acciones</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filas.map((g) => (
          <TableRow key={g.id}>
            <TableCell>
              {g.nombre}
              {'gasto_anual_id' in g && (g as { gasto_anual_id?: unknown }).gasto_anual_id ? (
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
                <Button variant="ghost" size="icon" title="Editar" onClick={() => onEditar(g)}>
                  <Pencil aria-hidden />
                </Button>
                <Button variant="ghost" size="icon" title="Eliminar" onClick={() => onEliminar(g)}>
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
        <h2 className="text-xl font-semibold">
          Gastos del mes{' '}
          <span className="text-sm font-normal text-muted-foreground">({gastos.length})</span>
        </h2>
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
              <>
                {fijos.length > 0 && (
                  <>
                    <h3 className="text-sm font-semibold text-foreground">Fijos</h3>
                    {tabla(fijos)}
                  </>
                )}
                {variables.length > 0 && (
                  <>
                    <h3 className="text-sm font-semibold text-foreground">Variables</h3>
                    {tabla(variables)}
                  </>
                )}
                {otros.length > 0 && (
                  <>
                    <h3 className="text-sm font-semibold text-foreground">Otros</h3>
                    {tabla(otros)}
                  </>
                )}
              </>
            )}
            <div className="flex flex-col gap-1 border-t border-border pt-3">
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-muted-foreground">Total general</span>
                <span className="font-mono text-base font-semibold">{formatearMoneda(totalMontos(gastos))}</span>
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
          <TableHead className="text-xs text-muted-foreground">Nombre</TableHead>
          <TableHead className="text-xs text-muted-foreground">Monto</TableHead>
          <TableHead className="text-xs text-muted-foreground">Categoría</TableHead>
          <TableHead className="text-xs text-muted-foreground">Fecha</TableHead>
          <TableHead className="text-xs text-muted-foreground">Recibido</TableHead>
          <TableHead className="text-xs text-muted-foreground">Acciones</TableHead>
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
                <Button variant="ghost" size="icon" title="Editar" onClick={() => onEditar(i)}>
                  <Pencil aria-hidden />
                </Button>
                <Button variant="ghost" size="icon" title="Eliminar" onClick={() => onEliminar(i)}>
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
        <h2 className="text-xl font-semibold">
          Ingresos del mes{' '}
          <span className="text-sm font-normal text-muted-foreground">({ingresos.length})</span>
        </h2>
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
              <>
                {fijos.length > 0 && (
                  <>
                    <h3 className="text-sm font-semibold text-foreground">Fijos</h3>
                    {tabla(fijos)}
                  </>
                )}
                {variables.length > 0 && (
                  <>
                    <h3 className="text-sm font-semibold text-foreground">Variables</h3>
                    {tabla(variables)}
                  </>
                )}
                {otros.length > 0 && (
                  <>
                    <h3 className="text-sm font-semibold text-foreground">Otros</h3>
                    {tabla(otros)}
                  </>
                )}
              </>
            )}
            <div className="flex flex-col gap-1 border-t border-border pt-3">
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-muted-foreground">Total general</span>
                <span className="font-mono text-base font-semibold">{formatearMoneda(totalMontos(ingresos))}</span>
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
