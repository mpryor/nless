---
description: "The commands nless takes after a colon, and the expressions for filtering rows and computing columns."
---

# Commands and expressions

Press `:` and type a command. [Type commands in ex mode](tutorials/ex-mode.md) is a short walk through the ones used most, and `?` in nless searches this list.

## Rows and columns

| Command | Alias | Action |
|---------|-------|--------|
| `:sort <col> [asc\|desc]` | | Sort by column name (cycles if no direction given) |
| `:filter <col> <pat>` | `:f` | Filter column by pattern |
| `:exclude <col> <pat>` | `:e` | Exclude matches from column |
| `:where <condition>` | | Keep rows that meet a condition, e.g. `:where latency > 500 && status != 200` (see [Expressions](#expressions)) |
| `:let <name> = <expr>` | `:add-column` | Add a column computed from other columns, e.g. `:let secs = latency / 1000` |
| `:agg <fn>(<col>), ...` | `:aggregate` | In a pivot, add [aggregates per group](grouping.md#aggregates-per-group), e.g. `:agg sum(amount), avg(amount)` |
| `:bucket <col> <size>` | | Group rows into [time buckets](grouping.md#time-buckets) by a column of timestamps, e.g. `:bucket time 5m`, or by when each row was read: `:bucket _arrival 5m` |
| `:s/pat/rep/` | | Substitute pattern in the current column |
| `:s/pat/rep/g` | | Substitute pattern in all columns |

## Splitting the lines

| Command | Alias | Action |
|---------|-------|--------|
| `:delim <d>` | `:delimiter` | Change delimiter or format |
| `:header` | | Read the first line as the header |
| `:noheader` | | Read the first line as a row, with the columns numbered |

## Files and output

| Command | Alias | Action |
|---------|-------|--------|
| `:w [path]` | `:write` | Write buffer to file (prompts if no path) |
| `:recipe [path]` | | Export the view as a [recipe](recipes.md) that `nless --replay` rebuilds (default path: `<input name>.recipe.json`) |
| `:o <path>` | `:open` | Open file in a new group |
| `:q` | `:quit` | Close buffer or quit |
| `:q!` | `:quit!` | Pipe to stdout and exit |

## Moving and marks

| Command | Alias | Action |
|---------|-------|--------|
| `:<number>` | | Jump to line number |
| `:<number>%` | | Jump to percentage of file (e.g. `:50%` jumps to the middle) |
| `:mark <a-z>` | | Set a mark at the current row |
| `:marks` | | List all marks in the current buffer |
| `:delmark <a-z>` | `:delmarks` | Delete mark(s) (e.g. `:delmark a` or `:delmark abc`) |
| `:delmarks!` | | Delete all marks, those of an agent too |

## Inputs and memory

[Memory and limits](memory.md) says what each of these does to a stream.

| Command | Alias | Action |
|---------|-------|--------|
| `:limit <N\|off>` | | Keep only the newest N lines of each input, in this run |
| `:limit <size>` | | Keep the newest lines that fit that much memory (`500mb`, `2gb`), in this run |
| `:limit <N\|size> pause` | | Stop reading at the limit and drop no line; `:limit drop` lets the oldest go again |
| `:limit <N\|size> disconnect` | | Close the input at the limit and keep what was read up to it |
| `:drop` | | Drop the rows read so far; the stream goes on |
| `:pause` | | Stop reading the inputs; nothing is lost |
| `:resume` | | Read the inputs again |
| `:disconnect` | | Close this tab's input for good: its writer is let go, what was read stays |
| `:memory` | `:mem` | Show the memory nless holds and what is left |
| `:prof` | `:profile` | Open a tab of bars: nless's own memory, speed and work, a reading a second |
| `:prof table` | | Show the readings as rows, to sort, filter and write out; `:prof` shows the bars again |

## Settings and the app

| Command | Alias | Action |
|---------|-------|--------|
| `:set theme <name>` | | Switch theme |
| `:set keymap <name>` | | Switch keymap |
| `:set max-lines <N\|off>` | | Keep only the newest N lines of each input, in every run |
| `:set max-memory <size\|off>` | | Keep nless to about that much memory, in every run |
| `:set at-limit <drop\|pause\|disconnect>` | | What a full limit does, in every run: the oldest lines go, reading waits, or the input is closed |
| `:audit` | | Open the [log](agents.md#the-agents-group-and-its-log) of what agents did in this session, the same as `o` |
| `:help` | | Show the help screen |

## Suggestions while you type

The `:` prompt suggests commands as you type, and once a command is typed it helps with what the command takes:

- **The suggestions are the command's arguments**: columns, then what goes with a column (`asc` or `desc` for `:sort`, the column's values for `:filter` and `:exclude`, a type for `:type`), sizes and what to do at the limit for `:limit`, the delimiters for `:delim`, files for `:w`, `:o` and `:recipe`, the marks there are for `:delmark`, and the settings and their values for `:set`. A suggestion that needs it says what it does beside it (`limit 500mb pause — at the limit, stop reading: nothing is dropped`).
- **A line above the suggestions shows how the command is written**, with the argument you are typing in bold and what it is beside it: `sort <column> [asc|desc]  the column to sort by`. A command with nothing to suggest (`:mark`, `:s/…/…/`) shows the line alone, and a command that takes nothing says so.
- **`:where` and `:let` are completed a piece at a time**: a column or a function, then a comparison, then the values of the column being compared (a number bare, text in quotes), then `&&` or `||` to go on.
- The values suggested are those of the first 2,000 rows shown, so a value further down may be missing from the list. Typing it works all the same.

`Tab` and `Shift+Tab` go through the suggestions, `Enter` on a highlighted one runs it, and `Esc` puts the list and the line away (a second `Esc` closes the prompt).

## Expressions

`:where` and `:let` take an expression over the columns of a row. Each opens a new buffer, like the other filters.

```
:where latency > 500 && status != 200
:where contains(lower(msg), "timeout") or code =~ "^5"
:let seconds = latency / 1000
:let slow = latency > 500
```

| Syntax | Meaning |
|--------|---------|
| `latency`, `` `response time` `` | A column. Use backticks when the name has spaces or punctuation. Names ignore case. |
| `500`, `1.5`, `"text"`, `'text'` | A number, or quoted text (no escapes; use the other quote to include one) |
| `+` `-` `*` `/` | Arithmetic. It is exact decimal arithmetic: `0.1 + 0.2` is `0.3`. |
| `==` `!=` `<` `<=` `>` `>=` | Comparison (`=` also means `==`) |
| `=~` `!~` | Matches / does not match a quoted regex, ignoring case, like the `f` filter |
| `&&` `\|\|` `!` | And, or, not. The words `and`, `or`, `not` work too. |
| `contains(a, b)` `startswith(a, b)` `endswith(a, b)` | Text tests, case-sensitive |
| `len(a)` `upper(a)` `lower(a)` | Text length and case |
| `abs(x)` `round(x, digits)` | `round` rounds halves away from zero, as a spreadsheet does |
| `bucket(time, '5m')` | The start of the [time bucket](grouping.md#time-buckets) a timestamp falls in, as text. Unknown when the cell is not a timestamp. |

How values are compared:

- A column compared with a number is compared as a number: `status != 200`.
- A column compared with quoted text is compared as text, exactly: `zip == "01234"`, `date >= "2026-01-01"`.
- Two columns are compared as numbers when both cells are numbers, otherwise as text.
- A cell may have thousands separators: `1,234` is 1234. In the expression itself, write the number without them. `$5`, `12%`, `5ms` and `12,34` are text.

Expressions are strict, so a wrong number is never produced quietly:

- Mistakes are rejected when you press Enter. For example `status > "500"` is refused, because quoted text would be compared alphabetically (where `1000` sorts before `500`).
- When a row can't be evaluated (text or an empty cell where a number is needed, or division by zero), the result is unknown. `:where` leaves that row out and `:let` leaves the cell empty. nless warns you when this happens, and [row accounting](accuracy.md#row-accounting) (`=`) reports how many rows it affected, with examples.
- A cell that isn't a number is never equal to a number, so `status != 200` keeps a row whose status is `n/a`. Whether it is greater or less is unknown, so `status > 200` leaves that row out and reports it.
- Of the columns nless adds itself, `_arrival` (when the row was read, in UTC) can be used in expressions, e.g. `bucket(_arrival, '1m')`. `count`, `_source` and [aggregate](grouping.md#aggregates-per-group) columns can't.
