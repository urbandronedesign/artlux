# ix-draw

Draws what authors patch with nodes: 3D, 2D and shaders. It knows no window, no graph and no project. A page gives it a `THREE.WebGLRenderer` and the list of nodes; it gives pictures back.

```ts
import { createDrawer, VIEW } from '@artlux/ix-draw';
const drawer = createDrawer({ renderer, leaf, read, busy, aside, cost, makers, ownCanvas: true });
drawer.tell(changed, gone);                              // Drawn[] of ix-graph, only what is new or changed
const pictures = drawer.pictures(['0/n4', '0/n4' + VIEW], { t, dt, seed });
drawer.show(pictures.get('0/n4')!, x, y, width, height); // onto the canvas
drawer.said();                                           // problems, outputs and events of nodes, for the graph
```

**Pictures.** RGBA8, coded as on a screen (sRGB), premultiplied, v up: what a canvas and the engine hold. A sampler gives these numbers as they are. Each picture is drawn once for an image, however many read it; one that nobody asks for is not drawn; after 10 s its things are freed. The same inputs, `t` and `seed` give the same pixels. Without a Width and Height a picture is as large as the first picture on its pins that has a size, else 1920 x 1080 (`plans/artlux-interactive/draw.md`); no side is over 4096. What goes wrong with one node is said there, and never takes the pictures of the others.

**What the page gives** (`DrawerIn` in `src/api.ts`). `leaf`: a film, an image or a feed as a three.js texture (sRGB, straight alpha, `needsUpdate` for each new image). `read`: a file of the project. `busy`: called before a node runs, so the page can name one that never ends. `aside`: a reason not to run a node; its last picture stays. `cost`: what a picture of a node took the graphics card. `makers`: nodes of the page itself, such as ThreeJS. `ownCanvas`: nobody sees the canvas, so it may grow. `fit`: on a card that is too slow, 3D pictures are drawn smaller and enlarged (`src/core/fit.ts` chooses, `src/three-d/enlarge.ts` enlarges); leave it out for pictures that are kept.

**The author's view.** `drawer.view(key, { camera?, angle?, helpers })`, then ask for `key + VIEW`: a second picture, with grid, axes and signs for lights and the camera. What is only a hint (a Quad without a picture, a Curve without lists) is seen there and never in the plain key. So a window or a preview asks for `key + VIEW`, an output for `key`.

**One thing alone.** `drawer.look(ref, size, now)`: an entity, a material, effects, a paint, a layer. Null when there is nothing to show (a camera).

**The table.** `drawer.entities(refs, now)` gives one stable `THREE.Group` for a list of names. Add it once, call `entities` for every image, before the page renders. Lights, fog and sky are refused there, in words. Meshes with `userData.touch` can be touched: `drawer.touch(object, instanceId, 'down' | 'move' | 'up' | 'cancel', finger)`.

**Fingers on a picture.** `drawer.tap(key, at, kind, finger)`, `at` in units from the middle, y down, 1000 = the height. It goes through filters to the picture that knows fingers, and to the place that is seen there: Crop, Kaleidoscope and the effects that bend a picture (`src/core/bends.ts`: the same functions as in the shader) move it, Blend asks the upper picture first and then the lower, a fade gives it to the part that is seen more (`src/core/picture.ts`; Displace is not followed). What the filter Mask hides cannot be touched. A touch looks at 512 places at most, and goes round a ring of wires once. A thing with Opacity 0 can still be touched: an invisible zone.

**Lists.** An empty list means none: no copy, no light, and nothing is drawn with that paint or material. A null in a list is the value of the contract. One node makes at most 64 different forms (Round, Thickness…): with more, copies share the nearest one and keep their whole size. 1,000 different texts at most.

**Points.** `Scatter` gives `Points` (`three-d/points.ts`): a matrix, a number and perhaps a colour for each. They are never changed after they were given. A new 3D maker with a `Transform` takes them by itself (`withPoints`). From 1,000 copies on the card places them (`card.ts`; `crowd.ts` has the sums two times, for the card and for the processor: change both). `spots.ts` holds the places that push and their trails, `places.ts` finds the place on a thing under a finger. `scatter.ts` knows no node and no card.

**Out of the picture.** Of a mesh with many copies and at least 20,000 triangles only the copies in the picture are drawn (`three-d/seen.ts`), still in one call. Those that are seen stand first on the card, then those that only throw a shadow into it, then the rest; `mesh.count` is smaller only while three.js draws. Each eye chooses for itself, in 0.06 ms for a large scene. The points of a crowd that the card places lie in cells of up to 32. What has bones or forms, or swims, gets a ball around it as it is in this image. Drawn whole: a material with code of an author (it counts the copies, or moves the points), clear crowds on the card, things on the table. A finger still finds all copies. `CULL.use = false` turns it off, `CULL.all = true` draws all in the same order: for tests.

**Too heavy.** A node whose picture takes the card over 250 ms twice, or over 1 s once (never its first picture alone), is no longer drawn: its last picture stays and it is said. It is tried again when one of its inputs or files changes. The author's own view is judged by itself. This needs an answer from the card first: one single picture that takes seconds is not stopped.

**A lost graphics card.** Everything is freed; when the card is back all is made again. A Feedback starts from nothing.

**A new node.** A paint, a material and a picture change in place, and what uses them is not made again. A maker that copies one says `copies: true`: then it is. A row in `ix-contracts/src/draw.ts`, and a `Maker` in `src/three-d`, `src/two-d` or `src/shaders`. 3D makers give descriptions (`entity.ts`), never three.js objects, because one wire can go to two renderers; `stage.ts` hangs them. Never use `CustomToneMapping` elsewhere: its shader is ours.

**Sea.** `sea.ts` is a step over the finished picture, not a material: the scene is drawn dry, with its depth, then the surface, then the water in front of and behind the glass, then the line. So each thing gets the colour of the water by its real distance, whatever it is made of. What writes no depth is taken for what lies behind it. `sea-real.ts` holds the look *Real*. The waves are in `ix-contracts/src/waves.ts` and once more in the shader: change both, `sea-real.cjs line` compares them. The size of a pixel on the water is counted (`foot`), not measured with `dFdx`: at a crest that gives feathered edges.

**Particles.** `particles.ts` holds the state and the two programs of the card: one moves, one writes places for *CopyToPoints* into the buffer that `card.ts` reads. `particle-dots.ts` draws the soft dots after the scene, its water and its blur. Chance comes from whole numbers, so it is the same on each card. Nobody on the page knows where one of them is: `Swarm.peek` asks for some dozens and takes the answer when it has come. A maker with `watches: true` (*WorldToScreen*) is brought up to date after the pictures, as long as one of its sources is drawn.

**Clear things.** They leave no depth. `clear.ts` draws it for the blur alone, when *Effects* says so.

**Tests.** `npm run ix draw` (no window). Then, in a hidden window: `node packages/ix-draw/test/three-d-real.cjs`, `two-d-real.cjs`, `scatter-real.cjs`, `crowd-real.cjs`, `sea-real.cjs`, `particles-real.cjs` (`faults` plants mistakes in its shader: each must be found), `shaders.cjs`, `texture-fx.cjs`, and `look.cjs three-d --out sheet.png` for a sheet to look at. `texture-sheet.cjs --photo <picture> --out sheet.png --all` shows every effect on a real picture. They draw with the processor. `IX_ANGLE=default` is the real card: only to measure (`three-d-real.cjs speed`, `particles-speed.cjs`), one at a time.
