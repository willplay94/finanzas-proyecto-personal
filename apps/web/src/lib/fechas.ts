// Porte de formatearFecha() en js/utils.js (legacy): es-CO,
// "13 ene 2026". Recibe fechas ISO de texto (YYYY-MM-DD).
export function formatearFecha(fecha: string | null): string {
  if (!fecha) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(fecha + 'T00:00:00'))
}

// Porte de formatearFechaHoraCorta() en js/usuarios-page.js.
export function formatearFechaHoraCorta(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
