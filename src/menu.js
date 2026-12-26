// =====================================================================================================================
// The menu bar. MENUS says what each menu holds: [text, action, {key, on, off, radio}], null = a line, a text alone = the
// title of a group. A menu is drawn again every time it opens, so it always shows the present state and language.
// The keyboard focus stays in the text while a menu is open: the arrows move a highlight, not the focus.
// =====================================================================================================================
const Menu = {
  open: null, items: [], at: -1,

  MENUS: {
    file: () => [
      ['Nuevo', newBook], ['Abrir…', () => $('fOpen').click(), { key: 'Ctrl+O' }], ['Abrir ejemplo', loadExample, { off: !Fonts.ready }], null,
      ['Cambiar nombre…', renameBook], ['Cerrar', () => Tabs.close(Tabs.cur)], null,
      ['Guardar como .bb', download, { key: 'Ctrl+Shift+S' }], ['Exportar .bookui', exportBook, { key: 'Ctrl+S', off: !Fonts.ready }],
    ],
    edit: () => [
      ['Deshacer', () => history(-1), { key: 'Ctrl+Z' }], ['Rehacer', () => history(1), { key: 'Ctrl+Y' }], null,
      ['Copiar código BB', () => { navigator.clipboard.writeText(UI.src.value).then(() => toast('Copiado')); }],
    ],
    insert: () => [
      ['Imagen', 'img'], ['Tabla', 'table'], ['Inventario', 'inv'], null,
      ['Marco de logro', 'frame'], ['Notificación', 'tooltip'], ['Barra de progreso', 'bar'], ['Interruptor', 'toggle'], ['Pestañas', 'tabs'], ['Buscador', 'search'], null,
      ['Separador', 'hr'], ['Salto de ajuste', 'clear'], ['Salto de página', 'page'],
    ].map(x => {
      if (!x) return x;
      const b = document.querySelector(`#toolbar [data-cmd=${x[1]}]`);
      return [x[0], () => { if (x[1] === 'img') { if (!Lib.open()) Lib.toggle(); } else { restoreSel(); command(x[1], b); } }, { off: b.disabled }];
    }),
    view: () => [
      ...[['Editor', 'visual'], ['Código', 'code']].map(([t, m]) => [t, () => setMode(m), { radio: true, on: UI.mode === m }]), null,
      ...[['Dialog', true], ['Libro', false]].map(([t, d]) => [t, () => setEdition(d), { radio: true, on: UI.dialog === d }]), null,
      ...[...$('zoom').options].map(o => [o.value === '0' ? 'Ajustar' : o.text, () => { $('zoom').value = o.value; UI.zoomSel = +o.value; draw(true); }, { radio: true, on: UI.zoomSel === +o.value }]),
    ],
    window: () => [
      ['Elementos', () => Lib.toggle(), { on: Lib.open() }], null,
      ...Tabs.list.map((t, i) => [Tabs.title(t), () => Tabs.go(t), { radio: true, on: t === Tabs.cur, key: i < 9 ? 'Alt+' + (i + 1) : '', raw: true }]),
    ],
    prefs: () => [
      'Idioma', ...Lang.LIST.map(([k, n]) => [n, () => Lang.set(k), { radio: true, on: Lang.cur === k, raw: true }]), null,
      'Almacenamiento', ['Limpiar caché', clearCache, { off: !Fonts.ready }], ['Borrar libros guardados…', wipeBooks],
    ],
    help: () => [['Wiki', () => $('wiki').click()], ['Descargar plugin', () => $('plugin').click()], null, ['Documentación para IA', () => { if ($('aiMenu').hidden) $('aiBtn').click(); }]],
  },

  show(id) {
    const b = document.querySelector(`#menubar [data-menu=${id}]`), p = $('popMenu');
    if (!this.open) { saveSel(); Lib.cancelPick(); }
    closePops();
    const list = this.MENUS[id]();
    this.items = list.filter(Array.isArray);
    let n = 0;
    p.innerHTML = list.map(x => {
      if (!x) return '<hr role="separator">';
      if (!Array.isArray(x)) return `<div class="mg" role="presentation">${tr(x)}</div>`;
      const o = x[2] || {}, role = o.radio ? 'menuitemradio' : 'on' in o ? 'menuitemcheckbox' : 'menuitem';
      return `<div class="mr${o.on ? ' on' : ''}" id="mr${n}" data-i="${n++}" role="${role}"${'on' in o ? ` aria-checked="${!!o.on}"` : ''}${o.off ? ' aria-disabled="true"' : ''}>`
        + `<span class="mk">${o.on ? '<svg class="i"><use href="#i-check"/></svg>' : ''}</span><span class="mn">${o.raw ? esc(x[0]) : tr(x[0])}</span><span class="ms">${o.key || ''}</span></div>`;
    }).join('');
    p.setAttribute('aria-label', b.textContent);
    p.classList.add('show');
    const r = b.getBoundingClientRect();
    p.style.left = Math.max(4, Math.min(innerWidth - p.offsetWidth - 4, r.left)) + 'px';
    p.style.top = r.bottom + 'px';
    b.classList.add('on');
    b.setAttribute('aria-expanded', 'true');
    this.open = id;
    this.mark(-1);
  },
  /** Called by closePops(): whatever closes the popovers closes the menu. */
  closed() {
    document.querySelectorAll('#menubar .on').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); });
    this.open = null;
  },
  mark(i) {
    this.at = i;
    $('popMenu').querySelectorAll('.mr').forEach((e, k) => e.classList.toggle('hl', k === i));
    if (i < 0) $('popMenu').removeAttribute('aria-activedescendant'); else $('popMenu').setAttribute('aria-activedescendant', 'mr' + i);
  },
  step(d) {
    const n = this.items.length;
    let i = this.at < 0 && d < 0 ? n : this.at;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!(this.items[i][2] || {}).off) { this.mark(i); return; } }
  },
  run(i) {
    const x = this.items[i];
    if (!x || (x[2] || {}).off) return;
    closePops();
    x[1]();
  },
  init() {
    // the addresses come from links.json; without one the link only says so
    for (const [id, msg] of [['wiki', 'Wiki no disponible'], ['plugin', 'Plugin no disponible']]) if (!$(id).getAttribute('href')) $(id).onclick = e => { e.preventDefault(); toast(msg); };
    const bar = $('menubar'), p = $('popMenu'), ids = Object.keys(this.MENUS), of = e => e.target.closest('[data-menu]');
    bar.addEventListener('mousedown', e => {
      const b = of(e);
      if (!b || e.button) return;
      e.preventDefault();
      if (this.open === b.dataset.menu) closePops(); else this.show(b.dataset.menu);
    });
    bar.addEventListener('mouseover', e => { const b = of(e); if (b && this.open && this.open !== b.dataset.menu) this.show(b.dataset.menu); });
    // Enter or Space on a focused title (a click of the mouse was already dealt with above)
    bar.addEventListener('click', e => { const b = of(e); if (b && !e.detail) { this.show(b.dataset.menu); this.step(1); } });
    p.addEventListener('mousedown', e => e.preventDefault());
    p.addEventListener('mousemove', e => { const r = e.target.closest('.mr'), i = r && !r.hasAttribute('aria-disabled') ? +r.dataset.i : -1; if (i !== this.at) this.mark(i); });
    p.addEventListener('mouseleave', () => this.mark(-1));
    p.addEventListener('mouseup', e => { const r = e.target.closest('.mr'); if (r && !e.button) this.run(+r.dataset.i); });
    document.addEventListener('keydown', e => {
      if (!this.open) return;
      if (e.ctrlKey || e.metaKey || e.altKey) { if (!/^(Control|Meta|Alt)$/.test(e.key)) closePops(); return; }
      const side = d => { this.show(ids[(ids.indexOf(this.open) + d + ids.length) % ids.length]); this.step(1); };
      const f = { ArrowDown: () => this.step(1), ArrowUp: () => this.step(-1), ArrowRight: () => side(1), ArrowLeft: () => side(-1), Home: () => { this.at = -1; this.step(1); },
        End: () => { this.at = -1; this.step(-1); }, Escape: closePops, Enter: () => this.run(this.at), ' ': () => this.run(this.at), Tab: closePops }[e.key];
      if (!f) { if (e.key !== 'Shift') closePops(); return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      f();
    }, true);
    addEventListener('blur', () => { if (this.open) closePops(); });
    addEventListener('resize', () => { if (this.open) closePops(); });
  },
};

/** The name of the book on show, asked for under its tab. */
function renameBook() {
  const tab = $('tabs').querySelector('.on');
  tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  openPop('popName', tab);
  $('fileName').value = bookName();
  $('fileName').select();
}

/** What the browser keeps for the editor and no open book uses; the ids of the books in the list (of any window) stay. */
async function clearLeftovers() {
  if (!Tabs.ready) return;
  Tabs.keep();
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem('booklab.libros') || '{}').ids || []; } catch (e) { /* ignore */ }
  const live = new Set([...ids, ...Tabs.list.map(t => t.id)]);
  try {
    for (const k of Object.keys(localStorage)) if (k === 'bookui.doc' || (k.startsWith('booklab.libro.') && !live.has(k.slice(14)))) localStorage.removeItem(k);
  } catch (e) { /* ignore */ }
  for (const k of await Store.keys()) {
    const m = /^(?:libro|images):(.+)$/.exec(k);
    if (m ? !live.has(m[1]) : k !== 'libros') await Store.del(k);
  }
}
/** Drawn textures, thumbnails, library packs and leftovers of closed books. The open books and the preferences stay. */
async function clearCache() {
  if (!Tabs.free()) return;
  await Tabs.hold(async () => {
    await clearLeftovers();
    Biblioteca.packs.clear();
    await initAssets($('theme').value);
    // the copy of the editor kept by the browser: the next visit gets the one on the server
    if (location.protocol.startsWith('http')) await Promise.all([location.pathname, ...(Biblioteca.sections.length ? ['biblioteca/indice.js'] : [])].map(u => fetch(u, { cache: 'reload' }).then(r => r.blob()).catch(() => 0)));
  });
  toast('Caché limpia');
}
/** All the books kept in this browser, out. The preferences stay. */
async function wipeBooks() {
  if (!Tabs.ready || !Tabs.free()) return;
  Tabs.keep();
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem('booklab.libros') || '{}').ids || []; } catch (e) { /* ignore */ }
  ids = [...new Set([...ids, ...Tabs.list.map(t => t.id)])];
  if (!confirm(tr(`¿Borrar los libros guardados en este navegador (${ids.length})? No se puede deshacer.`))) return;
  ids.forEach(i => Tabs.closed.add(i));
  Tabs.list = [Tabs.make({ name: tr('libro') + '.bb' })];
  Tabs.show(Tabs.list[0]);
  Tabs.saveList();
  await clearLeftovers();
  toast('Libros borrados');
}
