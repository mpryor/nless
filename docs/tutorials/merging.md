---
title: "Merge CSV and log files into one table"
description: "Read several CSV or log files as one table in the terminal, with a column that says which file each row came from."
---

# Merge files

Several files can be read as one table, in order of arrival, with a `_source` column that says which file each row came from.

## Merge on the command line

Create two sample files. The first is `web.log`:

```
timestamp,level,message
2024-01-15T10:00:01,INFO,User login
2024-01-15T10:00:03,ERROR,Database timeout
2024-01-15T10:00:05,INFO,Request completed
```

The second is `worker.log`:

```
timestamp,level,message
2024-01-15T10:00:02,INFO,Job started
2024-01-15T10:00:04,WARN,Retry attempt 1
2024-01-15T10:00:06,INFO,Job completed
```

Merge them from the command line:

```bash
nless -m web.log worker.log
```

This opens the app. With `--no-tui` the same table is written out.

The merged view has the rows of both, in order of arrival, with `_source` pinned on the left. You can filter by `_source` to isolate one file's data (e.g. `f` on the `_source` column, then type `web.log`).

!!! note "Files with different delimiters"
    When the files don't share a delimiter, such as a CSV and a TSV, the merged view opens in raw mode: whole lines, with the `_source` column. `--delimiter` overrides that.

## Open files as separate groups

Without `-m`, each file opens in a buffer group of its own:

```bash
nless web.log worker.log metrics.tsv
```

Switch between groups with `}` and `{`. Each group has its own filters, sort and columns.

## Merge buffers that are open

1. Open two files as separate groups with `O`
2. Press `M` to open the merge picker
3. Select the buffer you want to merge with the current one
4. A new "merged" tab appears with combined data and the `_source` column

The `_source` column can be hidden/shown like any other column with `C`, or with `X` when the cursor is on it.
