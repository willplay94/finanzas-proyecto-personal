import { useState, type FormEvent } from 'react'
import { Pencil, Trash2 } from 'lucide-react'

import { useAviso } from '@/components/ui/use-aviso'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirmacion'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  esCategoriaSistema,
  etiquetaUso,
  validarCategoria,
  type TipoCategoria,
} from '@/lib/finanzas/categorias'
import {
  cambiarActivaCategoria,
  eliminarCategoria,
  guardarCategoria,
} from '@/lib/finanzas/categorias-servicio'
import type { Categoria } from '@/lib/finanzas/tipos'
import { cn } from '@/lib/utils'
import { requerirSupabase } from '@/lib/supabase'

// Seccion de categorias de un tipo (gasto o ingreso): lista con uso,
// activa/inactiva, crear/editar con renombre en cascada y eliminar
// reasignando primero. Las categorias de sistema vienen bloqueadas.

interface Props {
  userId: string
  tipo: TipoCategoria
  titulo: string
  subtitulo: string
  categorias: Categoria[]
  usos: Map<string, number>
  onCambios: (mensaje: string, esError?: boolean) => Promise<void>
}

export function CategoriasSeccion({ userId, tipo, titulo, subtitulo, categorias, usos, onCambios }: Props) {
  const [form, setForm] = useState<Categoria | 'nueva' | null>(null)
  const [pendiente, setPendiente] = useState<Categoria | null>(null)
  const aviso = useAviso()
  const [cargandoId, setCargandoId] = useState<string | null>(null)

  async function alAlternar(c: Categoria, activa: boolean) {
    setCargandoId(c.id)
    try {
      await cambiarActivaCategoria(requerirSupabase(), tipo, c.id, activa)
      await onCambios(activa ? 'Categoría activada' : 'Categoría desactivada')
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : String(err))
    } finally {
      setCargandoId(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{titulo}</CardTitle>
            <CardDescription>{subtitulo}</CardDescription>
          </div>
          <Button size="sm" onClick={() => setForm('nueva')}>
            + Nueva categoría
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <DialogFormulario
          abierto={form !== null}
          titulo={`${form !== null && form !== 'nueva' ? 'Editar' : 'Nueva'} categoría de ${tipo}`}
          onCerrar={() => setForm(null)}
          className="w-[min(28rem,calc(100vw-2rem))]"
        >
          {form !== null && (
            <CategoriaForm
              key={form === 'nueva' ? 'nueva' : form.id}
              userId={userId}
              tipo={tipo}
              inicial={form === 'nueva' ? null : form}
              categorias={categorias}
              onGuardado={async (msg, esError) => {
                setForm(null)
                await onCambios(msg, esError)
              }}
            />
          )}
        </DialogFormulario>

        <EliminarCategoria
          userId={userId}
          tipo={tipo}
          categoria={pendiente}
          conteo={pendiente ? (usos.get(pendiente.nombre) ?? 0) : 0}
          otras={categorias.filter((c) => c.id !== pendiente?.id)}
          onCancelar={() => setPendiente(null)}
          onEliminado={async (nombre) => {
            setPendiente(null)
            await onCambios(`Categoría «${nombre}» eliminada`)
          }}
        />

        {categorias.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay categorías registradas. Crea la primera con el botón «+ Nueva categoría».
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {categorias.map((c) => {
              const sistema = esCategoriaSistema(c.nombre, tipo)
              return (
                <li
                  key={c.id}
                  className={cn(
                    'flex items-center gap-3 py-2.5',
                    !c.activa && 'opacity-55',
                  )}
                >
                  <span
                    aria-hidden
                    className="size-3 shrink-0 rounded-full border border-border"
                    style={{ background: sistema ? 'var(--warning)' : c.color || '#3B82F6' }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.nombre || '—'}</p>
                    <p className="text-xs text-muted-foreground">
                      {sistema ? 'Categoría usada por el sistema' : c.color || '—'}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {etiquetaUso(usos.get(c.nombre) ?? 0, tipo)}
                  </span>
                  {sistema ? (
                    <Badge variant="outline">Sistema</Badge>
                  ) : (
                    <>
                      <Switch
                        activo={c.activa}
                        deshabilitado={cargandoId === c.id}
                        etiqueta={`${c.activa ? 'Desactivar' : 'Activar'} ${c.nombre}`}
                        onCambiar={(valor) => void alAlternar(c, valor)}
                      />
                      <span className="flex gap-1">
                        <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${c.nombre}`} onClick={() => setForm(c)}>
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Eliminar"
                          aria-label={`Eliminar ${c.nombre}`}
                          onClick={() => setPendiente(c)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </span>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

interface PropsForm {
  userId: string
  tipo: TipoCategoria
  inicial: Categoria | null
  categorias: Categoria[]
  onGuardado: (mensaje: string, esError: boolean) => Promise<void>
}

function CategoriaForm({ userId, tipo, inicial, categorias, onGuardado }: PropsForm) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [color, setColor] = useState(inicial?.color ?? '#3B82F6')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const invalido = validarCategoria(nombre, categorias, inicial?.id ?? null)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const resultado = await guardarCategoria(
        requerirSupabase(),
        userId,
        tipo,
        inicial?.id ?? null,
        nombre.trim(),
        color,
        inicial?.nombre ?? null,
      )
      await onGuardado(resultado.mensaje, resultado.cascadaIncompleta)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Nombre *</span>
        <Input
          required
          placeholder="Ej.: Mascotas, Educación…"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        {inicial !== null && (
          <span className="text-xs text-muted-foreground">
            Renombrar también actualiza los registros que usan esta categoría.
          </span>
        )}
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Color</span>
        <Input type="color" className="h-10 w-20 p-1" value={color} onChange={(e) => setColor(e.target.value)} />
      </label>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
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

interface PropsEliminar {
  userId: string
  tipo: TipoCategoria
  /** null = cerrado. */
  categoria: Categoria | null
  conteo: number
  otras: Categoria[]
  onCancelar: () => void
  onEliminado: (nombre: string) => Promise<void>
}

function EliminarCategoria({ userId, tipo, categoria, conteo, otras, onCancelar, onEliminado }: PropsEliminar) {
  const [destino, setDestino] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const sustantivo = tipo === 'gasto' ? 'gasto' : 'ingreso'

  async function confirmar() {
    if (categoria === null) return
    setEliminando(true)
    setError(null)
    try {
      await eliminarCategoria(
        requerirSupabase(),
        userId,
        tipo,
        categoria.id,
        categoria.nombre,
        destino || null,
        conteo,
      )
      setEliminando(false)
      setDestino('')
      await onEliminado(categoria.nombre)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setEliminando(false)
    }
  }

  function cancelar() {
    setDestino('')
    setError(null)
    onCancelar()
  }

  return (
    <ConfirmDialog
      abierto={categoria !== null}
      titulo={`¿Eliminar la categoría «${categoria?.nombre ?? ''}»?`}
      descripcion={
        conteo === 0
          ? 'Ningún registro la usa. Esta acción no se puede deshacer.'
          : `Hay ${conteo} ${conteo === 1 ? sustantivo : sustantivo + 's'} que usan esta categoría. Elige qué hacer con esos registros.`
      }
      textoConfirmar="Eliminar"
      textoEnCurso="Eliminando…"
      destructivo
      enCurso={eliminando}
      error={error}
      onConfirmar={() => void confirmar()}
      onCancelar={cancelar}
    >
      {conteo > 0 && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Reasignar a</span>
          <NativeSelect value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="">Sin categoría (vacío)</option>
            {otras.map((c) => (
              <option key={c.id} value={c.nombre}>
                {c.nombre}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}
    </ConfirmDialog>
  )
}
