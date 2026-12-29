---
description: "Type commands by name in nless, such as conditions over several columns, which no key can do."
---

# Type commands in ex mode

Press `:` for a prompt that takes commands by name. Most of what the keys do can be typed there, and some things, such as conditions over several columns, can only be typed.

??? note "The sample file, orders.csv"
    [Download it](../samples/orders.csv), or save these lines as `orders.csv`:

    ```csv
    --8<-- "docs/samples/orders.csv"
    ```

```bash
nless orders.csv
```

## Rewrite cell values

1. Press `c` and select `status` to jump to that column
2. Press `:` and type `s/shipped/delivered/`. All `shipped` values in the status column become `delivered`
3. Press `:` and type `s/pending/in-progress/g`. The `g` flag applies the substitution across all columns, not just the current one

## Filtering and sorting by name

1. Press `:` and type `filter customer alice`. A new buffer opens with only Alice's rows
2. Press `q` to close the filtered buffer
3. Press `:` and type `sort price`. Sorts by the price column (cycles asc → desc → none)
4. Press `:` and type `sort price desc`. Sorts descending directly
5. Press `:` and type `exclude status cancelled`. Removes cancelled orders

## File operations

1. Press `:` and type `w filtered.csv`. Writes the current buffer to `filtered.csv`
2. Press `:` and type `o other-data.csv`. Opens a file in a new buffer group
3. Press `:` and type `q`. Closes the current buffer (same as pressing `q`)

## Settings

1. Press `:` and type `set theme monokai`. Switches to the monokai theme
2. Press `:` and type `set keymap emacs`. Switches to emacs keybindings
3. Press `:` and type `delim ,`. Changes the delimiter to comma

## The prompt helps as you type

The prompt suggests commands, and once a command is typed it suggests what the command takes.

1. Press `:` and type `so`. The list shows `sort — sort by column`
2. Go on to `sort ` with a space after it. The list is now the columns, from `sort order_id` to `sort status`
3. Go on to `sort price `. The list is `sort price asc — smallest first` and `sort price desc — largest first`
4. Clear the line and type `set `. The list is the settings there are, with what each one does. `limit ` lists sizes and what to do at the limit in the same way

A line above the list shows how the command is written and what the part you are typing is. After `:where price ` it reads:

```
where <condition>  a comparison: == != > >= < <= =~ !~; then && or || to add another
```

Press ++tab++ and ++shift+tab++ to go through the suggestions, and ++enter++ on a highlighted one to run it. ++esc++ puts the list away, and a second ++esc++ closes the prompt.

## Filter with a condition

`:filter` matches one column against a pattern. `:where` takes a condition over any of the columns, with numbers compared as numbers. Open the file again, so that the changes made above are out of the way:

```bash
nless orders.csv
```

1. Press `:` and type `where ` with a space after it. The list is the columns, and after them functions such as `contains(`
2. Type `price `. The list is the comparisons, with what each one means, from `== — is equal to` to `!~ — does not match the regular expression`
3. Type `> `. The list is the values in the `price` column: `14.99`, `24.99`, `9.99`. Type `10`
4. Type ` && status != `. The list is the values of `status`, in quotes because they are text. Type `'cancelled'`, or press ++tab++ to choose it
5. The line now reads `:where price > 10 && status != 'cancelled'`. Press ++enter++

A new buffer opens with the four orders that cost more than 10 and were not cancelled (1002, 1006, 1007 and 1009). The status bar shows `Filter: where price > 10 && status != 'cancelled'`.

## Add a column worked out from others

1. In the same buffer, type `:let total = quantity * price` and press ++enter++
2. A new buffer opens with a `total` column: `24.99`, `49.98`, `14.99` and `44.97`

The arithmetic is exact decimal arithmetic, so `0.1 + 0.2` is `0.3`. The new column sorts, filters, groups and adds up like any other.

## Mistakes are refused, not guessed at

Type `:where price > '10'` and press ++enter++. nless refuses it and leaves the prompt open for you to correct: quoted text is compared as text, where `9.99` comes after `10`, and that is almost never what a price comparison means. Take the quotes off and it runs.

The whole expression language, and how values are compared, is under [Expressions](../commands.md#expressions).

## Jump around a long file, and mark your place

Make a file of 400 rows:

```bash
awk 'BEGIN { print "line,level,message"; for (i = 1; i <= 400; i++) print i "," (i % 23 ? "INFO" : "WARN") ",request " i " handled" }' > long.csv
nless long.csv
```

1. Type `:50%` and press ++enter++. The cursor is in the middle of the file, and the status bar shows `Row: 201/400`
2. Type `:mark a`. The row is marked as `a`
3. Type `:320`. The cursor is on row 320. Type `:mark b`
4. Press `'` and then `a`. The cursor is back on row 201
5. Press `'` twice. The cursor goes back to where it was before the jump, row 320
6. Type `:marks` to list the marks, `:delmark a` to delete one, and `:delmarks!` to delete them all

A mark is a letter from `a` to `z`, and belongs to the buffer it was set in: a filtered buffer opened from this one starts with none.
