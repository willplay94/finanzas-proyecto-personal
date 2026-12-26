
CREATE TABLE IF NOT EXISTS public.gastos_anuales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    nombre TEXT NOT NULL,
    monto_total NUMERIC NOT NULL DEFAULT 0,
    fecha_vencimiento DATE,
    notas TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gastos_anuales_plan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gasto_anual_id UUID NOT NULL REFERENCES public.gastos_anuales(id) ON DELETE CASCADE,
    mes_periodo INTEGER NOT NULL CHECK (mes_periodo BETWEEN 1 AND 12),
    anio_periodo INTEGER NOT NULL,
    monto NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gastos_anuales_user ON public.gastos_anuales(user_id);
CREATE INDEX IF NOT EXISTS idx_gastos_anuales_plan_gasto ON public.gastos_anuales_plan(gasto_anual_id);
CREATE INDEX IF NOT EXISTS idx_gastos_anuales_plan_periodo ON public.gastos_anuales_plan(anio_periodo, mes_periodo);

ALTER TABLE public.gastos
ADD COLUMN IF NOT EXISTS gasto_anual_id UUID REFERENCES public.gastos_anuales(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_gastos_gasto_anual ON public.gastos(gasto_anual_id);

INSERT INTO public.categorias_gasto (user_id, nombre, color, icono, activa)
SELECT DISTINCT user_id, 'Gasto anual', '#0EA5E9', '📆', true
FROM public.gastos
WHERE user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.categorias_gasto cg
    WHERE cg.user_id = public.gastos.user_id
      AND LOWER(cg.nombre) = 'gasto anual'
  );
