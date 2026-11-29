import { Suspense, lazy, useEffect, useState } from 'react'

import { AppShell, type PantallaId } from '@/components/layout/AppShell'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LoginForm } from '@/features/auth/LoginForm'
import { decidirVista } from '@/features/auth/vista'
import { useSesion } from '@/features/auth/useSesion'
import { Dashboard } from '@/features/dashboard/Dashboard'
import { esAdministrador } from '@/lib/finanzas/movimientos'
import { aplicarTemaGuardado } from '@/lib/tema'
import { supabaseConfigurado } from '@/lib/supabase'

// Las pantallas que no son la inicial se cargan bajo demanda para que
// el primer paquete solo traiga login y dashboard.
const FijosPage = lazy(() =>
  import('@/features/fijos/FijosPage').then((m) => ({ default: m.FijosPage })),
)
const TarjetasPage = lazy(() =>
  import('@/features/tarjetas/TarjetasPage').then((m) => ({ default: m.TarjetasPage })),
)
const AnualesPage = lazy(() =>
  import('@/features/anuales/AnualesPage').then((m) => ({ default: m.AnualesPage })),
)
const DeudaPage = lazy(() =>
  import('@/features/deuda/DeudaPage').then((m) => ({ default: m.DeudaPage })),
)
const AjustesPage = lazy(() =>
  import('@/features/ajustes/AjustesPage').then((m) => ({ default: m.AjustesPage })),
)
const AnalyticsPage = lazy(() =>
  import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
)
const UsuariosPage = lazy(() =>
  import('@/features/usuarios/UsuariosPage').then((m) => ({ default: m.UsuariosPage })),
)

export default function App() {
  const { sesion, cargando } = useSesion()
  const [pantalla, setPantalla] = useState<PantallaId>('dashboard')

  useEffect(() => {
    aplicarTemaGuardado()
  }, [])

  const vista = decidirVista({
    supabaseConfigurado,
    cargando,
    conSesion: sesion !== null,
  })

  // Estados públicos: fuera de AppShell, sin header, aside ni navegación.
  if (vista === 'sin-configurar') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <CardTitle>Supabase sin configurar</CardTitle>
            <CardDescription>
              Copia apps/web/.env.example a .env.local y completa la URL y la anon key (las
              mismas públicas de js/config.js). La service_role nunca va en el frontend.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Sin esas variables la app nueva no puede iniciar sesión ni leer tus datos; la app
              actual sigue funcionando igual.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (vista === 'cargando') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <p className="text-muted-foreground">Comprobando tu sesión…</p>
      </div>
    )
  }

  // Vista 'login' (y guarda de tipo: 'app' implica sesión no nula).
  if (vista !== 'app' || sesion === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
        <LoginForm />
      </div>
    )
  }

  return (
    <AppShell activa={pantalla} onNavegar={setPantalla} esAdmin={esAdministrador(sesion?.user.email)}>
      <Suspense fallback={<p className="text-muted-foreground">Cargando pantalla…</p>}>
        {pantalla === 'usuarios' ? (
          <UsuariosPage sesion={sesion} />
        ) : pantalla === 'analytics' ? (
          <AnalyticsPage sesion={sesion} />
        ) : pantalla === 'ajustes' ? (
          <AjustesPage sesion={sesion} />
        ) : pantalla === 'deuda' ? (
          <DeudaPage sesion={sesion} />
        ) : pantalla === 'anuales' ? (
          <AnualesPage sesion={sesion} />
        ) : pantalla === 'tarjetas' ? (
          <TarjetasPage sesion={sesion} />
        ) : pantalla === 'fijos' ? (
          <FijosPage sesion={sesion} />
        ) : (
          <Dashboard sesion={sesion} />
        )}
      </Suspense>
    </AppShell>
  )
}
