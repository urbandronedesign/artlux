<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: SDF

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

**SDF, Shapes** → SDF. All have: Transform*<transform>, Colour*=#ffffff
- `sdf-sphere` Radius*=100. A ball that can melt into others
- `sdf-box` Size X*=200, Size Y*=200, Size Z*=200, Round*=0. A box that can melt, cut and be bent
- `sdf-cylinder` Radius*=100, Height*=200, Round*=0. A column or a disc that can melt, cut and be bent
- `sdf-capsule` Radius*=60, Length*=160. A stick with round ends: arms, branches, bones
- `sdf-cone` Radius*=100, Top*=0, Height*=200. A cone, or one without a tip
- `sdf-torus` Radius*=100, Thickness*=50. A ring with a round tube, that can melt into others
- `sdf-plane`
- `sdf-shape` Kind=Ellipsoid/Prism/Pyramid/Octahedron/Tetrahedron/Link/Frame/Lens/Scoop/Arc/Spring/Moebius/Gyroid, Size*=100, Height*=300, Thickness*=20, Count*=6 (1 to 64), Part*=0.3

**SDF, Put Together** → SDF
- `sdf-melt` SDFs<sdfs>, Softness=60. Lets shapes run into each other, with their colours
- `sdf-cut` SDF<sdf>, Cutters<sdfs>, Softness=8. Takes shapes away from another: holes, bites, a cut through the middle
- `sdf-intersect` SDFs<sdfs>, Softness=8. Leaves only what is in all of the shapes at once

**SDF, Bend Space** → SDF. All have: SDF<sdf>
- `sdf-transform` Transform*<transform>. Moves, turns or sizes a shape, or all that melted
- `sdf-repeat` Step X=250, Step Y=250, Step Z=250, Count X=3, Count Y=1, Count Z=1. Repeats a shape in rows
- `sdf-ring` Count=8, Radius=200. Repeats a shape in a circle: petals, spokes, a ring of stones
- `sdf-mirror` X=true, Y=false, Z=false. What stands on one side is seen on both
- `sdf-twist` Turn=45°. Turns a shape more and more the higher it goes, like a wrung towel
- `sdf-bend` Turn=30°. Bends a shape that lies from left to right, like a banana
- `sdf-stretch` X=0, Y=100, Z=0

**SDF, Skin** → SDF. All have: SDF<sdf>
- `sdf-round` Radius=10. Makes a shape thicker all around, and its edges round
- `sdf-shell` Thickness=10. Makes a shape hollow
- `sdf-displace` Depth=12, Size=80, Layers=2 (1 to 4). Makes the skin rough, with noise: stone, bark, coral
- `sdf-ripples` Kind=Knobs/Rings/Stripes, Height=6, Length=60, Phase=0 turns. Lays even waves on the skin: knobs, rings or stripes

**SDF, Show**
- `sdf-thing` SDFs<sdfs>, Transform*<transform>, Material<material> → Entity. Puts SDF shapes into a normal 3D scene, with its light, shadow, fog and Sea
- `sdf-slice` SDFs<sdfs>, Facing=Front/Side/Up, At=0, Size=800, Lines=25 → Picture

**SDF, World**
- `land` Kind=Mountains/Hills/Islands/Dunes/Canyon, Seed=1, Size=4000, Height=1 (0 to 3) → Land
- `erode` Land<land>, Strength=1.5 (0 to 2) → Land
- `biomes` Land<land>, Snow Line=0.5, Trees=0.5, Green=0.5 → Land. What covers a land: snow, woods, grass and rock
- `world` Land<land>, Haze=0.5 → Entity. Shows a land in a 3D scene, as far as one sees
- `world-point` Land<land>, X*=0, Z*=0, Above*=0, Lean=0 → Transform, Height
