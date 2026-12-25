# Writing a 3D scene for the table

A scene is a folder with two files: `scene.json` says what it is called and what comes in and goes out, `scene.js` draws it with three.js. In the app a *Layer* node plays it. No build, no import of three.js, no server.

```
node packages/ix-scene/preview.cjs     <folder>   look at it live; it loads again at each save
node packages/ix-scene/test/scene-check.cjs <folder>   look for mistakes; prints where the sheet of pictures is (--help: more)
```

**Start:** copy `examples/template`. Then read `stones` (taps), `pucks` (things that react to pucks), `cards` (pictures, a film, texts), `water` (a background with its light and a shader).

## The three moments

| | When | What for |
|---|---|---|
| `make({ THREE, assets, table })` | once, before the visit; may be `async` | load files, make shapes and pictures that all blocks share |
| `layer({ seed, random })` | for each block that shows the scene; **not** `async` | its own things, in a new `THREE.Group`. Gives back `{ group, update, tap, … }` |
| `update({ … })` | for each image, 60 times a second | put everything where it is **now**, from the time and the inputs |

**The one rule: compute, never add.** `x = speed * t`, not `x += speed`. The app may throw your layer away and make it again in the middle of a visit. It must then look the same.

## Units

Millimetres of the table: `x` to the right, `z` **down the table**, `y` up towards you. `0, 0, 0` is the top left corner, on the ground. **Times are milliseconds** (`t / 1000` = seconds). Angles in three.js are radians, a puck's angle is in degrees.

## `scene.json`

```json
{ "scene": 1, "name": "Birds", "inputs": [{ "name": "Wind", "kind": "number", "value": 0.3, "min": 0, "max": 1 }], "events": ["Tapped"] }
```

| `kind` | `value` | Other fields | In `update` |
|---|---|---|---|
| `number` | `0.3` | `min`, `max`, `unit` | a number, always inside its limits |
| `switch` | `false` | | `true` or `false` |
| `text` | `"Hello"` | | a text |
| `choice` | `"spring"` | `choices`: `["spring", "summer"]` (needed) | one of these texts |
| `colour` | `{ "r": 1, "g": 0.5, "b": 0 }` | | the same, 0 to 1. `material.color.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace)` |
| `point` | `{ "x": 0, "y": 0 }`, mm on the table | | the same. It is **not** changed by the *Transform* of the layer, as a puck is |
| `list` | `[]` | | a list |
| `picture` | none | | a `THREE.Texture`, or `null` while there is none: a film, an image, a live feed, another node |

An input that nothing is wired to has its `value`. `Scene`, `Transform` (inputs) and `3D Scene` (event) are taken: every *Layer* has them.

`outputs` are written like `inputs` (no `picture`). `update` sets them with `out`.

## What `update` is given

| | |
|---|---|
| `t` | the clock of the visit, ms |
| `since` | when this block started: `t - since` is its own time |
| `dt` | ms since the last image, 0 at the first. For decoration only |
| `inputs` | `inputs.Wind`, written exactly as in `scene.json` |
| `pucks` | the pucks on the table now: a list of 0, 1 or 2 |
| `weight` | how much of the layer is seen, 0 to 1, during a fade. You need it only with `fades: true` |
| `seed` | a number of this layer, always the same in this visit |
| `out('Height', 3)` | sets an output. Only what has changed travels, 200 changes in one image at most. The patch has it one image later |
| `emit('Tapped', data)` | sends an event, as in `tap`: once, when it happens, not in each image |

**A picture that comes in** belongs to the host: put it on a material in `update` (`material.map = inputs.Film; material.needsUpdate = true` when it was `null` before), and never `dispose` it.

**A puck:** `puck` (1 or 2), `at.x`, `at.y` (the middle of the disc; `at.y` is **z** in the scene), `angle` (degrees, clockwise, 0 = its front points to the top of the table), `turned` (degrees since it was placed, over several turns), `state` (`'here'`, or `'lost'` for the short moment the table does not see it).

**`table`** (from `make`): `width`, `height`.

**`random()`** (from `layer`): 0 to 1, like `Math.random()`, but the same numbers again after a reload. Use it in `layer`, not in `update`.

## What `layer` may give back

| | |
|---|---|
| `group` | needed: everything hangs in it |
| `update(now)` | see above |
| `tap(hit, emit)` | a short touch on a thing with `userData.touch = true` |
| `finger(finger, emit)` | every movement: `kind` (`down`, `move`, `up`, `cancel`), `id`, `x`, `y` (as `at` of a puck), `hit` or `null` |
| `view` | `{ x, y, width }`: where the camera looks. Change it in `update`. `null`: the whole table |
| `fades: true` | you make the fade yourself, from `weight` |
| `dispose()` | give back what does **not** hang in the group any more, such as a texture you exchanged |

**`hit`:** `object` (the thing you marked), `point` (where), `instance` (which one, only in an `InstancedMesh`).
**`emit('Tapped', data)`** sends an event of `scene.json` out of the node. `data`: a text, a number, or nothing. A tap changes nothing by itself: the logic answers, by an input.

## `assets`: the files of your folder

All of them only in `make`, and with `await` (except `copy`).

| | |
|---|---|
| `await assets.texture('wood.jpg')` | a picture. For heights, normals or masks: `texture('n.png', { data: true })` |
| `await assets.gltf('tree.glb')` | a model: `.scene`, `.animations` |
| `assets.copy(model.scene)` | a copy for one layer: a thing can stand in one block only |
| `await assets.film('sea.mp4')` | a film. In `layer`: `const s = film.screen()`, `map: s.texture`. In `update`: `s.at(seconds)`, or `s.at(seconds, false)` to stand still |
| `await assets.json('data.json')`, `text`, `bytes` | the content of a file |
| `await assets.has('x.png')` | is it there? |
| `await assets.url('x.svg')` | an address, for an `<img>` |

`scene.js` may be cut into files: `import { bird } from './bird.js'`. Nothing comes from the network.

## Light, shadow, place

- **No addons of three.js** (`three/addons/…`). Models: `assets.gltf(…)`, copies: `assets.copy(…)`.
- **`layer()` gives a new `THREE.Group` each time.** The background colour, environment and fog of a `THREE.Scene` are not used.
- **At most 4 lights with a shadow of one kind** on the table at once, also while one background changes into another: take 2 for each. More of them stop the table for a moment.
- **Only the background lights the table.** A light in a layer is switched off, and you are told.
- For a shadow: `thing.castShadow = true` and, on what lies under it, `receiveShadow = true`.
- **`Transform`** of the *Layer* node moves, turns or sizes the whole layer; your code does not notice. Pucks, fingers and hits arrive **in your own millimetres**: a flower that opens around a puck still opens where the puck is. (So the angle of a puck is also counted from your layer.) `view` moves along. Pressed to nothing, the layer sees no pucks.
- `table.width` stays the size of the real table, also in a layer that was made smaller.

## Recipes

**1. A soft change.** Do not remember in `scene.js` when something began.
- *A number that jumps:* put a `Damper` before the input. `inputs.Lift` then moves softly by itself.
- *A text or a choice that changes:* put a `Transition` before the *Layer* and wire its three outputs to three inputs: `Before`, `Now` (texts) and `Change` (a number, 0 to 1, first value 1).

```js
under.material.map = pictures[inputs.Before];
over.material.map = pictures[inputs.Now];        // it lies 1 mm higher, with transparent: true
over.material.opacity = inputs.Change;
```

**2. A speed that changes.** `angle = t * inputs.Wind` **jumps** when Wind moves: after an hour, a small change of Wind is multiplied by an hour. Only a speed that never changes may be written `t * 0.3`. For something that swings, let an `LFO` do it (its *Speed* may change at any time) and take its value as an input: `boat.rotation.z = (inputs.Swing - 0.5) * 0.4`. Or let the wind change *how far*, not *how fast*: `Math.sin(t / 900) * inputs.Wind`.

**3. Reacting to pucks.** From where they are now, nothing else. All of it is in `examples/pucks`.

```js
for (const puck of pucks) {
  const dx = thing.x - puck.at.x, dz = thing.z - puck.at.y, far = Math.hypot(dx, dz) || 1;
  const push = Math.max(0, 1 - far / 200) * 80;   // 200 mm around the puck; 80 mm at most
  x += dx / far * push; z += dz / far * push;     // x and z start again from thing.x and thing.z in each image
}
```

To let things come back slowly when a puck is lifted: a `Puck` node, its *Here* through a `Damper`, into an input.

**4. Water with shadows.** A `ShaderMaterial` of your own never shows a shadow, even with `receiveShadow = true`. So let three.js make the material, with its light and shadows, and only paint its colour:

```js
const time = { value: 0 };                                    // in layer(); update() writes time.value
const material = new THREE.MeshStandardMaterial({ roughness: 0.5 });
material.onBeforeCompile = shader => {
  shader.uniforms.uTime = time;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.0)).xz;');   // mm of the table
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vPlace; uniform float uTime;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float w = sin(vPlace.x * 0.03 + uTime) + sin(vPlace.y * 0.045 - uTime);
      diffuseColor.rgb = mix(vec3(0.01, 0.08, 0.17), vec3(0.05, 0.38, 0.45), smoothstep(-2.0, 2.0, w));`);
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(table.width, table.height).rotateX(-Math.PI / 2), material);
water.position.set(table.width / 2, 0, table.height / 2);
water.receiveShadow = true;                                   // the light needs castShadow, the stones too
// in update(): time.value = t / 1000 % (Math.PI * 2);         // here uTime only stands inside sin(), alone: no jump
```

The whole thing, with its light: `examples/water`. If you do write a `ShaderMaterial` (something that needs no shadow), end its `main` with `#include <colorspace_fragment>`, or its colours come out too dark.

**5. A text.** Draw it on a canvas, and the canvas on a flat sheet. Draw again only when the text is another one: it is slow.

```js
// in layer()
const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 200 }), pen = canvas.getContext('2d');
const texture = new THREE.CanvasTexture(canvas);
texture.colorSpace = THREE.SRGBColorSpace;
const title = new THREE.Mesh(new THREE.PlaneGeometry(600, 100).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
title.position.set(table.width / 2, 20, 120);                 // 600 × 100 mm, with 2 pixels for each mm
let shown = null;
// in update()
if (inputs.Title !== shown) {
  shown = inputs.Title;
  pen.clearRect(0, 0, 1200, 200);
  pen.font = '600 120px "Segoe UI", sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = 'white';
  pen.fillText(shown, 600, 100, 1200);                        // the last number: never wider than the canvas
  texture.needsUpdate = true;                                 // or the table keeps the old one
}
```

A font that is not on the PC of the table is replaced in silence. Bring yours in the folder, in an `async` `make`: `const f = new FontFace('Mine', await assets.bytes('mine.woff2')); await f.load(); document.fonts.add(f);`, then `pen.font = '120px Mine'`.

## How a fade looks

Between two blocks each pixel shows one or the other, and more and more of them the new one: a fine grain. **It is intended.** The sheet shows it too coarse, because its picture is only 960 pixels wide: there a grain is 1.7 mm of the table. On a table of 1660 mm in 4K it is one pixel, 0.4 mm, for half a second. (Counted, not yet judged on the real table.) With `fades: true` you make your own fade from `weight`: things that sink, grow or fly away.

## When something is wrong

- The preview shows each problem with its file and line. `console.log(…)` writes in the console of the browser (F12). Not in `update` without need: 60 lines a second.
- **Nothing is seen:** is it `group.add`ed? Is it under the ground, or 1 mm large? Is there a light, or is the material a `MeshBasicMaterial`?
- **A tap does nothing:** `userData.touch = true` on the thing, a function `tap`, and the event in `scene.json`. `scene-check` puts a finger on each marked thing, with and without a puck, and says why one cannot be reached.
- **A shader with time:** send `t % period`, not `t`. After some hours large numbers are too coarse and the movement stutters.
- **Timers:** use `t` and `dt` in `update()`. A `setTimeout`, `setInterval` or `requestAnimationFrame` that you set inside of `make`, `layer`, `update` … ends with its block or its file. Set outside of them, or after an `await`, nobody knows whose it is: it goes on until the page is loaded again.
- **A long `make`** may take up to 30 s, but the table stands still for as long as one piece of code runs.
- **A loop that never ends** freezes the whole table. `scene-check` stops it after 20 s and says where it was. Before the first image your scene is tried with each number input at its `min` and its `max`: `for (let a = 0; a < 360; a += inputs.Step)` never ends when `Step` can be 0. Give it a `min` above 0.
- **In the app** the page of a scene that never ends is started again after 5 s. When it happens twice, that code is set aside until you change it, and the rest plays on. When the loop comes after an `await`, or the page dies without a word, nobody can say whose fault it is: then the app runs the scenes in parts for some seconds each, until one is found that stops the page twice alone. It may still be innocent, so the app says "perhaps" and tries it again after 10 minutes, later after 30 and 60. What comes later than about 25 s is not found: when the page stops 3 times in 10 minutes and nobody knows why, the app says so once, as a warning without a node, sets nothing aside and goes on. The warning goes after 10 minutes without a stop.
- **All scenes share one page and one three.js.** These settings are put back after your code has run, and it is said: `Object3D.DEFAULT_UP`, `DEFAULT_MATRIX_AUTO_UPDATE` and its like, `ColorManagement`, `Cache`, `DefaultLoadingManager`, and the tables `ShaderChunk`, `ShaderLib`, `UniformsLib`, `Color.NAMES`. To change a shader, use `onBeforeCompile` of your own material. **Not protected:** who changes a prototype (`THREE.Mesh.prototype…`) or an object of JavaScript itself changes it for all scenes.
- **Only what is in your group is seen.** A canvas, a style or another element that you add to the page is taken out again, and the canvas of the app keeps its own style. Your own `WebGLRenderer` is not needed; of more than 6 the oldest are closed. `window.close()` and `location.reload()` are refused, or count as a stop of the page.
- `GOOD` means that nothing is broken. Whether it is beautiful, only the sheet of pictures can tell you.

## Code in a node (*ThreeJS*)

The same code, without a folder: it stands in the node, and its pins are those of the node. `make` also gets `stage`: `width`, `height`, `space`, and `paper()`, a sheet to draw on. With *Space* 3D or 2D it makes a picture of its own: it may bring lights, and `layer()` may give back a `camera`. With *Table* it gives an *Entity*, for the 3D scene of the table or for a *Renderer*. Files are named from `assets/` of the project: `await assets.texture('photos/a.png')`. The three starters in `packages/ix-contracts/src/three.ts` show each kind.

A picture of a 2D or 3D *ThreeJS* cannot stand on the table itself: wire it to an input *Picture* of something that does.

## For the app: three pages

Each is a folder with an `index.html`, built alone, with a process of its own and no preload. It asks for a port with `HELLO`, and is told everything again after a reload.

| Page | In the app | Does |
|---|---|---|
| `src/table-page` | `createTableLink` (`/table-link`), `tablePolicy` | the table: scene files, *Layer*, everything wired to *3D Scene*, puck pages |
| `src/studio-page` | `createStudioLink` (`/studio-link`), `studioPolicy` | all other pictures: outputs, previews, the window of an author |
| `src/try-page` | `createTry` (`/try`) | the closed test of code that nobody has accepted |

**Both links.** `start`, then `project(p, table)` at each edit and `image(out)` for each image. `out.values` must be **the very object** that `evaluateFrame` gave, in the same process: a copy has lost what is drawn. `hands` goes into the next image. `dead`: end the *process* of the page, then load it again; this is the only way to a new page, the page never loads itself. The window must refuse every other navigation (`will-navigate`), and one that is closed all the same must come back. When its process dies alone, say `lost()`.

**Studio.**
- `sheet(s)`: the pictures for the outputs, on one canvas; `drawn.sheet` says from when it is there.
- `look(run, node, width, every, true)`: a picture for the canvas or the window. Asking keeps it drawn; who stops asking for 1.5 s costs nothing. The last `true` = for the author: a *Renderer 3D* then also shows an empty *Quad* or a *Curve*, and follows `view(run, node, view)`. Without it: what visitors get. `why` says in words why there is no picture.
- `lookAt(value)`: what is on a wire. `tap(…)`: the mouse as a finger.
- `table: () => true` while the page of the table is open: then code on the table speaks from there, not twice.
- After three stops in a minute that no code explains, it `rests`: offer a button for `again()`. The text says whether it was the graphics card.
- When the graphics card gives up, only a shader that was edited in the last 30 s is set aside, or one that ran at two losses in a row. It is tried once more after 60 s, then when it is edited, or with `again()`.

**The closed test**, for an assistant and for a button *Test*:

```ts
import { createTry } from '@artlux/ix-scene/try';
const t = createTry({ electron: { BrowserWindow, session }, page: join(root, 'try'), read: file => bytesOfTheOpenProject(file) });
const { ok, problems, png, outputs } = await t.tryScene(scene, signal);   // the TryCode of @artlux/ix-mcp
t.stop();                                                                 // when the app ends
```

- It makes its own hidden window, session (in memory) and answers for `app://try/`: do **not** add `try` to the handlers of the app. The scheme `app` must be registered as standard and secure. `address` is another one if needed.
- `read` gets only names inside `assets/`, and throws when there is no such file. The code cannot ask which files there are.
- One test at a time, never longer than 20 s, and it never throws. A loop that never ends is stopped after 5 s without a sign, with its line. `ok: true` may still bring things to look at, such as an empty picture.
- The code runs in a frame without an origin (`sandbox="allow-scripts"`), in a process of its own. It reaches neither the page around it nor `/files/`, and nothing is kept. That page is ours: it asks for the files and writes the PNG. `createLook` (`src/interactive/look`) does the same with a whole piece.
- A file is given only if the piece writes its whole name, and only for what is IN it (`given.ts`): a picture as its pixels alone; a film, a font or a `.glb` whole. Never a text, a `.gltf`, or the `scene.js` of a folder.
- **What stays possible:** the code can paint what it was given, or write it into its short texts, and whoever asked for the test reads that. In a film, a font or a model that is also what was written in the file: a place, a date, a name.
- Do not open `src/try-page` in any other way: the page alone locks nothing.

Tests, in hidden windows and drawn by the processor (`--card`: by the graphics card, only to measure): `node packages/ix-scene/test/{host,table,studio,try}.cjs`, and `node tests/interactive/look.cjs` for the page that plays a proposal, `node tests/interactive/windows.cjs` for the windows of the app itself; `--only <words of a step>` runs a part (`studio`, `try`).
