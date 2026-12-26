# BookUI Editor

[![View online](https://img.shields.io/badge/view-online-brightgreen)](https://bookui.obed-source.workers.dev)
[![Release](https://img.shields.io/github/v/release/Obed-source/BookUI-web?label=release&color=brightgreen)](https://github.com/Obed-source/BookUI-web/releases/latest)
[![Check](https://img.shields.io/github/actions/workflow/status/Obed-source/BookUI-web/check.yml?branch=master&label=build)](https://github.com/Obed-source/BookUI-web/actions)
[![Python](https://img.shields.io/badge/Python-3.9%2B-007ec6)](https://www.python.org/downloads/)
[![Plugin](https://img.shields.io/github/v/release/Obed-source/BookUI?label=BookUI&color=97ca00)](https://github.com/Obed-source/BookUI)
[![License](https://img.shields.io/badge/license-MIT-007ec6)](LICENSE)

A visual editor for interactive Minecraft books, in the browser. The books are exported for the [BookUI plugin](https://github.com/Obed-source/BookUI), which shows them on Spigot, Paper, Purpur and Folia servers.

![A book made with the editor](static/preview.png)

- Write as in a word processor, or in a code similar to BBCode, with a live preview of the book.
- Every item, block and texture of the game, plus your own images and GIFs.
- Inventories, workstations, tables, progress bars, tabs, search lists, tooltips and buttons.
- English and Spanish.
- Your books stay in your browser. There are no accounts, and nothing is uploaded.

**[View online](https://bookui.obed-source.workers.dev)** · **[Download](https://github.com/Obed-source/BookUI-web/releases/latest)** · **[Wiki in English](wiki/en/index.md)** · **[Wiki en español](wiki/es/index.md)** · **[Plugin](https://github.com/Obed-source/BookUI)**

## Run it on your computer

You need [Python](https://www.python.org/downloads/) 3.9 or newer, and nothing else.

1. Download `BookUI-web-<version>.zip` from the [latest release](https://github.com/Obed-source/BookUI-web/releases/latest) and unzip it. With Git:

   ```
   git clone https://github.com/Obed-source/BookUI-web.git
   ```

2. In that folder:

   ```
   python build.py --serve
   ```

3. The editor opens at `http://127.0.0.1:8080`. Only your computer can reach it.

The finished site is in `dist/`. It also works by opening `dist/index.html` with a double click.

## Put it on the internet

It is a static site: no server code, database or keys.

| Host | Settings |
|---|---|
| Vercel | Import the repository and deploy. `vercel.json` has everything |
| Cloudflare Pages | Production branch `master`, framework preset `None`, build command `python3 build.py`, output directory `dist` |
| Any other | Run `python build.py` and upload the contents of `dist/` |

The wiki is part of the site, at `/wiki/`, in English and Spanish.

| Variable (optional, not secret) | What it does |
|---|---|
| `SITE_URL` | Public address of the site: adds the link previews and `sitemap.xml` |
| `MINECRAFT_VERSION` | A fixed release, such as `1.21.11`. The newest one by default |

The addresses of the Wiki and Download plugin buttons are in `links.json`.

## The textures of Minecraft

They belong to Mojang and are not in this repository. The build takes them from the Minecraft of your launcher or, when there is none, from the client that it downloads from Mojang's servers and keeps in `.cache/`. The finished site in `dist/` does include them.

## Folders

| | |
|---|---|
| `src/` | The editor: HTML, CSS and JavaScript without dependencies |
| `data/` | Fonts, book designs and sample books of the plugin. `python build.py --data BookUI-<version>.jar` takes them from another version |
| `docs/` | The files that teach the language of the books to an AI |
| `wiki/` | The wiki, in Markdown |
| `static/` | Files that go to the site as they are |
| `build.py` | Builds `dist/` |

## License

The code is under the [MIT license](LICENSE). It does not cover the pictures of Minecraft or those inside the sample books, which belong to their owners.

---

BookUI is not an official Minecraft product. It is not approved by or associated with Mojang or Microsoft. The pictures of the game belong to Mojang.
