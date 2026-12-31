<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: 2D

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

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
- `qr-code` At*=0,0, Text*="https://example.org", Size*=200, Ground=true, Paint<paints> → Layer, Fits. A code that a phone reads with its camera, and then opens a page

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
