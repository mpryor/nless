---
description: "Read plain text in nless, without columns: when a file opens that way, and how to ask for it."
---

# Read plain text

When nless finds no delimiter, or when you ask for it, a file opens in **raw mode**: plain text, with no columns. Skipping the columns also makes it the quickest way to open a very large file.

## When raw mode is used

A file opens in raw mode when:

- The input has no consistent delimiter (e.g. source code, config files, free-form logs)
- You pass `--raw` on the command line

You can also switch any buffer to raw mode (and back) with `D`. While you choose or type a delimiter there, the table shows the first lines split by it. Scroll it with ++page-up++, ++page-down++ and ++shift++ with an arrow key, or the mouse. Nothing changes until you press ++enter++.

## Browse plain text

Create a file called `app.conf`:

```
# Application configuration
[server]
host = 0.0.0.0
port = 8080
workers = 4

[database]
url = postgresql://localhost:5432/mydb
pool_size = 10
timeout = 30

[logging]
level = INFO
format = %(asctime)s %(levelname)s %(message)s
file = /var/log/app.log
```

```bash
nless app.conf
```

nless finds no consistent delimiter and opens the file in raw mode. The background is slightly tinted, which tells the two modes apart.

## Navigate the file

- `j` / `k` to scroll line by line
- `g` to jump to the top, `G` to the bottom
- `ctrl+d` / `ctrl+u` to page down and up
- `←` / `→` or `h` / `l` to scroll horizontally for long lines, `$` to the end of the line and `0` back to its start

## Search within raw text

1. Press `/`, type `database`, press ++enter++
2. Press `n` to jump to the next match, `p` to go back

## Switch between raw text and columns

Create a file called `mixed.log`:

```
=== Server Startup Log ===
Generated at: 2025-03-01 08:00:00
Environment: production
---
timestamp,level,message,user,ip
2025-03-01 08:00:01,INFO,server started,system,10.0.0.1
2025-03-01 08:00:15,INFO,GET /api/health,system,10.0.0.1
2025-03-01 08:01:22,WARN,rate limit exceeded,alice,10.0.0.50
2025-03-01 08:01:45,ERROR,internal server error,bob,10.0.0.51
2025-03-01 08:02:10,INFO,GET /api/users,alice,10.0.0.50
2025-03-01 08:02:33,ERROR,database timeout,carol,10.0.0.52
```

```bash
nless mixed.log
```

nless detects the CSV data and skips the preamble header lines automatically, parsing `timestamp`, `level`, `message`, `user`, `ip` as columns. If you'd rather see the raw text:

1. Press `D` and select `raw`. The file is shown as plain text with no column splitting
2. Press `D` again and select `,`. The data is re-parsed as CSV

## Force raw mode on the command line

For large files where you don't need column parsing, `--raw` skips delimiter inference entirely:

```bash
nless --raw /var/log/syslog
```

nless shows the first lines while the rest load, and draws only what is on screen, so a file of a million lines responds at once.

## Data without a header

Some output has no header line: `mount`, `du -sh *`, `wc -l *`, `/proc/meminfo`, an export of numbers.

```bash
du -sh /var/log/* | nless
```

When the first line is a row like the ones under it, nless keeps it as a row and names the columns `col1`, `col2` and so on. A notice says so when the data opens. Use those names where a column is asked for, as in `-s col1=desc`.

nless only does this when the first line gives it away: it holds a value that could not name a column (a size, a path, a timestamp) in a column of such values, or a word that nearly every line has in the same place. A first line of plain words over plain words is taken as the header, as before.

When nless reads the first line wrongly, say which it is. On the command line, `--no-header` makes the first line a row and `--header` makes it the header, in the TUI and with `--no-tui`:

```bash
nless --no-header names.csv
cut -d, -f1,3 names.csv | nless --no-tui --no-header -s col1=asc
```

In the TUI, press `^` to read the first line the other way, and again to go back (`:header` and `:noheader` say which). The choice stays when you change the delimiter, and a saved session or recipe keeps it.
