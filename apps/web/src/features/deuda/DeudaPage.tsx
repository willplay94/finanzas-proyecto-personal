import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Aviso } from '@/components/ui/aviso'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Desplegable } from '@/components/ui/desplegable'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { tipografia } from '@/components/ui/tipografia'
import { Cifra, Etiqueta, TituloPagina, TituloSeccion } from '@/components/ui/titulos'
import {
  calcularDeudas,
  costoAnualSuscripcion,
  deudaPorTarjeta,
  resumenDeuda,
  suscripcionesDe,
  type DeudaCalculada,
} from '@/lib/finanzas/deuda'
import { cargarGastosConCuotas } from '@/lib/finanzas/deuda-servicio'
import { nombreMesCorto } from '@/lib/finanzas/periodo'
import { cargarGastosFijos } from '@/lib/finanzas/fijos-servicio'
import type { GastoFijoConfig } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { cn } from '@/lib/utils'
import { requerirSupabase } from '@/lib/supabase'

// Pantalla Control de suscripciones y deuda. Las deudas se calculan desde la
// tabla `gastos` (cuotas pagadas y sin pagar) mas la plantilla viva de
// config_gastos_fijos para lo futuro; las suscripciones siguen saliendo de
// config_gastos_fijos. Es de lectura: se gestionan desde Elementos fijos.
// Si falla cualquiera de las dos cargas no se muestra ninguna cifra parcial.
// Regla de pagadas (ajuste 2026-12-22 tras probar con datos reales): la ultima
// cuota marcada como pagada y todas las anteriores, con o sin fila, cuentan como
// pagadas (ver lib/finanzas/deuda.ts). Las pagadas sin fila se muestran como
// conteo y, si hay plantilla, como estimado aparte; no se suman a Pagado.
interface Vista {
  deudas: DeudaCalculada[]
  suscripciones: GastoFijoConfig[]
}

export function DeudaPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista | null>(null)

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const db = requerirSupabase()
        const [configs, gastos] = await Promise.all([
          cargarGastosFijos(db, userId),
          cargarGastosConCuotas(db, userId),
        ])
        if (activa) {
          setVista({
            deudas: calcularDeudas(gastos, configs),
            suscripciones: suscripcionesDe(configs),
          })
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
  }, [userId])

  if (cargando) return <p className="text-muted-foreground">Cargando deudas y suscripciones…</p>
  if (error !== null) {
    return <Aviso variante="error">{error}</Aviso>
  }
  if (!vista) return null

  const resumen = resumenDeuda(vista.deudas, vista.suscripciones)
  const porTarjeta = deudaPorTarjeta(vista.deudas)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <TituloPagina>Control de suscripciones y deuda</TituloPagina>
        <p className="mt-1 text-muted-foreground">
          Tus cuotas activas y cuánto te cuestan las suscripciones al mes y al año.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Kpi etiqueta="Deudas activas" cifra={resumen.cantidadDeudas} />
        <Kpi etiqueta="Deuda pendiente total" cifra={formatearMoneda(resumen.pendienteDeudas)} />
        <Kpi
          className="sm:col-span-2 lg:col-span-1"
          etiqueta="Total cuotas del mes"
          cifra={formatearMoneda(resumen.cuotasDelMes)}
        />
      </div>

      {porTarjeta.filas.length > 0 && (
        <section className="flex flex-col gap-4">
          <TituloSeccion>Deudas activas por tarjeta</TituloSeccion>
          <Card>
            <CardContent className="p-3 pt-5 sm:p-5 sm:pt-5">
              <Table aria-label="Deuda pendiente por tarjeta">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-2 sm:px-3">Tarjeta</TableHead>
                    <TableHead className="px-2 sm:px-3">Deudas</TableHead>
                    <TableHead className="px-2 sm:px-3">Pendiente</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {porTarjeta.filas.map((f) => (
                    <TableRow key={f.clave}>
                      <TableCell className="px-2 sm:px-3">{f.nombre}</TableCell>
                      <TableCell className="px-2 sm:px-3">{f.cantidad}</TableCell>
                      <TableCell className="whitespace-nowrap px-2 font-mono sm:px-3">
                        {formatearMoneda(f.pendiente)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={2} className="px-2 font-medium sm:px-3">
                      Total
                    </TableCell>
                    <TableCell className={cn('whitespace-nowrap px-2 sm:px-3', tipografia.cifraTotal)}>
                      {formatearMoneda(porTarjeta.total)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <TituloSeccion>Deudas activas</TituloSeccion>
        {vista.deudas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tienes deudas activas con cuotas.</p>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {vista.deudas.map((d) => (
              <Card key={d.clave}>
                <Desplegable
                  className="flex flex-col gap-3 p-5"
                  comoEncabezado={3}
                  comoRegion={false}
                  encabezado={
                    <span className={tipografia.grupo}>{d.nombre}</span>
                  }
                  classNameEncabezado="-m-1 p-1"
                  classNameContenido="flex flex-col gap-3 border-t border-border pt-3"
                  resumen={
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap gap-1.5">
                        {d.cuotaEnCurso && (
                          <Badge variant="outline">
                            Cuota en curso {d.cuotaEnCurso.n}/{d.cuotaEnCurso.total} ·{' '}
                            {nombreMesCorto(d.cuotaEnCurso.mes)} {d.cuotaEnCurso.anio}
                          </Badge>
                        )}
                        {d.tarjeta && <Badge>{d.tarjeta}</Badge>}
                        {d.compras > 1 && <Badge variant="outline">{d.compras} compras</Badge>}
                      </div>
                      <div>
                        <Progress valor={d.porcentaje} etiqueta={`Progreso de ${d.nombre}`} />
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {d.pagadas} de {d.total * d.compras} cuotas pagadas ({d.porcentaje.toFixed(0)}%)
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
                        <Dato etiqueta="Pagado" valor={formatearMoneda(d.pagado)} />
                        <Dato etiqueta="Pendiente" valor={formatearMoneda(d.pendiente)} />
                        <Dato
                          className="col-span-2 sm:col-span-1 lg:col-span-2 xl:col-span-1"
                          etiqueta="Sin pagar"
                          valor={formatearMoneda(d.pendienteGenerado)}
                        />
                      </div>
                    </div>
                  }
                >
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {d.montoCuota > 0 && (
                      <Dato etiqueta="Cuota mensual" valor={formatearMoneda(d.montoCuota)} />
                    )}
                    {d.porGenerar > 0 && (
                      <Dato
                        etiqueta="Por generar"
                        valor={formatearMoneda(d.pendienteFuturo)}
                        nota={cuotasTexto(d.porGenerar)}
                      />
                    )}
                    {d.pagadasSinFila > 0 && (
                      <Dato
                        etiqueta="Pagadas sin registro"
                        valor={cuotasTexto(d.pagadasSinFila)}
                        nota={
                          d.pagadoEstimado !== null
                            ? `≈ ${formatearMoneda(d.pagadoEstimado)} estimado`
                            : undefined
                        }
                      />
                    )}
                    {d.sinRegistro > 0 && (
                      <Dato
                        etiqueta="Faltantes sin registro"
                        valor={cuotasTexto(d.sinRegistro)}
                        nota="sin monto"
                      />
                    )}
                  </div>
                  {d.categoria && (
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline">{d.categoria}</Badge>
                    </div>
                  )}
                  {d.sinMarcarComoPagadas > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Incluye {cuotasTexto(d.sinMarcarComoPagadas)} sin marcar en el dashboard
                    </p>
                  )}
                  {d.sinPagar.length > 0 && (
                    <Table aria-label={`Cuotas sin pagar de ${d.nombre}`}>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Mes</TableHead>
                          <TableHead>Cuota</TableHead>
                          <TableHead>Monto</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {d.sinPagar.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell>
                              {nombreMesCorto(c.mes)} {c.anio}
                            </TableCell>
                            <TableCell>
                              {c.n}/{c.total}
                            </TableCell>
                            <TableCell className="font-mono">{formatearMoneda(c.monto)}</TableCell>
                          </TableRow>
                        ))}
                        <TableRow>
                          <TableCell colSpan={2} className="font-medium">
                            Total
                          </TableCell>
                          <TableCell className={tipografia.cifraTotal}>
                            {formatearMoneda(d.pendienteGenerado)}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  )}
                </Desplegable>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <TituloSeccion>Suscripciones</TituloSeccion>
        {vista.suscripciones.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tienes suscripciones registradas. Agrega un gasto fijo con la categoría
            «Suscripciones».
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Kpi
                etiqueta="Suscripciones"
                cifra={resumen.cantidadSuscripciones}
                descripcion={`Mensual: ${formatearMoneda(resumen.mensualSuscripciones)}`}
              />
              <Kpi etiqueta="Anual proyectado" cifra={formatearMoneda(resumen.anualSuscripciones)} />
            </div>
            <Card>
              <CardContent className="pt-5">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Suscripción</TableHead>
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
                      <TableCell className={tipografia.cifraTotal}>
                        {formatearMoneda(resumen.mensualSuscripciones)}
                      </TableCell>
                      <TableCell className={tipografia.cifraTotal}>
                        {formatearMoneda(resumen.anualSuscripciones)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
      </section>
    </div>
  )
}

function Kpi({
  etiqueta,
  cifra,
  descripcion,
  className,
}: {
  etiqueta: string
  cifra: string | number
  descripcion?: string
  className?: string
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <Etiqueta>{etiqueta}</Etiqueta>
        <Cifra>{cifra}</Cifra>
        {descripcion && <CardDescription>{descripcion}</CardDescription>}
      </CardHeader>
    </Card>
  )
}

function cuotasTexto(n: number): string {
  return `${n} ${n === 1 ? 'cuota' : 'cuotas'}`
}

function Dato({
  etiqueta,
  valor,
  nota,
  className,
}: {
  etiqueta: string
  valor: string
  nota?: string
  className?: string
}) {
  return (
    <div className={className}>
      <p className="text-xs text-muted-foreground">{etiqueta}</p>
      <p className="font-mono">{valor}</p>
      {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
    </div>
  )
}
