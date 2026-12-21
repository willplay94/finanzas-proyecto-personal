import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Pencil, Trash2 } from 'lucide-react'

import { useAviso } from '@/components/ui/use-aviso'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { tipografia } from '@/components/ui/tipografia'
import { Cifra, Etiqueta, TituloPagina } from '@/components/ui/titulos'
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
  const aviso = useAviso()
  const confirmar = useConfirmacion()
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
        if (activa) aviso.error(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [userId, recargar, aviso])

  async function alEliminar(g: GastoAnual) {
    const ok = await confirmar({
      titulo: `¿Eliminar «${g.nombre}»?`,
      descripcion: 'Se borrarán también los gastos fijos generados por su plan. Esta acción no se puede deshacer.',
      textoConfirmar: 'Eliminar',
      destructivo: true,
    })
    if (!ok) return
    try {
      await eliminarGastoAnual(requerirSupabase(), g.id)
      aviso.exito('Gasto anual eliminado')
      await recargar()
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : String(err))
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
          <TituloPagina>Gastos anuales</TituloPagina>
          <p className="mt-1 text-muted-foreground">
            Gastos grandes pagados por cuotas: cada cuota entra como gasto fijo en su mes.
          </p>
        </div>
        <Button onClick={() => setForm('nuevo')}>+ Nuevo gasto anual</Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <Etiqueta>Gastos anuales · Total {formatearMoneda(resumen.totalMonto)}</Etiqueta>
            <Cifra>{resumen.cantidad}</Cifra>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <Etiqueta>Pagado</Etiqueta>
            <Cifra>{formatearMoneda(resumen.totalPagado)}</Cifra>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <Etiqueta>Pendiente</Etiqueta>
            <Cifra>{formatearMoneda(resumen.pendiente)}</Cifra>
          </CardHeader>
        </Card>
      </div>

      <DialogFormulario
        abierto={form !== null}
        titulo={form === null || form === 'nuevo' ? 'Nuevo gasto anual' : 'Editar gasto anual'}
        onCerrar={() => setForm(null)}
        className="w-[min(48rem,calc(100vw-2rem))]"
      >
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
            onGuardado={async () => {
              setForm(null)
              aviso.exito('Gasto anual guardado')
              await recargar()
            }}
          />
        )}
      </DialogFormulario>

      <h2 className="sr-only">Tus gastos anuales</h2>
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
                      <CardTitle nivel={3}>{g.nombre}</CardTitle>
                      {g.fecha_vencimiento && (
                        <CardDescription>
                          Vence: {formatearFecha(g.fecha_vencimiento)}
                        </CardDescription>
                      )}
                    </div>
                    <span className="flex gap-1">
                      <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${g.nombre}`} onClick={() => setForm(g)}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Eliminar"
                        aria-label={`Eliminar ${g.nombre}`}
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
                              <TableCell className={tipografia.cifraGrupo}>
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
