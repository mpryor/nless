---
title: "Explore a CSV file in the terminal"
description: "Open a CSV file in the terminal with nless and sort, search and filter it, step by step, with a sample file."
---

# Explore a CSV file

Create a file called `orders.csv`:

```csv
order_id,customer,product,quantity,price,status
1001,alice,widget,3,9.99,shipped
1002,bob,gadget,1,24.99,pending
1003,alice,widget,1,9.99,shipped
1004,carol,gizmo,2,14.99,cancelled
1005,bob,widget,5,9.99,shipped
1006,dave,gadget,2,24.99,pending
1007,alice,gizmo,1,14.99,shipped
1008,carol,widget,4,9.99,pending
1009,dave,gizmo,3,14.99,shipped
1010,bob,gadget,1,24.99,cancelled
```

Open it:

```bash
nless orders.csv
```

![Searching, filtering, sorting and grouping a CSV](../assets/demo-csv.webp)

## Navigate the data

- `j` / `k` to move up and down
- `h` / `l` to move left and right
- `g` to jump to the first row, `G` to jump to the last
- `0` to jump to the first column, `$` to jump to the last
- `c` to pick a column by name and jump to it

## Search for a value

1. Press `/`, type `alice`, press ++enter++
2. The first match is highlighted. Press `n` to jump to the next match, `p` to go back.

## Filter to a specific customer

1. Press `c` and select `customer` to jump to that column
2. Press `f`, type `bob`, press ++enter++
3. A new buffer opens showing only Bob's orders
4. Press `q` to close the filtered buffer and return to the original

## Quick filter by cell value

1. Move the cursor to a cell that says `shipped`
2. Press `F`. The column is instantly filtered to only `shipped` rows

## Sort a column

1. Press `c` and select `price` to jump to the price column
2. Press `s` to sort ascending (indicated by `▲`)
3. Press `s` again to sort descending (`▼`)
4. Press `s` once more to clear the sort

!!! tip "Numbers sort as numbers"
    nless reads a column as numbers, dates or text and sorts it that way: `9` comes before `120`, and in a text column `web-2` comes before `web-10`. A cell that is not a number in a column of numbers, such as `n/a`, comes after the numbers. See [How a column is ordered](../accuracy.md#how-a-column-is-ordered).

## Column aggregations

1. Press `c` and select `quantity` to jump to that column
2. Press `a`. A notification shows count, distinct, sum, avg, min, and max for the visible rows
3. Try filtering first (`f` on `status` for `shipped`), then press `a` again. Aggregations update to reflect only filtered rows

## Exclude rows

1. Press `c` and select `status`
2. Press `e`, type `cancelled`, press ++enter++
3. Cancelled orders are excluded from the view
