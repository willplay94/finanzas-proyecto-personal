-- Historial de chats del asistente IA
-- Convención del proyecto: user_id uuid, id uuid default gen_random_uuid(), timestamps tz.
-- RLS queda DESHABILITADO igual que el resto de tablas (pendiente a nivel proyecto),
-- pero las tablas llevan user_id para que RLS funcione sin cambios cuando se active.

CREATE TABLE IF NOT EXISTS public.chat_conversaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  titulo text,
  modelo text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chat_mensajes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversacion_id uuid NOT NULL REFERENCES public.chat_conversaciones(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  rol text NOT NULL CHECK (rol = ANY (ARRAY['user'::text, 'assistant'::text])),
  contenido text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_conversaciones_user_updated
  ON public.chat_conversaciones (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_mensajes_conversacion
  ON public.chat_mensajes (conversacion_id, created_at);
