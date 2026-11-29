import { useState, type FormEvent, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
// validaciones que los modales del legacy, mostrados en linea.

function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{etiqueta}</span>
      {children}
    </label>
  )
}

interface PropsGasto {
  userId: string
  inicial: GastoFijoConfig | null
  categorias: Categoria[]
  tarjetas: Tarjeta[]
  onCancelar: () => void
  onGuardado: (mensaje: string) => Promise<void>
}

export function GastoFijoForm({ userId, inicial, categorias, tarjetas, onCancelar, onGuardado }: PropsGasto) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_gasto ?? categorias[0]?.nombre ?? '')
  const [tarjeta, setTarjeta] = useState(inicial?.gastos_con_tarjeta ?? '')
  const [cuotas, setCuotas] = useState(inicial?.cuotas ?? '')
  const [prioridad, setPrioridad] = useState(inicial?.prioridad ?? 'Media')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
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
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{inicial ? 'Editar Gasto Fijo' : 'Nuevo Gasto Fijo'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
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
          <Campo etiqueta="Categoria">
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
              placeholder="Ej: 1/6"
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

interface PropsIngreso {
  userId: string
  inicial: IngresoFijoConfig | null
  categorias: Categoria[]
  onCancelar: () => void
  onGuardado: (mensaje: string) => Promise<void>
}

export function IngresoFijoForm({ userId, inicial, categorias, onCancelar, onGuardado }: PropsIngreso) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : '')
  const [categoria, setCategoria] = useState(inicial?.tipo_de_ingreso ?? categorias[0]?.nombre ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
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
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{inicial ? 'Editar Ingreso Fijo' : 'Nuevo Ingreso Fijo'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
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
          <Campo etiqueta="Categoria">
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
