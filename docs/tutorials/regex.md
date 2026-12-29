---
title: "Parse a log into columns with a regex"
description: "Split a log that has no known format into columns with a regex: each named group becomes a column in nless."
---

# Parse text with a regex

When a log has no format that nless knows, a regex can split it. Each named group in the pattern becomes a column.

Create a file called `access.log`:

```
2025-03-01 10:00:01 GET /api/users 200 45ms
2025-03-01 10:00:02 POST /api/orders 201 120ms
2025-03-01 10:00:03 GET /api/users/42 200 38ms
2025-03-01 10:00:04 DELETE /api/orders/99 403 12ms
2025-03-01 10:00:05 GET /api/health 200 5ms
2025-03-01 10:00:06 POST /api/users 400 67ms
2025-03-01 10:00:07 GET /api/orders 200 89ms
2025-03-01 10:00:08 PUT /api/users/42 200 55ms
2025-03-01 10:00:09 GET /api/orders/100 404 15ms
2025-03-01 10:00:10 POST /api/orders 500 230ms
```

Open it:

```bash
nless access.log
```

nless guesses at a layout. To choose the columns and their names yourself:

1. Press `D` to change the delimiter
2. Enter this regex:

    ```
    (?P<date>\d{4}-\d{2}-\d{2}) (?P<time>\d{2}:\d{2}:\d{2}) (?P<method>\w+) (?P<path>\S+) (?P<status>\d+) (?P<duration>\d+)ms
    ```

3. Press ++enter++

The columns are now `date`, `time`, `method`, `path`, `status`, `duration`.

![A log split into columns with a regex](../assets/demo-regex.webp)

## Analyze the structured data

- Press `c` and select `status`, then press `f` and type `^[45]` to match 4xx and 5xx status codes
- Press `c` and select `duration`, then press `s` to sort by response time
- Press `c` and select `method`, then press `U` to see request counts per HTTP method

The regex can also be given on the command line:

```bash
nless -d '(?P<date>\d{4}-\d{2}-\d{2}) (?P<time>\d{2}:\d{2}:\d{2}) (?P<method>\w+) (?P<path>\S+) (?P<status>\d+) (?P<duration>\d+)ms' access.log
```

## The regex wizard

You can leave out the `?P<name>` part. Write plain groups, and nless asks for the names.

1. Press `D` and enter a regex with unnamed groups:

    ```
    (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) (\w+) (\S+) (\d+) (\d+)ms
    ```

2. The wizard detects unnamed groups and prompts you to name each one in order:
    - "Name for group 1 (`\d{4}-\d{2}-\d{2}`):" → type `date`
    - "Name for group 2 (`\d{2}:\d{2}:\d{2}`):" → type `time`
    - "Name for group 3 (`\w+`):" → type `method`
    - and so on for the rest

3. After naming all groups, the wizard transforms the regex into the named version and applies it

A name must start with a letter or `_`, hold only letters, digits and `_`, and not be taken by another group. Press ++escape++ or submit an empty name to cancel.

The wizard also works with column delimiters (`d`), so you can use unnamed groups when splitting a column too.
