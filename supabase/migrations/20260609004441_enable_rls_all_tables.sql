BEGIN;

-- ============ Tablas con user_id directo (12) ============
ALTER TABLE public.gastos                ENABLE ROW LEVEL SECURITY;
CREATE POLICY gastos_own                ON public.gastos                FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.ingresos              ENABLE ROW LEVEL SECURITY;
CREATE POLICY ingresos_own              ON public.ingresos              FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.periodos              ENABLE ROW LEVEL SECURITY;
CREATE POLICY periodos_own              ON public.periodos              FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.categorias_gasto      ENABLE ROW LEVEL SECURITY;
CREATE POLICY categorias_gasto_own      ON public.categorias_gasto      FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.categorias_ingreso    ENABLE ROW LEVEL SECURITY;
CREATE POLICY categorias_ingreso_own    ON public.categorias_ingreso    FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.tarjetas              ENABLE ROW LEVEL SECURITY;
CREATE POLICY tarjetas_own              ON public.tarjetas              FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.config_gastos_fijos   ENABLE ROW LEVEL SECURITY;
CREATE POLICY config_gastos_fijos_own   ON public.config_gastos_fijos   FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.config_ingresos_fijos ENABLE ROW LEVEL SECURITY;
CREATE POLICY config_ingresos_fijos_own ON public.config_ingresos_fijos FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.gastos_anuales        ENABLE ROW LEVEL SECURITY;
CREATE POLICY gastos_anuales_own        ON public.gastos_anuales        FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.chat_conversaciones   ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_conversaciones_own   ON public.chat_conversaciones   FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.chat_mensajes         ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_mensajes_own         ON public.chat_mensajes         FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

ALTER TABLE public.ia_uso_tokens         ENABLE ROW LEVEL SECURITY;
CREATE POLICY ia_uso_tokens_own         ON public.ia_uso_tokens         FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- ============ gastos_anuales_plan (sin user_id) → policy por join ============
ALTER TABLE public.gastos_anuales_plan   ENABLE ROW LEVEL SECURITY;
CREATE POLICY gastos_anuales_plan_own ON public.gastos_anuales_plan FOR ALL TO authenticated
  USING      (EXISTS (SELECT 1 FROM public.gastos_anuales ga WHERE ga.id = gastos_anuales_plan.gasto_anual_id AND ga.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.gastos_anuales ga WHERE ga.id = gastos_anuales_plan.gasto_anual_id AND ga.user_id = (select auth.uid())));

-- ============ Blindar funciones RPC (SECURITY DEFINER): solo el propio usuario ============
CREATE OR REPLACE FUNCTION public.balance_mensual(p_user_id uuid, p_anio integer, p_mes integer)
 RETURNS TABLE(total_ingresos numeric, total_gastos_sin_tarjeta numeric, total_gastos_tarjeta numeric, total_gastos numeric, balance numeric, gastos_fijos numeric, gastos_variables numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
    IF auth.uid() IS NULL OR p_user_id <> auth.uid() THEN
        RAISE EXCEPTION 'No autorizado';
    END IF;
    RETURN QUERY
    SELECT
        COALESCE((SELECT SUM(monto) FROM ingresos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND user_id = p_user_id), 0),
        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND gastos_con_tarjeta IS NULL AND user_id = p_user_id), 0),
        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND gastos_con_tarjeta IS NOT NULL AND user_id = p_user_id), 0),
        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND user_id = p_user_id), 0),
        COALESCE((SELECT SUM(monto) FROM ingresos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND user_id = p_user_id), 0)
        - COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND user_id = p_user_id), 0),
        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND gasto_fijo_variable = 'Fijo' AND user_id = p_user_id), 0),
        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND gasto_fijo_variable = 'Variable' AND user_id = p_user_id), 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.gastos_por_categoria(p_user_id uuid, p_anio integer, p_mes integer)
 RETURNS TABLE(tipo text, total numeric, cantidad bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
    IF auth.uid() IS NULL OR p_user_id <> auth.uid() THEN
        RAISE EXCEPTION 'No autorizado';
    END IF;
    RETURN QUERY
    SELECT tipo_de_gasto, SUM(monto), COUNT(*)
    FROM gastos
    WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND user_id = p_user_id
    GROUP BY tipo_de_gasto
    ORDER BY SUM(monto) DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.iniciar_nuevo_mes(p_user_id uuid, p_anio integer, p_mes integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
    v_anio_ant INT;
    v_mes_ant INT;
    v_existe BOOLEAN;
BEGIN
    IF auth.uid() IS NULL OR p_user_id <> auth.uid() THEN
        RAISE EXCEPTION 'No autorizado';
    END IF;

    SELECT EXISTS(
        SELECT 1 FROM periodos WHERE user_id = p_user_id AND anio = p_anio AND mes = p_mes
    ) INTO v_existe;

    IF v_existe THEN
        RETURN 'Período ya existe';
    END IF;

    IF p_mes = 1 THEN
        v_mes_ant := 12; v_anio_ant := p_anio - 1;
    ELSE
        v_mes_ant := p_mes - 1; v_anio_ant := p_anio;
    END IF;

    INSERT INTO periodos (user_id, anio, mes) VALUES (p_user_id, p_anio, p_mes);

    INSERT INTO gastos (user_id, nombre, monto, tipo_de_gasto, gasto_fijo_variable,
        gastos_con_tarjeta, cuotas, prioridad, recaudado_pagado,
        mes_periodo, anio_periodo, es_duplicado)
    SELECT user_id, nombre, monto, tipo_de_gasto, gasto_fijo_variable,
        gastos_con_tarjeta, cuotas, prioridad, false,
        p_mes, p_anio, true
    FROM gastos
    WHERE user_id = p_user_id
      AND mes_periodo = v_mes_ant AND anio_periodo = v_anio_ant
      AND gasto_fijo_variable = 'Fijo';

    INSERT INTO ingresos (user_id, nombre, monto, tipo_de_ingreso, ingreso_fijo_variable,
        recaudado_pagado, mes_periodo, anio_periodo, es_duplicado)
    SELECT user_id, nombre, monto, tipo_de_ingreso, ingreso_fijo_variable,
        false, p_mes, p_anio, true
    FROM ingresos
    WHERE user_id = p_user_id
      AND mes_periodo = v_mes_ant AND anio_periodo = v_anio_ant
      AND ingreso_fijo_variable = 'Fijo';

    RETURN 'Nuevo mes iniciado con fijos duplicados';
END;
$function$;

COMMIT;