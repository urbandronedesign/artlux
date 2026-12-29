# Recipes: shapes that melt and are cut, and lands without an edge (SDF)

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

**How it works.** An SDF shape is a formula, not a mesh, so shapes can melt, bite holes into each other, twist and repeat, live. All of them begin with `sdf-`: `box` is a mesh, `sdf-box` goes into a `sdf-melt`. The way is always the same: shapes → put together (`sdf-melt`, `sdf-cut`, `sdf-intersect`) → change (`sdf-ring`, `sdf-twist`, `sdf-displace` …) → `sdf-thing` → `Scene` of `renderer-3d`. There it stands beside meshes, a sea and lamps, with their light and shadow.

- **Only a `sdf-melt` melts.** Two shapes wired straight into `sdf-thing` stay two shapes.
- **A list makes copies**, as everywhere: 12 places on the `Transform` of one `sdf-sphere` are 12 balls, and one `sdf-melt` behind it melts them all. `sdf-repeat` and `sdf-ring` show one shape many times and cost nearly nothing. A flower: one `sdf-capsule` as petal, lifted by half its length, a `sdf-transform` that leans it (`Rotate Z` above 0 is outwards), then a `sdf-ring`, and a `sdf-melt` with the heart and the stem.
- **Colour:** each shape has its own, and in a melt they run into each other. The `pbr-material` goes only into `sdf-thing`: leave its `Colour` white (`#ffffff`), for the two are multiplied. The wall of a hole has the colour of the cutter. No pictures and no glass on it.
- **Limits:** 256 shapes in one `sdf-thing`; the first picture comes after about five seconds, then every value changes at once. Slow are: a strong `sdf-twist`, deep and small bumps, and many lamps with shadow. For a simple ball or box that melts with nothing take the mesh.
- **Size:** `sdf-transform` and `Transform` take one size for all three directions.

**A land without an edge.** `land` → (`erode`) → (`biomes`) → `world` → `Scene` of `renderer-3d`. The first is the form, the last shows it, with a sky and haze of its own: a `directional-light` moves the sky too, a `skybox-light` with no picture changes nothing.

- **At once, in every image:** `Size`, `Height`, `Strength`, all of `biomes`, the `Level` of a sea. **Counted anew, so never wire a wave there:** `Kind`, `Seed`, `Valleys`.
- **`biomes`: 0.5 is as this land has it.** `Snow Line` 0 is snow everywhere, 1 none.
- **What stands on it takes `world-point`** (X and Z may be lists), wired to the LAST node before the `world`, not to the first `land`. No `scatter` on a world: it has no end.
- **Water:** a `sea-3d` in the same scene, `Cut` 0, and smaller than its start values: `Wave Height` 4, `Scale` 120, `Clear` 40.
- **Measures:** one mountain to the next is `Size` 4000. The place 0, 0, 0 is on the ground, in a place with a view.

## Drops that melt out of a pool

Words: sdf metaballs blobs lava lamp liquid drops melt merge morph organic soft slime mercury honey smooth union abstract

Nine drops rise out of a liquid and sink again, each at its own time, and run into each other when they come near. `Softness` of `melt` is how far they reach out for each other: 0 is hard, 150 is honey. Its look is in `skin`: `Metalness` 1 makes mercury of it, with white colours. More drops: a larger `Count` in all three lists.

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

## A flight over islands

Words: landscape terrain world island islands mountains flight fly drone camera nature coast sea ocean horizon open

An endless flight. `fly` counts how far it is, `ground` says how high the land is there, and the camera goes softly over it. `Kind` of `land` makes mountains, hills, dunes or a canyon of it: then without the `sea`.

```json
{ "scene": "A flight over islands",
  "nodes": {
    "wall": { "use": "screen" },
    "clock": { "use": "stopwatch" },
    "fly": { "use": "stopwatch", "name": "Fly", "in": {"Speed": -90} },
    "land": { "use": "land", "in": {"Kind": "Islands", "Seed": 2} },
    "ground": { "use": "world-point", "in": {"Above": 380} },
    "soft": { "use": "damper", "in": {"Time": 1.5} },
    "world": { "use": "world" },
    "sea": { "use": "sea-3d", "in": {"Wave Height": 4, "Scale": 120, "Clear": 40} },
    "sun": { "use": "directional-light", "in": {"X": -700, "Y": 500, "Z": -300} },
    "eye": { "use": "orbit-camera", "in": {"Pitch": 0.03, "Distance": 700} },
    "view": { "use": "renderer-3d" }
  },
  "wires": [
    "fly.Time -> ground.Z", "land.Land -> ground.Land", "land.Land -> world.Land", "ground.Height -> soft.Input", "soft.Output -> eye.Target Y", "fly.Time -> eye.Target Z",
    "clock.Time -> sea.Time", "world.Entity -> view.Scene", "sea.Entity -> view.Scene", "sun.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> wall.Picture"
  ] }
```

## A puck that turns the seasons

Words: season seasons winter summer snow mountain mountains puck dial year climate village houses landscape terrain

The angle of the puck lets the snow come down to the village and go up again. The houses are one box with a list of places, and `village` puts each on the ground.

```json
{ "scene": "A puck that turns the seasons",
  "nodes": {
    "puck": { "use": "puck", "in": {"Which": "1"} },
    "season": { "use": "map-range", "name": "Season", "in": {"In Min": 0, "In Max": 360, "Out Min": 0.75, "Out Max": 0.1} },
    "soft": { "use": "damper", "in": {"Time": 0.6} },
    "land": { "use": "land" },
    "biomes": { "use": "biomes" },
    "world": { "use": "world" },
    "x": { "use": "random-spread", "in": {"Count": 14, "Width": 420, "Centre": -60, "Seed": 1} },
    "z": { "use": "random-spread", "in": {"Count": 14, "Width": 420, "Centre": 160, "Seed": 2} },
    "village": { "use": "world-point", "name": "Village" },
    "house": { "use": "box", "in": {"Size X": 34, "Size Y": 44, "Size Z": 28} },
    "sun": { "use": "directional-light", "in": {"X": -600, "Y": 600, "Z": 500} },
    "view": { "use": "renderer-3d" },
    "table": { "use": "table" }
  },
  "wires": [
    "puck.Angle -> season.Input", "season.Output -> soft.Input", "soft.Output -> biomes.Snow Line", "land.Land -> biomes.Land", "biomes.Land -> world.Land", "biomes.Land -> village.Land",
    "x.Values -> village.X", "z.Values -> village.Z", "village.Transform -> house.Transform", "house.Entity -> view.Scene", "world.Entity -> view.Scene", "sun.Entity -> view.Scene",
    "view.Picture -> table.Background"
  ] }
```
