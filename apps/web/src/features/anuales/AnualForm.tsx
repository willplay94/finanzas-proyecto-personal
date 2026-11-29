import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import {
  distribuirAutomaticamente,
  sumaPlan,
  validarGastoAnual,
} from '@/lib/finanzas/anuales'
import { guardarGastoAnual } from '@/lib/finanzas/anuales-servicio'
import { nombreMes } from '@/lib/finanzas/periodo'
import type { CuotaPlanAnual, GastoAnual } from '@/lib/finanzas/tipos'
import { formatearMoneda } from '@/lib/moneda'
import { requerirSupabase } from '@/lib/supabase'

// Formulario de gasto anual con editor de plan: mismas acciones que el
// modal actual (agregar/quitar cuota, distribuir automáticamente) y la
// misma validación de que la suma del plan coincida con el total.

interface Props {
  userId: string
  inicial: GastoAnual | null
  planInicial: CuotaPlanAnual[]
  tieneVinculados: boolean
  onCancelar: () => void
  onGuardado: () => Promise<void>
}

export function AnualForm({ userId, inicial, planInicial, tieneVinculados, onCancelar, onGuardado }: Props) {
  const hoy = new Date()
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [monto, setMonto] = useState(inicial ? String(inicial.monto_total) : '')
  const [fecha, setFecha] = useState(inicial?.fecha_vencimiento ?? '')
  const [notas, setNotas] = useState(inicial?.notas ?? '')
  const [plan, setPlan] = useState<CuotaPlanAnual[]>(planInicial)
  const [mesInicio, setMesInicio] = useState(hoy.getMonth() + 1)
  const [anioInicio, setAnioInicio] = useState(String(hoy.getFullYear()))
  const [numCuotas, setNumCuotas] = useState('3')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const total = Number(monto) || 0
  const suma = sumaPlan(plan)
  const diff = total - suma

  function actualizarCuota(i: number, cambios: Partial<CuotaPlanAnual>) {
    setPlan(plan.map((p, idx) => (idx === i ? { ...p, ...cambios } : p)))
  }

  function distribuir() {
    if (total <= 0) {
      setError('Ingresa primero el monto total')
      return
    }
    setError(null)
    setPlan(distribuirAutomaticamente(total, Number(numCuotas) || 1, mesInicio, Number(anioInicio) || hoy.getFullYear()))
  }

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const invalido = validarGastoAnual(nombre, total, plan)
    if (invalido) {
      setError(
        invalido === 'La suma del plan no coincide con el monto total'
          ? `La suma del plan (${formatearMoneda(suma)}) no coincide con el monto total`
          : invalido,
      )
      return
    }
    if (inicial && tieneVinculados) {
      const ok = window.confirm(
        'Editar el plan eliminará los gastos fijos generados y los regenerará. ¿Continuar?',
      )
      if (!ok) return
    }
    setGuardando(true)
    setError(null)
    try {
      await guardarGastoAnual(
        requerirSupabase(),
        userId,
        inicial?.id ?? null,
        {
          nombre: nombre.trim(),
          monto_total: total,
          fecha_vencimiento: fecha || null,
          notas: notas.trim() || null,
        },
        plan,
      )
      await onGuardado()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{inicial ? 'Editar gasto anual' : 'Nuevo gasto anual'}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Nombre *</span>
              <Input required value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Monto total *</span>
              <Input
                type="number"
                min={0}
                required
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Fecha de vencimiento</span>
              <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Notas</span>
              <Input value={notas} onChange={(e) => setNotas(e.target.value)} />
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Mes inicio</span>
              <NativeSelect
                value={mesInicio}
                onChange={(e) => setMesInicio(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                  <option key={m} value={m}>
                    {nombreMes(m)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Año inicio</span>
              <Input
                type="number"
                min={2020}
                max={2100}
                className="w-24"
                value={anioInicio}
                onChange={(e) => setAnioInicio(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">N.º de cuotas</span>
              <Input
                type="number"
                min={1}
                className="w-24"
                value={numCuotas}
                onChange={(e) => setNumCuotas(e.target.value)}
              />
            </label>
            <Button type="button" variant="secondary" onClick={distribuir}>
              Distribuir automáticamente
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setPlan([
                  ...plan,
                  { mes_periodo: hoy.getMonth() + 1, anio_periodo: hoy.getFullYear(), monto: 0 },
                ])
              }
            >
              Agregar cuota
            </Button>
          </div>

          {plan.length > 0 && (
            <div className="flex flex-col gap-2">
              {plan.map((p, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <NativeSelect
                    aria-label="Mes de la cuota"
                    value={p.mes_periodo}
                    onChange={(e) => actualizarCuota(i, { mes_periodo: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                      <option key={m} value={m}>
                        {nombreMes(m)}
                      </option>
                    ))}
                  </NativeSelect>
                  <Input
                    type="number"
                    min={2020}
                    max={2100}
                    aria-label="Año de la cuota"
                    className="w-24"
                    value={p.anio_periodo}
                    onChange={(e) => actualizarCuota(i, { anio_periodo: Number(e.target.value) })}
                  />
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    aria-label="Monto de la cuota"
                    className="w-36"
                    value={p.monto}
                    onChange={(e) => actualizarCuota(i, { monto: Number(e.target.value) || 0 })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Quitar"
                    onClick={() => setPlan(plan.filter((_, idx) => idx !== i))}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <p className="text-sm">
            <span className="text-muted-foreground">Suma del plan: </span>
            <span className="font-mono">{formatearMoneda(suma)}</span>
            {total > 0 &&
              (Math.abs(diff) < 1 ? (
                <span className="text-success"> · Coincide con el monto total</span>
              ) : diff > 0 ? (
                <span className="text-warning"> · Falta {formatearMoneda(diff)} por asignar</span>
              ) : (
                <span className="text-destructive"> · Excede por {formatearMoneda(-diff)}</span>
              ))}
          </p>

          {error !== null && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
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
