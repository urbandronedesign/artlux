# Copies in one call (instancing) and automatic detail of models (LOD)

Plan of 2026-12-26. The owner said yes to building it, **after** the lag repairs and the "Make it fit" button. Nothing is built yet.

## 1. Why

Today an author makes a light and a full version of a model in Blender and switches between them with nodes. It works, and it is far too much work for a student. The app does it by itself.

**What it does not solve:** a stop that comes from pictures going to the card, from shaders being made, or from logic. In the large scene that was measured, drawing the 3D took about 4.5 ms of an image. This work is for smaller cards, larger scenes and heavy models. If a measurement (D0) shows no gain on a real scene, we stop there and say so.

## 2. The rules

1. **The file is never changed.** The levels are made from it, on any PC again, so a project stays portable and has no extra files.
2. **What decides is the error in pixels.** The simplifier says how far a lighter shape is from the full one. A level is allowed when that distance is under about one pixel on the real output. So size on the screen, zoom, lens and 4K are all in one number, and most changes cannot be seen at all.
3. **A level may be refused.** A shape that would open, lose its silhouette or its leaves keeps its fuller level. Better heavy than broken.
4. **One word for the author.** `Detail` on the Model node: `Auto` (start value), `Full`, `Light`. A second pin takes an own light model; it then wins over ours for the small sizes.
5. **Nothing else notices.** Touch, `ScatterOnMesh`, measuring and the photo of a scene always use the full shape.

6. **Copies come first** (owner, 2026-12-26: instancing is very important and has priority). A level that splits copies which were drawn together, and so costs more than it saves, is not used.

## 2b. Copies (instancing): what is there, and what is missing

**There today.** Every shape is an `InstancedMesh`, also a single one. Nodes with the same shape and the same material share one mesh: a thousand boxes are one call. From 1,000 copies on, a crowd is placed by the card itself (`card.ts`). A list on a pin makes copies.

**Missing.** `stage.ts` keeps a thing apart ("alone") for any of these reasons, also when its shape and material are the same as those of its neighbour. Many copies *inside* one such node are still one call; *two nodes* are two.

| Reason | Can it be joined? |
|---|---|
| a colour for each copy | yes: the colour is already a number of each copy, only the joining is missing |
| values for each copy (opacity, roughness, glow) | yes, when the materials are otherwise the same |
| swimming | yes, for the same model: each copy has its own row already |
| materials that are equal but were made by two nodes | yes: joined by what they say, not by which node made them |
| own depth material, own shader code | only when the code and its values are the same |
| skin and moving shapes | harder: all copies of one mesh share one pose. Poses in a picture on the card, one row for each copy (known as vertex animation textures). Also gives each copy its own time |
| clear things | seldom: they must be drawn from back to front together with others |
| placed by the card (a crowd) | one call for each crowd already; two crowds stay two |

## 3. How

**Levels.** `meshoptimizer` (MIT), its simplifier with attributes, so that normals, UVs and vertex colours count. Aims at about 50, 20 and 5 % of the triangles. A level is only **a new list of triangles over the same points**: skin, moving shapes, materials and pictures stay as they are, and the memory for all levels together is less than one more copy of the list. The package is in `node_modules` through three.js; it becomes a dependency of `ix-draw` of its own, with its notice.

**When.** Off the drawing thread (worker), while the scene is prepared, kept in memory by the print of the file's bytes. Until the levels are there, the full shape is drawn.

**Drawing.** `three-d/stage.ts` hangs one `InstancedMesh` for each pair of shape and material. With levels, a hung thing has up to four, one for each level, sharing the points and the material. Each image, a copy goes to the mesh of its level.

| Case | Way |
|---|---|
| places known to the processor | choose for each copy, write its matrix into the mesh of its level |
| places made on the card (`card.ts`) | the matrices cannot be read here, but the points they stand on are known. Points that stand still are put in **cells** once, by their place. A cell has one level, and is left out when it is out of sight. So 14,000 copies are perhaps 60 choices, not 14,000 |
| transparent, sorted by depth | one level for all of them, or the order breaks |
| skin and moving shapes | the same list of triangles, tried on the largest pose |
| depth and distance materials of a surface | the same level as the picture |

**No flicker.** A copy goes to a lighter level only when the error is under 0.8 of the limit, and comes back at 1. Only an own light model, whose error nobody knows, needs a short fade.

**Several eyes.** A lens, a second view or an output draws the same stage in the same image. The finest level that any of them needs is used.

**Out of sight (frustum culling; the owner wants it, 2026-12-26).** Today three.js leaves out a whole mesh when its sphere is outside the picture. That does not help where it matters: shells all around a pole are one mesh, and a part of it is always in the picture. Also, things with skin, moving shapes or their own depth material are never left out. New, in this order:

1. **Cells**: a cell outside the picture is not drawn.
2. **The far side** (not now: in the large scene all copies near the pole stand in front, so there is nothing to gain): a cell on a surface knows where its surface looks. When all of it looks away, as on the back of a pole, the body hides it and it is not drawn. Only for points that come from a surface that is itself drawn and not clear.
3. **Skin and moving shapes** get a sphere around the pose of this image, counted from the bones: tighter than one for all poses, and never too small.
4. **Tiny** (comes with the levels): under about 2 pixels. Not for things that glow: a far lamp is small and still seen.

Each eye (lens, second view, output) asks for itself. The shadow picture has its own test, from the lamp: a thing out of sight can still throw its shadow in. A small margin around the picture, so nothing appears at the edge when the eye moves quickly. What is left out stays ready on the card: it must come back without a stop.

**Shadows.** One level lighter than the picture, limited by the size of a dot of the shadow picture.

**Budget.** When the card stays over its time for about a second, the limit of one pixel rises in steps up to 3, and goes back slowly. It never changes pictures, light or the number of things. The author sees it in the measurements of the app.

## 4. Steps

**Order (owner, 2026-12-26, after the count):** C1 with one shared sun shadow, then D0 to D6, then I1 to I3. The count said why: the zoom of the large scene has 104 calls only, but 37.6 million triangles, and 49 to 65 % of the copies of its heaviest meshes are out of the picture. Calls are not the weight there. The levels and cells must keep copies together all the same.

**The cards (owner, 2026-12-26): all have at least 8 GB.** So memory is not what we work for; time in an image is. The shared shadow counts for its time, its 250 MB are a gift.

**C1 is built (2026-12-27).** 4K, RTX 5090, old and new in turns, two runs of the zoom and one of the dive each:

| | Triangles before | after | 3D on the card before | after |
|---|---|---|---|---|
| Zoom, close | 37.6 million | 18.3 million | 5.2 ms | 4.4 to 4.5 ms |
| Zoom, on the way | 18.5 million | 8.2 million (another moment, so not exactly the same view) | 4.0 | 3.3 to 3.6 ms |
| Dive | 5.4 million | 4.1 million | 2.2 ms | 2.2 ms |

The number of calls is the same, and so is the shadow (0.6 to 2.3 million triangles). The choice takes 0.06 ms of the processor in an image. The worst images did not change: they do not come from triangles. Drawn with and without it, the close view is the same in every pixel.

**What this says about the levels (D0 to D6).** 19 million triangles less gave 0.75 ms. So the 18 million that are left cost about as much, and the rest of the 4.4 ms are pixels, light and shadow. On this card that is the most that levels can gain in the zoom, and next to nothing in the dive. They pay on smaller cards, where triangles cost several times as much. So D0 should be measured on one of those before D1 is built.

**Where the code said otherwise.** Few copies are looked at one by one, not in cells: 6,600 of them take 0.07 ms. Only crowds that the card places have cells. A material with code of its author is drawn whole, because that code counts the copies.

**One shared sun shadow: not built, there is nothing to share.** At most three shadows are drawn in one image, not four, and they take 0.2 ms of the card in the zoom and 0.55 ms in the dive. No two of them fit together in the large scene: two have the same region but not the same things (30 and 49 that throw a shadow), two have the same things but look at another region. One region for both would make the shadow coarser. What was planned:

**The plan was: one shared sun shadow (with C1).** Each renderer of a scene has its own 4096 x 4096 shadow picture of the same sun, drawn again in each image: four in the large scene, 335 MB. The same scene, sun and region in the same image need one. About 250 MB less, and fewer shadow drawings.

Each ends with numbers before and after on the card at 4K, and with stills compared.

| Step | What | Done when |
|---|---|---|
| **I0** | Count for each moment: calls, triangles, meshes, single ones, and the reason for each that was kept apart; picture and shadow apart | the list is there, the largest reasons first |
| **I1** | Join what differs only by colour, by values for each copy, or by the node that made an equal material | fewer calls, the same picture; the tests that compare processor and card stay green |
| **I2** | Join swimmers of the same model | the same |
| **I3** | Copies of a moving model, each with its own time, in one call | a flock of a bone model: one call, no two in step |
| **C1** | Leaving out: cells, far side, spheres for moving models | the same stills, also at the edges and in a fast flight; triangles for each moment before and after |
| **D0** | Measure: triangles for each moment, time of points against pixels, also with a slower card imitated as far as possible | we know where triangles cost, and what is the most we can gain |
| **D1** | Levels from a file, in a worker, with the error; refusing broken ones | a sheet with every model of a test set at every level; looked at one by one, mussel-like shells, leaves and thin tubes among them |
| **D2** | Choice by error in pixels, for things and for groups; no flicker; the pin `Detail` | no visible change in a slow zoom; `Full` draws exactly what is drawn today |
| **D3** | The cells of C1 get a level each; tiny ones left out | 14,000 copies: the choice costs under 0.5 ms of the processor in an image |
| **D4** | Lighter shadows | stills with and without: no hole and no crawling |
| **D5** | Budget | an overloaded test scene comes back under its time, and does not swing |
| **D6** | The large scene: ours against the light models made by hand | the owner decides whether the hand-made ones go |

With each step: the node table, the skills for the assistants and the usage pages, in the same commit.

## 5. What can go wrong

- **D3 can cost more than it saves.** The processor is the tight point in the large scene, not the card. So groups and cells, never each copy in each image.
- **Models that are already light** (under about 500 triangles) get no levels.
- **More meshes are more calls.** Four levels of one shape are four calls at most, and an empty level is not drawn.
- **Hard edges and UV seams** stop the simplifier early. Then a level is missing, which is no fault.
- **Code nodes** (`ThreeJS`) draw what they like: not touched.
- **The joining rules stand twice.** `packages/ix-mcp/src/cost.ts` copies them from `stage.ts`, to tell an assistant why a scene has many drawings. Whoever changes them (I1 to I3) changes both, or lets `Stage` give its own list of reasons, which is better.
- **Parts made by hand are joined again.** Cutting a crowd into several nodes with the same shape and material does not help today: the app makes one mesh of them. Only the cells of C1 do.
