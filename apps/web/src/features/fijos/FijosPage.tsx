import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Pencil, Trash2, TriangleAlert } from 'lucide-react'

import { useAviso } from '@/components/ui/use-aviso'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { NativeSelect } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { tipografia } from '@/components/ui/tipografia'
import { TituloPagina } from '@/components/ui/titulos'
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
  const aviso = useAviso()
  const confirmar = useConfirmacion()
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
        if (activa) aviso.error(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [recargar, aviso])

  async function alEliminarGasto(g: GastoFijoConfig) {
    const ok = await confirmar({
      titulo: `¿Eliminar el gasto fijo «${g.nombre}»?`,
      descripcion: 'Dejará de duplicarse cada mes. Esta acción no se puede deshacer.',
      textoConfirmar: 'Eliminar',
      destructivo: true,
    })
    if (!ok) return
    try {
      await eliminarGastoFijo(requerirSupabase(), g.id)
      aviso.exito('Gasto fijo eliminado')
      await recargar()
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : String(err))
    }
  }

  async function alEliminarIngreso(i: IngresoFijoConfig) {
    const ok = await confirmar({
      titulo: `¿Eliminar el ingreso fijo «${i.nombre}»?`,
      descripcion: 'Dejará de duplicarse cada mes. Esta acción no se puede deshacer.',
      textoConfirmar: 'Eliminar',
      destructivo: true,
    })
    if (!ok) return
    try {
      await eliminarIngresoFijo(requerirSupabase(), i.id)
      aviso.exito('Ingreso fijo eliminado')
      await recargar()
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : String(err))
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
        <TituloPagina>Elementos fijos</TituloPagina>
        <p className="mt-1 text-muted-foreground">
          Lo configurado aquí se duplica automáticamente cada mes al crear el período.
        </p>
      </header>

      {pendientes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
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
            <CardTitle>Gastos fijos</CardTitle>
            <Button onClick={() => setFormGasto('nuevo')}>+ Nuevo gasto fijo</Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <NativeSelect
            aria-label="Categoría de gastos fijos"
            className="w-fit"
            value={filtroGasto}
            onChange={(e) => setFiltroGasto(e.target.value)}
          >
            <option value="">Todas las categorías</option>
            {categoriasUnicasOrdenadas(gastos.map((g) => g.tipo_de_gasto)).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>

          <DialogFormulario
            abierto={formGasto !== null}
            titulo={formGasto === 'nuevo' || formGasto === null ? 'Nuevo gasto fijo' : 'Editar gasto fijo'}
            onCerrar={() => setFormGasto(null)}
          >
            {formGasto !== null && (
              <GastoFijoForm
                key={formGasto === 'nuevo' ? 'nuevo' : formGasto.id}
                userId={userId}
                inicial={formGasto === 'nuevo' ? null : formGasto}
                categorias={catsGasto}
                tarjetas={tarjetas}
                onGuardado={async (msg) => {
                  setFormGasto(null)
                  aviso.exito(msg)
                  await recargar()
                }}
              />
            )}
          </DialogFormulario>

          {gastosFiltrados.length === 0 && pendientes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay gastos fijos configurados</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Monto</TableHead>
                  <TableHead>Categoría</TableHead>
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
                          aria-label={`Editar ${g.nombre}`}
                          onClick={() => setFormGasto(g)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Eliminar"
                          aria-label={`Eliminar ${g.nombre}`}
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
          <p className="flex flex-wrap items-baseline justify-end gap-x-2">
            <span className={tipografia.etiqueta}>Total</span>
            <span className={tipografia.cifraTotal}>
              {formatearMoneda(totalMontos(gastosFiltrados))}
            </span>
            {totalPendiente > 0 && (
              <span className="text-sm text-muted-foreground">
                + {formatearMoneda(totalPendiente)} pendiente
              </span>
            )}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Ingresos fijos</CardTitle>
            <Button onClick={() => setFormIngreso('nuevo')}>+ Nuevo ingreso fijo</Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <NativeSelect
            aria-label="Categoría de ingresos fijos"
            className="w-fit"
            value={filtroIngreso}
            onChange={(e) => setFiltroIngreso(e.target.value)}
          >
            <option value="">Todas las categorías</option>
            {categoriasUnicasOrdenadas(ingresos.map((i) => i.tipo_de_ingreso)).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>

          <DialogFormulario
            abierto={formIngreso !== null}
            titulo={formIngreso === 'nuevo' || formIngreso === null ? 'Nuevo ingreso fijo' : 'Editar ingreso fijo'}
            onCerrar={() => setFormIngreso(null)}
          >
            {formIngreso !== null && (
              <IngresoFijoForm
                key={formIngreso === 'nuevo' ? 'nuevo' : formIngreso.id}
                userId={userId}
                inicial={formIngreso === 'nuevo' ? null : formIngreso}
                categorias={catsIngreso}
                onGuardado={async (msg) => {
                  setFormIngreso(null)
                  aviso.exito(msg)
                  await recargar()
                }}
              />
            )}
          </DialogFormulario>

          {ingresosFiltrados.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay ingresos fijos configurados</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Monto</TableHead>
                  <TableHead>Categoría</TableHead>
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
                          aria-label={`Editar ${i.nombre}`}
                          onClick={() => setFormIngreso(i)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Eliminar"
                          aria-label={`Eliminar ${i.nombre}`}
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
          <p className="flex flex-wrap items-baseline justify-end gap-x-2">
            <span className={tipografia.etiqueta}>Total</span>
            <span className={tipografia.cifraTotal}>
              {formatearMoneda(totalMontos(ingresosFiltrados))}
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
