# The browser output (macOS and Linux)

> **Status:** BUILT, 2026-12-25, and compared with the native engine on Windows. Not yet run on a real Mac or Linux PC. Part of [platforms.md](platforms.md). Results and differences are in the last sections.

## In short

**The browser output is a second engine that speaks the language of the first one.** `ix-engine` talks to the native engine in lines of JSON over a small interface, `Child` ([process.ts](../../packages/ix-engine/src/process.ts)). The browser output is another `Child`. It hears `doc`, `tick`, `scene`, `ping`, and answers `hello`, `owns`, `projOwns`, `sent`, `filmReady`, `pieces`, `outputPlace`, and the rest.

So `room.ts`, `process.ts` and `translate.ts` stay as they are: which film is ready, what lies under a film that opens, the watch, the restarts, the lamps that go dark at the end. Only `scenes.ts` gets one more way to name an image.

## Who does what

```
 main process                                   core page (hidden, one)
 ix-engine ── doc, tick ──▶ child.ts ── port ──▶ one WebGL2 context:
                              │                  films, images, feeds, drawn pictures
 output-engine.node ◀─ bytes ─┤◀─ light colours ─  → one composite for each screen or object
 (Art-Net, sACN)              │                   → warp, soft edge, mask, gamma
                              │                   → window 1, window 2 … (opened by the page itself)
 hap.node, in a process of its own ─ blocks ───▶
 studio page ─ image, by a port ───────────────▶
```

- **One hidden core page draws everything**, once, in one WebGL2 context. A film on three screens is decoded once, and all screens show one moment. Windows that each draw for themselves would decode it three times and drift apart.
- **The windows are thin and belong to the core page** (`window.open`, so they are in the same process). They get the finished picture with `transferToImageBitmap`, which copies nothing through the processor. The main process places them.
- **The core page runs no code of a project.** Drawn pictures come from the studio page as images only.

## The parts

| Part | How |
|---|---|
| **Pictures of the studio** | The studio page sends its sheet as an `ImageBitmap` over a port to the core page, which copies its places into textures of its own and answers `sceneFree`. The same on all systems. The way of today (a shared texture) stays for the native engine. |
| **Timing** | The core draws when a `tick` comes, always the newest one. Each window shows it at the pace of its own monitor. No clock of its own. |
| **MP4** | A muted `<video>` for each source, which follows the time in the tick: a small change of speed, or a jump. H.264 everywhere; H.265 only where Chromium has a decoder. What cannot be played is said (`filmFailed`). |
| **HAP** | `native/hap` in a process of its own unpacks the blocks, the graphics card reads them as they are. Where it cannot, the addon gives plain pixels. |
| **Feeds** | The process of today ([feeds.worker.ts](../../src/interactive/main/feeds.worker.ts)) with a larger size than for previews. NDI on macOS. Spout says "only on Windows". Syphon later. |
| **Lamps** | `native/output-engine` in the main process. Colours set by hand go straight there and need no page. For a strip that reads a picture, the core draws the small composite of `strip.ts`, reads the lights back without waiting (one frame later), and main lays them over the colour by the same rule. |
| **Window places** | macOS: points, and `setSimpleFullScreen` (no animation). Linux: through X11 (the app starts itself again for it), because Wayland lets no program place a window or choose its monitor. |
| **Fingers** | Each window hears its own (`page/glass.ts`) and says them in a line of the engine's words, `fingers`: number, place 0 to 1, or lifted. See [controls.md](controls.md). |
| **Card** | A software renderer is refused, in words, as by the native engine. `ARTLUX_IX_SOFTWARE=1` allows it, for tests and CI. |

## When something dies

- **The core page hangs or dies:** the watch in `process.ts` sees it, as today, and starts a new one. The old windows stay, black, until the new ones stand: the desktop is never seen.
- **Lamps meanwhile:** the addon repeats the last light. Its thread is not in the page.
- **The graphics card is lost:** the page says so and ends, and a new one comes. After several deaths the pauses grow, as today.
- **The page falls over a frame, also the first one:** it ends, and the app shows the reason: "The page of the outputs cannot draw them: …". It is tried again after 0.2 s, 0.4 s and so on, then once a minute. After three quick falls it is tried once without pictures. If it falls then too, no picture is blamed. The lamps keep the colours set by hand.
- **The app dies:** pages and windows go with it.

## What we take from Show

| | Way | Why |
|---|---|---|
| `homography`, `warp`, `blendGlsl`, `frameCodec` | **imported through a door**, as `ix-map` does (`show.js`, checked by `scripts/ix-check.cjs`) | the picture must land on the same place in both apps; Show stays unchanged |
| `ProjectorGL` | **not used** | one picture, one context for each window, no mask and no second object |
| composites, objects, masks | **written new in GLSL**, from `comp.rs`, `pieces.rs`, `projector.rs` | the native engine is what we are compared with |
| `outputManager` | **not used**, only the addon it loads | it is full of the rules between Show and its engine |
| `gpu/WebGPUMapper` | **not used** | WebGPU cannot be counted on under Linux |

New: the package `packages/ix-browser` (the `Child`, the page, the shaders; no Electron) and `src/interactive/main/browser-output.ts` (windows, addons, ports). On Windows `ARTLUX_IX_OUTPUT=browser` chooses it, for tests. On macOS and Linux it is the only one.

## How it is proven

The same project goes through both engines on Windows, on software renderers, and the pictures are compared: warp, curve, soft edge, two objects on one projector, mask, *Switch*, fade, black, a lost engine. Lamps: the bytes on the wire. Colours set by hand must be equal. Pictures may differ by a few steps of 255, because two renderers round differently; the limit is written down before the comparison is run. Films are compared standing still.

## Tried, and not known

**Tried on 2026-12-25** (Electron 42, RTX 5090, hidden windows, flat pictures, 4 seconds each; time the core page is busy for one frame, half of them / the slowest 1 %):

| | windows of the core page | windows in processes of their own |
|---|---|---|
| 4 × 1920 × 1080 | 1.1 / 16.9 ms | 4.4 / 9.2 ms |
| 1 × 3840 × 2160 | 1.5 / 18.2 ms | 7.7 / 25.8 ms |

All reached 60 images a second. The colour read back in one window was right each time.

**The limit for pictures**, written on 2026-12-25 before the first comparison. The same case goes through the native engine (`--project-once --software`) and through the browser output (Chromium on the software renderer of Windows), 640 × 360 pixels:
- In at least 99.5 % of the pixels no colour differs by more than 3 of 255.
- In the others (edges) no colour differs by more than 64 of 255: one of the four points of a smoothed edge.
- The mean difference over the whole picture is at most 0.5 of 255.
- Lamps have no limit: the bytes are the same, or the test fails.

**Not known**
1. *Found, 2026-12-25:* the slowest 1 % came only from the trial's hidden windows. A window that nobody sees frees its pictures once a second, sixty at a time, and all others wait for that. With windows whose pictures are freed at once: 0.9 ms for the slowest 1 % at 4K (RTX 5090), no slow frame in 8 s. So with hidden windows the output throws its pictures away, and hands them over only to windows that are seen.
2. Real windows on real monitors, and monitors with different rates. Hidden windows prove nothing there.
3. *Measured, 2026-12-25:* see Results.
4. macOS and Linux: nothing was tried. On Linux with Wayland the app starts itself once more with `--ozone-platform=x11` (`throughX11` in os.ts); that needs a try on a real PC, because the runner of CI knows only X11. Without XWayland the app goes on, and its windows may stand on the wrong monitor: the app does not say so yet.
5. A film that jumps or starts again may stand still for a moment. The native engine prepares this; the first version here does not.

## Results (2026-12-25, Windows, RTX 5090)

| What | Result | Test |
|---|---|---|
| **Pictures**: 16 cases of warp, curve, soft edge, mask, objects, calibration | at most 2 of 255 apart, no pixel over 3 (software renderer on both sides) | `packages/ix-browser/test/pictures.mts` |
| **Lamps, colours set by hand** | the same bytes, in all 12 cases | `tests/interactive/output-same.mts` with `IX_CARD=1` |
| **Lamps that read a picture** (images, films, HAP, fades, moved pictures) | 51 of 29 823 bytes differ, by one step of the picture (at most 3 of 255 after the gamma) | the same |
| **The page dies / hangs** | a new one in 0.3 s / after 2.5 to 3.6 s; no black packet, never longer than 0.11 s without one; the picture comes back | the same |
| **4 × 1080p or 1 × 4K**, a film on each, on a curve, with 8 strips that read them; MP4 and HAP | 60 pictures a second, none left out; 99 % follow within 21 ms | the same with `IX_COST=1` |
| **The whole app**: a drawn picture, half see-through, on a screen; both hidden pages killed | right, and it comes back | `tests/interactive/output-app.cjs` |

**The limit for lamps was changed after the measurement.** "The same bytes, or the test fails" holds for colours set by hand. For lamps that read a picture it cannot be reached everywhere: the two reach the card by different ways (Direct3D 11 and 12) and round a half differently now and then. The test now allows one byte in a hundred to be one step of the picture away. How a half is rounded was measured on this one card; another card may differ a little more.

**What that byte in a hundred covers:** still pictures, as PNG and as films. It was not measured for:

- **JPEG.** The two outputs read it differently: up to 3 of 255 on many bytes.
- **A film that moves.** One output can be one image beside the other, and then the lamps differ by what moved.

With outputs the native engine always draws on the graphics card: `--software` counts only for `--project-once`. So lamps can only be compared on the card.

## What differs from the native engine

- **A film without colour tags, less than 720 lines high,** is read as BT.601, and one that says BT.601 is believed. The native engine reads every film as BT.709. A pure red then differs by 22 of 255 on a screen. Films with complete tags are the same.
- **Films that jump or start again** may stand still for a moment.
- **When the app itself is late** the picture stands still; the native engine goes on by itself for a moment.
- **An image from a camera that says how it is turned** is shown upright; the native engine ignores that.
- **The colour profile of a monitor** is applied by Chromium, and not by the native engine.
- **Lamps that read a picture** may get it one image later when the page is slow. A box still gets one packet for each image.
