---
title: "Investigate a log from start to end"
description: "One investigation in the terminal with nless: split a log, find its errors, see who runs into them, check the count and export the rows."
---

# Putting it all together

One investigation from start to end: split a log, find its errors, see who runs into them, check the count and export the rows. Create a file called `app.log`:

```
2025-03-01 08:00:01 INFO  GET /api/health 200 user=system ip=10.0.0.1
2025-03-01 08:00:15 INFO  configuration reloaded
2025-03-01 08:01:22 WARN  GET /api/users 429 user=alice ip=10.0.0.50
2025-03-01 08:01:45 ERROR POST /api/orders 500 user=bob ip=10.0.0.51
2025-03-01 08:02:10 INFO  GET /api/users/1 200 user=alice ip=10.0.0.50
2025-03-01 08:02:33 ERROR GET /api/orders/99 500 user=carol ip=10.0.0.52
2025-03-01 08:03:01 WARN  POST /api/users 400 user=dave ip=10.0.0.53
2025-03-01 08:03:15 INFO  GET /api/health 200 user=system ip=10.0.0.1
2025-03-01 08:04:00 ERROR DELETE /api/users/5 403 user=eve ip=10.0.0.54
2025-03-01 08:04:22 INFO  PUT /api/users/1 200 user=alice ip=10.0.0.50
2025-03-01 08:05:10 ERROR POST /api/orders 500 user=bob ip=10.0.0.51
2025-03-01 08:05:45 INFO  GET /api/orders 200 user=frank ip=10.0.0.55
```

## 1. Split the log into columns

```bash
nless app.log
```

Press `D` and enter:

```
(?P<date>\d{4}-\d{2}-\d{2}) (?P<time>\S+) (?P<level>\w+)\s+(?P<method>\w+) (?P<path>\S+) (?P<status>\d+) user=(?P<user>\w+) ip=(?P<ip>\S+)
```

nless then asks for a name to save the regex under as a format. Press ++esc++ to skip that here.

## 2. Keep the errors

1. Press `c` and select `level`, then press `f`, type `ERROR`, press ++enter++
2. Only the four error lines are left

## 3. Count them by user

1. Press `c` and select `user`, then press `U` to group by user
2. Press `=` to check the count before you rely on it:

    ```
    12 lines read from the input
      −1 not parsed into columns  → 11 left
          e.g. 2025-03-01 08:00:15 INFO  configuration reloaded
      −7 filter level =~ /ERROR/  → 4 left
      4 rows → 3 groups by user
    ✓ reconciles: view shows 3 groups, counts sum to 4
    ```

    All 12 lines are accounted for: one did not match the regex, seven were not errors, and the four that are left are the ones counted.

3. `bob` appears twice. Press ++enter++ on that row to see both errors

## 4. Look at what was left out

1. Press `~`. A buffer opens with the lines that no other open buffer shows. Here that is one: `configuration reloaded`, which has no method, path or status for the regex to find
2. Press `q` to close it

The seven lines that are not errors are not in it, since the first buffer still shows them.

## 5. Export the rows

1. Press `H` until you are back at the buffer with the four errors
2. Press `W`, type `errors.csv`, press ++enter++
