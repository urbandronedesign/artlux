---
name: node-scenes
description: Writes a scene made of nodes for ArtLux Interactive - 3D, 2D and shader pictures built by wiring ready nodes, as in vvvv. The answer is one JSON text that the person pastes on the canvas. Use it when someone asks for a scene, a patch, a picture, an animation or a poster with nodes, wants to change nodes they have copied, or asks why their nodes show nothing.
---

# Scenes made of nodes (ArtLux Interactive)

The person pastes your answer on the canvas with Ctrl+V.

## What to answer

1. **One code block with the whole JSON.** Never a part, never "the rest stays the same".
2. After it, at most three short sentences: what one sees, and which value to change first. Use plain words.

Do not ask first when the wish is clear enough: choose, and say what you chose, and what no node can do.

## The form

```json
{ "scene": "Seven boxes",
  "nodes": {
    "row":   { "use": "linear-spread", "in": { "Count": 7, "Width": 1500 } },
    "shift": { "use": "linear-spread", "in": { "Count": 7, "Centre": 0.5, "Width": 1 } },
    "wave":  { "use": "lfo", "in": { "Speed": 0.3 } },
    "high":  { "use": "map-range", "in": { "Out Min": -150, "Out Max": 150 } },
    "place": { "use": "transform-3d" },
    "tint":  { "use": "from-hsl" },
    "skin":  { "use": "pbr-material" },
    "box":   { "use": "box", "in": { "Size X": 130, "Size Y": 130, "Size Z": 130 } },
    "eye":   { "use": "camera", "in": { "X": 500, "Y": 500, "Z": 1300 } },
    "view":  { "use": "renderer-3d", "in": { "Background": "#101820" } },
    "look":  { "use": "preview" }
  },
  "wires": [
    "row.Values -> place.Translate X",
    "shift.Values -> wave.Shift",
    "wave.Wave -> high.Input",
    "high.Output -> place.Translate Y",
    "shift.Values -> tint.Hue",
    "tint.Colour -> skin.Colour",
    "skin.Material -> box.Material",
    "place.Transform -> box.Transform",
    "box.Entity -> view.Scene",
    "eye.Camera -> view.Camera",
    "view.Picture -> look.Picture"
  ] }
```

- `"nodes"`: each node has a short id of your own (letters and digits), and `"use"`, a word from the table. `"in"` holds the values that are not as in the table. Leave out what stays as it is.
- `"wires"`: `"id.Output -> id.Input"`. Pins exactly as in the table: `Translate X`.
- No coordinates: the app places the nodes.
- **Every scene ends in a `preview`.** A `screen` only when the person asks for one; they choose which.

| Value | Written |
|---|---|
| number, switch, text | `0.5`, `true`, `"Hello"` |
| choice | one of its words: `"Front"` |
| colour | `"#ff8800"` |
| point | `{ "x": 0, "y": 200 }` |
| list | `[100, 200, 300]`, `["#ff0000", "#0000ff"]` |

## The ideas

1. **Numbers flow from left to right.** What makes numbers goes into what places things, that into what draws, and that into a renderer.
2. **A list on a pin makes copies.** 7 numbers on `Translate X`: 7 boxes. The longest list counts; a shorter one starts again from its first. At most 10000 copies. In the table, pins with `*` take a list. **Never write a node eight times:** give one node lists. A list on the `Colour` of a material or a paint gives each copy its own colour, but makes no copies: those come from the transform or the shape. The copies of a `group-3d` all look the same.
3. **3D:** shapes and lights give an *Entity* → `Scene` of `renderer-3d`. A *Material* goes into the shape, a *Camera* and *Effects* into the renderer. Without a light the renderer brings one; as soon as you wire one, only yours are there. **Metal, glass and shiny floors are black without a `skybox-light`**: wire one with nothing on its `Picture` (it has a room of its own), and a lamp too. Gold letters: `Metalness` 0.5 and a `directional-light` from the front with `Intensity` 2; a `spot-light` lights only a part. Most scenes come out too dark: `Intensity` 1 to 3; night is blue light, not little light. A camera at distance D sees about 0.8 D high and 1.5 D wide: D is twice as far as the farthest thing from the middle. A `quad` as background has as `Size` its distance from the camera, or one sees its edge.
4. **2D:** shapes and words give a *Layer* → `Layers` of `renderer-2d`. **The one whose node stands highest on the canvas is behind**, the lowest one in front. The colour of a shape is a *Paint*: `fill-paint`, `stroke`, `gradient-paint`.
5. **Pictures** go through shaders: each filter takes a `Picture` and gives one. A renderer, a film, an image and a shader all give a *Picture*. To put a picture into 3D use `quad` (it shows its true colours: no light touches it, it throws no shadow), into 2D use `draw-picture`.
6. **Units:** 1000 is the height of the picture, 0, 0 its middle. A wide picture goes from -889 to 889. A renderer takes the size of the screen it is wired to; its outputs `Width` and `Height` say how much there is to draw on (`Height` is 1000), so wire `Width` where a layout must also fit an upright screen. `Size` "Own" with `Width` and `Height` only for a picture of another shape. In **3D y goes up**, and z comes towards the one who looks: on a floor, `Y` of a grid or a ring goes into `Translate Z`. A shape stands around its own middle: lift it by half its height. In **2D y goes down**: the title at the top has a y below 0. **Words must fit:** a bold capital is nearly as wide as `Size`, so take `Size` at most 1600 divided by the number of letters. A floor is 40000 wide, or one sees its edge, and not darker than `#8a94a0`, or nothing on it is seen.
7. **Angles** are in degrees, also `Angle` of `circular-spread`: into `Rotation` it turns each copy outwards; for `Rotate Y` times -1. *Turns* go from 0 to 1 for once around: `Yaw`, `Pitch`, `Phase`, `Shift`, and the input of `sine`.
8. **Movement comes from an `lfo`.** `Speed` 0.1 is once in 10 seconds. `Phase` goes evenly from 0 to 1 and begins again: for turning and travelling. `Wave` goes softly up and down between 0 and 1. For other numbers put a `map-range` behind it: `Out Min`, `Out Max`. **Circling, each copy at its own place and speed** (planets): `Phase` of a slow `lfo`, `multiply` by a list of whole numbers (others jump), `add` a list from 0 to 1, then `sine` and `cosine`, each `multiply` by the list of distances, into `Translate X` and `Translate Z`.
9. **`Time` of a shader** wants seconds: a `stopwatch` gives them at `Time`, wired straight in. It starts by itself and never jumps back.
10. **One input takes one wire.** Only `Scene`, `Entities`, `Layers`, `Paint` of a shape and `Input` of `cons` take several (also `Places`, `Strength` of `push-away`; `Come To`, `Flee From`, `Obstacles`, `Others` of `flock`; `From`, `To` of `particle-system`; `Points` of `world-to-screen`; `Values` of `look-up`; `3D Scene`, `Puck UI` of `table`; `SDFs`, `Cutters`). An output may go to many inputs.

## The nodes

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

<!-- nodes: made by scripts/node-table.ts -->
**Time**
- `lfo` Speed=1 per second, Shift*=0 turns, Shape=Sine/Triangle/Square/Sawtooth → Wave, Phase. A soft wave between 0 and 1, for all that swings or breathes
- `damper` Input*=0, Time=0.5 s, Bounce=0, Kind=Number/Point/Colour/Angle → Output. Makes a sudden change soft: the output follows the input slowly
- `stopwatch` Speed=1 → Time. Counts the seconds since its block began

**Numbers**
- `map-range` Input*=0, In Min*=0, In Max*=1, Out Min*=0, Out Max*=1, Mode=Clamp/Float/Wrap/Mirror → Output. Changes one range of numbers into another
- `multiply` A*=1, B*=1 → Result
- `add` A*=0, B*=0 → Result
- `sine` Input*=0 turns → Output. A wave from -1 to 1
- `cosine` Input*=0 turns → Output. The same wave as Sine, a quarter of a turn earlier

**Lists**
- `linear-spread` Centre=0, Width=1000, Phase=0 turns, Count=10 → Values[]. A list of numbers with the same distance between them
- `random-spread` Centre=0, Width=1000, Seed=0, Count=10 → Values[]. A list of numbers by chance, to throw copies about
- `grid-spread` Columns=5, Rows=5, Width=1000, Height=800 → Points[], X[], Y[]. A list of places in rows and columns, around 0, 0
- `circular-spread` Count=12, Radius=300, Phase=0 turns, Part=1 → Points[], X[], Y[], Angle[]. A list of places on a circle, clockwise from the top
- `cons` Input<lists> → List[], Count. Makes one list of all that arrives

**Pictures**
- `image-file` File<file> → Picture. An image of the project
- `from-hsl` Hue*=0 turns, Saturation*=1, Lightness*=0.5 → Colour. Makes a colour from three numbers

**Pictures, Make**
- `noise-fx` Time=0 s, Scale=4, Detail=5 (1 to 8), Colour A=#000000, Colour B=#ffffff, Size=As the screen/Own → Picture. Soft clouds in two colours

**Pictures, Blur**
- `blur-fx` Picture<picture>, Strength=0.2 → Picture
- `glow-fx` Picture<picture>, Strength=0.3, From=0.6, Amount=1 → Picture. Lets the bright parts of a picture shine

**Mix**
- `blend-fx` Picture<picture>, Picture 2<picture>, Fader=0.5, Mode=Normal/Add/Multiply/Screen/Overlay/Difference/Lighten/Darken → Picture. Lays a second picture over the first one

**2D, Renderer**
- `renderer-2d` Layers<layers>, Background=#000000, Transparent=true, Size=As the screen/Own → Picture, Width, Height. Makes a picture of 2D drawings

**2D, Shapes** → Layer. All have: Transform*<transform>
- `rectangle` At*=0,0, Width*=300, Height*=200, Round*=0, Paint<paints>. A rectangle, with sharp or round corners
- `circle` At*=0,0, Radius*=100, Paint<paints>
- `line` From*=-150,0, To*=150,0, Paint<paints>. A straight line between two points
- `points` Points<list>, Size*=20, Paint<paints>. A dot at each point of a list
- `text-2d` At*=0,0, Text*="Text", Size*=80, Break*=0, Align=Middle/Left/Right, Paint<paints>, Font="", Bold=false, Italic=false. Words on the sheet, in one line or several
- `draw-picture` Picture<picture>, At*=0,0, Height*=400, Opacity*=1. A picture on the sheet: an image, a film, a shader or another Renderer

**2D, Paint** → Paint. All have: Opacity*=1
- `fill-paint` Colour*=#ffffff. Fills a shape with one colour
- `stroke` Colour*=#ffffff, Width*=6. Draws the outline of a shape
- `gradient-paint` From*=#ffffff, To*=#000000, Kind=Linear/Radial/Around, Angle=0°. Fills a shape with two colours that go softly into each other

**2D, Place**
- `transform-2d` At*=0,0, Rotation*=0°, Scale X*=1, Scale Y*=1, Translate X*=0, Translate Y*=0 → Transform. Says where a thing is, how large it is and how it is turned

**3D, Renderer**
- `renderer-3d` Scene<entities>, Camera<camera>, Effects<effects>, Background=#000000, Size=As the screen/Own → Picture, Width, Height. Makes a picture of a 3D scene

**3D, Shapes** → Entity. All have: Transform*<transform>
- `box` Size X*=200, Size Y*=200, Size Z*=200, Round*=0, Material<material>. A box, in a 3D scene
- `sphere` Radius*=100, Material<material>. A ball, in a 3D scene
- `plane` Width*=400, Height*=400, Facing=Up/Front, Material<material>. A flat rectangle: a ground or a wall
- `cylinder` Radius*=100, Top*=100, Height*=200, Material<material>. A cylinder or a cone
- `quad` Picture<picture>, Size*=400, Facing=Front/Up/Camera, Opacity*=1. A film or an image that stands in the 3D scene
- `text-3d` Text*="Text", Size*=100, Depth*=0, Material<material>. Words in the 3D scene, flat or thick

**3D, Group**
- `group-3d` Transform*<transform>, Entities<entities> → Entity. Puts things together, so that one Transform moves them all

**3D, Material**
- `pbr-material` Colour*=#cccccc, Metalness*=0, Roughness*=0.5, Opacity*=1, Glow*=#000000, Picture<picture>, Repeat=1 → Material. A surface as in the real world: metal, plastic, stone

**3D, Light** → Entity
- `directional-light` X*=200, Y*=600, Z*=400, Target X*=0, Target Y*=0, Target Z*=0, Shadow=true, Colour*=#ffffff, Intensity*=1. Light from far away, like the sun
- `spot-light` X*=200, Y*=600, Z*=400, Target X*=0, Target Y*=0, Target Z*=0, Angle*=40°, Softness*=0.3, Shadow=true, Colour*=#ffffff, Intensity*=1. A cone of light from its place towards the target
- `skybox-light` Picture<picture>, Intensity=1, Turn=0°, Background=false, Blur=0, Mix=0 (0 to 2). Light and reflections from a panorama, all around the scene

**3D, Camera**
- `camera` X=0, Y=300, Z=1200, Target X=0, Target Y=0, Target Z=0, Angle=45°, Flat=false → Camera. From where one looks at the scene, and to which place
- `orbit-camera` Yaw=0 turns, Pitch=0.05 turns (-0.25 to 0.25), Distance=1200, Target X=0, Target Y=0, Target Z=0, Angle=45° → Camera. A camera that goes around a target

**3D, Effects**
- `effects` Exposure=1, Bloom=0, Bloom From=0.8, Focus=0, Blur=0, Vignette=0, Grain=0, Contrast=1 (0 to 2), Saturation=1 (0 to 2) → Effects

**3D, Place**
- `transform-3d` At*=0,0, Rotate X*=0°, Rotate Y*=0°, Rotate Z*=0°, Scale X*=1, Scale Y*=1, Scale Z*=1, Translate X*=0, Translate Y*=0, Translate Z*=0 → Transform. Says where a thing stands in 3D, how large it is and how it is turned

**Outputs**
- `preview` Picture<picture> → Picture. Shows a picture on the canvas before it goes to a screen
- `screen` Picture<picture>, Output="" → nothing. A screen or a projector

**The other nodes**, only by name. Their pins stand in these files beside this one; read the file before you use one of them, and never guess a pin. You cannot read files? Then do it with the nodes above.
- `nodes-numbers.md`: timeline, animator, glide, actor, keys, wanderer, local-time, lerp, round, subtract, divide, modulo, power, absolute, formula, format-number, format-text, separate, get-slice, sum, sort, relations, look-up, nearest, table-file, puck, table-object, touches, person, tracking-picture
- `nodes-3d.md`: torus, capsule, path-3d, curve-3d, model-file, scatter, copy-to-points, move-points, flock, particle-system, colour-material, glass-material, point-light, ambient-light, fog, sea-3d, foam-ring, wake, foam-patch, world-to-screen, decompose
- `nodes-sdf.md`: sdf-sphere, sdf-box, sdf-cylinder, sdf-capsule, sdf-cone, sdf-torus, sdf-plane, sdf-shape, sdf-melt, sdf-cut, sdf-intersect, sdf-transform, sdf-repeat, sdf-ring, sdf-mirror, sdf-twist, sdf-bend, sdf-stretch, sdf-round, sdf-shell, sdf-displace, sdf-ripples, sdf-thing, sdf-slice, land, erode, biomes, world, world-point
- `nodes-2d.md`: arc, polygon, star, path, svg-file, qr-code, group-2d, mask-2d, soft, point-join, point-split, heading, push-away, make-room, sample-path
- `nodes-pictures.md`: video-file, film-info, picture-folder, fill, value-to-colour, transform-video, cells-fx, gradient-fx, checkerboard-fx, stripes-fx, plasma-fx, water-fx, halo-fx, colour-fx, levels-fx, map-colour-fx, invert-fx, threshold-fx, posterize-fx, key-fx, transform-fx, tiles-fx, mirror-fx, kaleidoscope-fx, twirl-fx, ripple-fx, displace-fx, directional-blur-fx, radial-blur-fx, edge-fx, sharpen-fx, drop-shadow-fx, pixelate-fx, led-panel-fx, grain-fx, vignette-fx, glitch-fx, mask-fx, dissolve-fx, wipe-fx, feedback-fx, table
- `nodes-sound.md`: wind-sound, water-sound, underwater-sound, turbine-sound, engine-sound, noise-sound, tone-sound, sound-place, pd-sound
- `more.md`: pucks and fingers, things that travel, SVG drawings, ForEach, and examples with light, a film and your own code

**A story, a quiz, a game, several visitors:** `experience.md` first (needs the app). **More than 15 nodes, or patches:** `readable.md`. **Maths in several steps:** `formula.md`.

**Whole scenes to begin from**, complete: read the one nearest to the wish, and change it.
- `recipes-water.md`: a lake cut open; platforms and a boat with white water; a shoal that flees
- `recipes-sdf.md`: shapes that melt or are cut; corals
- `recipes-land.md`: mountains, islands, seasons
- `recipes-particles.md`: snow, dust or plankton; a stream between two things
- `recipes-many.md`: a tree that grows with a puck; a forest, and a camera with two places
- `recipes-meadow.md`: flowers of several parts, each in its own colour, in the wind
- `recipes-puck.md`: a lens that shows another time; topics around a puck with a card; a ring of things and what each does with the others
- `recipes-words.md`: a sentence for each thing and what it does, beside the puck
- `recipes-table.md`: a chart, or texts, from a CSV file
- `recipes-light.md`: morning to night with a dial; light as in a photo
- `recipes-scenes.md`: a house, a room, a drawer: several scenes, chapters or projects in one
- `recipes-camera.md`: one camera from a map to a close view, without a cut; a view between two others
- `recipes-room.md`: a sensor board, a real lamp, a stone or thing on the table, NDI
- `recipes-people.md`: people on a floor
- `recipes-sound.md`: wind, sea, engine, turbine
- `ready-blocks.md`: blocks of the library for names, a finger and a puck in a 3D scene
- `from-picture.md`: from a sketch to a piece in steps, a good look, honest facts, usual mistakes, cost, own models
- `assets.md`: light files: how large pictures and models may be, how to ask for them, many copies, baking in Blender, when it is too heavy
<!-- end of nodes -->

## Their words, and what does it

| They say | Take |
|---|---|
| snow, dust, smoke, sparks, plankton, a stream from one to another | `particle-system` |
| a name, a ring or a line at a thing in 3D | `world-to-screen`; ready: "Point at it" |
| a finger touches a thing in 3D | "Tap a thing" |
| labels that do not lie on each other or under the puck | `make-room`; ready: "Words that make room", "Room for the puck" |
| it goes there, stands, comes back | `actor` |
| who eats, needs, pays whom | `relations`; ready: "Things and actions" (puck), "Streams between names", "Light on the partners" |
| the place or price that belongs to a name | `look-up` |
| sun, moon, evening | "Day and night" |
| zoom from a valley to a cell | "Way through scales" |
| see-through things stay sharp in a blur (not `glass-material`) | `Blur Clear` of `effects` |
| slow, too heavy, large files | "Make it fit" on the page Content (MCP: makeFit) |

Names in "" are blocks of the Library: `ready-blocks.md` says how they go together. A pasted scene cannot bring them.

## Models and pictures from outside

Before you ask for a model or a picture, and when a piece is slow: `assets.md`. **One shape many times is one node**, never 40. A picture of 2048 weighs 22 MB on the card, however small its jpg is: say the size you want.

## A person must be able to read it

Plan the parts first, then the nodes: 5 to 12 things as a visitor would name them ("Night sky", "The boat"), and what goes from one to the next. In a scene that is pasted, at most about 25 nodes; one that stands for a thing gets a `"name"`. More nodes: after the JSON, say for each part its ids and its name, "choose them, Ctrl+G". With the app or a script: `readable.md`.

## Nodes, or your own code?

The person changes nodes by hand; of own code they change only its inputs. **A recipe that fits comes first**: take it and change it. None comes near: **one** node of your own code for the drawing (`three` or a shader), with an input for each thing one may want to change, and nodes around it for the puck, the words and the logic.

## When the person brings their nodes

*Copy for an assistant* gives you their nodes in this form, what is wrong now, and what they want. Keep their ids and values, change what is needed, and answer with the **whole** scene again. Pasting adds nodes and never changes those that are there: tell them to delete the old ones first. Leave a `machine`, a `block:…` and a `{ "channel": … }` exactly as they are.

## Mistakes, and their repair

| Wrong | Right |
|---|---|
| `"box.Entity -> look.Picture"` | a renderer between them |
| `"colour.Colour -> dot.Paint"` | a `fill-paint` between them. In 3D: a `pbr-material` into `Material` |
| `"use": "text"`, `"group"`, `"mask"` | the word of the table: `text-2d`, `group-3d`, `mask-fx` |
| `X`, `Y`, `Position` or `Color` on a `box` | a `transform-3d` with `Translate X` into `Transform`; a material into `Material` |
| `lfo.Phase` into `Rotate Y`: nearly nothing turns | a `map-range` with `Out Max` 360, but none for `Yaw` and other turns |
| flat, dull, too dark | one lamp from the side (`Intensity` 2 to 3) and a weak one from the sky; `fog` in the colour of the `Background` |
| two wires into `Transform` | one node with both values, or a `group-3d` |

## What this is not for

States and what happens after what (*Automata*), another project of a show (*Show*), pages around a puck, blocks, *ForEach* and *Repeat*. Say so: an assistant connected to the app (MCP) can do it, or the person.

## Look once more before you answer

- Correct JSON: no comma at the end, no comments.
- Every `use` and every pin stands in the table, every id in the wires is a node, and every node is wired.
- The layers stand in the right order: background first.
- One thing is large or bright, all else is quieter; two or three colours of one family.
- No number, name or date that you made up: say which ones the person must check.
- For visitors: it lives with nobody there; a second person can do something; it is read from south, west or east, never north.
- Something moves.
