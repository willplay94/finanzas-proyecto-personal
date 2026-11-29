import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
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
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)

  const [anioSel, mesSel] = elegido.split('-').map(Number)

  const cargarGastos = useCallback(
    async (anio: number, mes: number) => {
      setGastosMes(await obtenerGastosMes(requerirSupabase(), userId, anio, mes))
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
        if (activa) setError(err instanceof Error ? err.message : String(err))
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
    setError(null)
    try {
      await cargarGastos(a, m)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function alEliminar(t: Tarjeta) {
    if (!window.confirm('Eliminar esta tarjeta? Los gastos asociados no se eliminaran.')) return
    setError(null)
    setAviso(null)
    try {
      await eliminarTarjeta(requerirSupabase(), t.id)
      setAviso('Tarjeta eliminada')
      await recargarTarjetas()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  if (cargando) return <p className="text-muted-foreground">Cargando tus tarjetas…</p>

  const gastosTarjeta = gastosMes.filter((g) => !!g.gastos_con_tarjeta)
  const totales = totalesPorTarjeta(gastosTarjeta)
  const filtrados = filtrarGastosTarjeta(gastosTarjeta, filtros)
  const grupos = agruparFijosVariables(filtrados)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Tus tarjetas</h1>
          <p className="mt-1 text-muted-foreground">
            Gestioná los gastos con tarjeta y revisá el progreso del mes en curso.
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

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Mis Tarjetas</CardTitle>
            <Button onClick={() => setForm('nueva')}>+ Nueva Tarjeta</Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {form !== null && (
            <TarjetaForm
              key={form === 'nueva' ? 'nueva' : form.id}
              userId={userId}
              inicial={form === 'nueva' ? null : form}
              tarjetas={tarjetas}
              onCancelar={() => setForm(null)}
              onGuardado={async (msg, avisoError) => {
                setForm(null)
                if (avisoError) {
                  setError(msg)
                  setAviso(null)
                } else {
                  setAviso(msg)
                  setError(null)
                }
                await recargarTarjetas()
                if (anioSel && mesSel) await cargarGastos(anioSel, mesSel)
              }}
            />
          )}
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
                          <CardTitle className="text-base">{t.nombre}</CardTitle>
                          <CardDescription>
                            {!total || total.cantidad === 0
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
                        <span className="font-mono">{formatearMoneda(total?.total ?? 0)}</span>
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Gastos con Tarjeta del Mes</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <NativeSelect
              aria-label="Categoría"
              value={filtros.categoria}
              onChange={(e) => setFiltros({ ...filtros, categoria: e.target.value })}
            >
              <option value="">Todas las categorias</option>
              {categoriasUnicasOrdenadas(gastosTarjeta.map((g) => g.tipo_de_gasto)).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Tipo"
              value={filtros.tipo}
              onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })}
            >
              <option value="">Fijo y Variable</option>
              <option value="Fijo">Fijo</option>
              <option value="Variable">Variable</option>
            </NativeSelect>
            <NativeSelect
              aria-label="Tarjeta"
              value={filtros.nombre}
              onChange={(e) => setFiltros({ ...filtros, nombre: e.target.value })}
            >
              <option value="">Todas las tarjetas</option>
              {categoriasUnicasOrdenadas(gastosTarjeta.map((g) => g.gastos_con_tarjeta)).map(
                (n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ),
              )}
            </NativeSelect>
            <NativeSelect
              aria-label="Estado de pago"
              value={filtros.pagado}
              onChange={(e) => setFiltros({ ...filtros, pagado: e.target.value })}
            >
              <option value="">Todos</option>
              <option value="pagado">Pagado</option>
              <option value="no_pagado">No Pagado</option>
            </NativeSelect>
            <Input
              className="w-48"
              placeholder="Buscar gasto..."
              value={filtros.texto}
              onChange={(e) => setFiltros({ ...filtros, texto: e.target.value })}
            />
          </div>

          {filtrados.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay gastos con tarjeta para este periodo
            </p>
          ) : filtros.tipo ? (
            <TablaGastosTarjeta gastos={filtrados} />
          ) : (
            <>
              {grupos.fijos.length > 0 && (
                <>
                  <h3 className="font-medium">Fijos</h3>
                  <TablaGastosTarjeta gastos={grupos.fijos} />
                </>
              )}
              {grupos.variables.length > 0 && (
                <>
                  <h3 className="font-medium">Variables</h3>
                  <TablaGastosTarjeta gastos={grupos.variables} />
                </>
              )}
            </>
          )}
          <p className="text-sm">
            <span className="text-muted-foreground">Total: </span>
            <span className="font-mono font-medium">{formatearMoneda(totalMontos(filtrados))}</span>
          </p>
        </CardContent>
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
          <TableHead>Categoria</TableHead>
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
  onCancelar: () => void
  onGuardado: (mensaje: string, esAvisoDeError: boolean) => Promise<void>
}

function TarjetaForm({ userId, inicial, tarjetas, onCancelar, onGuardado }: PropsForm) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [diaCorte, setDiaCorte] = useState(String(inicial?.dia_corte ?? 15))
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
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
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{inicial ? 'Editar Tarjeta' : 'Nueva Tarjeta'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Nombre *</span>
            <Input
              required
              placeholder="Ej: Visa, Mastercard..."
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Dia de Corte *</span>
            <Input
              type="number"
              min={1}
              max={31}
              required
              value={diaCorte}
              onChange={(e) => setDiaCorte(e.target.value)}
            />
          </label>
          {error !== null && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
            <Button type="button" variant="secondary" onClick={onCancelar}>
              Cancelar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
