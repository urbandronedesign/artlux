<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: 3D

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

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
- `foam-ring` Transform*<transform>, Radius*=50, Width*=30, Streak*=150, Amount*=0.8 → Entity. White water around what stands in a Sea: a pile, a rock, a pier
- `wake` Transform*<transform>, Length*=600, Width*=80, Amount*=0.8 → Entity. The white track of a boat on a Sea
- `foam-patch` Transform*<transform>, Size X*=300, Size Z*=200, Amount*=0.6 → Entity. Foam that floats on a Sea as a patch with a torn edge

**3D, Camera**
- `camera` X=0, Y=300, Z=1200, Target X=0, Target Y=0, Target Z=0, Angle=45°, Flat=false → Camera. From where one looks at the scene, and to which place
- `orbit-camera` Yaw=0 turns, Pitch=0.05 turns (-0.25 to 0.25), Distance=1200, Target X=0, Target Y=0, Target Z=0, Angle=45° → Camera. A camera that goes around a target
- `world-to-screen` Points<transforms>, Camera<camera>, Ratio=1.7778 → At[], Seen[], Scale[], Distance[]

**3D, Effects**
- `effects` Exposure=1, Bloom=0, Bloom From=0.8, Focus=0, Blur=0, Vignette=0, Grain=0, Contrast=1 (0 to 2), Saturation=1 (0 to 2) → Effects

**3D, Place**
- `transform-3d` At*=0,0, Rotate X*=0°, Rotate Y*=0°, Rotate Z*=0°, Scale X*=1, Scale Y*=1, Scale Z*=1, Translate X*=0, Translate Y*=0, Translate Z*=0 → Transform. Says where a thing stands in 3D, how large it is and how it is turned
- `decompose` Transform*<transform> → X, Y, Z, Point, Rotate X, Rotate Y, Rotate Z, Scale X, Scale Y, Scale Z, Found. The numbers inside a Transform: where it is, how it is turned and how large
