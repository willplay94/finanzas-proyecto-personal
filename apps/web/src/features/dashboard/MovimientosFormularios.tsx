import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { montoPorCuota, parsearCuotas } from '@/lib/finanzas/cuotas'
import {
  periodoParaGasto,
  prepararGastoParaGuardar,
  validarIngresoParaGuardar,
  type GastoDatos,
  type IngresoDatos,
} from '@/lib/finanzas/movimientos'
import {
  actualizarGasto,
  actualizarIngreso,
  crearGasto,
  crearIngreso,
  type ContextoMovimientos,
} from '@/lib/finanzas/movimientos-servicio'
import { nombreMes } from '@/lib/finanzas/periodo'
import type { GastoMes, IngresoMes } from '@/lib/finanzas/resumen'
import type { Categoria, Tarjeta } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

// Formularios de gasto e ingreso del dashboard: mismos campos,
// vista previa del periodo asignado y del monto por cuota, y la
// confirmacion de crear el mes si un gasto con tarjeta cae en uno nuevo.

function fechaHoy(): string {
  const hoy = new Date()
  const m = String(hoy.getMonth() + 1).padStart(2, '0')
  const d = String(hoy.getDate()).padStart(2, '0')
  return `${hoy.getFullYear()}-${m}-${d}`
}

interface PropsGasto {
  ctx: ContextoMovimientos
  inicial: GastoMes | null
  categorias: Categoria[]
  tarjetas: Tarjeta[]
  onCancelar: () => void
  onGuardado: (mensaje: string) => Promise<void>
  /** Dentro de un Dialog: sin Card ni cabecera (el título lo pone el diálogo). */
  enDialogo?: boolean
}

export function GastoForm({
  ctx,
  inicial,
  categorias,
  tarjetas,
  onCancelar,
  onGuardado,
  enDialogo = false,
}: PropsGasto) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_gasto ?? categorias[0]?.nombre ?? '')
  const [fijoVariable, setFijoVariable] = useState(inicial?.gasto_fijo_variable ?? 'Variable')
  const [tarjeta, setTarjeta] = useState(inicial?.gastos_con_tarjeta ?? '')
  const [cuotas, setCuotas] = useState(inicial?.cuotas ?? '')
  const [prioridad, setPrioridad] = useState(inicial?.prioridad ?? 'Media')
  const [fecha, setFecha] = useState(inicial?.fecha_gasto ?? fechaHoy())
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const datosBase: GastoDatos = {
    nombre,
    monto: Number(monto),
    tipo_de_gasto: categoria,
    gasto_fijo_variable: fijoVariable,
    gastos_con_tarjeta: tarjeta,
    cuotas,
    prioridad,
    fecha_gasto: fecha,
  }
  const asignado = fecha ? periodoParaGasto(datosBase, tarjetas) : null
  const cuota = parsearCuotas(cuotas)
  const mostrarPreviewCuota = !inicial && cuota !== null && Number(monto) > 0

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const preparado = prepararGastoParaGuardar(datosBase, inicial === null)
    if ('error' in preparado) {
      setError(preparado.error)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const db = requerirSupabase()
      if (inicial) {
        await actualizarGasto(db, ctx, inicial.id, preparado.datos)
        await onGuardado('Gasto actualizado')
      } else {
        const resultado = await crearGasto(db, ctx, preparado.datos, (anio, mes) =>
          window.confirm(
            `Este gasto con tarjeta se asigna a ${nombreMes(mes)} ${anio}, que aun no existe. ¿Deseas crear el nuevo mes?`,
          ),
        )
        if (resultado.estado === 'cancelado') {
          setError('Gasto cancelado')
          setGuardando(false)
          return
        }
        await onGuardado(
          resultado.avisoConfig
            ? 'Gasto creado (no se pudo registrar en los fijos para las cuotas)'
            : 'Gasto creado',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  const formulario = (
    <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Nombre *">
        <Input required value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      <Campo etiqueta="Monto *">
        <Input type="number" required value={monto} onChange={(e) => setMonto(e.target.value)} />
      </Campo>
      <Campo etiqueta="Categoría">
        <NativeSelect value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          {categorias.map((c) => (
            <option key={c.id} value={c.nombre}>
              {c.nombre}
            </option>
          ))}
        </NativeSelect>
      </Campo>
      <Campo etiqueta="Tipo">
        <NativeSelect value={fijoVariable} onChange={(e) => setFijoVariable(e.target.value)}>
          <option value="Variable">Variable</option>
          <option value="Fijo">Fijo</option>
        </NativeSelect>
      </Campo>
      <Campo etiqueta="Tarjeta">
        <NativeSelect value={tarjeta} onChange={(e) => setTarjeta(e.target.value)}>
          <option value="">Sin tarjeta</option>
          {tarjetas.map((t) => (
            <option key={t.id} value={t.nombre}>
              {t.nombre}
            </option>
          ))}
        </NativeSelect>
      </Campo>
      <Campo etiqueta="Cuotas">
        <Input placeholder="Ej: 1/6" value={cuotas} onChange={(e) => setCuotas(e.target.value)} />
      </Campo>
      <Campo etiqueta="Prioridad">
        <NativeSelect value={prioridad} onChange={(e) => setPrioridad(e.target.value)}>
          <option value="Alta">Alta</option>
          <option value="Media">Media</option>
          <option value="Baja">Baja</option>
        </NativeSelect>
      </Campo>
      <Campo etiqueta="Fecha *">
        <Input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Campo>
      <div className="text-sm text-muted-foreground sm:col-span-2">
        {asignado && (
          <p>
            Se asigna a: {nombreMes(asignado.mes_periodo)} {asignado.anio_periodo}
          </p>
        )}
        {mostrarPreviewCuota && cuota && (
          <p>
            Monto por cuota: {formatearMoneda(montoPorCuota(Number(monto), cuota))} · se
            guardará este valor (cada una de las {cuota.total} cuotas).
          </p>
        )}
      </div>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )

  if (enDialogo) return formulario

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{inicial ? 'Editar Gasto' : 'Nuevo Gasto'}</CardTitle>
      </CardHeader>
      <CardContent>{formulario}</CardContent>
    </Card>
  )
}

interface PropsIngreso {
  ctx: ContextoMovimientos
  inicial: IngresoMes | null
  categorias: Categoria[]
  onCancelar: () => void
  onGuardado: (mensaje: string) => Promise<void>
  /** Dentro de un Dialog: sin Card ni cabecera (el título lo pone el diálogo). */
  enDialogo?: boolean
}

export function IngresoForm({
  ctx,
  inicial,
  categorias,
  onCancelar,
  onGuardado,
  enDialogo = false,
}: PropsIngreso) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_ingreso ?? categorias[0]?.nombre ?? '')
  const [fijoVariable, setFijoVariable] = useState(inicial?.ingreso_fijo_variable ?? 'Variable')
  const [fecha, setFecha] = useState(inicial?.fecha_ingreso ?? fechaHoy())
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const datos: IngresoDatos = {
      nombre: nombre.trim(),
      monto: Number(monto),
      tipo_de_ingreso: categoria,
      ingreso_fijo_variable: fijoVariable,
      fecha_ingreso: fecha,
    }
    const invalido = validarIngresoParaGuardar(datos)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const db = requerirSupabase()
      if (inicial) {
        await actualizarIngreso(db, ctx, inicial.id, datos)
        await onGuardado('Ingreso actualizado')
      } else {
        await crearIngreso(db, ctx, datos)
        await onGuardado('Ingreso creado')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  const formulario = (
    <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Nombre *">
        <Input required value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      <Campo etiqueta="Monto *">
        <Input type="number" required value={monto} onChange={(e) => setMonto(e.target.value)} />
      </Campo>
      <Campo etiqueta="Categoría">
        <NativeSelect value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          {categorias.map((c) => (
            <option key={c.id} value={c.nombre}>
              {c.nombre}
            </option>
          ))}
        </NativeSelect>
      </Campo>
      <Campo etiqueta="Tipo">
        <NativeSelect value={fijoVariable} onChange={(e) => setFijoVariable(e.target.value)}>
          <option value="Variable">Variable</option>
          <option value="Fijo">Fijo</option>
        </NativeSelect>
      </Campo>
      <Campo etiqueta="Fecha *">
        <Input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Campo>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )

  if (enDialogo) return formulario

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{inicial ? 'Editar Ingreso' : 'Nuevo Ingreso'}</CardTitle>
      </CardHeader>
      <CardContent>{formulario}</CardContent>
    </Card>
  )
}

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{etiqueta}</span>
      {children}
    </label>
  )
}
