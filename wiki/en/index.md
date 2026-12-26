# Getting started

BookUI Editor makes interactive Minecraft books in the browser. The books are shown on a Spigot, Paper, Purpur or Folia server by the [BookUI plugin](https://github.com/Obed-source/BookUI).

![A book made with the editor](../images/editor.png)

## Your first book

1. Open the editor and choose **File > New**, or **File > Open sample** to start from a finished book.
2. Write on the left. The right side shows the book as Minecraft draws it.
3. Add pictures from the **Elements** panel and everything else from the **Insert** menu.
4. Press **Export** (`Ctrl+S`). The browser downloads `<name>.bookui`.
5. Copy that file to `plugins/BookUI/books/` on your server and run `/bookui reload`.
6. Open it in the game with `/bookui open <name>`.

## Where your books are kept

Books are saved in your browser as you work, on your own computer. The editor has no accounts and uploads nothing. Another browser or another computer does not see them, so export the ones you want to keep.

**Preferences > Delete saved books** erases them. **Preferences > Clear cache** only removes leftovers and keeps the open books.

## Two editions of the same book

| Edition | Page | Who sees it |
|---|---|---|
| Dialog | Double page, 128 px wide, 19 lines, with animations | Spigot 1.21.6 or Paper 1.21.7 and newer, and players on 1.21.6 or newer |
| Book | One page, 114 px wide, 14 lines, still pictures | Everybody else, from 1.20.6 |

Switch between them with **Dialog** and **Book** over the preview, and check both before exporting.

## Language

**Preferences > Language** changes the editor between English and Spanish.
