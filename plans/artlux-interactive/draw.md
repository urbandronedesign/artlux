# 3D, 2D and shaders with nodes, and renderers to see them

> **2026-12-25. Being built.** The owner: "the important part is the node libs like in vvvv: they allow building 3D scenes, 2D scenes, shaders, and we need renderers in order to preview the scenes before routing them." Contract: `packages/ix-contracts/src/draw.ts`. The node with your own three.js code is in [code-node.md](code-node.md).

## 1. In one minute

- **3D:** shapes, materials, lights and a camera go into a **Renderer**. It makes a picture.
- **2D:** shapes, words and paints are *layers*. They go into a **Renderer** too.
- **Shaders:** sources, filters and mixers. A picture goes in, a picture comes out. Your own in GLSL.
- **Everything ends as a picture.** So a 3D scene can stand in a 2D sheet, go through a blur, and lie on a box in another scene.
- **A renderer shows itself.** Its picture is on the node. Double-click opens it in a window, before it goes to any screen.
- **A list makes copies.** Put 200 numbers on *Translate X* of one *Box*: 200 boxes.

```
LinearSpread ─▶ Transform (SRT) ─▶ Box ──────────┐
PBRMaterial ─────────────────────▶ │ Material    ├▶ Renderer [3D] ─▶ Glow ─▶ Screen
DirectionalLight ────────────────────────────────┤        ▲
LFO ─▶ OrbitCamera ──────────────────────────────┘ Camera─┘
```

## 2. How vvvv gamma does it

Read in the help patches of vvvv gamma 7.2 (224 patches of 3D, 2D and shaders). Ideas only, no code.

| In vvvv | What is good | Here |
|---|---|---|
| `Box`, `Sphere`… → `RootScene` → `SceneWindow` | the most used chain: 100 of 125 patches of 3D | shapes → `Renderer`, one node less |
| `SceneWindow` or `SceneTexture`: two nodes, to look or to use | – | **one** `Renderer`: its picture can always be looked at |
| no camera wired: the mouse turns the view | one sees something at once | the same |
| `Transform` is the first pin of everything; `Group` moves all it holds | one idea, everywhere | the same |
| `PBRMaterial` with colour, metalness, roughness; a longer one with maps | the short one is used most | one node; the seldom pins are hidden until wired |
| `PostFX` with one node for each effect | – | one `Effects` with sliders |
| Skia: layers, and *paints* apart from shapes: `Fill`, `Stroke` | a paint is made once, used often | the same; several paints on one shape (vvvv needs two shapes) |
| Skia: normalized or pixel space | – | one space: 1000 units = the height of the picture |
| `Renderer (Offscreen)`, `SkiaTexture`: 2D into 3D | areas can be joined | the same, without a special node |
| `TextureFX`: Source, Filter, Mixer | easy to find | the same groups |
| a shader file becomes a node; its variables become pins, notes in the code become limits | the best idea of all | `Shader`: `uniform float Speed; // 1, 0 to 5` |
| spreads, `ForEach`, instancing with components | powerful, hard to learn | a list on any pin |
| `TextureWindow` for any texture | – | `Preview`, and the pointer on a wire shows its picture |
| F11 full screen, F2 speed, F4 grid | – | the same keys in the window |

**Not taken now:** compute shaders, geometry shaders, physics, own render passes, VR. **Next:** shaders made of nodes (ArtLux Show has an editor for it).

## 3. How it works

**The graph computes numbers, never pixels.** A node that draws gives a *name of itself* (`Ref`: its run and its id). The page that draws gets the inputs of each node, flat, only when they change, and builds the scene from the names. So:

- wires, blocks, states, undo and copy work as for everything else;
- a fade between two blocks that hold 3D things works;
- a visit can be saved and replayed: same inputs, same time, same picture;
- a new node is one row in the contract and one function in the page.

| Kind on the wire | Is |
|---|---|
| `entity` | something in a 3D scene: a shape, a light, a group |
| `material` · `camera` · `effects` | what they say |
| `layer` · `paint` | something on a 2D sheet · how it is drawn |
| `picture` | what every renderer, shader, film and image gives |

**Units, everywhere the same:** 1000 units are the height of the picture. Turning is clockwise. On the table one unit is one millimetre. So a *Transform* means the same in 2D, in 3D, on a screen and on the table.

**On the table:** *Table · 3D Scene* takes entities too. They stand in the one scene of the table, with its light.

**Copies:** as many as the longest list; a shorter list starts again (as vvvv's spreads). 10,000 at most for a node. In 3D they are one instanced mesh. Nodes that compute (Add, Multiply, MapRange, LFO's phase, Transform…) take lists as well and give lists back.

Where one value is wanted, the first of a list is used, and the node says so. An empty list gives no copy. Limits hold for each item. In a list nothing is ever "no number": 1 / 0 gives 0 there, and it is said. *LFO* has a hidden pin *Shift* for it: a list there gives a wave for each copy. *GetSlice* has *Kind*: what the list holds.

**A fade between two blocks:** pictures mix, as always. A thing, a layer or a material cannot be half there: it **changes in the middle of the fade**. The nodes of the block that goes stay as they were last until nothing shows them any more, and their films play on. After a restart in the middle of a fade the old picture is not there again.

**A ring of pictures** needs a *Feedback*: it shows the image before. In a ring, its first image has 1920 x 1080.

**The size of a picture:** a *Renderer*, a *Shader* and the sources have *Size*. *As the screen* (what a new node starts with) is the first screen the picture goes to, through blocks, Logic and filters, in the order of the Outputs; then the table; else 1920 x 1080. *Own* is its Width and Height. The outputs *Width* and *Height* of a Renderer give the size in the units of drawing. For all others: that of the first picture that arrives and has one; else 1920 x 1080. A filter without its picture, a renderer with *Enabled* off and a *Shader* without code give nothing.

**What the page is told** (`drawn` in `ix-graph`): every node that is needed for an output, or that a window looks at, flat, with its inputs and settings. What did not change is the same object as before, so only changes travel. It works only where the graph is computed: a copy of the values does not know the inputs. *Measured 2026-12-25 on the build PC:* 1,000 boxes, 100 of them moving: graph 0.8 ms, list 0.2 ms. 10,000 copies standing still: 0.03 ms; moving, with a Transform each: 2.4 ms.

**Where it is drawn:** in the studio page ([code-node.md §3](code-node.md)), a process of its own, once for each picture, whoever looks. A renderer that nobody sees and nobody asks for costs nothing.

## 4. Seeing before routing

| Where | What |
|---|---|
| On the node | the live picture of each *Renderer*, *Shader*, filter and *Preview*; it can be folded |
| Double-click | a window in the app: title, size, live. Mouse: left turns, right moves, wheel nearer. Keys: F2 speed and counts, F4 axis and grid, F11 the whole pane, R back to the start. It can be docked beside the canvas and stays while one works elsewhere |
| Pointer on a wire | a small picture for a picture; for an entity, a layer, a material: what it is, drawn alone |
| Details | the picture above the settings |
| *Keep this view* | makes a *Camera* node from where the mouse went, and wires it |

The view in the window is the author's: it changes nothing on the screens.

## 5. Safe and fast

- Own shaders are compiled apart: a fault is said with its line, the old picture stays.
- A shader that is too heavy for the graphics card: the page is ended after 5 s, as with code; the last change is set aside.
- Goal on the reference PC: 1,000 nodes that draw, 50,000 copies in all, two pictures of 1080p, below 8 ms.
- What is drawn in a page from a **film** has the page's decoder: H.264. HAP films and live feeds come smaller there. A film that goes straight to a screen is not touched by this.

### Edges, SVGFile and Path

- **Edges of a Renderer [3D].** Four samples for each pixel up to 4.5 million pixels. Above, nothing smoothed them; now a pass finds each stair by its two ends (after FXAA, in `three-d/finish.ts`), in light and with see-through. `packages/ix-draw/test/shapes-real.cjs smooth`: the pixels of the edges are 56 steps off without smoothing, 29 with the pass, 23 with four samples. 4K on the RTX 5090: 1.5 ms without, 2.7 with the pass, 2.6 with samples; the software renderer 54, 103, 102. The samples take 460 MB in 4K.
- **SVGFile** has its own reader (`ix-contracts/src/svg.ts`): no scripts, no links to the outside, entities are never opened out, 8 MB at most. Many copies, or a large drawing that moves, are drawn once and laid as a picture.
- **Path [3D]** (`three-d/path.ts`): inside is what the lines turn around, as in 2D. Lines that cross each other are said, not repaired.

## 6. Order

| | What | Finished when |
|---|---|---|
| 1 | contracts, catalogue (69 nodes that draw, 6 for lists) | done |
| 2 | the graph: names, lists in the nodes that compute | done |
| 3 | the page: 3D, 2D, shaders | every node drawn and looked at |
| 4 | renderers seen: node, window, wire | one builds a scene without any screen |
| 5 | in the app and on real outputs | with [code-node.md](code-node.md) step 4 |
| 6 | a help patch for each, four lessons | every step walked |
| 7 | templates: *3D scene*, *2D poster*, *Shader chain* | one click, moves at once |

### The texture effects

Built 2026-12-26, after the idea of vvvv's *VL.TextureFX*: 31 more, so the shelf Shaders has 55, in the groups Sources, Colour, Blur, Edges, Look, Shape, Mix and In time. The GLSL is our own, from known mathematics. Where a published method is followed, a comment names it.

- **One look at every size.** Lengths are units (1000 = the height) and counts are "in the height". Tested at 640 and at 3840 wide. Letters, dots and dust smaller than a pixel cannot look the same there: they become their mean colour, and never a moving pattern.
- **A setting before a new node.** Warm and cold, and vibrance, are in *ColourAdjust*. A palette is a picture on *MapColour*. Bright and dark are in *Key*. Shrinking is *Dilate* below 0. Lines of a television are in *CRT*. Voronoi is *Cells*.
- **Time stays a pin.** *Grain* and *Glitch* stand still until a Stopwatch is wired, like all others.
- **What remembers** (*FrameDifference*, *ReactionDiffusion*) counts in seconds and not in images, begins again with its block, and is kept apart for each copy.
- **What it costs.** Most need one drawing and 1 to 18 reads. *DirectionalBlur* and *RadialBlur* need 1 to 4 drawings of 8 reads, *Dilate* 4 to 12 of 5. A bend reads more only where the picture gets smaller. **Heavy:** *OilPaint* (73 reads for each pixel) and *ReactionDiffusion* (about 10 steps for an image on a small sheet, 30 at most). Not measured on a real card yet: `shaders.cjs cost` does that for the older ones.
- **Left out.** *Fluid*: more than 20 drawings for each image, and it needs forces as an input, which wants a design of its own. *Displace* and *Feedback* with moving *Noise* come near. *Optical flow*: a camera needs it, not a look.

### Points on a surface

Built 2026-12-26. The owner: "scatter points on a primitive or a mesh and then use a copy to point node in order to attach another primitive or mesh to the points, something we use a lot in Houdini". *Scatter* and *CopyToPoints*, `three-d/points.ts`; the counting is `three-d/scatter.ts`, without a graphics card and tested alone.

**The decision: a kind of its own, `points`, which is a name like `entity`.** Only the page can follow it.

| Other way | Why not |
|---|---|
| The graph computes the points and gives a list of Transforms | It is pure and has no files: it knows no triangle of a model. 10,000 Transforms would travel from the graph to the page each time that something moves. |
| Shapes in the graph, models in the page | Two ways to do one thing, with two results. |
| One node that does both | One could not lay two things on the same points, look at the points, or use those of a grid. |

What follows from it:

- **Wires.** `points` goes into *CopyToPoints* and into `Transform` of every node of the shelf 3D: there it is a list of transforms (place, turning, size; no colour, and lists go by order). *CopyToPoints* also takes lists of transforms and flat places (`{x, y}` lies on the ground: x, 0, y). It does not go into *Transform (SRT)*, nor into 2D: these are computed in the graph.
- **Logic** gets `Found`, and `X`, `Y`, `Z` of the point `Index`, one frame late, as all that comes back from the page. Until a model is loaded: 0 points and no fault.
- **On the wire** one sees the thing with a pin at each point.
- **ForEach** ([regions.md](regions.md)) runs in the graph, so it cannot go over `points`. It can go over the numbers 0 to Count - 1. Its lists of colours, sizes and turns then meet the points by their number.
- **ThreeJS** does not take points: own pins have only the kinds that a scene has. Not needed yet.
- **Files:** two rows in the contract and a word for a kind. Old projects are not touched.

**A point has a number for life.** Candidate *k* depends only on the seed and the surface. *Distance* throws candidates away that are too near to an earlier one; *Slope* and *Density* hide points afterwards. So more *Count* adds at the end, and nothing changes its size, colour or thing when another point goes. Therefore *Distance* is throwing darts and not relaxing: Houdini moves points until they are even, and then all of them change with one more.

**The direction.** y of a point is the normal of its corners, smooth where the surface is smooth. The turning around it is the shortest way from up, made once on the surface at rest and carried along: so nothing flips while a thing turns.

**When it counts again:** when the form, the seed or the shares of area change; with a *Distance* also when parts move against each other. When all moves as one, points are only carried. A model with bones or forms is counted once at rest, and each point stays on its triangle. A *Curve* that changes is counted again for each image.

**Limits:** 100,000 points (lists stay at 10,000); six tries for each point, at least 300,000, and the end after 3,000 misses one after the other; 300,000 things in one *CopyToPoints*. What is cut is said.

### The graphics card places the copies

Built 2026-12-26. The owner: "can we have all the instances run on the gpu?" Measured first, then built. The time was in the page: it computed a matrix for each copy and hung it into the scene. Drawing and sending were small.

**How.** `three-d/crowd.ts` tells a crowd in a few numbers: the places as they were laid (sent once), and size, turn, chance, ground and movement as settings. `three-d/card.ts` lets the card turn them into matrices, once for each image in which something changed. It writes them where three.js reads the matrices of an instanced mesh.

| Other way | Why not |
|---|---|
| The sum inside the vertex shader of each material | Every material, shadow and effect needs its own patch, and an own shader has none. The sum is done again for each lamp. three.js already uses 15 of the 16 inputs that a card must have. |
| Compute shaders, WebGPU | Not in WebGL2, and it must run on macOS and Linux too. |

So nothing after it knows the difference: every material, glass, wireframe, bones, models of many meshes, shadows and effects. The means is transform feedback, a part of WebGL2.

**One place decides**, `refuses` in `stage.ts`. The processor still does it for:

- fewer than 1,000 copies: there it gains nothing;
- lists wired to *Transform*, copies on copies, points that several wires bring together with other ones;
- a transparent copy, or one with an own shader, that consists of several things: they must be sorted among each other;
- one copy made of more than 64 things, a copied lamp, a copied scene of one's own code;
- a card that cannot. It is tried one time with a few places. If the numbers are not those of the processor, it is not used.

Over 10,000 copies on the processor, the node says so and says why.

**Movement is a node of its own, *MovePoints*,** between *Scatter* and *CopyToPoints*. *CopyToPoints* has 12 inputs already; who looks for "wind" finds the node; it also moves points that go into `Transform` of a Box; and two of them add up (four at most). *Wind* leans each copy as a whole from its foot, a blade does not bend. *Wave* goes along the direction in which a point stands. *Noise* drifts. *Swirl* goes around its own place. Each copy is a little different, by its number for life.

- **It stands still until *Time* is wired**, as our other nodes with a *Time*. The page has no clock of its own, so a film and a rehearsal show the same.
- **No jump.** When *Speed* changes, the wave goes on from where it is. *Amount*, *Scale* and *Direction* act at once.
- **Bounds** grow by the farthest that a movement can go. So nothing vanishes at the edge of the picture.

**A finger.** Only when it comes down, the processor looks for the copies near its ray, and computes these with the same sums. An image without a touch pays nothing.

**What is lost.** Transparent copies are sorted by where they were laid, not by where a movement took them. Points that several wires bring together keep a movement only as a place: *Upright* then takes the lean of the wind away.

*Measured 2026-12-26 on a fast desktop card, in a hidden window, 1920 x 1080 with a shadow. The PC had other work, so the spread is large. Milliseconds, the middle of three runs (smallest to largest). A tree has 3 meshes; 100,000 of them are 13.6 million triangles for each image.*

| What moves | Copies | Page: processor | Page: card | Whole image: processor | Whole image: card |
|---|---|---|---|---|---|
| the ground | 1,000 boxes | 1.3 (1.3-1.5) | 1.1 (1.0-1.4) | 3.7 (3.4-3.7) | 3.5 (3.2-4.0) |
| the ground | 10,000 boxes | 1.8 (1.2-4.5) | 0.6 (0.2-1.2) | 3.3 (2.4-7.7) | 1.7 (1.0-3.2) |
| the ground | 10,000 trees | 4.8 (2.5-5.2) | 0.5 (0.4-0.6) | 8.4 (3.9-9.1) | 1.6 (1.5-2.7) |
| the ground | 100,000 boxes | 20 (18-26) | 0.9 (0.9-1.3) | 27 (24-35) | 3.4 (3.3-5.0) |
| the ground | 100,000 trees | 44 (44-50) | 1.3 (1.3-1.4) | 64 (60-69) | 7.4 (7.1-8.0) |
| each copy | 100,000 boxes | 32 (31-36) | 1.2 (1.0-1.3) | 39 (39-48) | 4.7 (4.5-4.8) |
| each copy | 100,000 trees | 55 (52-56) | 1.2 (1.1-1.4) | 73 (68-74) | 7.7 (7.2-7.9) |

At 3840 x 2160 it is the same picture: 100,000 trees that move, 5.8 (4.7-8.7) against 59 (38-81). A list of 100,000 sizes that changes costs the page 3 to 4 ms, because it has to be sent. A finger on 100,000 boxes: 2.8 ms, at most 5.9; on 100,000 trees 6.5, at most 14. A slower card is not measured. There the triangles will be too many before the places are.

`test/crowd-real.cjs` compares both ways, number by number and picture by picture. `test/crowd-speed.cjs` measures.

**Fingers and pucks push the copies away:** two more kinds in *MovePoints*. *Lean Away* leans each copy from its foot, for grass. *Push Away* moves it along the surface, for a swarm. `Places` takes many wires: flat points are mm on the table, transforms and points are places in 3D. Below 0 *Strength* attracts, and nothing flies past the place. 16 places for each node, 32 in a row of them.

- **From the glass to the place: *TouchPlaces*.** A ray goes through the camera of the picture and meets only what is wired to it. So grass is looked through. It looks again when the camera or the ground moves under a finger that rests. On the table it looks straight down, so high things are a little beside the finger. The place goes through the patch and comes about two images later.
- **The way back has no memory for each copy.** Each place draws a trail of 5 knots behind it (`spots.ts`), and the copies compute from the trail where they are. So the card reads nothing back, and the processor gets the same numbers. A finger that lands or leaves is faded. Places with a number go by it. Others go by the nearest place of the image before, never by their order in the list.
- **The other way**, a memory for each copy in a second buffer on the card, would let copies swing or stay pushed. It needs that memory also for the processor and for a finger that touches a copy, and a start again after each jump. It is not built.
- **Known limits.** *Push Away* on a strongly curved ground leaves the ground a little. A lifted puck keeps its last *At*: *Here* into *Strength* lets go.
- `goOn()` in the API asks for the next image while something moves back. It is not `wait()`: the picture is ready.

*Measured 2026-12-26 on the same card, 100,000 boxes that all move, 1920 x 1080, without a shadow, two runs. Milliseconds for the whole image: Noise 1.3-1.4, 1 place 1.6-1.7, 12 places 1.4-1.5. The difference is smaller than the spread. The page itself 0.2-0.3. With the processor 12 places cost 34.*

**A group that swims or flies: *Flock*** (`three-d/flock.ts`, `swim.ts`, `flock-points.ts`, 2026-12-26). Boids after Reynolds, own code. It gives points as *Scatter* does, so *CopyToPoints* takes any model.

- **On the processor, in fixed steps of 1/30 s.** The picture lies between the last two steps, so 30, 60 and 144 images a second give the same group. A gap counts at most 0.25 s: after a pause nothing jumps. In each step half of the members look at their neighbours, the others remember; a grid finds the neighbours.
- **What makes it look alive:** a turn takes time, a belly stays down, a climb is limited, each one has its own beat, pace and size. Alone they calm down and hover. A fright is first a dart of about 0.3 s, then a glide.
- **The body bends in the vertex shader,** by numbers for each copy, so a model needs no bones. Its length lies along X, its nose at +X. The wave is measured with `Length`: the model has to be as long as that. *Random Size* of *CopyToPoints* is not counted in.
- **One Flock for each kind.** *Others* takes the points of another one and works one way: the small one makes room for the large one. Both ways would be a ring of wires.
- A *Flock* takes the way of the processor to the copies, not that of the card. At most 3,000 in one Flock.
- *Measured 2026-12-26 on an RTX 5090, 3840 x 2160, six kinds, the processor also busy with other work; middle (95 of 100) in milliseconds:* 402 fish: the flocks 0.3 (0.8), the whole page 0.9-1.6 (2.6), the card 0.4-0.6. 1,998 fish: 2 (3.4), 3-4 (6.8), 1.6-1.9. With the large models 30 million triangles. So a few hundred are free, and 2,000 is where it begins to cost.
- **Known limits.** Points that go into `Transform` of a shape move, but do not bend. Wings do not beat yet: that is one more kind of *Body*.

**Dust, snow, sparks and streams: *ParticleSystem*** (`three-d/particles.ts`, `particle-node.ts`, `particle-dots.ts`, 2026-12-27). The card moves them, with transform feedback as in `card.ts`: at most 100,000, soft dots or, over `Points`, models. *WorldToScreen* (`ix-graph/src/screen.ts`, `three-d/to-screen.ts`) puts a ring or a word on one of them. How both work, the limits and the times: [particles.md](particles.md).

**Not there, compared to Houdini:** own attributes, relaxing, points in a volume or by a painted attribute, one count for each part, *Pack and Instance* as a choice (it is always instanced).

## 7. Shaders made of nodes: *ShaderGraph* (a proposal, not built)

**In one line:** a node that one enters like a block. Inside are nodes for one pixel. The whole becomes the same GLSL text that one would write in *Shader*, and from there on nothing is new.

**How it is used.** Put *ShaderGraph*, double-click: the canvas goes inside, with *In* and *Out* as in a block. *Out* has `Colour`; for a material also `Glow`, `Roughness` and `Push`. A pin added on *In* is a pin of the node outside. The menu shows only pixel nodes there, and no pixel node outside. The path above leads back.

**What is different inside.** Outside, a wire carries one value for an image. Inside, it stands for a value at each pixel. So no channels, no states, no events and no blocks of the outer kind. From outside comes only what *In* has.

**What can be taken over from ArtLux Show** (`plugins/shader/src`, as our own copy: the packages do not import a plugin)

| File | What | How |
|---|---|---|
| `nodeCatalog.ts` | about 90 nodes: pins and one GLSL expression for each output | most as they are, renamed as in vvvv; not *audio*, *tracking*, *param* and *input*: here they come through *In* |
| `glslLib.ts`, `noiseLib.ts` | the functions behind them | compare with our `lib.ts`: ours stay the same after hours, and one name must not mean two things |
| `nodeGraph.ts` | order, rings, kinds, text of the shader | the way it works; it must read our `Graph` |
| `subpatch.ts` | parts inside parts, made flat first | only the idea of `flatten`: our blocks have their own editing |
| `nodeSuggest.ts` | what fits a loose wire | not needed: our menu does it, once it knows the kinds |

**What the contract would need**

1. A `use`: `shader:<part>`. The part is a `Part` with its own file, as for `block:`; it says if it is for a picture or for a material.
2. Kinds of wire for inside: `float`, `vec2`, `vec3`, `vec4`, and what may become what (a number becomes all parts of a vector). At the edge: number, point, colour, switch, picture.
3. A second catalogue, `PIXEL`, next to `DRAW`: pins, words for the search, and the expression. It is not in `NODES`, so nothing computes it by mistake.
4. `check`: a pixel node only in a shader part; no rings; exactly one *Out*.
5. One pure function `glsl(part, parts) → { code, lines }`. `lines` says which node wrote which line, so a fault is shown on its node.
6. For the page that draws nothing changes: it gets the text as `Code` and the pins as inputs. Compiling apart, the old picture on a fault and the test for *too heavy* are there already.

**Not promised:** text back into nodes. *Copy as Shader* makes a *Shader* node with the text; it goes one way.

**Order:** (1) `glsl()` with 25 nodes, tested against pictures of shaders written by hand; (2) contract and check; (3) entering it on the canvas; (4) small pictures on the nodes inside, for which the text is made up to that node; (5) the rest of the catalogue; (6) materials.

## Another renderer beside three.js?

**Decided (owner, 2026-12-25): three.js is the main renderer**, and shaders stay in GLSL. A second renderer is not planned. What we know, if the question comes back:

The schema: [stack.html](stack.html). The graph gives a flat list that knows no renderer, so a second one can read the same list.

- **SDSL instead of GLSL:** not in the page. Stride's compiler gives no GLSL.
- **Stride as a second renderer:** a good candidate for particles, compute and large 3D. It cannot run the *ThreeJS* node, and adds .NET.
- **Its rival is our own Rust engine**, native and already shipped, without nodes for compute or particles yet.
- **Before choosing a second:** the same small scene in both, compared by speed, look, size of the app and work for each node. To prove first for Stride: its picture shared with our engine at 1080p60, from another process.
