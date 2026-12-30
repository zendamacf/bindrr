# CSV import and export

## Import

You can add many cards to your collection at one time with a CSV file. Open the account menu (your initials at the top right) and select **Import cards**.

You can use an export from another app, or a file in the bindrr format.

### Exports from other apps

The app reads collection exports from ManaBox, Moxfield, Archidekt and Deckbox. It finds the format from the header line. If it finds the wrong format, select the format in the **Format** list.

| Data             | ManaBox            | Moxfield           | Archidekt          | Deckbox          |
| ---------------- | ------------------ | ------------------ | ------------------ | ---------------- |
| Set code         | `Set code`         | `Edition`          | `Edition Code`     | `Edition` (name) |
| Collector number | `Collector number` | `Collector Number` | `Collector Number` | `Card Number`    |
| Quantity         | `Quantity`         | `Count`            | `Quantity`         | `Count`          |
| Language         | `Language`         | `Language`         | `Language`         | `Language`       |
| Finish           | `Foil`             | `Foil`             | `Finish`           | `Foil`           |
| Card name        | `Name`             | `Name`             | `Name`             | `Name`           |
| Scryfall card ID | `Scryfall ID`      | none               | `Scryfall ID`      | none             |

The set code, collector number and quantity columns are required. In Archidekt, you select the columns when you export. Include all the columns in this table. The app finds a ManaBox file from the `Set code`, `Collector number` and `Foil` columns. The app finds an Archidekt file from the `Quantity`, `Edition Code` and `Finish` columns. Without a `Language` column, each card is English. Without a `Finish` column, each card is nonfoil.

Language values:

- ManaBox: Scryfall language codes. `zh_CN` means Simplified Chinese.
- Moxfield: English names, for example `English` or `Japanese`.
- Archidekt: codes, for example `EN`. `JP` means Japanese and `CS` means Simplified Chinese.
- Deckbox: English names, for example `English`.

A row with a language value that the app does not know shows an error.

How the app reads these files:

- For a card that is not English, the app does not use the Scryfall card ID, because some apps give the ID of the English printing. It uses the set code, collector number and language. If Scryfall does not have the card in that language, the row shows an error.
- If the app finds a card from its collector number and the name is not the same as in the file, the row shows an error.
- The app does not import proxy cards. You cannot fix a proxy line.
- The app does not keep the condition, purchase price, tags and other columns.

#### Deckbox

Export your **inventory** and include the columns in the table, and `Printing Note`. A list or deck export does not have these columns.

A Deckbox file names the set, and its collector numbers are not always the Scryfall numbers. The app finds each card this way:

1. It finds the set from the set name. A set name that Scryfall does not use shows an error.
2. It looks up the collector number.
3. If the number does not give a card with the same name, it searches for the name in the set. If the set has more than one printing with that name, the row shows an error.

A `Printing Note` with `Foil Etched` means etched. A note with `Alternate Art` means the Scryfall number with a `★`.

In some old sets, a number can give another art of the same card, for example a basic land. Check these cards in the preview.

### bindrr file format

The first line of the file must be a header. The order of the columns is not important. Names of columns are not case sensitive.

| Column             | Required | Description                                                                                                |
| ------------------ | -------- | ---------------------------------------------------------------------------------------------------------- |
| `set`              | Yes*     | Scryfall set code, for example `lea`.                                                                      |
| `collector_number` | Yes*     | Collector number of the printing, for example `232` or `123a`.                                             |
| `quantity`         | Yes      | Whole number from 1 to 99999.                                                                              |
| `language`         | No       | Scryfall language code, for example `en` or `ja`. The default is `en`.                                     |
| `finish`           | No       | `nonfoil`, `foil` or `etched`. The default is `nonfoil`.                                                   |
| `foil`             | No       | `true` or `false`. The app uses it when the `finish` value of the row is empty.                            |
| `etched`           | No       | `true` or `false`. The app uses it when the `finish` value of the row is empty.                            |
| `scryfall_id`      | No       | Scryfall card ID. If a row has this value, the app does not use `set` and `collector_number` for that row. |

\* A row with a `scryfall_id` can leave `set` and `collector_number` empty.

The values `true`, `1`, `yes` and `y` mean true. The values `false`, `0`, `no`, `n` and an empty value mean false. A row cannot be foil and etched.

Example:

```csv
set,collector_number,quantity,language,finish
lea,232,1,en,nonfoil
neo,1,2,ja,foil
```

### Limits

- The file can have 5,000 rows at most.
- The file can be 5 MB at most.

### How the import works

1. The app reads the file and checks each row.
2. The app finds each printing. It looks in its own database first. Then it asks Scryfall for the printings that it does not have. A progress bar shows this work.
3. The app shows the result. **Ready** lists each card with the quantity you have now and the quantity after the import. A card that is not in your collection shows **New**. **Needs a fix** lists each line with a problem.
4. When you confirm, the app adds the cards.

### Fix a line with a problem

1. In **Needs a fix**, select **Find the card** on the line.
2. Search for the card by name. Set the quantity, then select the finish of the correct printing.

The app imports the card that you select in place of the line. You can change or undo your selection before you import. The app leaves out the lines that you do not fix. The button shows how many lines it leaves out.

Your selections are lost if you leave the page before you import.

If an import stops before it finishes, some or all cards may be saved. Check your collection before you import again.

If two rows in the file point to the same printing and finish, the app adds their quantities together.

A row with an error does not stop the import. The app shows the line number and the reason. The summary lists the lines that it did not import.

### Importing the same file again

The import **adds** to the quantities in your collection. It does not set them. If you import the same file two times, the quantities go up two times.

## Export

You can download your collection or your wishlist as a CSV file. Select the download icon next to the filters in the collection view or in the wishlist view. Select a format, then select one of these:

- **Cards that match the filters**. You can select this only when a filter is set.
- **All cards**.

### Formats for other apps

You can export a file for ManaBox, Moxfield, Archidekt or Deckbox. These files use the column names and values in [Exports from other apps](#exports-from-other-apps). They have no byte order mark. Know these limits:

- bindrr does not keep the condition of a card, so each row says Near Mint.
- ManaBox files have no `ManaBox ID` column.
- Deckbox numbers some cards, mostly in old sets, in another way than Scryfall. Check these cards after you upload the file.
- Some apps do not have each language or finish. Check these cards after you upload the file.

### bindrr format

The file has a header and the columns `name`, `set`, `collector_number`, `quantity`, `language`, `finish` and `scryfall_id`. These are the same columns as the import columns. The import does not use the `name` column. The file has one row for each printing and finish.

The file is UTF-8 with a byte order mark, so spreadsheet apps show card names correctly. Values that have a comma, a quote or a line break are in quotes.

Example:

```csv
name,set,collector_number,quantity,language,finish,scryfall_id
"Borborygmos, Enraged",dgm,123,1,en,nonfoil,5c1d6c3b-0e3a-4b9c-9a51-2c4f2b9a6e10
Lightning Bolt,lea,161,2,en,foil,0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d
```

### Import a collection export again

You can import a collection export. Know these limits:

- The import **adds** to your quantities. If you import an export into the same collection, the quantities go up. To get the same quantities, import into an empty collection.
- The export has no row limit, but the import accepts 5,000 rows at most. Divide a larger file into parts before you import it. Keep the header line in each part.

### Wishlist export

A wishlist export uses the same columns, with these differences:

- The `finish` value can be `any`. The import does not accept `any`.
- An entry for any printing has no `set`, `collector_number`, `language` or `scryfall_id` value.
- A set filter or a rarity filter does not include the entries for any printing, because these entries have no set.

You cannot import a wishlist export into your collection without changes.

In a format for another app, the finish `any` becomes nonfoil. An entry for any printing has a name and a quantity, but no set, number or language. Some apps reject such a row or select a printing for you.
