# ArtLux — Development & Release Guide

How to set up, run, build, test, and release ArtLux. See [ARCHITECTURE.md](ARCHITECTURE.md) for how
the system fits together and [PROGRESS.md](PROGRESS.md) for the running build log.

## Day-to-day workflow (the loop)
1. **Edit** renderer/main/shared code. The renderer hot-reloads in `npm run dev`; **main-process or
   preload changes need a full app restart** (stop dev + kill stray `electron`, relaunch).
2. **Typecheck**: `npx tsc --noEmit -p tsconfig.json` (the whole tree; there is no `include`).
3. **Build** when adding a new HTML entry / dependency / native change: `npm run build`.
4. **Run** to verify in the real app: `env -u ELECTRON_RUN_AS_NODE npm run dev` (see gotchas).
5. **Commit on `main`** (this repo commits directly to main), small and scoped; **push only when asked**.
6. **Release** = bump version + CHANGELOG, commit, **tag `vX.Y.Z`**, push the tag → CI builds + publishes
   (see Release process).

> **Testing broadcast (or the calibration profile) out of `npm run dev` runs the BUILT renderer.**
> Both are *relaunches*, and a relaunch cannot use the dev server: `app.relaunch` hands the successor
> this process's environment (including `ELECTRON_RENDERER_URL`), but the `app.exit(0)` that follows is
> what makes electron-vite shut that server down. So the relaunch carries `--built-renderer` and loads
> `out/renderer/` from disk — **run `npm run build` first, or you will be testing your last build's
> renderer, not your edits.** Main refuses the relaunch with a dialog if there is no build at all. Left
> unhandled this was silent: the app relaunched into an invisible broadcast process that never painted a
> frame, so no projector output opened, the menu item looked inert, and the dead process went on holding
> the metrics port and the audio device — which then broke the *next* `npm run dev`. If broadcast shows
> nothing, check stderr for `[main] RENDERER FAILED TO LOAD`. See OUTPUTS.md → Broadcast launch.

The **3D scene** lives in the main mapping window (`index.html`/`App.tsx`) as a split-view pane —
the `Simulator3D` canvas plus the `ScenePanel3D` outliner (OBJECTS / FIXTURES / transform / LIGHTING),
toggled from the Stage toolbar. It reads live LED data, the timeline engine, and tracking in-process,
so there is no separate window or bridge. Separate **projector output** windows
(`projector.html`/`projector/ProjectorApp.tsx`) still bridge over `MessageChannelMain`
(`projector/bridge.ts`) for per-display fullscreen output.

## Prerequisites
- **Node.js** (≥ 20) and npm.
- **Rust** toolchain (`rustup`, stable) for the native addons — MSVC on Windows.
  - The Spout addon (`native/spout-receiver`) builds the vendored Spout2 C++ SDK on Windows (needs
    the MSVC C++ build tools); it compiles to no-op stubs on macOS/Linux.
- **CMake ≥ 3.23 + a C++17 toolchain** — only for the JUCE **audio engine** (`native/audio-engine`,
  the one non-Rust native module). Optional for day-to-day work: without it everything builds and
  runs, you just get no sound (see below). MSVC on Windows, Xcode CLT on macOS, and on Linux the
  JUCE dev packages: `libasound2-dev libx11-dev libxext-dev libxrandr-dev libxinerama-dev
  libxcursor-dev libfreetype-dev libfontconfig1-dev`.

## Install & run
```bash
npm install
npm run build:native   # 3 Rust crates (output-engine + spout-receiver + hap) → native/*/*.node
                       # (gitignored), then the audio engine (optional, warns)
npm run build:audio    # just the JUCE audio engine — REQUIRED for sound. Builds the addon AND
                       # native/audio-engine/artlux_audio.dll (the same engine for the native engine, E3)
npm run dev            # launch the Electron app (electron-vite dev)
```

> **`build:audio` says "There is no Visual C++ compiler installed" although Visual Studio is there?** cmake-js's
> own Visual Studio detection can fail in a shell where the configured build still works. With the build folder
> already configured, build it directly with the CMake Visual Studio ships —
> `cmake --build native/audio-engine/build --config Release` — then copy `build/Release/audio_engine.node` and
> `artlux_audio.dll` up one level, as the script does (measured 2026-11-24, VS 2022's bundled CMake).

> **"CMake is not installed", or "generator Visual Studio 18 2026 does not match the generator used previously"?**
> Both are handled by `build:audio` itself since 2026-12-05: with no `cmake` on PATH it uses the CMake Visual Studio
> ships (found by vswhere), and an existing `native/audio-engine/build` keeps the Visual Studio it was configured with
> (read from its CMakeCache) instead of switching to a newer one installed since. Delete `build/` only to move a tree
> to another Visual Studio on purpose — it costs the JUCE and libspatialaudio downloads.

The other three native crates have their own opt-in scripts (not run by `build:native`): **`build:ndi`**
(the NDI addon; a prebuilt `native/ndi/ndi.node` is committed, so you rarely rebuild it), **`build:calib`**
(OpenCV projector calibration — needs OpenCV + LLVM in a vcvars64 env, see `scripts/build-calib.ps1`),
and **`build:nvwarp`** (NVIDIA NVAPI warp/blend — Windows + the NVAPI SDK). All degrade gracefully when
absent (see [INSTALL.md](INSTALL.md) for the packaged-resources list).

**The native render engine** (`engine/`, [plans/native-engine.md](../plans/native-engine.md)) is a separate
binary, not an addon: **`npm run build:engine`** (cargo, `engine/target/release/artlux-engine.exe`). It is
**required to PACKAGE on Windows** — it is declared in `build.win.extraResources`, so `verify:resources` fails
a Windows package without it, and CI builds it. **On Windows it runs by default** (E6e); elsewhere only behind
**`--native-engine`** (or `ARTLUX_NATIVE_ENGINE=1`). `--no-native-engine` / `ARTLUX_NATIVE_ENGINE=0` turn it off
anywhere — there is no Preferences switch any more (E6i step 3; a saved `Prefs.nativeEngineOff` is ignored and
logged) — `engineHost.decide()` holds the order, and the machine log says which switch decided
(`[engine] enabled … why` / `[engine] off … why`). Read once per run: a change takes effect at the next start. A
parity test's APP-side run must pass `--no-native-engine` (guarded). When on, main spawns it, pings it every
second, restarts it after a crash or a hang,
leaves it stopped if it refuses (no hardware adapter), and logs all of it under the `engine` category. Its
packaged-app proof is `engine/scripts/probe-engine-host.ps1`.

**With the flag the engine DRIVES THE LED WIRE** (E1f-1/2) — for a show it can draw entirely: stills, HAP
and effects on pixel fixtures, plus LIGHT fixtures (their channel bytes are evaluated by the app's precedence
stack and sent each frame; the engine only places them). The renderer sends it the effective document and a tick per frame
(`renderer/engine/nativeLink.ts`); main mutes the app's own frames only while the engine reports frames
sent. Spout, MP4 and NDI are the engine's too (NDI only in an engine **built with the NDI SDK** — see the
next section). Anything it cannot draw yet (a camera the app opened as MJPEG, slices, layers, bakes) keeps
the wire with the app, and the log says why (`[engine] the app keeps the wire: …`, machine log `app-has-wire`).
A dead or stalled engine hands the wire back within a frame or two.
**It also takes the PROJECTOR OUTPUTS** (E1f-3) when every enabled one is a plain warp (corner pin or
Bézier, soft edge, gamma, gain, lift) on a source it draws: its own topmost windows on the same displays,
while the app's projector windows stay open underneath, *covered* (not drawing). A projection mask or a blend
map does not stop it — the app's own window applies neither (E6f). A **windowed** output ("Windowed (this
screen)") is the engine's too: it opens an ordinary window where the app's is, the app's is *hidden* while the
engine shows it, the operator moves, resizes and closes the engine's window as they would the app's (main
follows: the hidden window moves with it, a close turns the output off), and the app's badge is the same
bitmap in both (`components/brand/badge.ts`). Dragging the corner pins ON the output window is the app
window's — with the engine showing it, align from the editor. An **NDI send** of an output is the engine's as
well: it captures its own window as the app does (same cap, same scaling) and sends under the same name, while the
app's sender of that name stands down (`[ndi] the engine sends 1 projector output(s)`) and comes back if the
engine stops — an engine built without NDI (`cargo build` rather than `npm run build:engine`) refuses instead.
An output with **NVIDIA hardware warp** is the engine's too: NVAPI warps the display at scanout, whichever window is
on it, so the engine draws the output flat exactly when the app's window would (App's `hwOwnsGeometry`, handed to
`nativeLink.setProjectors`). A **calibrated output in render mode** (render-from-projector) is the engine's as well:
`venueLink.ts` describes the venue the projector window would draw — GLBs loaded with three's own loader and placed
with the editor's functions, every mesh's model-view computed as three computes it — and `calib3d.rs` draws it as
three.js does (its vertex maths, the streamed-bitmap UVs, a no-mip sRGB texture, three's OETF, 4× MSAA, the
brightness × opacity dim after the resolve), and the post pass the window mounts for a **lens distortion** or a
**soft edge / colour match / rig blend** (EffectComposer: the scene linear into an 8× MSAA half-float buffer, then
distortion → blend → sRGB in one pass, from `renderLook.ts`'s values), and a **residual warp** on top (the venue
becomes the warp stage's source, geometry only — and then its NDI send). It also draws projected **occlusion** (the
projector's depth map, as `projectorDepth.ts` renders it) and a venue mesh in its **own material** (a plain
`MeshStandardMaterial` — colour, metalness, emissive, and (E6i step 4) its **base-colour, emissive, metalness, AO and
tangent-space normal maps** (on a mesh without tangents three's screen-space `getTangentFrame`, with its own TANGENT
attribute USE_TANGENT's frame), its **vertex colours** (COLOR_0, × alpha with four components), mipmapped on the GPU as WebGL's generateMipmap does; a PNG map is read from the GLB, any other (a JPEG…) is
the APP's decode shipped as a raster `vmap:<uuid>`, because JPEG decoders differ — and its **transparency**: an alpha
test (glTF MASK) and blending (BLEND: NormalBlending, drawn after the opaque far to near by three's sort depth, a
double-sided one in two passes) — lit by the window's ambient + hemisphere lights; an object-space normal map, a
transformed / non-UV-0 map, vertex colours asked for on a mesh with none, several materials on one mesh (GLTFLoader
never makes one) or another material type is refused;
`test:native-projectors --calibrated --calib-tex [--tex-full | --tex-npot | --tex-jpeg]` proves it), and a **timeline layer** shown on the venue (a
hidden LAYER surface per bound layer, composited as any timeline surface). It does not draw an NDI send of an
unwarped calibrated output (the app sends nothing there), nor an output with a calibration session open on it.
**While the operator works on an output, the app shows it**: Align, an alignment pattern, Identify and Mute are drawn in
the app's window only, so `nativeLink.setProjectorTools` refuses that output for as long as one is up. A surface only the
engine draws (a Virtual camera, a camera feed, a Key) is then the engine's own preview picture (`previewDrawable`, at most
960 pixels wide), pushed like a stream. `test:engine-output-tools` proves it, and that the app quits with code 0.
**Projector outputs are owned PER OUTPUT** (E6i step 2): such an output stays in the app's window ALONE and the engine
shows the rest — `projOwns` names the outputs it opened (`owned`) and the ones the app keeps (`kept`); main covers only
those app windows (`setProjectorsCovered(ids)`), holds only their pictures across a death, and plugins/ndi stands down
only their senders (the SDK's `onProjectorsOwned(cb(owned, outputs))`). The log says which and why:
`[engine] owns projector output(s) 'sP' (document N) — the app keeps the others: output 'Other': …`, or, when it keeps
every one, `[engine] the app keeps the projector outputs: …`. `test:native-projectors --partial` proves it.
**The switch-over (E6i step 3, Windows).** While the engine is in charge (`engineHost.appEmergency()` null) the app's
frames **never reach the wire** (`outputManager.setAppSilenced`): at boot nothing goes out until the engine's first
frame, and across a restart the engine's HELD frame stays there (`hold`), not the app's live one. The app's projector
windows of the engine's outputs never draw — covered, and the calibration panel's render loop paused
(`ProjectorPanelContext.paused`); an engine death keeps them covered with its last picture (`HeldPicture`,
`heldIds`) until the restarted engine answers. The app drives the output only as an **EMERGENCY**, logged
(`[engine] EMERGENCY — the app drives the wire: …`): the engine refused to start, was given up, is missing, answered
that it cannot draw this document, or the app is quitting (its blackout). `test:engine-hold` proves the wire (no
`ARTLUX_NO_APP_WIRE` any more; phase M runs with `ARTLUX_ENGINE_TEST_MISSING=1`), `test:native-projectors --hold` the
windows.
**A surface the engine cannot draw does not hand the show back** (E6i step 1): `nativeLink.shipFallbacks` turns it
into a `raster` source and ships the picture the app draws for it (`surfaceMedia.getDrawable` — on a generation
change, or ≤ 30/s with none, one in flight); the rest of the show stays the engine's. Live frames only — a bake keeps
the refusal (`sourceKind`). `node scripts/test-tracking-wire.cjs --packaged <exe> --bg-still | --overlay` proves it.
On Windows every raster (fallbacks, text, badges) reaches the engine through **shared memory** — main copies it into a
named section through the output addon (`native/output-engine/src/shm.rs`, `shmWrite`) and the engine copies it out;
no file per picture. Files remain where the addon cannot (not Windows, an older `.node`); `ARTLUX_RASTER_FILES=1`
forces them, to measure the two. **Rebuild the output addon** (`npm run build:native`) for it.
**A lane on a light's channel does not re-send the document:** the document carries the fixtures without those values
and each tick carries them (`ldmx`), which the engine lays over them (`test:engine-channel-lane`). A new value that changes
every frame belongs in the tick the same way.
**While the engine owns the wire the app does not sample its own LEDs** (D2, `src/renderer/engine/ledGate.ts`), unless a
monitor or a 3D view reads the result. Any doubt answers "keep working", and it starts again when the engine is lost. The
machine log says `app-led-pipeline-idle` / `app-led-pipeline-running`; `window.__artluxLedPipeline()` counts the frames.
**An engine death does not darken the wire** (E6h): the engine keeps its last frame on the wire in a file main
names (`ARTLUX_ENGINE_HOLD`, engine `hold.rs` — two slots, header last, checksummed, written only on change); when an
engine that owned the wire dies or hangs, main reads it and puts it on the wire through its own sender
(`outputManager.hold`, its keep-alive repeats it) until a restarted engine owns the wire again (`releaseHold` — an
empty frame, one sender never two) or the app's own next frame replaces it. A **stalled render thread** is treated
as a hang: ticks relayed for 3 s with no `sent` back (after this engine has drawn once, never during a bake, never on
a late ping tick) → hold, kill, restart (`ARTLUX_ENGINE_TEST_STALL_FILE` is the engine's hook to cause one). An engine whose
**GPU device is gone** ends itself (exit 70) after its fault report, so it is restarted in the same way, also when it does not own
the wire. An output whose **presenter thread died** is opened again; after three deaths, each within a minute of the one
before, the engine refuses it and the app shows it. `npm run test:engine-recover` proves both (the engine alone). **Projector
outputs** too: each presenter keeps its output's last picture (`<hold file>.proj-<id>`, every 500 ms, `ProjHold`);
on a death main hands it to the app's window (`projector:held`) BEFORE uncovering it, and drops it when the engine
owns the outputs again. `test:native-projectors --hold` proves it through the real ProjectorApp (since E6i step 3 the
app's window of an engine output never draws; `ARTLUX_ENGINE_TEST_RESTART_MS` slows the restart so the screen can be
photographed in between). `node scripts/test-engine-hold.cjs [--packaged <ArtLux.exe>]` proves the wire, and its phase
M the emergency (`ARTLUX_ENGINE_TEST_MISSING=1`: no engine — the app drives the wire).
**Measuring the engine's outputs:** `ARTLUX_ENGINE_STATS=1` makes each presenter log `stats output '<id>': N presents/s,
M new pictures/s` every 5 s (the engine's side of ProjectorApp's `__artluxProjStats`), and a watchdog log
`STUCK output '<id>' … in step <k>` for a presenter whose loop has not come round for 2 s. The same switch times each
thread's STAGES (`engine/artlux-engine/src/prof.rs`): every 5 s, `stats render: tick … · sources … · leds … · leds.wait …
· pack … · send …`, `stats output '<id>': draw … · present …` and `stats view3d: frame …`, each as calls, p50, p99 and
max in ms (`…wait` stages are time spent waiting for the GPU). Three more answer "WHOSE hitch was it" (2026-12-21): `stats stdin: tick.in …` is the
interval the HOST's ticks arrive at (a gap there is the app not sending — the editor's frame loop — not the engine),
`tick.coalesced` in the render line counts ticks replaced before they were drawn (the engine too slow), and `stats long
tick <ms>: <stage> <ms> · …` prints any single tick over 40 ms WHOLE, with that tick's own stages (a window's maxima can
come from different ticks). `sources` is split by kind (`src.mp4`, `src.vp`, `comp`, …). **Coasting** (`engine/artlux-engine/src/coast.rs`,
2026-12-21): when the app's ticks stop for two intervals (≥ 34 ms) the render thread draws the last real tick itself,
its times advanced at their own rates, for up to 5 s and never during a bake — every episode is one log line,
`the app's ticks paused N ms — M frame(s) drawn on the engine's own clock`, and `tick.coast` counts them. For ArtLux Interactive (`filmReady` in the document) the films stand meanwhile, so the wall is never ahead of the page. An editor
pause (a first 3D view, a shader compile) therefore no longer reaches the wire; test it by watching that line. On an adapter with timestamp queries (the RTX
box; not WARP) the 3D view's line also carries the GPU's OWN time per pass — `gpu.shadow`, `gpu.gbuffer`,
`gpu.light`, `gpu.forward` (or `gpu.scene` on the forward path), `gpu.ao`, `gpu.post`, `gpu.smaa`, `gpu.frame`
(`engine/artlux-engine/src/gputime.rs`); without the switch nothing is requested from the device. `node scripts/engine-stats.cjs <log>`
folds a run's reports into one table — the before / after of plans/engine-optimisation-and-deferred-3d.md.
Two A/B switches from its O3: `ARTLUX_ENGINE_LED_SYNC=1` collects the LED read-back in the tick that drew it (by
default it is collected one tick later — the owner's accepted latency), and `ARTLUX_ENGINE_FRAME_LATENCY=1|2|3` sets
how many frames a projector swapchain may queue (default 1 — the owner's decision D5; 2 is wgpu's default, the
fallback if a machine ever misses vblanks under load).
The engine's 3D window draws **Rendered deferred** (plans/engine-optimisation-and-deferred-3d.md D1: a G-buffer, one
lighting pass, SMAA after the tone map, lines as anti-aliased strips); `ARTLUX_VIEW3D_DEFERRED=0` puts it back on the
forward 4× MSAA path — the fallback if a machine draws Rendered wrong. Shaded is always forward. Since D2a-3
(plans/engine-d2-many-lights.md) deferred Rendered lights with **every** lit head (up to `beams::MAX_LIGHTS` =
1 024; the brightest 8 shadowed), culled per cluster of the view; the forward fallback keeps the editor's 8.
`node scripts/test-engine-many-lights.cjs --packaged <exe> [--forward]` proves both (24 pools lit / exactly 8).
Since D2b-2 Rendered reflects each head through three r184's MeshStandard BRDF (diffuse × (1 − metalness) + GGX
multiscatter, the glTF's metalness / roughness; three's DFG table copied verbatim and guarded against
`node_modules/three`); Shaded keeps its Lambert. `node scripts/test-engine-specular.cjs --packaged <exe>
[--forward | --shaded]` — a polished metal plane shows the head's highlight at the mirror point and is darker than a
matte one away from it; in Shaded both read the same. Since D2b-3 Rendered's room light is the editor's too:
Lighting.tsx's Rendered fill (ambient 0.04, hemisphere 0.06) and RenderedMode's RoomEnvironment at 0.08, sampled from
`engine/artlux-engine/assets/room-env.png` — the cube-UV atlas three's own WebGPU PMREMGenerator makes, stored as
half-float bits in a 16-bit PNG. **Regenerate it when three is upgraded:** `npx electron scripts/gen-room-env.cjs`
(ELECTRON_RUN_AS_NODE unset; a scratch profile, nothing of the app's). `verify:invariants` holds the intensities to
the editor's files and the atlas to the size the shader reads.
Shadows (D3a, plans/engine-d3-shadows.md): one 4096² atlas, up to 64 shadowed heads by importance — luminous output
among the heads whose cone can be in view — in tiles of 1024 (8), 512 (24), 256 (32), with hysteresis
(`shadowslots.rs`). A tile is redrawn only when its head's shadow camera or the casters change; the top 8 every
frame they change, the others round-robin, at most 8 a frame (a waiting tile is read with the camera it was drawn
with, so its shadow trails, never breaks). Stats: `v.shadow.map` counts maps drawn, `v.shadow.wait` the round-robin's
backlog. `node scripts/test-engine-many-shadows.cjs --packaged <exe>` — 24 heads each over a box, all 24 shadowed.
glTF faces and cut-outs (D3b-1): `doubleSided` false culls back faces in the view and draws the shadow from the back
faces (three's `_shadowSide`), turned over for a mirrored placement; `alphaMode` MASK cuts out below `alphaCutoff`
in the view and the shadow; BLEND casts no shadow. Glass (D3b-2): BLEND meshes stay out of the opaque pass (the
G-buffer) and are drawn after it — far to near by placement, double-sided panes back faces then front, alpha-blended
with no depth write, lit through the frame's cluster lists (`cluster_index`, shared with the lighting pass) or, on the
forward fallback, its 8. `node scripts/test-engine-faces.cjs --packaged <exe> [--forward]`. Bloom (D4a-1, `post.rs`):
three's BloomNode line for line — a luminosity high-pass at half resolution, five levels each blurred by a separable
Gaussian of 6/10/14/18/22 taps at its own size, composited with the radius-lerped factors × strength into a half-size
glow the final pass adds before AgX; the same test measures the glow left of its panel. Beam volumes (D4b,
`beams.rs` + `Beams.tsx`, the same rule on both sides): no head cap — the brightest first, each costing the screen area
its shell's 12 fan triangles rasterise (`coverage`, clipped in clip space), until `BEAM_SCREENS` (64) screens are
spent; a strict brightest-first run (no dimmer cone slips into the space left, or beams pop as the camera moves); off
screen costs nothing and is not drawn. The engine logs `N volume(s) covering S screen(s)` (at most once a second — the
count follows the camera) and `, M cut by the fill budget` when it bites; `ARTLUX_VIEW3D_BEAM_SCREENS=x` sets the budget
when measuring (0 = none). Ambient occlusion (D4c, `ao.rs`): the deferred frame reads each pixel's normal from GB1
(world → view by the camera's rotation); the forward fallback, with no G-buffer, rebuilds it from depth.
`node scripts/test-engine-shadows.cjs --packaged <exe> --ao` also reads a whole frame from a low eye for false
self-occlusion. Four views (D4d, `view3d.rs` `pane_cams` / `quad_overlay`): the editor's layout rides the view message
(`layout`); the engine draws QUAD_PANES in one MSAA pass — one clear, a viewport + scissor + camera slot per pane, the
beams / grid / gizmo as ranges of shared buffers — Shaded; a flat pane is an orthographic camera STANDOFF m back,
its px term world-per-pixel / STANDOFF so the perspective sizing code holds. `node scripts/test-engine-quad.cjs
--packaged <exe>` (it also drives each pane's mouse, the gizmo in Front, and Ctrl+Alt+Q — D4d-2: `outputs.rs` routes a
press to the pane under it via `view3d::input_panes` / `PaneCam::ray`, `flat_zoom`, `flat_pan`; `view3dLayout` is relayed
by main to the editor). Shaded (2026-11-29): `lit_from` is Lighting.tsx — ambient + hemisphere (`Lights.m.y / .z`, from the
editor's Environment toggle) × diffuse / π, the heads through the same MeshStandard BRDF as Rendered; the background
#0d0d0d; the heads MoverBodies' base / yoke / barrel (`house_insts`, the body sent by engineView, turned by pan / tilt
every frame). The housing pipelines share `mesh_pl` — a layout with empty groups gave them another DX12 root slot for
the lights and they read the previous model's uniform. `node scripts/test-engine-shaded.cjs --packaged <exe>`. Gobos (D5b): `npm run gen:gobos` rasterises the library's
gobos into `engine/artlux-engine/assets/gobos.bin` (committed; re-run when the library's gobos change — `verify:invariants`
compares the counts); `gobos.rs` uploads them as a mipped texture array, `beams::spots` packs each head's gobo layer /
axes / angle / iris / frost / prism (SPOT_FLOATS 24), `gobo_light` applies them. `node scripts/test-engine-gobo.cjs
--packaged <exe>`. Haze (D5c, Rendered): a VOL_X × VOL_Y × VOL_Z froxel grid (exponential slices 0.3…60 m) lit by
`spot_air` (the cluster's spots × shadow atlas × gobo), integrated per column, composited by depth (`fs_vol_apply`);
the additive cones are not drawn under it. `ARTLUX_VIEW3D_VOLUME=0` brings the cones back. `node
scripts/test-engine-haze.cjs --packaged <exe>`. Projector lights (D5d, Rendered): every projected source with a picture
lights the room (`proj_one`: the picture × (throw / w)² × N·L, cut by the projector's depth map; the throw is the depth
map's farthest of five taps round its centre), up to `PROJ_MAX` = 4, in the surfaces and the haze;
`ARTLUX_VIEW3D_PROJ_LIGHTS=0` turns them off. `scene3D.projectorBeams` scales their light in the haze (`plights.n.y`);
`scene3D.glowStrength` scales the bloom's composite factors in both the editor (`RenderedMode` `glow`, the BloomNode's
strength uniform) and the engine (`post.rs` `finish(.., glow)`; 0 skips the bloom passes). LED lights (D6a, Rendered):
`beams::led_lights` cuts each pixel fixture into ~0.5 m segments (≤ 8 a fixture, ≤ 256 a frame, brightest first), each
a line light after the heads (`line_light`: integrated 1 / r²), × `scene3D.ledLights`; `ARTLUX_VIEW3D_LED_LIGHTS=0`
turns them off. `node scripts/test-engine-led-light.cjs --packaged <exe>`.

**DXC and ray queries (R1-1, plans/engine-r-pathtracing-dlss.md):** the engine compiles its DX12 shaders with the
`dxcompiler.dll` (+ `dxil.dll`) beside it — `npm run build:engine` copies them from the newest Windows SDK
(`ARTLUX_ENGINE_DXC_DIR` overrides) and the installer ships them; without them it uses FXC and draws without rays.
Hardware ray queries (`EXPERIMENTAL_RAY_QUERY`) are asked for where the adapter offers them — wgpu 30 offers none on DX12
with FXC. The engine logs `shaders compiled by DXC (…) — hardware ray queries ON`. `ARTLUX_ENGINE_DXC=0` forces FXC,
`ARTLUX_VIEW3D_RT=0` keeps rays off. A manual `cargo build` does not copy DXC — copy the two DLLs beside the exe.
The scene for rays (R1-2, `rt.rs`): a BLAS per venue primitive and one for the unit quad (screens, Rendered's floor), a
TLAS of the frame's placements rebuilt each drawn frame; `ARTLUX_VIEW3D_GB=rt` draws every lit pixel green where the
ray from the eye hits the surface the raster drew (red: elsewhere, blue: nothing, magenta: no rays on this device).
`node scripts/test-engine-rt.cjs --packaged <exe>`. Ray-traced shadows (R1-3): with rays every lit head is shadowed by a
shadow ray (no atlas, no 64-head cap; casters only — not screens, projected content or glass); `ARTLUX_VIEW3D_RT=0` brings
the atlas back. `node scripts/test-engine-many-shadows.cjs --packaged <exe> --grid 10x10` (100 heads).
Motion vectors and jitter (R3-1, `motion.rs`, for DLSS): each deferred Rendered frame writes RG16F vectors (render
pixels, previous − current, from the unjittered cameras) by depth reprojection; `ARTLUX_VIEW3D_JITTER=1` turns the
Halton (2, 3) camera jitter on (DLSS will); `ARTLUX_VIEW3D_MV_PROBE=x,y` logs one pixel's vector.
`node scripts/test-engine-motion.cjs --packaged <exe>`.
DLSS (R3-2, `dlss.rs`, NVIDIA NGX — Streamline needs a hooked swapchain wgpu does not give): the cargo feature `dlss`,
which `build:engine` turns on when `NGX_SDK_DIR` names an NGX SDK (the folder with `include/` and
`lib/Windows_x86_64/nvsdk_ngx_d.lib` — Streamline's `external/ngx-sdk`) and then copies `nvngx_dlss.dll` beside the
engine (`ARTLUX_DLSS_DLL_DIR`, else next to the SDK). Built in, the 3D view antialiases with **DLAA** (preset K) in
SMAA's place; `ARTLUX_VIEW3D_DLSS=off` keeps SMAA, a GPU or driver without DLSS logs `DLSS unavailable` and keeps
SMAA. `ARTLUX_NGX_LOG=1` shows NGX's own log. `node scripts/test-engine-dlss.cjs --packaged <exe>` (DLAA up, like the
SMAA frame, still while the jitter cycles, edges kept; the shipped jitter sign the sharper).
Light quality (Q, `plans/engine-q-quality.md`): a head's light is half at its beam angle and gone at its field angle
(GDTF `FieldAngle`, else by `BeamType`, else 1.25 ×), from a lens of real width (`BeamRadius`, else from the body), with
the same flux whatever its angle (`ARTLUX_VIEW3D_FLUX=0`: three's flat intensity); the heads' beams in the haze are
traced per pixel and resolved over frames (`ARTLUX_VIEW3D_BEAMS_PX=0`: back in the froxel grid); shadow rays aim at
points of the lens (`ARTLUX_VIEW3D_SOFT=0`: hard); AO is traced (`ARTLUX_VIEW3D_RTAO=0`: screen-space; `…_AO_ONLY=1`
shows either). `cargo test -p artlux-engine shader_tests` puts every 3D-view shader through naga's HLSL writer (a type
it cannot name panics the view at pipeline creation). `node scripts/test-engine-beam-shape.cjs --packaged <exe>`.
Gaussian splats (G0, `splat.rs`, plans/engine-g-gaussian-splats.md — a spike: no project model yet, G1/G2 add one):
`ARTLUX_VIEW3D_SPLAT=<file.ply|file.splat>` draws a splat scene unlit in the deferred Rendered look's forward pass (depth-
tested against the meshes, before the glass; not in Shaded yet); `ARTLUX_VIEW3D_SPLAT_FLIP=1` turns COLMAP axes Y-up,
`ARTLUX_VIEW3D_SPLAT_AT=x,y,z[,scale]` places it, `ARTLUX_VIEW3D_SPLAT_KEYS=16` sorts on 16-bit log-depth keys (half
the sort, a few order flips). The engine logs `view3d splats — N drawn`; the GPU stats line gains `gpu.splat.sort`.
`artlux-engine --splat-bench <file|synth:N> [--size WxH] [--keybits 16] [--png out.png]` times project / sort / draw
headless and checks the sort (in order, stable, a permutation). `node scripts/test-engine-splats.cjs --packaged <exe>`.
Splat files (G1, `splatio.rs`): `artlux-engine --splat-build <in> <out.alsplat>` reads `.ply` (3DGS or SuperSplat
compressed), `.splat`, `.spz` (v1–4), SOG (`.sog` bundle or `meta.json`), a `KHR_gaussian_splatting` `.glb`/`.gltf`,
XGRIDS `.lcc` (meta.lcc) and `.lcc2` — into ArtLux axes as SuperSplat shows them (PLY space turned 180° about Z, LCC
turned Y-up) — and writes the cache the 3D view loads (the GPU form, the SH as u8, a ≤ 300 000-point preview; its JSON
on stdout). `ARTLUX_VIEW3D_SPLAT` takes any of those or a `.alsplat`. `cargo test -p artlux-engine splatio` round-trips
every format through an encoder of its documented layout.
Splat models (G1-2): `SceneModel.kind: 'splat'` keeps the capture as picked; main (`splatCache.ts`) builds its cache
under userData/splat-cache by spawning `--splat-build` (keyed by path, size, date; one build per file however many ask),
the editor shows its point preview (`SplatObject.tsx` — octahedra: WebGPU draws `THREE.Points` 1 px wide), `engineView`
hands the cache + the group's world matrix to the engine (`Scene.splats`, never `Scene.models`). Ask `isMeshModel()` for
"a venue mesh" — `kind !== 'plane'` no longer means it (guarded). Collect copies a multi-file capture's folder
(`splatFiles.ts`; `node scripts/test-splat-collect.cjs`).
Placing a scan (G1-3): the Scan card (`contexts/panels/scanTools.tsx`) — level to floor, crop, scale by two points,
align to the venue — runs pure maths (`services/splatPlace.ts`: RANSAC floor + least-squares refit, Horn/Umeyama
similarity, three's Euler XYZ; `node scripts/test-splat-place.cjs`) on the preview points SplatObject publishes, and
takes clicks through `services/pointPick.ts` (a scan's or a venue model's click is a pick while a tool asks).
`SceneModel.splat.crop` (the scan's own coordinates) is culled in the engine's projection and in the preview.

**The editor's film preview from the engine** (engine `preview.rs`, main `enginePreview.ts`, the SDK's
`createEnginePreviews` used by `plugins/hap` and `plugins/mp4`; protocol in preview.rs): while the engine owns the wire (or
the output is off) and every projector output, it shrinks each HAP / MP4 film's new frame (≤ 1024 px) on D3D12 and copies it, under the
texture's KEYED MUTEX, into a D3D11 texture per film tagged with the codec (the Spout addon's kind — bare D3D12 textures
killed Chromium's GPU process), main relays each as an Electron shared texture on the `engine-preview`
channel, and that codec's surface player / layers show it instead of decoding (back to decoding 400 ms after the last
one). An MP4's colour verdict is kept per file, so a preview canvas is never judged. `ARTLUX_ENGINE_PREVIEW=0` turns it
off. `node scripts/test-engine-preview.cjs --packaged <exe> [--hap <4K HAP .mov> | --mp4 <4K .mp4>]`. `node scripts/test-engine-projector-light.cjs --packaged <exe>`. The window opens HIDDEN and is shown by its first presented frame (a 2 s
backstop in `outputs.rs` about_to_wait) — shown at once it was white until that frame.
Diagnostics: `ARTLUX_VIEW3D_SHADOWS=0` lights the spots without shadow maps (what shadows cost — the plan's 📏
note); `ARTLUX_VIEW3D_BEAMS=0` draws no haze volumes (the floor's light alone); `ARTLUX_VIEW3D_GB=clusters` shows
spots per cluster as a heat map; `ARTLUX_VIEW3D_RENDER_SCALE=2` draws the scene at 2× the window (4K work from a
maximised 1080p window — how D2a-3's exit was measured). A cluster reached by more than 128 spots keeps the
brightest 128 and the engine logs `3D view lights: N cluster(s) reached by more than 128 spots`.
Proof: `node scripts/test-engine-runtime.cjs` (the engine alone, over stdio) and
`node scripts/test-native-takeover.cjs [--packaged <ArtLux.exe>]` (the real app: who sends each packet, and
the bytes) and `node scripts/test-native-projectors.cjs [--windowed] [--ndi [--editor]] [--hwwarp [--no-nvapi]] [--calibrated [--glb] [--distort] [--calib-blend] [--calib-warp [--ndi]] [--calib-occlude] [--calib-own] [--calib-layer] [--calib-refused]] [--hold]` (the real app in
broadcast mode, read from the SCREEN — ⚠ it covers display 0 for ~15 s at a time; on a scratch profile, killing only
its own processes). It sets `ARTLUX_NVWARP_PRETEND` on every launch (`1` available / `0` absent, scanout calls
skipped), because **a GeForce can have NVAPI scanout warp** (an RTX 5090 on driver 621 does) and a screen capture
cannot see a scanout warp — a run that reached it once left its keystone on the primary display until cleared by
hand (`node -e "const a=require('./native/nvwarp/nvwarp.node');for(const d of a.listDisplays())a.clear(d.displayId)"`).

Each piece the engine will take over is held to today's app by a comparison test that runs the app's REAL
code beside it — `npm run test:pack-parity`, `test:sampling-parity -- --gpu`, `test:wire-parity`,
`test:image-parity [clips.mov…]` (stills, HAP, effects, Spout), `test:projector-parity` (the projector
renderer) and `test:projector-windows [--fullscreen]` (the engine's output windows, read from the SCREEN;
`--fullscreen` covers display 0 for ~5 s; run at 100% display scaling). They need `npm run build:engine`
first and are not part of `npm run verify` (they open GPU windows). The engine's own test modes are listed at
the top of `engine/artlux-engine/src/main.rs`.

**The keyer's in-engine AI** (VP-K K4-2): `npm run fetch:onnxruntime` stages ONNX Runtime (DirectML) + DirectML + the
MODNet model in `build/onnxruntime/` (pinned, hash-checked; `prepack:assets` runs it), and `build-engine.cjs` copies them
beside the engine. Without them the engine builds and runs the same — the Key's AI assist falls back to the app's
segmenter and says why. A manual check: `cargo test --release -p artlux-engine --lib assist::tests::modnet_on_a_clip --
--ignored --nocapture` with `ARTLUX_ORT_DIR=build/onnxruntime` (and it on PATH, for DirectML.dll), `ARTLUX_KEY_CLIP`,
`ARTLUX_KEY_OUT`.

### Building the engine WITH NDI on another machine (e.g. the RTX test PC)

**Why this exists.** The CI dev build (`gh workflow run build.yml --ref dev`) ships an engine
**without NDI**: `scripts/build-engine.cjs` turns the cargo `ndi` feature on only when `NDI_SDK_DIR` points at
an installed NDI 6 SDK, and no CI runner has one. Such an engine refuses an NDI show and the app keeps the wire
(`this engine build has no NDI (built without the NDI SDK)` in the log). To test the engine on NDI, build the
installer on a machine that has the SDK — the result is an ordinary installer whose engine has NDI.

**What a `git pull` does NOT bring.** Every compiled piece is gitignored: `artlux-engine.exe`
(`engine/target`), the Rust addons (`native/*/*.node`, except the committed `native/ndi/ndi.node`), the JUCE
audio engine, and the packaging inputs `prepack:assets` downloads. They are built on the machine, below.

**1. Install once (Windows)** — each from its own installer, then **open a new terminal** so the PATH and
`NDI_SDK_DIR` they set are seen:

| Tool | Why | Get it |
|---|---|---|
| Git | the repo, and JUCE is cloned at configure time | `winget install Git.Git` |
| Node.js ≥ 20 | npm, electron-vite, electron-builder | `winget install OpenJS.NodeJS.LTS` |
| Visual Studio 2022 Build Tools, workload **Desktop development with C++** | MSVC for every Rust crate, Spout's C++ and JUCE | `winget install Microsoft.VisualStudio.2022.BuildTools` then add the workload in the Visual Studio Installer |
| Rust (rustup, stable, MSVC target) | the engine and the addons | `winget install Rustlang.Rustup` |
| CMake ≥ 3.23 | the JUCE audio engine | `winget install Kitware.CMake` |
| **NDI 6 SDK** | links NDI into the engine; its installer sets `NDI_SDK_DIR` | <https://ndi.video/for-developers/ndi-sdk/> (free, short form) |
| LLVM | libclang for `grafton-ndi`'s bindgen (the NDI crate) | `winget install LLVM.LLVM` |
| NDI Runtime / Tools | to *run* NDI (sources to receive, and the runtime the engine loads) | `winget install NDI.NDITools` |

Check: `echo %NDI_SDK_DIR%` prints the SDK folder (normally `C:\Program Files\NDI\NDI 6 SDK`).

**2. Get the branch** — the engine is not on `main`:
```bat
git clone https://github.com/urbandronedesign/artlux.git   &:: or, in an existing clone:
git fetch origin
git checkout dev
git pull
```

**3. Build** — close ArtLux first (a running app locks the `.node` files: `EBUSY` / `LNK1104`). In
`cmd.exe`, from the repo folder:
```bat
set LIBCLANG_PATH=C:\Program Files\LLVM\bin
npm install
npm run build:native      &:: output-engine + spout + hap addons, then the audio engine
npm run build:audio       &:: the audio engine again, STRICT (build:native only warns) — no sound without it
npm run build:engine      &:: the native engine; must print  [build-engine] NDI ON
```
If `build:engine` prints `NDI off`, `NDI_SDK_DIR` is not set in this terminal: fix that (new terminal after
the SDK install, or `set NDI_SDK_DIR=C:\Program Files\NDI\NDI 6 SDK`) and run it again. `set
ARTLUX_ENGINE_NDI=1` forces it on, and then a missing SDK fails the build loudly instead of quietly.
The first build takes a while (JUCE clone, wgpu, the NDI crate); later ones are incremental.

**4a. Install it like a release** (what to test on a show machine):
```bat
npm run package
```
It downloads the redistributables, OpenCV and the MediaPipe models (`prepack:assets` — internet needed),
re-checks every packaged resource, and writes `release\ArtLux-<version>-x64.exe`. Run it: it **replaces** the
installed ArtLux (same app id, same prefs and projects); reinstall a stable release to go back.
`npm run package:dir` is the quicker unpacked variant: `release\win-unpacked\ArtLux.exe`, nothing installed.

**4b. Or run from the source**, without installing (slower — dev mode serves the UI module by module, so do
not judge frame rates from it):
```bat
npm run dev -- -- --native-engine
```

**5. Run with the engine** — on Windows it is ON, always (E6i step 3: no Preferences switch). To force it either way
for one run: a shortcut whose **Target** ends
with ` --native-engine` or ` --no-native-engine` (after the closing quote of the exe path), or
`set ARTLUX_NATIVE_ENGINE=1` / `=0` before launching.

**6. Check that the engine has the show** — in the log (`%APPDATA%\artlux\logs\`, see [LOGGING.md](LOGGING.md)):
`[engine] owns the wire (document N)` means the engine is sending; `[engine] the app keeps the wire: <reason>`
names the one thing it would not take. With an NDI surface, `…has no NDI (built without the NDI SDK)` means
step 3 ran with NDI off; an error about the NDI *runtime* means step 1's NDI Tools are missing.

### Audio engine (`native/audio-engine`) — mandatory to ship, optional to develop
JUCE + libspatialaudio, built with **cmake-js**, not cargo. `plugins/audio` **graceful-degrades**: if
`audio_engine.node` is absent the app still starts and the whole audio UI still renders — with **no
sound and no error**, only `[audio] native engine unavailable` in the console. That makes a missing
engine dangerously easy to miss, so the build system treats it this way:

| Path | Behaviour if the engine won't build |
|------|--------------------------------------|
| `npm run build:native` | **Warns loudly, continues.** A cargo-only contributor is not blocked, but is told audio is dead. |
| `npm run build:audio` | **Hard fails.** |
| `npm run package` / `package:dir` | **Hard fails** — an installer can never be cut without an engine. ⚠ It **rebuilds** it: both run `scripts/build-audio.cjs` with **no flags**, a full strict build. It is *not* a `--check`, and the difference matters — `--check` only asserts the addon **exists** and says nothing about whether it is **current**, so a stale engine would sail straight into an installer. (This row said `--check` until 2026-07-14; commit `473d259` changed the behaviour and left both this table and the note further down describing the old contract.) |
| CI (`.github/workflows/build.yml`) | **Hard fails** — a tagged release cannot ship a silent audio UI. |

Unlike `ndi.node`/`calib.node`, the addon is **not** a committed prebuilt: it is platform-specific,
so every machine and every CI runner builds its own. It is gitignored (`*.node`).

> **Close the app before rebuilding.** A running Electron holds `audio_engine.node`; the link fails
> (`LNK1104` on Windows) and **silently leaves the stale addon in place**, so you debug code that
> isn't loaded. Stop `npm run dev` and kill stray `electron` processes first.

### ASIO (on by default on Windows)

**ASIO ships.** Every Windows build, including released installers, compiles `JUCE_ASIO=1`, and the
device picker shows an `ASIO` driver type beside the WASAPI ones with the machine's installed drivers
under it.

> ### ⚠ This section twice said things that measurement disproved. Read the table, not the reputation.
> **Measured on a Scarlett 6i6, same machine, same cables, one hour apart:**
>
> | Driver installed | WASAPI opens |
> |---|---|
> | Generic USB Audio Class 2.0 (what Windows installs by itself) | **6 channels** on every WASAPI mode |
> | Focusrite's own driver (installed with Focusrite Control) | **2 channels** — every mode, every requested count |
>
> No setting reverses it. A vendor driver commonly presents outputs 1-2 as the Windows endpoint and
> routes everything above that through ASIO alone. So on such an interface ASIO is not a latency
> optimisation — **it is the only route to outputs 3 and up**, and a venue running a released build
> could not otherwise reach its own speakers. That is why it is on by default rather than opt-in.
>
> Always check the **"Open:"** line under the device picker before believing any channel count.

**Nothing has to be downloaded, and the old instructions here were wrong about that.** JUCE 8.0.14
vendors `asio.h`, `asiosys.h` and `iasiodrv.h` at `modules/juce_audio_devices/native/asio/` —
byte-identical to the SDK's `common/`, verified with `cmp` — lists them in its own `LICENSE.md`, and
includes *its* copies unless `JUCE_ASIO_USE_EXTERNAL_SDK=1`. The previous `ASIO_SDK_DIR` requirement
hard-failed the build over a file the compile never opened, which is why this used to be off by
default and unbuildable in CI. Both reasons were false.

```bash
npm run build:audio          # ASIO included, on Windows, with no setup

set ARTLUX_ASIO=0            # the deliberate exception: a Steinberg-free artifact
npm run build:audio
```

Two traps worth knowing, both of which have bitten this repo:

- **A CMake cache remembers.** `cmake-js build` reuses it, so changing an environment variable and
  rebuilding changes nothing. `build-audio.cjs` therefore passes `ARTLUX_ENABLE_ASIO` explicitly in
  **both** directions on every run. An *empty* `-D` cannot clear a cached path — cmake-js drops the
  argument — which is why the external-SDK switch is its own boolean (`ARTLUX_ASIO_USE_EXTERNAL`)
  rather than "is `ASIO_SDK_DIR` non-empty". A build with no environment variables at all was
  measured still configuring against a cached SDK path.
- **`npm run verify:asio` reads the binary, not the build flags**, because those came apart in
  practice. It refuses to package a Windows build with ASIO missing (a stale cache silently costing
  the feature a release was cut for), refuses one whose attribution has gone from `NOTICE` or
  `shared/credits.ts`, and warns rather than fails when `ARTLUX_ASIO=0` says the omission is meant.
  It runs from `npm run package` **and** as its own step in `.github/workflows/build.yml`, because CI
  does not use the `package` script.

To build against an external SDK instead — rarely useful, since the headers are identical:

```bash
set ARTLUX_ASIO_SDK=C:/path/to/asiosdk/common
npm run build:audio
```

**Licence position.** The SDK is dual-licensed: the proprietary Steinberg ASIO Licence, or GPLv3. The
proprietary branch restricts redistributing **the SDK**, not binaries built with it — every Windows
DAW ships ASIO this way — and gates *publishing* on an agreement countersigned by Steinberg. The
GPLv3 branch needs no paperwork but requires the product itself be GPLv3, which makes copyleft
*cheaper* for ASIO than MIT/Apache and is a live input to `plans/licensing-relicensing.md`.
Attribution is required under either branch and is enforced by `verify:asio`. See `NOTICE` for the
full inventory.


### "The audio UI is all there and nothing plays" — no sound?
There is no error dialog and no red UI: the loader degrades to a no-op by design, so a missing **or
stale** engine looks exactly like a bug in your code. Work the list in order.

**1. Read the log — in the terminal, not DevTools.** `audioManager` runs in the **main process**
(the addon is loaded with `createRequire`), so its lines go to the console running `npm run dev`.
The renderer DevTools console will never show them. You get exactly one of:

| Line (`plugins/audio/src/audioManager.ts`) | Means |
|---|---|
| `[audio] native engine loaded (JUCE 8.0.14)` | An addon loaded. **This does not mean it is current** — go to step 3. |
| `[audio] native engine unavailable — audio disabled` | No addon found or loaded. Step 2. |
| `[audio] native engine load failed at <path> <err>` | The file **exists** but `require()` threw — ABI/arch mismatch, missing runtime DLL. |

The `load failed` warning is only printed for a path that **exists**. A file that is simply absent
logs nothing per-path — you just get `unavailable`. So *`unavailable` with no per-path error means
the addon isn't there at all*, not that it failed to load.

**2. Does the addon exist?** The loader probes, in order (`audioManager.ts:61-65`):
```
<resourcesPath>/audio-engine.node                     # packaged (extraResources; note the HYPHEN)
native/audio-engine/build/Release/audio_engine.node   # dev — the raw cmake-js output (UNDERSCORE)
native/audio-engine/audio_engine.node                 # the copy scripts/build-audio.cjs makes
```
None present → `npm run build:audio` (needs CMake ≥ 3.23 + a C++17 toolchain; see Prerequisites).

**3. Is it NEWER than `native/audio-engine/src/engine.cpp`?** This is the one that wastes an
afternoon: a stale addon **loads fine and logs `native engine loaded`**, so success and staleness are
indistinguishable in the log. If you edited `engine.cpp` and nothing changed, compare mtimes:
```powershell
Get-Item native/audio-engine/build/Release/audio_engine.node, native/audio-engine/src/engine.cpp |
  Select-Object Name, LastWriteTime
```
Addon older than the source → **your last build never linked.** Almost always because the app was
running: MSVC fails `LNK1104`, `build:audio` exits non-zero, and the previous `.node` stays on disk.
Confirm nothing holds it (`tasklist /FI "IMAGENAME eq electron.exe"` → *No tasks*), then rebuild.

**4. Packaging DOES rebuild the engine.** `npm run package` runs `scripts/build-audio.cjs` with **no
`--check`** — the addon is compiled from source as part of every package, so you do **not** need to run
`npm run build:audio` first. (`build:native` still calls it with `--optional`, so a Rust-only build does
not hard-fail on a machine with no C++ toolchain. CI starts from a clean clone with no addon at all.)

> This entry said the exact opposite until 2026-07-14, and had done since `473d259` changed the
> behaviour and left the document describing the old one. If you are reading a stale checkout, trust
> `package.json`, not this file.

## Fresh-machine setup — the preflight, and what the installer provisions

Everything native in ArtLux **degrades gracefully**: a missing addon or runtime logs one line to the
main-process console, disables its feature, and never crashes. That is the right behaviour and it is
also the reason a bad install is nearly undiagnosable — putting ArtLux on a second machine produced an
app with **no NDI and no calibration**, with nothing on screen saying so.

Two things now exist because of that.

### `npm run preflight` — check a machine before (or after) installing

`scripts/preflight.ps1`, Windows, PowerShell 5.1, no dependencies. Exits non-zero on any FAIL.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/preflight.ps1 -Mode all      # dev + runtime
powershell -ExecutionPolicy Bypass -File scripts/preflight.ps1 -Mode runtime  # a venue PC
powershell -ExecutionPolicy Bypass -File scripts/preflight.ps1 -Mode dev      # a build machine
#   -Json / -OutFile <path>   machine-readable report      -Fix   winget-install the two redists
#   -InstallDir <path>        audit an install electron-builder put somewhere non-standard
```

| Mode | Checks |
|---|---|
| `runtime` | VC++ 2015-2022 x64 runtime · **NDI Runtime** · an audit of the installed `resources/` against the full expected file set · a **PE import-table scan of every `.node`** (catches "file present, dependency unresolvable") · real D3D12 GPU + driver age · an enabled audio output device · firewall rules, network profile, NIC count, and whether 6454/5568/10000/8788 are free · displays · disk · elevation |
| `dev` | Node ≥ 20 · Rust stable **MSVC host** · MSVC C++ build tools (vswhere) · CMake ≥ 3.23 · optional OpenCV 4.11 + LLVM + NDI SDK · every artifact `npm run package` needs, including the three gitignored ones · MediaPipe assets · a stray `electron.exe` holding the addons |

The import scan is the one that pays for itself: it reads the PE import directory rather than trusting
`existsSync`, so `calib.node` present-but-with-no-`opencv_world4110.dll` reports as a failure instead of
looking fine. It knows about the dirs the app injects itself (`ensureNdiOnPath()` in
`plugins/ndi/src/ndiManager.ts`), so a correctly-installed NDI Runtime does not read as a false positive.

The installer runs `-Mode runtime -Json` at the end of every install and leaves the report at
`%APPDATA%\artlux\preflight.json`.

### What `npm run package` now stages automatically

Three build inputs are **gitignored** and were therefore absent on any machine that had not built them
by hand — including every CI runner. `package` / `package:dir` fetch them first (`prepack:assets`) and
then **assert** them:

| Input | Fetched by | Was silently missing from |
|---|---|---|
| `native/calib/opencv_world4110.dll` (62 MB) | `npm run fetch:opencv` | **every released installer** — CI never ran `build:calib` |
| `build/ndi/NDI-Runtime.exe`, `build/vcredist/vc_redist.x64.exe` | `npm run fetch:redist` | every installer — never bundled at all |
| `src/renderer/public/mediapipe/{wasm,models}` | `npm run assets:mediapipe` | every released installer — CI never ran it |

> **Why they went missing silently:** electron-builder resolves an `extraResources` `from` path as a
> **glob**. A literal path that matches nothing is not an error — it is a skip. The build stays green
> and the failure surfaces on the venue PC. `npm run verify:resources`
> (`scripts/verify-package-resources.cjs`) closes that hole: it re-reads the same `extraResources`
> declarations out of `package.json` and hard-fails if a declared source is absent or zero-length. It
> runs in `package`, `package:dir`, and CI, ahead of electron-builder.

### Two apps from one tree — ArtLux Show and ArtLux Calibrator

*On `feat/artlux-suite` — [plans/artlux-suite-show-calibrator.md](../plans/artlux-suite-show-calibrator.md), Phase 3.
`npm run package` still produces the combined app; the release workflow on this branch builds the two
products instead (below).*

**Which app a build is, is a BUILD fact.** `ARTLUX_APP=show|calibrator` (default `suite`, the combined app)
is written into every bundle as the literal `__ARTLUX_APP__` (`electron.vite.config.ts`, read through
[shared/appIdentity.ts](../shared/appIdentity.ts)), so a condition on it folds and the other app's code is
dropped, not skipped. Test the literal itself where code must disappear (plugin lists, the calibration
authoring loader); `ARTLUX_APP` / `HAS_CALIBRATION_AUTHORING` are fine for behaviour.

| | ArtLux Show | ArtLux Calibrator |
|---|---|---|
| Run with hot reload | `npm run dev` (the combined app, which has all of Show) | `npm run dev:calibrator` |
| Build / package | `npm run package:show[:dir]` | `npm run package:calibrator[:dir]` |
| Output | `release/show/` | `release/calibrator/` |
| Calibration authoring | none — no authoring chunk, no `calib.node`, no OpenCV; `--calibrate` is logged and ignored | always on |
| Contexts | all | Projection Outputs, Venue & Rig, Calibration, Preferences — no timeline drawer |
| Exe / folder / appId | `ArtLux.exe`, `C:\Program Files\ArtLux`, `com.urbandronedesign.artlux` (unchanged: an installed ArtLux updates into Show in place) | `ArtLux Calibrator.exe`, `C:\Program Files\ArtLux Calibrator`, `com.urbandronedesign.artlux.calibrator` |
| Update metadata | `latest.yml` | `calibrator.yml` |
| Icon | `build/icon.*` | `build/icon-calibrator.*` (`npm run gen:icon`) |

`scripts/package-app.cjs` builds the native engine first on Windows (`build-engine.cjs`; skipped with `--ci`,
where the workflow builds it, or `--no-engine`) — electron-builder copies `engine/target/release/artlux-engine.exe`
as it finds it, so without that a package shipped whatever engine was last built. It then derives both
electron-builder configs from `package.json` `build` and runs it
with `--config <file>` — handed an object instead, electron-builder merges `package.json` underneath and
copies every resource twice (EBUSY). `ARTLUX_APP=… npm run verify:plugins` checks a built `out/` for that
app; for Show it also fails on any authoring chunk or OpenCV marker.

**Where a new library goes in the root `package.json`.** electron-builder copies everything under
`dependencies` into `app.asar`, and electron-vite leaves exactly that list out of the main and preload
bundles. So:

- **`dependencies`** — only what the built main or preload loads from `node_modules` at run time
  (today `electron-updater` and `prom-client`).
- **`devDependencies`** — everything the build puts into a bundle: every renderer library (React, three, …)
  and any library main or preload should carry inside its own bundle.

After packaging, `package-app.cjs` reads the packaged `app.asar` and refuses it when something the built
main or preload code requires (or a dependency of that) is missing, or when `node_modules` holds anything
else. It reads literal `require()` / `import()` only; a package loaded by a computed name is not seen.
`npm run package` / `package:dir` (the combined app) do not run this check.

**The build is minified, names kept.** Whitespace and syntax are minified, identifiers are not, so a stack
in a crash log still names its functions and React components (no source map is shipped or archived; to
get line numbers back, rebuild the tag with `minify` off). Do not switch to mangled names with `keepNames`:
its `__name` helper ends up inside functions that libraries turn into workers with `toString()` (three's
DRACOLoader, mediabunny), and those workers then fail. `npm run dev` is not minified.

**One profile, one lock.** The Calibrator pins `userData` to Show's `%APPDATA%\ArtLux`
(`src/main/appPaths.ts`, unless `--user-data-dir` is given) — prefs, recents and the remembered
calibration file are the machine's. Only the layout (`layoutStateCalibrator`) and the logs
(`logs/calibrator/`) are per app. Sharing userData shares Electron's single-instance lock, so the two can
never run at once: the second one exits and the running one offers to switch (`suiteHandoff.ts`).
**Switching** (File ▸ Open in ArtLux Calibrator / Show) saves, frees the outputs, and starts the other app
through `app.relaunch({ execPath })`, never `spawn` — the successor waits for the old pid
(`--handoff-from=`, `handoffWait.ts`). The other app is found by the exe that just tried to start, then
`ARTLUX_OTHER_EXE`, the sibling `release/<app>/win-unpacked`, its uninstall entry, the default folder.

**Releasing both.** On this branch a `v*` tag makes `.github/workflows/build.yml` package **both**
products on every OS (`node scripts/package-app.cjs <app> --ci`, after the workflow's own staging) and
publish both sets: `ArtLux-<v>-<arch>` + `latest.yml` (Show — the names every installed ArtLux and the
launcher already follow) and `ArtLux-Calibrator-<v>-<arch>` + `calibrator.yml`. The fixed-name copies are
`ArtLux-Setup-x64.exe` (Show — its glob excludes `ArtLux-Calibrator-*`, which it would otherwise also
match) and `ArtLux-Calibrator-Setup-x64.exe`, plus the macOS and Linux equivalents. `verify:macsign`
checks every `.app` under `release/`, `release/show/`, `release/calibrator/` and `release/interactive/`. ArtLux
Interactive is released apart from them, at its own tag ([BRANCHES.md](BRANCHES.md)). Its own commands are
`npm run dev:interactive`, `npm run build:interactive`, `npm run ix [package…]` (types, borders between packages,
tests) and `npm run test:interactive` (tests of the window). A tag on `main` before
the merge still builds the combined app exactly as before — the workflow that runs is the tagged commit's.

> **Testing over a hand-off:** Chromium's DevTools socket (`ARTLUX_CDP_PORT`) is inherited across the
> relaunch and stays bound under the dead pid, so the successor cannot open the same port. The app's own
> ports (Art-Net, OSC, show control, metrics) are not affected — verified by owner after a round trip.

### What the installer provisions (`build/installer.nsh`)

NSIS `customInstall`, which electron-builder also re-runs on every **electron-updater update**, so all
of it is idempotent and re-asserted:

1. **NDI Runtime** — installed silently when `NDI_RUNTIME_DIR_V6` / the registry key is absent.
2. **VC++ 2015-2022 x64** — installed silently when the `VC\Runtimes\x64` key says otherwise.
3. **Firewall rules** — program rules for `ArtLux.exe` plus explicit inbound rules for Art-Net 6454/UDP,
   sACN 5568/UDP, OSC 10000/UDP, show-control 8788/TCP. Removed by `customUnInstall`.
4. **Preflight report** → `%APPDATA%\artlux\preflight.json`.

`customUnInstall` also removes the watchdog Scheduled Task, which would otherwise keep relaunching a
deleted binary once a minute forever.

> **`nsis.perMachine` is `true`** — and it must stay that way. All of the above needs elevation; a
> per-user one-click install never prompts for UAC, so `netsh` and both redistributables would fail
> **silently**, which is the exact failure mode this work exists to remove.

Not automatable, so the preflight reports them instead: GPU driver updates, the ASIO SDK (see above),
the PS3 Eye camera driver, and physical NIC/multicast configuration.

### Scripts
| Script | What |
|--------|------|
| `npm run dev` | dev server + Electron |
| `npm run build` | build main + preload + renderer bundles |
| `npm run build:native` | cargo build the 3 Rust crates + copy to `*.node`, then the audio engine (warns, non-fatal) |
| `npm run build:audio` | cmake-js build the JUCE audio engine → `native/audio-engine/audio_engine.node` (strict) |
| `npm run preflight` | dependency check, dev + runtime (`scripts/preflight.ps1`) |
| `npm run fetch:redist` | download the NDI Runtime + VC++ redistributable into `build/` (gitignored) |
| `npm run fetch:opencv` | download `opencv_world4110.dll` into `native/calib/` (gitignored) — no OpenCV toolchain needed |
| `npm run verify:resources` | assert every declared `extraResources` file exists (runs in `package` + CI) |
| `npm run gen:icon` | regenerate `build/icon.{png,ico}` + favicon from `build/icon.svg` |
| `npm run package` | full installers: stage assets → build audio → bundle → verify → electron-builder |
| `npm run package:dir` | unpacked app (fast local smoke test), same staging + verification |

## Headless
```bash
ArtLux.exe --headless --project="C:\path\to\show.artlux"
```
Runs only the Stage compute + output loop in a hidden GPU window (no UI). Omit `--project` to use the
last-opened project.

## Testing
There is no unit-test runner wired; verification is done ad-hoc with tsc + targeted scripts:
- **Typecheck/build:** `npx tsc --noEmit` then `npm run build`.
- **Pure logic** (e.g. `addressing.autoPatch`, `frameCodec`): run a throwaway `node
  --experimental-strip-types test/x.ts` importing the module (use `import type` for type-only deps so
  it resolves standalone), then delete it.
- **Output (end-to-end):** launch `--headless --project=<crafted project>` and capture the real UDP
  with a `dgram` listener — parse ArtDmx (`0x5000`) / ArtSync (`0x5200`) / sACN (`ASC-E1.17`), assert
  per-universe channel counts, per-IP routing, priority, etc. This is how the surfaces engine,
  multi-controller routing, sACN, ArtSync, and universe spanning were validated.
- **The engine is independent of the UI:** `node scripts/test-engine-output.cjs`. Writes its own
  project, points Art-Net at loopback, and asserts on the wire that output survives (1) running at
  all, (2) **the Stage's canvas and container being deleted out of the live DOM**, (3) a full
  workspace-context tour, (4) `--headless`, which mounts no view whatsoever. `npm run verify` reads
  source and can only prove the code still *looks* decoupled; this proves DMX still comes out.
  ⚠ Two traps it encodes, both of which cost real time: the Art-Net ID is `'Art-Net\0'` (a trailing
  **space** silently matches nothing and reports a healthy app as dead), and it must not bind **6454** —
  the app's own Art-Net *input* socket owns that port, so a listener there sees nothing.
- **The show-control remote:** `npm run test:showctl:ui` and `npm run test:showctl`.
  The tablet PWA is a single template literal inside `clientHtml.ts`, so TypeScript checks none of it
  and the bundler accepts anything. `verify:invariants` catches a page that cannot *parse*; these
  catch a page that cannot be *used*.
  - **`test:showctl:ui`** serves the real `CLIENT_HTML` from a stub that speaks the same HTTP+SSE
    protocol and drives it in Chrome (set `ARTLUX_TEST_BROWSER` if it is not found; `--head` to
    watch, `--shots=<dir>` for screenshots). **It launches no ArtLux**, so it never contends for the
    editor's single-instance lock and can run while you work. It covers the scheduling editor, the
    recursive project list, the power controls, and — on a phone-sized viewport — that a 2 Hz status
    stream does not repaint the page out from under a finger.
  - **`test:showctl`** drives the real app (`npm run build` first) for the half a browser cannot
    answer: a recursive scan of a real tree, a one-off surviving the round trip through main,
    `POST /shutdown` answering *before* the process exits, **the rig going dark** (asserted off real
    ArtDmx packets — it writes its own guaranteed-lit project, because a real show's output depends
    on its content and transport state), the deliberate-shutdown marker, and the Tier-2 tick both
    standing down *and* still recovering when the marker is absent.
    ⚠ It binds **6454**, so it cannot run while the app is up — and the supervisor half is driven
    through a stub exe named after the app, because `watchdog-check.ps1` derives the process name
    **and** the userData folder from its `-Exe` base name: point it at `electron.exe` and it looks
    for the marker in `%APPDATA%\electron`, then passes by never seeing it.
- **Packaged window visibility — test WITHOUT the CDP port (this cost a day, v0.19.2).** The editor
  `BrowserWindow` is created `show:false` and revealed on events; if reveal is only wired to
  **`ready-to-show`**, some packaged builds/GPU configs never fire it and the app launches with a
  running process but **no window at all** (looks headless — not broadcast). Two traps that hid it:
  (1) `npm run dev` always works (the http dev-server load triggers `ready-to-show`), so dev is not a
  valid test for this; (2) **enabling the remote-debugging port (`ARTLUX_CDP_PORT`) forces a paint,
  which makes the window appear** — so any CDP-based check (`document.visibilityState`, geometry via
  the DevTools protocol) *falsely passes*. To verify packaged window visibility, launch the packaged
  `ArtLux.exe` with **no `ARTLUX_CDP_PORT`** and confirm a real top-level window via Win32
  `EnumWindows`+`IsWindowVisible` (filter to the ArtLux PIDs) or a screenshot — never via CDP. The fix
  is to reveal on `did-finish-load` (always fires once the page loads) + a backstop timer, not only
  `ready-to-show` (see `createWindow` in `src/main/index.ts`).
  > **IT HAPPENED AGAIN in v0.25.0 — to the startup splash, which is a second window nobody thought to
  > apply this to.** `splashWindow.ts` shipped with a lone `once('ready-to-show')`; in the packaged
  > installer the event never fired, so the window was created and never shown. It then *deleted itself
  > silently*, because its close deadlines are measured from the show timestamp and `Date.now() - 0`
  > reads as "every deadline long past" — the log said `closing after 1784993242235ms`. Two lessons on
  > top of the v0.19.2 ones: **(a)** this rule applies to EVERY window the app must show, not just the
  > editor — `npm run verify:invariants` now fails any main-process reveal wired to `ready-to-show`
  > without both a `did-finish-load` path and a backstop timer; **(b)** if a window's lifetime is
  > computed from when it appeared, guard the not-yet-shown case explicitly, or a zero timestamp turns
  > "wait" into "destroy immediately". A `[splash] closing after <huge>ms` line is the fingerprint.
- **Kill test instances after each run.** There is no single-instance lock, so leftover launches
  (especially `--broadcast`, which shows a tray icon + fullscreen projector windows) accumulate and
  look exactly like a bug on next launch. `Get-Process ArtLux,electron | Stop-Process -Force` between
  tests; several instances also contend over the shared `userData` GPU cache (`Access is denied`).


### Testing a change that alters HOW OFTEN anything happens

**The editor preview cannot show you a rate bug.** The Stage reads the frame engine directly; the
*projector* is fed across three seams the preview never touches — a transport stream, a bitmap pump, and
a decoder that refills when asked. v0.25.2 shipped an engine-rate cap that looked perfect in the editor
and hitched on the wall, because all three sampled the engine on a 33 ms gate written when the engine
always ran faster than they sampled. A 30 Hz producer against a 33 ms gate is decided by sub-millisecond
jitter, so whole updates vanish.

So when you change a rate, an interval, a throttle or a budget, **find every consumer of the thing you
slowed down** and ask what period it assumed. Grep for the constant, not for the feature:

```bash
grep -rn "now - last\|< 33\|1000 /" src/renderer src/main plugins   # time gates
grep -rn "PER_TICK\|_MAX\|budget" src/renderer                       # per-tick budgets
```

Two rules that fall out of it, both of which cost a release:
- **A gate must be finer than its producer's period**, never equal to it. 15 ms passes on every tick at
  both 30 and 60 Hz; 33 ms passes reliably at 60 and unreliably at 30.
- **A per-tick budget is a rate.** Halving or doubling the tick silently halves or doubles it, and a
  rotating cursor that exists for fairness must only advance on ticks that actually spent the budget.

**Then run it in broadcast, with a real fullscreen output** — that is the mode these bugs live in:

```bash
npm run build     # broadcast/calibration relaunches load out/renderer from disk, never the dev server
electron . --broadcast --built-renderer --project=<abs path to .artlux>
```

⚠ **A projector output whose `displayId` is unbound opens no window and logs nothing about it.** Check
the project (`projectorOutputs[].displayId`) before concluding the code is at fault. The fullscreen
window is a separate CDP target — `ARTLUX_CDP_PORT=9222` reaches both it and the hidden main window, and
`http://127.0.0.1:9464/metrics` answers with `mode="broadcast"`.

Diagnostics to read there (all measure-only, all on `window`): `__artluxProjPump()` — ships, aliased
skips, and the delivery-gap distribution per surface; `__artluxLayerGaps()` — clip switches vs frames
where a layer had no picture at all; `__artluxHapStats()` — ring asks vs misses; `__artluxCodecResidency()`
— which decoders are actually open, which is how you confirm an mp4 clip was reached at all.

**Reset them before you measure** (`__artluxProjPumpReset()`, `__artluxLayerGapsReset()`,
`__artluxHapStatsReset()`). Every one of them is cumulative or capped: a boot burst dominates the totals,
a full 500-entry gap log cannot report anything new, and a frozen `missed` beside a climbing `asked`
reads as a *falling* rate when nothing improved at all. Three wrong readings in one session came from
exactly that.

## Profiling — finding a bottleneck from OUTSIDE the app
The app measures itself in two places: `services/perfMonitor` (frame interval + in-frame work, always
on) and `services/uiPerfMonitor` (long tasks always on, React commits opt-in), both surfaced in the
Performance panel and pushed to `/metrics`. **Neither can say what a frame was blocked BY**, because
both measure the frame from inside it — and neither sees the GPU at all. For that, use external tools.
Nothing below requires a build mode or a code change; profiling that alters the app measures the
instrument. A visual map of what runs where is
[plans/engine-decoupling-execution-map.html](../plans/engine-decoupling-execution-map.html).

**Three questions, three tools. Do them in that order — the first one is five minutes and often ends
the investigation.**

### 1. Is the GPU saturated, or starving? → Intel PresentMon
Open source (Intel), no instrumentation, real-time overlay. Its **GPU Busy** counter is the time the
GPU actually spent executing the commands for a frame; put it beside CPU frame time and the balance
reads directly. GPU Busy well under frame time means the GPU is *starving* and the bottleneck is on
the CPU — which, given the frame pipeline is one thread, is the expected answer and worth confirming
before spending an afternoon anywhere else. Works on NVIDIA and AMD despite the name.

The app itself cannot answer this: it requests no `timestamp-query` feature, so there is **no GPU
timing anywhere in `src/`**. Until that changes, PresentMon is the only source for it.

### 2. What is the renderer main thread doing? → Chromium tracing + Perfetto
```bash
# 1. launch with the debugging port open — dev OR packaged, editor OR headless
$env:ARTLUX_CDP_PORT=9333; npm run dev     # in the sandbox: env -u ELECTRON_RUN_AS_NODE (see gotchas)
# 2. capture (a separate terminal); exercise the app during the countdown
npm run profile:trace -- --duration 15 --label context-switch
# 3. drag the written .traces/*.json onto https://ui.perfetto.dev  (stays on your machine)
```
**Budget the disk and the wait.** Measured at the default categories: **~11 MB and ~60k events per
second** of recording (8 s of an *idle* editor → 483,680 events, 86 MB), and the buffer drain after
`Tracing.end` takes roughly as long again as the recording did. 15 s is a big capture; 30 s is a very
big one. `.traces/` is gitignored — a trace is one machine on one day, never a fact about the tree.
`scripts/trace-cdp.cjs` attaches over the DevTools protocol and drives the **browser-level** `Tracing`
domain, so the capture spans every Chromium process. You get one timeline with `CrRendererMain`,
`CrGpuMain`, `Compositor` and the raster pool as separate tracks — which is how you *see* rather than
infer that `frameEngine.tick`, the timeline transport, the projector pump, the 3D scene and React are
five `requestAnimationFrame` loops queued end-to-end on one thread.

- Look first at **`CrRendererMain` → the `FireAnimationFrame` slices**, back to back. Their widths are
  the real version of the execution map's estimates.
- Anything marked **`Forced reflow`** is a synchronous layout — the cost WP-0.M measured at a context
  switch (~70–105 ms, ~40 of them) but could not attribute.
- `--js` adds the V8 sampling profiler (a real JS flame chart, heavier); `--heavy` adds task-queue and
  V8 execute detail — keep those captures short or the buffer overflows.
- The script **refuses to write a trace with zero events** and prints the threads it captured, warning
  loudly if `CrRendererMain` is missing. That is deliberate: see the traps below.

**What a healthy idle capture looks like**, so you can tell a boring trace from a broken one: 44
threads, `CrGpuMain` and `CrRendererMain` the two busiest, and **3,401 `FireAnimationFrame` slices in
8 s — p50 0.09 ms, p99 2.06 ms, max 15.18 ms**. Two `CrRendererMain` tracks is normal (the editor plus
a second renderer); the rAF count is well above 8 × 60 because several loops share the thread. If your
capture is missing the rAF slices entirely, `devtools.timeline` was rejected — check the spelling
before reading anything into the result.

### Measuring a cold open (heavy-project bench)

The preload work is judged on four numbers — time-to-arm, time-to-arm **as a function of scene count**,
peak memory during the open, and bytes read vs. bytes actually shown. None existed before; three seams
now report them on every open, and two scripts make them a repeatable experiment:

```bash
# 1. generate a project whose size is a knob (real clips exercise decode; --synthetic is read-path only)
node scripts/gen-heavy-project.cjs --out .traces/bench/heavy --scenes 60 --media D:\clips
# 2. the bench must run the BUILT app — under the dev server, vite's cost is measured as ours
npm run build
# 3. open it headless N times, wait for the gate, collect all four metrics, print medians
node scripts/bench-open.cjs --project .traces/bench/heavy/project.artlux --runs 3
# 4. after a change: same command with --baseline .traces/bench/open-<label>-<stamp>.json → signed deltas
```

- **`[open] read/parse/resolve` (main log)** — `persistence.ts` times the three main-side terms
  separately because they scale on different axes; the async-read/worker-parse decisions are gated on
  which one dominates, not on intuition.
- **`[ipc] read-file totals … — reset` (main log)** — every byte crossing `READ_FILE` is a whole file
  loaded into renderer RAM; the counter resets when the boot gate arms, so one open's I/O is
  attributable to that open. This is the "did we read 226 MB nobody looked at" number.
- **`[open-trace] …` (renderer log) / `window.__artluxOpenTrace()`** — named marks from `apply-start`
  through `scenes-normalized` (the per-scene cost) to `gate-armed`. `window.__artluxBootGate()` says
  *why* the gate released (`ready`/`timeout`/`manual`).
- A **`--synthetic`** project's videos are filler bytes: the gate always times out (nothing decodes),
  so time-to-arm is pinned at `bootPreloadSec` by construction — use it for the read-path and
  parse-vs-scenes questions, and real `--media` clips for anything about decode or arming.
- The generator deliberately shapes the FSM to hit known preloader bugs (a 10-spoke hub state, a
  `fromAny` edge) so their fixes are measurable — see `plans/` (preload optimization).

### 2b. "Everything is slow and the profiler blames `(program)`" → you are GPU-bound

A V8 CPU profile that attributes 70–80% of the renderer to **`(program)`** with almost no idle is not
telling you the JS is slow. `(program)` is V8's bucket for time the thread spent outside JavaScript,
and the usual cause here is that it was **parked in a blocking IPC wait for the GPU process**. The
Chromium trace names it where the CPU profile cannot:

| Where | What you see when the GPU is the wall |
|---|---|
| `CrRendererMain` | **`Receive mojo reply`** dominating (measured: 58% of a 10 s window) |
| `CrGpuMain` | occupancy at or near **100%**, with `WebGL`, `CommandBuffer::Flush`, `SwapBuffers` and `DXGISwapChainImageBacking::Present` as the top slices |

When those two line up, stop optimising the renderer — it is idle-blocked, not busy. Confirmed on an
**Intel Iris Xe** driving the editor's 3D scene *and* a calibrated projector window (two independent
3D scenes, a distortion+blend composer, WebGPU sampling and two 1080p presents): GPU process 99.3%,
renderer 58% in `Receive mojo reply`, ~22 fps. **The same measurement with a whole feature branch
stashed was also ~22 fps** — which is the point of taking it: a stash-and-remeasure separates "my diff
regressed this" from "this configuration costs this much", and here it was entirely the latter.

Two amplifiers worth ruling out before blaming the app:
- **Remote desktop.** A `Parsec Virtual Display Adapter` (or similar) in `Get-CimInstance
  Win32_VideoController` means the screen is being **encoded on the same GPU** the app is competing
  for. Benchmark locally, or you are measuring the encoder.
- **Integrated graphics.** `[nvwarp] NVAPI unavailable (stub build / non-pro GPU)` in the boot log is
  a reliable tell that this is not the target hardware — and it also means the scanout warp/blend path
  is inert, so the GPU is doing work it would not have to on a workstation card.

### 3. Which GPU dispatch? → RenderDoc
Only when you need per-dispatch detail. It captures WebGPU through Dawn, with sharp edges: **D3D12
only** on Windows (press **F11** to switch the capture API from D3D11), and it captures *every* WebGPU
frame rather than on demand. Launch with
`--enable-dawn-features=use_user_defined_labels_in_backend,emit_hlsl_debug_symbols,disable_symbol_renaming`
or the shaders arrive unlabelled. Right tool for a fill-rate question; wrong tool for daily use.

### What none of them see
Chromium tracing captures **Chromium** threads. The Rust Art-Net pacer, the ENTTEC serial writers and
the JUCE audio callback emit no trace events and will never appear. They are also the threads that
have never been the problem — and they are already covered by `artlux_output_fps/pps/universes` on
`/metrics`. Two gauges there are worth a Grafana panel and cost nothing today:
**`artlux_nodejs_eventloop_lag_p99`** (already exported by `collectDefaultMetrics`) is the direct
signal for Spout/NDI/OSC/tablet contention on the main-process loop, and nobody is watching it.
For one timeline spanning native *and* Chromium threads you would need ETW (WPR/WPA) — free, but not
open source.

### ⚠ The traps — every one of these produced a confident lie before it was caught
- **`ARTLUX_CDP_PORT` forces a paint.** Harmless for profiling, fatal for anything else: a profiling
  run can *never* double as a window-visibility check (see Testing above).
- **A profiler that is off reports `0`, and `0` is indistinguishable from "free".** Assert the
  instrument is live before believing a number. `?uiperf=1` does **not** survive the app's startup
  navigation — use `localStorage['artlux.uiPerf']='1'` and reload.
- **`artlux_ui_blocked_ms` under-reports and lags** — it showed **101 ms for a 900 ms freeze**, in the
  sample 1.4 s later. Read it as *evidence of blocking*, never as proof of a quiet thread. Prefer
  `frameMax` / `longFrames` from `perfMonitor` as the primary signal.
- **A page-context `import()` of `uiPerfMonitor` gives a SECOND instance** that reports zero forever.
  Read `/metrics` or the Performance panel's own rows.
- **Measuring commit *counts* misses cost.** The Profiler reports its whole subtree and App rebuilds
  its wrapper every render, so a count can sit at 1 → 1 while the time goes 1.2 ms → 0.
- **A reload can restore a full-page route** (Preferences) that unmounts the whole shell, so nothing
  is profiled.
- **This dev machine routes to an ENTTEC USB widget**, so no Art-Net appears on the wire on *any*
  build — use `artlux_output_*` rather than a `dgram` listener when checking output here.

## Release process
This is the **stable** line (`main`). The dev line (`dev`) is never released: it is built
locally as a separate app, ArtLux Dev, and CI only checks it builds — see [BRANCHES.md](BRANCHES.md).

A `v*` tag drives `.github/workflows/build.yml` (matrix: windows/macos/ubuntu) → per-OS installers +
`latest*.yml` auto-update metadata → a published GitHub Release (`softprops/action-gh-release`).
The Launcher releases separately on a `launcher-v*` tag ([LAUNCHER.md ▸ Releasing](LAUNCHER.md#releasing)).

> ⚠ **Read the licence before you push a `v*` tag.** Every installer bundles `audio-engine.node`, with
> **JUCE** and **libspatialaudio** linked into it, and a tag is the moment every distribution obligation
> attaches. The elections are made and written down — [`LICENSE`](../LICENSE), [`NOTICE`](../NOTICE) and
> [LICENSING.md](../LICENSING.md) — but re-read them (and JUCE's own terms) before you publish.
```bash
# bump "version" in package.json + update CHANGELOG.md (+ docs/PROGRESS.md), commit on main, then:
git push origin main
git tag -a v0.4.0 -m "ArtLux v0.4.0 — …" && git push origin v0.4.0
gh run watch <id> --exit-status        # wait for the build
gh release view v0.4.0                  # confirm draft:false + assets incl. latest.yml
```
If a release re-run is needed, clear the broken one first:
`gh release delete vX.Y.Z --yes --cleanup-tag`, then re-tag + push.

### The releases page: permanent links, and what happens to old builds

**Two products publish into one list**, and everything below follows from that. The rules that keep
them from colliding — launcher releases are pre-releases so `/releases/latest` still means *the app*;
both resolvers filter on tag shape and never trust ordering — are in
[LAUNCHER.md](LAUNCHER.md#3-the-release-feed). This is the housekeeping half.

**Every release publishes fixed-name copies** of its installers beside the versioned ones, so a link
can exist that never needs editing. They are additional assets and **inert to both updaters by
construction**: electron-updater and the launcher each read the installer's filename out of
`latest.yml`'s `path`, never by scanning a release's asset list.

```
…/releases/latest/download/ArtLux-Setup-x64.exe          # + ArtLux-arm64.dmg, ArtLux-x86_64.AppImage
…/releases/download/launcher-latest/ArtLuxLauncher-Setup-x64.exe
```

The launcher needs its own rolling tag because it *cannot* use `/releases/latest` — that endpoint
excludes pre-releases, and every launcher release is one. `launcher-latest` was named against the
resolver: it does not start with `launcher-v` (self-update skips it), is not `v<digit>` (`is_app_tag`
rejects it), is a pre-release (the app still wins `latest`), and matches neither tag trigger (moving
it cannot loop into a build). It deliberately carries **no `launcher-latest.yml`**.

> ⚠ **A fixed-name file names no version**, so nothing can read the release off its filename.
> `scripts/verify-download.ps1` resolves the newest release itself for those names. One consequence
> worth stating to anyone verifying a download: if a release publishes *while* they download, they
> are comparing one build against the next one's checksum. The script says so rather than reporting a
> bare mismatch.

**Old releases are RETIRED TO DRAFTS, never deleted.** CI keeps the newest **3 app / 2 launcher**
releases visible and drafts the rest (`build.yml` / `launcher.yml`, after the publish step).

- **Three, not one.** The one before last is the rollback. ArtLux runs unattended in venues, unsigned,
  and re-cuts happen on the same version number, so "put this machine back on yesterday's build" must
  not require rebuilding a three-OS native matrix that is never byte-identical anyway.
- **A draft loses nothing.** Invisible to anonymous visitors, absent from the public API, assets stop
  resolving — that is the point — but the release, its notes and every installer are intact.
  `gh release edit vX.Y.Z --draft=false` restores it. The **git tag never moves either way**, so
  `git checkout <tag>`, source tarballs and the tag page keep working while a release is retired.
- **Safe because the launcher already skips drafts** (`!r.draft` in `newest_release`) — that filter
  predates the retention step and is what makes drafting the correct verb rather than a clever one.
- **Not a storage measure.** The repo is public; release assets are unbilled. It is about what a
  person sees when they arrive.

`v0.25.0`–`v0.25.6` were retired by hand on **2026-09-06**, taking the page from 18 rows to 11.

⚠ **Until 2026-10-23 the app's retention step never ran.** The `release` job has no checkout, so `gh`
could not infer the repository; every `gh release` call failed with "not a git repository", the empty
result printed `nothing to retire`, and the step passed. 24 app releases were public when it was found.
Both retention steps now set `GH_REPO: ${{ github.repository }}`, and a failed listing is a `::warning::`
instead of "nothing to retire".

> ⚠ **A download URL fetched while its release is drafted can keep 404-ing after you undraft it** —
> GitHub's CDN caches the negative answer. Do not conclude the asset is gone: ask the API
> (`gh api repos/<owner>/<repo>/releases/assets/<id>`), which serves the bytes directly. Observed on
> exactly the one URL that had been probed during the drafted window; its siblings were fine.

**Gotchas that have bitten the release:**
- **`package-lock.json` must be in sync with the workspaces.** CI installs with `npm ci`, which fails
  hard when the lockfile is out of sync with `package.json` — and electron-builder also needs it to
  detect the workspace root. Adding a `packages/*` or `plugins/*` package (or changing `"workspaces"`)
  **requires `npm install`** to regenerate the lockfile; commit it. This broke the v0.18.0 build on all
  three runners (the lockfile predated the plugin workspaces). See [PLUGINS.md](PLUGINS.md).
- **Artifact filenames must be space-free.** electron-builder's default names ("ArtLux Setup x.y.z.exe")
  make `softprops` 404 on the asset-rename step → publish fails. Fixed by `build.artifactName:
  "${productName}-${version}-${arch}.${ext}"` and dropping the Windows `portable` target (NSIS is the
  auto-update target). Don't reintroduce spaces.
- **No duplicate asset names across OS runners.** electron-builder emits a `builder-debug.yml` on every
  runner; uploading all three to one release collides on that name and `softprops` fails refreshing the
  duplicate (`update-a-release-asset` → Not Found), turning CI red — this bit v0.4.1. Fixed in v0.5.0 by
  excluding it from the upload glob (`!release/builder-debug.yml` in `build.yml`). The auto-update
  manifests (`latest.yml`/`latest-mac.yml`/`latest-linux.yml`) are uniquely named per platform, so they're
  fine. Keep release asset names unique per platform.
- **Auto-update** (`electron-updater`) only works once **two** releases both carry `latest.yml`. v0.3.1's
  release failed to publish, so **v0.4.0 is the first with working metadata** — updates apply for installs
  from v0.4.0 onward (Windows/Linux; macOS links to the Releases page, no Developer ID). See
  `src/main/updater.ts`.

- **A changed app icon does not appear on upgraded machines, and that is expected.** Windows caches
  shell icons per executable path and does not re-read the `.exe` when it changes; ArtLux installs to
  the same path every time, so upgrades keep showing the previous icon while *clean* installs show the
  new one immediately. Don't chase it as a packaging bug — verify the build instead by opening the app
  and checking the title bar / **Help ▸ About ARTLux**, which draw the mark from the renderer rather
  than the shell cache. Recovery steps for a venue PC:
  [INSTALL.md → The app icon lags behind an upgrade](INSTALL.md#the-app-icon-lags-behind-an-upgrade-windows-icon-cache).

Before tagging, smoke-test locally with `npm run package:dir` so CI won't fail on a packaging error.

**Verifying an icon change before you ship it.** `npm run gen:brand` regenerates the marks, but the
raster the OS actually shows is only proven by looking inside the built binary — extract it from the
packaged `.exe` rather than trusting `build/icon.ico` or an Explorer thumbnail (both can be stale):

```powershell
npm run package:dir
Add-Type -AssemblyName System.Drawing
$exe = (Get-ChildItem 'release/win-unpacked/*.exe' | Select-Object -First 1).FullName
[System.Drawing.Icon]::ExtractAssociatedIcon($exe).ToBitmap().Save("$PWD\icon-check.png")
```

Check it at **16px** too, not just at full size — the `.ico` carries 7 sizes and a mark that reads
well at 256px can be an illegible smudge in the taskbar. See
[DESIGN-SYSTEM.md § 7](DESIGN-SYSTEM.md#7-brand-marks--one-source-never-hand-drawn) for the pipeline.

### macOS signing
No Apple Developer account -> the app is **ad-hoc signed by electron-builder itself**
(`build.mac.identity: "-"` in package.json), not notarized. Builds are arm64-only.

**Ad-hoc signing is not cosmetic on Apple Silicon**: an arm64 Mach-O must carry a *valid* signature
to execute at all. An **invalid** one is worse than none -- the kernel refuses to map the binary and
Gatekeeper reports *"ArtLux is damaged and can't be opened"*, which looks like a corrupt download and
which `xattr -dr com.apple.quarantine` does **not** fix.

> **Never sign the .app from an `afterPack` hook.** electron-builder flips `electronFuses` *after*
> `afterPack` and *before* signing ("the fuses MUST be flipped right before signing" --
> `app-builder-lib/platformPackager`), and flipping a fuse rewrites bytes inside the Electron binary,
> invalidating any signature already on it. That is exactly how **v0.19.1 - v0.25.4 shipped dead mac
> dmgs**: v0.2.1 added an ad-hoc `afterPack` hook, v0.19.1 added `runAsNode: false`, and the fuse flip
> silently broke the hook's signature. Signing is now electron-builder's job, which runs after the flip;
> `electronFuses.resetAdHocDarwinSignature: true` re-seals the binary in between as a second belt.

`npm run verify:macsign` (`scripts/verify-mac-signature.cjs`, wired into `npm run package` and the
macOS CI job) runs `codesign --verify --deep --strict` on the packed .app so this can never regress
green again. `hardenedRuntime` is **off**: without notarization it buys nothing, and with an ad-hoc
identity its library validation would refuse to load the bundled `.node` addons.

Downloaded dmgs still need a one-time Gatekeeper bypass -- see the macOS install note in README.
A no-warning dmg (and Intel/universal) would require a paid Developer ID + notarization + hardened
runtime/entitlements (outlined in SURFACES/PROGRESS notes).

## Environment gotchas (this dev machine)
- The sandbox sets `ELECTRON_RUN_AS_NODE=1` → launch dev with `env -u ELECTRON_RUN_AS_NODE npm run dev`.
  The **packaged** app is protected from this: the electron-builder `electronFuses: { runAsNode: false }`
  (package.json `build`) makes the shipped binary ignore `ELECTRON_RUN_AS_NODE` and always start as the
  app — don't remove it (a packaged binary that inherits the var would otherwise run as bare Node with
  no window). Added v0.19.1. **Touching `electronFuses` invalidates the macOS code signature** --
  the flip rewrites the Electron binary; see [macOS signing](#macos-signing) before changing it.
- `cargo` is not on PATH by default → prepend `~/.cargo/bin` before `npm run build:native`.
- A separate **Artnetominator** app may hold UDP **6454** and intercept loopback Art-Net during output
  tests — stop it first (`Get-NetUDPEndpoint -LocalPort 6454`).
- Commit messages via PowerShell here-strings break on embedded `"` — keep commit bodies quote-free.
- **Rebuilding a native addon while the app runs fails `EBUSY`** (Electron holds `*.node`). Stop dev +
  kill stray `electron` first, then `npm run build:native` (or build the one crate +
  `node scripts/copy-native.cjs`). For the **audio engine** the same lock surfaces as MSVC `LNK1104`,
  and the failed link **leaves the previous `audio_engine.node` in place** — so the app keeps loading
  the STALE engine and your change appears to do nothing. Confirm with
  `tasklist /FI "IMAGENAME eq electron.exe"` before `npm run build:audio`. If audio is dead or acting
  stale, work the checklist in [No sound?](#the-audio-ui-is-all-there-and-nothing-plays--no-sound).
- **Camera / mic surfaces** need the main process to grant the `'media'` permission
  (`session.setPermissionRequestHandler` + `setPermissionCheckHandler` in `src/main/index.ts`); without
  it `getUserMedia` is denied and the live source stays blank. The renderer logs the exact failure as
  `[surfaceMedia] camera failed: <DOMException name> — <message>` (e.g. `NotReadableError` = the device
  is held by another app — close the OS camera app). On macOS the OS also gates it via
  `systemPreferences.askForMediaAccess`; on Windows, enable Settings → Privacy → Camera for desktop apps.

## CI notes
`.github/workflows/build.yml` installs Rust, runs `build:native` (the Rust crates; Windows builds the
real Spout addon, others stub), then `build:audio` (the JUCE engine — **strict**, so a release can
never ship the audio UI without sound), `build`, then `electron-builder`. The cargo cache covers the
crate `target/` dirs; the audio engine is not cached (it FetchContent-clones JUCE + libspatialaudio,
costing a few minutes per runner on a tagged release — correctness over speed).

Runner toolchains: **windows-latest** (CMake + MSVC v143) and **macos-latest** (CMake + Apple Clang)
already have everything. **ubuntu-latest** has CMake + GCC but needs the JUCE dev packages, installed
by the `Install JUCE Linux dependencies` step (ALSA for `juce_audio_devices` + X11/freetype headers).
`npm ci` at the root does **not** install `native/audio-engine`'s deps (it is not an npm workspace) —
`scripts/build-audio.cjs` installs them itself. Pinned actions currently emit Node-20 deprecation
warnings (non-blocking; bump majors when convenient).

### The Engine check (`.github/workflows/engine.yml`) — a runner with no graphics card
Windows only. Every GPU test there runs on WARP, Windows' software renderer, which sets two rules:

- **One test at a time.** WARP crashes at random (`0xc0000005`, exit 139, no failed test named) when several devices work
  at once in one process, and each GPU test opens its own. The workflow passes `--test-threads=1` (`verify:invariants`
  holds it). **On a PC without a graphics card, do the same**:
  `cargo test --release -p artlux-engine -- --nocapture --test-threads=1`. On a real card the tests can run side by side.
- **No test may count on speed there.** A test that needs a pace must ask `crate::is_software(&gpu.info)` and wait instead,
  as `vprec.rs` does; keep the pace claim for hardware.

**Red with a test named** is an ordinary failure: read it. **Red with an access violation and no test named** was the WARP
crash; if it comes back, look first for a new step or test that has several devices open. How it was found:
[plans/2026-12-22-rc8-session-record.md](../plans/2026-12-22-rc8-session-record.md).
