---
title: "Getting started: view a CSV, JSON or log file"
description: "Install nless, open a first CSV, JSON or log file in the terminal, and sort, filter and group it with single keys."
---

# Getting started

## Install { #installation }

nless is one program with no dependencies, for Linux and macOS on x86-64 and ARM. To try it without installing, open [nless.dev](https://nless.dev/).

```bash
brew install nless
```

[Install](install.md) has the other ways, with cargo, from source or with pipx, and how to upgrade.

## Open something { #usage }

=== "A command"

    ```bash
    kubectl get pods -w | nless
    ```

=== "A file"

    ```bash
    nless data.csv
    ```

=== "Standard input"

    ```bash
    nless < access.log
    ```

nless works out how the lines are split and shows them as a table. These keys are enough to start with:

| Key | What it does |
|-----|--------------|
| `h` `j` `k` `l` | Move between cells |
| `c` | Jump to a column by name |
| `/` | Search |
| `f` | Filter the current column. The result opens in a new tab |
| `s` | Sort by the current column |
| `U` | Group by the current column and count |
| `D` | Split the lines another way |
| `q` | Close the tab, or quit when it is the last |
| `?` | Look up any other key |

[Keys](keybindings.md) has all of them.

## Start with a view in place { #cli-arguments }

What you do with keys can also be given as options, so a command you type often opens the way you want it:

```bash
nless -f 'status=Running' -s 'age=desc' pods.txt
kubectl get events -w | nless --tail -w '5m+'
```

With `--no-tui` the result is written out and the app does not open:

<!-- check -->
```bash
nless --no-tui -f 'status=shipped' -s 'price=desc' orders.csv
```

```
order_id,customer,product,quantity,price,status
1007,alice,gizmo,1,14.99,shipped
1009,dave,gizmo,3,14.99,shipped
1001,alice,widget,3,9.99,shipped
1003,alice,widget,1,9.99,shipped
1005,bob,widget,5,9.99,shipped
```

[Command-line options](command-line.md) describes each one.

## Where to go next

- [Explore a CSV file](tutorials/csv.md) practices the keys above on a small file.
- [How do I…?](how-to.md) has short answers to common tasks.
- [Tutorials](tutorials/index.md) take one subject at a time, such as logs, `kubectl` output or streams.
- [Troubleshooting](troubleshooting.md) is for when the columns come out wrong.
