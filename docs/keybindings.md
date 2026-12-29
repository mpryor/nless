---
title: "Keys and mouse"
description: "Every key in nless, a terminal pager with vi-like keys: moving, searching, sorting, filtering, grouping and exporting, and what the mouse does."
---

# Keys

Every key in nless, and what the mouse does. These are the keys of the `vim` keymap, the default; [other keymaps](configuration.md#keymaps) can be chosen. Press `?` in nless to search this list. What you type after `:` is under [Commands and expressions](commands.md).

## Buffers

| Key | Action |
|-----|--------|
| `1`–`9` | Select the buffer at the corresponding index |
| `L` | Select the next buffer |
| `H` | Select the previous buffer |
| `q` | Close the current active buffer, or quit if all buffers are closed. When stdout is a pipe, the current buffer is auto-written to stdout on quit. |
| `Q` | Quit at once, without closing the tabs one by one. In pipe mode the current buffer goes to stdout |
| `N` | Create a new buffer from the original data |
| `r` | Rename the current buffer |
| `M` | Merge the current buffer with another one: a new tab with the rows of both and a `_source` column |

## Groups

| Key | Action |
|-----|--------|
| `}` | Switch to the next buffer group |
| `{` | Switch to the previous buffer group |
| `R` | Rename the current group |
| `O` | Open a file in a new buffer group |

Several files on the command line, as in `nless file1.csv file2.csv`, open as a group each.

## Navigation

| Key | Action |
|-----|--------|
| `h` | Move cursor left |
| `l` | Move cursor right |
| `←` / `→` | Move cursor left or right; along a cell wider than the screen, or a raw line, scroll half a screen at a time |
| `PageUp` / `PageDown`, `shift` + arrows | While `d` or `D` shows a preview: scroll it |
| `j` | Move cursor down |
| `k` | Move cursor up |
| `0` | Jump to first column |
| `$` | Jump to final column |
| `g` | Jump to first row |
| `G` | Jump to final row |
| `w` | Move cursor right |
| `b` / `B` | Move cursor left |
| `ctrl+u` | Page up |
| `ctrl+d` | Page down |
| `c` | Select a column to jump the cursor to |

## Marks

| Key | Action |
|-----|--------|
| `:mark a`–`z` | Set a mark at the current row |
| `'` + `a`–`z` | Jump to a mark |
| `''` | Jump to the previous cursor position |
| `.` | Go to the next [row an agent marked](agents.md#rows-it-shows-you) |

## Column visibility

| Key | Action |
|-----|--------|
| `C` | Prompt for a regex filter to selectively display columns, or `all` to see all columns |
| `m` | Pin or unpin the current column to the left side of the screen, where it stays when you scroll sideways |
| `>` | Move the current column one to the right |
| `<` | Move the current column one to the left |
| `X` | Hide the current column from the view |
| `A` | Toggle the `_arrival` metadata column showing when each row was received |

## Grouping { #pivoting }

| Key | Action |
|-----|--------|
| `U` | Mark the selected column as part of a composite key to group records by, adding a `count` column pinned to the left |
| `enter` | While over a composite key column, dive into the data behind the pivot: exactly the rows that group counted (the whole key, case and all) |
| `:bucket time 5m` | Group rows into five-minute stretches by a column of timestamps, in time order (see [Time buckets](grouping.md#time-buckets)) |
| `:agg sum(col), avg(col)` | In a pivot, add a column per group: `sum`, `avg`, `min`, `max` or `distinct` of a column (see [Aggregates per group](grouping.md#aggregates-per-group)) |

When a pivot is active, the view focuses on just the key columns and `count`. If new data streams in, all columns are automatically revealed so you can see the full row detail alongside the updated counts. See [Groups and time buckets](grouping.md).

## Filtering

| Key | Action |
|-----|--------|
| `f` | Filter the current column and prompt for a filter |
| `F` | Filter the current column by the highlighted cell |
| `e` | Exclude from the current column and prompt for a value |
| `E` | Exclude the current column by the highlighted cell |
| `\|` | Filter ALL columns and prompt for a filter |
| `&` | Apply the current search as a filter across all columns |
| `:where <condition>` | Filter by an expression over several columns, e.g. `:where latency > 500 && status != 200` (see [Expressions](commands.md#expressions)) |
| `@` | Set a time window to show only recent rows (e.g. `5m`, `1h`, `30s`). Append `+` for rolling mode (e.g. `5m+`). Prefix with a column name to filter by parsed timestamps (e.g. `timestamp 5m`). Use `->` to convert a column's format (e.g. `timestamp -> relative`, `ts -> UTC>US/Eastern %H:%M`) |

## Searching and highlighting { #searching-highlighting }

| Key | Action |
|-----|--------|
| `/` | Prompt for a search value and jump to the first match |
| `*` | Search all columns for the current highlighted cell value |
| `n` | Jump to the next match |
| `p` | Jump to previous match |
| `+` | Pin the current search as a highlight, in a color you choose. Duplicate patterns are blocked. Press `+` with no active search to clear all highlights. |
| `-` | Select a pinned highlight to navigate between its matches with `n`/`p`, select the 🎨 option to recolor it, or select the 🗑 option to remove it. Each highlight shows its match count. |

## Sorting

| Key | Action |
|-----|--------|
| `s` | Toggle ascending/descending sort on the current column |
| `a` | Show aggregations for the current column (count, distinct, sum, avg, min, max) |
| `=` | Row accounting: recount the view from its source lines and show where every line went |
| `V` | Recipe panel: how this view was built, step by step |
| `o` | [Log of what an agent did](agents.md#the-agents-group-and-its-log) in this session. Again for the next agent, and after the last to go back |

## Output

| Key | Action |
|-----|--------|
| `W` | Prompt for a file to write the current buffer to. The extension gives the format (`.csv`, `.tsv`, `.json`, `.jsonl`, `.txt`, `.log`, `.md`, `.markdown`, `.html`); `-` writes CSV to stdout |
| `y` | Copy the contents of the currently highlighted cell to the clipboard |
| `:recipe [path]` | Export the view as a recipe: a file that rebuilds it from the input without the TUI |

## Shell commands

| Key | Action |
|-----|--------|
| `!` | Run a shell command and pipe its output into a new buffer |

## Delimiter and parsing { #delimiter-file-parsing }

| Key | Action |
|-----|--------|
| `D` | Choose how the lines are split. The list has the delimiters, your saved log formats and the built-in ones (syslog, Apache, HAProxy, Spring Boot, etc.) and what you typed before, the likeliest first with its confidence and columns. Type to narrow it, or type what is not in it: a delimiter, a regex with named capture groups, `raw`, `json`, `yaml`, `kv` for lines of key=value pairs, or `  ` for double-space aligned output like kubectl. The table previews the highlighted one or what you typed, and `Enter` applies it |
| `d` | Split a column into more columns using a columnar delimiter (`json`, `kv` for key=value pairs, a log format, regex with named capture groups, or any string). The choices are rated on the column's values, the likeliest first with its confidence, and the table previews the highlighted one. `json` and `kv` make a column of every key in the column, not only those of the cursor's cell. After splitting, a naming wizard prompts you to rename each new column. |
| `^` | Read the first line the other way: as a row, with the columns numbered `col1`, `col2`, …, or as the header. The choice stays when the delimiter changes |

## JSON

| Key | Action |
|-----|--------|
| `J` | Select a JSON field under the current cell to add as a column |

## Tail mode

| Key | Action |
|-----|--------|
| `t` | Toggle tail mode, which keeps the cursor at the bottom as new data arrives |
| `x` | Clear the highlighting of new rows |

## Excluded lines

| Key | Action |
|-----|--------|
| `~` | Open the lines that no open buffer of the group shows: those that did not parse, and those a filter removed if no other buffer has them |

## Themes and keymaps { #themes-keymaps }

| Key | Action |
|-----|--------|
| `T` | Open the theme selector to switch color schemes |
| `K` | Open the keymap selector to switch keybinding presets |

## Sessions and views { #sessions-views }

| Key | Action |
|-----|--------|
| `S` | Open the session menu, to save, load, rename or delete sessions. A session holds all buffer groups and their state, for one data source. When opening a file that matches a saved session, nless prompts to restore it. With another file open, it asks whether to use the session on that file or to open the one it was saved with. |
| `v` | Open the view menu, to save, load, rename or delete views. A view holds the settings of one buffer (filters, sort, columns, highlights), for use on any data. Undo restores the buffer to its previous state. |

## Help

| Key | Action |
|-----|--------|
| `?` | Show the help screen with all keybindings |
| `#` | Type a caption and show it over the table for a few seconds, for demos and recordings. `nless --demo` names each key on screen as you press it |

In the help screen, `/` searches the keybindings or the ex-mode commands. The words can come in any order and form (`columns splitting` finds `Split column`), and an action is also found by what other tools call it: `cut`, `awk`, `grep -v`, `uniq`, `order by`, `yank`, `freeze`. `Enter` leaves the search box and keeps the list filtered, `/` goes back to the box, and `Esc` in the box clears the search.

To see what one key does, type only that key: `b`, `G`, `ctrl+d`, `alt+F`. You get what it is bound to in the keymap you use and nothing else, or that it is not bound. Case counts: `g` and `G` are two keys. The name of a key that is also a word, such as `space`, `tab` or `left`, shows the key first and then whatever else the word finds.

To see one ex command, type it with its colon: `:sort`, `:w`, `:set theme`. Any of its names will do (`:f` is `:filter`), and it works on either tab. On the **Ex Mode** tab one letter is read as a command too, and a word that is a command, such as `drop`, comes first among what is found.

The **Config** tab changes the settings in place: the theme, the keymap, `show_getting_started` and `status_format`. A change applies and is saved to the config file right away.

| Key | Action |
|-----|--------|
| `j` / `Tab`, `k` / `Shift+Tab` | Next and previous control |
| `Enter` / `Space` | Open the list of themes or keymaps, choose from it, switch `show_getting_started`, or press **Reset** |
| `Up` / `Down` | Move through an open list (`Esc` closes it without choosing) |
| `Enter` in `status_format` | Apply the format typed. `Esc` puts the saved one back, and **Reset** the default |

In the `status_format` box letters are text, so `j`, `k` and `q` are typed: leave it with `Tab` or `Down`.

## Mouse { #mouse-interactions }

| Target | Action | What it does |
|--------|--------|--------------|
| Column header | Click | Sort by that column. Click again to reverse |
| Pivot row | Double-click | Open the rows behind the group, as `enter` does |
| Buffer tab, group bar | Click | Switch to that buffer or group |
| Help hint | Click | Open the help screen |
| Menu bar | Click | Open a menu. Move to another while one is open to switch |
| Anywhere on the table | Scroll | Move the cursor 3 rows |

### Right-click { #context-menus-right-click }

| On | The menu has |
|----|--------------|
| A cell | Copy cell, search cursor word, filter by value, exclude value, add highlight, sort column |
| A column header | Sort column, pin or unpin column, hide column, move left, move right, split column, pivot |
| A buffer tab | Rename buffer, close buffer |
| The group bar | Rename group, close group |

## Menu bar

Each item shows its key.

| Menu | Items |
|------|-------|
| File | Open file, new buffer, rename buffer, merge buffers, rename group, write to file, run command, close buffer |
| View | Show/hide columns, jump to column, toggle arrival timestamps, toggle tail mode, column aggregations, row accounting, how this view was built, view excluded lines, reset highlights, select theme, select keymap, sessions, views |
| Data | Change delimiter or format, split column, undo column split, extract JSON key, first line: header or row, time window |
| Search | Search, next match, previous match, search to filter, filter column, exclude from column, filter all columns, add highlight, navigate highlights |

<script>
// these sections were on this page: their anchors lead to the pages they are on now
(() => {
  const to = {
    "aggregates-per-group": "grouping/#aggregates-per-group", "time-buckets": "grouping/#time-buckets",
    "how-a-column-is-ordered": "accuracy/#how-a-column-is-ordered", "aggregations-are-exact": "accuracy/#aggregations-are-exact",
    "row-accounting": "accuracy/#row-accounting", "how-a-view-was-built": "accuracy/#how-a-view-was-built",
    recipes: "recipes/", memory: "memory/", "ex-mode": "commands/", expressions: "commands/#expressions",
  }[location.hash.slice(1)];
  if (to) location.replace("../" + to);
})();
</script>
