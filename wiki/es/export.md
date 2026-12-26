# Exportar

| Archivo | Qué lleva | Cuándo usarlo |
|---|---|---|
| `.bookui` | El texto, tus imágenes y las texturas del juego que usa el libro | Siempre, para el servidor |
| `.bb` | Solo el texto | Para compartir o guardar el código. No lleva tus imágenes |

## Instalarlo en el servidor

1. Copia el archivo a `plugins/BookUI/books/`.
2. Ejecuta `/bookui reload`.
3. Ábrelo con `/bookui open <nombre>`: el nombre es el del archivo, en minúsculas.

Las imágenes nuevas cambian el paquete de recursos. Con `mode: url` en la configuración del plugin, sube también el paquete nuevo.

## Antes de exportar

Mira el botón con el número de avisos, debajo de la página. Los más comunes:

| Aviso | Solución |
|---|---|
| Demasiadas líneas | Divide la página o usa imágenes más pequeñas |
| La línea es demasiado ancha | Acorta el texto |
| La tabla es más ancha que la página | Celdas más cortas, o una columna menos |
| Página desconocida | El enlace apunta a un id que no existe |

## Editar un libro exportado

**Archivo > Abrir** lee los dos tipos de archivo. Un `.bookui` trae de vuelta sus imágenes.
