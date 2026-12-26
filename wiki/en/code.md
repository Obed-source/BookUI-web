# Code mode

**View > Code** shows the book as text, in a language similar to BBCode. Both modes edit the same book, so you can change between them at any time.

```
[book title="Guide" author="Staff"]

[page id=cover]
[h1]Guide[/h1]
[center]Hello, %player_name%[/center]
[hr]
[link page=ranks]Ranks[/link]

[page id=ranks]
[table]
| Rank | Homes |
|:--|--:|
| Squire | 3 |
| Duke | 12 |
[/table]
[center][img=diamond_sword* size=32 hover="[color=gold]Fang[/color]"][/center]
```

Some things are only in code mode:

| Code | What it is for |
|---|---|
| `[if dialog]...[else]...[/if]` | Different content in each edition |
| `[if %player_level%>=30]...[/if]` | Content that depends on the player |
| `[if on=name]...[/if]` | Content that depends on a toggle |
| `[define name]...[/define]` and `[use=name]` | Pieces that are repeated |
| `[cols=2]...[next]...[/cols]` | Columns |

The whole language, with its limits and examples, is in [SKILL.md](https://github.com/Obed-source/BookUI-web/blob/master/docs/bookui-bb/SKILL.md). The **AI docs** button of the editor downloads the same file.
