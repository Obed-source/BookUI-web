# Writing and formatting

A book is a list of pages with a fixed size. Text that does not fit is not drawn, and the editor lists it under **Warnings**.

## Text

Select the text first, then use the toolbar: three headings, bold, italic, underline, strikethrough, colour and alignment. **Character format** has the scrambled text of the game (`&k`) and the reset (`&r`).

## Pages

**Insert > Page break** starts a new page at the caret. In the preview you turn pages with its arrows, or by clicking the links of the book.

A page can have an id, so links can point to it, and can be hidden: it has no number, and only a link opens it. Hidden pages are good for details and pop-ups.

## Clicks and tooltips

Select a text and choose **Click action**:

| Action | What it does in the game |
|---|---|
| Go to page | Turns to a page, by id or number |
| Open hidden page | Opens a hidden page |
| Command | The player runs a command, such as `/spawn` |
| URL | Opens a web page. Minecraft asks first |
| Copy text | Copies a text to the clipboard |

> Minecraft ignores "Suggest in chat" inside books. Use "Command" or "Copy text".

**Text tooltip** shows a text, with colours and pictures, when the mouse is over.

## Placeholders

`%player_name%`, `%player_level%` and the others show each player their own data. The preview uses sample values, so leave some room. The list is in the [plugin's wiki](https://github.com/Obed-source/BookUI/blob/master/wiki/en/placeholders.md).

## Keyboard

| Keys | Action |
|---|---|
| `Ctrl+S` | Export `.bookui` |
| `Ctrl+Shift+S` | Save as `.bb` |
| `Ctrl+O` | Open |
| `Ctrl+Z`, `Ctrl+Y` | Undo, redo |
| `Ctrl+B`, `Ctrl+I`, `Ctrl+U` | Bold, italic, underline |
| `Alt+1` to `Alt+9` | Go to that open book |
| `Tab`, `Enter` in a table | Next cell, cell below |
| `Enter`, `Delete` on a picture | Its options, delete it |
