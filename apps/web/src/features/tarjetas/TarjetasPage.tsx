import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Campo, CampoFiltro } from '@/components/ui/campo'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { tipografia } from '@/components/ui/tipografia'
import { useAviso } from '@/components/ui/use-aviso'
import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'
import { TituloGrupo, TituloPagina } from '@/components/ui/titulos'
import { cargarTarjetas } from '@/lib/finanzas/fijos-servicio'
import { categoriasUnicasOrdenadas, totalMontos } from '@/lib/finanzas/fijos'
import { nombreMes } from '@/lib/finanzas/periodo'
import { cargarPeriodos } from '@/lib/finanzas/periodos-servicio'
import type { GastoMes } from '@/lib/finanzas/resumen'
import { obtenerGastosMes } from '@/lib/finanzas/resumen-servicio'
import {
  FILTROS_TARJETA_VACIOS,
  agruparFijosVariables,
  filtrarGastosTarjeta,
  totalesPorTarjeta,
  validarTarjeta,
  type FiltrosGastosTarjeta,
} from '@/lib/finanzas/tarjetas'
import { eliminarTarjeta, guardarTarjeta } from '@/lib/finanzas/tarjetas-servicio'
import type { Periodo, Tarjeta } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

// Pantalla Tarjetas: tarjetas activas con su gastado del periodo,
// CRUD con renombre en cascada y gastos con tarjeta del mes con
// los filtros actuales, agrupados en Fijos/Variables sin filtro de tipo.
export function TarjetasPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>([])
  const [periodos, setPeriodos] = useState<Periodo[]>([])
  const [elegido, setElegido] = useState('')
  const [gastosMes, setGastosMes] = useState<GastoMes[]>([])
  const [filtros, setFiltros] = useState<FiltrosGastosTarjeta>(FILTROS_TARJETA_VACIOS)
  const [form, setForm] = useState<Tarjeta | 'nueva' | null>(null)
  const aviso = useAviso()
  const confirmar = useConfirmacion()
  const idFiltros = useId()
  // Fallo de la carga inicial (estado de contenido, no aviso flotante).
  const [errorInicial, setErrorInicial] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  // Mes en carga o fallido: no se muestran gastos de otro período.
  const [cargandoMes, setCargandoMes] = useState(false)
  const [errorMes, setErrorMes] = useState<string | null>(null)

  const [anioSel, mesSel] = elegido.split('-').map(Number)

  // Petición vigente: una respuesta tardía de otro mes se descarta. No lanza:
  // si falla, vacía los gastos y deja el motivo en `errorMes`.
  const peticionMes = useRef(0)

  const cargarGastos = useCallback(
    async (anio: number, mes: number, silencioso = false) => {
      const peticion = ++peticionMes.current
      if (!silencioso) setCargandoMes(true)
      setErrorMes(null)
      try {
        const filas = await obtenerGastosMes(requerirSupabase(), userId, anio, mes)
        if (peticion !== peticionMes.current) return
        setGastosMes(filas)
      } catch (err) {
        if (peticion !== peticionMes.current) return
        setGastosMes([])
        setErrorMes(err instanceof Error ? err.message : String(err))
      }
      setCargandoMes(false)
    },
    [userId],
  )

  const recargarTarjetas = useCallback(async () => {
    setTarjetas(await cargarTarjetas(requerirSupabase(), userId))
  }, [userId])

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const db = requerirSupabase()
        const [listaTarjetas, listaPeriodos] = await Promise.all([
          cargarTarjetas(db, userId),
          cargarPeriodos(db, userId),
        ])
        if (!activa) return
        setTarjetas(listaTarjetas)
        setPeriodos(listaPeriodos)
        const primero = listaPeriodos[0]
        if (primero) {
          setElegido(`${primero.anio}-${primero.mes}`)
          await cargarGastos(primero.anio, primero.mes)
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
  }, [userId, cargarGastos])

  async function alCambiarPeriodo(valor: string) {
    setElegido(valor)
    const [a, m] = valor.split('-').map(Number)
    if (!a || !m) return
    // Se vacía antes de pedir: nunca se ven gastos del mes anterior.
    setGastosMes([])
    await cargarGastos(a, m)
  }

  async function alEliminar(t: Tarjeta) {
    const ok = await confirmar({
      titulo: `¿Eliminar la tarjeta «${t.nombre}»?`,
      descripcion: 'Los gastos asociados no se eliminarán.',
      textoConfirmar: 'Eliminar',
      destructivo: true,
    })
    if (!ok) return
    aviso.limpiar()
    try {
      await eliminarTarjeta(requerirSupabase(), t.id)
      aviso.exito('Tarjeta eliminada')
      await recargarTarjetas()
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : String(err))
    }
  }

  if (cargando) return <p className="text-muted-foreground">Cargando tus tarjetas…</p>
  if (errorInicial !== null) {
    return (
      <p role="alert" className="text-sm text-destructive">
        No se pudieron cargar tus tarjetas: {errorInicial}
      </p>
    )
  }

  const sinDatos = cargandoMes || errorMes !== null
  const gastosTarjeta = gastosMes.filter((g) => !!g.gastos_con_tarjeta)
  const totales = totalesPorTarjeta(gastosTarjeta)
  const filtrados = filtrarGastosTarjeta(gastosTarjeta, filtros)
  const grupos = agruparFijosVariables(filtrados)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <TituloPagina>Tus tarjetas</TituloPagina>
          <p className="mt-1 text-muted-foreground">
            Gestiona los gastos con tarjeta y revisa el progreso del mes en curso.
          </p>
        </div>
        {periodos.length > 0 && (
          <NativeSelect
            aria-label="Período"
            value={elegido}
            onChange={(e) => void alCambiarPeriodo(e.target.value)}
          >
            {periodos.map((p) => (
              <option key={`${p.anio}-${p.mes}`} value={`${p.anio}-${p.mes}`}>
                {nombreMes(p.mes)} {p.anio}
              </option>
            ))}
          </NativeSelect>
        )}
      </header>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Mis tarjetas</CardTitle>
            <Button onClick={() => setForm('nueva')}>+ Nueva tarjeta</Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <DialogFormulario
            abierto={form !== null}
            titulo={form === 'nueva' ? 'Nueva tarjeta' : 'Editar tarjeta'}
            onCerrar={() => setForm(null)}
          >
            {form !== null && (
              <TarjetaForm
                key={form === 'nueva' ? 'nueva' : form.id}
                userId={userId}
                inicial={form === 'nueva' ? null : form}
                tarjetas={tarjetas}
                onGuardado={async (msg, avisoError) => {
                  setForm(null)
                  if (avisoError) aviso.error(msg)
                  else aviso.exito(msg)
                  await recargarTarjetas()
                  if (anioSel && mesSel) await cargarGastos(anioSel, mesSel, true)
                }}
              />
            )}
          </DialogFormulario>
          {tarjetas.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay tarjetas registradas</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {tarjetas.map((t) => {
                const total = totales.get(t.nombre)
                return (
                  <Card key={t.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <CardTitle nivel={3}>{t.nombre}</CardTitle>
                          <CardDescription>
                            {sinDatos
                              ? errorMes !== null
                                ? 'No disponible'
                                : 'Cargando…'
                              : !total || total.cantidad === 0
                              ? 'Sin gastos este mes'
                              : `${total.cantidad} ${total.cantidad === 1 ? 'gasto' : 'gastos'} este mes`}
                          </CardDescription>
                        </div>
                        <Badge variant="outline">Corte {t.dia_corte}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Gastado este mes</span>
                        <span className="font-mono">{sinDatos ? '—' : formatearMoneda(total?.total ?? 0)}</span>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setForm(t)}>
                          Editar
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void alEliminar(t)}>
                          Eliminar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card aria-busy={cargandoMes}>
        <CardHeader>
          <CardTitle>Gastos con tarjeta del mes</CardTitle>
        </CardHeader>
        {sinDatos ? (
          <CardContent className="flex min-h-[20rem] flex-col items-center justify-center gap-3 text-center">
            {errorMes !== null ? (
              <>
                <p role="alert" className="text-sm text-destructive">
                  No se pudieron cargar los gastos de {nombreMes(mesSel ?? 1)} {anioSel}: {errorMes}
                </p>
                <Button
                  variant="outline"
                  onClick={() => anioSel && mesSel && void cargarGastos(anioSel, mesSel)}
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
        ) : (
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <CampoFiltro id={`${idFiltros}-texto`} etiqueta="Buscar">
              <Input
                id={`${idFiltros}-texto`}
                type="search"
                placeholder="Nombre del gasto"
                value={filtros.texto}
                onChange={(e) => setFiltros({ ...filtros, texto: e.target.value })}
              />
            </CampoFiltro>
            <CampoFiltro id={`${idFiltros}-categoria`} etiqueta="Categoría">
              <NativeSelect
                id={`${idFiltros}-categoria`}
                value={filtros.categoria}
                onChange={(e) => setFiltros({ ...filtros, categoria: e.target.value })}
              >
                <option value="">Todas las categorías</option>
                {categoriasUnicasOrdenadas(gastosTarjeta.map((g) => g.tipo_de_gasto)).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </CampoFiltro>
            <CampoFiltro id={`${idFiltros}-tipo`} etiqueta="Tipo">
              <NativeSelect
                id={`${idFiltros}-tipo`}
                value={filtros.tipo}
                onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })}
              >
                <option value="">Fijo y variable</option>
                <option value="Fijo">Fijo</option>
                <option value="Variable">Variable</option>
              </NativeSelect>
            </CampoFiltro>
            <CampoFiltro id={`${idFiltros}-tarjeta`} etiqueta="Tarjeta">
              <NativeSelect
                id={`${idFiltros}-tarjeta`}
                value={filtros.nombre}
                onChange={(e) => setFiltros({ ...filtros, nombre: e.target.value })}
              >
                <option value="">Todas las tarjetas</option>
                {categoriasUnicasOrdenadas(gastosTarjeta.map((g) => g.gastos_con_tarjeta)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </NativeSelect>
            </CampoFiltro>
            <CampoFiltro id={`${idFiltros}-pagado`} etiqueta="Estado de pago">
              <NativeSelect
                id={`${idFiltros}-pagado`}
                value={filtros.pagado}
                onChange={(e) => setFiltros({ ...filtros, pagado: e.target.value })}
              >
                <option value="">Todos</option>
                <option value="pagado">Pagado</option>
                <option value="no_pagado">No pagado</option>
              </NativeSelect>
            </CampoFiltro>
          </div>

          {filtrados.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay gastos con tarjeta para este período
            </p>
          ) : filtros.tipo ? (
            <TablaGastosTarjeta gastos={filtrados} />
          ) : (
            <>
              {grupos.fijos.length > 0 && (
                <>
                  <TituloGrupo>Fijos</TituloGrupo>
                  <TablaGastosTarjeta gastos={grupos.fijos} />
                </>
              )}
              {grupos.variables.length > 0 && (
                <>
                  <TituloGrupo>Variables</TituloGrupo>
                  <TablaGastosTarjeta gastos={grupos.variables} />
                </>
              )}
            </>
          )}
          <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-3">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className={tipografia.cifraTotal}>{formatearMoneda(totalMontos(filtrados))}</span>
          </p>
        </CardContent>
        )}
      </Card>
    </div>
  )
}

function TablaGastosTarjeta({ gastos }: { gastos: GastoMes[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nombre</TableHead>
          <TableHead>Monto</TableHead>
          <TableHead>Categoría</TableHead>
          <TableHead>Tarjeta</TableHead>
          <TableHead>Cuotas</TableHead>
          <TableHead>Estado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {gastos.map((g) => (
          <TableRow key={g.id}>
            <TableCell>{g.nombre}</TableCell>
            <TableCell className="font-mono">{formatearMoneda(g.monto)}</TableCell>
            <TableCell>
              <Badge>{g.tipo_de_gasto || '—'}</Badge>
            </TableCell>
            <TableCell>
              <Badge variant="outline">{g.gastos_con_tarjeta}</Badge>
            </TableCell>
            <TableCell>{g.cuotas ?? '—'}</TableCell>
            <TableCell>{g.recaudado_pagado ? 'Pagado' : 'Pendiente'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

interface PropsForm {
  userId: string
  inicial: Tarjeta | null
  tarjetas: Tarjeta[]
  onGuardado: (mensaje: string, esAvisoDeError: boolean) => Promise<void>
}

function TarjetaForm({ userId, inicial, tarjetas, onGuardado }: PropsForm) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [diaCorte, setDiaCorte] = useState(String(inicial?.dia_corte ?? 15))
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const dia = Number(diaCorte)
    const invalido = validarTarjeta(nombre.trim(), dia, tarjetas, inicial?.id ?? null)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const resultado = await guardarTarjeta(
        requerirSupabase(),
        userId,
        inicial?.id ?? null,
        nombre.trim(),
        dia,
        inicial?.nombre ?? null,
      )
      await onGuardado(resultado.mensaje, resultado.cascadaIncompleta)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Nombre *">
        <Input
          required
          placeholder="Ej.: Visa, Mastercard…"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
      </Campo>
      <Campo etiqueta="Día de corte *">
        <Input
          type="number"
          min={1}
          max={31}
          required
          value={diaCorte}
          onChange={(e) => setDiaCorte(e.target.value)}
        />
      </Campo>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" disabled={guardando} onClick={cancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}
