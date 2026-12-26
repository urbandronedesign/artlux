# Your own three.js code, and an assistant that can write it

> **2026-12-25. Being built.** Two things: the node *ThreeJS*, and a door for any assistant that speaks MCP. [scene-host.md](scene-host.md) and [mcp.md](mcp.md) stay right for what is not said here.

## 1. In one minute

- **ThreeJS is a node.** Double-click it: the code on one side, the picture on the other. *+ Input* and *+ Output* make its pins.
- The code stands **in the node**, in the project. Undo, copy and a shared block carry it. Nothing to install, no folder to make.
- It makes a **picture**, for a screen, a timeline, lights. With *Space* on *Table* it puts things into the 3D scene of the table instead.
- **Any assistant** can be plugged in: one address, one key. LlmOnLan, Open WebUI, Claude Code, others. It proposes; you accept.

## 2. The node

| | |
|---|---|
| *Space* | **3D**: its own scene, its own camera, y up. **2D**: flat, in pixels, 0,0 in the middle, y up; `stage.paper()` gives a sheet to draw on. **Table**: things in the scene of the table, in millimetres, as a *Layer* |
| *Width*, *Height* | of its picture, in pixels. Not used on the table |
| Inputs | number, switch, text, choice, colour, point, list, **picture** (a film, an image, a live feed: a texture in the code) |
| Outputs | the same without picture, and **events** |

The code is that of a scene file (`make`, `layer`, `update`, `tap`, `finger`, `dispose`), with this added:

| | |
|---|---|
| `make({ THREE, assets, table, stage })` | `stage`: `width`, `height`, `space`, `paper(width?, height?)` → `{ ctx, width, height, mesh, texture, changed() }` |
| `layer()` may give `camera` | 3D and 2D. Without one: 3D stands 5 away and looks at the middle; 2D sees the whole sheet |
| `update({ …, out })` | `out('Height', 3)` sets an output. The patch has it one frame later |
| `emit('Tapped')` | fires an event; also given to `update` |
| lights | the scene's own in 3D and 2D. On the table only the background has lights |

**Rules.** An output starts with the value in its pin, holds what the code last gave, and goes back when the block starts again. A name that is no output, or a value of another kind, is a problem on the node. More than 200 changes of outputs in one image are cut and said. One output may be about 100,000 letters long: more, or anything that is not a number, a switch, a word, a colour, a point or a list of these, is dropped and said. What a block says after its end is dropped, and written in the log. Typing code or adding a pin keeps the outputs that stay; another *Space* begins again. Pins that cannot be read are refused, because they would take every wire off the node.

## 3. Where it runs

| *Space* | Page | Its picture |
|---|---|---|
| Table | the table page, as today | in the scene of the table |
| 3D, 2D | a page of its own, never seen, in a process of its own | in the app: a canvas. On real outputs: a shared texture to the engine, like a live feed |

- The same rules for the code as in the table page: no network, no files but those of the project, nothing of Node or Electron.
- **A loop that never ends** stops this page only: after 5 s its process is ended and made again; the same code twice in a row is set aside until it is changed. The table, the films and the logic go on.
- **Saving** a change: the old code plays on until the new one is ready, and stays when the new one is wrong.
- Only what is seen is drawn. What nobody shows costs nothing, but its outputs still move if they are wired.

## 4. The code page

Code · picture · pins · problems. The line of a fault is marked. Applied by itself half a second after the last key when it can be read; *Undo* of the project takes it back in steps that make sense, not letter by letter. *New from*: 3D, 2D, Table, Shader, Particles, Picture in, Model.

## 5. The assistant

| | Before | Now |
|---|---|---|
| Who | Claude | anyone who speaks MCP over HTTP |
| Address | a port that may change | **`http://127.0.0.1:41870/mcp`**, always; another only when chosen by hand |
| Key | new at each start | **stays**, until *New key*. An assistant remembers it, and must not be told again each morning |
| On | off at each start | the same, and *Open with the app* for who wants it |
| Connect | one line for Claude Code | one *Copy* for each: LlmOnLan, Open WebUI, Claude Code, other |

Not changed: this PC only, no web page may call it, propose only, never where an existing output sends, never files.

**Why a key that stays is accepted:** it opens a door that only this PC can reach, and what comes through is only proposed. The key is in the profile of this Windows user, never in a project.

**Small models** choose badly among many tools and lose long JSON. So: few tools, one job each, short answers, an example in each description, and code as a plain text, never as JSON in JSON.

| New tool | Does |
|---|---|
| `write_code` | proposes a node *ThreeJS*, *Shader* or *ShaderMaterial*, or a change of one. It tries the code first, and what does not run is refused once with its fault |
| `try_code` | runs such code in a closed test page and answers *it runs*, or the fault with its line, and a small picture. Nothing in the project changes. So it repairs its own faults before it proposes |

`look` gives the code of a node when asked for that node only.

**LlmOnLan** has no field for other people's servers: each app is a row in its own settings. That row is made in LlmOnLan, not here (owner, 2026-12-25). What it needs is written in [llmonlan.md](llmonlan.md). Until then the address and the key can be added by hand in Open WebUI, and are lost when LlmOnLan starts again.

## 6. Order

| | What | Finished when |
|---|---|---|
| 1 | contracts, starters | done |
| 2 | outputs through the visit: `gave` | done |
| 3 | code in the table page; the page for 3D and 2D | the three starters run; a loop stops nothing else |
| 4 | the picture in the app and on real outputs | a cube on a simulated screen, then through the engine |
| 5 | the code page, mounted in the canvas | a student makes a pin and sees it on the node |
| 6 | the assistant's door and tools | the client that Open WebUI uses passes every tool; a small local model makes a moving scene |
| 7 | lesson, review, repair | as for every part |

## 7. Used as a student would (2026-12-26)

14 nodes were written from the documentation and the skill only, and played in a block on the hidden page: a drawing, every kind of pin, an event that moves an *Automata*, a pull with a finger, a film and an image as texture, files, 6000 instances, sand that keeps its state, pucks, two shaders, two copies with their own lists, an example of three.js, a game of life. 13 ran as written. One did not: nothing said what `finger` is given. Then about 70 mistakes were made on purpose.

**Held:** a mistake never stopped the page or another node. An endless loop is set aside after two stops. Over 210 restarts of a block the textures, the shapes and the memory stay bounded, also when the code forgets `dispose`. A change of the code while it plays begins the state of the scene again; the outputs go on.

**Repaired:**

| Was | Is |
|---|---|
| "THREE.X is not a constructor" for an addon, an old name or a typing mistake | says what it is called now, or what to do instead |
| `THREE.TextureLoader` and old names such as `sRGBEncoding`: silent | a warning with the right line |
| a colour of an input given whole to three.js or to a sheet: silent, wrong colour | a warning with the right line |
| a place that is not a number, an `update` of 50 ms: silent | a warning |
| `mesh.position = …`, a forgotten `new`, `await` outside of an `async` make, something undefined | the words of JavaScript, and after them what to do |
| an output that gets something wrong | says what it got |
| `group: paper` | "Write: group: paper.mesh" |
| TypeScript and round quotes passed the check of the page *Code* and went into the project | stopped there, with the line |
| "Ask for it: make({ …, stage })" was written, but never matched a real message | it is made where the message is made: `ix-scene/src/plainly.ts` |

The guide and the skill now explain `finger`, a colour on a sheet, a film through a *Timeline*, and *Make it fit*.

**Left, on purpose:** a sheet without `changed()` says nothing. (`fetch`, `alert`, `setTimeout` and a texture larger than the card allows are told since 2026-12-26.) Code that is a scene of its own (no group, one object) is refused with a general sentence.

**Proposals, the most useful for students first.** Each changes the contract. The first four are made, see below.

1. *(made)* A colour of an input that works as it is, in `color.set(…)` and in `fillStyle`.
2. *(made)* `tap` and `finger` also in the spaces 2D and 3D.
3. *(made)* `noise(x, y, z)` in *ThreeJS*, the same as in the shaders.
4. *(made)* A few checked helpers from the addons: a camera that one turns, rounded boxes, merged shapes, 3D text, glow.
5. More than one picture as output.
6. Code that two nodes share: a file of the project that both may import.
7. The level and the bands of the sound as a word of `update`, without wires.
8. Keys and the mouse, for work on the desk.
9. TypeScript, with its types taken away before it runs.

The time since the last image (`dt`) and a chance that repeats (`random`) are there already.

## The first four, 2026-12-26

| What | How it is made, and why so |
|---|---|
| Colours | An input of the kind colour is a `Tint` (`ix-scene/src/colour.ts`): `r`, `g`, `b` as before, and it writes itself as a CSS colour, so a canvas takes it. `THREE.Color` learns once, in `set` and `copy` and its sums, that such a colour is meant as on a screen. A list or a CSS text in its place would have broken the code that exists. Half seen through is `.alpha(0.5)`, because the colour of a pin has no alpha |
| Fingers | The code hears them where the picture is drawn (`studio.ts`), after the way back through crop, turn, *Mapping*, slices, *DrawPicture* and a *Quad* in a 3D *Renderer*. When a tap is a tap is decided in `ix-contracts/src/touch.ts` alone. Places are pixels from the top left corner, as on a sheet; `finger.point` is the same in the scene |
| `noise`, `clouds`, `cells` | The same hash in whole numbers as `shaders/lib.ts`. Against a shader at 2304 places each the farthest was 0.00002, and 0.004 for the edge of a cell: a shader counts with 7 digits |
| `orbit` | Plays the node *TouchOrbit*, so there is one rule for a hand |
| `roundedBox`, `mergeShapes`, `textShape` | Addons of three.js, loaded only when the code names them. The font is the one of the node *Text3D*; `assets.font` takes TTF, OTF and WOFF |
| `glow` | The bloom of our own *Effects* (`Finish`). `UnrealBloomPass` of three.js loses what is transparent |

**On the table**, a picture of a *ThreeJS* (2D, 3D) works as Background, straight or through DrawPicture, Renderer, Mask, Blend and effects. The studio page draws it once and hands small copies to the page of the table, the same way live pictures go (`from: 'code'` in `link-parts.ts`), so slow or endless code stops neither the table nor the puck pages. Fingers go back over the same link. It is two or three images late. Proven in `tests/interactive/code-on-table.cjs`.

**Not made:** fingers for a *Table* node that hangs in a 3D *Renderer*, and for a *Quad* that the graphics card places in a crowd.

Proven in `packages/ix-code/test/helpers.cjs` (a real browser) and `packages/ix-scene/test/helpers.test.ts`.
