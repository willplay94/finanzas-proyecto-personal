// ==================== Charts (paleta Obsidian + Azul) ====================

let chartCategorias = null;
let chartTarjetaVsEfectivo = null;
let chartFijoVariable = null;

const CHART_PALETTE = {
  blue:     '#3B82F6',
  blueDeep: '#1D4ED8',
  blueIce:  '#93C5FD',
  green:    '#10B981',
  red:      '#F43F5E',
  orange:   '#F59E0B',
  purple:   '#A78BFA',
  muted:    '#52525B',
};

// Defaults work for both dark and light modes (mid-gray reads on both backgrounds).
if (window.Chart) {
  Chart.defaults.color = '#71717A';
  Chart.defaults.borderColor = 'rgba(127,127,127,0.16)';
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 11;
}

function mostrarChartVacio(ctx, mensaje = 'No hay datos para este periodo') {
  const container = ctx.parentElement;
  ctx.style.display = 'none';
  let emptyEl = container.querySelector('.chart-empty');
  if (!emptyEl) {
    emptyEl = document.createElement('p');
    emptyEl.className = 'chart-empty empty-msg';
    container.appendChild(emptyEl);
  }
  emptyEl.textContent = mensaje;
  emptyEl.style.display = '';
}

function ocultarChartVacio(ctx) {
  ctx.style.display = '';
  const emptyEl = ctx.parentElement.querySelector('.chart-empty');
  if (emptyEl) emptyEl.style.display = 'none';
}

function renderizarGraficos(gastos) {
  renderizarGraficoBarrasCategorias(gastos);
  renderizarGraficoTarjetaVsEfectivo(gastos);
  renderizarGraficoFijoVariable(gastos);
}

function renderizarGraficoBarrasCategorias(gastos) {
  const ctx = document.getElementById('chart-categorias');
  if (!ctx) return;
  if (chartCategorias) chartCategorias.destroy();

  const agrupados = {};
  gastos.forEach(g => {
    const cat = g.tipo_de_gasto || 'Sin categoría';
    agrupados[cat] = (agrupados[cat] || 0) + Number(g.monto);
  });

  const labels = Object.keys(agrupados);
  const data = Object.values(agrupados);

  if (labels.length === 0) {
    mostrarChartVacio(ctx);
    return;
  }

  ocultarChartVacio(ctx);
  const colors = labels.map((_, i) => colorCategoria(i));

  chartCategorias = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Monto',
        data,
        backgroundColor: colors,
        borderRadius: 6,
        barThickness: 18,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => formatearMoneda(c.parsed.x),
          },
        },
      },
      scales: {
        x: {
          ticks: { callback: (v) => formatearMoneda(v) },
          grid: { color: 'rgba(127,127,127,0.10)' },
        },
        y: { grid: { display: false } },
      },
    },
  });
}

function renderizarGraficoTarjetaVsEfectivo(gastos) {
  const ctx = document.getElementById('chart-tarjeta-efectivo');
  if (!ctx) return;
  if (chartTarjetaVsEfectivo) chartTarjetaVsEfectivo.destroy();

  let conTarjeta = 0;
  let sinTarjeta = 0;

  gastos.forEach(g => {
    if (g.gastos_con_tarjeta) {
      conTarjeta += Number(g.monto);
    } else {
      sinTarjeta += Number(g.monto);
    }
  });

  if (conTarjeta === 0 && sinTarjeta === 0) {
    mostrarChartVacio(ctx);
    return;
  }

  ocultarChartVacio(ctx);
  chartTarjetaVsEfectivo = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Tarjeta', 'Efectivo / Otro'],
      datasets: [{
        data: [conTarjeta, sinTarjeta],
        backgroundColor: [CHART_PALETTE.blue, CHART_PALETTE.blueIce],
        borderRadius: 6,
        barThickness: 38,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => formatearMoneda(c.parsed.x),
          },
        },
      },
      scales: {
        x: {
          grid: { color: 'rgba(127,127,127,0.10)' },
          ticks: { callback: (v) => formatearMoneda(v) },
        },
        y: { grid: { display: false } },
      },
    },
  });
}

function renderizarGraficoFijoVariable(gastos) {
  const ctx = document.getElementById('chart-fijo-variable');
  if (!ctx) return;
  if (chartFijoVariable) chartFijoVariable.destroy();

  let fijos = 0;
  let variables = 0;

  gastos.forEach(g => {
    if (g.gasto_fijo_variable === 'Fijo') {
      fijos += Number(g.monto);
    } else {
      variables += Number(g.monto);
    }
  });

  if (fijos === 0 && variables === 0) {
    mostrarChartVacio(ctx);
    return;
  }

  ocultarChartVacio(ctx);
  chartFijoVariable = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Fijos', 'Variables'],
      datasets: [{
        data: [fijos, variables],
        backgroundColor: [CHART_PALETTE.blue, CHART_PALETTE.purple],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: {
          position: 'right',
          labels: { boxWidth: 8, boxHeight: 8, padding: 10, usePointStyle: true, pointStyle: 'circle' },
        },
        tooltip: {
          callbacks: {
            label: (c) => `${c.label}: ${formatearMoneda(c.raw)}`,
          },
        },
      },
    },
  });
}
