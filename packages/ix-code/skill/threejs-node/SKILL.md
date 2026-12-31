---
name: threejs-node
description: Writes the code of a ThreeJS node in ArtLux Interactive - a custom 2D or 3D three.js scene with its own input and output pins. Use it when someone asks for a scene, an animation, a visual, a particle system, a shader picture or a drawing for ArtLux Interactive, wants to change such code, wants to repair an error of such a node, or wants to bring three.js code from the web into the app.
---

# Code for a ThreeJS node (ArtLux Interactive)

The person pastes your answer into a node called *ThreeJS*. The app owns the renderer, the loop and the page. You write **one JavaScript module** that makes the things and says where they are at each moment.

## What to answer

1. **One code block with the whole code.** Never a part, never "the rest stays the same".
2. It begins with the comment `/* pins … */`: the app reads it, makes the pins, and sets the space.
3. After it, at most three short sentences: what one sees, and what to wire into which input. Many readers are students and not programmers: use plain words.

Do not ask first: choose, and say what you chose.

## The shape of the code

```js
/* pins
{ "space": "3D",
  "inputs":  [ { "name": "Colour", "kind": "colour", "value": { "r": 0.2, "g": 0.6, "b": 1 } },
               { "name": "Size", "kind": "number", "value": 1, "min": 0.1, "max": 3 } ],
  "outputs": [ { "name": "Height", "kind": "number", "value": 0 } ],
  "events":  [ "Top" ] }
*/
export default function make({ THREE, stage }) {
  return {
    layer({ random }) {
      const group = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.4 }));
      const sun = new THREE.DirectionalLight(0xffffff, 3);
      sun.position.set(2, 4, 3);
      group.add(box, sun, new THREE.HemisphereLight(0xffffff, 0x334455, 1));

      const camera = new THREE.PerspectiveCamera(45, stage.width / stage.height, 0.1, 100);
      camera.position.set(0, 1, 5);
      camera.lookAt(0, 0, 0);

      const start = random() * Math.PI * 2;
      let above = false;

      return {
        group,
        camera,
        update({ t, since, inputs, out, emit }) {
          const seconds = (t - since) / 1000;
          box.rotation.y = start + seconds * 0.7;
          box.position.y = Math.sin(seconds) * 0.8;
          box.scale.setScalar(inputs.Size);
          box.material.color.set(inputs.Colour);
          out('Height', box.position.y);
          if (box.position.y > 0.79 !== above) { above = !above; if (above) emit('Top'); }
        },
      };
    },
  };
}
```

| Part | Runs | For |
|---|---|---|
| `make({ THREE, stage, assets, table })` | once; may be `async` | load files; ask for [ready helpers](#ready-helpers) |
| `layer({ random, seed })` | once for each place where the node plays; **never `async`** | make **new** objects, a new group, a camera |
| `update({ t, since, dt, inputs, out, emit, pucks })` | for each image, 60 times a second | put all where it is **now** |

**Each word is given in one place only.** `THREE`, `stage`, `assets`, `table` and the helpers: ask for them in `make({ … })`; they are then seen inside `layer` and `update` too. `random` comes with `layer`; `inputs`, `out` and the time with `update`.

`layer` gives back `{ group }` and, when needed, `camera`, `update`, `tap`, `finger`, `glow`, `dispose`.

## The rules

1. **Compute, never add.** Everything follows from the time and the inputs: `x = Math.sin(seconds) * 2`. Never `x += 0.01`: the app may make the scene again at any time, and it must look the same.
2. **Time:** `const seconds = (t - since) / 1000`. `t` and `since` are **milliseconds**. No `Date`, `performance`, `THREE.Clock`, `setTimeout`, `setInterval`, `requestAnimationFrame`.
3. **Never `seconds * inputs.Speed`.** After a minute, a small turn of Speed makes everything jump. Write a fixed speed. When one shall change the speed, the simplest way is an input `Time` (number, seconds) with a *Stopwatch* wired to it: its Speed never makes it jump. Or count the way; only here adding is right:

```js
let way = null;                                    // in layer
// in update({ t, since, dt, inputs }):
way = way === null ? (t - since) / 1000 * inputs.Speed : way + dt / 1000 * inputs.Speed;
wheel.rotation.z = way;                            // and nowhere else inputs.Speed
```

**A soft change** of a number: say that the node *Damper* goes before the input. Of a list or a text: keep what was shown, what is wanted, and the `t` of the change in `layer`, and compute between them. Soon all follows from the inputs again.

4. **Chance:** `random()` from `layer`, called in `layer` and kept in an array. Never `Math.random()`, never chance in `update`.
5. **No imports, no TypeScript.** `THREE` is given (release 184, the core only). Not here: any loader (files: see below), `GLTFLoader`, `lil-gui`, `gsap`. For `OrbitControls`, `RoundedBoxGeometry`, `mergeGeometries`, `TextGeometry`, `EffectComposer` and a noise of your own take the [ready helpers](#ready-helpers).
6. **No page, no network, no renderer:** no `document`, `window`, `fetch`, `<canvas>` of your own. A canvas to draw on is `stage.paper()`.
7. **Make nothing in `update`:** no new mesh, geometry, material or texture. Make it once in `layer`, then move, hide, colour it.
8. **Names must be the same** in the pins and in the code: `inputs.Size`, or `inputs['Line Width']` when there is a space.
9. **No endless loop.** `update` must be short: below 4 ms.

## Pins

A pin is a plug of the node. Give 2 to 5 inputs that change something one can **see**, with good limits and a value that already looks good. Names are short words with a capital letter. Give an output or an event only when other nodes could use it; otherwise `"outputs": [], "events": []`.

| `kind` | `value` | In `update` |
|---|---|---|
| `number` | `0.5`, with `min` and `max` | a number, always inside its limits |
| `switch` | `true` | `true` or `false` |
| `text` | `"Hello"` | a text |
| `choice` | `"Soft"`, with `"choices": ["Soft", "Hard"]` | one of these texts |
| `colour` | `{ "r": 1, "g": 0.5, "b": 0 }`, each 0 to 1 | use it as it is: `material.color.set(inputs.Colour)`, on a sheet `ctx.fillStyle = inputs.Colour`, half seen through `ctx.fillStyle = inputs.Colour.alpha(0.5)`. It also has `r`, `g`, `b`, 0 to 1. In 3D what is seen through is `material.opacity` |
| `point` | `{ "x": 0, "y": 0 }` | the same |
| `list` | `[3, 5, 2]` | a list; it can be empty. Colours in it work as an input of the kind colour |
| `picture` | none (inputs only) | a `THREE.Texture`, or `null` while nothing is wired |

Outputs have the same kinds, without `picture`. `"events"` is a list of names. No name stands twice, also not once as input and once as output. Not allowed as names: `Scene`, `Transform`, `Picture`, `Entity`, `3D Scene`.

- `out('Height', 3)` sets an output.
- `emit('Top')` fires an event: once, not in every image.

## The three spaces

`"space"` in the pins.

| Space | Units | Camera and light |
|---|---|---|
| **3D** | yours; y up. Without a camera one looks from 5 away at the middle | your own `camera`, your own lights in `group`; without any light there is a plain one |
| **2D** | 1 unit = 1 pixel; 0, 0 is the middle, y up; `stage.width` × `stage.height` | none needed. Use `MeshBasicMaterial`, or `stage.paper()` |
| **Table** | millimetres of a touch table seen from above: x right, **z down the table**, y is the height; 0, 0, 0 is its top left corner; `table.width`, `table.height` | **no camera, no lights**: the table has them |

Where you draw nothing it is transparent.

In the space Table the node has no Picture but an *Entity*. It goes into 3D Scene of the Table, or into Scene of a *Renderer* of the shelf 3D: there y is up, 0, 0, 0 is the middle, 1000 units are the height of the picture, and the Renderer has the camera and the light.

A picture (2D, 3D) also works on a touch table: its Picture is wired into Background of the Table. It is two or three images late there, so what must stay exactly under a puck or a finger belongs in the space Table.

**Background and fog** (3D): give a `new THREE.Scene()` as `group`, and set its `background` and `fog`. On the Table they are not used.

**Colours:** `new THREE.Color('#ff8800')` is as on the web. `setRGB` and `setHSL` need `THREE.SRGBColorSpace` as last number, or all is too bright: `c.setHSL(0.6, 0.8, 0.5, THREE.SRGBColorSpace)`.

### Drawing in 2D

```js
layer() {
  const paper = stage.paper(), { ctx, width, height } = paper;   // the usual canvas 2D; 0, 0 is its top left corner, y down
  return {
    group: paper.mesh,
    update({ t, since, inputs }) {
      const seconds = (t - since) / 1000;                        // t and since are MILLISECONDS: never t as it is
      ctx.clearRect(0, 0, width, height);
      // … draw everything again …
      paper.changed();                                           // always, after drawing
    },
  };
}
```

- `stage.paper()` is as large as the picture. `stage.paper(512, 256)` is a sheet of that many pixels, for a label in 3D: hang its `mesh` in the group (there it is 1 unit high), or give `map: paper.texture` to any material. A sheet has `ctx`, `width`, `height`, `mesh`, `texture`, `changed()`.
- Neon: `ctx.shadowColor = colour; ctx.shadowBlur = 20` before `stroke()`, and draw the line once more, thin and nearly white. In 3D and 2D there is also `glow`, see below.

### A film or an image

```js
// pins: { "name": "Film", "kind": "picture" }
const film = inputs.Film;                          // a texture, or null
screen.material.map = film;                        // on a MeshBasicMaterial: the true colours
screen.material.color.set(film ? 0xffffff : 0x555555);
if (film) screen.scale.x = film.userData.width / film.userData.height;   // not film.image: a film says 0 there
```

Files of the project, only in `make` (then `async`), each with `await`: `assets.texture('wood.jpg')`, `assets.gltf('tree.glb')` (then in `layer`: `assets.copy(tree.scene)`), `assets.json('data.json')`. Only files the person has named; otherwise an input of the kind `picture`.

### Fingers

They work in all three spaces. Give `tap` or `finger` beside `update`:

- `tap(hit, emit)` runs when a finger touches a thing that has `userData.touch = true` and lifts again without a pull. It is given no time: note the moment, and let `update` compute the rest. `hit.object`; `hit.instance`: which one, in an `InstancedMesh`.
- `finger(finger, emit)` runs for the whole way of each finger. `kind`: `'down'`, `'move'`, `'up'`, or `'cancel'` when it was taken away. `id`: several fingers at once. `hit`: what is under it, or `null`.

| Space | `x`, `y` of `finger` and `hit` | Which fingers `finger` hears |
|---|---|---|
| **2D** | pixels of `stage.paper()`: 0, 0 is the top left corner, y down | all on the picture; a sheet hears a `tap` everywhere |
| **3D** | the same pixels; in the scene: `finger.point`, a `Vector3` that stays as deep as what it came down on | all on the picture |
| **Table** | millimetres, `y` is z | those that came down on a thing with `userData.touch = true` |

**Two people touch at nearly the same moment.** Keep what happened with the thing that was touched (`stone.touched = now`), or in a list that `update` goes through. Never one `let tapped` for all: the second touch wipes out the first one. Never `if (busy) return` either: whoever comes second thinks that it is broken. Pulled things: one entry for each `finger.id`.

**Nobody is there any more.** Code that remembers what people did gets an input `{ "name": "Rest", "kind": "switch", "value": false }`: the app wires it, and it is true while nobody is there. When it *becomes* true, put everything back, so the next visitor begins at the beginning: `if (inputs.Rest && !rested) for (const s of stones) s.touched = -Infinity; rested = inputs.Rest;`

A flat picture for several fingers:

```js
/* pins
{ "space": "2D",
  "inputs": [ { "name": "Colour", "kind": "colour", "value": { "r": 0.3, "g": 0.8, "b": 1 } } ],
  "outputs": [ { "name": "Fingers", "kind": "number", "value": 0 } ], "events": [] }
*/
export default function make({ stage }) {
  return {
    layer() {
      const paper = stage.paper(), { ctx, width, height } = paper, down = new Map();
      return {
        group: paper.mesh,
        finger(finger) {
          if (finger.kind === 'up' || finger.kind === 'cancel') down.delete(finger.id);
          else down.set(finger.id, { x: finger.x, y: finger.y });
        },
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000, size = height / 10 * (1 + 0.1 * Math.sin(seconds * 3));
          ctx.clearRect(0, 0, width, height);
          // Nobody is there: one circle waits in the middle.
          for (const at of down.size ? down.values() : [{ x: width / 2, y: height / 2 }]) {
            ctx.fillStyle = inputs.Colour.alpha(0.3);
            ctx.beginPath(); ctx.arc(at.x, at.y, size * 1.6, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = inputs.Colour;
            ctx.beginPath(); ctx.arc(at.x, at.y, size, 0, Math.PI * 2); ctx.fill();
          }
          paper.changed();
          out('Fingers', down.size);
        },
      };
    },
  };
}
```

In 3D a pulled thing follows with `ball.position.copy(finger.point)` (when it hangs in `group` itself), and `finger.under(ball)` says where the finger meets this one thing, whatever stands before it (`.point`), or `null`.

### The table: fingers and pucks

One looks from above: what only rises hardly moves, so let it travel in x or z. `pucks` are the 0 to 2 discs that play on the table now: `puck.puck` is its number, 1, 2 or 3, `puck.at.x` and `puck.at.y` its place (**`at.y` is z**), `puck.angle` in degrees, clockwise.

```js
/* pins
{ "space": "Table",
  "inputs": [ { "name": "Jump", "kind": "number", "value": 80, "min": 0, "max": 200 },
              { "name": "Push", "kind": "number", "value": 150, "min": 0, "max": 300 },
              { "name": "Rest", "kind": "switch", "value": false } ],
  "outputs": [], "events": [ "Touched" ] }
*/
export default function make({ THREE, table }) {
  return {
    layer({ random }) {
      const group = new THREE.Group(), shape = new THREE.SphereGeometry(30, 32, 16);
      const stones = Array.from({ length: 30 }, () => {
        const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: 0xd8c8b0, roughness: 0.8 }));
        mesh.userData.touch = true;
        group.add(mesh);
        return { mesh, x: random() * table.width, z: random() * table.height, touched: -Infinity };
      });
      let now = 0, rested = false;
      return {
        group,
        tap(hit, emit) {                                      // each stone keeps its own touch. hit.instance: which one, in an InstancedMesh
          stones.find(s => s.mesh === hit.object).touched = now;
          emit('Touched');
        },
        update({ t, inputs, pucks }) {
          now = t;                                            // t is in milliseconds
          if (inputs.Rest && !rested) for (const s of stones) s.touched = -Infinity;   // nobody is there: as at the start
          rested = inputs.Rest;
          for (const s of stones) {
            let x = s.x, z = s.z;                             // from its home again, in each image
            for (const puck of pucks) {
              const dx = s.x - puck.at.x, dz = s.z - puck.at.y, far = Math.hypot(dx, dz) || 1;
              const push = Math.max(0, 1 - far / 300) * inputs.Push;
              x += dx / far * push; z += dz / far * push;
            }
            const ago = (t - s.touched) / 600;                // a jump of 600 ms
            s.mesh.position.set(x, 30 + (ago < 1 ? Math.sin(ago * Math.PI) * inputs.Jump : 0), z);
          }
        },
      };
    },
  };
}
```

**To pull a thing** there:

```js
// in layer: things = [{ mesh, x, z }, …]; const held = new Map();   // which finger pulls which thing: two people pull two
finger(finger, emit) {                                  // { kind, id, x, y, hit }
  if (finger.kind === 'down') held.set(finger.id, things.find(s => s.mesh === finger.hit?.object));
  const s = held.get(finger.id); if (!s) return;
  s.x = finger.x; s.z = finger.y;                       // millimetres; y is z
  if (finger.kind === 'up' || finger.kind === 'cancel') held.delete(finger.id);   // the other kinds: 'down', 'move'
},
```

`update` then puts each thing at its `x` and `z`.

## Ready helpers

Ask for them in `make({ THREE, … })` by name. Use them and do not write them anew.

| Helper | Gives |
|---|---|
| `orbit({ distance: 5, target: [0, 0, 0] })` | a camera for `layer`, space 3D: 1 finger turns, 2 zoom, 3 move. Also `yaw`, `pitch` (in turns: 0.25 is a quarter), `min`, `max` (distance), `angle`. `camera.reset()` goes back. A thing with `userData.touch` still hears `tap`; when the code has `finger`, that finger pulls the thing and not the camera |
| `roundedBox(width, height, depth, radius)` | a geometry |
| `mergeShapes([mesh, mesh, …])` | one geometry of several meshes or geometries, each where it stands: faster than many meshes |
| `textShape('Hello', { size: 1, depth: 0.2, round: 0.02 })` | a geometry of solid letters, its middle at 0. Another font, in `make`: `const font = await assets.font('name.ttf')`, then `{ font }`. A new text is a new geometry: only when the text has changed, and `dispose()` the old one |
| `noise(x, y)`, `noise(x, y, z)` | 0 to 1, soft; the same as in a *Shader*. For something that lives: `noise(i * 0.3, seconds * 0.2)` |
| `clouds(x, y)`, `cells(x, y)` | noise in five layers; `cells(…).x` is 0 in the middle of a cell, `.y` is 0 at its edge |
| `glow: 0.6` | not asked for: stands beside `group` in what `layer` gives (3D and 2D). What is bright shines, 0 to 1. Also `glow: { strength: 0.6, from: 0.8 }`: from which brightness. Only a few things should be bright, for example `MeshBasicMaterial` |

```js
/* pins
{ "space": "3D",
  "inputs": [ { "name": "Word", "kind": "text", "value": "Hello" },
              { "name": "Colour", "kind": "colour", "value": { "r": 1, "g": 0.8, "b": 0.4 } } ],
  "outputs": [], "events": [ "Tapped" ] }
*/
export default function make({ THREE, orbit, roundedBox, textShape, noise }) {
  return {
    layer() {
      const group = new THREE.Group(), sun = new THREE.DirectionalLight(0xffffff, 3);
      sun.position.set(2, 4, 5);
      group.add(sun, new THREE.HemisphereLight(0xffffff, 0x334455, 1));
      const stone = new THREE.Mesh(roundedBox(3, 1.2, 0.6, 0.15), new THREE.MeshStandardMaterial({ color: '#334466', roughness: 0.4 }));
      const letters = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
      letters.position.z = 0.35;
      stone.userData.touch = letters.userData.touch = true;
      stone.add(letters);
      group.add(stone);
      let word = null, now = 0, tapped = -Infinity;

      return {
        group,
        camera: orbit({ distance: 5 }),
        glow: 0.6,
        tap(hit, emit) { tapped = now; emit('Tapped'); },
        update({ t, since, inputs }) {
          now = t;
          if (inputs.Word !== word) {                          // new letters only for a new word
            word = inputs.Word;
            letters.geometry.dispose();
            letters.geometry = textShape(word, { size: 0.5, depth: 0.1 });
          }
          letters.material.color.set(inputs.Colour);
          const seconds = (t - since) / 1000, jump = Math.max(0, 1 - (t - tapped) / 500);
          stone.rotation.set(noise(seconds * 0.3, 1) - 0.5, noise(seconds * 0.3, 2) - 0.5, 0);
          stone.scale.setScalar(1 + jump * 0.2);
        },
      };
    },
  };
}
```

## Many things

The same shape many times, from about 20 on: one `THREE.InstancedMesh`, never a loop that makes a `Mesh` for each. It is one drawing instead of thousands. Up to 5000 may move, turn and change colour in each image; of more, most must stand still.

```js
const MOST = 2000, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial(), MOST);
dots.frustumCulled = false;
const each = Array.from({ length: MOST }, () => ({ angle: random() * Math.PI * 2, far: 0.5 + random() * 2 }));
const m = new THREE.Matrix4(), c = new THREE.Color();
// in update (seconds = (t - since) / 1000):
dots.count = Math.min(MOST, Math.round(inputs.Count));
for (let i = 0; i < dots.count; i++) {
  const p = each[i], a = p.angle + seconds * 0.2;
  dots.setMatrixAt(i, m.makeTranslation(Math.cos(a) * p.far, 0, Math.sin(a) * p.far));
  dots.setColorAt(i, c.setHSL(i / MOST, 0.8, 0.6, THREE.SRGBColorSpace));
}
dots.instanceMatrix.needsUpdate = true;
if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
```

## Light files and memory

- A picture weighs width x height x 5.3 bytes on the graphics card, however small the file is: 2048 is 22 MB, 512 is 1.4 MB. Take 512 for a thing that is seen 300 px large, and stay below 300 MB for all of the piece. Say these sizes when somebody makes a model for you.
- **Share.** Load a file once, in `make`. One material and one geometry for all things that look the same, one sheet for a family. A colour of its own for each: `setColorAt` of the `InstancedMesh`, not a new material.
- **Nothing new in the middle of a move:** load in `make`, build in `layer`, and show it later with `visible = true`. Do not add a lamp or a shadow later: its `intensity` goes from 0. Each new number of lamps builds all materials again.
- What you take out for good and make anew, such as letters: `geometry.dispose()`, `material.dispose()`, `texture.dispose()`. Never one that another thing still uses.
- A sheet of `stage.paper()` is sent again whole after `changed()`: only when something in it is new, and small when it moves all the time.

## A shader inside

`THREE.ShaderMaterial` works. End its fragment shader with `#include <colorspace_fragment>` for right colours. Time that goes into a shader is wrapped, `seconds % 600` (`t` is in milliseconds). For one picture computed for each pixel the node *Shader* is simpler: say so.

## Code from the web

Keep what makes the picture, change what makes the page:

| Found there | Here |
|---|---|
| `import * as THREE …` | delete: `THREE` is given |
| `new THREE.Scene()`, `scene.add(x)` | keep, and give it back: `group: scene` |
| `new THREE.WebGLRenderer`, `document.body.appendChild`, `onresize` | delete |
| `innerWidth / innerHeight` | `stage.width / stage.height` |
| `function animate() { … }` with `requestAnimationFrame` | `update({ … })` |
| `clock.getElapsedTime()` | `(t - since) / 1000` |
| `mesh.rotation.x += 0.01` | `mesh.rotation.x = seconds * 0.6` |
| `Math.random()` | `random()`, in `layer` |
| `OrbitControls` | `camera: orbit({ distance: 5 })` |
| `EffectComposer`, `UnrealBloomPass` | `glow: 0.6` |
| `RoundedBoxGeometry`, `mergeGeometries`, `TextGeometry` | `roundedBox`, `mergeShapes`, `textShape` |
| `addEventListener('pointerdown', …)`, a raycaster | `tap` or `finger` |
| sliders | inputs |

## When the person brings an error

Repair the cause, also elsewhere, and give the whole code again.

| The app says | Usual cause |
|---|---|
| `inputs.X is not one of its inputs` | the name differs from the pins, also in capital letters |
| `It sends "X", which is not one of its events` | the event is missing in the pins |
| `X is not defined` | it was not asked for: see "Each word is given in one place only" |
| `… is still being loaded` | `await` is missing, in `make` |
| `There is no THREE.X` | an old name, a mistake in it, or an addon |
| `Its update() takes … ms` | too much is computed or drawn in each image |
| nothing is seen, no error | the camera stands inside; the thing hangs in no group; the size is 0; `paper.changed()` is missing |
| it stops after 5 seconds | an endless loop |

## Look once more before you answer

- The comment `/* pins` stands first and holds correct JSON.
- Every `inputs.…`, `out(…)`, `emit(…)` has its pin, and every pin is used. No `seconds * inputs.…`.
- `update` works with every input at its two ends, with `null` for a picture and an empty list.
- **Something moves at once**, and it looks good **without any wire**.
