---
title: "Recipes: a view someone else can reproduce"
description: "A recipe is a small JSON file that says how a view was made, so that someone else can rebuild it from the same input."
---

# Recipes

A recipe is how you hand someone a result they can reproduce. `:recipe` writes a small JSON file describing how the current view is made from its input: the delimiter, the extracted and computed columns, the filters, the grouping, the sort and the visible columns. It holds no rows from your data.

```
:recipe slow-requests.recipe.json
```

Rebuild the view from the file alone:

```bash
nless --replay slow-requests.recipe.json                 # the input it was exported from
nless --replay slow-requests.recipe.json other.csv       # another file
cat other.csv | nless --replay slow-requests.recipe.json -   # standard input
nless --replay slow-requests.recipe.json -o json > out.jsonl
```

Replay runs the same code the TUI runs, writes the table to stdout, and reports three checks on stderr:

```
nless: replayed 'slow by domain' against /data/requests.csv
  ✓ input matches the recording: 200,001 lines, sha256 1fe691f8c782…
  ✓ reconciles: view shows 3 groups, counts sum to 147,328
  ✓ result matches the recording: 3 rows, sha256 b5c3725f6cee…
```

- **Input.** The recipe records the input's line count and sha256 (for a plain UTF-8 file with Unix line endings this is what `sha256sum` prints), along with its path and size. If the input has changed, replay says so and carries on: the table then describes the new input.
- **Rows.** Replay runs [row accounting](accuracy.md#row-accounting) on what it built. If the rows don't add up, it writes no table.
- **Result.** The recipe records the row count and sha256 of the table you exported. If the input is the same and the result is not, replay writes no table and exits with an error. It also says what it can about why: steps that aren't the ones you exported, the first step that left a different number of rows, cells that were left out of a total in one run and not the other, and the two nless versions:

    ```
      ✗ result differs from the recording although the input is the same: 3 rows, sha256 b381fbe3ecd0… (recorded 3 rows, sha256 c9cf3b4d6048…)
          in the recording but not now: sum(amount): 1 cell is not a number and is left out (in 1 group, e.g. '1,200')
          exported by nless 1.17.0; this is nless 1.18.0
      ✗ no table written
    ```

| Exit status | Meaning |
|---|---|
| `0` | Table written. The input may differ from the recording; stderr says if it does. |
| `1` | The recipe couldn't be read or doesn't fit the input (a missing column, for example). |
| `2` | The view was built but couldn't be verified. No table is written. |

A recipe describes one view built from one input. `:recipe` refuses, and lists why, when the view uses something a recipe can't describe yet: columns taken from JSON fields or split by a column delimiter, substitutions (`s/…/…/`), a column type set by hand, converted timestamps, time windows, merged files, an excluded-lines tab, expressions that use the arrival time, or the arrival-time or source column on screen. It exports the view as it stands, so for input that is still arriving the recipe records the lines read so far.
