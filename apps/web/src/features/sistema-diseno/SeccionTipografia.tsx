import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { tipografia } from '@/components/ui/tipografia'
import {
  Cifra,
  Etiqueta,
  TituloSeccion,
} from '@/components/ui/titulos'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatearMoneda } from '@/lib/moneda'

// Importes ficticios, solo para mostrar el formato COP.
const FILAS = [
  // Muestras visuales con la clase de la escala en un <p>: no son encabezados reales,
  // para no añadir un segundo h1 ni títulos falsos al esquema de la página.
  { nivel: 'TituloPagina', uso: 'h1: una vez por pantalla.', muestra: <p className={tipografia.pagina}>Resumen del mes</p> },
  { nivel: 'TituloSeccion', uso: 'h2: sección o tarjeta principal.', muestra: <p className={tipografia.seccion}>Gastos del período</p> },
  { nivel: 'TituloGrupo', uso: 'h3: grupo dentro de una sección.', muestra: <p className={tipografia.grupo}>Fijos</p> },
  { nivel: 'Etiqueta', uso: 'Cabeceras de tabla, filtros y descripción de KPI.', muestra: <Etiqueta>Total del mes</Etiqueta> },
  { nivel: 'Cifra', uso: 'Cifra clave (KPI).', muestra: <Cifra>{formatearMoneda(1234567)}</Cifra> },
  {
    nivel: 'Cifra · ingreso',
    uso: 'Cifra con color de significado: ingresos en success.',
    muestra: <Cifra className="text-success">{formatearMoneda(3500000)}</Cifra>,
  },
  {
    nivel: 'Cifra · gasto',
    uso: 'Cifra con color de significado: gastos en destructive.',
    muestra: <Cifra className="text-destructive">{formatearMoneda(2150000)}</Cifra>,
  },
  {
    nivel: 'tipografia.cifraTotal',
    uso: 'Total general al cierre de una tabla.',
    muestra: <p className={tipografia.cifraTotal}>{formatearMoneda(4890000)}</p>,
  },
  {
    nivel: 'tipografia.cifraGrupo',
    uso: 'Subtotal de un grupo.',
    muestra: <p className={tipografia.cifraGrupo}>{formatearMoneda(980000)}</p>,
  },
]

export function SeccionTipografia() {
  return (
    <section
      id="tipografia"
      tabIndex={-1}
      className="flex scroll-mt-28 flex-col gap-4 outline-none"
      aria-labelledby="tipografia-titulo"
    >
      <TituloSeccion id="tipografia-titulo">Tipografía</TituloSeccion>
      <Card>
        <CardHeader>
          <CardTitle nivel={3}>Escala tipográfica</CardTitle>
          <CardDescription>
            Fuente: components/ui/tipografia.ts y titulos.tsx. Las pantallas no repiten tamaños:
            usan estos componentes. Las cifras siempre son mono con números tabulares y en COP.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nivel</TableHead>
                <TableHead>Cuándo usarlo</TableHead>
                <TableHead>Muestra</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {FILAS.map((f) => (
                <TableRow key={f.nivel}>
                  <TableCell className="font-mono text-xs">{f.nivel}</TableCell>
                  <TableCell className="min-w-48 text-muted-foreground">{f.uso}</TableCell>
                  <TableCell>{f.muestra}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </section>
  )
}
