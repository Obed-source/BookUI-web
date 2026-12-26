# Exporting

| File | What it has | When to use it |
|---|---|---|
| `.bookui` | The text, your pictures and the textures of the game that the book uses | Always, for the server |
| `.bb` | Only the text | To share or keep the code. Your own pictures are not in it |

## Install it on the server

1. Copy the file to `plugins/BookUI/books/`.
2. Run `/bookui reload`.
3. Open it with `/bookui open <name>`, where the name is the one of the file, in lower case.

New pictures change the resource pack. With `mode: url` in the plugin's settings, upload the new pack too.

## Before you export

Look at the button with the number of warnings, under the page. The usual ones:

| Warning | Solution |
|---|---|
| Too many lines | Split the page, or use smaller pictures |
| The line is too wide | Shorten the text |
| The table is wider than the page | Shorter cells, or one column less |
| Unknown page | The link points to an id that does not exist |

## Edit an exported book

**File > Open** reads both kinds of files. A `.bookui` brings its pictures back.
