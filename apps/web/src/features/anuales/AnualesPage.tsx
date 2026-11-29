import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatearFecha } from '@/lib/fechas'
import { progresoAnual, resumenAnuales } from '@/lib/finanzas/anuales'
import {
  asegurarCategoriaAnual,
  cargarDatosAnuales,
  eliminarGastoAnual,
  type DatosAnuales,
} from '@/lib/finanzas/anuales-servicio'
import { nombreMes } from '@/lib/finanzas/periodo'
import type { GastoAnual } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

import { AnualForm } from './AnualForm.tsx'

// Pantalla Gastos anuales: resumen general y tarjetas por anual con
// progreso de pago y plan de cuotas, como la pagina actual. Editar el
// plan regenera los gastos vinculados (confirmado por el usuario).
export function AnualesPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [datos, setDatos] = useState<DatosAnuales | null>(null)
  const [form, setForm] = useState<GastoAnual | 'nuevo' | null>(null)
  const [verPlan, setVerPlan] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    setDatos(await cargarDatosAnuales(requerirSupabase(), userId))
  }, [userId])

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        await asegurarCategoriaAnual(requerirSupabase(), userId)
        if (activa) await recargar()
      } catch (err) {
        if (activa) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [userId, recargar])

  async function alEliminar(g: GastoAnual) {
    const ok = window.confirm(
      `Eliminar "${g.nombre}"? Se borrarán también los gastos fijos generados por su plan.`,
    )
    if (!ok) return
    setError(null)
    setAviso(null)
    try {
      await eliminarGastoAnual(requerirSupabase(), g.id)
      setAviso('Gasto anual eliminado')
      await recargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  function alternarPlan(id: string) {
    setVerPlan((prev) => {
      const siguiente = new Set(prev)
      if (siguiente.has(id)) siguiente.delete(id)
      else siguiente.add(id)
      return siguiente
    })
  }

  if (cargando || !datos) return <p className="text-muted-foreground">Cargando gastos anuales…</p>

  const vinculadosTodos = [...datos.vinculadosPorAnual.values()].flat()
  const resumen = resumenAnuales(datos.anuales, vinculadosTodos)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Gastos anuales</h1>
          <p className="mt-1 text-muted-foreground">
            Gastos grandes pagados por cuotas: cada cuota entra como gasto fijo en su mes.
          </p>
        </div>
        <Button onClick={() => setForm('nuevo')}>+ Nuevo gasto anual</Button>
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Gastos anuales · Total {formatearMoneda(resumen.totalMonto)}</CardDescription>
            <CardTitle className="text-xl">{resumen.cantidad}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Pagado</CardDescription>
            <CardTitle className="font-mono text-xl">{formatearMoneda(resumen.totalPagado)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Pendiente</CardDescription>
            <CardTitle className="font-mono text-xl">{formatearMoneda(resumen.pendiente)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {form !== null && (
        <AnualForm
          key={form === 'nuevo' ? 'nuevo' : form.id}
          userId={userId}
          inicial={form === 'nuevo' ? null : form}
          planInicial={
            form === 'nuevo'
              ? []
              : (datos.planesPorAnual.get(form.id) ?? []).map((p) => ({
                  mes_periodo: p.mes_periodo,
                  anio_periodo: p.anio_periodo,
                  monto: p.monto,
                }))
          }
          tieneVinculados={
            form !== 'nuevo' && (datos.vinculadosPorAnual.get(form.id)?.length ?? 0) > 0
          }
          onCancelar={() => setForm(null)}
          onGuardado={async () => {
            setForm(null)
            setAviso('Gasto anual guardado')
            setError(null)
            await recargar()
          }}
        />
      )}

      {datos.anuales.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aún no tienes gastos anuales. Crea el primero con el botón de arriba.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {datos.anuales.map((g) => {
            const plan = datos.planesPorAnual.get(g.id) ?? []
            const vinculados = datos.vinculadosPorAnual.get(g.id) ?? []
            const progreso = progresoAnual(g, plan, vinculados)
            return (
              <Card key={g.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-base">{g.nombre}</CardTitle>
                      {g.fecha_vencimiento && (
                        <CardDescription>
                          Vence: {formatearFecha(g.fecha_vencimiento)}
                        </CardDescription>
                      )}
                    </div>
                    <span className="flex gap-1">
                      <Button variant="ghost" size="icon" title="Editar" onClick={() => setForm(g)}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Eliminar"
                        onClick={() => void alEliminar(g)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div>
                    <Progress valor={progreso.porcentaje} etiqueta={`Progreso de ${g.nombre}`} />
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {progreso.pagadas} de {progreso.totalCuotas} cuotas pagadas (
                      {progreso.porcentaje.toFixed(0)}%)
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <Dato etiqueta="Monto total" valor={formatearMoneda(g.monto_total)} />
                    <Dato etiqueta="Pagado" valor={formatearMoneda(progreso.pagado)} />
                    <Dato etiqueta="Pendiente" valor={formatearMoneda(progreso.pendiente)} />
                    <Dato etiqueta="Cuotas plan" valor={String(progreso.totalCuotas)} />
                  </div>
                  {g.notas && <p className="text-sm text-muted-foreground">{g.notas}</p>}
                  <div>
                    <Button variant="ghost" size="sm" onClick={() => alternarPlan(g.id)}>
                      {verPlan.has(g.id) ? 'Ocultar plan de pago' : 'Ver plan de pago'} (
                      {progreso.totalCuotas} cuota{progreso.totalCuotas !== 1 ? 's' : ''})
                    </Button>
                    {verPlan.has(g.id) &&
                      (plan.length === 0 ? (
                        <p className="mt-2 text-sm text-muted-foreground">Sin plan configurado.</p>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Mes</TableHead>
                              <TableHead>Monto</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {plan.map((p) => (
                              <TableRow key={p.id}>
                                <TableCell>
                                  {nombreMes(p.mes_periodo)} {p.anio_periodo}
                                </TableCell>
                                <TableCell className="font-mono">
                                  {formatearMoneda(p.monto)}
                                </TableCell>
                              </TableRow>
                            ))}
                            <TableRow>
                              <TableCell className="font-medium">Total plan</TableCell>
                              <TableCell className="font-mono font-medium">
                                {formatearMoneda(progreso.sumaPlan)}
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      ))}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{etiqueta}</p>
      <p className="font-mono">{valor}</p>
    </div>
  )
}
