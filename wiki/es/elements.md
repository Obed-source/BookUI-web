# Elementos

Todo esto está en el menú **Insertar**. Haz clic en un elemento de la página para abrir sus opciones.

| Elemento | Uso |
|---|---|
| Imagen | Cualquier objeto, bloque o textura del juego, o una imagen tuya. Mira [Imágenes y GIF](pictures.md) |
| Tabla | Filas de una línea. La primera es la cabecera |
| Inventario | Casillas con objetos, cantidades y tooltips |
| Marco de logro | El marco cuadrado, redondeado o con puntas del juego, con un icono |
| Notificación | El aviso de un logro o de una receta, dibujado en la página |
| Barra de progreso | Barra de jefe, experiencia, corazones, estrellas, bloques, delgada o segmentada |
| Interruptor | Un SÍ / NO. Cada jugador tiene el suyo |
| Pestañas | Botones para moverse entre páginas |
| Buscador | Una lista de entradas en la que el jugador puede buscar |
| Separador | Un adorno entre dos partes de la página |
| Salto de ajuste | Lo que sigue va debajo de la imagen y no a su lado |
| Salto de página | Empieza una página nueva |

## Inventarios y mesas de trabajo

Un inventario también puede ser mesa de crafteo, yunque, mesa de encantamientos, cortapiedras, mesa de herrería, piedra de afilar, horno, soporte para pociones, fabricador o tolva. Cada uno tiene sus opciones, como el coste del yunque o el progreso del horno.

Los objetos de una casilla tienen tooltip, pero no se les puede hacer clic.

## Barras de progreso

El valor es un porcentaje de 0 a 100. También puede ser un placeholder: `%player_exp%` ya es un porcentaje. `%player_health%` va de 0 a 20, así que muéstralo como texto.

## Buscador

Una entrada por enlace, con un icono, una nota corta y palabras extra que la encuentran. En la doble página el juego muestra un campo de texto bajo el libro. En el libro normal no hay campo de texto: haz la lista corta.

Mientras la lista está a la vista nada se mueve en esas dos páginas, porque al redibujar se borraría lo que el jugador escribe.
