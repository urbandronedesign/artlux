# Whole scenes: from a table (CSV)

## Bars from a table with a name under each

Words: chart graph bars bar diagram statistics data numbers csv excel spreadsheet table file rows columns compare values per country year

It needs the app (MCP) and a CSV file in the project: `look` at `assets` shows its columns. It is drawn on the table: for a screen, wire `picture` to that screen. **What to change:** `File` and the two names in `Columns` of `sheet`. `Columns` has one column on each line, spelled as in the file, with its kind behind it: `Diameter: number`. A line without a kind is a text. Each column is an output with this name, and here a list of all rows. `Sort By` "-Diameter": the largest first.

- **Only some rows:** `Only Where` "Continent" and the text on `Is`. Empty `Is`: all rows.
- **One thing, chosen by a puck, a finger or a button:** `Give` "One row". Its number goes into `Row` (0 is the first, after the last it begins again), or its name into `Is` with `Only Where` "Planet". Then each output is one value: wire it to `text-2d`.
- **A column that not every file has:** its name also in `May Be Missing`. Then it is empty, and no error comes.
- **Do not copy the rows** into texts or lists: the author changes the file, and the piece follows.
- An Excel file cannot be read. Ask the person: in Excel File, Save As, "CSV UTF-8", then bring that file.

```json
[
  {"do":"addNode","id":"sheet","use":"artlux/table-file@1","in":{"File":"assets/planets.csv","Columns":"Planet\nDiameter: number","Sort By":"-Diameter"}},
  {"do":"addNode","id":"most","name":"The largest","use":"artlux/sum@1"},
  {"do":"addNode","id":"high","name":"Height","use":"artlux/map-range@1","in":{"Out Max":600}},
  {"do":"addNode","id":"side","name":"Side by side","use":"artlux/linear-spread@1","in":{"Width":1600}},
  {"do":"addNode","id":"foot","name":"All stand on one line","use":"artlux/formula@1","in":{"Formula":"300 - A / 2"}},
  {"do":"addNode","id":"stand","use":"artlux/transform-2d@1"},
  {"do":"addNode","id":"under","use":"artlux/transform-2d@1","in":{"Translate Y":370}},
  {"do":"addNode","id":"gold","use":"artlux/fill-paint@1","in":{"Colour":"#ffd166"}},
  {"do":"addNode","id":"bars","use":"artlux/rectangle@1","in":{"Width":110}},
  {"do":"addNode","id":"names","use":"artlux/text-2d@1","in":{"Size":30}},
  {"do":"addNode","id":"picture","use":"artlux/renderer-2d@1","in":{"Background":"#0b1026","Transparent":false}},
  {"do":"addNode","id":"table","use":"artlux/table@1"},
  {"do":"connect","from":"sheet.Diameter","to":"most.Input"},
  {"do":"connect","from":"sheet.Diameter","to":"high.Input"},
  {"do":"connect","from":"most.Largest","to":"high.In Max"},
  {"do":"connect","from":"sheet.Count","to":"side.Count"},
  {"do":"connect","from":"high.Output","to":"bars.Height"},
  {"do":"connect","from":"high.Output","to":"foot.A"},
  {"do":"connect","from":"foot.Result","to":"stand.Translate Y"},
  {"do":"connect","from":"side.Values","to":"stand.Translate X"},
  {"do":"connect","from":"side.Values","to":"under.Translate X"},
  {"do":"connect","from":"stand.Transform","to":"bars.Transform"},
  {"do":"connect","from":"gold.Paint","to":"bars.Paint"},
  {"do":"connect","from":"sheet.Planet","to":"names.Text"},
  {"do":"connect","from":"under.Transform","to":"names.Transform"},
  {"do":"connect","from":"bars.Layer","to":"picture.Layers"},
  {"do":"connect","from":"names.Layer","to":"picture.Layers"},
  {"do":"connect","from":"picture.Picture","to":"table.Background"}
]
```
