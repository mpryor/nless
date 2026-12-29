---
description: "Find a key or a command in nless, change its settings and use it with the mouse."
---

# Help, settings and the mouse

## Find a key

Press `?` for help. It has four tabs: **Keybindings**, **Ex Mode**, **Config** and **What's New**. `h` and `l` switch tabs, `j` and `k` scroll, and `q` closes help.

You do not have to know what nless calls a thing to find it:

1. Press `/` and type `cut`. Only three entries are left: `C` Show/hide columns, `X` Hide column and `d` Split column. None of them has "cut" in its name: an action is also found by what other tools call it
2. Press ++enter++. The cursor leaves the search box, the list stays as it is, and `j` and `k` scroll through what was found
3. Press `/` again and type `uniq`. The old search is selected, so what you type replaces it. The entry left is `U`, which marks a column as a key to group by
4. Press ++esc++ while you are in the search box to clear the search and see every key again
5. Press `l` to go to the **Ex Mode** tab. `/` searches the `:` commands in the same way
6. To check a key, type just that key. `b` in the search of the **Keybindings** tab shows `b` Left and nothing else, and `z` says `z is not bound in the vim keymap`. For a command, type it with its colon: `:sort`

The words can come in any order and form, so `columns splitting` finds `Split column`.

## Change a setting

1. In help, press `l` until you are on the **Config** tab. Its first line gives the path of your config file, and says that changes apply and are saved right away
2. The controls are, from the top: the theme, the keymap, `show_getting_started`, `status_format`, and a **Reset** button. `j` or ++tab++ goes to the next one, `k` or ++shift+tab++ to the one before
3. On the theme, press ++enter++. A list of the themes opens. Press ++down++ to move through it and ++enter++ to choose one: the colors change at once, and the choice is saved
4. Press `j` twice to reach `show_getting_started` and press ++enter++ to switch it
5. Press `j` to reach `status_format`. This one is a text box that holds the format of the status bar, all of it selected, so what you type replaces it. Type `{position} | {filter}` and press ++enter++: the status bar now shows only where the cursor is and the filter. Before you press ++enter++, ++esc++ puts the saved format back
6. Letters typed in the box are text, so leave it with ++tab++ or ++down++, not `j`. **Reset**, next to it, puts the default format back

The same settings can be typed at the `:` prompt (`:set theme dracula`, `:set keymap emacs`), and the [configuration page](../configuration.md) describes the file itself.

## Use the mouse

Every action has a key, and the common ones can also be reached with the mouse. Open `orders.csv`:

??? note "The sample file, orders.csv"
    [Download it](../samples/orders.csv), or save these lines as `orders.csv`:

    ```csv
    --8<-- "docs/samples/orders.csv"
    ```

```bash
nless orders.csv
```

1. Click the `price` header. The column is sorted (`▲`). Click it again to reverse the order (`▼`)
2. Right-click a cell that says `pending`. A menu opens: **Copy cell**, **Search cursor word**, **Filter by value**, **Exclude value**, **Add highlight**, **Sort column**. Each entry shows its key beside it
3. Click **Filter by value**. A buffer opens with the 3 pending orders
4. Click the first tab to go back to all the orders
5. Right-click the `status` header. This menu has the things done to a column: sort, pin, hide, move, split and pivot. Click **Pivot**
6. Double-click the `shipped` row of the pivot. A buffer opens with the 5 shipped orders, as it does when you press ++enter++ on the row

Right-click a tab to rename or close its buffer. The menu bar on the top line (**File**, **View**, **Data**, **Search**) holds the rest: **Data**, for instance, has the delimiter, column splits and their undo, JSON keys, the header line and time windows. ++esc++ closes a menu without choosing.

!!! tip "Showing someone else"
    `nless --demo file.csv` names each key on screen as you press it, and `#` shows a caption that you type. Both are meant for demos and recordings.
