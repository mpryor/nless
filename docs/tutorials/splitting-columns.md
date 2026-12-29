---
description: "Break one column into several in nless, by a string, a regex, key=value pairs, JSON or a log format."
---

# Split a column

A column delimiter (`d`) breaks one column into several. It can be a regex with capture groups, a string such as `&`, `kv` for key=value pairs, `json`, or a log format, and a split can be undone.

Create a file called `requests.csv`:

```csv
id,request,response_time
1,GET /api/users?page=1&limit=10,45ms
2,POST /api/orders?ref=abc,120ms
3,GET /api/users/42?fields=name,38ms
4,DELETE /api/sessions?token=xyz,12ms
5,PUT /api/users/42?role=admin&notify=true,55ms
```

```bash
nless requests.csv
```

## Split the request column with a regex

1. Press `c` and select `request`
2. Press `d` to apply a column delimiter
3. Enter the regex:

    ```
    (?P<method>\w+) (?P<path>[^?]+)\?(?P<query>.*)
    ```

4. Press ++enter++

The `request` column is now split into `method`, `path`, and `query` columns.

## Split the query string

1. Press `c` and select the new `query` column
2. Press `d`, type `&`, press ++enter++
3. The parameters are split into `query-1` and `query-2`, and nless asks what to call each of them:

    ```
    Column 1/2 — Enter: keep "query-1", or type new name (sample: "page=1"):
    ```

    Type a name and press ++enter++, or press ++enter++ alone to keep the one it suggests. A regex with named groups is not asked about, since its groups are the names.

## Undo a split

1. Press `u`. The last split is undone: the two columns made from `query` are gone
2. Press `u` again. `method`, `path` and `query` go as well, and the table is as it was when the file was opened

## Split key=value pairs

Logs often carry their detail as `key=value` pairs. The `kv` delimiter makes a column of each key. Create a file called `audit.csv`:

```csv
time,service,detail
08:00:01,api,user=alice action=login ms=42
08:00:07,api,user=bob action=checkout ms=310
08:00:09,worker,job=email-17 queue=mail ms=95
08:00:15,api,user=carol action=login ms=38
08:00:21,api,user=alice action=checkout ms=280
08:00:30,worker,job=report-3 queue=batch ms=1200
```

```bash
nless audit.csv
```

1. Press `c` and select `detail`
2. Press `d`. The first suggestion is `kv`, with its confidence and the keys nless found in the column: `user, action, ms, job, queue`. The choices are rated on the column's values, the likeliest first, and the table previews the highlighted one
3. Press ++enter++ on `kv`. The columns `user`, `action`, `ms`, `job` and `queue` are added after `detail`. A row without a key has an empty cell in its column: the `worker` rows have no `user`

### Whole lines of pairs

When each line is nothing but `key=value` pairs, as in many application logs, split the lines themselves: press `D` and choose `kv`. nless lists it first when the lines hold pairs. Every key in the lines read so far becomes a column, in the order the keys first appear. A line without pairs is not a row, and `~` shows it. A quoted value keeps its spaces: `msg="started up"` gives `started up`. Keys that first appear in lines that arrive later get no column: press `D` and choose `kv` again to add them.

## Split a column with a log format

Tools such as `stern` put the pod and container in front of each log line. Split those off first, then let a log format read the rest:

1. Press `D` and enter `(\S+) (\S+) (.*)`. Name the columns `pod`, `container` and `message`
2. Move to `message` and press `d`. The log formats that match its values come first, with a confidence
3. Choose one, such as **HAProxy HTTP**, or type its name. Your saved formats are there too

As you move through the suggestions, or type a delimiter or regex, the table shows the rows around the cursor the way it would split them. Nothing changes until you press ++enter++.

`message` stays, so lines the format does not match are still there, with the new columns empty. A new column whose name is taken gets the split column's name in front, such as `message.status`.
