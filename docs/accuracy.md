---
description: "How nless orders columns and works out sums, and how to see that no line of the input was lost on the way."
---

# How the numbers are checked

nless shows figures that people act on, so this page says how they are worked out: how a column is ordered, what goes into a sum, and how to see that no line was lost on the way. To try it on a file with mistakes in it, see [Check your numbers](tutorials/checking-numbers.md).

## How a column is ordered

A column is read as numbers, dates or text from its first 100 rows.

- **Numbers and dates**: empty cells first, then the values in order, then any cells that are not a number (or a date) in text order. A cell counts as a number when it is written as one: `007`, `-3`, `.5`, `5.`, `1e3`, or with thousands separators, `1,200`. `$5`, `12,34`, `5%`, `0x10`, `NaN` and `inf` are text.
- **Text**: empty cells first, then natural order without regard to case, so `Ops-2` comes before `Ops-10`.
- Descending is ascending reversed. Rows that tie stay in the order they arrived.

`--no-tui -s` gives the same order.

## Aggregations are exact

`a` adds up decimal numbers as decimals: `0.1` + `0.2` is `0.3`, and a sum of large integers keeps every digit. A figure that had to be rounded to fit is marked with `≈`. Cells that are not numbers are left out of the sum and counted (`6 non-numeric skipped`).

## Row accounting

`=` answers the question *"do these numbers add up?"* nless takes the source lines and the view's definition (delimiter, columns, filters, grouping), counts again from scratch, and compares the result with what the view shows:

```
1,004 lines read from the input
  −1 header  → 1,003 left
  −2 not parsed into columns, 1 of them blank  → 1,001 left
      e.g. broken line
  −200 filter status =~ /200/  → 801 left
  801 rows → 3 groups by domain
  note: extract 'domain': 1 of 801 rows did not match the pattern and have an empty value
✓ reconciles: view shows 3 groups, counts sum to 801
```

Every source line lands in exactly one place: a header, a line that didn't parse, a row removed by a named filter, or a row in the view. For grouped views the counts must also sum to the rows that reached the grouping step, group by group. [Aggregates](grouping.md#aggregates-per-group) are recounted too: each group's cells are gathered again from the source lines and the figures compared with the ones on screen.

- **✓ reconciles** means the recount agrees with the view.
- **✗ DOES NOT RECONCILE** is shown as an error and lists what differs. Treat the view's numbers as wrong and please report it.
- **? not verified** means part of the view can't be recounted, and says which part. This applies to time windows and to pattern filters (`f`, `:filter`) on the arrival-time or source columns. Expressions that use `_arrival`, including [time buckets](grouping.md#time-buckets), are recounted.

## How a view was built

`V` opens a panel that says how the view in front of you was built. nless reads it off the view itself, so it is the same for a view you built by hand, one an agent built, and one that was changed after it was opened:

```
How this view was built  slow requests

Source
  /data/requests.csv, 241 lines, comma-separated

Steps
  1. extract domain from email via /.*@(?P<domain>.+)/
  2. compute slow = latency > 600
  3. exclude host ~ /h0/
  4. where domain != 'mail.net'
  5. group by domain, slow
  6. aggregate sum(latency), distinct(host)
  7. sort by sum(latency) ▼

Derived columns
  domain          from email, by /.*@(?P<domain>.+)/
  slow            = latency > 600
  sum(latency)    sum of latency, per group
  distinct(host)  distinct values of host, per group

Rows
  241 lines read from the input
    −1 header  → 240 left
    −60 filter host !~ /h0/  → 180 left
    −60 filter where domain != 'mail.net'  → 120 left
    120 rows → 4 groups by domain, slow
  ✓ reconciles: view shows 4 groups, counts sum to 120

Export
  :recipe [path] writes this as a replayable file
```

- **Source** is where the rows come from and how the lines are split.
- **Steps** are listed in the order nless applies them: columns that are worked out first, then filters in the order they were added, then grouping, aggregates and sorting. Columns you hid and the current search come last.
- **Derived columns** lists every column that isn't in the source, with the column it comes from and how.
- **Rows** is the [row accounting](#row-accounting) for the view. It is counted after the panel opens, so on a large input it shows `counting…` for a moment.
- The last block says whether the view can be saved as a [recipe](recipes.md), and if not, why.

`y` copies the panel as text. `j`/`k` scroll, and `q` or `Esc` closes it.

The recount shares nless's line parser, so it checks the pipeline (streaming, caching, grouping), not how a line is split into columns. It runs in the background and costs one pass over the input.
