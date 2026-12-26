"""
Turns the Markdown of en/ and es/ into a static site: python wiki.py   (writes dist/, needs Python 3.9 or newer, nothing else)

wiki.json holds the title and the pages, in the order of the menu. SITE_URL (optional) is the public address of the site.
"""
import html, json, os, pathlib, re, shutil

ROOT = pathlib.Path(__file__).resolve().parent
WORDS = {'en': {'name': 'English', 'menu': 'Pages', 'next': 'Next', 'prev': 'Previous', 'edit': 'Edit this page'},
         'es': {'name': 'Español', 'menu': 'Páginas', 'next': 'Siguiente', 'prev': 'Anterior', 'edit': 'Editar esta página'}}


def slug(text):
    return re.sub(r'[^\w]+', '-', re.sub(r'<[^>]+>|[`*]', '', text).lower()).strip('-')


def inline(text):
    codes = []

    def keep(m):
        codes.append(f'<code>{html.escape(m[1], quote=False)}</code>')
        return f'\0{len(codes) - 1}\0'
    text = html.escape(re.sub(r'`([^`]+)`', keep, text), quote=False)
    text = re.sub(r'!\[([^\]]*)\]\(([^)\s]+)\)', lambda m: f'<img src="{m[2]}" alt="{html.escape(m[1])}" loading="lazy">', text)

    def link(m):
        to = re.sub(r'^([\w-]+)\.md(?=#|$)', r'\1.html', m[2])
        away = ' target="_blank" rel="noopener"' if to.startswith('http') else ''
        return f'<a href="{html.escape(to)}"{away}>{m[1]}</a>'
    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, text)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    return re.sub(r'\0(\d+)\0', lambda m: codes[int(m[1])], text)


def cells(row):
    return [inline(c.replace('\\|', '|').strip()) for c in re.split(r'(?<!\\)\|', row.strip()[1:-1])]


def render(text):
    out, lines, i = [], text.split('\n'), 0
    item = re.compile(r'(?:[-*]|\d+\.) +(.*)')
    while i < len(lines):
        l = lines[i]
        if l.startswith('```'):
            j = next(k for k in range(i + 1, len(lines)) if lines[k].startswith('```'))
            out.append(f'<pre><code>{html.escape(chr(10).join(lines[i + 1:j]), quote=False)}</code></pre>')
            i = j + 1
        elif m := re.match(r'(#{1,4}) (.+)', l):
            n = len(m[1])
            out.append(f'<h{n} id="{slug(m[2])}">{inline(m[2])}</h{n}>')
            i += 1
        elif l.startswith('|'):
            j = i
            while j < len(lines) and lines[j].startswith('|'):
                j += 1
            head, body = cells(lines[i]), [cells(x) for x in lines[i + 2:j]]
            out.append('<div class="table"><table><thead><tr>' + ''.join(f'<th>{c}</th>' for c in head) + '</tr></thead><tbody>'
                       + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in body) + '</tbody></table></div>')
            i = j
        elif item.match(l):
            tag, start, found = 'ol' if l[0].isdigit() else 'ul', re.match(r'(?!1\.)\d+', l), []
            while i < len(lines) and (item.match(lines[i]) or lines[i].startswith('  ')):
                m = item.match(lines[i])
                if m:
                    found.append(m[1])
                else:
                    found[-1] += ' ' + lines[i].strip()
                i += 1
            out.append((f'<ol start="{start[0]}">' if start else f'<{tag}>') + ''.join(f'<li>{inline(x)}</li>' for x in found) + f'</{tag}>')
        elif l.startswith('> '):
            j = i
            while j < len(lines) and lines[j].startswith('>'):
                j += 1
            out.append('<blockquote><p>' + inline(' '.join(x[1:].strip() for x in lines[i:j])) + '</p></blockquote>')
            i = j
        elif l.strip():
            j = i
            while j < len(lines) and lines[j].strip() and not re.match(r'#{1,4} |```|\||> |(?:[-*]|\d+\.) ', lines[j]):
                j += 1
            out.append('<p>' + inline(' '.join(lines[i:j])) + '</p>')
            i = max(j, i + 1)
        else:
            i += 1
    return '\n'.join(out)


def build(out, site=''):
    """Writes the site and returns the addresses of its pages, without the domain."""
    conf, done = json.loads((ROOT / 'wiki.json').read_text(encoding='utf-8')), []
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(ROOT / 'static', out)
    if (ROOT / 'images').is_dir():
        shutil.copytree(ROOT / 'images', out / 'images')
    template = (ROOT / 'page.html').read_text(encoding='utf-8')
    for lang, words in WORDS.items():
        texts = {p: (ROOT / lang / f'{p}.md').read_text(encoding='utf-8') for p in conf['pages']}
        titles = {p: re.match(r'# (.+)', t)[1] for p, t in texts.items()}
        (out / lang).mkdir(exist_ok=True)
        for n, p in enumerate(conf['pages']):
            first = re.search(r'\n\n(\w.+?)(?:\n\n|$)', texts[p], re.S)
            about = re.sub(r'\[([^\]]+)\]\([^)]+\)|[`*]', lambda m: m[1] or '', first[1].replace('\n', ' ')) if first else titles[p]
            other = [f'<link rel="alternate" hreflang="{l}" href="{site}{l}/{p}.html">' for l in WORDS] if site else []
            if site:
                other.append(f'<link rel="canonical" href="{site}{lang}/{p}.html">')
            steps = [(k, conf['pages'][m]) for k, m in (('prev', n - 1), ('next', n + 1)) if 0 <= m < len(conf['pages'])]
            fill = {
                'LANG': lang, 'TITLE': html.escape(f"{titles[p]} - {conf['title'][lang]}"), 'ABOUT': html.escape(about[:300]), 'HEAD': '\n'.join(other),
                'NAME': conf['title'][lang], 'MENU': words['menu'], 'BODY': render(texts[p]),
                'NAV': ''.join(f'<a href="{q}.html"{" aria-current=" + chr(34) + "page" + chr(34) if q == p else ""}>{html.escape(titles[q])}</a>' for q in conf['pages']),
                'LANGS': ''.join(f'<a href="../{l}/{p}.html" lang="{l}" hreflang="{l}"{" aria-current=" + chr(34) + "true" + chr(34) if l == lang else ""}>{w["name"]}</a>' for l, w in WORDS.items()),
                'LINKS': ''.join(f'<a href="{html.escape(u)}">{html.escape(t[lang])}</a>' for t, u in conf['links']),
                'STEPS': ''.join(f'<a class="{k}" href="{q}.html"><small>{words[k]}</small>{html.escape(titles[q])}</a>' for k, q in steps),
                'EDIT': f'<a href="{conf["source"]}/{lang}/{p}.md">{words["edit"]}</a>'}
            page = re.sub(r'\{\{([A-Z]+)\}\}', lambda m: fill[m[1]], template)
            (out / lang / f'{p}.html').write_text(page, encoding='utf-8', newline='\n')
            done.append(f'{lang}/{p}.html')
    return done


if __name__ == '__main__':
    address = os.environ.get('SITE_URL') or (os.environ.get('VERCEL_PROJECT_PRODUCTION_URL') and 'https://' + os.environ['VERCEL_PROJECT_PRODUCTION_URL']) or ''
    address = address.rstrip('/') + '/' if address else ''
    made = build(ROOT / 'dist', address)
    robots = 'User-agent: *\nAllow: /\n'
    if address:
        (ROOT / 'dist/sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                               + ''.join(f'  <url><loc>{address}{p}</loc></url>\n' for p in made) + '</urlset>\n', encoding='utf-8', newline='\n')
        robots += f'\nSitemap: {address}sitemap.xml\n'
    (ROOT / 'dist/robots.txt').write_text(robots, encoding='utf-8', newline='\n')
    print(f'{len(made)} pages in {ROOT / "dist"}')
