// =====================================================================================================================
// Language of the editor. The texts are written in Spanish where they are used; EN has the English of each one, and
// EN_RX of the ones with a value inside. tr(text) = in the current language. adopt(root) = a piece of page: translated
// now and again whenever the language changes. A new language: its own pair of tables.
// =====================================================================================================================
const EN = Object.fromEntries(`
Nombre del archivo=File name|Editor=Editor|Código=Code|Abrir ejemplo=Open sample|Nuevo=New|Abrir…=Open…|Copiar código BB=Copy BB code
Guardar como .bb=Save as .bb|Elementos=Elements|Panel Elementos=Elements panel|Exportar=Export|Exportar .bookui (Ctrl+S)=Export .bookui (Ctrl+S)|Exportar .bookui=Export .bookui|Libros abiertos=Open books|Nueva pestaña=New tab|Idioma=Language
Archivo=File|Edición=Edit|Insertar=Insert|Vista=View|Ventana=Window|Preferencias=Preferences|Ayuda=Help|Cambiar nombre…=Rename…|Deshacer=Undo|Rehacer=Redo|Dialog=Dialog
Almacenamiento=Storage|Wiki=Wiki|Descargar plugin=Download plugin|Plugin no disponible=Plugin not available|Wiki no disponible=Wiki not available|Limpiar caché=Clear cache|Borrar libros guardados…=Delete saved books…|Caché limpia=Cache cleared|Libros borrados=Books deleted
Deshacer (Ctrl+Z)=Undo (Ctrl+Z)|Rehacer (Ctrl+Y)=Redo (Ctrl+Y)|Título 1=Heading 1|Título 2=Heading 2|Título 3=Heading 3|Negrita (Ctrl+B)=Bold (Ctrl+B)|Cursiva (Ctrl+I)=Italic (Ctrl+I)|Subrayado (Ctrl+U)=Underline (Ctrl+U)
Negrita=Bold|Cursiva=Italic|Subrayado=Underline|Tachado=Strikethrough|Formato de carácter=Character format|Color de texto=Text color|Alinear a la izquierda=Align left|Centrar=Align center|Alinear a la derecha=Align right
Acción de clic=Click action|Tooltip de texto=Text tooltip|Insertar imagen=Insert image|Tabla=Table|Inventario=Inventory|Marco de logro=Advancement frame|Notificación=Toast|Barra de progreso=Progress bar|Interruptor=Toggle|Pestañas=Tabs|Buscador=Search list
Separador=Divider|Salto de ajuste=Wrap break|Salto de página=Page break|Avisos=Warnings|Libro=Book|Plantilla=Template|Anterior=Previous|Siguiente=Next|Escala=Zoom|Ajustar=Fit|Cargando texturas…=Loading textures…
Cerrar=Close|Cancelar=Cancel|Buscar=Search|Importar=Import|Importar imagen=Import image|Ofuscado=Obfuscated|Restablecer=Reset|Color del texto=Text color|Personalizado=Custom|Aplicar=Apply|Quitar=Remove|Quitar color=Remove color
Ir a página=Go to page|Abrir página oculta=Open hidden page|Comando=Command|Copiar texto=Copy text|Sugerir en chat=Suggest in chat|id de página=page id|id o número de página=page id or number|id de página oculta=hidden page id|/comando=/command|texto a copiar=text to copy
Objeto=Item|Eliminar=Delete|Insertar fila=Insert row|Eliminar fila=Delete row|Insertar columna=Insert column|Eliminar columna=Delete column|Insertar ✔=Insert ✔|Insertar ✘=Insert ✘|Eliminar tabla=Delete table|+ Fila=+ Row|− Fila=− Row|+ Columna=+ Column|− Columna=− Column
Documentación para IA=Documentation for AI|Docs IA=AI docs|Documentación para IA (.md)=Documentation for AI (.md)|Descargar todo (.zip)=Download all (.zip)|Sintaxis, límites y ejemplos=Syntax, limits and examples|IDs de objetos y bloques=Item and block IDs|Texturas del juego=Game textures|Imágenes de la biblioteca=Library pictures
Sintaxis BB de BookUI en Markdown, para adjuntar a cualquier IA.=BookUI BB syntax in Markdown, to attach to any AI.|Error al leer la documentación=Error reading the documentation
Página anterior=Previous page|Página siguiente=Next page|SÍ=YES|Reabrir libro=Reopen book|Sin páginas=No pages|oculta=hidden|animada=animated|variables=variables|línea=line|página=page|Línea=Line
Plantilla 1=Template 1|Plantilla 3=Template 3|Plantilla 4=Template 4|No se encontró muestras.js=muestras.js not found|Copiado=Copied|Formato no compatible=Unsupported format|Operación en curso=Operation in progress|libro=book|1 aviso=1 warning|opcion=option
Mesa de crafteo=Crafting table|Yunque=Anvil|Material=Material|Mi espada=My sword|Mesa de encantamientos=Enchanting table|Lapislázuli=Lapis lazuli|Filo I=Sharpness I|Filo III=Sharpness III|Filo V=Sharpness V|Cortapiedras=Stonecutter|Mesa de herrería=Smithing table
Equipo=Gear|Mejorar equipo=Upgrade Gear|Piedra de afilar=Grindstone|Otro igual=Same item|Horno=Furnace|Ingrediente=Ingredient|Combustible=Fuel|Soporte para pociones=Brewing stand|Polvo de blaze=Blaze powder|Poción 1=Potion 1|Poción 2=Potion 2|Poción 3=Potion 3|Fabricador=Crafter|Tolva=Hopper
marco=frame|(animado)=(animated)|↓ salto bajo la imagen=↓ wrap break|inventario=inventory|salto=line break
Tinta=Ink|Gris=Gray|Título=Title|Acento=Accent|Enlace=Link|Verde=Green|Rojo=Red|Naranja=Orange|Marrón=Brown|Magenta=Magenta|Azul=Blue|Apagado=Faded|Oro=Gold|Púrpura=Purple|Turquesa=Aqua|Amarillo=Yellow|Rosa=Pink|Dorado=Gold|Blanco=White|Negro=Black
morado=purple|rosa=pink|azul=blue|rojo=red|verde=green|amarillo=yellow|blanco=white|negro=black
Selecciona el texto primero=Select the text first|La selección abarca varias celdas=The selection spans several cells|Sin línea activa=No active line|Color no válido (#RRGGBB)=Invalid color (#RRGGBB)|Ninguna=None|Ninguno=None|ninguno=none|ninguna=none|sin tinte=no tint
Ajuste de texto=Text wrap|Derecha=Right|Izquierda=Left|Centro=Center|Flotante=Floating|Cambiar…=Change…|Elegir…=Choose…|Tamaño=Size|Alto (px)=Height (px)|Fotograma=Frame|Animación=Animation|Animada (Dialog)=Animated (Dialog)|Encantado=Enchanted|Tinte=Tint|Cantidad=Count|sin número=no number
Marco vacío=Empty frame|Forma=Shape|Tarea=Task|Meta=Goal|Desafío=Challenge|Color del marco=Frame color|Tinte del icono=Icon tint|Modelo 3D=3D model|Mob 2D=2D mob|Animado=Animated|Valor=Value|Estilo=Style|Barra de jefe=Boss bar|Barra de experiencia=Experience bar|Bloques=Blocks
Delgada=Thin|Segmentada=Segmented|Corazones=Hearts|Estrellas=Stars|Porcentaje=Percentage|Muescas=Notches|Sin muescas=No notches|6 partes=6 parts|10 partes=10 parts|12 partes=12 parts|20 partes=20 parts|Segmentos=Segments|Ancho (px)=Width (px)|por defecto=default|Color vacío=Empty color|Fondo=Background
Libro y Dialog=Book and Dialog|Oculta=Hidden|Tipo=Type|Ranuras visibles=Visible slots|Vacía=Empty|Vaciar=Clear|sin título=no title|Nombre=Name|nombre del objeto=item name|Coste=Cost|sin coste=no cost|No disponible=Unavailable|Martillo=Hammer|Encantamiento=Enchantment|vacío=empty
Coste (niveles)=Cost (levels)|Disponible=Available|Experiencia=Experience|sin experiencia=no experience|Piedra=Stone|Combustible (%)=Fuel (%)|Progreso (%)=Progress (%)|Animado (Dialog)=Animated (Dialog)|Con señal de redstone=Redstone powered|Ranuras desactivadas=Disabled slots|Columnas=Columns|Filas=Rows|Receta activa=Active recipe|Resultado=Result
Sin icono=No icon|Posición del icono=Icon position|Color del título=Title color|Resumen=Summary|Color del resumen=Summary color|Icono: 16 px. Texto: máx. ~14 caracteres=Icon: 16 px. Text: max. ~14 characters|Variable=Variable|Sin propiedades=No properties|Imagen=Image|Barra=Bar|Página=Page|Macro=Macro
Elige la imagen nueva=Choose the new image|Elige el icono del marco=Choose the frame icon|Elige el icono del tooltip=Choose the toast icon|Elige la imagen del tooltip=Choose the tooltip image|Código no válido=Invalid code|Página no eliminable en modo Editor=Pages cannot be deleted in Editor mode|Alineación=Alignment|Cabecera=Header
Uno=One|Dos=Two|Color del texto seleccionado=Selected text color|Añadir un objeto, bloque o icono=Insert item, block or icon|Texto=Text|Ofuscado (&k)=Obfuscated (&k)|Restablecer (&r)=Reset (&r)|Mínimo: 1 fila=Minimum: 1 row|Mínimo: 1 columna=Minimum: 1 column
Mis imágenes=My images|Iconos del libro=Book icons|Animados=Animated|Objetos=Items|Caras de bloques=Block faces|Criaturas y entidades=Creatures and entities|Cuadros=Paintings|Interfaz=Interface|Efectos=Effects|Partículas=Particles|Mapas=Maps|Cielo=Sky|Otros=Other|Biblioteca=Library
Sin resultados.=No results.|Imágenes=Images|Animadas=Animated|GIF animado no compatible con este navegador=Animated GIF not supported by this browser|error de lectura=read error|no es un libro de BookUI=not a BookUI book|lo hizo una versión más nueva del editor=made with a newer version of the editor|almacenamiento no disponible=storage not available|almacenamiento ocupado=storage busy
Huevos generadores=Spawn eggs|Relojes y brújulas (fotogramas)=Clocks and compasses (frames)|Moldes de herrería=Smithing templates|Fragmentos de cerámica=Pottery sherds|Armas=Weapons|Herramientas=Tools|Armaduras y monturas=Armor and mounts|Pociones y frascos=Potions and bottles|Comida=Food|Tintes y estandartes=Dyes and banners|Música=Music
Libros y mapas=Books and maps|Barcas y vagonetas=Boats and minecarts|Sacos, velas y cojines=Bundles, candles and cushions|Puertas y decoración=Doors and decoration|Plantas y semillas=Plants and seeds|Bloques técnicos=Technical blocks|Materiales=Materials|Rotura=Breaking stages|Menas y minerales=Ores and minerals|Redstone=Redstone|Agua, lava y fuego=Water, lava and fire|Cobre=Copper
Lana, hormigón, cristal y color=Wool, concrete, glass and color|Madera=Wood|Plantas y cultivos=Plants and crops|Nether y End=Nether and End|Piedra y tierra=Stone and earth|Otros bloques=Other blocks
Barra de vida, hambre y armadura=Health, hunger and armor bar|Iconos=Icons|Contenedores y ranuras=Containers and slots|Botones y controles=Buttons and controls|Barras de jefe=Boss bars|Logros=Advancements|Libro de recetas=Recipe book|Avisos emergentes=Toasts|Estadísticas=Statistics|Espectador=Spectator|Marcos de tooltip=Tooltip frames|Notificaciones=Notifications
Interacciones sociales=Social interactions|Amigos=Friends|Lista de servidores=Server list|Lista de mundos=World list|Modos de juego=Game modes|Lista de jugadores=Player list|Carteles=Signs|Carteles colgantes=Hanging signs|Pantalla de título=Title screen|Realms=Realms|Listas=Lists|Barcas=Boats|Barcas con cofre=Chest boats
Estandartes=Banners|Escudos=Shields|Cofres=Chests|Camas=Beds|Vasijas=Decorated pots|Armaduras puestas=Worn armor|Cojines=Cushions|Jugador=Player|Proyectiles=Projectiles|Osos=Bears|Peces=Fish|Illagers=Illagers|Dragón del End=Ender dragon
Humo de hoguera=Campfire smoke|Burbuja que estalla=Bubble pop|Pétalo de cerezo=Cherry petal|Efecto de poción=Potion effect|Explosión=Explosion|Congelación=Freezing|Humo y polvo=Smoke and dust|Géiser, base=Geyser, base|Géiser, columna=Geyser, plume|Géiser, nube=Geyser, poof|Destello=Glitter|Corazón dorado=Golden heart|Ráfaga de viento=Gust|Ráfaga pequeña=Small gust|Hoja=Leaf|Gas nocivo=Noxious gas
Hoja de álamo naranja=Orange poplar leaf|Hoja de álamo roja=Red poplar leaf|Hoja de álamo amarilla=Yellow poplar leaf|Hoja de roble pálido=Pale oak leaf|Carga de sculk=Sculk charge|Carga de sculk que estalla=Sculk charge pop|Alma de sculk=Sculk soul|Alma=Soul|Estallido sónico=Sonic boom|Chispa de cohete=Firework spark|Hechizo=Spell|Salpicadura=Splash|Barrido de espada=Sweep attack|Generador de desafío=Trial spawner|Generador de desafío ominoso=Ominous trial spawner
Dibujos=Drawings|Bloques que se mueven=Moving blocks|Más criaturas y entidades=More creatures and entities|Pantallas=Screens|Sueltas=Single|Partículas animadas=Animated particles|Fondo del mapa=Map background|Marcadores=Markers|Fases de la luna=Moon phases|Sol, nubes y lluvia=Sun, clouds and rain|Hojas de letras=Font sheets|Adornos de armadura=Armor trims|Paletas=Palettes|Mapas de color=Color maps|Varios=Miscellaneous|Texturas animadas del juego=Animated game textures
Mobs y sus variantes=Mobs and variants|Aldeanos por oficio=Villagers by profession|Caras de mobs y personajes=Mob and character faces|Estructuras y edificios=Structures and buildings|Objetos y decoración=Items and decoration|Vida, hambre y experiencia=Health, hunger and experience|Botones y ventanas=Buttons and windows|Teclado, ratón y mandos=Keyboard, mouse and gamepads|Logros y trofeos=Achievements and trophies|Iconos en miniatura=Miniature icons|Minecraft Dungeons=Minecraft Dungeons|Legends, Earth y Story Mode=Legends, Earth and Story Mode|Colaboraciones y eventos=Collaborations and events|Pegatinas, capas y emblemas=Stickers, capes and emblems
Abejas=Bees|Acciones animadas, pantalla táctil=Animated actions, touchscreen|Acciones animadas, ratón=Animated actions, mouse|Ajolotes=Axolotls|Aldea, desierto=Village, desert|Aldea, llanura=Village, plains|Aldea, nieve=Village, snow|Aldea, otros edificios=Village, other buildings|Aldea, sabana=Village, savanna|Aldea, taiga=Village, taiga|Aldeanos=Villagers
Aldeanos zombi, desierto=Zombie villagers, desert|Aldeanos zombi, jungla=Zombie villagers, jungle|Aldeanos zombi, llanura=Zombie villagers, plains|Aldeanos zombi, nieve=Zombie villagers, snow|Aldeanos zombi, otros=Zombie villagers, other|Aldeanos zombi, pantano=Zombie villagers, swamp|Aldeanos zombi, sabana=Zombie villagers, savanna|Aldeanos zombi, taiga=Zombie villagers, taiga
Aldeanos, desierto=Villagers, desert|Aldeanos, jungla=Villagers, jungle|Aldeanos, llanura=Villagers, plains|Aldeanos, nieve=Villagers, snow|Aldeanos, otros=Villagers, other|Aldeanos, pantano=Villagers, swamp|Aldeanos, sabana=Villagers, savanna|Aldeanos, taiga=Villagers, taiga
Allays=Allays|Arañas=Spiders|Armadillos=Armadillos|Armaduras=Armor|Armas y herramientas=Weapons and tools|Armas, armaduras y artefactos=Weapons, armor and artifacts|Avisos y páginas=Notices and pages|Bastión en ruinas=Bastion remnant|Bedrock, animaciones=Bedrock, animations|Bedrock, botones=Bedrock, buttons|Bedrock, conexión=Bedrock, connection|Bedrock, dibujos y fondos=Bedrock, drawings and backgrounds|Bedrock, dormir y descansar=Bedrock, sleep and rest
Bedrock, libro de recetas y contenedores=Bedrock, recipe book and containers|Bedrock, listas y barras=Bedrock, lists and bars|Bedrock, ranuras de objetos=Bedrock, item slots|Bedrock, realms y amigos=Bedrock, realms and friends|Bedrock, sacos=Bedrock, bundles|Biomas=Biomes|Blazes=Blazes|Bob Esponja=SpongeBob|Bombas de baño=Bath bombs|Botones=Buttons|Botones táctiles de movimiento=Touch movement buttons|Breezes=Breezes|Brujas=Witches|Burros y mulas=Donkeys and mules
Caballos=Horses|Caballos zombi y esqueleto=Zombie and skeleton horses|Cabras=Goats|Cajas de shulker=Shulker boxes|Calamares=Squids|Camellos=Camels|Campamentos=Camps|Capas y disfraces=Capes and costumes|Carteles y chat=Signs and chat|Casillas e interruptores=Checkboxes and toggles|Cerdos=Pigs|Ciudad ancestral=Ancient city|Ciudad del End=End city|Cofres y mesas en movimiento=Moving chests and tables|Conejos=Rabbits|Creakings=Creakings|Creepers=Creepers|Cámaras de desafío=Trial chambers|Cómics e ilustraciones=Comics and illustrations
Delfines=Dolphins|Dulces y comida=Sweets and food|Efectos y partículas=Effects and particles|Emblemas y firmas=Emblems and signatures|Emojis de controles=Control emojis|Encantamientos=Enchantments|Encantamientos de Dungeons II=Dungeons II enchantments|Endermans=Endermen|Entorno y estructuras=Environment and structures|Equipo de Dungeons II=Dungeons II gear|Esqueletos=Skeletons|Estandartes en movimiento=Moving banners|Fantasmas=Phantoms|Fortaleza del Nether=Nether fortress|Fortaleza subterránea=Stronghold|Fuego, agua y luz en movimiento=Moving fire, water and light|Fósiles, hielo y árboles=Fossils, ice and trees
Gallinas=Chickens|Gatos y ocelotes=Cats and ocelots|Gemas, runas y esencias=Gems, runes and essences|Ghasts=Ghasts|Ghasts felices=Happy ghasts|Guardianes=Guardians|Gólems=Golems|Hamacas=Hammocks|Hambre=Hunger|Hoglins y zoglins=Hoglins and zoglins|Iconos de menú=Menu icons|Iglús, barcos y minas=Igloos, ships and mines|Illagers y saqueadores=Illagers and pillagers|Instrumentos y juguetes=Instruments and toys|Jinetes=Jockeys|LEGO Minecraft=LEGO Minecraft|Lepismas y endermites=Silverfish and endermites|Letras Sv=Sv letters
Libros y dibujos de logros=Achievement books and drawings|Llamas=Llamas|Lobos=Wolves|Logros clásicos=Classic achievements|Logros de Java y Bedrock=Java and Bedrock achievements|Logros de Legends=Legends achievements|Loros=Parrots|Mando genérico=Generic gamepad|Mansión del bosque=Woodland mansion|Mapas de explorador=Explorer maps|Mapas de la tienda=Marketplace maps|Minecraft Legends=Minecraft Legends|Minecraft Story Mode=Minecraft Story Mode|Mira y barra de objetos=Crosshair and hotbar
Mobs de Minecraft Earth=Minecraft Earth mobs|Mobs de las votaciones=Mob vote mobs|Mobs en píxeles=Pixel mobs|Mobs y jefes=Mobs and bosses|Mobs, zonas y personajes de Dungeons II=Dungeons II mobs, areas and characters|Murciélagos=Bats|Nautilos=Nautiluses|Niveles=Levels|Objetos girando en el suelo=Items spinning on the ground|Objetos y entidades=Items and entities|Osos polares=Polar bears|Otros aldeanos y vendedores=Other villagers and traders|Otros mobs=Other mobs|Otros objetos en movimiento=Other moving items|Ovejas=Sheep|Pandas=Pandas
Parque Magic Kingdom=Magic Kingdom park|Parques Universal=Universal parks|Patatas del 1 de abril=April Fools potatoes|Pegatinas=Stickers|Personajes=Characters|Personajes y criaturas A–F=Characters and creatures A–F|Personajes y criaturas G–M=Characters and creatures G–M|Personajes y criaturas N–Z=Characters and creatures N–Z|Pestañas=Tabs|Piglins=Piglins|Pirámides y templos=Pyramids and temples|Plantas y bichos=Plants and critters|PlayStation y Vita=PlayStation and Vita|Portales=Portals|Puesto de saqueadores=Pillager outpost|Química=Chemistry
Ranas y renacuajos=Frogs and tadpoles|Ranuras y cuadrículas=Slots and grids|Ratón=Mouse|Regalos y cajas=Gifts and boxes|Ropa del personaje=Character clothing|Ruinas submarinas y senderos=Ocean and trail ruins|Salas y mazmorras=Rooms and dungeons|Sculk y redstone en movimiento=Moving sculk and redstone|Servidores, amigos y conexión=Servers, friends and connection|Shulkers=Shulkers|Slimes y cubos=Slimes and cubes|Sniffers=Sniffers|Sonic, McDonald's y otras marcas=Sonic, McDonald's and other brands|Soportes para armaduras=Armor stands|Star Wars, Halo y Doctor Who=Star Wars, Halo and Doctor Who|Steam Deck=Steam Deck|Striders=Striders
Teclado=Keyboard|Tejas, barandas y contraventanas=Shingles, railings and shutters|Tetris=Tetris|Tiendas de campaña=Tents|Tipos de datos NBT=NBT data types|Tortugas=Turtles|Trofeos e insignias=Trophies and badges|Una película de Minecraft=A Minecraft Movie|Vacas y champivacas=Cows and mooshrooms|Velas y hogueras=Candles and campfires|Wardens=Wardens|Wii U=Wii U|Wither=Wither|Xbox=Xbox|Zombis=Zombies|Zorros=Foxes
`.trim().split(/[|\n]/).map(p => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));

const EN_RX = [
  [/^Página (\d+) de (\d+)$/, 'Page $1 of $2'], [/^Página no encontrada: (.*)$/s, 'Page not found: $1'], [/^Página oculta: (.*)$/s, 'Hidden page: $1'],
  [/^Página: (\d+) px \(libro\), (\d+) px \(Dialog\)$/, 'Page: $1 px (book), $2 px (Dialog)'], [/^Página (.*)$/s, 'Page $1'],
  [/^(.*) = SÍ$/s, '$1 = YES'], [/^Acción: (.*)$/s, 'Action: $1'], [/^Comando: (.*)$/s, 'Command: $1'], [/^Copiado: (.*)$/s, 'Copied: $1'],
  [/^Cargando fuentes (.*)$/, 'Loading fonts $1'], [/^Guardado: (.*) \(sin imágenes importadas\)$/, 'Saved: $1 (without imported images)'], [/^Guardado: (.*)$/, 'Saved: $1'],
  [/^Exportado: (.*) \((\d+) imágenes\)$/, 'Exported: $1 ($2 images)'],
  [/^Error al exportar: (.*)$/s, (m, a) => 'Export error: ' + tr(a)], [/^Error al abrir la imagen: (.*)$/s, (m, a) => 'Error opening the image: ' + tr(a)], [/^Error al abrir (.*?): (.*)$/s, (m, a, b) => `Error opening ${a}: ${tr(b)}`],
  [/^¿Borrar los libros guardados en este navegador \((\d+)\)\? No se puede deshacer\.$/, 'Delete the books saved in this browser ($1)? This cannot be undone.'],
  [/^(\d+) avisos$/, '$1 warnings'], [/^¿Cerrar (.*) sin exportar los cambios\?$/s, 'Close $1 without exporting the changes?'], [/^(.*) está en uso\. ¿Eliminar\?$/s, '$1 is in use. Delete it?'],
  [/^Animada \((\d+) fotogramas\)$/, 'Animated ($1 frames)'], [/^Nivel (\d)$/, 'Level $1'], [/^Ranura (\d+): (.*)$/s, 'Slot $1: $2'], [/^Ancho: (\d+) px$/, 'Width: $1 px'],
  [/^Elige el objeto de la ranura (\d+)$/, 'Choose the item for slot $1'], [/^Imágenes importadas: (\d+)$/, 'Images imported: $1'], [/^Resultados \((\d+)\)$/, 'Results ($1)'], [/^(\d+) de (\d+)$/, '$1 of $2'],
  [/^recortado a (\d+) fotogramas$/, 'cut to $1 frames'], [/^(\d+) px \(original\)$/, '$1 px (original)'], [/^falta (biblioteca\/.*)$/, '$1 is missing'], [/^compresión no soportada en (.*)$/, 'unsupported compression in $1'],
  [/^(.*), partes$/, (m, a) => tr(a) + ', parts'], [/^(.+) \(([a-z_]+)\)$/, (m, a, b) => EN[a] ? `${EN[a]} (${b})` : m],
];

/** Warnings of the engine: some are written in one language and some in the other. [Spanish, English] pieces with {values}. */
const MSG = [
  ['{0} no cabe en lo que queda de página (ni en tamaño S): pásalo a otra página', '{0} does not fit in the rest of the page (not even in size S): move it to another page'],
  ['{0} en tamaño L no cabe en la página: se dibuja en M', '{0} does not fit the page in size L: drawn in M'],
  ['el tooltip no cabe en lo que queda de página (ocupa 4 líneas): pásalo a otra página', 'the toast does not fit in the rest of the page (it takes 4 lines): move it to another page'],
  ['el tooltip no cabe aquí: ponlo en su propia línea, fuera de tablas y columnas', 'the toast does not fit here: put it on its own line, outside tables and columns'],
  ["el tooltip no admite '{0}': su tamaño y su icono son fijos", "the toast does not take '{0}': its size and icon are fixed"],
  ['el icono del tooltip va tal cual: sin brillo ni animación', 'the toast icon is used as it is: no glint or animation'],
  ["'{0}' es más ancha que el icono del tooltip (16 px)", "'{0}' is wider than the toast icon (16 px)"],
  ["tooltip desconocido '{0}' (negro, blanco)", "unknown tooltip '{0}' (black, white)"], ["iconpos desconocido '{0}' (izquierda, derecha)", "unknown iconpos '{0}' (left, right)"],
  ['el título del tooltip no cabe ({0} px, máximo {1}): se corta', 'the toast title does not fit ({0} px, max {1}): cut'], ['el resumen del tooltip no cabe ({0} px, máximo {1}): se corta', 'the toast summary does not fit ({0} px, max {1}): cut'],
  ['{0} no cabe ({1} px, máximo {2}): se corta', '{0} does not fit ({1} px, max {2}): cut'],
  ['el cortapiedras muestra {0} recetas y hay {1}: sube cols o rows', 'the stonecutter shows {0} recipes and there are {1}: raise cols or rows'],
  ["faltan las texturas del juego para dibujar '{0}'", "the game textures to draw '{0}' are missing"], ['corazones: faltan las texturas del juego (se dibujan con ♥)', 'hearts: the game textures are missing (drawn with ♥)'],
  ['[/{0}] sin abrir', '[/{0}] was never opened'], ['[else] fuera de [if]', '[else] outside [if]'], ['falta [/{0}]', '[/{0}] is missing'], ['texto fuera de una página (falta [page])', 'text outside a page ([page] is missing)'],
  ['[define {0}] sin [/define]', '[define {0}] without [/define]'], ["macro de hover desconocida '{0}'", "unknown hover macro '{0}'"], ["macro desconocida '{0}'", "unknown macro '{0}'"], ["color desconocido '{0}'", "unknown color '{0}'"],
  ["tamaño de marco '{0}' no disponible (18, 26, 36, 52)", "frame size '{0}' not available (18, 26, 36, 52)"], ["marco desconocido '{0}' (cuadrado, redondo, puntas)", "unknown frame '{0}' (task, goal, challenge)"],
  ["tamaño {0} no disponible para '{1}' en un hover", "size {0} not available for '{1}' in a hover"],
  ["tamaño {0} no disponible para '{1}' (tamaños: 8 16 24 32 48 64; imágenes propias, de 8 a 160; los mobs y modelos tienen tamaño fijo)", "size {0} not available for '{1}' (sizes: 8 16 24 32 48 64; your own images, 8 to 160; mobs and models have a fixed size)"],
  ["imagen desconocida '{0}' en un hover", "unknown picture '{0}' in a hover"], ["imagen desconocida '{0}' en un marco", "unknown picture '{0}' in a frame"], ["imagen desconocida '{0}'", "unknown picture '{0}'"],
  ["número inválido '{0}'", "invalid number '{0}'"], ['solo un [search] por página', 'only one [search] per page'], ['[next] fuera de [cols]', '[next] outside [cols]'], ['[row] debe ir al principio de la línea', '[row] must be at the start of the line'],
  ["skin desconocida '{0}'", "unknown skin '{0}'"], ["modelo desconocido '{0}'", "unknown model '{0}'"], ['etiqueta [{0}] sin uso aquí', 'tag [{0}] has no use here'], ['[{0}] no se puede usar dentro de [p]', '[{0}] cannot be used inside [p]'],
  ['marco ignorado: dentro de una tabla no caben (cada fila mide una línea)', 'frame ignored: they do not fit in a table (each row is one line)'], ['[img] sin nombre', '[img] without a name'],
  ["cantidad '{0}' ignorada: dentro de una tabla las imágenes no llevan cantidad", "count '{0}' ignored: pictures in a table have no count"], ["cantidad '{0}' no válida (un número de 1 a 999)", "invalid count '{0}' (a number from 1 to 999)"],
  ["página desconocida '{0}'", "unknown page '{0}'"], ['la barra exp no cambia de color: usa style=boss', 'the exp bar cannot change color: use style=boss'], ['la barra boss no usa track: el fondo va con su color', 'the boss bar does not use track: the background follows its color'],
  ["estilo de barra desconocido '{0}' (", "unknown bar style '{0}' ("],
  ["la fuente grande no tiene algún carácter de '{0}'", "big font has no glyph for some character of '{0}'"], ['superposición: columna {0} pedida, pero el texto ya llega a {1} px', 'overlap: column {0} requested but text already reaches {1} px'],
  ['superposición: al texto a la derecha le faltan {0} px', 'overlap: right-aligned text needs {0} px more'], ['la tabla es más ancha que la página ({0} > {1} px)', 'table table is wider than the page ({0} > {1} px)'],
  ['fila {0} mide {1} px (> {2}, se partirá)', 'line {0} is {1} px (> {2}, will wrap)'], ['tiene {0} filas (> {1}, el resto no se dibuja)', 'has {0} lines (> {1}, the rest is not drawn)'],
  ['línea {0}:', 'line {0}:'], ['[Libro]', '[Book]'],
  ['el encantamiento {0} ', 'enchantment {0} '], ['el texto del yunque', 'the anvil text'], ['el título', 'the title'], ['el coste', 'the cost'], ['la experiencia', 'the experience'],
  ['el inventario', 'the inventory'], ['la mesa de crafteo', 'the crafting table'], ['el yunque', 'the anvil'], ['la mesa de encantamientos', 'the enchanting table'], ['el cortapiedras', 'the stonecutter'], ['la mesa de herrería', 'the smithing table'],
  ['la piedra de afilar', 'the grindstone'], ['el horno', 'the furnace'], ['el soporte para pociones', 'the brewing stand'], ['el fabricador', 'the crafter'], ['la tolva', 'the hopper'],
].map(pair => { const rx = p => new RegExp(p.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)'), 'g'), out = p => p.replace(/\$/g, '$$$$').replace(/\{(\d)\}/g, (m, d) => '$' + (+d + 1)); return { es: [rx(pair[1]), out(pair[0])], en: [rx(pair[0]), out(pair[1])] }; });

const Lang = {
  LIST: [['es', 'Español'], ['en', 'English']],
  cur: 'es', nodes: [],
  start() {
    let l = null;
    try { l = localStorage.getItem('booklab.lang'); } catch (e) { /* ignore */ }
    this.cur = this.LIST.some(x => x[0] === l) ? l : /^es\b/i.test(navigator.language || '') ? 'es' : 'en';
    this.adopt(document.body);
    this.page();
  },
  get en() { return this.cur === 'en'; },
  page() { document.documentElement.lang = this.cur; document.body.dataset.drop = tr('Importar'); },
  put([n, a, s]) {
    const t = s.replace(/^(\s*)([\s\S]*?)(\s*)$/, (m, x, y, z) => x + tr(y) + z);
    if (a) { if (n.getAttribute(a) !== t) n.setAttribute(a, t); } else if (n.data !== t) n.data = t;
  },
  adopt(root) {
    this.nodes = this.nodes.filter(x => x[0].isConnected);
    const add = (n, a, s) => { if (/[A-Za-zÀ-ÿ]/.test(s)) { const x = [n, a, s]; this.nodes.push(x); this.put(x); } };
    const walk = el => {
      if (/^(SCRIPT|NOSCRIPT|STYLE|TEXTAREA|svg)$/.test(el.tagName)) { if (el.tagName !== 'TEXTAREA') return; }
      for (const a of ['title', 'placeholder', 'aria-label']) if (el.hasAttribute(a)) add(el, a, el.getAttribute(a));
      if (el.tagName !== 'TEXTAREA') for (const c of [...el.childNodes]) if (c.nodeType === 3) add(c, null, c.data); else if (c.nodeType === 1) walk(c);
    };
    walk(root);
  },
  set(l) {
    if (l === this.cur || !Tabs.free()) return;
    closePops();
    Lib.cancelPick();
    if (UI.mode === 'visual') visualChanged();
    this.cur = l;
    setBlank();
    try { localStorage.setItem('booklab.lang', l); } catch (e) { /* ignore */ }
    this.nodes = this.nodes.filter(x => x[0].isConnected);
    this.nodes.forEach(x => this.put(x));
    this.page();
    Tabs.redraw(); Tabs.draw();
    if (Fonts.ready) { Lib.build(); Biblioteca.rename(); Lib.fill(); }
    if (UI.mode === 'visual') { const y = $('doc').scrollTop; renderVisual(); $('doc').scrollTop = y; homeSel(); }
    reparse();
    draw(true);
    refreshGutterOnly();
  },
};
function tr(s) {
  if (!Lang.en || !s) return s;
  if (Object.hasOwn(EN, s)) return EN[s];
  for (const [rx, to] of EN_RX) if (rx.test(s)) return s.replace(rx, to);
  return s;
}
/** A warning of the engine. */
const trMsg = s => MSG.reduce((t, m) => t.replace(...m[Lang.cur]), s);
