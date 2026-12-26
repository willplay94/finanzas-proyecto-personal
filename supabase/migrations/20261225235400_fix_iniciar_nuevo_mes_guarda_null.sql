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
    IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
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