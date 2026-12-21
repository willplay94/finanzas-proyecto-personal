import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { Aviso } from '@/components/ui/aviso'
import { useAviso } from '@/components/ui/use-aviso'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Card, CardContent } from '@/components/ui/card'
import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TituloPagina } from '@/components/ui/titulos'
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
import { cerrarSesion } from '@/features/auth/cuenta-servicio'
import { cn } from '@/lib/utils'

// Pantalla Usuarios (solo admin): todo pasa por usuarios-admin y el
// servidor revalida el rol. El admin no puede desactivarse a si mismo.
export function UsuariosPage({ sesion }: { sesion: Session }) {
  const emailSesion = sesion.user.email ?? ''
  const admin = esAdministrador(emailSesion)
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([])
  const aviso = useAviso()
  const confirmar = useConfirmacion()
  const [cargando, setCargando] = useState(admin)
  const [formNuevo, setFormNuevo] = useState(false)
  const [editando, setEditando] = useState<UsuarioAdmin | null>(null)
  const [claveDe, setClaveDe] = useState<UsuarioAdmin | null>(null)

  const manejarError = useCallback((err: unknown) => {
    if (err instanceof SesionExpiradaError) {
      aviso.error('Tu sesión expiró. Cerrando sesión…')
      void cerrarSesion(requerirSupabase()).catch(() => undefined)
      return
    }
    aviso.error(err instanceof Error ? err.message : String(err))
  }, [aviso])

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
    const ok = await confirmar(
      esActivo
        ? {
            titulo: `¿Desactivar a ${u.email}?`,
            descripcion: 'No podrá iniciar sesión hasta que lo reactives.',
            textoConfirmar: 'Desactivar',
            destructivo: true,
          }
        : {
            titulo: `¿Reactivar a ${u.email}?`,
            descripcion: 'Podrá volver a iniciar sesión.',
            textoConfirmar: 'Reactivar',
          },
    )
    if (!ok) return
    try {
      await alternarEstadoUsuario(requerirSupabase(), u.id, !esActivo)
      aviso.exito(esActivo ? 'Usuario desactivado' : 'Usuario reactivado')
      await recargar()
    } catch (err) {
      manejarError(err)
    }
  }

  if (!admin) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <TituloPagina>Usuarios</TituloPagina>
        <Aviso variante="error">No tienes permisos para ver esta sección.</Aviso>
      </div>
    )
  }

  if (cargando) return <p className="text-muted-foreground">Cargando usuarios…</p>

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <TituloPagina>Usuarios</TituloPagina>
          <p className="mt-1 text-muted-foreground">
            Cuentas con acceso a la aplicación. Solo visible para el administrador.
          </p>
        </div>
        <Button onClick={() => setFormNuevo(true)}>+ Nuevo usuario</Button>
      </header>

      <DialogFormulario
        abierto={formNuevo}
        titulo="Nuevo usuario"
        onCerrar={() => setFormNuevo(false)}
      >
        {formNuevo && (
          <NuevoUsuarioForm
            onCreado={async () => {
              setFormNuevo(false)
              aviso.exito('Usuario creado')
              await recargar()
            }}
            onErrorSesion={manejarError}
          />
        )}
      </DialogFormulario>
      <DialogFormulario
        abierto={editando !== null}
        titulo="Editar usuario"
        onCerrar={() => setEditando(null)}
        className="w-[min(28rem,calc(100vw-2rem))]"
      >
        {editando !== null && (
          <EditarUsuarioForm
            key={editando.id}
            usuario={editando}
            onGuardado={async () => {
              setEditando(null)
              aviso.exito('Usuario actualizado')
              await recargar()
            }}
            onErrorSesion={manejarError}
          />
        )}
      </DialogFormulario>
      <DialogFormulario
        abierto={claveDe !== null}
        titulo="Cambiar contraseña"
        onCerrar={() => setClaveDe(null)}
      >
        {claveDe !== null && (
          <PasswordUsuarioForm
            key={claveDe.id}
            usuario={claveDe}
            onGuardado={() => {
              setClaveDe(null)
              aviso.exito('Contraseña actualizada')
            }}
            onErrorSesion={manejarError}
          />
        )}
      </DialogFormulario>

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
                            <Button variant="destructive" size="sm" disabled title="No puedes desactivar tu propia cuenta">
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

function Botones({
  guardando,
  textoGuardando,
  texto,
  onCancelar,
  className,
}: {
  guardando: boolean
  textoGuardando: string
  texto: string
  onCancelar: () => void
  className?: string
}) {
  return (
    <div className={cn('flex justify-end gap-2', className)}>
      <Button type="button" variant="secondary" disabled={guardando} onClick={onCancelar}>
        Cancelar
      </Button>
      <Button type="submit" disabled={guardando}>
        {guardando ? textoGuardando : texto}
      </Button>
    </div>
  )
}

function NuevoUsuarioForm({
  onCreado,
  onErrorSesion,
}: {
  onCreado: () => Promise<void>
  onErrorSesion: (err: unknown) => void
}) {
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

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
    <form
      onSubmit={(e) => void alEnviar(e)}
      onChange={alCambiar}
      className="grid gap-3 sm:grid-cols-2"
    >
      <Campo etiqueta="Email *">
        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Campo>
      <Campo etiqueta="Nombre *">
        <Input required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      <Campo etiqueta="Contraseña *">
        <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Campo>
      <Campo etiqueta="Repetir contraseña *">
        <Input type="password" required autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
      </Campo>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <Botones
        guardando={guardando}
        textoGuardando="Creando…"
        texto="Crear"
        onCancelar={cancelar}
        className="sm:col-span-2"
      />
    </form>
  )
}

function EditarUsuarioForm({
  usuario,
  onGuardado,
  onErrorSesion,
}: {
  usuario: UsuarioAdmin
  onGuardado: () => Promise<void>
  onErrorSesion: (err: unknown) => void
}) {
  const [nombre, setNombre] = useState(usuario.nombre ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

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
    <form onSubmit={(e) => void alEnviar(e)} onChange={alCambiar} className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{usuario.email}</p>
      <Campo etiqueta="Nombre *">
        <Input required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Campo>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Botones
        guardando={guardando}
        textoGuardando="Guardando…"
        texto="Guardar"
        onCancelar={cancelar}
      />
    </form>
  )
}

function PasswordUsuarioForm({
  usuario,
  onGuardado,
  onErrorSesion,
}: {
  usuario: UsuarioAdmin
  onGuardado: () => void
  onErrorSesion: (err: unknown) => void
}) {
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const { cancelar, alCambiar } = useModalFormulario(guardando)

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
    <form
      onSubmit={(e) => void alEnviar(e)}
      onChange={alCambiar}
      className="grid gap-3 sm:grid-cols-2"
    >
      <p className="text-sm text-muted-foreground sm:col-span-2">{usuario.email}</p>
      <Campo etiqueta="Nueva contraseña *">
        <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Campo>
      <Campo etiqueta="Repetir contraseña *">
        <Input type="password" required autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
      </Campo>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <Botones
        guardando={guardando}
        textoGuardando="Actualizando…"
        texto="Actualizar"
        onCancelar={cancelar}
        className="sm:col-span-2"
      />
    </form>
  )
}
