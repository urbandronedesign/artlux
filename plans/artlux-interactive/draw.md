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

**Not taken now:** compute shaders, geometry shaders, physics, own render passes, VR. **Next:** particles; shaders made of nodes (ArtLux Show has an editor for it).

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
