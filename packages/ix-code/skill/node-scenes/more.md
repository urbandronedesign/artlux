# More on scenes made of nodes

## At a puck or a finger

- `puck` and `touches` count in millimetres at first. Set `Units` to "Picture": then `At` (and `Points` of all fingers) goes straight into `At` or `Points` of 2D nodes, and lies right under the puck.
- On the touch table, wire the `Picture` of the renderer, or of a `three`, into `Background` of `table`.
- For another program or PC: the `Picture` into `spout-sender` or `ndi-sender`. The person first adds a sender in Outputs. `Running` of a receiver: pictures arrive.
- **Things make room:** `push-away`. Its `Places` come from `At`, its `Strength` from `Here` through a `damper`, so nothing jumps. Two pucks: a second wire into each of the two, in the same order.
- A thing on the table that is no puck: `setObject`, then `table-object`. `Placed` goes to a word. A real table does not see it yet: say so.
- **Cards to touch:** only the plates go into `touch-2d`, the words straight into the renderer. A word in there counts in `Which`, and a tap that slips off it is lost.
- Words around a puck: a `card`, only in a puck UI, with `Title` and `Text`.

Puck 1 pushes the fish away.

```json
{ "scene": "Fish make room for a puck",
  "nodes": {
    "swim":  { "use": "wanderer", "in": { "Count": 12, "Width": 1500, "Speed": 0.15 } },
    "puck":  { "use": "puck", "in": { "Which": "1", "Units": "Picture" } },
    "soft":  { "use": "damper", "in": { "Time": 0.3 } },
    "room":  { "use": "push-away", "in": { "Radius": 170 } },
    "ahead": { "use": "heading" },
    "skin":  { "use": "fill-paint", "in": { "Colour": "#ffb648" } },
    "fish":  { "use": "path", "in": { "SVG Path": "M45 0 C20 -28 -15 -22 -30 0 L-52 -20 L-52 20 L-30 0 C-15 22 20 28 45 0 Z" } },
    "sheet": { "use": "renderer-2d", "in": { "Background": "#0b2a3a", "Transparent": false } },
    "look":  { "use": "preview" }
  },
  "wires": [
    "swim.Points -> room.Points",
    "puck.At -> room.Places",
    "puck.Here -> soft.Input",
    "soft.Output -> room.Strength",
    "room.Points -> ahead.Points",
    "ahead.Transform -> fish.Transform",
    "skin.Paint -> fish.Paint",
    "fish.Layer -> sheet.Layers",
    "sheet.Picture -> look.Picture"
  ] }
```

## Things that travel

- Along a line: give `sample-path` the same `SVG Path` text as the `path` that draws the line, and `Phase` of an `lfo` into `Part`. `Points` goes into `At` of a `transform-2d`, `Angle` into its `Rotation`.
- Freely: `Points` of a `wanderer` into `heading`, its `Transform` straight into the shape, and nothing into the `At` of that shape.
- Both count angles from the right: 0 looks right, 90 down. Draw the thing looking to the right.

- Fish, birds or small lights in a group: `flock`, its `Points` into `copy-to-points`. One of them is `Length` long, so give a `model-file` the same `Size`; its nose looks along +X. One `flock` for each kind. `Come To` gathers them, `Flee From` frightens them, `Others` takes the `Points` of another kind.
- Dust, snow, bubbles, sparks, or a stream from one thing to another: `particle-system`, never hundreds of copies. Read `recipes-particles.md`.
- One that goes somewhere, does something and comes back (animal, person, robot, boat): `actor`, never two `glide`. `From` = home, `To` = goal, `Go` = switch; its `Transform` goes into the thing. `Looks` = the side of the model that is its front. `Speed` 2 creeps, 2000 darts. `There` starts what it does there. Lists make many: each needs its own `To`, or they stand in one another.

## Names in 3D

- X, Y, Z of a 3D transform: `decompose`. A text with lines or commas as a list: `separate`.
- Ready blocks for names, a finger and a puck in a 3D scene: `ready-blocks.md`.
- From a name to its place, text or colour: `look-up`, with `Keys` (names) and `Values` (one thing for each, same order). Nothing in `Values`: it only asks if a name is there, `Found` 1 or 0. Who has to do with whom: `relations`; its `Partners` go into `Look For`.
- Two cameras, one after the other: `choose` with Kind "Camera"; `Which` cuts from one to the other. A soft way is one camera whose numbers move: `glide`, then `keys`.
- A word, a line or a ring on something of a 3D scene: `world-to-screen` with the same `Points` or transform and the same `Camera` as the `renderer-3d`; `At` into the shape of a `renderer-2d` that has the 3D picture below. `Scale` times the size of the thing is the size of the ring.

## Drawings from a drawing program

- `svg-file` keeps its own colours as long as `Colour` has nothing. `Part Name` shows only the part with that name; `Part` from 0 to 1 draws its lines. `Layer` goes into `Layers` of a `renderer-2d`. The person chooses the file.
- `path-3d` makes one SVG path into a plate: set `Size`, or it stays where and as large as it was drawn. Many of them: `Entity` into `Entities` of `copy-to-points`.
- `Edges` and `Resolution` of a `renderer-3d`: leave them on Automatic. On a slow card the 3D is then drawn smaller by itself, and 2D stays sharp: so words to read go over the scene as 2D, not into it.
- `camera` also has `Shift X` / `Shift Y` (parts of the picture, start 0, from -2 to 2): the picture moves, the view does not turn. For a high eye that looks level: `Target Y` = `Y`, and `Shift Y` = -`Y` ÷ (0.83 × distance) at `Angle` 45. What stands at the target stays still, what is behind it moves.

## A still picture that comes to life

Draw the still and the living version with the **same** nodes, and never as two drawings: two shift against each other. One number from 0 (still) to 1 (alive), through a `multiply`, makes the movement large or small. With blocks: the same block twice, with a switch as input. To reveal one of them, wire it into `Layers` of a `mask-2d` and a shape that grows into its `Mask`.

## A list, ForEach or Repeat

- Copies that differ in place, size or colour: a list on a pin. This is always the cheapest.
- *ForEach* only when each copy needs a memory of its own, such as a `counter` or a thing one touches. A `damper` takes a list by itself. `split` cuts a list up, one item for each run; `out` gives a list again. One renderer stands outside of the frame, never one in each run. A `picture-folder` may stand inside, and takes `Index` of the run: a wall of pictures.
- *Repeat* with `carry` for sums and chains: what one round gives goes into the next.
- The JSON that is pasted cannot make these two: the person makes them on the canvas (choose the nodes, then *ForEach around them*).
- An assistant connected to the app makes them with `makeForEach` and `makeRepeat`. In places the runs count from 0: `root/fish[12]/soft` is the node `soft` in the 13th run.
- **Real lamps (DMX):** `dmx-light` is a lamp of the room. Only the person adds one (Outputs, + Light). Its inputs differ from lamp to lamp: read them first. `Colour` or `Dimmer` alone is enough. `Pan` and `Tilt` look straight ahead in the middle of their range; put a `damper` before them. Several equal lamps: a list, one value for each.

## More examples

### 3D: light, material, a camera that turns

```json
{ "scene": "Golden ring",
  "nodes": {
    "gold":   { "use": "pbr-material", "in": { "Colour": "#ffb648", "Metalness": 0.9, "Roughness": 0.25 } },
    "stone":  { "use": "pbr-material", "in": { "Colour": "#8a94a0", "Roughness": 0.9 } },
    "down":   { "use": "transform-3d", "in": { "Translate Y": -250 } },
    "ring":   { "use": "torus", "in": { "Radius": 220, "Thickness": 60 } },
    "ground": { "use": "plane", "in": { "Width": 40000, "Height": 40000 } },
    "lamp":   { "use": "spot-light", "in": { "X": 400, "Y": 900, "Z": 500, "Angle": 50, "Intensity": 2 } },
    "room":   { "use": "skybox-light", "in": { "Intensity": 0.8 } },
    "turn":   { "use": "lfo", "in": { "Speed": 0.05 } },
    "eye":    { "use": "orbit-camera", "in": { "Pitch": 0.06, "Distance": 1300 } },
    "shine":  { "use": "effects", "in": { "Bloom": 0.4, "Vignette": 0.4 } },
    "view":   { "use": "renderer-3d", "in": { "Background": "#0b0f16" } },
    "look":   { "use": "preview" }
  },
  "wires": [
    "gold.Material -> ring.Material",
    "down.Transform -> ground.Transform",
    "stone.Material -> ground.Material",
    "ring.Entity -> view.Scene",
    "ground.Entity -> view.Scene",
    "lamp.Entity -> view.Scene",
    "room.Entity -> view.Scene",
    "turn.Phase -> eye.Yaw",
    "eye.Camera -> view.Camera",
    "shine.Effects -> view.Effects",
    "view.Picture -> look.Picture"
  ] }
```

### A film through shaders

The person chooses the film in the node `film`: you cannot know their files. A film always goes through a `timeline`. `film-info` tells it how long the film is; `Length` (ms) counts only as long as that is not known.

```json
{ "scene": "Film as a star",
  "nodes": {
    "film": { "use": "video-file" },
    "info": { "use": "film-info" },
    "play": { "use": "timeline", "in": { "Length": 20000, "Loop": true } },
    "turn": { "use": "lfo", "in": { "Speed": 0.03 } },
    "star": { "use": "kaleidoscope-fx", "in": { "Slices": 8 } },
    "glow": { "use": "glow-fx", "in": { "Strength": 0.4 } },
    "look": { "use": "preview" }
  },
  "wires": [
    "film.Film -> play.Film 1",
    "film.Film -> info.Film",
    "info.Length -> play.Ends After",
    "play.Picture -> star.Picture",
    "turn.Phase -> star.Turn",
    "star.Picture -> glow.Picture",
    "glow.Picture -> look.Picture"
  ] }
```

### Points on a ring that follow a number

`level` is the number: change its `Input` from 0 to 1, or wire any number into it.

```json
{ "scene": "Ring that follows a number",
  "nodes": {
    "level": { "use": "damper", "in": { "Input": 0.6, "Time": 0.8 } },
    "wide":  { "use": "map-range", "in": { "Out Min": 120, "Out Max": 420 } },
    "thick": { "use": "map-range", "in": { "Out Min": 10, "Out Max": 45 } },
    "warm":  { "use": "value-to-colour", "in": { "Colours": 3, "Colour 1": "#2a6bff", "Colour 2": "#ffd23f", "Colour 3": "#ff5a36" } },
    "turn":  { "use": "lfo", "in": { "Speed": 0.05 } },
    "ring":  { "use": "circular-spread", "in": { "Count": 48 } },
    "paint": { "use": "fill-paint" },
    "dots":  { "use": "points" },
    "sheet": { "use": "renderer-2d", "in": { "Background": "#0b1026", "Transparent": false } },
    "look":  { "use": "preview" }
  },
  "wires": [
    "level.Output -> wide.Input",
    "level.Output -> thick.Input",
    "level.Output -> warm.Value",
    "wide.Output -> ring.Radius",
    "turn.Phase -> ring.Phase",
    "ring.Points -> dots.Points",
    "thick.Output -> dots.Size",
    "warm.Colour -> paint.Colour",
    "paint.Paint -> dots.Paint",
    "dots.Layer -> sheet.Layers",
    "sheet.Picture -> look.Picture"
  ] }
```

## Your own code between the nodes

When no node can draw it, use `three` (→ `Picture`) and say its pins in `Pins`. Do not write the code in this JSON: it is written with the skill *threejs-node*, with **the same pins**, and pasted into the node afterwards (double-click on it). Tell the person that. A picture computed for each pixel is the node `shader`: leave it empty, and wire only its `Picture`; its inputs come with its code, from the skill *shader-node*.

```json
{ "scene": "Birds over clouds",
  "nodes": {
    "clock":  { "use": "stopwatch" },
    "clouds": { "use": "noise-fx", "in": { "Scale": 3, "Colour A": "#16324f", "Colour B": "#e8c9a0" } },
    "round":  { "use": "lfo", "in": { "Speed": 0.04 } },
    "birds":  { "use": "three", "in": { "Space": "3D", "Pins": {
      "inputs": [ { "name": "Phase", "kind": "number", "value": 0, "min": 0, "max": 1 },
                  { "name": "Count", "kind": "number", "value": 120, "min": 1, "max": 500 } ],
      "outputs": [], "events": [] } } },
    "over":   { "use": "blend-fx", "in": { "Fader": 1 } },
    "look":   { "use": "preview" }
  },
  "wires": [
    "clock.Time -> clouds.Time",
    "round.Phase -> birds.Phase",
    "clouds.Picture -> over.Picture",
    "birds.Picture -> over.Picture 2",
    "over.Picture -> look.Picture"
  ] }
```
