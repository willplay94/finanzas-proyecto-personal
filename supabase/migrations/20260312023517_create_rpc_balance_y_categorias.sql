
CREATE OR REPLACE FUNCTION balance_mensual(p_user_id UUID, p_anio INT, p_mes INT)
RETURNS TABLE(
    total_ingresos NUMERIC,
    total_gastos_sin_tarjeta NUMERIC,
    total_gastos_tarjeta NUMERIC,
    total_gastos NUMERIC,
    balance NUMERIC,
    gastos_fijos NUMERIC,
    gastos_variables NUMERIC
) AS $$
BEGIN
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION gastos_por_categoria(p_user_id UUID, p_anio INT, p_mes INT)
RETURNS TABLE(tipo TEXT, total NUMERIC, cantidad BIGINT) AS $$
BEGIN
    RETURN QUERY
    SELECT tipo_de_gasto, SUM(monto), COUNT(*)
    FROM gastos
    WHERE anio_periodo = p_anio AND mes_periodo = p_mes AND user_id = p_user_id
    GROUP BY tipo_de_gasto
    ORDER BY SUM(monto) DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
