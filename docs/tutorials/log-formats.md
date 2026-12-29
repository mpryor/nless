---
title: "Read log files as columns"
description: "nless recognizes common log formats, such as syslog and web server logs, and shows their parts as columns in the terminal."
---

# Recognize log formats

nless detects common log formats when it opens your data, and applies the right regex delimiter. Press `D` to choose another.

## Opening a log

Create a file called `syslog.log`:

```
Jan  5 14:23:01 myhost sshd[12345]: Accepted publickey for deploy from 10.0.0.5 port 52341
Jan  5 14:23:02 myhost sshd[12345]: pam_unix(sshd:session): session opened for user deploy
Jan  5 14:23:03 myhost cron[999]: (root) CMD (/usr/bin/cleanup --force)
Jan  5 14:24:00 myhost kernel: TCP: out of memory -- consider tuning tcp_mem
Jan  5 14:24:01 myhost systemd[1]: Starting Daily apt download activities...
```

```bash
nless syslog.log
```

1. nless samples the data, matches it against 22 built-in log formats, and detects "Syslog (RFC 3164)"
2. The data is parsed into columns: `timestamp`, `host`, `process`, `pid`, `message`
3. The status bar shows `delim: Syslog (RFC 3164)`

From here it is a table: filter by `host`, sort by `process`, group by `pid`, search in `message`. If nless picked the wrong format, press `D`.

## Choosing another layout

Press `D` to see every way nless can split the lines: the delimiters, your saved formats and the built-in ones, and what you typed there before, in one list sorted by confidence. Type to narrow the list to a name, such as `sys` for the syslog formats, or type a delimiter or a regex that is not in it.

The confidence comes from a sample of lines from across the data. It is the share of lines that fit, lowered when the match could be an accident. For example, a delimiter scores higher when there is a header row, and a format nless made up from the data scores lower than a built-in one. Of two saved formats that both match, the one with more columns scores higher.

As you move through the list with ++up++ and ++down++, the table shows the first 200 lines the way the highlighted one would split them, and so it does for a delimiter you type. Nothing changes until you press ++enter++, which applies it and clears the filters and sort; ++escape++ goes back to the view you had. Scroll the preview with ++shift++ and the arrows, ++page-up++ and ++page-down++, or the mouse.

## Logs behind a prefix

Container tools put something in front of each line, such as the pod and container. `D` lists these prefixes too, alone and together with each saved or built-in format that matches the rest of the line:

```
 93%  stern + HAProxy HTTP (pod, container, host, client_ip, client_port +19)
 85%  stern (pod, container, message)
```

When the lines carry the mark of one of these tools, such as a pod name as Kubernetes makes them, nless opens them this way without being asked, with the first of these that `D` would list. Two plain words in front of a line are not enough for that.

With a pair like the first, lines the format does not match are kept, with their text in the `unparsed` column. When both parts have a column of the same name, the prefix's gets `log_` in front.

nless knows the output of `stern` (also with `-A`), `kubectl logs --prefix`, `docker compose logs` and CRI log files, and the timestamps these add with `-t` or `--timestamps`. For any other prefix, split it off with `D` and then use `d` on the rest, as in [Split a column](splitting-columns.md#split-a-column-with-a-log-format).

## Supported formats

nless detects these log formats automatically:

- **Web servers**: Apache/nginx Combined and Common, NGINX error logs, HAProxy HTTP, HTTPS and TCP logs
- **System logs**: Syslog RFC 3164 (BSD) and RFC 5424
- **Java/Spring**: Spring Boot / Logback, ISO 8601 + Level + Logger
- **Python**: `WARNING:root:message` format and `timestamp - logger - LEVEL - message` format
- **Go**: stdlib `log` package, Logrus / slog text output
- **Ruby/Rails**: Rails Logger format
- **PHP/Laravel**: Monolog format
- **Rust**: env_logger format
- **Elixir**: Elixir Logger format
- **C#/.NET**: ASP.NET Core logger format
- **AWS**: CloudWatch / Lambda log format
- **Generic**: ISO 8601 timestamps with level, bracket timestamp formats

CSV files and other tables with a header row keep their own columns, even when a broad saved format matches their lines.

## Saving custom log formats

Save the format of your own application once, and nless detects it from then on:

1. Press `D` and enter a regex that matches your log format (named or unnamed groups: nless asks for the names that are missing)
2. After the delimiter is applied, nless prompts: `Enter name to save format or press <ESC> to skip`
3. Type a name (e.g. "My App Log") and press ++enter++

When nless has guessed a format (**Auto-detected**), you can save it without writing a regex:

1. Press `D` and choose **Auto-detected**, also when it is the one in use
2. Type a name for the format and press ++enter++, or press ++escape++ to leave it unsaved
3. nless goes through the columns one by one, with a sample value of each. Type a new name, or press ++enter++ to keep the one it made up. ++escape++ keeps the rest as they are

The format is saved after the last column. Renaming a column clears the filters and sort. Names can hold letters, digits and underscores; spaces become underscores.

The format is saved to `~/.config/nless/log_formats.json` and will be checked first (with higher priority) the next time you open matching data. See [Custom Log Formats](../configuration.md#custom-log-formats) for details on editing the file directly.
