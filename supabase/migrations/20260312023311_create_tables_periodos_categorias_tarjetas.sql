
CREATE TABLE periodos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    anio INT NOT NULL,
    mes INT NOT NULL,
    estado TEXT DEFAULT 'activo' CHECK (estado IN ('activo', 'cerrado')),
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(user_id, anio, mes)
);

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
