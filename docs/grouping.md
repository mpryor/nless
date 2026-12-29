---
title: "Count, sum and average per group or time bucket"
description: "Group rows in the terminal with nless: counts, sums, averages, minimums and maximums per group, and groups by minute, hour or day."
---

# Groups and time buckets

`U` groups the rows by the current column and counts them. Press it on more columns to add them to the key, and on a key column to take it out again. This page has the rules for the figures you can add to a group and for grouping by time. For a walk through it, see [Group and total rows](tutorials/pivoting.md).

## Aggregates per group

A pivot counts the rows of each group. `:agg` adds other figures about the same rows, each as a column after the key columns:

```
:agg sum(amount)
:agg sum(amount), avg(amount), min(amount), max(amount), distinct(region)
```

It opens a new buffer, like a filter does. The columns sort like any other (`s`, or `:sort sum(amount) desc`), update as rows arrive, and `enter` on a group still opens the rows behind it.

- `sum`, `avg`, `min` and `max` use the cells that are numbers, and add them as decimals: the sum is exactly the sum of the cells as written. `avg` is rounded to four more decimal places than the cells have, and at least six.
- **A cell that is not a number is left out, and nless says so.** When the view opens you get a warning such as `sum(amount): 32 cells are not numbers and are left out (in 10 groups, e.g. '$5')`. [Row accounting](accuracy.md#row-accounting) (`=`) repeats it and also counts the empty cells that were left out. Whether a cell is a number is decided cell by cell, not from the column's type, so a few stray values can't change how the rest are read.
- A group with no number at all shows an empty cell, not `0`.
- `distinct` counts the different values in the group. An empty cell is one of them.
- A filter can't be applied to `count` or an aggregate column, because they're worked out after the rows have been filtered. Filter the rows first, or sort by the column.
- Removing the last key column (`U` on it) removes the aggregates with the grouping.

## Time buckets

`:bucket <column> <size>` counts rows per stretch of time, using a column of timestamps:

```
:bucket time 5m
```

```
 count │ time_5m
 ──────┼─────────────────────
    41 │ 2026-03-09 13:55:00
   112 │ 2026-03-09 14:00:00
    97 │ 2026-03-09 14:05:00
```

It adds a column named after the column and the size (`time_5m`) that holds the start of the bucket each row falls in, groups by it and sorts in time order. The result is an ordinary pivot: `enter` on a bucket opens the rows it counted, `:agg sum(latency), max(latency)` adds figures per bucket, counts keep up as rows arrive, and [row accounting](accuracy.md#row-accounting) (`=`), the [recipe panel](accuracy.md#how-a-view-was-built) (`V`) and [`:recipe`](recipes.md) work as they do for any other pivot. Run it on a view that is already grouped to add the bucket to the key, for example errors per status per hour.

The size is a number and a unit, `s`, `m`, `h` or `d`, and units can be combined (`1h30m`). **It must divide a day evenly**, so that buckets start at midnight: `10s`, `1m`, `5m`, `15m`, `1h`, `6h` and `1d` are fine, `7m` and `2d` are refused.

The same file gives the same buckets on every machine and on every day:

- **The clock time written in the cell is what is rounded down.** nless never converts it to the machine's time zone. A UTC offset written in the cell is kept: `2026-03-09T14:07:31+02:00` is in the bucket `2026-03-09 14:05:00+02:00`, and `Z` or `+00:00` is shown as `Z`. Two rows written with different offsets are therefore in different buckets, even when they are the same moment.
- **A Unix time is read as UTC**, in seconds (10 digits, with or without a fraction) or milliseconds (13 digits): `1773065251` is in `2026-03-09 14:05:00Z`.
- **A syslog time has no year, and neither has its bucket**: `Mar  9 14:07:31` is in `Mar 09 14:05:00`. nless does not guess the year. These buckets sort as text, so a log that spans several months is not in time order.
- The other formats read are `2026-03-09 14:07:31` (with `T`, a fraction or an offset, or the date alone), `2026/03/09 14:07:31` and the web server log form `09/Mar/2026:14:07:31 +0200`.
- **A cell that is not a timestamp is not dropped.** Its bucket is empty, those rows are a group of their own at the top, and nless warns with the number of rows when the view opens. Row accounting repeats the count.

Buckets follow each other without overlapping, and a stretch of time in which nothing happened has no row.

**When the data has no timestamp of its own, bucket by arrival.** `:bucket _arrival 1m` groups rows by when nless read them, and `_arrival` does not have to be on screen (`A`). This suits a live stream, such as `kubectl get events -w`, whose rows only say how old they are. Three things are different from a column of the data:

- **Arrival times are UTC**, like the `_arrival` column itself, and neither shows an offset.
- **A file is read when it is opened**, so all its rows land in one or two buckets. The same goes for the lines a stream had already written before nless started reading.
- **The buckets belong to this run.** Row accounting recounts them, because nless keeps the time each line was read, but reading the same data again gives other times. `:recipe` therefore refuses such a view, and a saved session that is opened again has new arrival times.

`:bucket` is short for a computed column and a group key. `bucket(time, '5m')` is a function in [expressions](commands.md#expressions), so `:let slot = bucket(time, '5m')` followed by `U` on `slot` builds the same view under a name of your choosing, and `:where bucket(time, '1h') == '2026-03-09 14:00:00'` keeps one hour.
