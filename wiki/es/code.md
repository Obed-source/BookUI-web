# Modo Código

**Vista > Código** muestra el libro como texto, en un lenguaje parecido a BBCode. Los dos modos editan el mismo libro, así que puedes cambiar de uno a otro cuando quieras.

```
[book title="Guía" author="Staff" lang=es]

[page id=portada]
[h1]Guia[/h1]
[center]Hola, %player_name%[/center]
[hr]
[link page=rangos]Rangos[/link]

[page id=rangos]
[table]
| Rango | Casas |
|:--|--:|
| Escudero | 3 |
| Duque | 12 |
[/table]
[center][img=diamond_sword* size=32 hover="[color=gold]Colmillo[/color]"][/center]
```

> Los títulos `[h1]` y `[big]` no tienen acentos ni ñ. Usa `[h2]` o `[h3]` cuando los necesites.

Algunas cosas solo están en el modo Código:

| Código | Para qué sirve |
|---|---|
| `[if dialog]...[else]...[/if]` | Contenido distinto en cada edición |
| `[if %player_level%>=30]...[/if]` | Contenido que depende del jugador |
| `[if on=nombre]...[/if]` | Contenido que depende de un interruptor |
| `[define nombre]...[/define]` y `[use=nombre]` | Piezas que se repiten |
| `[cols=2]...[next]...[/cols]` | Columnas |

El lenguaje completo, con sus límites y ejemplos, está en [SKILL.md](https://github.com/Obed-source/BookUI-web/blob/master/docs/bookui-bb/SKILL.md) (en inglés). El botón **Docs IA** del editor descarga el mismo archivo.
