---
title: "Sort and filter kubectl output"
description: "Pipe kubectl, docker or ps into nless to sort, filter and group what they print, as columns."
---

# Read kubectl output

`kubectl`, `docker` and `ps` print tables lined up with spaces. nless splits them into columns.

```bash
kubectl get pods -A | nless
```

To follow along without a cluster, create a file called `pods.txt`:

```
NAMESPACE     NAME                        READY   STATUS    RESTARTS   AGE
default       nginx-7c5b4f6b9-abc12       1/1     Running   0          5d
default       redis-6d8f7a3c2-def34       1/1     Running   2          12d
kube-system   coredns-5c98db65d4-ghi56     1/1     Running   0          30d
kube-system   etcd-master                  1/1     Running   0          30d
monitoring    prometheus-8b7c6d5e4-jkl78   1/1     Running   1          7d
monitoring    grafana-9a8b7c6d5-mno90      0/1     Pending   0          1d
logging       fluentd-4e3d2c1b0-pqr12      1/1     Running   3          20d
logging       elasticsearch-sts-0          1/1     Running   0          20d
```

```bash
nless pods.txt
```

nless recognizes columns set apart by two or more spaces. If it doesn't, press `D` and enter two spaces (`  `) as the delimiter.

## Questions to ask of it

- Press `c` and select `NAMESPACE`, then press `f` and type `monitoring` to see only monitoring pods
- Press `c` and select `STATUS`, then press `U` to see a count of pods in each status
- Press `c` and select `RESTARTS`, then press `s` to find pods with the most restarts
- Press `c` and select `STATUS`, then press `e` and type `Running` to see non-running pods

## A row for each object

With `-o json` or `-o yaml`, `kubectl` prints one list that holds every object. nless opens it as a row for each of them:

```bash
kubectl get pods -o json | nless
```

The columns are `apiVersion`, `kind`, `metadata`, `spec` and `status`. Press `J` on one to add a field in it, such as `spec.nodeName`, as a column of its own. `--no-tui` gives the same rows:

```bash
kubectl get pods -o yaml | nless --no-tui -o json
```

For a single object, `-o yaml` gives a row for each of its values: see [YAML](json-and-yaml.md#yaml).

## Several tables in one output

Some commands print one table under another: `kubectl get all` prints the pods, then the services, then the deployments, each with its own header; `netstat -an` prints the connections and then the UNIX sockets, each under a title.

```bash
kubectl get all | nless
```

nless opens each table in a buffer of its own. The first stays in view, and a notice says where it ends:

```
Table ends at line 4: the table under it is in the buffer “table 2”
```

A buffer is named by the title above its table (`Active UNIX domain sockets`) or, without one, `table 2`, `table 3`. Press `L` and `H` to move between them, or a buffer's number. To start on another table, name it:

```bash
kubectl get all | nless --table 2
```

Each buffer has its own columns, filters and sort. The lines of the other tables are in the first buffer's `~` view, and `D` → `raw` shows the whole output as it was printed. A table ends at a blank line followed by lines that are not laid out like its rows, or at a title over a header of other columns. Up to ten tables of an input are opened.
