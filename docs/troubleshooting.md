# Troubleshooting

## The columns are wrong

### Everything is in one column, or split in the wrong places

nless guesses from the first lines. Press `D` to see the other ways to split them, the likeliest first, with a preview in the table. Type a delimiter or a regex if none fits. On the command line use [`--delimiter`](command-line.md#delimiter).

### The first row became the header, or the header is a row

Press `^` to change it, or start with `--no-header` or `--header`.

### Some lines are missing

A line that does not split into as many cells as the header is left out and counted, not padded to fit. Press `~` to see those lines and `=` for the count. With `--no-tui` the count is on standard error:

<!-- check -->
```bash
nless --no-tui payments.csv > paid.csv
```

```
nless: 1 line left out: not 5 columns like the header (first: line 14)
```

If most lines are missing, the delimiter is wrong: see above.

### A sort by number starts with text

Cells that are not numbers, such as `$5`, `5%` or `n/a`, sort after the numbers, so a descending sort puts them first. Filter them out, or see [How a column is ordered](accuracy.md#how-a-column-is-ordered).

## A filter does not match

- `-f` and `f` take a regex, in which `.`, `(`, `[`, `$` and `|` have a meaning of their own. Put a backslash before one to match it as it is.
- The pattern can match anywhere in the cell: `status=50` also matches `150`. Use `^50$` for the whole cell.
- With `-f` the pattern cannot contain `=`:

    <!-- check -->
    ```bash
    nless --no-tui -f 'path=a=b' access.log
    ```

    ```
    Invalid filter format: path=a=b. Expected format is column=value or any=value
    ```

    Write `.` in its place.

## The app does not open

nless writes the result and exits when its output is piped or redirected and a filter, sort or column option is given. Add `--tui` to open the app all the same.

## `--merge` prints nothing { #merge-prints-nothing }

`--merge` works in the app only. With `--no-tui`, or with the output piped and a filter, sort or column option given, the files are not read: nless reads standard input in their place, and waits for it or prints nothing. This is a known fault, [#124](https://github.com/mpryor/nless/issues/124).

Without `--merge`, `--no-tui` reads only the first of several files and does not mention the others. Run nless once for each file:

```bash
for f in web.log worker.log; do nless --no-tui -f 'level=ERROR' "$f"; done
```

## A `.gz` file shows garbage

nless does not unpack files. Use `zcat access.log.gz | nless`, or `gzcat` on macOS.

## Copying does not reach the clipboard

nless copies with `pbcopy`, `clip.exe`, `wl-copy`, `xclip` or `xsel`, the first that it finds. Without one, as over SSH, it asks the terminal to copy (OSC 52). Some terminals have that turned off, and tmux needs `set -g set-clipboard on`.

## The program before nless hangs

When nless is paused, or full with `--at-limit pause`, the program that writes to it has to wait. `:resume` reads on, and `:disconnect` lets the program go. See [Memory and limits](memory.md).

## It uses too much memory

nless keeps every line it reads. `:memory` shows what takes the space, `:limit 100k` keeps only the newest lines, and `--max-lines` or `--max-memory` sets the limit at the start.

## Start again with the default settings

Settings are in `~/.config/nless/config.json`. Move that file away to go back to the defaults. Your saved sessions and views are in folders of their own and stay.

## Report a bug

If the numbers in a view look wrong, press `=`. When it says `DOES NOT RECONCILE`, that is a bug in nless. [Open an issue](https://github.com/mpryor/nless/issues) with the output of `nless --version`, the command you ran and, if you can share them, a few lines of the input.
