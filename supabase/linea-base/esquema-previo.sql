-- Línea base: tablas que ninguna migración crea. Reconstruida desde el
-- catálogo del 2026-12-25, descontando lo que añaden las migraciones; es
-- una inferencia, no una copia del estado original. No es una migración ni
-- figura en el historial remoto. Se aplica ANTES de las migraciones y solo
-- en una base vacía, nunca en el proyecto alojado.
-- Los permisos de anon, authenticated y service_role proceden de los
-- privilegios por defecto que tenía el proyecto alojado el 2026-12-25, no de
-- este archivo. En otro proyecto hay que comprobarlos.

CREATE TABLE public.gastos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  nombre text,
  monto numeric DEFAULT 0,
  tipo_de_gasto text,
  gasto_fijo_variable text,
  gastos_con_tarjeta text,
  cuotas text,
  prioridad text,
  recaudado_pagado boolean DEFAULT false,
  fecha_gasto date,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT gastos_pkey PRIMARY KEY (id),
  CONSTRAINT gastos_gasto_fijo_variable_check CHECK ((gasto_fijo_variable = ANY (ARRAY['Fijo'::text, 'Variable'::text]))),
  CONSTRAINT gastos_prioridad_check CHECK ((prioridad = ANY (ARRAY['Alta'::text, 'Media'::text, 'Baja'::text])))
);

CREATE TABLE public.ingresos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  nombre text,
  monto numeric DEFAULT 0,
  tipo_de_ingreso text,
  ingreso_fijo_variable text,
  recaudado_pagado boolean DEFAULT false,
  fecha_ingreso date,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT ingresos_pkey PRIMARY KEY (id),
  CONSTRAINT ingresos_ingreso_fijo_variable_check CHECK ((ingreso_fijo_variable = ANY (ARRAY['Fijo'::text, 'Variable'::text])))
);

-- Única diferencia deliberada con el catálogo: en el proyecto alojado, user_id
-- de las dos tablas config_* tiene como DEFAULT un identificador fijo. Aquí se
-- omite ese valor porque el repositorio es público.

CREATE TABLE public.config_gastos_fijos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  nombre text NOT NULL,
  monto numeric DEFAULT 0,
  tipo_de_gasto text,
  gastos_con_tarjeta text,
  cuotas text,
  prioridad text DEFAULT 'Media'::text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT config_gastos_fijos_pkey PRIMARY KEY (id)
);

CREATE TABLE public.config_ingresos_fijos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  nombre text NOT NULL,
  monto numeric DEFAULT 0,
  tipo_de_ingreso text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT config_ingresos_fijos_pkey PRIMARY KEY (id)
);
