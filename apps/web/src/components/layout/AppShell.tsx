import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BarChart3,
  CalendarClock,
  CreditCard,
  LayoutGrid,
  LogOut,
  Moon,
  Palette,
  Repeat,
  Settings,
  Sun,
  Users,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { anilloFoco } from '@/components/ui/foco'
import { tipografia } from '@/components/ui/tipografia'
import { cn } from '@/lib/utils'

import { NOMBRE_APP, PANTALLAS, type PantallaId } from './navegacion.ts'
import { useTema } from './useTema.ts'

export type { PantallaId } from './navegacion.ts'

const ICONOS: Record<PantallaId, LucideIcon> = {
  dashboard: LayoutGrid,
  tarjetas: CreditCard,
  fijos: Repeat,
  deuda: WalletCards,
  anuales: CalendarClock,
  analytics: BarChart3,
  ajustes: Settings,
  usuarios: Users,
  'sistema-diseno': Palette,
}

interface Props {
  children: ReactNode
  activa?: PantallaId
  onNavegar?: (pantalla: PantallaId) => void
  esAdmin?: boolean
  /** Correo de la sesión, mostrado en el pie del lateral. */
  usuario?: string
  /** Cierra la sesión; el botón está en el pie del lateral y en la cabecera móvil. */
  onCerrarSesion?: () => void
}

export function AppShell({
  children,
  activa = 'dashboard',
  onNavegar,
  esAdmin = false,
  usuario,
  onCerrarSesion,
}: Props) {
  const visibles = PANTALLAS.filter((item) => !item.soloAdmin || esAdmin)
  const { oscuro, cambiarTema } = useTema()
  const navMovil = useRef<HTMLElement>(null)
  const [bordes, setBordes] = useState({ izquierda: false, derecha: false })

  // Indicio de que la barra móvil se desplaza: degradados en los bordes con más contenido.
  useEffect(() => {
    const nav = navMovil.current
    if (!nav) return
    const medir = () => {
      const izquierda = nav.scrollLeft > 1
      const derecha = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1
      setBordes((prev) =>
        prev.izquierda === izquierda && prev.derecha === derecha ? prev : { izquierda, derecha },
      )
    }
    medir()
    nav.addEventListener('scroll', medir, { passive: true })
    window.addEventListener('resize', medir)
    return () => {
      nav.removeEventListener('scroll', medir)
      window.removeEventListener('resize', medir)
    }
  }, [esAdmin])

  // Mantiene visible la pestaña activa en la barra móvil.
  useEffect(() => {
    navMovil.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [activa])

  const boton = (item: (typeof PANTALLAS)[number], compacto: boolean) => {
    const esActiva = item.id === activa
    const Icono = ICONOS[item.id]
    return (
      <button
        key={item.id}
        type="button"
        aria-current={esActiva ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors motion-reduce:transition-none',
          anilloFoco,
          compacto ? 'shrink-0' : 'w-full text-left',
          esActiva
            ? 'bg-accent font-medium text-accent-foreground'
            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
        )}
        onClick={() => onNavegar?.(item.id)}
      >
        <Icono className="size-4 shrink-0" aria-hidden />
        {item.label}
      </button>
    )
  }

  const etiquetaTema = oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'
  const IconoTema = oscuro ? Sun : Moon

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <header className="sticky top-0 z-10 border-b border-sidebar-border bg-sidebar text-sidebar-foreground md:hidden">
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <p className={tipografia.grupo}>{NOMBRE_APP}</p>
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={etiquetaTema}
              title={etiquetaTema}
              onClick={() => cambiarTema(!oscuro)}
            >
              <IconoTema aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              onClick={onCerrarSesion}
            >
              <LogOut aria-hidden />
            </Button>
          </div>
        </div>
        <div className="relative">
          <nav
            ref={navMovil}
            className="flex gap-1 overflow-x-auto p-2"
            aria-label="Secciones"
          >
            {visibles.map((item) => boton(item, true))}
          </nav>
          {bordes.izquierda && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-linear-to-r from-sidebar to-transparent"
            />
          )}
          {bordes.derecha && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-linear-to-l from-sidebar to-transparent"
            />
          )}
        </div>
      </header>

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="border-b border-sidebar-border px-5 py-4">
          <p className={tipografia.grupo}>{NOMBRE_APP}</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3" aria-label="Secciones">
          {visibles.map((item) => boton(item, false))}
        </nav>
        <div className="flex flex-col gap-1 border-t border-sidebar-border p-3">
          {usuario ? (
            <p className="truncate px-3 pb-1 text-xs text-muted-foreground" title={usuario}>
              {usuario}
            </p>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start"
            aria-label={etiquetaTema}
            onClick={() => cambiarTema(!oscuro)}
          >
            <IconoTema aria-hidden />
            {oscuro ? 'Tema claro' : 'Tema oscuro'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start"
            onClick={onCerrarSesion}
          >
            <LogOut aria-hidden />
            Cerrar sesión
          </Button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-5 py-6 md:px-8">{children}</main>
    </div>
  )
}
