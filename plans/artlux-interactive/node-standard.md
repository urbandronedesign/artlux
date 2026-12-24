# The standard for nodes and libraries of nodes

> **Status:** PROPOSAL, 2026-12-24. Nothing is built. Completes [tools-and-templates.md](tools-and-templates.md) §4. The list of nodes is in [nodes.md](nodes.md).
> **Asked by** the owner: nodes and libraries of nodes follow best practice.
> Numbers in square brackets are the sources of §7. **(proposed)** marks a figure or a choice that is ours, not borrowed, and has to be tried.

**In short.** A node does one job, works as soon as it is placed, and gives the same result from the same inputs. The app gives it time, chance and files, and cleans up after it.
A library is a folder that carries everything: nodes, help, licences. One command, `check`, verifies most of it. In your own project almost nothing stops you; the strict rules start when you share.

## 0. Start with eight rules

The rest of this page is **for later**: when nodes are shared between people. No node exists yet, and rules written before nodes are guesses. Steps S2 and S3 use only these:

| | Rule | Details |
|---|---|---|
| 1 | a permanent **id** | 2 |
| 2 | a **version** | 3 |
| 3 | **types**, defaults and limits for each input | 8, 9 |
| 4 | fixed **units**: mm, degrees, seconds | 11, 12 |
| 5 | **memory** in `ctx.state`, one per copy | 21 |
| 6 | **time and chance** from the app | 17, 18 |
| 7 | **cleaning** through `ctx.own()` | 25 |
| 8 | an **error** stops the node, not the piece | 31, 32 |

They are the ones that cannot be added afterwards without breaking every node already written.

**Restarts, made simpler.** After a crash, the same **values** come back: page, variables, year, place. The same *picture to the pixel* is not required: a fish may be elsewhere. So rule 19 and step 5 of the check are advice, not errors, and `ctx.kept` waits until a piece needs it.

## 1. Rules for one node

**Check:** *yes* = a machine can prove it; *part* = a machine finds many cases, not all; *no* = a person must look. "Mine" and "shared" are explained in §5.

| # | Rule | Level | Check |
|---|---|---|---|
| | **WHAT IT IS** | | |
| 1 | **One job**, said in one short sentence. A setting is better than a second node; a group is better than a node with twenty inputs. | SHOULD | part: warns above 12 inputs + settings *(proposed)* |
| 2 | **A permanent id**: `who.library/node` (`my/node` in your own project), small letters, digits and hyphens. Ids protect against name clashes; labels stay free. As Houdini [1] and ComfyUI [2] do. | MUST (shared) | yes |
| 3 | **A version**: a whole number, starting at 1. It goes up only when old patches would break (§2.3). | MUST (shared) | yes |
| 4 | **A name as in vvvv** (owner, 2026-12-24) [4]: words joined, each with a capital, no spaces, then a **category** in brackets: `LFO [Animation]`. A thing that works over time is a noun. A **version** in parentheses only when two nodes do the same job: `Map (Range)`. A converter names both sides: `HourToColour`. **Inputs and outputs** have spaces and capitals: *Time Of Day*. No brand, no "New", "Better" or "2". The plain word is a tag. | MUST | part |
| 5 | **`about`**: one sentence, seen in the browser. **`tags`**: other words people search, not repeating the name [4]. ArtLux Shader Nodes already does this with `hint` and `aliases`. | MUST (shared) | part: present, one line |
| 6 | **A help patch** that opens with F1, runs alone, and shows the node doing something. vvvv opens it with F1 [5]; cables asks for public examples [3]. | MUST (shared) | yes: exists, contains the node, runs |
| 7 | **An existing family** rather than a new one [4]. | SHOULD | yes |
| | **INPUTS AND OUTPUTS** | | |
| 8 | **It works with nothing connected.** A node that draws shows something, **or says what it waits for** (`needs: ['points']`); the others give a valid value. | MUST | part: no error, picture not empty |
| 9 | Each input has a **type, a default, and a label**. Numbers have **min and max**. The key in the code is permanent; the label can change. | MUST | yes |
| 10 | **Order**: what the node works on first, then the most used, rare ones last. Main output first. vvvv also puts the main input first and *Reset* last [4]. | SHOULD | no |
| 11 | **Units are fixed and written** in `unit`: `mm`, `degrees`, `seconds`, `turns`. No unit means a plain number, usually 0–1. Never pixels, milliseconds or radians on a wire. | MUST | part: unknown unit refused |
| 12 | **Directions as in the [contract](scene-contract.md)**: x to the right, y down, angles clockwise from the top edge. The node converts to radians inside. A thing nobody placed is shown at the centre of the table; a point may have the default `'centre'`. | MUST | no |
| 13 | **No vague names**: not "value 2", "data", "do", "update" [4]. A switch says what is true when it is on: "Visible", not "Mode". | SHOULD | part: list of refused words |
| 14 | **Something chosen once is a setting**, not an input: the maximum number of objects, a seed. Changing a setting rebuilds the node. Shader Nodes already separates ports from settings. | MUST | no |
| 15 | **A node that draws has a "Visible" input**, or can be bypassed by the host. cables asks every drawing op for a "Render" box [3]. *(proposed: the host does it for all, so nobody writes it)* | SHOULD | — |
| | **BEHAVIOUR** | | |
| 16 | **Same start, same inputs, same times, same seed → same outputs.** | MUST | yes, two runs |
| 17 | **Time comes from the host**: `ctx.dt` (seconds since the last frame), `ctx.time` or an input. Never the computer's clock, a timer or a count of frames. Movement is multiplied by `dt` [6]. | MUST | part |
| 18 | **Chance comes from `ctx.random()`**, which follows a seed. Never `Math.random()`. | MUST | yes, in the node's own files |
| 19 | **It says what it remembers** in `remembers`: `nothing` (the default), or what, and after how many seconds a restarted node gives the same result again (`settles`). `settles: false` is allowed only for decoration. If the visitor would notice, it is a variable, or it is **kept**: `keep: true`, and what the node puts in `ctx.kept` (small, plain numbers and texts) comes back before the first frame. | MUST | part: compares a restarted node |
| 20 | **No event on its first frame.** After a restart, "was already near" is not "has just come near". | MUST | yes |
| 21 | **What one copy remembers stays in `ctx.state`**, never in a variable at the top of the file: two pucks mean two copies, which would share it. | MUST | part: `let` and `var` at the top |
| 22 | **It touches only its inputs and outputs.** It does not change a received object, list or colour; does not reach the scene, the camera, the page or another node; adds nothing global. | MUST | part |
| 23 | **Who creates, cleans up.** A node never disposes of what it received. | MUST | part |
| 24 | **Nothing is loaded in `update`.** Files are listed in `files`, loaded by the host before `ready`. | MUST | yes |
| | **SPEED AND MEMORY** | | |
| 25 | **Everything it creates for the graphics card goes through `ctx.own()`**, so the host frees it. three.js does not free anything alone; removing an object from the scene frees nothing, and disposing of a material leaves its textures [7]. An `ImageBitmap` must also be closed [7]. | MUST | yes: counts before and after |
| 26 | **Create once, change afterwards.** No `new`, no new list, no new function in `update`: the memory cleaner causes small stops [6]. | SHOULD | part: warning |
| 27 | **Many identical things are one `InstancedMesh`**, to have fewer draw calls [8]. | SHOULD | part: draw calls counted |
| 28 | **It declares a cost**: `light` under 0.1 ms, `medium` under 0.5 ms, `heavy` under 2 ms of script per frame on the table's PC, at the default settings *(proposed)*. The scene has about 8 ms **in total**, graphics included. | MUST (shared) | part: script time yes, graphics card no |
| 29 | **It follows the quality level** (`ctx.quality`) if it is `heavy`. | SHOULD | part |
| 30 | **A loop always ends**, in JavaScript and in GLSL. | MUST | part: the test is stopped after 10 s |
| | **ERRORS, TEXTS, COMFORT** | | |
| 31 | **It says what is wrong in one useful sentence**: `ctx.problem('The picture has no transparency')`. No error is hidden, and no empty `catch`. | MUST | part |
| 32 | **It never outputs an invalid number** (`NaN`, infinite). The host also blocks them, and keeps the last good value. | MUST | yes |
| 33 | **It logs nothing at every frame.** | MUST | yes |
| 34 | **Texts for the visitor arrive by an input**, from the content table, never written in the code: they must exist in each language. | MUST | part |
| 35 | **Texts can be read**: contrast of at least 4.5 to 1, or 3 to 1 for large text [9]; size in mm; no information by colour alone. | SHOULD | part |
| 36 | **Nothing flashes more than three times per second** [10]. A big table seen close is a real risk. | MUST | part: on the test picture |

vvvv measures angles in cycles, counted the other way [4], and Shader Nodes counts in turns. We keep the contract's degrees; the *Shader* node converts at its edge.

**The host helps.** Before calling a node, it converts types, brings numbers back between min and max, and replaces an invalid value by the default. So a node does not have to test its inputs.

## 2. Rules for a library

### 2.1 The folder

```
atelier.motion/
   library.json        the manifest
   README.md           what it is for, one picture, how to start
   LICENSE             the full text
   CREDITS.md          who made what, asset by asset
   CHANGELOG.md        newest first
   nodes/              swarm.js  trail.js  glow.shader.json  breathe.patch.json
      old/             trail@1.js: older versions, still working
   help/               swarm.patch.json: one per node, same name
   examples/           two or three small patches that combine the nodes
   tests/              swarm.json: inputs and expected outputs (optional)
   assets/  lib/       files and other code used by the nodes
```

`.js` = code, `.shader.json` = Shader Nodes or GLSL, `.patch.json` = group. All three carry the same description (id, version, name, about, tags…). A group's memory and cost are **worked out** from the nodes inside it. A shader's inputs are its parameters. Rules 17, 18 and 21 to 26 are for code only.

### 2.2 The manifest: a complete example

```json
{
  "format": 1,
  "id": "atelier.motion",
  "name": "Motion",
  "version": "1.2.0",
  "about": "Crowds, trails and slow movements for scenes seen from above",
  "authors": [{ "name": "Atelier Example" }],
  "license": "MIT",
  "copyright": ["2026 Atelier Example"],
  "home": "https://example.org/motion",
  "tags": ["flock", "trail"],
  "needs": { "app": ">=1.0 <2.0", "three": ">=0.184.0 <0.190.0" },
  "nodes": ["swarm", "trail", "glow", "breathe"],
  "deprecated": { "trail@1": { "since": "1.2.0", "use": "trail@2", "why": "Length is now in mm" } },
  "bundled": [{ "file": "lib/simplex-noise.js", "name": "simplex-noise", "version": "4.0.3", "license": "MIT" }],
  "assets": [{ "file": "assets/leaf.png", "author": "A. Example", "license": "CC0-1.0", "source": "https://example.org/leaf" }]
}
```

- **An unknown field gives a warning; a missing or empty required field is an error.** Required: `format`, `id`, `name`, `version`, `about`, `authors`, `license`, `needs`, `nodes`. Blender's manifest works in this way: SPDX licence, semantic version, minimum app version, no empty values [11].
- There is **no permissions field**: Blender and Electron need one because their extensions may ask for files or the network. Our nodes never may.
- The versions above are examples. Check the real ones when bundling.

### 2.3 Versions: what breaks, what does not

Two numbers, two jobs. **The node's version** says "old patches would break". **The library's version** follows semantic versioning [12], and a released version never changes again.

| Change | Node version | Library version |
|---|---|---|
| A correction, faster code, a new label, better help | same | 1.2.0 → 1.2.**1** |
| A new node; a new input **whose default changes nothing**; a new output; a wider range | same | 1.**3**.0 |
| An input or output removed or renamed (the key, not the label); a different type, unit or default; a narrower range; a picture or behaviour clearly different; more memory of the past than declared | **+1**, and the old file goes to `nodes/old/` | 1.**3**.0, because nothing breaks |
| An old node version is finally removed; a newer app or three.js is required; a stricter licence | | **2**.0.0 |
| Before 1.0.0 | | anything may change [12] |

- **A patch writes the version it uses**: `atelier.motion/swarm@1`. Old and new live side by side; old patches keep the old one, new patches get the latest. This is Houdini's method [1]; cables does it with `_v2` in the name [13].
- **Moving to the new version is offered, never automatic.** The new file may say `replaces: 1, renamed: { size: 'length' }`; the app then reconnects the wires, and marks in red what it could not.
- **Deprecated** nodes disappear from the browser but keep working, with a hint in the patch, as in cables [13]. At least one release shows the warning before removal [12].
- **`format`** is the version of this standard. The app must open old formats for as long as pieces exist.

### 2.4 What a library uses

- **Exactly one three.js per page**, found with `import … from 'three'`. An import map in the page decides which file answers [14]. The usual add-ons come with it, as `three/addons/…`. A library never contains three.js.
- **The project keeps its own copy of three.js** in the scene's `lib/`, as the contract asks. three.js publishes breaking changes at many releases [15], so a new app must never change it in a finished piece. `check` compares the project's version with `needs.three`.
- **Any other code is copied into `lib/`**, with its version and licence. Nothing is downloaded, at installation or later.
- **A library does not depend on another library** *(proposed)*, only on the app's own nodes. To use someone's node, copy it under your id and credit it. Blender also refuses extensions that need another extension [11].

### 2.5 Licence and credits

- **Every library states a licence**, with its standard SPDX name [16]. For a text of your own: `LicenseRef-MyLicence` and the file. "Do not reuse" is written `UNLICENSED`, as in npm [17].
- **Recommended:** `MIT` for code, `CC0-1.0` or `CC-BY-4.0` for pictures, models and sounds, `OFL-1.1` for fonts.
- **Each asset has its line**: author, licence, source. "Found on the Internet" is not a source. `check` warns about licences that forbid commercial use or changes, and about the GPL family, because they affect the whole piece that is distributed.
- **When a node is copied, its author and licence stay in the file.** The app collects all credits of a piece in one list.
- ArtLux's own [LICENSE](../../LICENSE) forbids commercial use. A student who duplicates one of our nodes would carry that restriction: see decision 1.

### 2.6 Offline and safe

| Protection | What it does | Limit |
|---|---|---|
| **The page's security policy (CSP)** | only the project's own files; `eval` and `new Function` are off by default as soon as a policy limits scripts [18] | does not separate nodes from each other |
| **The app** | closed process, no Node.js, own file protocol, all permissions refused, as Electron advises [19] | |
| **The network blocked by the app too** | second lock, for paths the policy may not cover | to test in S2 |
| **`check`** | finds forbidden words before the piece opens | finds mistakes, **does not stop a malicious author** |

- **Forbidden in a node's files** (names used by the code, not words in texts or comments)**:** `eval`, `Function`, `fetch`, `XMLHttpRequest`, `WebSocket`, `Worker`, `document`, `window`, `localStorage`, `Date`, `performance`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Math.random`, and `import()` while running.
- **Code must be readable**: no hidden or scrambled code, as ComfyUI [20] and Blender [11] require. A minified file is accepted only in `lib/`, if listed in `bundled`.
- **To be said plainly:** nodes of the same scene share one page. A bad node can disturb its scene, never the PC, the panels or the network. Before opening a library received from someone, the app shows the author's name written in the manifest, and says that nothing proves it.
- Consequence for our own nodes: *Formula* needs its own small calculator, because `new Function` is blocked. Some model decoders need workers or WebAssembly, which the policy must allow for the app's own files only.

### 2.7 Sharing, copying, updating

- **One file:** `atelier.motion-1.2.0.artlib`, a normal zip of the folder. The app refuses paths that leave the folder, links and programs. It warns above 50 MB *(proposed)*.
- **Using one node copies the whole library** into the project's `libraries/atelier.motion/`: its `lib/`, assets, licence and old versions stay together. One version of a library per project. This extends what ArtLux does with effects and subpatches (copied, never linked).
- **The copy is not edited.** *Duplicate and edit* makes a node of yours in `nodes/`, with the original's credit. If a file of the copy was changed by hand, `check` says so (it keeps a fingerprint of the files).
- **Update from library** shows the changelog, which nodes of the piece are touched, and pictures before and after. It can be undone, because the old copy is kept.
- **Same id, different author:** the app refuses to mix them and asks which one to keep. The first part of the id should be a name you own: a site, a GitHub account, a studio. `artlux` and `my` are reserved.
- **Changelog** in the usual sections: Added, Changed, Deprecated, Removed, Fixed, Security [21].

## 3. The node file

### 3.1 For a beginner

`nodes/pulse.js`. Nothing else is required:

```js
export const node = {
  in: { speed: 1 }, out: { size: 0 },
  remembers: { what: 'where the wave is', settles: false },
  create(ctx) { ctx.state.t = 0; },
  update(i, o, ctx) { o.size = 0.5 + 0.5 * Math.sin(ctx.state.t += i.speed * ctx.dt); } };
```

The host completes it: name "Pulse" and id `my/pulse` from the file name, version 1, and types from the defaults (`1` is a number, `true` a switch, `'#ff0000'` a colour). A node without memory is only `in`, `out` and `update`. Forget `remembers`, and the check offers to add the line.

### 3.2 A complete node

Written against three.js 0.184, and tried on 2026-12-24 outside the app with a small imitation of `ctx`: 1,000 frames, two equal runs, one event, none at the start, no invalid number, everything freed.

```js
import * as THREE from 'three';
const helper = new THREE.Object3D();              // scratch, rewritten before each use

export const node = {
  format: 1, id: 'atelier.motion/swarm', version: 1,
  name: 'Swarm', family: 'things', tags: ['birds', 'insects', 'flock', 'crowd'],
  about: 'Many small shapes that circle and keep away from points.',
  remembers: { what: 'how far the shapes have travelled', settles: false },
  cost: 'medium',
  settings: {                                     // chosen by the author; changing one rebuilds
    most: { type: 'number', label: 'Most shapes', min: 1, max: 5000, step: 1, default: 1000 },
    seed: { type: 'seed', label: 'Seed', default: 1 },
  },
  in: {                                           // can change at every frame
    count: { type: 'number', label: 'Count', min: 0, max: 5000, step: 1, default: 800 },
    centre: { type: 'point', label: 'Centre', unit: 'mm', default: 'centre' },
    avoid: { type: 'list of points', label: 'Avoid', unit: 'mm', most: 16, default: [] },
    reach: { type: 'number', label: 'Reach', unit: 'mm', min: 0, max: 1000, default: 120 },
    speed: { type: 'number', label: 'Speed', min: 0, max: 1, default: 0.3 },
  },
  out: {
    object: { type: 'object', label: 'Object' },
    scared: { type: 'event', label: 'Scared', about: 'A point has reached the swarm.' },
  },

  create(ctx) {
    const s = ctx.state, most = ctx.settings.most;
    const shape = ctx.own(new THREE.ConeGeometry(4, 14, 5));
    s.mesh = ctx.own(new THREE.InstancedMesh(shape, ctx.own(new THREE.MeshBasicMaterial()), most));
    s.mesh.frustumCulled = false;                 // the shapes move, its bounds do not follow
    s.path = new Float32Array(most * 3);          // start angle, radius in mm, pace
    for (let n = 0; n < most; n++) {
      s.path.set([ctx.random() * Math.PI * 2, 60 + ctx.random() * 240, 0.5 + ctx.random()], n * 3);
    }
    s.travel = 0;
    s.near = null;                                // null: not known yet, so no event at the start
  },

  update(i, o, ctx) {
    const s = ctx.state, count = Math.min(i.count, ctx.settings.most);
    s.travel += i.speed * ctx.dt;
    let near = false;
    for (let n = 0; n < count; n++) {
      const angle = s.path[n * 3] + s.travel * s.path[n * 3 + 2], radius = s.path[n * 3 + 1];
      let x = i.centre.x + Math.cos(angle) * radius, y = i.centre.y + Math.sin(angle) * radius;
      for (let p = 0; p < i.avoid.length; p++) {
        const a = i.avoid[p], d = Math.hypot(x - a.x, y - a.y);
        if (d >= i.reach) continue;
        near = true;
        const push = d > 0.001 ? i.reach / d : 0; // exactly on the point: leave it there
        x = a.x + (x - a.x) * push; y = a.y + (y - a.y) * push;
      }
      helper.position.set(x, y, 0);
      helper.rotation.z = angle;
      helper.updateMatrix();
      s.mesh.setMatrixAt(n, helper.matrix);
    }
    s.mesh.count = count;
    s.mesh.instanceMatrix.needsUpdate = true;
    if (near && s.near === false) o.scared.send();
    s.near = near;
    o.object = s.mesh;
  },
};
```

**What `ctx` gives:** `state`, `settings`, `dt`, `time` (the table's clock, which survives a restart), `first`, `random()`, `own()`, `file('leaf')`, `quality`, `problem('…')`, `kept`.

| For | `ctx` also gives |
|---|---|
| **reading** | `table` (size, centre, in mm), `pucks`, `fingers`, `story`, `variable('name')`, `text('name')`, `sound` (level, beat) |
| **acting** | `sendEvent('name', data)`, `output('name', value)` (`null` = asleep), `play('file', options)` |
| **drawing words and films** | `canvas(width, height)`, `video('file')`, both freed by the app |

Nothing else. So the app's own *Puck*, *Sound* or *Text* are made with the same means as yours, and can be opened and copied. An event **input** is the list of what arrived since the last frame, usually empty, so nothing is lost.

### 3.3 What changed from the draft of §4.2, and why

| Draft | Now | Why |
|---|---|---|
| `name` and `family` only | + `format`, `id`, `version`, `about`, `tags`, `cost`, `remembers` | a name is not unique; old projects must keep working |
| no place for memory | `ctx.state` | with one patch per puck, a variable at the top of the file is shared by both pucks |
| `update(ctx, i, o, dt)` | `update(i, o, ctx)`, with `ctx.dt` | what a beginner needs comes first; `ctx` can grow without a new format |
| `ctx.three` | `import … from 'three'` | as in every three.js example, and add-ons then share the same copy |
| `dispose(ctx)` written by hand | `ctx.own()`; `dispose` remains for rare cases | forgetting it is the most likely fault in a piece that runs all day |
| only inputs | `settings` apart | an input can change at 60 times per second; a rebuild cannot |
| "use a library: put it in the project's `lib/`" | a library's `lib/` travels with it | otherwise a shared node arrives without its code |

**To test in S2:** three.js counts y upwards, the table downwards. Proposal: the host puts all objects in a parent that turns y over, so nodes write table millimetres directly, and a positive turn is clockwise on screen. three.js corrects the faces of a mesh turned over in this way (`WebGLRenderer`, 0.184), but lights, shadows and texts must be looked at.

### 3.4 For nodes that draw pictures or many copies

Found while listing the nodes of a large piece. Most authors never need it.

| Need | Rule |
|---|---|
| **Types** | besides number, switch, text, colour, point, event: `object`, `picture`, `material`, `light`, `view`, `look`, `list of …`, `list of rows` (a table), `list of copies` |
| **Event with data** | declared: `tapped: { type: 'event', carries: { name: 'text', number: 'number', point: 'point' } }`, sent by `o.tapped.send({ … })` |
| **`view`** | a camera, its place on the table in mm, its scale, and the way from a point of the scene to the table and back |
| **`picture`** | colour, **depth**, and the view it was made with. It is redrawn only when needed. |
| **`draw(i, o, ctx)`** | an optional step, run after every `update`, in the order of the wires. Only the app holds the renderer. A node asks for a picture, and leaves no setting changed. |
| **An object has one user** | three.js allows one parent. To show it in two windows, make two copies that share shape and textures. |
| **`list of copies`** | flat arrays created once, with agreed names: position, direction, size, colour, opacity, phase, amount. So any material can read them. |
| **Models and tables** | are **settings** of type `model`, `table` or `file`, loaded by the app before `ready`, like pictures and sounds. To change while running, choose among several loaded ones with *Switch*. |
| **Both puck copies** | are created before `ready` and wait, so the first puck causes no jerk |
| **After a restart** | `ctx.first` is true once: jump to the value, do not play the opening again |

## 4. The automatic check

`check` runs in the app's own browser engine, without a window, on one node, one library or the whole project. It must not run in plain Node.js: shaders and graphics memory need the real renderer. Each message says **which node, what, and how to repair it**.

| Step | ERROR | WARNING |
|---|---|---|
| **1. Read** (nothing is run) | file cannot be read; wrong or missing `format`; bad id or duplicate; unknown type or unit; default outside min–max; forbidden word; import from elsewhere than `three`, `three/addons/`, the library's own files | name, label or `about` missing; more than 12 inputs; vague name; `let`/`var` at the top; a list, an object or a function created in `update`; empty `catch` |
| **2. Start with nothing connected** | an error; an invalid output; a drawing node with an empty picture and no `needs` | start longer than 200 ms *(proposed)* |
| **3. 1,000 frames**, inputs moving, with frames of 8, 16, 33 and 100 ms | an error; an invalid number; an event on the first frame; a changed input; something new in the global space; a file request; no end after 10 s | slower than the declared cost; more than 20 draw calls; memory that grows; a message at every frame |
| **4. Twice the same**: same seed, same inputs | different outputs (tolerance 0.00001), or a different picture on the same machine | |
| **5. Restart in the middle** | `remembers: nothing`, or `settles` passed, but the result is different | `settles: false`: shows the two pictures to a person |
| **6. Wrong values**: minimum, maximum, 0, empty list, list of 10,000, empty text, one missing input at a time, both ends of each setting | an error or an invalid output | very slow with a long list |
| **7. Two copies**, as with two pucks | one changes the other; removing one breaks the other | |
| **8. Create and dispose, 50 times** | `renderer.info` counts more geometries, textures or programs than after the first time [7] | JavaScript memory that grows |
| **9. Library** | manifest incomplete; licence file absent; asset or bundled code without licence; older node version missing although 1.x promised it; an input changed without a new node version (compared with the last release) | no help patch or example; changelog without this version; size; licence to look at; `needs.three` not matching |
| **10. Help and examples** | one does not run | the node is not in its help patch |

- **Long test**, before an exhibition: one hour of simulated visitors on the whole piece, same memory and same speed at the end. Already required by the contract.
- The check **counts graphics memory after a first round**, because three.js keeps some shared internal objects [7].
- It **cannot judge**: one job, good names, good help, beauty, time on the graphics card per node, and whether the picture is right. A person does.
- Live editing loads the file again under a new address, and the browser never frees the old one [22]. So **live editing is off in play mode**, and the page is restarted after a long working session.

## 5. What is relaxed for students

Three levels. The same check, with a different tone. **A node always runs unless it is dangerous or broken.**

| | **Mine**: a node in my project | **Shared**: a library | **App**: comes with ArtLux |
|---|---|---|---|
| Id, version, `about`, tags | completed by the app | required | required |
| Help patch, licence, changelog, cost | not asked | required | required, reviewed by a person |
| Forbidden words, network, files | **refused** | refused | refused |
| Error, invalid number | node turns red, piece goes on | cannot be exported | cannot be released |
| Memory not freed | warning, repaired by `ctx.own` in one line | error | error |
| Random or time not from the host, two copies that mix | warning with the line to write instead | error | error |
| Allocation, speed, too many inputs | one hint, can be hidden | warning | error if over budget |
| Breaking an input | the wire turns red and waits | new version required | new version required |

- **The words explain, they do not judge.** Not "MUST rule 21 violated", but: *"With two pucks, both copies will share `t`. Write `ctx.state.t` instead."* With a *Repair* button when the change is certain.
- **The browser of nodes never hides a student's node** because of a warning.
- **"Prepare for sharing"** is one command: it asks for the missing sentence, licence and credits, creates the folder and the help patch, runs the check, and shows a list to finish. A Claude skill (*make-node*) uses the same command, and may not say "done" before it passes.
- Before a real opening, the **project** check applies: errors in steps 3, 5, 7 and 8 stop the opening, whoever wrote the node. A tired visitor on day 40 does not know it was a student's node.

## 6. Decisions for the owner

1. **Under which licence are the app's own nodes and templates copied?** *(proposed: `MIT` for these files only, the app keeps its licence. Otherwise a student's piece inherits "no commercial use". Both authors must agree; ask a lawyer if in doubt.)*
2. **Libraries that need no other library**: accept some copies in exchange for pieces that never miss a part? *(proposed: yes)*
3. **three.js stays the one of the project** when the app is updated, with an update on request? *(proposed: yes)*
4. **The figures** (cost levels, 12 inputs, 20 draw calls, 50 MB): keep as warnings until trial A1 measures the real table? *(proposed: yes)*

## 7. Sources

Read on 2026-12-24. ⚠ = the page refused automatic reading; taken from a search engine's summary of the official page, so to be read again by a person before relying on it.

[1] Houdini, [asset names, namespaces and versions](https://www.sidefx.com/docs/houdini/assets/namespaces.html) · [2] ComfyUI, [node schema V3](https://docs.comfy.org/custom-nodes/v3_migration): unique id, search aliases, deprecated flag · [3] cables.gl, [op guidelines](https://cables.gl/docs/5_writing_ops/guidelines/guidelines)  
[4] vvvv gamma, [design guidelines](https://thegraybook.vvvv.org/reference/extending/design-guidelines.html) · [5] vvvv gamma, [providing help](https://thegraybook.vvvv.org/reference/extending/providing-help.html); also [publishing](https://thegraybook.vvvv.org/reference/extending/publishing.html), which asks for semantic versions · [6] React Three Fiber, [performance pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls) (a three.js library, not three.js itself)  
[7] three.js, [How to dispose of objects](https://github.com/mrdoob/three.js/blob/dev/manual/pages/how-to-dispose-of-objects.html) · [8] three.js, [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) · [9] W3C, [WCAG 2.2, contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)  
[10] W3C, [WCAG 2.2, three flashes](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html): also allows small or weak flashes; our rule is simpler and stricter · [11] ⚠ Blender, [creating extensions](https://docs.blender.org/manual/en/latest/advanced/extensions/getting_started.html), [manifest schema](https://developer.blender.org/docs/features/extensions/schema/1.0.0/), [terms](https://extensions.blender.org/terms-of-service/) · [12] [Semantic Versioning 2.0.0](https://semver.org/)  
[13] cables.gl, [renaming, versions, deprecated ops](https://cables.gl/docs/5_writing_ops/dev_renaming/dev_renaming) · [14] MDN, [import maps](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap) · [15] three.js, [migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)  
[16] SPDX, [licence expressions](https://spdx.github.io/spdx-spec/v3.0.1/annexes/spdx-license-expressions/) · [17] npm, [package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json) · [18] MDN, [Content-Security-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy)  
[19] Electron, [security](https://www.electronjs.org/docs/latest/tutorial/security) · [20] ComfyUI, [registry standards](https://docs.comfy.org/registry/standards) and [specifications](https://docs.comfy.org/registry/specifications) · [21] [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)  
[22] MDN, [dynamic import: caching and memory](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import)

**Not confirmed:** no official TouchDesigner guide for palette components was found, only [parameter naming](https://derivative.ca/UserGuide/Custom_Parameters), so nothing here is borrowed from it. cables.gl's guidelines say nothing about freeing memory; only an [`onDelete` callback](https://cables.gl/docs/5_writing_ops/dev_callbacks/dev_callbacks) exists (⚠).
**In ArtLux:** [SHADERS.md](../../docs/SHADERS.md) (library copied into the project), [SDK.md](../../docs/SDK.md) (version range and one bad plugin that does not stop the rest, both still future), [LICENSING.md](../../LICENSING.md), `plugins/shader/src/nodeCatalog.ts`, `subpatch.ts`, `libraryStore.ts`.
