# The browser output (macOS and Linux)

> **Status:** DESIGN, 2026-12-25. Nothing is built. Part of [platforms.md](platforms.md). What was tried is in the last section.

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
| **Window places** | macOS: points, and `setSimpleFullScreen` (no animation). Linux: started for X11, because Wayland lets no program place a window or choose its monitor. |
| **Card** | A software renderer is refused, in words, as by the native engine. `ARTLUX_IX_SOFTWARE=1` allows it, for tests and CI. |

## When something dies

- **The core page hangs or dies:** the watch in `process.ts` sees it, as today, and starts a new one. The old windows stay, black, until the new ones stand: the desktop is never seen.
- **Lamps meanwhile:** the addon repeats the last light. Its thread is not in the page.
- **The graphics card is lost:** the page says so and ends, and a new one comes. After several deaths the pauses grow, as today.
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

**Not known**
1. The slowest 1 % is longer than one frame (16.7 ms). Why is to be found first.
2. Real windows on real monitors, and monitors with different rates. Hidden windows prove nothing there.
3. Films, warp and lamps together. The trial drew flat colours.
4. macOS and Linux: nothing was tried.
5. A film that jumps or starts again may stand still for a moment. The native engine prepares this; the first version here does not.
