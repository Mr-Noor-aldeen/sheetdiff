# What changed between two CSV files

> Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

You export the same table every week. Something changed and nobody told you. Comparing two CSVs by eye works for twenty rows and fails at two thousand.

This page compares the two files by a key column and gives you four numbers: rows that are new, rows that disappeared, cells that changed, and rows that are identical.

Each of the two sides can be dropped in as a file or pasted as text.

https://mr-noor-aldeen.github.io/sheetdiff/

Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

## What it does

- Reads two CSV files, comma, semicolon or tab.
- Matches rows on the key you pick in each file, ignoring case and surrounding spaces by default.
- Compares the columns the two files share, by name, and reports each cell that differs with its before and after value.
- Shows new rows with the whole row, so you can see what arrived.
- Reports a key that repeats in either file, because a duplicate key means the comparison is only as good as the first row.
- Downloads the whole thing as a change report: one line per added row, removed row or changed cell.

## What it does not do

It does not guess what a change means. A price going from 10.00 to 10 is reported as a change, because the file changed even if the number did not.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Fifteen checks: added, removed and changed rows, unchanged counts, case handling, a key column that is not compared against itself, columns only one file has, and duplicate keys.
