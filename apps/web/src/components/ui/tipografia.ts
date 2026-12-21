// Escala tipográfica del sistema (única fuente de las clases de texto).
// Los componentes de `titulos.tsx` y las primitivas (CardTitle, TableHead)
// consumen estas constantes; las pantallas no repiten cadenas de tamaño.
// Solo tokens de color: nada de paleta arbitraria.
export const tipografia = {
  /** Nivel 1 (h1): una vez por pantalla. */
  pagina: 'text-3xl font-bold leading-tight tracking-tight text-foreground',
  /** Nivel 2 (h2): título de tarjeta o sección. */
  seccion: 'text-xl font-semibold leading-tight tracking-tight text-foreground',
  /** Nivel 3 (h3): grupo dentro de una sección (Fijos, Variables, Otros). */
  grupo: 'text-base font-semibold leading-snug text-foreground',
  /** Overline: cabeceras de tabla, etiquetas de filtros y descripciones de KPI. */
  etiqueta: 'text-xs font-medium uppercase tracking-wide text-muted-foreground',
  /** Cifra clave (KPI). */
  cifra: 'font-mono text-2xl font-semibold leading-tight tabular-nums',
  /** Total general de una tabla (cierre de gastos o ingresos). */
  cifraTotal: 'font-mono text-base font-semibold tabular-nums text-foreground',
  /** Cifra de apoyo, p. ej. el subtotal de un grupo. */
  cifraGrupo: 'font-mono text-sm font-medium tabular-nums text-foreground',
} as const
