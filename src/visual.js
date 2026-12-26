// =====================================================================================================================
// Visual editor: the .bb text shown as formatted text (one <div> per source line). Paired tags on a line become styled
// spans that keep their exact opening tag; everything else (images, separators, directives…) becomes a chip that keeps
// its raw text. Serialising the sheet gives back the exact source, so both modes edit the same file.
// =====================================================================================================================
const V = {
  sheet: document.getElementById('sheet'),
  thumbs: new Map(),
  saved: null,
};

// ------------------------------------------------------------------------------------------------- tokenising a line
const SLOT_TAGS = new Set(['inv', 'craft', ...BL.STATIONS]);
/** The slot objects with fixed slots: label, their slots' names, result?, and what a new one starts with. */
const STATION_UI = {
  craft: { label: 'Mesa de crafteo', res: true, body: '- - - - - - - - - -> -', attrs: {} },
  anvil: { label: 'Yunque', slots: ['Objeto', 'Material'], res: true, body: 'diamond_sword enchanted_book -> diamond_sword*', attrs: { text: 'Mi espada', cost: '5' } },
  enchant: { label: 'Mesa de encantamientos', slots: ['Objeto', 'Lapislázuli'], body: 'diamond_sword [img=lapis_lazuli count=3]', attrs: { l1: 'Filo I', c1: '5', l2: 'Filo III', c2: '15', l3: 'Filo V', c3: '30' } },
  stonecutter: { label: 'Cortapiedras', res: true, body: 'stone stone_slab stone_stairs stone_bricks chiseled_stone_bricks -> [img=stone_slab count=2]', attrs: { sel: '1' } },
  smithing: { label: 'Mesa de herrería', slots: ['Plantilla', 'Equipo', 'Material'], res: true, body: 'netherite_upgrade_smithing_template diamond_chestplate netherite_ingot -> netherite_chestplate', attrs: { title: 'Mejorar equipo' } },
  grindstone: { label: 'Piedra de afilar', slots: ['Objeto', 'Otro igual'], res: true, body: 'diamond_pickaxe* - -> diamond_pickaxe', attrs: { xp: '12' } },
  furnace: { label: 'Horno', slots: ['Ingrediente', 'Combustible'], res: true, body: 'raw_iron coal -> iron_ingot', attrs: { fuel: '70', progress: '50' } },
  brewing: { label: 'Soporte para pociones', slots: ['Polvo de blaze', 'Ingrediente', 'Poción 1', 'Poción 2', 'Poción 3'], body: 'blaze_powder nether_wart potion potion potion', attrs: { fuel: '100', progress: '50' } },
  crafter: { label: 'Fabricador', res: true, body: '- - - - - - - - - -> -', attrs: {} },
  hopper: { label: 'Tolva', slots: ['1', '2', '3', '4', '5'], body: '- - - - -', attrs: {} },
};
/** How many item slots an object has, its result apart. */
const slotCount = t => t.name === 'craft' || t.name === 'crafter' ? 9 : t.name === 'stonecutter' ? 1 + cutSize(t).cols * cutSize(t).rows : STATION_UI[t.name].slots.length;
const cutSize = t => ({ cols: Math.max(1, Math.min(4, parseInt(getA(t, 'cols')) || 4)), rows: Math.max(1, Math.min(4, parseInt(getA(t, 'rows')) || 3)) });
const slotBody = (t, it) => { const n = slotCount(t); return padSlots(it, n).slice(0, n).map(x => x || '-').join(' ') + (STATION_UI[t.name].res ? ' -> ' + (it[n] || '-') : ''); };
function lineTokens(l) {
  const out = [];
  let text = '', i = 0;
  const flush = () => { if (text) out.push({ t: 'text', s: text }); text = ''; };
  while (i < l.length) {
    const c = l[i];
    if (c === '\\' && l[i + 1] === '[') { text += '['; i += 2; continue; }
    if (c === '[') {
      let j = i + 1, q = false;
      while (j < l.length && (q || l[j] !== ']')) { if (l[j] === '\\') j++; else if (l[j] === '"') q = !q; j++; }
      const m = /^\[(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(l.substring(i, j + 1));
      if (j < l.length && m) {
        flush();
        out.push({ t: 'tag', raw: l.substring(i, j + 1), close: !!m[1], name: m[2].toLowerCase() });
        i = j + 1;
        continue;
      }
    }
    text += c;
    i++;
  }
  flush();
  // an inventory or crafting grid is one object: its item list belongs to it
  for (let k = 0; k < out.length; k++) {
    const t = out[k];
    if (t.t !== 'tag' || t.close || !SLOT_TAGS.has(t.name)) continue;
    const e = out.findIndex((u, q) => q > k && u.t === 'tag' && u.close && u.name === t.name);
    if (e < 0) continue;
    const raw = out.slice(k, e + 1).map(u => u.t === 'tag' ? u.raw : u.s.replace(/\[/g, '\\[')).join('');
    out.splice(k, e - k + 1, { t: 'tag', raw, close: false, name: t.name });
  }
  // pair opening and closing tags (proper nesting only; anything else stays a chip)
  const stack = [];
  out.forEach((t, i) => {
    if (t.t !== 'tag') return;
    if (!t.close) { stack.push(i); return; }
    for (let k = stack.length - 1; k >= 0; k--) {
      if (out[stack[k]].name === t.name) { out[stack[k]].mate = i; t.mate = stack[k]; stack.length = k; return; }
    }
  });
  return out;
}

/** True when the whole line is one paired tag: returns {name, open, inner, close}. */
function outerTag(bb) {
  const t = lineTokens(bb);
  if (t.length >= 2 && t[0].t === 'tag' && !t[0].close && t[0].mate === t.length - 1) {
    return { name: t[0].name, open: t[0].raw, close: t[t.length - 1].raw, inner: bb.substring(t[0].raw.length, bb.length - t[t.length - 1].raw.length) };
  }
  return null;
}

// ------------------------------------------------------------------------------------------------- bb -> html
const escA = s => esc(s).replace(/"/g, '&quot;');
function cssColor(v) {
  if (!v) return null;
  const n = UI.script ? UI.script.color(v.trim(), null, []) : null;
  return n == null ? null : '#' + n.toString(16).padStart(6, '0');
}
function tagValue(raw) {
  const m = /^\[[a-zA-Z0-9]+=("(?:\\.|[^"\\])*"|[^\s\]]*)/.exec(raw);
  if (!m) return '';
  let v = m[1];
  if (v.startsWith('"')) v = v.slice(1, -1).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
  return v;
}
function tagAttr(raw, key) {
  const m = new RegExp('\\s' + key + '=("(?:\\\\.|[^"\\\\])*"|[^\\s\\]]*)').exec(raw);
  if (!m) return null;
  let v = m[1];
  if (v.startsWith('"')) v = v.slice(1, -1).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
  return v;
}
const stripTags = s => s.replace(/\[\/?[a-zA-Z][^\]]*\]/g, '');

function spanHtml(open, close, name, inner) {
  let style = '', title = '';
  if (name === 'color') { const c = cssColor(tagValue(open)); if (c) style = `color:${c}`; }
  if (name === 'grad') {
    const cs = tagValue(open).split(',').map(cssColor).filter(Boolean);
    if (cs.length > 1) style = `background-image:linear-gradient(90deg,${cs.join(',')})`;
  }
  if (name === 'hover') title = tagValue(open) ? stripTags(tagValue(open)) : (tagAttr(open, 'item') || '');
  if (name === 'link') {
    for (const k of ['page', 'show', 'cmd', 'copy', 'suggest', 'action']) { const v = tagAttr(open, k); if (v != null) title = `${k}: ${v}`; }
  }
  if (name === 'url') title = tagValue(open);
  return `<span data-k="${name}" data-o="${escA(open)}" data-c="${escA(close)}"${style ? ` style="${style}"` : ''}${title ? ` title="${escA(title)}"` : ''}>${inner}</span>`;
}

function chipLabel(raw, name) {
  const v = tagValue(raw);
  const thumb = (name === 'img' || name === 'frame' || name === 'skin' || name === 'model' || SLOT_TAGS.has(name)) ? thumbOf(raw) : null;
  const img = thumb ? `<img src="${thumb}" alt="">` : '';
  switch (name) {
    case 'img': {
      const sz = tagAttr(raw, 'size');
      const n = tagAttr(raw, 'count');
      const own = v.startsWith(BL.OWN) ? Own.images.get(v.slice(BL.OWN.length)) : null;
      const moves = own ? own.frames > 1 && !/\sstill\b/.test(raw) : /\sanim\b/.test(raw);
      return img + (v.endsWith('*') ? '✦ ' : moves ? '▶ ' : '') + esc(v.replace(/\*$/, '').replace(/^.*\//, '')) + (sz ? ` ${esc(sz)}px` : '') + (n ? ` ×${esc(n)}` : '');
    }
    case 'frame': { const i = tagAttr(raw, 'icon'), n = tagAttr(raw, 'count'); return img + tr('marco') + (i ? ' ' + (i.endsWith('*') ? '✦ ' : '') + esc(i.replace(/[*~!]$/, '').replace(/^.*\//, '')) : '') + (n ? ` ×${esc(n)}` : ''); }
    case 'skin': return img + esc(v);
    case 'model': return img + esc(v) + (/\sanim\b/.test(raw) ? ' ' + tr('(animado)') : '');
    case 'hr': return tr('Separador');
    case 'clear': return tr('↓ salto bajo la imagen');
    case 'inv': return img + tr('inventario');
    case 'r': return '&amp;r';
    case 'bar': { const t = parseTag(raw); return `<i class="barchip ${barStyle(t)}" style="--c:${barTint(t)}"><b style="width:${Math.max(0, Math.min(100, parseFloat(v) || 0))}%"></b></i>${esc(v)}%`; }
    case 'to': return `→ ${Lang.en ? 'column' : 'columna'} ${esc(v)}`;
    case 'sp': return `${Lang.en ? 'space' : 'espacio'} ${esc(v)}px`;
    case 'br': return v ? `${esc(v)} ${Lang.en ? 'blank lines' : 'líneas en blanco'}` : tr('salto');
    case 'toggle': return `${tr('SÍ')}/NO: ${esc(tagAttr(raw, 'var') || '')}`;
    case 'tooltip': {
      const u = tagAttr(raw, 'icon') ? thumbOf(`[img=${tagAttr(raw, 'icon')}]`) : null;
      return `<i class="toastchip${/^(blanco|white)$/i.test(v) ? ' light' : ''}${/^(izquierda|left)$/i.test(tagAttr(raw, 'iconpos') || '') ? ' left' : ''}"><span><b style="color:${cssColor(tagAttr(raw, 'titlecolor')) || ''}">${esc(tagAttr(raw, 'title') || '')}</b><em style="color:${cssColor(tagAttr(raw, 'summarycolor')) || ''}">${esc(tagAttr(raw, 'summary') || '')}</em></span>${u ? `<img src="${u}" alt="">` : ''}</i>`;
    }
    case 'use': return `macro: ${esc(v)}`;
    case 'define': return `define: ${esc(raw.replace(/^\[define\s*/, '').replace(/\]$/, ''))}`;
    case 'book': return `${tr('libro')}: ${esc(tagAttr(raw, 'title') || '')}`;
    case 'var': return `variable: ${esc(raw.slice(5, -1))}`;
    default: return STATION_UI[name] ? img + tr(STATION_UI[name].label).toLowerCase().replace(/ \(.*/, '') : esc(raw.length > 42 ? raw.substring(0, 40) + '…]' : raw);
  }
}
const BLOCKS = new Set(['book', 'var', 'colors', 'define', 'table', 'craft', ...BL.STATIONS, 'cols', 'next', 'tabs', 'search', 'p', 'if', 'else', 'box', 'back', 'pics']);
function chipHtml(t) {
  return `<span class="chip${t.close || BLOCKS.has(t.name) ? ' blk' : ''}${(SLOT_TAGS.has(t.name) || t.name === 'tooltip') && !t.close ? ' invchip' : ''}" contenteditable="false" data-raw="${escA(t.raw)}" title="${escA(t.raw)}">${t.close ? esc(t.raw) : chipLabel(t.raw, t.name)}</span>`;
}

function toksHtml(toks, a, b) {
  b = Math.min(b, toks.length);
  let out = '';
  for (let i = a; i < b; i++) {
    const t = toks[i];
    if (t.t === 'text') out += esc(t.s);
    else if (!t.close && t.mate > i && t.mate < b) { out += spanHtml(t.raw, toks[t.mate].raw, t.name, toksHtml(toks, i + 1, t.mate)); i = t.mate; }
    else out += chipHtml(t);
  }
  return out;
}

/** One source line -> {cls, html} for its <div>. */
function lineHtml(l) {
  if (/^\s*\/\//.test(l)) return { cls: 'com', html: esc(l) || '<br>' };
  const pm = /^\s*\[page(\s[^\]]*)?\]\s*$/.exec(l);
  if (pm) {
    const id = tagAttr(l, 'id') || '?', flags = [];
    if (/\shidden\b/.test(l)) flags.push('oculta');
    const cond = tagAttr(l, 'if');
    if (cond) flags.push(cond === 'dialog' ? 'Dialog' : cond === 'book' ? 'Libro' : 'si ' + cond);
    return { cls: 'pg', html: `<span class="chip page" contenteditable="false" data-raw="${escA(l)}" title="${escA(l)}">${tr('Página')}: ${esc(id)}${flags.length ? ' (' + esc(flags.join(', ')) + ')' : ''}</span>` };
  }
  if (!l) return { cls: '', html: '<br>' };
  return { cls: '', html: toksHtml(lineTokens(l), 0, Infinity) };
}

function fillLine(div, l) {
  const r = lineHtml(l);
  div.className = r.cls;
  div.innerHTML = r.html;
  if (r.cls === 'pg') div.contentEditable = 'false'; else div.removeAttribute('contenteditable');
}

const TABLE_OPEN = /^\s*\[table(\s[^\]]*)?\]\s*$/i, TABLE_CLOSE = /^\s*\[\/table\]\s*$/i;
function renderVisual() {
  const lines = UI.src.value.split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (TABLE_OPEN.test(l)) {
      let j = i + 1;
      while (j < lines.length && !TABLE_CLOSE.test(lines[j]) && !/^\s*\[page[\s\]]/.test(lines[j])) j++;
      if (j < lines.length && TABLE_CLOSE.test(lines[j])) {
        // a table is one object: its first line shows the grid, the other lines stay (hidden) to keep the line count
        out.push(`<div class="tb" contenteditable="false" data-line="${escA(lines[i])}">${tableEditHtml(lines.slice(i, j + 1))}</div>`);
        for (let k = i + 1; k <= j; k++) out.push(`<div class="hid" contenteditable="false" data-line="${escA(lines[k])}"></div>`);
        i = j;
        continue;
      }
    }
    const r = lineHtml(l);
    out.push(`<div${r.cls ? ` class="${r.cls}"` : ''}${r.cls === 'pg' ? ' contenteditable="false"' : ''}>${r.html}</div>`);
  }
  V.sheet.innerHTML = out.join('');
  ensureTail();
  queueSizePages();
}
const isFixed = d => d.classList.contains('pg') || d.classList.contains('tb') || d.classList.contains('hid') || d.classList.contains('com');
/** Every page header and table needs an editable line below it. */
function ensureTail() {
  for (const d of [...V.sheet.children]) {
    const n = d.nextElementSibling;
    const needs = (d.classList.contains('pg') && (!n || n.classList.contains('pg'))) ||
      ((d.classList.contains('hid') || d.classList.contains('tb')) && !n);
    if (needs) { const e = document.createElement('div'); e.innerHTML = '<br>'; d.after(e); }
  }
}
/** First editable line at or after `line` (1-based). */
function editableLine(line) {
  const kids = V.sheet.children;
  for (let i = Math.max(0, line - 1); i < kids.length; i++) if (!isFixed(kids[i])) return kids[i];
  return kids[kids.length - 1];
}

// ------------------------------------------------------------------------------------------------- html -> bb
function nodeBb(n) {
  if (n.nodeType === 3) return n.nodeValue.replace(/\u00a0/g, ' ').replace(/\u200b/g, '').replace(/\[(?=\/?[a-zA-Z])/g, '\\[');
  if (n.nodeType !== 1) return '';
  if (n.dataset.raw != null) return n.dataset.raw;
  if (n.tagName === 'BR') return '';
  const inner = [...n.childNodes].map(nodeBb).join('');
  if (n.dataset.o != null) return n.dataset.o + inner + (n.dataset.c || `[/${n.dataset.k}]`);
  const wrap = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's' }[n.tagName];
  return wrap && inner ? `[${wrap}]${inner}[/${wrap}]` : inner;
}
function lineBb(div) {
  if (div.dataset && div.dataset.line != null) return div.dataset.line;
  if (div.classList && div.classList.contains('com')) return div.textContent.replace(/\u00a0/g, ' ');
  return nodeBb(div);
}
function sheetBb() {
  const out = [];
  let loose = null;
  for (const n of V.sheet.childNodes) {
    if (n.nodeType === 1 && (n.tagName === 'DIV' || n.tagName === 'P')) {
      if (loose != null) { out.push(loose); loose = null; }
      // a pasted/nested block: each inner div is its own line
      const kids = [...n.children].filter(k => k.tagName === 'DIV' || k.tagName === 'P');
      if (kids.length && !(n.classList.contains('com'))) {
        let cur = '';
        for (const k of n.childNodes) {
          if (k.nodeType === 1 && (k.tagName === 'DIV' || k.tagName === 'P')) { if (cur) out.push(cur); cur = ''; out.push(lineBb(k)); }
          else cur += nodeBb(k);
        }
        if (cur) out.push(cur);
      } else out.push(lineBb(n));
    } else loose = (loose || '') + nodeBb(n);
  }
  if (loose != null) out.push(loose);
  return out.join('\n');
}

const hasPage = t => /^\s*\[page[\s\]]/m.test(t);
let BLANK = '[page id=pagina-1]\n';
const setBlank = (l = Lang.cur) => { BLANK = l === 'en' ? '[page id=page-1]\n' : '[page id=pagina-1]\n'; };
const isBlank = s => /^\[page id=(pagina|page)-1\]$/.test(s.trim());

function visualChanged() {
  V.sheet.querySelectorAll(':scope > .tb').forEach(syncTable);
  ensureTail();
  queueSizePages();
  let text = sheetBb();
  if (!hasPage(text)) {
    // the book always has a first page: text written before it would not show anywhere
    const body = text.replace(/^\n+/, '');
    text = BLANK + body;
    UI.src.value = text;
    renderVisual();
    placeCaret(V.sheet.children[1], body.length ? body.split('\n')[0].length : 0);
    onEdit();
    return;
  }
  if (text === UI.src.value) return;
  UI.src.value = text;
  onEdit();
}

/** Caret inside `div` after `chars` visible characters (or at its start). */
function placeCaret(div, chars) {
  if (!div) return;
  const w = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  let t, last = null;
  while ((t = w.nextNode())) {
    last = t;
    if (chars <= t.nodeValue.length) break;
    chars -= t.nodeValue.length;
  }
  const r = document.createRange();
  // nothing can be typed inside an object: the caret goes to one of its sides
  const chip = last && last.parentNode.closest('.chip');
  if (chip) { if (chars > 0) r.setStartAfter(chip); else r.setStartBefore(chip); }
  else if (last) r.setStart(last, Math.min(chars, last.nodeValue.length)); else r.setStart(div, 0);
  r.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  focusSheet();
}

/** Enter: splits the line at the caret into two source lines. Formatting stays on both halves; an empty new
 *  line keeps only the alignment (a new line after a title is plain text). */
function splitLine() {
  const r = sheetRange();
  if (!r) return;
  if (!r.collapsed) r.deleteContents();
  const div = lineDiv(r.startContainer === V.sheet ? V.sheet.childNodes[r.startOffset] : r.startContainer);
  if (!div) return;
  const before = document.createRange(), after = document.createRange();
  before.selectNodeContents(div); before.setEnd(r.startContainer, r.startOffset);
  after.selectNodeContents(div); after.setStart(r.startContainer, r.startOffset);
  const bb = rng => { const d = document.createElement('div'); d.appendChild(rng.cloneContents()); return d.classList.contains('com') ? d.textContent : nodeBb(d); };
  const isCom = div.classList.contains('com');
  const a = isCom ? before.toString() : bb(before), b = isCom ? after.toString() : bb(after);
  let next = b;
  // a line of pictures has no text, but it is not empty
  if (!isCom && !stripTags(b).replace(/\\\[/g, '[').trim() && !after.cloneContents().querySelector('.chip')) {
    const o = outerTag(lineBb(div));
    next = o && (o.name === 'center' || o.name === 'right') ? `[${o.name}][/${o.name}]` : '';
  }
  fillLine(div, a);
  const d = document.createElement('div');
  fillLine(d, next);
  // an empty aligned line needs a text node for the caret to land inside the tag
  const empty = d.querySelector('span[data-k]');
  if (empty && !empty.textContent) empty.appendChild(document.createTextNode('​'));
  div.after(d);
  placeCaret(d, 0);
  if (empty && !b.trim()) placeCaret(d, 1);
  visualChanged();
}

/**
 * Backspace at the start of a line / Delete at its end: joins it with the line above / below (the browser will not
 * do it across objects), so pictures, mobs and models can be put side by side.
 */
function joinLine(forward) {
  const r = sheetRange();
  if (!r || !r.collapsed) return false;
  const div = lineDiv(r.startContainer === V.sheet ? V.sheet.childNodes[r.startOffset] : r.startContainer);
  if (!div || isFixed(div) || div.classList.contains('com')) return false;
  const len = div.textContent.replace(/\u200b/g, '').length, at = textBefore(div, r.startContainer, r.startOffset);
  if (forward ? at < len : at > 0) return false;
  const top = forward ? div : div.previousElementSibling, bottom = forward ? div.nextElementSibling : div;
  if (!top || !bottom || isFixed(top) || isFixed(bottom) || top.classList.contains('com') || bottom.classList.contains('com')) return false;
  const kids = n => [...n.childNodes].filter(k => k.nodeName !== 'BR');
  const keep = kids(top), moved = kids(bottom);
  top.replaceChildren(...keep, ...moved);
  if (!top.childNodes.length) top.innerHTML = '<br>';
  bottom.remove();
  const c = document.createRange();
  if (keep.length) c.setStartAfter(keep[keep.length - 1]); else c.setStart(top, 0);
  c.collapse(true);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(c);
  visualChanged();
  return true;
}

// ------------------------------------------------------------------------------------------------- thumbnails
function thumbOf(raw) {
  if (!Fonts.ready) return null;
  if (V.thumbs.has(raw)) return V.thumbs.get(raw);
  let url = null;
  try {
    const s = BL.Script.parse('[page id=t]\n' + raw, 't.bb');
    const r = s.render(s.pages[0], BL.context(true, new Map(), s.numbers(true), 0, 0), 1);
    // blocks are drawn finer than one pixel: four times larger, then averaged, so their colours survive
    const K = (raw.match(/[a-z][a-z0-9_]+/g) || []).some(n => Inv.has(n)) ? 4 : 1, W = 300, H = r.lines.length * 9 + 190;     // tall pictures hang below their line
    const cv = document.createElement('canvas');
    cv.width = W * K; cv.height = H * K;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = false;
    g.scale(K, K);
    r.lines.forEach((ln, i) => drawComponent(ln, 4, 12 + i * 9, { g, defaultColor: 0, obfFrame: 0, sprites: () => {} }));
    if (K > 1) {
      const s = g.getImageData(0, 0, W * K, H * K).data, small = new ImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let R = 0, G = 0, B = 0, A = 0;
        for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const q = ((y * K + i) * W * K + x * K + j) * 4, a = s[q + 3]; R += s[q] * a; G += s[q + 1] * a; B += s[q + 2] * a; A += a; }
        if (A) small.data.set([R / A, G / A, B / A, A / (K * K)], (y * W + x) * 4);
      }
      cv.width = W; cv.height = H;
      g.putImageData(small, 0, 0);
    }
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      if (d[(y * cv.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 >= 0) {
      const o = document.createElement('canvas');
      o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
      o.getContext('2d').drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
      url = o.toDataURL();
    }
  } catch (e) { url = null; }
  if (Dyn.pending.size) { dynKick(); return url; }    // textures still loading: drawn again when they arrive
  V.thumbs.set(raw, url);
  return url;
}

// ------------------------------------------------------------------------------------------------- selection helpers
function lineDiv(node) {
  while (node && node.parentNode !== V.sheet) node = node.parentNode;
  return node && node.nodeType === 1 ? node : null;
}
function sheetRange() {
  const sel = getSelection();
  if (!sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (V.sheet.contains(r.commonAncestorContainer)) return r;
  if (!r.intersectsNode(V.sheet)) return null;
  // a selection that runs past the sheet (select-all, dragging outside) counts only inside it
  const c = r.cloneRange();
  if (!V.sheet.contains(c.startContainer)) c.setStart(V.sheet, 0);
  if (!V.sheet.contains(c.endContainer)) c.setEnd(V.sheet, V.sheet.childNodes.length);
  return c;
}
function selectedLines(r) {
  return [...V.sheet.children].filter(d => r.intersectsNode(d) && !(r.collapsed === false && d === lineDiv(r.endContainer) && r.endOffset === 0 && r.endContainer !== V.sheet && d !== lineDiv(r.startContainer) && !textBefore(d, r.endContainer, r.endOffset)));
}
/** Visible characters of `div` before (node, offset). */
function textBefore(div, node, offset) {
  const x = document.createRange();
  x.selectNodeContents(div);
  try { x.setEnd(node, offset); } catch (e) { return 0; }
  return x.toString().replace(/\u200b/g, '').length;
}
/** The selection as (line, character) pairs, so it survives rebuilding the lines. */
function saveOffsets() {
  const r = sheetRange();
  if (!r) return null;
  const lines = selectedLines(r);
  if (!lines.length) return null;
  const first = lines[0], last = lines[lines.length - 1];
  const a = first.contains(r.startContainer) ? textBefore(first, r.startContainer, r.startOffset) : 0;
  const b = last.contains(r.endContainer) ? textBefore(last, r.endContainer, r.endOffset) : last.textContent.replace(/\u200b/g, '').length;
  return { a: [lineIndex(first), a], b: [lineIndex(last), b] };
}
function pointAt(div, chars) {
  const w = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  let t, last = null;
  while ((t = w.nextNode())) {
    if (t.parentNode.closest('.chip')) continue;
    last = t;
    const len = t.nodeValue.replace(/\u200b/g, '').length;
    if (chars <= len) return [t, Math.min(chars + (t.nodeValue.startsWith('\u200b') ? 1 : 0), t.nodeValue.length)];
    chars -= len;
  }
  return last ? [last, last.nodeValue.length] : [div, div.childNodes.length];
}
function restoreOffsets(o) {
  if (!o) return;
  const kids = V.sheet.children, da = kids[o.a[0]], db = kids[o.b[0]];
  if (!da || !db) return;
  const r = document.createRange();
  r.setStart(...pointAt(da, o.a[1]));
  r.setEnd(...pointAt(db, o.b[1]));
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  focusSheet();
}
function ancestorK(node, ks) {
  for (let n = node; n && n !== V.sheet; n = n.parentNode) if (n.nodeType === 1 && n.dataset.k && ks.includes(n.dataset.k)) return n;
  return null;
}
function unwrap(el) {
  const p = el.parentNode;
  while (el.firstChild) p.insertBefore(el.firstChild, el);
  p.removeChild(el);
}
/**
 * Gives the editor the keyboard without moving anything: the selection is set first, then the box that holds it (the
 * sheet, or a table cell) is focused without scrolling. Focusing first would put the caret at the top of the book for
 * a moment (the preview jumped to page 1).
 */
function focusSheet() {
  const s = getSelection(), r = s.rangeCount ? s.getRangeAt(0) : null;
  const host = (r && cellOf(r.startContainer)) || V.sheet;
  if (document.activeElement === host) return;
  const keep = r && V.sheet.contains(r.startContainer) ? r.cloneRange() : null;
  host.focus({ preventScroll: true });
  if (keep) { s.removeAllRanges(); s.addRange(keep); }
}
function caretAtEnd(div) {
  const r = document.createRange();
  r.selectNodeContents(div);
  r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
function lineIndex(div) { return [...V.sheet.children].indexOf(div); }

// ------------------------------------------------------------------------------------------------- commands
const INLINE = { b: '[b]', i: '[i]', u: '[u]', s: '[s]', obf: '[obf]' };
const SWATCHES = [['ink', 'Tinta'], ['muted', 'Gris'], ['title', 'Título'], ['accent', 'Acento'], ['link', 'Enlace'], ['ok', 'Verde'], ['bad', 'Rojo'], ['warn', 'Naranja'],
  ['heading', 'Marrón'], ['demo', 'Magenta'], ['tab', 'Azul'], ['faded', 'Apagado'], ['gold', 'Oro'], ['dark_purple', 'Púrpura'], ['dark_aqua', 'Turquesa']];
const swatchCss = k => '#' + ((BL.PALETTE[k] ?? BL.NAMED[k]) || 0).toString(16).padStart(6, '0');

/** Wraps the selection (per line) in a tag; when the selection sits inside that tag already, removes it. */
function wrapVisual(open, close, k, replaceKs) {
  const r = sheetRange();
  if (!r || r.collapsed) { toast('Selecciona el texto primero'); return; }
  const cell = cellOf(r.commonAncestorContainer);
  if (cell) { wrapCell(cell, r, open, close, k, replaceKs); return; }
  if (cellOf(r.startContainer) || cellOf(r.endContainer)) { toast('La selección abarca varias celdas'); return; }
  const inside = ancestorK(r.commonAncestorContainer, replaceKs || [k]);
  if (inside && replaceKs) {            // color / link / hover: retarget the existing tag
    const keep = saveOffsets(), div = lineDiv(inside);
    if (open == null) unwrap(inside);
    else { inside.dataset.o = open; inside.dataset.k = k; inside.dataset.c = close; }
    fillLine(div, lineBb(div));
    visualChanged();
    restoreOffsets(keep);
    return;
  }
  if (inside && !replaceKs) { const keep = saveOffsets(); const div = lineDiv(inside); unwrap(inside); fillLine(div, lineBb(div)); visualChanged(); restoreOffsets(keep); return; }
  if (open == null) return;
  const lines = selectedLines(r);
  const keep = saveOffsets();
  const sel = getSelection();
  for (const div of lines) {
    const sub = document.createRange();
    sub.selectNodeContents(div);
    if (div.contains(r.startContainer) || div === r.startContainer) sub.setStart(r.startContainer, r.startOffset);
    if (div.contains(r.endContainer) || div === r.endContainer) sub.setEnd(r.endContainer, r.endOffset);
    if (sub.collapsed || isFixed(div)) continue;
    const span = document.createElement('span');
    span.dataset.k = k; span.dataset.o = open; span.dataset.c = close;
    span.appendChild(sub.extractContents());
    sub.insertNode(span);
    // drop empty leftovers the split may leave behind
    div.querySelectorAll('span[data-k]').forEach(s => { if (!s.textContent && !s.querySelector('.chip')) s.remove(); });
    fillLine(div, hoistBlocks(lineBb(div)));
  }
  sel.removeAllRanges();
  visualChanged();
  restoreOffsets(keep);
}

/** Keeps line-level tags outermost: [b][center]x[/center][/b] -> [center][b]x[/b][/center]. */
const LINE_TAGS = new Set(['center', 'right', 'h1', 'h2', 'h3']);
function hoistBlocks(bb) {
  for (let guard = 0; guard < 8; guard++) {
    const o = outerTag(bb);
    if (!o || LINE_TAGS.has(o.name)) return o && o.name !== 'h1' && o.name !== 'h2' && o.name !== 'h3' ? o.open + hoistBlocks(o.inner) + o.close : bb;
    const i = outerTag(o.inner);
    if (!i || !LINE_TAGS.has(i.name)) return bb;
    bb = i.open + o.open + i.inner + o.close + i.close;
  }
  return bb;
}

/** Line-level formats: headings toggle, alignment replaces. Works on bb strings. */
function lineFormat(bb, cmd) {
  let align = null, head = null, inner = bb;
  let o = outerTag(inner);
  if (o && (o.name === 'center' || o.name === 'right')) { align = o.name; inner = o.inner; o = outerTag(inner); }
  if (o && /^h[123]$/.test(o.name)) { head = o.name; inner = o.inner; }
  if (/^h[123]$/.test(cmd)) head = head === cmd ? null : cmd;
  else align = cmd === 'left' ? null : cmd;
  if (!inner && !head && !align) return '';
  if (head) inner = `[${head}]${inner}[/${head}]`;
  if (align) inner = `[${align}]${inner}[/${align}]`;
  return inner;
}

function lineVisual(cmd) {
  const r = sheetRange();
  let lines = r ? selectedLines(r).filter(d => !isFixed(d)) : [];
  if (!lines.length) { toast('Sin línea activa'); return; }
  const full = lines.filter(d => stripTags(lineBb(d)).replace(/\u200b/g, '').trim());
  if (full.length) lines = full;
  const keep = saveOffsets();
  for (const div of lines) fillLine(div, lineFormat(lineBb(div), cmd));
  visualChanged();
  restoreOffsets(keep);
}

/** Puts the caret where the mouse is (dragging something over the page). */
function caretFromPoint(e) {
  let r = null;
  if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(e.clientX, e.clientY);
  else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(e.clientX, e.clientY); if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); } }
  if (!r || !V.sheet.contains(r.startContainer)) return;
  const n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode, chip = n.closest('.chip');
  if (chip) { r = document.createRange(); r.setStartAfter(chip); }
  const line = lineDiv(r.startContainer);
  if (line && isFixed(line) && !cellOf(r.startContainer)) return;
  r.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
function insertVisual(raw, ownLine) {
  let r = sheetRange();
  if (!r) { caretAtEnd(V.sheet.lastElementChild || V.sheet); r = sheetRange(); }
  if (!r) return;
  if (ownLine) {
    const div = lineDiv(r.endContainer) || V.sheet.lastElementChild;
    let after = blockEnd(div);
    for (const l of raw.split('\n')) {
      const d = document.createElement('div');
      fillLine(d, l);
      after.after(d);
      after = d;
    }
    caretAtEnd(after);
  } else {
    r.deleteContents();
    const t = document.createElement('template');
    const toks = lineTokens(raw);
    t.innerHTML = toksHtml(toks, 0, Infinity);
    const frag = t.content, last = frag.lastChild;
    r.insertNode(frag);
    if (last) { const s = getSelection(); const nr = document.createRange(); nr.setStartAfter(last); nr.collapse(true); s.removeAllRanges(); s.addRange(nr); }
  }
  visualChanged();
}

// --- code-mode counterparts
function wrapCode(open, close) {
  const t = UI.src, a = t.selectionStart, b = t.selectionEnd;
  if (a === b) { toast('Selecciona el texto primero'); return; }
  const sel = t.value.substring(a, b);
  t.focus();
  if (open == null) return;
  t.setRangeText(open + sel + close, a, b, 'select');
  onEdit();
}
function lineCode(cmd) {
  const t = UI.src, v = t.value;
  const a = v.lastIndexOf('\n', t.selectionStart - 1) + 1;
  let b = v.indexOf('\n', Math.max(t.selectionEnd - (t.selectionEnd > t.selectionStart && v[t.selectionEnd - 1] === '\n' ? 1 : 0), a));
  if (b < 0) b = v.length;
  const out = v.substring(a, b).split('\n').map(l => /^\s*(\/\/|\[page[\s\]])/.test(l) ? l : lineFormat(l, cmd)).join('\n');
  t.focus();
  t.setRangeText(out, a, b, 'select');
  onEdit();
}
function insertCode(raw, ownLine) {
  const t = UI.src;
  t.focus();
  if (ownLine) {
    let e = t.value.indexOf('\n', t.selectionEnd);
    if (e < 0) e = t.value.length;
    t.setRangeText('\n' + raw, e, e, 'end');
  } else t.setRangeText(raw, t.selectionStart, t.selectionEnd, 'end');
  onEdit();
}

// --- dispatch
const visualMode = () => UI.mode === 'visual';
function wrap(open, close, k, replaceKs) { visualMode() ? wrapVisual(open, close, k, replaceKs) : wrapCode(open, close); }
function insertBb(raw, ownLine) { visualMode() ? insertVisual(raw, ownLine) : insertCode(raw, ownLine); }

function command(cmd, btn) {
  if (visualMode()) {
    // a selected bar takes text decorations (they style its percentage): the toolbar wraps the whole object
    const chip = loneChip();
    if (chip && /^\[bar[\s=\]]/.test(chip.dataset.raw) && ['b', 'i', 'u', 's', 'obf', 'color'].includes(cmd)) {
      const r = document.createRange(); r.setStartBefore(chip); r.setEndAfter(chip);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
    // in a table cell the alignment buttons align the column
    const cell = cellOf(sheetRange() && sheetRange().startContainer);
    if (cell && (cmd === 'left' || cmd === 'center' || cmd === 'right')) { alignColumn(cell, cmd[0]); return; }
  }
  switch (cmd) {
    case 'undo': history(-1); return;
    case 'redo': history(1); return;
    case 'b': case 'i': case 'u': case 's': case 'obf': wrap(INLINE[cmd], `[/${cmd}]`, cmd); return;
    case 'reset': insertBb('[r]', false); return;
    case 'h1': case 'h2': case 'h3': case 'left': case 'center': case 'right':
      visualMode() ? lineVisual(cmd) : lineCode(cmd); return;
    case 'hr': insertBb('[hr]', true); return;
    case 'clear': insertBb('[clear]', true); return;
    case 'page': {
      const ids = new Set(UI.script ? UI.script.pages.map(p => p.id) : []);
      let n = ids.size + 1;
      while (ids.has('pagina-' + n)) n++;
      insertBb(`\n[page id=pagina-${n}]\n`, true);
      return;
    }
    case 'color': openPop('popColor', btn); return;
    case 'fmt': {
      if ($('popFmt').classList.contains('show')) { closePops(); return; }
      openPop('popFmt', btn);
      btn.classList.add('open');
      refreshToolbar();
      return;
    }
    case 'link': openLink(btn); return;
    case 'hover': openHover(btn); return;
    case 'img': Lib.toggle(); return;
    case 'table': insertTable(btn); return;
    case 'frame': insertBb(`[frame=${Lang.en ? 'task' : 'cuadrado'} icon=diamond]`, true); setTimeout(() => selectLastChip('frame'), 0); return;
    case 'bar': insertBb('[bar=50 num]', true); setTimeout(() => selectLastChip('bar'), 0); return;
    case 'tooltip':
      insertBb(`[tooltip=${tr('negro')} icon=diamond title="${tr('Título')}" summary="${tr('Resumen')}"]`, true); setTimeout(() => selectLastChip('tooltip'), 0); return;
    case 'toggle': insertBb(`[toggle var=${tr('opcion')}]`, false); setTimeout(() => selectLastChip('toggle'), 0); return;
    case 'tabs': case 'search': {
      const def = currentDefs()[0], id = def ? def.id : 'x', L = (n, a = '') => `[link page=${id}${a}]${n}[/link]`, w = Lang.en ? ['One', 'Two', 'Three'] : ['Uno', 'Dos', 'Tres'];
      insertBb(cmd === 'tabs' ? `\n[tabs active=0]\n${w.map(x => L(x)).join('\n')}\n[/tabs]` : `\n[search rows=8]\n${L(w[0], ' icon=diamond note=1')}\n${L(w[1], ' icon=apple note=2')}\n${L(w[2], ' icon=book note=3')}\n[/search]`, true);
      return;
    }
    case 'inv':
      if (!Fonts.ready) return;
      V.invSel = -1;
      insertBb('[inv cols=4 rows=2]- - - - - - - -[/inv]', true); setTimeout(() => selectLastChip('inv'), 0); return;
  }
}

// ------------------------------------------------------------------------------------------------- popovers
function saveSel() {
  if (visualMode()) { const r = sheetRange(); V.saved = r ? r.cloneRange() : null; }
  else V.saved = [UI.src.selectionStart, UI.src.selectionEnd];
}
/** Puts the caret at the end of the page on show: where an element goes when nobody has clicked on the text yet. */
function homeSel() {
  const def = currentDefs()[0];
  if (visualMode()) {
    const kids = [...V.sheet.children], heads = kids.filter(k => k.classList.contains('pg'));
    const head = heads.find(k => def && new RegExp(`\\bid="?${def.id}"?[\\s\\]]`).test(k.firstChild.dataset.raw)) || heads[0];
    if (!head) return;
    const next = kids.indexOf(heads[heads.indexOf(head) + 1]);
    const lines = kids.slice(kids.indexOf(head) + 1, next < 0 ? undefined : next);
    if (!lines.length) return;
    const line = lines.findLast(l => l.textContent.trim() || l.querySelector('.chip, table')) || lines[0];
    const r = document.createRange();
    r.selectNodeContents(line);
    r.collapse(!line.textContent.trim() && !line.querySelector('.chip, table'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    V.saved = r.cloneRange();
  } else {
    const lines = UI.src.value.split('\n');
    let a = def ? def.line - 1 : 0, b = a;
    while (b + 1 < lines.length && !/^\s*\[page[\s\]]/.test(lines[b + 1])) b++;
    while (b > a && !lines[b].trim()) b--;
    const at = lines.slice(0, b + 1).join('\n').length;
    UI.src.setSelectionRange(at, at);
    V.saved = [at, at];
  }
}
function restoreSel() {
  if (!V.saved || visualMode() !== !Array.isArray(V.saved) || (visualMode() && (!V.sheet.contains(V.saved.startContainer) || (V.saved.collapsed && V.saved.startContainer === V.sheet)))) homeSel();
  if (!V.saved) return;
  if (visualMode()) { const s = getSelection(); s.removeAllRanges(); s.addRange(V.saved); focusSheet(); }
  else { UI.src.focus(); UI.src.setSelectionRange(V.saved[0], V.saved[1]); }
}
function closePops() {
  document.querySelectorAll('.pop.show').forEach(p => p.classList.remove('show'));
  document.querySelectorAll('#toolbar button.dd.open').forEach(b => b.classList.remove('open'));
  Menu.closed();
}
function openPop(id, anchor) {
  saveSel();
  closePops();
  const p = $(id);
  p.classList.add('show');
  const r = anchor.getBoundingClientRect();
  const w = p.offsetWidth;
  p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  p.style.top = (r.bottom + 8) + 'px';
  return p;
}
function selectionTag(ks) {
  if (!visualMode()) return null;
  const r = sheetRange();
  return r ? ancestorK(r.commonAncestorContainer, ks) : null;
}
const quote = v => /^[^\s\]"]+$/.test(v) ? v : '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';

function applyColor(v) {
  closePops(); restoreSel();
  if (v == null) wrap(null, null, 'color', ['color']);
  else wrap(`[color=${v}]`, '[/color]', 'color', visualMode() ? ['color'] : null);
}

const LINK_HINT = { page: 'id o número de página', show: 'id de página oculta', cmd: '/comando', url: 'https://…', copy: 'texto a copiar', suggest: '/msg ' };
function openLink(btn) {
  const cur = selectionTag(['link', 'url']);
  const p = openPop('popLink', btn);
  let kind = 'page', val = '';
  if (cur) {
    if (cur.dataset.k === 'url') { kind = 'url'; val = tagValue(cur.dataset.o); }
    else for (const k of ['page', 'show', 'cmd', 'copy', 'suggest']) { const v = tagAttr(cur.dataset.o, k); if (v != null) { kind = k; val = v; } }
  }
  $('linkKind').value = kind; $('linkVal').value = val; $('linkVal').placeholder = tr(LINK_HINT[kind]);
  $('pageIds').innerHTML = UI.script ? UI.script.pages.map(pg => `<option value="${escA(pg.id)}">`).join('') : '';
  $('linkDel').style.display = cur ? '' : 'none';
  setTimeout(() => $('linkVal').focus(), 0);
  return p;
}
function applyLink(remove) {
  const kind = $('linkKind').value, v = $('linkVal').value.trim();
  closePops(); restoreSel();
  if (remove) { wrap(null, null, 'link', ['link', 'url']); return; }
  if (!v) return;
  if (kind === 'url') wrap(`[url=${quote(v)}]`, '[/url]', 'url', visualMode() ? ['link', 'url'] : null);
  else wrap(`[link ${kind}=${quote(v)}]`, '[/link]', 'link', visualMode() ? ['link', 'url'] : null);
}
function openHover(btn, value) {
  if (value != null) restoreSel();        // back from the picture panel
  const cur = selectionTag(['hover']);
  openPop('popHover', btn || $('toolbar').querySelector('[data-cmd=hover]'));
  const v = value != null ? value : cur ? tagValue(cur.dataset.o) : '';
  $('hoverTip').innerHTML = tipHtml(v);
  wireTip($('hoverTip'), () => {}, nv => openHover(null, nv));
  $('hoverDel').style.display = cur ? '' : 'none';
  setTimeout(() => { const ta = $('hoverTip').querySelector('.tipval'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 0);
}
function applyHover(remove) {
  const v = tipFromText($('hoverTip').querySelector('.tipval').value);
  closePops(); restoreSel();
  if (remove) { wrap(null, null, 'hover', ['hover']); return; }
  if (!v.trim()) return;
  wrap(`[hover=${quote(v)}]`, '[/hover]', 'hover', visualMode() ? ['hover'] : null);
}

// ------------------------------------------------------------------------------------------------- history (both modes)
const H = { stack: [], pos: -1, timer: 0 };
function historyReset() { H.stack = [UI.src.value]; H.pos = 0; }
function historyPush() {
  clearTimeout(H.timer);
  H.timer = setTimeout(() => {
    if (H.stack[H.pos] === UI.src.value) return;
    H.stack.length = H.pos + 1;
    H.stack.push(UI.src.value);
    if (H.stack.length > 200) H.stack.shift();
    H.pos = H.stack.length - 1;
  }, 350);
}
function history(d) {
  clearTimeout(H.timer);
  if (H.stack[H.pos] !== UI.src.value) { H.stack.length = H.pos + 1; H.stack.push(UI.src.value); H.pos++; }
  const p = H.pos + d;
  if (p < 0 || p >= H.stack.length) return;
  H.pos = p;
  UI.src.value = H.stack[p];
  if (visualMode()) renderVisual();
  refreshHighlight();
  UI.skipHistory = true;
  onEdit();
  UI.skipHistory = false;
}

// ------------------------------------------------------------------------------------------------- toolbar state
function refreshToolbar() {
  const on = new Set();
  if (visualMode()) {
    const r = sheetRange();
    const ks = node => { const o = new Set(); for (let n = node; n && n !== V.sheet; n = n.parentNode) if (n.nodeType === 1 && n.dataset.k) o.add(n.dataset.k); return o; };
    if (r && r.collapsed) ks(r.startContainer).forEach(k => on.add(k));
    else if (r) {
      // a style is "on" when every selected character has it
      const w = document.createTreeWalker(V.sheet, NodeFilter.SHOW_TEXT);
      let t, first = true;
      while ((t = w.nextNode())) {
        if (!r.intersectsNode(t) || !t.nodeValue.replace(/\u200b/g, '').trim() || t.parentNode.closest('.chip')) continue;
        if (t === r.startContainer && r.startOffset >= t.nodeValue.length) continue;
        if (t === r.endContainer && r.endOffset === 0) continue;
        const k = ks(t);
        if (first) { k.forEach(x => on.add(x)); first = false; } else for (const x of [...on]) if (!k.has(x)) on.delete(x);
      }
    }
  }
  document.querySelectorAll('#toolbar button[data-cmd]').forEach(b => {
    const c = b.dataset.cmd;
    b.classList.toggle('on', on.has(c) || (c === 'link' && on.has('url')) || (c === 'fmt' && on.has('obf')));
  });
  document.querySelectorAll('#popFmt .mi').forEach(b => b.classList.toggle('on', on.has(b.dataset.fmt)));
  // what makes no sense where the caret is: line formats in a table cell, line formats on a selected bar
  const r = visualMode() ? sheetRange() : null;
  const cell = r ? cellOf(r.startContainer) : null, chip = visualMode() ? loneChip() : null;
  const bar = chip && /^\[bar[\s=\]]/.test(chip.dataset.raw);
  const off = new Set(cell ? ['h1', 'h2', 'h3', 'table', 'page', 'hr', 'clear', 'bar', 'inv', 'frame', 'tooltip'] : bar ? ['h1', 'h2', 'h3', 'left', 'center', 'right', 'link', 'hover', 'img', 'table', 'hr', 'clear', 'page', 'bar', 'toggle', 'inv', 'frame', 'tooltip'] : []);
  document.querySelectorAll('#toolbar button[data-cmd]').forEach(b => {
    b.disabled = off.has(b.dataset.cmd);
    if (cell && ['left', 'center', 'right'].includes(b.dataset.cmd)) b.classList.toggle('on', (cell.dataset.al || 'l') === b.dataset.cmd[0]);
  });
  if (cell) showTableBar(); else $('tblBar').classList.remove('show');
}

// ------------------------------------------------------------------------------------------------- wiring
function setMode(mode) {
  if (UI.mode === mode) return;
  if (UI.mode === 'visual') { const t = sheetBb(); if (t !== UI.src.value) { UI.src.value = t; onEdit(); } }
  UI.mode = mode;
  document.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  $('doc').hidden = mode !== 'visual';
  $('code').hidden = mode !== 'code';
  const line = UI.caret || 1;
  if (mode === 'visual') {
    renderVisual();
    const d = editableLine(line);
    if (d) { caretAtEnd(d); focusSheet(); d.scrollIntoView({ block: 'center' }); }
  } else {
    refreshHighlight();
    jumpTo(line, true);
  }
  try { localStorage.setItem('booklab.mode', mode); } catch (e) { /* ignore */ }
  refreshToolbar();
}

function initVisual() {
  const s = V.sheet;
  s.addEventListener('input', visualChanged);
  s.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'b' || k === 'i' || k === 'u') { e.preventDefault(); command(k); }
      if (k === 'z') { e.preventDefault(); history(e.shiftKey ? 1 : -1); }
      if (k === 'y') { e.preventDefault(); history(1); }
      if (k === 'a') {
        e.preventDefault();
        const r = document.createRange(); r.selectNodeContents(cellOf(sheetRange() && sheetRange().startContainer) || V.sheet);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      }
    }
    const cell = cellOf(sheetRange() && sheetRange().startContainer);
    if (cell) {
      if (e.key === 'Tab') { e.preventDefault(); moveCell(cell, e.shiftKey ? -1 : 1, 0); }
      else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); moveCell(cell, 0, e.shiftKey ? -1 : 1); }
      return;
    }
    if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); splitLine(); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && !e.isComposing && !e.ctrlKey && joinLine(e.key === 'Delete')) e.preventDefault();
  });
  // a page header, table or comment never goes away by deleting text around it: only its own "Eliminar" removes it
  s.addEventListener('beforeinput', e => {
    const t = e.inputType || '';
    if (!t.startsWith('delete') && !t.startsWith('insert')) return;
    const cell = cellOf(sheetRange() && sheetRange().startContainer);
    if (cell) {
      // a cell is one line: no new lines, and nothing is deleted past its edges
      if (t === 'insertParagraph' || t === 'insertLineBreak') { e.preventDefault(); return; }
      const tr0 = e.getTargetRanges ? e.getTargetRanges() : [], rr = tr0.length ? tr0[0] : sheetRange();
      if (!cell.contains(rr.startContainer) || !cell.contains(rr.endContainer)) e.preventDefault();
      return;
    }
    const tr = e.getTargetRanges ? e.getTargetRanges() : [];
    let r = sheetRange();
    if (tr.length && t.startsWith('delete')) { r = document.createRange(); r.setStart(tr[0].startContainer, tr[0].startOffset); r.setEnd(tr[0].endContainer, tr[0].endOffset); }
    const sel = sheetRange();
    if (!r || (r.collapsed && !t.startsWith('delete')) || !crossesFixed(r)) return;
    e.preventDefault();
    // a plain Backspace/Delete against a page header or table does nothing (the caret stays where it is)
    if (sel && sel.collapsed) return;
    safeDelete(r);
    if (t === 'insertText' && e.data) document.execCommand('insertText', false, e.data);
    else if (t === 'insertParagraph') document.execCommand('insertParagraph');
  });
  s.addEventListener('copy', e => { if (copyBb(e)) e.preventDefault(); });
  s.addEventListener('cut', e => {
    const chip = loneChip();
    if (!copyBb(e)) return;
    e.preventDefault();
    if (chip) { V.selChip = null; chip.remove(); visualChanged(); } else safeDelete();
  });
  s.addEventListener('paste', e => {
    e.preventDefault();
    const pics = [...e.clipboardData.files].filter(isPicture);
    if (pics.length && !e.clipboardData.getData('text/plain')) { saveSel(); importFiles(pics, true); return; }
    let bb = e.clipboardData.getData('application/x-bookui');
    if (!bb) {
      const m = /<meta name="bookui" content="([^"]*)"/.exec(e.clipboardData.getData('text/html') || '');
      if (m) bb = new DOMParser().parseFromString(m[1], 'text/html').documentElement.textContent;
    }
    if (bb) { pasteBb(bb); return; }
    let text = (e.clipboardData.getData('text/plain') || '').replace(/\r/g, '');
    if (cellOf(sheetRange() && sheetRange().startContainer)) text = text.replace(/\n/g, ' ');
    const parts = text.split('\n');
    parts.forEach((p, i) => {
      if (i > 0) document.execCommand('insertParagraph');
      if (p) document.execCommand('insertText', false, p);
    });
  });
  // pasted rich content or a stray drop must never leave foreign markup
  s.addEventListener('dragover', e => { if (Lib.dragging) { e.preventDefault(); caretFromPoint(e); } });
  s.addEventListener('drop', e => {
    e.preventDefault();
    if (Lib.dragging) { e.stopPropagation(); caretFromPoint(e); const raw = Lib.dragging; focusSheet(); if (raw.pack != null) { saveSel(); Lib.take(raw); return; } insertBb(raw, false); return; }
    if ([...e.dataTransfer.files].some(isPicture)) caretFromPoint(e);      // the body handler imports it and puts it here
  });
  initObjects();
  initTableBar();
  document.addEventListener('selectionchange', () => {
    if (!visualMode()) return;
    const r = sheetRange();
    if (!r) return;
    const d = lineDiv(r.startContainer);
    if (d) {
      const i = lineIndex(d) + 1;
      if (i !== UI.caret) { UI.caret = i; refreshGutterOnly(); syncToCaret(); }
    }
    refreshToolbar();
  });
  // toolbar: keep the selection when clicking buttons
  document.querySelectorAll('#toolbar button[data-cmd]').forEach(b => {
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => command(b.dataset.cmd, b));
  });
  document.querySelectorAll('#popFmt .mi').forEach(b => {
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => { closePops(); restoreSel(); command(b.dataset.fmt, b); });
  });
  document.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  // popovers
  const sw = $('swatches');
  sw.innerHTML = SWATCHES.map(([k, t]) => `<button class="swatch" data-v="${k}" title="${t} (${k})" style="background:${swatchCss(k)}"></button>`).join('') +
    '<button class="swatch none" data-v="" title="Quitar color"></button>';
  Lang.adopt(sw);
  sw.querySelectorAll('button').forEach(b => b.onclick = () => applyColor(b.dataset.v || null));
  $('colorPick').oninput = e => { $('colorHex').value = e.target.value.toUpperCase(); };
  $('colorHex').oninput = e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) $('colorPick').value = e.target.value; };
  $('colorOk').onclick = () => { const v = $('colorHex').value.trim(); if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)) applyColor(v.toUpperCase()); else toast('Color no válido (#RRGGBB)'); };
  $('linkKind').onchange = e => { $('linkVal').placeholder = tr(LINK_HINT[e.target.value]); };
  $('linkOk').onclick = () => applyLink(false);
  $('linkDel').onclick = () => applyLink(true);
  $('linkVal').onkeydown = e => { if (e.key === 'Enter') applyLink(false); };
  $('hoverOk').onclick = () => applyHover(false);
  $('hoverDel').onclick = () => applyHover(true);
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('.pop') && !e.target.closest('#toolbar') && !e.target.closest('#probPill, #menubar') && !e.target.closest('#sheet .chip') && !e.target.closest('#lib')) { closePops(); Lib.cancelPick(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (Lib.open() && !V.pickFor && $('lib').contains(document.activeElement)) Lib.setOpen(false); closePops(); Lib.cancelPick(); } });
}


// ------------------------------------------------------------------------------------------------- objects (chips)
// A chip is one object: a click selects it whole and opens its properties; Supr/Retroceso deletes it.

/** "[img=totem size=24 float]" -> {name, value, attrs: [[k, v|null]...]} */
function parseTag(raw) {
  const m = /^\[([a-zA-Z][a-zA-Z0-9]*)/.exec(raw);
  const t = { name: m ? m[1].toLowerCase() : '', value: null, attrs: [] };
  const rest = raw.substring(m ? m[0].length : 1, raw.length - 1);
  let i = 0;
  const val = () => {
    if (rest[i] === '"') {
      let j = i + 1, v = '';
      while (j < rest.length && rest[j] !== '"') {
        if (rest[j] === '\\' && j + 1 < rest.length) { j++; v += rest[j] === 'n' ? '\n' : rest[j]; } else v += rest[j];
        j++;
      }
      i = j + 1;
      return v;
    }
    let j = i;
    while (j < rest.length && !/\s/.test(rest[j])) j++;
    const v = rest.substring(i, j);
    i = j;
    return v;
  };
  if (rest[0] === '=') { i = 1; t.value = val(); }
  while (i < rest.length) {
    while (i < rest.length && /\s/.test(rest[i])) i++;
    if (i >= rest.length) break;
    let j = i;
    while (j < rest.length && !/[\s=]/.test(rest[j])) j++;
    const k = rest.substring(i, j);
    i = j;
    if (rest[i] === '=') { i++; t.attrs.push([k, val()]); } else t.attrs.push([k, null]);
  }
  return t;
}
/** A tag, or an inventory/crafting object with its item list in t.body. */
function parseObj(raw) {
  const m = /^(\[([a-z]+)\b(?:"(?:\\.|[^"\\])*"|[^\]"])*\])([\s\S]*)\[\/\2\]$/i.exec(raw || '');
  if (!m || !SLOT_TAGS.has(m[2].toLowerCase())) return parseTag(raw);
  const t = parseTag(m[1]);
  t.body = m[3];
  return t;
}
function buildObj(t) { return buildTag(t) + (t.body != null ? t.body.trim() + `[/${t.name}]` : ''); }
function buildTag(t) {
  let s = '[' + t.name;
  if (t.value != null) s += '=' + quote(t.value);
  for (const [k, v] of t.attrs) s += ' ' + k + (v == null ? '' : '=' + quote(v));
  return s + ']';
}
const getA = (t, k) => { const a = t.attrs.find(x => x[0] === k); return a ? (a[1] == null ? true : a[1]) : undefined; };
function setA(t, k, v) {
  const i = t.attrs.findIndex(x => x[0] === k);
  if (v === false || v == null || v === '') { if (i >= 0) t.attrs.splice(i, 1); return; }
  const e = [k, v === true ? null : String(v)];
  if (i >= 0) t.attrs[i] = e; else t.attrs.push(e);
}

function selectChip(chip) {
  document.querySelectorAll('.chip.sel').forEach(c => c.classList.remove('sel'));
  V.selChip = chip;
  if (!chip) return;
  chip.classList.add('sel');
  // no text selection over the object (the browser would paint it blue): the caret sits right after it and the
  // outline marks it as selected
  const r = document.createRange();
  r.setStartAfter(chip);
  r.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  V.selAt = [r.startContainer, r.startOffset];
}
function selectLastChip(name) {
  const r = sheetRange();
  const div = r ? lineDiv(r.startContainer) : null;
  const own = div ? [...div.querySelectorAll('.chip')].filter(c => parseTag(c.dataset.raw || '[x]').name === name) : [];
  const c = own.pop() || [...V.sheet.querySelectorAll('.chip')].filter(c => parseTag(c.dataset.raw || '[x]').name === name).pop();
  if (c) { selectChip(c); openObject(c); }
}

const opt = (v, label, cur) => `<option value="${escA(String(v))}"${String(cur) === String(v) ? ' selected' : ''}>${esc(String(label))}</option>`;
const PAGE_OPTS = cur => opt('', 'Ninguna', cur || '') + (UI.script ? UI.script.pages.map(p => opt(p.id, 'Página ' + p.id, cur)).join('') : '');
const COLOR_OPTS = cur => [['', 'sin tinte'], ['gold', 'oro'], ['accent', 'acento'], ['ok', 'verde'], ['bad', 'rojo'], ['warn', 'naranja'],
  ['link', 'azul'], ['muted', 'gris'], ['dark_purple', 'púrpura'], ['dark_aqua', 'turquesa']].map(([v, l]) => opt(v, l, cur || '')).join('');
const fld = (label, html, hint) => `<label class="fld"><span>${label}</span>${html}</label>${hint ? `<div class="hint">${hint}</div>` : ''}`;

/** Other sizes of an icon glyph: allay_63 <-> allay_36. */
function glyphSiblings(name) {
  const m = /^(.*)_(\d+)$/.exec(name);
  if (!m) return [];
  return [...BL.NAMES.keys()].filter(n => n.startsWith(m[1] + '_') && /^\d+$/.test(n.substring(m[1].length + 1)));
}

function objectForm(t) {
  let h = '';
  const thumb = () => { const u = thumbOf(buildTag(t)); return u ? `<img src="${u}">` : ''; };
  const common = () => `<div class="fldblock"><span>Tooltip</span>${tipHtml(getA(t, 'hover') || '')}</div>` +
    fld('Acción de clic', `<select data-a="page">${PAGE_OPTS(getA(t, 'page'))}</select>`) +
    (V.formInCell ? '' :
      fld('Ajuste de texto', `<select data-a="side">${opt('', 'Ninguno', textSide(t))}${opt('right', 'Derecha', textSide(t))}${opt('left', 'Izquierda', textSide(t))}</select>`)) +
    `<label class="chk2"><input type="checkbox" data-a="float"${getA(t, 'float') ? ' checked' : ''}> Flotante</label>`;
  switch (t.name) {
    case 'img': {
      const glint = (t.value || '').endsWith('*'), base = (t.value || '').replace(/\*$/, '');
      h += `<div class="objhead">${thumb()}<b title="${escA(base)}">${esc(Lib.label(base))}</b><button class="btn" data-act="pick">Cambiar…</button></div>`;
      const ref = BL.picRef(base), native = ref ? ref[3] : 8, mine = base.startsWith(BL.OWN) ? Own.images.get(base.slice(BL.OWN.length)) : null;
      if (glyphSiblings(base).length > 1) {
        h += fld('Tamaño', `<select data-act="variant">${glyphSiblings(base).map(n => opt(n, n.replace(/^.*_/, '') + ' px', base)).join('')}</select>`);
      } else if (mine) {
        const z = getA(t, 'size') || '';
        h += `<label class="fld"><span>Alto (px)</span><input type="range" data-own-size min="${BL.OWN_MIN}" max="${BL.OWN_MAX}" value="${escA(z || native)}"><input class="field num" type="number" min="${BL.OWN_MIN}" max="${BL.OWN_MAX}" data-a="size" placeholder="${native}" value="${escA(z)}"></label>`;
        h += `<div class="hint">Página: ${BL.PAGE_WIDTH} px (libro), ${BL.DIALOG_PAGE_WIDTH} px (Dialog)</div>`;
        if (mine.frames > 1) h += `<label class="chk2"><input type="checkbox" data-act="still"${getA(t, 'still') ? '' : ' checked'}> Animada (${mine.frames} fotogramas)</label>`;
      } else if (ref || BL.NAMES.has(base)) {
        const sizes = [...new Set([native, ...BL.SIZES])].sort((a, b) => a - b);
        h += fld('Tamaño', `<select data-a="size">${sizes.map(z => opt(z === native ? '' : z, z + ' px' + (z === native ? ' (original)' : ''), getA(t, 'size') || '')).join('')}</select>`);
      }
      const whole = Dyn.seriesOf(base);
      if (whole && !glint) {
        h += fld('Fotograma', `<select data-act="part">${opt('', 'Animación', base === whole ? '' : base)}${Dyn.parts(whole).map((x, i) => opt(x, `${i + 1}`, base)).join('')}</select>`);
      } else if (Dyn.isStrip(base) && !glint) h += `<label class="chk2"><input type="checkbox" data-a="anim"${getA(t, 'anim') ? ' checked' : ''}> Animada (Dialog)</label>`;
      if (Dyn.canGlint(base)) {
        h += `<label class="chk2"><input type="checkbox" data-act="glint"${glint ? ' checked' : ''}> Encantado</label>`;
      }
      h += palette('tint', getA(t, 'tint'), 'Tinte', 'sin tinte');
      h += V.formInCell ? '' :
        fld('Cantidad', `<input class="field" type="number" min="2" max="999" data-a="count" placeholder="sin número" value="${escA(getA(t, 'count') || '')}">`);
      h += common();
      break;
    }
    case 'frame': {
      const icon = getA(t, 'icon') || '', base = icon.replace(/[*~!]$/, ''), shape = frameShape(t.value), none = !icon;
      h += `<div class="objhead">${thumb()}<b>${none ? 'Marco vacío' : esc(Lib.label(base))}</b><button class="btn" data-act="toasticon">${none ? 'Elegir…' : 'Cambiar…'}</button>${none ? '' : '<button class="btn" data-act="frameempty">Quitar</button>'}</div>`;
      h += fld('Forma', `<select data-act="frameshape">${opt('cuadrado', 'Tarea', shape)}${opt('redondo', 'Meta', shape)}${opt('puntas', 'Desafío', shape)}</select>`);
      h += fld('Tamaño', `<select data-a="size">${[['18', '18 px'], ['', '26 px (original)'], ['36', '36 px'], ['52', '52 px']].map(([k, l]) => opt(k, l, ({ s: '18', m: '', 26: '', l: '36', xl: '52' })[getA(t, 'size')] ?? (getA(t, 'size') || ''))).join('')}</select>`);
      h += palette('color', ({ oro: 'dorado', gold: 'dorado', white: 'blanco' })[getA(t, 'color')] || getA(t, 'color') || 'dorado', 'Color del marco', '', FRAME_SWATCHES).replace(/<button[^>]*sw none[^>]*><\/button>/, '');
      if (!none && Dyn.canGlint(base)) h += `<label class="chk2"><input type="checkbox" data-act="frameglint"${icon.endsWith('*') ? ' checked' : ''}> Encantado</label>`;
      if (!none) h += palette('tint', getA(t, 'tint'), 'Tinte del icono', 'sin tinte');
      if (!V.formInCell) h += fld('Cantidad', `<input class="field" type="number" min="2" max="999" data-a="count" placeholder="sin número" value="${escA(getA(t, 'count') || '')}">`);
      h += common();
      break;
    }
    case 'skin': {
      const base = (t.value || '').replace(/_mini$/, '');
      h += `<div class="objhead">${thumb()}<b>${esc(base)}</b></div>`;
      h += fld('Mob', `<select data-act="skin">${[...BL.D.skins.keys()].filter(k => !k.endsWith('_mini')).map(k => opt(k, k, base)).join('')}</select>`);
      if (BL.D.skins.has(base + '_mini')) h += `<label class="chk2"><input type="checkbox" data-act="mini"${t.value.endsWith('_mini') ? ' checked' : ''}> Mini</label>`;
      h += common();
      break;
    }
    case 'model': {
      const frames = BL.D.models.has(t.value) ? BL.model(t.value).frames.length : 1;
      h += `<div class="objhead">${thumb()}<b>${esc(t.value)}</b></div>`;
      h += fld('Modelo 3D', `<select data-act="model">${[...BL.D.models.keys()].map(k => opt(k, k, t.value)).join('')}</select>`);
      if (frames > 1) {
        h += `<label class="chk2"><input type="checkbox" data-a="anim"${getA(t, 'anim') ? ' checked' : ''}> Animado</label>`;
        if (!getA(t, 'anim')) h += fld('Fotograma', `<input class="field" type="number" min="0" max="${frames - 1}" data-a="frame" value="${escA(getA(t, 'frame') || '0')}">`);
      }
      h += common();
      break;
    }
    case 'bar': {
      const v = parseFloat(t.value) || 0, st = barStyle(t);
      h += fld('Valor', `<input type="range" min="0" max="100" data-v="1" value="${v}"><input class="field num" type="number" min="0" max="100" data-v="1" value="${v}">`);
      h += fld('Estilo', `<select data-act="barstyle">${[['boss', 'Barra de jefe'], ['exp', 'Barra de experiencia'], ['blocks', 'Bloques'], ['thin', 'Delgada'], ['seg', 'Segmentada'], ['hearts', 'Corazones'], ['stars', 'Estrellas']].map(([k, l]) => opt(k, l, st)).join('')}</select>`);
      h += `<label class="chk2"><input type="checkbox" data-a="num"${getA(t, 'num') ? ' checked' : ''}> Porcentaje</label>`;
      if (st === 'boss') h += fld('Muescas', `<select data-a="of">${[['', 'Sin muescas'], ['6', '6 partes'], ['10', '10 partes'], ['12', '12 partes'], ['20', '20 partes']].map(([k, l]) => opt(k, l, getA(t, 'of') || '')).join('')}</select>`);
      if (st === 'seg' || st === 'hearts' || st === 'stars') h += fld(st === 'seg' ? 'Segmentos' : 'Cantidad', `<input class="field" type="number" min="1" max="20" data-a="of" placeholder="${st === 'seg' ? '10' : 'auto'}" value="${escA(getA(t, 'of') || '')}">`);
      if (st !== 'hearts' && st !== 'stars') h += fld('Ancho (px)', `<input class="field" type="number" data-a="w" placeholder="auto" value="${escA(getA(t, 'w') || '')}">`);
      if (st === 'boss') h += palette('color', getA(t, 'color') || 'purple', 'Color', '', BOSS).replace(/<button[^>]*sw none[^>]*><\/button>/, '');
      else if (st !== 'hearts' && st !== 'exp') h += palette('color', getA(t, 'color'), 'Color', 'por defecto');
      if (st !== 'boss' && st !== 'exp') h += palette('track', getA(t, 'track'), st === 'stars' ? 'Color vacío' : 'Fondo', 'por defecto');
      break;
    }
    case 'page': {
      h += fld('ID', `<input class="field" data-a="id" value="${escA(getA(t, 'id') || '')}">`);
      h += fld('Edición', `<select data-a="if">${opt('', 'Libro y Dialog', getA(t, 'if') || '')}${opt('dialog', 'Dialog', getA(t, 'if') || '')}${opt('book', 'Libro', getA(t, 'if') || '')}</select>`);
      h += `<label class="chk2"><input type="checkbox" data-a="hidden"${getA(t, 'hidden') ? ' checked' : ''}> Oculta</label>`;
      break;
    }
    case 'inv': case 'craft': case 'anvil': case 'enchant': case 'stonecutter': case 'smithing': case 'grindstone': case 'furnace': case 'brewing': case 'crafter': case 'hopper': {
      const craft = t.name !== 'inv', ui = STATION_UI[t.name], it = slotList(t), z = (getA(t, 'size') || 'm').toLowerCase();
      h += fld('Tipo', `<select data-act="invkind">${opt('inv', 'Inventario', t.name)}${Object.entries(STATION_UI).map(([k, u]) => opt(k, u.label, t.name)).join('')}</select>`);
      h += fld('Tamaño', `<select data-a="size" data-re="1">${opt('s', 'S (9 px)', z)}${opt('', 'M (18 px)', z === 'm' ? '' : z)}${craft ? '' : opt('l', 'L (27 px)', z)}</select>`);
      h += `<label class="chk2"><input type="checkbox" data-act="frame"${getA(t, 'frame') === 'none' ? '' : ' checked'}> Ranuras visibles</label>`;
      h += fld('Ajuste de texto', `<select data-a="side">${opt('', 'Ninguno', textSide(t))}${opt('right', 'Derecha', textSide(t))}${opt('left', 'Izquierda', textSide(t))}</select>`);
      const sel = V.invSel ?? -1;
      const slot = k => {
        const v = it[k] ? itemOf(it[k]) : null, u = v ? thumbOf(`[img=${v.value}]`) : null, n = v && getA(v, 'count');
        return `<button type="button" class="slot${k === sel ? ' on' : ''}" data-k="${k}" title="${v ? escA(v.value) : 'Vacía'}">${u ? `<img src="${u}">` : ''}${n ? `<b class="n">${esc(n)}</b>` : ''}${v ? '<i class="x" title="Vaciar">×</i>' : ''}</button>`;
      };
      const val = k => escA(getA(t, k) === true ? '' : getA(t, k) || ''), txt = (k, label, ph = '', hint) => fld(label, `<input class="field" data-a="${k}" placeholder="${escA(ph)}" value="${val(k)}">`, hint);
      const num = (k, label, min, max, ph = '') => fld(label, `<input class="field" type="number" min="${min}" max="${max}" data-a="${k}" placeholder="${ph}" value="${val(k)}">`);
      const slotsFirst = t.name === 'enchant', head0 = h;
      if (slotsFirst) h = '';
      const chk = (k, label) => `<label class="chk2"><input type="checkbox" data-a="${k}"${getA(t, k) ? ' checked' : ''}> ${label}</label>`;
      const pic = label => `<label class="chk2"><input type="checkbox" data-act="stationicon"${getA(t, 'icon') === 'none' ? '' : ' checked'}> ${label}</label>`;
      if (BL.STATIONS.has(t.name)) h += txt('title', 'Título', 'sin título');
      switch (t.name) {
        case 'anvil': h += txt('text', 'Nombre', 'nombre del objeto') + txt('cost', 'Coste', 'sin coste') + chk('fail', 'No disponible') + pic('Martillo'); break;
        case 'enchant':
          for (const i of [1, 2, 3]) {
            const off = String(getA(t, 'off') || '').split(/[,\s]+/).includes(String(i));
            h += `<div class="fldblock"><span>Nivel ${i}</span></div>` + txt('l' + i, 'Encantamiento', 'vacío') + num('c' + i, 'Coste (niveles)', 0, 999, 'sin número')
              + txt('h' + i, 'Tooltip', 'ninguno') + `<label class="chk2"><input type="checkbox" data-act="lvlon" data-i="${i}"${off ? '' : ' checked'}> Disponible</label>`;
          }
          break;
        case 'smithing': h += chk('fail', 'No disponible') + pic('Martillo'); break;
        case 'grindstone': h += txt('xp', 'Experiencia', 'sin experiencia') + chk('fail', 'No disponible') + pic('Piedra'); break;
        case 'furnace': case 'brewing': h += num('fuel', 'Combustible (%)', 0, 100, '0') + num('progress', 'Progreso (%)', 0, 100, '0') + chk('anim', 'Animado (Dialog)'); break;
        case 'crafter': h += chk('on', 'Con señal de redstone') + txt('off', 'Ranuras desactivadas', '1,3,9'); break;
        case 'stonecutter': {
          const { cols, rows } = cutSize(t);
          h += fld('Columnas', `<input class="field" type="number" min="1" max="4" data-a="cols" data-re="1" value="${cols}">`) + fld('Filas', `<input class="field" type="number" min="1" max="4" data-a="rows" data-re="1" value="${rows}">`) + num('sel', 'Receta activa', 0, cols * rows, 'ninguna');
        }
      }
      if (t.name === 'stonecutter') {
        const n = slotCount(t), { cols } = cutSize(t);
        h += `<div class="slots">${slot(0)}<div class="grid" style="--cols:${cols}">${Array.from({ length: n - 1 }, (_, i) => slot(i + 1)).join('')}</div><span class="arrow">➜</span>${slot(n)}</div>`;
      } else if (ui && ui.slots) {
        h += `<div class="slots station">${ui.slots.map((c, k) => `<div class="cap">${slot(k)}${esc(c)}</div>`).join('')}${ui.res ? `<span class="arrow">➜</span><div class="cap">${slot(ui.slots.length)}Resultado</div>` : ''}</div>`;
      } else if (craft) {
        h += `<div class="slots craft"><div class="grid" style="--cols:3">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(slot).join('')}</div><span class="arrow">➜</span>${slot(9)}</div>`;
      } else {
        const { cols, rows } = invSize(t);
        h += fld('Columnas', `<input class="field" type="number" min="1" max="14" data-a="cols" data-re="1" value="${cols}">`);
        h += fld('Filas', `<input class="field" type="number" min="1" max="18" data-a="rows" data-re="1" value="${rows}">`);
        h += `<div class="slots"><div class="grid" style="--cols:${cols}">${padSlots(it, cols * rows).slice(0, cols * rows).map((_, k) => slot(k)).join('')}</div></div>`;
      }
      const fields = h;
      if (slotsFirst) h = '';
      const cur = sel >= 0 && it[sel] ? itemOf(it[sel]) : null;
      if (cur) {
        const base = cur.value.replace(/\*$/, '');
        h += `<div class="slotform"><div class="objhead"><b>Ranura ${sel + 1}: ${esc(Lib.label(base))}</b><button class="btn" data-act="slotpick">Cambiar…</button></div>`;
        if (Dyn.canGlint(base))
          h += `<label class="chk2"><input type="checkbox" data-act="slotglint"${cur.value.endsWith('*') ? ' checked' : ''}> Encantado</label>`;
        h += fld('Cantidad', `<input class="field" type="number" min="1" max="999" data-act="slotcount" placeholder="1" value="${escA(getA(cur, 'count') || '')}">`);
        h += `<div class="fldblock"><span>Tooltip</span>${tipHtml(getA(cur, 'hover') || '')}</div></div>`;
      }
      if (slotsFirst) { const at = fields.indexOf('<div class="slots'); h = head0 + fields.slice(at) + h + fields.slice(0, at); }
      break;
    }
    case 'tooltip': {
      const light = /^(blanco|white)$/i.test(t.value || ''), icon = getA(t, 'icon') || '', u = icon ? thumbOf(`[img=${icon}]`) : null;
      h += `<div class="objhead">${u ? `<img src="${u}">` : ''}<b>${icon ? esc(Lib.label(icon)) : 'Sin icono'}</b><button class="btn" data-act="toasticon">Cambiar…</button></div>`;
      h += fld('Fondo', `<select data-act="toastbg">${opt('negro', 'Negro', light ? 'blanco' : 'negro')}${opt('blanco', 'Blanco', light ? 'blanco' : 'negro')}</select>`);
      if (icon) h += fld('Posición del icono', `<select data-a="iconpos">${opt('', 'Derecha', /^(izquierda|left)$/i.test(getA(t, 'iconpos') || '') ? 'izquierda' : '')}${opt('izquierda', 'Izquierda', /^(izquierda|left)$/i.test(getA(t, 'iconpos') || '') ? 'izquierda' : '')}</select>`);
      h += fld('Título', `<input class="field" data-a="title" data-fit value="${escA(getA(t, 'title') || '')}">`);
      h += palette('titlecolor', getA(t, 'titlecolor'), 'Color del título', light ? 'morado' : 'amarillo', light ? SWATCHES : TOAST_SWATCHES);
      h += fld('Resumen', `<input class="field" data-a="summary" data-fit value="${escA(getA(t, 'summary') || '')}">`);
      h += palette('summarycolor', getA(t, 'summarycolor'), 'Color del resumen', light ? 'negro' : 'blanco', light ? SWATCHES : TOAST_SWATCHES);
      h += '<div class="hint">Icono: 16 px. Texto: máx. ~14 caracteres</div>';
      break;
    }
    case 'toggle':
      h += fld('Variable', `<input class="field" data-a="var" value="${escA(getA(t, 'var') || '')}">`);
      break;
    default:
      h += '<div class="hint">Sin propiedades</div>';
      break;
  }
  return h;
}

const FRAME_SWATCHES = [['dorado', 'Dorado', '#AC7D0C'], ['blanco', 'Blanco', '#E8E8E8'], ...SWATCHES];
const frameShape = v => /^(redondo|meta|goal)$/i.test(v || '') ? 'redondo' : /^(puntas|reto|challenge)$/i.test(v || '') ? 'puntas' : 'cuadrado';
const OBJ_TITLE = { ...Object.fromEntries(Object.entries(STATION_UI).map(([k, u]) => [k, u.label.replace(/ \(.*/, '')])), frame: 'Marco de logro', inv: 'Inventario', craft: 'Mesa de crafteo', img: 'Imagen', skin: 'Mob 2D', model: 'Modelo 3D', bar: 'Barra', page: 'Página', toggle: 'Interruptor', tooltip: 'Notificación', hr: 'Separador', use: 'Macro' };
function openObject(chip) {
  if (chip.classList.contains('tablechip')) { openTable(chip); return; }
  const raw = chip.dataset.raw, t = parseObj(raw);
  V.formInCell = !!cellOf(chip);
  const p = $('popObj');
  $('objTitle').textContent = tr(OBJ_TITLE[t.name] || 'Objeto');
  $('objForm').innerHTML = objectForm(t);
  Lang.adopt($('objForm'));
  $('objRaw').value = raw;
  const wasOpen = p.classList.contains('show');
  if (wasOpen) p.style.top = Math.max(8, Math.min(p.offsetTop, innerHeight - p.offsetHeight - 8)) + 'px';     // it may have grown
  else {
    closePops();
    p.classList.add('show');
    const r = chip.getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left)) + 'px';
    const below = r.bottom + 8;
    p.style.top = (below + p.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - p.offsetHeight - 8) : below) + 'px';
  }
  const form = $('objForm');
  V.selChip = chip;
  const update = () => {
    const nt = parseObj((V.selChip && V.selChip.isConnected ? V.selChip : chip).dataset.raw);
    form.querySelectorAll('[data-a]').forEach(el => setA(nt, el.dataset.a, el.type === 'checkbox' ? el.checked : el.value.trim()));
    const vEl = form.querySelector('input.num[data-v]');
    if (vEl) nt.value = vEl.value;
    return nt;
  };
  // [tooltip]: what does not fit in the box is not accepted (before the listeners that write the tag)
  form.querySelectorAll('[data-fit]').forEach(el => el.addEventListener('input', () => {
    const cs = Array.from(el.value), at = el.selectionStart;
    while (cs.length && BL.width(cs.join('').trim(), false) > BL.TOAST_TEXT) cs.pop();
    if (cs.join('') !== el.value) { el.value = cs.join(''); el.setSelectionRange(at, at); }
  }));
  form.querySelectorAll('[data-a]').forEach(el => el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
    replaceChip(buildObj(update()), el.dataset.a === 'anim' || (el.dataset.a === 'size' && el.tagName === 'SELECT') || !!el.dataset.re);
  }));
  form.querySelectorAll('.pal').forEach(wirePalette);
  form.querySelectorAll('[data-v]').forEach(el => el.addEventListener('input', () => {
    form.querySelectorAll('[data-v]').forEach(o => { if (o !== el) o.value = el.value; });
    replaceChip(buildObj(update()), false);
  }));
  const act = (name, fn) => { const el = form.querySelector(`[data-act="${name}"]`); if (el) el.addEventListener(el.tagName === 'BUTTON' ? 'click' : 'change', () => fn(el)); };
  const reform = fn => { const nt = update(); fn(nt); replaceChip(buildObj(nt), true); };
  act('pick', () => {
    V.pickImgOnly = true;
    V.pickFor = raw2 => { selectChip(V.selChip); reform(nt => { const n = parseTag(raw2); nt.value = n.value; setA(nt, 'size', null); setA(nt, 'still', null); setA(nt, 'anim', getA(n, 'anim') || null); if (getA(n, 'tint')) setA(nt, 'tint', getA(n, 'tint')); }); };
    p.classList.remove('show');
    Lib.pick('Elige la imagen nueva');
  });
  // each design has its own colours and parts: what the new one does not use goes away
  act('barstyle', el => reform(nt => { setA(nt, 'style', el.value); for (const k of ['color', 'track', 'of']) setA(nt, k, null); }));
  act('frameshape', el => reform(nt => { nt.value = el.value; }));
  act('frameglint', el => reform(nt => setA(nt, 'icon', (getA(nt, 'icon') || '').replace(/[*~!]$/, '') + (el.checked ? '*' : ''))));
  act('frameempty', () => reform(nt => { setA(nt, 'icon', null); setA(nt, 'tint', null); }));
  act('toastbg', el => reform(nt => { nt.value = el.value; }));
  act('toasticon', () => {
    V.pickImgOnly = true;
    V.pickFor = raw2 => { selectChip(V.selChip); reform(nt => setA(nt, 'icon', parseTag(raw2).value.replace(/[*~!]$/, ''))); };
    p.classList.remove('show');
    Lib.pick(t.name === 'frame' ? 'Elige el icono del marco' : 'Elige el icono del tooltip');
  });
  act('part', el => reform(nt => { nt.value = el.value || Dyn.seriesOf(nt.value); setA(nt, 'anim', el.value ? null : true); }));
  act('still', el => reform(nt => setA(nt, 'still', el.checked ? null : true)));
  const range = form.querySelector('[data-own-size]'), num = form.querySelector('input[data-a=size]');
  if (range) {
    range.addEventListener('input', () => { num.value = range.value; num.dispatchEvent(new Event('input')); });
    num.addEventListener('input', () => { range.value = num.value || num.placeholder; });
  }
  act('glint', el => reform(nt => { nt.value = nt.value.replace(/\*$/, '') + (el.checked ? '*' : ''); }));
  act('variant', el => reform(nt => { nt.value = el.value; }));
  const tip = [...form.querySelectorAll('.tip')].find(x => !x.closest('.slotform'));     // the object's own tooltip
  if (tip) {
    wireTip(tip, v => { const nt = update(); setA(nt, 'hover', v); replaceChip(buildObj(nt), false); }, v => {
      const nt = update(); setA(nt, 'hover', v); selectChip(V.selChip); replaceChip(buildObj(nt), true);
      setTimeout(() => { const ta = $('objForm').querySelector('.tipval'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 0);
    });
  }
  act('skin', el => reform(nt => { nt.value = el.value + (nt.value.endsWith('_mini') && BL.D.skins.has(el.value + '_mini') ? '_mini' : ''); }));
  act('mini', el => reform(nt => { nt.value = nt.value.replace(/_mini$/, '') + (el.checked ? '_mini' : ''); }));
  act('model', el => reform(nt => { nt.value = el.value; }));
  // inventory / crafting slots: click = select it (or pick an item for an empty one), × = empty it
  act('invkind', el => reform(nt => {
    // the items go along; an example fills an empty one, so it shows what it is
    const items = slotList(nt), size = getA(nt, 'size'), was = STATION_UI[nt.name], sample = !items.some(Boolean) || was && was.body === nt.body.trim();
    const inputs = was ? items.slice(0, -1) : items, res = was ? items[items.length - 1] : null, ui = STATION_UI[el.value];
    nt.name = el.value; nt.attrs = [];
    if (ui) {
      for (const [k, v] of Object.entries(ui.attrs)) setA(nt, k, tr(v));
      const n = slotCount(nt);
      nt.body = sample ? ui.body : slotBody(nt, [...padSlots(inputs.filter(Boolean).length <= n && inputs.length > n ? inputs.filter(Boolean) : inputs, n).slice(0, n), res]);
    } else {
      nt.body = sample ? '- - - - - - - -' : padSlots(items.filter(Boolean), 8).map(x => x || '-').join(' ');
      setA(nt, 'cols', 4); setA(nt, 'rows', 2);
    }
    if (size) setA(nt, 'size', size);
    V.invSel = -1;
  }));
  act('frame', el => reform(nt => setA(nt, 'frame', el.checked ? null : 'none')));
  act('stationicon', el => reform(nt => setA(nt, 'icon', el.checked ? null : 'none')));
  form.querySelectorAll('[data-act="lvlon"]').forEach(el => el.addEventListener('change', () => reform(nt => {
    setA(nt, 'off', [...form.querySelectorAll('[data-act="lvlon"]')].filter(x => !x.checked).map(x => x.dataset.i).join(',') || null);
  })));
  const pickSlot = (k, b) => {
    V.pickFor = raw2 => {
      selectChip(V.selChip);
      reform(nt => { const old = slotList(nt)[k], it = old ? itemOf(old) : { name: 'img', value: '', attrs: [] }; const n = parseTag(raw2); it.value = n.value; setA(it, 'still', null); setA(it, 'anim', getA(n, 'anim') || null); setSlot(nt, k, tokOf(it)); });
    };
    V.invSel = k;
    V.pickImgOnly = true;
    p.classList.remove('show');
    Lib.pick(`Elige el objeto de la ranura ${k + 1}`);
  };
  form.querySelectorAll('.slot').forEach(b => b.addEventListener('click', e => {
    const k = +b.dataset.k;
    if (e.target.closest('.x')) { if (V.invSel === k) V.invSel = -1; reform(nt => setSlot(nt, k, null)); return; }
    const has = slotList(update())[k];
    if (!has) { pickSlot(k, b); return; }
    V.invSel = k; reform(() => {});
  }));
  form.querySelectorAll('.slot').forEach(b => {
    b.addEventListener('dragover', e => { if (Lib.dragging) e.preventDefault(); });
    b.addEventListener('drop', e => {
      const raw2 = Lib.dragging;
      if (!raw2 || !(raw2.pack != null || raw2.startsWith('[img='))) return;
      e.preventDefault(); e.stopPropagation();
      pickSlot(+b.dataset.k, b);
      if (raw2.pack != null) Lib.take(raw2); else Lib.choose(raw2);
    });
  });
  const editSel = (fn, reopen) => {
    const nt = update(), k = V.invSel, tok = slotList(nt)[k];
    if (!tok) return;
    const it = itemOf(tok); fn(it); setSlot(nt, k, tokOf(it));
    replaceChip(buildObj(nt), reopen);
  };
  act('slotpick', b => pickSlot(V.invSel, b));
  act('slotglint', el => editSel(it => { it.value = it.value.replace(/\*$/, '') + (el.checked ? '*' : ''); }, true));
  const cnt = form.querySelector('[data-act="slotcount"]');
  if (cnt) cnt.addEventListener('input', () => editSel(it => setA(it, 'count', /^\d+$/.test(cnt.value) && +cnt.value > 1 ? cnt.value : null), false));
  const stip = form.querySelector('.slotform .tip');
  if (stip) wireTip(stip, v => editSel(it => setA(it, 'hover', v || null), false), v => {
    editSel(it => setA(it, 'hover', v || null), true);
    setTimeout(() => { const ta = $('objForm').querySelector('.slotform .tipval'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 0);
  });
}
/** Splits an [inv]/[craft] body into slot tokens: plain names, '-', '->' and whole [img …] tags. */
function slotToks(body) {
  const out = [];
  body = body || '';
  let i = 0;
  while (i < body.length) {
    if (/\s/.test(body[i])) { i++; continue; }
    if (body[i] === '[') {
      let j = i + 1, q = false;
      while (j < body.length && (q || body[j] !== ']')) { if (body[j] === '\\') j++; else if (body[j] === '"') q = !q; j++; }
      out.push(body.substring(i, j + 1)); i = j + 1; continue;
    }
    let j = i;
    while (j < body.length && !/[\s[]/.test(body[j])) j++;
    out.push(body.substring(i, j)); i = j;
  }
  return out.filter(x => x !== '/');
}
/** A slot token as an [img] tag (value = item name, attrs = hover / count), and back (plain name when it has none). */
const itemOf = tok => tok.startsWith('[') ? parseTag(tok) : { name: 'img', value: tok, attrs: [] };
const tokOf = it => it.attrs.length ? buildTag({ name: 'img', value: it.value, attrs: it.attrs }) : it.value;
/** Items of an [inv]/[craft] body ('-' = empty); a crafting result comes last, after '->'. */
function slotList(t) {
  const parts = slotToks(t.body);
  const r = parts.indexOf('->') >= 0 ? parts.indexOf('->') : parts.indexOf('=');
  const items = (r >= 0 ? parts.slice(0, r) : parts).map(x => x === '-' || x === '.' ? null : x);
  if (t.name !== 'inv') { const res = r >= 0 ? parts[r + 1] : null, n = slotCount(t); return [...padSlots(items, n).slice(0, n), res && res !== '-' && res !== '.' ? res : null]; }
  return items;
}
const padSlots = (a, n) => { const o = a.slice(); while (o.length < n) o.push(null); return o; };
function invSize(t) {
  const items = slotList(t);
  const cols = Math.max(1, parseInt(getA(t, 'cols')) || Math.min(6, Math.max(1, items.length)));
  const rows = Math.max(1, parseInt(getA(t, 'rows')) || Math.ceil(items.length / cols));
  return { cols, rows };
}
function setSlot(t, k, v) {
  if (t.name !== 'inv') {
    const it = slotList(t); it[k] = v;
    t.body = slotBody(t, it);
  } else {
    const { cols, rows } = invSize(t), it = padSlots(slotList(t), cols * rows); it[k] = v;
    t.body = it.slice(0, cols * rows).map(x => x || '-').join(' ');
  }
}


/** Puts a new tag in place of the selected chip (and keeps it selected). */
function replaceChip(raw, reopen) {
  const chip = V.selChip;
  if (!chip) return;
  const pg = chip.closest('.pg');
  let fresh;
  if (pg) { fillLine(pg, raw); fresh = pg.querySelector('.chip'); }
  else {
    const t = document.createElement('template');
    t.innerHTML = toksHtml(lineTokens(raw), 0, Infinity);
    fresh = t.content.firstElementChild;
    if (!fresh || t.content.childNodes.length !== 1 || !fresh.classList.contains('chip')) { toast('Código no válido'); return; }
    chip.replaceWith(fresh);
  }
  $('objRaw').value = raw;
  visualChanged();
  // while typing in the panel the focus stays there: only mark the chip
  if (document.activeElement && document.activeElement.closest('.pop') && !reopen) { V.selChip = fresh; fresh.classList.add('sel'); }
  else selectChip(fresh);
  if (reopen) openObject(fresh);
}
function deleteObject() {
  const chip = V.selChip;
  if (!chip) return;
  closePops();
  if (chip.classList.contains('tablechip')) { replaceTableLines(chip, []); return; }
  if (chip.closest('.pg')) { toast('Página no eliminable en modo Editor'); return; }
  const div = lineDiv(chip);
  chip.remove();
  V.selChip = null;
  if (div) caretAtEnd(div);
  visualChanged();
}

// ------------------------------------------------------------------------------------------------- tables
function mdCells(l) { return l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim()); }
function parseTable(lines) {
  const rows = [];
  let aligns = null;
  for (const l of lines.slice(1, -1)) {
    if (!l.trim()) continue;
    const cells = mdCells(l);
    if (!aligns && cells.every(c => /^:?-+:?$/.test(c))) {
      aligns = cells.map(c => c.startsWith(':') && c.endsWith(':') ? 'c' : c.endsWith(':') ? 'r' : 'l');
      continue;
    }
    rows.push(cells);
  }
  const cols = Math.max(1, ...rows.map(r => r.length));
  rows.forEach(r => { while (r.length < cols) r.push(''); });
  aligns = aligns || [];
  while (aligns.length < cols) aligns.push('l');
  return { head: lines[0], rows: rows.length ? rows : [Array(cols).fill('')], aligns: aligns.slice(0, cols) };
}
function tableLines(tb) {
  const al = { l: ':--', c: ':-:', r: '--:' };
  const row = cells => '| ' + cells.map(c => c.replace(/\|/g, '/')).join(' | ') + ' |';
  return [tb.head, row(tb.rows[0]), '|' + tb.aligns.map(a => al[a]).join('|') + '|', ...tb.rows.slice(1).map(row), '[/table]'];
}
function tableChipHtml(lines) {
  const tb = parseTable(lines);
  const cell = (c, tag, i) => `<${tag} style="text-align:${{ l: 'left', c: 'center', r: 'right' }[tb.aligns[i]]}">${esc(stripTags(c).replace(/:(?:si|yes):/g, '✔').replace(/:no:/g, '✘')) || '&nbsp;'}</${tag}>`;
  const body = tb.rows.map((r, k) => `<tr>${r.map((c, i) => cell(c, k ? 'td' : 'th', i)).join('')}</tr>`).join('');
  return `<span class="chip blk tablechip" contenteditable="false" data-raw="${escA(lines[0])}" title="${tr('Tabla')}"><table>${body}</table></span>`;
}
/** Source lines of the table whose chip is given: [start, end] (0-based, inclusive). */
function tableSpan(chip) {
  const div = chip.closest('.tb');
  const start = lineIndex(div);
  let end = start;
  for (let d = div.nextElementSibling; d && d.classList.contains('hid'); d = d.nextElementSibling) end++;
  return [start, end];
}
function replaceTableLines(chip, lines, quiet) {
  const [a, b] = tableSpan(chip);
  const all = sheetBb().split('\n');
  all.splice(a, b - a + 1, ...lines);
  UI.src.value = all.join('\n');
  renderVisual();
  onEdit();
  V.selChip = null;
  const div = V.sheet.children[lines.length ? a : Math.max(0, a - 1)];
  if (lines.length && div) { const c = div.querySelector('.tablechip'); if (c) { if (quiet) { V.selChip = c; c.classList.add('sel'); } else selectChip(c); } return c; }
  if (div) caretAtEnd(div);
  return null;
}

function openTable(chip) {
  const [a, b] = tableSpan(chip);
  V.table = parseTable(sheetBb().split('\n').slice(a, b + 1));
  closePops();
  drawTableEditor();
  const p = $('popTable');
  p.classList.add('show');
  const r = chip.getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left)) + 'px';
  p.style.top = Math.max(8, Math.min(innerHeight - p.offsetHeight - 8, r.bottom + 8)) + 'px';
}
function drawTableEditor() {
  const tb = V.table, cols = tb.aligns.length;
  let h = '<table class="tedit"><tr><td></td>' + tb.aligns.map((a, i) => `<td><select data-al="${i}" title="Alineación">${opt('l', 'Izquierda', a)}${opt('c', 'Centro', a)}${opt('r', 'Derecha', a)}</select></td>`).join('') + '</tr>';
  tb.rows.forEach((r, k) => {
    h += `<tr><td class="rl">${k ? k : 'Cabecera'}</td>` + r.map((c, i) => `<td><input class="field" data-r="${k}" data-c="${i}" value="${escA(c)}"></td>`).join('') + '</tr>';
  });
  $('tableGrid').innerHTML = h + '</table>';
  Lang.adopt($('tableGrid'));
  $('tableGrid').querySelectorAll('input[data-r]').forEach(el => el.oninput = () => { tb.rows[+el.dataset.r][+el.dataset.c] = el.value; applyTable(); });
  $('tableGrid').querySelectorAll('select[data-al]').forEach(el => el.onchange = () => { tb.aligns[+el.dataset.al] = el.value; applyTable(); });
}
function applyTable() {
  if (!V.tableChip || !V.tableChip.isConnected) V.tableChip = V.selChip;
  if (!V.tableChip || !V.tableChip.classList.contains('tablechip')) return;
  V.tableChip = replaceTableLines(V.tableChip, tableLines(V.table), true);
}
function insertTable() {
  const lines = ['[table]', `| ${tr('Nombre')} | ${tr('Valor')} |`, '|:--|--:|', `| ${tr('Uno')} | 1 |`, `| ${tr('Dos')} | 2 |`, '[/table]'];
  if (!visualMode()) { insertCode(lines.join('\n'), true); return; }
  const r = sheetRange();
  const div = blockEnd((r && lineDiv(r.endContainer)) || V.sheet.lastElementChild);
  const all = sheetBb().split('\n');
  const at = lineIndex(div) + 1;
  all.splice(at, 0, ...lines);
  UI.src.value = all.join('\n');
  renderVisual();
  onEdit();
  const td = V.sheet.children[at] && V.sheet.children[at].querySelector('td');
  if (td) { placeCaret(td, 0); showTableBar(); }
}

function initObjects() {
  const s = V.sheet;
  s.addEventListener('mousedown', e => {
    const chip = e.target.closest('.chip');
    if (!chip || !s.contains(chip)) return;
    e.preventDefault();
    V.invSel = -1;
    selectChip(chip);
    focusSheet();
    if (chip.classList.contains('tablechip')) V.tableChip = chip;
    closePops();
    openObject(chip);
  });
  s.addEventListener('keydown', e => {
    if (!V.selChip) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); deleteObject(); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); openObject(V.selChip); }
  }, true);
  document.addEventListener('selectionchange', () => {
    const c = V.selChip;
    if (!c || (document.activeElement && document.activeElement.closest('.pop'))) return;
    if ($('popObj').classList.contains('show') || V.pickFor) return;   // editing it
    const r = sheetRange();
    const still = r && c.isConnected && r.collapsed && V.selAt && r.startContainer === V.selAt[0] && r.startOffset === V.selAt[1];
    if (!still) { c.classList.remove('sel'); V.selChip = null; }
  });
  $('objRaw').addEventListener('change', e => replaceChip(e.target.value.trim(), true));
  $('objDel').onclick = deleteObject;
  $('tableDel').onclick = () => { V.selChip = V.tableChip; deleteObject(); };
  const redraw = fn => () => { fn(V.table); applyTable(); drawTableEditor(); };
  $('tAddRow').onclick = redraw(tb => tb.rows.push(Array(tb.aligns.length).fill('')));
  $('tDelRow').onclick = redraw(tb => { if (tb.rows.length > 1) tb.rows.pop(); });
  $('tAddCol').onclick = redraw(tb => { tb.aligns.push('l'); tb.rows.forEach(r => r.push('')); });
  $('tDelCol').onclick = redraw(tb => { if (tb.aligns.length > 1) { tb.aligns.pop(); tb.rows.forEach(r => r.pop()); } });
}


// ------------------------------------------------------------------------------------------------- tooltip editor
/**
 * Tooltip text with styles: bold, italic, colours and pictures (items, blocks, icons), one line per row. Stored as
 * BookUI BBCode in the hover attribute (rows joined with [br]); the preview is drawn like the game's tooltip.
 */
const tipToText = v => (v || '').replace(/\[br\]/g, '\n');
const tipFromText = t => t.replace(/\r?\n/g, '[br]');
function tipHtml(v) {
  const ic = (cmd, icon, title) => `<button type="button" data-tip="${cmd}" title="${title}"><svg class="i"><use href="#i-${icon}"/></svg></button>`;
  return `<div class="tip"><div class="group">
    ${ic('b', 'bold', 'Negrita')}${ic('i', 'italic', 'Cursiva')}${ic('u', 'under', 'Subrayado')}${ic('s', 'strike', 'Tachado')}
    <button type="button" data-tip="obf" class="code" title="Ofuscado (&amp;k)">&amp;k</button>
    <button type="button" data-tip="r" class="code" title="Restablecer (&amp;r)">&amp;r</button>
    ${ic('color', 'color', 'Color del texto seleccionado')}${ic('img', 'image', 'Añadir un objeto, bloque o icono')}
  </div><div class="tipsw">${SWATCHES.map(([k, t]) => `<button type="button" class="swatch" data-c="${k}" title="${t}" style="background:${swatchCss(k)}"></button>`).join('')}</div>
  <textarea class="field tipval" spellcheck="false" placeholder="Texto">${esc(tipToText(v))}</textarea>
  <div class="tipprev"></div></div>`;
}
function wireTip(root, onChange, reopen) {
  const ta = root.querySelector('.tipval'), prev = root.querySelector('.tipprev');
  const show = () => {
    prev.innerHTML = '';
    const c = tipCanvas(tipFromText(ta.value));
    if (c) {
      prev.appendChild(c);
      if (c.width * 2 > prev.clientWidth) c.style.width = Math.min(c.width, prev.clientWidth) + 'px';
      if (c.width > 180) prev.insertAdjacentHTML('beforeend', `<div class="hint">${tr(`Ancho: ${c.width} px`)}</div>`);
    }
    if (Dyn.pending.size) dynKick().then(() => { const c2 = tipCanvas(tipFromText(ta.value)); prev.innerHTML = ''; if (c2) prev.appendChild(c2); });
  };
  const changed = () => { show(); onChange(tipFromText(ta.value)); };
  const wrapSel = (o, c) => {
    const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b);
    ta.value = ta.value.slice(0, a) + o + sel + c + ta.value.slice(b);
    ta.focus(); ta.setSelectionRange(a + o.length, a + o.length + sel.length);
    changed();
  };
  for (const k of ['b', 'i', 'u', 's', 'obf']) root.querySelector(`[data-tip=${k}]`).onclick = () => wrapSel(`[${k}]`, `[/${k}]`);
  root.querySelector('[data-tip=r]').onclick = () => wrapSel('[r]', '');
  const sw = root.querySelector('.tipsw');
  root.querySelector('[data-tip=color]').onclick = () => sw.classList.toggle('show');
  sw.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { sw.classList.remove('show'); wrapSel(`[color=${b.dataset.c}]`, '[/color]'); });
  root.querySelector('[data-tip=img]').onclick = () => {
    const text = ta.value, pos = ta.selectionStart;
    V.pickImgOnly = true;
    V.pickFor = raw => {
      const t = parseTag(raw), icon = BL.NAMES.has(t.value);
      if (!icon && !t.attrs.some(x => x[0] === 'size')) t.attrs.push(['size', '8']);   // a line of text is 8 px tall
      const ins = buildTag(t);
      reopen(tipFromText(text.slice(0, pos) + ins + text.slice(pos)));
    };
    root.closest('.pop').classList.remove('show');
    Lib.pick('Elige la imagen del tooltip');
  };
  ta.addEventListener('input', changed);
  ta.addEventListener('keydown', e => e.stopPropagation());
  show();
  // animated like the game: &k letters change every tick, glints move with the clock
  let frame = 0;
  const anim = setInterval(() => {
    if (!root.isConnected) { clearInterval(anim); return; }
    const pop = root.closest('.pop');
    if (pop && !pop.classList.contains('show')) return;
    const bb = tipFromText(ta.value);
    if (!/\[obf\b|\*|\[img=(?:propia|own)\/|\sanim\b/.test(bb)) return;
    const old = prev.querySelector('canvas'), c = tipCanvas(bb, ++frame);
    if (old && c) { c.style.width = old.style.width; old.replaceWith(c); }
  }, 50);
}
/** The tooltip as the game draws it, on its own canvas (2x). */
function tipCanvas(bb, frame = 0) {
  if (!Fonts.ready || !UI.script || !bb.trim()) return null;
  const s = UI.script, issues = [];
  const comp = tooltipColors(s.inline(bb, BL.context(UI.dialog, UI.vars, s.numbers(UI.dialog), 0, Math.floor(Date.now() / 50) % 1650000), issues));
  const widths = [];
  measureLines(comp, widths);
  const w = Math.max(...widths, 0), lines = widths.length, th = 8 + (lines - 1) * 10 + (lines > 1 ? 2 : 0);
  const cv = document.createElement('canvas');
  cv.width = w + 8; cv.height = th + 8 + 16;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const x = 4, y = 4;
  g.fillStyle = 'rgba(16,0,16,0.94)';
  g.fillRect(x - 3, y - 4, w + 6, 1); g.fillRect(x - 3, y + th + 3, w + 6, 1);
  g.fillRect(x - 3, y - 3, w + 6, th + 6); g.fillRect(x - 4, y - 3, 1, th + 6); g.fillRect(x + w + 3, y - 3, 1, th + 6);
  g.fillStyle = 'rgba(80,0,255,0.5)';
  g.fillRect(x - 3, y - 3, w + 6, 1); g.fillRect(x - 3, y + th + 2, w + 6, 1);
  g.fillRect(x - 3, y - 2, 1, th + 4); g.fillRect(x + w + 2, y - 2, 1, th + 4);
  splitLines(comp).forEach((ln, i) => drawComponent(ln, x, y + i * 10 + (i > 0 ? 2 : 0), { g, defaultColor: 0xFFFFFF, shadow: true, obfFrame: frame }));
  cv.style.width = cv.width * 2 + 'px';
  cv.title = issues.join('\n');
  return cv;
}


// ------------------------------------------------------------------------------------------------- copy / paste
/** The selection as BookUI BBCode: styles it sits inside and objects included, one source line per line. */
function selectionBb() {
  const r = sheetRange();
  if (!r || r.collapsed) return null;
  const cell = cellOf(r.commonAncestorContainer);
  if (cell) {
    let frag = r.cloneContents();
    for (let n = r.commonAncestorContainer; n && n !== cell; n = n.parentNode) {
      if (n.nodeType !== 1 || !n.dataset || !n.dataset.k) continue;
      const w = n.cloneNode(false); w.appendChild(frag);
      frag = document.createDocumentFragment(); frag.appendChild(w);
    }
    const tmp = document.createElement('div'); tmp.appendChild(frag);
    return nodeBb(tmp);
  }
  const out = [];
  for (const d of selectedLines(r)) {
    if (isFixed(d)) { out.push(lineBb(d)); continue; }
    const x = document.createRange();
    x.selectNodeContents(d);
    if (d.contains(r.startContainer)) x.setStart(r.startContainer, r.startOffset);
    if (d.contains(r.endContainer)) x.setEnd(r.endContainer, r.endOffset);
    let frag = x.cloneContents();
    for (let n = x.commonAncestorContainer; n && n !== d; n = n.parentNode) {
      if (n.nodeType !== 1 || !n.dataset || !n.dataset.k) continue;
      const w = n.cloneNode(false);
      w.appendChild(frag);
      frag = document.createDocumentFragment();
      frag.appendChild(w);
    }
    const tmp = document.createElement('div');
    tmp.appendChild(frag);
    out.push(nodeBb(tmp));
  }
  return out.join('\n');
}
/** The object selected on its own (clicked, no text selected around it). */
function loneChip() {
  const c = V.selChip, r = sheetRange();
  if (!c || !c.isConnected || !c.classList.contains('sel') || !r || !r.collapsed) return null;
  return c.closest('.pg, .tb') ? null : c;
}
function copyBb(e) {
  const chip = loneChip();
  const bb = chip ? chip.dataset.raw : selectionBb();
  if (bb == null) return false;
  const plain = stripTags(bb).replace(/\\\[/g, '[');
  e.clipboardData.setData('text/plain', plain);
  e.clipboardData.setData('text/html', `<meta name="bookui" content="${escA(bb)}">${esc(plain).replace(/\n/g, '<br>')}`);
  try { e.clipboardData.setData('application/x-bookui', bb); } catch (err) { /* the html copy is enough */ }
  return true;
}
/** Pastes BookUI BBCode at the caret, keeping styles and objects; several lines become several lines. */
function pasteBb(bb) {
  let r = sheetRange();
  if (!r) return;
  if (cellOf(r.startContainer)) { if (!r.collapsed) r.deleteContents(); insertVisual(bb.replace(/\n/g, ' '), false); return; }
  if (!r.collapsed) { safeDelete(); r = sheetRange(); }
  const div = lineDiv(r.startContainer === V.sheet ? V.sheet.childNodes[r.startOffset] : r.startContainer);
  if (!div) return;
  const idx = lineIndex(div), all = sheetBb().split('\n'), ins = bb.split('\n');
  const MARK = '\u2063';
  if (isFixed(div)) {
    ins[ins.length - 1] += MARK;
    all.splice(idx + 1, 0, ...ins);
  } else {
    const before = document.createRange(), after = document.createRange();
    before.selectNodeContents(div); before.setEnd(r.startContainer, r.startOffset);
    after.selectNodeContents(div); after.setStart(r.startContainer, r.startOffset);
    const bbOf = rng => { const d = document.createElement('div'); d.appendChild(rng.cloneContents()); return nodeBb(d); };
    ins[0] = bbOf(before) + ins[0];
    ins[ins.length - 1] += MARK + bbOf(after);
    all.splice(idx, 1, ...ins);
  }
  UI.src.value = all.join('\n');
  renderVisual();
  // the caret goes right after what was pasted: find the mark, drop it, put the caret there
  const w = document.createTreeWalker(V.sheet, NodeFilter.SHOW_TEXT);
  let t;
  while ((t = w.nextNode())) {
    const i = t.nodeValue.indexOf(MARK);
    if (i < 0) continue;
    t.nodeValue = t.nodeValue.slice(0, i) + t.nodeValue.slice(i + 1);
    const c = document.createRange(); c.setStart(t, i); c.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(c);
    break;
  }
  visualChanged();
}

// ------------------------------------------------------------------------------------------------- page height
/** Each page of the sheet is at least as tall as a book page (14 lines), so a new page has room to write. */
let sizeTimer = 0, sizeObs = null;
function queueSizePages() {
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(sizePages, 0);
  // thumbnails and fonts change line heights after they load
  if (!sizeObs && window.ResizeObserver) { sizeObs = new ResizeObserver(() => { clearTimeout(sizeTimer); sizeTimer = setTimeout(sizePages, 30); }); sizeObs.observe(V.sheet); }
}
function sizePages() {
  const kids = [...V.sheet.children];
  if (!kids.length) return;
  const old = new Map(kids.filter(d => d.style.minHeight).map(d => [d, d.style.minHeight]));
  old.forEach((v, d) => { d.style.minHeight = ''; });
  const lh = 26, want = 14 * lh;
  let start = null, last = null;
  const close = () => {
    if (!start || !last || last === start) return;
    const h = last.getBoundingClientRect().bottom - start.getBoundingClientRect().bottom;
    if (h < want) last.style.minHeight = (last.offsetHeight + want - h) + 'px';
    if (old.get(last) === last.style.minHeight) old.delete(last);
  };
  for (const d of kids) {
    if (d.classList.contains('pg')) { close(); start = d; last = null; continue; }
    if (!d.classList.contains('hid')) last = d;
  }
  close();
}


// ------------------------------------------------------------------------------------------------- page protection
const isKept = d => isFixed(d) || d.classList.contains('hid');
function crossesFixed(r) {
  const ls = [...V.sheet.children].filter(d => r.intersectsNode(d));
  return ls.some(isKept);
}
/** Deletes the selected text line by line, keeping page headers, tables and comments (and the lines they need). */
function safeDelete(r = sheetRange()) {
  if (!r || r.collapsed) return;
  if (!crossesFixed(r)) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('delete'); return; }
  const ls = [...V.sheet.children].filter(d => r.intersectsNode(d));
  const edit = ls.filter(d => !isKept(d));
  const first = edit[0], last = edit[edit.length - 1];
  const at = first && first.contains(r.startContainer) ? textBefore(first, r.startContainer, r.startOffset) : 0;
  for (const d of edit) {
    const x = document.createRange();
    x.selectNodeContents(d);
    if (d.contains(r.startContainer)) x.setStart(r.startContainer, r.startOffset);
    if (d.contains(r.endContainer)) x.setEnd(r.endContainer, r.endOffset);
    const whole = !d.contains(r.startContainer) && !d.contains(r.endContainer);
    // a line fully inside the selection goes, unless it is the editable line right after a page or table
    const prev = d.previousElementSibling;
    if (whole && d !== first && d !== last && !(prev && isKept(prev))) { d.remove(); continue; }
    x.deleteContents();
    if (!d.textContent && !d.querySelector('.chip')) d.innerHTML = '<br>';
  }
  if (first && first.isConnected) placeCaret(first, at);
  visualChanged();
}


// ------------------------------------------------------------------------------------------------- colour palette
/** Swatches (book palette + custom colour) for one attribute; the hidden input carries the value like any field. */
/** Colours for the black [tooltip]: the page's ones are dark, made for parchment. */
const TOAST_SWATCHES = [['yellow', 'Amarillo'], ['white', 'Blanco'], ['gray', 'Gris'], ['#FFAA00', 'Oro'], ['#55FF55', 'Verde'], ['aqua', 'Turquesa'], ['#6FB4FF', 'Azul'], ['#FF5555', 'Rojo'], ['light_purple', 'Rosa']];
const BOSS = [['purple', 'morado', '#7B00EC'], ['pink', 'rosa', '#EC00B8'], ['blue', 'azul', '#00B7EC'], ['red', 'rojo', '#EC3500'], ['green', 'verde', '#1DEC00'], ['yellow', 'amarillo', '#E9EC00'], ['white', 'blanco', '#ECECEC']];
const barStyle = t => getA(t, 'style') || (getA(t, 'track') ? 'blocks' : 'boss');
/** Colour of the little bar shown in the text sheet. */
function barTint(t) {
  const c = getA(t, 'color'), st = barStyle(t);
  if (st === 'exp') return '#8bca59';
  if (st === 'boss' && (!c || BOSS.some(b => b[0] === c))) return (BOSS.find(b => b[0] === c) || BOSS[0])[2];
  return c && c !== true ? (c[0] === '#' ? c : swatchCss(c)) : 'var(--success)';
}
function palette(attr, cur, label, none, swatches = SWATCHES) {
  cur = cur === true ? '' : (cur || '');
  const hex = /^#[0-9a-f]{6}$/i.test(cur);
  return `<div class="fldpal"><span>${label}</span><div class="pal"><input type="hidden" data-a="${attr}" value="${escA(cur)}">` +
    `<button type="button" class="sw none${!cur ? ' on' : ''}" data-c="" title="${none}"></button>` +
    swatches.map(([k, l, hexOf]) => `<button type="button" class="sw${cur === k ? ' on' : ''}" data-c="${k}" title="${l}" style="--c:${hexOf || (k[0] === '#' ? k : swatchCss(k))}"></button>`).join('') +
    `<label class="sw custom${hex ? ' on' : ''}" title="Personalizado"${hex ? ` style="--c:${cur}"` : ''}><input type="color" value="${hex ? cur : '#b5651d'}"></label></div></div>`;
}
function wirePalette(p) {
  const inp = p.querySelector('input[type=hidden]');
  const set = v => {
    inp.value = v;
    p.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.classList.contains('custom') ? /^#/.test(v) : (b.dataset.c || '') === v));
    const c = p.querySelector('.sw.custom'); if (/^#/.test(v)) c.style.setProperty('--c', v);
    inp.dispatchEvent(new Event('input'));
  };
  p.querySelectorAll('button.sw').forEach(b => b.addEventListener('click', () => set(b.dataset.c)));
  const pick = p.querySelector('input[type=color]');
  pick.addEventListener('input', () => set(pick.value.toUpperCase()));
}
const textSide = t => { const v = getA(t, 'side'); return v === undefined ? '' : v === 'left' || v === 'izquierda' ? 'left' : 'right'; };

// ------------------------------------------------------------------------------------------------- tables in place
/** The table as an editable grid: each cell is its own one-line editor (styles, colours and pictures allowed). */
function tableEditHtml(lines) {
  const tb = parseTable(lines);
  const cell = (c, k, i) => `<td contenteditable="true"${k ? '' : ' class="th"'} data-al="${tb.aligns[i]}">${c ? toksHtml(lineTokens(c), 0, Infinity) : '<br>'}</td>`;
  return `<table class="tbl"><tbody>${tb.rows.map((r, k) => `<tr>${r.map((c, i) => cell(c, k, i)).join('')}</tr>`).join('')}</tbody></table>`;
}
function cellOf(node) {
  const e = node && (node.nodeType === 1 ? node : node.parentNode);
  const td = e && e.closest ? e.closest('td[contenteditable]') : null;
  return td && V.sheet.contains(td) ? td : null;
}
/** Last sheet line of the block that starts at `div` (a table owns the hidden lines after it). */
function blockEnd(div) {
  let d = div;
  if (d && d.classList.contains('tb')) while (d.nextElementSibling && d.nextElementSibling.classList.contains('hid')) d = d.nextElementSibling;
  return d;
}
/** Writes the grid back into the table's source lines (the hidden lines after it). */
function syncTable(div) {
  const trs = [...div.querySelectorAll('tr')];
  if (!trs.length) return;
  const rows = trs.map(tr => [...tr.children].map(td => nodeBb(td).replace(/\|/g, '/').trim()));
  const aligns = [...trs[0].children].map(td => td.dataset.al || 'l');
  const lines = tableLines({ head: div.dataset.line || '[table]', rows, aligns });
  const hs = [];
  for (let d = div.nextElementSibling; d && d.classList.contains('hid'); d = d.nextElementSibling) hs.push(d);
  while (hs.length < lines.length - 1) {
    const e = document.createElement('div');
    e.className = 'hid'; e.contentEditable = 'false';
    (hs[hs.length - 1] || div).after(e);
    hs.push(e);
  }
  while (hs.length > lines.length - 1) hs.pop().remove();
  hs.forEach((h, i) => { h.dataset.line = lines[i + 1]; });
}
function showTableBar() {
  const r = sheetRange(), cell = r && cellOf(r.startContainer), bar = $('tblBar');
  if (!cell) { bar.classList.remove('show'); return; }
  const t = cell.closest('table').getBoundingClientRect();
  bar.classList.add('show');
  // beside the table when there is room on the page, above it otherwise (never over the text being edited)
  const page = V.sheet.getBoundingClientRect();
  if (t.right + 10 + bar.offsetWidth <= page.right - 4) { bar.style.left = (t.right + 10) + 'px'; bar.style.top = t.top + 'px'; }
  else { bar.style.left = Math.max(8, t.left) + 'px'; bar.style.top = Math.max(8, t.top - bar.offsetHeight - 6) + 'px'; }
}
function alignColumn(cell, al) {
  const i = cell.cellIndex;
  cell.closest('table').querySelectorAll('tr').forEach(tr => { if (tr.children[i]) tr.children[i].dataset.al = al; });
  visualChanged();
  refreshToolbar();
}
function moveCell(cell, dx, dy) {
  const tr = cell.parentNode, rows = [...tr.parentNode.children];
  let ri = rows.indexOf(tr), ci = cell.cellIndex + dx;
  if (ci >= tr.children.length) { ci = 0; ri++; } else if (ci < 0) { ri--; ci = tr.children.length - 1; }
  ri += dy;
  if (ri < 0) return;
  if (ri >= rows.length) { tableOp('row+', rows[rows.length - 1].children[0]); return; }
  const td = rows[ri].children[Math.min(ci, rows[ri].children.length - 1)];
  const c = document.createRange(); c.selectNodeContents(td); c.collapse(false);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(c);
}
function tableOp(op, cell) {
  const table = cell.closest('table'), div = table.closest('.tb'), tr = cell.parentNode, ci = cell.cellIndex;
  const rows = [...table.querySelectorAll('tr')], ri = rows.indexOf(tr);
  const blank = al => { const td = document.createElement('td'); td.contentEditable = 'true'; td.dataset.al = al; td.innerHTML = '<br>'; return td; };
  let focus = cell;
  if (op === 'row+') {
    const nr = document.createElement('tr');
    [...tr.children].forEach(td => nr.appendChild(blank(td.dataset.al || 'l')));
    tr.after(nr);
    focus = nr.children[Math.min(ci, nr.children.length - 1)];
  } else if (op === 'row-') {
    if (rows.length < 2) { toast('Mínimo: 1 fila'); return; }
    focus = (rows[ri + 1] || rows[ri - 1]).children[ci] || cell;
    tr.remove();
  } else if (op === 'col+') {
    rows.forEach(r => r.children[ci].after(blank('l')));
    focus = tr.children[ci + 1];
  } else if (op === 'col-') {
    if (tr.children.length < 2) { toast('Mínimo: 1 columna'); return; }
    rows.forEach(r => r.children[ci].remove());
    focus = tr.children[Math.max(0, ci - 1)];
  } else if (op === 'si' || op === 'no') {
    insertVisual(op === 'si' ? '[img=icon_check]' : '[img=icon_cross]', false);
    return;
  } else if (op === 'del') {
    const end = blockEnd(div), next = end.nextElementSibling;
    for (let d = div.nextElementSibling; d && d.classList.contains('hid');) { const n = d.nextElementSibling; d.remove(); d = n; }
    div.remove();
    $('tblBar').classList.remove('show');
    visualChanged();
    if (next && next.isConnected) caretAtEnd(next);
    return;
  }
  // the first row is the header
  table.querySelectorAll('tr').forEach((r, k) => [...r.children].forEach(td => td.classList.toggle('th', k === 0)));
  visualChanged();
  if (focus) { const c = document.createRange(); c.selectNodeContents(focus); c.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(c); }
  showTableBar();
}
function initTableBar() {
  document.querySelectorAll('#tblBar button[data-t]').forEach(b => {
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => { const cell = cellOf(sheetRange() && sheetRange().startContainer); if (cell) tableOp(b.dataset.t, cell); });
  });
  addEventListener('scroll', () => { if ($('tblBar').classList.contains('show')) showTableBar(); }, true);
}

/** wrapVisual inside one table cell: the cell is redrawn from its BBCode and the selection kept. */
function wrapCell(cell, r, open, close, k, replaceKs) {
  const a = textBefore(cell, r.startContainer, r.startOffset), b = textBefore(cell, r.endContainer, r.endOffset);
  const inside = ancestorK(r.commonAncestorContainer, replaceKs || [k]);
  if (inside && cell.contains(inside) && inside !== cell) {
    if (replaceKs && open != null) { inside.dataset.o = open; inside.dataset.k = k; inside.dataset.c = close; } else unwrap(inside);
  } else if (open != null) {
    const span = document.createElement('span');
    span.dataset.k = k; span.dataset.o = open; span.dataset.c = close;
    span.appendChild(r.extractContents());
    r.insertNode(span);
  } else return;
  cell.innerHTML = toksHtml(lineTokens(nodeBb(cell)), 0, Infinity) || '<br>';
  visualChanged();
  const x = document.createRange();
  x.setStart(...pointAt(cell, a)); x.setEnd(...pointAt(cell, b));
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(x);
}
