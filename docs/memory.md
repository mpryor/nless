---
description: "How much of a stream nless keeps, and how to limit it by lines or by memory when the stream never ends."
---

# Memory and limits

nless keeps every line it reads, so a stream that never ends (`kubectl get events -w`, `tail -f`) takes more memory the longer it runs. Nothing is dropped unless you set a limit, as a number of lines or an amount of memory. When the limit is reached, nless does one of three things:

| At the limit | What happens | You keep |
|--------------|--------------|----------|
| `drop` (the default) | The oldest lines go as new ones come | The newest lines |
| `pause` | Reading stops until there is room | The first lines, and the writer waits |
| `disconnect` | The input is closed for good | The first lines, and the writer is let go |

## Set a limit

A limit can be set for the run you are in, at the start of a run, or for every run. A number alone, or with `k` or `m`, is a number of lines for each input. A size ends in `mb` or `gb`.

| | In this run | At the start | In every run |
|---|-------------|--------------|--------------|
| Lines | `:limit 100k`{ .nowrap } | `--max-lines 100k` | `:set max-lines 100k` |
| Memory | `:limit 500mb`{ .nowrap } | `--max-memory 500mb` | `:set max-memory 500mb` |
| What happens at the limit | `:limit pause`{ .nowrap } | `--at-limit pause` | `:set at-limit pause` |
| No limit | `:limit off`{ .nowrap } | `--max-lines 0`, `--max-memory 0` | `:set max-lines off`, `:set max-memory off` |

`:limit 100k pause` sets both at once, and `:limit` alone shows the limits. An option goes before a saved setting.

## Make room, or stop reading

| Command | What it does |
|---------|--------------|
| `:drop` | Drop the rows read so far. The columns stay, and what arrives from now on is shown |
| `:pause` `:resume` | Stop and start reading the inputs. Nothing is lost while paused: a pipe's writer waits |
| `:disconnect` | Close this tab's input for good. What was read stays. It cannot be connected again |
| `:memory` | Show how much memory nless holds, what takes it, how much is left, how fast it grows and how long that leaves |
| `:prof` | Watch nless's memory, speed and work [as bars](#prof), a reading a second |

## Keep the newest lines

Dropped lines are counted, and are in no other count. The status bar shows `Dropped: 12,400 oldest lines (limit 100,000)` from the first line that goes, and says `setting` or `--max-lines` when the limit was not typed in this run. Every buffer of the input loses the same rows: filters, pivots, sorted views and `~`. Counts, aggregates and [row accounting](accuracy.md#row-accounting) cover the lines that are held, and row accounting says how many were dropped. A header stays. With a large limit the lines go an eighth of the limit at a time, so a little more than N can be held.

## Limit the memory

A limit on the memory is a limit on the lines that nless works out for you. Five times a second, and more often while a file is read, it reads how much memory the process holds, takes off what nless takes with no rows at all, and keeps the newest lines that fit in the rest. Long lines leave room for fewer, and several inputs share the room by what they hold. The status bar shows `Dropped: 12,400 oldest lines (limit 500 MB)`, and `:limit` shows how many lines fit now. Both limits can be set: the one that keeps fewer lines counts.

- The limit is kept to within a few percent on a stream and on a file read from the start. In our runs a 1.5 GB CSV file under `--max-memory 300mb` stayed under 320 MB, and a stream of 50,000 lines a second under `200mb` under 205 MB.
- A limit typed while nless already holds more goes down to it at once. The rows are moved to give their memory back, and while they are nless holds somewhat more than it did (about a fifth more, for under a second, when we measured it).
- A file is read only as fast as its oldest lines can go: under a limit a big file takes longer to read to its end.
- The limit is on the whole of nless, so it cannot be under what nless takes with no rows (some tens of megabytes). A limit that low is said to be, and each input keeps its newest 1,000 lines.
- Sorting, grouping and other views of many rows take memory of their own for a moment, and can go over the limit while they are worked out.

## Stop reading at the limit

A limit that pauses drops nothing. With `--at-limit pause` (or `:limit 100k pause`) nless reads up to the limit and stops there: the status bar shows `Limit: reading pauses at 100,000 lines` until then, and `Full: reading waits (limit 100,000)` once it is reached, with a notice the first time. You have the first N lines of the input, where a limit that drops gives you the last N. The input waits as it does for `:pause`: a file is read no further, and a pipe's writer blocks once the pipe is full, so no line is lost on the way, though a program that cannot wait (one that drops what it cannot write) loses what it would have written. Reading goes on when there is room again:

- `:limit <more>` raises the limit, and `:limit off` takes it off
- `:drop` clears the rows read so far, and the next N are read
- `:limit drop` changes the limit to one that lets the oldest lines go

A header is not counted in the lines. Under a memory limit reading stops at the number of lines nless has worked out will fit, a little under the limit (in our runs a `200mb` limit stopped a CSV stream at 194 MB, and a `500mb` limit typed with 250 MB already held at 480 MB). When one input is full every input waits. A limit set under what is already held drops nothing either: reading waits until you make room.

## Close the input

A paused input keeps its writer: the program at the other end of the pipe sits in a write until you `:resume`, holding whatever it holds (a connection, a lock, a place in a queue). `:disconnect` closes the input: nless stops reading it and closes its end of the pipe, and the rows read so far stay to work with. The status bar shows `Disconnected (:disconnect)`, since the input did not end by itself and there may have been more.

- A writer that is waiting to write, or writes again, gets a broken pipe at once, as it does from `head`. Most programs end on it. A writer that is quiet does not learn of it until it next writes: nless cannot tell another program to end
- A command opened with `!` is told to end (SIGTERM), and killed if it has not two seconds on. In a pipeline (`a | b`) that is the shell that runs it: its programs end on the broken pipe when they next write
- A file is no longer followed: what is added to it afterwards is not read (`Not followed (:disconnect)`)
- Only the input of the current tab is closed, with every view of it; other inputs read on. A line that was cut short by the close is not shown
- An input that was closed cannot be read again in the same run, and `:resume` does not bring it back

A limit that disconnects (`--at-limit disconnect`, `:limit 100k disconnect`) reads up to the limit as one that pauses does, and then closes the input in place of waiting: you keep the first N lines, as from `head -n`, and the writer is not left blocked. Only the input that is full is closed. The reader is always a little ahead of the limit (a few megabytes); the lines it had read past it are not kept, and the status bar counts them: `Disconnected at the limit (100,000), 1,442 lines read after it not kept`. Under a memory limit the input is closed when it has been full for a second, since the number of lines that fit is worked out again with each reading.

## When memory runs low

nless watches its own memory once a second, against what the machine (or the container's memory limit) has left:

- at about 75% of what it could take, a warning names the commands above, and the status bar shows `Memory: 6.1 GB held, 1.9 GB left`
- at about 90%, while an input is still being read, it asks what to do: keep the newest half, drop the rows, pause, or carry on
- at about 97%, it pauses reading and asks the same. The input waits, and nothing is lost. `:resume` reads on

"Carry on, and don't ask again" stops both the question and the pause for the rest of the run. `--no-tui` has no limit: it reads the whole input, and `--max-lines` and `--max-memory` are errors there.

## Watch nless itself { #prof }

`:prof` opens a tab named `prof` and takes a reading every second, from then until the tab is closed (`q`). The tab shows the newest reading as a bar for each number, with the number in words after the bar and, where the screen is wide enough, the readings before it as a line of marks (up to ten minutes of them, the newest on the right):

```
 ● reading   763,501 lines held   0 dropped   as of 09:22:59

 Memory         ▊                           278 MB · 13.7 GB left · 1.9%      ▄▅▅▅▆▆▇▇▇██
   lines        ████████████████▍           120 MB · 43%
   columns      █████████████               95.1 MB · 34%
   views        ▍                           2.9 MB · 1%
   other        ████████▎                   60.1 MB · 22%

 Lines read     ██████████████████████████  49,920 /s · 7.00 MB/s             ███████████
 Waiting        ▋                           96.2 KB at most, not yet taken in ▃▃▃▄▃▃█▃▃▃▃

 Processor      ▏                           3% of a core · 8 cores            ▆▄▅▇█▄▄▅▅▅▅
 Loop work      ▋                           14.9 ms a second                  ▄▃▃▇▃█▃▃▃▃▃
 Loop draw      ▍                           11.0 ms a second · 33 frames      ▆██▇███▇███
 Slowest turn   ▎                           1.8 ms                            ▃▁▁▆▁█▁▁▁▂▁
```

| Bar | Full when | |
|-----|-----------|---|
| `Memory` | nless holds all the memory there is, or all of a limit on it (`--max-memory`) | What the nless process holds and what the machine or its container has left: the same reading as `:memory`. The bar turns yellow at 75% and red at 90% |
| `lines`, `columns`, `views`, `other` | it is all that nless holds | What the lines, the columns split from them and the views fill, and the rest: the program, room kept to grow into, and memory freed but not yet given back |
| `Lines read` | it is the most read in a second so far | Lines taken in during the second, and their text |
| `Waiting` | it is the most that has waited so far, or all that may wait under a limit | The most text that was read and not yet in a table at one time in the second: what the readers got ahead of the main loop. It is a batch or two while nless keeps up, grows when a turn of the loop is slow, and stays at all that may wait while reading waits at a limit |
| `Processor` | every core works all the second | Processor time nless took in the second, on all its threads, as a share of one core: it goes over 100% when several cores work |
| `Loop work`, `Loop draw` | it takes the whole second | How long the main loop worked in the second (keys, taking lines in, bringing the views up to date), and how long it drew |
| `Slowest turn` | 250 ms | The longest single turn of the loop in the second: a key pressed then waited about this long. Yellow from 100 ms, red from 250 ms |

The first line says whether nless is `reading`, `paused` (`:pause`, or memory that ran out), `full` (a limit that pauses is reached) or `ended`, how many lines it holds from all inputs (header lines among them) and how many were taken out by a limit or `:drop`.

`:prof table` shows the readings as rows, one a second, in the same tab: a table like any other, to sort by `slowest_ms`, filter to `state` `full`, or write out with `:w prof.csv`. `:prof` shows the bars again. Its columns are `time`, `memory_mb`, `left_mb`, `used_pct`, `lines`, `lines_per_s`, `mb_per_s`, `waiting_mb`, `dropped`, `cpu_pct`, `work_ms`, `draw_ms`, `slowest_ms`, `frames`, `lines_mb`, `columns_mb`, `views_mb`, `other_mb` and `state`: sizes in MB of 1,048,576 bytes and times in milliseconds, written without separators so that the columns sort as numbers. A filter or sort made from the bars opens a tab of rows beside them.

The feed is nless's own and not an input: no limit drops or stops its rows, `:pause` does not stop it, it is not counted in the lines held, and it is not saved in a session. It costs a row of some 120 bytes a second. Where the memory or the processor time cannot be read (Windows), that bar says so and those cells are empty.
