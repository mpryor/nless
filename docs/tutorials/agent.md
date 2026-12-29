---
title: "Analyze a CSV file with an AI agent in your terminal"
description: "Ask an AI agent such as Claude Code about the table you have open in nless, and check the views it opens."
---

# Work with an agent

An AI agent such as Claude Code can work in the nless you are looking at. You ask a question in words; the agent reads the columns and filters of your session and opens the answer as a new tab in a group of its own, and a log keeps the steps it took. The tab is an ordinary buffer: you can check it, carry on from it, or close it.

## Connect

Start nless with `--listen`, here on the payments from [Check your numbers](checking-numbers.md):

??? note "The sample file, payments.csv"
    [Download it](../samples/payments.csv), or save these lines as `payments.csv`:

    ```csv
    --8<-- "docs/samples/payments.csv"
    ```

```bash
nless --listen payments.csv
```

A notice says where it is listening, a socket such as `/run/user/1000/nless/12345.sock`.

Then tell your agent about the bridge, once. For Claude Code:

```bash
claude mcp add nless -- nless-mcp
```

`nless-mcp` is installed along with nless.

## Ask

In the agent, ask about the data in words: *"In my nless session, what did each region pay? Leave out the refunds."*

In nless, a new buffer group opens, named after the agent, and the answer comes to the front in it. The group's tabs are `log` and the views the agent makes, which are marked with `✦`:

```
 1 log  2 ✦ paid by region
```

`{` and `}` go between your group and the agent's.

What the agent names the tab and how it builds the view will vary with how you ask.

## See what it did

The agent works without notices. Press `o` to open its log, which has a row for every request it made. The row of the view above has the steps under `detail` and the row accounting under `result`:

```
filter status ~ /paid/; group by region; aggregate sum(amount); sort by count ▼
3 rows; ✓ reconciles: view shows 3 groups, counts sum to 10
```

The log is an ordinary buffer: `/` searches it, `f` filters it and `W` writes it to a file. Press `o` again to go back to where you were.

## Check its work

An agent's view is checked the way your own are:

- `=` shows where every line went, and the cells its sums left out
- `V` shows how the view was built. It is the same panel as for a view built by hand, read off the view and not off what the agent says it did
- `:recipe` writes the view as a file that `nless --replay` rebuilds and checks

The agent is given the same accounting with every view it reads, so it can tell you when the numbers do not add up.

## Ask to be shown

Ask *"show me an example of a paid order"*. Your cursor goes to the row, the row is colored, and a line above the status bar says what to see there. Press `''` to go back to where you were. When the agent marked several rows, `.` goes from one to the next, and `:delmarks!` removes the marks.

## What an agent can reach

The agent talks to nless over a Unix socket that only your user can open. Nothing listens on the network. It can read the session you started with `--listen`, open tabs in it, highlight and mark rows, move your cursor to show you one, change the delimiter of a tab when you ask, and close the tabs it made; it cannot close yours. The tools and their limits are described in [Agent Control](../agents.md).
