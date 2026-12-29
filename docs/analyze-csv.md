---
title: "Analyze CSV files in the terminal"
description: "Analyze a CSV file with a TUI or on the command line: sort and filter rows, total a column per group, compute new columns, and convert to JSON or Markdown."
---

# Analyze CSV files in the terminal

nless opens a CSV file as a table that you sort, filter and total with single keys. There is no import and no query language, and a file of a million rows opens in about [a tenth of a second](performance.md).

```bash
nless orders.csv
```

Files split by tabs, semicolons or pipes work the same way: nless finds the delimiter by itself. The answers below come from two small files, [orders.csv](samples/orders.csv) and [payments.csv](samples/payments.csv).

## Which rows match? { #filter }

Press `c` and pick `customer`, then press `f` and type `alice`. The matching rows open in a new tab, and the file itself is never changed. Another `f` narrows them further.

For numbers, or for more than one column, type a condition: `:where price > 10 && status == "shipped"`.

On the command line:

<!-- check -->
```bash
nless --no-tui -f customer=alice -c 'order_id|product|quantity' orders.csv
```

```
order_id,product,quantity
1001,widget,3
1003,widget,1
1007,gizmo,1
```

## What are the largest values? { #sort }

Move to a column and press `s` to sort by it, and `s` again to turn the order around. Numbers are sorted as numbers.

<!-- check -->
```bash
nless --no-tui -f status=shipped -s price=desc orders.csv
```

```
order_id,customer,product,quantity,price,status
1007,alice,gizmo,1,14.99,shipped
1009,dave,gizmo,3,14.99,shipped
1001,alice,widget,3,9.99,shipped
1003,alice,widget,1,9.99,shipped
1005,bob,widget,5,9.99,shipped
```

## What is the total per customer? { #totals }

Open `payments.csv`, press `c` and pick `customer`, press `U` to group by it, then type `:agg sum(amount), avg(amount)`:

| count | customer | sum(amount) | avg(amount) |
|-------|----------|-------------|-------------|
| 4     | acme     | 435.85      | 108.9625    |
| 3     | globex   | 380.20      | 126.733333  |
| 3     | initech  | 1299.90     | 649.95      |
| 2     | umbrella | 0.10        | 0.1         |

Press ++enter++ on a customer to see the payments behind the total. `min`, `max` and `distinct` work as `sum` does, and [Group and total rows](tutorials/pivoting.md) covers groups of several columns.

## Can I compute a new column? { #compute }

Yes. `orders.csv` has a quantity and a price, but no total. Leave out the cancelled orders and add one:

```
:where status != "cancelled"
:let total = quantity * price
```

Then group by `customer` with `U` and type `:agg sum(total)`. Sorted by that sum:

| count | customer | sum(total) |
|-------|----------|------------|
| 2     | dave     | 94.95      |
| 2     | bob      | 74.94      |
| 3     | alice    | 54.95      |
| 1     | carol    | 39.96      |

The arithmetic is decimal, so `0.1 + 0.2` is `0.3`. [Expressions](commands.md#expressions) lists what a condition or a column can contain.

## What about messy files? { #messy }

`payments.csv` has two amounts that aren't numbers, `n/a` and `$75`, and a last line that isn't a payment. A total that skipped them without a word would mislead you, so nless warns you, and `=` accounts for every line:

```
14 lines read from the input
  −1 header  → 13 left
  −1 not parsed into columns  → 12 left
      e.g. -- exported 2026-03-01 by billing --
  12 rows → 4 groups by customer
note: sum(amount), avg(amount): 2 cells are not numbers
and are left out (in 2 groups, e.g. '$75')
✓ reconciles: view shows 4 groups, counts sum to 12
```

So initech's 1299.90 is without the `$75`. [How nless keeps results correct](accuracy.md) says more.

## Can I convert the result? { #convert }

`-o` writes JSON, Markdown, TSV and more, and `W` saves what you see in the app to a file.

<!-- check -->
```bash
nless --no-tui -f customer=alice -c 'order_id|product|quantity' \
  -o json orders.csv
```

```
{"order_id": "1001", "product": "widget", "quantity": "3"}
{"order_id": "1003", "product": "widget", "quantity": "1"}
{"order_id": "1007", "product": "gizmo", "quantity": "1"}
```

<!-- check -->
```bash
nless --no-tui -f customer=alice -c 'order_id|product|quantity' \
  -o markdown orders.csv
```

```
| order_id | product | quantity |
| -------- | ------- | -------- |
| 1001     | widget  | 3        |
| 1003     | widget  | 1        |
| 1007     | gizmo   | 1        |
```

## When another tool is the better choice { #other-tools }

- **[qsv](https://github.com/dathere/qsv)** and **[Miller](https://miller.readthedocs.io/)** suit scripts better: both join files and compute statistics per group without a screen, which `--no-tui` can't do.
- **[VisiData](https://www.visidata.org/)** is a workbench in the terminal: it edits cells, joins sheets and draws plots.
- **[csvlens](https://github.com/YS-L/csvlens)** is a smaller viewer, if you only want to look through a file. It also runs on Windows.

nless suits you when you want to explore a file and see the rows behind every number. [How nless compares](comparisons.md) has more on VisiData and csvlens.

## Next

- [Explore a CSV file](tutorials/csv.md), step by step
- [Analyze log files](analyze-logs.md)
- [Install nless](install.md), or [try it in the browser](https://nless.dev/)
