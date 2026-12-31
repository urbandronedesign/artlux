# Node timings, shown while a wire is hovered

Plan, 2026-12-31. **Built the same day, steps 1 to 4** (all nodes, a tapped wire on a touch screen, the mark over 2 ms). Paths are from the repository root; `packages/` is left out where it is clear.

**The owner's words:** "i would like the timings for each node but only when we hoover on a link".

## 0. What is built

- Normally the canvas shows no time.
- While the pointer is on a wire or a cable, **every node on the canvas shows its own time**. All panes and open frames do. The pointer leaves, the times go, and the measuring stops.

**Which nodes? Three readings.**

| Reading | For | Against |
|---|---|---|
| **A. every node** (recommended) | it is "each node"; it finds the slow one; it does not matter which of two close wires is under the pointer | more text for a moment |
| B. the lit chain (all before and after the wire, `ix-canvas/src/geometry.ts:305`, `pane.tsx:53`) | calm; it matches what the canvas already lights | a slow node beside the chain stays hidden |
| C. only the two ends of the wire | calmest | one must try wire after wire; a block end hides its inside |

B and C are one filter on A. They change nothing else.

This changes [node-design.md](node-design.md) line 63 ("Time appears from 0.1 ms"): the time appears only on a hovered wire. Update that line in step 2.

## 1. Where the work is done, and the honest time for each

| Kind of node | Where it works | What the badge shows |
|---|---|---|
| Logic, values, lists, sound and device nodes | the app window, `ix-graph/src/evaluate.ts:101`, run from `src/interactive/renderer/visit.ts:173` through `ix-play/src/index.ts:245` | `0.3 ms`: processor time of this node, per image |
| Nodes that draw (2D, 3D, shader, SDF) | logic in the app window; the picture in the **studio page**, and for a flat picture on the table also in the **table page** (`ix-scene/src/guests.ts:80`). Both use `ix-draw/src/core/drawer.ts` | `GPU 2.1 ms`: graphics card time for one drawing of it. Its logic time beside it only from 0.1 ms |
| *ThreeJS* on the table (scene layers) | table page, `ix-scene/src/host.ts:568` | `script 1.2 ms · GPU in scene`. The scene is drawn in one pass (`host.ts:832`), so **no** GPU time per layer exists |
| Block | its nodes | the sum of all nodes inside, at any depth |
| *Automata*, *Puck* | the blocks they play | the sum of those runs |
| *ForEach*, *Repeat* and the nodes inside | `evaluate.ts:502`, all runs in the app window | the sum of all runs, `0.8 ms ×200` |
| Outputs (screens, strips, lamps), films, sounds, devices | the engine program, the browser's decoders, the sound thread, the main process | the logic time only, with `logic`: the other work cannot be told per node |

**Rules that keep it honest**

- Processor time and graphics time are never added. A number with no label is processor time. Graphics time always says `GPU`.
- A node that was not worked out in the last second says `rests`. Most of a piece rests in most images (`evaluate.ts:300`), and that is the true cost.
- A picture that was not drawn again says `GPU still`.
- A card without the timer says `GPU not measured`.
- The graphics time of a node drawn in two pages (studio and table) is the **sum**: the card does both.
- The author's own view in a window (`view`, `drawer.ts:542`) is counted only while nothing else of that node is drawn (a *Renderer* that no screen reads yet). Else it is not part of the piece.
- When nothing plays: `not playing`.

## 2. The cost of measuring

### Processor

One place to hook: `need()` (`evaluate.ts:281`), around `compute`, and the loop for late nodes at the end (`update`, `evaluate.ts:443`). `need()` calls itself for the inputs, so the collector takes the children's time away: each node gets **its own** time, with the conversion of its inputs. Lane nodes go through the same door (`evaluate.ts:546`).

`ix-graph` is pure and may not read the clock (`scripts/ix-check.cjs:24-28`). So the clock is handed in.

```ts
// ix-contracts/src/nodes.ts
export interface Probe { enter(): void; leave(key: string): void }
// ix-graph/src/probe.ts  (pure: `now` is given)
export function createProbe(now: () => number): Probe & {
  image(): void;                       // call before each evaluated image
  read(): ReadonlyMap<string, { ms: number; runs: number }>;  // means per image, over the last second
}
```

- Keys: `<run>/<node>`. In a frame: `<run of the frame>/<frame node>><part>/<node>`, so all lanes add up.
- It is a new **optional argument** of `evaluateFrame` and a field of `FrameOptions` (`ix-play/src/index.ts:166`). It is not part of `FrameIn`: that stays plain data, and a visit played again is the same.
- **Off: the argument is absent.** The whole cost is one `if` per computed node. Resting nodes are not touched at all.
- On: nothing is computed that would not be computed anyway. Results are the same.
- For the performance work: `createProbe(() => performance.now())` and `playFrame(play, input, { probe })` measure a piece without a window.

### The switch

`Live` (`ix-canvas/src/live.ts:10`) is already the object that the canvas and the run share. It gets `watch(on)` and `wanted`.

1. The canvas calls `live.watch(true)` when `now.wire` changes from none to a wire (`pane.tsx:563`), and `false` when it goes.
2. `visit.ts:164` reads `live.wanted` for each image. When true it makes a probe, else it drops it.
3. It tells the studio page and the table page with a message `probe: on/off`, only on a change.
4. The times go back in the image: `LiveFrame.times` (`values.ts:9`), filled twice a second.

So `app.tsx` needs no new wiring, and the help's canvas gets it too.

### Timer resolution

- The app is not cross-origin isolated, so Chromium's `performance.now()` steps in **0.1 ms**. Measured in the app's window on 2026-12-31: 200 steps of 0.1 ms, a few of 0.2; `crossOriginIsolated` is false.
- One node often takes less than a step. The **mean over one second** (about 60 images) is still a usable estimate, because the steps fall by chance.
- So: show nothing finer than 0.1 ms. Below that, `< 0.1 ms`. No second decimal.
- Do not isolate the window to get 5 µs: it could break the frames and pages inside the app. Not worth it.

### Graphics card

The drawer **already asks the card for the time of each node** in every image where no question is open (`drawer.ts:325`, `525`, `541`, `542`). It uses it to stop what is too heavy. So measuring costs nothing new on the card.

- `answers()` keeps each node's last drawing time on its entry. `Drawer.times()` gives the mean of the last second. It is read only while `probe` is on.
- The studio page adds it to `measure`, which already goes once a second (`studio-page/main.ts:15`, `101`). While probing: twice a second.
- The table page sends `measure` already (`table-page/messages.ts:100`), and the link passes `drawn` on (`table-page/link.ts:42`, `168`).
- The card answers some images late. A node is measured when it is drawn.
- **Check in step 3:** `turn(e)` surrounds only `draw` (`drawer.ts:325`), not `update` (`drawer.ts:230`). A node that uses the card in `update` would give that time to nobody, or to the node that asked for it. Find them; if there are any, give `update` a turn too and run the "too heavy" tests.

**The number that is shown** changes twice a second and is a mean over one second. Before the first mean (under 0.5 s): `…`. Moving from wire to wire does not start again. Measuring goes off 1 s after the pointer left, so a short slip costs no new wait (the badges go at once).

## 3. What is seen

```
                                   0.3 ms                      GPU 2.1 ms
        ┌───────────────┐   ┌───────────────┐       ┌───────────────┐
        │ Wave          ├───┤ Map (Range)   ├───▲───┤ Renderer      │
        └───────────────┘   └───────────────┘   │   └───────────────┘
              < 0.1 ms                      pointer
                                         ┌──────────────┐
                                         │ 0.62         │  the value tip, as today
                                         │ Map · Out    │
                                         │ ╱╲╱╲         │
                                         └──────────────┘
```

- **Place:** a small label above the top right corner of each node, outside it. The node does not change size and nothing moves. (In the sketch one label is drawn below only for room.)
- **Unit:** ms per image. One decimal below 10 ms, whole numbers above.
- **Look:** Plex Mono 11 px, `text-1` on `surface-3`, border `line-2`. **No colour scale.** One status: over **2 ms** the label has the `warn` mark, as a node with a warning (the *Slow* limit of node-design.md §5). Only tokens.
- **Zoom:** the label keeps its size on the screen (as the cable name does). While the zoom hides the values (under 77 %): only the nodes of 0.1 ms or more, so the slow one stands out.
- **Out of the view** nothing is written (as for the values); a node that comes into view gets its label at once.
- **Wires close together:** with reading A it makes no difference which one is hit. The lit wire and the value tip already say which one it is.
- **The value tip** (`tip.tsx:32`) stays as it is. It follows the pointer and may cover one label; move a little and it is free. No time is added to the tip.
- **Events and cables:** the same.
- **Touch screens:** there is no hover (a finger that moves has a button down, and `pane.tsx:566` returns). There, a **tap that selects a wire** shows the times until the selection goes. With a mouse a selected wire shows nothing.
- **While a wire or node is dragged:** no labels.
- **Pointer events:** none. The labels never take a click.

## 4. Steps

Each step leaves `npm run ix` green. Commit only when the owner asks.

**Step 1: the measuring of the logic.** Not seen yet.
- `ix-contracts/src/nodes.ts` (`Probe`, the argument of `EvaluateFrame`, line 181)
- `ix-graph/src/probe.ts` (new), `index.ts`, `evaluate.ts` (the two hooks)
- `ix-play/src/index.ts` (`FrameOptions.probe`)
- Test `ix-graph/test/probe.test.ts`, with a made-up clock: own time without the inputs; lanes add up; a resting node is absent; values, state and problems are the same with and without it; without a probe `enter` is never called.

**Step 2: the labels, with processor times.** The feature is usable.
- `ix-canvas`: `live.ts` (`watch`, `wanted`), `values.ts` (`times`), `times.ts` (new, pure: sums for blocks over `visit.runs`, frames, the texts), `times.tsx` (new: the labels of one pane, painted with `useLive`, no React state), `pane.tsx` (switch on hover, touch rule, place the labels), `canvas.css`
- `src/interactive/renderer/visit.ts` (probe on and off)
- Test `ix-canvas/test/times.test.ts`: the texts (`< 0.1 ms`, `rests`, `not playing`, `×200`), the block sum, the 2 ms mark.
- Docs in the same commit: a section "How long does each node take?" in `docs/INTERACTIVE-START.md`, beside "If the graphics card is too slow" (line 644): point at any wire; what ms, GPU, `rests` mean; a tap on a wire on a touch screen. Until steps 3 and 4 it says that drawing time is not shown yet. One line in `node-design.md`. Run `npm run verify:docs`.

**Step 3: graphics time of the drawing nodes.**
- `ix-draw/src/api.ts` (`times()`), `core/drawer.ts`
- `ix-scene/src/studio.ts` (line 34, 318), `studio-page/main.ts`, `messages.ts`, `link.ts`
- `src/interactive/renderer/studio.ts`, `visit.ts`; `ix-canvas/times.ts` (GPU texts)
- Test `ix-draw/test/core.test.ts`: the times with the fake costs it already uses; nothing changes for the "too heavy" rule. Page text: GPU part.

**Step 4: the table page.**
- `ix-scene/src/host.ts` (`measure.layers` is already there, line 721 and 742; add the guests' times), `guests.ts`, `table-page/messages.ts`, `link.ts`, `main.ts`
- `visit.ts` adds them to the studio's.
- Test in `ix-scene/test`: the message and the sum. Page text: *ThreeJS* on the table.

**By hand, in the app** (not by me in this phase): hover, leave, zoom, a block, a *ForEach*, a *Renderer*, a touch screen; and that the image rate with a large piece is the same before and after hovering.

## 5. Open questions

1. **All nodes, the lit chain, or the two ends?** Recommended: **all** (section 0).
2. **Touch screens: does a tapped (selected) wire show the times?** Recommended: **yes**, or the feature does not exist there.
3. **The mark for a slow node (over 2 ms) while the times are shown?** Recommended: **yes**. It is a status, the design already has it, and it is what one looks for.

## Files I will touch

`packages/ix-contracts/src/nodes.ts` · `ix-graph/src/{probe.ts (new), index.ts, evaluate.ts}` · `ix-play/src/index.ts` · `ix-canvas/src/{live.ts, values.ts, pane.tsx, canvas.css, times.ts (new), times.tsx (new)}` · `ix-draw/src/{api.ts, core/drawer.ts}` · `ix-scene/src/{studio.ts, host.ts, guests.ts, studio-page/{main,messages,link}.ts, table-page/{main,messages,link}.ts}` · `src/interactive/renderer/{visit.ts, studio.ts}` · tests `ix-graph/test/probe.test.ts`, `ix-canvas/test/times.test.ts`, `ix-draw/test/core.test.ts`, one in `ix-scene/test` · `docs/INTERACTIVE-START.md` · `plans/artlux-interactive/node-design.md`

Shared with others, so order matters: `evaluate.ts` and `drawer.ts` (performance, cleaning), `pane.tsx` and `visit.ts` (cleaning). Best order: cleaning of these files first, then steps 1 and 3 of this plan (the performance work can then use the probe).
