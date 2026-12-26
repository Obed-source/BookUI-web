"""
Builds the BookUI editor into dist/: a static site that works on any host, or opened from the disk.

  python build.py            builds dist/
  python build.py --serve    builds it and opens a local server on http://127.0.0.1:8080
  python build.py --data BookUI-1.0.0.jar      takes data/ from another version of the plugin

Only Python 3.9 or newer is needed. The pictures of Minecraft are not part of this repository: they are read from the
game's client, taken from the launcher's folder of this computer or, when there is none, downloaded from Mojang once.

Environment variables, all optional:
  SITE_URL            public address of the site (https://example.com), for search engines and link previews
  MINECRAFT_VERSION   a release (1.21.11); the newest one by default
"""
import base64, hashlib, html, io, json, os, pathlib, re, shutil, sys, urllib.request, zipfile

for s in (sys.stdout, sys.stderr):
    s.reconfigure(encoding='utf-8', errors='replace')
ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / 'dist'
CACHE = ROOT / '.cache'
RELEASE = re.compile(r'\d+(\.\d+)+')
MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
PARTS = ('head.html', 'lang.js', 'engine.js', 'assets.js', 'entities.js', 'library.js', 'visual.js', 'tabs.js', 'menu.js', 'app.js')
DATA = re.compile(r'\.(txt|frames|zip|bookui)$')          # what the editor needs of the plugin's jar


def fetch(url, sha1=None):
    with urllib.request.urlopen(url, timeout=120) as r:
        b = r.read()
    if sha1 and hashlib.sha1(b).hexdigest() != sha1:
        raise SystemExit(f'The SHA-1 of {url} does not match')
    return b


def launcher(wanted):
    """(jar, Spanish names) of the newest release in the launcher's folder, or None."""
    home = pathlib.Path.home()
    dirs = [os.environ.get('APPDATA') and os.environ['APPDATA'] + '/.minecraft', home / '.minecraft', home / 'Library/Application Support/minecraft']
    for base in (pathlib.Path(x) for x in dirs if x):
        best = None
        for jar in (base / 'versions').glob('*/*.jar'):
            try:
                with zipfile.ZipFile(jar) as z:
                    info = json.loads(z.read('version.json'))
            except (KeyError, ValueError, OSError, zipfile.BadZipFile):
                continue                                    # older than 1.14, or a broken download
            name = info.get('id', '')
            if RELEASE.fullmatch(name) and wanted in ('', name) and (best is None or info['world_version'] > best[1]):
                best = (jar, info['world_version'])
        if best:
            try:
                idx = json.loads(best[0].with_suffix('.json').read_text(encoding='utf-8'))['assetIndex']['id']
                h = json.loads((base / f'assets/indexes/{idx}.json').read_text(encoding='utf-8'))['objects']['minecraft/lang/es_es.json']['hash']
                return best[0], json.loads((base / 'assets/objects' / h[:2] / h).read_text(encoding='utf-8'))
            except (OSError, ValueError, KeyError):
                return best[0], {}                          # the launcher has not downloaded them
    return None


def mojang(wanted):
    """The same, downloaded from Mojang and kept in .cache/."""
    m = json.loads(fetch(MANIFEST))
    wanted = wanted or m['latest']['release']
    entry = next((v for v in m['versions'] if v['id'] == wanted), None)
    if not entry:
        raise SystemExit(f'Mojang has no Minecraft {wanted}')
    v = json.loads(fetch(entry['url'], entry['sha1']))
    CACHE.mkdir(exist_ok=True)
    client, jar = v['downloads']['client'], CACHE / f'client-{wanted}.jar'
    if not jar.exists() or hashlib.sha1(jar.read_bytes()).hexdigest() != client['sha1']:
        print(f'Downloading Minecraft {wanted} from Mojang ({client["size"] / 1e6:.0f} MB)')
        jar.write_bytes(fetch(client['url'], client['sha1']))
    index = json.loads(fetch(v['assetIndex']['url'], v['assetIndex']['sha1']))
    h = index['objects']['minecraft/lang/es_es.json']['hash']
    return jar, json.loads(fetch(f'https://resources.download.minecraft.net/{h[:2]}/{h}', h))


def names(z, es):
    """{'item.diamond_sword': [english, spanish]} for the search box."""
    out = {}
    for k, v in json.loads(z.read('assets/minecraft/lang/en_us.json')).items():
        m = re.fullmatch(r'(item|block|entity|effect|painting)\.minecraft\.([a-z0-9_]+)(\.title)?', k)
        if m:
            out[f'{m[1]}.{m[2]}'] = [v, es.get(k, v)]
    return out


def models(z):
    """Item definitions and the models they show in the inventory, for the block pictures."""
    here, items, out = set(z.namelist()), {}, {}

    def model(k):
        k = k.removeprefix('minecraft:')
        path = f'assets/minecraft/models/{k}.json'
        if k in out or path not in here:
            return
        j = json.loads(z.read(path))
        m = {a: j[a] for a in ('parent', 'textures', 'gui_light') if a in j}
        if 'gui' in j.get('display', {}):
            m['display'] = {'gui': j['display']['gui']}
        if 'elements' in j:
            m['elements'] = [{a: b for a, b in e.items() if a not in ('__comment', 'name')} for e in j['elements']]
        out[k] = m
        if 'parent' in j:
            model(j['parent'])

    def walk(o):
        if isinstance(o, dict):
            for a, b in o.items():
                if a in ('model', 'base') and isinstance(b, str):
                    model(b)
                walk(b)
        elif isinstance(o, list):
            for b in o:
                walk(b)

    for n in sorted(here):
        m = re.fullmatch(r'assets/minecraft/items/([a-z0-9_]+)\.json', n)
        if m:
            items[m[1]] = json.loads(z.read(n))
            walk(items[m[1]])
    return json.dumps({'items': items, 'models': out}, separators=(',', ':')).encode()


def pack(files, raw=False):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n, b in files:
            info = zipfile.ZipInfo(n, (2020, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED if n.endswith(('.png', '.zip')) else zipfile.ZIP_DEFLATED
            z.writestr(info, b)
    return buf.getvalue() if raw else base64.b64encode(buf.getvalue()).decode()


TITLE = 'BookUI Editor - Custom Minecraft Book Maker for Spigot and Paper'
ABOUT = ('Design interactive Minecraft books in your browser: images, animations, inventories, tables and buttons. '
         'Export them to the BookUI plugin for Spigot, Paper, Purpur and Folia servers.')


def seo(site):
    """What search engines and link previews read. The tags with an address need SITE_URL."""
    tag = lambda k, n, v: f'<meta {k}="{n}" content="{html.escape(v)}">'
    out = [f'<title>{html.escape(TITLE)}</title>', tag('name', 'description', ABOUT), tag('name', 'robots', 'index, follow, max-image-preview:large'),
           tag('name', 'theme-color', '#1b1b1b'), tag('property', 'og:type', 'website'), tag('property', 'og:site_name', 'BookUI'),
           tag('property', 'og:locale', 'en_US'), tag('property', 'og:title', TITLE), tag('property', 'og:description', ABOUT),
           tag('name', 'twitter:card', 'summary_large_image'), tag('name', 'twitter:title', TITLE), tag('name', 'twitter:description', ABOUT)]
    app = {'@context': 'https://schema.org', '@type': 'WebApplication', 'name': 'BookUI Editor', 'description': ABOUT,
           'applicationCategory': 'DesignApplication', 'operatingSystem': 'Any', 'browserRequirements': 'Requires JavaScript', 'inLanguage': ['en', 'es'],
           'featureList': ['Visual and BBCode editing', 'Live preview of the book', 'Images and animated GIFs', 'Inventories, tables and progress bars',
                           'Clickable text, commands and tooltips', 'Export to the BookUI plugin']}
    if site:
        pic = site + 'preview.png'
        out += [f'<link rel="canonical" href="{html.escape(site)}">', tag('property', 'og:url', site), tag('property', 'og:image', pic),
                tag('property', 'og:image:width', '1200'), tag('property', 'og:image:height', '630'),
                tag('property', 'og:image:alt', 'A Minecraft book made with BookUI Editor'), tag('name', 'twitter:image', pic)]
        app.update(url=site, image=pic)
    out.append('<script type="application/ld+json">' + json.dumps(app).replace('<', '\\u003c') + '</script>')
    return '\n'.join(out)


def editor(jar, es, links, site, library):
    """index.html: one standalone file with the code, the data of the plugin and the textures of the game."""
    ours = [(p.relative_to(ROOT / 'data').as_posix(), p.read_bytes()) for p in sorted((ROOT / 'data').rglob('*')) if DATA.search(p.name)]
    # the other templates: only what they change over template-1
    first = zipfile.ZipFile(io.BytesIO(dict(ours)['bookui-pack-template-1.zip']))

    def changes(b):
        with zipfile.ZipFile(io.BytesIO(b)) as t:
            return pack([(n, t.read(n)) for n in t.namelist() if n not in first.namelist() or t.read(n) != first.read(n)], raw=True)
    ours = [(n, changes(b) if re.match(r'bookui-pack-(?!template-1\.)', n) else b) for n, b in ours if n != 'bookui-pack-template-2.zip']
    with zipfile.ZipFile(jar) as z:
        info = json.loads(z.read('version.json'))
        want = re.compile(r'assets/minecraft/(textures/.+\.png(\.mcmeta)?|font/.+\.json)$')
        game = [(n, z.read(n)) for n in z.namelist() if want.match(n)]
        words = names(z, es)
        icon = base64.b64encode(z.read('assets/minecraft/textures/item/writable_book.png')).decode()
        game.append(('models.json', models(z)))
        game.append(('entities.txt', (ROOT / 'src' / 'entities.txt').read_bytes()))
    pv = info.get('pack_version', 0)
    if isinstance(pv, dict):
        pv = pv.get('resource_major', pv.get('resource', 0))
    meta = {'version': info['id'], 'resource': pv, 'newer': None, 'library': library}
    data = (f'<script type="application/json" id="mcInfo">{json.dumps(meta)}</script>\n'
            f'<script type="application/json" id="mcNames">{json.dumps(words, ensure_ascii=False, separators=(",", ":")).replace("<", chr(92) + "u003c")}</script>\n')
    docs = sorted((ROOT / 'docs').rglob('*.md'), key=lambda p: (len(p.parts), p.name))
    zips = (f'<script type="text/plain" id="zipPlugin">{pack(ours)}</script>\n'
            f'<script type="text/plain" id="zipDocs">{pack([(p.relative_to(ROOT / "docs").as_posix(), p.read_bytes()) for p in docs])}</script>\n'
            f'<script type="text/plain" id="zipGame">{pack(game)}</script>\n')
    icon = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><image width="16" height="16" style="image-rendering:pixelated" '
            f'href="data:image/png;base64,{icon}"/></svg>')
    icon = 'data:image/svg+xml;base64,' + base64.b64encode(icon.encode()).decode()
    head, *js = [(ROOT / 'src' / f).read_text(encoding='utf-8') for f in PARTS]
    for k, v in {'ICON': icon, 'SEO': seo(site), 'WIKI': html.escape(links['wiki']), 'PLUGIN': html.escape(links['plugin'])}.items():
        head = head.replace('{{' + k + '}}', v)
    # Google reads the first 2 MB of a page: the code goes before the textures
    page = head + data + '<script>\n"use strict";\n' + '\n'.join(js) + '\n</script>\n' + zips + '</body>\n</html>\n'
    (OUT / 'index.html').write_bytes((page).encode())
    print(f'index.html: {len(page.encode()) / 1e6:.1f} MB, {sum(n.endswith(".png") for n, _ in game)} textures of Minecraft {info["id"]}')


def build():
    links = json.loads((ROOT / 'links.json').read_text(encoding='utf-8'))
    host = os.environ.get('VERCEL_PROJECT_PRODUCTION_URL')
    site = os.environ.get('SITE_URL') or links['site'] or (f'https://{host}' if host else '')
    site = site.rstrip('/') + '/' if site else ''
    wanted = os.environ.get('MINECRAFT_VERSION', '')
    jar, es = launcher(wanted) or mojang(wanted)
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(ROOT / 'static', OUT)
    library = ROOT / 'biblioteca'                   # a folder of extra pictures of your own, when there is one
    if library.is_dir():
        shutil.copytree(library, OUT / 'biblioteca')
    editor(jar, es, links, site, library.is_dir())
    samples = [{'name': p.name, 'data': base64.b64encode(p.read_bytes()).decode()} for p in (ROOT / f'data/books/{n}.bookui' for n in ('technomagic', 'classes', 'server')) if p.exists()]
    (OUT / 'muestras.js').write_bytes(('window.BOOKUI_LIBROS=' + json.dumps(samples) + ';\n').encode())
    sys.path.insert(0, str(ROOT / 'wiki'))
    import wiki
    pages = wiki.build(OUT / 'wiki', site and site + 'wiki/')
    robots = 'User-agent: *\nAllow: /\n'
    if site:
        urls = ''.join(f'  <url><loc>{html.escape(u)}</loc></url>\n' for u in [site, *(site + 'wiki/' + p for p in pages)])
        (OUT / 'sitemap.xml').write_bytes(('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '</urlset>\n').encode())
        robots += f'\nSitemap: {site}sitemap.xml\n'
    (OUT / 'robots.txt').write_bytes((robots).encode())
    big = [p.name for p in OUT.rglob('*') if p.is_file() and p.stat().st_size > 25 << 20]
    if big:
        print('Cloudflare Pages does not take files over 25 MB:', ', '.join(big))


def take(jar):
    shutil.rmtree(ROOT / 'data', ignore_errors=True)
    with zipfile.ZipFile(jar) as z:
        for n in z.namelist():
            if DATA.search(n) and not n.startswith('META-INF') and '..' not in n:
                f = ROOT / 'data' / n
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(z.read(n))


def serve(port=8080):
    import functools, http.server, webbrowser
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(OUT))
    with http.server.ThreadingHTTPServer(('127.0.0.1', port), handler) as s:
        print(f'http://127.0.0.1:{port}  (Ctrl+C to stop)')
        webbrowser.open(f'http://127.0.0.1:{port}')
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    if '--data' in sys.argv:
        take(sys.argv[sys.argv.index('--data') + 1])
    build()
    if '--serve' in sys.argv:
        serve()
