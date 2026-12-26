# Host your own editor

The editor is a static site: no server code, no database, no keys. You can run it on your computer or on any host.

## On your computer

You need [Python](https://www.python.org/downloads/) 3.9 or newer.

1. Download `BookUI-web-<version>.zip` from the [latest release](https://github.com/Obed-source/BookUI-web/releases/latest) and unzip it, or clone the repository.
2. In that folder run:

```
python build.py --serve
```

3. The editor opens at `http://127.0.0.1:8080`. Only your computer can reach it.

The result is in `dist/`. You can also open `dist/index.html` with a double click, without any server.

## The textures of Minecraft

They belong to Mojang and are not in the repository. The first time, the build reads them from the Minecraft of your launcher. When there is none, it downloads the client from Mojang's servers (around 40 MB) and keeps it in `.cache/`.

## Vercel

1. Import the repository in Vercel.
2. Press **Deploy**. `vercel.json` already has the build command, the folder and the headers.

## Cloudflare Pages

1. In **Workers & Pages** create a Pages project from the repository.
2. Production branch: `master`. Framework preset: **None**.
3. Build command: `python3 build.py`. Output directory: `dist`.

## Another host

Run `python build.py` and upload the contents of `dist/`. It works in a subfolder too.

## Variables

All of them are optional, and none is secret.

| Variable | What it does |
|---|---|
| `SITE_URL` | Public address of your site. Adds the link previews and `sitemap.xml` |
| `MINECRAFT_VERSION` | A fixed release, such as `1.21.11`. The newest one by default |

The addresses of the **Wiki** and **Download plugin** buttons are in `links.json`.
