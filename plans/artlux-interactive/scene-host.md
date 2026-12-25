# The 3D scene of the table, exactly

> **2026-12-24. Tried in a hidden window: it holds** (§10). Coded in `packages/ix-scene`. It says how a block adds its things to the common background. It wins over [scene-contract.md](scene-contract.md) where they differ (§9). For the logic, [build.md](build.md) has the last word.

## 1. In one minute

- The table shows **one** three.js scene, drawn once per image. It never restarts.
- A **background** (a map, a ground, water) is always there. Each **block** adds a **layer**: its own objects, in the same space, under the same light.
- Background and layers are the same thing: a **scene file**, played by a node *Layer*. In the project's own graph, a *Layer* lives as long as the visit: that is the background. In a block, it comes and goes with the block.
- A layer **draws what it is told**. Everything that counts comes in by its pins. So it can be thrown away and made again at any moment.

```
Project:   SceneFile ground ─▶ Layer ─────────────────▶ Table · Background
           SceneFile stones ─▶ block Stones ─▶ Automata ─▶ Table · 3D Scene
Block:     In · Scene ─▶ Layer ─▶ Out · 3D Scene
           Damper ──────▶ Hour │ Tapped ─▶ …
```

## 2. The nodes

| Node | Where | Pins |
|---|---|---|
| `SceneFile` [3D] | outside blocks, like *VideoFile* | out: *Scene* (content). Setting: *File*, a folder of `assets/` |
| `Layer` [3D] | project or block | in: *Scene*, then **the inputs of the scene file**. Out: *3D Scene* (picture), then **its events** |
| `Table` [Outputs] | project | one more input: *Background* (picture) |

- **Where the pins of a *Layer* come from.** They are written in its setting *Pins* when the author drops a scene file on the canvas or on a block; the app reads them from `scene.json`. The block then stands without its content, as with films.
- **Another scene file is wired in:** a pin it does not know, or knows as another kind, is a warning on the node; that value is not sent. A pin that only the file knows keeps its default. *Take the pins of this scene* in the inspector writes them again; wires whose pin disappears are listed first.
- `3D Scene` is `{ kind: 'scene', run, node }`: a name, never pixels. *(2026-12-25)* The input *3D Scene* of the *Table* also takes several, and entities of the patch (*Box*, *Group*, a *ThreeJS* on *Table*) beside them. Mixes work as for films.
- An event of a layer is a hand: `{ kind: 'press', run, node, pin, data }`. If that run has ended, it does nothing and is logged. It arrives in the next frame.

## 3. A scene file

```
assets/scenes/stones/
   scene.json     { "scene": 1, "name": "Stones",
                    "inputs": [ { "name": "Hour", "kind": "number", "value": 12, "min": 0, "max": 24 } ],
                    "events": [ "Tapped" ] }
   scene.js       the code, one ES module
   …              models, textures, videos
```

```js
export default async function make({ THREE, assets, table }) {
  const shape = await assets.gltf('stone.glb');        // everything is loaded here, before the visit needs it
  return {
    layer({ seed, random }) {                          // one for each run; nothing slow. Same seed, same things
      const group = assets.copy(shape.scene);
      return {
        group,                                         // the host adds and removes it
        update({ t, since, dt, seed, weight, inputs, pucks }) { … },
        tap(hit, emit) { emit('Tapped', hit.object.name); },
        view: null,                                    // or { x, y, width }: where it wants the camera
        dispose() {},
      };
    },
    dispose() {},
  };
}
```

- **`THREE` is given by the host**, one copy for all. A scene file does not import its own.
- **Files** are reached through `assets` only, inside its folder. No network.
- **A film on the table** belongs to the three.js code (owner). In `make`: `const film = await assets.film('a.mp4')`. In `layer`: `const screen = film.screen()`, one for each place that shows its own moment. In `update`: `screen.at((t - since) / 1000, true)`. `screen.texture` goes on a material. It is silent, stays within an image of the time asked, and is given back with the layer. Example: `cards`.
- **Units:** 1 unit = 1 mm of the table. x to the right, y **down the table** is `z`, height is `y`. The camera looks straight down. The table's centre is not the origin: its top left corner is, as everywhere else.

## 4. One image

1. Read the values of the *Table* node: *Background* and *3D Scene*.
2. Open the mixes: each layer gets a **weight** from 0 to 1, the product of the amounts that lead to it. A layer that stands twice adds its weights. Nothing missing is replaced: the rest is the background alone.
3. A layer never seen: `layer()`, then `update`. A layer whose run is no longer in the visit: removed and disposed. **Weight 0 while its run lives: kept, hidden, still updated.**
4. `update` for each *(2026-12-25: it may also set outputs with `out` and send events with `emit`; both arrive in the next image)*, the background first, then by run and node. Never in the order of the file.
5. The camera (§5), then **one** `render`.

**Fades: a fine grain** *(tried 2026-12-24)*. Each pixel shows one layer or the other, and the share of pixels follows the weight. Depth, shadows and glass stay right, in one render. A layer with `fades: true` does it itself (things that sink, grow or fly away), and the host changes nothing. The first idea, see-through copies of the materials, looked wrong: one saw through a stone into its own back, its shadow stayed black, and the bare background shone through in the middle of a change. **The grain is to be judged on the real table.**

**A layer whose block has ended** but that still stands in the picture is fading out ([build.md §5](build.md)): it goes on with its last inputs until it is no longer in the picture. `draw` gives these layers back as `ending`: the app saves them with the visit, so that a restart in the middle of a fade shows the same picture.

## 5. The camera

- The background has the first word: its `view`, or the whole table.
- A layer with a `view` pulls the camera by its weight: result = background × (1 − sum of the weights) + each view × its weight, the sum being brought back to 1 if it is above. So the camera moves during the fade, without a jump, and comes back by itself.
- `width` is mixed on a logarithm, so that a zoom seems even.
- The **puck pages never move** with the camera: they stand above, in millimetres of the table.

## 6. Touch

- The app gives a finger in this order: puck, page, band around the puck, **scene** ([scene-contract.md §6](scene-contract.md)). Who gets it keeps it until it lifts.
- The host looks for the nearest object under the finger, among the layers with a weight of 0.5 or more, and then the background. An object without `userData.touch = true` is looked through.
- **A tap** is a finger that lifts within 10 mm and 500 ms of where it came down. `cancel`: nothing happens.
- A layer asks for more with `finger({ kind, id, x, y, hit }, emit)`: *down*, *move*, *up*, *cancel*. Down is always followed by *up* or *cancel*, also when the layer goes away.
- `emit` with a name that is not in `events` is a problem, shown on the node.
- An entity of the patch is touched through its *Touchable*. It is asked beside the layers: the nearest one gets the finger.

## 7. The rule that makes it safe

**Same inputs, same time, same seed: the same picture.** `update` gets the time since the run started, not only the step. So after a crash, a reload or an *Undo*, the picture is back without a story to tell again. What a layer remembers may only be decoration.

| What goes wrong | What happens |
|---|---|
| `make` fails, or takes more than 20 s | the piece runs without that layer; the problem is on the node, with the file and the line |
| `update` throws | the layer keeps its last picture; after 60 images in a row it is hidden. The others go on |
| not a number in a position | the host does not look for it; the layer's test does (§8) |
| the graphics card is lost | everything is made again from the scene files, and updated once. Not back after 3 s: a new page, and it counts as a stop |
| the page hangs | the app sees no sign of life for 5 s and reloads the page. **The puck pages are in the same page**: they come back with it. The visit is in the main process and goes on |
| the author saves `scene.js` | that file is loaded again and its layers made again; the rest does not move |
| textures or shapes left behind | the host counts them after each `dispose` and names the file |

## 8. What a scene file must pass

A test that anyone can run, without the table: made and disposed 200 times, the memory of the graphics card is the same · the same `t`, inputs and seed give the same picture, whatever came before · weight 0, 0.5 and 1 · every input at its two ends · nothing that is not a number · less than 4 ms of processor for each image.

## 8b. Eight traps

1. **`layer()` makes new things each time.** What is made in `make` and shown by two blocks at once can stand in only one place: copy it with `assets.copy(…)` (`clone()` breaks models with a skeleton). The host refuses a thing of `make` that hangs uncopied in a `group`, and says so. A **material** of `make` stays shared, and nobody says it: colour it in one block and the other changes too.
2. **Load in `make`, never in `layer` or `update`.** `layer` is not `async`: the host refuses it, with the reason.
3. **Colours** that come in: `material.color.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace)`. Without the last word they are too pale.
4. **Set, do not add:** `x = speed * t`, never `x += speed`. The second one is somewhere else after a reload. And `t * speed` jumps when `speed` is an input that changes: wire an *LFO* and use its *Phase*, or let the input change how far, not how fast.
5. **Time in a shader** loses its precision after some hours: send it already wrapped, `t % period`, as `water` does.
6. **Chance** comes from `random`, once, in `layer`. Never `Math.random()`.
7. **An endless loop freezes the table** for 5 s, and again after the reload. In the app only the end of the whole page stops it: after two stops that code is set aside until it is changed. `scene-check` cuts it after 20 s and says where it is: run it first.
8. **What `update` exchanges, `dispose()` gives back.** The host cleans what hangs in `group` at the end. A texture or a shape that was replaced before that is yours.

## 9. What changes

| Before | Now | Why |
|---|---|---|
| a scene is a web page in its own frame | a module in the host's scene | things of a block must stand **in** the common background: same depth, light and water. A frame can only be laid over it |
| messages in both directions | `update` with everything, `emit` for events | nothing to miss, nothing to replay |
| `keep` | a channel | one place for what must be kept |
| `propose` a value | an event, and the logic writes the channel | the logic is the only one that writes, with the hands |

**The price:** code of a scene that never ends blocks the whole page for 5 s. A frame would not protect from it for sure either (its old §10 said *to prove*). Three.js code found elsewhere needs its three.js import removed. A complete web page as a scene can come later, as a node of its own; it would cover the table, not mix with it.

## 10. Proved, and not

| | Result (2026-12-24, RTX 5090) |
|---|---|
| Water and three blocks of 100 objects, all fading, in 4K | 2.7 ms of graphics card, 3.8 ms of processor (worst of three runs: 7 and 10). **Not yet beside a film of the engine** |
| Fades | copies of materials refused, grain kept (§4) |
| Reload during a fade | the same picture, to the pixel; 0.15 s for two small scenes |
| Made and removed 200 times | nothing left on the graphics card |

**Found while trying, now the rule:**

- **Only the background has lights.** A light in a layer is switched off with a warning: changing the number of lights builds every shader again, which would be seen. A background without a light gets the lamp of the host.
- A layer is made again when its `since` changes: so the background too starts again at a new visit.
- The camera zooms with its lens, at a fixed height. Fingers and pucks reach the scene in its own millimetres, also when it is zoomed. A tap hits what was there when the finger came **down**.
- The host cleans up what is in `group`. `dispose` is for the rest.
- `scene.js` may import files of its own folder. Importing three.js is refused, with the reason.
- After loading, a hidden copy of each layer is drawn with each input at its two ends, whole and fading, with and without glass, and the textures go to the card. The number of lights never changes. So nothing jerks when a block starts. This is done in small steps beside the table (`kiln.ts`): the page goes on drawing, a file that is not ready is in `waiting`, and `load()` is over only when all is ready. A file that was saved plays on in its old form until then. Ten heavy files with new shaders: about 2 s, and never more than about 80 ms from image to image on an RTX 5090 (before: one image of 5 to 10 s).
- `load(files, table)` gets the size of the table **before** the first image. Otherwise everything is made for 1660 × 934 and made again when the table has another size.
- A mistake while drawing hides only the layer that made it; the same image is drawn again without it.
- *Transform* of a *Layer* places the whole of it from outside. Taps, pucks, shadows and `view` follow.
- `strict` (wrong names are refused, with the nearest right one) is for authors: the test and the preview, never the real table.
- The page needs `blob:` in `script-src` and in `media-src`.

Still to do:

1. The [map made as a trial](parts.md) carried over as a background, unchanged for the eye.
2. Hours without a stop, on the PC of the table; models with a skeleton.

## 11. The page of the table

`packages/ix-scene/src/table-page`: the 3D scene, and above it the pages of the pucks. The same page stands on the real table (a window) and inside the simulated one (a frame).

- **A process of its own.** It has its own address and its own rules (`tablePolicy`). A scene that never ends stops this page, not the app.
- **It knows nothing by itself.** It says HELLO, gets a port, and is told everything: `start`, `project`, then one `image` after the other, with the patched nodes that have `changed` and those that are `gone` (`messages.ts`). So it comes back alone after a reload or a crash.
- **The app uses `createTableLink`** (`@artlux/ix-scene/table-link`). It sends only what changed, never more than three images ahead, and loses no touch. `pause(true)` while nobody sees the table.
- **`dead`:** no answer for 5 s (30 s until the first whole image). End the *process* of the frame, then load it again: a new frame would get the same process, still in its loop. Do the same when no HELLO comes.
- **Which scene never ends?** The page says what it runs. Named twice: that scene is set aside until it is saved, all else stays. Named by nobody (a timer, after an `await`): from the second stop on, half of the scenes run alone, then the other half, until one is alone and the page stops twice more. Only that one is set aside, and as it may be innocent, it is tried again after 10, 30, then every 60 minutes, when nobody touches the table. A timer set inside of its functions belongs to a scene: it is named, and ends with it. A page that loads itself again counts as a stop.
- **The 3D goes off** after three stops in a minute that no scene explains, or two loads that took too long. The pucks stay. It is tried again by itself after 2, 5, then every 15 minutes, when nobody has touched for 8 s, and at the latest 5 minutes later. Ten good minutes reset this. Saving a scene tries at once.
- **A scene can only press, turn and say its outputs.** The app takes from the page buttons, events, dials that lie on the table now, and the outputs that a node really has, of the right kind. Everything else is dropped and said once.
- **Fingers** come from the recognition, never from the browser: a button of a puck page first, then nobody in the 55 mm around a puck, then the scene.
- **The points of the glass** go to the app as they come, in mm, with their time. Nothing is smoothed, so they can be recorded.

Test: `node packages/ix-scene/test/table.cjs`. Not tried yet: a real touch table, and a whole day.

Open: a scene can still use WebRTC, a way out to the network that the rules do not stop; and `localStorage` is shared by all projects. Both belong to the frame of the app.
