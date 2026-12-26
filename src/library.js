// =====================================================================================================================
// The author's own pictures (PNG, JPG, WebP, GIF...), the "Elementos" side panel with every texture of the game, and the
// .bookui package (book + pictures + the game textures it uses) that the plugin reads.
// =====================================================================================================================
const isPicture = f => f.type.startsWith('image/') || /\.(png|jpe?g|jfif|gif|webp|avif|bmp|svg|ico)$/i.test(f.name);

const Own = {
  images: new Map(),                 // slug -> {w, h, cols, frames, seq, png}: a sheet of frames of w x h px
  STILL: 256, MOVING: 128, MAX_FRAMES: 400, MAX_TICKS: 2000,

  slug(name) {
    const s = name.replace(/\.[^.]+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_').replace(/^[_-]+|[_-]+$/g, '').slice(0, 40) || 'imagen';
    let k = s, n = 2;
    while (this.images.has(k)) k = `${s}-${n++}`;
    return k;
  },
  /** Reads any picture the browser knows; returns its slug. Animations keep their timing, in game ticks (50 ms). */
  async add(file) {
    const type = file.type || (/\.gif$/i.test(file.name) ? 'image/gif' : /\.webp$/i.test(file.name) ? 'image/webp' : '');
    let frames = null, note = '';
    if (/gif|webp|apng|png|avif/.test(type)) {
      try { frames = await this.animation(file, type); } catch (e) { console.warn(e); }
      if (!frames && type === 'image/gif' && !window.ImageDecoder) note = 'GIF animado no compatible con este navegador';
    }
    const o = frames ? await this.sheet(frames.pics, frames.seq, this.MOVING) : await this.sheet([await this.bitmap(file)], null, this.STILL);
    if (frames && frames.cut) note = `recortado a ${o.frames} fotogramas`;
    for (const [k, v] of this.images) if (v.frames === o.frames && v.png.length === o.png.length && v.png.every((b, i) => b === o.png[i])) return { slug: k, note };
    const slug = this.slug(file.name || 'imagen');
    this.images.set(slug, o);
    return { slug, note };
  },
  async bitmap(file) {
    try { return await createImageBitmap(file); } catch (e) { /* SVG: only through <img> */ }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = img.naturalWidth ? 1 : 0, w = k ? img.naturalWidth : 256, h = k ? img.naturalHeight : 256;
      const cv = new OffscreenCanvas(w, h);
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      return cv;
    } finally { URL.revokeObjectURL(url); }
  },
  /** {pics, seq, cut} of an animated file, or null when it has one frame. */
  async animation(file, type) {
    if (!window.ImageDecoder || !await ImageDecoder.isTypeSupported(type)) return null;
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type });
    try {
      await dec.tracks.ready;
      await dec.completed;
      const total = dec.tracks.selectedTrack ? dec.tracks.selectedTrack.frameCount : 1;
      if (total < 2) return null;
      const pics = [], seq = [], seen = new Map();
      let ms = 0, cut = false;
      for (let i = 0; i < total; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        const from = Math.round(ms / 50);
        ms += (image.duration || 100000) / 1000;
        const ticks = Math.round(ms / 50) - from;
        if (ticks < 1) { image.close(); continue; }                       // shorter than a tick: the game cannot show it
        const k = Math.min(1, this.MOVING / Math.max(image.displayWidth, image.displayHeight));
        const cv = new OffscreenCanvas(Math.max(1, Math.round(image.displayWidth * k)), Math.max(1, Math.round(image.displayHeight * k)));
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'high';
        g.drawImage(image, 0, 0, cv.width, cv.height);
        image.close();
        const d = g.getImageData(0, 0, cv.width, cv.height).data;
        let h = 0;
        for (let j = 0; j < d.length; j++) h = (Math.imul(h, 31) + d[j]) | 0;
        if (!seen.has(h)) {
          if (pics.length >= this.MAX_FRAMES) { cut = true; break; }
          seen.set(h, pics.length); pics.push(cv);
        }
        for (let t = 0; t < ticks && seq.length < this.MAX_TICKS; t++) seq.push(seen.get(h));
        if (seq.length >= this.MAX_TICKS && i < total - 1) { cut = true; break; }
      }
      return pics.length > 1 ? { pics, seq, cut } : null;
    } finally { dec.close(); }
  },
  async sheet(pics, seq, max) {
    const W = pics[0].width, H = pics[0].height, k = Math.min(1, max / Math.max(W, H));
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), cols = Math.ceil(Math.sqrt(pics.length));
    const cv = new OffscreenCanvas(w * cols, h * Math.ceil(pics.length / cols)), g = cv.getContext('2d');
    g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'high';
    pics.forEach((p, i) => g.drawImage(p, i % cols * w, Math.trunc(i / cols) * h, w, h));
    return { w, h, cols, frames: pics.length, seq, png: new Uint8Array(await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer()) };
  },
  /** The renderer sees the pictures of this book. */
  use() {
    for (const k of [...Fonts.extra.keys()]) Fonts.extra.delete(k);
    for (const k of [...Fonts.textures.keys()]) if (k.startsWith('bookui:own/')) Fonts.textures.delete(k);
    for (const [slug, o] of this.images) Fonts.extra.set(`assets/bookui/textures/own/${slug}.png`, o.png);
    Dyn.reset(); renderCache.clear();
  },
  /** After any change: the renderer sees the new list and everything is drawn again. */
  changed() {
    this.use(); V.thumbs.clear();
    Tabs.saveImages();
    if (!Fonts.ready) return;
    reparse();
    if (UI.mode === 'visual') renderVisual();
    Lib.fill();
  },
};

/** Files dropped, pasted or chosen. insert = put them where the caret is (else they only join the panel). */
const importFiles = (files, insert) => Tabs.hold(() => readFiles(files, insert));
async function readFiles(files, insert) {
  const tags = [], notes = [];
  for (const f of files) {
    try {
      const r = await Own.add(f);
      tags.push(`[img=${BL.OWN}${r.slug}]`);
      if (r.note) notes.push(`${f.name}: ${tr(r.note)}`);
    } catch (e) { console.error(e); notes.push(`${f.name}: ${tr('error de lectura')}`); }
  }
  if (!tags.length) { toast(notes.join(', ')); return; }
  const keep = visualMode() ? saveOffsets() : null;
  Own.changed();
  Tabs.mark(true);
  if (V.pickFor) Lib.choose(tags[0]);
  else if (insert) { if (keep) restoreOffsets(keep); else restoreSel(); tags.forEach(t => insertBb(t, false)); }
  else Lib.show('mias');
  toast(notes.join(', ') || `Imágenes importadas: ${tags.length}`);
}

// -------------------------------------------------------------------------------- the picture library beside the editor
/**
 * The folder "biblioteca" next to editor.html (optional): an index and packs of pictures, as scripts because
 * a page opened from the disk may not read other files. Each pack is loaded when one of its pictures comes into view.
 */
const Biblioteca = {
  sections: [], entries: [], packs: new Map(), waiting: new Map(), KEEP: 40,
  script(name) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = `biblioteca/${name}.js`;
      s.onload = () => { s.remove(); ok(); };
      s.onerror = () => { s.remove(); no(new Error(`falta biblioteca/${name}.js`)); };
      document.head.append(s);
    });
  },
  index(d) {
    this.sections = d.sections;
    this.entries = d.items.map(([name, g, pack, at, moves, en]) => {
      const s = d.groups[g][0], group = d.groups[g][1].replaceAll(' · ', ', ');
      name = name.replaceAll(' · ', ', ');
      return { raw: '[img=', id: `biblioteca/${pack}/${at}`, name, es: name, en: cap(en || ''), cat: d.sections[s][0], group, hay: plain(`${name} ${en} ${group} ${d.sections[s][1]} ${EN[group] || ''} ${EN[d.sections[s][1]] || ''}`), strip: !!moves, pack, at };
    });
  },
  rename() { for (const e of this.entries) e.name = Lang.en && e.en || e.es; },
  pack(n, list) { this.packs.set(n, list); },
  async blob(e) {
    if (!this.packs.has(e.pack)) {
      if (!this.waiting.has(e.pack)) this.waiting.set(e.pack, this.script('p' + e.pack).finally(() => this.waiting.delete(e.pack)));
      await this.waiting.get(e.pack);
    }
    const list = this.packs.get(e.pack);
    this.packs.delete(e.pack); this.packs.set(e.pack, list);                // the least used go first
    while (this.packs.size > this.KEEP) this.packs.delete(this.packs.keys().next().value);
    const b = list[e.at], type = b.startsWith('iVBOR') ? 'png' : b.startsWith('/9j/') ? 'jpeg' : b.startsWith('R0lG') ? 'gif' : 'webp';
    return new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/' + type });
  },
  /** A copy for the book: from here on it is one more picture of the author. */
  async file(e) {
    const b = await this.blob(e);
    return new File([b], `${e.es.replace(/[.,·]/g, ' ')}.${b.type.slice(6)}`, { type: b.type });
  },
  async ready() { if (!JSON.parse($('mcInfo').textContent).library) return; try { await this.script('indice'); this.rename(); } catch (e) { /* the editor alone: without library */ } },
};

// ------------------------------------------------------------------------------------------------- elements panel
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

const ITEM_GROUPS = [
  ['Huevos generadores', /_spawn_egg$/], ['Relojes y brújulas (fotogramas)', /^(clock|compass|recovery_compass)_\d+$/],
  ['Moldes de herrería', /_smithing_template$/], ['Fragmentos de cerámica', /_pottery_sherd$/],
  ['Armas', /(_sword|_spear|_spear_in_hand|^bow|^bow_pulling_\d|^crossbow.*|^trident|^mace|^arrow|_arrow|^tipped_arrow.*|^wind_charge|^fire_charge)$/],
  ['Herramientas', /(_pickaxe|_axe|_shovel|_hoe|^shears|^fishing_rod.*|^flint_and_steel|^brush|^spyglass.*|^lead|^name_tag|bucket|_on_a_stick)$/],
  ['Armaduras y monturas', /(_helmet|_chestplate|_leggings|_boots|_overlay|_armor|_harness|^elytra.*|^saddle)$/],
  ['Pociones y frascos', /(potion|bottle|^dragon_breath|^brewing_stand|^cauldron)/],
  ['Comida', /(apple|bread|beef|porkchop|mutton|chicken|rabbit$|cod$|salmon$|tropical_fish$|pufferfish$|cookie|cake|_pie|stew|soup|carrot|potato|beetroot$|melon_slice|berries|chorus_fruit|dried_kelp|rotten_flesh|spider_eye$)/],
  ['Tintes y estandartes', /(_dye|_banner_pattern)$/], ['Música', /^(music_disc|disc_fragment|goat_horn|bell)/],
  ['Libros y mapas', /(book|map|^paper|^writable_book)$/], ['Barcas y vagonetas', /(boat|raft|minecart)$/],
  ['Sacos, velas y cojines', /(bundle|bundle_open_back|bundle_open_front|candle|cushion)$/],
  ['Puertas y decoración', /(_door|_sign|lantern|_chain|campfire|item_frame|^painting|^armor_stand|^flower_pot|^hopper|^comparator|^repeater)$/],
  ['Plantas y semillas', /(seeds|_petals|^wildflowers|^leaf_litter|^bamboo|^kelp|^seagrass|^sea_pickle|^sugar_cane|_bush|_propagule|^pitcher_.*|nether_wart|nether_sprouts|^wheat|cocoa_beans)$/],
  ['Bloques técnicos', /^(light_\d+|barrier|structure_void)$/], ['Materiales', /./],
];
const BLOCK_GROUPS = [
  ['Rotura', /^destroy_stage/], ['Menas y minerales', /(_ore|^raw_\w+_block|^(iron|gold|diamond|emerald|netherite|lapis|coal|redstone|quartz|amethyst)_block.*|ancient_debris.*|budding_amethyst|amethyst.*)$/],
  ['Redstone', /(redstone|repeater|comparator|piston|observer|lever|rail|hopper|dispenser|dropper|crafter|daylight|target|tripwire|note_block|tnt|sculk_sensor)/],
  ['Agua, lava y fuego', /^(water|lava|fire|soul_fire|campfire|magma|bubble)/],
  ['Cobre', /(copper|lightning_rod)/], ['Lana, hormigón, cristal y color', /(_wool|_concrete|_concrete_powder|terracotta|_glass|_glass_pane_top|^glass.*|_shulker_box|shulker_box|_bed|_candle|_candle_lit|^candle.*|_carpet)$/],
  ['Madera', /(_planks|_log|_log_top|_stem|_stem_top|^stripped_.*|_door_top|_door_bottom|_trapdoor|_shelf|_hanging_sign|^bamboo_(block|mosaic|fence|door|trapdoor|planks).*|^bookshelf|^chiseled_bookshelf.*|^ladder)$/],
  ['Plantas y cultivos', /(leaves|sapling|flower|tulip|grass|fern|stage\d|mushroom|vine|coral|kelp|bush|petals|roots|azalea|moss|lily|orchid|allium|bluet|daisy|poppy|dandelion|cornflower|rose|lilac|peony|cactus|sugar_cane|bamboo|melon|pumpkin|dripleaf|spore|propagule|nether_wart|crop|wart_block|fungus|sprouts|pitcher|litter|wildflowers|hanging_moss|eyeblossom)/],
  ['Nether y End', /(nether|crimson|warped|basalt|blackstone|soul_|end_|purpur|chorus|glowstone|respawn_anchor|shroomlight|crying_obsidian|dragon_egg)/],
  ['Piedra y tierra', /(stone|granite|diorite|andesite|deepslate|tuff|calcite|dirt|gravel|sand|clay|mud|brick|obsidian|bedrock|podzol|mycelium|farmland|path|snow|ice|dripstone|prismarine|resin|cinnabar|sulfur|quartz)/],
  ['Otros bloques', /./],
];
const FOLDERS = {
  'hud/heart': 'Corazones', hud: 'Barra de vida, hambre y armadura', icon: 'Iconos', container: 'Contenedores y ranuras', widget: 'Botones y controles', boss_bar: 'Barras de jefe',
  advancements: 'Logros', recipe_book: 'Libro de recetas', toast: 'Avisos emergentes', statistics: 'Estadísticas', spectator: 'Espectador', tooltip: 'Marcos de tooltip', notification: 'Notificaciones',
  social_interactions: 'Interacciones sociales', friends: 'Amigos', server_list: 'Lista de servidores', world_list: 'Lista de mundos', gamemode_switcher: 'Modos de juego', player_list: 'Lista de jugadores',
  signs: 'Carteles', hanging_signs: 'Carteles colgantes', title: 'Pantalla de título', realms: 'Realms', transferable_list: 'Listas', 'boat': 'Barcas', 'chest_boat': 'Barcas con cofre',
  banner: 'Estandartes', shield: 'Escudos', chest: 'Cofres', bed: 'Camas', decorated_pot: 'Vasijas', equipment: 'Armaduras puestas', cushion: 'Cojines', player: 'Jugador', projectiles: 'Proyectiles', bear: 'Osos', fish: 'Peces',
  illager: 'Illagers', enderdragon: 'Dragón del End',
};
const PART = { top: 'arriba', bottom: 'abajo', side: 'lado', front: 'frente', back: 'detrás', on: 'encendido', off: 'apagado', lit: 'encendida', open: 'abierto', overlay: 'capa', end: 'extremo', inner: 'interior',
  baby: 'cría', flow: 'fluye', still: 'quieta', stage: 'fase', in: 'en', hand: 'mano', pulling: 'tensado' };

/** Particles made of numbered pictures: Spanish name and, for the ones the game colours itself (white files), a tint seen on paper. */
const PARTICLES = {
  big_smoke: ['Humo de hoguera'], bubble_pop: ['Burbuja que estalla'], cherry: ['Pétalo de cerezo'], effect: ['Efecto de poción', '#7b3fb5'], explosion: ['Explosión', '#8a8a8a'],
  freezing: ['Congelación'], generic: ['Humo y polvo', '#7a7a7a'], geyser_base: ['Géiser, base'], geyser_plume: ['Géiser, columna'], geyser_poof: ['Géiser, nube'],
  glitter: ['Destello', '#e0a020'], goldheart: ['Corazón dorado'], gust: ['Ráfaga de viento'], small_gust: ['Ráfaga pequeña'], leaf: ['Hoja', '#8fe060'], noxious_gas: ['Gas nocivo'],
  orange_poplar: ['Hoja de álamo naranja'], red_poplar: ['Hoja de álamo roja'], yellow_poplar: ['Hoja de álamo amarilla'], pale_oak: ['Hoja de roble pálido'], sculk_charge: ['Carga de sculk'],
  sculk_charge_pop: ['Carga de sculk que estalla'], sculk_soul: ['Alma de sculk'], soul: ['Alma'], sonic_boom: ['Estallido sónico'], spark: ['Chispa de cohete', '#d0452b'], spell: ['Hechizo', '#7b3fb5'],
  splash: ['Salpicadura'], sweep: ['Barrido de espada', '#7a7a7a'], trial_spawner_detection: ['Generador de desafío'], trial_spawner_detection_ominous: ['Generador de desafío ominoso'],
};

/** [English, Spanish] of the game: first the language of the editor. */
const nm = n => Lang.en ? n : [n[1], n[0]];
const part = x => Lang.en ? x : PART[x] || x;

/** The whole catalogue: {raw, id, name, hay (search text), cat, group, strip}. Built once per theme. */
const Lib = {
  cat: 'objetos', all: [], names: {}, urls: new Map(), dragging: null, seen: null, unfolded: new Set(),
  CATS: [['mias', 'Mis imágenes', '#i-image'], ['libro', 'Iconos del libro', '#i-book'], ['animados', 'Animados', '#i-play'],
    ['objetos', 'Objetos', 'item/diamond_sword'], ['bloques', 'Bloques', 'grass_block'], ['caras', 'Caras de bloques', 'block/bricks'], ['criaturas', 'Criaturas y entidades', 'item/creeper_spawn_egg'], ['cuadros', 'Cuadros', 'item/painting'],
    ['interfaz', 'Interfaz', 'gui/sprites/hud/heart/full'], ['efectos', 'Efectos', 'mob_effect/regeneration'], ['particulas', 'Partículas', 'particle/flame'],
    ['mapas', 'Mapas', 'item/filled_map'], ['cielo', 'Cielo', 'environment/celestial/sun'], ['otros', 'Otros', 'misc/enchanted_glint_item']],

  /** Spanish and English names of a texture: exact, else the longest known start + the rest ("Horno · frente"). */
  title(kind, id) {
    const kinds = kind === 'block' ? ['block', 'item'] : [kind, 'block'], w = id.replace(/_(\d+)$/, '_$1').split('_');
    for (let n = w.length; n > 0; n--) for (const k of kinds) {
      const hit = this.names[`${k}.${w.slice(0, n).join('_')}`];
      if (!hit) continue;
      const rest = w.slice(n);
      return [nm(hit)[0] + (rest.length ? ', ' + rest.map(part).join(' ') : ''), nm(hit)[1]];
    }
    return [cap(id.replace(/_/g, ' ')), ''];
  },
  label(name) {
    const e = this.byName && this.byName.get(name.replace(/\*$/, ''));
    return e ? e.name : name.replace(/^.*\//, '');
  },
  build() {
    const out = [], items = new Set();
    const put = (raw, id, name, cat, group, extra = {}) => out.push({ raw, id, name, cat, group, hay: plain(`${name} ${extra.en || ''} ${id.replace(/[_/]/g, ' ')} ${id} ${group} ${EN[group] || ''}`), ...extra });
    // our own portraits, 2D mobs and 3D models are not offered until they are redone; books that name them still show them
    for (const n of BL.NAMES.keys()) if (/^icon_/.test(n)) put(`[img=${n}]`, n, cap(n.slice(5).replace(/_/g, ' ')), 'libro', 'Iconos');
    for (const n of BL.D.pics.keys()) if (!n.includes('@') && n !== 'craft_arrow') put(`[img=${n}]`, n, cap(n.replace(/_/g, ' ')), 'libro', 'Dibujos');
    const files = Fonts.client.names().map(n => /^assets\/minecraft\/textures\/(.+)\.png$/.exec(n)).filter(Boolean).map(m => m[1])
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const f of files) if (f.startsWith('item/')) items.add(f.slice(5));
    // blocks, as the inventory shows them
    for (const id of Object.keys(Inv.items)) {
      const cube = Inv.has(id), flat = cube ? null : Inv.flat(id);
      if (!cube && !(flat && flat.startsWith('minecraft:block/')) || BL.D.pics.has(id)) continue;
      const t = this.title('block', id), moves = cube && Inv.moves(id), x = { en: t[1], strip: moves, ...(cube ? { cube: id } : { file: flat.slice(10) }) };
      put(`[img=${id}${moves ? ' anim' : ''}]`, id, t[0], 'bloques', BLOCK_GROUPS.find(g => g[1].test(id))[0], x);
      if (moves) put(`[img=${id} anim]`, id, t[0], 'animados', 'Bloques que se mueven', x);
    }
    const heads = new Map(), series = new Set();
    for (const f of files) { const m = /^entity\/([^/]+)\//.exec(f); if (m) heads.set(m[1], (heads.get(m[1]) || 0) + 1); }
    for (const f of files) {
      const id = f.slice(f.lastIndexOf('/') + 1), dir = f.slice(0, f.lastIndexOf('/')), top = f.split('/')[0];
      const strip = !!(Fonts.meta.get(`minecraft:${f}.png`) || {}).animation;
      let name = f, cat = 'otros', group = 'Otros', t;
      if (top === 'item' || top === 'block') {
        // the short name when it means this texture; "block/x" when an item has the same one
        const short = f.slice(top.length + 1);
        name = short;
        if ((top === 'block' && items.has(short)) || Inv.has(short) || BL.NAMES.has(short) || (BL.D.pics.has(short) && BL.D.picTex.get(short) !== f)) name = f;
        t = this.title(top, short);
        cat = top === 'item' ? 'objetos' : 'caras';
        group = (top === 'item' ? ITEM_GROUPS : BLOCK_GROUPS).find(g => g[1].test(short))[0];
      } else if (top === 'entity') {
        const mob = f.split('/')[1], known = this.names['entity.' + mob];
        cat = 'criaturas';
        group = heads.get(mob) > 3 ? FOLDERS[mob] || (known ? nm(known)[0] : cap(mob.replace(/_/g, ' '))) : 'Más criaturas y entidades';
        const e = this.names['entity.' + id];
        t = [e ? nm(e)[0] : (known && id.startsWith(mob) ? nm(known)[0] + (id === mob ? '' : ', ' + id.slice(mob.length + 1).split('_').map(part).join(' ')) : cap(id.replace(/_/g, ' '))), (known ? nm(known)[1] : mob)];
      } else if (top === 'painting') { cat = 'cuadros'; group = 'Cuadros'; t = this.names['painting.' + id] ? nm(this.names['painting.' + id]) : null; }
      else if (top === 'gui') {
        cat = 'interfaz';
        const k = dir.replace(/^gui\/?(sprites\/)?/, ''), a = k.split('/')[0];
        group = FOLDERS[k] || FOLDERS[a] || (a ? cap(a.replace(/_/g, ' ')) : 'Pantallas');
      } else if (top === 'mob_effect') { cat = 'efectos'; group = 'Efectos'; t = this.names['effect.' + id] ? nm(this.names['effect.' + id]) : null; }
      else if (top === 'particle') { cat = 'particulas'; group = 'Sueltas';
        const m = /^(.+)_\d+$/.exec(id), base = m && Dyn.seriesOf('particle/' + m[1]);
        if (base) {
          const [es, tint] = PARTICLES[m[1]] || [cap(m[1].replace(/_/g, ' '))];
          group = es + ', partes';
          if (!series.has(base)) {
            series.add(base);
            const raw = `[img=${base} anim${tint ? ` tint=${tint}` : ''}]`, x = { en: m[1].replace(/_/g, ' '), strip: true, series: 'minecraft:' + base, tint };
            put(raw, base, tr(es), 'particulas', 'Animadas', x);
            put(raw, base, tr(es), 'animados', 'Partículas animadas', x);
          }
          t = [`${tr(es)} ${+id.slice(m[1].length + 1)}`, m[1]];
        }
      }
      else if (top === 'map') { cat = 'mapas'; group = dir === 'map' ? 'Fondo del mapa' : 'Marcadores'; }
      else if (top === 'environment') { cat = 'cielo'; group = /moon/.test(dir) ? 'Fases de la luna' : 'Sol, nubes y lluvia'; }
      else group = { font: 'Hojas de letras', trims: 'Adornos de armadura', palettes: 'Paletas', colormap: 'Mapas de color', misc: 'Varios', effect: 'Varios' }[top] || cap(top);
      if (!t) t = [cap(id.replace(/_/g, ' ')), ''];
      const e = { en: t[1], strip, file: f, mob: Ent.of('minecraft:' + f) };
      put(`[img=${name}${strip ? ' anim' : ''}]`, name, t[0], cat, group, e);
      if (strip) put(`[img=${name} anim]`, name, t[0], 'animados', 'Texturas animadas del juego', e);
    }
    this.all = out;
    this.byName = new Map(out.filter(e => e.raw.startsWith('[img=') && (e.file || e.series || e.cube)).map(e => [e.id, e]));
  },

  // ---- pictures of the cells
  async url(file) {
    if (!this.urls.has(file)) this.urls.set(file, URL.createObjectURL(new Blob([await Fonts.client.bytes(`assets/minecraft/textures/${file}.png`)], { type: 'image/png' })));
    return this.urls.get(file);
  },
  async paint(el, e) {
    const box = el.querySelector('.pic');
    if (e.own || e.cube || e.mob || e.strip && (e.file || e.series)) {
      if (e.cube) for (const f of Inv.textures(e.cube)) await Fonts.texture(f + '.png');
      if (e.series) for (const f of Dyn.series(e.series)) await Fonts.texture(f + '.png');
      if (e.mob) for (const p of Ent.recipes.get(e.mob.slice(Ent.ID.length))) await Fonts.texture(p.tex + '.png');
      const t = e.mob ? Dyn.tex(e.mob) : e.cube ? Dyn.tex(Inv.ID + e.cube) : e.series ? Dyn.tex(e.series) : await Fonts.texture(e.own ? `bookui:own/${e.id}.png` : `minecraft:${e.file}.png`);
      if (!t) return;
      const c = e.own ? { ...e.own, seq: e.own.seq } : Dyn.cell(e.mob ? e.mob : e.cube ? Inv.ID + e.cube : e.series || 'minecraft:' + e.file, t.w, t.h);
      const k = Math.min(1, 80 / Math.max(c.w, c.h)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(c.w * k)); cv.height = Math.max(1, Math.round(c.h * k));
      if (Math.max(cv.width, cv.height) < 40) cv.style[cv.width >= cv.height ? 'width' : 'height'] = '40px';
      const g = cv.getContext('2d');
      cv.frame = tick => {
        const f = c.seq ? c.seq[tick % c.seq.length] : 0;
        if (f === cv.last) return;
        cv.last = f;
        g.clearRect(0, 0, cv.width, cv.height);
        const put = () => g.drawImage(t.img, f % c.cols * c.w, Math.trunc(f / c.cols) * c.h, c.w, c.h, 0, 0, cv.width, cv.height);
        put();
        if (e.tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = e.tint; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'destination-in'; put(); g.globalCompositeOperation = 'source-over'; }
      };
      cv.frame(0);
      box.replaceChildren(cv);
      return;
    }
    const img = new Image();
    if (e.pack != null) {
      const u = URL.createObjectURL(await Biblioteca.blob(e));
      img.onload = () => { if (Math.max(img.naturalWidth, img.naturalHeight) > 64) img.style.imageRendering = 'auto'; else if (Math.max(img.naturalWidth, img.naturalHeight) < 40) img.style[img.naturalWidth >= img.naturalHeight ? 'width' : 'height'] = '40px'; URL.revokeObjectURL(u); };
      img.src = u;
    } else if (e.file) {
      img.onload = () => { if (Math.max(img.naturalWidth, img.naturalHeight) < 40) img.style[img.naturalWidth >= img.naturalHeight ? 'width' : 'height'] = '40px'; };
      img.src = await this.url(e.file);
    } else {
      const u = thumbOf(e.raw);
      if (!u) return;
      img.src = u;
    }
    img.draggable = false;
    box.replaceChildren(img);
  },
  cell(e) {
    const b = document.createElement('button');
    b.className = 'el';
    b.draggable = true;
    b.title = e.pack != null ? `${e.name}\n${tr(e.group)}` : `${e.name}\n${e.raw}`;
    b.innerHTML = `${e.strip ? '<i class="play">▶</i>' : ''}<span class="pic"></span><span class="cap">${esc(e.name)}</span>${e.own ? `<i class="x" title="${tr('Eliminar')}">×</i>` : ''}`;
    b.el = e;
    return b;
  },
  mine() {
    return [...Own.images].map(([slug, o]) => ({ raw: `[img=${BL.OWN}${slug}]`, id: slug, name: slug, cat: 'mias', group: o.frames > 1 ? 'Animadas' : 'Imágenes', hay: plain(slug), own: o, strip: o.frames > 1 }));
  },
  /** Draws the open category, or the search results of all of them. */
  fill() {
    if (!this.open() || !Fonts.ready) return;
    const q = plain($('libSearch').value).split(/\s+/).filter(Boolean), box = $('libList'), MAX = 400;
    const ok = e => !V.pickImgOnly || !V.pickFor || e.raw.startsWith('[img=');
    let list = [...this.mine(), ...this.all, ...Biblioteca.entries].filter(e => ok(e) && (q.length ? e.cat !== 'animados' && q.every(w => e.hay.includes(w)) : e.cat === this.cat));
    if (q.length) {
      const all = q.join(' '), id = q.join('_');
      const rank = e => plain(e.name) === all || e.id === id ? 0 : plain(e.name).startsWith(all) || e.id.startsWith(id) ? 1 : 2;
      list = list.map((e, i) => [rank(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    }
    const total = list.length, sections = [...this.CATS, ...Biblioteca.sections], cats = new Map(sections.map(c => [c[0], c[1]]));
    $('libTitle').textContent = q.length ? tr(`Resultados (${total})`) : `${tr(sections.find(c => c[0] === this.cat)[1])}${total ? ` (${total})` : ''}`;
    document.querySelectorAll('#libTabs button').forEach(b => b.classList.toggle('on', !q.length && b.dataset.cat === this.cat));
    if (q.length) list = list.slice(0, MAX);
    const groups = new Map();
    for (const e of list) { const k = q.length ? cats.get(e.cat) : e.group; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    const order = q.length ? [...groups] : this.cat === 'objetos' || this.cat === 'bloques' || this.cat === 'caras'
      ? (this.cat === 'objetos' ? ITEM_GROUPS : BLOCK_GROUPS).map(g => [g[0], groups.get(g[0])]).filter(g => g[1]).sort((a, b) => this.weight(a[0]) - this.weight(b[0]))
      : this.cat === 'criaturas' || this.cat === 'particulas' ? [...groups].sort((a, b) => (b[0] === 'Animadas') - (a[0] === 'Animadas') || tr(a[0]).localeCompare(tr(b[0]), Lang.cur)) : [...groups];
    if (this.seen) this.seen.disconnect();
    this.seen = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { this.seen.unobserve(x.target); this.paint(x.target, x.target.el); } }), { root: box, rootMargin: '200px' });
    box.replaceChildren();
    const note = s => { const d = document.createElement('div'); d.className = 'note'; d.innerHTML = s; box.append(d); };
    if (!q.length && this.cat === 'mias' && !total) note('PNG, JPG, WebP, GIF, AVIF, BMP, SVG');
    if (!total && (q.length || this.cat !== 'mias')) note(tr('Sin resultados.'));
    const own = !q.length && Biblioteca.sections.find(s => s[0] === this.cat), folds = own && order.length > 1;
    for (const [title, els] of order) {
      const h = document.createElement('h5'), g = document.createElement('div'), key = this.cat + '/' + title;
      g.className = 'elgrid';
      const full = () => { for (const e of els) { const b = this.cell(e); g.append(b); this.seen.observe(b); } };
      if (folds) {
        h.className = 'fold';
        const paint = () => { h.innerHTML = `<button aria-expanded="${this.unfolded.has(key)}"><svg class="i"><use href="#i-down"/></svg><span>${esc(tr(title))}</span><small>${els.length}</small></button>`; };
        paint();
        h.onclick = () => {
          if (this.unfolded.delete(key)) g.replaceChildren(); else { this.unfolded.add(key); full(); }
          h.firstChild.setAttribute('aria-expanded', this.unfolded.has(key));
          if (h.offsetTop < box.scrollTop) box.scrollTop = h.offsetTop;
        };
        if (this.unfolded.has(key)) full();
      } else { h.innerHTML = `${esc(tr(title))} <small>${els.length}</small>`; full(); }
      box.append(h, g);
    }
    if (q.length && total > MAX) note(tr(`${MAX} de ${total}`));
    box.scrollTop = 0;
  },
  /** Groups people look for first go first; frames and technical ones last. */
  weight: g => /fotogramas|técnicos|Rotura/.test(g) ? 9 : /^(Huevos|Moldes|Fragmentos)/.test(g) ? 5 : /^Otros/.test(g) ? 8 : 1,

  // ---- open / pick
  open: () => document.querySelector('main').classList.contains('lib'),
  setOpen(on) {
    document.querySelector('main').classList.toggle('lib', on);
    document.querySelector('#toolbar [data-cmd=img]').classList.toggle('on', on);
    $('bLib').classList.toggle('on', on);
    $('bLib').setAttribute('aria-pressed', on);
    this.place();
    try { localStorage.setItem('booklab.lib', on ? '1' : ''); } catch (e) { /* ignore */ }
    if (on) this.fill(); else this.cancelPick();
    draw(true);
  },
  /** Floats over the preview, under its bar: the page buttons stay within reach. */
  place() { $('lib').style.setProperty('--lib-top', Math.round($('stage').parentElement.getBoundingClientRect().top + 8) + 'px'); },
  toggle() { this.setOpen(!this.open()); if (this.open()) $('libSearch').focus({ preventScroll: true }); },
  show(cat) { this.cat = cat; $('libSearch').value = ''; if (this.open()) this.fill(); else this.setOpen(true); },
  /** Asks for a picture (V.pickFor receives it). */
  pick(msg) {
    $('libPick').classList.add('show');
    $('libPick').firstElementChild.textContent = tr(msg);
    if (this.open()) this.fill(); else this.setOpen(true);
    $('libSearch').focus({ preventScroll: true });
    $('libSearch').select();
  },
  cancelPick() {
    if (!V.pickFor) return;
    V.pickFor = null; V.pickImgOnly = false;
    $('libPick').classList.remove('show');
    this.fill();
  },
  /** A picture was chosen: goes to who asked for it, or where the caret is. */
  choose(raw) {
    if (V.pickFor) {
      const f = V.pickFor;
      V.pickFor = null; V.pickImgOnly = false;
      $('libPick').classList.remove('show');
      f(raw);
      return;
    }
    closePops();
    restoreSel();
    insertBb(raw, false);        // mobs and models too: several can share a line, side by side
    saveSel();
  },
  /** Sheets larger than a font glyph can be (256 px) go in as a reduced copy, like a picture of the author. */
  take(e) { return Tabs.hold(() => this.takeNow(e)); },
  async takeNow(e) {
    if (e.pack != null) {
      try { await importFiles([await Biblioteca.file(e)], true); } catch (x) { toast(`Error al abrir la imagen: ${x.message}`); }
      return;
    }
    if (e.file && !e.mob) {
      const t = await Fonts.texture(`minecraft:${e.file}.png`), c = t && Dyn.cell('minecraft:' + e.file, t.w, t.h);
      if (c && (c.w > 256 || c.h > 256)) {
        await importFiles([new File([await Fonts.client.bytes(`assets/minecraft/textures/${e.file}.png`)], e.id.replace(/^.*\//, '') + '.png', { type: 'image/png' })], true);
        return;
      }
    }
    this.choose(e.raw);
  },
  tabs() {
    $('libTabs').innerHTML = this.CATS.map(([k, t, i]) => `<button data-cat="${k}" title="${t}">${i[0] === '#' ? `<svg class="i"><use href="${i}"/></svg>` : `<img data-tex="${i}" alt="">`}</button>`).join('') + (Biblioteca.sections.length ? '<b>Biblioteca</b>' + Biblioteca.sections.map(([k, t, i]) => `<button data-cat="${k}" title="${esc(t)}"><img src="${i}" alt="" class="soft"></button>`).join('') : '');
    Lang.adopt($('libTabs'));
  },
  init() {
    this.tabs();
    $('libTabs').onclick = e => { const b = e.target.closest('button'); if (b) { $('libSearch').value = ''; this.cat = b.dataset.cat; this.fill(); } };
    let timer = 0;
    $('libSearch').oninput = () => { clearTimeout(timer); timer = setTimeout(() => this.fill(), 90); };
    $('libSearch').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('libList').querySelector('.el'); if (b) this.take(b.el); } };
    $('libClose').onclick = () => this.setOpen(false);
    $('bLib').onmousedown = e => { e.preventDefault(); if (!V.pickFor && !$('lib').contains(document.activeElement)) saveSel(); };
    $('bLib').onclick = () => this.toggle();
    addEventListener('resize', () => this.place());
    $('libPick').lastElementChild.onclick = () => this.cancelPick();
    $('libUpload').onclick = () => $('libFile').click();
    $('libFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; importFiles(f, false); };
    // the caret of the page is remembered before the panel takes the keyboard
    $('lib').addEventListener('mousedown', () => {
      const a = document.activeElement;
      if (!V.pickFor && a && (a === UI.src || V.sheet.contains(a) || a === V.sheet)) saveSel();
    }, true);
    const list = $('libList');
    list.addEventListener('click', e => {
      const b = e.target.closest('.el');
      if (!b) return;
      if (e.target.closest('.x')) {
        const used = UI.src.value.includes(BL.OWN + b.el.id);
        if (used && !confirm(tr(`${b.el.id} está en uso. ¿Eliminar?`))) return;
        Own.images.delete(b.el.id);
        Tabs.mark(true);
        Own.changed();
        return;
      }
      this.take(b.el);
    });
    list.addEventListener('dragstart', e => {
      const b = e.target.closest('.el');
      if (!b) return;
      this.dragging = b.el.pack != null ? b.el : b.el.raw;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', b.el.pack != null ? b.el.name : b.el.raw);
      const p = b.querySelector('.pic');
      e.dataTransfer.setDragImage(p, 20, 20);
    });
    list.addEventListener('dragend', () => { this.dragging = null; });
    setInterval(() => {
      if (!this.open() || document.hidden) return;
      const t = Math.floor(Date.now() / 50), r = list.getBoundingClientRect();
      list.querySelectorAll('canvas').forEach(c => { const b = c.getBoundingClientRect(); if (c.frame && b.bottom > r.top && b.top < r.bottom) c.frame(t); });
    }, 50);
  },
  /** Once the textures are there. */
  async ready() {
    this.names = JSON.parse($('mcNames').textContent);
    this.build();
    await Biblioteca.ready();
    if (Biblioteca.sections.length) { this.tabs(); }
    for (const i of document.querySelectorAll('#libTabs img[data-tex]')) {
      const id = i.dataset.tex;
      if (!Inv.has(id)) { i.src = await this.url(id); continue; }
      for (const f of Inv.textures(id)) await Fonts.texture(f + '.png');
      i.src = URL.createObjectURL(await Dyn.tex(Inv.ID + id).img.convertToBlob());
      i.style.imageRendering = 'auto';
    }
    this.fill();
  },
};

// ------------------------------------------------------------------------------------------------- .bookui package
/** Everything the book can draw: {textures: Set of game files, images: Set of slugs}. Same walk as the plugin's PackBuilder. */
async function bookUses() {
  const s = UI.script, used = new Map(), whole = new Set(), keep = BL.D.vanillaIcons;
  const walk = (c, font) => {
    if (typeof c === 'string') return;
    font = c.font || font;
    if (font && c.text) { if (!used.has(font)) used.set(font, new Set()); for (const ch of c.text) used.get(font).add(ch.codePointAt(0)); }
    if (c.hover && c.hover.action === 'show_text') walk(typeof c.hover.value === 'string' ? { text: c.hover.value } : c.hover.value, null);
    for (const k of c.children || c.extra || []) walk(k, font);
  };
  const shared = [...s.macros.values()].join('\n');
  const states = body => {
    const names = [...new Set([...(body + '\n' + shared).matchAll(/\b(?:on|off|var)="?([\w-]+)/g)].map(m => m[1]))], out = [new Map(s.vars)];
    const add = f => { const v = new Map(s.vars); names.forEach((n, i) => { const x = f(n, i); if (x !== undefined) v.set(n, x); }); out.push(v); };
    if (names.length <= 6) { if (names.length) for (let b = 0; b < 1 << names.length; b++) add((n, i) => (b >> i & 1) === 1); }
    else { add(() => true); add(() => false); names.forEach(k => add(n => n === k ? !(s.vars.get(n) ?? false) : undefined)); }
    return out;
  };
  const out = { textures: new Set(), images: new Set() };
  // icons: auto | custom changes with the server: both ways go in
  for (const vanilla of [true, false]) {
    BL.D.vanillaIcons = vanilla;
    Dyn.reset();
    for (let again = true; again;) {
      used.clear();
      for (const dialog of [true, false]) {
        const nums = s.numbers(dialog);
        for (const p of s.pages) {
          if (!s.cond(p.cond, dialog, s.vars)) continue;
          for (const v of states(p.body)) for (let at = 0, end = 0; at <= end; at++) {
            const ctx = BL.context(dialog, v, nums, 0, 0);
            ctx.search = { query: '', scroll: at };
            s.render(p, ctx, 0).lines.forEach(l => walk(l, null));
            end = ctx.searchEnd;
          }
        }
      }
      again = Dyn.pending.size > 0;
      while (await Dyn.load()) { /* loaded: draw again */ }
    }
    for (const f of [...used.keys(), ...whole]) {
      const font = Fonts.fonts.get(f);
      if (!font || !f.startsWith('bookui:')) continue;
      const files = whole.has(f) || /^bookui:(skin_|model_|glint|box|count_)/.test(f) ? [...font.files] : [...(used.get(f) || [])].flatMap(cp => { const g = font.glyphs.get(cp) || {}; return g.id ? Dyn.files(g.id) : g.file || []; });
      for (const x of files) {
        const own = /^bookui:own\/(.+)\.png$/.exec(x);
        if (own) out.images.add(own[1]);
        else if (x.startsWith('minecraft:') && !x.startsWith('minecraft:font/')) out.textures.add(x.slice(10));
      }
    }
  }
  for (const n of Dyn.flats) out.textures.add('inventory/' + n);
  BL.D.vanillaIcons = keep;
  Dyn.reset(); renderCache.clear(); V.thumbs.clear();
  return out;
}

const Package = {
  async write() {
    const info = JSON.parse($('mcInfo').textContent), uses = await bookUses(), images = {}, files = [];
    for (const slug of [...uses.images].sort()) {
      const { w, h, cols, frames, seq, png } = Own.images.get(slug);
      images[slug] = frames > 1 ? { w, h, cols, frames, seq } : { w, h, cols, frames };
      files.push([`images/${slug}.png`, png]);
    }
    const jsons = new Map();
    for (const t of [...uses.textures].filter(x => x.startsWith('inventory/'))) for (const [p, o] of Inv.json(t.slice(10))) jsons.set(p, o);
    for (const [p, o] of jsons) files.push([`assets/minecraft/${p}`, new TextEncoder().encode(JSON.stringify(o))]);
    for (const t of [...uses.textures].filter(x => !x.startsWith('inventory/')).sort()) for (const p of [`assets/minecraft/textures/${t}`, `assets/minecraft/textures/${t}.mcmeta`]) {
      const b = p.startsWith('assets/minecraft/textures/entity3d/') ? p.endsWith('.png') ? await Ent.png(t) : null : await Fonts.client.bytes(p);
      if (b) files.push([p, b]);
    }
    const enc = new TextEncoder();
    const manifest = { format: 1, name: UI.fileName.replace(/\.[^.]+$/, ''), game: info.version, resource: info.resource, images };
    return { blob: Zip.write([['manifest.json', enc.encode(JSON.stringify(manifest, null, 1))], ['book.bb', enc.encode(UI.src.value)], ...files]),
      images: uses.images.size, textures: uses.textures.size };
  },
  /** {text, images: Map} of a .bookui. */
  async read(buf) {
    const zip = Zip.open(buf), mf = await zip.text('manifest.json'), text = await zip.text('book.bb');
    if (!mf || text == null) throw new Error('no es un libro de BookUI');
    const m = JSON.parse(mf), images = new Map();
    if (m.format !== 1) throw new Error('lo hizo una versión más nueva del editor');
    for (const [slug, o] of Object.entries(m.images || {})) {
      const png = await zip.bytes(`images/${slug}.png`);
      if (png && /^[a-z0-9_-]{1,64}$/.test(slug)) images.set(slug, { w: o.w, h: o.h, cols: o.cols, frames: o.frames, seq: o.frames > 1 ? o.seq : null, png: png.slice() });
    }
    return { text, images };
  },
};
