import { Suspense, lazy, useEffect, useRef, useSyncExternalStore } from 'react'

import { AppShell } from '@/components/layout/AppShell'
import {
  hashDePantalla,
  NOMBRE_APP,
  pantallaDeHash,
  tituloDePantalla,
  type PantallaId,
} from '@/components/layout/navegacion.ts'
import { AvisosProvider } from '@/components/ui/aviso'
import { useAviso } from '@/components/ui/use-aviso'
import { useCancelarConfirmaciones } from '@/components/ui/use-confirmacion'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmacionProvider } from '@/components/ui/confirmacion'
import { cerrarSesion } from '@/features/auth/cuenta-servicio'
import { LoginForm } from '@/features/auth/LoginForm'
import { decidirVista } from '@/features/auth/vista'
import { useSesion } from '@/features/auth/useSesion'
import { Dashboard } from '@/features/dashboard/Dashboard'
import { MesIncompletoProvider } from '@/features/dashboard/MesIncompletoProvider'
import { esAdministrador } from '@/lib/finanzas/movimientos'
import { aplicarTemaGuardado } from '@/lib/tema'
import { requerirSupabase, supabaseConfigurado } from '@/lib/supabase'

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
const SistemaDisenoPage = lazy(() =>
  import('@/features/sistema-diseno/SistemaDisenoPage').then((m) => ({
    default: m.SistemaDisenoPage,
  })),
)

// La pantalla activa vive en location.hash (#/fijos): recargar la conserva y
// Atrás/Adelante funcionan. El hash se trata como un store externo.
function suscribirHash(aviso: () => void) {
  window.addEventListener('hashchange', aviso)
  return () => window.removeEventListener('hashchange', aviso)
}

function leerHash() {
  return window.location.hash
}

// replaceState no dispara `hashchange`: se emite a mano para refrescar el store.
function reemplazarHash(hash: string) {
  const url = `${window.location.pathname}${window.location.search}${hash}`
  window.history.replaceState(null, '', url)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export default function App() {
  return (
    <AvisosProvider>
      <ConfirmacionProvider>
        <AppContenido />
      </ConfirmacionProvider>
    </AvisosProvider>
  )
}

function AppContenido() {
  const { sesion, cargando } = useSesion()
  const aviso = useAviso()
  const cancelarConfirmaciones = useCancelarConfirmaciones()
  const hash = useSyncExternalStore(suscribirHash, leerHash, () => '')
  const userId = sesion?.user.id ?? null
  const esAdmin = esAdministrador(sesion?.user.email)
  const pantalla: PantallaId = pantallaDeHash(hash, esAdmin)

  useEffect(() => {
    aplicarTemaGuardado()
  }, [])

  // Al cerrar sesión o cambiar de usuario se vuelve al Dashboard (sin hash). El primer
  // paso de «sin sesión» a «con sesión» conserva el hash: recargar mantiene la pantalla.
  const usuarioPrevio = useRef<string | null>(null)
  useEffect(() => {
    if (usuarioPrevio.current !== null && usuarioPrevio.current !== userId) {
      reemplazarHash('')
      // Una confirmación abierta (p. ej. «¿Crear el mes…?») no debe sobrevivir al
      // cierre de sesión ni pasar a otro usuario.
      cancelarConfirmaciones()
    }
    usuarioPrevio.current = userId
  }, [userId, cancelarConfirmaciones])

  // Un hash de una pantalla no permitida se normaliza (cae al Dashboard).
  useEffect(() => {
    if (userId === null || cargando || hash === '') return
    const permitida = hashDePantalla(pantalla)
    if (pantallaDeHash(hash, true) !== pantalla) reemplazarHash(permitida)
  }, [hash, pantalla, userId, cargando])

  // El título del documento sigue a la pantalla; tras cambiar de pantalla, arriba.
  useEffect(() => {
    document.title = userId !== null ? tituloDePantalla(pantalla) : `Iniciar sesión · ${NOMBRE_APP}`
  }, [pantalla, userId])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pantalla])

  function navegar(destino: PantallaId) {
    const nuevo = hashDePantalla(destino)
    if (window.location.hash !== nuevo) window.location.hash = nuevo
  }

  async function alCerrarSesion() {
    try {
      await cerrarSesion(requerirSupabase())
    } catch (err) {
      aviso.error(err instanceof Error ? err.message : 'No se pudo cerrar la sesión.')
    }
  }

  const vista = decidirVista({
    supabaseConfigurado,
    cargando,
    conSesion: sesion !== null,
  })

  // Estados públicos: fuera de AppShell, sin header, aside ni navegación.
  if (vista === 'sin-configurar') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground">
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
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 text-foreground">
        <p className="text-muted-foreground">Comprobando tu sesión…</p>
      </div>
    )
  }

  // Vista 'login' (y guarda de tipo: 'app' implica sesión no nula).
  if (vista !== 'app' || sesion === null) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground">
        <LoginForm />
      </div>
    )
  }

  // El mes a medias vive aquí, por encima de las pantallas; `key` lo reinicia al cambiar de usuario.
  return (
    <MesIncompletoProvider key={userId}>
    <AppShell
      activa={pantalla}
      onNavegar={navegar}
      esAdmin={esAdmin}
      usuario={sesion.user.email ?? undefined}
      onCerrarSesion={() => void alCerrarSesion()}
    >
      <Suspense fallback={<p className="text-muted-foreground">Cargando pantalla…</p>}>
        {pantalla === 'sistema-diseno' ? (
          <SistemaDisenoPage />
        ) : pantalla === 'usuarios' ? (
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
    </MesIncompletoProvider>
  )
}
