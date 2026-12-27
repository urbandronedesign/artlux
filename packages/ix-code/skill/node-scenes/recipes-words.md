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
