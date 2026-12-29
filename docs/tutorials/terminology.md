---
description: "The words the nless documentation uses: buffers, groups, and the others you meet in the app."
---

# Buffers, groups and other terms

nless shows data in **buffers**, and keeps the buffers of one input together in a **group**. The rest of the documentation uses these words, and the ones in the table at the end of this page.

## Buffers

A **buffer** is a single view of data. When you open a file, nless creates a buffer to display it. Buffers are tabs: several can be open at once, and you switch between them.

Buffers are created automatically when you:

- **Filter** (`f` / `F` / `e` / `E`): a new buffer opens showing only the matching (or excluded) rows
- **Drill into a pivot** (++enter++ on a grouped row): a new buffer opens with the detail rows behind that group
- **Create one manually** (`N`): a fresh buffer from the original data

Switch between buffers with `L` (next) and `H` (previous), or press `1`–`9` to jump directly. Press `q` to close the current buffer. When the last buffer is closed, nless exits.

Each buffer has its own sort order, search, visible columns and scroll position. One can be sorted by price while another is filtered to a single customer.

## Buffer groups

A **buffer group** is a collection of related buffers. Each input has a group, which holds the buffers made from it.

New groups are created when you:

- **Open a file** (`O`): creates a group with a `📄` icon
- **Run a shell command** (`!`): creates a group with a `⏵` icon indicating a streaming source
- **Start nless with a file argument**: the initial group

Switch between groups with `}` (next) and `{` (previous). Press `R` to rename a group.

What you filter, pivot or open with `N` stays in the group, and works on that group's data.

## Other key terms

| Term | Meaning |
|------|---------|
| **Delimiter** | The character or pattern used to split each line into columns. Auto-detected for CSV, TSV, JSON, and space-aligned formats. Change with `D`. |
| **Column delimiter** | A secondary delimiter applied to a single column to split it into sub-columns (`d`). Supports `json`, `kv` (key=value pairs), regex, and string delimiters. A naming wizard prompts you to rename each new column after splitting. Columns that look splittable show a `⑃` label in the header. |
| **Pivot / Unique key** | Mark columns with `U` to group rows by their values, adding a `count` column. Multiple `U` presses create composite keys. |
| **Filter** | A regex applied to a column (or all columns) to show only matching rows. |
| **Exclude filter** | The inverse: hides the rows that match the pattern. |
| **Pinned column** | A column frozen to the left side of the screen with `m`. It stays visible when you scroll sideways, which keeps a timestamp, a name or an ID in view on a wide table. Shown with a `P` label in the header. |
| **Tail mode** | Keeps the cursor pinned to the bottom so you always see the latest data as it streams in (`t`). |
| **Highlights** | New rows from streaming sources appear highlighted in green. Press `x` to clear. |
| **Limit** | A ceiling on the lines or the memory nless holds from a stream (`--max-lines`, `--max-memory`, `:limit`). At the limit the oldest lines go, or reading waits, or the input is closed. |
| **Mark** | A letter given to a row so that you can jump back to it (`:mark a`, then `'a`). |
| **Row accounting** | A recount of the view from its source lines, showing where every line went and whether the numbers on screen add up (`=`). |
| **Recipe** | A file that says how a view is made from its input (`:recipe`). `nless --replay` rebuilds the view from it and checks the result. |
