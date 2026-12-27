# Recipes: a tree that grows, a forest

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

## A tree that grows when the puck is turned

Words: tree plant grow grows growing season age years time turn puck branch leaves one value life ring

One number, the years, moves everything: each part has its own `map-range` with the years between which it grows. First the wood, then the branches (`Part` of a `curve-3d` draws it from its foot), then the leaves (`Count` of `scatter`); and all of it stands in a `group-3d` that gets larger from its foot. In this way a town, a flower or a crystal grows too. The TimeRing is turned with the puck and writes the channel `years`. Without the app connected, leave out the first part and wire `Turns` of a `puck` through a `map-range` into `soft`.

First, with the app connected, what stands around the puck:

```json
[
  {"do":"makePuck","id":"years","puck":1,"name":"Years","things":[{"use":"time-ring","name":"Years","channel":"years","min":0,"max":40,"start":12,"in":{"Marks":"0 Seed\n10 Young tree\n40 Old tree"}}]}
]
```

Then the scene:

```json
{ "scene": "A tree that grows when the puck is turned",
  "nodes": {
    "table": { "use": "table" },
    "soft": { "use": "damper", "in": {"Input": {"channel": "years"}, "Time": 0.4} },
    "wood": { "use": "map-range", "name": "Wood grows first", "in": {"In Max": 5, "Out Min": 0.3} },
    "twigs": { "use": "map-range", "name": "Then branches", "in": {"In Min": 4, "In Max": 9} },
    "many": { "use": "map-range", "name": "Then leaves", "in": {"In Min": 6, "In Max": 40, "Out Min": 0, "Out Max": 2600} },
    "thick": { "use": "map-range", "in": {"In Max": 40, "Out Min": 16, "Out Max": 46} },
    "thin": { "use": "map-range", "in": {"In Max": 40, "Out Min": 9, "Out Max": 20} },
    "bark": { "use": "pbr-material", "in": {"Colour": "#6b4a32", "Roughness": 0.95} },
    "size": { "use": "map-range", "name": "The whole tree gets larger", "in": {"In Max": 30, "Out Min": 0.3} },
    "foot": { "use": "transform-3d", "name": "Stands on its foot", "in": {"Translate Y": -380} },
    "low": { "use": "transform-3d", "in": {"Translate Y": -380} },
    "tree": { "use": "group-3d" },
    "trunk": { "use": "curve-3d", "in": {"X": [0,14,-10,6,0], "Y": [0,130,260,390,520], "Z": [0,6,-6,4,0]} },
    "round": { "use": "transform-3d", "name": "Round the trunk", "in": {"Translate Y": [210,260,310,360,410,460,490], "Rotate Y": [20,165,280,60,200,320,110], "Scale X": [1.25,1.2,1.1,1,0.85,0.7,0.5], "Scale Y": [1.1,1.1,1.1,1,1,0.9,0.8], "Scale Z": [1.25,1.2,1.1,1,0.85,0.7,0.5]} },
    "branch": { "use": "curve-3d", "in": {"X": [0,60,140,190], "Y": [0,60,100,160], "Z": [0,10,0,8]} },
    "crownplace": { "use": "transform-3d", "in": {"Translate X": [0,-190,190,-110,120,0], "Translate Y": [610,440,450,550,560,440], "Translate Z": [0,20,0,-90,-80,130], "Scale Y": 0.75} },
    "crown": { "use": "sphere", "name": "Where leaves can be", "in": {"Radius": [170,150,150,150,150,150]} },
    "places": { "use": "scatter", "in": {"Size": [1,0.7,1.2,0.9], "Colour": ["#5f9a3a", "#79b24a", "#4c8433", "#8fbf52"]} },
    "clock": { "use": "stopwatch" },
    "wind": { "use": "move-points", "in": {"Amount": 14, "Scale": 300} },
    "leafskin": { "use": "pbr-material", "in": {"Colour": "#ffffff", "Roughness": 0.7} },
    "leaf": { "use": "path-3d", "in": {"SVG Path": "M0 0 C18 -14 18 -40 0 -58 C-18 -40 -18 -14 0 0 Z", "Size": 40, "Depth": 2} },
    "leaves": { "use": "copy-to-points", "in": {"Random Turn": 1, "Random Size": 0.4} },
    "grass": { "use": "pbr-material", "in": {"Colour": "#7f9b57", "Roughness": 1} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "sun": { "use": "directional-light", "in": {"X": -600, "Y": 900, "Z": 700, "Intensity": 2.6, "Colour": "#fff0d6"} },
    "sky": { "use": "ambient-light", "in": {"Sky": "#dfefff", "Ground": "#6f7a55", "Intensity": 0.9} },
    "haze": { "use": "fog", "in": {"Colour": "#dcebee", "Near": 1500, "Far": 5000} },
    "eye": { "use": "camera", "in": {"Y": -120, "Z": 1250, "Target Y": -20} },
    "view": { "use": "renderer-3d", "in": {"Background": "#dcebee"} }
  },
  "wires": [
    "soft.Output -> wood.Input", "soft.Output -> twigs.Input", "soft.Output -> many.Input", "soft.Output -> thick.Input", "soft.Output -> thin.Input",
    "soft.Output -> size.Input", "size.Output -> foot.Scale X", "size.Output -> foot.Scale Y", "size.Output -> foot.Scale Z", "foot.Transform -> tree.Transform",
    "low.Transform -> ground.Transform", "wood.Output -> trunk.Part", "thick.Output -> trunk.Thickness", "bark.Material -> trunk.Material",
    "round.Transform -> branch.Transform", "twigs.Output -> branch.Part", "thin.Output -> branch.Thickness", "bark.Material -> branch.Material",
    "crownplace.Transform -> crown.Transform", "crown.Entity -> places.Entities", "many.Output -> places.Count", "places.Points -> wind.Points",
    "clock.Time -> wind.Time", "wind.Points -> leaves.Points", "leafskin.Material -> leaf.Material", "leaf.Entity -> leaves.Entities",
    "grass.Material -> ground.Material", "ground.Entity -> view.Scene", "trunk.Entity -> tree.Entities", "branch.Entity -> tree.Entities",
    "leaves.Entity -> tree.Entities", "tree.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "haze.Entity -> view.Scene",
    "eye.Camera -> view.Camera", "view.Picture -> table.Background"
  ] }
```

## A forest of many copies, and a camera with two places

Words: forest trees background behind many copies thousand instances grass city crowd camera places near far zoom move fly closer whole first overview cheap

One tree is a `group-3d` of a stem and three cones; `scatter` gives 900 places and `copy-to-points` sets it there: one drawing for each piece of the tree, never 900 nodes. Each tree its own shade: the list on `Colour` of `scatter`. The camera has two places, far (0) and near (1). One number goes from 0 to 1 (`glide`), and `keys` make X, Y, Z and the target from it: `Values` "far, near". A third place: `Places` "0, 1, 2". Here a puck on the table brings it near; a channel or a state can do it as well. Two cameras would only jump. As a quiet picture behind something else, leave the puck and `glide` out and give `keys` 0 or 1.

```json
{ "scene": "A forest of many copies, and a camera with two places",
  "nodes": {
    "table": { "use": "table" },
    "puck": { "use": "puck", "in": {"Which": "1"} },
    "way": { "use": "glide", "name": "0 far, 1 near", "in": {"Seconds": 4, "Seconds Back": 3} },
    "x": { "use": "keys", "name": "Camera X", "in": {"Places": "0, 1", "Values": "-300, 330"} },
    "y": { "use": "keys", "name": "Camera Y", "in": {"Places": "0, 1", "Values": "1100, 95"} },
    "z": { "use": "keys", "name": "Camera Z", "in": {"Places": "0, 1", "Values": "2600, 560"} },
    "ty": { "use": "keys", "name": "Target Y", "in": {"Places": "0, 1", "Values": "0, 90"} },
    "eye": { "use": "camera" },
    "moss": { "use": "pbr-material", "in": {"Colour": "#6f8a4a", "Roughness": 1} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "ring": { "use": "torus", "name": "Where trees may stand", "in": {"Radius": 1500, "Thickness": 1900} },
    "lies": { "use": "transform-3d", "in": {"Rotate X": 90, "Scale Z": 0.001} },
    "places": { "use": "scatter", "in": {"Count": 900, "Distance": 70, "Slope": 60, "Size": [1,0.7,1.3,0.9,1.1], "Colour": ["#ffffff", "#d9e8c8", "#c9d9a8", "#f2f7e6"]} },
    "clock": { "use": "stopwatch" },
    "wind": { "use": "move-points", "in": {"Amount": 3, "Scale": 900} },
    "needles": { "use": "pbr-material", "in": {"Colour": "#3f6b45", "Roughness": 0.95} },
    "bark": { "use": "pbr-material", "in": {"Colour": "#5b4030", "Roughness": 1} },
    "stemplace": { "use": "transform-3d", "in": {"Translate Y": 30} },
    "stem": { "use": "cylinder", "in": {"Radius": 9, "Top": 7, "Height": 60, "Detail": 6} },
    "coneplace": { "use": "transform-3d", "in": {"Translate Y": [105,165,215]} },
    "cone": { "use": "cylinder", "in": {"Radius": [66,52,36], "Top": 0, "Height": [120,105,90], "Detail": 8} },
    "tree": { "use": "group-3d" },
    "forest": { "use": "copy-to-points", "in": {"Upright": true, "Random Turn": 1, "Random Size": 0.3} },
    "plaster": { "use": "pbr-material", "in": {"Colour": "#e8dcc6", "Roughness": 0.9} },
    "tiles": { "use": "pbr-material", "in": {"Colour": "#a34a33", "Roughness": 0.85} },
    "hutplace": { "use": "transform-3d", "in": {"Translate Y": 55} },
    "hut": { "use": "box", "in": {"Size X": 190, "Size Y": 110, "Size Z": 140} },
    "roofplace": { "use": "transform-3d", "in": {"Translate Y": 108} },
    "roof": { "use": "path-3d", "in": {"SVG Path": "M-120 0 L0 -80 L120 0 Z", "Depth": 180} },
    "sun": { "use": "directional-light", "in": {"X": -900, "Y": 900, "Z": 500, "Intensity": 2.6, "Colour": "#fff0d6", "Shadow Area": 2600} },
    "sky": { "use": "ambient-light", "in": {"Sky": "#dcebff", "Ground": "#6b7550", "Intensity": 0.8} },
    "haze": { "use": "fog", "in": {"Colour": "#d5e5ea", "Near": 1800, "Far": 6000} },
    "view": { "use": "renderer-3d", "in": {"Background": "#d5e5ea"} }
  },
  "wires": [
    "puck.Here -> way.Target", "way.Value -> x.Position", "way.Value -> y.Position", "way.Value -> z.Position", "way.Value -> ty.Position", "x.Value -> eye.X",
    "y.Value -> eye.Y", "z.Value -> eye.Z", "ty.Value -> eye.Target Y", "moss.Material -> ground.Material", "lies.Transform -> ring.Transform",
    "ring.Entity -> places.Entities", "places.Points -> wind.Points", "clock.Time -> wind.Time", "wind.Points -> forest.Points", "stemplace.Transform -> stem.Transform",
    "bark.Material -> stem.Material", "coneplace.Transform -> cone.Transform", "needles.Material -> cone.Material", "stem.Entity -> tree.Entities",
    "cone.Entity -> tree.Entities", "tree.Entity -> forest.Entities", "hutplace.Transform -> hut.Transform", "plaster.Material -> hut.Material",
    "roofplace.Transform -> roof.Transform", "tiles.Material -> roof.Material", "ground.Entity -> view.Scene", "forest.Entity -> view.Scene", "hut.Entity -> view.Scene",
    "roof.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "haze.Entity -> view.Scene", "eye.Camera -> view.Camera",
    "view.Picture -> table.Background"
  ] }
```
