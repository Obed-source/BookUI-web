---
name: bookui-bb
description: Write, edit and debug BookUI books (.bb BBCode for the Minecraft plugin BookUI (Spigot, Paper, Purpur, Folia) and its web editor). Use for any book/guide/menu page with text styles, colors, links, buttons, hovers, item/block icons, GIFs, glint, animations, inventories, crafting and all workstation GUIs (anvil, enchanting, furnace, brewing, smithing, stonecutter, grindstone, crafter, hopper), tables, progress bars, advancement frames and toasts, tabs, toggles, variables, [if]/[else] conditions, placeholders, macros.
---

# BookUI BB (`.bb`) spec for code generation

Output = plain `.bb` text. User pastes it in the editor's Code mode or saves it to `plugins/BookUI/books/<id>.bb` -> `/bookui reload` -> `/bookui open <id>`.
A book = fixed-size pages, pixel layout, vanilla font. Most errors = not counting px/lines. Do the math (§2) before output.

**Ref files** (same folder; names are exhaustive, don't invent):

| File | Has | How |
|---|---|---|
| `references/items.md` | all item/block ids | grep or read |
| `references/textures.md` | all game textures by path + size + frames (paintings, effects, particles, HUD, GUI, block faces) | grep |

No file access? Use vanilla ids you are sure of + names in §9.

Abbrev: px=pixels, ln=page lines (9 px each), W=page width, attr=attribute, def=default, D=Dialog edition, B=Book edition, req=required.

---

## 1. Hard rules

1. 1 source line = 1 page line. Never break a sentence over 2 source lines (exc. inside `[p]`). Too-wide text auto-wraps at last space -> costs +1 ln.
2. Page limits. Overflow is NOT drawn:

   | Ed. | W | ln | What | Client |
   |---|---|---|---|---|
   | D (dialog) | **128 px** | **19** | double page, animated, live data | Spigot 1.21.6+ or Paper/Purpur/Folia 1.21.7+ & player 1.21.6+ |
   | B (book) | **114 px** | **14** | vanilla written book, static | everyone else (1.20.6+) |

   Same source renders in BOTH. Either fit 114x14, or branch with `[if dialog]`/`[if book]` (§7).
3. Line height = tallest element on it, `ceil(h/9)` ln. Next source line starts below it.
4. Blank source line = blank page line (trailing ones ignored).
5. Container tag alone on its line (`[center]`, `[/center]`, `[if ..]`, `[else]`, `[/if]`, `[link ..]`, `[next]`...) costs 0 ln. Exc.: closing tags of block elements end their own line: `[/p] [/cols] [/table] [/pics] [/tabs] [/search] [/h1] [/h2] [/big] [/grad]`, `[/inv]`, `[/craft]`, all workstations.
6. All lowercase (`[page] [define] [use]` req it). `[tag=value attr=value flag]`. Value with space, `]` or `"` -> double quotes. In quotes: `\"` = quote, `\n` = newline.
7. Close all, reverse order. Self-closing (never close): `img frame sp to br hr clear bar skin model sprite rule toprule fill cell tallcell sides toggle tooltip row leader else next r use`.
8. Unknown `[word]` = literal text. Literal known tag: `\[b]`. `//` at line start = comment.
9. Never invent picture names, page ids or macro names.
10. Visual only: no storage, mob detection, input fields, sliders, timers or code. Server logic = commands (`cmd=`) or plugin actions (`action=`).
11. Valid is not enough: every page also follows §17 (space, size, relevance) and §18 (motion).
12. Def look = parchment (light). Use dark/earthy ink colors; no `white yellow aqua` text on page (OK in hovers, black toast, table header).

---

## 2. Metrics

Char width in px, incl. 1 px gap (bold: +1 each):

| px | chars |
|---|---|
| 2 | `! ' , . : ; i \| ¡ ·` |
| 3 | `` ` l í ì ‘ ’ • `` |
| 4 | space `" ( ) * I [ ] t { } Í î ï` |
| 5 | `< > f k ° “ ” ª º ●` |
| 6 | all other A-Z a-z 0-9, `# $ % & + - / = ? \ ^ _ ¿ ○ ■ □ ▲ ▼ ◆ ♥ ♦ ♪ ↑ ↓ ± × ÷ £ § ß`, other accented letters |
| 7 | `@ ~ « » – ✔ ✘ €` |
| 8 | `… ★ ☆ → ← ½ © ☠ ⚔ ☂` |
| 9 | `— ™ ⛏ ☀` |
| NO glyph width, avoid | `► ◄ ✦ ✧ ✨ ✓ ✗`, emoji |

Quick est.: avg 5.5 px/char -> B ~20 chars/line (~17 bold), D ~23 (~19 bold).
`[h1]`/`[big]` = 2x width: 11-13 px/char -> max ~10 chars B, ~11 D.

B only: a page's JSON must be <= 32767 chars, else the page is refused. Cost approx: text line 0.2-0.5k; slot S 0.6k, M 1-1.6k, L 2k (+0.8k with hover); `[inv]` 4 M slots 6.5k; `[craft]`/`[crafter]` 16k; stonecutter 9k; enchant 9k; other stations 5-7k; table 4x3 3.6k; bar 0.4k; frame 0.5k; toast 1.3k. -> max ONE `[craft]`/`[crafter]` or ~18 M / ~40 S slots per B page; put more inside `[if dialog]`.

---

## 3. File structure

```bb
// comment
[book title="Guide" author="Staff" lang=en]
[var sound=on pvp=off]
[colors gold1=#B07A12 ruby=#B3261E]
[define stat][img={i} size=8][sp=3]{n}[right][b]{v}[/b][/right][/define]

[page id=cover]
[h1]Guide[/h1]
[center][link page=stats]Open[/link][/center]

[page id=stats]
[use=stat i=icon_heart n=Health v=20]
[use=stat i=diamond_sword n="Base damage" v=7]
```

| Header (outside pages, each on 1 line) | Effect |
|---|---|
| `[book title= author= lang=en\|es]` | item title/author. `lang` = words the plugin writes itself (`[YES]`/`[SÍ]`, `Cost:`/`Coste:`). def en |
| `[var name=on\|off ...]` | per-player booleans + initial value. Undeclared = off. Kept in memory until server restart |
| `[colors name=#RRGGBB ...]` | custom names for any color attr |
| `[define name]...[/define]` | macro (§8), 1 line or multi-line |

`[page]` alone on its line; attrs:

| Attr | Effect |
|---|---|
| `id=x` | req to link to it. No spaces |
| `if=dialog` / `if=book` | page only in that ed. (any §7 condition; vars use their initial value). Quote if several terms |
| `hidden` | no page number, not reachable by turning pages; open with `show=x` |

Same id allowed on 2 pages if their `if` differ: each ed. uses its own. Page numbers are per ed. Text before 1st `[page]` = error.
D shows 2 pages side by side: 1-2, 3-4... -> pair related pages (odd=left, even=right).

---

## 4. Text

| Code | Result |
|---|---|
| `[b] [i] [u] [s]` | bold, italic, underline, strike |
| `[obf]x[/obf]` | scrambling chars (&k) |
| `[r]` | reset style (&r) until the enclosing tag closes; keeps click+hover |
| `[color=X]x[/color]` | color |
| `[grad=#A00000,#E0A020]x[/grad]` | per-letter gradient, plain text only inside |
| `[h1 color=]x[/h1]` | 2x letters, auto-centered, 2 ln. Plain text only |
| `[big color=]x[/big]` | 2x letters, inline, 2 ln. Plain text only |
| `[h2 color= line=]x[/h2]` | SPACED CAPS + accent underline (`line`=its color), auto-centered, 1 ln. Plain text only |
| `[h3 color=]x[/h3]` | bold ink heading, 1 ln |

`[h1]`/`[big]`: ASCII only. NO accents/ñ/¿/¡ -> use `[h2]`/`[h3]`.
Plain text only = nested styles/imgs are dropped (`[if]` and placeholders OK).

**Colors** (any color attr): `#RRGGBB`, `#RGB`, `[colors]` names, `none`, MC 16 (`black dark_blue dark_green dark_aqua dark_red dark_purple gold gray dark_gray blue green aqua red light_purple yellow white`), palette:
`ink #2B2B2B`(def text) `muted #6B6B6B` `title #5B2C06` `heading #7A4A12` `accent #B5651D` `link #1565C0` `tab #1F4E8C` `faded #9A9A9A` `ok #2E7D32` `bad #C62828` `warn #E65100` `demo #C2185B` `border #5A3A1E` `head #3B2A1E` `light #F1E6C8` `mid #E2D0A6` `idle #D6C29A`.

---

## 5. Layout

| Code | Effect |
|---|---|
| `[center]..[/center]` | centers each line inside; wraps text, imgs, inventories, many lines |
| `[right]..[/right]` at line start | right-aligns whole line(s) |
| `text[right]12[/right]` | mid-line: content ends at right edge. `[right=3]` 3 px from edge; `[right at=60]` ends at col 60 |
| `[to=60]` / `[to=-30]` | cursor to col 60 px / 30 px from right edge |
| `[sp=4]` / `[sp=-2]` | exact horizontal px; negative = back (overlap) |
| `[br]` / `[br=2]` | N blank lines after this line |
| `[row=10]` | line start only: jump to page row 10 (0-based) |
| `[hr]` | ornament divider, centered, 1 ln |
| `[leader=-20 color=faded]` | dot leader `. . .` up to col (neg = from right) |
| `[p x= w= align=left\|center\|right]..[/p]` | auto-wrapped paragraph; source newlines inside = spaces. `x` start col, `w` width (neg = W-N). Inside only: `b i u s obf r color hover link url if`. NO img/sp/br |
| `[cols=2]A[next]B[/cols]` | equal columns (B 57 px, D 64 px each for 2), own lines each. N cols = N-1 `[next]` |
| `[box=40 align=center]..[/box]` | fixed 40 px inline box, content aligned in it |
| `[back]..[/back]` | draw, then cursor returns to start (overlay next thing on top) |
| `side` attr + `[clear]` | text beside a picture, see below |

Index line: `[link page=x color=ink]Name[leader=-16 color=faded][right]7[/right][/link]`

**Text beside picture**: on `[img] [frame] [skin] [model] [inv] [craft]`/stations:
- `side` -> picture left, following source lines run on its right for its height. `side=N` gap px (def 3).
- `side=left` -> picture at right edge, text on its left. `gap=N`.
- `[clear]` -> stop; next content goes below picture.
- Leave >=30 px for text. Not in table cells.
- w/o `side`: only same-source-line text sits beside it (top-aligned).
- `float` = picture reserves no lines (next lines overlap it).

```bb
[img=zombie_spawn_egg size=32 side]Hostile.
Spawns at
night.
[clear]
Below the picture.
```

---

## 6. Links, buttons, hovers, toggles

Click attrs, 1 per element. Work on `[link] [img] [frame] [skin] [model] [toggle]` and tab `[link]`s; `[url=..]` = short for `[link url=..]`:

| Attr | Does |
|---|---|
| `page=id` or `page=3` | go to page |
| `show=id` | open a page, `hidden` ones too (popups, details) |
| `cmd="/spawn"` | player runs command (keep `/`) |
| `suggest="/msg "` | DON'T USE: Minecraft ignores it in books and dialogs (no chat box). Use `cmd`, or `copy` |
| `copy="text"` | to clipboard |
| `url=https://...` | open web, client asks first. http/https only |
| `action=close` / `open` | close book / open at 1st page |
| `action=toggle:var` | flip var, redraw |
| `action=show:id` | = `show=id` |
| `action="myplugin_buy:sword"` | custom server action `name:argument`, registered by a plugin via API |

Link text = `link` color; `color=X` changes, `color=none` keeps current style. Slots in inventories/stations: hover only, NO click.
Clickable picture: put attrs ON the `[img]`, not a wrapping `[link]` (attrs make its full height clickable).

**Buttons**: styled text link `[link page=x][b]« Back »[/b][/link]`; picture button `[img=.. cmd=..]`; `[tabs style=buttons]` (§12); frame button `[frame=goal icon=.. page=..]`.

**Hover**: `hover="..."` on any of the above, or `[hover="..."]text[/hover]`, or real item tooltip `[hover item=minecraft:diamond_sword]text[/hover]`.
- Inside allowed: `b i u s obf r color grad img frame sp br if`, `\n`. Not: links, tables, inventories, bars.
- Dark bg: use light colors (`gold gray aqua green red light_purple yellow white`). No color = light gray. Avoid dark #hex, `ok`, `bad`, `head`.
- Auto-wraps at 160 px (~28 chars).
- Img in hover: any name, `size=`, `anim`, `*`, GIFs move. An opening icon >9 px and <=32 px wide indents all lines beside it.
- Reuse: `hover=@name` = body of `[define name]`.
- Std lore pattern:

```bb
[img=diamond_sword* size=24 hover="[img=diamond_sword size=16][b][color=gold]Fang[/color][/b]\n[color=gray]Rarity: Epic[/color]\n[color=aqua]+12 damage[/color]"]
[link cmd="/kit daily" hover="[color=yellow]Click[/color] to claim"]Daily kit[/link]
```

**Toggle**: `[toggle var=x]` draws `[YES]`/`[NO]` at right edge; click flips var x. `[toggle=on]` w/o `var` = static. Accepts `hover=` + click attrs (override the flip). Any element can flip: `[img=lever action=toggle:x]`.

```bb
[var pvp=off]
[page id=settings]
PvP[toggle var=pvp hover="[color=gray]Click to change[/color]"]
[if on=pvp][color=bad]You can be attacked[/color][else][color=ok]You are safe[/color][/if]
```

---

## 7. Conditions `[if]`

`[if COND]..[else]..[/if]`; `[else]` optional; nestable; inline or multi-line; works in pages, hovers, macros, table rows, slots, `[p]`, `[tabs]`, titles.

| Term | True when |
|---|---|
| `dialog` / `book` | edition |
| `on=var` / `off=var` | var state |
| `a=b` / `a!=b` | text equal / not (case-sens.) |
| `a>=b a<=b a>b a<b` | numeric (`1,250`, `85%` OK); non-number = false |
| `sprites` | server 1.21.9+ |

- Terms split by space = AND. `!term` = NOT. No OR -> nest, or repeat the block per case.
- No spaces around operators, no quotes. Spaces in a placeholder value become `_`: `[if %player_world%=the_end]`.
- No else-if: nest in `[else]`.

```bb
[if dialog on=sound]Both true[/if]
[if %player_level%>=30]
[color=ok]Unlocked[/color]
[else]
[color=muted]Needs level 30 (you: %player_level%)[/color]
[/if]
```

**Placeholders** `%name_with_underscore%`: text, hovers, `cmd=`, bar values, conditions. NOT for picture names (branch with `[if]`).
Built-in: `player_name player_displayname player_level player_exp`(0-100) `player_health player_food_level player_world player_ping player_x player_y player_z server_online server_max_players`. With PlaceholderAPI: all of its own. Unknown = printed as is.
D refreshes live (def 2 s); B = value at open. Width varies: leave room, right-align numbers. Checks/editor assume `100`.

---

## 8. Macros

`[define name]body[/define]` + `[use=name key=value k2="two words"]` -> `{key}` replaced. Names: letters, digits, `_`, `-`.
- Body may hold any tags, many lines, other `[use]` (max depth 10). OK inside attrs: `hover="[use=tip]"`.
- A `[use]` value can't contain `"`. Values with tags: ok if quoted w/o inner quotes.
- Unset `{key}` stays literal -> always pass all keys. A `[use]` with an unquoted spaced value breaks.
- Use for every repeated row: shorter, consistent, fewer errors.

---

## 9. Pictures `[img=NAME attrs]`

### Names

| Kind | Syntax | Notes |
|---|---|---|
| Item / block | `diamond`, `oak_stairs` | vanilla id, no `minecraft:`. As in inventory: blocks 3D (stairs, chests, beds, heads, banners too). 16 px |
| Texture by path | `painting/earth`, `mob_effect/speed`, `gui/sprites/hud/heart/full`, `block/lava_still` | any in textures.md. `block/x` = flat face. Native size, shrunk to fit 100x64 |
| Mob in 3D | `entity/creeper/creeper`, `entity/wolf/wolf` | any `entity/..` texture in textures.md, folded over its model. 48 px high, `size=` changes it. Only from the editor's `.bookui` export: a loose `.bb` shows the flat sheet |
| Particle series | `particle/big_smoke anim` | no number = whole animation; `particle/big_smoke_4` = 1 frame |
| Author's picture/GIF | `own/NAME` | (= `propia/NAME`) only names the USER gave you; req `.bookui` export (§14) |
| 8 px icons | `icon_heart icon_check icon_cross icon_sword icon_boot icon_shield icon_star icon_map icon_chest icon_eye icon_lock icon_clock icon_pin icon_gold` | 8-10 px wide, 1 ln, inline w/ text |
| Shortcuts | `totem` (32 px), `earth fire water wind` (32x32 paintings), `sunset sea pool courbet` (32x16), `craft_arrow` (20x18), `divider` | |

Traps: all bottles (water, awkward, any brewed potion) = `potion`; there is NO `water_bottle`, `awkward_potion`...: tell them apart with `hover`. Gray textures need `tint=`: `block/oak_leaves block/vine block/short_grass block/fern block/lily_pad` (green), `block/redstone_dust_dot` (red). Fire, kelp, seagrass, sculk, lava already have color. `book` = ENCHANTED book, plain one = `item/book`. `enchanted_book` is 32 px w/o `size`. `fire`/`water` = paintings, not blocks -> `block/fire_0`, `water_bucket`. No mob pictures by bare id (`creeper`): use `entity/..`, `X_spawn_egg`, heads (`creeper_head zombie_head skeleton_skull piglin_head dragon_head player_head`) or ask the user for a picture (`own/`).

### Attrs

| Attr | Effect |
|---|---|
| `size=` | height px: `8 16 24 32 48 64` only. `own/`: any int 8-160 |
| `*` after name | enchant glint, animated: `[img=bow*]`. Square game textures; not `own/`. ~1 MB of pack per distinct item+size: few |
| `anim` | play a game animated texture (see `~N` in refs): `block/lava_still block/water_still block/fire_0 block/campfire_fire magma_block prismarine sea_lantern sculk command_block`... |
| `still` | freeze an `own/` GIF (GIFs play by def) |
| `tint=X` | multiply by color. Needed for white particles; gray `tint=#6E6E78` = disabled look |
| `count=1..999` | stack number, overlay bottom-right. Not in tables |
| `side`/`side=left`/`gap`/`float` | §5 |
| `hover` + click attrs | §6 |
| `obf` | 8 px icons only: scrambles |

Size -> ln (approx. width = height for items): 8->1, 16->2, 24->3, 32->4, 48->6, 64->8.
A picture that does not fit in the rest of the line goes to the next one. Row of imgs: `[center][img=a][sp=6][img=b][sp=6][img=c][/center]`; sum of widths <= W. Reuse few sizes (each = pack bytes).

### More picture tags
- `[pics gap=6 block=center rows=left hover=none]totem earth diamond*[/pics]`: auto-flow row(s), native sizes; `block`/`rows` = `left|center|right`; hover shows names unless `none`.
- `[skin=NAME]` flat mob: `creeper`(24 px,10 ln) `piglin`(60,12) `creeper_mini`(8,4) `piglin_mini`(20,5) `skeleton_mini`(12,5) `zombie_mini`(16,5). Fixed size.
- `[model=NAME]` 3D mob: `blaze`(74 px,10 ln; `anim`, `frame=N`) `creeper3d`(48,12) `zombie`(77,13) `zombie3d`(56,12). Fixed size.
- Legacy portraits `allay_63 piglin_63 warden_63` (63 px,7 ln), `allay_36 piglin_36 warden_36` (36 px,4 ln), `head_allay head_piglin head_warden head_enderman head_breeze head_creeper` (8 px).
  Skins, models, portraits are placeholders due for replacement: only if user asks.
- `[sprite=item/diamond atlas=minecraft:items w=9]`: vanilla object sprite, 1.21.9+; prefer `[img]`.

---

## 10. Inventories and workstations

**Slot tokens** (all of them), space-separated, row order: `diamond` · `bow*` (glint) · `magma_block~` (anim) · `-` or `.` (empty) · full form `[img=ID* count=16 hover="..."]`.
- Slot takes only name, `*`, `anim`, `still`, `count`, `hover`. No size/tint/click.
- No `hover` -> shows item name. `own/` pictures ONLY as `[img=own/x]` in slots (or after a space).
- `->` precedes the result, where one exists.
- Write each on ONE source line; wrap in `[center]..[/center]`.
- **Pick the size**: biggest that fits the edition. D: `m` always, `l` for `[inv]` <= 4 cols. `s` is a fallback for B or a second station on the page; in D it looks tiny. Usual: `[if dialog][inv cols=4 rows=2 size=l]..[/inv][else][inv cols=4 rows=2]..[/inv][/if]`.
- Common attrs: `size=s|m` (`l` only `[inv]`), `frame=none` (no slot bg), `side`, `gap`, `x=N`.
- Too big for page rest -> auto-drawn smaller; not even S fits -> dropped + warning.
- What follows on the same line goes below it.

### `[inv cols= rows= size=s|m|l]..[/inv]`
| size | slot px | ln/row | item px | max cols B / D |
|---|---|---|---|---|
| s | 9 | 1 | 8 | 12 / 14 |
| m (def) | 18 | 2 | 16 | 6 / 7 |
| l | 27 | 3 | 24 | 4 / 4 |

9-col chest = `size=s`: `[inv cols=9 rows=3 size=s]`. Omitted cols/rows = computed from items.

```bb
[center][inv cols=4 rows=2]diamond golden_apple* - [img=bread count=16] - - [img=elytra hover="[b][color=gold]Wings[/color][/b]\n[color=gray]12000 coins[/color]"] -[/inv][/center]
```

### Workstations

Extra attrs for all but `[craft]`: `title="..."` (+1 ln; exc. smithing M w/ icon = beside hammer), `titlecolor=`.

| Tag | Slots | Own attrs | M: px,ln | S: px,ln |
|---|---|---|---|---|
| `[craft]` | 9 `->` 1 | - | 104,6 | 48,3 |
| `[anvil]` | 2 `->` 1 | `text=` (name field: M ~11 chars, S max 46 px = ~7 chars, longer is cut), `textcolor=`, `cost=` (number or text, +1 ln), `costcolor=`, `fail`, `icon=none` | 106,6 | 72,4 |
| `[enchant]` | item, lapis (NO `->`) | `l1..l3` name, `c1..c3` cost, `h1..h3` hover, `off=2,3` disabled, `textcolor=` | B 113 / D 127,7 | 81,3 |
| `[stonecutter]` | input, options.. `->` 1 | `cols=1-4`(def 4) `rows=1-4`(def 3) `sel=N` highlighted option (1-based) | 44+16*cols, 2*rows | 22+8*cols, rows |
| `[smithing]` | template, base, material `->` 1 | `fail`, `icon=none` | 104,6 (2 if `icon=none`) | 52,1 |
| `[grindstone]` | 2 `->` 1 | `xp=` (number or text), `costcolor=`, `fail`, `icon=none` | 108,7 | 34,3 (+1 w/ xp) |
| `[furnace]` | input, fuel `->` 1 | `fuel=0-100` `progress=0-100` or `anim` | 76,6 | 36,3 |
| `[brewing]` | blaze powder, ingredient, 3 bottles (NO `->`) | `fuel=0-100` `progress=0-100` or `anim` | 103,7 | 52,3 |
| `[crafter]` | 9 `->` 1 | `on` (powered), `off=1,3` (disabled slots 1-9) | 100,6 | 48,3 |
| `[hopper]` | 5 (NO `->`) | - | 90,2 | 45,1 |

`fail` = crossed arrow. `anim` = loops in D, static in B. Smoker/blast furnace/campfire = `[furnace title="Smoker"]`. Shulker/barrel/dispenser = `[inv]`.
Empty lapis/smithing/brewing slots show the game's ghost icon. Enchant row w/o `lN` = empty.

```bb
[center][craft]- iron_ingot - - stick - - stick - -> [img=iron_shovel* hover="[color=gold]Digger[/color]"][/craft][/center]
[page]
[center][anvil text="Excalibur" cost=12]diamond_sword enchanted_book -> diamond_sword*[/anvil][/center]
[center][anvil size=s cost="Too costly!" fail]netherite_axe netherite_ingot -> -[/anvil][/center]
[page]
[enchant l1="Sharpness I" c1=5 h1="[color=gray]+1 damage[/color]" l2="Fortune II" c2=15 l3="Mending" c3=30 off=3]diamond_sword [img=lapis_lazuli count=3][/enchant]
[page]
[center][stonecutter cols=4 rows=2 sel=2]stone stone_slab stone_stairs stone_bricks stone_brick_wall -> stone_stairs[/stonecutter][/center]
[center][smithing title="Upgrade gear"]netherite_upgrade_smithing_template diamond_chestplate netherite_ingot -> netherite_chestplate[/smithing][/center]
[page]
[center][grindstone xp=12]diamond_pickaxe* - -> diamond_pickaxe[/grindstone][/center]
[center][furnace anim]raw_iron [img=coal count=8] -> iron_ingot[/furnace][/center]
[page]
[center][brewing fuel=60 progress=50]blaze_powder nether_wart potion potion potion[/brewing][/center]
[center][hopper]iron_ingot [img=gold_ingot count=32] - diamond emerald[/hopper][/center]
[page]
[center][crafter on off=1,3]- iron_ingot - iron_ingot redstone iron_ingot iron_ingot dropper iron_ingot -> crafter[/crafter][/center]
```

---

## 11. Tables

```bb
[table]
| Rank | Homes | Fly |
|:--|:-:|--:|
| Squire | 3 | :no: |
| [color=accent]Duke[/color] | 12 | :yes: |
[/table]
```

- Row 1 = header (white bold on dark). Row 2 dashes = align: `:--` left, `:-:` center, `--:` right.
- 1 ln per row. No wrap in cells. `w=N` table width (neg = W-N; def W-2).
- Col width = widest cell + 8 px. Sum <= **112 px B / 126 px D**. 3 cols: ~5 chars/cell in B.
- Cells: styles, color, link, hover, 8 px imgs, `[if]`; `:yes:`/`:no:` = check/cross icon. Rows can sit in `[if]`.
- NOT in cells: `count`, `side`, frame, tooltip, inventories, imgs > 8 px (rows are 1 ln tall), `|` as text.

---

## 12. Bars, frames, toasts, tabs, boxes

### `[bar=0-100]` (value can be a placeholder; starts at cursor, fills to right edge)

| `style=` | Look | Attrs |
|---|---|---|
| `boss` (def) | game boss bar | `color=purple`(def)`\|pink\|blue\|red\|green\|yellow\|white`, other color tints; `of=6\|10\|12\|20` notches |
| `exp` | game XP bar | no color. Clean widths: `w=62`, `w=72`, `w=82` |
| `hearts` | game hearts, halves | `of=`N hearts (def 10 or what fits), 8 px each |
| `stars` | ★☆ | `of=5` |
| `blocks` | flat | `color=` (def ok), `track=` bg |
| `thin` | flat, slim | `color= track=` |
| `seg` | N segments | `of=10 color= track=` |

All: `w=60` px (neg = that many px before right edge), `num` = % text after (`num=red` its color), 1 ln.
Value is always %, so 14 of 20 HP -> `[bar=70 style=hearts]`. `%player_health%` is 0-20, not %: show it as text; `%player_exp%` is %.

```bb
Level %player_level%[to=50][bar=%player_exp% style=exp w=62]
Boss [bar=65 color=red of=10 num]
[b]Rating[/b] [bar=80 style=stars of=5]
```

### `[frame=task|goal|challenge icon= size= color= tint=]` advancement frame
- Shape: `task` square, `goal` rounded, `challenge` spiked. Color: def gold (obtained), `white` (not obtained), other = tinted.
- `size` -> icon px, ln: `18`->8,2 · `26`(def)->16,3 · `36`->24,4 · `52`->32,6. Width = size+1.
- `icon`: any `[img]` name incl. `own/`, `*`. `tint` = icon only. Takes `count hover side float anim` + clicks like `[img]`. Not in tables.

```bb
[center][frame=task icon=diamond hover="[b][color=gold]Diamonds![/color][/b]\n[color=gray]Done[/color]"][sp=8][frame=goal icon=blaze_rod color=white][sp=8][frame=challenge icon=diamond_sword* color=#8A63B8][/center]
```

### `[tooltip=black|white icon= iconpos=right|left title= summary= titlecolor= summarycolor=]` toast
Drawn ON the page (not a hover). `black`=advancement (def), `white`=recipe. Fixed 112x32 px, 4 ln, auto-centered, own line; not in cols/tables. `title`,`summary`: 1 line each, max **78 px (~14 chars)** or cut. Icon 16 px, static, no `*`/size/tint. On white use dark colors.

```bb
[tooltip=black icon=diamond_sword title="First blood" summary="Beat a mob"]
```

### `[tabs active=0 gap=2 style=buttons]`
1 `[link]` per tab (plain label; page/show/action.. + hover), may be in `[if]`. `active` = 0-based selected. `style=buttons` = loose buttons, no active. Leave the line ABOVE empty (tabs reach into it). Sum of labels must fit W.

```bb

[tabs active=0]
[link page=info]Info[/link]
[link page=stats]Stats[/link]
[/tabs]
```

### `[search rows=8 hint="Search items" empty="Nothing found"]` searchable list
1 `[link]` per row (plain label; page/show/cmd/action.. + `hover`), may be in `[if]`/macros. Max 1 per page. Leave the line ABOVE empty (the top border is drawn on it).
- Link attrs: `icon=ID` 8 px picture (any `[img]` name, no tint) · `note="12 c"` short text at right · `tags="blade iron"` extra words that find it.
- D: a query line + `rows` rows = `rows+1` ln (`rows` 4-18). The game's text field and a "Search" button appear under the book while the page is open. Every typed word must be in the label or `tags`; case and accents ignored. More entries than rows -> scroll bar at right (arrows + track are clicks).
- B: no field, no query line, no scrolling by default beyond the same bar: `rows` 4-13; keep the entries <= `rows` or give B a shorter list with `[if book]`.
- Per player, forgotten on leaving the server. While it is on view NOTHING on that spread animates (a redraw would erase the typing): put no motion there.
- Labels cut with `…`: D has ~100 px for icon + label + note.
- Put what results open in `page=` (own page) or in the hover; `show=` would replace the list itself.

```bb
[search rows=8 hint="Search items"]
[link page=tools icon=iron_pickaxe note="12 c" tags="mine ore" hover="[b][color=gold]Pickaxe[/color][/b]"]Pickaxe[/link]
[link page=tools icon=shears note="4 c" tags="wool sheep"]Shears[/link]
[/search]
```

### Box primitives (advanced; `w=N` or `=N`, neg = W-N, def W-2)
`[rule color=]` line at bottom · `[toprule color=]` line at top · `[fill color=]` solid 1 ln bg · `[cell fill= border=]` bordered 1 ln cell · `[tallcell fill= border=]` taller button cell · `[sides color=]` left+right borders.
They leave the cursor at their start: following text draws on top.

```bb
[fill color=light][sp=4]Text on a light band
```

---

## 13. Animation, edition strategy

Moves (D only, loops forever, up to 20 fps): glint `*`, `own/` GIFs, `anim` textures/particles, `[model=blaze anim]`, `[furnace anim]`, `[brewing anim]`, also in slots, frames, hovers. B shows 1 frame. Tooltip toast icons never move. No custom timelines, motion paths or transitions: motion comes only from those sources + var redraws.

"Interactive" recipe = var + `[if]`: click flips var -> page redraws.

```bb
[var core=on]
[page id=core]
[center][if on=core][img=block/lava_still anim size=32 action=toggle:core hover="[color=gold]On: click[/color]"][else][img=block/lava_still size=32 tint=#6E6E78 action=toggle:core hover="[color=gray]Off: click[/color]"][/if][/center]
Core[toggle var=core]
```

Popup recipe = `hidden` page + `show=`; give it a `[link page=..]` back.

Both editions: shared core <=14 ln / 114 px; bigger art + extras in `[if dialog]`; small substitute in `[if book]`.

---

## 14. Files, server side

- `.bb` = text only, game textures only. `.bookui` = zip exported by the editor: `book.bb`, `manifest.json`, `images/NAME.png`, used game textures. Any `own/` -> must be `.bookui`; tell the user.
- Need a mob/structure/GIF? ask the user to drop a PNG/GIF of it in the editor, use `own/NAME`: name = file name, lowercase, `[a-z0-9_-]`.
- Book id = file name w/o ext, lowercase. Cmds: `/bookui` (alias `/bui`), `open <book> [page]`, `give`, `send`, `list`, `view dialog|book|auto`, `reload`, `info`.
- After changes: `/bookui reload`; new pictures change the resource pack.
- Custom buttons/placeholders in a plugin (Java, `softdepend: [BookUI]`): `BookUIApi.get().registerAction(this, "myplugin_buy", (player, book, arg) -> {...})`; `registerPlaceholder(this, "myplugin_coins", player -> "12")`; `setVariable(player, book, var, true)`; `openPage(player, book, pageId)`; `refresh(player)`.

---

## 15. Warnings -> fix

| Message | Fix |
|---|---|
| `has N lines (> 14, the rest is not drawn)` | split page / shrink imgs / `[if dialog]` |
| `is N px (> 114, will wrap)` | shorten line |
| `overlap: right-aligned text needs N px more` | shorten left text |
| `overlap: column N requested but text already reaches M px` | `[to=]` must be > px of the text before it (measure with §2), or put it on the next line |
| `the text of the anvil does not fit` | shorter `text=` or `size=m` |
| `unknown picture 'x'` | check refs; `own/` needs `.bookui` |
| `size N not available` | 8 16 24 32 48 64 |
| `unknown page 'x'` | id missing or excluded by `if` in that ed.; `hidden` pages need `show=` |
| `unknown macro` / `unknown colour` | define it / fix name |
| `[/x] is missing` / `was never opened` | fix nesting |
| `[x] cannot be used inside [p]` | take it out of `[p]` |
| `table is wider than the page` | shorten cells, drop a col |
| `does not fit in the rest of the page` | own page or `size=s` |
| `big font has no glyph` | `[h1]`/`[big]` ASCII only |
| `N JSON chars (> 32767)` | fewer slots/hovers in B |

---

## 16. Full example (both editions, 0 warnings)

```bb
[book title="Frost Guild" author="BookUI" lang=en]
[var alerts=on]
[colors ice=#1F5C7A]
[define back][link page=index hover="Back"]« Index[/link][/define]
[define row][link page={p} color=ink hover="[color=aqua]{h}[/color]"][img={i} size=8][sp=4]{n}[leader=-16 color=faded][right]{k}[/right][/link][/define]

[page id=index]
[h1 color=ice]Frost[/h1]
[center][i][color=muted]Welcome, %player_name%[/color][/i][/center]
[hr]
[use=row p=gear i=diamond_sword n=Gear h="What we wear" k=2]
[use=row p=forge i=anvil n=Forge h="Recipes" k=3]
[use=row p=ranks i=golden_helmet n=Ranks h="Who is who" k=4]
[if dialog]

[center][img=blue_ice size=32][sp=6][img=diamond_sword* size=32][sp=6][img=blue_ice size=32][/center]

[tooltip=black icon=snowball title="New member" summary="Read the rules"]
[/if]

[page id=gear]
[use=back]
[center][h2 color=ice]Gear[/h2][/center]
[img=netherite_chestplate* size=32 side][b]Plate[/b]
Keeps the
cold out.
[clear]
[b]Armor[/b][to=46][bar=80 color=blue of=10]
[b]Weight[/b][to=46][bar=55 color=red of=10]
[center][inv cols=4 rows=1][img=iron_sword hover="[b][color=gold]Icebrand[/color][/b]\n[color=gray]Slows for 3 s[/color]"] shield [img=arrow count=32] [img=golden_apple count=2][/inv][/center]
[center][link show=lore]Its story[/link][/center]

[page id=forge]
[use=back]
[center][h2 color=ice]Forge[/h2][/center]
[center][craft]- diamond - - diamond - - stick - -> [img=diamond_sword* hover="[b][color=aqua]Icebrand[/color][/b]"][/craft][/center]
[p align=center]Bring it to the [b]smith[/b] at level 30.[/p]
[if %player_level%>=30][center][color=ok]You are ready[/color][/center][else][center][color=bad]Level %player_level% of 30[/color][/center][/if]
[if dialog]
[center][anvil text="Icebrand" cost=30]diamond_sword blue_ice -> diamond_sword*[/anvil][/center]
[/if]

[page id=ranks]
[use=back]
[center][h2 color=ice]Ranks[/h2][/center]
[table]
| Rank | Lv | Vault |
|:--|:-:|:-:|
| Scout | 1 | :no: |
| Guard | 15 | :no: |
| Jarl | 30 | :yes: |
[/table]
[center][frame=task icon=leather_boots][sp=4][frame=goal icon=iron_helmet color=white][sp=4][frame=challenge icon=golden_helmet color=white][/center]
Alerts[toggle var=alerts]
[if on=alerts][color=muted]You will be called.[/color][else][color=muted]Peace and quiet.[/color][/if]

[page id=lore hidden]
[center][h3 color=ice]The Icebrand[/h3][/center]
[p]Forged in the first winter. Whoever holds it never feels the cold.[/p]
[br]
[center][link page=gear]Close[/link][/center]
```

## 17. Design rules (what separates a good book from a valid one)

**Space.** Count ln per page, then place, do not stack everything at the top.
- D: use 16-18 of 19 ln. Under 14 = looks unfinished: enlarge the art first (`size=m/l`, 32-48 px), then add blank lines between groups. Never fill with random pictures.
- B: 11-14 of 14.
- Rhythm: title, 1 blank, main subject, 1 blank, text, 1 blank, link. Never glue title+picture or picture+text; never leave 5+ blank ln only at the bottom.
- `[row=N]` = absolute line, 0-based: pins the footer at the same height on every D page, e.g. `[row=15]` link + `[row=16]` 2-ln strip (ends at ln 18). Content above must end before N.
- Facing pages (1-2, 3-4...) share title line, footer line and similar mass.

**One subject per page.** The biggest thing is what the page is about (item, station, creature), 32-64 px. Supporting icons 8-16 px. If all pictures have the same size there is no subject.

**Relevance test.** For each picture finish: "it is here because the text says ___". Cannot -> delete it. Not decoration: a lone 16 px block between text and link, a flat texture tile alone, the same cube on every page. Decoration allowed = ONE strip per book zone that says where you are (§18, recipe 1), full width, always at the page bottom, defined once as macro.

**Motion.** Per spread: 1 main motion + at most 1 quiet strip. Motion shows what the thing does. How: §18.

**Hierarchy.** 1 title style + 1 accent + 1 muted color for secondary text. Bold = names and clickable things. CAPS only from `[h2]`. Back link short and muted: `« Index`, not a shouted sentence.

**Two editions.** A D page with 16+ ln never fits B: write `[if dialog]..[else]..[/if]` for that page (B: 16-24 px art, no strips, no rings). Hidden pages too.

```bb
[page id=blade]
[center][h2 color=#0F6E6E]Tidebreaker[/h2][/center]
[if dialog]
[row=1][center][img=particle/sonic_boom anim size=64 float][/center]
[row=2][center][img=trident* size=48][/center]
[row=9][center][anvil text="Tidebreaker" cost=12]trident - -> trident*[/anvil][/center]
[row=17][center][link page=index]« Index[/link][/center]
[else]

[center][img=trident* size=24][/center]
[center][anvil text="Tidebreaker" cost=12]trident - -> trident*[/anvil][/center]
[center][link page=index]« Index[/link][/center]
[/if]
```

---

## 18. Animation cookbook

**Rule 1: silhouettes move, squares do not.** A good animation has transparent background, so only its SHAPE is seen moving on the paper (grass, flame, ghost, ring). A full 16x16 tile reads as a colored box, and a row of them as a bathroom wall.

| Kind | Names (`anim` on all) |
|---|---|
| Plants (sway) | `block/seagrass` `block/kelp` (tip) `block/kelp_plant` (stem) `block/tall_seagrass_top` `block/tall_seagrass_bottom` |
| Flames | `block/fire_0` `block/fire_1` `block/soul_fire_0` `block/soul_fire_1` (wide), `block/campfire_fire` `block/soul_campfire_fire` (one tall flame) |
| Ghosts, sculk | `particle/soul` (brown face) `particle/sculk_soul` (dark/cyan) `particle/sculk_charge` `block/sculk_sensor_tendril_active` |
| Rings, bursts | `particle/sonic_boom` (cyan ring, grows) `particle/explosion` (burst, needs `tint=`) `particle/bubble_pop` `particle/sculk_charge_pop` |
| Magic (need `tint=`) | `particle/spell` (star) `particle/effect` (spiral) `particle/glitter` `particle/spark` |
| Smoke, gas | `particle/big_smoke` `particle/noxious_gas` (yellow) `particle/geyser_base` `particle/geyser_plume` `particle/geyser_poof` (white) |
| Falling leaves | `particle/cherry` `particle/red_poplar` `particle/yellow_poplar` `particle/leaf` (needs `tint=`) |
| Points of light | `block/firefly_bush_emissive` (over `firefly_bush`) |
| Machines | `[brewing anim]` `[furnace anim]`, `block/stonecutter_saw` |
| Any item | glint `*` |

**SQUARE, do not use as decoration, strip or depth/biome sample**: `water_still water_flow lava_still lava_flow magma prismarine sea_lantern sculk nether_portal respawn_anchor_top *_stem command_block*`. Only OK as slot content or when the page is about that very block, 1 picture.

**Rule 2: build in 3 layers.**
1. BACK: a moving silhouette, `float`, 1.5-2x the size of the subject.
2. SUBJECT: static or glinted item, drawn over it, centered: starts `(back - subject) / 18` lines lower (round), always >= 1 line lower than the back (same `[row=]` = overlap warning).
3. FLOOR: strip at the bottom of the page.

Later lines are drawn over earlier ones. All 3 at once only on cover/hero pages; other pages use 1 or 2.

**Rule 3: strips.** 7 pieces x 16 px, no `[sp]`, ALL the same `size` (mixed heights align at the top and float in the air). Alternate 2 shapes irregularly (`a b a a b a a`), never 7 equal ones. One piece may be the odd one: a static item, a ghost, a secret `show=` link.

**Rule 4: tint tells the story.** Same shape, other color = other place or mood: `seagrass` green (alive) -> `tint=#2A5C80` (deep, dead). `tint` multiplies: it only darkens; white/gray art takes the color exactly; colored art + opposite color = black (cyan ring + red).

**Rule 5: speed.** Slow (calm pages): plants, ghosts, smoke. Fast (danger, power): fire, `sonic_boom`, `spell`. Never a fast one beside a long text.

**Rule 6: B edition** shows one frozen frame. Plants and flames still look right; particles may be blank: put them only in `[if dialog]`.

### Recipes (copy, change names)

1. Living floor. Change the 2 macros and it is another world: `fire_0`/`fire_1` nether or alarm, `soul_fire_0`/`soul_fire_1` cursed, `seagrass`/`kelp` sea or meadow.

```bb
[define a][img=block/seagrass anim size=16 tint=#4FA08C][/define]
[define b][img=block/kelp anim size=16][/define]
[define floor][row=16][center][use=a][use=b][use=a][use=a][use=b][use=a][use=a][/center][/define]
[page id=meadow]
[if dialog][use=floor][/if]
```

2. Haunted floor: dark weeds with souls between.

```bb
[define a][img=block/seagrass anim size=16 tint=#2A5C80][/define]
[define b][img=block/kelp anim size=16 tint=#2F6F8F][/define]
[define s][img=particle/sculk_soul anim size=16][/define]
[page id=deep]
[if dialog][row=16][center][use=a][use=s][use=b][use=a][use=b][use=s][use=a][/center][/if]
```

3. Item in flames (weapon, forge, boss). Cold: `soul_fire_0`.

```bb
[page id=burning]
[if dialog]
[row=2][center][img=block/fire_0 anim size=64 float][/center]
[row=4][center][img=netherite_sword* size=32][/center]
[/if]
```

4. Energy ring (sonar, relic, alarm). It is cyan, do not tint it; a burst of another color (alarm, danger) = `particle/explosion size=64 tint=#FF6A50`.

```bb
[page id=relic]
[if dialog]
[row=2][center][img=particle/sonic_boom anim size=64 float][/center]
[row=4][center][img=heart_of_the_sea* size=32][/center]
[/if]
```

5. Hidden in the grass (animal, treasure, secret): the shape shows at both sides of the subject.

```bb
[page id=hidden_mob]
[if dialog]
[row=2][center][img=block/seagrass anim size=48 float][/center]
[row=3][center][img=squid_spawn_egg size=32][/center]
[/if]
```

6. Spell circle (magic, enchanting, class page).

```bb
[page id=spell]
[if dialog]
[row=2][center][img=particle/spell anim size=64 tint=#8A4FD0 float][/center]
[row=4][center][img=enchanted_book size=32][/center]
[/if]
```

7. Campfire scene (camp, tavern, cooking): flame between two things.

```bb
[page id=camp]
[if dialog]
[center][img=lantern size=32][sp=6][img=block/campfire_fire anim size=32][sp=6][img=cooked_beef size=32][/center]
[/if]
```

8. Autumn / spring: few leaves, wide apart, different kinds, under the title.

```bb
[page id=season]
[if dialog]
[center][img=particle/cherry anim size=8][sp=30][img=particle/cherry anim size=16][sp=22][img=particle/cherry anim size=8][/center]
[/if]
```

9. Zone list: one silhouette per zone, 24 px `side`, telling the change (life -> nothing).

```bb
[page id=zones]
[if dialog]
[img=block/seagrass anim size=24 side=6][b]Shallows[/b]
Warm. Learn here.
[clear]

[img=block/kelp_plant anim size=24 tint=#2F6F8F side=6][b]Trench[/b]
The light stops.
[clear]

[img=particle/sculk_soul anim size=24 side=10][b]Abyss[/b]
It hears you.
[clear]
[/if]
```

10. The page reacts: everything changes with one click.

```bb
[var alarm=off]
[define f0][img=block/fire_0 anim size=16][/define]
[define f1][img=block/fire_1 anim size=16][/define]
[define g][img=block/seagrass anim size=16][/define]
[page id=alarm]
[if on=alarm][center][h2 color=red]Alarm[/h2][/center][else][center][h2]Alarm[/h2][/center][/if]
[if dialog]
[if on=alarm][row=1][center][img=particle/explosion anim size=64 tint=#FF6A50 float][/center][/if]
[row=3][center][img=bell size=32 action=toggle:alarm][/center]
[row=9]Station alarm[toggle var=alarm]
[if on=alarm][b][color=red]Get out. Now.[/color][/b][else]A quiet day.[/if]
[row=16][center][if on=alarm][use=f0][use=f1][use=f0][use=f0][use=f1][use=f0][use=f1][else][use=g][use=g][use=g][use=g][use=g][use=g][use=g][/if][/center]
[/if]
```

**Invent your own**: (1) name the verb of the page (burns, listens, sways, explodes, cures); (2) pick from the table the silhouette that does that verb; (3) choose layer: back, floor or side; (4) tint it with the book palette; (5) check it is the only strong motion of the spread. No verb -> no animation, use a good static picture.

---

## 19. Checklist before output

1. `[book]` header; all pages have unique `id`.
2. Per page, per edition: ln sum (tall elements counted) <= 14 / 19.
3. Per line: px <= 114 (128 in `[if dialog]`).
4. All containers closed; spaced attrs quoted; no smart quotes as delimiters.
5. Every name in refs / §9; sizes from the list; `own/` only if user-given.
6. `page=` -> existing non-hidden id; `show=` -> existing id.
7. Hovers use light colors, page text dark ones.
8. No accents in `[h1]`/`[big]`; no count/side/frames in tables; no img in `[p]`.
9. B: JSON budget (§2): 1 crafting grid or ~18 M slots per page.
10. No square animated tiles as decoration (§18 rule 1). §17, page by page: D 16-18 ln used; largest picture = the subject; stations not `size=s` in D; every picture passes the relevance test; each spread has a real motion; footer at the same line.
11. Output only the `.bb` in one code block + (if needed) list of pictures the user must add.
