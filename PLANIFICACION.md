# PLANIFICACION - App Finanzas Personales

## 1. DIAGNÓSTICO ACTUAL

### Base de datos Supabase (estado actual)
- Proyecto: `finanzas_personales_proyect` (ID: qfndketayxgvtjhssfmi)
- 2 tablas unificadas: `gastos` (40 filas), `ingresos` (8 filas)
- Gastos: fechas 2026-01-13 a 2026-02-19, 24 con tarjeta de crédito
- 21 gastos fijos ($4.516.761) + 19 variables ($2.864.100)
- 4 ingresos fijos ($5.216.579) + 4 variables ($2.950.000)
- RLS desactivado
- User ID único: `f47ac10b-58cc-4372-a567-0e02b2c3d479`
- Faltan tablas: categorias_gasto, categorias_ingreso, tarjetas, periodos

### Categorías existentes en los datos
**Tipos de gasto (13):** Ayudas, Crédito rotativo, Deuda, Educación, Gustos,
Manutención Luana, Mercado, Regalos, Salidas, Salud, Servicios, Suscripciones, Transporte

**Tipos de ingreso (2):** Ayudas, Sueldo

**Tarjetas usadas:** Tarjeta de crédito Davivienda, Tarjeta crédito Nu

---

## 2. CONCEPTO CLAVE: PERÍODOS MENSUALES Y CORTE DE TARJETA

### 2.1 Lógica de períodos mensuales

La app se organiza por **mes calendario** para hacer el balance ingreso vs gasto.
- Cada mes es un período independiente con sus propios ingresos y gastos.
- Un nuevo mes se **inicia automáticamente** cuando se registra el primer gasto o ingreso con fecha de ese nuevo mes.
- Al iniciar un nuevo mes, se **duplican automáticamente** todos los gastos fijos e ingresos fijos del mes anterior, marcados como no pagados/no recibidos.
- Los gastos e ingresos **variables** se ingresan manualmente cada mes.

### 2.2 Lógica de corte de tarjeta de crédito

Los cortes de tarjeta ocurren alrededor del **día 15 de cada mes**. Esto genera una lógica especial:

| Fecha del gasto con tarjeta | Se cobra en el mes de... |
|---|---|
| 1 al 15 del mes actual | Mes actual |
| 16 al último día del mes | Mes siguiente |

**Ejemplo:** Si estamos en febrero y hago un gasto con tarjeta el 20 de febrero, ese gasto se suma a los gastos de **marzo** (porque el corte ya pasó).

### 2.3 Secciones del dashboard por mes

Cada mes muestra:

```
MES: Marzo 2026
├── BALANCE GENERAL
│   ├── Total Ingresos (fijos + variables del mes)
│   ├── Total Gastos (fijos + variables del mes, SIN tarjeta)
│   ├── Total Gastos Tarjeta (gastos que aplican a este mes por corte)
│   ├── Total General de Gastos (gastos normales + gastos tarjeta)
│   └── Balance = Ingresos - Total General de Gastos
│
├── SECCIÓN: Gastos del Mes (sin tarjeta)
│   ├── Gastos fijos (duplicados automáticamente)
│   └── Gastos variables (ingresados manualmente)
│
├── SECCIÓN: Gastos con Tarjeta (separado)
│   ├── Gastos tarjeta del 1-15 de este mes (cobro este mes)
│   └── Gastos tarjeta del 16-último del mes anterior (cobro este mes)
│   (Nota: gastos tarjeta del 16-último de ESTE mes se verán en el mes siguiente)
│
└── SECCIÓN: Ingresos del Mes
    ├── Ingresos fijos (duplicados automáticamente)
    └── Ingresos variables (ingresados manualmente)
```

---

## 3. REESTRUCTURACIÓN DE BASE DE DATOS (BACKEND)

### 3.1 Nuevas tablas propuestas

```
TABLA: periodos (control de meses activos)
├── id              UUID (PK, auto)
├── user_id         UUID (FK → auth.users)
├── anio            INT (ej: 2026)
├── mes             INT (ej: 3 para marzo)
├── estado          TEXT ('activo' | 'cerrado')
├── created_at      TIMESTAMPTZ (auto)
└── UNIQUE(user_id, anio, mes)

TABLA: gastos
├── id              UUID (PK, auto)
├── user_id         UUID (FK → auth.users)
├── nombre          TEXT
├── monto           NUMERIC DEFAULT 0
├── tipo_de_gasto   TEXT (categoría)
├── gasto_fijo_variable  TEXT ('Fijo' | 'Variable')
├── gastos_con_tarjeta   TEXT (nombre tarjeta o NULL)
├── cuotas          TEXT (info de cuotas si aplica)
├── prioridad       TEXT ('Alta' | 'Media' | 'Baja')
├── recaudado_pagado BOOLEAN DEFAULT false
├── fecha_gasto     DATE (fecha real del gasto)
├── mes_periodo     INT (mes al que se asigna para el balance)
├── anio_periodo    INT (año al que se asigna para el balance)
├── es_duplicado    BOOLEAN DEFAULT false (si fue creado por auto-duplicación)
├── created_at      TIMESTAMPTZ (auto)
└── updated_at      TIMESTAMPTZ (auto)

TABLA: ingresos
├── id              UUID (PK, auto)
├── user_id         UUID (FK → auth.users)
├── nombre          TEXT
├── monto           NUMERIC DEFAULT 0
├── tipo_de_ingreso TEXT (categoría)
├── ingreso_fijo_variable TEXT ('Fijo' | 'Variable')
├── recaudado_pagado BOOLEAN DEFAULT false
├── fecha_ingreso   DATE
├── mes_periodo     INT (mes al que pertenece)
├── anio_periodo    INT (año al que pertenece)
├── es_duplicado    BOOLEAN DEFAULT false
├── created_at      TIMESTAMPTZ (auto)
└── updated_at      TIMESTAMPTZ (auto)

TABLA: categorias_gasto
├── id              UUID (PK, auto)
├── user_id         UUID (FK → auth.users)
├── nombre          TEXT UNIQUE
├── color           TEXT (hex color para gráficos)
├── icono           TEXT (emoji o nombre icono)
└── activa          BOOLEAN

TABLA: categorias_ingreso
├── id              UUID (PK, auto)
├── user_id         UUID (FK → auth.users)
├── nombre          TEXT UNIQUE
├── color           TEXT
├── icono           TEXT
└── activa          BOOLEAN

TABLA: tarjetas
├── id              UUID (PK, auto)
├── user_id         UUID (FK → auth.users)
├── nombre          TEXT (ej: "Tarjeta crédito Nu")
├── tipo            TEXT ('Crédito' | 'Débito')
├── banco           TEXT (ej: "Nu", "Davivienda")
├── dia_corte       INT DEFAULT 15 (día de corte, configurable)
└── activa          BOOLEAN
```

### 3.2 Campo `mes_periodo` / `anio_periodo` — Lógica de asignación

Al crear un gasto, el sistema calcula automáticamente `mes_periodo` y `anio_periodo`:

```
FUNCION calcularPeriodo(fecha_gasto, es_tarjeta, dia_corte = 15):
    año = fecha_gasto.año
    mes = fecha_gasto.mes

    SI es_tarjeta Y fecha_gasto.dia > dia_corte:
        // Después del corte → se cobra el mes siguiente
        mes = mes + 1
        SI mes > 12:
            mes = 1
            año = año + 1

    RETORNAR { mes_periodo: mes, anio_periodo: año }
```

**Ejemplos:**
- Gasto normal 20 feb → periodo: febrero 2026
- Gasto tarjeta 10 feb → periodo: febrero 2026 (antes del corte)
- Gasto tarjeta 20 feb → periodo: **marzo** 2026 (después del corte)

### 3.3 Auto-duplicación de fijos al iniciar nuevo mes

```
FUNCION iniciarNuevoMes(user_id, nuevo_anio, nuevo_mes):
    // 1. Verificar que el período no exista ya
    SI existePeriodo(user_id, nuevo_anio, nuevo_mes):
        RETORNAR "Período ya existe"

    // 2. Obtener mes anterior
    { anio_ant, mes_ant } = mesAnterior(nuevo_anio, nuevo_mes)

    // 3. Crear el período
    INSERT INTO periodos (user_id, anio, mes, estado) VALUES (...)

    // 4. Duplicar gastos fijos del mes anterior
    INSERT INTO gastos (user_id, nombre, monto, tipo_de_gasto,
        gasto_fijo_variable, gastos_con_tarjeta, cuotas, prioridad,
        recaudado_pagado, fecha_gasto, mes_periodo, anio_periodo, es_duplicado)
    SELECT user_id, nombre, monto, tipo_de_gasto,
        gasto_fijo_variable, gastos_con_tarjeta, cuotas, prioridad,
        false,  -- no pagado
        NULL,   -- sin fecha específica aún
        nuevo_mes, nuevo_anio, true
    FROM gastos
    WHERE user_id = user_id
      AND mes_periodo = mes_ant AND anio_periodo = anio_ant
      AND gasto_fijo_variable = 'Fijo'
      AND es_duplicado = false OR es_duplicado = true  -- duplicar todos los fijos

    // 5. Duplicar ingresos fijos del mes anterior
    INSERT INTO ingresos (...)
    SELECT ... FROM ingresos
    WHERE ... AND ingreso_fijo_variable = 'Fijo'

    RETORNAR "Nuevo mes iniciado con fijos duplicados"
```

### 3.4 Migración de datos existentes

```sql
-- PASO 1: Agregar columnas nuevas a tablas existentes
ALTER TABLE gastos ADD COLUMN IF NOT EXISTS mes_periodo INT;
ALTER TABLE gastos ADD COLUMN IF NOT EXISTS anio_periodo INT;
ALTER TABLE gastos ADD COLUMN IF NOT EXISTS es_duplicado BOOLEAN DEFAULT false;

ALTER TABLE ingresos ADD COLUMN IF NOT EXISTS mes_periodo INT;
ALTER TABLE ingresos ADD COLUMN IF NOT EXISTS anio_periodo INT;
ALTER TABLE ingresos ADD COLUMN IF NOT EXISTS es_duplicado BOOLEAN DEFAULT false;

-- PASO 2: Calcular mes_periodo para gastos existentes
-- Gastos SIN tarjeta: mes_periodo = mes de la fecha
UPDATE gastos
SET mes_periodo = EXTRACT(MONTH FROM fecha_gasto),
    anio_periodo = EXTRACT(YEAR FROM fecha_gasto)
WHERE gastos_con_tarjeta IS NULL;

-- Gastos CON tarjeta: aplicar lógica de corte (día 15)
UPDATE gastos
SET mes_periodo = CASE
        WHEN EXTRACT(DAY FROM fecha_gasto) > 15
        THEN CASE WHEN EXTRACT(MONTH FROM fecha_gasto) = 12 THEN 1
             ELSE EXTRACT(MONTH FROM fecha_gasto) + 1 END
        ELSE EXTRACT(MONTH FROM fecha_gasto)
    END,
    anio_periodo = CASE
        WHEN EXTRACT(DAY FROM fecha_gasto) > 15 AND EXTRACT(MONTH FROM fecha_gasto) = 12
        THEN EXTRACT(YEAR FROM fecha_gasto) + 1
        ELSE EXTRACT(YEAR FROM fecha_gasto)
    END
WHERE gastos_con_tarjeta IS NOT NULL;

-- PASO 3: Calcular mes_periodo para ingresos
UPDATE ingresos
SET mes_periodo = EXTRACT(MONTH FROM fecha_ingreso),
    anio_periodo = EXTRACT(YEAR FROM fecha_ingreso);

-- PASO 4: Crear tabla periodos
CREATE TABLE periodos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    anio INT NOT NULL,
    mes INT NOT NULL,
    estado TEXT DEFAULT 'activo' CHECK (estado IN ('activo', 'cerrado')),
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(user_id, anio, mes)
);

-- PASO 5: Crear períodos para meses existentes
INSERT INTO periodos (user_id, anio, mes)
SELECT DISTINCT user_id, anio_periodo, mes_periodo
FROM gastos WHERE anio_periodo IS NOT NULL
UNION
SELECT DISTINCT user_id, anio_periodo, mes_periodo
FROM ingresos WHERE anio_periodo IS NOT NULL;

-- PASO 6: Crear tablas de categorías y tarjetas
CREATE TABLE categorias_gasto (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    nombre TEXT,
    color TEXT DEFAULT '#666666',
    icono TEXT DEFAULT '📌',
    activa BOOLEAN DEFAULT true,
    UNIQUE(user_id, nombre)
);

CREATE TABLE categorias_ingreso (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    nombre TEXT,
    color TEXT DEFAULT '#666666',
    icono TEXT DEFAULT '💰',
    activa BOOLEAN DEFAULT true,
    UNIQUE(user_id, nombre)
);

CREATE TABLE tarjetas (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    nombre TEXT,
    tipo TEXT CHECK (tipo IN ('Crédito', 'Débito')),
    banco TEXT,
    dia_corte INT DEFAULT 15,
    activa BOOLEAN DEFAULT true
);

-- PASO 7: Poblar categorías desde datos existentes
INSERT INTO categorias_gasto (user_id, nombre)
SELECT DISTINCT user_id, tipo_de_gasto FROM gastos WHERE tipo_de_gasto IS NOT NULL;

INSERT INTO categorias_ingreso (user_id, nombre)
SELECT DISTINCT user_id, tipo_de_ingreso FROM ingresos WHERE tipo_de_ingreso IS NOT NULL;

-- PASO 8: Poblar tarjetas desde datos existentes
INSERT INTO tarjetas (user_id, nombre, tipo, banco)
SELECT DISTINCT user_id, gastos_con_tarjeta, 'Crédito',
    CASE WHEN gastos_con_tarjeta ILIKE '%nu%' THEN 'Nu'
         WHEN gastos_con_tarjeta ILIKE '%davivienda%' THEN 'Davivienda'
         ELSE 'Otro' END
FROM gastos WHERE gastos_con_tarjeta IS NOT NULL;

-- PASO 9: Crear índices
CREATE INDEX idx_gastos_periodo ON gastos(anio_periodo, mes_periodo);
CREATE INDEX idx_gastos_user ON gastos(user_id);
CREATE INDEX idx_gastos_fecha ON gastos(fecha_gasto);
CREATE INDEX idx_ingresos_periodo ON ingresos(anio_periodo, mes_periodo);
CREATE INDEX idx_ingresos_user ON ingresos(user_id);

-- PASO 10: Habilitar RLS
ALTER TABLE gastos ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingresos ENABLE ROW LEVEL SECURITY;
ALTER TABLE periodos ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorias_gasto ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorias_ingreso ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarjetas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "usuarios ven sus datos" ON gastos FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "usuarios ven sus datos" ON ingresos FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "usuarios ven sus datos" ON periodos FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "usuarios ven sus datos" ON categorias_gasto FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "usuarios ven sus datos" ON categorias_ingreso FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "usuarios ven sus datos" ON tarjetas FOR ALL USING (auth.uid() = user_id);
```

---

## 4. FUNCIONES RPC SUPABASE

### 4.1 Función: Iniciar nuevo mes con duplicación automática

```sql
CREATE OR REPLACE FUNCTION iniciar_nuevo_mes(
    p_user_id UUID, p_anio INT, p_mes INT
) RETURNS TEXT AS $$
DECLARE
    v_anio_ant INT;
    v_mes_ant INT;
    v_existe BOOLEAN;
BEGIN
    -- Verificar si el período ya existe
    SELECT EXISTS(
        SELECT 1 FROM periodos WHERE user_id = p_user_id AND anio = p_anio AND mes = p_mes
    ) INTO v_existe;

    IF v_existe THEN
        RETURN 'Período ya existe';
    END IF;

    -- Calcular mes anterior
    IF p_mes = 1 THEN
        v_mes_ant := 12; v_anio_ant := p_anio - 1;
    ELSE
        v_mes_ant := p_mes - 1; v_anio_ant := p_anio;
    END IF;

    -- Crear período
    INSERT INTO periodos (user_id, anio, mes) VALUES (p_user_id, p_anio, p_mes);

    -- Duplicar gastos fijos del mes anterior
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

    -- Duplicar ingresos fijos del mes anterior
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
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.2 Función: Balance mensual (con gastos tarjeta separados)

```sql
CREATE OR REPLACE FUNCTION balance_mensual(p_anio INT, p_mes INT)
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
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND user_id = auth.uid()), 0) AS total_ingresos,

        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND gastos_con_tarjeta IS NULL
            AND user_id = auth.uid()), 0) AS total_gastos_sin_tarjeta,

        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND gastos_con_tarjeta IS NOT NULL
            AND user_id = auth.uid()), 0) AS total_gastos_tarjeta,

        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND user_id = auth.uid()), 0) AS total_gastos,

        COALESCE((SELECT SUM(monto) FROM ingresos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND user_id = auth.uid()), 0)
        - COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND user_id = auth.uid()), 0) AS balance,

        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND gasto_fijo_variable = 'Fijo'
            AND user_id = auth.uid()), 0) AS gastos_fijos,

        COALESCE((SELECT SUM(monto) FROM gastos
            WHERE anio_periodo = p_anio AND mes_periodo = p_mes
            AND gasto_fijo_variable = 'Variable'
            AND user_id = auth.uid()), 0) AS gastos_variables;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.3 Función: Gastos por categoría

```sql
CREATE OR REPLACE FUNCTION gastos_por_categoria(p_anio INT, p_mes INT)
RETURNS TABLE(tipo TEXT, total NUMERIC, cantidad BIGINT) AS $$
BEGIN
    RETURN QUERY
    SELECT tipo_de_gasto, SUM(monto), COUNT(*)
    FROM gastos
    WHERE anio_periodo = p_anio AND mes_periodo = p_mes
      AND user_id = auth.uid()
    GROUP BY tipo_de_gasto
    ORDER BY SUM(monto) DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## 5. CONEXIÓN SUPABASE ↔ FRONTEND (pseudocódigo)

### 5.1 Inicialización del cliente Supabase

```
IMPORTAR createClient DESDE '@supabase/supabase-js'

CONSTANTES:
    SUPABASE_URL = 'https://qfndketayxgvtjhssfmi.supabase.co'
    SUPABASE_ANON_KEY = '<clave_publica>'

supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
```

### 5.2 Módulo de Autenticación

```
FUNCION iniciarSesion(email, password):
    resultado = ESPERAR supabase.auth.signInWithPassword({ email, password })
    SI resultado.error: MOSTRAR error
    SINO: GUARDAR sesión, REDIRIGIR a dashboard

FUNCION cerrarSesion():
    ESPERAR supabase.auth.signOut()
    REDIRIGIR a login

FUNCION obtenerUsuarioActual():
    sesion = ESPERAR supabase.auth.getSession()
    RETORNAR sesion.data.session?.user O null

supabase.auth.onAuthStateChange((evento, sesion) => {
    SI evento == 'SIGNED_IN': cargarDashboard()
    SI evento == 'SIGNED_OUT': mostrarLogin()
})
```

### 5.3 Módulo CRUD Gastos (con lógica de período)

```
FUNCION crearGasto(datosGasto):
    // Calcular período automáticamente
    esTarjeta = datosGasto.tarjeta != null
    dia_corte = obtenerDiaCorte(datosGasto.tarjeta) // default 15
    { mes_periodo, anio_periodo } = calcularPeriodo(
        datosGasto.fecha, esTarjeta, dia_corte
    )

    // Verificar si el período existe, si no → iniciar nuevo mes
    SI NO existePeriodo(anio_periodo, mes_periodo):
        ESPERAR supabase.rpc('iniciar_nuevo_mes', {
            p_user_id: usuario.id,
            p_anio: anio_periodo,
            p_mes: mes_periodo
        })

    // Insertar el gasto
    resultado = ESPERAR supabase
        .from('gastos')
        .insert({
            nombre: datosGasto.nombre,
            monto: datosGasto.monto,
            tipo_de_gasto: datosGasto.tipo,
            gasto_fijo_variable: datosGasto.fijoVariable,
            gastos_con_tarjeta: datosGasto.tarjeta,
            cuotas: datosGasto.cuotas,
            prioridad: datosGasto.prioridad,
            recaudado_pagado: false,
            fecha_gasto: datosGasto.fecha,
            mes_periodo: mes_periodo,
            anio_periodo: anio_periodo
        })
        .select()

    RETORNAR resultado

FUNCION obtenerGastosMensuales(anio, mes):
    resultado = ESPERAR supabase
        .from('gastos')
        .select('*')
        .eq('anio_periodo', anio)
        .eq('mes_periodo', mes)
        .order('fecha_gasto', { ascending: false })
    RETORNAR resultado.data

FUNCION obtenerGastosTarjetaMes(anio, mes):
    // Gastos con tarjeta asignados a este período
    resultado = ESPERAR supabase
        .from('gastos')
        .select('*')
        .eq('anio_periodo', anio)
        .eq('mes_periodo', mes)
        .not('gastos_con_tarjeta', 'is', null)
        .order('fecha_gasto', { ascending: false })
    RETORNAR resultado.data

FUNCION obtenerGastosSinTarjetaMes(anio, mes):
    resultado = ESPERAR supabase
        .from('gastos')
        .select('*')
        .eq('anio_periodo', anio)
        .eq('mes_periodo', mes)
        .is('gastos_con_tarjeta', null)
        .order('fecha_gasto', { ascending: false })
    RETORNAR resultado.data
```

### 5.4 Módulo CRUD Ingresos

```
FUNCION crearIngreso(datosIngreso):
    mes_periodo = EXTRACT MES de datosIngreso.fecha
    anio_periodo = EXTRACT AÑO de datosIngreso.fecha

    // Verificar si el período existe, si no → iniciar nuevo mes
    SI NO existePeriodo(anio_periodo, mes_periodo):
        ESPERAR supabase.rpc('iniciar_nuevo_mes', { ... })

    resultado = ESPERAR supabase
        .from('ingresos')
        .insert({
            nombre, monto, tipo_de_ingreso, ingreso_fijo_variable,
            recaudado_pagado: false, fecha_ingreso,
            mes_periodo, anio_periodo
        })
        .select()
    RETORNAR resultado

FUNCION obtenerIngresosMensuales(anio, mes):
    resultado = ESPERAR supabase
        .from('ingresos')
        .select('*')
        .eq('anio_periodo', anio)
        .eq('mes_periodo', mes)
        .order('fecha_ingreso', { ascending: false })
    RETORNAR resultado.data
```

### 5.5 Módulo de Períodos

```
FUNCION obtenerPeriodos():
    resultado = ESPERAR supabase
        .from('periodos')
        .select('*')
        .order('anio', { ascending: false })
        .order('mes', { ascending: false })
    RETORNAR resultado.data

FUNCION obtenerPeriodoActual():
    periodos = obtenerPeriodos()
    RETORNAR periodos[0] // El más reciente
```

### 5.6 Módulo de Consultas para Gráficos

```
FUNCION obtenerGastosPorCategoria(anio, mes):
    resultado = ESPERAR supabase.rpc('gastos_por_categoria', {
        p_anio: anio, p_mes: mes
    })
    RETORNAR resultado.data

FUNCION obtenerBalanceMensual(anio, mes):
    resultado = ESPERAR supabase.rpc('balance_mensual', {
        p_anio: anio, p_mes: mes
    })
    RETORNAR resultado.data[0]

FUNCION obtenerTendencia6Meses():
    PARA CADA mes EN ultimos6Meses:
        balances.push(obtenerBalanceMensual(mes.anio, mes.mes))
    RETORNAR balances
```

---

## 6. ESTRUCTURA DEL FRONTEND

### 6.1 Estructura de archivos

```
App/
├── index.html              ← Entry point (login + dashboard)
├── css/
│   ├── styles.css          ← Estilos globales
│   ├── dashboard.css       ← Estilos del dashboard
│   └── components.css      ← Estilos de componentes (modales, cards)
├── js/
│   ├── config.js           ← URL y keys de Supabase
│   ├── supabase.js         ← Cliente Supabase + auth
│   ├── gastos.js           ← CRUD gastos (con lógica de período/corte)
│   ├── ingresos.js         ← CRUD ingresos (con lógica de período)
│   ├── periodos.js         ← Gestión de períodos mensuales
│   ├── categorias.js       ← Gestión de categorías
│   ├── graficos.js         ← Lógica Chart.js
│   ├── dashboard.js        ← Orquestador principal
│   └── utils.js            ← Formateo moneda, fechas, helpers
└── assets/
    └── icons/
```

### 6.2 Pantallas y componentes

```
PANTALLA: Login
├── Formulario email + password
├── Botón iniciar sesión
└── Mensaje de error

PANTALLA: Dashboard (principal)
├── HEADER
│   ├── Logo/Título "Finanzas Personales"
│   ├── Selector de período (dropdown con meses disponibles)
│   └── Botón cerrar sesión
│
├── RESUMEN CARDS (fila superior)
│   ├── Card "Total Ingresos"         → verde
│   ├── Card "Gastos (sin tarjeta)"   → naranja
│   ├── Card "Gastos Tarjeta"         → azul
│   ├── Card "Total Gastos"           → rojo
│   └── Card "Balance"               → verde/rojo según +/-
│
├── SECCION GRAFICOS (fila media)
│   ├── Gráfico Barras: gastos por categoría
│   ├── Gráfico Donut: tarjeta vs efectivo
│   └── Gráfico Donut: fijo vs variable
│
├── SECCION: GASTOS DEL MES (sin tarjeta)
│   ├── Sub-sección: Gastos Fijos (auto-duplicados, editables)
│   ├── Sub-sección: Gastos Variables (manuales)
│   ├── Botón "+ Nuevo Gasto"
│   └── Acciones: editar, eliminar, marcar pagado
│
├── SECCION: GASTOS CON TARJETA (separada)
│   ├── Indicador visual: "Corte: día 15"
│   ├── Lista gastos tarjeta que aplican a este mes
│   ├── Etiqueta por cada gasto: tarjeta usada, fecha real
│   ├── Botón "+ Nuevo Gasto Tarjeta"
│   └── Acciones: editar, eliminar, marcar pagado
│
├── SECCION: INGRESOS DEL MES
│   ├── Sub-sección: Ingresos Fijos (auto-duplicados)
│   ├── Sub-sección: Ingresos Variables (manuales)
│   ├── Botón "+ Nuevo Ingreso"
│   └── Acciones: editar, eliminar, marcar recibido
│
├── MODAL: Crear/Editar Gasto
│   ├── Campo: nombre (text)
│   ├── Campo: monto (number)
│   ├── Select: tipo de gasto (desde categorias_gasto)
│   ├── Select: fijo/variable
│   ├── Select: tarjeta (desde tabla tarjetas, o "Sin tarjeta")
│   ├── Campo: cuotas (text, opcional)
│   ├── Select: prioridad (Alta/Media/Baja)
│   ├── Campo: fecha (date picker)
│   ├── Info calculada: "Este gasto se asignará al mes: [X]"
│   └── Botones: Guardar / Cancelar
│
└── MODAL: Crear/Editar Ingreso
    ├── Campo: nombre, monto, fecha
    ├── Select: tipo de ingreso, fijo/variable
    └── Botones: Guardar / Cancelar
```

### 6.3 Pseudocódigo del flujo principal (dashboard.js)

```
AL CARGAR PAGINA:
    usuario = obtenerUsuarioActual()
    SI usuario == null: MOSTRAR login, SALIR

    periodos = obtenerPeriodos()
    periodoActual = periodos[0] // más reciente
    cargarDashboard(periodoActual)

FUNCION cargarDashboard(periodo):
    { anio, mes } = periodo

    // 1. Obtener datos en paralelo
    [gastosSinTarjeta, gastosTarjeta, ingresos, balance] = ESPERAR Promise.all([
        obtenerGastosSinTarjetaMes(anio, mes),
        obtenerGastosTarjetaMes(anio, mes),
        obtenerIngresosMensuales(anio, mes),
        obtenerBalanceMensual(anio, mes)
    ])

    // 2. Actualizar cards de resumen
    actualizarCard('total-ingresos', balance.total_ingresos)
    actualizarCard('gastos-sin-tarjeta', balance.total_gastos_sin_tarjeta)
    actualizarCard('gastos-tarjeta', balance.total_gastos_tarjeta)
    actualizarCard('total-gastos', balance.total_gastos)
    actualizarCard('balance', balance.balance)

    // 3. Renderizar gráficos
    todosLosGastos = [...gastosSinTarjeta, ...gastosTarjeta]
    renderizarGraficos(todosLosGastos)

    // 4. Renderizar secciones separadas
    renderizarSeccionGastos(gastosSinTarjeta)
    renderizarSeccionGastosTarjeta(gastosTarjeta)
    renderizarSeccionIngresos(ingresos)

// Navegación entre períodos
CUANDO usuario cambia período en selector:
    cargarDashboard(nuevoPeriodo)
```

### 6.4 Pseudocódigo de gráficos (graficos.js)

```
FUNCION renderizarGraficos(gastos):
    renderizarGraficoBarrasCategorias(gastos)
    renderizarGraficoPastelTarjetas(gastos)
    renderizarGraficoFijoVariable(gastos)

FUNCION renderizarGraficoBarrasCategorias(gastos):
    agrupados = agruparPor(gastos, 'tipo_de_gasto', sumar 'monto')
    CREAR Chart tipo 'bar' con datos agrupados

FUNCION renderizarGraficoPastelTarjetas(gastos):
    conTarjeta = SUMAR donde gastos_con_tarjeta != null
    sinTarjeta = SUMAR donde gastos_con_tarjeta == null
    CREAR Chart tipo 'doughnut'

FUNCION renderizarGraficoFijoVariable(gastos):
    fijos = SUMAR donde gasto_fijo_variable == 'Fijo'
    variables = SUMAR donde gasto_fijo_variable == 'Variable'
    CREAR Chart tipo 'doughnut'
```

### 6.5 Utilidades (utils.js)

```
FUNCION formatearMoneda(valor):
    RETORNAR Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' })
    // "$350.000"

FUNCION formatearFecha(fecha):
    RETORNAR Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
    // "13 ene 2026"

FUNCION nombreMes(mes):
    meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
             'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
    RETORNAR meses[mes - 1]

FUNCION calcularPeriodo(fecha, esTarjeta, diaCorte = 15):
    anio = fecha.getFullYear()
    mes = fecha.getMonth() + 1
    dia = fecha.getDate()

    SI esTarjeta Y dia > diaCorte:
        mes = mes + 1
        SI mes > 12: mes = 1, anio = anio + 1

    RETORNAR { mes_periodo: mes, anio_periodo: anio }
```

---

## 7. ORDEN DE IMPLEMENTACIÓN

### Fase 1: Backend — Migración y nuevas estructuras ✅ COMPLETADA
1. ✅ Agregar columnas `mes_periodo`, `anio_periodo`, `es_duplicado` a gastos e ingresos
2. ✅ Migrar datos existentes calculando `mes_periodo` con lógica de corte
3. ✅ Crear tabla `periodos` y poblar con meses existentes (Ene 2026, Feb 2026)
4. ✅ Crear tablas `categorias_gasto` (13), `categorias_ingreso` (2), `tarjetas` (2)
5. ✅ Poblar categorías y tarjetas desde datos existentes
6. ✅ Crear índices
7. ✅ Crear funciones RPC: `iniciar_nuevo_mes`, `balance_mensual`, `gastos_por_categoria`
8. ⏭️ RLS — Pospuesto para después del deploy (no necesario en pruebas)
9. ✅ Verificar datos migrados

### Fase 2: Frontend Base — Dashboard directo (sin login)
10. Crear estructura HTML (index.html con layout del dashboard)
11. Crear estilos CSS (responsive, tema oscuro/claro)
12. Configurar cliente Supabase (config.js, supabase.js) — user_id hardcodeado para pruebas

### Fase 3: CRUD + Lógica de Períodos
13. Módulo periodos.js (gestión de períodos, selector)
14. Módulo gastos.js (CRUD con cálculo automático de período/corte)
15. Módulo ingresos.js (CRUD con período)
16. Lógica de auto-duplicación al iniciar nuevo mes
17. Renderizado de tablas separadas (gastos normales / gastos tarjeta / ingresos)
18. Modales de crear/editar con info de período calculado
19. Acciones en fila (editar, eliminar, marcar pagado/recibido)

### Fase 4: Dashboard + Gráficos
20. Cards de resumen (ingresos, gastos sin tarjeta, gastos tarjeta, total, balance)
21. Gráfico de barras por categoría
22. Gráfico donut tarjeta vs efectivo
23. Gráfico donut fijo vs variable
24. Navegación entre períodos

### Fase 5: Deploy
25. Configurar Docker + Nginx en VPS Hostinger
26. SSL con Let's Encrypt
27. Deploy final

### Fase 6: Secundario (post-deploy)
28. Implementar autenticación (login/logout con Supabase Auth)
29. Pantalla de login (formulario email + password)
30. Reemplazar user_id hardcodeado por auth.uid()
31. Habilitar RLS en todas las tablas
32. Crear policies de seguridad por usuario
