CREATE TABLE IF NOT EXISTS public.ia_uso_tokens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL,
  created_at    timestamptz DEFAULT now(),
  modelo        text,
  tokens_input  integer NOT NULL DEFAULT 0,
  tokens_output integer NOT NULL DEFAULT 0,
  tokens_total  integer GENERATED ALWAYS AS (tokens_input + tokens_output) STORED,
  fuente        text NOT NULL DEFAULT 'ai-assistant'
);

CREATE INDEX IF NOT EXISTS idx_ia_uso_tokens_user_created
  ON public.ia_uso_tokens (user_id, created_at DESC);

COMMENT ON TABLE public.ia_uso_tokens IS 'Registro interno de consumo de tokens por interaccion con el LLM (Ollama). Solo conteos + modelo + user_id, sin contenido. RLS-ready (RLS deshabilitado como el resto, pendiente tarea RLS).';