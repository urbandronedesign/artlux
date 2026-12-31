<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: Pictures, Outputs

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

**Pictures**
- `video-file` File<file> → Film. A film of the project
- `film-info` Film<file> → Length. How long a film is
- `image-file` File<file> → Picture. An image of the project
- `picture-folder` Index=0, By Name="", Other Folder<file>, Folder<file> → Picture, Name, Count. One picture out of a folder, by its number or its name
- `fill` Colour=#000000 → Picture. A picture of one plain colour, for a screen
- `value-to-colour` Value*=0, Colours=2 (2 to 5), Colour 1=#000000, Colour 2=#ffffff, Colour 3=#ffffff, Colour 4=#ffffff, Colour 5=#ffffff, Loop=false → Colour. Changes a number into a colour of a small palette
- `from-hsl` Hue*=0 turns, Saturation*=1, Lightness*=0.5 → Colour. Makes a colour from three numbers
- `transform-video` Picture<picture>, Transform<transform> → Picture. Moves, turns and sizes a picture on its screen

**Pictures, Make** → Picture. All have: Size=As the screen/Own
- `noise-fx` Time=0 s, Scale=4, Detail=5 (1 to 8), Colour A=#000000, Colour B=#ffffff. Soft clouds in two colours
- `cells-fx` Time=0 s, Scale=8, Edge=0.1, Colour A=#000000, Colour B=#ffffff
- `gradient-fx` From=#000000, To=#ffffff, Kind=Linear/Radial/Around, Angle=0°
- `checkerboard-fx` Count=8, Colour A=#000000, Colour B=#ffffff
- `stripes-fx` Count=10, Phase=0 turns, Angle=0°, Soft=0, Colour A=#000000, Colour B=#ffffff. Stripes in two colours, sharp or soft
- `plasma-fx` Time=0 s, Scale=3, Colour A=#1a33e6, Colour B=#e61a80, Colour C=#ffcc4d. Three colours that flow into each other
- `water-fx` Time=0 s, Scale=4, Bright=1, Colour=#005980. Light on moving water
- `halo-fx` At=0,0, Radius=250, Thickness=20, Soft=150, Colour=#ffcc73. A ring of light, with nothing behind it

**Pictures, Colour** → Picture. All have: Picture<picture>
- `colour-fx` Brightness=0, Contrast=1 (0 to 3), Saturation=1 (0 to 3), Hue=0 turns
- `levels-fx` Black=0, White=1, Middle=1 (0.1 to 5)
- `map-colour-fx` Dark=#000000, Bright=#ffffff, Amount=1
- `invert-fx` Amount=1
- `threshold-fx` Level=0.5, Soft=0.02
- `posterize-fx` Steps=4 (2 to 32), Kind=Each colour/Brightness
- `key-fx` Colour=#00ff00, Range=0.3, Soft=0.1

**Pictures, Shape** → Picture. All have: Picture<picture>
- `transform-fx` X=0, Y=0, Zoom=1, Turn=0°, Outside=Empty/Repeat/Mirror
- `tiles-fx` Columns=3, Rows=3, Shift=0, Mirror=false, Gap=0
- `mirror-fx` Angle=0°, At=0,0, Both Ways=false
- `kaleidoscope-fx` Slices=6 (1 to 64), Turn=0 turns, Zoom=1
- `twirl-fx` Turn=0.25 turns, Radius=500, At=0,0
- `ripple-fx` Phase=0 turns, Height=15, Length=120, At=0,0
- `displace-fx` Map<picture>, X=100, Y=100

**Pictures, Blur** → Picture. All have: Picture<picture>
- `blur-fx` Strength=0.2
- `directional-blur-fx` Length=100, Angle=0°
- `radial-blur-fx` Strength=0.2, Kind=Zoom/Turn, At=0,0
- `glow-fx` Strength=0.3, From=0.6, Amount=1. Lets the bright parts of a picture shine

**Pictures, Edges** → Picture. All have: Picture<picture>
- `edge-fx` Width=2, Amount=1. Draws the edges in a picture as lines
- `sharpen-fx` Strength=2 (0 to 5), Radius=6 (0.5 to 20)
- `drop-shadow-fx` Shadow At=15,15, Blur=15, Opacity=0.6, Colour=#000000

**Pictures, Look** → Picture. All have: Picture<picture>
- `pixelate-fx` Count=40. Makes a picture of large pixels
- `led-panel-fx` Count=48, Size=0.8, Shape=Round/Square, Colour=#080808
- `grain-fx` Time=0 s, Amount=0.6, Size=4 (0.5 to 50), Coloured=0
- `vignette-fx` Amount=0.8, From=0.4, Colour=#000000
- `glitch-fx` Time=0 s, Strength=0.5, Count=24. Breaks a picture like a bad signal

**Mix** → Picture. All have: Picture<picture>
- `blend-fx` Picture 2<picture>, Fader=0.5, Mode=Normal/Add/Multiply/Screen/Overlay/Difference/Lighten/Darken. Lays a second picture over the first one
- `mask-fx` Mask<picture>, Invert=false
- `dissolve-fx` Picture 2<picture>, Fader=0.5, Scale=6, Soft=0.1
- `wipe-fx` Picture 2<picture>, Fader=0.5, Kind=Line/Circle/Blinds/Clock, Angle=0°, Soft=0.02, Count=8

**Pictures, In time**
- `feedback-fx` Picture<picture>, Stay=0.95, Zoom=1.01 (0.5 to 2), Turn=0° → Picture

**Outputs**
- `preview` Picture<picture> → Picture. Shows a picture on the canvas before it goes to a screen
- `screen` Picture<picture>, Output="" → nothing. A screen or a projector
- `table` Background<picture>, 3D Scene<pictures>, Puck UI<pictures>, Output="" → nothing
