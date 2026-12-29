---
title: "Group and total rows in the terminal"
description: "Group the rows of a CSV file by a column, count them and total them, in the terminal with nless."
---

# Group and total rows

This tutorial uses the orders from [Explore a CSV file](csv.md).

??? note "The sample file, orders.csv"
    [Download it](../samples/orders.csv), or save these lines as `orders.csv`:

    ```csv
    --8<-- "docs/samples/orders.csv"
    ```

```bash
nless orders.csv
```

## Group by a single column

1. Press `c` and select `status` to jump to it
2. Press `U`. The data is deduplicated by `status`, and a `count` column appears on the left
3. Only the key and count columns are shown. The others are hidden

    The result:

    | count | status    |
    |-------|-----------|
    | 5     | shipped   |
    | 3     | pending   |
    | 2     | cancelled |

    !!! tip "Streaming with pivots"
        If you're watching live data (e.g. `kubectl get pods -w | nless`), the hidden columns automatically reappear when new lines arrive, so you see the full row detail alongside updated counts.

## Drill into a group

1. With the cursor on the `shipped` row, press ++enter++
2. A new buffer opens showing all 5 shipped orders with full detail

## Group by several columns

1. Start from the original data (press `q` to go back to earlier buffers)
2. Press `c` and select `customer`, then press `U`
3. Press `c` and select `status`, then press `U` again
4. Now data is grouped by the combination of `customer` + `status`

    | count | customer | status  |
    |-------|----------|---------|
    | 3     | alice    | shipped |
    | 1     | bob      | pending |
    | ...   | ...      | ...     |

This is equivalent to `SELECT customer, status, COUNT(*) FROM orders GROUP BY customer, status`.

## Totals and averages per group

1. Start from the original data again and group by `status` (`U` on the `status` column)
2. Type `:agg sum(quantity), avg(price)` and press ++enter++
3. A new buffer opens with a column for each, after the key:

    | count | status    | sum(quantity) | avg(price) |
    |-------|-----------|---------------|------------|
    | 5     | shipped   | 13            | 11.99      |
    | 3     | pending   | 7             | 19.99      |
    | 2     | cancelled | 3             | 19.99      |

4. Press `s` on `sum(quantity)` to sort the groups by it

This is `SELECT status, COUNT(*), SUM(quantity), AVG(price) FROM orders GROUP BY status`. The functions are `sum`, `avg`, `min`, `max` and `distinct`.

!!! tip "When a cell isn't a number"
    Sums add the cells that are numbers, as decimals, and leave the rest out. If a `quantity` cell held `n/a` or `$5`, nless would warn you when the buffer opens and name an example, and `=` would list how many cells were left out. See [Aggregates per group](../grouping.md#aggregates-per-group).
