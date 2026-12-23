import { Card, CardContent } from '@/components/ui/card'
import { anilloFoco } from '@/components/ui/foco'
import { Etiqueta, TituloPagina, TituloSeccion } from '@/components/ui/titulos'
import { cn } from '@/lib/utils'

import { ComponentesBasicos } from './ComponentesBasicos'
import { ComponentesInteractivos } from './ComponentesInteractivos'
import { SeccionReglas } from './SeccionReglas'
import { SeccionTipografia } from './SeccionTipografia'
import { SeccionTokens } from './SeccionTokens'

// Catálogo vivo del sistema de diseño «Obsidian + Azul». Solo presentación: no llama
// a Supabase, no toca lógica financiera y usa datos de ejemplo ficticios. Todo se
// compone con las primitivas reales de components/ui/, así no puede desincronizarse.
// El índice no usa href="#…": el hash de la URL es el router de la app.

const INDICE = [
  { id: 'tokens', texto: 'Tokens de color' },
  { id: 'tipografia', texto: 'Tipografía' },
  { id: 'componentes', texto: 'Componentes' },
  { id: 'c-button', texto: 'Button' },
  { id: 'c-badge', texto: 'Badge' },
  { id: 'c-card', texto: 'Card' },
  { id: 'c-input', texto: 'Input' },
  { id: 'c-select', texto: 'NativeSelect' },
  { id: 'c-campo', texto: 'Campo' },
  { id: 'c-switch', texto: 'Switch' },
  { id: 'c-progress', texto: 'Progress' },
  { id: 'c-desplegable', texto: 'Desplegable' },
  { id: 'c-table', texto: 'Table' },
  { id: 'c-tooltip', texto: 'Tooltip' },
  { id: 'c-foco', texto: 'Anillo de foco' },
  { id: 'c-aviso', texto: 'Aviso' },
  { id: 'c-confirm', texto: 'ConfirmDialog' },
  { id: 'c-dialog', texto: 'Dialog' },
  { id: 'c-dialogformulario', texto: 'DialogFormulario' },
  { id: 'reglas', texto: 'Reglas rápidas' },
] as const

function irA(id: string) {
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' })
  el.focus({ preventScroll: true })
}

export function SistemaDisenoPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <TituloPagina>Sistema de diseño</TituloPagina>
        <p className="text-sm text-muted-foreground">
          Catálogo en vivo de «Obsidian + Azul»: tokens, tipografía y componentes reales de la
          app. Los datos son de ejemplo y nada se guarda.
        </p>
      </header>

      <Card>
        <CardContent className="pt-5">
          <nav aria-label="Índice del catálogo" className="flex flex-col gap-2">
            <Etiqueta>En esta página</Etiqueta>
            <ul className="flex flex-wrap gap-2">
              {INDICE.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => irA(i.id)}
                    className={cn(
                      'rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground motion-reduce:transition-none',
                      anilloFoco,
                    )}
                  >
                    {i.texto}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </CardContent>
      </Card>

      <SeccionTokens />
      <SeccionTipografia />

      <section
        id="componentes"
        tabIndex={-1}
        className="flex scroll-mt-28 flex-col gap-4 outline-none"
        aria-labelledby="componentes-titulo"
      >
        <TituloSeccion id="componentes-titulo">Componentes</TituloSeccion>
        <p className="text-sm text-muted-foreground">
          Cada ficha indica cuándo usarlo, el archivo que lo define y sus variantes y estados.
        </p>
        <ComponentesBasicos />
        <ComponentesInteractivos />
      </section>

      <SeccionReglas />
    </div>
  )
}
