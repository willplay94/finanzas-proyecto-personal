import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  costoAnualSuscripcion,
  progresoDeuda,
  resumenDeuda,
  separarControlDeuda,
} from '@/lib/finanzas/deuda'
import { cargarGastosFijos } from '@/lib/finanzas/fijos-servicio'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

// Pantalla Control de suscripciones y deuda: misma fuente que la actual
// (config_gastos_fijos ordenada por nombre) y mismos resumenes. Es de
// lectura: las deudas y suscripciones se gestionan desde Elementos fijos.
export function DeudaPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<ReturnType<typeof separarControlDeuda> | null>(null)

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const registros = await cargarGastosFijos(requerirSupabase(), userId)
        if (activa) setVista(separarControlDeuda(registros))
      } catch (err) {
        if (activa) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [userId])

  if (cargando) return <p className="text-muted-foreground">Cargando deudas y suscripciones…</p>
  if (error !== null) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    )
  }
  if (!vista) return null

  const resumen = resumenDeuda(vista.deudas, vista.suscripciones)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Control de suscripciones y deuda</h1>
        <p className="mt-1 text-muted-foreground">
          Tus cuotas activas y cuánto te cuestan las suscripciones al mes y al año.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Deudas activas</CardDescription>
            <CardTitle className="text-xl">{resumen.cantidadDeudas}</CardTitle>
            <CardDescription>
              Pendiente: {formatearMoneda(resumen.pendienteDeudas)}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Suscripciones</CardDescription>
            <CardTitle className="text-xl">{resumen.cantidadSuscripciones}</CardTitle>
            <CardDescription>
              Mensual: {formatearMoneda(resumen.mensualSuscripciones)}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Anual proyectado</CardDescription>
            <CardTitle className="font-mono text-xl">
              {formatearMoneda(resumen.anualSuscripciones)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Deudas activas</h2>
        {vista.deudas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tienes deudas activas con cuotas.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {vista.deudas.map((d) => {
              const progreso = progresoDeuda(d)
              if (!progreso) return null
              return (
                <Card key={d.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-base">{d.nombre}</CardTitle>
                        {d.tipo_de_gasto && <CardDescription>{d.tipo_de_gasto}</CardDescription>}
                      </div>
                      <span className="flex gap-1.5">
                        <Badge variant="outline">{progreso.cuotaTexto}</Badge>
                        {d.gastos_con_tarjeta && <Badge>{d.gastos_con_tarjeta}</Badge>}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <div>
                      <Progress valor={progreso.porcentaje} etiqueta={`Progreso de ${d.nombre}`} />
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {progreso.pagadas} de {progreso.total} cuotas pagadas (
                        {progreso.porcentaje.toFixed(0)}%)
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                      <Dato etiqueta="Cuota" valor={formatearMoneda(progreso.montoCuota)} />
                      <Dato etiqueta="Pagado" valor={formatearMoneda(progreso.pagado)} />
                      <Dato etiqueta="Pendiente" valor={formatearMoneda(progreso.pendiente)} />
                      <Dato etiqueta="Total" valor={formatearMoneda(progreso.totalDeuda)} />
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Suscripciones</h2>
        {vista.suscripciones.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tienes suscripciones registradas. Agrega un gasto fijo con la categoria
            «Suscripciones».
          </p>
        ) : (
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Suscripcion</TableHead>
                    <TableHead>Tarjeta</TableHead>
                    <TableHead>Mensual</TableHead>
                    <TableHead>Anual proyectado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vista.suscripciones.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.nombre}</TableCell>
                      <TableCell>{s.gastos_con_tarjeta ?? '—'}</TableCell>
                      <TableCell className="font-mono">{formatearMoneda(s.monto)}</TableCell>
                      <TableCell className="font-mono">
                        {formatearMoneda(costoAnualSuscripcion(s.monto))}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={2} className="font-medium">
                      Total
                    </TableCell>
                    <TableCell className="font-mono font-medium">
                      {formatearMoneda(resumen.mensualSuscripciones)}
                    </TableCell>
                    <TableCell className="font-mono font-medium">
                      {formatearMoneda(resumen.anualSuscripciones)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </section>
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
