# Imágenes y GIF

Abre el panel **Elementos** y busca por nombre, en inglés o en español. Haz clic en una imagen para ponerla donde está el cursor, o arrástrala a la página.

## Criaturas

Las criaturas están en **Elementos** con las demás imágenes del juego. El editor dobla la textura sobre el modelo de la criatura y guarda la imagen terminada en el archivo `.bookui`, con 48 px de alto si no eliges otro tamaño.

> El plugin no crea estas imágenes. Un archivo `.bb` escrito a mano muestra la textura plana hasta que lo abres en el editor y lo exportas.

## Tus propias imágenes

Usa **Importar imagen**, o suelta el archivo sobre el editor. Sirven PNG, JPG, WebP y GIF. Los GIF se mueven solos en la doble página, y muestran una imagen quieta en el libro normal.

El nombre del archivo pasa a ser el nombre de la imagen, en minúsculas y sin espacios. Tus imágenes viajan dentro del archivo `.bookui`: el servidor no necesita nada más.

> Usa imágenes que tengas derecho a compartir. Un servidor público se las envía a todos los jugadores.

## Opciones

| Opción | Qué hace |
|---|---|
| Tamaño | Imágenes del juego: 8, 16, 24, 32, 48 o 64 px de alto. Las tuyas: de 8 a 160 px |
| Ajuste de texto | Texto a la derecha, a la izquierda o encima de la imagen |
| Animación | Mueve las texturas que se mueven en el juego: lava, agua, fuego, prismarina y otras |
| Encantado | El brillo de encantamiento, siempre en movimiento |
| Tinte | Multiplica la imagen por un color. La hierba y las hojas son grises en el juego y lo necesitan |
| Cantidad | El número de un montón de objetos |

Los clics y los tooltips funcionan en las imágenes igual que en el texto.

## Que el paquete de recursos pese poco

Los jugadores descargan las imágenes de todos los libros en el paquete de recursos del servidor. Usa pocos tamaños distintos, GIF cortos, y el brillo de encantamiento solo donde importe: cada imagen y tamaño con brillo ocupa alrededor de 1 MB.
