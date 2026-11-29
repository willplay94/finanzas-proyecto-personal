import type { SupabaseClient } from '@supabase/supabase-js'

// Acciones de administracion sobre la Edge Function usuarios-admin,
// invocada por el SDK (la sesion la pone el cliente, sin cabeceras a
// mano). El rol admin lo revalida siempre el servidor.

export interface UsuarioAdmin {
  id: string
  email: string
  nombre: string | null
  created_at: string
  last_sign_in_at: string | null
  estado: 'Activo' | 'Desactivado' | string
}

export class SesionExpiradaError extends Error {
  constructor() {
    super('Tu sesión expiró')
    this.name = 'SesionExpiradaError'
  }
}

interface RespuestaEdge {
  ok?: boolean
  error?: string
  usuarios?: UsuarioAdmin[]
}

async function llamarUsuariosAdmin(
  db: SupabaseClient,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<RespuestaEdge> {
  const { data, error } = await db.functions.invoke<RespuestaEdge>('usuarios-admin', {
    body: { action, ...payload },
  })
  if (error) {
    const estadoHttp = (error as { context?: { status?: number } }).context?.status
    if (estadoHttp === 401) throw new SesionExpiradaError()
    throw new Error(error.message || 'Error del servidor')
  }
  if (!data || data.ok === false) {
    throw new Error(data?.error ?? 'Error del servidor')
  }
  return data
}

export async function listarUsuarios(db: SupabaseClient): Promise<UsuarioAdmin[]> {
  const data = await llamarUsuariosAdmin(db, 'listar')
  return Array.isArray(data.usuarios) ? data.usuarios : []
}

export async function crearUsuario(
  db: SupabaseClient,
  email: string,
  nombre: string,
  password: string,
): Promise<void> {
  await llamarUsuariosAdmin(db, 'crear', { email, nombre, password })
}

export async function editarUsuario(
  db: SupabaseClient,
  id: string,
  nombre: string,
): Promise<void> {
  await llamarUsuariosAdmin(db, 'editar', { id, nombre })
}

export async function cambiarPasswordUsuario(
  db: SupabaseClient,
  id: string,
  password: string,
): Promise<void> {
  await llamarUsuariosAdmin(db, 'cambiar_password', { id, password })
}

export async function alternarEstadoUsuario(
  db: SupabaseClient,
  id: string,
  activar: boolean,
): Promise<void> {
  await llamarUsuariosAdmin(db, 'toggle_estado', { id, activar })
}
