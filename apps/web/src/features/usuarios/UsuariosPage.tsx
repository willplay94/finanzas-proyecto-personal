import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatearFechaHoraCorta } from '@/lib/fechas'
import {
  esAdministrador,
  esElPropioAdmin,
  validarEditarUsuario,
  validarNuevoUsuario,
  validarPasswordAdmin,
} from '@/lib/finanzas/movimientos'
import {
  SesionExpiradaError,
  alternarEstadoUsuario,
  cambiarPasswordUsuario,
  crearUsuario,
  editarUsuario,
  listarUsuarios,
  type UsuarioAdmin,
} from '@/lib/finanzas/usuarios-servicio'
import { requerirSupabase } from '@/lib/supabase'

// Pantalla Usuarios (solo admin): todo pasa por usuarios-admin y el
// servidor revalida el rol. El admin no puede desactivarse a si mismo.
export function UsuariosPage({ sesion }: { sesion: Session }) {
  const emailSesion = sesion.user.email ?? ''
  const admin = esAdministrador(emailSesion)
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([])
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(admin)
  const [formNuevo, setFormNuevo] = useState(false)
  const [editando, setEditando] = useState<UsuarioAdmin | null>(null)
  const [claveDe, setClaveDe] = useState<UsuarioAdmin | null>(null)

  const manejarError = useCallback((err: unknown) => {
    if (err instanceof SesionExpiradaError) {
      setError('Tu sesión expiró. Cerrando sesión…')
      void requerirSupabase().auth.signOut()
      return
    }
    setError(err instanceof Error ? err.message : String(err))
  }, [])

  const recargar = useCallback(async () => {
    setUsuarios(await listarUsuarios(requerirSupabase()))
  }, [])

  useEffect(() => {
    if (!admin) return
    let activa = true
    void (async () => {
      try {
        const lista = await listarUsuarios(requerirSupabase())
        if (activa) setUsuarios(lista)
      } catch (err) {
        if (activa) manejarError(err)
      } finally {
        if (activa) setCargando(false)
      }
    })()
    return () => {
      activa = false
    }
  }, [admin, manejarError])

  async function alAlternar(u: UsuarioAdmin) {
    const esActivo = u.estado === 'Activo'
    const msg = esActivo
      ? `¿Seguro que quieres desactivar a ${u.email}? No podrá iniciar sesión hasta que lo reactives.`
      : `¿Seguro que quieres reactivar a ${u.email}?`
    if (!window.confirm(msg)) return
    setError(null)
    setAviso(null)
    try {
      await alternarEstadoUsuario(requerirSupabase(), u.id, !esActivo)
      setAviso(esActivo ? 'Usuario desactivado' : 'Usuario reactivado')
      await recargar()
    } catch (err) {
      manejarError(err)
    }
  }

  if (!admin) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <h1 className="text-2xl font-semibold">Usuarios</h1>
        <p role="alert" className="text-destructive">
          No tienes permisos para ver esta sección.
        </p>
      </div>
    )
  }

  if (cargando) return <p className="text-muted-foreground">Cargando usuarios…</p>

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Usuarios</h1>
          <p className="mt-1 text-muted-foreground">
            Cuentas con acceso a la aplicación. Solo visible para el administrador.
          </p>
        </div>
        <Button onClick={() => setFormNuevo((v) => !v)}>+ Nuevo usuario</Button>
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

      {formNuevo && (
        <NuevoUsuarioForm
          onCancelar={() => setFormNuevo(false)}
          onCreado={async () => {
            setFormNuevo(false)
            setAviso('Usuario creado')
            setError(null)
            await recargar()
          }}
          onErrorSesion={manejarError}
        />
      )}
      {editando !== null && (
        <EditarUsuarioForm
          key={editando.id}
          usuario={editando}
          onCancelar={() => setEditando(null)}
          onGuardado={async () => {
            setEditando(null)
            setAviso('Usuario actualizado')
            setError(null)
            await recargar()
          }}
          onErrorSesion={manejarError}
        />
      )}
      {claveDe !== null && (
        <PasswordUsuarioForm
          key={claveDe.id}
          usuario={claveDe}
          onCancelar={() => setClaveDe(null)}
          onGuardado={() => {
            setClaveDe(null)
            setAviso('Contraseña actualizada')
            setError(null)
          }}
          onErrorSesion={manejarError}
        />
      )}

      <Card>
        <CardContent className="pt-5">
          {usuarios.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay usuarios registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Creado</TableHead>
                  <TableHead>Último acceso</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usuarios.map((u) => {
                  const propio = esElPropioAdmin(u, sesion.user.id)
                  const activo = u.estado === 'Activo'
                  return (
                    <TableRow key={u.id}>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>{u.nombre || '—'}</TableCell>
                      <TableCell>{formatearFechaHoraCorta(u.created_at)}</TableCell>
                      <TableCell>
                        {u.last_sign_in_at ? formatearFechaHoraCorta(u.last_sign_in_at) : 'Nunca'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={activo ? 'secondary' : 'outline'}>{u.estado}</Badge>
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-wrap gap-1">
                          <Button variant="outline" size="sm" onClick={() => setEditando(u)}>
                            Editar
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setClaveDe(u)}>
                            Cambiar contraseña
                          </Button>
                          {propio ? (
                            <Button variant="destructive" size="sm" disabled title="No podés desactivar tu propia cuenta">
                              Desactivar
                            </Button>
                          ) : activo ? (
                            <Button variant="destructive" size="sm" onClick={() => void alAlternar(u)}>
                              Desactivar
                            </Button>
                          ) : (
                            <Button size="sm" onClick={() => void alAlternar(u)}>
                              Reactivar
                            </Button>
                          )}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function CampoForm({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{etiqueta}</span>
      {children}
    </label>
  )
}

function NuevoUsuarioForm({
  onCancelar,
  onCreado,
  onErrorSesion,
}: {
  onCancelar: () => void
  onCreado: () => Promise<void>
  onErrorSesion: (err: unknown) => void
}) {
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const invalido = validarNuevoUsuario(email, nombre, password, repetir)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await crearUsuario(requerirSupabase(), email.trim(), nombre.trim(), password)
      await onCreado()
    } catch (err) {
      if (err instanceof SesionExpiradaError) onErrorSesion(err)
      else setError(err instanceof Error ? err.message : 'No se pudo crear el usuario')
      setGuardando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Nuevo usuario</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
          <CampoForm etiqueta="Email *">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </CampoForm>
          <CampoForm etiqueta="Nombre *">
            <Input required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </CampoForm>
          <CampoForm etiqueta="Contraseña *">
            <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </CampoForm>
          <CampoForm etiqueta="Repetir contraseña *">
            <Input type="password" required autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
          </CampoForm>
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
              {guardando ? 'Creando...' : 'Crear'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function EditarUsuarioForm({
  usuario,
  onCancelar,
  onGuardado,
  onErrorSesion,
}: {
  usuario: UsuarioAdmin
  onCancelar: () => void
  onGuardado: () => Promise<void>
  onErrorSesion: (err: unknown) => void
}) {
  const [nombre, setNombre] = useState(usuario.nombre ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const invalido = validarEditarUsuario(nombre)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await editarUsuario(requerirSupabase(), usuario.id, nombre.trim())
      await onGuardado()
    } catch (err) {
      if (err instanceof SesionExpiradaError) onErrorSesion(err)
      else setError(err instanceof Error ? err.message : 'No se pudo actualizar el usuario')
      setGuardando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Editar usuario</CardTitle>
        <CardDescription>{usuario.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="flex flex-col gap-3">
          <CampoForm etiqueta="Nombre *">
            <Input required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </CampoForm>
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
      </CardContent>
    </Card>
  )
}

function PasswordUsuarioForm({
  usuario,
  onCancelar,
  onGuardado,
  onErrorSesion,
}: {
  usuario: UsuarioAdmin
  onCancelar: () => void
  onGuardado: () => void
  onErrorSesion: (err: unknown) => void
}) {
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const invalido = validarPasswordAdmin(password, repetir)
    if (invalido) {
      setError(invalido)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await cambiarPasswordUsuario(requerirSupabase(), usuario.id, password)
      onGuardado()
    } catch (err) {
      if (err instanceof SesionExpiradaError) onErrorSesion(err)
      else setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña')
      setGuardando(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Cambiar contraseña</CardTitle>
        <CardDescription>{usuario.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="grid gap-3 sm:grid-cols-2">
          <CampoForm etiqueta="Nueva contraseña *">
            <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </CampoForm>
          <CampoForm etiqueta="Repetir *">
            <Input type="password" required autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
          </CampoForm>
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
              {guardando ? 'Actualizando...' : 'Actualizar'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
