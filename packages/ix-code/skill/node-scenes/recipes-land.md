# Recipes: a land without an edge

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

**A land without an edge.** `land` → (`erode`) → (`biomes`) → `world` → `Scene` of `renderer-3d`. The first is the form, the last shows it, with a sky and haze of its own: a `directional-light` moves the sky too, a `skybox-light` with no picture changes nothing.

- **At once, in every image:** `Size`, `Height`, `Strength`, all of `biomes`, the `Level` of a sea. **Counted anew, so never wire a wave there:** `Kind`, `Seed`, `Valleys`.
- **`biomes`: 0.5 is as this land has it.** `Snow Line` 0 is snow everywhere, 1 none.
- **What stands on it takes `world-point`** (X and Z may be lists), wired to the LAST node before the `world`, not to the first `land`. No `scatter` on a world: it has no end.
- **Water:** a `sea-3d` in the same scene, `Cut` 0, and smaller than its start values: `Wave Height` 4, `Scale` 120, `Clear` 40.
- **Measures:** one mountain to the next is `Size` 4000. The place 0, 0, 0 is on the ground, in a place with a view.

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
