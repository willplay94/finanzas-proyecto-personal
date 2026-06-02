// ==================== ASISTENTE IA — chat funcional con Ollama Cloud ====================
// Wireado a Edge Function `ai-assistant` que stremea NDJSON desde Ollama.

const MES_NOMBRES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

// ============ ÍCONOS LOCALES ============
function _svg(path, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}
const iconSparkle   = (s = 16) => _svg('<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.7 1.7 1.8.6-1.8.6L19 19.6l-.7-1.7-1.8-.6 1.8-.6z"/>', s);
const iconCopy      = () => _svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', 14);
const iconSend      = () => _svg('<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>', 16);
const iconRefresh   = () => _svg('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>', 14);
const iconCheck     = () => _svg('<polyline points="20 6 9 17 4 12"/>', 14);
const iconTrendUp   = () => _svg('<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>', 12);
const iconTrendDown = () => _svg('<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>', 12);
const iconHistory   = () => _svg('<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l3 2"/>', 14);
const iconTrash     = () => _svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', 14);

// ============ ESTADO ============
const historial = [];
let busy = false;
let session = null;

// Historial persistente de conversaciones
let conversacionActual = null;        // id de la conversación abierta (null = nueva, aún sin guardar)
let histOffset = 0;                   // paginación del drawer
const HIST_PAGE = 30;                 // conversaciones por página en el drawer
const MAX_CONVERSACIONES = 50;        // poda automática: conservar las N más recientes

// ============ INIT ============
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const { data: { session: s } } = await db.auth.getSession();
    if (!s) { window.location.href = '../login.html'; return; }
    session = s;
    CONFIG.USER_ID = s.user.id;
    document.getElementById('user-email-text').textContent = s.user.email;

    // Sidebar
    document.getElementById('sidebar').innerHTML = getSidebarHTML();
    await inicializarSidebar();

    // Íconos placeholder
    document.getElementById('header-mark').innerHTML  = iconSparkle(18);
    document.getElementById('welcome-mark').innerHTML = iconSparkle(26);
    document.getElementById('i-refresh').innerHTML    = iconRefresh();
    document.getElementById('i-historial').innerHTML  = iconHistory();
    document.getElementById('i-sparkle').innerHTML    = iconSparkle();
    document.getElementById('i-send').innerHTML       = iconSend();

    // Saludo personalizado
    const nombrePila = (s.user.email || '').split('@')[0].split('.')[0];
    if (nombrePila) {
      document.getElementById('welcome-title').textContent = `Hola ${capitalizar(nombrePila)}. ¿Qué quieres saber de tus finanzas?`;
    }

    // Selector de modelo
    const sel = document.getElementById('selector-modelo');
    const saved = localStorage.getItem('ai-modelo-asistente');
    if (saved) sel.value = saved;
    sel.addEventListener('change', () => localStorage.setItem('ai-modelo-asistente', sel.value));

    // Cargar contexto del periodo activo y armar chips
    await cargarContextoYsugerencias();

    wireComposer();
    wireNueva();
    wireHistorial();
    wireDisclaimer();
    document.getElementById('chat-input').focus();
  } catch (err) {
    console.error('Error inicializando asistente:', err);
    mostrarToastSafe('Error al cargar el asistente');
  }
});

function capitalizar(s) { return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function mostrarToastSafe(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

// ============ CONTEXTO + SUGERENCIAS DINÁMICAS ============
async function cargarContextoYsugerencias() {
  const chipText = document.getElementById('context-chip-text');
  const sugEl = document.getElementById('suggestions');

  const sugerenciasEstaticas = [
    { tag: 'General', dynamic: false, text: '¿Mis suscripciones cuánto suman al año?' },
    { tag: 'General', dynamic: false, text: '¿Tengo balance para los fijos del próximo mes?' },
  ];

  let sugDinamicas = [];

  try {
    const { data: periodos } = await db.from('periodos')
      .select('anio, mes')
      .eq('user_id', CONFIG.USER_ID)
      .order('anio', { ascending: false })
      .order('mes', { ascending: false })
      .limit(3);

    if (periodos?.length) {
      const p = periodos[0];
      chipText.textContent = `${MES_NOMBRES[p.mes - 1]} ${p.anio} + ${periodos.length - 1} ${periodos.length === 2 ? 'mes previo' : 'meses previos'}`;

      // Categoría top del periodo activo
      const { data: gastosMes } = await db.from('gastos')
        .select('monto, tipo_de_gasto, cuotas')
        .eq('user_id', CONFIG.USER_ID)
        .eq('anio_periodo', p.anio)
        .eq('mes_periodo', p.mes);

      if (gastosMes?.length) {
        const porCat = {};
        gastosMes.forEach(g => {
          const k = g.tipo_de_gasto || 'Sin categoría';
          porCat[k] = (porCat[k] || 0) + Number(g.monto || 0);
        });
        const top = Object.entries(porCat).sort((a, b) => b[1] - a[1])[0];
        if (top) {
          sugDinamicas.push({ tag: 'Tu mes', dynamic: true, text: `¿Cuánto gasté en ${top[0]} este mes?` });
        }
        const cuotasCount = gastosMes.filter(g => g.cuotas).length;
        if (cuotasCount > 0) {
          sugDinamicas.push({ tag: 'Tu mes', dynamic: true, text: `¿Cuánto debo en cuotas activas?` });
        }
      }
    } else {
      chipText.textContent = 'Sin periodos cargados';
    }
  } catch (err) {
    console.warn('No se pudo cargar contexto dinámico:', err);
    chipText.textContent = 'Contexto no disponible';
  }

  const sugerencias = [...sugDinamicas, ...sugerenciasEstaticas].slice(0, 4);
  sugEl.innerHTML = sugerencias.map(s => `
    <button class="chat-suggestion" data-text="${escapeAttr(s.text)}">
      <span class="chat-suggestion-tag ${s.dynamic ? 'dynamic' : ''}">${s.dynamic ? iconSparkle(12) : ''}${s.tag}</span>
      <span class="chat-suggestion-text">${escapeHtml(s.text)}</span>
    </button>
  `).join('');
  sugEl.querySelectorAll('.chat-suggestion').forEach(btn => {
    btn.addEventListener('click', () => enviar(btn.dataset.text));
  });
}

// ============ MARKDOWN MÍNIMO ============
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

function renderMarkdown(txt) {
  if (!txt) return '';
  let html = escapeHtml(txt);
  // Code inline
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Bold
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  // Italic (sin chocarse con bold)
  html = html.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  // Bloques: tablas, encabezados (#..####), listas con viñetas (-/*) y numeradas (1.)
  const lines = html.split('\n');
  let inUl = false, inOl = false;
  const out = [];
  const cerrarListas = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inOl) { out.push('</ol>'); inOl = false; }
  };
  // Una fila separadora de tabla solo tiene |, -, : y espacios (ej: | :--- | ---: |)
  const esSeparadorTabla = (l) => l.includes('|') && l.includes('-') && /^[\s|:-]+$/.test(l.trim());
  const celdas = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim());

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];

    // Tabla Markdown: fila con pipes seguida de una fila separadora
    if (ln.includes('|') && ln.trim() && esSeparadorTabla(lines[i + 1] || '')) {
      cerrarListas();
      const filas = [];
      let j = i;
      while (j < lines.length && lines[j].includes('|') && lines[j].trim()) { filas.push(lines[j]); j++; }
      const header = celdas(filas[0]);
      const body = filas.slice(2).map(celdas);
      let t = '<div class="md-table-wrap"><table class="md-table"><thead><tr>';
      t += header.map(c => `<th>${c}</th>`).join('');
      t += '</tr></thead><tbody>';
      t += body.map(r => `<tr>${header.map((_, k) => `<td>${r[k] || ''}</td>`).join('')}</tr>`).join('');
      t += '</tbody></table></div>';
      out.push(t);
      i = j - 1;
      continue;
    }

    const h = ln.match(/^\s*(#{1,4})\s+(.*)$/);
    if (h) {
      cerrarListas();
      const lvl = h[1].length;
      out.push(`<h${lvl} class="md-h md-h${lvl}">${h[2]}</h${lvl}>`);
      continue;
    }
    const ul = ln.match(/^\s*[-*]\s+(.*)$/);
    if (ul) {
      if (inOl) { out.push('</ol>'); inOl = false; }
      if (!inUl) { out.push('<ul>'); inUl = true; }
      out.push(`<li>${ul[1]}</li>`);
      continue;
    }
    const ol = ln.match(/^\s*\d+\.\s+(.*)$/);
    if (ol) {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (!inOl) { out.push('<ol>'); inOl = true; }
      out.push(`<li>${ol[1]}</li>`);
      continue;
    }
    cerrarListas();
    out.push(ln);
  }
  cerrarListas();

  // Convertir saltos de línea restantes en <br>, pero sin meter <br> pegados
  // a los bloques (encabezados/listas/tablas) para que no queden huecos enormes.
  return out.join('\n')
    .replace(/\n*(<\/?(?:ul|ol|li|h[1-4]|table|thead|tbody|tr|th|td|div)[^>]*>)\n*/g, '$1')
    .replace(/\n{2,}/g, '<br><br>')
    .replace(/\n/g, '<br>');
}

// ============ RENDER DE BURBUJAS ============
const historyEl = () => document.getElementById('chat-history');
const welcomeEl = () => document.getElementById('welcome');

function renderUser(text) {
  const div = document.createElement('div');
  div.className = 'chat-msg user';
  div.innerHTML = `
    <div class="chat-bubble">
      <div class="chat-bubble-content">${escapeHtml(text)}</div>
    </div>`;
  historyEl().appendChild(div);
  scrollDown();
}

function renderThinking() {
  const div = document.createElement('div');
  div.className = 'chat-msg assistant';
  div.id = 'thinking-msg';
  div.innerHTML = `
    <div class="chat-avatar assistant">${iconSparkle(16)}</div>
    <div class="chat-bubble">
      <div class="chat-thinking">
        <span class="chat-thinking-dots"><span></span><span></span><span></span></span>
        <span data-thinking-label>Analizando tus movimientos...</span>
      </div>
    </div>`;
  historyEl().appendChild(div);
  scrollDown();
}

function updateThinkingLabel(text) {
  const el = document.querySelector('#thinking-msg [data-thinking-label]');
  if (el) {
    const trimmed = (text || '').trim();
    el.textContent = trimmed ? `Razonando: ${trimmed.slice(-80)}` : 'Razonando...';
  }
}

function renderAssistantShell() {
  document.getElementById('thinking-msg')?.remove();
  const div = document.createElement('div');
  div.className = 'chat-msg assistant';
  div.innerHTML = `
    <div class="chat-avatar assistant">${iconSparkle(16)}</div>
    <div class="chat-bubble" style="flex:1;">
      <div class="chat-bubble-content streaming" data-stream="content"></div>
      <div class="chat-msg-actions" style="display:none;">
        <button class="chat-msg-action" data-action="copy">${iconCopy()}<span>Copiar</span></button>
      </div>
    </div>`;
  historyEl().appendChild(div);
  scrollDown();
  return div;
}

function renderError(msg) {
  document.getElementById('thinking-msg')?.remove();
  const div = document.createElement('div');
  div.className = 'chat-msg assistant';
  div.innerHTML = `
    <div class="chat-avatar assistant">${iconSparkle(16)}</div>
    <div class="chat-bubble" style="flex:1;">
      <div class="chat-error">${escapeHtml(msg)}</div>
    </div>`;
  historyEl().appendChild(div);
  scrollDown();
}

function scrollDown() {
  const h = historyEl();
  h.scrollTop = h.scrollHeight;
}

// Cablea el botón "Copiar" de una burbuja. `texto` puede ser string o función.
function wireCopy(btn, texto) {
  if (!btn) return;
  btn.addEventListener('click', (e) => {
    const b = e.currentTarget;
    const t = typeof texto === 'function' ? texto() : texto;
    navigator.clipboard?.writeText(t).catch(() => {});
    b.classList.add('success');
    b.innerHTML = `${iconCheck()}<span>Copiado</span>`;
    setTimeout(() => {
      b.classList.remove('success');
      b.innerHTML = `${iconCopy()}<span>Copiar</span>`;
    }, 1600);
  });
}

// Renderiza una burbuja de asistente ya completa (al recargar una conversación guardada).
function renderAssistantDone(text) {
  const shell = renderAssistantShell();
  const target = shell.querySelector('[data-stream="content"]');
  target.innerHTML = renderMarkdown(text);
  target.classList.remove('streaming');
  const actions = shell.querySelector('.chat-msg-actions');
  actions.style.display = 'flex';
  wireCopy(actions.querySelector('[data-action="copy"]'), text);
  return shell;
}

// ============ ENVIAR MENSAJE — STREAMING REAL ============
async function enviar(texto) {
  texto = (texto || '').trim();
  if (!texto || busy) return;
  busy = true;
  updateSendState();

  const w = welcomeEl();
  if (w && w.parentNode) w.remove();

  renderUser(texto);
  document.getElementById('chat-input').value = '';
  autosize();

  const model = document.getElementById('selector-modelo').value;
  historial.push({ role: 'user', content: texto });

  // Persistir el mensaje del usuario (crea la conversación si es la primera).
  await persistirUsuario(texto, model);

  await delay(150);
  renderThinking();

  try {
    const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/ai-assistant`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        'apikey': CONFIG.SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ messages: historial, model }),
    });

    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = j.error || JSON.stringify(j); } catch { detail = await res.text(); }
      renderError(`Error ${res.status}: ${detail || 'no se pudo obtener respuesta'}`);
      historial.pop();
      return;
    }
    if (!res.body) {
      renderError('Respuesta sin cuerpo desde el servidor.');
      historial.pop();
      return;
    }

    let shell = null;
    let target = null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalContent = '';
    let thinkingBuf = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const chunk = JSON.parse(line);
          const msg = chunk.message || {};
          if (msg.thinking && !msg.content) {
            thinkingBuf += msg.thinking;
            updateThinkingLabel(thinkingBuf);
          }
          if (msg.content) {
            if (!shell) {
              shell = renderAssistantShell();
              target = shell.querySelector('[data-stream="content"]');
            }
            finalContent += msg.content;
            target.innerHTML = renderMarkdown(finalContent);
            scrollDown();
          }
          if (chunk.error) {
            if (!shell) { shell = renderAssistantShell(); target = shell.querySelector('[data-stream="content"]'); }
            target.innerHTML = `<div class="chat-error">${escapeHtml(chunk.error)}</div>`;
          }
        } catch {
          // línea NDJSON parcial o malformada, ignorar
        }
      }
    }

    // Si terminó sin content y solo había thinking (raro), aún así limpio el indicador
    if (!shell) {
      document.getElementById('thinking-msg')?.remove();
      renderError('El modelo terminó sin generar respuesta. Prueba con otro modelo o reformula la pregunta.');
      historial.pop();
      return;
    }

    target.classList.remove('streaming');
    historial.push({ role: 'assistant', content: finalContent });

    // Persistir la respuesta del asistente.
    await persistirAsistente(finalContent, model);

    // Acciones
    const actions = shell.querySelector('.chat-msg-actions');
    actions.style.display = 'flex';
    wireCopy(actions.querySelector('[data-action="copy"]'), finalContent);

  } catch (err) {
    console.error('Error stream:', err);
    renderError(`Error de red: ${err.message || err}`);
    historial.pop();
  } finally {
    busy = false;
    updateSendState();
  }
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ============ PERSISTENCIA DE HISTORIAL ============
function tituloDesde(texto) {
  const t = (texto || '').trim().replace(/\s+/g, ' ');
  if (!t) return 'Conversación';
  return t.length > 60 ? t.slice(0, 60) + '…' : t;
}

// Guarda el mensaje del usuario; crea la conversación si es la primera del chat.
async function persistirUsuario(texto, model) {
  try {
    if (!conversacionActual) {
      const { data, error } = await db.from('chat_conversaciones')
        .insert({ user_id: CONFIG.USER_ID, titulo: tituloDesde(texto), modelo: model })
        .select('id')
        .single();
      if (error) throw error;
      conversacionActual = data.id;
      podarConversaciones(); // poda en segundo plano, no bloquea el chat
    }
    await db.from('chat_mensajes').insert({
      conversacion_id: conversacionActual, user_id: CONFIG.USER_ID, rol: 'user', contenido: texto,
    });
    await db.from('chat_conversaciones')
      .update({ updated_at: new Date().toISOString(), modelo: model })
      .eq('id', conversacionActual);
  } catch (err) {
    console.warn('No se pudo guardar el mensaje del usuario:', err);
  }
}

// Guarda la respuesta del asistente en la conversación activa.
async function persistirAsistente(contenido, model) {
  if (!conversacionActual) return;
  try {
    await db.from('chat_mensajes').insert({
      conversacion_id: conversacionActual, user_id: CONFIG.USER_ID, rol: 'assistant', contenido,
    });
    await db.from('chat_conversaciones')
      .update({ updated_at: new Date().toISOString(), modelo: model })
      .eq('id', conversacionActual);
  } catch (err) {
    console.warn('No se pudo guardar la respuesta del asistente:', err);
  }
}

// Poda automática: conserva solo las MAX_CONVERSACIONES más recientes.
async function podarConversaciones() {
  try {
    const { data } = await db.from('chat_conversaciones')
      .select('id')
      .eq('user_id', CONFIG.USER_ID)
      .order('updated_at', { ascending: false });
    if (data && data.length > MAX_CONVERSACIONES) {
      const sobran = data.slice(MAX_CONVERSACIONES).map(c => c.id);
      await db.from('chat_conversaciones').delete().in('id', sobran);
    }
  } catch (err) {
    console.warn('No se pudo podar el historial:', err);
  }
}

// ============ DRAWER DE HISTORIAL ============
function wireHistorial() {
  const btn = document.getElementById('btn-historial');
  const overlay = document.getElementById('hist-overlay');
  const closeBtn = document.getElementById('btn-hist-close');
  const verMas = document.getElementById('btn-hist-vermas');
  if (!btn) return;
  btn.addEventListener('click', abrirDrawer);
  overlay?.addEventListener('click', cerrarDrawer);
  closeBtn?.addEventListener('click', cerrarDrawer);
  verMas?.addEventListener('click', () => cargarConversaciones(false));
}

function abrirDrawer() {
  document.getElementById('hist-drawer')?.classList.add('open');
  document.getElementById('hist-overlay')?.classList.add('show');
  cargarConversaciones(true);
}
function cerrarDrawer() {
  document.getElementById('hist-drawer')?.classList.remove('open');
  document.getElementById('hist-overlay')?.classList.remove('show');
}

function fechaRelativa(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (diff <= 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  if (diff < 7) return `Hace ${diff} días`;
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Lista las conversaciones en el drawer (paginado de a HIST_PAGE).
async function cargarConversaciones(reset = true) {
  const list = document.getElementById('hist-list');
  const verMas = document.getElementById('btn-hist-vermas');
  const empty = document.getElementById('hist-empty');
  if (!list) return;
  if (reset) { histOffset = 0; list.innerHTML = ''; }

  let data = [];
  try {
    const res = await db.from('chat_conversaciones')
      .select('id, titulo, updated_at')
      .eq('user_id', CONFIG.USER_ID)
      .order('updated_at', { ascending: false })
      .range(histOffset, histOffset + HIST_PAGE - 1);
    data = res.data || [];
  } catch (err) {
    console.warn('No se pudo cargar el historial:', err);
  }
  histOffset += data.length;

  if (empty) empty.style.display = (reset && data.length === 0) ? 'block' : 'none';

  data.forEach(c => {
    const item = document.createElement('div');
    item.className = 'hist-item' + (c.id === conversacionActual ? ' active' : '');
    item.innerHTML = `
      <button class="hist-item-main" type="button">
        <span class="hist-item-title">${escapeHtml(c.titulo || 'Conversación')}</span>
        <span class="hist-item-date">${fechaRelativa(c.updated_at)}</span>
      </button>
      <button class="hist-item-del" type="button" title="Borrar conversación">${iconTrash()}</button>`;
    item.querySelector('.hist-item-main').addEventListener('click', () => abrirConversacion(c.id));
    item.querySelector('.hist-item-del').addEventListener('click', (e) => {
      e.stopPropagation();
      borrarConversacion(c.id, item);
    });
    list.appendChild(item);
  });

  if (verMas) verMas.style.display = (data.length === HIST_PAGE) ? 'block' : 'none';
}

// Abre una conversación guardada: reconstruye el chat y el historial en memoria.
async function abrirConversacion(id) {
  let msgs = [];
  try {
    const { data } = await db.from('chat_mensajes')
      .select('rol, contenido')
      .eq('conversacion_id', id)
      .order('created_at', { ascending: true });
    msgs = data || [];
  } catch (err) {
    console.warn('No se pudo abrir la conversación:', err);
    mostrarToastSafe('No se pudo abrir la conversación');
    return;
  }

  historial.length = 0;
  historyEl().innerHTML = '';
  msgs.forEach(m => {
    if (m.rol === 'user') renderUser(m.contenido);
    else renderAssistantDone(m.contenido);
    historial.push({ role: m.rol, content: m.contenido });
  });
  conversacionActual = id;
  cerrarDrawer();
  scrollDown();
}

// Borra una conversación (cascade elimina sus mensajes).
async function borrarConversacion(id, itemEl) {
  if (!confirm('¿Borrar esta conversación? No se puede deshacer.')) return;
  try {
    await db.from('chat_conversaciones').delete().eq('id', id);
    itemEl?.remove();
    if (id === conversacionActual) conversacionActual = null;
  } catch (err) {
    console.warn('No se pudo borrar la conversación:', err);
    mostrarToastSafe('No se pudo borrar la conversación');
  }
}

// ============ COMPOSER ============
function autosize() {
  const i = document.getElementById('chat-input');
  i.style.height = 'auto';
  i.style.height = Math.min(i.scrollHeight, 160) + 'px';
}
function updateSendState() {
  const i = document.getElementById('chat-input');
  const btn = document.getElementById('btn-send');
  const cc = document.getElementById('char-count');
  const has = i.value.trim().length > 0;
  btn.disabled = !has || busy;
  cc.textContent = i.value.length;
}
function wireComposer() {
  const input = document.getElementById('chat-input');
  const btn = document.getElementById('btn-send');
  input.addEventListener('input', () => { autosize(); updateSendState(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(input.value); }
  });
  btn.addEventListener('click', () => enviar(input.value));
}

// ============ DISCLAIMER (cerrable, persiste) ============
function wireDisclaimer() {
  const disc = document.getElementById('disclaimer');
  const btn = document.getElementById('btn-disclaimer-close');
  if (!disc || !btn) return;
  if (localStorage.getItem('asistente-disclaimer-cerrado') === '1') {
    disc.style.display = 'none';
  }
  btn.addEventListener('click', () => {
    disc.style.display = 'none';
    localStorage.setItem('asistente-disclaimer-cerrado', '1');
  });
}

// ============ NUEVA CONVERSACIÓN ============
function wireNueva() {
  document.getElementById('btn-nueva').addEventListener('click', () => {
    // La conversación actual ya quedó guardada; basta con empezar una nueva en limpio.
    conversacionActual = null;
    historial.length = 0;
    location.reload();
  });
}
