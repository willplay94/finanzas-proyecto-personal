import { useState } from 'react'

import { Aviso } from '@/components/ui/aviso'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { ConfirmDialog } from '@/components/ui/confirmacion'
import { Dialog } from '@/components/ui/dialog'
import { DialogFormulario } from '@/components/ui/dialog-formulario'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { useAviso } from '@/components/ui/use-aviso'
import { useConfirmacion } from '@/components/ui/use-confirmacion'
import { useModalFormulario } from '@/components/ui/use-modal-formulario'

import { Ejemplo, Ficha } from './Ficha'

// Formulario de ejemplo: no guarda nada. Muestra el aviso «¿Descartar los cambios?»
// si se toca algún campo y se pulsa Cancelar o la X.
function FormularioEjemplo({ onGuardar }: { onGuardar: () => void }) {
  const { cancelar, alCambiar } = useModalFormulario(false)
  return (
    <form
      onChange={alCambiar}
      onSubmit={(e) => {
        e.preventDefault()
        onGuardar()
      }}
      className="flex flex-col gap-4"
    >
      <Campo etiqueta="Concepto">
        <Input placeholder="Ej. Mercado" />
      </Campo>
      <Campo etiqueta="Categoría">
        <NativeSelect defaultValue="vivienda">
          <option value="vivienda">Vivienda</option>
          <option value="alimentacion">Alimentación</option>
        </NativeSelect>
      </Campo>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={cancelar}>
          Cancelar
        </Button>
        <Button type="submit">Guardar</Button>
      </div>
    </form>
  )
}

export function ComponentesInteractivos() {
  const aviso = useAviso()
  const confirmar = useConfirmacion()
  const [avisoEnLinea, setAvisoEnLinea] = useState(true)
  const [confirmacion, setConfirmacion] = useState(false)
  const [dialogo, setDialogo] = useState(false)
  const [formulario, setFormulario] = useState(false)
  const [resultado, setResultado] = useState<string | null>(null)

  async function probarConfirmar(destructivo: boolean) {
    const ok = await confirmar(
      destructivo
        ? {
            titulo: '¿Eliminar este elemento de ejemplo?',
            descripcion: 'No se borra nada: es solo una demostración.',
            textoConfirmar: 'Eliminar',
            destructivo: true,
          }
        : { titulo: '¿Continuar con la acción de ejemplo?' },
    )
    setResultado(ok ? 'Confirmaste.' : 'Cancelaste.')
  }

  return (
    <>
      <Ficha
        id="c-aviso"
        titulo="Aviso y useAviso"
        uso="Aviso en línea con el componente; avisos flotantes con useAviso tras una acción (éxito e info se cierran solos a los 5 s, los errores no)."
        archivo="src/components/ui/aviso.tsx · use-aviso.ts"
      >
        <Ejemplo nombre="Aviso en línea">
          <div className="flex w-full max-w-xl flex-col gap-2">
            <Aviso variante="exito">Variante éxito.</Aviso>
            <Aviso variante="error">Variante error (role=alert).</Aviso>
            <Aviso variante="info">Variante info.</Aviso>
            {avisoEnLinea ? (
              <Aviso variante="info" onCerrar={() => setAvisoEnLinea(false)}>
                Con botón de cerrar.
              </Aviso>
            ) : (
              <Button variant="outline" size="sm" className="self-start" onClick={() => setAvisoEnLinea(true)}>
                Mostrar el aviso cerrable otra vez
              </Button>
            )}
          </div>
        </Ejemplo>
        <Ejemplo nombre="Avisos flotantes (useAviso)">
          <Button variant="outline" onClick={() => aviso.exito('Cambios guardados (ejemplo).')}>
            Éxito
          </Button>
          <Button variant="outline" onClick={() => aviso.error('No se pudo completar la acción (ejemplo).')}>
            Error
          </Button>
          <Button variant="outline" onClick={() => aviso.info('Dato informativo de ejemplo.')}>
            Info
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              aviso.info('Aviso persistente: solo se cierra con su botón.', { persistente: true })
            }
          >
            Persistente
          </Button>
          <Button variant="ghost" onClick={() => aviso.limpiar()}>
            Limpiar (no quita los persistentes)
          </Button>
        </Ejemplo>
      </Ficha>

      <Ficha
        id="c-confirm"
        titulo="ConfirmDialog y useConfirmacion"
        uso="Confirmar una acción que no se puede deshacer o que cambia muchos datos; sustituye a window.confirm."
        archivo="src/components/ui/confirmacion.tsx · use-confirmacion.ts"
      >
        <Ejemplo nombre="Imperativo (useConfirmacion devuelve una promesa)">
          <Button variant="outline" onClick={() => void probarConfirmar(false)}>
            Confirmación simple
          </Button>
          <Button variant="destructive" onClick={() => void probarConfirmar(true)}>
            Confirmación destructiva
          </Button>
          {resultado ? (
            <span className="text-sm text-muted-foreground" role="status">
              Resultado: {resultado}
            </span>
          ) : null}
        </Ejemplo>
        <Ejemplo nombre="Declarativo con acción secundaria">
          <Button variant="outline" onClick={() => setConfirmacion(true)}>
            Abrir con acción secundaria
          </Button>
        </Ejemplo>
        <ConfirmDialog
          abierto={confirmacion}
          titulo="¿Aplicar el cambio a esta cuota?"
          descripcion="Elige el alcance. Es una demostración: no se modifica nada."
          textoConfirmar="Esta y las siguientes"
          accionSecundaria={{
            texto: 'Solo esta cuota',
            onClick: () => setConfirmacion(false),
          }}
          onConfirmar={() => setConfirmacion(false)}
          onCancelar={() => setConfirmacion(false)}
        />
      </Ficha>

      <Ficha
        id="c-dialog"
        titulo="Dialog"
        uso="Contenido modal genérico sobre el elemento dialog nativo; Escape y el fondo lo cierran. Base interna: en las pantallas usa DialogFormulario o ConfirmDialog."
        archivo="src/components/ui/dialog.tsx"
      >
        <Button variant="outline" className="self-start" onClick={() => setDialogo(true)}>
          Abrir diálogo
        </Button>
        <Dialog abierto={dialogo} titulo="Diálogo de ejemplo" onCerrar={() => setDialogo(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">Contenido libre dentro del diálogo.</p>
            <div className="flex justify-end">
              <Button onClick={() => setDialogo(false)}>Entendido</Button>
            </div>
          </div>
        </Dialog>
      </Ficha>

      <Ficha
        id="c-dialogformulario"
        titulo="DialogFormulario y useModalFormulario"
        uso="Todo formulario de crear o editar va en este modal: cierre estricto y «¿Descartar los cambios?» si tocaste algo."
        archivo="src/components/ui/dialog-formulario.tsx · use-modal-formulario.ts"
      >
        <p className="text-sm text-muted-foreground">
          Escribe algo y pulsa Cancelar o la X para ver el aviso de descartar. Guardar no guarda
          nada.
        </p>
        <Button variant="outline" className="self-start" onClick={() => setFormulario(true)}>
          Abrir formulario de ejemplo
        </Button>
        <DialogFormulario
          abierto={formulario}
          titulo="Formulario de ejemplo"
          onCerrar={() => setFormulario(false)}
        >
          <FormularioEjemplo
            onGuardar={() => {
              setFormulario(false)
              aviso.info('Ejemplo: no se guardó nada.')
            }}
          />
        </DialogFormulario>
      </Ficha>
    </>
  )
}
