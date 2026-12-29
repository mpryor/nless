---
description: "Documentation of nless, a terminal pager that turns logs, CSV, JSON and command output into a table you can sort, filter and group."
index: true
---

# nless documentation

nless is a terminal pager for data with columns. Pipe a command into it or open a file, and it works out how the lines are split. Then sort, filter, search and group with single keys, while new lines keep arriving.

```bash
brew install nless
kubectl get events -w | nless
```

![Searching, filtering, sorting and grouping a stream of Kubernetes events](assets/demo.webp)

To try nless without installing it, open [nless.dev](https://nless.dev/), where it runs in the page.

- [Getting started](getting-started.md): the first keys to know
- [How do I…?](how-to.md): short answers to common tasks
- [Analyze log files](analyze-logs.md) and [analyze CSV files](analyze-csv.md): the questions people ask of them, with the answers
- [Tutorials](tutorials/index.md): one subject at a time, with files to try it on
- [Command-line options](command-line.md), [keys](keybindings.md) and [commands](commands.md): the reference

## Read your data { #features }

| To | Use | More |
|----|-----|------|
| Open CSV, TSV, JSON, YAML, tables lined up with spaces, or a log | nothing: the layout is inferred | [Supported formats](formats.md) |
| Split the lines another way | `D`, with the likeliest first and a preview | [Log formats](tutorials/log-formats.md) |
| Read a log in one of 22 known formats, or save your own | `D` | [Log formats](tutorials/log-formats.md) |
| Separate the pod or container that `stern` and others put in front of a line | nothing, or `D` | [Logs behind a prefix](tutorials/log-formats.md#logs-behind-a-prefix) |
| Read `kubectl get all`, with several tables in one output | nothing: a tab for each table | [kubectl](tutorials/kubectl.md#several-tables-in-one-output) |
| Split one column into more, and undo it | `d`, `u` | [Split a column](tutorials/splitting-columns.md) |
| Add a nested JSON field as a column | `J` | [JSON and YAML](tutorials/json-and-yaml.md) |
| Say whether the first line is a header | `^`, `--header`, `--no-header` | [Data without a header](tutorials/raw-pager.md#data-without-a-header) |
| Read several files as one | `--merge`, `M` | [Merge files](tutorials/merging.md) |

A CSV of a million rows loads in about a tenth of a second. [Performance](performance.md) has the measurements.

## Work with it

| To | Use | More |
|----|-----|------|
| Search, filter, sort | `/`, `f`, `s` | [Explore a CSV file](tutorials/csv.md) |
| Count rows per group, with sums, averages and more | `U`, `:agg` | [Group and total rows](tutorials/pivoting.md) |
| Filter by a condition over several columns, or add a computed column | `:where`, `:let` | [Ex mode](tutorials/ex-mode.md) |
| Count rows per minute, hour or day | `:bucket` | [Work with time](tutorials/time-windows.md#counting-rows-per-stretch-of-time) |
| Go back to an earlier step | `H`, `L`: each step is a tab | [Buffers and groups](tutorials/terminology.md) |
| Open another file, or run a command | `O`, `!` | [Buffers and groups](tutorials/terminology.md#buffer-groups) |
| Show, hide, move and pin columns | `C`, `X`, `<`, `>`, `m` | [Columns](tutorials/columns.md) |
| Keep several searches colored | `+` | [Pin highlights](tutorials/highlights.md) |
| Mark a row and return to it | `:mark a`, `'a` | [Marks](keybindings.md#marks) |
| Use the mouse | click, right-click, the menu bar | [Mouse](keybindings.md#mouse-interactions) |

## Follow a stream

| To | Use | More |
|----|-----|------|
| Follow new lines, which are highlighted | `t` | [Follow live output](tutorials/streaming.md) |
| See when each row arrived | `A` | [Work with time](tutorials/time-windows.md) |
| Show only the last few minutes, by arrival or by a timestamp column | `@` | [Time windows](tutorials/time-windows.md#filtering-by-time-window) |
| Convert timestamps to another format or time zone | `@`, `-F` | [Convert timestamps](tutorials/time-windows.md#convert-timestamps) |
| Limit what an endless stream may hold | `--max-lines`, `--max-memory` | [Bound an endless stream](tutorials/endless-streams.md) |

## Check and share the result

| To | Use | More |
|----|-----|------|
| See where every input line went, and whether the counts add up | `=` | [Row accounting](accuracy.md#row-accounting) |
| Sum and average in exact decimals, with cells that are not numbers reported | `:agg` | [Aggregations are exact](accuracy.md#aggregations-are-exact) |
| See the lines that no open view shows, such as those that did not parse | `~` | [Excluded lines](keybindings.md#excluded-lines) |
| Write down how a view was made, and rebuild it with a check | `:recipe`, `--replay` | [Recipes](recipes.md) |
| Write the view to a file, or copy a cell | `W`, `y` | [Export results](tutorials/exporting.md) |
| Filter in a pipeline, with or without the screen | `--no-tui`, `Q` | [Pipelines](tutorials/pipes.md) |
| Have an AI agent open views in your session (experimental) | `--listen` | [Working with an agent](agents.md) |

## Set it up

| To | Use | More |
|----|-----|------|
| Find a key or a command | `?` | [Help and settings](tutorials/help-and-settings.md) |
| Save everything that is open, and load it later | `S` | [Sessions](tutorials/sessions.md) |
| Save the settings of one view for other data | `v` | [Views](tutorials/views.md) |
| Change the theme or the keymap (vim, less, emacs, or your own) | `T`, `K` | [Configuration](configuration.md) |

## Why nless?

I work as a Kubernetes engineer, and much of what I look at is a table that keeps growing: `kubectl get pods -w`, `kubectl get events -w`. I wanted to take such a stream apart quickly in the terminal, and no tool I tried did all of what I was after. So I wrote one, with the features I liked best from the others.

## Alternatives

nless isn't meant to replace these tools, and one of them may suit you better: [VisiData](https://www.visidata.org/), [csvlens](https://github.com/YS-L/csvlens), [lnav](https://github.com/tstack/lnav) and [Toolong](https://github.com/Textualize/toolong). [How nless compares](comparisons.md) says when to choose each of them.
