// =====================================================================================================================
// Several books at once, one tab each. A tab keeps everything of its book: text, pictures, undo history, the page on show,
// the caret and the player variables. The book on show lives in UI, Own and H; keep() puts it back into its tab.
// All the tabs are saved in this browser as you write and come back the next time.
// =====================================================================================================================
const Tabs = {
  list: [], cur: null, ready: false, busy: 0, closed: new Set(),

  make(d = {}) {
    const text = d.text ? (hasPage(d.text) ? d.text : BLANK + d.text) : BLANK;
    return { id: d.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: d.name || this.freeName(), text,
      images: d.images || new Map(), edited: !!d.edited, stack: [text], pos: 0, spread: 0, page: 0, vars: new Map(), varsKey: '',
      caret: 1, scroll: 0, sel: null, dialog: UI.dialog };
  },
  title: t => t.name.replace(/\.[^.]+$/, '') || 'libro',
  freeName() {
    const used = new Set(this.list.map(t => this.title(t).toLowerCase()));
    const base = tr('libro');
    let n = 1;
    while (used.has(n === 1 ? base : base + '-' + n)) n++;
    return (n === 1 ? base : base + '-' + n) + '.bb';
  },
  empty: t => isBlank(t.text) && !t.images.size,
  scroller: () => UI.mode === 'visual' ? $('doc') : UI.src,

  /** While a picture is read or a book is exported the book on show cannot change under it. */
  async hold(f) {
    this.busy++;
    try { return await f(); } finally { this.busy--; }
  },
  free() {
    if (this.busy) toast('Operación en curso');
    return !this.busy;
  },

  /** The book on show, as it is now, back into its tab. */
  keep() {
    const t = this.cur;
    if (!t) return;
    if (UI.mode === 'visual') visualChanged();
    clearTimeout(editTimer);
    clearTimeout(H.timer);
    if (H.stack[H.pos] !== UI.src.value) { H.stack.length = H.pos + 1; H.stack.push(UI.src.value); H.pos++; }
    Object.assign(t, { name: UI.fileName, text: UI.src.value, images: Own.images, edited: UI.edited, stack: H.stack, pos: H.pos, spread: UI.spread,
      page: UI.page, vars: UI.vars, varsKey: UI.varsKey, caret: caretLine(), scroll: this.scroller().scrollTop, mode: UI.mode,
      sel: [UI.src.selectionStart, UI.src.selectionEnd], dialog: UI.dialog, problems: UI.problems, thumbs: V.thumbs, sheet: null });
    // the page of the visual editor is put away as it is: drawing a long book again takes a second
    if (UI.mode === 'visual') t.sheet = { text: t.text, nodes: [...V.sheet.childNodes] };
    this.save(t);
  },
  /** Puts a tab on show. */
  show(t) {
    clearTimeout(editTimer);
    clearTimeout(H.timer);
    closePops();
    if (V.pickFor) Lib.cancelPick();
    this.cur = t;
    Object.assign(H, { stack: t.stack, pos: t.pos });
    Object.assign(UI, { fileName: t.name, edited: t.edited, vars: t.vars, varsKey: t.varsKey, spread: t.spread, page: t.page, dialog: t.dialog,
      override: [null, null], bookOverride: null, caret: t.caret, problems: t.problems || [], lastCaretPage: null, mouse: null, sampleLoaded: false });
    UI.src.value = t.text;
    $('fileName').value = bookName();
    $('eDialog').classList.toggle('on', t.dialog);
    $('eBook').classList.toggle('on', !t.dialog);
    V.saved = null;
    Own.images = t.images;
    Own.use();
    const kept = UI.mode === 'visual' && t.sheet && t.sheet.text === t.text ? t.sheet.nodes : null;
    V.thumbs = kept ? t.thumbs : new Map();
    t.sheet = null;
    reparse();
    if (kept) { V.sheet.replaceChildren(...kept); queueSizePages(); } else if (UI.mode === 'visual') renderVisual();
    if (Fonts.ready) Lib.fill();
    homeSel();
    if (t.mode === UI.mode) {
      if (UI.mode === 'code') UI.src.setSelectionRange(...t.sel);
      else { const d = editableLine(t.caret); if (d) caretAtEnd(d); }
      saveSel();
      this.scroller().scrollTop = t.scroll;
    } else this.scroller().scrollTop = 0;
    if (UI.mode === 'code') refreshHighlight();
    UI.caret = t.caret;
    refreshGutterOnly();
    refreshToolbar();
    this.save(t);
    this.draw();
  },
  go(t) {
    if (!t || t === this.cur || !this.free()) return;
    this.keep();
    this.show(t);
  },
  /** Opens a book in a tab of its own (or in the one on show when nothing has been written in it). */
  open(d, reuse = true) {
    if (!this.free()) return null;
    this.keep();
    const same = d.text && this.list.find(t => t.text === this.make(d).text && this.title(t) === this.title(d));
    if (same) { if (same !== this.cur) this.show(same); return same; }
    const t = this.make(d);
    if (reuse && this.empty(this.cur)) { t.id = this.cur.id; this.list[this.list.indexOf(this.cur)] = t; }
    else this.list.push(t);
    this.saveImages(t);
    this.show(t);
    return t;
  },
  close(t) {
    if (!this.free()) return;
    this.keep();
    if (t.edited && !this.empty(t) && !confirm(tr(`¿Cerrar ${this.title(t)} sin exportar los cambios?`))) return;
    const i = this.list.indexOf(t);
    this.list.splice(i, 1);
    this.closed.add(t.id);
    if (!this.list.length) this.list.push(this.make());
    if (t === this.cur) this.show(this.list[Math.min(i, this.list.length - 1)]);
    else { this.saveList(); this.draw(); }
    try { localStorage.removeItem('booklab.libro.' + t.id); } catch (e) { /* ignore */ }
    Store.del('libro:' + t.id);
    Store.del('images:' + t.id);
  },

  // ---- saved in the browser: the texts in localStorage (it survives closing the window at once), a copy and the pictures in IndexedDB
  save(t = this.cur) {
    if (!this.ready || !t) return;
    if (t === this.cur) Object.assign(t, { name: UI.fileName, text: UI.src.value, edited: UI.edited });
    const d = { name: t.name, text: t.text, edited: t.edited };
    // no room left: an old copy there must not win over the good one in IndexedDB
    try { localStorage.setItem('booklab.libro.' + t.id, JSON.stringify(d)); }
    catch (e) { try { localStorage.removeItem('booklab.libro.' + t.id); } catch (x) { /* ignore */ } }
    Store.put('libro:' + t.id, d);
    this.saveList();
  },
  saveImages(t = this.cur) { if (t) Store.put('images:' + t.id, [...(t === this.cur ? Own.images : t.images)]); },
  /** Another window of the editor may have books of its own: they stay in the list. */
  saveList() {
    if (!this.ready) return;
    const mine = this.list.map(t => t.id);
    let old = [];
    try { old = JSON.parse(localStorage.getItem('booklab.libros') || '{}').ids || []; } catch (e) { /* ignore */ }
    const d = { cur: this.cur.id, ids: [...mine, ...old.filter(i => !mine.includes(i) && !this.closed.has(i))] };
    try { localStorage.setItem('booklab.libros', JSON.stringify(d)); } catch (e) { /* ignore */ }
    Store.put('libros', d);
    // closed in the other window but still open here
    for (const t of this.list) if (t !== this.cur && !old.includes(t.id)) {
      const b = { name: t.name, text: t.text, edited: t.edited };
      try { localStorage.setItem('booklab.libro.' + t.id, JSON.stringify(b)); } catch (e) { /* ignore */ }
      Store.put('libro:' + t.id, b);
      this.saveImages(t);
    }
  },
  async load() {
    const local = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const saved = local('booklab.libros') || await Store.get('libros'), list = [];
    for (const id of saved ? saved.ids : []) {
      const [d, images] = [local('booklab.libro.' + id) || await Store.get('libro:' + id), await Store.get('images:' + id)];
      if (d && d.text) list.push(this.make({ ...d, id, images: new Map(images || []) }));
    }
    let old = null;
    if (!saved) {        // the only book of the versions without tabs
      const d = local('bookui.doc') || await Store.get('doc');
      if (d && d.text) list.push(old = this.make({ ...d, name: d.name || 'libro.bb', images: new Map(await Store.get('images') || []), edited: !isBlank(d.text) }));
    }
    this.ready = true;
    if (list.length) {
      this.list = list;
      this.show(list.find(t => saved && t.id === saved.cur) || list[0]);
      if (old) this.saveImages(old);
    } else { this.save(); this.draw(); }
  },

  /** Text pasted from another book brings its own pictures along. */
  bring(bb) {
    let n = 0;
    for (const [, slug] of bb.matchAll(new RegExp(BL.OWN + '([a-z0-9_-]+)', 'g'))) {
      if (Own.images.has(slug)) continue;
      const from = this.list.find(t => t !== this.cur && t.images.has(slug));
      if (!from) continue;
      const o = from.images.get(slug);
      Own.images.set(slug, o);
      Fonts.extra.set(`assets/bookui/textures/own/${slug}.png`, o.png);
      n++;
    }
    if (n) { this.saveImages(); Lib.fill(); }
  },

  /** Other theme or icons: the pages put away are drawn again. */
  redraw() { for (const t of this.list) t.sheet = null; },

  // ---- the strip
  draw() {
    const strip = $('tabs');
    strip.innerHTML = this.list.map(t => {
      const on = t === this.cur, name = esc(this.title(t)), ed = on ? UI.edited : t.edited;
      return `<div class="tab${on ? ' on' : ''}${ed ? ' ed' : ''}" role="tab" tabindex="0" aria-selected="${on}" draggable="true" data-id="${t.id}" title="${name}${ed ? ' *' : ''}">`
        + `<span class="tn">${name}</span><button class="tx" tabindex="-1" aria-label="${tr('Cerrar')} ${name}" title="${tr('Cerrar')}"><svg class="i"><use href="#i-x"/></svg></button></div>`;
    }).join('');
    const on = strip.querySelector('.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  },
  /** The book on show was written, exported or renamed: only its own tab changes. */
  mark(edited) {
    if (UI.edited === edited) return;
    UI.edited = edited;
    this.draw();
  },
  init() {
    this.list = [this.make({ name: tr('libro') + '.bb' })];
    this.cur = this.list[0];
    const strip = $('tabs'), of = e => { const b = e.target.closest('.tab'); return b && this.list.find(t => t.id === b.dataset.id); };
    strip.onclick = e => { const t = of(e); if (t) { if (e.target.closest('.tx')) this.close(t); else this.go(t); } };
    strip.onauxclick = e => { const t = of(e); if (t && e.button === 1) { e.preventDefault(); this.close(t); } };
    strip.onmousedown = e => { if (e.button === 1) e.preventDefault(); };
    strip.ondblclick = e => { if (of(e) && !e.target.closest('.tx')) renameBook(); };
    strip.onkeydown = e => {
      const t = of(e);
      if (!t) return;
      const i = this.list.indexOf(t), focus = () => { const b = strip.querySelector('.on'); if (b) b.focus(); };
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.go(t); focus(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); this.go(this.list[i + (e.key === 'ArrowRight' ? 1 : -1)]); focus(); }
      else if (e.key === 'Delete') { e.preventDefault(); this.close(t); focus(); }
    };
    strip.addEventListener('wheel', e => { if (!e.deltaX) strip.scrollLeft += e.deltaY; }, { passive: true });
    let drag = null;
    strip.ondragstart = e => { drag = of(e); if (drag) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-bookui-tab', drag.id); } };
    strip.ondragend = () => { drag = null; };
    strip.ondragover = e => {
      if (!drag) return;
      e.preventDefault();
      const t = of(e);
      if (!t || t === drag) return;
      const r = e.target.closest('.tab').getBoundingClientRect(), from = this.list.indexOf(drag), to = this.list.indexOf(t);
      if (to > from ? e.clientX < r.left + r.width / 2 : e.clientX > r.left + r.width / 2) return;
      this.list.splice(from, 1);
      this.list.splice(to, 0, drag);
      const el = id => strip.querySelector(`[data-id="${id}"]`);
      this.list.forEach(x => strip.append(el(x.id)));
    };
    strip.ondrop = e => { if (drag) { e.preventDefault(); this.saveList(); } };
    $('tabNew').onclick = newBook;
    document.addEventListener('keydown', e => {
      const n = /^Digit([1-9])$/.exec(e.code);
      if (n && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); this.go(this.list[n[1] - 1]); }
    });
    document.addEventListener('paste', e => {
      if (!e.clipboardData || !(e.target === UI.src || e.target.closest && e.target.closest('#sheet'))) return;
      this.bring((e.target === UI.src ? ['text/plain'] : ['application/x-bookui', 'text/html']).map(k => e.clipboardData.getData(k) || '').join('\n'));
    }, true);
    addEventListener('pagehide', () => { if (this.ready) { if (UI.mode === 'visual') visualChanged(); this.save(); } });
  },
};
