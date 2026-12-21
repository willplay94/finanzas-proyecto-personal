import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { TituloPagina } from '@/components/ui/titulos'
import { requerirSupabase } from '@/lib/supabase'

import { traducirErrorAuth } from './errores.ts'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      const { error: errAuth } = await requerirSupabase().auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (errAuth) setError(traducirErrorAuth(errAuth))
    } catch (err) {
      setError(traducirErrorAuth(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <TituloPagina>Finanzas Personales</TituloPagina>
        <CardDescription>Ingresa con tu cuenta.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void alEnviar(e)} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Email</span>
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Contraseña</span>
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error !== null && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Iniciar sesión'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
