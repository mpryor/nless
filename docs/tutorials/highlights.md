---
description: "Keep several searches on screen at once in nless, each in a color of its own."
---

# Pin highlights

A search can be pinned as a colored highlight, and several can be on screen at once.

??? note "The sample file, app.log"
    [Download it](../samples/app.log), or save these lines as `app.log`:

    ```
    --8<-- "docs/samples/app.log"
    ```

```bash
nless app.log
```

## Pin a search in a color

1. Press `/`, type `ERROR`, press ++enter++. Matches are highlighted with the search style
2. Press `+`. A color picker appears with 8 colors (red, orange, yellow, green, cyan, purple, pink, blue-grey)
3. Select **red**. ERROR is pinned as a red persistent highlight, and the search clears
4. Press `/`, type `WARN`, press ++enter++. WARN matches are highlighted
5. Press `+`, select **orange**. WARN is pinned as an orange highlight
6. Both ERROR (red) and WARN (orange) are now visible at once

## Navigate between highlight matches

1. Press `-`. A list appears, with entries to go to, recolor or delete each highlight
2. Select **Navigate ERROR (4)**. ERROR becomes the active search, and the cursor jumps to the first match
3. Press `n` to jump to the next ERROR match, `p` for the previous one
4. Press `-` again, select **Navigate WARN (2)**. Now `n`/`p` navigate between WARN matches instead

## Recolor a highlight

1. Press `-` and select **Recolor ERROR**. A color picker appears
2. Select **yellow**. ERROR is now highlighted in yellow instead of red

## Remove a single highlight

1. Press `-` and select **Delete WARN**. A confirmation prompt appears
2. Select **Yes**. The WARN highlight is removed, ERROR remains

## Clear all highlights

Press `+` when no search is active to clear all pinned highlights at once.
