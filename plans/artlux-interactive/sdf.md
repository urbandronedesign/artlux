# SDF: shapes and worlds made of numbers, on the graphics card

> **Status:** 2026-12-28, **started**: the owner said *we start all now*. 2026-12-29: steps 1 and 2 are built (what differs from the plan: §13), the land of step 5 too. Not measured: other cards, macOS, Linux. §12 is decided.
> **Asked for by the owner:** *SDF generative world and assets as a new library of nodes running on the GPU, like Sentinel; start with the state of the art in 2026 and build a very professional plan.*
> Part of [ArtLux Interactive](../artlux-interactive.md). Beside it: [draw.md](draw.md) (3D, copies), [detail.md](detail.md) (speed), [water.md](water.md), [particles.md](particles.md), [code-node.md](code-node.md), [regions.md](regions.md).
> Signs: **[measured]** on our card, 28 December, §4 · **[web]** read on the page of the maker that day · **[code]** read in our code · **[memory]** known, the source must be opened before it is relied on · **[guess]** to be measured.

## 1. In short

**What an SDF is.** A formula that says, for each point in space, how far the nearest surface is. No points, no triangles. So shapes can **melt into each other**, be cut, repeated without end, bent and grown, at any size and always smooth. That is what a mesh cannot do.

1. **A new shelf, SDF**, in three layers: **shapes** (put together, melt, cut, bend), **assets** (a rock, a tree, a coral, never the same twice), **worlds** (land, erosion, caves, clouds, with no edge).
2. **They live in our 3D scene.** Same *Renderer*, same lamps, shadows, fog, *Sea*, *Effects*, touch. An SDF rock can stand beside a *ModelFile*, half under water.
3. **No new engine.** It runs in what we have (three.js, WebGL2), on Windows, macOS and Linux. Measured in the real scene, with sun, shadow and sky: 120 melting shapes in 4K, every one moving, take 9 ms, and 256 take 12 (§4; the 1.6 ms of the first trial were without our material and lamps).
4. **Moving a value never makes anybody wait.** The usual way (writing a new shader for each patch) took **2.2 seconds** for 32 shapes. The way chosen here takes none.
5. **Made for the table.** A puck that melts into a landscape, a finger that pushes a hill up: here SDF is not only a look, it is a way to touch.

## 2. The state of the art, end of 2026

### Tools

| | What it is | What we take |
|---|---|---|
| **[Sentinel](https://ood-labs.com/sentinel/)** (OOD Labs, alpha, 199.99 $) | Windows and NVIDIA RTX only. A node graph built for an AI agent, which writes HLSL modules and wires them over MCP. Its best known scene, forty robot arms "every surface a signed distance field the agent wrote", 60 fps. A 3D kit of 12 shapes, 7 cloners, 6 fields, 12 effectors, 9 deformers **[web]** | the agent that writes a shape and sees it at once; handles in the picture; cloners and fields as small nodes. **Its pages show no nodes for land or worlds**: there we would go further |
| **[RayTK](https://t3kt.github.io/raytk/reference/operators/)** for TouchDesigner | the richest set there is: about 84 SDFs in 3D, 88 in 2D, 110 filters **[web]** | the way it is sorted, and its [advice on speed](https://t3kt.github.io/raytk/guide/optimization/): repeating space is cheap, repeating shapes is not. CC BY 4.0: **no code** |
| **[VL.Fuse](https://github.com/TheFuseLab/VL.Fuse)** for vvvv gamma | distance fields and raymarching beside particles and textures; *SphereSDF*, *TorusSDF*, domain distortion **[web]**. MIT | how it feels to patch it, and names |
| **cables.gl** | no SDF nodes in its core list **[web]** | – |
| **MagicaCSG, Womp, Adobe Neo, Unbound** | modelling by melting shapes, for people who never modelled **[web, forum]** | proof that beginners like it: few shapes, one *Melt* value |

### Methods

| Method | What it brings | For us |
|---|---|---|
| **[Lipschitz Pruning](https://wbrbr.org/publications/LipschitzPruning/)**, Barbier et al., Eurographics 2025. MIT | space is cut in cells; in each cell only the shapes that count are kept. Thousands of shapes, moving, up to 629 times faster **[web]** | **the heart of layer 1.** A simple form of it runs in our WebGL2 **[measured]** |
| **[Fidget](https://github.com/mkeeter/fidget)** and **[MPR](https://www.mattkeeter.com/research/mpr/)**, Keeter | the shape as a short program that is shortened for each region **[web]** | the idea: shape as **data**, not as a new shader. MPL-2.0: no code |
| **Bricks**: small blocks of baked distance, only near the surface. **[sdf-world](https://github.com/ath92/fast-sdfs)**, December 2026, MIT or Apache | sculpting in a browser; levels around the viewer **[web]** | layer 2 and 3: the shape is computed once, then read |
| **[Ray tracing of SDF grids](https://research.nvidia.com/publication/2022-09_ray-tracing-signed-distance-function-grids)**, NVIDIA 2022 | exact hits in a grid, with ray tracing hardware **[web]** | not now: no such hardware in WebGL2, and there are **patents** on parts of it. We stay with plain, long known sphere tracing |
| **[Erosion filter](https://blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html)**, Johansen, March 2026 | valleys and ridges of rain without simulating rain: each point by itself, so it fits a world without an edge **[web]** | **the newest and best thing for land.** Its code is MPL-2.0, see §9 |
| **[InfiniteDiffusion](https://arxiv.org/abs/2512.08309)**, SIGGRAPH 2026, MIT | a trained model that gives real looking land without an edge **[web]** | later, computed beforehand on a PC with CUDA; the result is a height picture. Not live, not on a Mac |
| **[Quilez](https://iquilezles.org/articles/distfunctions/)** | the formulas of the shapes; his algorithms are MIT **[web]** | our shapes, with his notice |
| **[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)**, MIT | makes an SDF of a mesh, on the card, in WebGL **[web]** | *ModelFile* → SDF: the logo or the animal that melts |

No paper of 2026 was found that replaces the first row for moving shapes. That is one evening of searching, not a proof.

## 3. What we have [code]

- The pieces that matter are there: a renderer that takes things as descriptions (`three-d/entity.ts`), the author's GLSL inside the real material so light and shadow go on (`shaders/material.ts`), shaders made beside the picture so nothing stops (`ready`), automatic resolution (`core/fit.ts`), a guard that stops what is too heavy (`core/drawer.ts`), 10,000 copies, *Scatter*, *CopyToPoints*, *Sea*, particles.
- SDF today: only by hand inside *Shader*, *ShaderMaterial* or *ThreeJS*. Such a shape is alone in its picture: no shared light, depth or touch.
- WebGPU is present in our Electron on this PC, but three.js takes no GLSL there, and Linux is still the weak place. **We stay with WebGL2.** §6 keeps the door open.

## 4. Measured before deciding

Hidden window, our Electron, WebGL2 on Direct3D 11, RTX 5090, the same scene each time: shapes that all melt together, 96 steps, real normals, soft shadow, dark corners. Milliseconds on the card for one picture. All four gave the same picture; the coarse 128 volume shows small faults in narrow places.

| Way | Shader made in | 32 shapes, 4K | 120 shapes, 4K | When a shape moves |
|---|---|---|---|---|
| **A. A new shader for each patch** (Sentinel's modules, RayTK, most others) | **2,175 ms** at 32 shapes, 227 at 8 | 6.4 | not tried | nothing |
| **B. One shader reads a list** | 104 ms, once | 5.1 | **21.4** | nothing |
| **C. The list, with cells** that know which shapes count | 164 to 241 ms, once | **0.7** | **1.6** | 0.05 ms for the cells |
| **D. Baked into a volume**, 256 each way | 22 to 57 ms, once | 0.3 | 0.3 | 3.0 ms, and fine detail is lost |
| **Land, computed at each step**, 10 layers of noise | 91 ms | 4.2 | | |
| **Land, baked in four height pictures** of 2048 | 45 ms | **0.3** | | 0.3 ms |

**What follows from it**

- **C for shapes that live**: any value may move, nobody waits, sharp at any distance.
- **D for what stands still, and for crowds**: assets.
- **Height pictures around the viewer for land.**
- **A only for own code**, where there is no other way. Made beside the picture; the old one stays until the new one is ready.

**In our real scene, measured 2026-12-29.** The same card, but now as an *SDFThing*: our material, a sun with shadow, *SkyboxLight*, every shape moving. Milliseconds on the card for one picture:

| Shapes that melt | full HD | 4K | 4K with the shader for everything |
|---|---|---|---|
| none (the empty scene) | 0.1 | 0.3 | |
| 10 | 1.5 | 3.5 | 5.8 |
| 32 | 2.5 | 6.3 | 10.6 |
| 120 | 3.9 | **9.0** | 15.9 |
| 256 (250 in the last column) | 4.9 | **11.9** | 20.2 |
| 256, and a spot and a bulb with shadow | 9.3 | 16.2 | |
| a garden: 11 shapes with *Cut* and *Twist* | 3.6 | | 8.5 |

So way C costs 6 to 10 times what the first trial said. The walk itself is as fast as it was; the rest is our material, the lamps, and the walk for the shadow. The processor needs 0.3 to 0.7 ms. The first shader takes 4 to 5 s, once, beside the picture.

**The shadow of meshes near the ground is lost under a spot or a bulb [measured, 2026-12-29].** Found while building, not caused by SDF, and **not changed**. `node packages/ix-draw/test/spot-shadow.cjs <folder>` draws it: slabs that float over a floor, lamp at its start values.

| Lamp | shadow is there from this height on | lost |
|---|---|---|
| sun | 20 (at 10 a third of it) | 5 |
| spot, 400 from the floor | 40 | 30 and lower |
| spot, 800 | nowhere whole; a rim at 160 | 120 and lower |
| spot, 1600 | – | all, up to 160 |
| bulb, 800 | – | all, up to 160 |

Why: `fit()` in `stage.ts` pushes the shadow back by a fixed share of the depth (`bias` −0.0008), and its camera begins at a thousandth of the *Radius* (3 units for a spot, 1.5 for a bulb). Depth there is not even: the same share is 39 units at 400, 141 at 800 and 240 for a bulb at 800. This fits what the pictures show. A way out, **not tried**: count the push in units at the distance of the things, or let the camera begin just before the first thing. It changes the look of every scene with such a lamp, so it needs its own step and pictures before and after.

**Not known yet:** a smaller card. One with 8 GB may be 6 to 10 times slower **[guess]**, so 120 shapes would take 23 to 39 ms there in full HD: too much for 60 pictures a second. There it is ten to thirty shapes, or automatic resolution. Macs and Linux: not measured.

## 5. How it is patched

```
Sphere [SDF] ─┐
Box [SDF] ────┼─► Melt ─► Twist ─► Mirror ─► SDFThing ─► Renderer [3D]
Puck place ───┘                                 ▲
                                          PBRMaterial

Land ─► Erode ─► Caves ─► Biomes ─► World ─► Renderer [3D]
                                      └────► WorldPoint (height here) ─► Camera, animals, boat

Rock [SDF] ─► BakeSDF ─► CopyToPoints ◄─ Scatter ◄─ World
```

- **One new wire: `sdf`.** It carries *which node*, as pictures and 3D things do. *SDFThing* and *World* turn it into a 3D thing, and from there everything we have goes on.
- **A list on a pin makes copies**, as everywhere: 50 places on *Sphere* are 50 balls that melt.
- **Colour melts too.** Each shape may have its colour; between two shapes it runs over.
- **A viewer on each node** shows the shape so far, turning, and by choice a **slice** with its distance lines. That is how one learns what an SDF is.
- **Handles in the picture** (move, size, turn), as Sentinel has: in step 6.
- Units, y up and angles as in the rest of 3D.

### The nodes

**Bold** is the first set. Names as in vvvv, with `[SDF]` where the 3D shelf has the same word.

| Group | Nodes |
|---|---|
| **Shapes** | **Sphere, Box, Cylinder, Capsule, Cone, Torus, Plane** · **Shape [SDF]** with a choice of the rarer ones (ellipsoid, prism, pyramid, octahedron, link, frame, gyroid, moebius…) · **Extrude**, **Revolve** (of a 2D path or SVG) · **Curve [SDF]** (a tube along a path) · Text [SDF] · **ModelToSDF** |
| **Put together** | **Melt** (join, with softness) · **Cut** · **Intersect** · Morph (from one shape to another) · Groove, Pipe, Steps (hard edges with style) |
| **Bend space** | **Transform** · **Repeat [SDF]** (rows, grid, ring, without end) · **Mirror** · **Twist** · **Bend** · Stretch · Shell · Round · **Displace** (noise on the skin) · Fold (fractals) |
| **Fields** (a value for each place in space: how much something works there) | Falloff · **Noise [SDF]** · Cells [SDF] · DistanceTo |
| **Show** | **SDFThing** (with our materials) · Slice · Cloud (soft, as smoke or jelly) |
| **Assets**, each with *Seed* | **Rock** · Crystal · **Tree** (trunk and branches) · **Coral** · Shell · Mushroom · Creature (body of capsules that melt, legs that walk) · Ruin / Building · **Grow** (0 to 1: from nothing to whole) · **BakeSDF** · Variants (n different ones for a crowd) |
| **World** | **Land** (hills, mountains, dunes, islands, canyon) · **Erode** · Terraces · Caves · Arches · River · Planet · **Biomes** (what colour and what grows, by height, slope and wet) · HeightPicture (a real map, or one from a model) · **World** · **WorldPoint** · Clouds |
| **Own** | **SDFCode**: `float map(vec3 p)` with pins, for a person or an assistant |

First set: about 30 nodes. All: about 60. RayTK's 300 are a warning, not a goal: rare shapes share one node.

### What is ready to use (blocks)

*Melting shapes, Living landscape, Island in the sea, Cave, Coral garden, Rock garden, Planet, Jelly.* Each opens and plays by itself, as our other blocks.

### On the table

| Block | What visitors do |
|---|---|
| *Hills under your hand* | a finger or puck pushes the land up; it sinks back slowly |
| *Melting pucks* | each puck is a drop; near each other they become one |
| *Dig* | a puck cuts a round hole and shows what is below |
| *Seasons* | a puck turns and *Biomes* goes from spring to snow |

Pucks go on giving events, places and turns, as decided; they drive no timeline.

## 6. How it is built

```
nodes ─► ix-graph: which nodes, joined how, their values
          │
          ▼
   ix-draw/src/sdf/
   ├ list.ts      the tree becomes a flat list of numbers (shape, place, size, how it joins, colour)
   ├ cells.ts     the card finds, for each of 48³ cells, which shapes count      ── way C
   ├ bake.ts      the list written into a volume (NOT BUILT, step 4)             ── way D
   ├ land*.ts, world.ts   the land, see §14
   ├ march.ts     the walk along the ray, normal, shadow, soft edge
   ├ thing.ts     a box in the scene whose material walks inside it
   ├ measure.ts   the same distance in TypeScript: touch, and the test of the shader
   └ formulas/    one small file for each shape, GLSL and TypeScript side by side
```

1. **The list.** Each shape is four rows of numbers in a small texture. Values change: only numbers are sent. Nodes change: a new list, still no new shader. Groups inside groups: four deep; deeper ones are baked, and the node says so. **At most 256 shapes in one thing.** Repeating and mirroring count once.
2. **Cells.** As measured, extended to *Cut* and *Intersect* with the rules of the paper. A cell may keep a shape too many, never one too few: that is the test.
   **Two shaders, both ready made.** One knows everything. The other knows only the seven common shapes side by side, with *Melt, Cut, Intersect*, and is nearly twice as fast. The first picture comes from the one for everything; the quick one is made beside the picture and takes over when the list is simple enough. Neither depends on a value.
3. **In the scene.** The thing is a box, one `InstancedMesh` as all others. Inside our normal material the ray walks to the surface and gives place, normal, colour and **depth**. So lamps, *SkyboxLight*, fog, *Sea* and meshes in front or behind are right. Shadows on others: a second, coarser walk in the shadow picture.
4. **Bent space tells lies.** After *Twist*, *Displace* or *Bend* the formula promises too much distance and holes appear. Each such node says how much, and the ray takes shorter steps. It costs time, and the node shows it.
5. **Volumes.** 128 each way for an asset (4 MB), 256 for a large one (34 MB), and a second one for colour. All in one large texture with places for assets, a limit of **512 MB**, the oldest goes first. Baked over several pictures, so nothing stops.
6. **Worlds.** Four to six height pictures of 2048 around the viewer, each twice as wide as the one before. When the camera goes on, only the new edge is computed. Caves and arches are a volume added near the viewer, so they do not go on for ever in all directions; *World* says how far. Far from the start the counting is moved back to zero, or the land would tremble.
7. **Height for others.** *WorldPoint* gives height and slope at a place, for camera, animals, a boat. It comes back from the card two or three pictures later, never by waiting for it.
8. **Touch.** `measure.ts` walks one ray on the processor: far below a tenth of a millisecond **[guess]**. *Touchable [3D]* works unchanged.
9. **Edges.** A ray gives hard edges. The last distance tells how much of the pixel is covered; that share becomes softness. How it goes together with our present smoothing is tried in step 1.
10. **To a mesh.** *BakeSDF* can also give points and triangles (in a worker, from the volume), for a `.glb`, a 3D printer, or a crowd that a mesh serves better.
11. **WebGPU later.** Formulas and list do not depend on WebGL. If three.js changes for good, `cells`, `bake` and `march` are written again, not the nodes.

**Files:** pins, words and shelves in `ix-contracts`; the kind `sdf` with `REF_KINDS`; viewer and slice in `ix-canvas`; help in `ix-help`; skill and pages as always. Show's code is not touched.

## 7. With an assistant

This is where Sentinel is strong, and we have the parts: MCP, *try_code*, *look*.

- **Three ways to ask**, in this order: a ready block or asset; nodes joined together; *SDFCode*. A small model is good at the first two, because a shape is a list of simple parts.
- **`try_code` gets SDF**: it answers with a picture from four sides, a slice, the size of the thing, the time on the card, and *holes: yes or no*. So the assistant corrects itself before it proposes.
- **From a sketch or a photo:** the assistant describes a thing in parts ("a trunk, five branches, round tips") and builds it from shapes.
- **A skill of its own**, `node-scenes/recipes-sdf.md` and `recipes-land.md` (built). SKILL.md and the list of tools are nearly full: they get one line, and something goes out for it.

## 8. Limits, and what we do not promise

- **Glass** of the *GlassMaterial* and see-through SDFs in each other: only one surface at first.
- **Thin things** (grass, hair, ropes) are bad SDFs. They stay meshes and particles.
- **Photorealism** comes from light, texture and noise, not from the SDF. Rock and land can come close; a real animal stays a model.
- **An SDF fills the picture with work.** Ten small ones cost less than one that covers the screen. The node shows its milliseconds.
- **Not in the plan:** ray traced light, simulation of fluids, sculpting with a brush, a world that is saved as one walks.

## 9. Licences

| Source | May be used |
|---|---|
| Lipschitz Pruning, three-mesh-bvh, sdf-world, VL.Fuse, InfiniteDiffusion (code) | MIT or the like: yes, with notice. Its scenes and its trained weights are another matter: not taken before reading |
| Quilez | his site: algorithms MIT, **artworks not**. Formulas yes, whole pictures of Shadertoy no |
| hg_sdf | sources contradict each other (once non commercial, later MIT). Not used until its own page was read; it could not be opened |
| RayTK, Fidget, SDFRENDEREXAMPLE | CC BY, MPL, no licence: read, **no code** |
| Erosion filter | **MPL-2.0**: allowed in a file of its own that stays open, with its notice. Our rule is MIT or CC0. So: write our own from the method, or say yes to that one file, see §12 |

## 10. The steps

Each step ends with something to see, its tests, help patches, page and skill. Large (L), middle (M), small (S).

| | Step | One sees | Done when |
|---|---|---|---|
| **1** | **Proof in our scene** (M): list, cells, box with depth, our lamps and shadow. Hidden, no nodes yet | ten melting shapes, a mesh between them, half in the *Sea* | full HD and 4K measured with lamps; the same on a weak setting; macOS and Linux build draws it; edges judged by the owner. **If this fails, the plan changes here** |
| **2** | **Shapes** (L): wire, first shapes, *Melt, Cut, Intersect, Transform, Repeat, Mirror, Twist, Bend, Displace, SDFThing*, viewer with slice | the first patch by hand | 256 shapes at 60 pictures a second, 4K, our card; no value makes a new shader; shader and TypeScript agree on 10,000 random points for every shape |
| **3** | **Touch and the table** (S): *Touchable*, blocks *Melting shapes*, *Melting pucks* | pucks that melt | a simulated puck and two fingers |
| **4** | **Assets** (L): *BakeSDF, ModelToSDF, Rock, Tree, Coral, Grow*, crowds, mesh as `.glb` | 1,000 rocks, no two of 20 kinds alike | baking never costs more than 4 ms of one picture; memory stays under its limit |
| **5** | **Worlds** (L): *Land, Erode, Biomes, World, WorldPoint*, with *Sea*, *Fog*, *Scatter* | a flight over an island | 10 minutes of flight simulated in jumps: no seam, no tremble, no pause above 4 ms |
| **6** | **Assistant and own code** (M): *SDFCode*, `try_code`, skill, handles in the picture | "make me a coral reef" | ten neutral tasks, tried with Claude; with a local model only after a new yes |
| **7** | **More** (M): *Caves, Clouds, Planet, Creature*, the rest of the shapes, 8 blocks | | as asked for |

**Built:** 1, 2, and the land of 5 (*Land, Erode, Biomes, World, WorldPoint*). **Next:** 3.

Steps 1 to 3 are already worth having alone. 4 and 5 do not need each other and can run side by side.

**Tests that must always hold:** shader and TypeScript give the same distance · a cell never loses a shape · a ray never walks through (random scenes, compared with very small steps) · the same *Seed* gives the same thing on every system · nothing above the time guard. They run on the software renderer in small pictures; only speed is measured on the card, one test at a time, with a fixed number of steps in every loop.

## 11. Risks

| Risk | What we do |
|---|---|
| A weak card at the venue | automatic resolution; *Quality* on *SDFThing*; baking; the node shows its time |
| Our big material and the walk together are slow to make | step 1 measures it; one shader for all things, made when the app starts |
| macOS draws differently (Metal) | step 1 on the build machines, before any node exists |
| 60 more nodes make the app harder | rare shapes share a node; a shelf of its own; blocks first. **The work on readable patches should be done before step 2** |
| A driver reset by a shader that is too heavy | never a loop without an end; the guard we have; own code is tried in a closed page |
| It becomes a toy beside the pieces | each step ends with a block for the table |

## 12. Decided

Proposed to the owner on 2026-12-28 and answered with *we start all now*:

1. **Worlds before assets** (step 5 before step 4).
2. **Erosion: our own code**, written from the method. The MPL code is not opened by whoever writes ours.
3. **No waiting for the week of 4 January.** The gate stays: no node before step 1 has shown that it works in our scene.

## 13. Step 2 as it was built, and what differs

24 nodes: *Sphere, Box, Cylinder, Capsule, Cone, Torus, Plane, Shape · Melt, Cut, Intersect · Transform, Repeat, Ring, Mirror, Twist, Bend, Stretch · Round, Shell, Displace, Ripples · SDFThing, Slice*. Page: [shapes that melt](../../docs/INTERACTIVE-SHAPES.md).

- **Not built:** *Fold, Extrude, Revolve, Curve, Text, Morph, ModelToSDF*, the fields. *Stretch, Shell, Round, Ring* and *Ripples* came earlier than planned.
- **No turning viewer on each node.** A node shows its shape standing still, and *Slice* is a node of its own.
- **The colour of a shape and of the material are multiplied**, so the material stays white where shapes have colours.
- **The wall of a hole takes the colour of the cutter.**
- **Limits seen:** the line where a mesh goes into an SDF is not smoothed; walls thinner than a pixel get soft; of the material only colour, roughness, metalness and glow count; *Touchable* feels the box (step 3); *Scatter* refuses an SDFThing.
- **Cells are 48 each way**, not 32.

## 14. The land as it was built

*Land, Erode, Biomes, World, WorldPoint*. Page: [a land without an edge](../../docs/INTERACTIVE-WORLDS.md).

| File in `ix-draw/src/sdf/` | What it does |
|---|---|
| `land-form.ts` | the form, on the card. Its twin for the processor is `ix-contracts/src/land.ts`: **change both, or neither** |
| `land-pictures.ts` | six pictures of heights around the eye, 2048 each, each twice as wide as the one before; made of pages of 128 that stay when the eye goes on |
| `land.ts` | the net of squares that takes its height from them, its long shadow, the place under a finger |
| `land-look.ts` | rock, scree, grass, wood, sand, snow, from height, slope and where water runs |
| `land-air.ts` | sky, haze and the colour of the sun |
| `world.ts` | the node World: one land for each Renderer, and one for the preview of the author |

- **`WorldPoint` runs in the graph**, not on the card, so its height is there in the same image.
- **What makes a new land:** *Kind, Seed, Valleys*. All else is a number that the shader reads.
- **A saved project keeps its land.** `land.test.ts` holds some heights fast. If they change, every old project gets another land.
- **Measured** on the RTX 5090, 4K: 4.1 to 4.3 ms as a rule, up to 7.6 ms; islands with *Sea* 5.5 to 7.2 ms.
- **Not built:** *Caves, Arches, Terraces, River, Planet, Clouds*, a real map as a land.
- **Limits:** steady up to 100,000 units from the start. Small dots can be seen in creases far away.

## 15. For whoever goes on

**Rules that must not break**

1. **A value never makes a new shader.** It becomes a number in the list. `sdf-nodes.cjs` counts the shaders.
2. **Each formula stands twice**, GLSL and TypeScript, with the same result. Else a finger touches what nobody sees.
3. **A formula never says more distance than there is.** If it can, `lies` says by how much. A wrong `lies` gives holes.
4. **A `kind` number is never changed and never used again.**
5. **Colour goes from 0 to 1 in light**, and distances are those of the scene.

**A new shape**

1. The formula in `formulas/shapes.ts`: a new `kind`, the box around it, GLSL and TypeScript. Add it to `SHAPE_LIST`. A bend goes into `space.ts`, a skin into `skin.ts`.
2. Settings for its test in `test/page/sdf-formulas-cases.ts`: a usual one, a thin one, and one with 0.
3. How its pins become numbers, in `nodes.ts`. A rare shape is one more *Kind* of *Shape* and not a new node.
4. Its pins and search words in `ix-contracts/src/sdf.ts`. The help patch in `ix-help/src/sdf.ts`.
5. The page, a recipe if it opens something new, then the three generators (`CLAUDE.md`, ArtLux Interactive).
6. If the code or the formula comes from somebody else: read the licence first (§9), and put the notice into the file and into `NOTICE`.

**Which test tells what**, all in `packages/ix-draw/test/`

| Test | What it tells |
|---|---|
| `sdf-formulas.test.ts` | no formula promises too much, the boxes hold |
| `sdf-formulas.cjs` | card and processor give the same number |
| `sdf-list.test.ts` | the list of numbers is right, and nothing is written twice |
| `sdf-nodes.test.ts`, `sdf-nodes.cjs` | each node does what its words say, and draws |
| `sdf-real.cjs` | in a scene: cells lose no shape, rays go through nothing, both shaders agree. `cost` measures, only on the card and alone |
| `land.test.ts`, `land-real.cjs` | the same land everywhere; no jump, no seam, no hole on a flight |
| `ix-mcp/test/sdf-hints.test.ts` | what the assistant is told, and that each edit in a hint can be sent |

The `.cjs` ones open a hidden window and draw on the processor. To see the recipes: `node tests/interactive/help-look.mts <folder> recipes-sdf recipes-land`.

**How the assistant knows it**

- It finds nodes by their search words (`tags`), and whole scenes by the `Words:` of a recipe in `skill/node-scenes/recipes-sdf.md` and `recipes-land.md`. Each file stays under 12,000 letters, for small models.
- `ix-mcp/src/sdf-hints.ts` tells what is wired rightly and still does not do what was meant. **A mistake that is seen twice belongs there**, with the edit that repairs it. It costs nothing in the instructions, which are full.
- Not built: `try_code` for SDF, and *SDFCode* (step 6).
