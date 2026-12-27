# Recipes: a meadow, a crowd of one thing made of parts

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

## A meadow with many flowers, each of several parts

Words: meadow flowers flower grass field plants plant forest crowd many copies parts group stem leaves head petals colours wind garden people one thing made of parts

One flower is a `group-3d`: stem, grass, petals and a middle, all built around 0, 0, 0, where it stands on the ground. **Only the groups go into the one `copy-to-points`.** Never copy stems and heads on their own: then heads float beside their stems. Stem, grass and middle are there once and go into all three groups; only the petals differ. With several groups in *Entities* each point gets one by chance: so each copy has the colour of its head, and the stems stay green. The list on `Colour` of `scatter` colours the whole copy, so it only holds light shades. `move-points` is the wind. A `plane` lies flat already: do not turn it. More flowers: `Count`. Another colour: one more material, petals and group. A crowd of people, lamps or trees is made the same way: change the parts.

```json
{ "scene": "A meadow with many flowers, each of several parts",
  "nodes": {
    "table": { "use": "table" },
    "earth": { "use": "pbr-material", "in": {"Colour": "#5f8a3c", "Roughness": 1} },
    "ground": { "use": "plane", "in": {"Width": 12000, "Height": 12000} },
    "area": { "use": "plane", "name": "Field of flowers", "in": {"Width": 3600, "Height": 2600} },
    "places": { "use": "scatter", "in": {"Count": 2000, "Distance": 30, "Size": [1, 0.75, 1.2, 0.9], "Colour": ["#ffffff", "#e6ecd8", "#fff3dc"]} },
    "clock": { "use": "stopwatch" },
    "wind": { "use": "move-points", "in": {"Amount": 8, "Scale": 700} },
    "green": { "use": "pbr-material", "name": "Green of the stems", "in": {"Colour": "#4f8f35", "Roughness": 0.9} },
    "yellow": { "use": "pbr-material", "name": "Yellow middle", "in": {"Colour": "#f2b21c", "Roughness": 0.8} },
    "red": { "use": "pbr-material", "name": "Red", "in": {"Colour": "#e2382f", "Roughness": 0.7} },
    "blue": { "use": "pbr-material", "name": "Blue", "in": {"Colour": "#4a63d8", "Roughness": 0.7} },
    "white": { "use": "pbr-material", "name": "White", "in": {"Colour": "#fbf6ec", "Roughness": 0.7} },
    "stemplace": { "use": "transform-3d", "in": {"Translate Y": 40} },
    "stem": { "use": "cylinder", "name": "Stem", "in": {"Radius": 2, "Top": 1.5, "Height": 80, "Detail": 5} },
    "bladeplace": { "use": "transform-3d", "name": "Four blades of grass", "in": {"Translate X": [9, -8, 3, -4], "Translate Y": 22, "Translate Z": [2, 5, -9, 9], "Rotate X": [5, 10, -18, 20], "Rotate Z": [-18, 20, -6, 8]} },
    "blade": { "use": "cylinder", "name": "Grass", "in": {"Radius": 3, "Top": 0, "Height": [48, 42, 54, 38], "Detail": 4} },
    "middleplace": { "use": "transform-3d", "in": {"Translate Y": 82, "Scale Y": 0.6} },
    "middle": { "use": "sphere", "name": "Middle", "in": {"Radius": 7, "Detail": 6} },
    "petalplace": { "use": "transform-3d", "name": "Six petals around", "in": {"Translate X": [13, 6.5, -6.5, -13, -6.5, 6.5], "Translate Y": 82, "Translate Z": [0, -11.3, -11.3, 0, 11.3, 11.3], "Rotate Y": [0, 60, 120, 180, 240, 300], "Scale Y": 0.25, "Scale Z": 0.6} },
    "petals1": { "use": "sphere", "name": "Red petals", "in": {"Radius": 11, "Detail": 6} },
    "petals2": { "use": "sphere", "name": "Blue petals", "in": {"Radius": 11, "Detail": 6} },
    "petals3": { "use": "sphere", "name": "White petals", "in": {"Radius": 11, "Detail": 6} },
    "flower1": { "use": "group-3d", "name": "Red flower" },
    "flower2": { "use": "group-3d", "name": "Blue flower" },
    "flower3": { "use": "group-3d", "name": "White flower" },
    "meadow": { "use": "copy-to-points", "name": "Meadow", "in": {"Upright": true, "Random Turn": 1, "Random Size": 0.3} },
    "sun": { "use": "directional-light", "in": {"X": -700, "Y": 900, "Z": 500, "Intensity": 2.6, "Colour": "#fff0d6", "Shadow Area": 2200} },
    "sky": { "use": "ambient-light", "in": {"Sky": "#dcebff", "Ground": "#6b7550", "Intensity": 0.9} },
    "haze": { "use": "fog", "in": {"Colour": "#cfe4ee", "Near": 1200, "Far": 5000} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 330, "Z": 1500, "Target Y": 40, "Target Z": 200, "Angle": 40} },
    "view": { "use": "renderer-3d", "in": {"Background": "#cfe4ee"} }
  },
  "wires": [
    "earth.Material -> ground.Material",
    "area.Entity -> places.Entities", "places.Points -> wind.Points", "clock.Time -> wind.Time", "wind.Points -> meadow.Points",
    "stemplace.Transform -> stem.Transform", "green.Material -> stem.Material", "bladeplace.Transform -> blade.Transform", "green.Material -> blade.Material",
    "middleplace.Transform -> middle.Transform", "yellow.Material -> middle.Material",
    "petalplace.Transform -> petals1.Transform", "petalplace.Transform -> petals2.Transform", "petalplace.Transform -> petals3.Transform",
    "red.Material -> petals1.Material", "blue.Material -> petals2.Material", "white.Material -> petals3.Material",
    "stem.Entity -> flower1.Entities", "blade.Entity -> flower1.Entities", "middle.Entity -> flower1.Entities", "petals1.Entity -> flower1.Entities",
    "stem.Entity -> flower2.Entities", "blade.Entity -> flower2.Entities", "middle.Entity -> flower2.Entities", "petals2.Entity -> flower2.Entities",
    "stem.Entity -> flower3.Entities", "blade.Entity -> flower3.Entities", "middle.Entity -> flower3.Entities", "petals3.Entity -> flower3.Entities",
    "flower1.Entity -> meadow.Entities", "flower2.Entity -> meadow.Entities", "flower3.Entity -> meadow.Entities",
    "ground.Entity -> view.Scene", "meadow.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "haze.Entity -> view.Scene",
    "eye.Camera -> view.Camera", "view.Picture -> table.Background"
  ] }
```

## Rows of one thing made of parts, each in its own colour
Words: rows row shelf shelves rack wall collection many same thing things objects pots jars bottles glasses boxes books cups each own colour colours different parts lid body filled stand standing market shop

**One list of places carries all parts.** `places` gives a list; `stand` makes a Transform of each; every part has a `transform-3d` of its own with `stand` on `Transform In`, and only says how far it is from there. So each part has as many copies as there are places, and a list on `Colour` gives each its own: that is what a `group-3d` or `copy-to-points` cannot do. Another thing, such as jars or lamps: change the shapes, their heights and `Translate Y`; glass is a `glass-material` or `Opacity` 0.35 around a smaller solid inside. More of them: `Columns`, `Rows`, and `Count` of `heights` for the boards. Not in rows: a `random-spread` into `Translate X` and one with another `Seed` into `Translate Z` of `stand`.

```json
{ "scene": "Rows of one thing made of parts, each in its own colour",
  "nodes": {
    "table": { "use": "table" },
    "places": { "use": "grid-spread", "name": "Places in rows", "in": {"Columns": 8, "Rows": 3, "Width": 1500, "Height": 840} },
    "stand": { "use": "transform-3d", "name": "Where each one stands" },
    "potat": { "use": "transform-3d", "in": {"Translate Y": -60} },
    "rimat": { "use": "transform-3d", "in": {"Translate Y": -18} },
    "plantat": { "use": "transform-3d", "in": {"Translate Y": 28, "Scale Y": [1.15, 0.9, 1.3]} },
    "clay": { "use": "pbr-material", "name": "Colours of the pots", "in": {"Colour": ["#d9573f", "#e8a33d", "#4f9d69", "#3f7fc0", "#8a5fb5"], "Roughness": 0.45} },
    "leaf": { "use": "pbr-material", "name": "Greens", "in": {"Colour": ["#5d9c3f", "#7fb04a", "#3f7f45"], "Roughness": 0.9} },
    "pot": { "use": "cylinder", "name": "Pot", "in": {"Radius": 34, "Top": 46, "Height": 80} },
    "rim": { "use": "cylinder", "name": "Rim", "in": {"Radius": 52, "Top": 52, "Height": 16} },
    "plant": { "use": "sphere", "name": "Plant", "in": {"Radius": 44} },
    "heights": { "use": "linear-spread", "name": "Heights of the boards", "in": {"Count": 3, "Width": 840, "Centre": -110} },
    "boardat": { "use": "transform-3d" },
    "wood": { "use": "pbr-material", "in": {"Colour": "#9a6b42", "Roughness": 0.7} },
    "board": { "use": "box", "name": "Boards", "in": {"Size X": 1640, "Size Y": 20, "Size Z": 170} },
    "backat": { "use": "transform-3d", "in": {"Translate Z": -100} },
    "paint": { "use": "pbr-material", "in": {"Colour": "#d8cbb4", "Roughness": 0.95} },
    "back": { "use": "box", "name": "Wall", "in": {"Size X": 4000, "Size Y": 3000, "Size Z": 20} },
    "sun": { "use": "directional-light", "in": {"X": -500, "Y": 700, "Z": 900, "Intensity": 2.4, "Colour": "#fff1dc"} },
    "sky": { "use": "ambient-light", "in": {"Intensity": 0.9} },
    "eye": { "use": "camera", "in": {"Y": 60, "Z": 1230} },
    "view": { "use": "renderer-3d", "in": {"Background": "#d8cbb4"} }
  },
  "wires": [
    "places.X -> stand.Translate X", "places.Y -> stand.Translate Y", "stand.Transform -> potat.Transform In", "stand.Transform -> rimat.Transform In", "stand.Transform -> plantat.Transform In",
    "potat.Transform -> pot.Transform", "rimat.Transform -> rim.Transform", "plantat.Transform -> plant.Transform", "clay.Material -> pot.Material", "clay.Material -> rim.Material", "leaf.Material -> plant.Material",
    "heights.Values -> boardat.Translate Y", "boardat.Transform -> board.Transform", "wood.Material -> board.Material", "backat.Transform -> back.Transform", "paint.Material -> back.Material",
    "back.Entity -> view.Scene", "board.Entity -> view.Scene", "pot.Entity -> view.Scene", "rim.Entity -> view.Scene", "plant.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene",
    "eye.Camera -> view.Camera", "view.Picture -> table.Background"
  ] }
```
