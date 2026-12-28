# Recipe: one camera that flies between views

Whole and right. It needs the app (MCP): `{"do": "addRecipe", "name": …}` adds all of it; then change its values. In a chat without the app, take "A forest of many copies, and a camera with two places" from `recipes-many.md`.

## One camera, three views: the map, on the way, close

Words: camera flies fly flight travel views view map overview zoom close near insert middle step stop scene scenes without cut transition journey approach

A map from above, a stop on the way, and one thing seen close: **one world, one `renderer-3d`, one camera.** Nothing is cut or faded, so take this when the views show the same place. Views of different places are blocks with a `fade`: "Several scenes in one project".

How it goes: each state writes ONE number into the channel `view`: 0, 0.5, 1. A `glide` goes there softly, and six `keys` make the numbers of the camera from it. From 1 back to 0 it flies past the stop without a halt. `Zoom` of the `keys` of the height is on: a way from far to near then looks even.

**Put a new view between two others:** `Places` need not be whole numbers, so nothing is counted anew.
1. In all six `keys` one more place and one more value, such as `Places` "0, 0.25, 0.5, 1". The old numbers stay, so the old views stay as they are.
2. `addState` with `"sets": [{"channel": "view", "to": 0.25}]`.
3. `changeArrow`: the arrow `go1` from the map now goes `"to"` the new state. `addArrow` from the new state to the next one, with a word of its own (two arrows in a row with the same word: two people who press at once jump over a view), and to the map with `back` and with `nobody`.
4. The button for it: `"while": ["views/new"]` in `makePuck`, or `Show` of a button with `{"states": ["views/new"]}`. A whole page: `makePuck` with `"states"`.

- **What only one view needs** (names on the map, small parts near by) goes away with the same number: here a `keys` drives the `Opacity` of the marks. A switch at the change of the state would be seen, for the flight only begins then.
- **Heavy things of the close view:** `Enabled` with `{"states": ["views/way", "views/near"]}`, one view earlier than they are seen.
- **Seconds** of the `glide` are for each way, short or long: 3 to 5. Longer makes people wait.
- The camera moves a little also at rest: add a slow `lfo` to one number, behind its `keys`.

```json
[
  {"do":"setChannel","id":"view","channel":{"name":"camera/view","kind":"number","start":0,"min":0,"max":1,"of":"table","write":"logic"}},
  {"do":"addNode","id":"table","use":"table"},
  {"do":"addNode","id":"fly","use":"glide","name":"0 map, 0.5 on the way, 1 close","in":{"Target":{"channel":"view"},"Seconds":4}},
  {"do":"addNode","id":"camx","use":"keys","name":"Camera X","in":{"Places":"0, 0.5, 1","Values":"0, -900, 380"}},
  {"do":"addNode","id":"camy","use":"keys","name":"Camera Y","in":{"Places":"0, 0.5, 1","Values":"2900, 420, 150","Zoom":true}},
  {"do":"addNode","id":"camz","use":"keys","name":"Camera Z","in":{"Places":"0, 0.5, 1","Values":"400, 1900, 1380"}},
  {"do":"addNode","id":"toy","use":"keys","name":"Target Y","in":{"Places":"0, 0.5, 1","Values":"0, 60, 160"}},
  {"do":"addNode","id":"tox","use":"keys","name":"Target X","in":{"Places":"0, 0.5, 1","Values":"0, 0, 590"}},
  {"do":"addNode","id":"toz","use":"keys","name":"Target Z","in":{"Places":"0, 0.5, 1","Values":"0, 200, 750"}},
  {"do":"addNode","id":"eye","use":"camera"},
  {"do":"addNode","id":"grass","use":"pbr-material","in":{"Colour":"#5d7a48","Roughness":1}},
  {"do":"addNode","id":"ground","use":"plane","in":{"Width":40000,"Height":40000}},
  {"do":"addNode","id":"places","use":"grid-spread","in":{"Columns":5,"Rows":4,"Width":3000,"Height":2000}},
  {"do":"addNode","id":"stand","use":"transform-3d","in":{"Translate Y":110}},
  {"do":"addNode","id":"wall","use":"pbr-material","in":{"Colour":["#efe3cf","#e2cfae","#d9d4c8"],"Roughness":0.9}},
  {"do":"addNode","id":"tower","use":"cylinder","in":{"Radius":60,"Top":48,"Height":220}},
  {"do":"addNode","id":"tip","use":"transform-3d","in":{"Translate Y":265}},
  {"do":"addNode","id":"red","use":"pbr-material","in":{"Colour":"#b4553c","Roughness":0.8}},
  {"do":"addNode","id":"roof","use":"cylinder","in":{"Radius":75,"Top":0,"Height":90}},
  {"do":"addNode","id":"markon","use":"keys","name":"Marks: only on the map","in":{"Places":"0, 0.2, 1","Values":"1, 0, 0","Between":"Straight"}},
  {"do":"addNode","id":"gold","use":"pbr-material","in":{"Colour":"#ffd166","Glow":"#ffb020"}},
  {"do":"addNode","id":"low","use":"transform-3d","in":{"Translate Y":6}},
  {"do":"addNode","id":"mark","use":"cylinder","name":"Marks","in":{"Radius":130,"Top":130,"Height":4}},
  {"do":"addNode","id":"dark","use":"pbr-material","in":{"Colour":"#4a3426","Roughness":0.8}},
  {"do":"addNode","id":"doorat","use":"transform-3d","in":{"Translate X":600,"Translate Y":45,"Translate Z":782}},
  {"do":"addNode","id":"door","use":"box","name":"Door, for the close view","in":{"Size X":40,"Size Y":90,"Size Z":60,"Enabled":{"states":["views/way","views/near"]}}},
  {"do":"addNode","id":"sun","use":"directional-light","in":{"X":-1500,"Y":2200,"Z":1200,"Intensity":2.4,"Colour":"#fff0d6","Shadow Area":4000}},
  {"do":"addNode","id":"sky","use":"ambient-light","in":{"Sky":"#dcebff","Ground":"#6b7550","Intensity":0.9}},
  {"do":"addNode","id":"world","use":"renderer-3d","in":{"Background":"#cfe0ea"}},
  {"do":"addNode","id":"views","use":"automata","name":"Views","machine":{"first":"map","states":{"map":{"name":"Map","sets":[{"channel":"view","to":0}]},"way":{"name":"On the way","sets":[{"channel":"view","to":0.5}]},"near":{"name":"Close","sets":[{"channel":"view","to":1}]}},"arrows":[{"id":"go1","from":"map","to":"way","when":{"word":"go"}},{"id":"go2","from":"way","to":"near","when":{"word":"closer"}},{"id":"back2","from":"near","to":"map","when":{"word":"back"}},{"id":"back1","from":"way","to":"map","when":{"word":"back"}},{"id":"rest1","from":"way","to":"map","when":{"word":"nobody"}},{"id":"rest2","from":"near","to":"map","when":{"word":"nobody"}}]}},
  {"do":"makePuck","id":"travel","name":"Travel","things":[{"use":"button","name":"Go there","while":["views/map"]},{"use":"button","name":"Closer","while":["views/way"]},{"use":"button","name":"Back","while":["views/way","views/near"]}]},
  {"do":"addNode","id":"idle","use":"idle","in":{"Seconds":60}},
  {"do":"connect","from":"fly.Value","to":"camx.Position"},
  {"do":"connect","from":"fly.Value","to":"camy.Position"},
  {"do":"connect","from":"fly.Value","to":"camz.Position"},
  {"do":"connect","from":"fly.Value","to":"tox.Position"},
  {"do":"connect","from":"fly.Value","to":"toy.Position"},
  {"do":"connect","from":"fly.Value","to":"toz.Position"},
  {"do":"connect","from":"fly.Value","to":"markon.Position"},
  {"do":"connect","from":"camx.Value","to":"eye.X"},
  {"do":"connect","from":"camy.Value","to":"eye.Y"},
  {"do":"connect","from":"camz.Value","to":"eye.Z"},
  {"do":"connect","from":"tox.Value","to":"eye.Target X"},
  {"do":"connect","from":"toy.Value","to":"eye.Target Y"},
  {"do":"connect","from":"toz.Value","to":"eye.Target Z"},
  {"do":"connect","from":"grass.Material","to":"ground.Material"},
  {"do":"connect","from":"places.X","to":"stand.Translate X"},
  {"do":"connect","from":"places.Y","to":"stand.Translate Z"},
  {"do":"connect","from":"places.X","to":"tip.Translate X"},
  {"do":"connect","from":"places.Y","to":"tip.Translate Z"},
  {"do":"connect","from":"places.X","to":"low.Translate X"},
  {"do":"connect","from":"places.Y","to":"low.Translate Z"},
  {"do":"connect","from":"stand.Transform","to":"tower.Transform"},
  {"do":"connect","from":"wall.Material","to":"tower.Material"},
  {"do":"connect","from":"tip.Transform","to":"roof.Transform"},
  {"do":"connect","from":"red.Material","to":"roof.Material"},
  {"do":"connect","from":"markon.Value","to":"gold.Opacity"},
  {"do":"connect","from":"gold.Material","to":"mark.Material"},
  {"do":"connect","from":"low.Transform","to":"mark.Transform"},
  {"do":"connect","from":"dark.Material","to":"door.Material"},
  {"do":"connect","from":"doorat.Transform","to":"door.Transform"},
  {"do":"connect","from":"ground.Entity","to":"world.Scene"},
  {"do":"connect","from":"tower.Entity","to":"world.Scene"},
  {"do":"connect","from":"roof.Entity","to":"world.Scene"},
  {"do":"connect","from":"mark.Entity","to":"world.Scene"},
  {"do":"connect","from":"door.Entity","to":"world.Scene"},
  {"do":"connect","from":"sun.Entity","to":"world.Scene"},
  {"do":"connect","from":"sky.Entity","to":"world.Scene"},
  {"do":"connect","from":"eye.Camera","to":"world.Camera"},
  {"do":"connect","from":"world.Picture","to":"table.Background"},
  {"do":"connect","from":"travel.Go there","to":"views.go"},
  {"do":"connect","from":"travel.Closer","to":"views.closer"},
  {"do":"connect","from":"travel.Back","to":"views.back"},
  {"do":"connect","from":"idle.Goes Idle","to":"views.nobody"}
]
```
