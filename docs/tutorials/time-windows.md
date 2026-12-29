---
title: "Filter logs by time"
description: "Narrow a stream to its last few minutes in nless, or a file by a column of timestamps."
---

# Work with time

nless records when each row arrived, so a stream can be narrowed to its last few minutes. The same works on a timestamp column of a file.

## Viewing arrival timestamps

Start a streaming source:

```bash
ping localhost | nless
```

1. Wait for a few lines to arrive
2. Press `A` to toggle the `_arrival` column. It appears pinned on the left, showing the UTC timestamp (with millisecond precision) when each row was received
3. Press `A` again to hide it

## Filtering by time window

The `@` key lets you show only rows that arrived within a time window of now:

1. Press `@` and type `30s` to show only the last 30 seconds of data
2. Rows older than 30 seconds are filtered out
3. Supported formats: `30s`, `5m`, `1h`, `2h30m`, `2d`, or a plain number (treated as minutes)
4. To clear the time window, press `@` and type `0`, `off`, `clear`, or `none`

## Rolling time windows

Append `+` and the window rolls: rows leave the view as they get too old.

1. Press `@` and type `1m+`
2. The window automatically refreshes every few seconds, dropping rows older than 1 minute
3. The status bar shows the active window duration

## Combining time windows with other features

Time windows work alongside filters, sorts, and pivots:

1. Start with: `kubectl get events -w | nless`
2. Press `@` and type `5m+` to see only the last 5 minutes (rolling)
3. Press `c` and select `TYPE`, then press `f` and type `Warning` to narrow to warnings
4. Press `c` and select `REASON`, then press `U` to pivot. The view counts the reasons of the last 5 minutes, and stays up to date

## Column-based time windows

A window can also go by the timestamps in a column. That gives the last 5 minutes of the log, instead of the rows that arrived in the last 5 minutes.

Create a file called `server.log`:

```csv
timestamp,level,service,message
2024-01-15 09:50:00,INFO,auth,User login
2024-01-15 09:55:00,WARN,gateway,High latency detected
2024-01-15 09:58:00,ERROR,billing,Payment timeout
2024-01-15 10:00:00,INFO,auth,Token refreshed
2024-01-15 10:02:00,INFO,gateway,Request completed
2024-01-15 10:04:00,ERROR,auth,Invalid credentials
```

```bash
nless server.log
```

1. nless auto-detects `timestamp` as a DATETIME column
2. Press `@` and type `timestamp 5m`. Only rows within the last 5 minutes of the log's timestamps are shown (relative to the max timestamp in the column, not wall clock)
3. Press `@` and type `off` to clear

The autocomplete suggests column-prefixed durations (e.g. `timestamp 5m`, `timestamp 15m+`) for any detected DATETIME column.

## Counting rows per stretch of time

A time window narrows the view to recent rows. To see how activity is spread over time, group the rows into time buckets instead.

Using the same `server.log`:

1. Type `:bucket timestamp 5m` and press ++enter++. Each row is counted in the five-minute stretch its timestamp falls in, in time order:

    ```
     count │ timestamp_5m
     ──────┼─────────────────────
         1 │ 2024-01-15 09:50:00
         2 │ 2024-01-15 09:55:00
         3 │ 2024-01-15 10:00:00
    ```

2. Move to the `09:55:00` row and press ++enter++ on the `timestamp_5m` cell to see the two rows it counted
3. Press `q` to go back, then `=` to check that every row of the file is in a bucket

The bucket comes from the clock time written in the cell, never from your machine's time zone, so the counts are the same wherever the file is read. A row whose timestamp can't be read is kept in a group of its own and nless tells you how many there are. See [Time buckets](../grouping.md#time-buckets) for the sizes and timestamp formats.

If you are watching a stream that has no timestamp column, type `:bucket _arrival 1m` instead to count rows by the minute in which nless read them.

## Convert timestamps

You can convert a timestamp column to a different display format. A new buffer opens with the converted values, which you can sort, filter and search.

Using the same `server.log`:

1. Press `@` and type `timestamp -> relative`. Timestamps become `2h ago`, `5m ago`, etc.
2. Press `q` to close the converted buffer
3. Press `@` and type `timestamp -> %H:%M:%S`. Timestamps become `09:50:00`, `09:55:00`, etc.
4. Press `q` to close

`timestamp -> epoch` gives Unix epoch seconds, and `timestamp -> UTC>US/Eastern %H:%M:%S` converts from UTC to Eastern time. The autocomplete suggests common time zones when you type `>`.

The autocomplete after `->` shows format options with example output (e.g. `iso → 2024-01-15T10:30:00`, `relative → 2h ago`).

## From the command line

You can also set a time window on startup:

```bash
kubectl get events -w | nless --tail -w '5m+'
```

Column-based windows work from the CLI too:

```bash
nless server.log -w 'timestamp 5m'
```
