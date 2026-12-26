# Primeros pasos

BookUI Editor crea libros interactivos de Minecraft en el navegador. En un servidor Spigot, Paper, Purpur o Folia los muestra el [plugin BookUI](https://github.com/Obed-source/BookUI).

![Un libro hecho con el editor](../images/editor.png)

## Tu primer libro

1. Abre el editor y elige **Archivo > Nuevo**, o **Archivo > Abrir ejemplo** para partir de un libro terminado.
2. Escribe a la izquierda. A la derecha se ve el libro tal como lo dibuja Minecraft.
3. Añade imágenes desde el panel **Elementos** y todo lo demás desde el menú **Insertar**.
4. Pulsa **Exportar** (`Ctrl+S`). El navegador descarga `<nombre>.bookui`.
5. Copia ese archivo a `plugins/BookUI/books/` en tu servidor y ejecuta `/bookui reload`.
6. Ábrelo en el juego con `/bookui open <nombre>`.

## Dónde se guardan tus libros

Los libros se guardan en tu navegador mientras trabajas, en tu propio ordenador. El editor no tiene cuentas ni sube nada. Otro navegador u otro ordenador no los ve, así que exporta los que quieras conservar.

**Preferencias > Borrar libros guardados** los elimina. **Preferencias > Limpiar caché** solo quita restos y conserva los libros abiertos.

## Dos ediciones del mismo libro

| Edición | Página | Quién la ve |
|---|---|---|
| Dialog | Doble página, 128 px de ancho, 19 líneas, con animaciones | Spigot 1.21.6 o Paper 1.21.7 y más nuevos, y jugadores en 1.21.6 o más nuevo |
| Libro | Una página, 114 px de ancho, 14 líneas, imágenes quietas | Los demás, desde la 1.20.6 |

Cambia entre ellas con **Dialog** y **Libro** sobre la vista previa, y revisa las dos antes de exportar.

## Idioma

**Preferencias > Idioma** cambia el editor entre inglés y español.
