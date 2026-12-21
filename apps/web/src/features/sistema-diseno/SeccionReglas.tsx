import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TituloSeccion } from '@/components/ui/titulos'

const REGLAS = [
  'Solo tokens: nada de colores hardcodeados ni utilidades de paleta como bg-[#…] o text-blue-500.',
  'Compón primero desde components/ui/; lo propio de una pantalla va en features/<pantalla>/.',
  'Crear y editar siempre en un modal (DialogFormulario), con Cancelar y luego Guardar.',
  'Nunca window.confirm, alert ni prompt: confirma con ConfirmDialog o useConfirmacion (con «¿…?» y botón destructivo si borra) y avisa con useAviso.',
  'Rellenos de botón, badge o barra con los tokens *-fondo; el texto de acento (primary, destructive) va sobre el fondo de la página.',
  'Éxito, error e información con useAviso; los errores de validación se quedan dentro del formulario.',
  'Los botones de solo icono llevan siempre aria-label; los iconos decorativos, aria-hidden.',
  'El foco visible sale de anilloFoco: no lo quites ni lo sustituyas.',
  'Las cifras van en COP con formatearMoneda y la fuente mono; la lógica financiera no vive en la UI.',
  'Usa siempre la escala tipográfica (titulos.tsx: TituloPagina, TituloSeccion, TituloGrupo, Etiqueta, Cifra); sin clases de tamaño sueltas.',
  'Desplegables con NativeSelect (clase select-nativo); sin Select de Radix.',
  'Tooltip solo como ayuda no esencial: nunca sustituye texto visible ni información imprescindible.',
  'Al cambiar tokens en index.css, revisa los dos temas (oscuro por defecto y .light).',
  'Props de dominio en español y props HTML en inglés.',
  'Textos en español, tuteo y sentence case.',
  'Sin librerías nuevas de UI, gráficos, formularios o tooltips sin autorización.',
]

export function SeccionReglas() {
  return (
    <section id="reglas" tabIndex={-1} className="flex scroll-mt-28 flex-col gap-4 outline-none" aria-labelledby="reglas-titulo">
      <TituloSeccion id="reglas-titulo">Reglas rápidas</TituloSeccion>
      <Card>
        <CardHeader>
          <CardTitle nivel={3}>Reglas rápidas (resumen de la guía del sistema de diseño)</CardTitle>
          <CardDescription>Lo mínimo que debe cumplir cualquier pantalla nueva.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {REGLAS.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
