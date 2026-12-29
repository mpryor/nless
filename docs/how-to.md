---
title: "How to sort, filter and group data in the terminal"
description: "Short answers for working with CSV, JSON and logs in the terminal: which requests failed, how to total a column, and how to do it without opening the app."
---

# How do I…?

Short answers to common tasks, in the app and on the command line. To run them, download [orders.csv](samples/orders.csv), [payments.csv](samples/payments.csv), [access.log](samples/access.log), [pods.txt](samples/pods.txt) and [events.jsonl](samples/events.jsonl) into one folder. The output shown is checked against nless with every change to it.

## Look through data

### Which requests failed? { #which-requests-failed }

In the app, press `c`, choose `status`, press `f` and type `^[45]`. On the command line:

<!-- check -->
```bash
nless --no-tui -f 'status=^[45]' -c 'method|path|status' access.log | head -6
```

```
method,path,status
POST,/api/login,401
GET,/admin.php,404
GET,/api/orders,502
GET,/api/users,502
GET,/api/users,502
nless: detected log format: Apache/nginx Combined
```

### How many rows are there of each value?

Put the cursor on the column and press `U`. Each value is a row with its `count`, and `enter` on one opens the rows behind it. To start there:

```bash
nless -u status access.log
```

`--no-tui` has no counts, so there let `sort` and `uniq` do it:

<!-- check -->
```bash
nless --no-tui -c status access.log | tail -n +2 | sort | uniq -c | sort -rn
```

```
     19 200
      8 201
      6 502
      3 401
      2 404
      2 304
nless: detected log format: Apache/nginx Combined
```

### Which pods are not running?

<!-- check -->
```bash
nless --no-tui -x 'status=^Running$' -c 'namespace|name|status|age' -o markdown pods.txt
```

```
| NAMESPACE  | NAME                   | STATUS           | AGE |
| ---------- | ---------------------- | ---------------- | --- |
| default    | worker-7c9f8b5d4-hj2lm | CrashLoopBackOff | 3h  |
| monitoring | alertmanager-0         | Pending          | 8m  |
```

With a cluster, `kubectl get pods -A | nless -x 'status=^Running$'` opens the same rows in the app.

### Which rows are above a number?

`-f` matches text. In the app, `:where` compares numbers:

```
:where ms > 1000 && service == "payments"
```

See [Expressions](commands.md#expressions).

### What are the five largest?

<!-- check -->
```bash
nless --no-tui -s 'ms=desc' events.jsonl | head -6
```

```
time,level,service,event,ms
2026-03-01T09:00:04Z,error,payments,timeout,5003
2026-03-01T09:00:15Z,error,payments,timeout,5001
2026-03-01T09:00:09Z,warn,payments,retry,812
2026-03-01T09:00:07Z,info,web,render,44
2026-03-01T09:00:20Z,info,web,render,39
```

### How many errors were there each minute?

Filter to the errors with `f`, then type `:bucket time 1m`. Each minute with an error is a row with its count. See [Time buckets](grouping.md#time-buckets).

### What is the total for each customer?

Press `U` on `customer`, then type `:agg sum(amount), avg(amount)`. Cells that are not numbers are left out of the sum, and nless says how many there were. See [Aggregates per group](grouping.md#aggregates-per-group).

## Turn one format into another

### JSON Lines to CSV

<!-- check -->
```bash
nless --no-tui events.jsonl | head -3
```

```
time,level,service,event,ms
2026-03-01T09:00:01Z,info,api,request,12
2026-03-01T09:00:02Z,info,api,request,18
```

### A log to JSON

<!-- check -->
```bash
nless --no-tui -c 'method|path|status' -o json access.log | head -2
```

```
{"method": "POST", "path": "/api/orders", "status": "201"}
{"method": "GET", "path": "/api/users", "status": "200"}
nless: detected log format: Apache/nginx Combined
```

### Any table to Markdown

<!-- check -->
```bash
nless --no-tui -f 'status=pending' -c 'order_id|customer|price' -o markdown orders.csv
```

```
| order_id | customer | price |
| -------- | -------- | ----- |
| 1002     | bob      | 24.99 |
| 1006     | dave     | 24.99 |
| 1008     | carol    | 9.99  |
```

In the app, `W` and a name that ends in `.md` does the same for the view on screen.

### Text with a layout of its own

Name the parts of a line with a regex:

<!-- check -->
```bash
echo 'job-17 took 48s on node-a' | nless --no-tui -d '(?P<job>\S+) took (?P<seconds>\d+)s on (?P<node>\S+)'
```

```
job,seconds,node
job-17,48,node-a
```

In the app, type the regex in `D` and the table previews it as you type.

## Work with commands and streams

### Follow a log and see only the errors

```bash
tail -f app.log | nless --tail -f 'level=ERROR'
```

### Read a compressed file

```bash
zcat access.log.gz | nless
```

### Watch a stream for days without filling the memory

```bash
kubectl get events -A -w | nless --tail --max-lines 100k
```

The oldest lines are dropped, and the status bar counts them. See [Memory and limits](memory.md).

### Look at the data half-way through a pipeline

```bash
kubectl get pods -A | nless | wc -l
```

With only a pipe after it, nless opens as usual. Filter and sort, then press `Q` to send what is on screen to the next command. See [Use nless in a pipeline](tutorials/pipes.md).

### Read two files as one

```bash
nless --merge web.log worker.log
```

## Trust the result

### Was any line left out?

Press `=`. Every line of the input is accounted for: the header, lines that did not parse, rows that a filter took, and rows on screen. `~` opens the lines left out. On the command line they are counted on standard error:

<!-- check -->
```bash
nless --no-tui -f 'customer=globex' payments.csv
```

```
id,region,customer,amount,status
2,east,globex,80.00,paid
6,west,globex,300.00,paid
10,east,globex,0.20,paid
nless: 1 line left out: not 5 columns like the header (first: line 14)
```

### Give someone a result they can reproduce

Type `:recipe` in the app, and send them the file it writes with the data. `nless --replay` rebuilds the table and checks it against yours. See [Recipes](recipes.md).
