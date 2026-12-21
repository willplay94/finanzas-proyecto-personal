// Formato monetario del proyecto: peso colombiano (COP) sin decimales.
// Porta fielmente formatearMoneda() de js/utils.js (legacy).
export function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(valor || 0)
}

// Versión corta para ejes/etiquetas de gráficos (k, M, B).
// Porta fielmente formatearMonedaCorta() de js/utils.js (legacy).
export function formatearMonedaCorta(valor: number): string {
  const n = Math.round(Number(valor) || 0)
  const signo = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1e9) return signo + '$' + (abs / 1e9).toFixed(1).replace('.', ',') + 'B'
  if (abs >= 1e6)
    return signo + '$' + (abs / 1e6).toFixed(abs % 1e6 === 0 ? 0 : 1).replace('.', ',') + 'M'
  if (abs >= 1e3) return signo + '$' + Math.round(abs / 1e3) + 'k'
  return formatearMoneda(n)
}

// Formato de presentación de porcentajes en es-CO (coma decimal). Solo presentación:
// no cambia ningún cálculo. `valor` ya viene en porcentaje (12,5 = 12,5 %).
export function formatearPorcentaje(valor: number, decimales = 1): string {
  return `${new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(valor)}%`
}
