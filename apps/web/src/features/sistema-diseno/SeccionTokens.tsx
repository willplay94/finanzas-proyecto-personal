import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TituloSeccion } from '@/components/ui/titulos'

// Muestras de color: el fondo es `var(--token)` (excepción legítima de color
// dinámico) y el texto «Aa» usa el token de primer plano emparejado.

interface Muestra {
  token: string
  uso: string
  /** Token del texto que se lee sobre la muestra. */
  texto?: string
}

const GRUPOS: { titulo: string; muestras: Muestra[] }[] = [
  {
    titulo: 'Superficies',
    muestras: [
      { token: 'background', texto: 'foreground', uso: 'Fondo de la página' },
      { token: 'card', texto: 'card-foreground', uso: 'Tarjetas, tablas y diálogos' },
      { token: 'popover', texto: 'popover-foreground', uso: 'Avisos y tooltips' },
      { token: 'secondary', texto: 'secondary-foreground', uso: 'Botón secundario, pistas de barras' },
      { token: 'muted', texto: 'muted-foreground', uso: 'Zonas atenuadas y filas al pasar el cursor' },
      { token: 'sidebar', texto: 'sidebar-foreground', uso: 'Navegación lateral y cabecera móvil' },
    ],
  },
  {
    titulo: 'Texto',
    muestras: [
      { token: 'foreground', texto: 'background', uso: 'Texto principal' },
      { token: 'muted-foreground', texto: 'background', uso: 'Texto secundario y etiquetas' },
      { token: 'accent-foreground', texto: 'background', uso: 'Elemento activo de la navegación' },
    ],
  },
  {
    titulo: 'Primario',
    muestras: [
      { token: 'primary', texto: 'background', uso: 'Texto y acento sobre fondo (enlaces, iconos)' },
      { token: 'primary-fondo', texto: 'primary-foreground', uso: 'Relleno de botones, badges y barras' },
      { token: 'accent', texto: 'accent-foreground', uso: 'Realce suave de selección' },
    ],
  },
  {
    titulo: 'Estados',
    muestras: [
      { token: 'success', texto: 'background', uso: 'Ingresos, éxito, saldo positivo' },
      { token: 'warning', texto: 'background', uso: 'Advertencias y límites cercanos' },
      { token: 'destructive', texto: 'background', uso: 'Gastos, errores, texto de peligro' },
      { token: 'destructive-fondo', texto: 'destructive-foreground', uso: 'Relleno de acciones destructivas' },
    ],
  },
  {
    titulo: 'Bordes y foco',
    muestras: [
      { token: 'border', uso: 'Bordes de tarjetas, tablas y separadores' },
      { token: 'input', uso: 'Borde de campos (≥ 3:1)' },
      { token: 'ring', uso: 'Anillo de foco visible' },
      { token: 'sidebar-border', uso: 'Bordes del lateral' },
    ],
  },
]

export function SeccionTokens() {
  return (
    <section id="tokens" tabIndex={-1} className="flex scroll-mt-28 flex-col gap-4 outline-none" aria-labelledby="tokens-titulo">
      <TituloSeccion id="tokens-titulo">Tokens de color</TituloSeccion>
      <p className="text-sm text-muted-foreground">
        Las muestras leen la variable CSS real, así que cambian con el tema. Usa el conmutador del
        lateral para ver el claro y el oscuro.
      </p>
      {GRUPOS.map((grupo) => (
        <Card key={grupo.titulo}>
          <CardHeader>
            <CardTitle nivel={3}>{grupo.titulo}</CardTitle>
            <CardDescription>Fuente: apps/web/src/index.css</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {grupo.muestras.map((m) => (
                <li key={m.token} className="flex items-center gap-3">
                  <div
                    aria-hidden
                    className="flex size-14 shrink-0 items-center justify-center rounded-md border border-border text-sm font-semibold"
                    style={{
                      background: `var(--${m.token})`,
                      color: m.texto ? `var(--${m.texto})` : undefined,
                    }}
                  >
                    {m.texto ? 'Aa' : ''}
                  </div>
                  <div className="min-w-0">
                    <code className="font-mono text-sm">--{m.token}</code>
                    <p className="text-xs text-muted-foreground">{m.uso}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader>
          <CardTitle nivel={3}>Forma y fuentes</CardTitle>
          <CardDescription>Radio y familias tipográficas.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <div
              aria-hidden
              className="size-14 border border-input bg-secondary"
              style={{ borderRadius: 'var(--radius)' }}
            />
            <div>
              <code className="font-mono text-sm">--radius</code>
              <p className="text-xs text-muted-foreground">Base de rounded-sm, md y lg</p>
            </div>
          </div>
          <div>
            <code className="font-mono text-sm">--font-sans</code>
            <p className="font-sans text-sm">Texto de interfaz</p>
          </div>
          <div>
            <code className="font-mono text-sm">--font-mono</code>
            <p className="font-mono text-sm tabular-nums">1.234.567 (cifras)</p>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
