# Recipes: dust, snow and streams

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

Both are made of one node, `particle-system`. The graphics card moves it: 100,000 soft dots are possible, a few thousand are mostly enough. Pins that stand under More on the node:

- **Its space** (nothing on `From`): `X`, `Y`, `Z` are its middle, `Size X` 1000, `Size Y` 600, `Size Z` 600. `Stay In Space`: who leaves on one side comes back on the other.
- **The way:** `Gravity`, `Scale` of the whirls, `Spread` of a fountain, `Width` and `Bow` of a stream. `Come To` with `Pull` draws them, `Vanish There` lets them be eaten there; `Flee From` with `Push` drives them away, both within `Reach`. `Obstacles` with `Radius` are balls that they go around, `Floor` is where they come to rest. At most 16 places on each of the three.
- **The look:** `Blend` Cover (snow, plankton) or Light (sparks, dust); `Colour` as a list with `Colours` "One each" or "Through life"; `End Size`, `Size Spread`, `Fade`, `Softness`; `Picture` with `Columns` and `Rows` for a sheet of small pictures. No lamp lights the dots: their colour is what one sees.
- **Models instead of dots:** `Points` into `copy-to-points`, `On Foot` off, and leave `Entity` without a wire. Its nose looks along +X. Some thousand at most.
- Count and `Life` say how many are born each second. A sudden splash: an event on `Burst`.

## Snow that falls around a thing

Words: snow snowing winter flakes falling dust pollen plankton spores ash rain particles weather atmosphere floating

Slow and soft: `Drift Y` is how fast it sinks, `Turbulence` how much it dances. Dust in a room: `Drift Y` 0, `Size` 4, `Turbulence` 12, `Blend` Light, a warm colour, and a `spot-light`. Plankton: `Drift Y` -4, three pale colours as a list, and its space below the `Level` of a `sea-3d`, or it floats in the air too. The ball stands for your thing: give `Obstacles` its transform and `Radius` its size.

```json
{ "scene": "Snow that falls around a thing",
  "nodes": {
    "place": { "use": "transform-3d", "in": {"Translate Y": -60} },
    "skin": { "use": "pbr-material", "in": {"Colour": "#b03c3c", "Roughness": 0.5} },
    "ball": { "use": "sphere", "in": {"Radius": 140} },
    "low": { "use": "transform-3d", "name": "Ground", "in": {"Translate Y": -210} },
    "ice": { "use": "pbr-material", "in": {"Colour": "#9fb0c4", "Roughness": 0.9} },
    "ground": { "use": "box", "in": {"Size X": 3600, "Size Y": 20, "Size Z": 2200} },
    "snow": { "use": "particle-system", "in": {"Count": 6000, "Life": 9, "Size": 11, "Drift Y": -80, "Turbulence": 25, "Y": 150, "Size X": 1700, "Size Y": 800, "Size Z": 1000, "Stay In Space": false, "Radius": 142, "Floor": -200} },
    "sun": { "use": "directional-light", "in": {"X": -400, "Y": 900, "Z": 500, "Intensity": 2, "Colour": "#fff1d8"} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.5} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 120, "Z": 1150} },
    "view": { "use": "renderer-3d", "in": {"Background": "#2a3546"} },
    "screen": { "use": "screen" }
  },
  "wires": [
    "place.Transform -> ball.Transform", "place.Transform -> snow.Obstacles", "skin.Material -> ball.Material", "low.Transform -> ground.Transform", "ice.Material -> ground.Material",
    "ball.Entity -> view.Scene", "ground.Entity -> view.Scene", "snow.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> screen.Picture"
  ] }
```

## A stream from one thing to another

Words: stream link connection flow energy food chain relation between from to beam bridge arc travel particles exchange who eats whom

`From` and `To` are the transforms of the two things, so the stream stays on them while they move; `Points` of a `flock` fit too. `Bow` is its arc, `Width` how thick it is. **Fade a link with `Density`**, 0 to 1, through a `damper`: the dots go one after the other and nothing is made again. Here a dial does it. One `particle-system` for each kind of link, wired from the beginning; several pairs of the same kind go as two lists of places into `From` and `To`. A word or a ring on one of the things: `world-to-screen` with the same transform and the same camera, its `At` into a shape of a `renderer-2d`.

```json
{ "scene": "A stream from one thing to another",
  "nodes": {
    "wave": { "use": "lfo", "in": {"Speed": 0.1} },
    "way": { "use": "map-range", "in": {"Out Min": -200, "Out Max": 200} },
    "here": { "use": "transform-3d", "in": {"Translate X": -480} },
    "there": { "use": "transform-3d", "in": {"Translate X": 480, "Translate Y": 60} },
    "blue": { "use": "pbr-material", "in": {"Colour": "#3e8ed0"} },
    "orange": { "use": "pbr-material", "in": {"Colour": "#e08a3c"} },
    "small": { "use": "sphere", "in": {"Radius": 60} },
    "large": { "use": "sphere", "in": {"Radius": 100} },
    "link": { "use": "io-box", "name": "Link, 0 to 1", "in": {"Value": 1} },
    "soft": { "use": "damper", "in": {"Time": 0.8} },
    "stream": { "use": "particle-system", "in": {"Count": 700, "Life": 4, "Size": 14, "Width": 28, "Bow": 0.3, "Colour": ["#6cc4ff", "#ffb15a"], "Colours": "Through life", "Opacity": 0.9} },
    "sun": { "use": "directional-light", "in": {"X": -400, "Y": 900, "Z": 600, "Intensity": 2} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.6} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 100, "Z": 1300} },
    "view": { "use": "renderer-3d", "in": {"Background": "#101820"} },
    "screen": { "use": "screen" }
  },
  "wires": [
    "wave.Wave -> way.Input", "way.Output -> here.Translate Y", "here.Transform -> small.Transform", "there.Transform -> large.Transform", "blue.Material -> small.Material", "orange.Material -> large.Material",
    "here.Transform -> stream.From", "there.Transform -> stream.To", "link.Output -> soft.Input", "soft.Output -> stream.Density", "small.Entity -> view.Scene", "large.Entity -> view.Scene",
    "stream.Entity -> view.Scene", "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> screen.Picture"
  ] }
```
