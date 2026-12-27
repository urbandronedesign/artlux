# Whole scenes: words

## A sentence for each thing and what it does

Words: sentence text explain story caption facts words label beside puck two names key action table lookup

It needs the app (MCP). One puck chooses a thing and an action, and the right sentence stands beside the puck. All sentences are one table: `thing | action | sentence`, one line each. That is a `relations` with `Side` "Who does it": its `Partners` are the sentences. `any` and `who` keep it silent while no action is chosen: without them all sentences of the thing come at once. No sentence for this pair: no words, and all else goes on. The node `says` names only a thing or an action that is nowhere in the table; a line `Harp |` makes the thing known.

The block "Words that make room" looks for a free place round `At`, `Radius` wide, and shows nothing when `Text` is empty. In a 3D scene: `At` from a `world-to-screen`, and `At` of the puck into `Keep Clear`, with `Clear Radius` 200.

```json
[
  {"do":"addNode","id":"table","use":"artlux/table@1"},
  {"do":"addBlock","id":"band","name":"Things and actions","in":{"Table":"Violin | leads / follows | Viola\nViolin | leads / follows | Cello\nDrum | gives the beat to / listens to | Violin","Actions":"leads = Star\nfollows = Person\ngives the beat to = Play\nlistens to = Info"}},
  {"do":"setPuck","graph":"root","id":"band","puck":1},
  {"do":"addNode","id":"puck","use":"artlux/puck@1","in":{"Which":"1","Units":"Picture"}},
  {"do":"addNode","id":"any","name":"Is there an action?","use":"artlux/separate@1"},
  {"do":"addNode","id":"who","name":"Only then","use":"artlux/choose@1","in":{"Kind":"Text","Input 1":""}},
  {"do":"addNode","id":"says","name":"The sentences","use":"artlux/relations@1","in":{"Side":"Who does it","Table":"Violin | leads | The violin gives the sign to begin.\nViolin | listens to | It hears the drum and stays in time.\nViola | follows | The viola breathes with the violin.\nCello | follows | The cello waits for the bow of the violin.\nDrum | gives the beat to | The drum is the clock of all."}},
  {"do":"addBlock","id":"words","name":"Words that make room","in":{"Radius":330,"Letters":34}},
  {"do":"addNode","id":"sheet","use":"artlux/renderer-2d@1","in":{"Background":"#0d1a20","Transparent":false}},
  {"do":"connect","from":"band.Action","to":"any.Text"},
  {"do":"connect","from":"any.Count","to":"who.Which"},
  {"do":"connect","from":"band.Thing","to":"who.Input 2"},
  {"do":"connect","from":"who.Output","to":"says.Who"},
  {"do":"connect","from":"band.Action","to":"says.Action"},
  {"do":"connect","from":"says.Partners","to":"words.Text"},
  {"do":"connect","from":"puck.At","to":"words.At"},
  {"do":"connect","from":"puck.Here","to":"words.Show"},
  {"do":"connect","from":"words.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"sheet.Picture","to":"table.Background"}
]
```

## Things on the table with lines and words between them

Words: things names lines line arrows words word between connected joined relations links links with sentence appears beside puck on a thing map mind concept diagram network parts process kitchen workshop who needs what becomes

It needs the app (MCP). Pictures of things lie on the table. A puck on one of them: its sentence stands beside it, and a line goes to each thing that it has to do with, with a word on the line. **What to change:** `names` (all things), X and Y of `places` in the same order (0, 0 is the middle, 1000 the height), `sentences` (one line for each thing, in the same order), and the table of `links`: `who | does / as the other one says it | whom`. `near` finds the thing under the puck, `relations` its partners, `look-up` their places. For own drawings or photos in place of the discs: `path` or `draw-picture` with `places.Point` on `At`. **A finger in place of the puck:** remove `puck`, add `touches` with `Units` "Picture", and wire its `Points` to `near.At`; `Enabled` needs no wire. **The chosen one grows:** `near.Found` to a `damper` (Time 0.3), to a `map-range` (Out Min 80, Out Max 112), to `ring.Radius`. More things: longer lists, no new node.

```json
[
  {"do":"addNode","id":"table","use":"artlux/table@1"},
  {"do":"addNode","id":"puck","use":"artlux/puck@1","in":{"Which":"1","Units":"Picture"}},
  {"do":"addNode","id":"names","name":"Names of the things","use":"artlux/io-box@1","in":{"Kind":"List","List":"Ship, Crane, Train, Lighthouse, Tug, Warehouse"}},
  {"do":"addNode","id":"places","name":"Where they lie","use":"artlux/point-join@1","in":{"X":[-560,-60,500,-600,-120,480],"Y":[-250,-290,-230,220,270,240]}},
  {"do":"addNode","id":"near","name":"Under the puck","use":"artlux/nearest@1","in":{"Reach":130}},
  {"do":"addNode","id":"links","name":"Who does what to whom","use":"artlux/relations@1","in":{"Table":"Crane | unloads / is unloaded by | Ship\nCrane | loads / is loaded by | Train\nLighthouse | guides / follows | Ship\nTug | pulls / is pulled by | Ship\nTrain | brings to / receives from | Warehouse"}},
  {"do":"addNode","id":"partners","name":"Where the partners lie","use":"artlux/look-up@1","in":{"Kind":"Point"}},
  {"do":"addNode","id":"sentences","name":"A sentence for each thing","use":"artlux/separate@1","in":{"Text":"Ship: it carries what the town needs.\nCrane: it lifts forty tons at once.\nTrain: it leaves at night.\nLighthouse: its light turns once in ten seconds.\nTug: small, and very strong.\nWarehouse: here all waits for its buyer."}},
  {"do":"addNode","id":"says","name":"The right sentence","use":"artlux/look-up@1","in":{"Kind":"Text"}},
  {"do":"addNode","id":"half","name":"Middle of each line","use":"artlux/lerp@1","in":{"Kind":"Point","Amount":0.5}},
  {"do":"addNode","id":"thread","use":"artlux/stroke@1","in":{"Colour":"#ffcf70","Width":6}},
  {"do":"addNode","id":"lines","name":"Lines","use":"artlux/line@1"},
  {"do":"addNode","id":"colours","use":"artlux/fill-paint@1","in":{"Colour":["#4f8fc0","#d08a3c","#8a6fc0","#c9b03c","#c05a50","#4fa37a"]}},
  {"do":"addNode","id":"things","name":"Things","use":"artlux/circle@1","in":{"Radius":80}},
  {"do":"addNode","id":"ringline","use":"artlux/stroke@1","in":{"Colour":"#ffffff","Width":8}},
  {"do":"addNode","id":"ring","name":"Ring round the chosen one","use":"artlux/circle@1","in":{"Radius":96}},
  {"do":"addNode","id":"labels","name":"Names","use":"artlux/text-2d@1","in":{"Size":28,"Bold":true}},
  {"do":"addNode","id":"dark","use":"artlux/fill-paint@1","in":{"Colour":"#16242c"}},
  {"do":"addNode","id":"plates","name":"Behind the words","use":"artlux/rectangle@1","in":{"Width":240,"Height":46,"Round":23}},
  {"do":"addNode","id":"verbs","name":"Words on the lines","use":"artlux/text-2d@1","in":{"Size":28}},
  {"do":"addBlock","id":"words","name":"Words that make room","in":{"Radius":100,"Letters":28,"Line":520,"Clear Radius":82}},
  {"do":"addNode","id":"sheet","use":"artlux/renderer-2d@1","in":{"Background":"#16242c","Transparent":false}},
  {"do":"connect","from":"puck.At","to":"near.At"},
  {"do":"connect","from":"puck.Here","to":"near.Enabled"},
  {"do":"connect","from":"places.Point","to":"near.Places"},
  {"do":"connect","from":"names.Output","to":"near.Names"},
  {"do":"connect","from":"near.Name","to":"links.Who"},
  {"do":"connect","from":"names.Output","to":"partners.Keys"},
  {"do":"connect","from":"places.Point","to":"partners.Values"},
  {"do":"connect","from":"links.Partners","to":"partners.Look For"},
  {"do":"connect","from":"names.Output","to":"says.Keys"},
  {"do":"connect","from":"sentences.Parts","to":"says.Values"},
  {"do":"connect","from":"near.Name","to":"says.Look For"},
  {"do":"connect","from":"near.Place","to":"half.A"},
  {"do":"connect","from":"partners.Value","to":"half.B"},
  {"do":"connect","from":"near.Place","to":"lines.From"},
  {"do":"connect","from":"partners.Value","to":"lines.To"},
  {"do":"connect","from":"thread.Paint","to":"lines.Paint"},
  {"do":"connect","from":"places.Point","to":"things.At"},
  {"do":"connect","from":"colours.Paint","to":"things.Paint"},
  {"do":"connect","from":"near.Found","to":"ringline.Opacity"},
  {"do":"connect","from":"ringline.Paint","to":"ring.Paint"},
  {"do":"connect","from":"near.Place","to":"ring.At"},
  {"do":"connect","from":"places.Point","to":"labels.At"},
  {"do":"connect","from":"names.Output","to":"labels.Text"},
  {"do":"connect","from":"half.Result","to":"plates.At"},
  {"do":"connect","from":"dark.Paint","to":"plates.Paint"},
  {"do":"connect","from":"half.Result","to":"verbs.At"},
  {"do":"connect","from":"links.Does","to":"verbs.Text"},
  {"do":"connect","from":"near.Place","to":"words.At"},
  {"do":"connect","from":"says.Value","to":"words.Text"},
  {"do":"connect","from":"places.Point","to":"words.Keep Clear"},
  {"do":"connect","from":"half.Result","to":"words.Keep Clear"},
  {"do":"connect","from":"puck.Here","to":"words.Show"},
  {"do":"connect","from":"lines.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"things.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"ring.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"labels.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"plates.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"verbs.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"words.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"sheet.Picture","to":"table.Background"}
]
```
