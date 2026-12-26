// =====================================================================================================================
// Editor UI: code editor with highlighting, preview (Dialog spread / book screen), tooltips, clicks, animation.
// =====================================================================================================================
const $ = id => document.getElementById(id);

const UI = {
  src: $('src'), hl: $('hl'), gutter: $('gutter'), view: $('view'),
  fileName: 'libro.bb', script: null, dialog: true, zoomSel: 0, zoom: 3, spread: 0, page: 0,
  searches: {},      // page id -> {query, scroll} of its [search]
  override: [null, null], bookOverride: null, vars: new Map(), varsKey: '',
  hits: [], mouse: null, frame: 0, animated: false, problems: [], lastCaretPage: null, edited: false,
  sprites: new Map(), sampleLoaded: true,
};

// ------------------------------------------------------------------------------------------------- highlighting
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TAGS = new Set(['b', 'i', 'u', 's', 'obf', 'color', 'grad', 'hover', 'link', 'url', 'center', 'right', 'p', 'cols',
  'table', 'pics', 'craft', 'inv', ...BL.STATIONS, 'h1', 'h2', 'h3', 'big', 'box', 'back', 'if', 'tabs', 'search', 'img', 'frame', 'sp', 'to', 'br', 'hr', 'clear', 'bar',
  'skin', 'model', 'sprite', 'rule', 'toprule', 'fill', 'cell', 'tallcell', 'sides', 'toggle', 'tooltip', 'row', 'leader', 'else',
  'next', 'page', 'book', 'var', 'colors', 'define', 'use']);

function highlightTag(t) {
  // t = "[...]" ; name, =value, attributes
  const m = /^\[(\/?)([a-zA-Z0-9]+)/.exec(t);
  if (!m || !TAGS.has(m[2].toLowerCase())) return esc(t);
  let out = `<span class="${m[1] ? 'tk-close' : 'tk-tag'}">[${m[1]}${esc(m[2])}</span>`;
  let rest = t.substring(m[0].length, t.length - 1);
  const re = /(\s*)([^\s=\]"]+)?(=)?("(?:\\.|[^"\\])*"?|[^\s\]]*)?/y;
  let i = 0, first = true;
  while (i < rest.length) {
    re.lastIndex = i;
    const r = re.exec(rest);
    if (!r || r[0] === '') { out += esc(rest.substring(i)); break; }
    out += r[1];
    if (first && !r[1] && r[3] === undefined && r[2] === undefined) { out += esc(r[0]); }
    else if (first && !r[1] && r[2] === undefined) {      // [tag=value
      out += `<span class="tk-tag">=</span>${valueHtml(r[4] || '')}`;
    } else {
      if (r[2]) out += `<span class="tk-attr">${esc(r[2])}</span>`;
      if (r[3]) out += `<span class="tk-attr">=</span>${valueHtml(r[4] || '')}`;
    }
    first = false;
    i += r[0].length;
  }
  return out + `<span class="${m[1] ? 'tk-close' : 'tk-tag'}">]</span>`;
}
const valueHtml = v => `<span class="${v.startsWith('"') ? 'tk-str' : 'tk-val'}">${esc(v).replace(/\{(\w+)\}/g, '<span class="tk-param">{$1}</span>')}</span>`;

function highlightLine(l) {
  if (/^\s*\/\//.test(l)) return `<span class="tk-com">${esc(l)}</span>`;
  if (/^\s*\[page[\s\]]/.test(l)) return `<span class="tk-page">${esc(l)}</span>`;
  let out = '', i = 0;
  while (i < l.length) {
    const c = l[i];
    if (c === '\\' && l[i + 1] === '[') { out += '<span class="tk-esc">\\[</span>'; i += 2; continue; }
    if (c === '[') {
      let j = i + 1, q = false;
      while (j < l.length && (q || l[j] !== ']')) { if (l[j] === '\\') j++; else if (l[j] === '"') q = !q; j++; }
      if (j < l.length) { out += highlightTag(l.substring(i, j + 1)); i = j + 1; continue; }
    }
    if (c === '{') {
      const m = /^\{\w+\}/.exec(l.substring(i));
      if (m) { out += `<span class="tk-param">${m[0]}</span>`; i += m[0].length; continue; }
    }
    out += esc(c);
    i++;
  }
  return out;
}

function refreshHighlight() {
  const lines = UI.src.value.split('\n');
  UI.hl.innerHTML = lines.map(highlightLine).join('\n') + '\n';
  const errLines = new Set(UI.problems.map(p => p.line));
  const caret = caretLine();
  let g = '';
  for (let i = 1; i <= lines.length; i++) {
    g += errLines.has(i) ? `<span class="err">● ${i}</span>\n` : i === caret ? `<span class="cur">${i}</span>\n` : i + '\n';
  }
  UI.gutter.innerHTML = g;
  syncScroll();
}
function syncScroll() {
  UI.hl.scrollTop = UI.src.scrollTop;
  UI.hl.scrollLeft = UI.src.scrollLeft;
  UI.gutter.scrollTop = UI.src.scrollTop;
}
const caretLine = () => UI.mode === 'visual' ? (UI.caret || 1) : UI.src.value.substring(0, UI.src.selectionStart).split('\n').length;

function showProblems() {
  if (!UI.problems.length) { closePops(); return; }
  const p = $('popProb');
  $('probList').innerHTML = UI.problems.map((x, i) => `<li data-i="${i}">${x.line ? `<b>${tr('Línea')} ${x.line}</b>: ` : ''}${esc(trMsg(x.msg))}</li>`).join('');
  $('probList').querySelectorAll('li').forEach(li => li.onclick = () => { closePops(); jumpTo(UI.problems[+li.dataset.i].line); });
  if (!p.classList.contains('show')) {
    closePops();
    p.classList.add('show');
    const r = $('probPill').getBoundingClientRect();
    p.style.left = Math.max(8, r.right - p.offsetWidth) + 'px';
    p.style.top = Math.max(8, r.top - p.offsetHeight - 8) + 'px';
  }
}

// ------------------------------------------------------------------------------------------------- parse + problems
function reparse() {
  const s = BL.Script.parse(UI.src.value, UI.fileName);
  UI.script = s;
  const key = [...s.vars.keys()].join(',');
  if (key !== UI.varsKey) { UI.vars = new Map(s.vars); UI.varsKey = key; }
  else for (const [k, v] of s.vars) if (!UI.vars.has(k)) UI.vars.set(k, v);
  collectProblems();
  clampPage();
  refreshHighlight();
  draw(true);
  dynKick();
}

/** Game textures the book asked for that are not loaded yet: load them, then draw everything again. */
let dynBusy = false;
async function dynKick() {
  if (dynBusy || !Dyn.pending.size || !Fonts.ready) return;
  dynBusy = true;
  try {
    while (await Dyn.load()) { /* a texture may queue another (the glint texture) */ }
  } finally { dynBusy = false; }
  renderCache.clear();
  collectProblems();
  draw(true);
  if (Dyn.pending.size) setTimeout(dynKick, 0);     // drawing again asked for more (the glint texture of a new item)
  if (UI.mode === 'visual') {
    for (const c of V.sheet.querySelectorAll('.chip[data-raw]')) {
      if (V.thumbs.has(c.dataset.raw) && c.querySelector('img') && c.dataset.done || !/^\[(img|skin|model|inv|craft|anvil|enchant|stonecutter|smithing|grindstone|furnace|brewing|crafter|hopper)/.test(c.dataset.raw)) continue;
      const name = /^\[([a-z]+)/.exec(c.dataset.raw)[1], lab = chipLabel(c.dataset.raw, name);
      const span = c.querySelector('.lab') || c;
      if (span === c) c.innerHTML = lab; else span.innerHTML = lab;
      if (V.thumbs.has(c.dataset.raw)) c.dataset.done = 1;
    }
  }
  if ($('popObj').classList.contains('show') && V.selChip && V.selChip.isConnected) openObject(V.selChip, true);
}

function pageLine(def, msg) {
  const m = /línea (\d+)/.exec(msg);
  return m ? def.line + parseInt(m[1]) - 1 : def.line - 1;
}

function collectProblems() {
  const s = UI.script, out = [], shown = UI.problems;
  for (const e of s.errors) out.push({ line: e.line, msg: e.msg });
  if (Fonts.ready) {
    for (const dialog of [true, false]) {
      const nums = s.numbers(dialog), ed = dialog ? 'Dialog' : 'Libro';
      const run = (def, n) => {
        const r = s.render(def, BL.context(dialog, new Map(s.vars), nums, 0, 0), n);
        for (const w of r.warnings) out.push({ line: pageLine(def, w), msg: `[${ed}] ${w}` });
      };
      s.edition(dialog).forEach((d, i) => run(d, i + 1));
      for (const p of s.pages) if (p.hidden && s.cond(p.cond, dialog, s.vars)) run(p, 0);
    }
  }
  const seen = new Set();
  // while textures are loading nothing can be said yet: dynKick asks again when they are here
  UI.problems = Fonts.ready && Dyn.pending.size ? shown : out.filter(p => { const k = p.line + p.msg; if (seen.has(k)) return false; seen.add(k); return true; });
  const pill = $('probPill'), n = UI.problems.length;
  pill.hidden = !n;
  pill.textContent = tr(n === 1 ? '1 aviso' : n + ' avisos');
  if ($('popProb').classList.contains('show')) showProblems();
}

// ------------------------------------------------------------------------------------------------- preview model
function defs() { return UI.script ? UI.script.edition(UI.dialog) : []; }
function clampPage() {
  const n = defs().length;
  if (UI.dialog) UI.spread = Math.max(0, Math.min(UI.spread, Math.max(0, n - 1))) & ~1;
  else UI.page = Math.max(0, Math.min(UI.page, Math.max(0, n - 1)));
  $('pTotal').textContent = '/ ' + n;
  $('pNum').value = UI.dialog ? UI.spread + 1 : UI.page + 1;
}
function goToNumber(n) {
  UI.override = [null, null];
  UI.bookOverride = null;
  if (UI.dialog) UI.spread = Math.max(0, (n - 1) & ~1);
  else UI.page = n - 1;
  clampPage();
  draw(true);
}

const renderCache = new Map();
function renderDef(def, number, frame) {
  const s = UI.script, glint = Math.floor(Date.now() / 50) % 1650000;
  const key = `${UI.dialog}|${def.index}|${number}|${[...UI.vars].join()}|${BL.D.vanillaIcons}|${JSON.stringify(UI.searches[def.id] || '')}`;
  const c = renderCache.get(key);
  if (c && c.src === s && !c.r.animated) return c.r;
  const ctx = BL.context(UI.dialog, UI.vars, s.numbers(UI.dialog), frame, glint);
  ctx.search = UI.searches[def.id];
  const r = s.render(def, ctx, number);
  r.search = ctx.searching;
  renderCache.set(key, { src: s, r });
  if (renderCache.size > 400) renderCache.clear();
  return r;
}

// ------------------------------------------------------------------------------------------------- drawing
const DIALOG = { W: 384, H: 226, TEXT_X: [37, 217], ROW0: 22, NUMBER_CENTER: [37 + 64, 37 + 244], NAV_Y: 193 };
const BOOK = { W: 192, H: 194 };
const MARGIN = 6;

function draw(force) {
  const cv = UI.view;
  const W = (UI.dialog ? DIALOG.W : BOOK.W) + MARGIN * 2, H = (UI.dialog ? DIALOG.H : BOOK.H) + MARGIN * 2;
  if (!UI.zoomSel) {
    const st = $('stage');
    // whole pixels when there is room; below x3 the book fills the space (drawn bigger and reduced, so it stays sharp)
    const fit = Math.max(0.5, Math.min(6, (st.clientWidth - 8) / W, (st.clientHeight - 8) / H));
    UI.zoom = fit >= 3 ? Math.floor(fit) : Math.ceil(fit) * 2;
    cv.style.width = fit >= 3 ? '' : Math.floor(W * fit) + 'px';
    cv.style.imageRendering = fit >= 3 ? '' : 'auto';
  } else { UI.zoom = UI.zoomSel; cv.style.width = cv.style.imageRendering = ''; }
  const z = UI.zoom;
  if (cv.width !== W * z || cv.height !== H * z) { cv.width = W * z; cv.height = H * z; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = false;
  g.setTransform(z, 0, 0, z, MARGIN * z, MARGIN * z);
  UI.hits = [];
  UI.animated = false;
  UI.hasObf = false;
  if (!Fonts.ready || !UI.script) {
    g.fillStyle = '#18181b';
    g.fillRect(0, 0, W - MARGIN * 2, H - MARGIN * 2);
    g.fillStyle = '#a1a1aa';
    g.font = '10px sans-serif';
    g.fillText(tr('Cargando texturas…'), 20, 30);
    return;
  }
  if (UI.dialog) drawDialog(g); else drawBook(g);
  drawTooltip(g, W - MARGIN * 2, H - MARGIN * 2);
  updateInfo();
  searchField();
}

/** The text field the game shows under the book when a page on view has a [search]. */
function searchField() {
  const def = UI.dialog && currentDefs().find(d => /\[search\b/.test(d.body)), box = $('bookSearchRow'), f = $('bookSearch');
  if (box.hidden !== !def) box.hidden = !def;
  if (!def || f.dataset.page === def.id) return;
  f.dataset.page = def.id;
  f.value = (UI.searches[def.id] || { query: '' }).query;
}

function opts(g, extra) {
  return { g, hits: true, defaultColor: 0, obfFrame: UI.frame, sprites: drawSprite.bind(null, g), ...extra };
}

function drawSprite(g, sp, x, y) {
  const id = sp.atlas.includes('gui') ? `minecraft:gui/sprites/${sp.id}.png` : `minecraft:${sp.id.includes('/') ? sp.id : 'item/' + sp.id}.png`;
  const t = Fonts.textures.get(id);
  if (t === undefined) { Fonts.texture(id).then(() => draw(true)); return; }
  if (t) g.drawImage(t.img, 0, 0, t.w, Math.min(t.h, t.w), x, y, 8, 8);
}

function drawLines(g, r, x, y, maxLines) {
  if (r.animated) UI.animated = true;
  const n = Math.min(r.lines.length, maxLines);
  for (let i = 0; i < n; i++) {
    const res = drawComponent(r.lines[i], x, y + i * 9, opts(g));
    UI.hits.push(...res.hits);
    if (!UI.hasObf && JSON.stringify(r.lines[i]).includes('"obfuscated":true')) UI.hasObf = true;
  }
}

function drawDialog(g) {
  const spread = Fonts.textures.get('bookui:gui/spread.png');
  if (spread) g.drawImage(spread.img, 0, 0, DIALOG.W, DIALOG.H);
  const list = defs(), total = list.length, nums = [null, null];
  for (let side = 0; side < 2; side++) {
    const idx = UI.spread + side;
    const ov = UI.override[side];
    const def = ov || list[idx];
    if (!def) continue;
    nums[side] = String(idx + 1);
    const r = renderDef(def, ov ? 0 : idx + 1, UI.frame);
    drawLines(g, r, DIALOG.TEXT_X[side], DIALOG.ROW0, BL.DIALOG_PAGE_LINES);
  }
  for (let side = 0; side < 2; side++) {
    if (!nums[side]) continue;
    const w = BL.width(nums[side], false);
    drawComponent({ text: nums[side], color: 0x8A7350 }, DIALOG.NUMBER_CENTER[side] - Math.trunc(w / 2), DIALOG.NAV_Y, opts(g, { hits: false }));
  }
  const df = Fonts.font('bookui:dialog');
  const adv = cp => (df.glyphs.get(cp) || { advance: 6 }).advance;
  if (UI.spread > 0) {
    const x = DIALOG.TEXT_X[0];
    drawComponent({ text: '\uE311', font: 'bookui:dialog', color: 0xFFFFFF }, x + 4, DIALOG.NAV_Y, opts(g, { hits: false }));
    UI.hits.push({ x, y: DIALOG.NAV_Y, w: adv(0xE311) + 8, h: 9, click: { action: 'turn', by: -2 }, hover: tip(tr('Página anterior')) });
  }
  if (UI.spread + 2 < total) {
    const x = DIALOG.TEXT_X[0] + 180 + 128 - adv(0xE310) - 8;
    drawComponent({ text: '\uE310', font: 'bookui:dialog', color: 0xFFFFFF }, x + 4, DIALOG.NAV_Y, opts(g, { hits: false }));
    UI.hits.push({ x, y: DIALOG.NAV_Y, w: adv(0xE310) + 8, h: 9, click: { action: 'turn', by: 2 }, hover: tip(tr('Página siguiente')) });
  }
}
const tip = s => ({ action: 'show_text', value: { text: s, color: 0xAAAAAA } });

function drawBook(g) {
  const book = Fonts.textures.get('minecraft:gui/book.png');
  if (book) { const f = book.w / 256; g.drawImage(book.img, 0, 0, 192 * f, 192 * f, 0, 2, 192, 192); }
  const list = defs(), total = UI.bookOverride ? 1 : list.length;
  const idx = UI.bookOverride ? 0 : UI.page;
  const def = UI.bookOverride || list[idx];
  const msg = tr(`Página ${idx + 1} de ${Math.max(total, 1)}`);
  drawComponent({ text: msg, color: 0 }, 192 - 44 - BL.width(msg, false), 18, opts(g, { hits: false }));
  if (def) drawLines(g, renderDef(def, UI.bookOverride ? 0 : idx + 1, UI.frame), 36, 32, BL.PAGE_LINES);
  const arrow = (name, x, by) => {
    const t = Fonts.textures.get(`minecraft:gui/sprites/widget/${name}.png`);
    if (t) g.drawImage(t.img, 0, 0, t.w, t.h, x, 159, 23, 13);
    UI.hits.push({ x, y: 159, w: 23, h: 13, click: { action: 'turn', by }, hover: null });
  };
  if (!UI.bookOverride && idx + 1 < total) arrow('page_forward', 116, 1);
  if (!UI.bookOverride && idx > 0) arrow('page_backward', 43, -1);
}

function hitAt(p) {
  if (!p) return null;
  for (let i = UI.hits.length - 1; i >= 0; i--) {
    const h = UI.hits[i];
    if (p.x >= h.x && p.x < h.x + h.w && p.y >= h.y && p.y < h.y + h.h) return h;
  }
  return null;
}

function tooltipColors(c) {
  if (typeof c === 'string') c = { text: c };
  const o = { ...c };
  if (o.color != null && BL.TOOLTIP.has(o.color)) o.color = BL.TOOLTIP.get(o.color);
  const kids = c.children || c.extra;
  if (kids) { o.children = kids.map(tooltipColors); delete o.extra; }
  return o;
}

function drawTooltip(g, W, H) {
  const h = hitAt(UI.mouse);
  UI.view.style.cursor = h && h.click ? 'pointer' : 'default';
  if (!h || !h.hover) return;
  let comp;
  if (h.hover.action === 'show_item') comp = { text: '', children: [{ text: h.hover.id.replace(/^minecraft:/, ''), color: 0xFFFFFF }, { text: '\n' }, { text: '(objeto: show_item)', color: 0x555555 }] };
  else comp = tooltipColors(h.hover.value);
  const widths = [];
  measureLines(comp, widths);
  const w = Math.max(...widths, 0);
  const lines = widths.length, th = 8 + (lines - 1) * 10 + (lines > 1 ? 2 : 0);
  let x = UI.mouse.x + 12, y = UI.mouse.y - 12;
  if (x + w + 4 > W + MARGIN) x = Math.max(-MARGIN + 4, UI.mouse.x - 16 - w);
  if (y + th + 4 > H + MARGIN) y = H + MARGIN - th - 4;
  if (y < -MARGIN + 4) y = -MARGIN + 4;
  g.fillStyle = 'rgba(16,0,16,0.94)';
  g.fillRect(x - 3, y - 4, w + 6, 1); g.fillRect(x - 3, y + th + 3, w + 6, 1);
  g.fillRect(x - 3, y - 3, w + 6, th + 6); g.fillRect(x - 4, y - 3, 1, th + 6); g.fillRect(x + w + 3, y - 3, 1, th + 6);
  const grad = g.createLinearGradient(0, y - 3, 0, y + th + 3);
  grad.addColorStop(0, 'rgba(80,0,255,0.31)'); grad.addColorStop(1, 'rgba(40,0,127,0.31)');
  g.fillStyle = grad;
  g.fillRect(x - 3, y - 3, w + 6, 1); g.fillRect(x - 3, y + th + 2, w + 6, 1);
  g.fillRect(x - 3, y - 2, 1, th + 4); g.fillRect(x + w + 2, y - 2, 1, th + 4);
  // lines: 10 px apart, 2 px extra after the first one
  const split = splitLines(comp);
  split.forEach((ln, i) => drawComponent(ln, x, y + i * 10 + (i > 0 ? 2 : 0), { g, defaultColor: 0xFFFFFF, shadow: true, obfFrame: UI.frame }));
}

/** Splits a component at its newlines: one component per line (styles kept). */
function splitLines(comp) {
  const lines = [[]];
  const walk = (c, inh) => {
    if (typeof c === 'string') c = { text: c };
    const s = { ...inh };
    for (const k of ['color', 'font', 'bold', 'italic', 'underlined', 'strikethrough', 'obfuscated']) if (c[k] != null) s[k] = c[k];
    const parts = (c.text || '').split('\n');
    parts.forEach((p, i) => {
      if (i > 0) lines.push([]);
      if (p) lines[lines.length - 1].push({ ...s, text: p });
    });
    for (const k of c.children || c.extra || []) walk(k, s);
  };
  walk(comp, {});
  return lines.map(l => ({ text: '', children: l }));
}
function measureLines(comp, out) {
  for (const ln of splitLines(comp)) {
    const r = drawComponent(ln, 0, 0, { g: { fillRect() {}, drawImage() {}, save() {}, restore() {}, transform() {}, set fillStyle(v) {} } });
    out.push(r.x);
  }
}

// ------------------------------------------------------------------------------------------------- clicks
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = tr(msg);
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), ms);
}

function sideOf(p) { return UI.dialog && p.x >= DIALOG.TEXT_X[1] - 10 ? 1 : 0; }

function runSpec(spec, side, pageId) {
  const s = UI.script;
  if (spec.startsWith('show:')) {
    const id = spec.substring(5), def = s.page(id, UI.dialog);
    if (!def) { toast(`Página no encontrada: ${id}`); return; }
    if (UI.dialog) UI.override[side] = def; else UI.bookOverride = def;
    toast(`Página oculta: ${id}`);
  } else if (spec.startsWith('toggle:')) {
    const v = spec.substring(7);
    UI.vars.set(v, !(UI.vars.get(v) ?? false));
    toast(`${v} = ${UI.vars.get(v) ? 'SÍ' : 'NO'}`);
  } else if (spec.startsWith('search:')) {
    const q = UI.searches[pageId] || { query: '', scroll: 0 };
    UI.searches[pageId] = spec === 'search:clear' ? { query: '', scroll: 0 } : { query: q.query, scroll: +spec.slice(10) };
    if (spec === 'search:clear') $('bookSearch').value = '';
  } else if (spec === 'open') toast('Reabrir libro');
  else toast(`Acción: ${spec}`);
  draw(true);
}

function click(p) {
  const h = hitAt(p);
  if (!h || !h.click) return;
  const c = h.click, side = sideOf(p);
  switch (c.action) {
    case 'turn':
      if (UI.dialog) { UI.spread += c.by; UI.override = [null, null]; } else UI.page += c.by;
      clampPage(); draw(true); break;
    case 'change_page': goToNumber(c.page); break;
    case 'callback': runSpec(c.spec, side, c.pageId); break;
    case 'run_command': {
      toast('Comando: ' + c.value);
      break;
    }
    case 'open_url': toast('URL: ' + c.value); break;
    case 'copy_to_clipboard':
      try { navigator.clipboard.writeText(c.value); } catch (e) { /* ignore */ }
      toast('Copiado: ' + c.value); break;
    case 'suggest_command': toast('Chat: ' + c.value); break;
  }
}

function mousePos(e) {
  const r = UI.view.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (UI.view.width / r.width) / UI.zoom - MARGIN, y: (e.clientY - r.top) * (UI.view.height / r.height) / UI.zoom - MARGIN };
}

// ------------------------------------------------------------------------------------------------- page info + caret sync
function currentDefs() {
  if (!UI.script) return [];
  if (UI.dialog) return [0, 1].map(s => UI.override[s] || defs()[UI.spread + s]).filter(Boolean);
  return [UI.bookOverride || defs()[UI.page]].filter(Boolean);
}
function updateInfo() {
  const ds = currentDefs();
  const parts = ds.map(d => {
    let s = `<b>${esc(d.id)}</b> ${tr('línea')} ${d.line - 1}`;
    if (d.hidden) s += ', ' + tr('oculta');
    return s;
  });
  const vars = [...UI.vars].map(([k, v]) => `${esc(k)}=${v ? tr('SÍ') : 'NO'}`).join(' ');
  $('pageInfo').innerHTML = (parts.join(' &nbsp;|&nbsp; ') || tr('Sin páginas')) + (vars ? ` &nbsp;|&nbsp; variables: ${vars}` : '') +
    (UI.animated ? ' &nbsp;|&nbsp; ' + tr('animada') : '');
}

function syncToCaret() {
  if (!UI.script) return;
  const line = caretLine();
  let def = null;
  for (const p of UI.script.pages) if (p.line - 1 <= line) def = p;
  if (!def || def === UI.lastCaretPage) return;
  UI.lastCaretPage = def;
  const list = defs(), i = list.indexOf(def);
  if (i >= 0) {
    if (UI.dialog) { UI.spread = i & ~1; UI.override = [null, null]; } else { UI.page = i; UI.bookOverride = null; }
  } else if (UI.script.cond(def.cond, UI.dialog, UI.script.vars)) {
    if (UI.dialog) UI.override[1] = def; else UI.bookOverride = def;
  } else return;
  clampPage();
  draw(true);
}

function insert(s) {
  const t = UI.src, a = t.selectionStart, b = t.selectionEnd;
  t.focus();
  t.setRangeText(s, a, b, 'end');
  onEdit();
}
function jumpTo(line, quiet) {
  if (!line) return;
  UI.caret = line;
  if (UI.mode === 'visual') {
    const d = editableLine(line);
    if (d) { caretAtEnd(d); focusSheet(); d.scrollIntoView({ block: 'center' }); }
    refreshGutterOnly();
    syncToCaret();
    return;
  }
  const lines = UI.src.value.split('\n');
  let pos = 0;
  for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
  UI.src.focus();
  if (quiet) UI.src.setSelectionRange(pos, pos); else UI.src.setSelectionRange(pos, pos + (lines[line - 1] || '').length);
  UI.src.scrollTop = Math.max(0, (line - 6) * 20);
  syncScroll();
  refreshHighlight();
  syncToCaret();
}

// ------------------------------------------------------------------------------------------------- loading the game files
/** A ZIP that build.py left inside this page. */
async function embedded(id) {
  const el = $(id), b = await (await fetch('data:application/zip;base64,' + el.textContent.trim())).arrayBuffer();
  el.remove();
  return Zip.open(b);
}

/** Names on screen of the resource packs inside the plugin. */
const THEME_NAMES = { 'template-1': 'Plantilla 1', 'template-3': 'Plantilla 3', 'template-4': 'Plantilla 4' };
async function initAssets(theme) {
  const prog = $('pageInfo');
  try {
    prog.textContent = tr('Cargando texturas…');
    if (!Fonts.plugin) Fonts.plugin = await embedded('zipPlugin');
    if (!Fonts.client) Fonts.client = await embedded('zipGame');
    const plugin = Fonts.plugin;
    const files = {};
    for (const n of plugin.names()) {
      if (/^(charwidths|pics|glints|bigwidths|vanillaicons)\.txt$/.test(n) || /^skins\/.+\.(txt|frames)$/.test(n)) files[n] = await plugin.text(n);
    }
    BL.loadData(files);
    Fonts.themes = plugin.names().map(n => /^bookui-pack-(.+)\.zip$/.exec(n)).filter(Boolean).map(m => m[1]);
    let saved = null;
    try { saved = localStorage.getItem('booklab.theme'); } catch (e) { /* ignore */ }
    theme = theme || (Fonts.themes.includes(saved) ? saved : Fonts.themes.includes('template-1') ? 'template-1' : Fonts.themes[0]);
    const sel = $('theme');
    sel.innerHTML = Fonts.themes.map(t => `<option value="${t}"${t === theme ? ' selected' : ''}>${THEME_NAMES[t] || t}</option>`).join('');
    Lang.adopt(sel);
    const open = async t => Zip.open((await plugin.bytes(`bookui-pack-${t}.zip`)).slice().buffer);
    Fonts.pack = await open('template-1');
    Fonts.theme = theme === 'template-1' ? null : await open(theme);     // only what it changes over template-1
    await Dyn.loadMeta();
    Inv.load(await Fonts.client.text('models.json'), await Fonts.plugin.text('entitymodels.txt'));
    Ent.load(await Fonts.client.text('entities.txt'));
    Fonts.fonts.clear(); Fonts.textures.clear(); Fonts.tintCache.clear(); obfCache.clear(); renderCache.clear(); Dyn.reset();
    const ids = ['minecraft:default', ...Fonts.pack.names().map(n => /^assets\/bookui\/font\/(.+)\.json$/.exec(n)).filter(Boolean).map(m => 'bookui:' + m[1])];
    let done = 0;
    for (const id of ids) {
      prog.textContent = tr(`Cargando fuentes ${++done}/${ids.length}`);
      await Fonts.loadFont(id);
    }
    for (const t of ['minecraft:gui/book.png', 'bookui:gui/spread.png', 'minecraft:gui/sprites/widget/page_forward.png', 'minecraft:gui/sprites/widget/page_backward.png']) await Fonts.texture(t);
    BL.D.glyphMetric = cp => {
      for (const f of ['bookui:img', 'bookui:anim']) {
        const g = Fonts.font(f).glyphs.get(cp);
        if (g && Fonts.fonts.has(f)) return { font: f, height: g.height, ascent: g.ascent, advance: g.advance };
      }
      return null;
    };
    Fonts.ready = true;
    prog.textContent = '';
    V.thumbs.clear();
    Tabs.redraw();
    reparse();
    if (UI.mode === 'visual') renderVisual();
    if (!V.saved || V.saved.collapsed) homeSel();
    await Lib.ready();
  } catch (e) {
    console.error(e);
    prog.textContent = 'Error: ' + e.message;
    Fonts.ready = false;
  }
}

// ------------------------------------------------------------------------------------------------- wiring
let editTimer = 0;
const bookName = () => UI.fileName.replace(/\.[^.]+$/, '') || 'libro';
/** Another text for the book on show. */
function loadText(text, name, images = new Map()) {
  const t = Tabs.make({ id: Tabs.cur.id, name: name || UI.fileName, text, images });
  Tabs.list[Tabs.list.indexOf(Tabs.cur)] = t;
  Tabs.cur = t;
  Tabs.show(t);
  Tabs.saveImages();
}
function newBook() {
  if (!Tabs.open({}, false)) return;
  if (UI.mode === 'visual') placeCaret(V.sheet.children[1], 0); else jumpTo(2, true);
}
/** The sample book inside the plugin, in a tab: the one it already has, brought up to date unless the user changed it. */
async function loadExample() {
  if (Fonts.ready) openFresh('server.bookui', await Package.read((await Fonts.plugin.bytes('books/server.bookui')).slice().buffer));
}
function openFresh(name, b) {
  const d = { name, text: b.text, images: b.images };
  if (!Tabs.free()) return;
  Tabs.keep();
  const old = Tabs.list.find(t => Tabs.title(t) === Tabs.title(d) && !t.edited && t.text !== b.text);
  if (old && !Tabs.list.some(t => t.text === b.text && Tabs.title(t) === Tabs.title(d))) { if (old !== Tabs.cur) Tabs.show(old); loadText(d.text, d.name, d.images); }
  else Tabs.open(d);
}
/** The sample books next to the editor (muestras.js), one tab each; a script, so it also works opened from the disk. */
async function loadSamples(only) {
  if (!Fonts.ready) return;
  await new Promise(done => { const s = document.createElement('script'); s.src = 'muestras.js'; s.onload = s.onerror = done; document.head.append(s); });
  const books = (window.BOOKUI_LIBROS || []).filter(b => only ? b.name === only : !b.extra);
  if (!books.length) { toast('No se encontró muestras.js'); return; }
  for (const { name, data } of books) openFresh(name, await Package.read(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer));
  Tabs.go(Tabs.list.find(t => Tabs.title(t) === Tabs.title(books[0])));
}
const saveDoc = () => Tabs.save();

function onEdit() {
  Tabs.mark(true);
  if (!UI.skipHistory) historyPush();
  if (UI.mode === 'code') refreshHighlight();
  clearTimeout(editTimer);
  editTimer = setTimeout(() => {
    reparse();
    UI.lastCaretPage = null;
    syncToCaret();
    saveDoc();
  }, 150);
}

function saveFile(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function download() {
  saveFile(new Blob([UI.src.value], { type: 'text/plain;charset=utf-8' }), bookName() + '.bb');
  if (!Own.images.size) { Tabs.mark(false); saveDoc(); }
  toast(`Guardado: ${bookName()}.bb` + (Own.images.size ? ' (sin imágenes importadas)' : ''));
}
/** The complete book for the server: <name>.bookui. */
let exporting = false;
const exportBook = () => Tabs.hold(exportNow);
async function exportNow() {
  if (exporting || !Fonts.ready) return;
  exporting = true;
  try {
    if (UI.mode === 'visual') visualChanged();
    clearTimeout(editTimer);
    reparse();
    const r = await Package.write();
    saveFile(r.blob, bookName() + '.bookui');
    Tabs.mark(false);
    saveDoc();
    toast(`Exportado: ${bookName()}.bookui (${r.images + r.textures} imágenes)`);
  } catch (e) { console.error(e); toast('Error al exportar: ' + e.message); }
  finally { exporting = false; reparse(); }
}
/** Each book opens in its own tab. */
async function openFiles(fs) {
  for (const f of fs) {
    try {
      const b = /\.(bb|txt)$/i.test(f.name) ? { text: (await f.text()).replace(/\r\n?/g, '\n') } : await Package.read(await f.arrayBuffer());
      Tabs.open({ name: f.name, text: b.text, images: b.images });
    } catch (e) { console.error(e); toast(`Error al abrir ${f.name}: ${e.message}`); }
  }
}

/** The floating button: the .md files that teach an AI the BB syntax, one by one or all in a zip with their folders. */
function initDocs() {
  const btn = $('aiBtn'), menu = $('aiMenu'), INFO = {
    'SKILL.md': 'Sintaxis, límites y ejemplos', 'items.md': 'IDs de objetos y bloques', 'textures.md': 'Texturas del juego', 'gallery.md': 'Imágenes de la biblioteca',
  };
  let docs = null;
  const base = n => n.replace(/^.*\//, '');
  const show = on => { menu.hidden = !on; btn.setAttribute('aria-expanded', on); };
  const load = async () => {
    if (!docs) { const z = await embedded('zipDocs'); docs = await Promise.all(z.names().map(async n => [n, await z.bytes(n)])); }
    return docs.filter(([n]) => base(n) !== 'gallery.md' || Biblioteca.sections.length);
  };
  btn.onclick = async () => {
    if (!menu.hidden) { show(false); return; }
    try {
      $('aiList').innerHTML = (await load()).map(([n, b]) => `<button class="doc-row" data-n="${esc(n)}"><span>${esc(base(n))}</span><small class="sz">${Math.max(1, Math.round(b.length / 1024))} KB</small><small>${tr(INFO[base(n)] || '')}</small></button>`).join('');
      show(true);
    } catch (e) { console.error(e); toast('Error al leer la documentación'); }
  };
  $('aiList').onclick = async e => {
    const b = e.target.closest('.doc-row');
    if (b) saveFile(new Blob([(await load()).find(([n]) => n === b.dataset.n)[1]], { type: 'text/markdown;charset=utf-8' }), base(b.dataset.n));
  };
  $('aiAll').onclick = async () => saveFile(Zip.write(await load()), 'bookui-docs-ia.zip');
  document.addEventListener('mousedown', e => { if (!e.target.closest('#aiDocs')) show(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { show(false); btn.focus(); } });
}

function setEdition(dialog) {
  if (UI.dialog === dialog) return;
  const cur = currentDefs()[0];
  UI.dialog = dialog;
  $('eDialog').classList.toggle('on', dialog);
  $('eBook').classList.toggle('on', !dialog);
  UI.override = [null, null]; UI.bookOverride = null;
  const i = cur ? defs().findIndex(d => d.id === cur.id) : -1;
  if (i >= 0) { if (dialog) UI.spread = i & ~1; else UI.page = i; }
  clampPage();
  draw(true);
}

function init() {
  Lang.start();
  setBlank();
  UI.fileName = tr('libro') + '.bb';
  UI.src.value = BLANK;
  Tabs.init();
  let mode = 'visual';
  try { mode = localStorage.getItem('booklab.mode') === 'code' ? 'code' : 'visual'; } catch (e) { /* ignore */ }
  UI.mode = mode;
  document.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  $('doc').hidden = mode !== 'visual';
  $('code').hidden = mode !== 'code';
  initVisual();
  $('probPill').onclick = () => { if ($('popProb').classList.contains('show')) closePops(); else showProblems(); };
  UI.src.addEventListener('input', onEdit);
  UI.src.addEventListener('scroll', syncScroll);
  const caret = () => { UI.caret = caretLine(); refreshGutterOnly(); syncToCaret(); refreshToolbar(); };
  UI.src.addEventListener('click', caret);
  UI.src.addEventListener('keyup', e => { if (e.key.startsWith('Arrow') || e.key === 'PageUp' || e.key === 'PageDown') caret(); });
  UI.src.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); insert('  '); }
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); history(e.shiftKey ? 1 : -1); }
      if (k === 'y') { e.preventDefault(); history(1); }
      if (k === 'b' || k === 'i' || k === 'u') { e.preventDefault(); command(k); }
    }
  });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); if (e.shiftKey) download(); else exportBook(); }
    if (k === 'o' && !e.shiftKey) { e.preventDefault(); $('fOpen').click(); }
  });
  $('fileName').onchange = e => { UI.fileName = (e.target.value.trim().replace(/[\\/:*?"<>|]/g, '') || tr('libro')) + '.bb'; e.target.value = bookName(); saveDoc(); Tabs.draw(); };
  $('fileName').onkeydown = e => {
    if (e.key === 'Escape') e.target.value = bookName();
    if (e.key === 'Enter' || e.key === 'Escape') { e.target.blur(); closePops(); }
  };
  $('fOpen').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; openFiles(fs); };
  Lib.init();
  initDocs();
  Menu.init();
  $('bExport').onclick = exportBook;
  // files dropped anywhere: books open; pictures go where they fall on the page, or to «Mis imágenes»
  let leave = 0;
  document.body.addEventListener('dragover', e => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    document.body.classList.add('filedrag');
    clearTimeout(leave);
    leave = setTimeout(() => document.body.classList.remove('filedrag'), 200);
  });
  document.body.addEventListener('drop', e => {
    const fs = [...e.dataTransfer.files];
    if (!fs.length) return;
    e.preventDefault();
    const books = fs.filter(f => /\.(bookui|bb|txt)$/i.test(f.name)), pics = fs.filter(isPicture);
    if (books.length) openFiles(books);
    else if (pics.length) importFiles(pics, !!e.target.closest('#sheet, #src'));
    else toast('Formato no compatible');
  });
  $('eDialog').onclick = () => setEdition(true);
  $('eBook').onclick = () => setEdition(false);
  $('vanillaIcons').onchange = e => { BL.D.vanillaIcons = e.target.checked; Tabs.redraw(); Dyn.reset(); V.thumbs.clear(); renderCache.clear(); collectProblems(); draw(true); dynKick(); };
  $('theme').onchange = e => { try { localStorage.setItem('booklab.theme', e.target.value); } catch (x) { /* ignore */ } initAssets(e.target.value); };
  $('zoom').onchange = e => { UI.zoomSel = +e.target.value; draw(true); };
  window.addEventListener('resize', () => draw(true));
  $('pPrev').onclick = () => { if (UI.dialog) { UI.spread -= 2; UI.override = [null, null]; } else { UI.page--; UI.bookOverride = null; } clampPage(); draw(true); };
  $('pNext').onclick = () => { if (UI.dialog) { UI.spread += 2; UI.override = [null, null]; } else { UI.page++; UI.bookOverride = null; } clampPage(); draw(true); };
  $('pNum').onchange = e => goToNumber(parseInt(e.target.value) || 1);
  UI.view.addEventListener('mousemove', e => { UI.mouse = mousePos(e); draw(); });
  $('bookSearch').addEventListener('input', e => { UI.searches[e.target.dataset.page] = { query: e.target.value, scroll: 0 }; draw(true); });
  UI.view.addEventListener('mouseleave', () => { UI.mouse = null; draw(); });
  UI.view.addEventListener('click', e => click(mousePos(e)));
  document.addEventListener('keydown', e => {
    if (e.target === UI.src || e.target.closest('#sheet, .pop, input, select, textarea')) return;
    if (e.key === 'ArrowRight') $('pNext').click();
    if (e.key === 'ArrowLeft') $('pPrev').click();
    if (e.key === 'Escape') { UI.override = [null, null]; UI.bookOverride = null; draw(true); }
  });
  setInterval(() => {
    UI.frame++;
    if (UI.animated || UI.hasObf) draw();
  }, 50);
  reparse();
  if (UI.mode === 'visual') { renderVisual(); placeCaret(V.sheet.children[1], 0); }
  historyReset();
  (async () => {
    await Tabs.load();
    Store.del('plugin'); Store.del('client');        // older versions kept the .jar files here
    try { if (localStorage.getItem('booklab.lib')) Lib.setOpen(true); } catch (e) { /* ignore */ }
    await initAssets();
    if (location.hash === '#guia') await loadSamples('encantamientos.bookui');        // Abrir-guia.html
    if (location.hash === '#muestras') await loadSamples();    // Ver-libros.html
  })();
}

function refreshGutterOnly() {
  if (UI.mode === 'visual') { const caret = caretLine(); const pg = UI.script ? [...UI.script.pages].reverse().find(p => p.line - 1 <= caret) : null;
    $('cursorInfo').innerHTML = `${tr('Línea')} <b>${caret}</b>` + (pg ? `, ${tr('página')} <b>${esc(pg.id)}</b>` : ''); return; }
  const n = UI.src.value.split('\n').length, caret = caretLine(), errLines = new Set(UI.problems.map(p => p.line));
  let g = '';
  for (let i = 1; i <= n; i++) g += errLines.has(i) ? `<span class="err">● ${i}</span>\n` : i === caret ? `<span class="cur">${i}</span>\n` : i + '\n';
  UI.gutter.innerHTML = g;
  const pg = UI.script ? [...UI.script.pages].reverse().find(p => p.line - 1 <= caret) : null;
  $('cursorInfo').innerHTML = `${tr('Línea')} <b>${caret}</b>` + (pg ? `, ${tr('página')} <b>${esc(pg.id)}</b>` : '');
}

// the textures of the game are the end of the page: everything has to be there
document.addEventListener('DOMContentLoaded', init);
