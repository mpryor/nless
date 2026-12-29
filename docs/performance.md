---
title: "Performance on a million rows"
description: "How long nless takes, and how much memory, to open, sort, filter and group a CSV file of a million rows."
---

# Performance

How long nless takes, and how much memory, for a file of a million rows. The file is 83 MB of CSV with eight columns: names, numbers, dates and text.

## In the app

| Step | Time |
|------|------|
| First rows on screen | 13 ms |
| All rows loaded | 47 ms |
| Jump to the last row | 0.3 ms |
| Search every cell | 15 ms |
| Filter one column | 23 ms |
| Sort by a number column | 29 ms |
| Sort by a text column | 53 ms |
| Group by a column of 4 values | 2.6 ms |
| Group by a column with hundreds of thousands of values | 66 ms |
| Load a million lines of JSON | 73 ms |
| Load a million lines of a Spring Boot log | 71 ms |

## On the command line

The whole run, from starting the program to its end, with the output sent to `/dev/null`.

| Options after `nless --no-tui` | Time | Peak memory |
|--------------------------------|------|-------------|
| none: write every row | 81 ms | 195 MB |
| `-f status=error` | 70 ms | 197 MB |
| `-u city` | 87 ms | 237 MB |
| `-s amount=desc` | 165 ms | 305 MB |
| `-s name=asc` | 181 ms | 321 MB |
| `-o json` | 262 ms | 323 MB |

## On a stream

With 50,000 lines arriving every second, and a sorted, a filtered and a grouped view open over more than 300,000 rows, nless works for 31 ms of each second. The slowest batch of 5,000 lines took 8.5 ms, so a key press does not wait for the stream.

## What it takes in memory

nless holds the text of the input, plus where each cell starts. In the runs above that came to two to four times the size of the file, and it has to fit: nless does not read from disk as you scroll. For a stream that never ends, [set a limit](memory.md).

A compressed file has to be unpacked first, as in `zcat access.log.gz | nless`.

## How this was measured

nless 2.3.0 in December 2026, on an Intel Core i7-9700K with 8 cores and 15 GB of memory, on Linux under WSL2. The files were already in the system's cache. The command-line figures are the median of five runs after one to warm up. The times in the app are from the speed tests in the repository, which press the keys and draw the screen as the app does. The time your terminal takes to show it is not in them.

To measure it on your machine, from a clone:

```bash
python3 scripts/rewrite-bench/gen.py 1000000 > million.csv
time nless --no-tui -s amount=desc million.csv > /dev/null
```

```bash
cargo test --release --bin nless perf_tests -- --ignored --nocapture --test-threads=1
```

[What made the Rust rewrite fast](rust-rewrite.md) explains where the time goes, and compares it with the Python version.
