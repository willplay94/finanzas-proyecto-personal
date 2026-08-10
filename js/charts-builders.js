/* ============================================================
   charts-builders.js — builders SVG para el dashboard (devuelven strings)
   Portado y endurecido del prototipo "Finanzas Personales Design System".
   Diferencias frente al prototipo:
     - Paleta unificada con el proyecto (incluye teal y yellow).
     - uid() con contador incremental (no Math.random) → IDs estables.
     - TODO texto dinámico se escapa con escaparHTML() (defensiva XSS).
     - fmtCOP delega a formatearMonedaCorta / formatearMoneda de js/utils.js.
     - areaTrend SIN banda decorativa (opts.band ignorado); highlightIdx
       siempre explícito (no default aleatorio).
     - barcode con barras uniformes (sin variación Math.sin).
     - Guardias NaN/empty en cada builder.
   Exporta window.PChart.
   ============================================================ */
(function () {
  'use strict';

  // Paleta unificada del proyecto (consistente con js/graficos.js y utils.js).
  const C = {
    accent:  '#3B82F6',
    deep:    '#1D4ED8',
    ice:     '#93C5FD',
    green:   '#10B981',
    red:     '#F43F5E',
    orange:  '#F59E0B',
    yellow:  '#FACC15',
    purple:  '#A78BFA',
    teal:    '#2DD4BF',
    muted:   '#52525B',
  };

  // Contador incremental para IDs SVG estables dentro de un render.
  let _uidCounter = 0;
  function uid(p) {
    _uidCounter = (_uidCounter + 1) % 1e9;
    return p + _uidCounter.toString(36);
  }

  // Escapa texto dinámico que va dentro de <text> SVG. Reutiliza escaparHTML
  // de js/utils.js si está disponible; si no, aplica un escape mínimo propio.
  function esc(str) {
    if (typeof escaparHTML === 'function') return escaparHTML(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Formatea COP. `short` usa formatearMonedaCorta (k/M/B); si no, formatearMoneda.
  function fmtCOP(n, short) {
    const v = Number(n) || 0;
    if (short && typeof formatearMonedaCorta === 'function') return formatearMonedaCorta(v);
    if (!short && typeof formatearMoneda === 'function') return formatearMoneda(v);
    // Fallback numérico si utils.js no está cargado (no debería ocurrir en prod).
    const r = Math.round(v);
    return '$' + r.toLocaleString('es-CO');
  }

  const scale = (v, lo, hi, a, b) => a + (b - a) * ((v - lo) / ((hi - lo) || 1));
  const isFiniteNum = v => typeof v === 'number' && Number.isFinite(v);

  /* --- smooth path (catmull-rom -> bezier) --- */
  function smooth(points, t) {
    t = t == null ? 0.5 : t;
    if (!points || points.length < 2) return '';
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i - 1] || points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6 * t;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6 * t;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6 * t;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6 * t;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0]} ${p2[1]}`;
    }
    return d;
  }

  function svg(w, h, inner, opts) {
    opts = opts || {};
    const p = opts.vbpad == null ? 0 : opts.vbpad;
    const ariaLabel = opts.ariaLabel || opts.title || '';
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-p} ${-p} ${w + 2 * p} ${h + 2 * p}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(ariaLabel)}">${inner}</svg>`;
    return `<div class="svg-wrap">${svgStr}</div>`;
  }

  /* ============================================================
     1. PILL BARS (horizontal, rounded)
     items: [{label, value, color}]
     ============================================================ */
  function pillBarsH(items, opts) {
    opts = opts || {};
    const safe = (items || []).filter(it => it && isFiniteNum(Number(it.value)));
    if (!safe.length) return svg(360, 40, '<text x="180" y="24" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const W = 360, rowH = 38, padTop = 4;
    const H = safe.length * rowH + padTop;
    const max = Math.max(...safe.map(i => Number(i.value))) * 1.02 || 1;
    const barX = 0, barW = W, bh = 13;
    let rows = '';
    safe.forEach((it, i) => {
      const y = padTop + i * rowH;
      const w = Math.max(scale(Number(it.value), 0, max, 0, barW), 8);
      const titleText = `${esc(it.label)}: ${esc(fmtCOP(it.value))}`;
      rows += `
        <g transform="translate(0,${y})">
          <text x="0" y="2" font-size="12.5" font-weight="600" fill="var(--text-primary)">${esc(it.label)}</text>
          <text x="${W}" y="2" text-anchor="end" font-size="12.5" font-weight="700" fill="var(--text-secondary)" font-family="ui-monospace,monospace">${esc(fmtCOP(it.value))}</text>
          <rect class="ch-bg" x="${barX}" y="10" width="${barW}" height="${bh}" rx="${bh / 2}" fill="var(--bg-raised)"/>
          <rect class="ch-bar" x="${barX}" y="10" width="${w}" height="${bh}" rx="${bh / 2}" fill="${it.color}" data-tooltip="${titleText}"></rect>
        </g>`;
    });
    return svg(W, H, rows);
  }

  /* ============================================================
     2. VERTICAL BARS w/ highlight
     items: [{label, value, color}], highlightIndex
     ============================================================ */
  function barsVHighlight(items, hi) {
    const safe = (items || []).filter(it => it && isFiniteNum(Number(it.value)));
    if (!safe.length) return svg(360, 170, '<text x="180" y="90" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const W = 360, H = 170, padB = 26, padT = 22;
    const max = Math.max(...safe.map(i => Number(i.value))) * 1.12 || 1;
    const n = safe.length, gap = 14;
    const bw = (W - gap * (n - 1)) / n;
    let bars = '';
    safe.forEach((it, i) => {
      const x = i * (bw + gap);
      const h = scale(Number(it.value), 0, max, 0, H - padB - padT);
      const y = H - padB - h;
      const on = i === hi;
      const col = on ? it.color : 'var(--bg-raised)';
      const titleText = `${esc(it.label)}: ${esc(fmtCOP(it.value))}`;
      bars += `<rect class="ch-bar" x="${x}" y="${y}" width="${bw}" height="${h}" rx="6" fill="${col}" data-tooltip="${titleText}"></rect>`;
      if (on) {
        bars += `<rect class="ch-bg" x="${x}" y="${y}" width="${bw}" height="${h}" rx="6" fill="${it.color}" opacity="0.18" filter="url(#glow)"/>`;
        bars += `<g transform="translate(${x + bw / 2},${y - 12})">
          <rect x="-30" y="-14" width="60" height="20" rx="6" fill="${it.color}"/>
          <text x="0" y="0" text-anchor="middle" font-size="10.5" font-weight="700" fill="#06060a" font-family="ui-monospace,monospace">${esc(fmtCOP(it.value, true))}</text>
          <path d="M -4 6 L 4 6 L 0 11 Z" fill="${it.color}"/>
        </g>`;
      }
      bars += `<text x="${x + bw / 2}" y="${H - 9}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${esc(it.label)}</text>`;
    });
    const defs = `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>`;
    return svg(W, H, defs + bars);
  }

  /* ============================================================
     3. AREA TREND — ingresos/gastos/balance
     series:[{name,color,data,fill}], highlightIdx explícito
     SIN banda decorativa (opts.band ignorado por diseño).
     ============================================================ */
  function areaTrend(labels, series, opts) {
    opts = opts || {};
    const safeLabels = (labels || []).filter(l => l != null);
    const safeSeries = (series || []).filter(s => s && Array.isArray(s.data));
    if (!safeLabels.length || !safeSeries.length) {
      return svg(560, opts.h || 210, '<text x="280" y="110" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    }
    const W = 560, H = opts.h || 210, padL = 6, padR = 6, padB = 24, padT = 24;
    const all = safeSeries.flatMap(s => s.data).filter(isFiniteNum);
    if (!all.length) return svg(W, H, '<text x="280" y="110" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const lo = Math.min(0, ...all), hi = Math.max(...all) * 1.08 || 1;
    const n = safeLabels.length;
    const X = i => padL + (W - padL - padR) * (i / (n - 1 || 1));
    const Y = v => padT + (H - padT - padB) * (1 - (v - lo) / ((hi - lo) || 1));
    let defs = '', body = '';

    // grid
    let grid = '';
    for (let g = 0; g <= 3; g++) {
      const y = padT + (H - padT - padB) * (g / 3);
      grid += `<line class="ch-bg" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;
    }

    // Banda decorativa deshabilitada por diseño (no se dibuja aunque opts.band=true).

    safeSeries.forEach(s => {
      const pts = s.data.map((v, i) => [X(i), Y(Number(v) || 0)]);
      const line = smooth(pts);
      if (s.fill) {
        const fid = uid('g');
        defs += `<linearGradient id="${fid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${s.color}" stop-opacity="0.32"/>
          <stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
        const area = line + ` L ${X(n - 1)} ${H - padB} L ${X(0)} ${H - padB} Z`;
        body += `<path d="${area}" fill="url(#${fid})"/>`;
      }
      body += `<path class="ch-line" d="${line}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2.4}" stroke-linecap="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} opacity="${s.dim ? 0.5 : 1}"/>`;
    });

    // Highlight: highlightIdx debe ser explícito (no default aleatorio).
    if (opts.highlight && opts.highlightIdx != null && opts.highlightIdx >= 0 && opts.highlightIdx < n) {
      const s = safeSeries.find(x => x.fill) || safeSeries[safeSeries.length - 1];
      const idx = opts.highlightIdx;
      const px = X(idx), py = Y(Number(s.data[idx]) || 0);
      body += `<line x1="${px}" y1="${padT}" x2="${px}" y2="${H - padB}" stroke="${s.color}" stroke-width="1" stroke-dasharray="3 3" opacity="0.5"/>`;
      body += `<circle cx="${px}" cy="${py}" r="5.5" fill="var(--bg-primary)" stroke="${s.color}" stroke-width="2.5"/>`;
      body += `<g transform="translate(${px},${py - 16})">
        <rect x="-38" y="-17" width="76" height="22" rx="7" fill="${s.color}"/>
        <text x="0" y="-2" text-anchor="middle" font-size="11" font-weight="700" fill="#06060a" font-family="ui-monospace,monospace">${esc(fmtCOP(s.data[idx], true))}</text>
      </g>`;
    }

    // x labels (sparse)
    let xl = '';
    safeLabels.forEach((l, i) => {
      if (n > 8 && i % 2 !== 0 && i !== n - 1) return;
      xl += `<text x="${X(i)}" y="${H - 7}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${esc(l)}</text>`;
    });

    // Zonas de hover transparentes: una por punto de datos. Cada zona es un
    // <rect> invisible (fill transparent + pointer-events all) que captura el
    // mouse y muestra un tooltip dinámico (data-tooltip) con el mes y los valores
    // de todas las series en ese punto. Usa data-tooltip para el tooltip dinámico.
    const zoneW = (W - padL - padR) / (n - 1 || 1);
    let hoverZones = '';
    safeLabels.forEach((l, i) => {
      const x = X(i);
      const x0 = x - zoneW / 2;
      // Construir tooltip con todas las series en este punto.
      const parts = safeSeries.map(s => `${esc(s.name || '')}: ${esc(fmtCOP(s.data[i]))}`).join(' · ');
      const tipText = `${esc(l)} — ${parts}`;
      hoverZones += `<rect x="${x0.toFixed(1)}" y="${padT}" width="${zoneW.toFixed(1)}" height="${H - padT - padB}" fill="transparent" pointer-events="all" data-tooltip="${tipText}"></rect>`;
    });

    return svg(W, H, `<defs>${defs}</defs>${grid}${body}${xl}${hoverZones}`);
  }

  /* ============================================================
     4. DONUT — segments:[{label,value,color}] center text
     ============================================================ */
  function donut(segments, center, opts) {
    opts = opts || {};
    const safe = (segments || []).filter(s => s && isFiniteNum(Number(s.value)) && Number(s.value) > 0);
    if (!safe.length) {
      const sz = opts.size || 168;
      return svg(sz, sz, '<text x="' + (sz / 2) + '" y="' + (sz / 2) + '" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>', { vbpad: 0 });
    }
    const sz = opts.size || 168, r = sz / 2 - 6, ir = opts.ir || r * 0.64, cx = sz / 2, cy = sz / 2;
    const total = safe.reduce((s, x) => s + Number(x.value), 0) || 1;
    let ang = -Math.PI / 2, arcs = '';
    const gap = 0.03;
    safe.forEach(seg => {
      const frac = Number(seg.value) / total;
      const a0 = ang + gap / 2, a1 = ang + frac * 2 * Math.PI - gap / 2;
      const titleText = `${esc(seg.label)}: ${esc(fmtCOP(seg.value))} (${(frac * 100).toFixed(1)}%)`;
      arcs += ring(cx, cy, r, ir, a0, a1, seg.color, titleText);
      ang += frac * 2 * Math.PI;
    });
    let ctr = '';
    if (center) {
      ctr = `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="${opts.cs || 21}" font-weight="700" fill="var(--text-primary)" font-family="ui-monospace,monospace">${esc(center.value)}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${esc(center.label)}</text>`;
    }
    return svg(sz, sz, arcs + ctr, { vbpad: 0 });
  }
  function ring(cx, cy, r, ir, a0, a1, color, title) {
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const xi1 = cx + ir * Math.cos(a1), yi1 = cy + ir * Math.sin(a1);
    const xi0 = cx + ir * Math.cos(a0), yi0 = cy + ir * Math.sin(a0);
    return `<path class="ch-arc" d="M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} L ${xi1} ${yi1} A ${ir} ${ir} 0 ${large} 0 ${xi0} ${yi0} Z" fill="${color}" data-tooltip="${title}"></path>`;
  }

  /* ============================================================
     5. GAUGE RADIAL ARC
     value 0..max, big center %
     ============================================================ */
  function gaugeArc(value, max, opts) {
    opts = opts || {};
    const v = Number(value) || 0;
    const m = Number(max) || 1;
    const W = 210, H = 178, cx = W / 2, cy = 97, r = 84, sw = 14;
    const frac = Math.max(0, Math.min(v / m, 1));
    const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22; // ~260deg
    const aV = a0 + (a1 - a0) * frac;
    const col = opts.color || (frac > 0.85 ? C.red : frac > 0.65 ? C.orange : C.accent);
    const track = arcPath(cx, cy, r, a0, a1);
    const fill = arcPath(cx, cy, r, a0, aV);
    const ex = cx + r * Math.cos(aV), ey = cy + r * Math.sin(aV);
    let g = `<path class="ch-bg" d="${track}" fill="none" stroke="var(--bg-raised)" stroke-width="${sw}" stroke-linecap="round"/>
      <path class="ch-arc" d="${fill}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" data-tooltip="${esc(opts.label || (Math.round(frac * 100) + '%'))} — ${esc(opts.sub || '')}"></path>
      <circle class="ch-dot" cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="${sw / 2 + 2}" fill="var(--bg-primary)" stroke="${col}" stroke-width="3"/>`;
    g += `<text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="28" font-weight="800" fill="var(--text-primary)" letter-spacing="-0.02em">${esc(opts.label || (Math.round(frac * 100) + '%'))}</text>`;
    g += `<text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${esc(opts.sub || '')}</text>`;
    return svg(W, H, g);
  }
  function arcPath(cx, cy, r, a0, a1) {
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }

  /* ============================================================
     6. RADAR — axes:[{label,value}], max
     ============================================================ */
  function radar(axes, max, color) {
    const safe = (axes || []).filter(a => a && isFiniteNum(Number(a.value)));
    if (!safe.length) return svg(300, 210, '<text x="150" y="105" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const W = 300, H = 210, cx = W / 2, cy = H / 2 + 6, R = 78;
    const n = safe.length;
    color = color || C.accent;
    const m = Number(max) || (Math.max(...safe.map(a => Number(a.value))) * 1.1) || 1;
    const pt = (i, rad) => { const a = -Math.PI / 2 + i / n * 2 * Math.PI; return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; };
    let grid = '';
    [0.25, 0.5, 0.75, 1].forEach(f => {
      const p = safe.map((_, i) => pt(i, R * f).map(v => v.toFixed(1)).join(',')).join(' ');
      grid += `<polygon points="${p}" fill="none" stroke="var(--border)" stroke-width="1"/>`;
    });
    let spokes = '', labels = '';
    safe.forEach((ax, i) => {
      const [ex, ey] = pt(i, R);
      spokes += `<line x1="${cx}" y1="${cy}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="var(--border)" stroke-width="1"/>`;
      const [lx, ly] = pt(i, R + 16);
      const anchor = Math.abs(lx - cx) < 10 ? 'middle' : (lx > cx ? 'start' : 'end');
      labels += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" font-size="10" fill="var(--text-muted)">${esc(ax.label)}</text>`;
    });
    const poly = safe.map((ax, i) => pt(i, R * Math.min(Number(ax.value) / m, 1)).map(v => v.toFixed(1)).join(',')).join(' ');
    const dots = safe.map((ax, i) => {
      const [x, y] = pt(i, R * Math.min(Number(ax.value) / m, 1));
      return `<circle class="ch-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${color}" data-tooltip="${esc(ax.label)}: ${esc(fmtCOP(ax.value))}"></circle>`;
    }).join('');
    const fid = uid('rg');
    const body = `<defs><radialGradient id="${fid}"><stop offset="0" stop-color="${color}" stop-opacity="0.45"/><stop offset="1" stop-color="${color}" stop-opacity="0.12"/></radialGradient></defs>
      ${grid}${spokes}
      <polygon points="${poly}" fill="url(#${fid})" stroke="${color}" stroke-width="2"/>${dots}${labels}`;
    return svg(W, H, body);
  }

  /* ============================================================
     7. BARCODE STRIP — segments:[{value,color}] -> proportional thin bars
     Barras uniformes (sin variación Math.sin).
     ============================================================ */
  function barcode(segments, opts) {
    opts = opts || {};
    const safe = (segments || []).filter(s => s && isFiniteNum(Number(s.value)) && Number(s.value) > 0);
    if (!safe.length) return svg(360, opts.h || 40, '<text x="180" y="24" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const W = 360, H = opts.h || 40, total = safe.reduce((s, x) => s + Number(x.value), 0) || 1;
    const bars = Math.round(opts.bars || 72), gap = 2.2;
    const bw = (W - (bars - 1) * gap) / bars;
    // Tooltip de grupo: desglose completo de segmentos (útil porque las barras
    // individuales son muy pequeñas para apuntar con precisión).
    const groupTitle = safe.map(s => `${esc(s.label || '')}: ${esc(fmtCOP(s.value))}`).join(' · ');
    let out = `<g>`;
    for (let i = 0; i < bars; i++) {
      const f = (i + 0.5) / bars;
      let cum = 0, col = safe[0].color, segLabel = safe[0].label || '', segVal = safe[0].value;
      for (const s of safe) { cum += Number(s.value) / total; if (f <= cum) { col = s.color; segLabel = s.label || ''; segVal = s.value; break; } }
      const x = i * (bw + gap);
      // Altura uniforme (sin Math.sin) — el "barcode" es proporcional, no decorativo.
      out += `<rect class="ch-bar" x="${x.toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" rx="${(bw / 2).toFixed(1)}" fill="${col}" data-tooltip="${esc(segLabel)}: ${esc(fmtCOP(segVal))}"></rect>`;
    }
    out += `</g>`;
    return svg(W, H, out);
  }

  /* ============================================================
     8. STACKED PILL BARS (vertical) — months:[label], series:[{name,color,data[]}]
     ============================================================ */
  function stackedPills(months, series, opts) {
    opts = opts || {};
    const safeMonths = (months || []).filter(m => m != null);
    const safeSeries = (series || []).filter(s => s && Array.isArray(s.data));
    if (!safeMonths.length || !safeSeries.length) return svg(560, opts.h || 220, '<text x="280" y="110" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const W = 560, H = opts.h || 220, padB = 24, padT = 14;
    const totals = safeMonths.map((_, i) => safeSeries.reduce((s, se) => s + (Number(se.data[i]) || 0), 0));
    const max = Math.max(...totals) * 1.1 || 1;
    const n = safeMonths.length, gap = opts.gap || 20;
    const bw = Math.min((W - gap * (n - 1)) / n, 30);
    const usableW = n * bw + (n - 1) * gap;
    const offX = (W - usableW) / 2;
    // Radio de esquinas opt-in: si opts.radius != null se usa ese valor (0 = barras
    // cuadradas); si no, se preserva el redondeo actual. Seg separa segmentos del stack.
    const radius = opts.radius != null ? opts.radius : Math.min(bw / 2, 7);
    const seg = opts.seg != null ? opts.seg : 3;
    let out = '';
    safeMonths.forEach((m, i) => {
      const x = offX + i * (bw + gap);
      let yCursor = H - padB;
      // Tooltip de grupo para el mes: desglose de todas las series apiladas.
      const monthParts = safeSeries.map(se => `${esc(se.name || '')}: ${esc(fmtCOP(Number(se.data[i]) || 0))}`).join(' · ');
      const monthTotal = safeSeries.reduce((s, se) => s + (Number(se.data[i]) || 0), 0);
      out += `<g>`;
      safeSeries.forEach(se => {
        const v = Number(se.data[i]) || 0;
        const h = scale(v, 0, max, 0, H - padB - padT);
        if (h < 1) return;
        const y = yCursor - h;
        out += `<rect class="ch-bar" x="${x.toFixed(1)}" y="${(y + seg / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h - seg, 3).toFixed(1)}" rx="${radius}" fill="${se.color}" data-tooltip="${esc(se.name || '')}: ${esc(fmtCOP(v))}"></rect>`;
        yCursor = y;
      });
      out += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${esc(m)}</text>`;
      out += `</g>`;
    });
    return svg(W, H, out);
  }

  /* ============================================================
     9. GROUPED BARS — tokens in/out por mes
     ============================================================ */
  function groupedBars(months, series, opts) {
    opts = opts || {};
    const safeMonths = (months || []).filter(m => m != null);
    const safeSeries = (series || []).filter(s => s && Array.isArray(s.data));
    if (!safeMonths.length || !safeSeries.length) return svg(560, opts.h || 200, '<text x="280" y="100" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const W = 560, H = opts.h || 200, padB = 24, padT = 18;
    const all = safeSeries.flatMap(s => s.data).filter(isFiniteNum);
    if (!all.length) return svg(W, H, '<text x="280" y="100" text-anchor="middle" font-size="12" fill="var(--text-muted)">Sin datos</text>');
    const max = Math.max(...all) * 1.12 || 1;
    const n = safeMonths.length, groupGap = 18;
    const gw = (W - groupGap * (n - 1)) / n;
    const inner = 4, bw = (gw - inner * (safeSeries.length - 1)) / safeSeries.length;
    let out = '';
    safeMonths.forEach((m, i) => {
      const gx = i * (gw + groupGap);
      safeSeries.forEach((se, si) => {
        const v = Number(se.data[i]) || 0;
        const h = scale(v, 0, max, 0, H - padB - padT);
        const x = gx + si * (bw + inner);
        const y = H - padB - h;
        out += `<rect class="ch-bar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, 2).toFixed(1)}" rx="${Math.min(bw / 2, 6)}" fill="${se.color}" data-tooltip="${esc(m)} · ${esc(se.name || '')}: ${esc(fmtCOP(v))}"></rect>`;
      });
      out += `<text x="${(gx + gw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${esc(m)}</text>`;
    });
    return svg(W, H, out);
  }

  /* ============================================================
     10. MINI SPARK — KPI cards
     ============================================================ */
  function spark(data, color, opts) {
    opts = opts || {};
    const safe = (data || []).filter(isFiniteNum).map(Number);
    if (safe.length < 2) return svg(opts.w || 92, opts.h || 30, '', { vbpad: 0 });
    const W = opts.w || 92, H = opts.h || 30;
    const lo = Math.min(...safe), hi = Math.max(...safe);
    const X = i => W * (i / (safe.length - 1 || 1));
    const Y = v => H - 2 - (H - 4) * ((v - lo) / ((hi - lo) || 1));
    const pts = safe.map((v, i) => [X(i), Y(v)]);
    const line = smooth(pts);
    const fid = uid('sp');
    if (opts.bars) {
      const bw = W / safe.length * 0.62, gap = W / safe.length;
      let b = '';
      safe.forEach((v, i) => { const h = (H - 4) * ((v - lo) / ((hi - lo) || 1)) + 4; b += `<rect x="${(i * gap).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${(bw / 2).toFixed(1)}" fill="${color}" opacity="${i === safe.length - 1 ? 1 : 0.42}"/>`; });
      return svg(W, H, b, { vbpad: 0 });
    }
    return svg(W, H, `<defs><linearGradient id="${fid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0.3"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      <path d="${line} L ${W} ${H} L 0 ${H} Z" fill="url(#${fid})"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`, { vbpad: 0 });
  }

  window.PChart = {
    C, fmtCOP, esc,
    pillBarsH, barsVHighlight, areaTrend, donut, gaugeArc, radar, barcode, stackedPills, groupedBars, spark,
  };
})();