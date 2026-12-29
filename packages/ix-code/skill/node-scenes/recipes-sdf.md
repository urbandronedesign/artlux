# Recipes: shapes that melt and are cut (SDF)

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

**How it works.** An SDF shape is a formula, not a mesh, so shapes can melt, bite holes into each other, twist and repeat, live. All of them begin with `sdf-`: `box` is a mesh, `sdf-box` goes into a `sdf-melt`. The way is always the same: shapes → put together (`sdf-melt`, `sdf-cut`, `sdf-intersect`) → change (`sdf-ring`, `sdf-twist`, `sdf-displace` …) → `sdf-thing` → `Scene` of `renderer-3d`. There it stands beside meshes, a sea and lamps, with their light and shadow.

- **Only a `sdf-melt` melts.** Two shapes wired straight into `sdf-thing` stay two shapes.
- **A list makes copies**, as everywhere: 12 places on the `Transform` of one `sdf-sphere` are 12 balls, and one `sdf-melt` behind it melts them all. `sdf-repeat` and `sdf-ring` show one shape many times and cost nearly nothing. A flower: one `sdf-capsule` as petal, lifted by half its length, a `sdf-transform` that leans it (`Rotate Z` above 0 is outwards), then a `sdf-ring`, and a `sdf-melt` with the heart and the stem.
- **Colour:** each shape has its own, and in a melt they run into each other. The `pbr-material` goes only into `sdf-thing`: leave its `Colour` white (`#ffffff`), for the two are multiplied. The wall of a hole has the colour of the cutter. No pictures and no glass on it.
- **Limits:** 256 shapes in one `sdf-thing`; the first picture comes after about five seconds, then every value changes at once. Slow are: a strong `sdf-twist`, deep and small bumps, and many lamps with shadow. For a simple ball or box that melts with nothing take the mesh.
- **Size:** `sdf-transform` and `Transform` take one size for all three directions: give `Scale X`, `Scale Y` and `Scale Z` the same, never one alone.

## Drops that melt out of a pool

Words: sdf metaballs blobs lava lamp liquid drops melt merge morph organic soft slime mercury honey smooth union abstract

Nine drops rise out of a liquid and sink again, each at its own time, and run into each other when they come near. `Softness` of `melt` is how far they reach out for each other: 0 is hard, 150 is honey. `Metalness` 1 of `skin` with white colours makes mercury. More drops: a larger `Count` in all three lists.

```json
{ "scene": "Drops that melt out of a pool",
  "nodes": {
    "wall": { "use": "screen" },
    "x": { "use": "random-spread", "in": {"Count": 9, "Width": 900, "Seed": 4} },
    "z": { "use": "random-spread", "in": {"Count": 9, "Width": 420, "Seed": 9} },
    "shift": { "use": "linear-spread", "in": {"Count": 9, "Centre": 0.5, "Width": 1} },
    "wave": { "use": "lfo", "in": {"Speed": 0.08} },
    "high": { "use": "map-range", "in": {"Out Min": -120, "Out Max": 420} },
    "place": { "use": "transform-3d" },
    "drops": { "use": "sdf-sphere", "in": {"Radius": [90, 60, 75, 50, 100], "Colour": ["#ff7a3c", "#ffb84a", "#f2506a"]} },
    "pool": { "use": "sdf-cylinder", "name": "Pool", "in": {"Radius": 640, "Height": 60, "Round": 30, "Colour": "#d8344f"} },
    "melt": { "use": "sdf-melt", "in": {"Softness": 90} },
    "skin": { "use": "pbr-material", "in": {"Colour": "#ffffff", "Roughness": 0.18} },
    "thing": { "use": "sdf-thing" },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "stone": { "use": "pbr-material", "in": {"Colour": "#4f5970", "Roughness": 0.9} },
    "low": { "use": "transform-3d", "in": {"Translate Y": -31} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.8} },
    "sun": { "use": "directional-light", "in": {"X": -500, "Y": 800, "Z": 500, "Intensity": 2} },
    "haze": { "use": "fog", "in": {"Colour": "#7f8aa3", "Near": 1800, "Far": 7000} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 480, "Z": 1500, "Target Y": 170} },
    "view": { "use": "renderer-3d", "in": {"Background": "#7f8aa3"} }
  },
  "wires": [
    "x.Values -> place.Translate X", "z.Values -> place.Translate Z", "shift.Values -> wave.Shift", "wave.Wave -> high.Input", "high.Output -> place.Translate Y",
    "place.Transform -> drops.Transform", "drops.SDF -> melt.SDFs", "pool.SDF -> melt.SDFs", "melt.SDF -> thing.SDFs", "skin.Material -> thing.Material",
    "stone.Material -> ground.Material", "low.Transform -> ground.Transform", "thing.Entity -> view.Scene", "ground.Entity -> view.Scene", "sky.Entity -> view.Scene",
    "sun.Entity -> view.Scene", "haze.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> wall.Picture"
  ] }
```

## A house carved out of one stone

Words: sdf cut carve boolean subtract hole section cutaway hollow architecture pavilion temple tower museum stone inside model

One block, made hollow, with eight arched doors around it and an opening above through which the sun falls in. The doors are one capsule that a `sdf-ring` shows eight times; `Count` makes them more, and `Softness` of `carve` rounds every edge. `knife` cuts the front open and shows the inside: it moves with `open`, so wire the hand of a visitor there, or a dial. The walls of all cuts have the colour of what cuts, here warm as if there were a light.

```json
{ "scene": "A house carved out of one stone",
  "nodes": {
    "wall": { "use": "screen" },
    "body": { "use": "sdf-cylinder", "name": "Stone", "in": {"Radius": 340, "Height": 420, "Round": 40, "Colour": "#e6dccb"} },
    "hollow": { "use": "sdf-cylinder", "name": "Room inside", "in": {"Radius": 280, "Height": 330, "Round": 60, "Colour": "#f0a35a"} },
    "door": { "use": "sdf-capsule", "name": "Door", "in": {"Radius": 58, "Length": 190, "Colour": "#d9824a"} },
    "doorplace": { "use": "transform-3d", "in": {"Translate Y": -110} },
    "doors": { "use": "sdf-ring", "name": "Eight doors", "in": {"Count": 8, "Radius": 320} },
    "hole": { "use": "sdf-cylinder", "name": "Opening above", "in": {"Radius": 90, "Height": 900, "Colour": "#d9824a"} },
    "wave": { "use": "lfo", "in": {"Speed": 0.05} },
    "open": { "use": "map-range", "name": "How far it opens", "in": {"Out Min": 900, "Out Max": 420} },
    "knifeplace": { "use": "transform-3d", "in": {"Translate X": 250} },
    "knife": { "use": "sdf-box", "name": "Knife", "in": {"Size X": 700, "Size Y": 900, "Size Z": 700, "Colour": "#b8573a"} },
    "carve": { "use": "sdf-cut", "in": {"Softness": 14} },
    "rough": { "use": "sdf-displace", "in": {"Depth": 3, "Size": 60} },
    "skin": { "use": "pbr-material", "in": {"Colour": "#ffffff", "Roughness": 0.85} },
    "up": { "use": "transform-3d", "in": {"Translate Y": 208} },
    "house": { "use": "sdf-thing", "name": "House" },
    "stone": { "use": "pbr-material", "in": {"Colour": "#6f7a78", "Roughness": 0.9} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.7} },
    "sun": { "use": "directional-light", "in": {"X": 350, "Y": 900, "Z": 500, "Intensity": 2.5, "Colour": "#fff0d8"} },
    "haze": { "use": "fog", "in": {"Colour": "#a9b8c0", "Near": 2000, "Far": 8000} },
    "eye": { "use": "camera", "in": {"X": 480, "Y": 620, "Z": 900, "Target Y": 170} },
    "view": { "use": "renderer-3d", "in": {"Background": "#a9b8c0"} }
  },
  "wires": [
    "doorplace.Transform -> door.Transform", "door.SDF -> doors.SDF", "wave.Wave -> open.Input", "open.Output -> knifeplace.Translate Z", "knifeplace.Transform -> knife.Transform",
    "body.SDF -> carve.SDF", "hollow.SDF -> carve.Cutters", "doors.SDF -> carve.Cutters", "hole.SDF -> carve.Cutters", "knife.SDF -> carve.Cutters", "carve.SDF -> rough.SDF",
    "rough.SDF -> house.SDFs", "skin.Material -> house.Material", "up.Transform -> house.Transform", "stone.Material -> ground.Material", "house.Entity -> view.Scene",
    "ground.Entity -> view.Scene", "sky.Entity -> view.Scene", "sun.Entity -> view.Scene", "haze.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> wall.Picture"
  ] }
```

## A stone with corals that grow

Words: coral reef stone rock underwater plant branch tree grow growth organic nature mushroom cactus sponge ocean asset

A rough stone out of three balls, and five corals on it that grow and shrink. One coral is a stick in the middle and a `sdf-ring` of sticks that lean outwards (`lean`). `places` is a list: more numbers are more corals. `grow` sizes them all: wire the `Angle` of a puck there instead of `wave`, with `In Max` 360, and a visitor lets the reef grow. Other sticks give a cactus, a mushroom or a small tree.

```json
{ "scene": "A stone with corals that grow",
  "nodes": {
    "wall": { "use": "screen" },
    "lumps": { "use": "transform-3d", "in": {"Translate X": [-170, 60, 250], "Translate Y": [0, 40, -20], "Translate Z": [0, -40, 40]} },
    "balls": { "use": "sdf-sphere", "in": {"Radius": [150, 190, 120], "Colour": "#8d8f86"} },
    "one": { "use": "sdf-melt", "name": "One stone", "in": {"Softness": 120} },
    "stone": { "use": "sdf-displace", "name": "Rough", "in": {"Depth": 22, "Size": 110, "Layers": 3} },
    "up": { "use": "transform-3d", "in": {"Translate Y": 85} },
    "stick": { "use": "sdf-capsule", "name": "Stick", "in": {"Radius": 13, "Length": 130, "Colour": "#ff7f6b"} },
    "lean": { "use": "transform-3d", "in": {"Rotate Z": 28} },
    "out": { "use": "sdf-transform" },
    "around": { "use": "sdf-ring", "in": {"Count": 6, "Radius": 16} },
    "middle": { "use": "sdf-capsule", "name": "Middle stick", "in": {"Radius": 17, "Length": 170, "Colour": "#ffb199"} },
    "coral": { "use": "sdf-melt", "name": "Coral", "in": {"Softness": 26} },
    "wave": { "use": "lfo", "in": {"Speed": 0.06} },
    "grow": { "use": "map-range", "name": "Growth", "in": {"Out Min": 0.25, "Out Max": 1} },
    "sizes": { "use": "multiply", "in": {"A": [1.2, 0.8, 0.95, 0.7, 0.6]} },
    "places": { "use": "transform-3d", "in": {"Translate X": [40, -170, 250, -60, 150], "Translate Y": [205, 130, 80, 150, 120], "Translate Z": [-20, 20, 60, 90, 110], "Rotate Z": [0, 18, -22, 8, -8], "Rotate X": [0, 5, 10, 25, 28]} },
    "corals": { "use": "sdf-transform", "name": "Five corals" },
    "reef": { "use": "sdf-melt", "name": "Reef", "in": {"Softness": 30} },
    "skin": { "use": "pbr-material", "in": {"Colour": "#ffffff", "Roughness": 0.75} },
    "thing": { "use": "sdf-thing" },
    "sand": { "use": "pbr-material", "in": {"Colour": "#b9a987", "Roughness": 1} },
    "ground": { "use": "plane", "in": {"Width": 40000, "Height": 40000} },
    "low": { "use": "transform-3d", "in": {"Translate Y": -70} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.6} },
    "sun": { "use": "directional-light", "in": {"X": 400, "Y": 900, "Z": 400, "Intensity": 2.4, "Colour": "#dff4ff"} },
    "haze": { "use": "fog", "in": {"Colour": "#3f8ea0", "Near": 1000, "Far": 3600} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 420, "Z": 1150, "Target Y": 150} },
    "view": { "use": "renderer-3d", "in": {"Background": "#3f8ea0"} }
  },
  "wires": [
    "lumps.Transform -> balls.Transform", "balls.SDF -> one.SDFs", "one.SDF -> stone.SDF",
    "up.Transform -> stick.Transform", "up.Transform -> middle.Transform", "stick.SDF -> out.SDF", "lean.Transform -> out.Transform", "out.SDF -> around.SDF", "around.SDF -> coral.SDFs", "middle.SDF -> coral.SDFs",
    "wave.Wave -> grow.Input", "grow.Output -> sizes.B", "sizes.Result -> places.Scale X", "sizes.Result -> places.Scale Y", "sizes.Result -> places.Scale Z", "places.Transform -> corals.Transform", "coral.SDF -> corals.SDF",
    "corals.SDF -> reef.SDFs", "stone.SDF -> reef.SDFs", "reef.SDF -> thing.SDFs", "skin.Material -> thing.Material", "sand.Material -> ground.Material", "low.Transform -> ground.Transform",
    "thing.Entity -> view.Scene", "ground.Entity -> view.Scene", "sky.Entity -> view.Scene", "sun.Entity -> view.Scene", "haze.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> wall.Picture"
  ] }
```
