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
- `timeline` Start<event>, Film 1<file>, Film 2<file>, Ends After=0 s, Volume=1, Length=10000 ms, Loop=false, Sound=false → Picture, Position, Level
- `animator` Play<event>, Delay=0 s, Seconds=1 s, Mode=Go/Go and come back/Repeat, Easing=Straight/Soft/Soft start/Soft end/Overshoot/Bounce → Value. Goes once from 0 to 1 when Play arrives
- `glide` Target=0, Seconds=2 s, Seconds Back=0 s → Value, Moving. Goes to a number in a given time, with a soft start and a soft end
- `actor` From*<transform>, To*<transform>, Go*=false, Start<event>, Speed*=400, Stop Short*=0, Rhythm=0.3, Stay=2 s, Speed Back*=0, Soft=0.6 s, Turn Time=0.8 s, Arc*=0, Ground<transform>, Heights<list>, Seed=1, Looks=Front/Back/Left/Right, Upright=true → Transform, Way, At Home, On The Way, There
- `keys` Position*=0, Places="0, 0.5, 1", Values="0, 1, 0", Between=Soft/Straight/Steps, Zoom=false → Value
- `lfo` Speed=1 per second, Shift*=0 turns, Shape=Sine/Triangle/Square/Sawtooth → Wave, Phase. A soft wave between 0 and 1, for all that swings or breathes
- `damper` Input*=0, Time=0.5 s, Bounce=0, Kind=Number/Point/Colour/Angle → Output. Makes a sudden change soft: the output follows the input slowly
- `wanderer` Speed=0.3 per second, Centre=0, Width=100, Count=1, Seed=0 → Value, Points[]
- `stopwatch` Speed=1 → Time. Counts the seconds since its block began
- `local-time` → Hours, Minutes, Seconds, Day, Time, Date, Year, Month, Day Of Month. The clock of this PC

**Numbers**
- `map-range` Input*=0, In Min*=0, In Max*=1, Out Min*=0, Out Max*=1, Mode=Clamp/Float/Wrap/Mirror → Output. Changes one range of numbers into another
- `lerp` A*=0, B*=1, Amount*=0.5, Kind=Number/Colour/Point → Result
- `round` Input*=0, Step*=1, Mode=Nearest/Down/Up → Output. Goes to the nearest step
- `multiply` A*=1, B*=1 → Result
- `add` A*=0, B*=0 → Result
- `subtract` A*=0, B*=0 → Result
- `divide` A*=1, B*=1 → Result. A divided by B
- `modulo` A*=0, B*=1 → Result. What is left of A after whole steps of B
- `power` A*=1, B*=2 → Result. A to the power of B
- `absolute` Input*=0 → Output. The number without its minus sign: -3 becomes 3
- `sine` Input*=0 turns → Output. A wave from -1 to 1
- `cosine` Input*=0 turns → Output. The same wave as Sine, a quarter of a turn earlier
- `formula` A*=0, B*=0, C*=0, D*=0, Formula="A + B" → Result. One line of maths with A, B, C and D, such as if(A > B, A * 2, floor(C))

**Numbers, Words**
- `format-number` Value*=0, Decimals*=0 (0 to 10), Digits*=1 (1 to 20), Before*="", After*="" → Text. Writes a number as a text
- `format-text` Text*="{A} {B}", A*="", B*="", C*="", D*="" → Result. Puts words and numbers into one text, such as "3 of 7 found"
- `separate` Text*="", Separator="" → Parts[], Count. Cuts a text into a list: one item for each line, or at each comma

**Lists**
- `linear-spread` Centre=0, Width=1000, Phase=0 turns, Count=10 → Values[]. A list of numbers with the same distance between them
- `random-spread` Centre=0, Width=1000, Seed=0, Count=10 → Values[]. A list of numbers by chance, to throw copies about
- `grid-spread` Columns=5, Rows=5, Width=1000, Height=800 → Points[], X[], Y[]. A list of places in rows and columns, around 0, 0
- `circular-spread` Count=12, Radius=300, Phase=0 turns, Part=1 → Points[], X[], Y[], Angle[]. A list of places on a circle, clockwise from the top
- `cons` Input<lists> → List[], Count. Makes one list of all that arrives

**Lists, take**
- `get-slice` List<list>, Index*=0, Kind=Number/Text/Switch/Colour/Point/Transform → Value, Count. Takes one thing from a list
- `sum` Input<lists> → Sum, Count, Average, Smallest, Largest, Smallest At, Largest At. Adds up all numbers of a list, or of several wires
- `sort` List<list>, By<list>, Order=Smallest first/Largest first/Turn round → List[], Index[], Count. Puts a list in order: numbers by size, words from A to Z
- `relations` Table*="# who | action /…", Who="", Action*="", When*="", There*="", Only*="", Not Now=Left out/Keep the place, Side=Both/Who does it/Done to Who → Partners[], Way[], From[], To[], Does[], Class[], Now[], Only When[], Count, Actions[], Later[], Things[]
- `look-up` Keys*="", Values<lists>, Look For*="", Kind=Transform/Point/Number/Text/Colour/Switch → Value, Index, Found. From a name to what belongs to it: its place, its text, its colour
- `nearest` At*=0,0, Places*=0,0, Names*="", Reach=100 → Name, Index, Place, Distance, Found. On which thing the puck stands: the nearest of several places, and its name

**Numbers, Data**
- `table-file` Row=0, Is="", Other File<file>, File<file>, Columns="", May Be Missing="", Give=All rows/One row, Only Where="", Sort By="" → Count. A table of the project, saved as CSV by Excel or another program

**Input, On the table**
- `puck` Which=This one/1/2/3, Units=Millimetres/Picture → Here, At, Angle, Turns, Waiting. Where a puck is and how it is turned
- `table-object` Object="", Units=Millimetres/Picture → Here, At, Angle, Turns, Moving, Near

**Input, Touch**
- `touches` Where="Table", Units=Millimetres/Picture, Hold Seconds=0.6 s → Count, At, Points[], Direction, Id[], State[], Start[], Move[], Speed[], Duration[]. All fingers on the table or on a touch screen, also those on a button

**Tracking, Who is there**
- `person` Place*=0, Where="", Choose=Place/Number/Nearest → Here, At, Transform, Direction, Speed, Duration, Number, Distance

**Tracking, To see**

**Pictures**
- `video-file` File<file> → Film. A film of the project
- `film-info` Film<file> → Length. How long a film is
- `image-file` File<file> → Picture. An image of the project
- `fill` Colour=#000000 → Picture. A picture of one plain colour, for a screen
- `value-to-colour` Value*=0, Colours=2 (2 to 5), Colour 1=#000000, Colour 2=#ffffff, Colour 3=#ffffff, Colour 4=#ffffff, Colour 5=#ffffff, Loop=false → Colour. Changes a number into a colour of a small palette
- `from-hsl` Hue*=0 turns, Saturation*=1, Lightness*=0.5 → Colour. Makes a colour from three numbers
- `transform-video` Picture<picture>, Transform<transform> → Picture. Moves, turns and sizes a picture on its screen

**Pictures, Make** → Picture. All have: Size=As the screen/Own
- `noise-fx` Time=0 s, Scale=4, Detail=5 (1 to 8), Colour A=#000000, Colour B=#ffffff. Soft clouds in two colours
- `gradient-fx` From=#000000, To=#ffffff, Kind=Linear/Radial/Around, Angle=0°
- `stripes-fx` Count=10, Phase=0 turns, Angle=0°, Soft=0, Colour A=#000000, Colour B=#ffffff. Stripes in two colours, sharp or soft
- `plasma-fx` Time=0 s, Scale=3, Colour A=#1a33e6, Colour B=#e61a80, Colour C=#ffcc4d. Three colours that flow into each other
- `water-fx` Time=0 s, Scale=4, Bright=1, Colour=#005980. Light on moving water

**Pictures, Colour** → Picture. All have: Picture<picture>
- `colour-fx` Brightness=0, Contrast=1 (0 to 3), Saturation=1 (0 to 3), Hue=0 turns
- `map-colour-fx` Dark=#000000, Bright=#ffffff, Amount=1
- `invert-fx` Amount=1
- `key-fx` Colour=#00ff00, Range=0.3, Soft=0.1

**Pictures, Shape** → Picture. All have: Picture<picture>
- `transform-fx` X=0, Y=0, Zoom=1, Turn=0°, Outside=Empty/Repeat/Mirror
- `tiles-fx` Columns=3, Rows=3, Shift=0, Mirror=false, Gap=0
- `mirror-fx` Angle=0°, At=0,0, Both Ways=false
- `kaleidoscope-fx` Slices=6 (1 to 64), Turn=0 turns, Zoom=1
- `ripple-fx` Phase=0 turns, Height=15, Length=120, At=0,0
- `displace-fx` Map<picture>, X=100, Y=100

**Pictures, Blur**
- `blur-fx` Picture<picture>, Strength=0.2 → Picture
- `glow-fx` Picture<picture>, Strength=0.3, From=0.6, Amount=1 → Picture. Lets the bright parts of a picture shine

**Pictures, Edges**
- `edge-fx` Picture<picture>, Width=2, Amount=1 → Picture. Draws the edges in a picture as lines

**Pictures, Look** → Picture. All have: Picture<picture>
- `pixelate-fx` Count=40. Makes a picture of large pixels
- `grain-fx` Time=0 s, Amount=0.6, Size=4 (0.5 to 50), Coloured=0
- `vignette-fx` Amount=0.8, From=0.4, Colour=#000000
- `glitch-fx` Time=0 s, Strength=0.5, Count=24. Breaks a picture like a bad signal

**Mix**
- `blend-fx` Picture<picture>, Picture 2<picture>, Fader=0.5, Mode=Normal/Add/Multiply/Screen/Overlay/Difference/Lighten/Darken → Picture. Lays a second picture over the first one
- `mask-fx` Picture<picture>, Mask<picture>, Invert=false → Picture

**Pictures, In time**
- `feedback-fx` Picture<picture>, Stay=0.95, Zoom=1.01 (0.5 to 2), Turn=0° → Picture

**Sound, Made sounds**

**Sound, Place**

**Sound, Your own**

**2D, Renderer**
- `renderer-2d` Layers<layers>, Background=#000000, Transparent=true, Size=As the screen/Own → Picture, Width, Height. Makes a picture of 2D drawings

**2D, Shapes**. All have: Transform*<transform>
- `rectangle` At*=0,0, Width*=300, Height*=200, Round*=0, Paint<paints> → Layer. A rectangle, with sharp or round corners
- `circle` At*=0,0, Radius*=100, Paint<paints> → Layer
- `arc` At*=0,0, Radius*=200, Inside*=150, From*=0 turns, To*=0.75 turns, Paint<paints> → Layer. A part of a ring, or a slice of a pie, clockwise from the top
- `line` From*=-150,0, To*=150,0, Paint<paints> → Layer. A straight line between two points
- `polygon` Points<list>, Closed=true, Smooth=0, Paint<paints> → Layer. A shape through a list of points, with corners or as a curve
- `star` At*=0,0, Radius*=150, Inside*=0.5, Spikes=5, Paint<paints> → Layer. A star, or a regular shape: Inside 1 and 3 spikes is a triangle
- `points` Points<list>, Size*=20, Paint<paints> → Layer. A dot at each point of a list
- `path` SVG Path="M-100 0 C-50 -10…", Part=1, Paint<paints> → Layer. A shape from a drawing program, as an SVG path
- `svg-file` Part Name="", Size*=400, Part=1, Colour*<colour>, Opacity*=1, File<file> → Layer, Names[], Width, Height. A drawing from a drawing program, an SVG file
- `text-2d` At*=0,0, Text*="Text", Size*=80, Break*=0, Align=Middle/Left/Right, Paint<paints>, Font="", Bold=false, Italic=false → Layer. Words on the sheet, in one line or several
- `draw-picture` Picture<picture>, At*=0,0, Height*=400, Opacity*=1 → Layer. A picture on the sheet: an image, a film, a shader or another Renderer

**2D, Group**
- `group-2d` Transform*<transform>, Layers<layers>, Opacity=1 → Layer. Puts drawings over each other, so that one Transform moves them all
- `mask-2d` Layers<layers>, Mask<layer>, Invert=false → Layer. Shows drawings only inside of another shape

**2D, Paint** → Paint
- `fill-paint` Colour*=#ffffff, Opacity*=1. Fills a shape with one colour
- `stroke` Colour*=#ffffff, Width*=6, Opacity*=1. Draws the outline of a shape
- `gradient-paint` From*=#ffffff, To*=#000000, Kind=Linear/Radial/Around, Angle=0°, Opacity*=1. Fills a shape with two colours that go softly into each other
- `soft` Paint<paint>, Blur=0, Glow=0, Shadow=0. Makes a paint soft, lets it glow, or gives it a shadow

**2D, Place**
- `transform-2d` At*=0,0, Rotation*=0°, Scale X*=1, Scale Y*=1, Translate X*=0, Translate Y*=0 → Transform. Says where a thing is, how large it is and how it is turned
- `point-join` X*=0, Y*=0 → Point. Makes a point from X and Y
- `point-split` Point*=0,0 → X, Y. The X and the Y of a point, or of each point of a list
- `heading` Points*=0,0, Smooth=0.15 s (0 to 10), Looks=Right/Down/Left/Up, Upright=true → Transform, Angle. Turns each thing so that it looks where it goes
- `push-away` Points*=0,0, Places<points>, Radius*=120, Strength=1, Soft=0.5 → Points, Angle, Near. Points make room for a puck or a finger, and come back behind it
- `make-room` At*=0,0, Radius*=50, Text*="", Size*=30, Break=0, Keep Clear*=0,0, Clear Radius*=0, Angle=0°, Ratio=1.7777777777777777, Time=0.4 s → At, Free, Width, Height
- `sample-path` SVG Path="M-100 0 C-50 -10…", Part*=0, Loop=true, Closed=false, Transform<transform> → Points, Angle, Length

**3D, Renderer**
- `renderer-3d` Scene<entities>, Camera<camera>, Effects<effects>, Background=#000000, Size=As the screen/Own → Picture, Width, Height. Makes a picture of a 3D scene

**3D, Shapes** → Entity. All have: Transform*<transform>
- `box` Size X*=200, Size Y*=200, Size Z*=200, Round*=0, Material<material>. A box, in a 3D scene
- `sphere` Radius*=100, Material<material>. A ball, in a 3D scene
- `plane` Width*=400, Height*=400, Facing=Up/Front, Material<material>. A flat rectangle: a ground or a wall
- `cylinder` Radius*=100, Top*=100, Height*=200, Material<material>. A cylinder or a cone
- `torus` Radius*=100, Thickness*=50, Material<material>. A ring with a round tube, like a tyre
- `capsule` Radius*=60, Length*=160, Material<material>. A cylinder with round ends
- `quad` Picture<picture>, Size*=400, Facing=Front/Up/Camera, Opacity*=1. A film or an image that stands in the 3D scene
- `text-3d` Text*="Text", Size*=100, Depth*=0, Material<material>. Words in the 3D scene, flat or thick
- `path-3d` SVG Path*="M0 -100 C40 -40 …", Size*=0, Depth*=30, Material<material>. A shape from an SVG path, in a 3D scene: flat, or thick like a plate
- `curve-3d` X*=0, Y*=0, Z*=0, Thickness=6, Closed=false, Part=1, Material<material>. A smooth line through places, as a tube
- `model-file` Size*=0, Time=0 s, File<file>, Animation="". A 3D model of the project, a glb file

**3D, Group**
- `group-3d` Transform*<transform>, Entities<entities> → Entity. Puts things together, so that one Transform moves them all

**3D, Points**
- `scatter` Entities<entities>, Count=100, Seed=0, Distance=0, Slope=180° → Points, Found, X, Y, Z
- `copy-to-points` Transform*<transform>, Entities<entities>, Points*<points>, Size*=1, Random Size=0, Turn*=0°, Random Turn=0, Upright=false → Entity
- `move-points` Points*<points>, Move=Wind/Wave/Noise/Swirl, Amount=20, Speed=1, Scale=400, Time=0 s → Points. Moves points: wind, a wave, a swarm, or away from a finger
- `flock` Count=100, Length=60, Speed=200, Body=Fish/Eel/Stiff, Size X=1200, Size Y=500, Size Z=600, Together=0.5, Apart=0.5, Same Way=0.5, Come To<transforms>, Come=1, Flee From<transforms> → Points, Scared, Arrived, Restarts. A group that swims or flies together, like fish or birds
- `particle-system` From<transforms>, To<transforms>, Count=500, Life=8 s, Burst<event>, Burst Count=50, Speed=10, Drift X=0, Drift Y=0, Drift Z=0, Turbulence=20, Size=6, Colour*=#ffffff, Opacity=0.7, Density=1 → Entity, Points, Bursts

**3D, Material** → Material
- `colour-material` Colour*=#ffffff, Opacity*=1
- `pbr-material` Colour*=#cccccc, Metalness*=0, Roughness*=0.5, Opacity*=1, Glow*=#000000, Picture<picture>, Repeat=1. A surface as in the real world: metal, plastic, stone
- `glass-material` Colour*=#ffffff, Roughness*=0, Bend=1.5 (1 to 2.33), Thickness=50. Glass or water: one sees through it, bent

**3D, Light** → Entity
- `directional-light` X*=200, Y*=600, Z*=400, Target X*=0, Target Y*=0, Target Z*=0, Shadow=true, Colour*=#ffffff, Intensity*=1. Light from far away, like the sun
- `point-light` X*=200, Y*=600, Z*=400, Radius*=1500, Colour*=#ffffff, Intensity*=1. Light from one place in all directions, like a bulb
- `spot-light` X*=200, Y*=600, Z*=400, Target X*=0, Target Y*=0, Target Z*=0, Angle*=40°, Softness*=0.3, Shadow=true, Colour*=#ffffff, Intensity*=1. A cone of light from its place towards the target
- `ambient-light` Sky=#ffffff, Ground=#666680, Intensity=0.6. The same light everywhere, without shadows
- `skybox-light` Picture<picture>, Intensity=1, Turn=0°, Background=false, Blur=0, Mix=0 (0 to 2). Light and reflections from a panorama, all around the scene
- `fog` Colour=#000000, Near=800, Far=3000. Things far away fade into one colour

**3D, Water**
- `sea-3d` Look=Real/Drawn, Level=0, Wave Height=30, Scale=300, Time=0 s, Colour=#366966, Deep=#0d2b33, Clear=500, Richness=1, Cut=0, Line Width=8, Bend=1 (0 to 4), Rays=0.5, Light Net=0.5, Places<transforms> → Entity, Afloat[]

**3D, Camera**
- `camera` X=0, Y=300, Z=1200, Target X=0, Target Y=0, Target Z=0, Angle=45°, Flat=false → Camera. From where one looks at the scene, and to which place
- `orbit-camera` Yaw=0 turns, Pitch=0.05 turns (-0.25 to 0.25), Distance=1200, Target X=0, Target Y=0, Target Z=0, Angle=45° → Camera. A camera that goes around a target
- `world-to-screen` Points<transforms>, Camera<camera>, Ratio=1.7778 → At[], Seen[], Scale[], Distance[]

**3D, Effects**
- `effects` Exposure=1, Bloom=0, Bloom From=0.8, Focus=0, Blur=0, Vignette=0, Grain=0, Contrast=1 (0 to 2), Saturation=1 (0 to 2) → Effects

**3D, Place**
- `transform-3d` At*=0,0, Rotate X*=0°, Rotate Y*=0°, Rotate Z*=0°, Scale X*=1, Scale Y*=1, Scale Z*=1, Translate X*=0, Translate Y*=0, Translate Z*=0 → Transform. Says where a thing stands in 3D, how large it is and how it is turned
- `decompose` Transform*<transform> → X, Y, Z, Point, Rotate X, Rotate Y, Rotate Z, Scale X, Scale Y, Scale Z, Found. The numbers inside a Transform: where it is, how it is turned and how large

**SDF, Shapes** → SDF. All have: Transform*<transform>, Colour*=#ffffff
- `sdf-sphere` Radius*=100. A ball that can melt into others
- `sdf-box` Size X*=200, Size Y*=200, Size Z*=200, Round*=0. A box that can melt, cut and be bent
- `sdf-capsule` Radius*=60, Length*=160. A stick with round ends: arms, branches, bones

**SDF, Put Together**
- `sdf-melt` SDFs<sdfs>, Softness=60 → SDF. Lets shapes run into each other, with their colours
- `sdf-cut` SDF<sdf>, Cutters<sdfs>, Softness=8 → SDF. Takes shapes away from another: holes, bites, a cut through the middle

**SDF, Bend Space**
- `sdf-ring` SDF<sdf>, Count=8, Radius=200 → SDF. Repeats a shape in a circle: petals, spokes, a ring of stones

**SDF, Skin**

**SDF, Show**
- `sdf-thing` SDFs<sdfs>, Transform*<transform>, Material<material> → Entity. Puts SDF shapes into a normal 3D scene, with its light, shadow, fog and Sea

**SDF, World**
- `land` Kind=Mountains/Hills/Islands/Dunes/Canyon, Seed=1, Size=4000, Height=1 (0 to 3) → Land
- `world` Land<land>, Haze=0.5 → Entity. Shows a land in a 3D scene, as far as one sees

**Outputs**
- `preview` Picture<picture> → Picture. Shows a picture on the canvas before it goes to a screen
- `screen` Picture<picture>, Output="" → nothing. A screen or a projector
- `table` Background<picture>, 3D Scene<pictures>, Puck UI<pictures>, Output="" → nothing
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

## Light files

On the graphics card a picture is never packed: width x height x 4 x 1.33 bytes. **A small jpg says nothing about it**: 0.3 MB on the disk can be 45 MB there. In the memory the pictures weigh the most. What each image costs is drawings and triangles: *Many copies*.

| It is seen this large | Enough | One picture weighs | A model with 5 of them |
|---|---|---|---|
| up to 170 px | 256 | 0.3 MB | 1.7 MB |
| up to 340 px | 512 | 1.4 MB | 7 MB |
| up to 680 px | 1024 | 5.6 MB | 28 MB |
| up to 1360 px | 2048 | 22 MB | 112 MB |
| all of a 4K table | 4096 | 89 MB | 447 MB |

All pictures of a piece together: **below 300 MB**; a large scene below 600 MB.

**How large is a model?** `model-file` without `Size` is as large as it was made: **1 m in the file is 1000 units**, and that is the whole height of the picture. So a boat of 8 m is a giant. Give `Size`, its longest side in units, to each model that is not made for this scene; several models that must fit each other: `Size` = metres x one number for all.

1. **Not larger than it is seen**, in the nearest view that the camera ever takes.
2. **Families share.** One sheet for all birds; near and far version use the same picture; copies come from one model (`copy-to-points`, `flock`, a list on a transform), never one file for each copy.
3. **Few pictures for each model.** Roughness, metal and shade lie in one picture. No normal map on a small thing. Transparency only where one sees through: leaves, not a stone.
4. **A light version for far away**, the full one only near: *Many copies*.
5. **What no node shows goes out of the project.**
6. **Nothing new in the middle of a move.** What comes later is wired from the beginning, with `Enabled` off, or `Opacity` 0 when it fades in: the app makes it ready for the card beforehand, while nothing else is to do. No tricks are needed. Only your own code is not made ready: it loads all in `make`. Do not switch lamps or shadows on and off: `Intensity` goes to 0.
7. **2D pictures that change are sent again whole**: rings, cards, words. Keep what moves small, and apart from what stands still.

## Many copies

**One shape many times is one node, never many nodes.** One node with a list, or `copy-to-points`, is one drawing for each piece of the model, also for thousands.

- **Places, turns, sizes:** lists on one `transform-3d`. **A colour for each:** a list on `Colour` of the one material. On a surface: `scatter` and `copy-to-points`. What swims or flies: `flock` and `copy-to-points`.
- **A thing of several parts,** such as a flower with stem and head: first a `group-3d` of the parts, then one `copy-to-points` of the group. Parts that are scattered one by one never meet.
- **Several nodes** are drawn together by themselves only with the same shape **and** the same material node. These stay apart: a material of its own for each, a list of colours, `Opacity` below 1, a `shader-material`, bones, a flock. A `model-file` with a material wired in stays apart too.
- Bones: all copies of one node move in step.

**Nothing is worked out while nobody sees it.** A number that changes in each image makes all places behind it anew. Put a `choose` (*Switch*, Kind "Number") before them: `Input 1` a fixed number, `Input 2` the moving one, `Which` from `Above` of a `threshold` that knows whether the camera is near. `Enabled` off alone does not stop the numbers.

**A light and a full model.** Two `model-file` at the same place. The number that moves the camera goes into a `threshold`, with some `Margin` against flicker: `Above` to `Enabled` of the full one, and through a `not` to `Enabled` of the light one. Both are closed shapes, without holes, with the same outline and colours. Rule: a thing 200 px large needs about 2,000 triangles, not 50,000. More triangles than pixels are never seen.

## Ask for a model

Say the sizes in the request, to a person, a library or an AI that makes models. Change the numbers:

> A gull with open wings, as one .glb. It is seen 200 pixels large. At most 2,000 triangles. One material with one colour picture of 512 x 512, roughness as a number, no normal map, no transparency. y is up, it looks along +X, the middle of the body at 0. The parts have names. No Draco, no KTX2.

For a family: "all six birds use the same picture of 1024 x 1024". For a hero that fills the table: up to 50,000 triangles, colour and normal of 2048. Look at the file when it comes: `look` with `"at": ["assets/gull.glb"]` says triangles, weight, and what is enough.

## Too heavy

1. **Measure.** `look` with `"at": ["assets"]` gives the sum, the five heaviest, what is too large, nodes that go nowhere, and files that no node uses. `check` says the sum. No tools? Ask the person for the width and height of each picture, and use the table above.
2. **Tidy up:** take away nodes that go nowhere. That makes the project clear, not faster: they are never on the card. Ask before you take away what one sees.
3. **One node for all copies**, when several nodes show the same thing: *Many copies*. `look` and `check` count the drawings, and say which nodes to join (`makeOne`).
4. **The heaviest file:** tell the author its name and the size that is enough: "gull.glb: pictures of 512 instead of 2048, 7 MB instead of 112 MB". In the app, propose `{"do":"makeFit","file":"assets/gull.glb","size":512}`: smaller pictures, and the original stays. Elsewhere only the author can do it, so never say it is done. Files are taken out on the page *Content*.
5. **A scene that is not seen:** put it in a block with an input named *Awake* (switch, on). Off: nothing in it is worked out, its outputs stay, its pictures stay prepared. Wire it from the number that fades the scene in, through a `threshold` (Limit 0.001).
6. **Still too slow, and the sum is small?** Then it is no matter of files: drawings, triangles, shadows (each lamp with `Shadow` draws all of it once more), second renderers, blur (see "What it costs").

**Your last message holds all of this, and is no announcement of it:** the sum before and now; each file that the author must save again, with its size ("gull.glb: pictures of 512") and the sum after that; files that no node uses.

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
