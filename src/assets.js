// =====================================================================================================================
// Game files (embedded by build.py): a tiny ZIP reader/writer (DecompressionStream), IndexedDB storage, Minecraft fonts and the text renderer.
// =====================================================================================================================
const Zip = {
  /** Central directory of a ZIP in an ArrayBuffer: Map(name -> entry). */
  open(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('no es un ZIP/JAR');
    let count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true);
    if (off === 0xFFFFFFFF || count === 0xFFFF) {             // zip64
      const loc = eocd - 20;
      if (dv.getUint32(loc, true) === 0x07064b50) {
        const z = Number(dv.getBigUint64(loc + 8, true));
        count = Number(dv.getBigUint64(z + 32, true));
        off = Number(dv.getBigUint64(z + 48, true));
      }
    }
    const dec = new TextDecoder();
    const map = new Map();
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      let csize = dv.getUint32(off + 20, true), size = dv.getUint32(off + 24, true);
      const nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
      let local = dv.getUint32(off + 42, true);
      const name = dec.decode(u8.subarray(off + 46, off + 46 + nl));
      if (csize === 0xFFFFFFFF || size === 0xFFFFFFFF || local === 0xFFFFFFFF) {
        let p = off + 46 + nl;
        const end = p + xl;
        while (p < end) {
          const id = dv.getUint16(p, true), len = dv.getUint16(p + 2, true);
          if (id === 1) {
            let q = p + 4;
            if (size === 0xFFFFFFFF) { size = Number(dv.getBigUint64(q, true)); q += 8; }
            if (csize === 0xFFFFFFFF) { csize = Number(dv.getBigUint64(q, true)); q += 8; }
            if (local === 0xFFFFFFFF) { local = Number(dv.getBigUint64(q, true)); }
          }
          p += 4 + len;
        }
      }
      if (!name.endsWith('/')) map.set(name, { method, csize, size, local });
      off += 46 + nl + xl + cl;
    }
    return {
      buf, entries: map,
      has: n => map.has(n),
      names: () => [...map.keys()],
      async bytes(name) {
        const e = map.get(name);
        if (!e) return null;
        const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
        const raw = u8.subarray(start, start + e.csize);
        if (e.method === 0) return raw;
        if (e.method !== 8) throw new Error('compresión no soportada en ' + name);
        const ds = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(ds).arrayBuffer());
      },
      async text(name) { const b = await this.bytes(name); return b ? new TextDecoder().decode(b) : null; },
    };
  },
  /** A ZIP with the files stored as they are: [[name, Uint8Array]...] -> Blob. */
  write(files) {
    if (!this.table) this.table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
    const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = this.table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
    const enc = new TextEncoder(), out = [], dir = [];
    let off = 0;
    for (const [name, b] of files) {
      const n = enc.encode(name), c = crc(b);
      // signature, version, flags (utf-8), method 0, time, date (2020-01-01), crc, sizes, name length, extra length
      const common = [0x0014, 0x0800, 0, 0, 0x5021], h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); common.forEach((v, i) => h.setUint16(4 + i * 2, v, true));
      h.setUint32(14, c, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true); h.setUint16(26, n.length, true);
      d.setUint32(0, 0x02014b50, true); d.setUint16(4, 0x0014, true); common.forEach((v, i) => d.setUint16(6 + i * 2, v, true));
      d.setUint32(16, c, true); d.setUint32(20, b.length, true); d.setUint32(24, b.length, true); d.setUint16(28, n.length, true);
      d.setUint32(42, off, true);
      out.push(h, n, b); dir.push(d, n);
      off += 30 + n.length + b.length;
    }
    const size = dir.reduce((a, x) => a + (x.byteLength ?? x.length), 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...out, ...dir, e], { type: 'application/octet-stream' });
  },
};

const Store = {
  db: null,
  async open() {
    if (this.db) return this.db;
    if (this.broken) throw new Error('almacenamiento no disponible');
    this.db = await new Promise((res, rej) => {
      // another tab can hold the database forever: the editor starts without it
      setTimeout(() => { this.broken = !this.db; rej(new Error('almacenamiento ocupado')); }, 3000);
      const r = indexedDB.open('booklab-editor', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.db = null; }; this.db = r.result; res(r.result); };
      r.onerror = () => rej(r.error);
    });
    return this.db;
  },
  async get(k) {
    try {
      const db = await this.open();
      return await new Promise((res, rej) => {
        const r = db.transaction('files').objectStore('files').get(k);
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    } catch (e) { return undefined; }
  },
  async put(k, v) {
    try {
      const db = await this.open();
      await new Promise((res, rej) => {
        const t = db.transaction('files', 'readwrite');
        t.objectStore('files').put(v, k);
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
      return true;
    } catch (e) { return false; }
  },
  async keys() {
    try {
      const db = await this.open();
      return await new Promise((res, rej) => {
        const r = db.transaction('files').objectStore('files').getAllKeys();
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    } catch (e) { return []; }
  },
  async del(k) {
    try { (await this.open()).transaction('files', 'readwrite').objectStore('files').delete(k); } catch (e) { /* ignore */ }
  },
};

// ------------------------------------------------------------------------------------------------- fonts
const Fonts = {
  plugin: null, pack: null, client: null, themes: [],
  textures: new Map(),           // 'ns:path' -> {img: ImageBitmap, data: Uint8ClampedArray, w, h} | null
  fonts: new Map(),              // 'ns:name' -> {glyphs: Map(cp -> glyph), spaces: Map(cp -> adv)}
  tintCache: new Map(),
  extra: new Map(),              // path in the pack -> bytes: the author's pictures
  meta: new Map(),               // 'ns:path.png' -> parsed .mcmeta
  ready: false,

  async file(ns, path) {
    const p = `assets/${ns}/${path}`;
    if (this.extra.has(p)) return this.extra.get(p);
    if (this.theme && this.theme.has(p)) return this.theme.bytes(p);
    if (this.pack && this.pack.has(p)) return this.pack.bytes(p);
    if (ns === 'minecraft' && this.client && this.client.has(p)) return this.client.bytes(p);
    return null;
  },
  async json(ns, path) {
    const b = await this.file(ns, path);
    if (!b) return null;
    try { return JSON.parse(new TextDecoder().decode(b)); } catch (e) { return null; }
  },
  async texture(id) {
    if (this.textures.has(id)) return this.textures.get(id);
    const [ns, p] = id.includes(':') ? id.split(':') : ['minecraft', id];
    const b = await this.file(ns, 'textures/' + p);
    let t = null;
    if (b) {
      try {
        const img = await createImageBitmap(new Blob([b], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const cv = new OffscreenCanvas(img.width, img.height);
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        t = { img, data: g.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height };
      } catch (e) { t = null; }
    }
    this.textures.set(id, t);
    return t;
  },

  /** Loads a font (and the fonts it references) into this.fonts. */
  async loadFont(id, seen = new Set()) {
    if (this.fonts.has(id) || seen.has(id)) return this.fonts.get(id);
    seen.add(id);
    const [ns, name] = id.split(':');
    const def = await this.json(ns, `font/${name}.json`);
    const font = { glyphs: new Map(), spaces: new Map(), files: new Set() };
    if (!def) { this.fonts.set(id, font); return font; }
    for (const p of def.providers || []) {
      if (p.filter && p.filter.uniform === true) continue;
      if (p.type === 'reference') {
        if (/unifont/.test(p.id)) continue;
        const ref = await this.loadFont(p.id.includes(':') ? p.id : 'minecraft:' + p.id, seen);
        if (ref) {
          for (const [k, v] of ref.spaces) if (!font.spaces.has(k) && !font.glyphs.has(k)) font.spaces.set(k, v);
          for (const [k, v] of ref.glyphs) if (!font.spaces.has(k) && !font.glyphs.has(k)) font.glyphs.set(k, v);
        }
      } else if (p.type === 'space') {
        for (const [k, v] of Object.entries(p.advances)) {
          const cp = k.codePointAt(0);
          if (!font.spaces.has(cp) && !font.glyphs.has(cp)) font.spaces.set(cp, v);
        }
      } else if (p.type === 'bitmap') {
        const file = p.file.includes(':') ? p.file : 'minecraft:' + p.file, tex = await this.texture(file);
        font.files.add(file);
        const rows = p.chars.map(r => Array.from(r));
        const height = p.height ?? 8, ascent = p.ascent;
        if (!tex) continue;
        const cw = Math.trunc(tex.w / rows[0].length), ch = Math.trunc(tex.h / rows.length);
        const scale = height / ch;
        rows.forEach((row, ry) => row.forEach((c, rx) => {
          const cp = c.codePointAt(0);
          if (cp === 0 || cp === 32 || font.glyphs.has(cp) || font.spaces.has(cp)) return;
          let actual = 0;
          for (let x = cw - 1; x >= 0 && !actual; x--) {
            for (let y = 0; y < ch; y++) {
              if (tex.data[((ry * ch + y) * tex.w + rx * cw + x) * 4 + 3] !== 0) { actual = x + 1; break; }
            }
          }
          font.glyphs.set(cp, { tex, file, sx: rx * cw, sy: ry * ch, cw, ch, scale, height, ascent,
            advance: Math.trunc(0.5 + Math.fround(actual * scale)) + 1, empty: actual === 0 });
        }));
      }
    }
    this.fonts.set(id, font);
    return font;
  },

  font(id) { return this.fonts.get(id || 'minecraft:default') || this.fonts.get('minecraft:default'); },

  tinted(g, color) {
    if (g.raw && color === 0xFFFFFF) return g.tex.img;     // generated glint frames: already final
    const key = g.tex.img, k2 = `${g.sx},${g.sy},${g.cw},${g.ch},${color}`;
    let m = this.tintCache.get(key);
    if (!m) { m = new Map(); this.tintCache.set(key, m); }
    let cv = m.get(k2);
    if (cv) return cv;
    cv = new OffscreenCanvas(g.cw, g.ch);
    const c = cv.getContext('2d');
    c.drawImage(g.tex.img, g.sx, g.sy, g.cw, g.ch, 0, 0, g.cw, g.ch);
    if (color !== 0xFFFFFF) {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#' + color.toString(16).padStart(6, '0');
      c.fillRect(0, 0, g.cw, g.ch);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(g.tex.img, g.sx, g.sy, g.cw, g.ch, 0, 0, g.cw, g.ch);
    }
    m.set(k2, cv);
    return cv;
  },
};

/**
 * Draws a component like the client: pen from (x, y), line height 9, bold +1 px (drawn twice), italic shear,
 * underline/strikethrough, colours multiply the textures. Returns the hit areas [{x, y, w, h, click, hover}].
 * opts: {g: 2d context (GUI px), defaultColor, shadow, obfFrame, hits: bool}
 */
function drawComponent(comp, x0, y0, opts) {
  const g = opts.g, hits = [];
  const pen = { x: x0, y: y0 };
  const sprites = opts.sprites;
  const walk = (c, inh) => {
    if (typeof c === 'string') c = { text: c };
    const s = { ...inh };
    for (const k of ['color', 'font', 'bold', 'italic', 'underlined', 'strikethrough', 'obfuscated', 'click', 'hover']) {
      if (c[k] !== undefined && c[k] !== null) s[k] = c[k];
    }
    if (c.sprite) {
      if (sprites) sprites(c.sprite, pen.x, pen.y);
      if (opts.hits && (s.click || s.hover)) hits.push({ x: pen.x, y: pen.y, w: 9, h: 9, click: s.click, hover: s.hover });
      pen.x += 9;
    }
    const txt = c.text || '';
    const font = Fonts.font(s.font);
    for (const ch of txt) {
      if (ch === '\n') { pen.x = x0; pen.y += opts.lineH || 9; continue; }
      let cp = ch.codePointAt(0);
      const bold = s.bold ? 1 : 0;
      let adv;
      if (font.spaces.has(cp)) {
        adv = font.spaces.get(cp) + bold;
        if (s.underlined || s.strikethrough) drawEffects(g, pen.x, pen.y, adv, s);
      } else {
        let gl = font.glyphs.get(cp);
        if (s.obfuscated && gl) gl = obfuscate(font, gl, opts.obfFrame || 0, cp);
        const color = s.color ?? opts.defaultColor ?? 0;
        if (gl) {
          adv = gl.advance + bold;
          if (!gl.empty) {
            if (opts.shadow) drawGlyph(g, gl, pen.x + 1, pen.y + 1, shadowOf(color), s.italic, bold);
            drawGlyph(g, gl, pen.x, pen.y, color, s.italic, bold);
          }
        } else {
          adv = BL.charWidth(cp) + bold;
          g.fillStyle = '#' + (color & 0xFFFFFF).toString(16).padStart(6, '0') + '55';
          g.fillRect(pen.x, pen.y, Math.max(1, adv - 2), 8);
        }
        if (s.underlined || s.strikethrough) drawEffects(g, pen.x, pen.y, adv, s, color);
      }
      if (opts.hits && (s.click || s.hover) && adv !== 0) {
        hits.push({ x: Math.min(pen.x, pen.x + adv), y: pen.y, w: Math.abs(adv), h: 9, click: s.click, hover: s.hover });
      }
      pen.x += adv;
    }
    for (const k of c.children || c.extra || []) walk(k, s);
  };
  walk(comp, { color: opts.defaultColor ?? 0 });
  return { hits, x: pen.x, y: pen.y };
}

function shadowOf(c) {
  return ((((c >> 16) & 255) >> 2) << 16) | ((((c >> 8) & 255) >> 2) << 8) | ((c & 255) >> 2);
}

function drawGlyph(g, gl, x, y, color, italic, bold) {
  const img = Fonts.tinted(gl, color & 0xFFFFFF);
  const w = gl.cw * gl.scale, h = gl.height;
  const top = y + 7 - gl.ascent;
  const draw = dx => {
    if (italic) {
      g.save();
      g.transform(1, 0, -0.25, 1, 0.25 * y + 1, 0);
      g.drawImage(img, x + dx, top, w, h);
      g.restore();
    } else g.drawImage(img, x + dx, top, w, h);
  };
  draw(0);
  if (bold) draw(1);
}

function drawEffects(g, x, y, adv, s, color = 0) {
  g.fillStyle = '#' + (color & 0xFFFFFF).toString(16).padStart(6, '0');
  if (s.underlined) g.fillRect(x - 1, y + 8, adv + 1, 1);
  if (s.strikethrough) g.fillRect(x - 1, y + 3.5, adv + 1, 1);
}

const obfCache = new Map();
function obfuscate(font, gl, frame, cp) {
  let list = obfCache.get(font);
  if (!list) {
    list = new Map();
    for (const [k, v] of font.glyphs) {
      if (v.empty || k > 0x7E) continue;
      if (!list.has(v.advance)) list.set(v.advance, []);
      list.get(v.advance).push(v);
    }
    obfCache.set(font, list);
  }
  const same = list.get(gl.advance);
  if (!same || !same.length) return gl;
  return same[(cp * 31 + frame * 17 + Math.floor(Math.random() * 997)) % same.length];
}

// ------------------------------------------------------------------------------------------------- inventory pictures
/**
 * Blocks as the inventory shows them: the item's own model (items/*.json, models/*.json), its GUI turn and the light of
 * the game's inventory, drawn at 96 px. The plugin's copy is InventoryIcons.java: same rules, same numbers.
 */
const Inv = {
  N: 96, ID: 'minecraft:inventory/', items: {}, models: {}, boxes: new Map(), cache: new Map(), seqs: new Map(),
  DYES: { white: 0xF9FFFE, orange: 0xF9801D, magenta: 0xC74EBD, light_blue: 0x3AB3DA, yellow: 0xFED83D, lime: 0x80C71F, pink: 0xF38BAA, gray: 0x474F52, light_gray: 0x9D9D97,
    cyan: 0x169C9C, purple: 0x8932B8, blue: 0x3C44AA, brown: 0x835432, green: 0x5E7C16, red: 0xB02E26, black: 0x1D1D21 },
  HEADS: { skeleton: ['head', 'skeleton/skeleton'], wither_skeleton: ['head', 'skeleton/wither_skeleton'], creeper: ['head', 'creeper/creeper'], zombie: ['head_humanoid', 'zombie/zombie'],
    player: ['head_humanoid', 'player/wide/steve'], piglin: ['head_piglin', 'piglin/piglin'], dragon: ['head_dragon', 'enderdragon/dragon'] },
  DIRS: { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] },

  load(json, boxes) {
    const o = json ? JSON.parse(json) : {};
    this.items = o.items || {}; this.models = o.models || {}; this.boxes.clear(); this.cache.clear(); this.seqs.clear();
    for (const l of (boxes || '').split('\n')) {
      if (!l.trim() || l.startsWith('#')) continue;
      const t = l.trim().split(/\s+/);
      if (!this.boxes.has(t[0])) this.boxes.set(t[0], []);
      this.boxes.get(t[0]).push({ n: t.slice(1, 19).map(Number), face: t[19] || null });
    }
  },

  // ---- 3 x 4 matrices, by rows
  mul(a, b) {
    const r = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0));
    return r;
  },
  at: (m, p) => [0, 4, 8].map(i => m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2] + m[i + 3]),
  dir: (m, p) => [0, 4, 8].map(i => m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2]),
  move: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  scale: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  rot(axis, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    return axis === 'x' ? [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0] : axis === 'y' ? [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0] : [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
  },
  all(...m) { return m.reduce((a, b) => this.mul(a, b)); },
  quat([x, y, z, w]) {
    return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0, 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0,
      2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0];
  },
  transformation(o) {
    return this.all(this.move(...(o.translation || [0, 0, 0])), this.quat(o.left_rotation || [0, 0, 0, 1]), this.scale(...(o.scale || [1, 1, 1])), this.quat(o.right_rotation || [0, 0, 0, 1]));
  },

  // ---- what the inventory shows of an item: [{type: model | special, m: matrix, ...}]
  short: s => String(s || '').replace(/^minecraft:/, ''),
  layers(d, m, moved, out) {
    if (!d) return out;
    if (d.transformation) { m = this.mul(m, this.transformation(d.transformation)); moved = true; }
    const next = x => this.layers(x, m, moved, out), type = this.short(d.type);
    if (type === 'model' || type === 'special') out.push({ d, m, moved, type });
    else if (type === 'composite') d.models.forEach(next);
    else if (type === 'condition') next(d.on_false);
    else if (type === 'range_dispatch') next(d.fallback || (d.entries[0] || {}).model);
    else if (type === 'select') {
      const c = this.short(d.property) === 'display_context' && d.cases.find(x => [].concat(x.when).includes('gui'));
      next(c ? c.model : d.fallback);
    }
    return out;
  },
  /** A model with what it inherits: {textures, elements, gui, light, flat}. */
  model(id) {
    const r = { textures: {}, elements: null, gui: null, light: null, flat: false };
    for (let k = this.short(id), n = 0; k && n < 32; n++) {
      if (k === 'builtin/generated') { r.flat = !r.elements; break; }
      const j = this.models[k];
      if (!j) break;
      r.textures = { ...j.textures, ...r.textures };
      r.elements = r.elements || j.elements || null;
      r.gui = r.gui || (j.display && j.display.gui) || null;
      r.light = r.light || j.gui_light || null;
      k = this.short(j.parent);
    }
    return r;
  },
  /** The 3D parts of an item, or null when the inventory shows a plain picture. */
  parts(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    let out = null;
    const it = Object.hasOwn(this.items, name) ? this.items[name] : null;
    if (it) {
      const ls = this.layers(it.model, this.move(0, 0, 0), false, []).map(l => ({ ...l, model: this.model(l.type === 'model' ? l.d.model : l.d.base) }));
      if (ls.length && ls.every(l => l.type === 'special' ? this.special(l.d.model) : l.model.elements || this.dyed(l))) out = ls;
    }
    this.cache.set(name, out);
    return out;
  },
  /** A plain picture the game colours: tall grass, ferns, vines... */
  dyed(l) { return l.model.flat && (l.d.tints || []).some(t => /^(grass|constant)$/.test(this.short(t.type))); },
  sheets(l) { return [0, 1, 2, 3, 4].map(i => this.tex(l.model.textures, '#layer' + i)).filter(Boolean); },
  has(name) { return !name.includes('/') && !!this.parts(name); },
  /** The texture of an item whose picture is another file ("glass_pane" -> block/glass), or null. */
  flat(name) {
    const it = Object.hasOwn(this.items, name) ? this.items[name] : null, l = it && this.layers(it.model, this.move(0, 0, 0), false, []);
    if (!l || l.length !== 1 || l[0].type !== 'model' || l[0].d.tints) return null;
    const m = this.model(l[0].d.model);
    return m.flat && m.textures.layer0 && !m.textures.layer1 ? this.tex(m.textures, '#layer0') : null;
  },
  tex(map, ref) {
    for (let n = 0; n < 16 && ref; n++) {
      if (typeof ref === 'object') ref = ref.sprite;
      else if (ref[0] === '#') ref = map[ref.slice(1)];
      else return ref.includes(':') ? ref : 'minecraft:' + ref;
    }
    return null;
  },
  /** Boxes and textures of a block drawn as an entity: [[boxes, texture, colour]...], or null. */
  special(d) {
    const kind = this.short(d.type), t = 'minecraft:entity/', name = this.short(d.texture);
    switch (kind) {
      case 'chest': return [['chest', t + 'chest/' + name, -1]];
      case 'shulker_box': return [['shulker_box', t + 'shulker/' + name, -1]];
      case 'conduit': return [['conduit', t + 'conduit/base', -1]];
      case 'player_head': case 'head': { const h = this.HEADS[kind === 'head' ? d.kind : 'player']; return h ? [[h[0], t + h[1], -1]] : null; }
      case 'decorated_pot': return [['pot_base', t + 'decorated_pot/decorated_pot_base', -1], ['pot_side', t + 'decorated_pot/decorated_pot_side', -1]];
      case 'banner': return [['banner', t + 'banner/banner_base', -1], ['banner_flag', t + 'banner/banner_base', -1], ['banner_flag', t + 'banner/base', this.DYES[d.color] ?? -1]];
      case 'shield': return [['shield', t + 'shield/shield_base_nopattern', -1]];
      case 'copper_golem_statue': return [['copper_golem_statue', 'minecraft:' + name.replace(/^textures\//, '').replace(/\.png$/, ''), -1]];
    }
    return null;
  },
  /** Texture ids ("minecraft:block/stone") a part needs. */
  uses(l) {
    if (l.type === 'special') return this.special(l.d.model).map(x => x[1]);
    const out = l.model.elements ? [] : this.sheets(l);
    for (const e of l.model.elements || []) for (const f of Object.values(e.faces || {})) { const t = this.tex(l.model.textures, '#' + f.texture.replace('#', '')); if (t) out.push(t); }
    if ((l.d.tints || []).some(t => this.short(t.type) === 'grass')) out.push('minecraft:colormap/grass');
    return out;
  },
  textures(name) { return [...new Set((this.parts(name) || []).flatMap(l => this.uses(l)))]; },
  /** The .json files behind an item: [path in assets/minecraft, object]. */
  json(name) {
    const out = [[`items/${name}.json`, this.items[name]]], seen = new Set();
    for (const l of this.layers(this.items[name].model, this.move(0, 0, 0), false, [])) {
      for (let k = this.short(l.d.model && l.type === 'model' ? l.d.model : l.d.base); k && this.models[k] && !seen.has(k); k = this.short(this.models[k].parent)) {
        seen.add(k);
        out.push([`models/${k}.json`, this.models[k]]);
      }
    }
    return out;
  },
  moves(name) { return this.textures(name).some(t => (Fonts.meta.get(t + '.png') || {}).animation); },

  // ---- drawing
  /** Faces of a part: {v: 4 corners, uv: 4 pairs (0..1), n: normal, tex, tint}. */
  faces(l) {
    const out = [];
    if (l.type === 'special') {
      let m = l.m;
      if (!l.moved) m = this.mul(m, this.old(this.short(l.d.model.type)));
      for (const [kind, tex, color] of this.special(l.d.model)) for (const b of this.boxes.get(kind) || []) this.box(b, m, tex, color, out);
      return out;
    }
    const tints = (l.d.tints || []).map(t => this.tint(t));
    if (!l.model.elements) this.sheets(l).forEach((tex, i) => out.push({ v: [[0, 1, 0.5], [0, 0, 0.5], [1, 0, 0.5], [1, 1, 0.5]].map(p => this.at(l.m, p)), uv: [[0, 0], [0, 1], [1, 1], [1, 0]], n: this.dir(l.m, [0, 0, 1]), tex, tint: tints[i] ?? -1 }));
    for (const e of l.model.elements || []) {
      const [x0, y0, z0] = e.from, [x1, y1, z1] = e.to, corners = {
        down: [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]], up: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
        north: [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]], south: [[x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1]],
        west: [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], east: [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]] };
      const uvs = { down: [x0, 16 - z1, x1, 16 - z0], up: [x0, z0, x1, z1], north: [16 - x1, 16 - y1, 16 - x0, 16 - y0], south: [x0, 16 - y1, x1, 16 - y0],
        west: [z0, 16 - y1, z1, 16 - y0], east: [16 - z1, 16 - y1, 16 - z0, 16 - y0] };
      let turn = null;
      if (e.rotation && e.rotation.axis) {
        const { angle, axis, origin: o, rescale } = e.rotation, a = angle * Math.PI / 180, k = rescale ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1;
        turn = this.all(this.move(...o), this.rot(axis, a), this.scale(axis === 'x' ? 1 : k, axis === 'y' ? 1 : k, axis === 'z' ? 1 : k), this.move(-o[0], -o[1], -o[2]));
      }
      for (const side of Object.keys(this.DIRS)) {
        const f = (e.faces || {})[side];
        if (!f) continue;
        const tex = this.tex(l.model.textures, '#' + f.texture.replace('#', ''));
        if (!tex) continue;
        const u = f.uv || uvs[side], q = (f.rotation || 0) / 90;
        let v = corners[side];
        if (turn) v = v.map(p => this.at(turn, p));
        v = v.map(p => p.map(c => c / 16));
        const uv = [0, 1, 2, 3].map(i => { const j = (i + q) % 4; return [u[j < 2 ? 0 : 2] / 16, u[j === 0 || j === 3 ? 1 : 3] / 16]; });
        // the light sees the side each face looks at most, like the game
        const g = this.cross(v), near = this.DIRS[e.shade_direction_override] || this.closest(g) || this.DIRS[side];
        out.push({ v: v.map(p => this.at(l.m, p)), uv, n: this.dir(l.m, near), tex, tint: f.tintindex >= 0 ? tints[f.tintindex] ?? -1 : -1 });
      }
    }
    return out;
  },
  cross(v) {
    const a = v[1].map((c, i) => c - v[0][i]), b = v[2].map((c, i) => c - v[0][i]);
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  },
  closest(n) {
    let best = null, top = 0;
    for (const d of Object.values(this.DIRS)) { const k = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (k > top + 1e-9) { top = k; best = d; } }
    return best;
  },
  /** Placement of the entity blocks in the versions whose files do not say it. */
  old(kind) {
    if (kind === 'head' || kind === 'player_head') return this.mul(this.move(0.5, 0, 0.5), this.scale(1, -1, -1));
    if (kind === 'shulker_box') return this.mul(this.move(0.5, 1.4995, 0.5), this.scale(0.9995, -0.9995, -0.9995));
    if (kind === 'conduit') return this.move(0.5, 0.5, 0.5);
    if (kind === 'banner') return this.mul(this.move(0.5, 0, 0.5), this.scale(2 / 3, -2 / 3, -2 / 3));
    if (kind === 'shield') return this.scale(1, -1, -1);
    if (kind === 'copper_golem_statue') return this.mul(this.move(0.5, 1.5, 0.5), this.scale(1, -1, -1));
    return this.move(0, 0, 0);
  },
  box({ n, face }, m, tex, tint, out) {
    const [tw, th, u, v, x, y, z, w, h, d, g, px, py, pz, rx, ry, rz, k] = n, r = Math.PI / 180;
    m = this.all(m, this.scale(1 / 16, 1 / 16, 1 / 16), this.move(px, py, pz), this.rot('z', rz * r), this.rot('y', ry * r), this.rot('x', rx * r), this.scale(k, k, k));
    const x0 = x - g, y0 = y - g, z0 = z - g, x1 = x + w + g, y1 = y + h + g, z1 = z + d + g;
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const sides = { down: [[5, 4, 0, 1], u + d, v, u + d + w, v + d], up: [[2, 3, 7, 6], u + d + w, v + d, u + d + w + w, v], west: [[0, 4, 7, 3], u, v + d, u + d, v + d + h],
      north: [[1, 0, 3, 2], u + d, v + d, u + d + w, v + d + h], east: [[5, 1, 2, 6], u + d + w, v + d, u + d + w + d, v + d + h], south: [[4, 5, 6, 7], u + d + w + d, v + d, u + d + w + d + w, v + d + h] };
    for (const side of Object.keys(this.DIRS)) {
      if (face && face !== side) continue;
      const [ix, u0, v0, u1, v1] = sides[side];
      out.push({ v: ix.map(i => this.at(m, c[i])), uv: [[u1 / tw, v0 / th], [u0 / tw, v0 / th], [u0 / tw, v1 / th], [u1 / tw, v1 / th]], n: this.dir(m, this.DIRS[side]), tex, tint });
    }
  },
  tint(t) {
    const type = this.short(t.type);
    if (type === 'grass') {
      const g = Dyn.tex('minecraft:colormap/grass');
      if (!g) return -1;
      const x = Math.trunc((1 - t.temperature) * 255), y = Math.trunc((1 - t.downfall * t.temperature) * 255), i = (y * g.w + x) * 4;
      return g.data[i] << 16 | g.data[i + 1] << 8 | g.data[i + 2];
    }
    const c = type === 'constant' ? t.value : t.default;
    return typeof c === 'number' ? c & 0xFFFFFF : -1;
  },
  /** The picture: one frame of N x N under another, or undefined while its textures load. */
  draw(name) {
    const N = this.N, parts = this.parts(name), ids = this.textures(name), cells = new Map();
    let wait = false;
    for (const id of ids) {
      const t = Dyn.tex(id);
      if (t === undefined) wait = true;
      else if (t) cells.set(id, { t, c: Dyn.cell(id, t.w, t.h) });
    }
    if (wait) return undefined;
    let seq = null;
    for (const id of ids) if (!seq && cells.has(id)) seq = cells.get(id).c.seq;
    const frames = seq ? Math.max(...seq) + 1 : 1, L = this.all(this.rot('y', 1.0821041), this.rot('x', 3.2375858), this.rot('y', -0.3926991), this.rot('x', 2.3561945)),
      F = this.mul(this.rot('y', -0.3926991), this.rot('x', 2.3561945)), len = Math.sqrt(1.53);
    const quads = [];
    for (const l of parts) {
      const g = l.model.gui || {}, r = (g.rotation || [0, 0, 0]).map(a => a * Math.PI / 180), front = l.model.light === 'front', D = front ? F : L;
      const pose = this.all(this.move(...(g.translation || [0, 0, 0]).map(a => a / 16)), this.rot('x', r[0]), this.rot('y', r[1]), this.rot('z', r[2]), this.scale(...(g.scale || [1, 1, 1])), this.move(-0.5, -0.5, -0.5));
      const lights = [[0.2, 1, -0.7], [-0.2, 1, 0.7]].map(v => this.dir(D, v.map(c => c / len)));
      for (const f of this.faces(l)) {
        const v = f.v.map(p => this.at(pose, p)), n = this.dir(pose, f.n), nl = Math.hypot(...n);
        if (!cells.has(f.tex) || this.cross(v)[2] <= 1e-7) continue;                     // it looks away
        // the game draws the inventory upside down and only turns the light of the "side" models with it
        const k = lights.map(d => Math.max(0, (d[0] * n[0] + (front ? -1 : 1) * d[1] * n[1] + d[2] * n[2]) / nl));
        quads.push({ v, uv: f.uv, tex: f.tex, tint: f.tint, light: Math.min(1, (k[0] + k[1]) * 0.6 + 0.4) });
      }
    }
    const data = new Uint8ClampedArray(N * N * frames * 4);
    for (let fr = 0; fr < frames; fr++) {
      const px = Array.from({ length: N * N }, () => null);
      quads.forEach((q, order) => {
        const [a, b, , d] = q.v.map(p => [(0.5 + p[0]) * N, (0.5 - p[1]) * N, p[2]]), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        const det = e[0] * g[1] - e[1] * g[0];
        if (Math.abs(det) < 1e-9) return;
        const xs = [a[0], b[0], d[0], b[0] + g[0]], ys = [a[1], b[1], d[1], b[1] + g[1]], { t, c } = cells.get(q.tex);
        const f = c.seq ? fr % (c.cols * c.rows) : 0, ox = f % c.cols * c.w, oy = Math.trunc(f / c.cols) * c.h;
        const tr = q.tint < 0 ? 1 : (q.tint >> 16 & 255) / 255, tg = q.tint < 0 ? 1 : (q.tint >> 8 & 255) / 255, tb = q.tint < 0 ? 1 : (q.tint & 255) / 255;
        for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(N, Math.ceil(Math.max(...ys))); y++) {
          for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(N, Math.ceil(Math.max(...xs))); x++) {
            const dx = x + 0.5 - a[0], dy = y + 0.5 - a[1], s = (dx * g[1] - dy * g[0]) / det, r = (e[0] * dy - e[1] * dx) / det;
            if (s < -1e-7 || r < -1e-7 || s > 1 + 1e-7 || r > 1 + 1e-7) continue;
            const u = q.uv[0][0] + s * (q.uv[1][0] - q.uv[0][0]) + r * (q.uv[3][0] - q.uv[0][0]), v = q.uv[0][1] + s * (q.uv[1][1] - q.uv[0][1]) + r * (q.uv[3][1] - q.uv[0][1]);
            const tx = Math.max(0, Math.min(c.w - 1, Math.floor(u * c.w))), ty = Math.max(0, Math.min(c.h - 1, Math.floor(v * c.h))), i = ((oy + ty) * t.w + ox + tx) * 4;
            if (t.data[i + 3] < 26) continue;
            const hit = [Math.round((a[2] + s * e[2] + r * g[2]) * 1e5), order, t.data[i] * tr * q.light, t.data[i + 1] * tg * q.light, t.data[i + 2] * tb * q.light, t.data[i + 3] / 255];
            (px[y * N + x] = px[y * N + x] || []).push(hit);
          }
        }
      });
      px.forEach((hits, p) => {
        if (!hits) return;
        hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);                                   // far to near
        let r = 0, g = 0, b = 0, a = 0;
        for (const h of hits) { const k = 1 - h[5]; r = h[2] * h[5] + r * k; g = h[3] * h[5] + g * k; b = h[4] * h[5] + b * k; a = h[5] + a * k; }
        const o = (fr * N * N + p) * 4;
        data[o] = Math.floor(r / a + 0.5); data[o + 1] = Math.floor(g / a + 0.5); data[o + 2] = Math.floor(b / a + 0.5); data[o + 3] = Math.floor(a * 255 + 0.5);
      });
    }
    this.seqs.set(name, seq);
    const cv = new OffscreenCanvas(N, N * frames);
    cv.getContext('2d').putImageData(new ImageData(data, N, N * frames), 0, 0);
    return { img: cv, w: N, h: N * frames, data };
  },
};

// ------------------------------------------------------------------------------------------------- generated pictures
/**
 * The editor's copy of the plugin's DynamicAssets: any game texture ([img=golden_apple], [img=block/stone]), any size
 * (name@24) and the glint of any item (name*), drawn from the game files with the same maths. Rendering is
 * synchronous, so a texture that is not loaded yet is queued (pending) and the page is drawn again once it is.
 */
const Dyn = {
  refs: new Map(), flats: new Set(), pending: new Set(), next: 0xE000, frames: new Map(),
  VANILLA: {
    icon_heart: 'gui/sprites/hud/heart/full', icon_check: 'gui/sprites/icon/checkmark', icon_sword: 'item/iron_sword',
    icon_boot: 'item/iron_boots', icon_shield: 'item/iron_chestplate', icon_star: 'item/nether_star', icon_map: 'item/map',
    icon_chest: 'item/bundle', icon_eye: 'item/ender_eye', icon_lock: 'item/trial_key', icon_clock: 'item/clock_00',
    icon_pin: 'item/compass_16', icon_gold: 'item/gold_ingot',
    ...Object.fromEntries(['allay', 'piglin', 'warden', 'enderman', 'breeze', 'creeper'].map(m => ['head_' + m, `item/${m}_spawn_egg`])),
  },
  GLINT_FRAMES: 1650, CELL: 32,

  reset() {
    this.refs.clear(); this.flats.clear(); this.pending.clear(); this.frames.clear(); this.next = 0xE000;
    for (const k of [...Fonts.fonts.keys()]) if (k === 'bookui:dyn' || k.startsWith('bookui:glint/')) Fonts.fonts.delete(k);
  },
  /** The game and pack .mcmeta files (animated textures), read once: rendering is synchronous. */
  async loadMeta() {
    Fonts.meta.clear();
    for (const [zip, ns] of [[Fonts.client, 'minecraft'], [Fonts.pack, '[a-z]+']]) {
      for (const n of zip.names()) {
        const m = new RegExp(`^assets/(${ns})/textures/(.+\\.png)\\.mcmeta$`).exec(n);
        if (!m) continue;
        try { Fonts.meta.set(m[1] + ':' + m[2], JSON.parse(await zip.text(n))); } catch (e) { /* a plain picture */ }
      }
    }
  },
  /** Frames of a particle kept as numbered pictures, in the order the game plays them, or null (DynamicAssets.series). */
  series(id) {
    if (!id.startsWith('minecraft:particle/') || this.exists(id)) return null;
    let all = [];
    for (const pad of [1, 2]) for (let from = 0; from < 2 && !all.length; from++) {
      for (let i = from; i < 100 && this.exists(`${id}_${String(i).padStart(pad, '0')}`); i++) all.push(`${id}_${String(i).padStart(pad, '0')}`);
    }
    if (all.length < 2) return null;
    const n = id.slice(id.indexOf('/') + 1);
    if (/^(effect|generic|glitter|spark|spell)$/.test(n)) all.reverse();
    else if (/^(leaf|pale_oak)$/.test(n)) all = all.slice(0, 4);
    else if (n === 'cherry') all = all.filter((_, i) => i % 3 === 0);
    return all.length > 1 ? all : null;
  },
  seriesTicks: id => /\/(explosion|sonic_boom)$/.test(id) ? 1 : /\/(big_smoke|geyser_(base|plume|poof)|noxious_gas|cherry|leaf|pale_oak|(orange|red|yellow)_poplar)$/.test(id) ? 4 : 2,
  /** Name of the whole particle for one of its parts or itself ("particle/generic_3" -> "particle/generic"), or ''. */
  seriesOf(name) {
    const b = /^particle\/.+/.test(name) ? [name, name.replace(/_\d+$/, '')].find(x => this.series('minecraft:' + x)) : '';
    return b || '';
  },
  /** Every numbered picture of a particle, in number order (parts to choose from; what an exported book carries). */
  parts(base) {
    return Fonts.client.names().map(n => /^assets\/minecraft\/textures\/(.+)\.png$/.exec(n)).filter(m => m && m[1].startsWith(base + '_') && /^\d+$/.test(m[1].slice(base.length + 1)))
      .map(m => m[1]).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  },
  /** Game files behind a texture id. */
  files(id) {
    if (this.parts0.has(id)) return this.parts0.get(id);           // a workstation: the screens it is cut from
    if (id.startsWith(Inv.ID)) return [id, ...Inv.textures(id.slice(Inv.ID.length)).map(t => t + '.png')];
    return this.series(id) ? this.parts(id.slice(10)).map(p => `minecraft:${p}.png`) : [id + '.png'];
  },
  /** The cell of a texture: {w, h, cols, rows, seq}; animated strips have one cell per frame (DynamicAssets.cell). */
  cell(id, w, h) {
    if (id.startsWith(Inv.ID)) return { w: Inv.N, h: Inv.N, cols: 1, rows: Math.trunc(h / Inv.N), seq: Inv.seqs.get(id.slice(Inv.ID.length)) || null };
    const sr = this.series(id);
    if (sr) { const k = this.seriesTicks(id); return { w, h: h / sr.length, cols: 1, rows: sr.length, seq: Array.from({ length: sr.length * k }, (_, i) => Math.trunc(i / k)) }; }
    const a = (Fonts.meta.get(id + '.png') || {}).animation;
    if (!a) return { w, h, cols: 1, rows: 1, seq: null };
    const fw = a.width ?? (a.height != null ? w : Math.min(w, h)), fh = a.height ?? (a.width != null ? h : Math.min(w, h));
    const cols = Math.max(1, Math.trunc(w / fw)), rows = Math.max(1, Math.trunc(h / fh)), time = a.frametime ?? 1, seq = [];
    if (a.frames) {
      for (const f of a.frames) {
        const i = f.index ?? f, t = f.time ?? time;
        for (let k = 0; k < t && i < cols * rows; k++) seq.push(i);
      }
    } else for (let i = 0; i < cols * rows; i++) for (let k = 0; k < time; k++) seq.push(i);
    return { w: fw, h: fh, cols, rows, seq: seq.length ? seq : null };
  },
  /** Height without size=: own size, reduced to fit 100 x 64 px. */
  natural: (w, h) => Math.max(BL.OWN_MIN, Math.floor(h * Math.min(1, 100 / w, 64 / h) + 0.5)),
  exists(id) {
    const [ns, p] = id.split(':'), path = `assets/${ns}/textures/${p}.png`;
    return !!((Fonts.pack && Fonts.pack.has(path)) || (ns === 'minecraft' && Fonts.client && Fonts.client.has(path)));
  },
  /** "ns:path" of a picture name, or null (same order as the plugin). */
  texture(name) {
    if (BL.D.picTex.has(name)) return 'minecraft:' + BL.D.picTex.get(name);
    if (/^(icon|head)_/.test(name) && BL.NAMES.has(name)) {
      const id = BL.D.vanillaIcons && this.VANILLA[name] ? 'minecraft:' + this.VANILLA[name] : 'bookui:font/' + name;
      return this.exists(id) ? id : null;
    }
    if (name.includes(':')) return this.exists(name) ? name : null;
    if (Inv.has(name)) return Inv.ID + name;                     // a block: as the inventory shows it
    for (const p of name.includes('/') ? [name] : ['item/' + name, 'block/' + name]) if (this.exists('minecraft:' + p)) return Ent.of('minecraft:' + p) || 'minecraft:' + p;
    if (this.series('minecraft:' + name)) return 'minecraft:' + name;
    const flat = Inv.flat(name);
    if (!flat || !this.exists(flat)) return null;
    this.flats.add(name);                                        // an exported book needs its .json files
    return flat;
  },
  isStrip(name) {
    if (Inv.has(name) && (this.texture(name) || '').startsWith(Inv.ID)) return Inv.moves(name);
    const id = this.texture(name), c = id && (Fonts.meta.has(id + '.png') || this.series(id)) ? this.cell(id, 16, 64) : null;
    return !!(c && c.seq);
  },
  canGlint(name) {
    if (BL.D.glints.has(name)) return true;
    const id = this.texture(name), t = id && id.startsWith('minecraft:') ? Fonts.textures.get(id + '.png') : null;
    if (!t) return false;
    const c = this.cell(id, t.w, t.h);
    return c.w === c.h && c.w <= 256;
  },
  /** Texture pixels, or undefined while loading (queued). */
  tex(id) {
    const k = id + '.png';
    if (id.startsWith(Inv.ID) && !Fonts.textures.has(k)) {
      const t = Inv.draw(id.slice(Inv.ID.length));
      if (t) Fonts.textures.set(k, t);
      return t;
    }
    if (id.startsWith(Ent.ID) && !Fonts.textures.has(k)) {
      const t = Ent.draw(id);
      if (t !== undefined) Fonts.textures.set(k, t);
      return t;
    }
    const sr = Fonts.textures.has(k) ? null : this.series(id);
    if (sr) {                                                   // the frames one under the other, centred in equal cells
      const fs = sr.map(f => this.tex(f));
      if (fs.includes(undefined)) return undefined;
      const w = Math.max(...fs.map(f => f.w)), h = Math.max(...fs.map(f => f.h)), cv = new OffscreenCanvas(w, h * fs.length), g = cv.getContext('2d', { willReadFrequently: true });
      fs.forEach((f, i) => g.drawImage(f.img, Math.trunc((w - f.w) / 2), i * h + Math.trunc((h - f.h) / 2)));
      Fonts.textures.set(k, { img: cv, w, h: h * fs.length, data: g.getImageData(0, 0, w, h * fs.length).data });
    }
    if (!Fonts.textures.has(k)) { this.pending.add(k); return undefined; }
    return Fonts.textures.get(k);
  },
  async load() {
    const ids = [...this.pending];
    this.pending.clear();
    for (const k of ids) await Fonts.texture(k);
    for (const [k, v] of [...this.refs]) if (v === undefined) this.refs.delete(k);
    return ids.length > 0;
  },
  /** slot: false = from the top of its line, true = in a slot, n = n px below the top of its line (inside a [frame]). */
  ref(name, slot) {
    const key = name + (slot === true ? '#slot' : slot ? '#in' + slot : '');
    if (this.refs.has(key) && this.refs.get(key) !== undefined) return this.refs.get(key);
    const r = this.make(name, slot);
    this.refs.set(key, r);
    return r === undefined ? null : r;
  },
  make(name, slot) {
    let size = 0;
    const at = name.lastIndexOf('@');
    if (at > 0) {
      size = +name.slice(at + 1);
      if (!BL.validSize(name, size)) return null;
      name = name.slice(0, at);
    }
    const mod = /[*~!]$/.test(name) ? name.slice(-1) : '';
    if (mod) name = name.slice(0, -1);
    const ascentOf = z => slot === true ? (z === 8 ? 6 : z - 1) : 7 - (slot || 0);      // in a slot it hangs from the slot's last line
    if (name.startsWith(BL.OWN)) {
      const slug = name.slice(BL.OWN.length), o = Own.images.get(slug);
      if (!o || mod === '*') return null;
      const id = 'bookui:own/' + slug, t = this.tex(id);
      if (t === undefined) return undefined;
      if (!t) return null;
      if (!size) size = this.natural(o.w, o.h);
      return this.glyphs(id, t, { w: o.w, h: o.h, cols: o.cols, rows: Math.trunc(t.h / o.h), seq: o.seq }, mod !== '!' && o.frames > 1, size, ascentOf(size), slot);
    }
    const id = this.texture(name);
    if (!id) return null;
    const t = this.tex(id);
    if (t === undefined) return undefined;
    if (!t) return null;
    const c = this.cell(id, t.w, t.h);
    if (c.w > 256 || c.h > 256) return null;                     // the client's font atlas pages are 256 px
    // icons 8 px; items and blocks 16 px; mobs 48 px; everything else (interface, paintings...) its own size, if it fits
    if (!size) size = /^(icon|head)_/.test(name) ? 8 : /^minecraft:(item|block|inventory)\//.test(id) ? 16 : id.startsWith(Ent.ID) ? 48 : this.natural(c.w, c.h);
    const ascent = ascentOf(size);
    if (mod === '*') {
      if (!id.startsWith('minecraft:') || c.w !== c.h) return null;
      const gt = this.tex('minecraft:misc/enchanted_glint_item'), tw = c.w;
      if (gt === undefined) return undefined;
      if (!gt) return null;
      const C = this.CELL;
      let right = 0;
      for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
        if (t.data[(Math.trunc(y * tw / C) * t.w + Math.trunc(x * tw / C)) * 4 + 3] >= 26) right = Math.max(right, x + 1);
      }
      const fid = `bookui:glint/${name.replace(/[^a-z0-9_]/g, '_')}_${size}${slot === true ? '_slot' : slot ? '_in' + slot : ''}`;
      const self = this, advance = Math.trunc(0.5 + Math.fround(right * Math.fround(size / C))) + 1;
      Fonts.fonts.set(fid, {
        spaces: new Map(), files: new Set([...this.files(id), 'minecraft:misc/enchanted_glint_item.png']),
        glyphs: {
          has: cp => cp >= 0xE000 && cp < 0xE000 + self.GLINT_FRAMES,
          get: cp => {
            const f = cp - 0xE000;
            if (f < 0 || f >= self.GLINT_FRAMES) return undefined;
            return { tex: { img: self.glintFrame(id, t, gt, f, tw) }, sx: 0, sy: 0, cw: C, ch: C, scale: size / C, height: size, ascent, advance, empty: false, raw: true };
          },
          [Symbol.iterator]: function* () {},
        },
      });
      return [fid, 0xE000, advance, size, this.GLINT_FRAMES, null];
    }
    return this.glyphs(id, t, c, mod === '~' && !!c.seq, size, ascent, slot);
  },
  /** Glyphs of a picture (one per frame), same rules as DynamicAssets.glyphs. */
  glyphs(id, t, c, anim, size, ascent, slot) {
    const n = anim ? Math.max(...c.seq) + 1 : 1;
    if (slot && c.w !== c.h) {
      // a slot is square: the picture is centred in a square
      const side = Math.max(c.w, c.h), cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
      const cv = new OffscreenCanvas(side * cols, side * rows), g = cv.getContext('2d', { willReadFrequently: true });
      for (let i = 0; i < n; i++) {
        g.drawImage(t.img, i % c.cols * c.w, Math.trunc(i / c.cols) * c.h, c.w, c.h, i % cols * side + Math.trunc((side - c.w) / 2),
          Math.trunc(i / cols) * side + Math.trunc((side - c.h) / 2), c.w, c.h);
      }
      t = { img: cv, w: cv.width, h: cv.height, data: g.getImageData(0, 0, cv.width, cv.height).data };
      c = { w: side, h: side, cols, rows, seq: c.seq };
    }
    let right = anim ? c.w : 0;
    if (!anim) for (let x = 0; x < c.w; x++) for (let y = 0; y < c.h; y++) if (t.data[(y * t.w + x) * 4 + 3] !== 0) right = x + 1;
    if (this.next < 0xF0000 && this.next + n > 0xF8FF) this.next = 0xF0000;
    const cp = this.next;
    this.next += n;
    if (!Fonts.fonts.has('bookui:dyn')) Fonts.fonts.set('bookui:dyn', { glyphs: new Map(), spaces: new Map(), files: new Set() });
    const scale = size / c.h, advance = Math.trunc(0.5 + Math.fround(right * Math.fround(scale))) + 1, glyphs = Fonts.fonts.get('bookui:dyn').glyphs;
    for (let i = 0; i < n; i++) {
      glyphs.set(cp + i, { tex: t, file: id + '.png', id, sx: i % c.cols * c.w, sy: Math.trunc(i / c.cols) * c.h, cw: c.w, ch: c.h, scale, height: size, ascent, advance, empty: right === 0 });
    }
    return ['bookui:dyn', cp, advance, size, n, n > 1 ? c.seq : null];
  },
  /** A drawing of a workstation screen (DynamicAssets.station): undefined while its textures load, null without them. */
  station(name, half, hang) {
    const key = `mesa|${name}${half ? '|s' : ''}#${hang}`;
    if (this.refs.has(key) && this.refs.get(key) !== undefined) return this.refs.get(key);
    const p = BL.stationPart(name), ids = p && [...new Set(p.frames.flat().map(b => 'minecraft:' + b[0]))], ts = p && new Map(ids.map(i => [i, this.tex(i)]));
    let r = null;
    if (p && [...ts.values()].includes(undefined)) r = undefined;
    else if (p && ![...ts.values()].includes(null)) {
      const n = p.frames.length, W = p.w, img = new ImageData(W, p.h * n);
      p.frames.forEach((f, i) => f.forEach(([tex, sx, sy, w, h, dx, dy]) => {
        const t = ts.get('minecraft:' + tex), screen = !tex.endsWith('disabled_slot');
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (sx + x >= t.w || sy + y >= t.h) continue;
          const q = ((sy + y) * t.w + sx + x) * 4, d = t.data;
          if (d[q + 3] && !(screen && d[q] === 0xC6 && d[q + 1] === 0xC6 && d[q + 2] === 0xC6)) img.data.set(d.subarray(q, q + 4), ((i * p.h + dy + y) * W + dx + x) * 4);
        }
      }));
      const cv = new OffscreenCanvas(W, p.h * n);
      cv.getContext('2d').putImageData(img, 0, 0);
      const id = 'mesa:' + name;
      this.parts0.set(id, ids.map(i => i + '.png'));
      r = this.glyphs(id, { img: cv, w: W, h: p.h * n, data: img.data }, { w: W, h: p.h, cols: 1, rows: n, seq: n > 1 ? Array.from({ length: n * p.ticks }, (_, i) => Math.trunc(i / p.ticks)) : null },
        n > 1, half ? p.h / 2 : p.h, 7 - hang, false);
    }
    this.refs.set(key, r);
    return r;
  },
  parts0: new Map(),
  /** One glint frame (32x32), same maths as DynamicAssets.glintSheet. */
  glintFrame(id, item, glint, f, tw) {
    const key = id + '|' + f;
    if (this.frames.has(key)) return this.frames.get(key);
    const n = this.CELL, T = glint.w, th = Math.PI / 18, cos = Math.cos(th), sin = Math.sin(th);
    const l = 200 * f, g = (l % 110000) / 110000, h = (l % 30000) / 30000;
    const cv = new OffscreenCanvas(n, n), ctx = cv.getContext('2d'), img = ctx.createImageData(n, n), o = img.data;
    const gp = (x, y, k) => glint.data[(y * T + x) * 4 + k] / 255;
    const mod = (a, b) => ((a % b) + b) % b;
    for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
      const i = (Math.trunc(py * tw / n) * item.w + Math.trunc(px * tw / n)) * 4;
      const a = item.data[i + 3];
      if (a < 26) continue;
      const x = (px + 0.5) / 2, y = (py + 0.5) / 2, u = 8 * x / 1024, v = 8 * y / 512;
      const su = u * cos - v * sin - g, sv = u * sin + v * cos + h;
      const gx = su * T - 0.5, gy = sv * T - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
      const a0 = mod(x0, T), a1 = mod(x0 + 1, T), b0 = mod(y0, T), b1 = mod(y0 + 1, T);
      const q = (py * n + px) * 4;
      for (let k = 0; k < 3; k++) {
        const gl = (gp(a0, b0, k) * (1 - fx) * (1 - fy) + gp(a1, b0, k) * fx * (1 - fy) + gp(a0, b1, k) * (1 - fx) * fy + gp(a1, b1, k) * fx * fy) * 0.75;
        o[q + k] = Math.round(Math.min(1, item.data[i + k] / 255 + gl * gl) * 255);
      }
      o[q + 3] = a;
    }
    ctx.putImageData(img, 0, 0);
    if (this.frames.size > 4000) this.frames.clear();
    this.frames.set(key, cv);
    return cv;
  },
};
BL.D.dyn = (n, slot) => Dyn.ref(n, slot);
BL.D.station = (n, half, hang) => Dyn.station(n, half, hang);
