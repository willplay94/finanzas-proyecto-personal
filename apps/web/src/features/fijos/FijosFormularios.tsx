import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { validarGastoFijo, validarIngresoFijo } from '@/lib/finanzas/fijos'
import { guardarGastoFijo, guardarIngresoFijo } from '@/lib/finanzas/fijos-servicio'
import type {
  Categoria,
  GastoFijoConfig,
  IngresoFijoConfig,
  Tarjeta,
} from '@/lib/finanzas/tipos'
import { requerirSupabase } from '@/lib/supabase'

// Formularios de alta/edicion de la pantalla de fijos: mismos campos y
// validaciones que los modales del legacy. Se montan dentro de <DialogFormulario>
// (la página pone el título): Cancelar pregunta «¿Descartar los cambios?» si hubo cambios.

interface PropsGasto {
  userId: string
  inicial: GastoFijoConfig | null
  categorias: Categoria[]
  tarjetas: Tarjeta[]
  onGuardado: (mensaje: string) => Promise<void>
}

export function GastoFijoForm({ userId, inicial, categorias, tarjetas, onGuardado }: PropsGasto) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_gasto ?? categorias[0]?.nombre ?? '')
  const [tarjeta, setTarjeta] = useState(inicial?.gastos_con_tarjeta ?? '')
  const [cuotas, setCuotas] = useState(inicial?.cuotas ?? '')
  const [prioridad, setPrioridad] = useState(inicial?.prioridad ?? 'Media')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const datos = {
      nombre: nombre.trim(),
      monto: Number(monto),
      tipo_de_gasto: categoria,
      gastos_con_tarjeta: tarjeta || null,
      cuotas: cuotas.trim() || null,
      prioridad,
    }
    const invalido = validarGastoFijo(datos)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await guardarGastoFijo(requerirSupabase(), userId, inicial?.id ?? null, datos)
      await onGuardado(inicial ? 'Gasto fijo actualizado' : 'Gasto fijo creado')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Nombre *">
        <Input required value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      <Campo etiqueta="Monto *">
        <Input
          type="number"
          min={0}
          required
          placeholder="0"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
        />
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
        <Input
          placeholder="Ej.: 1/6"
          value={cuotas}
          onChange={(e) => setCuotas(e.target.value)}
        />
      </Campo>
      <Campo etiqueta="Prioridad">
        <NativeSelect value={prioridad} onChange={(e) => setPrioridad(e.target.value)}>
          <option value="Alta">Alta</option>
          <option value="Media">Media</option>
          <option value="Baja">Baja</option>
        </NativeSelect>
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

interface PropsIngreso {
  userId: string
  inicial: IngresoFijoConfig | null
  categorias: Categoria[]
  onGuardado: (mensaje: string) => Promise<void>
}

export function IngresoFijoForm({ userId, inicial, categorias, onGuardado }: PropsIngreso) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_ingreso ?? categorias[0]?.nombre ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const datos = { nombre: nombre.trim(), monto: Number(monto), tipo_de_ingreso: categoria }
    const invalido = validarIngresoFijo(datos)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await guardarIngresoFijo(requerirSupabase(), userId, inicial?.id ?? null, datos)
      await onGuardado(inicial ? 'Ingreso fijo actualizado' : 'Ingreso fijo creado')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Nombre *">
        <Input required value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      <Campo etiqueta="Monto *">
        <Input
          type="number"
          min={0}
          required
          placeholder="0"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
        />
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
