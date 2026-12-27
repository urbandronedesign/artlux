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

## A flock around a tree, and small lights that flee from a finger
Words: flock birds bird fly flies flying circle circles circling around tree garden dusk evening fireflies firefly glow float floating insects bees butterflies moths swarm particles flee flees finger hand move away touch grass 3d

A 3D scene in which a finger does something: the ground goes through `touch-places`, whose `Places` are where the fingers are **on the ground**. They go into `Flee From` of the `particle-system`; into `Come To` instead, and the lights gather there. `flock` keeps its birds in a flat space around the crown: `Come To` calls them to the tree, `Obstacles` with `Radius` keeps them out of it, so they circle. Another flying thing: another `SVG Path` for `bird`, its nose to the right. At a puck: its `At` into `Points` of `finger`. Try it: `see` with {"tap": [830, 700]}.

```json
{ "scene": "A flock around a tree, and small lights that flee from a finger",
  "nodes": {
    "table": { "use": "table" },
    "grass": { "use": "pbr-material", "in": {"Colour": "#3f5c44", "Roughness": 1} },
    "ground": { "use": "plane", "name": "Grass", "in": {"Width": 12000, "Height": 12000} },
    "finger": { "use": "touch-places", "name": "Fingers on the grass" },
    "bark": { "use": "pbr-material", "in": {"Colour": "#6b4a35", "Roughness": 0.95} },
    "stemat": { "use": "transform-3d", "in": {"Translate Y": 150} },
    "stem": { "use": "cylinder", "name": "Stem", "in": {"Radius": 34, "Top": 20, "Height": 300} },
    "leaf": { "use": "pbr-material", "in": {"Colour": ["#5b8a4a", "#6c9a50", "#4a7746", "#7aa65a"], "Roughness": 0.95} },
    "crownat": { "use": "transform-3d", "name": "Balls of leaves", "in": {"Translate X": [0, -105, 110, -45, 60, 0], "Translate Y": [400, 340, 350, 450, 460, 330], "Translate Z": [0, 30, 20, -50, -30, 90]} },
    "crown": { "use": "sphere", "name": "Leaves", "in": {"Radius": [130, 100, 105, 95, 90, 95]} },
    "centre": { "use": "transform-3d", "name": "Middle of the flock", "in": {"Translate Y": 420} },
    "birds": { "use": "flock", "name": "Birds", "in": {"Count": 36, "Length": 46, "Speed": 190, "Body": "Stiff", "Y": 430, "Size X": 1100, "Size Y": 260, "Size Z": 800, "Together": 0.35, "Same Way": 0.8, "Come": 0.35, "Radius": 230} },
    "flat": { "use": "transform-3d", "in": {"Rotate X": -65} },
    "feather": { "use": "pbr-material", "in": {"Colour": "#e9eef2", "Glow": "#3a3f48", "Roughness": 0.7} },
    "bird": { "use": "path-3d", "name": "One bird", "in": {"SVG Path": "M30 0 C22 -5 12 -5 6 -5 C0 -20 -8 -32 -20 -40 C-14 -24 -12 -12 -12 -4 L-30 -8 L-26 0 L-30 8 L-12 4 C-12 12 -14 24 -20 40 C-8 32 0 20 6 5 C12 5 22 5 30 0 Z", "Size": 80, "Depth": 5} },
    "flying": { "use": "copy-to-points", "in": {"On Foot": false} },
    "lights": { "use": "particle-system", "name": "Fireflies", "in": {"Count": 420, "Life": 12, "Size": 15, "Colour": ["#ffe27a", "#d8ff7a"], "Opacity": 1, "Blend": "Light", "Speed": 6, "Turbulence": 26, "Y": 60, "Z": 150, "Size X": 1700, "Size Y": 100, "Size Z": 1100, "Push": 300, "Reach": 420} },
    "moon": { "use": "directional-light", "in": {"X": -600, "Y": 700, "Z": 500, "Intensity": 1.9, "Colour": "#ffc9a0"} },
    "sky": { "use": "ambient-light", "in": {"Sky": "#8f9fd8", "Ground": "#3a4238", "Intensity": 1} },
    "haze": { "use": "fog", "in": {"Colour": "#56608f", "Near": 1600, "Far": 5200} },
    "eye": { "use": "camera", "in": {"Y": 850, "Z": 1180, "Target Y": 210} },
    "shine": { "use": "effects", "in": {"Bloom": 0.3} },
    "view": { "use": "renderer-3d", "in": {"Background": "#56608f"} }
  },
  "wires": [
    "grass.Material -> ground.Material", "ground.Entity -> finger.Entities", "finger.Places -> lights.Flee From", "bark.Material -> stem.Material", "stemat.Transform -> stem.Transform", "leaf.Material -> crown.Material", "crownat.Transform -> crown.Transform",
    "centre.Transform -> birds.Come To", "centre.Transform -> birds.Obstacles", "feather.Material -> bird.Material", "flat.Transform -> bird.Transform", "bird.Entity -> flying.Entities", "birds.Points -> flying.Points",
    "finger.Entity -> view.Scene", "stem.Entity -> view.Scene", "crown.Entity -> view.Scene", "flying.Entity -> view.Scene", "lights.Entity -> view.Scene", "moon.Entity -> view.Scene", "sky.Entity -> view.Scene", "haze.Entity -> view.Scene",
    "eye.Camera -> view.Camera", "shine.Effects -> view.Effects", "view.Picture -> table.Background"
  ] }
```
