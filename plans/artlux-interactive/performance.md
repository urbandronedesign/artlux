# Speed of ArtLux Interactive

Plan of 2026-12-31. **Nothing is built.** Measured before anything is claimed.

## 1. In one minute

- **The window's canvas is the clear cost.** It writes live values into every node of the open graph, also nodes outside the view and nodes whose values are hidden by the zoom. With 300 nodes this takes 270 to 340 ms of every second on the window's main thread. Skipping what is not seen cuts it to about 110.
- **The logic is not a problem:** about 1 µs for each moving node. A real piece costs 0.1 to 0.2 ms per image.
- **LED strips:** the loop that makes the bytes is 6 times slower than it needs to be. It only matters for large rigs.
- 60 images a second were held in every run. These steps buy room for slower PCs, not a visible change on this one.

## 2. Baseline

PC of the measurements: RTX 5090, Windows 11, Node 26.13. The other three agents were reading code at the same time. No model machine on the network was contacted.

App: production build (`ARTLUX_IX_OUT=dist/interactive-perf`, `electron-vite build -c electron.vite.interactive.config.ts`), hidden window, the real card, a new scratch profile for each run, one app at a time. Numbers are **ms of main-thread time of the app window in each second** (CDP `Performance.getMetrics`), 6 s after 6 s of settling. Three runs or more; middle value, then the spread.

| Project | What it is | task | of it: script / style / layout | images/s |
|---|---|---|---|---|
| empty | 2 nodes | 20 (19–21) | 14 / 0 / 0 | 60 |
| scene3d | the *3D scene* template on screen and table, 21 nodes | 64 (62–64) | 47 / 0.5 / 1 | 60 |
| village | the last step of the living village, 43 nodes, 222 live | 80 (65–90) | 60 / 0 / 0 | 60 |
| graph300 | 30 chains of 10 moving nodes; 12 of 302 in view | 270 (262–380) | 95 / 22 / 60 | 60 |
| heavy | scene3d and graph300 together, 321 nodes; 4 in view | 335 (328–385) | 126 / 23 / 66 | 60 |
| graph300 after *Fit* | 270 of 302 in view, zoomed far out | 305 (301–308) | 88 / 21 / 63 | 60 |

Logic alone, in Node (`playFrame`, 7 runs of 200 images), ms per image:

| Graph | Nodes live | Middle | Spread |
|---|---|---|---|
| a visit of 6 blocks | 152 | 0.11 | 0.10–0.15 |
| living village | 222 | 0.17 | 0.16–0.24 |
| chains, resting / moving | 500 | 0.07 / 0.48 | ±5 % |
| chains, resting / moving | 2000 | 0.38 / 2.2 | 2.2–2.7 |

LED bytes (`paint` + `toUniverses`), ms per image: 8 strips × 150 LEDs **0.08**, 50 × 170 **0.55**, 100 × 300 **1.85**.

Start: the window is usable 0.7 to 1.0 s after the process starts; its page is ready at 230 to 260 ms. The window's script file is 5.3 MB.

### How to repeat

The scripts are throwaway, in a scratch folder outside the repo (a reboot may clear it; step 0 keeps what is worth keeping).

```
node graph.mjs                 # logic
node lamps.mjs; node lamps2.mjs   # LED bytes, and the faster loop
node mk.mjs                    # writes the scratch projects
bash row.sh heavy              # one app run; INJECT=cut.js (nothing written outside the view), all.js (nothing written at all), VIEW=Fit
PROF=1 node app.cjs graph300; node prof.mjs graph300.cpuprofile
```

## 3. Findings, by gain against risk

### F1. Values are written into nodes that are outside the view. MEASURED

- **Where:** `packages/ix-canvas/src/node.tsx:89` (the node's painter), `live.ts:40-54` (each node in turn, about 10 times a second).
- **Cause:** every node of the graph is painted: `querySelectorAll`, `inputNow`, `textContent`. A changed text makes the browser lay out and paint again, also far outside the pane.
- **Measured upper bound** (values outside the view removed in the running page): heavy **334, 336, 328 → 107, 109, 111** ms/s (−67 %; layout 65 → 1.4). graph300 **271, 262 → 171, 185** (−33 %).
- **Change:** a node paints only when its box is in the view, with a margin. A node that comes into view is painted at once, also when no image arrives.
- **Risk:** low to medium. The danger is an old value on a node that just came into view.
- **Small pieces gain nothing** (village: inside the noise).

### F2. Values are written while the zoom hides them. MEASURED

- **Where:** same painter, `fields.tsx:25` (number fields). The hiding is `canvas.css:176` (`.less`, set in `camera.ts:36`).
- **Cause:** zoomed out, the values are `visibility: hidden`, and are still written.
- **Measured upper bound:** graph300 after *Fit* **301, 308 → 70** ms/s (−77 %). Village after *Fit*: 54 → 50, small.
- **Change:** while the canvas is `less`, skip the texts of values. Paint all once when the zoom comes back. The marks that stay visible (the chosen side of *Switch*, a playing block) go on.
- **Risk:** low.

### F3. LED bytes: a closure for each LED. MEASURED

- **Where:** `packages/ix-room/src/strip.ts`, `paint`: `order.forEach(...)` inside the loop.
- **Measured** (a copy with a plain loop, same bytes for the tried input): 100 × 300 LEDs **1.86 → 0.29 ms** per image (6 times).
- **Change:** read the three channel names once, write three lines. About 5 lines.
- **Risk:** very low. **Gain is real only for large rigs** (8 × 150: 0.08 → about 0.013 ms).

### Small or not worth it (measured)

| What | Number | Say |
|---|---|---|
| The wire painters go through all wires in each image (`pane.tsx:54-61`) | graph300: 265 → 258 | about 3 %; only if F1 is done and it still shows |
| Images to the page of the table (`table-page/link.ts`) | about 9 ms/s in scene3d | leave it |
| Window JavaScript in a real piece | village: idle 7.4 of 8 s in the profile | leave it |
| Main process | idle 99 % (empty, scene3d) | leave it |
| Logic (`ix-graph`, `ix-logic`, `ix-play`) | about 1 µs for each moving node | leave it |
| Start and bundle size | page ready in 0.25 s | no code splitting |
| Copy of 100 strips of bytes to the main process (`v8` copy, not real IPC) | 0.8 ms per image | leave it; typed arrays would change the contracts |

### SUSPECTED, not measured

- A trace showed about 120 ms/s in the **browser process**, also with an empty project. Its JavaScript is idle. It may be the hidden test window. No step until a visible window shows it.
- Small **live pictures on nodes** (`look.tsx`) outside the view may cost like F1. Measure inside step 2.
- **Drawing on the card** was not measured again. Earlier numbers stand ([detail.md](detail.md): 4.4 to 5.2 ms in the large scene). Nothing here repeats [detail.md](detail.md) or the automatic *Resolution*.
- Not measured: the native engine's output, a real small card, a large *ForEach*, films.

## 4. Steps

Each step: measure before, change, measure after, three runs each. **Stop rule: a step that does not reach its number is taken back.**

| # | Step | Must reach | Same behaviour is checked by |
|---|---|---|---|
| **0** | Keep the measurement: `tests/interactive/speed-canvas.cjs` (makes its projects, scratch profile, prints the table of §2). Not part of `npm run ix`. | the numbers of §2 within ±15 % | – |
| **1** | F2: no value texts while zoomed out | graph300 after *Fit*: under 120 ms/s (now 305) | zoom out and in again, playing and stopped: every text is right in the first image; the canvas walks (`packages/ix-canvas/test/walk*.cjs`) |
| **2** | F1: no painting outside the view | heavy: under 150 ms/s (now 335); graph300: under 200 (now 270); scene3d and village not worse | pan, *Fit*, find, open a patch, move a node in: the value is right at once, also with nothing playing; wires still flash; the walks |
| **3** | F3: the loop of `paint` | 100 × 300 LEDs under 0.5 ms (now 1.85) | a test with many random strips, colours, orders and counts: the new bytes equal those of the old loop, one by one; `npm run ix ix-room` |

After each step: `npm run ix` alone, `verify:docs`, `verify:invariants`, `verify:plugins`. No page for users changes: nothing that a user does or sees is different.

## 5. Guard

Times are not stable on a busy PC. Count instead.

- **Canvas:** an app test with a moving graph. A `MutationObserver` on a node outside the view, and on all nodes when zoomed out, sees **no text change** in 2 s. It does see changes on a node in view (so the test cannot pass by doing nothing).
- **LED bytes:** the byte test of step 3 stays. No time limit.
- **Logic:** no guard. Who adds work to `evaluateFrame` (the node timings) runs `speed` of step 0 before and after: 2000 moving nodes stay within 5 % of 2.2 ms when no wire is pointed at.

## 6. Files I will touch

- `packages/ix-canvas/src/node.tsx` (painter of a node)
- `packages/ix-canvas/src/live.ts` (who is painted, paint again when the view changes)
- `packages/ix-canvas/src/camera.ts` (tells what is in view and when zoomed out)
- `packages/ix-canvas/src/fields.tsx` (number fields)
- possibly `pane.tsx`, `look.tsx`, `region.tsx` (step 2, only if they write outside the view)
- `packages/ix-room/src/strip.ts` and a test in `packages/ix-room/test`
- new: `tests/interactive/speed-canvas.cjs`, one app test for the guard

**Order with the other work:** steps 1 and 2 share `node.tsx`, `pane.tsx` and `live.ts` with the node timings on wire hover. Do steps 1 and 2 first; the timings then paint through the same "is it seen" check. Step 3 is free of the others. I do not touch `ix-graph` or `ix-draw`. Code cleaning in `ix-canvas` should come after step 2.

## 7. Open questions

1. **Do the large graphs matter to you?** F1 and F2 pay only when a graph is larger than the view or zoomed out. *Recommendation:* build them. It is little code, and pieces grow.
2. **F3 only for large LED rigs.** *Recommendation:* build it, it is 5 lines.
3. **Which PC will run a venue?** All numbers here are from a very fast one. *Recommendation:* run step 0 once on the venue PC or a small laptop before any work on drawing.
