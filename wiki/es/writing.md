# Escribir y dar formato

Un libro es una lista de páginas de tamaño fijo. El texto que no cabe no se dibuja, y el editor lo indica en **Avisos**.

## Texto

Selecciona primero el texto y usa la barra: tres títulos, negrita, cursiva, subrayado, tachado, color y alineación. **Formato de carácter** tiene el texto ofuscado del juego (`&k`) y el restablecer (`&r`).

## Páginas

**Insertar > Salto de página** empieza una página nueva donde está el cursor. En la vista previa se pasa de página con sus flechas, o haciendo clic en los enlaces del libro.

Una página puede tener un id, para que los enlaces apunten a ella, y puede estar oculta: no tiene número y solo se abre con un enlace. Las páginas ocultas sirven para detalles y ventanas emergentes.

## Clics y tooltips

Selecciona un texto y elige **Acción de clic**:

| Acción | Qué hace en el juego |
|---|---|
| Ir a página | Pasa a una página, por id o número |
| Abrir página oculta | Abre una página oculta |
| Comando | El jugador ejecuta un comando, como `/spawn` |
| URL | Abre una página web. Minecraft pregunta antes |
| Copiar texto | Copia un texto al portapapeles |

> Minecraft ignora "Sugerir en chat" dentro de los libros. Usa "Comando" o "Copiar texto".

**Tooltip de texto** muestra un texto, con colores e imágenes, al pasar el ratón.

## Placeholders

`%player_name%`, `%player_level%` y los demás muestran a cada jugador sus propios datos. La vista previa usa valores de muestra, así que deja algo de espacio. La lista está en la [wiki del plugin](https://github.com/Obed-source/BookUI/blob/master/wiki/es/placeholders.md).

## Teclado

| Teclas | Acción |
|---|---|
| `Ctrl+S` | Exportar `.bookui` |
| `Ctrl+Shift+S` | Guardar como `.bb` |
| `Ctrl+O` | Abrir |
| `Ctrl+Z`, `Ctrl+Y` | Deshacer, rehacer |
| `Ctrl+B`, `Ctrl+I`, `Ctrl+U` | Negrita, cursiva, subrayado |
| `Alt+1` a `Alt+9` | Ir a ese libro abierto |
| `Tab`, `Enter` en una tabla | Celda siguiente, celda de abajo |
| `Enter`, `Supr` sobre una imagen | Sus opciones, eliminarla |
