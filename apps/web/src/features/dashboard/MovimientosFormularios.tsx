import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { useAviso } from '@/components/ui/use-aviso'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'
import { montoPorCuota, parsearCuotas } from '@/lib/finanzas/cuotas'
import { mensajeConfigNoRegistrada } from '@/lib/finanzas/fijos'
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
  ErrorGuardado,
  type ContextoMovimientos,
  type MesIncompleto,
} from '@/lib/finanzas/movimientos-servicio'
import { nombreMes } from '@/lib/finanzas/periodo'
import type { GastoMes, IngresoMes } from '@/lib/finanzas/resumen'
import type { Categoria, Tarjeta } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

import { useConfirmarCrearMes } from './useConfirmarCrearMes.tsx'

// Formularios de gasto e ingreso del dashboard (siempre dentro de un
// <DialogFormulario>, que pone el título): mismos campos, vista previa del período
// asignado y del monto por cuota, y la confirmación de crear el mes si el movimiento cae
// en uno que no existe (crear o editar, con o sin tarjeta). Cancelar pregunta
// «¿Descartar los cambios?» si hubo cambios.

function fechaHoy(): string {
  const hoy = new Date()
  const m = String(hoy.getMonth() + 1).padStart(2, '0')
  const d = String(hoy.getDate()).padStart(2, '0')
  return `${hoy.getFullYear()}-${m}-${d}`
}

async function esperarRefresco(onFallo: (() => Promise<void>) | undefined): Promise<void> {
  try {
    await onFallo?.()
  } catch {
    /* el error original ya está a la vista */
  }
}

interface PropsGasto {
  ctx: ContextoMovimientos
  inicial: GastoMes | null
  categorias: Categoria[]
  tarjetas: Tarjeta[]
  onGuardado: (mensaje: string) => Promise<void>
  /**
   * Avisos que el usuario debe leer (otra compra con el mismo nombre, fijos repetidos,
   * mes creado a medias). Se llama también si el guardado falla tras crear el mes.
   */
  onAvisosMes: (avisos: string[], mesIncompleto: MesIncompleto | null) => void
  /** Se espera antes de permitir un reintento tras un fallo (p. ej. refrescar la lista de períodos). */
  onFallo?: () => Promise<void>
}

export function GastoForm({ ctx, inicial, categorias, tarjetas, onGuardado, onAvisosMes, onFallo }: PropsGasto) {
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
  const [nota, setNota] = useState<string | null>(null)
  const confirmarCrearMes = useConfirmarCrearMes(ctx.periodos)
  const aviso = useAviso()
  const { cancelar, alCambiar } = useModalFormulario(guardando)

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

  // No es un error: el formulario sigue abierto y no se guardó nada.
  function avisarCancelado() {
    setNota('No se creó el mes, así que no se guardó nada. Puedes cambiar la fecha o la tarjeta.')
    setGuardando(false)
  }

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
    setNota(null)
    try {
      const db = requerirSupabase()
      if (inicial) {
        const r = await actualizarGasto(db, ctx, inicial.id, preparado.datos, confirmarCrearMes)
        if (r.estado === 'cancelado') {
          avisarCancelado()
          return
        }
        onAvisosMes(r.avisos, r.mesIncompleto)
        await onGuardado('Gasto actualizado')
      } else {
        const resultado = await crearGasto(db, ctx, preparado.datos, confirmarCrearMes)
        if (resultado.estado === 'cancelado') {
          avisarCancelado()
          return
        }
        onAvisosMes(resultado.avisos, resultado.mesIncompleto)
        // El gasto sí se guardó, pero sin su configuración las cuotas siguientes no se
        // generarán solas: es una deuda que no puede quedar en un aviso que desaparece.
        if (resultado.avisoConfig) {
          aviso.error(mensajeConfigNoRegistrada(preparado.datos.nombre, resultado.avisoConfig), { persistente: true })
        }
        await onGuardado('Gasto creado')
      }
    } catch (err) {
      // Si el mes se creó antes del fallo, sus avisos (fijos repetidos, mes a medias)
      // no deben perderse con el error.
      if (err instanceof ErrorGuardado) onAvisosMes(err.avisos, err.mesIncompleto)
      setError(err instanceof Error ? err.message : String(err))
      // Puede que el período se haya creado antes del fallo: se refresca la lista
      // antes de permitir el reintento para no intentar crearlo otra vez.
      await esperarRefresco(onFallo)
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="grid gap-3 sm:grid-cols-2">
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
        <Input placeholder="Ej.: 1/6" value={cuotas} onChange={(e) => setCuotas(e.target.value)} />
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
      {nota !== null && (
        <p role="status" className="text-sm text-muted-foreground sm:col-span-2">
          {nota}
        </p>
      )}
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

interface PropsIngreso {
  ctx: ContextoMovimientos
  inicial: IngresoMes | null
  categorias: Categoria[]
  onGuardado: (mensaje: string) => Promise<void>
  onAvisosMes: (avisos: string[], mesIncompleto: MesIncompleto | null) => void
  onFallo?: () => Promise<void>
}

export function IngresoForm({ ctx, inicial, categorias, onGuardado, onAvisosMes, onFallo }: PropsIngreso) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_ingreso ?? categorias[0]?.nombre ?? '')
  const [fijoVariable, setFijoVariable] = useState(inicial?.ingreso_fijo_variable ?? 'Variable')
  const [fecha, setFecha] = useState(inicial?.fecha_ingreso ?? fechaHoy())
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [nota, setNota] = useState<string | null>(null)
  const confirmarCrearMes = useConfirmarCrearMes(ctx.periodos)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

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
    setNota(null)
    try {
      const db = requerirSupabase()
      const r = inicial
        ? await actualizarIngreso(db, ctx, inicial.id, datos, confirmarCrearMes)
        : await crearIngreso(db, ctx, datos, confirmarCrearMes)
      if (r.estado === 'cancelado') {
        // No es un error: el formulario sigue abierto y no se guardó nada.
        setNota('No se creó el mes, así que no se guardó nada. Puedes cambiar la fecha.')
        setGuardando(false)
        return
      }
      onAvisosMes(r.avisos, r.mesIncompleto)
      await onGuardado(inicial ? 'Ingreso actualizado' : 'Ingreso creado')
    } catch (err) {
      if (err instanceof ErrorGuardado) onAvisosMes(err.avisos, err.mesIncompleto)
      setError(err instanceof Error ? err.message : String(err))
      await esperarRefresco(onFallo)
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="grid gap-3 sm:grid-cols-2">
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
      {nota !== null && (
        <p role="status" className="text-sm text-muted-foreground sm:col-span-2">
          {nota}
        </p>
      )}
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
