---
title: "Read JSON and YAML as a table in the terminal"
description: "Turn JSON lines, JSON and YAML into a table in the terminal with nless, and make columns of nested values."
---

# Read JSON and YAML

Create a file called `events.jsonl`:

```json
{"ts":"2025-03-01T10:00:00Z","event":"login","user":{"id":1,"name":"alice"},"meta":{"ip":"10.0.0.1","browser":"firefox"}}
{"ts":"2025-03-01T10:05:00Z","event":"purchase","user":{"id":2,"name":"bob"},"meta":{"ip":"10.0.0.2","browser":"chrome"}}
{"ts":"2025-03-01T10:10:00Z","event":"login","user":{"id":3,"name":"carol"},"meta":{"ip":"10.0.0.3","browser":"safari"}}
{"ts":"2025-03-01T10:15:00Z","event":"logout","user":{"id":1,"name":"alice"},"meta":{"ip":"10.0.0.1","browser":"firefox"}}
{"ts":"2025-03-01T10:20:00Z","event":"purchase","user":{"id":2,"name":"bob"},"meta":{"ip":"10.0.0.2","browser":"chrome"}}
{"ts":"2025-03-01T10:25:00Z","event":"login","user":{"id":4,"name":"dave"},"meta":{"ip":"10.0.0.4","browser":"firefox"}}
```

Open it:

```bash
nless events.jsonl
```

nless recognizes JSON and splits each line into columns: `ts`, `event`, `user`, `meta`.

![JSON lines opened as columns](../assets/demo-json.webp)

## Pick one nested field with `J`

1. Press `c` and select `user` to jump to that column
2. Press `J`. A dropdown appears listing the nested keys
3. Select `user.name`. A new column is added with just the user's name
4. Press `c` and select `meta`, then press `J` and select `meta.ip`

You now have flat columns for `user.name` and `meta.ip` next to the nested ones.

## Take every nested field with `d`

1. Press `c` and select `user`
2. Press `d`, type `json`, press ++enter++
3. All keys inside `user` (`id`, `name`) are extracted as new columns at once

## Filter and group the extracted data

1. Press `c` and select `user.name`, then press `f`, type `bob`, press ++enter++. Only Bob's events are left
2. Press `q` to return, then press `c` to select `event` and press `U` to see event counts per type

## YAML

YAML is read as rows too. One document is a row for each value, with its full path:

```bash
kubectl get pod postgres-0 -o yaml | nless
```

```
path                               value
apiVersion                         v1
kind                               Pod
metadata.name                      postgres-0
metadata.labels.app                postgres
spec.containers[0].image           postgres:17.2
```

Press `/` and type `image` to find a setting, or filter `path` with `f`. A key that holds a dot, a space or a bracket is quoted: `metadata.labels["app.kubernetes.io/name"]`.

Several documents in one input, as `helm template` prints, are a row each, with the top-level keys as columns. So are the entries of a YAML list. The columns are the keys of the first one.

Comments are not shown. For the text as it was written, press `D` and choose `raw`, or start with `--raw`; `D` → `yaml` goes back to the rows.

YAML with an error in it is not read as YAML: its lines are split like any other text. So are flat `key: value` lines, which many logs and commands print; `-d yaml`, or `D` → `yaml`, reads those as YAML.

YAML makes no sense until all of it is there, so on a pipe that stays open nless waits for one second without new lines before it shows the rows.
