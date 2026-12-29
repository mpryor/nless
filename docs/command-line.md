---
description: "Every command-line option of nless, for opening files or a pipe with the filters, sort and columns already set, or without the app at all."
---

# Command-line options

```
nless [OPTIONS] [FILENAME]...
```

nless opens the files it is given, or reads standard input when there is none. The options here set up the first view, so that a command you type often can start with its filters and sort in place.

The examples use small sample files: [orders.csv](samples/orders.csv), [access.log](samples/access.log), [pods.txt](samples/pods.txt) and [events.jsonl](samples/events.jsonl). They are run with every change to nless, so the output shown is what it prints.

| To choose | Options |
|-----------|---------|
| What to read | [`FILENAME`](#filename), [`--merge`](#merge), [`--table`](#table), [`--session`](#session), [`--replay`](#replay) |
| How lines are split | [`--delimiter`](#delimiter), [`--raw`](#raw), [`--header`, `--no-header`](#header) |
| Which rows and columns | [`--filters`](#filters), [`--exclude-filters`](#exclude-filters), [`--unique`](#unique), [`--sort-by`](#sort-by), [`--columns`](#columns), [`--time-window`](#time-window), [`--format-timestamp`](#format-timestamp) |
| What a stream does | [`--tail`](#tail), [`--max-lines`](#max-lines), [`--max-memory`](#max-memory), [`--at-limit`](#at-limit) |
| Where the result goes | [`--no-tui`](#no-tui), [`--tui`](#tui), [`--output-format`](#output-format) |
| The app itself | [`--theme`](#theme), [`--keymap`](#keymap), [`--listen`](#listen), [`--demo`](#demo), [`--version`, `--help`](#version) |

## What to read

### `FILENAME` { #filename }

One or more files. Several files open as a [group](tutorials/terminology.md#buffer-groups) each. [`--no-tui`](#no-tui) takes one, or several with [`--merge`](#merge).

```bash
nless access.log orders.csv
```

### `-m`, `--merge` { #merge }

Reads two or more files as one table, with a `_source` column that says which file a row is from. See [Merge files](tutorials/merging.md).

```bash
nless --merge web.log worker.log
```

The first file names the columns. With `--no-tui` the files are written as one table, with `_source` as its first column, in the order you name them:

```bash
nless --no-tui --merge -f 'level=ERROR' web.log worker.log
```

### `--table N` { #table }

Of an output that holds several tables, such as `kubectl get all`, the one to read, counted from 1. The app opens every table in a tab of its own and shows this one first. With `--no-tui` it is the one written; without the option that is the first.

```bash
kubectl get all | nless --no-tui --table 2 -o json
```

### `-S`, `--session NAME` { #session }

Loads a [saved session](tutorials/sessions.md) in the app.

```bash
nless -S my-session app.log
```

### `--replay RECIPE` { #replay }

Rebuilds a view from a [recipe](recipes.md) that `:recipe` wrote, checks it, and writes the table to standard output. The app does not open. Give the input file after it, `-` for standard input, or nothing to use the file the recipe was made from.

```bash
nless --replay slow-requests.recipe.json other.csv
```

## How lines are split

### `-d`, `--delimiter DELIMITER` { #delimiter }

Without it nless works out how the lines are split. Give one to decide yourself:

| Value | Splits at |
|-------|-----------|
| Any text, such as `,` or `::` | That text |
| `' '` | Every run of spaces |
| `'  '` (two spaces) | Two or more spaces, for lined-up output whose values hold single spaces |
| `json`, `yaml`, `kv` | JSON, YAML, or `key=value` pairs |
| `raw` | Nothing: whole lines |
| A regex with named groups | A column for each group |

<!-- check -->
```bash
nless --no-tui -d '(?P<ip>\S+) .*"(?P<request>[^"]+)" (?P<status>\d+)' access.log | head -4
```

```
ip,request,status
203.0.113.7,POST /api/orders HTTP/1.1,201
203.0.113.7,GET /api/users HTTP/1.1,200
198.51.100.9,GET /api/orders HTTP/1.1,200
```

### `--raw` { #raw }

Shows whole lines without columns, the same as `-d raw`.

### `--header`, `--no-header` { #header }

nless works out whether the first line names the columns. `--header` says that it does, whatever it looks like. `--no-header` says that it is a row, and the columns are then numbered `col1`, `col2` and so on.

<!-- check -->
```bash
printf 'alice,3\nbob,5\n' | nless --no-tui --no-header
```

```
col1,col2
alice,3
bob,5
```

## Which rows and columns

A column name matches whatever its case: `-u namespace` finds `NAMESPACE`. When several names differ only in case, the exact one is used. A name that fits no column, or more than one, is reported:

<!-- check -->
```bash
nless --no-tui -f 'state=shipped' orders.csv
```

```
nless: no column named 'state' (columns: order_id, customer, product, quantity, price, status)
```

### `-f`, `--filters COLUMN=PATTERN` { #filters }

Keeps the rows where the column matches a regex, ignoring case. The pattern may match anywhere in the cell, so use `^` and `$` for the whole of it. `any=PATTERN` looks in every column. Can be repeated: a row must then match all of them.

<!-- check -->
```bash
nless --no-tui -f 'status=shipped' -f 'customer=^alice$' orders.csv
```

```
order_id,customer,product,quantity,price,status
1001,alice,widget,3,9.99,shipped
1003,alice,widget,1,9.99,shipped
1007,alice,gizmo,1,14.99,shipped
```

The pattern cannot contain `=`. Use `.` in its place, or filter in the app.

### `-x`, `--exclude-filters COLUMN=PATTERN` { #exclude-filters }

Leaves out the rows that match. The format is that of `-f`, and it can be repeated.

<!-- check -->
```bash
nless --no-tui -x 'status=Running' pods.txt -o markdown
```

```
| NAMESPACE  | NAME                   | READY | STATUS           | RESTARTS    | AGE |
| ---------- | ---------------------- | ----- | ---------------- | ----------- | --- |
| default    | worker-7c9f8b5d4-hj2lm | 0/1   | CrashLoopBackOff | 41 (3m ago) | 3h  |
| monitoring | alertmanager-0         | 0/2   | Pending          | 0           | 8m  |
```

### `-u`, `--unique COLUMN` { #unique }

In the app, groups the rows by the column and counts them, as [`U`](grouping.md) does. Repeat it to group by several columns.

```bash
nless -u namespace -u status pods.txt
```

With `--no-tui` it writes the first row of each group, without a count:

<!-- check -->
```bash
nless --no-tui -u status orders.csv
```

```
order_id,customer,product,quantity,price,status
1001,alice,widget,3,9.99,shipped
1002,bob,gadget,1,24.99,pending
1004,carol,gizmo,2,14.99,cancelled
```

### `-s`, `--sort-by COLUMN=asc|desc` { #sort-by }

Sorts by one column. Numbers sort as numbers and dates as dates: see [How a column is ordered](accuracy.md#how-a-column-is-ordered). It can be given once.

<!-- check -->
```bash
nless --no-tui -s 'price=desc' orders.csv | head -4
```

```
order_id,customer,product,quantity,price,status
1002,bob,gadget,1,24.99,pending
1006,dave,gadget,2,24.99,pending
1010,bob,gadget,1,24.99,cancelled
```

### `-c`, `--columns REGEX` { #columns }

Shows only the columns whose name matches, ignoring case. Put `|` between several.

<!-- check -->
```bash
nless --no-tui -c 'order_id|customer|status' orders.csv | head -4
```

```
order_id,customer,status
1001,alice,shipped
1002,bob,pending
1003,alice,shipped
```

### `-w`, `--time-window WINDOW` { #time-window }

In the app, shows only the rows that arrived in the last stretch of time: `30s`, `5m`, `1h`. End it with `+` to keep the window moving. Put a column first to go by its timestamps. It is an error with `--no-tui`. See [Work with time](tutorials/time-windows.md#filtering-by-time-window).

```bash
kubectl get events -w | nless -w '5m+'
nless -w 'timestamp 1h' events.csv
```

### `-F`, `--format-timestamp 'COLUMN -> FORMAT'` { #format-timestamp }

Writes a column of timestamps another way: `epoch`, `relative`, or a format such as `%H:%M`. `FROM>TO` before the format converts between time zones. A column that is not there is not reported.

<!-- check -->
```bash
nless --no-tui -F 'time -> UTC>US/Eastern %H:%M:%S' events.jsonl | head -3
```

```
time,level,service,event,ms
04:00:01,info,api,request,12
04:00:02,info,api,request,18
```

## What a stream does

These are for the app. [Memory and limits](memory.md) has the details.

### `--tail` { #tail }

Starts in tail mode, with the cursor kept on the newest row. `t` switches it off and on.

### `--max-lines N` { #max-lines }

Keeps only the newest `N` lines of each input: `100000`, `100k` or `2m`. The status bar counts the lines dropped. `0` turns a saved limit off for this run. No limit is the default. It is an error with `--no-tui`, which reads the whole input.

### `--max-memory SIZE` { #max-memory }

Keeps nless to about this much memory: `500mb` or `2gb`. The oldest lines are dropped, as many as it takes. `0` turns a saved limit off for this run. No limit is the default, and it is an error with `--no-tui`.

### `--at-limit drop|pause|disconnect` { #at-limit }

What happens when a limit is full. `drop`, the default, lets the oldest lines go. `pause` stops reading and drops none. `disconnect` closes the input, so that its writer is not left waiting.

```bash
kubectl get events -w | nless --tail --max-lines 100k
```

## Where the result goes

### `--no-tui` { #no-tui }

Reads the input, applies the options and writes the result to standard output, without opening the app. [Use nless in a pipeline](tutorials/pipes.md) has more examples. This also happens by itself when the output is piped and `-f`, `-x`, `-u`, `-s`, `-c` or `-F` is given:

<!-- check -->
```bash
nless -f 'status=^5' -c 'path|status' access.log | sort | uniq -c | sort -rn
```

```
      3 /api/users,502
      3 /api/orders,502
      1 path,status
nless: detected log format: Apache/nginx Combined
```

The table goes to standard output, and notices such as the detected log format to standard error. A line that does not split into as many cells as the header is left out and counted there, never padded or cut to fit.

### `--tui` { #tui }

Opens the app even when the output is piped and there are filters. `Q` then sends the view to the next program.

```bash
nless --tui -f 'status=shipped' orders.csv | wc -l
```

### `-o`, `--output-format FORMAT` { #output-format }

| Format | What is written |
|--------|-----------------|
| `csv` | Comma-separated, with a header. The default. Lines end in CRLF, as [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180) has it |
| `tsv` | Tab-separated, with a header |
| `json` | One JSON object to a line. Every value is a string |
| `raw` | The lines as they were read, those that the filters keep. `-c` and `-F` are errors with it |
| `markdown` | A Markdown table, lined up |
| `html` | An HTML `<table>` |

<!-- check -->
```bash
nless --no-tui -f 'product=gizmo' -o json orders.csv
```

```
{"order_id": "1004", "customer": "carol", "product": "gizmo", "quantity": "2", "price": "14.99", "status": "cancelled"}
{"order_id": "1007", "customer": "alice", "product": "gizmo", "quantity": "1", "price": "14.99", "status": "shipped"}
{"order_id": "1009", "customer": "dave", "product": "gizmo", "quantity": "3", "price": "14.99", "status": "shipped"}
```

## The app itself

### `-t`, `--theme NAME` { #theme }

The [color theme](configuration.md#themes) for this run, such as `nord`. The default is the one saved with `T`.

### `-k`, `--keymap NAME` { #keymap }

The [keymap](configuration.md#keymaps) for this run: `vim`, `less`, `emacs` or one of your own. The default is the one saved with `K`.

### `--listen` { #listen }

Lets an AI agent on this machine read and drive the session. See [Working with an agent](agents.md).

### `--demo` { #demo }

Shows the name of each key on screen as you press it, for recordings.

### `--version`, `-h`, `--help` { #version }

Print the version, or the list of options, and exit.

## Exit status

| Exit status | Meaning |
|--------|---------|
| `0` | It worked. Lines may have been left out, and standard error says so |
| `1` | A file, a column, a pattern or a recipe could not be used. Nothing was written to standard output, except for some messages about a badly written option |
| `2` | An option that nless does not know, or a value it does not take. With `--replay`: the view was built but could not be verified, and no table was written |
