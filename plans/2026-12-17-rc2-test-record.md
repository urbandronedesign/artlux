# v0.39.0-rc.2 — test campaign on the RTX box (2026-12-17)

What was tested, what was found, what was fixed. Build under test: the **published** rc.2 installer
(`ArtLux-0.39.0-rc.2-x64.exe`, unpacked with 7-Zip; byte-identical to the copy installed in Program Files),
against the published **v0.38.0** installer unpacked the same way. Every run: a scratch `--user-data-dir`,
its own pid tree only, `ARTLUX_NVWARP_PRETEND` set. Working copies under `E:\zaki\rc2-test\` (not in git).

"Fixed build" below = rc.2 with `resources/app.asar`'s `out/` rebuilt from this branch (engine and native
addons stay rc.2's). Caveat: it was bundled against the main checkout's `node_modules` (feat/vp), so its chunking
differs slightly from a clean `npm ci` build — the fixes are source-level, the next rc is the real proof.

## Found and fixed

| # | Finding | Fix |
|---|---|---|
| 1 | **One fixture with a colour order outside the enum (`"rgb"`) stops ALL output — engine on AND off.** `COLOR_ORDER[...]` misses, `order[0]` throws every frame in `packUniverses`, and with the engine on the app throws before the document reaches it. The engine's own packer has always read unknown orders as RGB. (Known since 12-04 as "invalid colorOrder crashes the renderer".) | `packUniverses.ts` falls back to RGB, as `pack.rs` does; `verify:invariants` guards both. Proven in the real app: 3 universes alive, engine on and off. |
| 2 | **The release notes claimed "the same Art-Net bytes as v0.38.0", and `test:release-wire` "passed"** — but on this machine it FAILED on 5 of 6 universes. Two intended fixes were being measured, not packing: (a) a 3-channel strip with no RGBW mode set lost its white in v0.38.0 (3a00febf, *not* in the CHANGELOG); (b) LEDs on an auto-fitted surface sampled the pre-fit outline (3c33624b, in the CHANGELOG). | Test: modes set explicitly, the image surface already the picture's shape, and fix (a) checked on its own universe as an INTENDED change (old = new minus min(r,g,b), exactly). Result: 6/6 universes **byte-identical** to v0.38.0, engine on and off. CHANGELOG: new section *RGB strips keep their white* (⚠ changes what some rigs show) and the "same bytes" sentence now names both exceptions. |
| 3 | macOS / Linux (and Windows with the engine switched off) show the Rendering panel's engine-only controls with nothing to say they do nothing there; the 3D window button's tooltip still said "start ArtLux with --native-engine". | The Rendering panel says so in one line when the engine is not running (settings stay — they are saved with the show); tooltip names the real way (Preferences ▸ Engine / Windows only). 3D guide: "always on on Windows" corrected. |
| 4 | `test:native-takeover` cannot test a stable build: its NDI surface keeps the whole wire with the app ("this engine build has no NDI" — CI builds without the SDK), so B–D measured the fallback (6 FAILs). | `--no-ndi`. With it, rc.2: **NATIVE TAKEOVER OK** (engine bytes identical, kill → app back in 163 ms, restart → engine again). |
| 5 | **The engine's 3D window, closed, is only hidden — and freed by chance.** `close_view` hides it and leaves it to `reap()` once its render thread ends, but `about_to_wait` kept polling only for closing OUTPUTS: the first pass usually comes before the thread ends, the loop then `Wait`s, and the hidden window + surface lived on until an unrelated event (still there 8 s after Close; `test:engine-view-place` "closed" FAILS on rc.2 every run). Not visible to the operator. | `outputs.rs`: a closing 3D view polls too. Verified with a stable-style engine build (no DLSS, no NDI) — see below. |

## Passed on rc.2 (unmodified)

- **Wire / parity suite (`--packaged` rc.2):** engine-hold, timeline-wire, timeline-video-wire (HAP), fade-over-lane-wire,
  light-bytes, light-show-parity, shader-wire, shader-parity, text-wire, tracking-wire, transport-clock,
  video-frame-clock, clock-parity, automation-parity, engine-audio-show, engine-preview, engine-bake, native-takeover (--no-ndi).
- **Editor, engine ON (CDP on the packaged app):** Show Host connected; engine runs by default and owns the wire; status
  bar LIVE; delete → Ctrl+Z → Ctrl+Y round trip on the wire; *Unsaved changes* ↔ *Everything is saved*; **autosave**
  8 s after an edit, holding the edited document; two panel windows open with the project; killing the engine: the
  universe keeps changing (the app takes over at once), engine back in 4.3 s and owns the wire again.
- **The engine's 3D window (`--packaged` rc.2):** engine-render, engine-shaded, engine-beams, engine-quad, engine-photo,
  engine-transmission, engine-led-light, engine-projector-light, engine-gobo, engine-haze, engine-shadows (run alone);
  engine-splats 48 checks PASS (its last case cut by my 900 s timeout, not a failure). Expected on a no-DLSS stable and
  not bugs: engine-dlss (2 FAIL: "no DLSS line"), engine-pbr P2 (4 FAIL: the test forces DLAA; traced reflections need
  DLSS). engine-hdri needs `--assets`, not run.
- **Preferences ▸ Engine off** (`nativeEngineOff`): no engine process, the app drives all universes.
- **Calibrator rc.2:** ships no engine, starts none, 0 page errors.

## Not bugs (explained)

- **Projector screen tests (test-native-projectors, test-shader-projector) FAIL while someone works at the box.** Their
  reference capture is the APP's fullscreen projector window, and Windows keeps a window launched from a background
  process behind the foreground app (VS Code here) — the "100% lit" check then counted VS Code's pixels. v0.38.0 does
  exactly the same (window enumerated at 0,0 1920x1080, z-order 18, foreground stays VS Code). The engine's projector
  window does come to the front. Re-run these with nobody at the screen.
- **A still picture after ~30 s** in a probe project: its 30 s timeline, loop off, holds at its end (shader time is the
  show clock). With loop on it never stops.
- **Deleting a fixture moves others** (Strip 3 u2/1 → u0/181): auto-patch re-packs every UNLOCKED fixture on add/delete.
  Same in v0.38.0 — design, not regression. See *For the owner*.

## For the owner

- **Auto-patch on delete.** A rig patched by hand but not *locked* is re-packed whenever a fixture is added or deleted —
  on a real rig the moved strips go dark. The guide (04-patching-and-routing) presents auto-patch as a button only.
  Decide: doc note, a confirmation, or auto-lock hand-patched fixtures.
- **Upscaling still offers DLSS choices in stable**, where they all draw as Off (SMAA) — the app cannot tell an engine
  built without DLSS (no plumbing). The guide's "without DLSS the window always works this way" covers it in words.
- **NDI shows stay on the app path in stable** (no NDI SDK in CI) — already known; the release notes do not say it.
- Log noise, harmless: `No handler registered for 'panel-window:out'` (headless), and in the Calibrator
  `plugin:audio:getSpectrum` / `plugin:audio:available`.
- Not covered here: macOS / Linux / non-RTX Windows (owner's machines), audible sound on a real interface,
  projected-mapping V flip on a real calibrated projector (the screen tests above need an idle desktop).

## 2026-12-18 — video-only state show (scripts/test-video-states.cjs) on ArtLux Dev rc.3

A show of six states / six scenes, videos only (HAP, HAP Q, HAP Alpha, H.264 1080p and 5360x1080, a timeline of video
cuts, full-range HEVC 5.7K and a phone clip, one clip on four surfaces), cycled unattended for 5 min; everything logged
(events.jsonl, wire-1s.csv, metrics, app.log, machine logs, summary.md). Options --fade0 / --prefit / --lock isolate
what a fade does.

| # | Finding | Fix | After |
|---|---|---|---|
| 6 | **Engine: every output frozen 1.5–3.7 s entering a scene with big MP4s**, and the engine restarted by the watchdog on 2 of 3 visits. A cut waited for its film's exact frame for up to MISS_TIMEOUT (5 s); an untimed `onTimelineEnd` edge left the next scene's films opened at frame 0, so the cut decoded 898 frames of a 5360x1080 film from its key frame. | `mp4worker.rs`: a cut waits at most CUT_WAIT (100 ms), then the film turns patient (its surface fills in from its first ready frame, everything else carries on); a patient film still errors after MISS_TIMEOUT. `App.tsx`: an onTimelineEnd edge out of a non-looping timeline is timed (its playable length), so preroll positions the films. | 5 min engine on: **0 stalls, 0 restarts**; scene 4's films pre-rolled at 35.96 s, no frame miss. Left: the full-range scene's surfaces black 1.2–1.5 s (HEVC 5.7K preroll ~6 s), first MP4 entry 0.38 s. |
| 7 | **App path (engine off, v0.38.0 the same): every fade that moves any surface geometry sent EVERY universe black for the whole fade.** `WebGPUMapper.updateMapping` (called every frame while geometry animates) re-made the readback staging and reset `latest` to zeros, so no async readback ever landed. Isolated by --fade0 (no black), --prefit (still black: tiny geometry diffs), --lock (no black). | `updateMapping` reuses same-size buffers; output / staging / `latest` re-made only when the LED count changes. Guarded in verify:invariants. | 5 min engine off: no fade black; longest black 0.44 s on cuts into heavy films (films starting cold — pre-existing, open). |
| 8 | **Every scene entry that changes a surface's film went black** — 330–440 ms engine off, 383 ms and 1.2–1.5 s engine on (the 5.7K scene), on EVERY visit, not just cold. The recall commits the new look at the start of the fade and both paths dropped the outgoing film at once (contentSource reconcileMedia; runtime.rs `pictures.remove` on a file change). `waitForContent` could not help: it judges a scene's timeline pools, not films set on its surfaces. | A film replaced by a film is HELD until its successor draws, capped at 5 s (= MISS_TIMEOUT): contentSource `held` (the outgoing film keeps playing), runtime.rs `held` (the outgoing picture stays, only its generation goes). Guarded; STATE-MACHINE.md says so. | 2026-12-19, 5 min each: engine on ALL OK (one 76 ms blip), engine off ALL OK (only 112–165 ms at boot). |
| 9 | **Docking off ▸ 3D: the view sat in the right half beside an empty left half** (rc.2 the same). WorkspaceShell's `leftViewport` was the 3D id itself with split view off — truthy, so `leftFrac` kept splitRatio for a pane that shows nothing. | `leftViewport` is `undefined` for a 3D context without split view. Guarded. | Context sweep 125/125; the nodock 3D screenshot fills the workbench. |

Regression on the fixed build (rc.3 + findings 6–7): 36/36 — release-wire, takeover (NDI), hold, every wire/clock/parity test,
video-frame-clock (cuts still frame-exact), bake, DLSS/RR/render/beams/PBR/reflect/bounce/quad/view-place/photo/
shadows/transmission/LED-light/projector-light/motion. `npm run verify` and the engine's cargo tests pass.

After findings 8–9 (2026-12-19, rc.4 + these, E:\zaki\rc2-test\dev-fix2): the same 35 tests (the "36" above counted
the suite's DONE line) all pass, `npm run verify` passes (422 invariants) and the engine's cargo tests pass (101).

## 2026-12-20 — the owner's truck scan: video freezes (merged feat/vp + feat/e0-engine, ArtLux Dev)

The owner saw the video freeze on the truck-scan project (one 5760x2880 HEVC film, 76 Mbit/s, 29.97 fps, on a Layer
surface and two 3D screens; a 1M-splat scan and an 8K HDRI). Their machine log held all of it. Replayed by the new
`scripts/test-video-smooth.cjs` (loop region, play across the file's end, the owner's own paused steps) and measured in
the editor by `scripts/test-editor-load.cjs`.

| # | Finding | Fix | After |
|---|---|---|---|
| 10 | **A fresh MP4 decoder, or one just after a seek, never seeked forward** — `mf.rs frame_at` found the key frame it sat on and rejected it as "not ahead", so it decoded from there up to the time asked: 76.4 s of the truck film = 2293 frames, 8.3 s. Every launch mid-film, seek, late-starting cut and scene entry with a long film. | `key_ahead`: the key frame strictly AFTER the next sample. Unit-tested, guarded. | 13 frames, 0.7 s. |
| 11 | **A loop region's wrap waited for its first frame** (~19 ms every 14 s on the 5.7K film) — the worker read ahead in file order only. | `evaluate_clock` sends the wrap (`mp4wrap`); the worker's read-ahead and pruning walk `succ()`. Guarded. | No waits at the wrap. |
| 12 | **Stepping the paused playhead round the film's end restarted the engine** — the patient 5 s limit counted from the first miss while the decoder still delivered, and a film's error failed the whole frame (every output dark until the watchdog). | The limit is 5 s with nothing delivered; a failed film is reopened, its last picture held. Guarded. | Every step reaches the wire; no failure, no restart. |
| 13 | **The engine picked film frames 30 times a second** (Engine rate default 30 = one engine tick per app tick): a 29.97 fps film repeats a frame every ~33 s, 24/25 fps judder, 60 fps halves. | Default **60 with the native engine** (30 without); a set rate wins. Guarded; guide + SHOW-CONTROL updated. | Editor 60 fps at 30 and at 60 with the MP4 (no cost); engine tick p99 5 ms at 60. |

Regression on a packaged build with 10–12: engine-hold, native-takeover, timeline-video-wire, video-frame-clock,
engine-preview, release-wire, video-states 300 s — all pass. (A first attempt ran them on the repo's bare electron.exe:
test-engine-hold and test-native-takeover launch `--packaged` without scripts/lib/test-app.cjs, so with a bare Electron
they never load the app — run them on a packaged build.)

**Open — HAP Q at 5.7K** (the same film as HAP Q, 22.5 GB, 2.3 Gbit/s): the engine reads + un-Snappies each 9.6 MB frame
ON THE RENDER THREAD (hap.read p99 ~10 ms, a tick p99 16–20 ms): 24/30 changes a second at rate 30, 28 at 60. And the
editor drops to ~45 fps with it although it shows only the engine's 1024-px preview. Next: a HAP read-ahead worker, and
a profile of the editor.

**HAP Q, the same day — fixed.** It was not the engine's reading: the APP decoded the film a second time. (1) The editor's
timeline layer took the engine's preview only within one frame; it arrives 2–5 frames late, so the editor decoded the
full 5.7K frame itself 30–65 % of the time — main 106 %, renderer 111 %, the editor at 43 fps, and the engine (which ticks
on the app's ticks) lost ticks with it. Now within a quarter second, and kept through a brief jump (a loop wrap).
(2) A HEADLESS app got no preview at all and decoded every frame — its loop stalled ~1 s and the wire froze (the app's
frame vs the engine's clock: 950 ms). Headless now gets previews too. (3) The engine kept ONE HAP frame ready and read in
file order: now three, following the loop region's wrap (`hapwrap`). After, HAP Q at rate 60 in the editor: 60 fps flat,
main 10 %, renderer 19 %; engine hap.read p99 0.01 ms (was 10), ≤ 1 ms at the wrap; test:video-smooth all OK.

Regression on a packaged build (E:\zaki\rc2-test\dev-hapfix): hold, takeover, timeline video wire, preview, release-wire,
video-states 300 s, video-smooth MP4 + HAP — all pass. test:video-frame-clock now runs with previews off (it compares the
engine's frame with the app's DECODERS; a headless preview trails by design: 58 % the same with it, 99.9 % without).
One MP4 editor-load run showed a single 183 ms editor frame (and a 224 ms wire gap); two repeats were clean (0 hitches) —
not reproduced.

