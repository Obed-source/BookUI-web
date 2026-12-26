# Aloja tu propio editor

El editor es un sitio estático: sin código de servidor, sin base de datos y sin claves. Puedes usarlo en tu ordenador o en cualquier alojamiento.

## En tu ordenador

Necesitas [Python](https://www.python.org/downloads/) 3.9 o más nuevo.

1. Descarga `BookUI-web-<versión>.zip` de la [última versión](https://github.com/Obed-source/BookUI-web/releases/latest) y descomprímelo, o clona el repositorio.
2. En esa carpeta ejecuta:

```
python build.py --serve
```

3. El editor se abre en `http://127.0.0.1:8080`. Solo tu ordenador puede entrar.

El resultado queda en `dist/`. También puedes abrir `dist/index.html` con doble clic, sin ningún servidor.

## Las texturas de Minecraft

Son de Mojang y no están en el repositorio. La primera vez se leen del Minecraft de tu launcher. Si no hay ninguno, se descarga el cliente de los servidores de Mojang (unos 40 MB) y se guarda en `.cache/`.

## Vercel

1. Importa el repositorio en Vercel.
2. Pulsa **Deploy**. `vercel.json` ya tiene el comando, la carpeta y las cabeceras.

## Cloudflare Pages

1. En **Workers & Pages** crea un proyecto de Pages a partir del repositorio.
2. Rama de producción: `master`. Framework preset: **None**.
3. Comando de compilación: `python3 build.py`. Directorio de salida: `dist`.

## Otro alojamiento

Ejecuta `python build.py` y sube el contenido de `dist/`. También funciona dentro de una subcarpeta.

## Variables

Todas son opcionales y ninguna es secreta.

| Variable | Qué hace |
|---|---|
| `SITE_URL` | Dirección pública de tu sitio. Añade las vistas previas de enlaces y `sitemap.xml` |
| `MINECRAFT_VERSION` | Una versión fija, como `1.21.11`. Por defecto, la más nueva |

Las direcciones de los botones **Wiki** y **Descargar plugin** están en `links.json`.
