# Recipes: sounds that are computed

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene. **You cannot hear it: say so, and ask the person how it sounds.** `check` and `look` only say that it plays.

**Which node for which sound**

| They want | Take |
|---|---|
| wind, a storm, howling in ropes | `wind-sound`: `Strength`, `Gusts`, `Howl`. `Gust` bends grass, trees, sails |
| a wind turbine, a large fan | `turbine-sound`: `Angle` turns the rotor of the picture, or a rotor that turns already goes into `Rotor` |
| sea, a lake, a boat that lies or goes | `water-sound`: `Sea`, `Lapping` at a hull, `Rush` along it. `Rise` lifts the boat |
| wind, water or a turbine that must sound **real** (Windows only) | `pd-sound` with the setting `Patch` = `Wind`, `Water` or `Turbine`; the pins stand below |
| under water: a reef, an aquarium, a dive | `underwater-sound`: more life, more `Crackle` and `Fish`; deeper, more `Depth` |
| a boat, a tractor, a generator | `engine-sound`: `Speed` through a `damper` from 0 is its start |
| steam, a waterfall, a thud, a whoosh, a far road | `noise-sound` with `Low` and `High`; a wire on `Play` makes one puff |
| a beep, a signal, a hum | `tone-sound` |
| a voice, music, an animal, a bell, rain, thunder | a file of the person in an `audio-player`: no node computes these |

- **`pd-sound`: its pins follow `Patch`.** `Wind`: `Strength`=0.6, `Gust`=0.5, `Leaves`=0.5 (at sea 0.1), `Ropes`=0.15, `Ear`=0.2, `Rope`=8 mm. `Water`: `Sea`=0.4, `Lapping`=0.5, `Rush`=0, `Hull`=0.5, `Distance`=0.4 (all 0 to 1), `Rise` (-1 to 1: the height of the water in the picture), the event `Wave`. `Turbine`: `Speed`=10, `Angle` (degrees of the rotor in the picture; then `Speed` does not count), `Swish`=0.5, `Hum`=0.3, `Tower`=0.3, `Distance`=200 m. It gives no `Gust`, `Rise` or `Angle`: move the picture with an `lfo` or a `stopwatch`, and wire the same value into the sound. Never write a Pure Data patch yourself unless they ask for one.
- **Quiet is right.** Three or four sounds at once: one in front with `Volume` 0.6 to 1, the others 0.2 to 0.5.
- **The picture moves with the sound**, never beside it: wire `Gust`, `Angle` and `Rise` into it.
- **From a place:** `sound-place` gives `Volume` and `Pan` for any sound. A `turbine-sound` has its own `Distance`: give it `Distance` and `Pan`, not `Volume`, or it counts twice.
- **In a scene that changes:** put the sounds into the block of the scene. They fade out with it (`Fade Out`), and Mute, Blackout and the volume of the room hold for them too.
- Never one node for each of fifty turbines: one near, one far with `Distance` 1500 and another `Seed`. At most 32 sound at once. They cannot stand in a ForEach.

## A boat in front of wind turbines, with all its sounds

Words: sound sounds noise hear audio effects sfx wind turbine turbines swish hum engine motor waves lapping boat fishing sea offshore ambience atmosphere soundscape

One looks from a small boat to three turbines, 300 m away. 10 units are 1 m, so `Metre` is 10. The three rotors are one group of three blades, and `Angle` of the `turbine-sound` turns them: one hears the blade that one sees. `Rise` of the `water-sound` lifts the boat, and it slaps when the boat moves. `Gust` of the `wind-sound` leans the pole on the cabin. Change first: `Speed` of the turbine, `Strength` of the wind, `Sea`. The boat leaves: `Input` of the `damper` from 0 to 1, by a button or a state. Then the engine and `Rush` of the water rise together. White water around the towers: the recipe with the platforms.

```json
{ "scene": "A boat in front of wind turbines, with all its sounds",
  "nodes": {
    "clock": { "use": "stopwatch" },
    "wind": { "use": "wind-sound", "name": "Wind", "in": {"Strength": 0.5, "Howl": 0.25, "Volume": 0.6} },
    "nearest": { "use": "transform-3d", "name": "Where one hears the turbine", "in": {"Translate Y": 1000, "Translate Z": -3000} },
    "ear": { "use": "sound-place", "name": "How far, and on which side", "in": {"Metre": 10} },
    "turbine": { "use": "turbine-sound", "name": "Turbine", "in": {"Speed": 9} },
    "water": { "use": "water-sound", "name": "Water at the hull", "in": {"Sea": 0.35, "Lapping": 0.6, "Volume": 0.8} },
    "goes": { "use": "damper", "name": "0 it lies still, 1 it goes", "in": {"Time": 2} },
    "turns": { "use": "map-range", "name": "Turns of the engine", "in": {"Out Min": 800, "Out Max": 2000} },
    "load": { "use": "map-range", "in": {"Out Min": 0.25, "Out Max": 0.8} },
    "engine": { "use": "engine-sound", "name": "Engine", "in": {"Volume": 0.3} },
    "three": { "use": "add", "name": "Three blades", "in": {"B": [0, 120, 240]} },
    "turn": { "use": "transform-3d" },
    "out": { "use": "transform-3d", "name": "From the hub outwards", "in": {"Translate Y": 270} },
    "blade": { "use": "box", "in": {"Size X": 34, "Size Y": 540, "Size Z": 10, "Round": 5} },
    "hubs": { "use": "transform-3d", "in": {"Translate X": [0, -1300, 1300], "Translate Y": 1000, "Translate Z": [-3000, -4200, -4200]} },
    "rotor": { "use": "group-3d", "name": "Rotors" },
    "feet": { "use": "transform-3d", "in": {"Translate X": [0, -1300, 1300], "Translate Y": 480, "Translate Z": [-3030, -4230, -4230]} },
    "tower": { "use": "cylinder", "in": {"Radius": 32, "Top": 20, "Height": 1060} },
    "white": { "use": "pbr-material", "in": {"Colour": "#eef1f3", "Roughness": 0.5} },
    "lift": { "use": "map-range", "in": {"In Min": -1, "Out Min": -5, "Out Max": 9} },
    "boatplace": { "use": "transform-3d", "in": {"Translate Z": 60, "Rotate Y": 65} },
    "hull": { "use": "box", "in": {"Size X": 95, "Size Y": 24, "Size Z": 34, "Round": 10} },
    "cabinplace": { "use": "transform-3d", "in": {"Translate X": -14, "Translate Y": 24} },
    "cabin": { "use": "box", "in": {"Size X": 28, "Size Y": 26, "Size Z": 22, "Round": 3} },
    "lean": { "use": "map-range", "in": {"Out Max": -14} },
    "poleplace": { "use": "transform-3d", "in": {"Translate X": -14, "Translate Y": 58} },
    "pole": { "use": "cylinder", "in": {"Radius": 1, "Top": 1, "Height": 46} },
    "red": { "use": "pbr-material", "in": {"Colour": "#b8452f", "Roughness": 0.6} },
    "boat": { "use": "group-3d", "name": "Boat" },
    "sea": { "use": "sea-3d", "name": "Sea", "in": {"Wave Height": 8, "Scale": 160, "Cut": 6000, "Foam": 0.3, "Colour": "#3b7079", "Deep": "#10303c"} },
    "sun": { "use": "directional-light", "in": {"X": -900, "Y": 1200, "Z": 900, "Intensity": 2.4, "Colour": "#fff0d6"} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.8} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 70, "Z": 300, "Target Y": 190, "Target Z": -1000} },
    "view": { "use": "renderer-3d", "in": {"Background": "#c3d6e0"} },
    "wall": { "use": "screen" }
  },
  "wires": [
    "clock.Time -> sea.Time", "nearest.Transform -> ear.Place", "eye.Camera -> ear.Camera", "ear.Distance -> turbine.Distance", "ear.Pan -> turbine.Pan",
    "goes.Output -> turns.Input", "goes.Output -> load.Input", "goes.Output -> water.Rush", "turns.Output -> engine.Speed", "load.Output -> engine.Load",
    "turbine.Angle -> three.A", "three.Result -> turn.Rotate Z", "turn.Transform -> out.Transform In", "out.Transform -> blade.Transform",
    "white.Material -> blade.Material", "blade.Entity -> rotor.Entities", "hubs.Transform -> rotor.Transform", "feet.Transform -> tower.Transform",
    "white.Material -> tower.Material", "water.Rise -> lift.Input", "lift.Output -> boatplace.Translate Y", "boatplace.Transform -> sea.Places",
    "sea.Afloat -> boat.Transform", "red.Material -> hull.Material", "white.Material -> cabin.Material", "cabinplace.Transform -> cabin.Transform",
    "wind.Gust -> lean.Input", "lean.Output -> poleplace.Rotate Z", "poleplace.Transform -> pole.Transform", "white.Material -> pole.Material",
    "hull.Entity -> boat.Entities", "cabin.Entity -> boat.Entities", "pole.Entity -> boat.Entities", "rotor.Entity -> view.Scene", "tower.Entity -> view.Scene",
    "boat.Entity -> view.Scene", "sea.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "eye.Camera -> view.Camera",
    "view.Picture -> wall.Picture"
  ] }
```
