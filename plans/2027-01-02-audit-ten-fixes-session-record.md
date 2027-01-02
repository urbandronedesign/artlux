# 2027-01-02: the code audit and its ten fixes

Branch `dev`, from `a2459c36` to `e60203c9`: 13 commits, all pushed, all GitHub checks green. Nothing was released or installed.
Then two more faults that the owner met on the first run, at the [end](#after-it-two-faults-met-by-the-owner): three more commits,
`ca389b5b`, `9f5dec57` and `6d2e8905`, pushed the same day.
Before this: [the LiDAR room](2026-12-31-interactive-lidar-room-session-record.md).

## In one minute

Seven agents read the code of Show and Interactive. The code is healthy: little dead code, good frame loops. Ten things were worth
doing, and all ten are done. Shows that run alone recover better, Collect Assets no longer freezes the app, and the app is smaller.

| # | What | Now | Commit |
|---|---|---|---|
| 1 | The graphics card is lost | The engine ends itself and the app starts a new one. Before, a show with projectors only stood still for good | `a4d9dd2e` |
| 2 | One projector output crashes | Its window is opened again. After three crashes in a row the app shows that output itself | `812c33c2` |
| 3 | A damaged HAP or MP4 film | The film is refused. Before, it could stop every output | `74a55b2d`, `e60203c9` |
| 4 | Fonts, HDRIs and `.blend` files were forgotten | One list for Save, Collect Assets, Relink, the use count and import | `d64012e0` |
| 5 | Collect Assets froze the app | It copies in the background and keeps what you edit meanwhile | `d3af727e` |
| 6 | Libraries packaged twice | `app.asar` 304 to 91 MB (against the build of 21 December; item 8 is part of it) | `1ac736ef` |
| 7 | LED colours computed twice | The app stops while the engine sends them, and starts again if the engine is given up | `1cf268b1` |
| 8 | App code not minified | Interface code 11.9 to 7.9 MB. Names are kept, so crash logs can be read | `e28b8f19` |
| 9 | A timeline lane on a lamp's channel sent the whole show 60 times a second | Only the values are sent. Engine 21 to 8 % of a core, with 6 lights and 200 strips | `b81e8d35` |
| 10 | A still picture on a projector was uploaded 60 times a second | Once, when it changes | `99c7a5e5` |

Two more, found on the way: quitting could light the lamps again after the blackout (`25363ca7`), and the type check read the
packaged apps in `release/` (`9816a06e`).

**To do with your projects:** Collect Assets used to leave HDRIs behind without a word. Run it again on a project with an HDRI
before it moves to another PC.

## Not tested yet

- Fullscreen projectors after these changes. Only small windows were used. The test covers the main screen for about 45 seconds.
- A lane on a lamp's channel: in a bake, during a scene fade, in the 3D view, and with a real lamp.
- Relink, clicked by hand in the app.
- A 3D model with Draco compression in the smaller package.
- A real installer. Only the unpacked apps of Show and Calibrator were started.

During a scene fade the whole show is still sent each frame, as before.

## Waiting for the owner

1. Push `wip/phone-p5-words`? One commit (`362c0322`), **only on this PC**. It belongs to step P4 of the phone plan.
2. Collect Assets and recorded camera films: copy them, or only warn? Proposed: only warn, they can be very large.
3. When may the fullscreen projector test run?
4. May the old workspace without docking go? It makes the code simpler, and takes away a way back at a venue.

## Found by the audit, not started

These need a yes first.

- **GitHub checks:** no regular type check for Show; the Rust cache is out of date (2.5 to 3.5 minutes for each Windows job, an
  estimate); each push of code builds both apps; each tag starts the engine build.
- **Large files:** `App.tsx` (about 6,000 lines) and `view3d.rs` (about 7,500). Begin with the pure helpers and the shader text. Many
  checks of `verify:invariants` look for code in `App.tsx` and must move with it.
- **Test scripts:** the same `sleep` in 108 files, no shared helper for Art-Net. 28 tests have no npm command.
- **Looks unused:** `VenueModel.tsx`, `colorUtils.ts`, `metadata.json`. Look again before deleting.
- **Interactive:** follow [the review of 31 December](artlux-interactive/code-review-2026-12-31.md). This audit found only small things.
- **Not looked at:** the real start time, the Launcher in depth, large parts of splats, keying and tracking.

## For the next session: how it works

| Part | Where | Keep in mind |
|---|---|---|
| Files a project names | `shared/assetPaths.ts` | The only list. A new kind of file goes there, nowhere else |
| When the app computes LEDs | `src/renderer/engine/ledGate.ts` | It stops only if the engine owns the wire **for the current document** and no monitor or 3D view reads the result |
| Lane on a channel | `frameEngine.ts`, `nativeLink.ts`, `lightpack.rs` | The values travel in the tick as `ldmx`, not in the document |
| Still pictures | `src/renderer/projector/stillGeneration.ts` | A change that must be seen at once asks for its own repaint, as the warp handle does |
| Libraries in the package | `scripts/package-app.cjs` | Only `electron-updater` and `prom-client` are loaded at run time. Packaging refuses a missing or an unused one |
| Quitting | `src/main/engineHost.ts` | No hold of the last frame while the app is stopping |

New or longer tests: `test:engine-recover`, `test:asset-paths`, `test:led-gate`, `test:still-generation`,
`test:engine-channel-lane`, and phases G (engine given up) and Q (quit) in `test:engine-hold`. New guards are in `verify:invariants`.

## Lessons

- **A count in a file is not to be trusted, also by `collect()`.** The first repair of item 3 missed one table. A damaged MP4 asked
  for 68 GB and the GitHub machine stopped; this PC has enough memory to hide it. The tests now measure what a reader reserves.
- **Wait for the GitHub checks after a push.** All checks here were green, and the fault was real.
- `release/show` and `release/calibrator` hold test builds. The one of Show has the DLSS engine. **Do not ship them.**
- The packages in `release/` were built before `e60203c9` and before the two fixes below. Build again before a test of a package.

## Checks

| Check | Result |
|---|---|
| `npm run verify` and `npm run ix` (4053 tests), before the first push | pass |
| Engine killed, frozen, given up, and the app quit, on the packaged Show | pass for the lights. **The app itself crashed at the end of each quit**, seen only later (below) |
| Engine tests after `e60203c9` | 207 pass |
| 668 real films, old reader against new | same answer |
| GitHub: Engine, Interactive and Build, on `e60203c9` | pass |
| GitHub: Syphon, on `b81e8d35` (did not run for `e60203c9`) | pass |

## After it: two faults met by the owner

Both are older than this session.

| Fault | Commit |
|---|---|
| Closing the app crashed | `ca389b5b` |
| The image was lost when warping was wanted | `9f5dec57` |

**Closing the app crashed.** The sound module has a thread of its own since 2026-11-22 (`a3aea9ac`), and nothing ended it. Windows
logged a crash at each quit, after everything was saved and the lights were off. The thread is detached now. `main` does not have
this thread; the release candidates since then have it.

**The image was lost when warping was wanted.** With the native engine on, *Align* showed no handles: the window of the engine lies
over the window of the app, where the handles are. The same for the alignment patterns, *Identify* and *Mute*. The button beside it,
*Calibrate*, did give the output to the app, but the app cannot draw a Virtual camera, so it was black, and it stayed black while the
session was open. Now the app takes an output while one of these tools is up, and shows the picture of the engine in it.

- Tried on a copy of the truck project: handles, a pulled corner, and the same warp from the engine afterwards.
- `npm run test:engine-output-tools` holds both faults. *Mute* follows the same rule but is not in the test.
- An open calibration session keeps its output in the app, with the softer picture, until the session is closed.
- **Lesson:** a test of quitting has to look at the exit code. Mine looked at the lights only, and Windows had logged the crash seven times.

### To warp an output

1. Open **Proj** and press the gear on the row of the output.
2. Tick **Bézier warp** for a curved wall. For a flat one, leave it off and pull the four corners.
3. Press **Align**, pull the points on the output, then press **Esc**.

**Calibrate projector**, the round button in the same row, is another thing: it measures with a camera. ArtLux Show does not have it; the
app of `npm run dev` does. If it was pressed by mistake, close the calibration. Until then the picture stays softer.

### For the next session: how it works

| Part | Where | Keep in mind |
|---|---|---|
| Who shows the output | `setProjectorTools` in `nativeLink.ts`, filled by `App.tsx` | A new tool that is drawn in the app's projector window has to be added there, or the engine covers it |
| The picture of a Virtual camera, a feed or a Key in the app | the frame pump in `App.tsx`, `isStreamed` in `ProjectorApp.tsx` | It is the preview of the engine, at most 960 pixels wide. Without an engine it is the card with the name |
| An open calibration | the same pump (`showsVenue`) | The picture is held back only while the window really draws the 3D venue |
| The thread of the sound module | `control::start` in `native/audio-engine/src/core.h` | Detached. Keep no thread object that is destroyed at exit |

After a change in `core.h`: close the app, then `npm run build:audio`. The sound tests in `native/audio-engine/` need `node gen-wav.js` first,
and `test-offline.js` needs the folder of the repository as its argument.

### Checks of the two fixes

| Check | Result |
|---|---|
| `npm run verify`, with two new guards | pass |
| `npm run test:engine-output-tools` | pass; with the old sound module it fails with the error code of the owner's crash |
| The seven sound tests, sound through the engine, the Camera View | pass |
| GitHub, on `6d2e8905` | started at the push; look with `gh run list --branch dev` |

Not tested: a real projector or fullscreen, *Mute*, a slice of a Virtual camera, and the packaged apps with these two fixes.
