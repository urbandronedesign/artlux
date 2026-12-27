# Recipes: light that changes, light as in a photo

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

## Light as in a photo, with a sky file

Words: realistic photo real light hdr hdri sky panorama skybox reflection shadow film tone product exhibition model glb

Light from all around with one soft shadow. Without a file the `skybox-light` is a plain studio. For real light the person puts a sky (`.hdr`, 2048 x 1024 is enough at first) into the project and chooses it in `File` of `sky`; if it has a sun in it, take away `sun`, or it is not used. `File 2` and `Mix` go over to a second sky, for the evening. `Tone` "Film" keeps bright parts from burning out, `Shade` darkens corners and feet, so that things stand on the ground. `Blur` makes soft what is far from `Focus`; a clear thing (`Opacity` below 1, a glassy animal) counts there as what lies behind it, until `Blur Clear` is on. Then what one sees through it is sharp too: not for a large clear thing before all others. An own model (`model-file`) takes the place of the jar.

```json
{ "scene": "Light as in a photo, with a sky file",
  "nodes": {
    "wall": { "use": "screen" },
    "sky": { "use": "skybox-light", "in": {"Intensity": 1, "Turn": 40, "Background": false} },
    "sun": { "use": "directional-light", "name": "Only until the sky has a sun", "in": {"X": -500, "Y": 700, "Z": 450, "Intensity": 2, "Colour": "#fff0dc", "Shadow Softness": 0.5} },
    "film": { "use": "effects", "in": {"Tone": "Film", "Shade": 0.7, "Shade Size": 40, "Bloom": 0.1, "Exposure": 1.2} },
    "stone": { "use": "pbr-material", "in": {"Colour": "#b9b0a2", "Roughness": 0.85} },
    "clay": { "use": "pbr-material", "in": {"Colour": "#a8512f", "Roughness": 0.6} },
    "brass": { "use": "pbr-material", "in": {"Colour": "#d9a441", "Metalness": 1, "Roughness": 0.25} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "up": { "use": "transform-3d", "in": {"Translate Y": 60} },
    "plinth": { "use": "box", "in": {"Size X": 700, "Size Y": 120, "Size Z": 360, "Round": 8} },
    "jarplace": { "use": "transform-3d", "in": {"Translate X": -150, "Translate Y": 250} },
    "jar": { "use": "cylinder", "in": {"Radius": 70, "Top": 100, "Height": 260} },
    "ballplace": { "use": "transform-3d", "in": {"Translate X": 140, "Translate Y": 210, "Translate Z": 30} },
    "ball": { "use": "sphere", "in": {"Radius": 90} },
    "haze": { "use": "fog", "in": {"Colour": "#d8dde0", "Near": 1500, "Far": 6000} },
    "eye": { "use": "camera", "in": {"X": 120, "Y": 330, "Z": 1250, "Target Y": 200, "Angle": 35} },
    "view": { "use": "renderer-3d", "in": {"Background": "#d8dde0"} }
  },
  "wires": [
    "stone.Material -> ground.Material", "stone.Material -> plinth.Material", "up.Transform -> plinth.Transform", "clay.Material -> jar.Material",
    "jarplace.Transform -> jar.Transform", "brass.Material -> ball.Material", "ballplace.Transform -> ball.Transform", "ground.Entity -> view.Scene",
    "plinth.Entity -> view.Scene", "jar.Entity -> view.Scene", "ball.Entity -> view.Scene", "sky.Entity -> view.Scene", "sun.Entity -> view.Scene",
    "haze.Entity -> view.Scene", "film.Effects -> view.Effects", "eye.Camera -> view.Camera", "view.Picture -> wall.Picture"
  ] }
```

## Light that changes live: morning to night with a dial

Words: light lighting live day night morning evening hour sun sunset lamp dial turn change mood atmosphere sky colour

The puck turns the hours from 5 to 23, and everything follows this one number. `keys` turn the hour into height and strength of the sun, `value-to-colour` into its colour and that of the sky; the sky, the haze and the background are one colour. The lamp goes on when it gets dark. At night it is blue and still bright enough to see the shapes: `Intensity` never below 0.3.

First, with the app connected, what stands around the puck:

```json
[
  {"do":"makePuck","id":"light","name":"Light","things":[{"use":"dial","name":"Hour","channel":"hour","min":5,"max":23,"start":10,"Turned By":"The puck","unit":"h","Decimals":"0"}]}
]
```

Then the scene:

```json
{ "scene": "Light that changes live: morning to night with a dial",
  "nodes": {
    "table": { "use": "table" },
    "hour": { "use": "damper", "in": {"Input": {"channel": "hour"}, "Time": 0.4} },
    "day": { "use": "map-range", "name": "0 to 1", "in": {"In Min": 5, "In Max": 23} },
    "side": { "use": "map-range", "in": {"In Min": 5, "In Max": 23, "Out Min": -1500, "Out Max": 1500} },
    "high": { "use": "keys", "in": {"Places": "5, 13, 20, 23", "Values": "120, 1300, 150, 500"} },
    "strong": { "use": "keys", "in": {"Places": "5, 8, 13, 19, 20.5, 23", "Values": "0.6, 2, 2.8, 1.8, 0.4, 0.35"} },
    "around": { "use": "keys", "in": {"Places": "5, 9, 17, 21, 23", "Values": "0.4, 0.9, 0.9, 0.35, 0.3"} },
    "lamps": { "use": "keys", "in": {"Places": "18.5, 20.5", "Values": "0, 1"} },
    "suncolour": { "use": "value-to-colour", "in": {"Colours": 5, "Colour 1": "#ff9d6b", "Colour 2": "#fff1d6", "Colour 3": "#ffffff", "Colour 4": "#ff9a52", "Colour 5": "#7f9dff"} },
    "skycolour": { "use": "value-to-colour", "in": {"Colours": 5, "Colour 1": "#f3c3a6", "Colour 2": "#b9dcef", "Colour 3": "#a9d3ee", "Colour 4": "#f0a878", "Colour 5": "#0c1430"} },
    "sun": { "use": "directional-light", "in": {"Z": 700} },
    "sky": { "use": "ambient-light" },
    "lamp": { "use": "point-light", "in": {"X": -70, "Y": -120, "Z": 190, "Radius": 700, "Colour": "#ffb85c"} },
    "lampstrong": { "use": "multiply", "in": {"B": 1.1} },
    "haze": { "use": "fog", "in": {"Near": 1500, "Far": 4500} },
    "stone": { "use": "pbr-material", "in": {"Colour": "#e6ddcf", "Roughness": 0.9} },
    "red": { "use": "pbr-material", "in": {"Colour": "#b4523a", "Roughness": 0.8} },
    "meadow": { "use": "pbr-material", "in": {"Colour": "#86a05c", "Roughness": 1} },
    "low": { "use": "transform-3d", "in": {"Translate Y": -250} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "towerplace": { "use": "transform-3d", "in": {"Translate Y": 0, "Translate X": 80} },
    "tower": { "use": "cylinder", "in": {"Radius": 120, "Top": 85, "Height": 500} },
    "capplace": { "use": "transform-3d", "in": {"Translate Y": 310, "Translate X": 80} },
    "cap": { "use": "cylinder", "in": {"Radius": 110, "Top": 0, "Height": 120} },
    "housplace": { "use": "transform-3d", "in": {"Translate Y": -170, "Translate X": -190} },
    "hous": { "use": "box", "name": "House", "in": {"Size X": 330, "Size Y": 160, "Size Z": 220} },
    "eye": { "use": "camera", "in": {"Y": 60, "Z": 1300, "Target Y": 0} },
    "view": { "use": "renderer-3d" }
  },
  "wires": [
    "hour.Output -> day.Input", "hour.Output -> side.Input", "hour.Output -> high.Position", "hour.Output -> strong.Position", "hour.Output -> around.Position",
    "hour.Output -> lamps.Position", "day.Output -> suncolour.Value", "day.Output -> skycolour.Value", "side.Output -> sun.X", "high.Value -> sun.Y",
    "strong.Value -> sun.Intensity", "suncolour.Colour -> sun.Colour", "skycolour.Colour -> sky.Sky", "around.Value -> sky.Intensity", "lamps.Value -> lampstrong.A",
    "lampstrong.Result -> lamp.Intensity", "skycolour.Colour -> view.Background", "skycolour.Colour -> haze.Colour", "low.Transform -> ground.Transform",
    "meadow.Material -> ground.Material", "towerplace.Transform -> tower.Transform", "stone.Material -> tower.Material", "capplace.Transform -> cap.Transform",
    "red.Material -> cap.Material", "housplace.Transform -> hous.Transform", "stone.Material -> hous.Material", "ground.Entity -> view.Scene",
    "tower.Entity -> view.Scene", "cap.Entity -> view.Scene", "hous.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene",
    "lamp.Entity -> view.Scene", "haze.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> table.Background"
  ] }
```

## Many lights at night that sway in the wind
Words: lights light night lamps lamp lanterns lantern glow glowing shine dark evening square street poles pole hang hanging sway swing wind paper warm windows candles festival bulbs

**What glows needs no lamp each:** `Glow` of its material and `Bloom` of `effects` are the light that one sees; a few `point-light` colour the ground. Never one lamp for each: more than six are slow. `corner` turns on top of the pole, and the lantern hangs from it with its own `Transform In`: so it swings, and does not spin around its middle. The `Shift` list lets each one go its own way. `spotx` and `spotz` throw them about; another `Seed` is another square. At night the sky is dark blue, not black.

```json
{ "scene": "Many lights at night that sway in the wind",
  "nodes": {
    "table": { "use": "table" },
    "spotx": { "use": "random-spread", "name": "Left and right", "in": {"Count": 34, "Width": 2000, "Seed": 3} },
    "spotz": { "use": "linear-spread", "name": "Near and far", "in": {"Count": 34, "Width": 1500, "Centre": -250} },
    "foot": { "use": "transform-3d", "name": "Where each pole stands" },
    "poleat": { "use": "transform-3d", "in": {"Translate Y": 130} },
    "shifts": { "use": "random-spread", "in": {"Count": 34, "Width": 1, "Seed": 8} },
    "wind": { "use": "lfo", "name": "Wind", "in": {"Speed": 0.25} },
    "lean": { "use": "map-range", "name": "How far they swing", "in": {"Out Min": -14, "Out Max": 14} },
    "corner": { "use": "transform-3d", "name": "Top of the pole", "in": {"Translate Y": 260} },
    "hang": { "use": "transform-3d", "name": "Hangs below", "in": {"Translate Y": -48, "Scale Y": 1.2} },
    "iron": { "use": "pbr-material", "in": {"Colour": "#4a4038", "Roughness": 0.8} },
    "pole": { "use": "cylinder", "name": "Pole", "in": {"Radius": 5, "Top": 4, "Height": 260} },
    "paper": { "use": "pbr-material", "name": "Colours of the lanterns", "in": {"Colour": ["#ffb04a", "#ff7a3c", "#ffd36b", "#f2553d"], "Glow": ["#ff9a30", "#f0602a", "#ffc04a", "#d8402c"], "Roughness": 0.9} },
    "lantern": { "use": "sphere", "name": "Lantern", "in": {"Radius": 40} },
    "stone": { "use": "pbr-material", "in": {"Colour": "#59637a", "Roughness": 0.95} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "warm1": { "use": "point-light", "in": {"X": -420, "Y": 480, "Z": 100, "Radius": 1500, "Colour": "#ffa050", "Intensity": 0.8} },
    "warm2": { "use": "point-light", "in": {"X": 480, "Y": 480, "Z": -200, "Radius": 1500, "Colour": "#ff8a45", "Intensity": 0.8} },
    "moon": { "use": "directional-light", "in": {"X": 500, "Y": 900, "Z": 300, "Intensity": 0.9, "Colour": "#8fb0ff"} },
    "sky": { "use": "ambient-light", "in": {"Sky": "#3a4c80", "Ground": "#20242e", "Intensity": 0.9} },
    "haze": { "use": "fog", "in": {"Colour": "#131c38", "Near": 1300, "Far": 4200} },
    "eye": { "use": "camera", "in": {"Y": 560, "Z": 1180, "Target Y": 110, "Target Z": -80} },
    "shine": { "use": "effects", "in": {"Bloom": 0.5, "Bloom From": 0.55} },
    "view": { "use": "renderer-3d", "in": {"Background": "#131c38"} }
  },
  "wires": [
    "spotx.Values -> foot.Translate X", "spotz.Values -> foot.Translate Z", "foot.Transform -> poleat.Transform In", "foot.Transform -> corner.Transform In", "corner.Transform -> hang.Transform In",
    "shifts.Values -> wind.Shift", "wind.Wave -> lean.Input", "lean.Output -> corner.Rotate Z", "poleat.Transform -> pole.Transform", "hang.Transform -> lantern.Transform", "iron.Material -> pole.Material", "paper.Material -> lantern.Material", "stone.Material -> ground.Material",
    "ground.Entity -> view.Scene", "pole.Entity -> view.Scene", "lantern.Entity -> view.Scene", "warm1.Entity -> view.Scene", "warm2.Entity -> view.Scene", "moon.Entity -> view.Scene", "sky.Entity -> view.Scene", "haze.Entity -> view.Scene",
    "eye.Camera -> view.Camera", "shine.Effects -> view.Effects", "view.Picture -> table.Background"
  ] }
```
