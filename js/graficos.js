let chartCategorias = null;
let chartTarjetaVsEfectivo = null;
let chartFijoVariable = null;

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
    const cat = g.tipo_de_gasto || 'Sin categoria';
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
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => formatearMoneda(c.raw),
          },
        },
      },
      scales: {
        y: {
          ticks: {
            callback: (v) => formatearMoneda(v),
          },
          grid: { color: 'rgba(255,255,255,0.06)' },
        },
        x: {
          grid: { display: false },
          ticks: { maxRotation: 45 },
        },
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
    type: 'doughnut',
    data: {
      labels: ['Con Tarjeta', 'Efectivo/Otro'],
      datasets: [{
        data: [conTarjeta, sinTarjeta],
        backgroundColor: ['#3B82F6', '#22C55E'],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: {
            label: (c) => `${c.label}: ${formatearMoneda(c.raw)}`,
          },
        },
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
        backgroundColor: ['#8B5CF6', '#F97316'],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: {
            label: (c) => `${c.label}: ${formatearMoneda(c.raw)}`,
          },
        },
      },
    },
  });
}
