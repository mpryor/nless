---
description: "Hide, show, pin and reorder the columns of a wide table in the terminal with nless."
---

# Show, pin and move columns

Create a file called `employees.csv`:

```csv
id,first_name,last_name,email,department,title,salary,start_date,office,phone
1,alice,smith,alice@co.com,engineering,senior engineer,120000,2020-03-15,NYC,555-0101
2,bob,jones,bob@co.com,marketing,manager,95000,2019-07-01,SF,555-0102
3,carol,williams,carol@co.com,engineering,staff engineer,140000,2018-01-10,NYC,555-0103
4,dave,brown,dave@co.com,sales,account exec,85000,2021-06-20,CHI,555-0104
5,eve,davis,eve@co.com,engineering,junior engineer,90000,2023-01-05,NYC,555-0105
6,frank,miller,frank@co.com,marketing,director,130000,2017-04-12,SF,555-0106
7,grace,wilson,grace@co.com,sales,manager,100000,2020-11-30,CHI,555-0107
8,hank,moore,hank@co.com,engineering,manager,135000,2019-02-18,NYC,555-0108
```

```bash
nless employees.csv
```

## Show only some columns

This file has 10 columns. To show only some of them:

1. Press `C` to filter columns
2. Type `name|department|salary` and press ++enter++
3. Only columns matching the regex are shown

To show all columns again, press `C` and type `all`.

## Pin columns to keep them visible

On a wide table, a column such as `first_name` scrolls off the screen. Pin it to the left:

1. Press `c` and select `first_name`, then press `m`. The column moves to the left and stays fixed while other columns scroll
2. Press `c` and select `department`, then press `m`. Now both `first_name` and `department` are pinned
3. Scroll right with `l`. Pinned columns stay visible with a separator on the left, while unpinned columns scroll normally
4. To unpin, press `c` to jump to a pinned column and press `m` again

Pinned columns show a `P` label in the header so you can tell which columns are frozen.

## Reorder columns

1. Press `c` and select `salary` to jump to it
2. Press `<` to move it left, `>` to move it right
3. Rearrange columns to your preferred layout. Pinned columns can be reordered among themselves, but can't be moved past the pinned/unpinned boundary

## Combine with other features

1. Press `C` and type `department|title|salary` to focus
2. Press `c` and select `salary`, then press `s` to sort by it
3. Press `c` and select `department`, then press `U` to see employee counts per department
4. Press ++enter++ on `engineering` to see all engineers
