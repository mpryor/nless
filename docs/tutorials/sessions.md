---
description: "Save the tabs, filters, sorts and highlights you have open on a file in nless, and go on from there later."
---

# Save and resume a session

A session saves everything you have open on a file: the groups and buffers, filters, sort, visible columns, highlights, delimiter, search and cursor position. When you open the file again, nless offers to load it. To save the settings of one buffer for use on any data, use a [view](views.md).

??? note "The sample file, app.log"
    [Download it](../samples/app.log), or save these lines as `app.log`:

    ```
    --8<-- "docs/samples/app.log"
    ```

```bash
nless app.log
```

## Save a session

1. Set up your view. Apply some filters, sort a column, pin a few highlights
2. Press `S`. The session menu opens
3. Select **Save current session…**. A text prompt appears
4. Type `error-investigation` and press ++enter++. The session is saved to `~/.config/nless/sessions/error-investigation.json`

## Load a session

1. Press `S`. The session menu shows your saved sessions (sorted by most recently used) with their data sources and group counts
2. Select **error-investigation**. All your filters, sort, highlights, search term, cursor position, and column settings are restored

## Load it when the file opens

1. Close nless and reopen the same file: `nless app.log`
2. nless detects a saved session matching this file and prompts: "Session 'error-investigation' found for this file. Load it?"
3. Select **Yes**. Everything is as you left it

## Load on the command line

```bash
nless --session error-investigation app.log
```

This skips the prompt and loads the session directly.

## Use it on another file of the same kind

A session can be loaded on any file with the same columns, such as the log of the next day:

```bash
nless --session error-investigation app-tuesday.log
```

From the session menu, nless asks whether to use the session on what is open now or to open the file it was saved with. What does not fit the new file, such as a filter on a column it does not have, is named in a warning. The group of an [agent](agent.md) is saved too, so an analysis it built once can be run on the next file. Its log is not.

## Rename a session

1. Press `S`. Select the ✏️ option next to a session
2. Type the new name and press ++enter++

## Delete a session

1. Press `S`. Select the 🗑 option next to a session
2. Confirm deletion. The session is removed
