import type { ReactNode } from 'react'
import {
  BarChart3,
  CalendarClock,
  CreditCard,
  LayoutGrid,
  Repeat,
  Settings,
  Users,
  WalletCards,
} from 'lucide-react'

import { cn } from '@/lib/utils'

// Navegacion de la app nueva. Sin Asistente IA ni Uso de IA:
// la IA se desmonto por decision de William (2026-11-14).
export type PantallaId =
  | 'dashboard'
  | 'fijos'
  | 'tarjetas'
  | 'anuales'
  | 'deuda'
  | 'ajustes'
  | 'analytics'
  | 'usuarios'

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, soloAdmin: false },
  { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard, soloAdmin: false },
  { id: 'fijos', label: 'Elementos fijos', icon: Repeat, soloAdmin: false },
  { id: 'deuda', label: 'Suscripciones y deuda', icon: WalletCards, soloAdmin: false },
  { id: 'anuales', label: 'Gastos anuales', icon: CalendarClock, soloAdmin: false },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, soloAdmin: false },
  { id: 'ajustes', label: 'Ajustes', icon: Settings, soloAdmin: false },
  { id: 'usuarios', label: 'Usuarios', icon: Users, soloAdmin: true },
] as const

interface Props {
  children: ReactNode
  activa?: PantallaId
  onNavegar?: (pantalla: PantallaId) => void
  esAdmin?: boolean
}

export function AppShell({ children, activa = 'dashboard', onNavegar, esAdmin = false }: Props) {
  const visibles = NAV.filter((item) => !item.soloAdmin || esAdmin)

  const boton = (item: (typeof NAV)[number], compacto: boolean) => {
    const esActiva = item.id === activa
    return (
      <button
        key={item.id}
        type="button"
        aria-current={esActiva ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2 rounded-md px-3 py-2 text-sm',
          compacto ? 'shrink-0' : 'w-full text-left',
          esActiva
            ? 'bg-accent font-medium text-accent-foreground'
            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
        )}
        onClick={() => onNavegar?.(item.id)}
      >
        <item.icon className="size-4 shrink-0" aria-hidden />
        {item.label}
      </button>
    )
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <header className="sticky top-0 z-10 border-b border-sidebar-border bg-sidebar text-sidebar-foreground md:hidden">
        <div className="px-4 pt-3">
          <p className="font-semibold">Finanzas Personales</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto p-2" aria-label="Secciones">
          {visibles.map((item) => boton(item, true))}
        </nav>
      </header>

      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="border-b border-sidebar-border px-5 py-4">
          <p className="font-semibold">Finanzas Personales</p>
          <p className="text-xs text-muted-foreground">Nueva app en React</p>
        </div>
        <nav className="flex flex-col gap-1 p-3" aria-label="Secciones">
          {visibles.map((item) => boton(item, false))}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 px-5 py-6 md:px-8">{children}</main>
    </div>
  )
}
