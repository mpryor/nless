---
description: "Write the rows on screen, with their columns and order, from nless to a file."
---

# Export results

`W` writes the view on screen to a file: its rows, its columns and its order.

??? note "The sample file, orders.csv"
    [Download it](../samples/orders.csv), or save these lines as `orders.csv`:

    ```csv
    --8<-- "docs/samples/orders.csv"
    ```

```bash
nless orders.csv
```

1. Press `c` and select `status`, then press `f` and type `shipped`
2. Press `c` and select `quantity`, then press `s` to sort
3. Press `W`, type `shipped-orders.csv`, press ++enter++

The output format is inferred from the file extension:

| Extension | Format |
|-----------|--------|
| `.csv` | CSV (comma-separated) |
| `.tsv` | TSV (tab-separated) |
| `.json`, `.jsonl` | JSON Lines (one object per row) |
| `.txt`, `.log` | Raw (tab-separated, no header) |
| `.md`, `.markdown` | Markdown table |
| `.html` | HTML table |
| anything else | CSV (default) |

So `shipped-orders.json` would write JSON Lines, `shipped-orders.tsv` would write tab-separated, and `shipped-orders.md` a Markdown table to paste into a pull request or a wiki.

## Copy a single cell

Move the cursor to any cell and press `y` to copy its contents to the clipboard.

## Write to stdout

Press `W` and type `-` to write to stdout and exit, for use by another program:

```bash
nless data.csv  # filter and sort, then W and -
```
