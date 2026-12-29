---
title: "Check the total of a messy CSV column"
description: "See which lines were left out of a table and which cells were left out of a sum, with nless and a messy payments file."
---

# Check your numbers

A total is only worth having when every row that should be in it is in it. nless can show where each line of the input went, which cells a sum left out and how a view was built, and it can write all of that down so that someone else gets the same answer from the same file.

Create a file called `payments.csv`. It has the kinds of mess a real export has: an amount with a thousands separator, two amounts that are not numbers, and a trailer line.

```csv
id,region,customer,amount,status
1,west,acme,120.50,paid
2,east,globex,80.00,paid
3,west,initech,"1,200.00",paid
4,east,acme,45.25,refunded
5,north,umbrella,n/a,paid
6,west,globex,300.00,paid
7,east,initech,99.90,paid
8,north,acme,60.10,paid
9,west,umbrella,0.10,paid
10,east,globex,0.20,paid
11,north,initech,$75,paid
12,west,acme,210.00,refunded
-- exported 2026-03-01 by billing --
```

```bash
nless payments.csv
```

## Where every line went

The file has 14 lines, and the status bar says `Row: 1/12` and `Skipped: 1`. Press `=`:

```
Row accounting
14 lines read from the input
  −1 header  → 13 left
  −1 not parsed into columns  → 12 left
      e.g. -- exported 2026-03-01 by billing --
✓ reconciles: view shows 12 rows
```

nless has counted again from the source lines and compared the result with what is on screen. Every line is in exactly one place: the header, a line that did not parse (the trailer, which it shows you), or a row of the view. Press `~` to open the lines that were left out as a buffer of their own.

## A total, and what it leaves out

1. Type `:exclude status refunded` and press ++enter++. A new buffer opens with the 10 payments that were not refunded
2. Press `c`, select `region`, and press `U`. There are 4 payments in `west`, 3 in `east` and 3 in `north`
3. Type `:agg sum(amount), avg(amount)` and press ++enter++:

    | count | region | sum(amount) | avg(amount) |
    |-------|--------|-------------|-------------|
    | 4     | west   | 1620.60     | 405.15      |
    | 3     | east   | 180.10      | 60.033333   |
    | 3     | north  | 60.10       | 60.1        |

    A notice comes with the buffer:

    ```
    Aggregates
    sum(amount), avg(amount): 2 cells are not numbers and are left out (in 1 group, e.g. 'n/a')
    Press = for the full row accounting.
    ```

    `1,200.00` is written as a number and is counted as one. `n/a` and `$75` are not, and nless does not guess at them: `north` has three payments, and its sum and its average are those of the one that is a number.

4. Press `=`:

    ```
    14 lines read from the input
      −1 header  → 13 left
      −1 not parsed into columns  → 12 left
          e.g. -- exported 2026-03-01 by billing --
      −2 filter status !~ /refunded/  → 10 left
      10 rows → 3 groups by region
      note: sum(amount), avg(amount): 2 cells are not numbers and are left out (in 1 group, e.g. 'n/a')
    ✓ reconciles: view shows 3 groups, counts sum to 10
    ```

The filter is a step of its own with the rows it took, the counts of the groups add up to the rows that reached them, and the cells left out of the sums are counted. **✓ reconciles** means the recount agrees with the screen. See [Row accounting](../accuracy.md#row-accounting) for the other two answers it can give.

## How the view was built

Press `V`. A panel says how the view in front of you is made from its input:

```
Steps
  1. exclude status ~ /refunded/
  2. group by region
  3. aggregate sum(amount), avg(amount)
  4. sort by count ▼
```

Above the steps is the source (the file, its 14 lines and how they are split), and below them the columns that are not in the file, the row accounting, and whether the view can be written as a recipe. `j` and `k` scroll, `y` copies the panel as text, and `q` closes it. nless reads the panel off the view itself, so it is the same for a view you built with keys, with `:` commands or with the mouse.

## Write it down

Type `:recipe paid-by-region.recipe.json` and press ++enter++:

```
Wrote recipe to paid-by-region.recipe.json: 3 rows from 14 lines, checked against the input.
Rebuild it with: nless --replay paid-by-region.recipe.json
```

A recipe is a small JSON file that says how the view is made: the delimiter, the filters, the grouping, the aggregates and the sort. It holds none of your rows. It does record the line count and sha256 of the input, and of the table you were looking at.

## Replay it

Quit nless and rebuild the table from the recipe alone:

```bash
nless --replay paid-by-region.recipe.json
```

The table goes to stdout:

```
count,region,sum(amount),avg(amount)
4,west,1620.60,405.15
3,east,180.10,60.033333
3,north,60.10,60.1
```

and three checks go to stderr:

```
nless: replayed '3+a:sum(amount),avg(amount)' against /home/you/payments.csv
  ✓ input matches the recording: 14 lines, sha256 a5d7567cb32d…
  ✓ reconciles: view shows 3 groups, counts sum to 10
  ✓ result matches the recording: 3 rows, sha256 7e4443ae0b58…
```

The input is the file that was recorded, the rows add up, and the table is the one that was exported. Someone you send the recipe and the file to can run the same command and see the same three lines.

## Run it on next month's file

```bash
cp payments.csv payments-april.csv
echo '13,east,acme,500.00,paid' >> payments-april.csv
nless --replay paid-by-region.recipe.json payments-april.csv
```

```
  ⚠ input differs from the recording: 15 lines, sha256 … (recorded 14 lines, …)
  ✓ reconciles: view shows 3 groups, counts sum to 11
  · result differs from the recording, as the input does: 3 rows (recorded 3)
```

The table is written, with `east` now `4,east,680.10,170.025`, and replay says that it describes a different input. Had the input been the same and the result different, replay would have written no table and ended with an error.

Add `-o markdown` to get the table ready to paste into a pull request or a report, or `-o json` for another program. What a recipe can and cannot describe is listed under [Recipes](../recipes.md).

## Find the cells that are not numbers

To see what a sum would leave out before you take it, sort the column. Open the file again:

```bash
nless payments.csv
```

1. Press `c`, select `amount`, and press `s`. The numbers come first, in order from `0.10` to `1,200.00`, and after them the cells that are not numbers: `$75` and `n/a`
2. Press `a`. The summary of the column ends with `(2 non-numeric skipped)`

A column is read as numbers, dates or text, and sorted that way. See [How a column is ordered](../accuracy.md#how-a-column-is-ordered) for what counts as a number.
