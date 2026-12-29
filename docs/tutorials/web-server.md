---
title: "Debug a live web server from its access log"
description: "Find out which endpoints of a web server fail while the requests come in, from its log, in the terminal."
---

# Debug a live web server

Find out which endpoints fail while the requests come in. Start a log in one terminal:

```bash
# Simulate a live access log (or use a real one)
while true; do
  echo "$(date '+%Y-%m-%d %H:%M:%S') $(shuf -n1 -e GET POST PUT DELETE) /api/$(shuf -n1 -e users orders health sessions) $(shuf -n1 -e 200 200 200 201 400 404 500) $(shuf -n1 -e 5 12 45 89 120 230)ms"
  sleep 1
done > /tmp/live-access.log &
```

Now open it with nless:

```bash
tail -f /tmp/live-access.log | nless
```

1. Lines stream in and are **highlighted in green** as they arrive
2. Press `D` and enter the regex to structure the data:

    ```
    (?P<date>\S+) (?P<time>\S+) (?P<method>\w+) (?P<path>\S+) (?P<status>\d+) (?P<duration>\d+)ms
    ```

3. Press `t` to enable tail mode. The cursor stays on the newest line
4. Press `c` and select `status`, then press `f` and type `^[45]`. Only the errors are left
5. New lines still arrive, and only the errors among them are added
6. Press `c` and select `path`, then press `U`. `path` and `count` are left, with the number of errors for each endpoint
7. As new errors stream in, all columns reappear with updated counts and the new rows highlighted in green
8. Press ++enter++ on a path to drill into the specific errors for that endpoint
9. Press `W` and type `errors.csv` to write the current errors to a file
