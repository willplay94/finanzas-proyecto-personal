import type { SupabaseClient, User } from '@supabase/supabase-js'

import { traducirErrorAuth } from './errores.ts'

// Operaciones de "Mi cuenta" con la misma logica de js/mi-cuenta.js:
// nombre en user_metadata y cambio de contrasena con re-autenticacion
// previa, conservando la sesion activa tras el cambio.

export async function actualizarNombre(db: SupabaseClient, nombre: string): Promise<User> {
  const { data, error } = await db.auth.updateUser({ data: { nombre } })
  if (error) throw new Error(traducirErrorAuth(error))
  return data.user
}

export async function cambiarContrasena(
  db: SupabaseClient,
  email: string,
  actual: string,
  nueva: string,
): Promise<void> {
  const { error: signInError } = await db.auth.signInWithPassword({
    email,
    password: actual,
  })
  if (signInError) throw new Error('La contrasena actual es incorrecta.')

  const { error: updateError } = await db.auth.updateUser({ password: nueva })
  if (updateError) throw new Error(traducirErrorAuth(updateError))
}
