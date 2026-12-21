import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Aviso } from '@/components/ui/aviso'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Cifra, Etiqueta, TituloPagina } from '@/components/ui/titulos'
import {
  barrasApiladasCategorias,
  comparativa,
  cuotasFuturas,
  historico,
  hormiga,
  inusuales,
  kpisAnalytics,
  rankingCategorias,
  recurrentes,
  serieMensual,
  topGastos,
  PERIODOS_CALC_ANALYTICS,
  PERIODOS_CARGA_ANALYTICS,
  type DatosHistoricos,
} from '@/lib/finanzas/analytics'
import { cargarHistoricoAnalytics } from '@/lib/finanzas/analytics-servicio'
import { formatearMoneda, formatearMonedaCorta, formatearPorcentaje } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

import { CurvasTemporales } from './curvas-temporales.tsx'
import { BarrasApiladas, DeltaGasto, RankingBarras } from './graficos.tsx'

// Analytics sin IA: todo se calcula localmente con el nucleo tipado,
// como la pagina actual (la parte de IA se desmonto con el asistente).
type Tab = 'tendencias' | 'gastos'
type SubTendencias = 'comparativa' | 'historico'
type SubGastos = 'top-gastos' | 'top-categorias' | 'recurrentes' | 'hormiga' | 'inusuales' | 'cuotas'

export function AnalyticsPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [datos, setDatos] = useState<DatosHistoricos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [tab, setTab] = useState<Tab>('tendencias')
  const [subT, setSubT] = useState<SubTendencias>('comparativa')
  const [subG, setSubG] = useState<SubGastos>('top-gastos')

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const d = await cargarHistoricoAnalytics(requerirSupabase(), userId, PERIODOS_CARGA_ANALYTICS)
        if (activa) setDatos(d)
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

  if (cargando) return <p className="text-muted-foreground">Cargando tu historia financiera…</p>
  if (error !== null) {
    return <Aviso variante="error">{error}</Aviso>
  }
  if (!datos || datos.periodos.length === 0) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <TituloPagina>Analytics</TituloPagina>
        <p className="text-muted-foreground">
          Todavía no hay períodos para analizar. Al crear tu primer mes verás aquí tendencias,
          comparativas y análisis de gastos.
        </p>
      </div>
    )
  }

  const d = datos
  const k = kpisAnalytics(d)
  const serie24 = serieMensual(d, PERIODOS_CARGA_ANALYTICS)
  const serie12 = serieMensual(d, PERIODOS_CALC_ANALYTICS)
  const ranking6 = rankingCategorias(d, PERIODOS_CALC_ANALYTICS, 6)
  const ranking5 = rankingCategorias(d, PERIODOS_CALC_ANALYTICS, 5)
  const apiladas = barrasApiladasCategorias(d, 6, 6)
  const comp = comparativa(d)
  const hist = historico(d)
  const actual = d.periodos[d.periodos.length - 1]!
  const anterior = d.periodos[d.periodos.length - 2]
  const conTasa = serie12.filter((s) => s.tasaAhorro !== null)
  const conMovimiento = serie12.filter((s) => s.gastos > 0)

  let tendenciaAhorro = 'Balance ÷ ingresos, promedio 12m'
  if (conTasa.length >= 6) {
    const ult3 = conTasa.slice(-3).reduce((s, x) => s + (x.tasaAhorro ?? 0), 0) / 3
    const prev3 = conTasa.slice(-6, -3).reduce((s, x) => s + (x.tasaAhorro ?? 0), 0) / 3
    tendenciaAhorro =
      ult3 >= prev3
        ? `▲ Mejorando: ${formatearPorcentaje(ult3)} último trimestre`
        : `▼ Bajando: ${formatearPorcentaje(ult3)} último trimestre`
  }
  let gastoSub = 'Promedio de los últimos 12 meses'
  if (conMovimiento.length >= 2) {
    const caro = conMovimiento.reduce((a, b) => (b.gastos > a.gastos ? b : a))
    const barato = conMovimiento.reduce((a, b) => (b.gastos < a.gastos ? b : a))
    gastoSub = `Más caro: ${caro.label} · Más barato: ${barato.label}`
  }

  const futuros = cuotasFuturas(d)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <TituloPagina>Analytics</TituloPagina>
        <p className="mt-1 text-muted-foreground">
          Tendencias y análisis de tus últimos {d.periodos.length} períodos, calculados en tu
          navegador.
        </p>
      </header>

      <Pestanas
        idBase="analytics"
        etiqueta="Secciones de analytics"
        opciones={[
          { id: 'tendencias', etiqueta: 'Tendencias' },
          { id: 'gastos', etiqueta: 'Gastos' },
        ]}
        activa={tab}
        onCambiar={(id) => setTab(id as Tab)}
        variante="principal"
      />

      {tab === 'tendencias' && (
        <div
          role="tabpanel"
          id="analytics-panel"
          aria-labelledby="analytics-tab-tendencias"
          className="flex flex-col gap-6"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              etiqueta="Balance proyectado"
              valor={formatearMoneda(k.proyeccion.valor)}
              tono={tonoDeSigno(k.proyeccion.valor)}
              sub={
                k.proyeccion.suficienteHistoria
                  ? `Fijos ${formatearMoneda(k.proyeccion.ingresosFijos - k.proyeccion.gastosFijos)} − var. prom. ${formatearMoneda(k.proyeccion.promVariables)}`
                  : 'Estimación con poca historia (menos de 3 meses)'
              }
            />
            <Kpi
              etiqueta="Tasa de ahorro prom."
              valor={k.tasaAhorroProm === null ? '—' : formatearPorcentaje(k.tasaAhorroProm)}
              sub={tendenciaAhorro}
            />
            <Kpi
              etiqueta="Gasto prom. mensual"
              valor={formatearMoneda(k.gastoPromMensual)}
              sub={gastoSub}
              tono="destructive"
            />
            <Kpi
              etiqueta="Categoría líder (12m)"
              valor={k.categoriaLider?.label ?? '—'}
              sub={
                k.categoriaLider
                  ? `${formatearMoneda(k.categoriaLider.value)} en 12 meses`
                  : 'Sin gastos registrados'
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Evolución</CardTitle>
                <CardDescription>Ingresos vs gastos ({serie24.length} meses)</CardDescription>
              </CardHeader>
              <CardContent>
                <CurvasTemporales
                  etiquetas={serie24.map((s) => s.label)}
                  series={[
                    { nombre: 'Ingresos', tono: 'success', valores: serie24.map((s) => s.ingresos), relleno: true },
                    { nombre: 'Gastos', tono: 'destructive', valores: serie24.map((s) => s.gastos), relleno: true },
                  ]}
                  ariaLabel={`Evolución de ingresos y gastos por mes, ${serie24.length} meses, en COP`}
                  vacio="Sin meses para graficar."
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Ranking por categoría</CardTitle>
                <CardDescription>Top 6 categorías (12m)</CardDescription>
              </CardHeader>
              <CardContent>
                {ranking6.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin gastos en la ventana.</p>
                ) : (
                  <RankingBarras filas={ranking6} />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Balance y ahorro acumulado</CardTitle>
              <CardDescription>Balance mensual y acumulado en COP ({serie24.length} meses)</CardDescription>
            </CardHeader>
            <CardContent>
              <CurvasTemporales
                etiquetas={serie24.map((s) => s.label)}
                series={[
                  {
                    nombre: 'Balance mensual',
                    tono: 'primary',
                    valores: serie24.map((s) => s.balance),
                    tonoPorSigno: true,
                  },
                  {
                    nombre: 'Ahorro acumulado',
                    tono: 'muted',
                    valores: serie24.map((s) => s.acumulado),
                    discontinua: true,
                    tonoPorSigno: true,
                  },
                ]}
                ariaLabel={`Balance mensual y ahorro acumulado en COP, ${serie24.length} meses`}
                vacio="Sin meses para graficar."
              />
            </CardContent>
          </Card>

          <Pestanas
            idBase="analytics-tendencias"
            etiqueta="Vistas de tendencias"
            opciones={[
              { id: 'comparativa', etiqueta: 'Comparativa' },
              { id: 'historico', etiqueta: 'Histórico' },
            ]}
            activa={subT}
            onCambiar={(id) => setSubT(id as SubTendencias)}
          />

          <div
            role="tabpanel"
            id="analytics-tendencias-panel"
            aria-labelledby={`analytics-tendencias-tab-${subT}`}
          >
            {subT === 'comparativa' && (
              <SeccionTabla
                titulo={
                  anterior
                    ? `Comparativa por categoría: ${actual.label} vs ${anterior.label}`
                    : 'Comparativa por categoría'
                }
              >
                {!comp ? (
                  <Vacio texto="Se necesitan al menos 2 meses para comparar." />
                ) : comp.length === 0 ? (
                  <Vacio texto="Sin gastos en estos meses." />
                ) : (
                  <Tabla columnas={['Categoría', 'Actual', 'Anterior', 'Cambio']}>
                    {comp.map((r) => (
                      <TableRow key={r.cat}>
                        <TableCell>
                          <Punto color={r.color} /> {r.cat}
                        </TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.cur)}</TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.prev)}</TableCell>
                        <TableCell>
                          <DeltaGasto pct={r.deltaPct} esNuevo={r.esNuevo} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </Tabla>
                )}
              </SeccionTabla>
            )}

            {subT === 'historico' && (
              <SeccionTabla titulo="Histórico mensual">
                {hist.length === 0 ? (
                  <Vacio texto="Sin historia todavía." />
                ) : (
                  <Tabla columnas={['Mes', 'Ingresos', 'Gastos', 'Balance', 'Ahorro']}>
                    {hist.map((s) => (
                      <TableRow key={s.key}>
                        <TableCell>{s.label}</TableCell>
                        <TableCell className="font-mono">{formatearMoneda(s.ingresos)}</TableCell>
                        <TableCell className="font-mono">{formatearMoneda(s.gastos)}</TableCell>
                        <TableCell className={`font-mono ${s.balance >= 0 ? 'text-success' : 'text-destructive'}`}>
                          {formatearMoneda(s.balance)}
                        </TableCell>
                        <TableCell>{s.tasaAhorro === null ? '—' : formatearPorcentaje(s.tasaAhorro)}</TableCell>
                      </TableRow>
                    ))}
                  </Tabla>
                )}
              </SeccionTabla>
            )}
          </div>
        </div>
      )}

      {tab === 'gastos' && (
        <div
          role="tabpanel"
          id="analytics-panel"
          aria-labelledby="analytics-tab-gastos"
          className="flex flex-col gap-6"
        >
          <Card>
            <CardHeader>
              <CardTitle>Categorías por mes</CardTitle>
              <CardDescription>Últimos 6 meses, top 6 categorías</CardDescription>
            </CardHeader>
            <CardContent>
              {apiladas.labels.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin gastos en la ventana.</p>
              ) : (
                <BarrasApiladas labels={apiladas.labels} datasets={apiladas.datasets} />
              )}
            </CardContent>
          </Card>

          <Pestanas
            idBase="analytics-gastos"
            etiqueta="Vistas de gastos"
            opciones={[
              { id: 'top-gastos', etiqueta: 'Top gastos' },
              { id: 'top-categorias', etiqueta: 'Top categorías' },
              { id: 'recurrentes', etiqueta: 'Recurrentes' },
              { id: 'hormiga', etiqueta: 'Hormiga' },
              { id: 'inusuales', etiqueta: 'Inusuales' },
              { id: 'cuotas', etiqueta: 'Cuotas futuras' },
            ]}
            activa={subG}
            onCambiar={(id) => setSubG(id as SubGastos)}
          />

          <div
            role="tabpanel"
            id="analytics-gastos-panel"
            aria-labelledby={`analytics-gastos-tab-${subG}`}
          >
            {subG === 'top-gastos' && <PanelTopGastos datos={d} />}
            {subG === 'top-categorias' && (
              <SeccionTabla titulo="Top categorías (12m)">
                {ranking5.length === 0 ? (
                  <Vacio texto="Sin gastos registrados." />
                ) : (
                  <Tabla columnas={['Categoría', 'Total 12m', 'Promedio', 'Mes actual', 'Cambio']}>
                    {ranking5.map((r) => (
                      <TableRow key={r.label}>
                        <TableCell>
                          <Punto color={r.color} /> {r.label}
                        </TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.value)}</TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.promedio)}</TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.actual)}</TableCell>
                        <TableCell>
                          <DeltaGasto pct={r.deltaPct} esNuevo={r.esNuevo} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </Tabla>
                )}
              </SeccionTabla>
            )}
            {subG === 'recurrentes' && <PanelRecurrentes datos={d} />}
            {subG === 'hormiga' && <PanelHormiga datos={d} />}
            {subG === 'inusuales' && <PanelInusuales datos={d} />}
            {subG === 'cuotas' && (
              <SeccionTabla
                titulo="Cuotas futuras"
                sub={
                  futuros.activas > 0
                    ? `${futuros.activas} activas · pendiente ${formatearMoneda(futuros.deudaPendiente)}`
                    : undefined
                }
              >
                {futuros.detalle.length === 0 ? (
                  <Vacio texto="Sin compromisos futuros de cuotas." />
                ) : (
                  <Tabla columnas={['Nombre', 'Cuota', 'Mensual', 'Meses restantes', 'Pendiente']}>
                    {futuros.detalle.map((r) => (
                      <TableRow key={r.nombre}>
                        <TableCell>{r.nombre}</TableCell>
                        <TableCell className="font-mono">
                          {r.cuotaActual}/{r.cuotaTotal}
                        </TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.montoMensual)}</TableCell>
                        <TableCell className="font-mono">{r.mesesRestantes}</TableCell>
                        <TableCell className="font-mono">{formatearMoneda(r.pendienteTotal)}</TableCell>
                      </TableRow>
                    ))}
                  </Tabla>
                )}
              </SeccionTabla>
            )}
          </div>
        </div>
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

function Kpi({
  etiqueta,
  valor,
  sub,
  tono = 'neutro',
}: {
  etiqueta: string
  valor: string
  sub: string
  tono?: TonoKpi
}) {
  return (
    <Card>
      <CardHeader>
        <Etiqueta>{etiqueta}</Etiqueta>
        <Cifra className={`truncate ${CLASE_TONO_KPI[tono]}`}>{valor}</Cifra>
        <CardDescription>{sub}</CardDescription>
      </CardHeader>
    </Card>
  )
}

// Pestañas con el patrón ARIA (tablist/tab/tabpanel): una sola pestaña en el orden de Tab y
// flechas, Inicio y Fin para moverse. El panel asociado es `${idBase}-panel`.
function Pestanas({
  idBase,
  etiqueta,
  opciones,
  activa,
  onCambiar,
  variante = 'secundaria',
}: {
  idBase: string
  etiqueta: string
  opciones: Array<{ id: string; etiqueta: string }>
  activa: string
  onCambiar: (id: string) => void
  variante?: 'principal' | 'secundaria'
}) {
  const principal = variante === 'principal'

  function moverA(indice: number) {
    const destino = opciones[(indice + opciones.length) % opciones.length]
    onCambiar(destino.id)
    document.getElementById(`${idBase}-tab-${destino.id}`)?.focus()
  }

  function alPulsarTecla(evento: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const acciones: Record<string, number> = {
      ArrowRight: indice + 1,
      ArrowLeft: indice - 1,
      Home: 0,
      End: opciones.length - 1,
    }
    if (!(evento.key in acciones)) return
    evento.preventDefault()
    moverA(acciones[evento.key])
  }

  return (
    <div className={principal ? 'flex gap-2' : 'flex flex-wrap gap-2'} role="tablist" aria-label={etiqueta}>
      {opciones.map((o, indice) => {
        const seleccionada = activa === o.id
        return (
          <Button
            key={o.id}
            id={`${idBase}-tab-${o.id}`}
            role="tab"
            aria-selected={seleccionada}
            aria-controls={`${idBase}-panel`}
            tabIndex={seleccionada ? 0 : -1}
            size={principal ? 'default' : 'sm'}
            variant={principal ? (seleccionada ? 'default' : 'outline') : seleccionada ? 'secondary' : 'ghost'}
            onClick={() => onCambiar(o.id)}
            onKeyDown={(evento) => alPulsarTecla(evento, indice)}
          >
            {o.etiqueta}
          </Button>
        )
      })}
    </div>
  )
}

function SeccionTabla({ titulo, sub, children }: { titulo: string; sub?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        {sub && <CardDescription>{sub}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Tabla({ columnas, children }: { columnas: string[]; children: ReactNode }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {columnas.map((c) => (
            <TableHead key={c}>{c}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  )
}

function Vacio({ texto }: { texto: string }) {
  return <p className="text-sm text-muted-foreground">{texto}</p>
}

function Punto({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="mr-1.5 inline-block size-2.5 rounded-full"
      style={{ background: color }}
    />
  )
}

function PanelTopGastos({ datos }: { datos: DatosHistoricos }) {
  const rows = topGastos(datos)
  return (
    <SeccionTabla titulo="Top gastos (12m)">
      {rows.length === 0 ? (
        <Vacio texto="Sin gastos en la ventana." />
      ) : (
        <Tabla columnas={['#', 'Nombre', 'Categoría', 'Mes', 'Monto']}>
          {rows.map((g, i) => (
            <TableRow key={`${g.nombre}-${g.label}-${i}`}>
              <TableCell>{i + 1}</TableCell>
              <TableCell>
                {g.nombre || '—'}
                {g.cuotas ? <span className="text-muted-foreground"> · {g.cuotas}</span> : null}
              </TableCell>
              <TableCell>{g.categoria}</TableCell>
              <TableCell>{g.label}</TableCell>
              <TableCell className="font-mono">{formatearMoneda(g.monto)}</TableCell>
            </TableRow>
          ))}
        </Tabla>
      )}
    </SeccionTabla>
  )
}

function PanelRecurrentes({ datos }: { datos: DatosHistoricos }) {
  const rows = recurrentes(datos)
  return (
    <SeccionTabla titulo="Gastos recurrentes">
      {rows.length === 0 ? (
        <Vacio texto="Aún no hay gastos que se repitan en 3+ meses." />
      ) : (
        <Tabla columnas={['Nombre', 'Meses', 'Promedio', 'Tendencia', 'Total']}>
          {rows.map((r) => (
            <TableRow key={r.nombre}>
              <TableCell>
                {r.nombre}
                {r.conCuotas ? <span className="text-muted-foreground"> · cuotas</span> : null}
              </TableCell>
              <TableCell>{r.meses} meses</TableCell>
              <TableCell className="font-mono">{formatearMoneda(r.promedio)}</TableCell>
              <TableCell>
                {r.tendenciaPct === null ? (
                  '—'
                ) : (
                  <DeltaGasto pct={r.tendenciaPct} esNuevo={false} />
                )}
              </TableCell>
              <TableCell className="font-mono">{formatearMoneda(r.total)}</TableCell>
            </TableRow>
          ))}
        </Tabla>
      )}
    </SeccionTabla>
  )
}

function PanelHormiga({ datos }: { datos: DatosHistoricos }) {
  const rows = hormiga(datos)
  return (
    <SeccionTabla titulo="Gastos hormiga">
      {rows.length === 0 ? (
        <Vacio texto="Sin gastos hormiga detectados." />
      ) : (
        <Tabla columnas={['Nombre', 'Frecuencia', 'Promedio', 'Total']}>
          {rows.map((r) => (
            <TableRow key={r.nombre}>
              <TableCell>{r.nombre}</TableCell>
              <TableCell>{r.count} veces</TableCell>
              <TableCell className="font-mono">{formatearMonedaCorta(r.promedio)}</TableCell>
              <TableCell className="font-mono">{formatearMoneda(r.total)}</TableCell>
            </TableRow>
          ))}
        </Tabla>
      )}
    </SeccionTabla>
  )
}

function PanelInusuales({ datos }: { datos: DatosHistoricos }) {
  const rows = inusuales(datos)
  return (
    <SeccionTabla titulo="Gastos inusuales del mes">
      {datos.periodos.length < 3 ? (
        <Vacio texto="Se necesitan al menos 3 meses de historia para detectar gastos inusuales." />
      ) : rows.length === 0 ? (
        <Vacio texto="Sin gastos fuera de lo normal este mes." />
      ) : (
        <Tabla columnas={['Nombre', 'Categoría', 'Monto', 'Mediana categoría', 'Desvío']}>
          {rows.map((u, i) => (
            <TableRow key={`${u.nombre}-${i}`}>
              <TableCell>
                {u.nombre || '—'}
                {u.esNuevo ? <span className="text-muted-foreground"> · Nuevo</span> : null}
              </TableCell>
              <TableCell>{u.categoria}</TableCell>
              <TableCell className="font-mono">{formatearMoneda(u.monto)}</TableCell>
              <TableCell className="font-mono">{formatearMoneda(u.medianaCategoria)}</TableCell>
              <TableCell>
                <span className="text-destructive">▲ {formatearPorcentaje(u.desvioPct, 0)} sobre mediana</span>
              </TableCell>
            </TableRow>
          ))}
        </Tabla>
      )}
    </SeccionTabla>
  )
}
