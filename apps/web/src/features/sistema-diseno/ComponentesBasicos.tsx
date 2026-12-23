import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Campo, CampoFiltro } from '@/components/ui/campo'
import { Desplegable } from '@/components/ui/desplegable'
import { anilloFoco } from '@/components/ui/foco'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { NativeSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { tipografia } from '@/components/ui/tipografia'
import { Tooltip } from '@/components/ui/tooltip'
import { TooltipPanel } from '@/components/ui/tooltip-panel'
import { formatearMoneda } from '@/lib/moneda'
import { cn } from '@/lib/utils'

import { Ejemplo, Ficha } from './Ficha'

const VARIANTES_BOTON = ['default', 'secondary', 'outline', 'ghost', 'link', 'destructive'] as const
const TAMANOS_BOTON = ['sm', 'default', 'lg'] as const
const VARIANTES_BADGE = ['default', 'secondary', 'outline', 'destructive'] as const

// Datos de ejemplo, ficticios y neutros.
const MOVIMIENTOS = [
  { concepto: 'Alquiler', categoria: 'Vivienda', valor: 1200000 },
  { concepto: 'Mercado', categoria: 'Alimentación', valor: 450000 },
  { concepto: 'Transporte', categoria: 'Movilidad', valor: 180000 },
]

export function ComponentesBasicos() {
  const [activo, setActivo] = useState(true)
  const [apagado, setApagado] = useState(false)

  return (
    <>
      <Ficha
        id="c-button"
        titulo="Button"
        uso="Cualquier acción: guardar, cancelar, eliminar, abrir un modal."
        archivo="src/components/ui/button.tsx"
      >
        <Ejemplo nombre="Variantes">
          {VARIANTES_BOTON.map((v) => (
            <Button key={v} variant={v}>
              {v}
            </Button>
          ))}
        </Ejemplo>
        <Ejemplo nombre="Tamaños">
          {TAMANOS_BOTON.map((t) => (
            <Button key={t} size={t}>
              {t}
            </Button>
          ))}
        </Ejemplo>
        <Ejemplo nombre="Con icono y solo icono (aria-label obligatorio)">
          <Button>
            <Plus aria-hidden />
            Añadir
          </Button>
          <Button variant="outline" size="icon" aria-label="Añadir elemento">
            <Plus aria-hidden />
          </Button>
          <Button variant="destructive" size="icon" aria-label="Eliminar elemento">
            <Trash2 aria-hidden />
          </Button>
        </Ejemplo>
        <Ejemplo nombre="Deshabilitado">
          <Button disabled>Guardar</Button>
          <Button variant="secondary" disabled>
            Cancelar
          </Button>
          <Button variant="destructive" disabled>
            Eliminar
          </Button>
        </Ejemplo>
      </Ficha>

      <Ficha
        id="c-badge"
        titulo="Badge"
        uso="Estado o categoría corta junto a un dato; no es una acción."
        archivo="src/components/ui/badge.tsx"
      >
        <Ejemplo nombre="Variantes">
          {VARIANTES_BADGE.map((v) => (
            <Badge key={v} variant={v}>
              {v}
            </Badge>
          ))}
          <Badge>por defecto (secondary)</Badge>
        </Ejemplo>
      </Ficha>

      <Ficha
        id="c-card"
        titulo="Card"
        uso="Agrupa un bloque de contenido: encabezado, descripción y cuerpo."
        archivo="src/components/ui/card.tsx"
      >
        <Card>
          <CardHeader>
            {/* Muestra visual: un <p> evita un encabezado duplicado en el esquema de la ficha. */}
            <p className={tipografia.grupo}>Título de la tarjeta</p>
            <CardDescription>Descripción breve con texto secundario.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm">Contenido de la tarjeta (CardContent).</p>
          </CardContent>
        </Card>
        <p className="text-sm text-muted-foreground">
          CardTitle usa nivel 2 (h2) por defecto y nivel 3 (h3) dentro de una sección.
        </p>
      </Ficha>

      <Ficha
        id="c-input"
        titulo="Input"
        uso="Texto, números, fechas y contraseñas dentro de un Campo."
        archivo="src/components/ui/input.tsx"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Concepto">
            <Input placeholder="Ej. Mercado" />
          </Campo>
          <Campo etiqueta="Valor">
            <Input type="number" defaultValue={150000} inputMode="numeric" />
          </Campo>
          <Campo etiqueta="Deshabilitado">
            <Input disabled defaultValue="No editable" />
          </Campo>
          <Campo etiqueta="Fecha">
            <Input type="date" />
          </Campo>
        </div>
      </Ficha>

      <Ficha
        id="c-select"
        titulo="NativeSelect"
        uso="Elegir una opción de una lista corta; usa el select nativo del navegador."
        archivo="src/components/ui/select.tsx"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Categoría">
            <NativeSelect defaultValue="vivienda">
              <option value="vivienda">Vivienda</option>
              <option value="alimentacion">Alimentación</option>
              <option value="movilidad">Movilidad</option>
            </NativeSelect>
          </Campo>
          <Campo etiqueta="Deshabilitado">
            <NativeSelect disabled>
              <option>Sin opciones</option>
            </NativeSelect>
          </Campo>
        </div>
      </Ficha>

      <Ficha
        id="c-campo"
        titulo="Campo y CampoFiltro"
        uso="Campo envuelve un control con su etiqueta en formularios; CampoFiltro pone la etiqueta overline encima en barras de filtros."
        archivo="src/components/ui/campo.tsx"
      >
        <Ejemplo nombre="Campo (formularios en modal)">
          <div className="w-full max-w-sm">
            <Campo etiqueta="Nombre">
              <Input placeholder="Escribe un nombre" />
            </Campo>
          </div>
        </Ejemplo>
        <Ejemplo nombre="CampoFiltro (el control lleva el mismo id)">
          <div className="w-full max-w-xs">
            <CampoFiltro id="demo-filtro-categoria" etiqueta="Categoría">
              <NativeSelect id="demo-filtro-categoria" className="w-full" defaultValue="todas">
                <option value="todas">Todas</option>
                <option value="vivienda">Vivienda</option>
              </NativeSelect>
            </CampoFiltro>
          </div>
        </Ejemplo>
      </Ficha>

      <Ficha
        id="c-switch"
        titulo="Switch"
        uso="Activar o desactivar una opción con efecto inmediato."
        archivo="src/components/ui/switch.tsx"
      >
        <Ejemplo nombre="Estados">
          <span className="flex items-center gap-2 text-sm">
            <Switch activo={activo} onCambiar={setActivo} etiqueta="Interruptor interactivo" />
            {activo ? 'Activado' : 'Desactivado'}
          </span>
          <span className="flex items-center gap-2 text-sm">
            <Switch activo={apagado} onCambiar={setApagado} etiqueta="Segundo interruptor" />
            {apagado ? 'Activado' : 'Desactivado'}
          </span>
          <span className="flex items-center gap-2 text-sm">
            <Switch activo onCambiar={() => undefined} etiqueta="Deshabilitado" deshabilitado />
            Deshabilitado
          </span>
        </Ejemplo>
      </Ficha>

      <Ficha
        id="c-desplegable"
        titulo="Desplegable"
        uso="Ocultar detalle secundario bajo un encabezado; cerrado por defecto. comoRegion={false} quita el role region si hay muchos abiertos a la vez."
        archivo="src/components/ui/desplegable.tsx"
      >
        <div className="flex max-w-md flex-col gap-3">
          <Desplegable
            comoEncabezado={3}
            encabezado={<span className={tipografia.grupo}>Detalle de ejemplo</span>}
            classNameContenido="pt-2 text-sm text-muted-foreground"
          >
            Contenido visible solo al desplegar.
          </Desplegable>
          <Desplegable
            abiertoInicial
            encabezado={<span className={tipografia.grupo}>Abierto al inicio</span>}
            classNameContenido="pt-2 text-sm text-muted-foreground"
          >
            Se abre con Enter o Espacio sobre el botón.
          </Desplegable>
        </div>
      </Ficha>

      <Ficha
        id="c-progress"
        titulo="Progress"
        uso="Avance hacia un límite: presupuesto, cuotas pagadas, deuda amortizada."
        archivo="src/components/ui/progress.tsx"
      >
        <div className="flex max-w-md flex-col gap-3">
          {[0, 35, 70, 100].map((v) => (
            <div key={v} className="flex items-center gap-3 text-sm">
              <span className="w-12 font-mono tabular-nums">{v} %</span>
              <Progress valor={v} etiqueta={`Avance de ejemplo al ${v} por ciento`} />
            </div>
          ))}
        </div>
      </Ficha>

      <Ficha
        id="c-table"
        titulo="Table"
        uso="Listas de movimientos o elementos: cabecera de etiqueta y cifras alineadas a la derecha en mono."
        archivo="src/components/ui/table.tsx"
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Concepto</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead className="text-right">Valor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MOVIMIENTOS.map((m) => (
              <TableRow key={m.concepto}>
                <TableCell>{m.concepto}</TableCell>
                <TableCell>
                  <Badge variant="outline">{m.categoria}</Badge>
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatearMoneda(m.valor)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Ficha>

      <Ficha
        id="c-tooltip"
        titulo="Tooltip y TooltipPanel"
        uso="Dato de apoyo en gráficos y barras al pasar el cursor o enfocar; nunca información imprescindible."
        archivo="src/components/ui/tooltip.tsx · tooltip-panel.tsx"
      >
        <Ejemplo nombre="Tooltip (ratón o teclado; Escape lo cierra)">
          <div className="pt-12">
            <Tooltip contenido="Texto de ayuda de ejemplo.">
              {({ describedBy }) => (
                <Button variant="outline" aria-describedby={describedBy}>
                  Pasa el cursor o enfoca
                </Button>
              )}
            </Tooltip>
          </div>
        </Ejemplo>
        <Ejemplo nombre="TooltipPanel (solo la presentación)">
          {/* TooltipPanel no reenvía aria-*: el contenedor oculta la muestra permanente a lectores. */}
          <div aria-hidden="true">
            <TooltipPanel id="demo-tooltip-panel">Panel de tooltip con role=tooltip</TooltipPanel>
          </div>
        </Ejemplo>
      </Ficha>

      <Ficha
        id="c-foco"
        titulo="Anillo de foco (anilloFoco)"
        uso="Clase compartida que dibuja el foco visible en todo control interactivo; úsala en cualquier control propio."
        archivo="src/components/ui/foco.ts"
      >
        <Ejemplo nombre="Pulsa Tab para ver el anillo">
          <Button variant="outline">Botón</Button>
          <Input className="w-48" placeholder="Campo" aria-label="Campo de ejemplo del foco" />
          <button
            type="button"
            className={cn('rounded-md border border-input px-3 py-2 text-sm', anilloFoco)}
          >
            Control propio con anilloFoco
          </button>
        </Ejemplo>
      </Ficha>
    </>
  )
}
