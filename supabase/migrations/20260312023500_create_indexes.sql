
CREATE INDEX idx_gastos_periodo ON gastos(anio_periodo, mes_periodo);
CREATE INDEX idx_gastos_user ON gastos(user_id);
CREATE INDEX idx_gastos_fecha ON gastos(fecha_gasto);
CREATE INDEX idx_ingresos_periodo ON ingresos(anio_periodo, mes_periodo);
CREATE INDEX idx_ingresos_user ON ingresos(user_id);
