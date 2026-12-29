---
description: "Limit how many lines nless keeps of a stream that never ends, such as tail -f or kubectl get events -w."
---

# Bound an endless stream

A stream such as `kubectl get events -w` or `tail -f` never ends, and nless keeps every line it reads, so the longer it runs the more memory it takes. Nothing is dropped unless you say so.

To have a stream that never ends, create a script called `requests.sh` that writes about 2,000 lines a second:

```sh
#!/bin/sh
awk 'BEGIN {
  print "n,path,status,ms"
  while (1) {
    n++
    printf "%d,/api/%s,%d,%d\n", n, (n % 3 ? "orders" : "users"), (n % 10 ? 200 : 500), n % 977
    if (n % 200 == 0) { fflush(); system("sleep 0.1") }
  }
}'
```

```bash
chmod +x requests.sh
```

## Keep the newest lines

```bash
./requests.sh | nless --max-lines 10k
```

The row count climbs to 10,000 and stays there. From then on the oldest lines go as new ones come, and the status bar counts them:

```
Dropped: 29,400 oldest lines (limit 10,000, --max-lines)
```

The limit can be changed while the stream runs:

1. Type `:limit 5k` and press ++enter++. Only the newest 5,000 lines are kept, and the older ones are dropped at once
2. Type `:limit` alone to be told what limits there are
3. Type `:limit off`. The row count grows again

A number alone is a number of lines, and can be written `100000`, `100k` or `2m`.

## Limit the memory instead

How many lines are too many depends on how long they are. A limit on the memory leaves that sum to nless:

1. Type `:limit 200mb`. nless keeps itself to about 200 MB: it works out how many lines fit, and the oldest go as new ones come
2. Type `:limit` to see how many lines fit at the moment

A size ends in `mb` or `gb`. On the command line it is `--max-memory 200mb`. Both kinds of limit can be set together, and the one that keeps fewer lines counts.

## Keep the first lines and stop

A limit that drops gives you the *last* lines of a stream. To keep the *first* ones, have nless stop reading at the limit:

1. Type `:limit 10k pause`. Nothing is dropped. Reading stops once 10,000 lines are held (at once, when there are already more), and the status bar says `Full: reading waits`
2. Type `:drop`. The rows read so far are cleared, the next 10,000 are read, and reading waits again
3. Type `:limit 20k`. The limit is raised, and nless reads on until it is reached
4. Type `:limit drop`. The limit goes back to letting the oldest lines go, and the stream runs again

While reading waits, `requests.sh` is not stopped and loses nothing: it blocks in the middle of a write until nless reads again.

To start that way, add `--at-limit pause`:

```bash
./requests.sh | nless --max-lines 10k --at-limit pause
```

Until the limit is reached the status bar shows `Limit: reading pauses at 10,000 lines`.

## Pause, resume and disconnect

1. Type `:pause`. Reading stops where it is, and the status bar shows `Paused (:resume)`. The script waits, as it does at a full limit
2. Type `:resume`. Reading goes on, and no line was lost
3. Type `:disconnect`. The input is closed for good, and the status bar shows `Disconnected (:disconnect)`

A paused input keeps its writer waiting: the program on the other end of the pipe sits there holding whatever it holds, such as a connection to a cluster. `:disconnect` lets it go. The rows read so far stay to work with, the writer gets a broken pipe the next time it writes (as it does from `head`), and nothing more is read. It cannot be connected again: `:resume` answers `Reading is not paused`.

A limit can do the same when it is reached:

```bash
./requests.sh | nless --max-lines 10k --at-limit disconnect
```

You get the first 10,000 lines, as from `head -n`, and the script ends. The status bar says `Disconnected at the limit`, with the number of lines that had been read past it and were not kept.

| You want | Command line | While it runs |
|----------|--------------|---------------|
| The newest N lines, always | `--max-lines 100k` | `:limit 100k` |
| As many of the newest lines as fit | `--max-memory 500mb` | `:limit 500mb` |
| The first N lines, and more when you ask | `--max-lines 100k --at-limit pause` | `:limit 100k pause` |
| The first N lines, and the writer let go | `--max-lines 100k --at-limit disconnect` | `:limit 100k disconnect` |

## Make a limit the default

A limit typed with `:limit` lasts for the run. To have one in every run, save it:

1. Type `:set max-lines 100k`. nless answers `Saved max_lines: the newest 100,000 lines of each input are kept`, and the limit is in your config file
2. `:set max-memory 500mb` and `:set at-limit pause` save the other two choices
3. `:set max-lines off` takes the saved limit out again

`--max-lines` on the command line goes before the saved limit, and `--max-lines 0` turns it off for one run.

## See what nless holds

1. Type `:memory`. A notice says how much memory nless holds and how much is left, what takes it (the lines, the columns split from them, the views), whether it is growing, the limits that are set and how many lines they have dropped
2. Type `:prof`. A tab named `prof` opens with a bar for each reading, taken once a second: memory and what fills it, lines read, text waiting to be taken in, processor time, and how long the main loop worked and drew
3. Type `:prof table` to see the same readings as rows, one a second, to sort, filter or write out like any other table. `:prof` shows the bars again
4. Press `q` to close the tab

Each bar is explained under [Memory](../memory.md).

## When no limit is set

nless watches its own memory against what the machine, or the container's memory limit, has left:

- At about 75% it warns you and names the commands above
- At about 90%, while an input is still being read, it asks what to do: keep the newest half, drop the rows, pause, or carry on
- At about 97% it pauses reading and asks again. The input waits, nothing is lost, and `:resume` reads on

!!! tip "Dropped lines are in no count"
    Counts, sums and pivots cover the lines nless holds. When lines have been dropped, row accounting (`=`) says how many:

    ```
    5,001 lines read from the input
      −1 header  → 5,000 left
      note: 4,000 older lines were dropped (row limit or :drop) and are in no count here
    ✓ reconciles: view shows 5,000 rows
    ```

    Batch mode (`--no-tui`) reads the whole input and takes no limit: `--max-lines` and `--max-memory` are errors there.
