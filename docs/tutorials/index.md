---
title: "Tutorials: CSV, JSON, logs and kubectl in the terminal"
description: "Short tutorials for nless, each with its own data: explore a CSV file, read JSON and YAML, parse logs, follow live output and check your numbers."
index: true
---

# Tutorials

Each tutorial takes a few minutes, stands on its own and comes with the data it uses. If nless is new to you, start with [Explore a CSV file](csv.md).

## Basics

| Tutorial | What you do |
|----------|-------------|
| [Buffers, groups and other terms](terminology.md) | What a buffer, a group and a pivot are |
| [Explore a CSV file](csv.md) | Move, search, filter and sort in a small file |
| [Group and total rows](pivoting.md) | Count rows per value, and add sums and averages |
| [Show, pin and move columns](columns.md) | Choose the columns to see on a wide table |
| [Export results](exporting.md) | Write what is on screen to a file |

## Reading your data

| Tutorial | What you do |
|----------|-------------|
| [Read JSON and YAML](json-and-yaml.md) | Nested fields as columns, and YAML as rows |
| [Parse text with a regex](regex.md) | Columns from a pattern of your own |
| [Split a column](splitting-columns.md) | More columns from one: a query string, `key=value` pairs, a log line |
| [Recognize log formats](log-formats.md) | Known formats, prefixes, and saving your own |
| [Read kubectl output](kubectl.md) | Pods, objects and several tables at once |
| [Read plain text](raw-pager.md) | Text without columns, and tables without a header |

## Live data

| Tutorial | What you do |
|----------|-------------|
| [Follow live output](streaming.md) | Pipes, `!` commands and several streams side by side |
| [Bound an endless stream](endless-streams.md) | Limits by lines or memory, pausing and disconnecting |
| [Debug a live web server](web-server.md) | Which endpoints fail, as the requests come in |
| [Work with time](time-windows.md) | The last five minutes, counts per minute, time zones |
| [Merge files](merging.md) | Several files as one table |

## Everyday use

| Tutorial | What you do |
|----------|-------------|
| [Type commands in ex mode](ex-mode.md) | Conditions, computed columns and jumps, typed at `:` |
| [Pin highlights](highlights.md) | Several searches colored at once |
| [Save and resume a session](sessions.md) | Everything open on a file, saved |
| [Reuse a view](views.md) | The settings of one buffer, for any data |
| [Use nless in a pipeline](pipes.md) | Batch mode, and a look at the data half-way |
| [Help, settings and the mouse](help-and-settings.md) | Find a key, change a setting, use the mouse |

## Checking and sharing

| Tutorial | What you do |
|----------|-------------|
| [Check your numbers](checking-numbers.md) | Where every line went, and a table others can rebuild |
| [Work with an agent](agent.md) | Ask in words, and check the view it opens |
| [Putting it all together](putting-it-together.md) | One investigation, from the raw log to the export |

<script>
// the tutorials were one page: its anchors lead to the pages they are now
(() => {
  const page = {"1-terminology":"terminology",
    "buffers":"terminology#buffers",
    "buffer-groups":"terminology#buffer-groups",
    "other-key-terms":"terminology#other-key-terms",
    "2-exploring-a-csv":"csv",
    "3-pivoting-and-grouping":"pivoting",
    "4-working-with-json-lines":"json-and-yaml",
    "yaml":"json-and-yaml#yaml",
    "5-parsing-logs-with-regex-capture-groups":"regex",
    "the-regex-wizard":"regex#the-regex-wizard",
    "6-splitting-columns":"splitting-columns",
    "7-kubectl-and-aligned-output":"kubectl",
    "a-row-for-each-object":"kubectl#a-row-for-each-object",
    "several-tables-in-one-output":"kubectl#several-tables-in-one-output",
    "8-raw-pager-mode":"raw-pager",
    "when-raw-mode-activates":"raw-pager",
    "browsing-unstructured-text":"raw-pager",
    "switching-from-raw-to-structured":"raw-pager",
    "forcing-raw-mode-from-the-cli":"raw-pager",
    "data-without-a-header":"raw-pager#data-without-a-header",
    "9-live-streaming":"streaming",
    "streaming-from-a-pipe":"streaming#streaming-from-a-pipe",
    "streaming-with-shell-commands":"streaming#streaming-with-shell-commands",
    "monitoring-a-live-log-with-structure":"streaming#monitoring-a-live-log-with-structure",
    "watching-kubernetes-pods":"streaming#watching-kubernetes-pods",
    "running-multiple-streams-side-by-side":"streaming#running-multiple-streams-side-by-side",
    "opening-additional-files-with-o":"streaming#opening-additional-files-with-o",
    "streaming-json-logs":"streaming#streaming-json-logs",
    "10-endless-streams-and-memory":"endless-streams",
    "keep-the-newest-lines":"endless-streams#keep-the-newest-lines",
    "limit-the-memory-instead":"endless-streams#limit-the-memory-instead",
    "keep-the-first-lines-and-stop":"endless-streams#keep-the-first-lines-and-stop",
    "pause-resume-and-disconnect":"endless-streams#pause-resume-and-disconnect",
    "make-a-limit-the-default":"endless-streams#make-a-limit-the-default",
    "see-what-nless-holds":"endless-streams#see-what-nless-holds",
    "when-no-limit-is-set":"endless-streams#when-no-limit-is-set",
    "11-reshaping-data-with-column-visibility":"columns",
    "12-exporting-results":"exporting",
    "13-live-debugging-a-web-server":"web-server",
    "14-time-windows-and-arrival-timestamps":"time-windows",
    "viewing-arrival-timestamps":"time-windows#viewing-arrival-timestamps",
    "filtering-by-time-window":"time-windows#filtering-by-time-window",
    "rolling-time-windows":"time-windows#rolling-time-windows",
    "combining-time-windows-with-other-features":"time-windows#combining-time-windows-with-other-features",
    "column-based-time-windows":"time-windows#column-based-time-windows",
    "counting-rows-per-stretch-of-time":"time-windows#counting-rows-per-stretch-of-time",
    "timestamp-format-conversion":"time-windows",
    "from-the-command-line":"time-windows#from-the-command-line",
    "15-auto-detecting-log-formats":"log-formats",
    "opening-a-log":"log-formats#opening-a-log",
    "choosing-another-layout":"log-formats#choosing-another-layout",
    "logs-behind-a-prefix":"log-formats#logs-behind-a-prefix",
    "supported-formats":"log-formats#supported-formats",
    "saving-custom-log-formats":"log-formats#saving-custom-log-formats",
    "16-pipe-workflows":"pipes",
    "batch-mode-with-no-tui":"pipes#batch-mode-with-no-tui",
    "interactive-pipe-mode":"pipes#interactive-pipe-mode",
    "auto-batch-detection":"pipes#auto-batch-detection",
    "output-formats":"pipes#output-formats",
    "17-multiple-regex-highlights":"highlights",
    "18-sessions":"sessions",
    "19-views":"views",
    "20-merging-multiple-streams":"merging",
    "cli-merge":"merging",
    "opening-multiple-files-as-separate-groups":"merging",
    "in-app-merge":"merging",
    "21-ex-mode":"ex-mode",
    "22-checking-your-numbers":"checking-numbers",
    "where-every-line-went":"checking-numbers#where-every-line-went",
    "a-total-and-what-it-leaves-out":"checking-numbers#a-total-and-what-it-leaves-out",
    "how-the-view-was-built":"checking-numbers#how-the-view-was-built",
    "write-it-down":"checking-numbers#write-it-down",
    "replay-it":"checking-numbers#replay-it",
    "find-the-cells-that-are-not-numbers":"checking-numbers#find-the-cells-that-are-not-numbers",
    "23-help-settings-and-the-mouse":"help-and-settings",
    "find-a-key":"help-and-settings#find-a-key",
    "change-a-setting":"help-and-settings#change-a-setting",
    "use-the-mouse":"help-and-settings#use-the-mouse",
    "24-working-with-an-agent":"agent",
    "connect":"agent#connect",
    "ask":"agent#ask",
    "see-what-it-did":"agent#see-what-it-did",
    "check-its-work":"agent#check-its-work",
    "ask-to-be-shown":"agent#ask-to-be-shown",
    "what-an-agent-can-reach":"agent#what-an-agent-can-reach",
    "25-putting-it-all-together":"putting-it-together"}[location.hash.slice(1)];
  if (page) { const [name, anchor] = page.split("#"); location.replace(name + "/" + (anchor ? "#" + anchor : "")); }
})();
</script>
