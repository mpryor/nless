---
title: "Filter and sort CSV, JSON and logs in a shell pipeline"
description: "Use nless in the middle of a shell pipeline: as a filter without a screen, or to look at the data and pass it on."
---

# Use nless in a pipeline

nless can stand in the middle of a pipeline: as a filter that never opens a screen, or as a step where you look at the data, change the view and pass it on.

![Filtering in the middle of a pipeline](../assets/demo-pipe.webp)

## Batch mode with `--no-tui`

Use `--no-tui` to skip the TUI entirely. nless reads the data, applies any CLI transforms (`-f`, `-s`, `-u`, `-c`, `-F`), and writes the result to stdout:

```bash
# Filter and sort a CSV, output as TSV
nless data.csv --no-tui -f 'status=shipped' -s 'date=desc' -o tsv
```

```bash
# Extract specific columns from JSON lines
cat events.jsonl | nless --no-tui -c 'timestamp|level|message' -o json
```

```bash
# Convert timestamps to epoch and output as JSON
nless events.csv --no-tui -F 'timestamp -> epoch' -o json
```

```bash
# Convert timestamps to a short time format
cat events.csv | nless --no-tui -F 'timestamp -> %H:%M'
```

Batch mode reads a file the way the TUI does. A line is a row when it splits into as many cells as the header; other lines are left out of the output, never padded or cut to fit, and reported on stderr:

```
nless: 3 lines left out: not 5 columns like the header (first: line 1042)
```

In the TUI the same lines are in the `~` view, and `=` counts them.

A log is read by its format, as in the TUI, and the format is named on stderr:

```bash
nless --no-tui -f 'status=500' -c 'ip|path|status' access.log
```

```
nless: detected log format: Apache/nginx Combined
```

Give `-d` (`-d raw` for the lines as they are, `-d ' '` to split at spaces) to read it another way.

Of an output that holds several tables, batch mode writes the first and says where it ends. `--table` picks another:

```bash
kubectl get all | nless --no-tui --table 2 -o json
```

```
nless: the table ends at line 4: the 4 lines under it are another table, left out (--table 2 reads it)
```

A number past the last table is an error (`nless: --table 4: the input has 3 tables`) and nothing is written.

## Interactive pipe mode

When stdout is a pipe but no CLI transforms are specified, nless opens the TUI normally. When you quit (`q`), the current buffer is automatically written to stdout:

```bash
# Explore interactively, then pipe the result to another tool
nless orders.csv | sort -t, -k2 | uniq
```

The status bar shows **⇥ Pipe (N rows) · Q to send** to remind you that output goes to the pipe on quit. `Q` quits at once and sends the current buffer to stdout. Outside pipe mode it exits without closing the tabs one by one.

## Auto-batch detection

When stdout is a pipe **and** CLI transforms are present, nless automatically uses batch mode (no TUI):

```bash
# Auto-batch: stdout is a pipe + transforms present
cat data.csv | nless -f 'region=US' -s 'revenue=desc' | head -10
```

To override auto-batch and force the TUI open (so you can explore before piping), use `--tui`:

```bash
cat data.csv | nless --tui -f 'region=US' -s 'revenue=desc' | head -10
```

## Output formats

Control the output format with `--output-format` / `-o`:

| Format | Description |
|--------|-------------|
| `csv` | (default) Comma-separated values with header row |
| `tsv` | Tab-separated values with header row |
| `json` | One JSON object per line (JSON Lines) |
| `raw` | Original lines as-is, no column parsing |
| `markdown` | A Markdown table, with the columns padded to line up |
| `html` | An HTML `<table>` |

<!-- check -->
```bash
nless --no-tui -f status=shipped -o markdown orders.csv
```

```
| order_id | customer | product | quantity | price | status  |
| -------- | -------- | ------- | -------- | ----- | ------- |
| 1001     | alice    | widget  | 3        | 9.99  | shipped |
| 1003     | alice    | widget  | 1        | 9.99  | shipped |
| 1005     | bob      | widget  | 5        | 9.99  | shipped |
| 1007     | alice    | gizmo   | 1        | 14.99 | shipped |
| 1009     | dave     | gizmo   | 3        | 14.99 | shipped |
```
