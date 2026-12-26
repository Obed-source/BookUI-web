// =====================================================================================================================
// BookUI BBCode engine: a line-by-line port of BookScript.java + BookComponents.java (same algorithm, same pixels).
// Components are plain objects shaped like Adventure's JSON: {text, font, color, bold, italic, underlined,
// strikethrough, obfuscated, click, hover, children}. color = 0xRRGGBB int (null = inherit).
// =====================================================================================================================
const BL = (() => {
  const C = {
    INK: 0x2B2B2B, MUTED: 0x6B6B6B, TITLE: 0x5B2C06, ACCENT: 0xB5651D, LINK: 0x1565C0, UNDISCOVERED: 0x9A9A9A,
    DEMO: 0xC2185B, OK: 0x2E7D32, BAD: 0xC62828, WARN: 0xE65100, TABLE_BORDER: 0x5A3A1E, TABLE_HEAD: 0x3B2A1E,
    TABLE_LIGHT: 0xF1E6C8, TABLE_MID: 0xE2D0A6, TAB_IDLE: 0xD6C29A, WHITE: 0xFFFFFF,
  };
  const BAR_TRACK = 0xC9B48A, STAR = 0xE0A000, STAR_OFF = 0xA08A64;
  const NAMED = {
    black: 0x000000, dark_blue: 0x0000AA, dark_green: 0x00AA00, dark_aqua: 0x00AAAA, dark_red: 0xAA0000,
    dark_purple: 0xAA00AA, gold: 0xFFAA00, gray: 0xAAAAAA, dark_gray: 0x555555, blue: 0x5555FF, green: 0x55FF55,
    aqua: 0x55FFFF, red: 0xFF5555, light_purple: 0xFF55FF, yellow: 0xFFFF55, white: 0xFFFFFF,
  };
  const PALETTE = {
    ink: C.INK, muted: C.MUTED, title: C.TITLE, accent: C.ACCENT, link: C.LINK, faded: C.UNDISCOVERED, demo: C.DEMO,
    ok: C.OK, bad: C.BAD, warn: C.WARN, border: C.TABLE_BORDER, head: C.TABLE_HEAD, light: C.TABLE_LIGHT,
    mid: C.TABLE_MID, idle: C.TAB_IDLE, tab: 0x1F4E8C, heading: 0x7A4A12,
  };
  const TOOLTIP = new Map([[C.INK, 0xE6E6E6], [C.MUTED, 0xAAAAAA], [C.TITLE, 0xE0A060], [C.LINK, 0x6FB4FF],
    [C.UNDISCOVERED, 0x8C8C8C]]);
  const BAR_SPRITES = ['purple', 'pink', 'blue', 'red', 'green', 'yellow', 'white', 'exp'], BAR_MAX = 182;
  const FRAME_SIZES = [18, 26, 36, 52], FRAME_ICONS = [8, 16, 24, 32], FRAME_RIGHT = [25, 24, 26];
  const PAGE_WIDTH = 114, PAGE_LINES = 14, DIALOG_PAGE_WIDTH = 128, DIALOG_PAGE_LINES = 19, SKIN_SCALE = 3;

  // ----------------------------------------------------------------------------------------------- data from the jar
  const D = {
    charWidths: new Map(), pics: new Map(), glints: new Map(), big: new Map(), vanillaFont: new Map(),
    skins: new Map(), models: new Map(), glyphMetric: null, // (cp) -> {font, height, ascent, advance} | null
    vanillaIcons: true, picTex: new Map(),
    dyn: null,          // (name, slot) -> [font, cp, advance, height, frames, seq] | null: pictures generated for the book
  };
  const SIZES = [8, 16, 24, 32, 48, 64], OWN = 'propia/', OWN_MIN = 8, OWN_MAX = 160;
  const NAMES = new Map();
  (() => {
    const put = (k, v) => NAMES.set(k, v);
    put('allay_63', 0xE000); put('piglin_63', 0xE001); put('warden_63', 0xE002);
    put('allay_36', 0xE003); put('piglin_36', 0xE004); put('warden_36', 0xE005);
    for (let i = 0; i < 9; i++) put('breeze_tile_' + i, 0xE010 + i);
    put('divider', 0xE020);
    for (let i = 0; i < 3; i++) put('tabbar_' + i, 0xE021 + i);
    put('segment', 0xE024); put('button', 0xE025); put('tabbar_none', 0xE026); put('vline', 0xE027);
    put('hline', 0xE028); put('fill', 0xE029);
    ['heart', 'sword', 'boot', 'shield', 'star', 'map', 'chest', 'eye', 'lock', 'check', 'clock', 'pin', 'gold', 'cross']
      .forEach((n, i) => put('icon_' + n, 0xE040 + i));
    ['allay', 'piglin', 'warden', 'enderman', 'breeze', 'creeper'].forEach((n, i) => put('head_' + n, 0xE060 + i));
    put('allay_mcmeta_strip', 0xE070);
    for (let i = 0; i < 4; i++) put('allay_frame_' + i, 0xE071 + i);
    for (let i = 0; i < 4; i++) put('anim_frame_' + i, 0xE100 + i);
  })();

  function table(text, row) {
    for (const l of text.split('\n')) {
      if (!l.trim() || l.startsWith('#')) continue;
      row(l.trim().split(' '));
    }
  }

  function loadData(files) {          // files: name -> string
    D.charWidths.clear(); D.pics.clear(); D.glints.clear(); D.big.clear(); D.vanillaFont.clear();
    D.skins.clear(); D.models.clear(); D.picTex.clear();
    if (files['charwidths.txt']) table(files['charwidths.txt'], t => D.charWidths.set(parseInt(t[0], 16), +t[1]));
    if (files['pics.txt']) table(files['pics.txt'], t => {
      D.pics.set(t[0], [parseInt(t[1], 16), +t[2], +t[3]]);
      if (t[4]) D.picTex.set(t[0], t[4]);
    });
    if (files['glints.txt']) table(files['glints.txt'], t => D.glints.set(t[0], [parseInt(t[1], 16), +t[2], +t[3]]));
    if (files['bigwidths.txt']) table(files['bigwidths.txt'], t => D.big.set(parseInt(t[0], 16), +t[1]));
    if (files['vanillaicons.txt']) table(files['vanillaicons.txt'], t => D.vanillaFont.set(t[0], [parseInt(t[1], 16), +t[2]]));
    for (const [k, v] of Object.entries(files)) {
      let m;
      if ((m = /^skins\/(.+)\.txt$/.exec(k))) {
        D.skins.set(m[1], v.split('\n').filter(l => l && !l.startsWith('#')));
      } else if ((m = /^skins\/(.+)\.frames$/.exec(k))) {
        const lines = v.split('\n');
        const head = lines[0].substring(2).split(' ');
        D.models.set(m[1], { width: +head[0], height: +head[1], frames: lines.slice(1).filter(l => l) });
      }
    }
  }

  // ----------------------------------------------------------------------------------------------- widths
  const cps = s => Array.from(s);
  /** [tooltip]: fixed size in px and lines, and the widest title / summary. */
  const TOAST_W = 112, TOAST_LINES = 4, TOAST_TEXT = 78, TOAST_PAD = 7;
  function charWidth(c) {
    const cp = typeof c === 'number' ? c : c.codePointAt(0);
    const e = D.charWidths.get(cp);
    if (e !== undefined) return e;
    const ch = String.fromCodePoint(cp);
    if (ch === ' ') return 4;
    if ("!',.:;|i·".includes(ch)) return 2;
    if ('`líìï'.includes(ch)) return 3;
    if ('"I[]tÍ'.includes(ch)) return 4;
    if ('()*<>{}fk'.includes(ch)) return 5;
    if ('@~'.includes(ch)) return 7;
    return 6;
  }
  function width(s, bold) {
    let w = 0;
    for (const ch of s) {
      if (ch === '\n') continue;
      w += charWidth(ch) + (bold ? 1 : 0);
    }
    return w;
  }

  // ----------------------------------------------------------------------------------------------- glyphs
  function glyph(name) {
    const cp = NAMES.get(name);
    const m = D.glyphMetric ? D.glyphMetric(cp) : null;
    if (m) return { cp, font: m.font, height: m.height, ascent: m.ascent, advance: m.advance };
    return { cp, font: cp >= 0xE100 ? 'bookui:anim' : 'bookui:img', height: 8, ascent: 7, advance: 9 };
  }
  const linesCovered = g => Math.max(1, Math.ceil((7 - g.ascent + g.height) / 9));
  const useVanilla = name => D.vanillaIcons && D.vanillaFont.has(name);
  function glyphAdvance(name) {
    return useVanilla(name) ? D.vanillaFont.get(name)[1] : glyph(name).advance;
  }
  function glyphComponent(name, tint) {
    let cp, font;
    if (useVanilla(name)) { cp = D.vanillaFont.get(name)[0]; font = 'bookui:vanilla'; }
    else { const g = glyph(name); cp = g.cp; font = g.font; }
    return { text: String.fromCodePoint(cp), font, color: tint, bold: false, italic: false, underlined: false, obfuscated: false };
  }

  /** Glyph of a picture: bundled (pics.txt / glints.txt) or generated for the book (any texture, size, glint). */
  const picRef = (n, slot = false) => {
    // in an inventory slot the picture sits on the slot's lower line: a book picture of a game item would be a line
    // too low, so the game texture generated for slots is used when there is one
    if (slot && D.pics.has(n) && D.dyn) { const d = D.dyn(n, true); if (d) return d; }
    if (D.pics.has(n)) { const p = D.pics.get(n); return ['bookui:pics', p[0], p[1], p[2], 1]; }
    if (n.endsWith('*') && D.glints.has(n.slice(0, -1))) {
      const g = D.glints.get(n.slice(0, -1));
      return [slot ? 'bookui:glint_slot' : 'bookui:glint', g[0], g[2], 16, g[1]];
    }
    return D.dyn ? D.dyn(n, slot) : null;
  };
  /** An animated picture: "name*" (glint), a GIF, or "name~" (animated texture). seq (ref[5]): frame of every tick. */
  const isAnimated = n => { const r = picRef(n); return !!r && r[4] > 1; };
  /** [img=name anim | still] -> the name with its modifier (see BookComponents.variant). */
  const variant = (n, a) => !n || /[*~!]$/.test(n) ? n
    : a.has('still') && n.startsWith(OWN) ? n + '!' : a.has('anim') && !n.startsWith(OWN) ? n + '~' : n;
  const validSize = (n, z) => n.startsWith(OWN) ? Number.isInteger(z) && z >= OWN_MIN && z <= OWN_MAX : SIZES.includes(z);
  const hasPic = n => !!picRef(n);
  const sizedPic = (n, size) => {
    const z = +size;
    if (!validSize(n, z)) return null;
    if (D.pics.has(n) && D.pics.get(n)[2] === z) return n;
    if (D.pics.has(n + '@' + z)) return n + '@' + z;
    return picRef(n + '@' + z) ? n + '@' + z : null;
  };
  const picWidth = n => { const r = picRef(n); return r ? r[2] : 0; };
  const picHeight = n => { const r = picRef(n); return r ? r[3] : 0; };
  const picLines = n => Math.max(1, Math.trunc((picHeight(n) + 8) / 9));
  function bigWidth(s) {
    let w = 0;
    for (const ch of s) {
      const a = D.big.get(ch.codePointAt(0));
      if (a === undefined) return -1;
      w += a;
    }
    return w;
  }
  const skinRows = n => D.skins.get(n) || [];
  const skinScale = n => n.endsWith('_mini') ? 1 : SKIN_SCALE;
  const skinWidth = n => { const r = skinRows(n); return r.length ? cps(r[0]).filter(c => c !== '').length * skinScale(n) : 0; };
  const skinHeight = n => skinRows(n).length * skinScale(n);
  const model = n => D.models.get(n) || { width: 0, height: 0, frames: [] };
  const floorMod = (a, b) => ((a % b) + b) % b;

  // ----------------------------------------------------------------------------------------------- components
  function space(px) {
    if (px === 0) return { text: '' };
    let s = '';
    const base = px < 0 ? 0xF801 : 0xF821;
    let v = Math.abs(px);
    for (let bit = 7; bit >= 0; bit--) while (v >= (1 << bit)) { s += String.fromCharCode(base + bit); v -= 1 << bit; }
    return { text: s, font: 'bookui:space', bold: false, underlined: false, strikethrough: false };
  }
  function text(s, color, deco = []) {
    const d = new Set(deco);
    return { text: s, color, bold: d.has('bold'), italic: d.has('italic'), underlined: d.has('underlined'),
      strikethrough: d.has('strikethrough'), obfuscated: d.has('obfuscated') };
  }
  const NEWLINE = () => ({ text: '\n' });
  const hoverLines = (...ls) => { const out = []; ls.forEach((l, i) => { if (i) out.push(NEWLINE()); out.push(l); }); return { text: '', children: out }; };
  const showText = c => ({ action: 'show_text', value: c });
  function gradient(s, from, to, deco) {
    const cs = cps(s), out = [];
    const f = Math.fround;
    for (let i = 0; i < cs.length; i++) {
      const t = cs.length === 1 ? 0 : f(i / (cs.length - 1));
      const ch = (sh) => {
        const a = (from >> sh) & 255, b = (to >> sh) & 255;
        return Math.trunc(f(a + f(t * (b - a))));
      };
      out.push(text(cs[i], (ch(16) << 16) | (ch(8) << 8) | ch(0), deco));
    }
    return { text: '', children: out };
  }
  /** Greedy word wrap to maxW px (BookComponents.wrap). */
  const wrap = (s, maxW, bold) => {
    const out = [];
    let cur = '';
    for (const word of s.trim().split(/\s+/)) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && width(next, bold) > maxW) { out.push(cur); cur = word; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  /** Lower case and without accents, to look for what somebody typed. */
  const plainText = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  /** Text cut to room px, with "…" when something is missing. */
  const cut = (s, room, bold) => {
    if (width(s, bold) <= room) return s;
    while (s && width(s + '…', bold) > room) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  };
  const withEvents = (c, click, hover) => {
    const o = { ...c };
    if (click) o.click = click;
    if (hover) o.hover = hover;
    return o;
  };

  // ----------------------------------------------------------------------------------------------- Line
  class Line {
    constructor(ed) { this.ed = ed; this.parts = []; this.issues = []; this.x = 0; }
    width() { return this.x; }
    t(s, color, deco = []) { this.parts.push(text(s, color, deco)); this.x += width(s, deco.includes('bold')); return this; }
    c(comp, plain, bold) { this.parts.push(comp); this.x += width(plain, bold); return this; }
    raw(comp, px) { this.parts.push(comp); this.x += px; return this; }
    g(name, tint = C.WHITE, click = null, hover = null) {
      let comp = glyphComponent(name, tint);
      if (click) comp.click = click;
      if (hover) comp.hover = showText(hover);
      this.parts.push(comp);
      this.x += glyphAdvance(name);
      return this;
    }
    boxRun(base, w, color) {
      if (w <= 0) return this;
      let s = '';
      for (let k = 7; k >= 0; k--) if (w & (1 << k)) s += String.fromCharCode(base + k) + '';
      for (let k = 7; k >= 0; k--) if (w & (1 << k)) s += String.fromCharCode(0xE460 + k);
      this.parts.push({ text: s, font: 'bookui:box', color });
      return this;
    }
    boxGlyph(g, w, color) {
      let s = g + '';
      for (let k = 7; k >= 0; k--) if (w & (1 << k)) s += String.fromCharCode(0xE460 + k);
      this.parts.push({ text: s, font: 'bookui:box', color });
      return this;
    }
    fill(w, c) { return this.boxRun(0xE400, w, c); }
    groove(w, c) { return this.boxRun(0xE470, w, c); }
    vbar(top, h, c) { return h <= 0 ? this : this.boxGlyph(String.fromCharCode(0xE4A0 + top * 10 + h), 3, c); }
    topRule(w, c) { return this.boxRun(0xE500, w, c); }
    rule(w, c) { return this.boxRun(0xE410, w, c); }
    tallCell(w, fill, border) {
      this.boxRun(0xE420, w, fill); this.boxRun(0xE430, w, border); this.boxRun(0xE440, 1, border);
      this.sp(w - 1); this.boxRun(0xE440, 1, border); this.sp(1 - w);
      return this.rule(w, border);
    }
    skin(name, hover) {
      const rows = skinRows(name), w = skinWidth(name), font = 'bookui:skin_' + name, kids = [];
      for (const r of rows) { kids.push({ text: r, font }); kids.push(space(-w)); }
      kids.push(space(w));
      let c = { text: '', color: C.WHITE, bold: false, italic: false, underlined: false, children: kids };
      if (hover) c.hover = showText(hover);
      this.parts.push(c); this.x += w;
      return this;
    }
    model(name, frame, hover) {
      const m = model(name);
      if (!m.frames.length) return this;
      const c = { text: m.frames[floorMod(frame, m.frames.length)], font: 'bookui:model_' + name, color: C.WHITE,
        bold: false, italic: false, underlined: false };
      if (hover) c.hover = showText(hover);
      this.parts.push(c); this.x += m.width;
      return this;
    }
    sides(w, border) { this.boxRun(0xE400, 1, border); this.sp(w - 1); this.boxRun(0xE400, 1, border); return this.sp(1 - w); }
    cell(w, fill, border) {
      if (fill != null) this.fill(w, fill);
      this.boxRun(0xE400, 1, border); this.sp(w - 1); this.boxRun(0xE400, 1, border); this.sp(1 - w);
      return this.rule(w, border);
    }
    pic(name, tint = C.WHITE, hover = null, slot = false, frame = 0) {
      const r = picRef(name, slot);
      if (!r) { this.issues.push(`unknown picture '${name}'`); return this; }
      const glint = r[4] > 1 && !r[5];
      const at = r[5] ? r[5][floorMod(frame, r[5].length)] : glint ? floorMod(frame, r[4]) : 0;
      const c = { text: String.fromCodePoint(r[1] + at), font: r[0],
        color: glint ? C.WHITE : tint, bold: false, italic: false };
      if (hover) c.hover = showText(hover);
      this.parts.push(c); this.x += r[2];
      return this;
    }
    /** An advancement frame with a picture centred in it. Same as BookComponents.Line.frame. */
    frame(f, tick) {
      const size = FRAME_SIZES[f.k], off = (size - FRAME_ICONS[f.k]) / 2, adv = Math.trunc(0.5 + Math.fround(FRAME_RIGHT[f.shape] * Math.fround(size / 26))) + 1;
      const end = this.x + size + 1, r = f.icon ? D.dyn(f.icon, off) : null;
      this.raw({ text: String.fromCharCode(0xE000 + f.shape * 8 + (f.white ? 4 : 0) + f.k), font: 'bookui:frames', color: f.color, bold: false, italic: false }, adv);
      if (r) {
        this.sp(end - size - 1 + off - this.x);
        const glint = r[4] > 1 && !r[5], at = r[5] ? r[5][floorMod(tick, r[5].length)] : glint ? floorMod(tick, r[4]) : 0;
        this.raw({ text: String.fromCodePoint(r[1] + at), font: r[0], color: glint ? C.WHITE : f.tint, bold: false, italic: false }, r[2]);
      }
      return this.sp(end - this.x);
    }
    big(s, color) {
      let w = bigWidth(s);
      if (w < 0) { this.issues.push(`big font has no glyph for some character of '${s}'`); w = 0; }
      this.parts.push({ text: s, font: 'bookui:big', color, bold: false, italic: false });
      this.x += w;
      return this;
    }
    bar(w, pct, fill, track, label) {
      const p = Math.max(0, Math.min(1, pct));
      let fw = Math.round(w * p);
      if (fw === 1) fw = 2;
      if (fw === w - 1) fw = w;
      if (track != null) { this.blocks(w, track); this.sp(-w); }
      this.blocks(fw, fill);
      this.sp(w - fw);
      if (label != null) { this.sp(3); this.t(Math.round(p * 100) + '%', label); }
      return this;
    }
    /** The game's boss bar or experience bar (bookui:bars), cut to w px. Same as BookComponents.gameBar. */
    gameBar(w, pct, sprite, track, fill, notches) {
      w = Math.max(8, Math.min(BAR_MAX, w));
      const p = Math.max(0, Math.min(1, pct)), ch = String.fromCharCode;
      const fw = p >= 1 ? w : p <= 0 ? 0 : Math.max(3, Math.min(w - 2, Math.round(w * p)));
      const cell = [14, 7, 2, 1], first = [0, 13, 39, 130];
      const strip = (n, from, len) => {
        let s = '';
        while (len > 0) {
          let k = 0;
          while (from % cell[k] !== 0 || cell[k] > len) k++;
          s += ch(0xE000 + n * 312 + first[k] + from / cell[k], 0xF400);
          from += cell[k]; len -= cell[k];
        }
        return s;
      };
      const space = px => { let s = ''; for (let i = 0, n = Math.abs(px); i < 8; i++) if (n >> i & 1) s += ch((px < 0 ? 0xF400 : 0xF410) + i); return s; };
      const put = (text, color, adv) => this.raw({ text, font: 'bookui:bars', color, bold: false, italic: false }, adv);
      put(strip(sprite * 2, 0, w - 2) + strip(sprite * 2, BAR_MAX - 2, 2), track, w);
      if (fw > 0) put(space(-w) + (fw === w ? strip(sprite * 2 + 1, 0, w - 2) + strip(sprite * 2 + 1, BAR_MAX - 2, 2) : strip(sprite * 2 + 1, 0, fw)) + space(w - fw), fill, 0);
      if (notches > 1) {
        let s = '', at = w;
        for (let i = 1; i < notches; i++) { const x = Math.round(w * i / notches) - 2; s += space(x - at) + '\uF381'; at = x + 6; }
        put(s + space(w - at), 0xFFFFFF, 0);
      }
      return this;
    }
    blocks(len, color) {
      if (len <= 0) return;
      if (len >= 8) {
        for (let i = 0; i < Math.trunc(len / 8); i++) this.t('█', color).sp(-1);
        const r = len % 8;
        if (r > 0) this.sp(r - 8).t('█', color).sp(-1);
        return;
      }
      if (len >= 4) {
        this.t('▌', color).sp(-1);
        if (len > 4) this.sp(len - 8).t('▌', color).sp(-1);
        return;
      }
      this.sp(-3).t('│', color).sp(-1);
      if (len === 3) this.sp(-4).t('│', color).sp(-1);
    }
    sp(px) { if (px !== 0) { this.parts.push(space(px)); this.x += px; } return this; }
    to(px) {
      if (px < this.x) this.issues.push(`overlap: column ${px} requested but text already reaches ${this.x} px`);
      return this.sp(px - this.x);
    }
    leader(px, color) {
      const gap = px - this.x;
      if (gap < 4) return this;
      this.t('.'.repeat(Math.trunc((gap - 2) / 2)), color);
      return this.to(px);
    }
    isEmpty() { return this.parts.length === 0; }
    mark() { return this.parts.length; }
    append(o) { this.parts.push(...o.parts); this.issues.push(...o.issues); this.x += o.x; return this; }
    shiftTail(mark, px) { if (px !== 0) { this.parts.splice(mark, 0, space(px)); this.x += px; } return this; }
    decorateTail(mark, click, hover) {
      if (!click && !hover) return this;
      for (let i = mark; i < this.parts.length; i++) {
        const c = { ...this.parts[i] };
        if (click && !c.click) c.click = click;
        if (hover && !c.hover) c.hover = hover;
        this.parts[i] = c;
      }
      return this;
    }
    issue(s) { this.issues.push(s); return this; }
    build() { return { text: '', children: this.parts.slice() }; }
  }

  // ----------------------------------------------------------------------------------------------- edition (BookComponents)
  class Edition {
    constructor(dialog) {
      this.dialog = dialog;
      this.pageWidth = dialog ? DIALOG_PAGE_WIDTH : PAGE_WIDTH;
      this.pageLines = dialog ? DIALOG_PAGE_LINES : PAGE_LINES;
      this.warnings = [];
    }
    line() { return new Line(this); }
    tableLines(total, name, md) {
      const out = [], rows = [];
      let align = null;
      for (const r of md) {
        let t = r.trim();
        if (t.startsWith('|')) t = t.substring(1);
        if (t.endsWith('|')) t = t.substring(0, t.length - 1);
        const cells = t.split('|').map(c => c.trim());
        if (cells.length > 0 && /^:?-+:?$/.test(cells[0])) {
          align = cells.map(c => { const l = c.startsWith(':'), rr = c.endsWith(':'); return l && rr ? 'c' : rr ? 'r' : 'l'; });
        } else rows.push(cells);
      }
      if (!rows.length) return out;
      const cols = rows[0].length, w = new Array(cols).fill(0);
      rows.forEach((row, ri) => { for (let i = 0; i < cols && i < row.length; i++) w[i] = Math.max(w[i], this.cellWidth(row[i], ri === 0) + 8); });
      let used = 0;
      for (let i = 0; i < cols - 1; i++) used += w[i];
      if (used + w[cols - 1] > total) this.warnings.push(`${name} table is wider than the page (${used + w[cols - 1]} > ${total} px)`);
      w[cols - 1] = total - used;
      rows.forEach((row, ri) => {
        const head = ri === 0, fill = head ? C.TABLE_HEAD : (ri % 2 === 1 ? C.TABLE_LIGHT : C.TABLE_MID);
        const l = this.line();
        let x0 = 0;
        for (let i = 0; i < cols; i++) {
          l.to(x0).cell(w[i] + (i < cols - 1 ? 1 : 0), fill, C.TABLE_BORDER);
          const txt = i < row.length ? row[i] : '';
          const tw = this.cellWidth(txt, head);
          const a = align && i < align.length ? align[i] : 'l';
          const tx = a === 'c' ? x0 + 1 + Math.trunc((w[i] - tw) / 2) : a === 'r' ? x0 + w[i] - 3 - tw : x0 + 4;
          l.to(tx);
          if (txt === ':si:') l.g('icon_check');
          else if (txt === ':no:') l.g('icon_cross');
          else if (head) l.t(txt, C.WHITE, ['bold']);
          else l.t(txt, C.INK);
          x0 += w[i];
        }
        out.push(l.to(total));
      });
      return out;
    }
    cellWidth(txt, head) {
      if (txt === ':si:') return glyphAdvance('icon_check');
      if (txt === ':no:') return glyphAdvance('icon_cross');
      return width(txt, head);
    }
  }

  // ================================================================================================ workstations
  const STATIONS = new Set(['anvil', 'enchant', 'stonecutter', 'smithing', 'grindstone', 'furnace', 'brewing', 'crafter', 'hopper']);
  const GRID_NAMES = { inv: 'el inventario', craft: 'la mesa de crafteo', anvil: 'el yunque', enchant: 'la mesa de encantamientos', stonecutter: 'el cortapiedras',
    smithing: 'la mesa de herrería', grindstone: 'la piedra de afilar', furnace: 'el horno', brewing: 'el soporte para pociones', crafter: 'el fabricador', hopper: 'la tolva' };
  /**
   * The drawings of the workstation grids, copied from the game's own screens: {w, h, ticks, frames: [[tex, sx, sy, w,
   * h, dx, dy]...]} or null. Same names and numbers as StationParts.java.
   */
  function stationPart(name) {
    const p = name.split(':'), anim = p.length > 1 && p[p.length - 1] === 'a', G = 'gui/container/', S = 'gui/sprites/container/';
    const one = (w, h, ...blits) => ({ w, h, ticks: 1, frames: [blits] });
    const many = (w, h, ticks, n, f) => ({ w, h, ticks, frames: Array.from({ length: anim ? n : 1 }, (_, i) => f(i)) });
    const ceil = (full, pct) => Math.trunc((full * +pct + 99) / 100);
    switch (p[0]) {
      case 'plus': return one(16, 16, [G + 'anvil', 53, 49, 13, 13, 1, 1]);
      case 'error': return one(28, 22, [S + 'anvil/error', 0, 0, 28, 21, 0, 0]);
      case 'anvil': return one(30, 30, [G + 'anvil', 17, 7, 30, 30, 0, 0]);
      case 'smithing': return one(30, 32, [G + 'smithing', 7, 7, 30, 31, 0, 0]);
      case 'frame': return one(54, 54, [G + 'grindstone', 30, 15, 54, 21, 0, 0], [G + 'grindstone', 30, 39, 54, 32, 0, 21]);
      case 'off': return one(18, 18, [S + 'crafter/disabled_slot', 0, 0, 18, 18, 0, 0]);
      case 'redstone': return one(16, 16, [S + `crafter/${p[1] === 'on' ? 'powered' : 'unpowered'}_redstone`, 0, 0, 16, 16, 0, 0]);
      case 'tile': return one(16, 18, p[1] === 'empty' ? [G + 'stonecutter', 60, 20, 16, 18, 0, 0] : [S + 'stonecutter/recipe' + (p[1] === 'on' ? '_selected' : ''), 0, 0, 16, 18, 0, 0]);
      case 'lvl': return one(16, 16, [S + `enchanting_table/level_${p[1]}${p[2] === 'on' ? '' : '_disabled'}`, 0, 0, 16, 16, 0, 0]);
      case 'field': { const w = +p[1]; return one(w, 16, [S + 'anvil/text_field', 0, 0, w - 2, 16, 0, 0], [S + 'anvil/text_field', 108, 0, 2, 16, w - 2, 0]); }
      case 'row': {
        const w = +p[2], t = S + 'enchanting_table/enchantment_slot' + (p[1] === 'on' ? '' : '_disabled');
        return one(w, 18, [t, 0, 0, w - 2, 17, 0, 0], [t, 106, 0, 2, 17, w - 2, 0], [t, 0, 18, w - 2, 1, 0, 17], [t, 106, 18, 2, 1, w - 2, 17]);
      }
      case 'arrow': return many(24, 16, 3, 24, i => {
        const w = anim ? (i + 12) % 24 + 1 : ceil(24, p[1]), l = [[G + 'furnace', 79, 34, 24, 16, 0, 0]];
        if (w > 0) l.push([S + 'furnace/burn_progress', 0, 0, w, 16, 0, 0]);
        return l;
      });
      case 'flame': return many(16, 16, 8, 14, i => {
        const h = anim ? 14 - i : ceil(14, p[1]), l = [[G + 'furnace', 56, 36, 14, 14, 1, 1]];
        if (h > 0) l.push([S + 'furnace/lit_progress', 0, 14 - h, 14, h, 1, 15 - h]);
        return l;
      });
      case 'brew': return many(104, 46, 3, 28, i => {
        const h = anim ? (i + 14) % 28 + 1 : ceil(28, p[3]), up = anim ? [0, 6, 11, 16, 20, 24, 29][i % 7] : h > 0 ? 29 : 0, fuel = ceil(18, p[2]);
        const t = G + 'brewing_stand', l = [];
        if (p[1] === 'pipes') {
          // the bottles are 36 and 45 px below the top here, 34 and 41 in the game: the pipes are 2 + 2 px longer
          l.push([t, 34, 16, 44, 18, 18, 0], [t, 34, 34, 45, 16, 18, 18], [t, 79, 34, 17, 16, 63, 18], [t, 79, 48, 17, 2, 63, 34],
            [t, 73, 50, 29, 7, 57, 36], [t, 79, 56, 17, 1, 63, 43], [t, 79, 56, 17, 1, 63, 44]);
          if (fuel > 0) l.push([S + 'brewing_stand/fuel_length', 0, 0, fuel, 4, 44, 28]);
        } else l.push([t, 62, 16, 14, 27, 46, 0]);
        l.push([t, 97, 16, 10, 28, 81, 0]);
        if (up > 0) { const from = Math.max(2, 29 - up); l.push([S + 'brewing_stand/bubbles', 0, from, 12, 29 - from, 47, from - 2]); }
        if (h > 0) l.push([S + 'brewing_stand/brew_progress', 0, 0, 9, h, 81, 0]);
        return l;
      });
      default: return null;
    }
  }

  // ================================================================================================ BookScript
  const CONTAINERS = new Set(['b', 'i', 'u', 's', 'obf', 'color', 'grad', 'hover', 'link', 'url', 'center', 'right', 'p',
    'cols', 'table', 'pics', 'craft', 'inv', ...STATIONS, 'h1', 'h2', 'h3', 'big', 'box', 'back', 'if', 'tabs', 'search']);
  const BLOCKS = new Set(['p', 'cols', 'table', 'pics', 'craft', 'inv', ...STATIONS, 'h1', 'h2', 'big', 'grad', 'tabs', 'search']);
  const VOIDS = new Set(['img', 'frame', 'sp', 'to', 'br', 'hr', 'clear', 'bar', 'skin', 'model', 'sprite', 'rule', 'toprule', 'fill', 'cell',
    'tallcell', 'sides', 'toggle', 'tooltip', 'row', 'leader', 'else', 'next', 'r']);
  const isWs = c => /\s/.test(c);

  function readValue(s, i, inTag) {
    const n = s.length;
    let v = '';
    if (i < n && s[i] === '"') {
      i++;
      while (i < n && s[i] !== '"') {
        if (s[i] === '\\' && i + 1 < n) { const e = s[++i]; v += e === 'n' ? '\n' : e; i++; continue; }
        v += s[i++];
      }
      return [Math.min(n, i + 1), v];
    }
    while (i < n && !isWs(s[i]) && !(inTag && s[i] === ']')) v += s[i++];
    return [i, v];
  }
  function attrs(s) {
    const out = new Map();
    let i = 0;
    const n = s.length;
    while (i < n) {
      while (i < n && isWs(s[i])) i++;
      const k = i;
      while (i < n && !isWs(s[i]) && s[i] !== '=') i++;
      if (k === i) { i++; continue; }
      const key = s.substring(k, i);
      let val = '';
      if (i < n && s[i] === '=') { i++; [i, val] = readValue(s, i, false); }
      out.set(key, val);
    }
    return out;
  }

  function tokenize(s) {
    const out = [];
    let text = '', line = 0, i = 0;
    const n = s.length;
    const flush = () => { if (text) { out.push({ text, line }); text = ''; } };
    while (i < n) {
      const c = s[i];
      if (c === '\\' && i + 1 < n && s[i + 1] === '[') { text += '['; i += 2; continue; }
      if (c === '\n') { flush(); out.push({ nl: true, line: line++ }); i++; continue; }
      if (c === '[') {
        const t = { attrs: new Map() };
        const end = tag(s, i, t);
        if (end > 0) {
          flush();
          t.line = line;
          for (let k = i; k < end; k++) if (s[k] === '\n') line++;
          out.push(t);
          i = end;
          continue;
        }
      }
      text += c;
      i++;
    }
    flush();
    return ownLines(out);
  }
  function tag(s, i, t) {
    const n = s.length;
    let j = i + 1;
    if (j < n && s[j] === '/') { t.close = true; j++; }
    const k = j;
    while (j < n && /[\p{L}\p{N}]/u.test(s[j])) j++;
    const name = s.substring(k, j).toLowerCase();
    if (!CONTAINERS.has(name) && !VOIDS.has(name)) return -1;
    t.name = name;
    if (t.close) return j < n && s[j] === ']' ? j + 1 : -1;
    if (name === 'if') {
      const e = s.indexOf(']', j);
      if (e < 0) return -1;
      t.value = s.substring(j, e).trim();
      return e + 1;
    }
    if (j < n && s[j] === '=') { let v; [j, v] = readValue(s, j + 1, true); t.value = v; }
    const a = new Map();
    while (j < n && s[j] !== ']') {
      if (isWs(s[j])) { j++; continue; }
      const ks = j;
      while (j < n && !isWs(s[j]) && s[j] !== '=' && s[j] !== ']') j++;
      const key = s.substring(ks, j);
      let val = '';
      if (j < n && s[j] === '=') [j, val] = readValue(s, j + 1, true);
      a.set(key.toLowerCase(), val);
    }
    if (j >= n) return -1;
    t.attrs = a;
    return j + 1;
  }
  const blankTok = t => t.text !== undefined && t.text.trim() === '';
  function ownLines(inp) {
    const drop = new Array(inp.length).fill(false);
    for (let k = 0; k < inp.length; k++) {
      const t = inp[k];
      if (!t.name || !(CONTAINERS.has(t.name) || t.name === 'else' || t.name === 'next')) continue;
      if (t.close && BLOCKS.has(t.name)) continue;
      let a = k - 1;
      if (a >= 0 && blankTok(inp[a])) a--;
      if (!(a < 0 || inp[a].nl)) continue;
      let b = k + 1;
      if (b < inp.length && blankTok(inp[b])) b++;
      if (!(b >= inp.length || inp[b].nl)) continue;
      for (let x = a + 1; x < k; x++) drop[x] = true;
      for (let x = k + 1; x <= Math.min(b, inp.length - 1); x++) drop[x] = true;
    }
    return inp.filter((_, k) => !drop[k]);
  }
  function tree(tokens, issues) {
    const root = { name: '', kids: [] };
    const stack = [root];
    const inElse = new Set();
    for (const t0 of tokens) {
      const top = stack[stack.length - 1];
      const into = inElse.has(top) ? top.elseKids : top.kids;
      if (!t0.name) { into.push(t0); continue; }
      if (t0.close) {
        if (!stack.some(o => o.name === t0.name)) { issues.push(`línea ${t0.line + 1}: [/${t0.name}] sin abrir`); continue; }
        while (stack[stack.length - 1].name !== t0.name) {
          issues.push(`línea ${t0.line + 1}: falta [/${stack[stack.length - 1].name}]`);
          stack.pop();
        }
        stack.pop();
      } else if (t0.name === 'else') {
        if (top.name === 'if') { top.elseKids = []; inElse.add(top); }
        else issues.push(`línea ${t0.line + 1}: [else] fuera de [if]`);
      } else if (CONTAINERS.has(t0.name)) {
        const t = { ...t0, kids: [] };
        into.push(t);
        stack.push(t);
      } else into.push({ ...t0, kids: [] });
    }
    while (stack.length > 1) issues.push(`falta [/${stack.pop().name}]`);
    return root.kids;
  }
  function plain(nodes) {
    let s = '';
    for (const n of nodes) {
      if (n.text !== undefined) s += n.text;
      else if (n.nl) s += '\n';
      else if (n.name && n.name !== 'if') s += plain(n.kids);
    }
    return s;
  }

  const PAGE_RE = /^\s*\[page(\s[^\]]*)?]\s*$/;
  const DIRECTIVE = /^\s*\[(book|var|colors)(\s[^\]]*)?]\s*$/;
  const DEFINE_ONE = /^\s*\[define ([\w-]+)](.*)\[\/define]\s*$/;
  const DEFINE_OPEN = /^\s*\[define ([\w-]+)]\s*$/;
  const USE = /\[use=([\w-]+)((?:\s+[\w-]+=(?:"[^"]*"|[^\s\]]+))*)\s*]/g;

  /** %placeholders% have no value in the editor: where a number is needed, 100. */
  const sample = v => String(v).replace(/%[A-Za-z][A-Za-z0-9.-]*_[^%\s\[\]"|=]+%/g, '100');

  class Script {
    constructor(fileName) {
      this.fileName = fileName; this.title = 'Book'; this.author = ''; this.lang = 'en';
      this.macros = new Map(); this.vars = new Map(); this.colors = new Map(); this.pages = []; this.errors = [];
    }
    static parse(src, fileName) {
      const s = new Script(fileName);
      // English names of two words of the language: own/picture = propia/picture, :yes: = :si:
      src = src.replace(/(?<=[\s="|])own\/(?=[\w{])/g, OWN).replace(/:yes:/g, ':si:');
      const lines = src.replace(/﻿/g, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      let body = null, def = null, defName = null, pageHead = null, pageLine = 0, defLine = 0;
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (def) {
          if (l.trim() === '[/define]') { s.macros.set(defName, def.join('\n')); def = null; }
          else def.push(l);
          continue;
        }
        if (l.trim().startsWith('//')) continue;
        let m;
        if ((m = DEFINE_ONE.exec(l))) { s.macros.set(m[1], m[2]); continue; }
        if ((m = DEFINE_OPEN.exec(l))) { defName = m[1]; def = []; defLine = i + 1; continue; }
        if ((m = DIRECTIVE.exec(l))) {
          const a = attrs(m[2] || '');
          if (m[1] === 'book') { s.title = a.get('title') ?? s.title; s.author = a.get('author') ?? s.author; s.lang = (a.get('lang') ?? s.lang).toLowerCase(); }
          else if (m[1] === 'var') a.forEach((v, k) => s.vars.set(k, !(v.toLowerCase() === 'off' || v.toLowerCase() === 'false')));
          else a.forEach((v, k) => {
            const bad = [];
            const c = s.color(v, null, bad);
            bad.forEach(msg => s.errors.push({ line: i + 1, msg: `${fileName}:${i + 1}: ${msg}` }));
            if (c != null) s.colors.set(k.toLowerCase(), c);
          });
          continue;
        }
        if ((m = PAGE_RE.exec(l))) {
          if (pageHead !== null) s.addPage(pageHead, body, pageLine);
          pageHead = m[1] || '';
          body = '';
          pageLine = i + 2;
          continue;
        }
        if (body === null) {
          if (l.trim()) s.errors.push({ line: i + 1, msg: `${fileName}:${i + 1}: texto fuera de una página (falta [page])` });
          continue;
        }
        body += l + '\n';
      }
      if (def) s.errors.push({ line: defLine, msg: `${fileName}: [define ${defName}] sin [/define]` });
      if (pageHead !== null) s.addPage(pageHead, body, pageLine);
      return s;
    }
    addPage(head, body, line) {
      const a = attrs(head);
      const b = body.replace(/\s+$/, '');
      const idx = this.pages.length;
      const id = a.get('id') ?? '#' + (idx + 1);
      this.pages.push({ index: idx, id, cond: a.get('if'), hidden: a.has('hidden'),
        body: this.expand(b, 0, line), line });
    }
    expand(text, depth, line) {
      if (depth > 10 || !text.includes('[use=')) return text;
      return text.replace(USE, (all, name, args) => {
        let body = this.macros.get(name);
        if (body === undefined) {
          this.errors.push({ line, msg: `${this.fileName}:${line}: macro desconocida '${name}'` });
          body = '';
        }
        for (const [k, v] of attrs(args)) body = body.split('{' + k + '}').join(v);
        return this.expand(body, depth + 1, line);
      });
    }
    color(v, def, issues) {
      if (v == null || v === '') return def;
      const k = v.toLowerCase();
      if (k === 'none') return null;
      if (this.colors.has(k)) return this.colors.get(k);
      if (k in PALETTE) return PALETTE[k];
      if (k in NAMED) return NAMED[k];
      if (/^#[0-9a-f]{6}$/.test(k)) return parseInt(k.substring(1), 16);
      if (/^#[0-9a-f]{3}$/.test(k)) {
        const [r, g, b] = [1, 2, 3].map(i => parseInt(k[i], 16) * 17);
        return (r << 16) | (g << 8) | b;
      }
      issues.push(`color desconocido '${v}'`);
      return def;
    }
    edition(dialog) { return this.pages.filter(p => !p.hidden && this.cond(p.cond, dialog, this.vars)); }
    numbers(dialog) { const m = new Map(); this.edition(dialog).forEach((p, i) => m.set(p.id, i + 1)); return m; }
    page(id, dialog) {
      let any = null;
      for (const p of this.pages) {
        if (p.id !== id) continue;
        if (this.cond(p.cond, dialog, this.vars)) return p;
        any = p;
      }
      return any;
    }
    cond(expr, dialog, v, sprites = D.vanillaIcons) {
      if (expr == null || !expr.trim()) return true;
      for (const term of expr.trim().split(/\s+/)) {
        const neg = term.startsWith('!');
        const t = neg ? term.substring(1) : term;
        const eq = t.indexOf('=');
        let r;
        if (t.toLowerCase() === 'dialog') r = dialog;
        else if (t.toLowerCase() === 'book') r = !dialog;
        else if (t.toLowerCase() === 'sprites') r = sprites;
        else if (eq > 0 && t.substring(0, eq) === 'on') r = v.get(t.substring(eq + 1)) ?? false;
        else if (eq > 0 && t.substring(0, eq) === 'off') r = !(v.get(t.substring(eq + 1)) ?? false);
        else if (/>|</.test(t)) {
          const m = /^(.*?)(>=|<=|>|<)(.*)$/.exec(t), n = x => /^\s*$/.test(x) ? NaN : Number(sample(x).replace(/[,%]/g, ''));
          const x = n(m[1]), y = n(m[3]);
          r = { '>=': x >= y, '<=': x <= y, '>': x > y, '<': x < y }[m[2]];
        } else if (t.includes('!=')) r = t.substring(0, t.indexOf('!=')) !== t.substring(t.indexOf('!=') + 2);
        else if (eq >= 0) r = t.substring(0, eq) === t.substring(eq + 1);
        else r = false;
        if (r === neg) return false;
      }
      return true;
    }

    /** Draws one page: {lines: [component], widths: [px], warnings: [], animated}. */
    render(def, ctx, number) {
      ctx.pageId = def.id;
      ctx.animated = false;
      const name = (number > 0 ? number + '-' : '') + def.id;
      const issues = [];
      const nodes = tree(tokenize(def.body), issues);
      const canvas = new Map();
      const r = new R(this, ctx, canvas, 0, ctx.ed.pageWidth, 0, issues);
      r.walk(nodes);
      r.finish();
      const rows = [...canvas.keys()];
      const last = rows.length ? Math.max(...rows) : -1;
      const lines = [], widths = [], warnings = [];
      for (let row = 0; row <= last; row++) {
        const ps = canvas.get(row);
        if (!ps) { lines.push({ text: '' }); widths.push(0); continue; }
        ps.sort((a, b) => a.x - b.x);
        const l = ctx.ed.line();
        for (const p of ps) if (!p.over) l.to(p.x).append(p.line);
        for (const i of l.issues) warnings.push(`${name} line ${lines.length + 1} ${i}`);
        if (l.width() > ctx.ed.pageWidth) warnings.push(`${name} line ${lines.length + 1} is ${l.width()} px (> ${ctx.ed.pageWidth}, will wrap)`);
        const lw = l.width();
        // overlay (stack counts): drawn after everything else, so it never pushes a slot, picture or word
        for (const p of ps) if (p.over) l.sp(p.x - l.width()).append(p.line);
        lines.push(l.build());
        widths.push(lw);
      }
      if (lines.length > ctx.ed.pageLines) warnings.push(`${name} has ${lines.length} lines (> ${ctx.ed.pageLines}, the rest is not drawn)`);
      for (const s of issues) warnings.push(`${name}: ${s}`);
      for (const s of ctx.ed.warnings.splice(0)) warnings.push(s);
      return { lines, widths, warnings, animated: ctx.animated };
    }

    /** Tooltip text: styles, colours, pictures, line breaks. */
    inline(bb, ctx, issues) {
      const nodes = tree(tokenize(bb), issues);
      const out = [];
      this.inlineWalk(nodes, newStyle(), ctx, new Tip(out), issues);
      return { text: '', children: out };
    }
    inlineWalk(nodes, st, ctx, out, issues) {
      for (const n of nodes) {
        if (n.text !== undefined) { out.text(n.text, st.color, [...st.deco]); continue; }
        if (n.nl) { out.nl(); continue; }
        const s = copyStyle(st);
        switch (n.name) {
          case 'b': s.deco.add('bold'); break;
          case 'i': s.deco.add('italic'); break;
          case 'u': s.deco.add('underlined'); break;
          case 's': s.deco.add('strikethrough'); break;
          case 'obf': s.deco.add('obfuscated'); break;
          case 'r': st = resetStyle(st); continue;
          case 'color': s.color = this.color(n.value, s.color, issues); break;
          case 'br': {
            const k = Math.max(1, n.value == null ? 1 : parseInt(n.value.trim()));
            for (let i = 0; i < k; i++) out.nl();
            continue;
          }
          case 'grad': {
            const c = n.value == null ? [] : n.value.split(',');
            const from = this.color(c[0], C.TITLE, issues), to = this.color(c[1], from, issues);
            const str = plain(n.kids);
            out.piece([gradient(str, from, to, [...s.deco])], width(str, s.deco.has('bold')));
            continue;
          }
          case 'img': {
            const tint = this.color(n.attrs.get('tint') ?? n.attrs.get('color'), C.WHITE, issues);
            let name = variant(n.value || '', n.attrs);
            const size = (n.attrs.get('size') ?? '').trim();
            if (size) { const z = sizedPic(name, size); if (z == null) issues.push(`tamaño ${size} no disponible para '${name}' en un hover`); else name = z; }
            if (NAMES.has(name)) { const g = glyph(name); out.pic([glyphComponent(name, tint)], glyphAdvance(name), 7 - g.ascent + g.height); }
            else if (hasPic(name)) out.pic(ctx.ed.line().pic(name, tint, null, false, ctx.glintFrame).parts, picWidth(name), picHeight(name));
            else issues.push(`imagen desconocida '${name}' en un hover`);
            continue;
          }
          case 'frame': {
            const f = framed(n, issues, v => this.color(v, C.WHITE, issues)), size = FRAME_SIZES[f.k];
            out.pic(ctx.ed.line().frame(f, ctx.glintFrame).parts, size + 1, size);
            continue;
          }
          case 'sp': out.gap(parseInt(n.value.trim())); continue;
          case 'if':
            if (this.cond(n.value, ctx.dialog, ctx.vars)) this.inlineWalk(n.kids, st, ctx, out, issues);
            else if (n.elseKids) this.inlineWalk(n.elseKids, st, ctx, out, issues);
            continue;
          default: break;
        }
        this.inlineWalk(n.kids, s, ctx, out, issues);
      }
    }
  }

  /**
   * Writes a tooltip and keeps track of where the pen is: lines wrap at TIP_W px at the last space, and a picture
   * taller than its line keeps the text of the lines it hangs over beside it (TIP_GAP px away) instead of under it.
   * An icon (up to TIP_ICON px wide) that opens the tooltip gives every line the same left margin.
   * Lines of a tooltip are 10 px apart, with 2 px more under the first one.
   */
  const TIP_W = 160, TIP_GAP = 3, TIP_ICON = 32;
  class Tip {
    constructor(out) { this.out = out; this.line = 0; this.blocks = []; this.buf = ''; this.start(); }
    top(k) { return k === 0 ? 0 : 10 * k + 2; }
    start() {
      let ind = 0, max = TIP_W;
      const t = this.top(this.line);
      for (const b of this.blocks) {
        if (b.bottom <= t) continue;
        if (b.x0 < TIP_W / 2) ind = Math.max(ind, b.x1 + TIP_GAP); else max = Math.min(max, b.x0 - TIP_GAP);
      }
      this.from = ind; this.max = max; this.x = ind; this.beside = false;
      if (ind > 0) this.out.push(space(ind));
    }
    used() { return this.x > this.from; }
    flush(color, deco) { if (this.buf) { this.out.push(text(this.buf, color, deco)); this.buf = ''; } }
    nl() { this.out.push(NEWLINE()); this.line++; this.start(); }
    text(s, color, deco) {
      const bold = deco.includes('bold');
      s.split('\n').forEach((part, i) => {
        if (i) { this.flush(color, deco); this.nl(); }
        let gap = '';
        for (const tok of part.split(/( +)/)) {
          if (!tok) continue;
          if (tok[0] === ' ') { gap += tok; continue; }
          const w = width(tok, bold);
          if (this.beside) { gap = ''; this.away(TIP_GAP); }
          if (!this.used()) gap = '';
          else if (this.x + width(gap, bold) + w > this.max) { this.flush(color, deco); this.nl(); gap = ''; }
          this.buf += gap + tok; this.x += width(gap, bold) + w; gap = '';
        }
        if (gap && this.used() && !this.beside) { this.buf += gap; this.x += width(gap, bold); }
      });
      this.flush(color, deco);
    }
    away(px) { this.out.push(space(px)); this.x += px; this.beside = false; }
    /** [sp=N]: beside a tall picture it is the margin of the lines below too. */
    gap(px) {
      if (!this.beside || px <= 0) { this.piece([space(px)], px); return; }
      px = Math.max(px, TIP_GAP);
      this.blocks[this.blocks.length - 1].x1 = this.x + px - TIP_GAP;
      this.away(px);
    }
    piece(parts, w) {
      if (this.used() && this.x + w > this.max) this.nl();
      if (this.beside) this.away(TIP_GAP);
      this.out.push(...parts); this.x += w;
    }
    /** A picture h px tall from its line's top. */
    pic(parts, w, h) {
      if (this.used() && this.x + w > this.max) this.nl();
      const bottom = this.line === 0 && this.x === 0 && w <= TIP_ICON ? Infinity : this.top(this.line) + h;
      this.beside = h > 9 && this.x < TIP_W / 2;
      if (h > 9) this.blocks.push({ x0: this.x, x1: this.x + w, bottom });
      this.out.push(...parts); this.x += w;
    }
  }

  /** What a [frame] tag says (see BookScript.Framed). */
  const framed = (n, issues, col) => {
    const a = n.attrs, v = (n.value ?? '').trim().toLowerCase(), z = (a.get('size') ?? '').trim().toLowerCase(), c = (a.get('color') ?? '').trim().toLowerCase();
    let shape = [['', 'cuadrado', 'tarea', 'task'], ['redondo', 'meta', 'goal'], ['puntas', 'reto', 'challenge']].findIndex(l => l.includes(v));
    if (shape < 0) { issues.push(`marco desconocido '${v}' (cuadrado, redondo, puntas)`); shape = 0; }
    let k = [['18', 's'], ['', '26', 'm'], ['36', 'l'], ['52', 'xl']].findIndex(l => l.includes(z));
    if (k < 0) { issues.push(`tamaño de marco '${z}' no disponible (18, 26, 36, 52)`); k = 1; }
    const gold = ['', 'dorado', 'oro', 'gold'].includes(c), white = c === 'blanco' || c === 'white';
    let icon = (a.get('icon') ?? '').trim() || null;
    if (icon) {
      const sized = variant(icon, a) + '@' + FRAME_ICONS[k];
      if (D.dyn && D.dyn(sized, (FRAME_SIZES[k] - FRAME_ICONS[k]) / 2)) icon = sized;
      else { issues.push(`imagen desconocida '${icon}' en un marco`); icon = null; }
    }
    return { shape, k, white: !gold, color: gold || white ? C.WHITE : col(a.get('color')), icon, tint: a.has('tint') ? col(a.get('tint')) : C.WHITE };
  };

  const newStyle = () => ({ color: C.INK, deco: new Set(), click: null, hover: null });
  const resetStyle = s => ({ color: C.INK, deco: new Set(), click: s.click, hover: s.hover });
  const copyStyle = s => ({ color: s.color, deco: new Set(s.deco), click: s.click, hover: s.hover });
  const mergedAttrs = (a, k, v) => { const m = new Map(a); m.set(k, v); return m; };

  // ------------------------------------------------------------------------------------------------ the renderer
  class R {
    constructor(script, ctx, canvas, x0, w, row, issues) {
      this.S = script; this.ctx = ctx; this.ed = ctx.ed; this.canvas = canvas; this.x0 = x0; this.w = w; this.row = row;
      this.issues = issues; this.lineH = 1; this.br = 0; this.placed = false; this.base = 0; this.segDepth = 0;
      this.linePieces = []; this.center = false; this.centerDepth = 0; this.rightAlign = false; this.rightDepth = 0;
      this.sideUntil = -1; this.sideIndent = 0; this.sideRight = null; this.cur = this.ed.line(); this.st = newStyle();
      this.zones = [];      // tall pictures with hover/click: invisible areas on the lines they hang over
      this.under = [];      // pieces of this line's pictures for the lines below (stack counts): {k, x, line}
    }
    cput(row, x, l, over = false) {
      if (row < 0 || l.isEmpty()) return;
      if (!this.canvas.has(row)) this.canvas.set(row, []);
      this.canvas.get(row).push({ x, line: l, over });
    }
    abs() { return this.base + this.cur.width(); }
    toAbs(n) {
      if (this.segDepth === 0 && n >= this.abs()) {
        if (!this.cur.isEmpty()) { this.linePieces.push({ x: this.base, line: this.cur }); this.cur = this.ed.line(); }
        this.base = n;
      } else this.cur.to(n - this.base);
    }
    shift() {
      if (this.center) return Math.max(0, Math.trunc((this.w - this.abs()) / 2));
      return this.rightAlign ? Math.max(0, this.w - 1 - this.abs()) : 0;
    }
    /** Right edge for text on this line: the page, or the picture when text runs beside one on its left. */
    edge() { return this.row < this.sideUntil && this.sideRight != null ? this.sideRight : this.w; }
    /**
     * Text goes beside the picture just drawn (starting at `mark`, `pw` px wide), for the lines it covers:
     * side / side=N (gap) puts it on the right of the picture; side=left puts the picture on the right edge and the
     * text on its left. gap=N sets the space (3 px by default).
     */
    side(a, lines, mark, pw) {
      // inside a table cell or an aligned segment there is no page to run beside: the picture just takes its place
      if (this.segDepth > 0) return;
      const v = (a.get('side') ?? '').trim().toLowerCase(), left = v === 'left' || v === 'izquierda';
      const gap = this.px(a.get('gap') ?? (left || v === 'right' ? null : v), 3);
      this.sideUntil = this.row + lines;
      if (left) {
        const at = this.abs() - pw, target = this.w - 1 - pw;
        this.cur.shiftTail(mark, target - at);
        for (const z of this.zones) if (z.x === at) z.x = target;
        this.cur.sp(at - this.abs());
        this.sideIndent = at;
        this.sideRight = target - gap;
      } else {
        this.cur.sp(gap);
        this.sideIndent = this.abs();
        this.sideRight = null;
      }
    }
    lineEmpty() { return this.cur.isEmpty() && this.linePieces.length === 0; }
    endLine() {
      // the line after a grid that already ended its own line: nothing followed it, so no extra blank line
      if (this.blockDone) { this.blockDone = false; if (this.lineEmpty() && !this.placed && this.lineH <= 1 && this.br === 0) return; }
      const empty = this.lineEmpty() && !this.placed && this.lineH <= 1;
      if (!this.cur.isEmpty()) this.linePieces.push({ x: this.base, line: this.cur });
      if (this.linePieces.length) {
        const shift = this.shift();
        for (const pc of this.linePieces) this.cput(this.row, this.x0 + pc.x + shift, pc.line);
      }
      // the game only finds a hover/click on the line the glyph belongs to: the rest of a tall picture gets an
      // invisible space carrying the same events on each line it covers
      for (const z of this.zones) {
        const shift = this.shift();
        for (let k = 1; k < z.lines; k++) {
          this.cput(this.row + k, this.x0 + z.x + shift, this.ed.line().raw(withEvents(space(z.w), z.click, z.hover ? showText(z.hover) : null), z.w));
        }
      }
      this.zones = [];
      for (const u of this.under) this.cput(this.row + u.k, this.x0 + u.x + this.shift(), u.line, true);
      this.under = [];
      this.linePieces = [];
      this.base = 0;
      this.row += (empty && this.br > 0 ? 0 : Math.max(1, this.lineH)) + this.br;
      this.placed = false;
      this.cur = this.ed.line();
      this.lineH = 1;
      this.br = 0;
      this.center = this.centerDepth > 0;
      this.rightAlign = this.rightDepth > 0;
      if (this.row < this.sideUntil) this.base = this.sideIndent;
    }
    finish() { if (!this.lineEmpty() || this.lineH > 1 || this.br > 0) this.endLine(); }
    px(v, def) {
      if (v == null || v === '') return def;
      let t = v.trim();
      if (!/^[+-]?\d+$/.test(t = sample(t))) { this.issues.push(`número inválido '${v}'`); return def; }
      return parseInt(t, 10);
    }
    width(v, def) { const n = this.px(v, def); return n < 0 ? this.w + n : n; }
    put(r, x, l) { this.cput(r, x, l); this.placed = true; }
    plainOf(nodes) {
      let s = '';
      for (const n of nodes) {
        if (n.text !== undefined) s += n.text;
        else if (n.nl) s += '\n';
        else if (n.name === 'if') {
          if (this.S.cond(n.value, this.ctx.dialog, this.ctx.vars)) s += this.plainOf(n.kids);
          else if (n.elseKids) s += this.plainOf(n.elseKids);
        } else if (n.name) s += this.plainOf(n.kids);
      }
      return s;
    }
    col(v, def) { return this.S.color(v, def, this.issues); }
    walk(nodes) { for (const n of nodes) this.node(n); }
    node(n) {
      if (n.text !== undefined) { this.text(n.text); return; }
      if (n.nl) { this.endLine(); return; }
      const before = this.issues.length;
      this.node0(n);
      for (let i = before; i < this.issues.length; i++) {
        if (!/^línea \d/.test(this.issues[i])) this.issues[i] = `línea ${n.line + 1}: ${this.issues[i]}`;
      }
    }
    node0(n) {
      const saved = this.st;
      let a = n.attrs;
      switch (n.name) {
        case 'b': this.styled(n, 'bold'); break;
        case 'i': this.styled(n, 'italic'); break;
        case 'u': this.styled(n, 'underlined'); break;
        case 's': this.styled(n, 'strikethrough'); break;
        case 'obf': this.styled(n, 'obfuscated'); break;
        case 'r': this.st = resetStyle(this.st); return;      // [r] (like &r): plain text until the enclosing tag ends
        case 'h3':
          this.st = copyStyle(this.st); this.st.deco.add('bold'); this.st.color = this.col(a.get('color'), C.INK);
          this.walk(n.kids); break;
        case 'color':
          this.st = copyStyle(this.st); this.st.color = this.col(n.value, this.st.color); this.walk(n.kids); break;
        case 'hover': {
          this.st = copyStyle(this.st);
          if (n.value != null) a = mergedAttrs(a, 'hover', n.value);
          const h = this.hover(a);
          if (h) this.st.hover = h;
          this.walk(n.kids);
          break;
        }
        case 'link': case 'url': {
          this.st = copyStyle(this.st);
          if (n.name === 'url' && n.value != null) a = mergedAttrs(a, 'url', n.value);
          if (a.get('color') !== 'none') this.st.color = this.col(a.get('color'), C.LINK);
          const c = this.click(a);
          if (c) this.st.click = c;
          const h = this.hover(a);
          if (h) this.st.hover = h;
          this.walk(n.kids);
          break;
        }
        case 'grad': this.grad(n); break;
        case 'center': this.centerDepth++; this.center = true; this.walk(n.kids); this.centerDepth--;
          // a grid inside already went to the next line, which is outside [center]
          if (this.blockDone && this.lineEmpty()) this.center = this.centerDepth > 0;
          break;
        case 'right': this.right(n); break;
        case 'box': this.box(n); break;
        case 'back': {
          const from = this.cur.width();
          this.segDepth++; this.walk(n.kids); this.segDepth--;
          this.cur.sp(from - this.cur.width());
          break;
        }
        case 'if':
          if (this.S.cond(n.value, this.ctx.dialog, this.ctx.vars)) this.walk(n.kids);
          else if (n.elseKids) this.walk(n.elseKids);
          break;
        case 'p': this.paragraph(n); break;
        case 'cols': this.cols(n); break;
        case 'table': this.table(n); break;
        case 'pics': this.pics(n); break;
        case 'craft': this.craft(n); break;
        case 'tooltip': this.toast(n); break;
        case 'inv': this.inv(n); break;
        case 'anvil': case 'enchant': case 'stonecutter': case 'smithing': case 'grindstone': case 'furnace': case 'brewing': case 'crafter': case 'hopper': this.station(n); break;
        case 'tabs': this.tabs(n); break;
        case 'search': this.search(n); break;
        case 'h1': {
          const s = this.plainOf(n.kids).trim();
          this.cur.big(s, this.col(a.get('color'), C.TITLE));
          this.center = true;
          this.lineH = Math.max(this.lineH, 2);
          break;
        }
        case 'big':
          this.cur.big(this.plainOf(n.kids), this.col(a.get('color'), this.st.color));
          this.lineH = Math.max(this.lineH, 2);
          break;
        case 'h2': this.h2(n); break;
        case 'next': this.issues.push(`línea ${n.line + 1}: [next] fuera de [cols]`); break;
        default: this.leaf(n, a);
      }
      this.st = saved;
    }
    styled(n, d) { this.st = copyStyle(this.st); this.st.deco.add(d); this.walk(n.kids); }
    comp(s, style) { return withEvents(text(s, style.color, [...style.deco]), style.click, style.hover); }
    text(s) {
      if (!s) return;
      const bold = this.st.deco.has('bold');
      if (this.segDepth > 0) { this.cur.raw(this.comp(s, this.st), width(s, bold)); return; }
      // text never leaves the page: it wraps at the last space that fits (a word longer than the page is cut)
      let rest = s;
      while (rest) {
        const free = this.edge() - this.abs();
        if (width(rest, bold) <= free) { this.cur.raw(this.comp(rest, this.st), width(rest, bold)); return; }
        let cut = -1;
        for (let i = 1; i < rest.length; i++) {
          if (rest[i] !== ' ') continue;
          if (width(rest.substring(0, i), bold) <= free) cut = i; else break;
        }
        if (cut > 0) {
          const head = rest.substring(0, cut);
          this.cur.raw(this.comp(head, this.st), width(head, bold));
          rest = rest.substring(cut).replace(/^ +/, '');
        } else if (!this.lineEmpty()) {
          rest = rest.replace(/^ +/, '');
        } else {
          let k = 1;
          while (k < rest.length && width(rest.substring(0, k + 1), bold) <= free) k++;
          const head = rest.substring(0, k);
          this.cur.raw(this.comp(head, this.st), width(head, bold));
          rest = rest.substring(k);
        }
        if (rest) this.softBreak();
      }
    }
    /** A picture w px wide that does not fit in what is left of the line goes to the next one, like a word. */
    room(w, a) {
      if (this.segDepth > 0 || this.inCell || a.has('float') || this.lineEmpty() || this.abs() + w <= this.edge()) return;
      this.softBreak();
    }
    softBreak() { const keep = this.br; this.br = 0; this.endLine(); this.br = keep; }
    decorate(mark, click, hover) { this.cur.decorateTail(mark, click || this.st.click, hover || this.st.hover); }
    leaf(n, a) {
      if (n.name === 'skin' && skinRows(n.value || '').length) this.room(skinWidth(n.value) - 1, a);
      else if (n.name === 'model' && model(n.value || '').frames.length) this.room(model(n.value).width - 1, a);
      else if (n.name === 'sprite' && D.vanillaIcons) this.room(this.px(a.get('w'), 9) - 1, a);
      const mark = this.cur.mark(), w = this.w, cur = this.cur;
      switch (n.name) {
        case 'sp': cur.sp(this.px(n.value, 0)); break;
        case 'to': this.toAbs(this.width(n.value, 0)); break;
        case 'br': this.br += Math.max(1, this.px(n.value, 1)); break;
        case 'row':
          if (!this.lineEmpty()) this.issues.push(`línea ${n.line + 1}: [row] debe ir al principio de la línea`);
          this.row = this.px(n.value, 0);
          break;
        case 'hr':
          // the divider has a fixed width: beside a picture it would run off the page, so it goes below the picture
          // instead, and is left out when no line is left there
          if (this.row < this.sideUntil) {
            if (!this.lineEmpty()) this.endLine();
            this.row = this.sideUntil; this.base = 0; this.sideUntil = -1;
            if (this.row >= this.ed.pageLines) return;
            this.cur.g('divider');
          } else cur.g('divider');
          this.center = true; break;
        case 'clear':
          // invisible break: what follows goes below the picture that text runs beside (on its own line it takes
          // no line of its own there); with no such picture it is just a line break
          if (this.row < this.sideUntil) {
            if (!this.lineEmpty()) { this.endLine(); this.row = this.sideUntil; }
            else this.row = this.sideUntil - 1;
            this.base = 0; this.sideUntil = -1; this.sideRight = null;
          }
          break;
        case 'leader': cur.leader(this.width(n.value, w - 14) - this.base, this.col(a.get('color'), C.UNDISCOVERED)); break;
        case 'rule': cur.rule(this.width(a.get('w') ?? n.value, w - 2), this.col(a.get('color'), C.TABLE_BORDER)); break;
        case 'toprule': cur.topRule(this.width(a.get('w') ?? n.value, w - 2), this.col(a.get('color'), C.TABLE_BORDER)); break;
        case 'fill': cur.fill(this.width(a.get('w') ?? n.value, w - 2), this.col(a.get('color'), C.TABLE_LIGHT)); break;
        case 'cell': cur.cell(this.width(a.get('w') ?? n.value, w - 2), this.col(a.get('fill'), null), this.col(a.get('border'), C.TABLE_BORDER)); break;
        case 'tallcell': cur.tallCell(this.width(a.get('w') ?? n.value, w - 2), this.col(a.get('fill'), C.TAB_IDLE), this.col(a.get('border'), C.TABLE_BORDER)); break;
        case 'sides': cur.sides(this.width(a.get('w') ?? n.value, w - 2), this.col(a.get('color'), C.TABLE_BORDER)); break;
        case 'bar': this.bar(n, a); break;
        case 'img': this.image(n.value, a); break;
        case 'frame': this.frame(n, a); break;
        case 'skin': {
          const s = n.value || '';
          if (!skinRows(s).length) { this.issues.push(`skin desconocida '${s}'`); return; }
          cur.skin(s, this.hoverComp(a));
          this.decorate(mark, this.click(a), null);
          const lines = Math.trunc((7 - skinScale(s) + skinHeight(s) + 8) / 9);
          if (a.has('side')) this.side(a, lines, mark, skinWidth(s));
          else if (!a.has('float')) this.lineH = Math.max(this.lineH, lines);
          break;
        }
        case 'model': {
          const m = model(n.value || '');
          if (!m.frames.length) { this.issues.push(`modelo desconocido '${n.value}'`); return; }
          const anim = a.has('anim');
          if (anim && m.frames.length > 1) this.ctx.animated = true;
          cur.model(n.value, anim ? this.ctx.modelFrame : this.px(a.get('frame'), 0), this.hoverComp(a));
          this.decorate(mark, this.click(a), null);
          const lines = Math.trunc((4 + m.height + 8) / 9);
          if (a.has('side')) this.side(a, lines, mark, m.width);
          else if (!a.has('float')) this.lineH = Math.max(this.lineH, lines);
          break;
        }
        case 'sprite': {
          if (!D.vanillaIcons) break;              // servers before 1.21.9: nothing is drawn
          const atlas = a.get('atlas') ?? 'minecraft:items', id = n.value == null ? (a.get('id') ?? '') : n.value;
          const h = this.hover(a);
          const c = { sprite: { atlas, id }, text: '' };
          cur.raw(h ? { ...c, hover: h } : c, this.px(a.get('w'), 9));
          break;
        }
        case 'toggle': {
          const v = a.get('var');
          const on = v !== undefined ? (this.ctx.vars.get(v) ?? false)
            : n.value != null && ['on', 'si', 'sí'].includes(n.value.toLowerCase());
          let c = this.click(a);
          if (!c && v !== undefined) c = this.ctx.actions('toggle:' + v, this.ctx.pageId);
          if (!c) c = this.st.click;
          let h = this.hover(a);
          if (!h) h = this.st.hover;
          const s = on ? (this.S.lang.startsWith('es') ? '[SÍ]' : '[YES]') : '[NO]';
          this.toAbs(this.edge() - width(s, true) - 1);
          this.cur.raw(withEvents(text(s, on ? C.OK : C.BAD, ['bold']), c, h), width(s, true));
          break;
        }
        default: this.issues.push(`línea ${n.line + 1}: etiqueta [${n.name}] sin uso aquí`);
      }
    }
    /** [frame=cuadrado|redondo|puntas icon= color= size=]: an advancement frame that behaves like an [img]. */
    frame(n, a) {
      if (this.inCell) { this.issues.push('marco ignorado: dentro de una tabla no caben (cada fila mide una línea)'); return; }
      const f = framed(n, this.issues, v => this.col(v, C.WHITE));
      this.room(FRAME_SIZES[f.k], a);
      const cur = this.cur, mark = cur.mark(), zx = this.abs(), size = FRAME_SIZES[f.k], lines = Math.trunc((size + 8) / 9);
      const hover = this.hoverComp(a), click = this.click(a), floating = a.has('float');
      if (f.icon && isAnimated(f.icon)) this.ctx.animated = true;
      cur.frame(f, this.ctx.glintFrame);
      this.decorate(mark, click, hover ? showText(hover) : null);
      this.picCount(a, cur.width() - size - 1, zx, size - 2, 0, size - 2);
      if (!floating && this.segDepth === 0 && (hover || click)) this.zones.push({ x: zx, w: size + 1, lines, click, hover });
      if (a.has('side')) this.side(a, lines, mark, size + 1);
      else if (!floating) this.lineH = Math.max(this.lineH, lines);
    }
    image(name, a) {
      if (!name) { this.issues.push('[img] sin nombre'); return; }
      name = variant(name, a);
      const size = a.get('size');
      if (size != null && size.trim()) {
        const sized = sizedPic(name, size.trim());
        if (sized == null) {
          this.issues.push(`tamaño ${size.trim()} no disponible para '${name}' (tamaños: 8 16 24 32 48 64; `
            + 'imágenes propias, de 8 a 160; los mobs y modelos tienen tamaño fijo)');
        } else name = sized;
      }
      if (NAMES.has(name)) this.room(glyphAdvance(name) - 1, a); else if (hasPic(name)) this.room(picWidth(name) - 1, a);
      const cur = this.cur, mark = cur.mark();
      const tint = this.col(a.get('tint') ?? a.get('color'), C.WHITE);
      const hover = this.hoverComp(a);
      const floating = a.has('float');
      const zx = this.abs(), click = this.click(a);
      const zone = (w, lines) => { if (!floating && this.segDepth === 0 && lines > 1 && (hover || click)) this.zones.push({ x: zx, w, lines, click, hover }); };
      if (NAMES.has(name)) {
        if (a.has('obf')) {
          let c = { ...glyphComponent(name, tint), obfuscated: true };
          if (hover) c.hover = showText(hover);
          cur.raw(c, glyphAdvance(name));
        } else cur.g(name, tint, null, hover);
        this.decorate(mark, click, null);
        { const g = glyph(name), adv = glyphAdvance(name); this.picCount(a, cur.width() - adv, zx, adv - 1, 7 - g.ascent, g.height); }
        zone(glyphAdvance(name), linesCovered(glyph(name)));
        if (a.has('side')) this.side(a, linesCovered(glyph(name)), mark, glyphAdvance(name));
        else if (!floating) this.lineH = Math.max(this.lineH, linesCovered(glyph(name)));
        return;
      }
      if (hasPic(name)) {
        if (isAnimated(name)) this.ctx.animated = true;
        cur.pic(name, tint, hover, a.has('slot'), this.ctx.glintFrame);
        this.decorate(mark, click, null);
        { const r = picRef(name); this.picCount(a, cur.width() - r[2], zx, r[2] - 1, 0, r[3]); }
        zone(picWidth(name), picLines(name));
        if (a.has('side')) this.side(a, picLines(name), mark, picWidth(name));
        else if (!floating) this.lineH = Math.max(this.lineH, picLines(name));
        return;
      }
      this.issues.push(`imagen desconocida '${name}'`);
    }
    /**
     * Stack count over a picture, like the game: white digits with a dark shadow 1 px right and down. l: the line,
     * last: column (in l) of the picture's last pixel; small = the 3x5 digits whose bottom is row b (7 or 8) of the line,
     * else the game's digits (rows 0-6 of the line). The pen of l is left where it was.
     */
    countOn(l, str, last, small, b = 7, outline = false) {
      const from = l.width(), W = small ? 4 * str.length : width(str, false), pen = last + 2 - W, dark = 0x3F3F3F;
      const comp = (font, color) => ({ text: str, font, color, bold: false, italic: false });
      const same = c => small ? comp(`bookui:count_s${b}`, c) : text(str, c);
      const down = comp(small ? `bookui:count_s${b + 1}` : 'bookui:count_sh', dark);
      l.sp(pen - l.width());
      if (outline) {
        // on the page: a dark outline all round (a shadow alone does not read on the parchment)
        l.sp(-1).raw(same(dark), W).sp(2 - W).raw(same(dark), W).sp(-1 - W);
        l.raw(comp(small ? `bookui:count_s${b - 1}` : 'bookui:count_up', dark), W).sp(-W);
        l.raw(down, W).sp(-W);
      } else l.sp(1).raw(down, W).sp(-W - 1);
      l.raw(same(C.WHITE), W);
      l.sp(from - l.width());
    }
    /** count= of a picture drawn at `at` (cur), iw px wide, from row `top` of its line, h px tall. */
    picCount(a, at, zx, iw, top, h) {
      const str = (a.get('count') ?? '').trim();
      if (!str) return;
      if (this.segDepth > 0) { this.issues.push(`cantidad '${str}' ignorada: dentro de una tabla las imágenes no llevan cantidad`); return; }
      if (!/^\d{1,3}$/.test(str)) { this.issues.push(`cantidad '${str}' no válida (un número de 1 a 999)`); return; }
      const B = top + h - 1, small = h <= 12;
      const kb = small ? Math.floor(B / 9) : Math.max(0, Math.round((B - 6) / 9)), b = B - 9 * kb >= 8 ? 8 : 7;
      const l = this.ed.line();
      this.countOn(l, str, iw - 1, small, b, true);
      this.under.push({ k: kb, x: zx, line: l });
    }
    click(a) {
      if (a.has('page')) {
        const v = a.get('page');
        const num = /^\d+$/.test(v) ? parseInt(v) : this.ctx.numbers.get(v);
        if (num == null) { this.issues.push(`página desconocida '${v}'`); return null; }
        return { action: 'change_page', page: num };
      }
      if (a.has('cmd')) return { action: 'run_command', value: a.get('cmd') };
      if (a.has('url')) return { action: 'open_url', value: a.get('url') };
      if (a.has('copy')) return { action: 'copy_to_clipboard', value: a.get('copy') };
      if (a.has('suggest')) return { action: 'suggest_command', value: a.get('suggest') };
      if (a.has('show')) return this.ctx.actions('show:' + a.get('show'), this.ctx.pageId);
      if (a.has('action')) return this.ctx.actions(a.get('action'), this.ctx.pageId);
      return null;
    }
    hover(a) {
      if (a.has('item')) return { action: 'show_item', id: a.get('item') };
      const c = this.hoverComp(a);
      return c ? showText(c) : null;
    }
    hoverComp(a) {
      let h = a.get('hover');
      if (!h) return null;
      if (h.startsWith('@')) {
        const m = this.S.macros.get(h.substring(1));
        if (m === undefined) { this.issues.push(`macro de hover desconocida '${h}'`); return null; }
        h = this.S.expand(m, 0, 0);
      }
      return this.S.inline(h, this.ctx, this.issues);
    }
    grad(n) {
      const s = this.plainOf(n.kids);
      const c = n.value == null ? [] : n.value.split(',');
      const from = this.col(c[0], C.TITLE), to = this.col(c[1], from);
      const g = withEvents(gradient(s, from, to, [...this.st.deco]), this.st.click, this.st.hover);
      this.cur.c(g, s, this.st.deco.has('bold'));
    }
    right(n) {
      // a whole right-aligned line (the editor's "align right"): aligned when the line ends, like [center]
      if (!n.attrs.has('at') && n.value == null && this.lineEmpty()) {
        this.rightDepth++; this.rightAlign = true; this.walk(n.kids); this.rightDepth--;
        if (this.blockDone && this.lineEmpty()) this.rightAlign = this.rightDepth > 0;
        return;
      }
      const edge = n.attrs.has('at') ? this.width(n.attrs.get('at'), this.w) : this.w - this.px(n.value, 1);
      let mark = this.cur.mark(), from = this.cur.width();
      this.segDepth++;
      for (const k of n.kids) {
        if (k.nl) {
          this.placeRight(mark, from, edge);
          this.endLine();
          mark = this.cur.mark(); from = this.cur.width();
        } else this.node(k);
      }
      this.segDepth--;
      this.placeRight(mark, from, edge);
    }
    /**
     * [bar=65]: progress bar. style= boss (default) | exp | blocks | thin | seg | hearts | stars. Its width (w=, negative
     * = from the right) is measured from where it starts to the right edge, so it fits beside a picture. num shows the
     * percentage in the current text style (bold, colour...) or in num=colour.
     */
    bar(n, a) {
      const pct = n.value == null ? 0 : parseFloat(sample(n.value).replace('%', '').trim()) / 100;
      if (Number.isNaN(pct)) { this.issues.push(`número inválido '${n.value}'`); return; }
      const p = Math.max(0, Math.min(1, pct)), cur = this.cur, num = a.get('num'), lbl = num !== undefined;
      const room = this.edge() - this.abs(), def = lbl ? room - 30 : room - 1;
      const bw = v => { if (v == null || v === '') return def; const k = this.px(v, def); return k < 0 ? room + k : k; };
      const fill = d => this.col(a.get('color'), d);
      const track = d => a.has('track') ? this.col(a.get('track'), null) : d;
      const count = (step, max) => a.has('of') ? Math.max(1, this.px(a.get('of'), max)) : Math.max(1, Math.min(max, Math.trunc((def + 1) / step)));
      const style = (a.get('style') ?? '').trim().toLowerCase() || (a.has('track') ? 'blocks' : 'boss');
      switch (style) {
        case 'boss': case 'exp': {
          const exp = style === 'exp', name = exp ? 'exp' : (a.get('color') ?? 'purple').trim().toLowerCase();
          let k = BAR_SPRITES.indexOf(name), tint = 0xFFFFFF;
          if (exp && (a.has('color') || a.has('track'))) this.issues.push('la barra exp no cambia de color: usa style=boss');
          if (!exp && (k < 0 || name === 'exp')) { k = BAR_SPRITES.indexOf('white'); tint = this.col(name, 0xFFFFFF); }
          if (!exp && a.has('track')) this.issues.push('la barra boss no usa track: el fondo va con su color');
          cur.gameBar(bw(a.get('w')), p, k, tint, tint, exp ? 0 : Math.min(20, this.px(a.get('of'), 0)));
          break;
        }
        case 'thin': {
          const bwid = bw(a.get('w'));
          cur.groove(bwid, track(BAR_TRACK)).groove(Math.round(bwid * p), fill(C.OK)).sp(bwid);
          break;
        }
        case 'seg': {
          const of = Math.max(1, this.px(a.get('of'), 10)), sw = Math.max(2, Math.trunc((bw(a.get('w')) + 1) / of)), on = Math.round(p * of);
          for (let i = 0; i < of; i++) { cur.blocks(sw - 1, i < on ? fill(C.OK) : track(BAR_TRACK)); if (i < of - 1) cur.sp(1); }
          break;
        }
        case 'hearts': case 'stars': {
          const H = 'minecraft:gui/sprites/hud/heart/', heart = style === 'hearts';
          const rc = heart ? picRef(H + 'container') : null, rf = heart ? picRef(H + 'full') : null, rh = heart ? picRef(H + 'half') : null;
          if (rc && rf && rh) {
            // the game's own heart sprites: container, then the full or half heart over it, 8 px apart like the HUD
            const step = rc[2] - 2, of = count(step, 10), halves = Math.round(p * of * 2);
            for (let i = 0; i < of; i++) {
              cur.pic(H + 'container').sp(-rc[2]);
              if (halves >= 2 * i + 2) cur.pic(H + 'full').sp(-rf[2]);
              else if (halves === 2 * i + 1) cur.pic(H + 'half').sp(-rh[2]);
              cur.sp(i < of - 1 ? step : rc[2] - 1);
            }
          } else {
            if (heart) this.issues.push('corazones: faltan las texturas del juego (se dibujan con ♥)');
            const on = heart ? '♥' : '★', off = heart ? '♥' : '☆', step = width(on), of = count(step, 10), k = Math.round(p * of);
            for (let i = 0; i < of; i++) cur.t(i < k ? on : off, i < k ? fill(heart ? C.BAD : STAR) : track(STAR_OFF));
          }
          break;
        }
        default:
          if (style !== 'blocks') this.issues.push(`estilo de barra desconocido '${style}' (boss, exp, blocks, thin, seg, hearts, stars)`);
          cur.bar(bw(a.get('w')), p, fill(C.OK), a.has('track') ? this.col(a.get('track'), null) : null, null);
      }
      if (lbl) {
        const c = num !== '' ? this.col(num, null) : this.st.color === C.INK ? 0x5A4632 : this.st.color;
        cur.sp(3).t(Math.round(p * 100) + '%', c, [...this.st.deco]);
      }
    }
    placeRight(mark, from, edge) {
      const segW = this.cur.width() - from, shift = edge - this.base - segW - from;
      if (shift < 0) this.cur.issue(`overlap: right-aligned text needs ${-shift} px more`);
      this.cur.shiftTail(mark, shift);
    }
    box(n) {
      const bw = this.px(n.value != null ? n.value : n.attrs.get('w'), 0);
      const mark = this.cur.mark(), from = this.cur.width();
      this.segDepth++; this.walk(n.kids); this.segDepth--;
      const segW = this.cur.width() - from;
      const al = n.attrs.get('align') ?? 'left';
      const shift = al === 'center' ? Math.trunc((bw - segW) / 2) : al === 'right' ? bw - segW : 0;
      this.cur.shiftTail(mark, shift);
      this.cur.sp(from + bw - this.cur.width());
    }
    h2(n) {
      const up = cps(this.plainOf(n.kids).trim().toUpperCase());
      let tw = -1;
      for (const ch of up) tw += width(ch, true) + 1;
      this.cur.rule(tw, this.col(n.attrs.get('line'), C.ACCENT));
      const c = this.col(n.attrs.get('color'), C.TITLE);
      up.forEach((ch, i) => { this.cur.t(ch, c, ['bold']); if (i < up.length - 1) this.cur.sp(1); });
      this.center = true;
    }
    words(nodes, out) {
      for (const k of nodes) {
        if (k.text !== undefined || k.nl) {
          const t = k.nl ? ' ' : k.text;
          let word = '';
          for (const c of t) {
            if (isWs(c)) { if (word) out.push([word, this.st]); word = ''; out.push(null); }
            else word += c;
          }
          if (word) out.push([word, this.st]);
          continue;
        }
        const saved = this.st;
        switch (k.name) {
          case 'b': this.st = copyStyle(this.st); this.st.deco.add('bold'); break;
          case 'i': this.st = copyStyle(this.st); this.st.deco.add('italic'); break;
          case 'u': this.st = copyStyle(this.st); this.st.deco.add('underlined'); break;
          case 's': this.st = copyStyle(this.st); this.st.deco.add('strikethrough'); break;
          case 'obf': this.st = copyStyle(this.st); this.st.deco.add('obfuscated'); break;
          case 'r': this.st = resetStyle(this.st); continue;
          case 'color': this.st = copyStyle(this.st); this.st.color = this.col(k.value, this.st.color); break;
          case 'hover': this.st = copyStyle(this.st); this.st.hover = this.hover(k.value != null ? mergedAttrs(k.attrs, 'hover', k.value) : k.attrs); break;
          case 'link': case 'url': {
            this.st = copyStyle(this.st);
            const a = k.name === 'url' && k.value != null ? mergedAttrs(k.attrs, 'url', k.value) : k.attrs;
            if (a.get('color') !== 'none') this.st.color = this.col(a.get('color'), C.LINK);
            const c = this.click(a);
            if (c) this.st.click = c;
            const h = this.hover(a);
            if (h) this.st.hover = h;
            break;
          }
          case 'if':
            if (this.S.cond(k.value, this.ctx.dialog, this.ctx.vars)) this.words(k.kids, out);
            else if (k.elseKids) this.words(k.elseKids, out);
            continue;
          default: this.issues.push(`línea ${k.line + 1}: [${k.name}] no se puede usar dentro de [p]`);
        }
        this.words(k.kids, out);
        this.st = saved;
      }
    }
    paragraph(n) {
      const a = n.attrs;
      const x = a.has('x') ? this.px(a.get('x'), 0) : this.abs();
      const pw = a.has('w') ? this.width(a.get('w'), this.w - x) : this.w - x;
      const al = a.get('align') ?? 'left';
      const ws = [];
      this.words(n.kids, ws);
      const lines = [];
      let line = [], lw = 0;
      // pieces with no space between them ("[b]word[/b].") are one word: they wrap together and get no space
      const groups = [];
      ws.forEach((word, i) => {
        if (!word) return;
        if (i > 0 && ws[i - 1]) groups[groups.length - 1].push(word); else groups.push([word]);
      });
      for (const g of groups) {
        const ww = g.reduce((s, word) => s + width(word[0], word[1].deco.has('bold')), 0);
        const add = line.length ? width(' ', g[0][1].deco.has('bold')) + ww : ww;
        if (line.length && lw + add > pw) { lines.push(line); line = []; lw = ww; }
        else lw += add;
        g.forEach((word, i) => line.push([word[0], word[1], i > 0]));
      }
      if (line.length) lines.push(line);
      lines.forEach((ln, i) => {
        const seg = this.ed.line();
        let runStyle = null, run = '';
        ln.forEach((word, k) => {
          const s = word[1];
          if (runStyle && !sameStyle(runStyle, s)) {
            seg.raw(this.comp(run, runStyle), width(run, runStyle.deco.has('bold')));
            run = '';
          }
          runStyle = s;
          if (k > 0 && !word[2]) run += ' ';
          run += word[0];
        });
        if (runStyle) seg.raw(this.comp(run, runStyle), width(run, runStyle.deco.has('bold')));
        const tw = seg.width();
        const at = al === 'center' ? x + Math.trunc((pw - tw) / 2) : al === 'right' ? x + pw - tw : x;
        if (i === 0) { this.toAbs(at); this.cur.append(seg); }
        else this.put(this.row + i, this.x0 + at, seg);
      });
      this.lineH = Math.max(this.lineH, lines.length);
    }
    links(nodes, out) {
      for (const k of nodes) {
        if (k.name === 'link') out.push(k);
        else if (k.name === 'if') {
          if (this.S.cond(k.value, this.ctx.dialog, this.ctx.vars)) this.links(k.kids, out);
          else if (k.elseKids) this.links(k.elseKids, out);
        }
      }
    }
    cols(n) {
      const parts = [[]];
      for (const k of n.kids) { if (k.name === 'next') parts.push([]); else parts[parts.length - 1].push(k); }
      const count = Math.max(parts.length, this.px(n.value, parts.length));
      const cw = Math.trunc(this.w / count);
      let used = 1;
      parts.forEach((p, i) => {
        const sub = new R(this.S, this.ctx, this.canvas, this.x0 + i * cw, cw, this.row, this.issues);
        sub.st = copyStyle(this.st);
        sub.walk(p);
        sub.finish();
        used = Math.max(used, sub.row - this.row);
      });
      this.placed = true;
      this.lineH = Math.max(this.lineH, used);
    }
    /**
     * [table]: markdown rows "| a | b |"; a row of dashes sets the alignment. Cells hold styled text and pictures
     * like any line (no wrapping); :si: / :no: anywhere in a cell are the check and cross icons.
     */
    table(n) {
      const lines = [[]];
      const flat = ks => { for (const k of ks) {
        if (k.name === 'if') { const b = this.S.cond(k.value, this.ctx.dialog, this.ctx.vars) ? k.kids : k.elseKids; if (b) flat(b); }
        else if (k.nl) lines.push([]); else lines[lines.length - 1].push(k);
      } };
      flat(n.kids);
      const plainOf = c => c.map(k => k.text !== undefined ? k.text : '\u0001').join('').trim();
      let align = null;
      const rows = [];
      for (const l of lines) {
        if (!plainOf(l).startsWith('|')) continue;
        const cells = [[]];
        for (const k of l) {
          if (k.text === undefined) { cells[cells.length - 1].push(k); continue; }
          k.text.split('|').forEach((t, i) => { if (i > 0) cells.push([]); if (t) cells[cells.length - 1].push({ ...k, text: t }); });
        }
        cells.shift();
        if (cells.length > 1 && !plainOf(cells[cells.length - 1])) cells.pop();
        const plain = cells.map(plainOf);
        if (plain.length && /^:?-+:?$/.test(plain[0])) {
          align = plain.map(c => { const lft = c.startsWith(':'), rt = c.endsWith(':'); return lft && rt ? 'c' : rt ? 'r' : 'l'; });
        } else rows.push(cells);
      }
      if (!rows.length) return;
      let total = this.width(n.attrs.get('w'), this.w - 2), tx = this.x0;
      const cols = rows[0].length;
      const drawn = rows.map((r, ri) => r.map(c => this.cellLine(c, ri === 0)));
      const w = new Array(cols).fill(0);
      drawn.forEach(r => { for (let i = 0; i < cols && i < r.length; i++) w[i] = Math.max(w[i], r[i].width() + 8); });
      if (this.row < this.sideUntil) {
        // beside a picture: in the gap when it fits there, else below the picture
        const avail = this.edge() - this.base - 2;
        if (!n.attrs.has('w') && w.reduce((x, y) => x + y, 0) <= avail) { total = avail; tx = this.x0 + this.base; }
        else { if (!this.lineEmpty()) this.endLine(); this.row = this.sideUntil; this.base = 0; this.sideUntil = -1; }
      }
      let used = 0;
      for (let i = 0; i < cols - 1; i++) used += w[i];
      if (used + w[cols - 1] > total) this.ed.warnings.push(`table table is wider than the page (${used + w[cols - 1]} > ${total} px)`);
      w[cols - 1] = total - used;
      drawn.forEach((r, ri) => {
        const fill = ri === 0 ? C.TABLE_HEAD : (ri % 2 === 1 ? C.TABLE_LIGHT : C.TABLE_MID);
        const l = this.ed.line();
        let x = 0;
        for (let i = 0; i < cols; i++) {
          l.to(x).cell(w[i] + (i < cols - 1 ? 1 : 0), fill, C.TABLE_BORDER);
          const cl = i < r.length ? r[i] : null, tw = cl ? cl.width() : 0;
          const al = align && i < align.length ? align[i] : 'l';
          // 3 px of air between the border and the ink on both sides (text width includes 1 px trailing gap)
          l.to(al === 'c' ? x + 1 + Math.trunc((w[i] - tw) / 2) : al === 'r' ? x + w[i] - 3 - tw : x + 4);
          if (cl) l.append(cl);
          x += w[i];
        }
        this.put(this.row + ri, tx, l.to(total));
      });
      this.lineH = Math.max(this.lineH, drawn.length);
    }
    /** One table cell drawn on its own line: header cells white and bold, the others ink. */
    cellLine(nodes, head) {
      const out = [];
      for (const k of nodes) {
        if (k.text === undefined) { out.push(k); continue; }
        k.text.split(/(:si:|:no:)/).forEach(t => {
          if (t === ':si:' || t === ':no:') out.push({ name: 'img', value: t === ':si:' ? 'icon_check' : 'icon_cross', attrs: new Map(), kids: [], line: k.line });
          else if (t) out.push({ ...k, text: t });
        });
      }
      if (out.length && out[0].text !== undefined) out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, '') };
      const z = out.length - 1;
      if (z >= 0 && out[z].text !== undefined) out[z] = { ...out[z], text: out[z].text.replace(/\s+$/, '') };
      const cur = this.cur, st = this.st, lh = this.lineH, zl = this.zones.length;
      this.cur = this.ed.line();
      this.st = head ? { color: C.WHITE, deco: new Set(['bold']), click: null, hover: null } : newStyle();
      this.segDepth++; this.inCell = true;
      this.walk(out.filter(k => k.text === undefined || k.text));
      this.segDepth--; this.inCell = false;
      const l = this.cur;
      this.cur = cur; this.st = st; this.lineH = lh; this.zones.length = zl;
      return l;
    }
    pretty(name) {
      const s = name.slice(name.lastIndexOf('/') + 1).replace(/\*/g, ' (encantado)').replace(/[_-]/g, ' ');
      if (!s) return name;
      return s.charAt(0).toUpperCase() + s.substring(1);
    }
    align(v, x, room, iw) {
      switch (v == null ? 'center' : v) {
        case 'left': return x;
        case 'right': return x + room - iw;
        default: return x + Math.trunc((room - iw) / 2);
      }
    }
    pics(n) {
      const a = n.attrs, w = this.w;
      const gap = this.px(a.get('gap') ?? n.value, 6);
      const names = [];
      for (const s of this.plainOf(n.kids).trim().split(/\s+/)) {
        if (!s) continue;
        if (!hasPic(s)) this.issues.push(`imagen desconocida '${s}'`);
        else names.push(s);
      }
      const spans = [];
      let i = 0;
      while (i < names.length) {
        let j = i, sw = picWidth(names[i]), lines = picLines(names[i]);
        while (j + 1 < names.length && sw + gap + picWidth(names[j + 1]) <= w) {
          j++;
          sw += gap + picWidth(names[j]);
          lines = Math.max(lines, picLines(names[j]));
        }
        spans.push([i, j, sw, lines]);
        i = j + 1;
      }
      const blockW = spans.reduce((m, sp) => Math.max(m, sp[2]), 0);
      const bx = this.align(a.get('block'), 0, w, blockW);
      let r = this.row;
      const hovers = a.get('hover') !== 'none';
      for (const sp of spans) {
        let x = this.align(a.get('rows'), bx, blockW, sp[2]);
        for (let k = sp[0]; k <= sp[1]; k++) {
          const nm = names[k];
          if (isAnimated(nm)) this.ctx.animated = true;
          const h = hovers ? hoverLines(text(this.pretty(nm), C.ACCENT, ['bold']),
            text(nm.endsWith('*') ? 'con brillo de encantamiento' : nm.startsWith(OWN) ? 'imagen del autor' : 'textura del propio juego', C.MUTED)) : null;
          this.put(r, this.x0 + x, this.ed.line().pic(nm, C.WHITE, h, false, this.ctx.glintFrame));
          x += picWidth(nm) + gap;
        }
        r += sp[3];
      }
      this.lineH = Math.max(this.lineH, r - this.row);
    }
    /** Slots of a [craft] / [inv] body: plain names, '-' or '.' = empty, or [img=name* hover=".." count=N]. */
    slotTokens(nodes, out = []) {
      for (const n of nodes) {
        if (n.text !== undefined) { for (const w of n.text.trim().split(/\s+/)) if (w && w !== '/') out.push(w); }
        else if (n.nl) continue;
        else if (n.name === 'img') out.push({ name: n.value || '', attrs: n.attrs });
        else if (n.name === 'if') {
          if (this.S.cond(n.value, this.ctx.dialog, this.ctx.vars)) this.slotTokens(n.kids, out);
          else if (n.elseKids) this.slotTokens(n.elseKids, out);
        } else if (n.name) this.slotTokens(n.kids, out);
      }
      return out;
    }
    slotItems(n) {
      const items = [];
      let result = null, res = false;
      for (const t of this.slotTokens(n.kids)) {
        if (t === '->' || t === '=') { res = !['inv', 'hopper', 'brewing'].includes(n.name); continue; }
        let v = typeof t === 'string' ? (t === '-' || t === '.' ? null : { name: t, attrs: new Map() }) : t;
        if (v && !hasPic(v.name)) { this.issues.push(`imagen desconocida '${v.name}'`); v = null; }
        if (res) result = v; else items.push(v);
      }
      return { items, result };
    }
    /** size=s|m|l -> lines per slot (9, 18 or 27 px). */
    slotLines(n) {
      const z = (n.attrs.get('size') || 'm').toLowerCase();
      if (z === 'l' && n.name !== 'inv') { this.issues.push(GRID_NAMES[n.name] + ' en tamaño L no cabe en la página: se dibuja en M'); return 2; }
      return z === 's' ? 1 : z === 'l' ? 3 : 2;
    }
    /** Left edge of a grid wpx wide, like a picture: [center] / [right] of its line, or the right edge with side=left. */
    alignX(n, wpx, from, room) {
      if (n.attrs.has('x')) return this.px(n.attrs.get('x'), 0);
      const sv = (n.attrs.get('side') ?? '').toLowerCase();
      if (n.attrs.has('side') && (sv === 'left' || sv === 'izquierda')) return from + room - 1 - wpx;
      if (this.center) return from + Math.max(0, Math.trunc((room - wpx) / 2));
      if (this.rightAlign) return from + Math.max(0, room - 1 - wpx);
      return from;
    }
    /**
     * Where a grid goes: beside a picture when it fits in the gap, else below it; smaller sizes are tried when the
     * asked one does not fit in the rest of the page. Returns {x, k, beside} (x from the text start) or null.
     */
    placeSlots(n, k0, dims) {
      // with text beside it, a size that leaves at least 30 px for the text is preferred (else one letter per line)
      const textRoom = n.attrs.has('side') && this.row >= this.sideUntil ? this.px(n.attrs.get('gap'), 3) + 30 : 0;
      for (const room of textRoom ? [textRoom, 0] : [0]) for (let k = k0; k >= 1; k--) {
        const { w: wpx0, h } = dims(k), wpx = wpx0 + room;
        if (this.row < this.sideUntil) {
          const avail = this.edge() - this.base;
          if (wpx0 <= avail && this.row + h <= this.ed.pageLines) return { x: this.alignX(n, wpx0, this.base, avail), k, beside: true };
        }
        const top = this.row < this.sideUntil ? this.sideUntil : this.row;
        if (wpx <= this.w && top + h <= this.ed.pageLines) {
          this.belowSide();
          return { x: this.alignX(n, wpx0, 0, this.w), k };
        }
      }
      this.issues.push(`${GRID_NAMES[n.name]} no cabe en lo que queda de página (ni en tamaño S): pásalo a otra página`);
      return null;
    }
    /** After a grid: it takes its lines, or with side / side=left the text that follows runs beside it. */
    slotsDone(n, at, wpx, h) {
      if (!n.attrs.has('side') || at.beside || this.segDepth > 0) {
        // like a picture without side: what follows on the same line goes below it
        this.lineH = Math.max(this.lineH, h);
        this.endLine();
        this.blockDone = true;
        return;
      }
      const v = (n.attrs.get('side') ?? '').trim().toLowerCase(), left = v === 'left' || v === 'izquierda';
      const gap = this.px(n.attrs.get('gap') ?? (left || v === 'right' || v === '' ? null : v), 3);
      this.sideUntil = this.row + h;
      if (left) { this.sideIndent = 0; this.sideRight = at.x - gap; }
      else { this.sideIndent = at.x + wpx + gap; this.sideRight = null; }
      if (this.cur.isEmpty()) this.base = this.sideIndent;
    }
    /** Below a picture that text runs beside. */
    belowSide() {
      if (this.row >= this.sideUntil) return;
      if (!this.lineEmpty()) this.endLine();
      this.row = this.sideUntil; this.base = 0; this.sideUntil = -1;
    }
    /** [inv cols=5 rows=2 size=m]: grid of inventory slots with the items in order. */
    inv(n) {
      const { items } = this.slotItems(n);
      const k0 = this.slotLines(n);
      const max = Math.max(1, Math.trunc(this.w / (9 * k0)));
      let cols = this.px(n.attrs.get('cols'), Math.min(max, Math.max(1, items.length)));
      cols = Math.max(1, cols);
      const rows = Math.max(1, this.px(n.attrs.get('rows'), Math.ceil(items.length / cols)));
      const at = this.placeSlots(n, k0, k => ({ w: cols * 9 * k, h: rows * k }));
      if (!at) return;
      const s = 9 * at.k;
      const frame = n.attrs.get('frame') !== 'none';
      for (let i = 0; i < rows * cols; i++) this.slot(this.row + Math.trunc(i / cols) * at.k, at.x + (i % cols) * s, items[i] ?? null, at.k, frame);
      this.slotsDone(n, at, cols * s, rows * at.k);
    }
    /**
     * [tooltip=negro|blanco icon=diamond title="…" summary="…" titlecolor= summarycolor=]: the game's advancement
     * (black) or recipe (white) toast. Always TOAST_W x 32 px (4 lines), centred; the icon is always 16 px, on the
     * right or with iconpos=izquierda on the left, as it is in the game: same margins either way. Text that does not fit is cut, with a warning.
     */
    toast(n) {
      const a = n.attrs, v = (n.value ?? '').trim().toLowerCase(), light = v === 'blanco' || v === 'white';
      if (v && !light && v !== 'negro' && v !== 'black') this.issues.push(`tooltip desconocido '${n.value}' (negro, blanco)`);
      for (const k of ['size', 'w', 'h', 'tint', 'anim']) if (a.has(k)) this.issues.push(`el tooltip no admite '${k}': su tamaño y su icono son fijos`);
      if (this.segDepth > 0 || this.w < TOAST_W) { this.issues.push('el tooltip no cabe aquí: ponlo en su propia línea, fuera de tablas y columnas'); return; }
      this.belowSide();
      if (!this.lineEmpty()) this.endLine();
      if (this.row + TOAST_LINES > this.ed.pageLines) { this.issues.push('el tooltip no cabe en lo que queda de página (ocupa 4 líneas): pásalo a otra página'); return; }
      const x = this.x0 + Math.trunc((this.w - TOAST_W) / 2), base = light ? 0xE710 : 0xE700;
      let s = '';
      for (const i of [0, 1, 2, 3, 4, 5, 9]) s += String.fromCharCode(base + i) + '\uE70F';
      this.put(this.row, x, this.ed.line().raw({ text: s, font: 'bookui:toast', color: C.WHITE, bold: false, italic: false }, TOAST_W));
      const pos = (a.get('iconpos') ?? '').trim().toLowerCase(), left = pos === 'izquierda' || pos === 'left';
      if (pos && !left && pos !== 'derecha' && pos !== 'right') this.issues.push(`iconpos desconocido '${pos}' (izquierda, derecha)`);
      let icon = (a.get('icon') ?? '').trim();
      if (/[*~!]$/.test(icon)) { this.issues.push('el icono del tooltip va tal cual: sin brillo ni animación'); icon = icon.slice(0, -1); }
      let pic = icon ? sizedPic(icon.startsWith('propia/') ? icon + '!' : icon, '16') : null;   // a GIF: its first frame
      if (icon && !pic) this.issues.push(`imagen desconocida '${icon}'`);
      else if (pic && picWidth(pic) > 17) { this.issues.push(`'${icon}' es más ancha que el icono del tooltip (16 px)`); pic = null; }
      const mid = pic ? Math.trunc((17 - picWidth(pic)) / 2) : 0, tx = pic && left ? TOAST_PAD + 20 : TOAST_PAD;
      const top = this.ed.line(), bottom = this.ed.line();
      if (pic && left) top.to(TOAST_PAD + mid).pic(pic);
      top.to(tx).t(this.toastText(a.get('title'), 'title'), this.col(a.get('titlecolor'), light ? 0x500050 : 0xFFFF55));
      bottom.to(tx).t(this.toastText(a.get('summary'), 'summary'), this.col(a.get('summarycolor'), light ? 0x000000 : C.WHITE));
      if (pic && !left) top.to(TOAST_W - TOAST_PAD - 16 + mid).pic(pic);
      this.put(this.row + 1, x, top);
      this.put(this.row + 2, x, bottom);
      this.lineH = Math.max(this.lineH, TOAST_LINES);
      this.endLine();
      this.blockDone = true;
    }
    toastText(v, key) {
      const s = (v ?? '').trim().replace(/\s+/g, ' ');
      if (width(s, false) <= TOAST_TEXT) return s;
      this.issues.push(`el ${key === 'title' ? 'título' : 'resumen'} del tooltip no cabe (${width(s, false)} px, máximo ${TOAST_TEXT}): se corta`);
      const cs = cps(s);
      while (cs.length && width(cs.join('') + '…', false) > TOAST_TEXT) cs.pop();
      return cs.join('').trimEnd() + '…';
    }
    craft(n) {
      const { items, result } = this.slotItems(n);
      // S: a text arrow and 2 px gaps, so it fits beside a picture
      const aw = k => k === 1 ? width('→', false) : picWidth('craft_arrow'), g1 = k => k === 1 ? 2 : 6, g2 = k => k === 1 ? 2 : 5;
      const dims = k => ({ w: 3 * 9 * k + g1(k) + aw(k) + g2(k) + 9 * k, h: 3 * k });
      const at = this.placeSlots(n, this.slotLines(n), dims);
      if (!at) return;
      const k = at.k, s = 9 * k;
      const x = at.x;
      const frame = n.attrs.get('frame') !== 'none';
      for (let i = 0; i < 9; i++) this.slot(this.row + Math.trunc(i / 3) * k, x + (i % 3) * s, items[i] ?? null, k, frame);
      const ax = x + 3 * s + g1(k);
      const arrow = k === 1 ? this.ed.line().t('→', 0x8B8B8B) : this.ed.line().pic('craft_arrow', 0xB4B4B4, null);
      this.put(this.row + Math.trunc((3 * k - 1) / 2), this.x0 + ax, arrow);
      this.slot(this.row + k, ax + aw(k) + g2(k), result, k, frame);
      this.slotsDone(n, at, dims(k).w, 3 * k);
    }
    /** A drawing of the game's screen, `hang` px below the top of line r (half = size S). */
    part(r, x, hang, name, half, lead = 0) {
      const f = D.station(name, half, hang);
      if (!f) { if (f === null) this.issues.push(`faltan las texturas del juego para dibujar '${name}'`); return; }
      if (f[4] > 1) this.ctx.animated = true;
      const at = f[5] ? f[5][floorMod(this.ctx.glintFrame, f[5].length)] : 0;
      this.put(r, this.x0 + x, this.ed.line().sp(lead).raw({ text: String.fromCodePoint(f[1] + at), font: f[0], color: C.WHITE, bold: false, italic: false }, f[2]).sp(-f[2] - lead));       // a layer: takes no room
    }
    /** A slot of a workstation: a layer that takes no room (its place is fixed, and drawings go over or under it). */
    cell(r, x, item, k, frame) { this.slot(r, x, item, k, frame, 0); }
    /** Text of a workstation, cut (with a warning) to max px. */
    fit(v, max, what) {
      const s = (v ?? '').trim().replace(/\s+/g, ' ');
      if (width(s, false) <= max) return s;
      this.issues.push(`${what} no cabe (${width(s, false)} px, máximo ${max}): se corta`);
      const cs = cps(s);
      while (cs.length && width(cs.join('') + '…', false) > max) cs.pop();
      return cs.join('').trimEnd() + '…';
    }
    /** An empty slot shows what goes in it, like the game (container/slot/*). */
    ghost(r, x, k, name) {
      const pic = `gui/sprites/container/slot/${name}@${k === 1 ? 8 : 16}`;
      if (hasPic(pic)) this.put(r + k - 1, this.x0 + x, this.ed.line().sp(1).pic(pic, C.WHITE, null, true, 0).sp(-1 - picRef(pic, true)[2]));
    }
    /** 0-100 of an attribute as a part name; `anim` plays it. */
    pct(n, key) { return n.attrs.has('anim') ? 'a' : String(Math.max(0, Math.min(100, this.px((n.attrs.get(key) ?? '').replace('%', ''), 0)))); }
    /** The game's workstations. Same as BookScript.station: every number here is also there. */
    station(n) {
      const a = n.attrs, { items: it, result } = this.slotItems(n), item = i => it[i] ?? null, has = (l, i) => l != null && l.trim().split(/[,\s]+/).includes(String(i));
      const kind = n.name, title = (a.get('title') ?? '').trim(), at0 = k => (a.get(k) ?? '').trim();
      const icon = a.get('icon') !== 'none', frame = a.get('frame') !== 'none', fail = a.has('fail');
      const beside = kind === 'smithing' && icon, note = kind === 'anvil' ? at0('cost') : kind === 'grindstone' ? at0('xp') : '';
      const cols = Math.max(1, Math.min(4, this.px(a.get('cols'), 4))), rows = Math.max(1, Math.min(4, this.px(a.get('rows'), 3)));
      const bar = Math.min(108, this.w - 22), top = k => !title || beside && k === 2 ? 0 : 1;
      const dims = k => {
        const m = k === 2, d = {
          anvil: [m ? 106 : 72, (m ? 6 : 4) + (note ? 1 : 0)], enchant: [m ? 21 + bar : 81, m ? 7 : 3],
          stonecutter: [m ? 44 + 16 * cols : 22 + 8 * cols, rows * k], smithing: [m ? 104 : 52, m ? icon ? 6 : 2 : 1],
          grindstone: [m ? 108 : 34, (m ? 7 : 3) + (m || !note ? 0 : 1)], furnace: [m ? 76 : 36, 3 * k], brewing: [m ? 103 : 52, m ? 7 : 3],
          crafter: [m ? 100 : 48, 3 * k], hopper: [45 * k, k],
        }[kind];
        return { w: d[0], h: d[1] + top(k) };
      };
      const at = this.placeSlots(n, this.slotLines(n), dims);
      if (!at) return;
      const k = at.k, s = 9 * k, x = at.x, r = this.row + top(k), { w: W, h: H } = dims(k), m = k === 2, half = !m;
      if (title) {
        const tc = this.col(a.get('titlecolor'), C.INK);
        if (beside && m) {
          const ls = wrap(title, W - 35, false);
          ls.slice(0, 2).forEach((l, i) => this.put(this.row + 1 + i, this.x0 + x + 35, this.ed.line().t(this.fit(i === 1 ? ls.slice(1).join(' ') : l, W - 35, 'el título'), tc)));
        } else this.put(this.row, this.x0 + x, this.ed.line().t(this.fit(title, W, 'el título'), tc));
      }
      const arrow = a.has('progress') || a.has('anim') ? this.pct(n, 'progress') : '0';
      switch (kind) {
        case 'anvil': {
          const fx = icon ? m ? 34 : 18 : 0, fw = W - fx, line = r + (m ? 4 : 3), sx = x + (m ? 0 : 9), txt = at0('text');
          if (icon) this.part(r, x, m ? 0 : 5, 'anvil', half);
          this.part(r, x + fx, 5, 'field:' + fw, false);
          if (txt) this.put(r + 1, this.x0 + x + fx + 4, this.ed.line().t(this.fit(txt, fw - 8, 'el texto del yunque'), this.col(a.get('textcolor'), C.WHITE)));
          this.cell(line, sx, item(0), k, frame);
          this.part(line, sx + (m ? 20 : 10), m ? 1 : 0, 'plus', half);
          this.cell(line, sx + (m ? 38 : 19), item(1), k, frame);
          if (fail) this.part(line - 1, sx + (m ? 58 : 29), m ? 7 : 8, 'error', half);
          else this.part(line, sx + (m ? 60 : 30), m ? 1 : 0, 'arrow:0', half);
          this.cell(line, sx + (m ? 88 : 44), result, k, frame);
          if (note) {
            const c = this.fit(/^\d+$/.test(note) ? (this.S.lang.startsWith('es') ? 'Coste: ' : 'Cost: ') + note : note, W, 'el coste');
            this.put(line + k, this.x0 + x + W - width(c, false), this.ed.line().t(c, this.col(a.get('costcolor'), fail ? C.BAD : C.OK)));
          }
          break;
        }
        case 'enchant': {
          const bx = x + (m ? 21 : 11), bw = m ? bar : 70;
          this.cell(r + (m ? 1 : 0), x, item(0), k, frame);
          this.cell(r + (m ? 3 : 1), x, item(1), k, frame);
          if (!item(1) && frame) this.ghost(r + (m ? 3 : 1), x, k, 'lapis_lazuli');
          for (let i = 1; i <= 3; i++) {
            const name = at0('l' + i), cost = at0('c' + i), on = !!name && !has(a.get('off'), i), line = r + (i - 1) * k, tx = bx + (m ? 19 : 10);
            const tc = on ? this.col(a.get('textcolor'), 0x2F2A1E) : 0x9A8C6C;
            if (m) this.part(line, bx, 4, `row:${on ? 'on' : 'off'}:${bw}`, false);
            else this.put(line, this.x0 + bx, this.ed.line().fill(bw, on ? 0xA09172 : 0x4F4738).rule(bw, on ? 0x5B5038 : 0x2A2619));
            if (!name) continue;
            this.part(line, bx + 1, m ? 5 : 0, `lvl:${i}:${on ? 'on' : 'off'}`, half);
            const cw = cost ? width(cost, false) : 0, tip = a.has('h' + i) ? this.hoverComp(new Map([['hover', a.get('h' + i)]])) : null;
            const label = this.fit(name, bx + bw - 3 - tx - (cw > 0 ? cw + 2 : 0), 'el encantamiento ' + i);
            this.put(line + k - 1, this.x0 + tx, this.ed.line().raw(withEvents(text(label, tc), null, tip ? showText(tip) : null), width(label, false)));
            if (cw > 0) this.put(line + k - 1, this.x0 + bx + bw - 2 - cw, this.ed.line().t(cost, on ? 0x80FF20 : 0x407F10));
          }
          break;
        }
        case 'stonecutter': {
          const mid = r + Math.trunc((rows * k - k) / 2), gx = x + (m ? 22 : 11), sel = this.px(a.get('sel'), 0), t = 8 * k;
          this.cell(mid, x, item(0), k, frame);
          if (it.length - 1 > cols * rows) this.issues.push(`el cortapiedras muestra ${cols * rows} recetas y hay ${it.length - 1}: sube cols o rows`);
          for (let i = 0; i < cols * rows; i++) {
            const o = item(i + 1), tx = gx + (i % cols) * t, line = r + Math.trunc(i / cols) * k;
            // the button first and from the same column as its item, so the item is drawn over it
            this.part(line, tx - 1, 0, 'tile:' + (!o ? 'empty' : i + 1 === sel ? 'on' : 'off'), half, 1);
            if (o) this.cell(line, tx - 1, o, k, false);
          }
          this.cell(mid, gx + cols * t + (m ? 4 : 2), result, k, frame);
          break;
        }
        case 'smithing': {
          const line = r + (m && icon ? 4 : 0);
          if (m && icon) this.part(r, x, 2, 'smithing', false);
          ['smithing_template_netherite_upgrade', 'chestplate', 'ingot'].forEach((g, i) => {
            this.cell(line, x + i * s, item(i), k, frame);
            if (!item(i) && frame) this.ghost(line, x + i * s, k, g);
          });
          if (fail) this.part(line > 0 ? line - 1 : line, x + (m ? 56 : 28), line === 0 ? 0 : m ? 7 : 8, 'error', half);
          else this.part(line, x + (m ? 58 : 29), m ? 1 : 0, 'arrow:0', half);
          this.cell(line, x + (m ? 86 : 43), result, k, frame);
          break;
        }
        case 'grindstone': {
          const sx = x + (m ? 18 : 0), mid = r + (m ? 2 : 1);
          if (m && icon) this.part(r, x, 6, 'frame', false);
          this.cell(r + (m ? 1 : 0), sx, item(0), k, frame);
          this.cell(r + (m ? 3 : 2), sx, item(1), k, frame);
          if (fail) this.part(mid - 1, x + (m ? 58 : 10), m ? 7 : 8, 'error', half);
          else this.part(mid, x + (m ? 60 : 11), m ? 1 : 0, 'arrow:0', half);
          this.cell(mid, x + (m ? 90 : 25), result, k, frame);
          if (note) {
            const c = this.fit(/^\d+$/.test(note) ? `+${note} exp` : note, m ? 50 : W + 8, 'la experiencia');
            this.put(m ? mid + 2 : r + 3, this.x0 + x + (m ? W - width(c, false) : 0), this.ed.line().t(c, this.col(a.get('costcolor'), C.OK)));
          }
          break;
        }
        case 'furnace':
          this.cell(r, x, item(0), k, frame);
          this.part(r + k, x + (m ? 1 : 0), m ? 1 : 0, 'flame:' + this.pct(n, 'fuel'), half);
          this.cell(r + 2 * k, x, item(1), k, frame);
          this.part(r + k, x + (m ? 26 : 12), m ? 1 : 0, 'arrow:' + arrow, half);
          this.cell(r + k, x + (m ? 58 : 27), result, k, frame);
          break;
        case 'brewing': {
          const f = Math.max(0, Math.min(100, this.px((a.get('fuel') ?? '').replace('%', ''), a.has('anim') ? 100 : 0)));
          this.part(r, x, 0, `brew:${m ? 'pipes' : 'bare'}:${f}:${this.pct(n, 'progress')}`, half);
          const sx = m ? [0, 62, 39, 62, 85] : [0, 31, 20, 31, 42], sy = m ? [0, 0, 4, 5, 4] : [0, 0, 2, 2, 2];
          for (let i = 0; i < 5; i++) {
            this.cell(r + sy[i], x + sx[i], item(i), k, frame);
            if (!item(i) && frame && i !== 1) this.ghost(r + sy[i], x + sx[i], k, i === 0 ? 'brewing_fuel' : 'potion');
          }
          break;
        }
        case 'crafter':
          for (let i = 0; i < 9; i++) {
            const cx = x + (i % 3) * s, line = r + Math.trunc(i / 3) * k;
            if (has(a.get('off'), i + 1)) this.part(line, cx, 0, 'off', half);
            else this.cell(line, cx, item(i), k, frame);
          }
          this.part(r + k, x + (m ? 60 : 29), m ? 1 : 0, 'redstone:' + (a.has('on') ? 'on' : 'off'), half);
          this.cell(r + k, x + (m ? 82 : 39), result, k, frame);
          break;
        default:
          for (let i = 0; i < 5; i++) this.cell(r, x + i * s, item(i), k, frame);
      }
      this.slotsDone(n, at, W, H);
    }
    /** One slot k lines tall (S 9 px, M 18 px, L 27 px), drawn from line r; the item sits on its last line. */
    slot(r, x, item, k = 2, frame = true, room = 9 * k) {
      const bg = 0x8B8B8B, dark = 0x373737, light = 0xFFFFFF, s = 9 * k;
      for (let i = 0; i < k; i++) {
        const l = this.ed.line();
        if (frame) {
          l.fill(s, bg);
          if (i === 0) l.topRule(s - 1, dark);
          l.fill(1, dark);
          if (k > 1) l.sp(s - 1).fill(1, light).sp(1 - s);
          if (i === k - 1 && k > 1) l.sp(1).rule(s - 1, light).sp(-1);
        }
        if (i === k - 1) {
          if (item != null) {
            // always at the slot's own size (8 / 16 / 24 px): a picture's native size would not fill the slot
            const name = variant(item.name, item.attrs) + '@' + (k === 1 ? 8 : k === 2 ? 16 : 24);
            if (isAnimated(name)) this.ctx.animated = true;
            const tip = this.hoverComp(item.attrs) || hoverLines(text(this.pretty(item.name), C.ACCENT, ['bold']));
            const from = l.width();
            l.sp(k === 3 ? 2 : 1).pic(name, C.WHITE, tip, true, this.ctx.glintFrame);
            l.sp(from - l.width());
          }
          // S: the light inner edge goes over the 8 px item (it fills the slot)
          if (frame && k === 1) l.sp(s - 1).fill(1, light).sp(2 - s).rule(s - 1, light).sp(-1);
          const count = item != null ? (item.attrs.get('count') ?? '').trim() : '';
          if (/^\d{1,3}$/.test(count)) {
            const c = this.ed.line();
            this.countOn(c, count, k === 1 ? 7 : k === 2 ? 16 : 25, k === 1, 7, !frame);
            this.cput(r + i, this.x0 + x, c, true);
          }
        }
        l.sp(room - l.width());
        this.put(r + i, this.x0 + x, l);
      }
    }
    /** [search]: a list to look things up in. Same as BookScript.R.search. */
    search(n) {
      const ctx = this.ctx, line = () => this.ed.line();
      if (ctx.searching) { this.issues.push(`línea ${n.line + 1}: solo un [search] por página`); return; }
      if (!this.lineEmpty()) this.endLine();
      ctx.searching = true;
      const es = this.S.lang.startsWith('es'), items = [], A = (k, v) => n.attrs.get(k) ?? v, state = ctx.search || { query: '', scroll: 0 };
      this.links(n.kids, items);
      const query = ctx.dialog ? state.query.trim() : '', words = plainText(query).split(/\s+/);
      let icons = false;
      const found = items.filter(k => {
        this.click(k.attrs);
        const icon = k.attrs.get('icon');
        if (icon != null) { icons = true; if (!hasPic(icon + '@8')) this.issues.push(`imagen desconocida '${icon}'`); }
        const hay = plainText(this.plainOf(k.kids) + ' ' + (k.attrs.get('tags') ?? ''));
        return words.every(w => hay.includes(w));
      });
      const rows = Math.max(4, Math.min((ctx.dialog ? DIALOG_PAGE_LINES : PAGE_LINES) - 1, this.px(A('rows'), 8))), top = this.row, head = ctx.dialog ? 1 : 0;
      const max = Math.max(0, found.length - rows), from = Math.max(0, Math.min(max, state.scroll));
      ctx.searchEnd = max;
      const all = this.w - 2, listW = max > 0 ? all - 8 : all;
      if (ctx.dialog) {
        const q = line().cell(all, C.TABLE_LIGHT, C.TABLE_BORDER).sp(4);
        const count = found.length === items.length ? String(items.length) : found.length + '/' + items.length;
        const right = all - 3 - width(count, false) - (query ? 9 : 0);
        if (!query) q.t(cut(A('hint', es ? 'Buscar' : 'Search'), right - 8, false), C.MUTED, ['italic']);
        else q.t(cut(query, right - 8, true), C.TITLE, ['bold']);
        q.to(right).t(count, C.MUTED);
        if (query) { q.to(all - 8); q.raw(withEvents(text('x', C.BAD, ['bold']), ctx.actions('search:clear', ctx.pageId), showText({ text: es ? 'Borrar' : 'Clear', color: 0xAAAAAA })), width('x', true)); }
        this.put(top, this.x0, q);
      }
      if (top > 0) this.put(top - 1, this.x0, line().rule(all, C.TABLE_BORDER));
      for (let i = 0; i < rows; i++) {
        const l = line().cell(listW, i % 2 === 0 ? C.TABLE_MID : C.TABLE_LIGHT, C.TABLE_BORDER).sp(4), k = found[from + i];
        if (k) {
          const icon = k.attrs.get('icon'), note = k.attrs.get('note') ?? '';
          if (icon != null && hasPic(icon + '@8')) l.sp(-1).pic(icon + '@8');
          if (icons) l.to(14);
          const c = this.click(k.attrs), end = listW - 3 - (note ? width(note, false) : 0);
          l.t(cut(this.plainOf(k.kids).trim(), end - l.width() - (note ? 4 : 0), false), c ? 0x1F4E8C : C.INK);
          if (note) l.to(end).t(note, C.TITLE);
          l.to(listW).decorateTail(0, c, this.hover(k.attrs));
        } else if (i === 0) l.t(cut(A('empty', es ? 'Nada encontrado' : 'Nothing found'), listW - 8, false), C.MUTED, ['italic']);
        this.put(top + head + i, this.x0, l);
        if (max > 0) this.put(top + head + i, this.x0 + all - 6, this.scrollbar(i, rows, from, max, found.length));
      }
      this.lineH = Math.max(this.lineH, head + rows);
      this.endLine();
      this.blockDone = true;
    }
    scrollbar(i, rows, from, max, size) {
      const es = this.S.lang.startsWith('es'), l = this.ed.line(), go = to => this.ctx.actions('search:to:' + to, this.ctx.pageId), tip = s => showText({ text: s, color: 0xAAAAAA });
      if (i === 0 || i === rows - 1) {
        const to = Math.max(0, Math.min(max, from + (i === 0 ? 1 - rows : rows - 1))), on = to !== from;
        l.t(i === 0 ? '\u25B2' : '\u25BC', on ? C.TABLE_HEAD : C.TABLE_MID);
        return on ? l.decorateTail(0, go(to), tip(i === 0 ? es ? 'Subir' : 'Up' : es ? 'Bajar' : 'Down')) : l;
      }
      const track = (rows - 2) * 9 - 1, h = Math.max(8, Math.round(track * rows / size)), y = Math.round((track - h) * from / max), r = (i - 1) * 9;
      l.fill(5, C.TABLE_BORDER).sp(1).fill(3, C.TABLE_LIGHT);
      const a = Math.max(y, r), b = Math.min(y + h, r + 9);
      if (b > a) l.vbar(a - r, b - a, 0xC9A24A);
      l.sp(-1);
      if (i === 1) l.topRule(5, C.TABLE_BORDER);
      if (i === rows - 2) l.rule(5, C.TABLE_BORDER);
      l.sp(6);
      const to = rows <= 3 ? 0 : Math.round((i - 1) * max / (rows - 3));
      return l.decorateTail(0, go(to), tip(`${to + 1}-${Math.min(size, to + rows)} / ${size}`));
    }
    tabs(n) {
      const items = [];
      this.links(n.kids, items);
      if (!items.length) return;
      const count = items.length, bw = this.w - 2, gap = this.px(n.attrs.get('gap'), 2);
      const active = this.px(n.attrs.get('active'), -1);
      const buttons = n.attrs.get('style') === 'buttons';
      const labels = items.map(it => this.plainOf(it.kids).trim());
      const sum = labels.reduce((s, l) => s + width(l, false), 0);
      const pad = Math.max(1, Math.min(4, Math.trunc((bw - sum - (count - 1) * gap - count) / (2 * count))));
      const cur = this.cur;
      if (!buttons) cur.rule(bw, C.TABLE_BORDER);
      const start = cur.width();
      let xx = 0;
      for (let i = 0; i < count; i++) {
        const cw = width(labels[i], false) + 2 * pad + 1;
        const on = i === active && !buttons;
        cur.sp(start + xx - cur.width()).tallCell(cw, on ? C.TABLE_HEAD : buttons ? C.TABLE_LIGHT : C.TAB_IDLE, C.TABLE_BORDER);
        cur.sp(pad + 1);
        const h = this.hover(items[i].attrs), c = this.click(items[i].attrs);
        cur.raw(withEvents(text(labels[i], on ? C.WHITE : 0x1F4E8C), c, h), width(labels[i], false));
        xx += cw + gap;
      }
      cur.to(start + bw);
    }
  }
  const sameStyle = (a, b) => a.color === b.color && [...a.deco].sort().join() === [...b.deco].sort().join()
    && JSON.stringify(a.click) === JSON.stringify(b.click) && JSON.stringify(a.hover) === JSON.stringify(b.hover);

  /** Render context: edition, player variables, animation frames, click targets. */
  function context(dialog, vars, numbers, modelFrame, glintFrame) {
    return {
      ed: new Edition(dialog), dialog, vars, numbers, modelFrame, glintFrame, pageId: null, animated: false, search: null, searching: false, searchEnd: 0,
      actions: (spec, pageId) => ({ action: 'callback', spec, pageId }),
    };
  }

  return {
    C, NAMES, TOOLTIP, D, PALETTE, SIZES, OWN, OWN_MIN, OWN_MAX, validSize, variant, picRef, NAMED, loadData, Script, context, width, charWidth, glyph, hasPic, sizedPic, skinRows, model,
    STATIONS, GRID_NAMES, stationPart, PAGE_WIDTH, PAGE_LINES, DIALOG_PAGE_WIDTH, DIALOG_PAGE_LINES, TOAST_TEXT,
  };
})();
