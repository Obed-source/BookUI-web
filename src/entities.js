// ------------------------------------------------------------------------------------------------- entities in 3D
/**
 * Entity textures ([img=entity/cow/cow_warm]) are sheets to be folded over a model: here they are drawn already folded,
 * with the boxes of entities.txt. The picture goes in the exported book, so the plugin needs no models.
 */
const Ent = {
  ID: 'minecraft:entity3d/', W: 160, H: 128, models: new Map(), recipes: new Map(),

  load(text) {
    this.models.clear(); this.recipes.clear();
    let cur = null;
    for (const l of (text || '').split('\n')) {
      if (!l || l[0] === '#') continue;
      const t = l.split(' ');
      if (t[0] === 'L') this.models.set(t[1], cur = { w: +t[2], h: +t[3], boxes: [] });
      else if (t[0] === 'T') {
        this.recipes.set(t[1], t.slice(2).map(p => {
          const m = /^([\^%]?)([^=]+)=([^*]+)(?:\*(\w+))?$/.exec(p);
          return { up: m[1] === '^', turned: m[1] === '%', layer: m[2], tex: 'minecraft:entity/' + (m[3] === '@' ? t[1] : m[3]), tint: m[4] ? parseInt(m[4], 16) : 0xFFFFFF };
        }));
      } else cur.boxes.push({ n: t.slice(1, 13).map(Number), faces: t.slice(13).map(f => { const [c, ...uv] = f.split(','); return { c: [...c].map(Number), uv: uv.map(Number) }; }) });
    }
  },
  /** "minecraft:entity3d/x" of "minecraft:entity/x", when there is a model for it. */
  of(id) {
    const n = id.startsWith('minecraft:entity/') ? id.slice(17) : '';
    return this.recipes.has(n) && this.recipes.get(n).every(p => Dyn.exists(p.tex)) ? this.ID + n : null;
  },
  /** Faces seen from the front, a little from above and from one side. */
  quads(parts, cells) {
    const view = Inv.mul(Inv.rot('x', 0.36), Inv.rot('y', -0.62)), out = [];
    parts.forEach((p, order) => {
      const model = this.models.get(p.layer), t = cells.get(p.tex), m = p.up ? view : Inv.mul(view, Inv.scale(1, -1, -1));
      if (!model || !t) return;
      for (const { n, faces } of model.boxes) for (const f of faces) {
        const v = f.c.map(c => Inv.at(m, [0, 1, 2].map(i => n[i] + (c & 1 ? n[3 + i] : 0) + (c & 2 ? n[6 + i] : 0) + (c & 4 ? n[9 + i] : 0))));
        const g = Inv.cross(v), len = Math.hypot(...g);
        if (len < 1e-6) continue;
        const s = g[2] < 0 ? -1 / len : 1 / len, [x, y, z] = g.map(a => a * s);           // planes are lit on both sides
        const lit = Math.max(0, y * 0.75 + z * 0.6 - x * 0.28) * 0.5 + Math.max(0, z * 0.8 + x * 0.6) * 0.25;
        out.push({ v, uv: f.uv.map((a, i) => a / (i % 2 ? model.h : model.w)), t, order, tint: p.tint, light: Math.min(1, 0.5 + lit) });
      }
    });
    return out;
  },
  /** Paints the quads into w x h px: k = px per unit, (ox, oy) = where the origin falls. */
  paint(quads, w, h, k, ox, oy) {
    const px = Array.from({ length: w * h }, () => null);
    quads.forEach((q, n) => {
      const [a, b, , d] = q.v.map(p => [ox + p[0] * k, oy - p[1] * k, p[2]]), e = b.map((c, i) => c - a[i]), g = d.map((c, i) => c - a[i]), det = e[0] * g[1] - e[1] * g[0];
      if (Math.abs(det) < 1e-6) return;
      const xs = [a[0], b[0], d[0], b[0] + g[0]], ys = [a[1], b[1], d[1], b[1] + g[1]], { t } = q, [u0, v0, u1, v1] = q.uv;
      const tr = (q.tint >> 16 & 255) / 255 * q.light, tg = (q.tint >> 8 & 255) / 255 * q.light, tb = (q.tint & 255) / 255 * q.light;
      for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(h, Math.ceil(Math.max(...ys))); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(w, Math.ceil(Math.max(...xs))); x++) {
        const dx = x + 0.5 - a[0], dy = y + 0.5 - a[1], s = (dx * g[1] - dy * g[0]) / det, r = (e[0] * dy - e[1] * dx) / det;
        if (s < -1e-7 || r < -1e-7 || s > 1 + 1e-7 || r > 1 + 1e-7) continue;
        // a face covers whole texels between its two texture corners, from either side
        const at = (from, to, f, size) => { const lo = Math.min(from, to) * size, hi = Math.max(from, to) * size; return ((Math.floor(Math.max(lo, Math.min(hi - 1e-4, (from + (to - from) * f) * size))) % size) + size) % size; };
        const i = (at(v0, v1, r, t.h) * t.w + at(u0, u1, s, t.w)) * 4;
        if (t.data[i + 3] < 26) continue;
        (px[y * w + x] = px[y * w + x] || []).push([Math.round((a[2] + s * e[2] + r * g[2]) * 1e3), q.order, n, t.data[i] * tr, t.data[i + 1] * tg, t.data[i + 2] * tb, t.data[i + 3] / 255]);
      }
    });
    const data = new Uint8ClampedArray(w * h * 4);
    px.forEach((hits, p) => {
      if (!hits) return;
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);                       // far to near
      let c = [0, 0, 0], a = 0;
      for (const s of hits) { c = c.map((x, i) => s[3 + i] * s[6] + x * (1 - s[6])); a = s[6] + a * (1 - s[6]); }
      data.set([c[0] / a, c[1] / a, c[2] / a, a * 255].map(Math.round), p * 4);
    });
    return data;
  },
  /** The box of what is not transparent: [x0, y0, x1, y1], or null. */
  bounds(data, w, h) {
    let b = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) b = b ? [Math.min(b[0], x), b[1], Math.max(b[2], x + 1), y + 1] : [x, y, x + 1, y + 1];
    return b;
  },
  /** The picture, cut to what it shows; undefined while its textures load. */
  draw(id) {
    const parts = this.recipes.get(id.slice(this.ID.length)), cells = new Map();
    let wait = false;
    for (const p of parts) { const t = Dyn.tex(p.tex); if (t === undefined) wait = true; else if (t) cells.set(p.tex, t); }
    if (wait) return undefined;
    const quads = this.quads(parts, cells);
    if (!quads.length) return null;
    // first small, to know how much of the model can be seen, then as large as it fits
    const xs = quads.flatMap(q => q.v.map(p => p[0])), ys = quads.flatMap(q => q.v.map(p => p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = 94 / Math.max(x1 - x0, y1 - y0, 1), N = 96, first = this.bounds(this.paint(quads, N, N, k, 1 - x0 * k, 1 + y1 * k), N, N);
    if (!first) return null;
    const seen = [x0 + (first[0] - 2) / k, y1 - (first[1] - 2) / k, x0 + first[2] / k, y1 - first[3] / k];
    const K = Math.min((this.W - 2) / (seen[2] - seen[0]), (this.H - 2) / (seen[1] - seen[3])), w = Math.ceil((seen[2] - seen[0]) * K) + 2, h = Math.ceil((seen[1] - seen[3]) * K) + 2;
    const data = this.paint(quads, w, h, K, 1 - seen[0] * K, 1 + seen[1] * K), b = this.bounds(data, w, h);
    if (!b) return null;
    const cv = new OffscreenCanvas(b[2] - b[0], b[3] - b[1]), g = cv.getContext('2d', { willReadFrequently: true });
    g.putImageData(new ImageData(data, w, h), -b[0], -b[1]);
    return { img: cv, w: cv.width, h: cv.height, data: g.getImageData(0, 0, cv.width, cv.height).data };
  },
  /** PNG of "entity3d/x.png" for an exported book. */
  async png(file) {
    const id = 'minecraft:' + file.replace(/\.png$/, '');
    let t = Dyn.tex(id);
    while (t === undefined && await Dyn.load()) t = Dyn.tex(id);
    return t ? new Uint8Array(await (await t.img.convertToBlob({ type: 'image/png' })).arrayBuffer()) : null;
  },
};
