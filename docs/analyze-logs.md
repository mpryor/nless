---
title: "Analyze log files in the terminal"
description: "Analyze web server, application and JSON logs with a TUI or on the command line: find errors, count them by endpoint or minute, and list slow requests."
---

# Analyze log files in the terminal

nless opens a log as a table: one column for the time, one for the status, one for the path. You can then ask the log questions with single keys, or put the same filters in a command.

```bash
nless access.log
kubectl logs -f deploy/api | nless
```

There is nothing to configure for [22 common formats](tutorials/log-formats.md), such as Apache and nginx access logs, syslog and the Python and Spring Boot loggers, nor for JSON logs. For any other format, [give a pattern](#logs-in-your-own-format).

The answers below come from two small logs: [access.log](samples/access.log), from a web server, and [events.jsonl](samples/events.jsonl), with one JSON object on each line.

## Which requests failed? { #errors }

Open `access.log`, press `c` and pick `status`, then press `f` and type `^5`. Only the server errors are left, in a new tab. `^[45]` shows the client errors too.

The same on the command line, with the columns you want to see:

<!-- check -->
```bash
nless --no-tui -f 'status=^5' -c 'timestamp|method|path|status' access.log
```

```
timestamp,method,path,status
01/Mar/2026:09:05:13 +0000,GET,/api/orders,502
01/Mar/2026:09:05:38 +0000,GET,/api/users,502
01/Mar/2026:09:06:08 +0000,GET,/api/users,502
01/Mar/2026:09:06:23 +0000,POST,/api/orders,502
01/Mar/2026:09:07:02 +0000,GET,/api/users,502
01/Mar/2026:09:07:50 +0000,GET,/api/orders,502
nless: detected log format: Apache/nginx Combined
```

## Which endpoints return the errors? { #endpoints }

With the errors filtered, press `c` and pick `path`, then press `U` to group by it:

| count | path        |
|-------|-------------|
| 3     | /api/orders |
| 3     | /api/users  |

Press ++enter++ on a group to see its requests. You can start with the view already made:

```bash
nless -f 'status=^5' -u path access.log
```

`--no-tui` prints rows, without counts, so in a script let `uniq` do the counting:

<!-- check -->
```bash
nless --no-tui -f 'status=^5' -c path access.log |
  tail -n +2 | sort | uniq -c
```

```
      3 /api/orders
      3 /api/users
nless: detected log format: Apache/nginx Combined
```

## When did the errors start? { #when }

With the errors filtered, type `:bucket timestamp 1m` to count them per minute:

| count | timestamp_1m         |
|-------|----------------------|
| 2     | 2026-03-01 09:05:00Z |
| 2     | 2026-03-01 09:06:00Z |
| 2     | 2026-03-01 09:07:00Z |

All six errors fall in three minutes, which looks more like one outage than like a bug that comes and goes. A minute without errors has no row. [Time buckets](grouping.md#time-buckets) lists the other sizes.

## Which requests are slow? { #slow }

In `events.jsonl`, `ms` is how long each event took. Move to that column and press `s` until the largest is first, or type a limit: `:where ms > 1000`.

<!-- check -->
```bash
nless --no-tui -s ms=desc -c 'time|service|ms' events.jsonl | head -4
```

```
time,service,ms
2026-03-01T09:00:04Z,payments,5003
2026-03-01T09:00:15Z,payments,5001
2026-03-01T09:00:09Z,payments,812
```

To compare the services, group by `service` with `U`, then type `:agg max(ms), avg(ms)`:

| count | service  | max(ms) | avg(ms)     |
|-------|----------|---------|-------------|
| 3     | api      | 18      | 15          |
| 3     | payments | 5003    | 3605.333333 |
| 2     | web      | 44      | 41.5        |

The access log has no durations, because the usual Apache and nginx format leaves them out. If yours adds them at the end of the line, use a pattern of your own.

## Follow a log as it is written { #live }

Pipe the stream in and press `t` to stay at the newest line. Filters, groups and counts are kept up to date as lines arrive.

```bash
tail -f access.log | nless
kubectl logs -f deploy/api | nless
```

To look at the last few minutes only, press `@` and type `5m+`. [Follow live output](tutorials/streaming.md) goes on from here, and [memory and limits](memory.md) is about streams that never end.

## Logs in your own format { #logs-in-your-own-format }

[app.log](samples/app.log) has the time, a level and a message. nless finds those three by itself. To split the message as well, press `D` and type a regular expression in which each named group is a column, or give it with `-d`:

<!-- check -->
```bash
nless --no-tui -f level=ERROR \
  -d '(?P<date>\S+) (?P<time>\S+) (?P<level>\w+) +(?P<method>\w+) (?P<path>\S+) (?P<status>\d+) user=(?P<user>\w+)' \
  app.log
```

```
date,time,level,method,path,status,user
2025-03-01,08:01:45,ERROR,POST,/api/orders,500,bob
2025-03-01,08:02:33,ERROR,GET,/api/orders/99,500,carol
2025-03-01,08:04:00,ERROR,DELETE,/api/users/5,403,eve
2025-03-01,08:05:10,ERROR,POST,/api/orders,500,bob
nless: 1 line left out: not 7 columns like the header (first: line 2)
```

One line of the file, `configuration reloaded`, doesn't fit the pattern, and nless says so. In the app, `~` shows such lines. [Log formats](tutorials/log-formats.md) shows how to save a pattern under a name.

## Can I trust the counts? { #trust }

Press `=` on any view to recount it from the lines of the file. For the errors by endpoint, it says:

```
40 lines read from the input
  −34 filter status =~ /^5/  → 6 left
  6 rows → 2 groups by path
✓ reconciles: view shows 2 groups, counts sum to 6
```

[How nless keeps results correct](accuracy.md) explains what is checked.

## When another tool is the better choice { #other-tools }

- **[lnav](https://lnav.org)** merges many log files into one timeline and lets you query them with SQL. It also knows far more log formats.
- **[GoAccess](https://goaccess.io/)** makes a report of a web server's traffic, in the terminal or as an HTML page, with no questions to ask.
- **`grep`** is enough when you know the text you are looking for.

nless suits you when you don't know the question yet, or when the log is mixed with other things to read, such as CSV files and `kubectl` output. [How nless compares](comparisons.md) has more on lnav and Toolong.

## Next

- [Analyze a web server log](tutorials/web-server.md), step by step
- [Analyze CSV files](analyze-csv.md)
- [Install nless](install.md), or [try it in the browser](https://nless.dev/)
