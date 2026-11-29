import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  nombreMostrado,
  validarCambioContrasena,
  validarNombreUsuario,
} from '@/lib/finanzas/categorias'
import { cargarDatosCategorias, type DatosCategorias } from '@/lib/finanzas/categorias-servicio'
import { aplicarTema, leerModoOscuro } from '@/lib/tema'
import { requerirSupabase } from '@/lib/supabase'
import { actualizarNombre, cambiarContrasena } from '@/features/auth/cuenta-servicio'

import { CategoriasSeccion } from './CategoriasSeccion.tsx'

// Pantalla Ajustes: perfil (nombre y contrasena con re-autenticacion),
// preferencia de tema, categorias de gasto/ingreso y zona peligrosa
// deshabilitada, como la pagina actual.
export function AjustesPage({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const email = sesion.user.email ?? ''
  const [datos, setDatos] = useState<DatosCategorias | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [oscuro, setOscuro] = useState<boolean>(() => leerModoOscuro())

  const metadata = sesion.user.user_metadata as { nombre?: unknown }
  const [nombreActual, setNombreActual] = useState<string>(() =>
    nombreMostrado(typeof metadata.nombre === 'string' ? metadata.nombre : null, email),
  )
  const [editandoNombre, setEditandoNombre] = useState(false)
  const [cambiandoClave, setCambiandoClave] = useState(false)

  const recargar = useCallback(async () => {
    setDatos(await cargarDatosCategorias(requerirSupabase(), userId))
  }, [userId])

  useEffect(() => {
    let activa = true
    void (async () => {
      try {
        const d = await cargarDatosCategorias(requerirSupabase(), userId)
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

  function alAlternarTema(valor: boolean) {
    setOscuro(valor)
    aplicarTema(valor)
  }

  async function alCambiosCategorias(mensaje: string, esError = false) {
    if (esError) {
      setError(mensaje)
      setAviso(null)
    } else {
      setAviso(mensaje)
      setError(null)
    }
    await recargar()
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Ajustes</h1>
        <p className="mt-1 text-muted-foreground">
          Configurá tu cuenta, preferencias y las categorías que usás en gastos e ingresos.
        </p>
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
          <CardTitle className="text-base">Perfil</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold"
            >
              {(nombreActual || '·').trim().charAt(0).toUpperCase() || '·'}
            </span>
            <div>
              <p className="font-medium">{nombreActual || '—'}</p>
              <p className="text-sm text-muted-foreground">{email || '—'}</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setEditandoNombre((v) => !v)}>
              Editar nombre
            </Button>
            <Button variant="outline" onClick={() => setCambiandoClave((v) => !v)}>
              Cambiar contraseña
            </Button>
          </div>
          {editandoNombre && (
            <NombreForm
              nombreActual={nombreActual}
              onCancelar={() => setEditandoNombre(false)}
              onGuardado={(nuevo) => {
                setNombreActual(nuevo)
                setEditandoNombre(false)
                setAviso('Nombre actualizado')
                setError(null)
              }}
            />
          )}
          {cambiandoClave && (
            <ContrasenaForm
              email={email}
              onCancelar={() => setCambiandoClave(false)}
              onGuardado={() => {
                setCambiandoClave(false)
                setAviso('Contrasena actualizada')
                setError(null)
              }}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Preferencias</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Modo oscuro</p>
              <p className="text-sm text-muted-foreground">Recomendado para esta paleta.</p>
            </div>
            <Switch activo={oscuro} etiqueta="Modo oscuro" onCambiar={alAlternarTema} />
          </div>
        </CardContent>
      </Card>

      {cargando || !datos ? (
        <p className="text-muted-foreground">Cargando categorías…</p>
      ) : (
        <>
          <CategoriasSeccion
            userId={userId}
            tipo="gasto"
            titulo="Categorías de gasto"
            subtitulo="Editar el nombre o el color las propaga a todos los gastos que las usan."
            categorias={datos.gasto}
            usos={datos.usosGasto}
            onCambios={alCambiosCategorias}
          />
          <CategoriasSeccion
            userId={userId}
            tipo="ingreso"
            titulo="Categorías de ingreso"
            subtitulo="Lo mismo: cualquier renombrado o eliminación se aplica a los ingresos asociados."
            categorias={datos.ingreso}
            usos={datos.usosIngreso}
            onCambios={alCambiosCategorias}
          />
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Zona peligrosa</CardTitle>
          <CardDescription>Estas acciones no se pueden deshacer.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">Eliminar mi cuenta</p>
              <p className="text-sm text-muted-foreground">
                Borra todos tus datos. No se puede deshacer.
              </p>
            </div>
            <Button variant="destructive" disabled title="Próximamente">
              Eliminar cuenta
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function NombreForm({
  nombreActual,
  onCancelar,
  onGuardado,
}: {
  nombreActual: string
  onCancelar: () => void
  onGuardado: (nombre: string) => void
}) {
  const [nombre, setNombre] = useState(nombreActual)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const invalido = validarNombreUsuario(nombre)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const usuario = await actualizarNombre(requerirSupabase(), nombre.trim())
      const guardado = (usuario.user_metadata as { nombre?: unknown }).nombre
      onGuardado(typeof guardado === 'string' ? guardado : nombre.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Nombre</span>
        <Input
          required
          maxLength={60}
          autoComplete="name"
          placeholder="Tu nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
      </label>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Guardando...' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}

function ContrasenaForm({
  email,
  onCancelar,
  onGuardado,
}: {
  email: string
  onCancelar: () => void
  onGuardado: () => void
}) {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const invalido = validarCambioContrasena(actual, nueva, repetir)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await cambiarContrasena(requerirSupabase(), email, actual, nueva)
      onGuardado()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={(e) => void alEnviar(e)} autoComplete="off" className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Contraseña actual</span>
        <Input
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Nueva contraseña</span>
        <Input
          type="password"
          required
          autoComplete="new-password"
          minLength={6}
          placeholder="Mínimo 6 caracteres"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Repetir nueva contraseña</span>
        <Input
          type="password"
          required
          autoComplete="new-password"
          minLength={6}
          placeholder="Escribila de nuevo"
          value={repetir}
          onChange={(e) => setRepetir(e.target.value)}
        />
      </label>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Cambiando...' : 'Cambiar'}
        </Button>
      </div>
    </form>
  )
}
