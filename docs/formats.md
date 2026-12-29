---
title: "Supported formats: CSV, JSON, YAML, logs and more"
description: "What nless can split into columns: CSV, TSV, JSON, YAML, web server and system logs, key=value pairs and the output of commands such as kubectl."
---

# Supported formats

nless works out how to split your data when it opens it. Press `D` to see every way it can split the lines, with a preview, and to choose another. On the command line, `-d` chooses one.

## Tables

| Format | Notes |
|--------|-------|
| CSV | Quoted fields are kept whole |
| TSV | |
| Separated by <code>&#124;</code> or `;` | For another separator, use `-d` or type it in `D` |
| Aligned with spaces | What `kubectl get`, `ps aux`, `docker ps`, `ls -l` and `netstat` print. Values may have spaces in them |
| Drawn tables | Markdown tables, and the output of `psql` and `mysql`. The ruled lines are left out |

`kubectl get all` prints several tables: each opens in a buffer of its own.

## JSON, YAML and key=value

| Format | Notes |
|--------|-------|
| JSON | A row for each object in a list |
| JSON Lines | A row for each line |
| YAML | A row for each value with its full path, or for each document when there are several. A Kubernetes list is a row for each item |
| key=value | A column for each key. Choose it with `-d kv`, or `kv` in `D` |

YAML with only plain `key: value` lines looks like other text, so nless may not see that it is YAML. Choose it with `-d yaml`.

## Logs

nless knows 22 log formats:

- **Web servers and proxies**: Apache and nginx (Combined, Common), nginx errors, HAProxy (HTTP, HTTPS, TCP)
- **System**: syslog (RFC 3164 and RFC 5424)
- **Cloud**: AWS CloudWatch and Lambda
- **Languages and frameworks**: Spring Boot and Logback, Python logging, Go `log`, Logrus and slog, Rails, Laravel and Monolog, Rust `env_logger`, .NET Core, Elixir
- **General**: a timestamp and a level, with or without a logger name

[Built-in formats](configuration.md#built-in-formats) has an example line of each.

The pod, container or time that `stern`, `kubectl logs --prefix`, `docker compose logs` and CRI log files put in front of a line gets columns of its own. See [Logs behind a prefix](tutorials/log-formats.md#logs-behind-a-prefix).

## Anything else

- **A regex**: type one with named groups, such as `(?P<level>\w+): (?P<message>.*)`, in `D` or after `-d`. Each group is a column, and you can [save it as a format](tutorials/log-formats.md#saving-custom-log-formats) that nless detects from then on.
- **A column inside a column**: `d` splits one column by JSON, key=value, a log format, a regex or any text.
- **Plain text**: `--raw` shows the lines as they are.

nless reads text. It does not open compressed or binary files, so unpack those first: `zcat access.log.gz | nless`.
