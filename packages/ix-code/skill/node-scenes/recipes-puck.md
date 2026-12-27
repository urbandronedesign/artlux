# Recipes: a lens and topics at a puck

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

## A lens under the puck: the same place at another time

Words: lens magnifier window look into past before after reveal mask xray inside other state old new day night season compare under puck

Two pictures of the same scene, from the same camera and the same shapes: only light and windows differ. A soft white circle under the puck is the mask of the second one, laid over the first. Never draw the two as two drawings: they shift against each other. The second renderer costs as much as the first, so it is only switched on while the puck lies there (`Enabled`). For past and today, inside and outside, summer and winter.

```json
{ "scene": "A lens under the puck: the same place at another time",
  "nodes": {
    "table": { "use": "table" },
    "puck": { "use": "puck", "in": {"Which": "1", "Units": "Picture"} },
    "opens": { "use": "damper", "in": {"Time": 0.5} },
    "wide": { "use": "multiply", "in": {"B": 230} },
    "white": { "use": "fill-paint" },
    "edge": { "use": "soft", "in": {"Blur": 18} },
    "hole": { "use": "circle" },
    "mask": { "use": "renderer-2d", "name": "Where the lens is", "in": {"Transparent": false, "Background": "#000000"} },
    "walls": { "use": "pbr-material", "in": {"Colour": ["#d9a679", "#c96f54", "#e3d3b2", "#8fa7a3", "#d98b5f", "#b9b2c8"], "Roughness": 0.9} },
    "roofs": { "use": "pbr-material", "in": {"Colour": "#6a4238", "Roughness": 0.9} },
    "street": { "use": "pbr-material", "in": {"Colour": "#a39c92", "Roughness": 0.95} },
    "row": { "use": "transform-3d", "name": "Six houses", "in": {"Translate X": [-750,-460,-170,130,430,740], "Translate Y": [-90,-50,-110,-60,-100,-40], "Translate Z": -150} },
    "house": { "use": "box", "in": {"Size X": [250,240,250,260,250,270], "Size Y": [320,400,280,380,300,420], "Size Z": 240} },
    "rooftops": { "use": "transform-3d", "in": {"Translate X": [-750,-460,-170,130,430,740], "Translate Y": [70,150,30,130,50,170], "Translate Z": -30} },
    "roof": { "use": "path-3d", "in": {"SVG Path": "M-145 0 L0 -110 L145 0 Z", "Depth": 240} },
    "low": { "use": "transform-3d", "in": {"Translate Y": -250} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "windowx": { "use": "linear-spread", "in": {"Count": 21, "Width": 1660, "Centre": -5} },
    "windowplace": { "use": "transform-3d", "in": {"Translate Y": [-150,-40,-150], "Translate Z": -28} },
    "lit": { "use": "pbr-material", "in": {"Colour": "#ffd58a", "Glow": "#ffb648"} },
    "window": { "use": "box", "name": "Lit windows, only at night", "in": {"Size X": 34, "Size Y": 52, "Size Z": 6} },
    "sun": { "use": "directional-light", "in": {"X": -600, "Y": 800, "Z": 700, "Intensity": 2.4, "Colour": "#fff0d8"} },
    "day": { "use": "ambient-light", "in": {"Sky": "#dcecff", "Ground": "#a89a88", "Intensity": 0.9} },
    "moon": { "use": "directional-light", "in": {"X": 500, "Y": 900, "Z": 600, "Intensity": 0.7, "Colour": "#7fa0ff"} },
    "dark": { "use": "ambient-light", "in": {"Sky": "#33477a", "Ground": "#1b1f33", "Intensity": 0.7} },
    "eye": { "use": "camera", "in": {"Y": 0, "Z": 1207} },
    "shine": { "use": "effects", "in": {"Bloom": 0.35, "Bloom From": 0.8} },
    "byday": { "use": "renderer-3d", "name": "By day", "in": {"Background": "#bfe0ef"} },
    "bynight": { "use": "renderer-3d", "name": "At night", "in": {"Background": "#0c1430"} },
    "cut": { "use": "mask-fx" },
    "under": { "use": "draw-picture", "in": {"Height": 1000} },
    "over": { "use": "draw-picture", "in": {"Height": 1000} },
    "line": { "use": "stroke", "in": {"Colour": "#ffe2a8", "Width": 5} },
    "rim": { "use": "circle" },
    "sheet": { "use": "renderer-2d", "name": "Picture of the table" }
  },
  "wires": [
    "puck.Here -> opens.Input", "opens.Output -> wide.A", "wide.Result -> hole.Radius", "puck.At -> hole.At", "white.Paint -> edge.Paint", "edge.Paint -> hole.Paint",
    "hole.Layer -> mask.Layers", "row.Transform -> house.Transform", "walls.Material -> house.Material", "rooftops.Transform -> roof.Transform",
    "roofs.Material -> roof.Material", "low.Transform -> ground.Transform", "street.Material -> ground.Material", "windowx.Values -> windowplace.Translate X",
    "windowplace.Transform -> window.Transform", "lit.Material -> window.Material", "house.Entity -> byday.Scene", "roof.Entity -> byday.Scene",
    "ground.Entity -> byday.Scene", "sun.Entity -> byday.Scene", "day.Entity -> byday.Scene", "house.Entity -> bynight.Scene", "roof.Entity -> bynight.Scene",
    "ground.Entity -> bynight.Scene", "window.Entity -> bynight.Scene", "moon.Entity -> bynight.Scene", "dark.Entity -> bynight.Scene", "eye.Camera -> byday.Camera",
    "eye.Camera -> bynight.Camera", "shine.Effects -> bynight.Effects", "puck.Here -> bynight.Enabled", "bynight.Picture -> cut.Picture", "mask.Picture -> cut.Mask",
    "byday.Picture -> under.Picture", "cut.Picture -> over.Picture", "puck.At -> rim.At", "wide.Result -> rim.Radius", "line.Paint -> rim.Paint",
    "under.Layer -> sheet.Layers", "over.Layer -> sheet.Layers", "rim.Layer -> sheet.Layers", "sheet.Picture -> table.Background"
  ] }
```

## A puck with topics around it, and a card

Words: topics topic menu ring buttons card text texts info information explain choose icons facts

It needs the app (MCP): the parts around a puck are not pasted. A finger chooses, a second tap lets go. `choose` gives the text to the number of the button: `Input 1` is nothing chosen, `Input 2` the first topic. All of it is at most 420 mm wide, so that two people have room: a card of 155 beside a ring. Each icon is an SVG path in a field of 24 x 24, the name of a ready one, or an own file (`assets/bird.svg`). The facts are examples: check them and write your own.

```json
[
  {"do":"addNode","id":"table","use":"artlux/table@1"},
  {"do":"makePuck","id":"topics","puck":1,"name":"Topics","things":[{"use":"button-ring","name":"Ring","items":["Trees","Birds","Fungi","Water","People"],"icons":["M12 3L19 17H13V21H11V17H5Z","M3 10Q8 5 12 10Q16 5 21 10","M4 12A8 8 0 0 1 20 12ZM10 12V20H14V12","M12 3C16 9 18 12 18 15A6 6 0 0 1 6 15C6 12 8 9 12 3Z","Person"],"channel":"topic","Tap":"Choose or let go","Button Size":40},{"use":"card","name":"The forest","Side":"Right","Distance":122,"Size":155,"Title Letters":9,"Text Letters":7}]},
  {"do":"addNode","graph":"puck:topics","id":"words","use":"artlux/choose@1","set":{"Kind":"Text"},"in":{"Input 1":"Choose a topic.","Input 2":"An oak feeds jays, mice and deer with its acorns.","Input 3":"The jay hides acorns for the winter. Those it forgets become trees.","Input 4":"Most of a fungus lives in the ground. What we pick is only its fruit.","Input 5":"The ground under trees holds rain like a sponge.","Input 6":"People have cut, planted and named this forest."}},
  {"do":"connect","graph":"puck:topics","from":"ring.Chosen Number","to":"words.Which"},
  {"do":"connect","graph":"puck:topics","from":"words.Output","to":"the-forest.Text"},
  {"do":"connect","graph":"puck:topics","from":"ring.Chosen","to":"the-forest.Title"},
  {"do":"addNode","id":"green","use":"artlux/gradient-fx@1","in":{"From":"#1d3a2c","To":"#0c1a16","Angle":90}},
  {"do":"connect","from":"green.Picture","to":"table.Background"}
]
```

## A ring of things, and what each one does with the others

Words: relations partners network links food web who does what to whom actions portraits gallery choose thing notches family trade instruments

It needs the app (MCP). Turning the puck brings a thing to the front, a finger taps what it does, and the block gives the names of the partners. Everything stands in one table: `who | action / as the other one calls it | whom | class | when`. An action that the thing cannot do is not there; one for another time has a small clock. `Pictures` takes a line `name = assets/file.png` for each thing. Show the answer with `Partners`, `From` and `To`: names in a list, or streams between things of a 3D scene. A finger on a thing in the scene: Held of the block "Tap a thing" into `Choose`. Ready to look at: the blocks "Streams between names" and "Light on the partners". What is true now, such as night: into `When`. The table may hold more names than the ring: its input "In Ring" = the few that stand in it, in that order. Over a picture or a 3D scene set `Glass` to 128: a half dark disc under all of it.

**From a name to a place, by hand:** `look-up`. `Keys` = all names, `Values` = the places in the same order (transforms, points, or `Points` of a `flock`: a whole shoal is one place), `Look For` = `From`; `Value` goes into `From` of a `particle-system`, and a second `look-up` does the same with `To`. `Found` is 0 for a name that has no place: fade with it.

`setPuck` for this block when one puck has it: then its Thing is one name. Without it the block is for every puck: Thing is a list with one name for each puck, and the lists of all pucks are one long list.

With your own nodes instead: `relations` twice with the same `Table`, one for `Things`, the other asked with `Who`. One alone would feed itself, and that wire is refused. A stream that must not jump when `When` changes: `Not Now` = "Keep the place", and `Now` into its `Density`.

```json
[
  {"do":"addNode","id":"table","use":"artlux/table@1"},
  {"do":"addBlock","id":"orchestra","name":"Things and actions","in":{"Table":"Violin | leads / follows | Viola\nViolin | leads / follows | Cello\nCello | plays low notes with | Double bass\nFlute | takes turns with | Violin\nFlute | takes turns with | Oboe\nDrum | gives the beat to / listens to | Violin\nDrum | gives the beat to / listens to | Double bass","Actions":"leads = Star\nfollows = Person\nplays low notes with = Music\ntakes turns with = Heart\ngives the beat to = Play\nlistens to = Info"}},
  {"do":"addNode","id":"names","use":"artlux/text-2d@1","in":{"Size":60,"Text":""}},
  {"do":"addNode","id":"count","name":"How many","use":"artlux/separate@1"},
  {"do":"addNode","id":"rows","use":"artlux/grid-spread@1","in":{"Columns":1,"Height":600}},
  {"do":"addNode","id":"sheet","use":"artlux/renderer-2d@1","in":{"Background":"#0d1a20","Transparent":false}},
  {"do":"setPuck","graph":"root","id":"orchestra","puck":1},
  {"do":"connect","from":"orchestra.Partners","to":"names.Text"},
  {"do":"connect","from":"orchestra.Partners","to":"count.Text"},
  {"do":"connect","from":"count.Count","to":"rows.Rows"},
  {"do":"connect","from":"rows.Points","to":"names.At"},
  {"do":"connect","from":"names.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"sheet.Picture","to":"table.Background"}
]
```
