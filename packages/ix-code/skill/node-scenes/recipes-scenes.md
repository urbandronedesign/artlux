# Recipe: several scenes in one project

Whole and right. It needs the app (MCP): `{"do": "addRecipe", "name": …}` adds all of it; then change its values. In a chat without the app, say how it is built and let the person do it on the canvas.

## Several scenes in one project

Words: several scenes scene chapters stations rooms next change switch between fade transition third second project one merge join bring import start again nobody

A house, a room in it, a drawer in the room. **One block for each scene, one Automata that says which one plays.** Only the scene that plays runs and is drawn; during a fade both are. Puck 1 stays on the table and means something else in each scene.

How each scene is made: build it in root and wire it to the Table or the Screen, then `makeScene`. It becomes a block, a state plays it, and its picture goes out of the Automata `scenes`. Then build the next one. All scenes give the same output, `Table` or the name of the screen, so one wire serves them all.

- **Views of ONE place** (a map, then nearer, then close) are no scenes: one camera flies between them without a cut. "One camera, three views" in `recipes-camera.md`.
- **One more scene in the middle:** `makeScene`, then `changeArrow` of the arrow that led over it to the new one, and arrows from it to the next, back, and with `nobody`. The others stay as they are.
- **A scene that is another project:** `{"do":"bringProject","project":"Garden","name":"Garden"}`, when its folder lies beside this one. `makeScene` first, for what stands in root now.
- **Soft change:** `fade` on the arrow, in ms: 600 for a tap, 1500 for a walk into the next place. Without it, a cut. Going deeper looks right when the camera already moves towards the next place before the change, and the next scene begins from far.
- **Pucks:** `during` binds a page to a scene (`makePuck`, `setPuck`), `"states": ["scenes/house"]` to states of any Automata. A page without them is there in all scenes that have none for this puck.
- **One button only in a state:** `"while": "Quiz"` beside the thing in `makePuck`, or its input `"Show": {"states": ["logic/quiz"]}`; `Enabled` instead of `Show` leaves it there, pale, and it does nothing. No channel, no wire.
- **Words that stay true in all scenes** (language, hour) are channels of the table. What only one scene knows stays in its block, and begins anew with it.
- **Back to the beginning:** `idle` gives the word `nobody`, with an arrow from every scene but the first.
- **Ready before it is needed:** a scene that does not play is not loaded, so a heavy one appears late. Put the large models of the next scenes into one `renderer-3d` in root, each with `Enabled` off, and lay its picture over the table with a `draw-picture` that has `Enabled` off too. They are loaded while the first scene plays, and stay. All scenes together must then fit into the memory: below 1 GB.
- **Not one project but a show:** when the scenes share nothing, have other people as authors, or change by the hour, keep several projects and let the show go from one to the next (the node `show` wakes the next one). One project is right when a puck goes on through the scenes, when the change must be soft, or when values go along.

```json
[
  {"do":"addNode","id":"table","use":"table"},
  {"do":"addNode","id":"grass","use":"pbr-material","in":{"Colour":"#5d7a5a","Roughness":0.95}},
  {"do":"addNode","id":"red","use":"pbr-material","in":{"Colour":"#b4553c","Roughness":0.8}},
  {"do":"addNode","id":"lit","use":"pbr-material","in":{"Colour":"#ffd58a","Glow":"#ffb648"}},
  {"do":"addNode","id":"meadow","use":"plane","in":{"Width":40000,"Height":40000}},
  {"do":"addNode","id":"wallsat","use":"transform-3d","in":{"Translate Y":150}},
  {"do":"addNode","id":"walls","use":"box","in":{"Size X":400,"Size Y":300,"Size Z":300}},
  {"do":"addNode","id":"roofat","use":"transform-3d","in":{"Translate Y":300}},
  {"do":"addNode","id":"roof","use":"path-3d","in":{"SVG Path":"M-240 0 L0 -180 L240 0 Z","Depth":340}},
  {"do":"addNode","id":"doorat","use":"transform-3d","in":{"Translate Y":80,"Translate Z":152}},
  {"do":"addNode","id":"door","use":"box","in":{"Size X":80,"Size Y":160,"Size Z":8}},
  {"do":"connect","from":"grass.Material","to":"meadow.Material"},
  {"do":"connect","from":"red.Material","to":"roof.Material"},
  {"do":"connect","from":"lit.Material","to":"door.Material"},
  {"do":"connect","from":"wallsat.Transform","to":"walls.Transform"},
  {"do":"connect","from":"roofat.Transform","to":"roof.Transform"},
  {"do":"connect","from":"doorat.Transform","to":"door.Transform"},
  {"do":"addNode","id":"htime","use":"stopwatch"},
  {"do":"addNode","id":"hnear","use":"map-range","in":{"In Max":4,"Out Min":2400,"Out Max":1100}},
  {"do":"addNode","id":"heye","use":"orbit-camera","in":{"Yaw":0.06,"Pitch":0.05,"Target Y":170}},
  {"do":"addNode","id":"hview","use":"renderer-3d","in":{"Background":"#22344a"}},
  {"do":"connect","from":"htime.Time","to":"hnear.Input"},
  {"do":"connect","from":"hnear.Output","to":"heye.Distance"},
  {"do":"connect","from":"heye.Camera","to":"hview.Camera"},
  {"do":"connect","from":"meadow.Entity","to":"hview.Scene"},
  {"do":"connect","from":"walls.Entity","to":"hview.Scene"},
  {"do":"connect","from":"roof.Entity","to":"hview.Scene"},
  {"do":"connect","from":"door.Entity","to":"hview.Scene"},
  {"do":"connect","from":"hview.Picture","to":"table.Background"},
  {"do":"makeScene","id":"house","name":"House"},
  {"do":"addNode","id":"boards","use":"pbr-material","in":{"Colour":"#a9835c","Roughness":0.8}},
  {"do":"addNode","id":"wood","use":"pbr-material","in":{"Colour":"#7a5236","Roughness":0.6}},
  {"do":"addNode","id":"floor","use":"plane","in":{"Width":40000,"Height":40000}},
  {"do":"addNode","id":"deskat","use":"transform-3d","in":{"Translate Y":[330,160,160],"Translate X":[0,-270,270]}},
  {"do":"addNode","id":"desk","use":"box","in":{"Size X":[640,30,30],"Size Y":[40,320,320],"Size Z":300}},
  {"do":"addNode","id":"drawerat","use":"transform-3d","in":{"Translate Y":260,"Translate Z":30}},
  {"do":"addNode","id":"drawer","use":"box","in":{"Size X":300,"Size Y":90,"Size Z":280}},
  {"do":"connect","from":"boards.Material","to":"floor.Material"},
  {"do":"connect","from":"wood.Material","to":"desk.Material"},
  {"do":"connect","from":"boards.Material","to":"drawer.Material"},
  {"do":"connect","from":"deskat.Transform","to":"desk.Transform"},
  {"do":"connect","from":"drawerat.Transform","to":"drawer.Transform"},
  {"do":"addNode","id":"rtime","use":"stopwatch"},
  {"do":"addNode","id":"rnear","use":"map-range","in":{"In Max":4,"Out Min":1900,"Out Max":900}},
  {"do":"addNode","id":"reye","use":"orbit-camera","in":{"Yaw":-0.06,"Pitch":0.08,"Target Y":240}},
  {"do":"addNode","id":"rview","use":"renderer-3d","in":{"Background":"#3a2d26"}},
  {"do":"connect","from":"rtime.Time","to":"rnear.Input"},
  {"do":"connect","from":"rnear.Output","to":"reye.Distance"},
  {"do":"connect","from":"reye.Camera","to":"rview.Camera"},
  {"do":"connect","from":"floor.Entity","to":"rview.Scene"},
  {"do":"connect","from":"desk.Entity","to":"rview.Scene"},
  {"do":"connect","from":"drawer.Entity","to":"rview.Scene"},
  {"do":"connect","from":"rview.Picture","to":"table.Background"},
  {"do":"makeScene","id":"room","name":"Room"},
  {"do":"addNode","id":"bottom","use":"pbr-material","in":{"Colour":"#8c6a48","Roughness":0.9}},
  {"do":"addNode","id":"colours","use":"pbr-material","in":{"Colour":["#e8b04a","#4a90c8","#c85a5a","#6aa56a"],"Roughness":0.35}},
  {"do":"addNode","id":"base","use":"plane","in":{"Width":40000,"Height":40000}},
  {"do":"addNode","id":"places","use":"grid-spread","in":{"Columns":4,"Rows":3,"Width":600,"Height":360}},
  {"do":"addNode","id":"buttonat","use":"transform-3d","in":{"Translate Y":12}},
  {"do":"addNode","id":"button","use":"cylinder","in":{"Radius":[60,44,72,52,38],"Top":[56,40,68,48,34],"Height":24}},
  {"do":"connect","from":"bottom.Material","to":"base.Material"},
  {"do":"connect","from":"colours.Material","to":"button.Material"},
  {"do":"connect","from":"places.X","to":"buttonat.Translate X"},
  {"do":"connect","from":"places.Y","to":"buttonat.Translate Z"},
  {"do":"connect","from":"buttonat.Transform","to":"button.Transform"},
  {"do":"addNode","id":"dtime","use":"stopwatch"},
  {"do":"addNode","id":"dnear","use":"map-range","in":{"In Max":4,"Out Min":1500,"Out Max":950}},
  {"do":"addNode","id":"deye","use":"orbit-camera","in":{"Yaw":0.03,"Pitch":0.17,"Target Y":0}},
  {"do":"addNode","id":"dview","use":"renderer-3d","in":{"Background":"#2a2018"}},
  {"do":"connect","from":"dtime.Time","to":"dnear.Input"},
  {"do":"connect","from":"dnear.Output","to":"deye.Distance"},
  {"do":"connect","from":"deye.Camera","to":"dview.Camera"},
  {"do":"connect","from":"base.Entity","to":"dview.Scene"},
  {"do":"connect","from":"button.Entity","to":"dview.Scene"},
  {"do":"connect","from":"dview.Picture","to":"table.Background"},
  {"do":"makeScene","id":"drawer","name":"Drawer"},
  {"do":"makePuck","id":"outside","during":"house","name":"Outside","things":[{"use":"button","name":"Go in"}]},
  {"do":"makePuck","id":"inside","during":"room","name":"Inside","things":[{"use":"button","name":"Open the drawer"},{"use":"button","name":"Go out"}]},
  {"do":"makePuck","id":"deep","during":"drawer","name":"Deep","things":[{"use":"button","name":"Close it"}]},
  {"do":"addArrow","machine":{"graph":"root","node":"scenes"},"arrow":{"id":"in","from":"house","to":"room","when":{"word":"in"},"fade":1200}},
  {"do":"addArrow","machine":{"graph":"root","node":"scenes"},"arrow":{"id":"open","from":"room","to":"drawer","when":{"word":"open"},"fade":800}},
  {"do":"addArrow","machine":{"graph":"root","node":"scenes"},"arrow":{"id":"close","from":"drawer","to":"room","when":{"word":"close"},"fade":800}},
  {"do":"addArrow","machine":{"graph":"root","node":"scenes"},"arrow":{"id":"out","from":"room","to":"house","when":{"word":"out"},"fade":1200}},
  {"do":"addArrow","machine":{"graph":"root","node":"scenes"},"arrow":{"id":"rest1","from":"room","to":"house","when":{"word":"nobody"},"fade":2000}},
  {"do":"addArrow","machine":{"graph":"root","node":"scenes"},"arrow":{"id":"rest2","from":"drawer","to":"house","when":{"word":"nobody"},"fade":2000}},
  {"do":"addNode","id":"idle","use":"idle","in":{"Seconds":60}},
  {"do":"connect","from":"outside.Go in","to":"scenes.in"},
  {"do":"connect","from":"inside.Open the drawer","to":"scenes.open"},
  {"do":"connect","from":"inside.Go out","to":"scenes.out"},
  {"do":"connect","from":"deep.Close it","to":"scenes.close"},
  {"do":"connect","from":"idle.Goes Idle","to":"scenes.nobody"}
]
```
