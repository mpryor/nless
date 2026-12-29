---
title: "Follow live output: tail -f with sort and filter"
description: "Read a pipe or a running command in nless while it writes, with your sort, filters and counts kept up to date."
---

# Follow live output

nless reads from pipes and shell commands while they run. New lines are **highlighted in green** until you press `x`.

## Streaming from a pipe

Pipe a long-running command into nless:

```bash
kubectl get events -w | nless
```

Or try it locally:

```bash
ping localhost | nless
```

New lines appear at the bottom, in green. Press `t` for **tail mode**, which keeps the cursor on the last line. Press `x` to clear the green: only lines that arrive after that are highlighted.

## Streaming with `!` shell commands

A command can also be started from inside nless:

1. Open any file: `nless orders.csv`
2. Press `!` and type:

    ```
    tail -f /var/log/syslog
    ```

3. A new buffer group opens (indicated by `⏵` in the group name) and lines stream in, highlighted in green as they arrive
4. Press `t` to enable tail mode and follow the output
5. Press `x` to reset the green highlights once you've seen the new data
6. Press `}` / `{` to switch between buffer groups, or `L` / `H` to switch buffers within a group

## Monitoring a live log with structure

Follow a log, and split it with a regex as it arrives:

```bash
tail -f /var/log/nginx/access.log | nless
```

1. Wait for a few lines to arrive (they appear in green)
2. Press `D` and enter a regex to structure the data:

    ```
    (?P<ip>\S+) \S+ \S+ \[(?P<time>[^\]]+)\] "(?P<method>\w+) (?P<path>\S+) \S+" (?P<status>\d+) (?P<bytes>\d+)
    ```

3. All existing and future lines are parsed into columns
4. Press `t` for tail mode. New lines continue arriving, now structured and highlighted in green
5. Press `x` to clear the highlights, then press `c` and select `status`, press `f` and type `^5` to follow only the 5xx errors

## Watching Kubernetes pods

```bash
kubectl get pods -A -w | nless -d '  '
```

1. The initial pod list loads as normal text
2. As pods change state, new lines stream in highlighted in green
3. Press `x` to reset highlights after reviewing the changes
4. Press `c` and select `STATUS`, then press `U` to pivot by status. The view focuses on just `STATUS` and `count`
5. When a new line arrives, all columns reappear automatically with updated counts, and the new row is highlighted in green
6. Press `t` to tail and watch changes as they happen

## Running multiple streams side by side

You can open several streaming commands in separate buffers:

1. Start with: `kubectl get pods -w | nless`
2. Press `!` and type `kubectl get events -w`. A second buffer opens with the event stream
3. Press `!` and type `tail -f /var/log/app.log`. A third buffer opens
4. Each `!` command opens in its own buffer group. Switch between groups with `}` / `{`
5. Each group streams independently, with new lines highlighted in green. Press `x` in any buffer to reset its highlights

## Opening additional files with `O`

You can open more files without leaving nless:

1. Start with: `nless orders.csv`
2. Press `O` and type the path to another file (autocomplete suggests files in the current directory)
3. A new buffer group opens (indicated by `📄` in the group name)
4. Press `}` / `{` to switch between groups
5. Press `R` to rename a group for easy identification

## Streaming JSON logs

Many applications emit structured JSON logs. nless splits them as they arrive:

```bash
docker logs -f my-app | nless
```

If each log line is a JSON object, nless auto-detects the format and parses fields into columns. As new JSON lines stream in:

1. They appear highlighted in green with fields already parsed
2. Press `c` and select `level` (or whatever your log level field is called)
3. Press `f` and type `error` to filter to errors. The filter applies to new lines as they arrive too
4. Press `J` on a nested field to extract it as a column
