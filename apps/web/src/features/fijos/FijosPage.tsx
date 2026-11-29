import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Pencil, Trash2, TriangleAlert } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  categoriasUnicasOrdenadas,
  ordenarPorMontoDesc,
  totalMontos,
} from '@/lib/finanzas/fijos'
import {
  cargarCategoriasGasto,
  cargarCategoriasIngreso,
  cargarGastosFijos,
  cargarIngresosFijos,
  cargarPlanesPendientes,
  cargarTarjetas,
  eliminarGastoFijo,
  eliminarIngresoFijo,
} from '@/lib/finanzas/fijos-servicio'
import { nombreMes } from '@/lib/finanzas/periodo'
import type {
  Categoria,
  GastoFijoConfig,
  IngresoFijoConfig,
  PlanAnualPendiente,
  Tarjeta,
} from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

import { GastoFijoForm, IngresoFijoForm } from './FijosFormularios.tsx'

// Pantalla Elementos fijos: las config que se duplican cada mes al
// crear el periodo. Mismo contenido que la pagina actual: tablas de
// gastos e ingresos fijos ordenadas por monto, totales, filtro por
// categoria, banner y filas de planes anuales pendientes y CRUD.
export function FijosPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [gastos, setGastos] = useState<GastoFijoConfig[]>([])
  const [ingresos, setIngresos] = useState<IngresoFijoConfig[]>([])
  const [pendientes, setPendientes] = useState<PlanAnualPendiente[]>([])
  const [catsGasto, setCatsGasto] = useState<Categoria[]>([])
  const [catsIngreso, setCatsIngreso] = useState<Categoria[]>([])
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>([])
  const [filtroGasto, setFiltroGasto] = useState('')
  const [filtroIngreso, setFiltroIngreso] = useState('')
  const [formGasto, setFormGasto] = useState<GastoFijoConfig | 'nuevo' | null>(null)
  const [formIngreso, setFormIngreso] = useState<IngresoFijoConfig | 'nuevo' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    const db = requerirSupabase()
    const [g, i, p, cg, ci, t] = await Promise.all([
      cargarGastosFijos(db, userId),
      cargarIngresosFijos(db, userId),
      cargarPlanesPendientes(db, userId),
      cargarCategoriasGasto(db, userId),
      cargarCategoriasIngreso(db, userId),
      cargarTarjetas(db, userId),
    ])
    setGastos(g)
    setIngresos(i)
    setPendientes(p)
    setCatsGasto(cg)
    setCatsIngreso(ci)
    setTarjetas(t)
  }, [userId])

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        await recargar()
      } catch (err) {
        if (activa) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [recargar])

  async function alEliminarGasto(g: GastoFijoConfig) {
    if (!window.confirm('Eliminar este gasto fijo?')) return
    setError(null)
    setAviso(null)
    try {
      await eliminarGastoFijo(requerirSupabase(), g.id)
      setAviso('Gasto fijo eliminado')
      await recargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function alEliminarIngreso(i: IngresoFijoConfig) {
    if (!window.confirm('Eliminar este ingreso fijo?')) return
    setError(null)
    setAviso(null)
    try {
      await eliminarIngresoFijo(requerirSupabase(), i.id)
      setAviso('Ingreso fijo eliminado')
      await recargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  if (cargando) return <p className="text-muted-foreground">Cargando elementos fijos…</p>

  const gastosFiltrados = filtroGasto ? gastos.filter((g) => g.tipo_de_gasto === filtroGasto) : gastos
  const ingresosFiltrados = filtroIngreso
    ? ingresos.filter((i) => i.tipo_de_ingreso === filtroIngreso)
    : ingresos
  const totalPendiente = totalMontos(pendientes)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Elementos fijos</h1>
        <p className="mt-1 text-muted-foreground">
          Lo configurado aquí se duplica automáticamente cada mes al crear el período.
        </p>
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

      {pendientes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TriangleAlert className="size-4" aria-hidden /> Planes anuales pendientes
            </CardTitle>
            <CardDescription>
              Estos pagos se agregarán automáticamente cuando crees el mes correspondiente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {pendientes.map((p) => (
                <li key={p.id}>
                  <strong>{p.nombre}</strong>{' '}
                  <span className="text-muted-foreground">
                    · {nombreMes(p.mes_periodo)} {p.anio_periodo} · {formatearMoneda(p.monto)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Gastos fijos</CardTitle>
            <Button onClick={() => setFormGasto('nuevo')}>+ Nuevo Gasto Fijo</Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <NativeSelect
            aria-label="Categoría de gastos fijos"
            className="w-fit"
            value={filtroGasto}
            onChange={(e) => setFiltroGasto(e.target.value)}
          >
            <option value="">Todas las categorias</option>
            {categoriasUnicasOrdenadas(gastos.map((g) => g.tipo_de_gasto)).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>

          {formGasto !== null && (
            <GastoFijoForm
              key={formGasto === 'nuevo' ? 'nuevo' : formGasto.id}
              userId={userId}
              inicial={formGasto === 'nuevo' ? null : formGasto}
              categorias={catsGasto}
              tarjetas={tarjetas}
              onCancelar={() => setFormGasto(null)}
              onGuardado={async (msg) => {
                setFormGasto(null)
                setAviso(msg)
                setError(null)
                await recargar()
              }}
            />
          )}

          {gastosFiltrados.length === 0 && pendientes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay gastos fijos configurados</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Monto</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Tarjeta</TableHead>
                  <TableHead>Cuotas</TableHead>
                  <TableHead>Prioridad</TableHead>
                  <TableHead>Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenarPorMontoDesc(gastosFiltrados).map((g) => (
                  <TableRow key={g.id}>
                    <TableCell>{g.nombre}</TableCell>
                    <TableCell className="font-mono">{formatearMoneda(g.monto)}</TableCell>
                    <TableCell>
                      <Badge>{g.tipo_de_gasto || '—'}</Badge>
                    </TableCell>
                    <TableCell>
                      {g.gastos_con_tarjeta ? (
                        <Badge variant="outline">{g.gastos_con_tarjeta}</Badge>
                      ) : (
                        'Sin tarjeta'
                      )}
                    </TableCell>
                    <TableCell>{g.cuotas ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{g.prioridad || '—'}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Editar"
                          onClick={() => setFormGasto(g)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Eliminar"
                          onClick={() => void alEliminarGasto(g)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
                {pendientes.map((p) => (
                  <TableRow key={p.id} title="Se creará automáticamente cuando el mes exista">
                    <TableCell>
                      {p.nombre}{' '}
                      <Badge variant="outline">
                        Pendiente · {nombreMes(p.mes_periodo)} {p.anio_periodo}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono">{formatearMoneda(p.monto)}</TableCell>
                    <TableCell>
                      <Badge>Gasto anual</Badge>
                    </TableCell>
                    <TableCell>Sin tarjeta</TableCell>
                    <TableCell>—</TableCell>
                    <TableCell>—</TableCell>
                    <TableCell className="text-muted-foreground">
                      Gestionar desde Gastos anuales
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="text-sm">
            <span className="text-muted-foreground">Total: </span>
            <span className="font-mono font-medium">
              {formatearMoneda(totalMontos(gastosFiltrados))}
            </span>
            {totalPendiente > 0 && (
              <span className="text-muted-foreground">
                {' '}
                + {formatearMoneda(totalPendiente)} pendiente
              </span>
            )}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Ingresos fijos</CardTitle>
            <Button onClick={() => setFormIngreso('nuevo')}>+ Nuevo Ingreso Fijo</Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <NativeSelect
            aria-label="Categoría de ingresos fijos"
            className="w-fit"
            value={filtroIngreso}
            onChange={(e) => setFiltroIngreso(e.target.value)}
          >
            <option value="">Todas las categorias</option>
            {categoriasUnicasOrdenadas(ingresos.map((i) => i.tipo_de_ingreso)).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>

          {formIngreso !== null && (
            <IngresoFijoForm
              key={formIngreso === 'nuevo' ? 'nuevo' : formIngreso.id}
              userId={userId}
              inicial={formIngreso === 'nuevo' ? null : formIngreso}
              categorias={catsIngreso}
              onCancelar={() => setFormIngreso(null)}
              onGuardado={async (msg) => {
                setFormIngreso(null)
                setAviso(msg)
                setError(null)
                await recargar()
              }}
            />
          )}

          {ingresosFiltrados.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay ingresos fijos configurados</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Monto</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenarPorMontoDesc(ingresosFiltrados).map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>{i.nombre}</TableCell>
                    <TableCell className="font-mono">{formatearMoneda(i.monto)}</TableCell>
                    <TableCell>
                      <Badge>{i.tipo_de_ingreso || '—'}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Editar"
                          onClick={() => setFormIngreso(i)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Eliminar"
                          onClick={() => void alEliminarIngreso(i)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="text-sm">
            <span className="text-muted-foreground">Total: </span>
            <span className="font-mono font-medium">
              {formatearMoneda(totalMontos(ingresosFiltrados))}
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
