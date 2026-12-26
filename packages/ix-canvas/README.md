# @artlux/ix-canvas

The canvas of ArtLux Interactive: nodes, wires, Details, and the pages beside them. It owns no project and computes nothing: the app gives it what is there (`CanvasProps` in `src/canvas.tsx`) and gets edits back.

## Live pictures: `CanvasProps.looks`

A Renderer, a filter, a Shader, a ThreeJS or a Preview shows its picture on the node, in Details, in a window and at its wire, before it goes to any screen. An entity, a material, a layer and a paint are drawn alone at their wire. The canvas knows who looks, how large and how often. The app draws. Give one object of the type `LooksSide` (`src/looks.ts`), always the same one; the help takes its own in `HelpRun.looks`.

```ts
interface LooksSide {
  look(of: { run, node, pin }, canvas, size: { width, height, fps }): { size(s): void; close(): void };
  view(key: 'run/node', view: { camera?: { matrix, angle, orbit }, helpers } | null): void;
  stats(key: 'run/node'): { fps, ms, copies?, triangles?, calls? } | null;
}
```

**`look`** draws into the canvas element until `close`.

- Look up the value in each image: `out.values['run/node'][pin]`. It changes while the look stays open. It is asked for only when there is a value; what comes from it is a picture of any kind (also a film or a feed behind a Preview), or a `Ref`.
- Set `canvas.width` and `canvas.height` yourself, when you draw. Setting them empties the canvas, so nobody else does it.
- Fill the whole canvas, without bars: its shape is already that of the picture. A thing drawn alone has a free shape; put the camera where all of it is seen.
- `fps` is the most that is wanted. 0: nobody sees it now (off the screen, too small, behind a page). Draw nothing; what stands there may stay.
- Sizes come in steps of 32 pixels, and with the density of the screen, at most 2.
- The same picture may be asked for several times at once, in several sizes: on the node, in Details and in a window. Draw it once, in the largest.
- Where nothing is drawn, leave it transparent: a pattern stands behind it.

**`view`** is where the author looks from. It is asked only for a 3D Renderer. `matrix` is the camera's own place in the world, `angle` its height in degrees, `helpers` the axis and the grid. Without `camera` the one of the patch stays, or yours when none is wired: please start there with `START_VIEW`, so that the first touch does not jump. `null` when the window closes. It must never reach an output, and no other run.

The eye stands at `target + distance · (sin yaw · cos pitch, sin pitch, cos yaw · cos pitch)`, with yaw and pitch in turns, as in the node OrbitCamera. *Keep this view* writes these numbers into that node.

**`stats`** is read a few times in a second while the window shows its numbers (F2).

**`tap`** (optional) is a short click in a picture that is open beside the canvas or in a window: under 5 pixels and 300 ms. `x` and `y` are 0..1 of the picture, from its top left corner, without bars, pan and zoom. Let the finger come and go at once. While the author looks at a 3D Renderer from their own place, or with the axis and the grid, nothing is asked. A click on the small picture of a node still chooses the node.

**`hold`** (optional) is a press in a flat picture that may last and move: a finger that pulls something. Give null when nothing in this picture can be touched; then a drag moves the picture. With `hold`, Shift or the middle or right button moves it.

Without `looks` the frames are there, with the words "No picture here". `demo/looks.ts` is a small stand-in; `?draw` and `?draw=20` show it.

## The page Code

Double-click on a ThreeJS, a Shader or a ShaderMaterial, Enter, or *Open the code* in Details. It lies in the drawer, follows the node that is chosen, and comes from `@artlux/ix-code`. The host gives three things:

- `import '@artlux/ix-code/code.css'`, beside `canvas.css`.
- `CanvasProps.coder = { starts: SHADER_EXAMPLES, words: LIBRARY, check }` from `@artlux/ix-draw/code`, always the same object. Without it there are only the first codes, and a fault of a shader shows when it is drawn.
- **`flushCode()`**, exported here, before the project is saved, played, left or closed, and before an accepted proposal. Text is used half a second after the last key; this uses it now. The canvas does it itself when the page is closed or shows another node.

A problem of the node may have `line` and `column` (`LinedProblem`), from 1 in the author's own text: the page marks the line. A pin that gets another name takes its wires and its value along, in one step to undo. Unfinished text stays on this PC, under `view.origin`; so give the same `view` back for the same project.

## Scenes as a text

Ctrl+V on a graph also takes a scene that somebody wrote, such as an assistant in a chat, with words around it (`readScene` of `@artlux/ix-project`; the rules are in `packages/ix-code/skill/node-scenes`). It is one step to undo, lies on nothing, and is shown whole. What could not be done stands in a small list until it is closed. *Copy for an assistant* in Details gives the rules, the nodes of this page (the chosen ones, when there are several) and what is wrong with them; with Shift the short rules, for a small model.

## The Library: `CanvasProps.blocks`

The panel at the left (key B), the dialog *Keep in the Library*, the line of things to do and *Where it comes from* in Details. The host reads and writes the folders (`BlocksSide` in `src/library-host.ts`), and always gives the same object:

- `views` are the libraries as `openLibrary` makes them, the same array until one of them changes; then `onChange`. Without `blocks` none of this is shown.
- `keep`, `remove`, `chooseTeam`, `forgetTeam`, `openFolder`: they answer `{ ok: true }` or `{ ok: false, why }`; `why` is shown as it is.
- A view with `reading` or `away` shows its blocks all the same; what is not in it is then only not known yet. A damaged block (`broken[].back`) gets a button that calls `back`: an older version that is whole becomes the newest.
- `old` gives an earlier version of a block, for *Put it back* and for an update that keeps what was changed. Without it only the version of today can be put back.
- `play` plays a project beside the open one, for *Try* (`src/try-block.ts` makes it). A path `assets/<name>` in it is the file `examples/<name>` of that block. One plays at a time, and `stop` is always called.

Taking, updating and putting back are edits of the project, each one step to undo. `demo/library.ts` is a stand-in: `?blocks&empty=plain`.

## Checks

`node test/<name>.test.ts`, one file at a time. `node test/walk.cjs looks` (also `code`, `scenes`, `controls`, …) moves the demo in a hidden browser; `IX_SHOTS=<folder>` keeps pictures.

## The show: `CanvasProps.show`

Several projects, one after the other (`plans/artlux-interactive/show-control.md`). `ShowSide` in `src/show.ts` says all of it; a new object when something in it changes, and its functions stay the same ones, because *Undo* of the list hangs on `ask`.

- `now` is the `ShowNow` of the player, whether it plays or not. Null: no show is open. The page counts the seconds itself.
- `ask` takes `start`, `stop`, `next`, `back`, `go`, `pause`, `dark` and `edit`. A `reason` is shown as it is; an empty one is not shown.
- `addProject` only chooses and copies; the page makes the row, with `edit`. The host asks for work that is not saved, before *start*, `edit`, `open` and `close`.
- Who takes turns from an hour on (*Then…*), its first and last day (*Only from…*) and the *Closed days* are changed only here. The page on a phone shows them, and keeps them when it changes an hour.
- `remote` is absent where there is none. `ways[].qr` is the address of an image with its white edge.
- **`ShowAlone`** is the same page without a project: while a show plays, and on the start page. It needs `canvas.css`.

The node *Show* gets its facts by `PlayIn.show` and asks by `PlayOut.show`. `?show` and `?show=full` in the demo play with the real rules and projects that do not exist; `?show=alone` is the page alone.
