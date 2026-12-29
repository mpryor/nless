---
description: "Save the filter, sort and columns of a table in nless and use them on other data."
---

# Reuse a view

A **view** saves the settings of one buffer, such as its filter, sort and visible columns, for use on any other data.

??? note "The sample file, app.log"
    [Download it](../samples/app.log), or save these lines as `app.log`:

    ```
    --8<-- "docs/samples/app.log"
    ```

```bash
nless app.log
```

## Save a view

1. Set up your analysis. Filter to `ERROR` rows, sort by timestamp, hide some columns
2. Press `v`. The view menu opens
3. Select **💾 Save current view…**. A text prompt appears
4. Type `errors-only` and press ++enter++. The view is saved to `~/.config/nless/views/errors-only.json`

## Load a view on different data

1. Open a different file: `nless other-app.log`
2. Press `v`. The view menu shows your saved views
3. Select **📌 Load errors-only**. The filter, sort, and column settings are applied to the new data
4. If some settings reference columns that don't exist in the new data, the notification tells you what was skipped (e.g. "2 skipped: sort (column 'response_time' not found), filter on 'status_code'")

## Undo a view

1. After loading a view, press `v` again
2. Select **↩️ Undo last view**. The buffer is restored to exactly how it was before the view was applied, including any rows that were filtered out

## Rename a view

1. Press `v`. Select the ✏️ option next to a view
2. Type the new name and press ++enter++

## Delete a view

1. Press `v`. Select the 🗑 option next to a view
2. Confirm deletion. The view is removed

!!! tip "Session or view?"
    **Sessions** (`S`) save your entire workspace (all buffer groups, cursor position, tab layout) and belong to one data source. Use them to go on with a file later. **Views** (`v`) save a single buffer's analysis settings and work on any data. Use them for something you do often, such as "show only errors" or "count by status code".
