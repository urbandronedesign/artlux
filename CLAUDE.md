# CLAUDE.md

Entry point for Claude Code **and** human contributors. Orients you, gives the working loop, documents
the plugin architecture (the active migration — not covered in the older docs), and indexes the deep
docs. When a topic has a dedicated doc below, read it rather than reverse-engineering the code.

## What ArtLux is

A GPU-accelerated **addressable-LED pixel-mapping + projection-mapping** desktop app (Electron · React 19
· TypeScript · Vite/electron-vite · WebGPU · react-three-fiber · Rust napi-rs). It maps content
(video / image / camera / Spout / NDI / DMX-in / generative effects / LiDAR tracking) onto stage
**surfaces**, samples per-fixture LED colors on the GPU, and outputs **Art-Net / sACN** via a native Rust
engine — plus **projector** outputs with warp/blend and OpenCV auto-calibration. Also: a timeline NLE,
a project-level state machine, scenes/cues, OSC control, and a 3D simulator.

## Documentation index (read the relevant one before diving in)

| Topic | Doc |
|---|---|
| **How the system fits together (canonical)** | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · zoomable map: [docs/architecture-map.html](docs/architecture-map.html) |
| **Setup / build / test / release + env gotchas** | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) |
| **Two lines: stable `main` + dev `dev` — worktrees, ArtLux Dev (local builds), merging** | [docs/BRANCHES.md](docs/BRANCHES.md) |
| **Installing on a real machine (build PC + venue PC) + the preflight** | [docs/INSTALL.md](docs/INSTALL.md) |
| **The Launcher (separate installer app) + the contracts it depends on** | [docs/LAUNCHER.md](docs/LAUNCHER.md) |
| **Plugin architecture — developer guide** | [docs/PLUGINS.md](docs/PLUGINS.md) |
| **Plugin SDK — API surface + stability policy** | [docs/SDK.md](docs/SDK.md) |
| **Plugin-architecture roadmap + next extraction plan** | [docs/ROADMAP.md](docs/ROADMAP.md) |
| **Unattended self-healing watchdog (crash/hang recovery + OS supervisor)** | [docs/WATCHDOG.md](docs/WATCHDOG.md) |
| **Machine logging (what this install did: config, timings, media, failures)** | [docs/LOGGING.md](docs/LOGGING.md) |
| **Design system — tokens, type, primitives, patterns (READ before adding UI)** | [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) |
| **Doc style — the three tiers and how to pitch each (READ before writing docs)** | [docs/DOC-STYLE.md](docs/DOC-STYLE.md) |
| UI/UX audit history + token-adherence guardrails | [docs/UI-UX-AUDIT.md](docs/UI-UX-AUDIT.md) |
| **Workspace contexts (the editor shell), layout + high-DPI UI scaling** | [docs/WORKSPACE.md](docs/WORKSPACE.md) |
| **Configurable keyboard shortcuts (registry + editor + rebinding)** | [docs/SHORTCUTS.md](docs/SHORTCUTS.md) |
| Surfaces engine (content/mapping model) | [docs/SURFACES.md](docs/SURFACES.md) |
| Outputs / controllers / routing | [docs/OUTPUTS.md](docs/OUTPUTS.md) |
| **DMX fixture library (profiles / personalities) + the generator** | [docs/FIXTURE-LIBRARY.md](docs/FIXTURE-LIBRARY.md) |
| **Encoding a light show — takes, lighting clips, phase spread, precedence** | [docs/LIGHTING-SHOW.md](docs/LIGHTING-SHOW.md) |
| LED map / fixture geometry (pixel fixtures) | [docs/LEDMAP.md](docs/LEDMAP.md) |
| Timeline NLE | [docs/TIMELINE.md](docs/TIMELINE.md) |
| Scenes & cues | [docs/SCENES.md](docs/SCENES.md) |
| **Project state machine (the "Show" graph over scenes)** | [docs/STATE-MACHINE.md](docs/STATE-MACHINE.md) |
| **Per-scene timelines + per-state authoring loop** | [docs/SCENE-TIMELINES.md](docs/SCENE-TIMELINES.md) |
| Effects & palettes (generative content) | [docs/EFFECTS.md](docs/EFFECTS.md) |
| **Text on a surface — typed copy, fonts that travel, motion** | [docs/TEXT.md](docs/TEXT.md) |
| **Baking — pre-rendering a surface to video (non-realtime, MP4 + AAC)** | [docs/BAKE.md](docs/BAKE.md) · plan: [plans/offline-bake.md](plans/offline-bake.md) |
| **Shaders — GPU generative content on a surface** | [docs/SHADERS.md](docs/SHADERS.md) · plan: [plans/shader-plugin.md](plans/shader-plugin.md) |
| **Writing shaders — grids, lines, SDF, Voronoi, noise** | [docs/SHADER-COOKBOOK.md](docs/SHADER-COOKBOOK.md) |
| **Every shader node — ports, defaults and the GLSL it emits (generated)** | [docs/SHADER-NODES.md](docs/SHADER-NODES.md) |
| **ArtLux Interactive: start here — the first ten minutes, the words, from the desk to the room** | [docs/INTERACTIVE-START.md](docs/INTERACTIVE-START.md) |
| **ArtLux Interactive: every node — inputs, outputs, start values, what goes into what (generated)** | [docs/INTERACTIVE-NODES.md](docs/INTERACTIVE-NODES.md) |
| **ArtLux Interactive: make your own node — blocks, three.js code, shaders** | [docs/INTERACTIVE-YOUR-NODES.md](docs/INTERACTIVE-YOUR-NODES.md) |
| **ArtLux Interactive: a living 3D scene — particles, characters, links between things, day and night** | [docs/INTERACTIVE-LIVING-SCENES.md](docs/INTERACTIVE-LIVING-SCENES.md) |
| **ArtLux Interactive: shapes that melt — SDF shapes, cut, bend, skin** | [docs/INTERACTIVE-SHAPES.md](docs/INTERACTIVE-SHAPES.md) |
| **ArtLux Interactive: a land without an edge — mountains, islands, snow, water, a flight** | [docs/INTERACTIVE-WORLDS.md](docs/INTERACTIVE-WORLDS.md) |
| **ArtLux Interactive: slices — one picture cut into parts, on one or several projectors** | [docs/INTERACTIVE-SLICES.md](docs/INTERACTIVE-SLICES.md) |
| **ArtLux Interactive: lights — DMX lamps and moving heads from the library, by Art-Net, sACN or a USB box** | [docs/INTERACTIVE-LIGHTS.md](docs/INTERACTIVE-LIGHTS.md) |
| **ArtLux Interactive: devices — boards with Wi-Fi, sensors, other programs (WebSocket, OSC)** | [docs/INTERACTIVE-DEVICES.md](docs/INTERACTIVE-DEVICES.md) |
| **ArtLux Interactive: people on a floor — try without a sensor, two projectors, zones that do not flicker** | [docs/INTERACTIVE-SENSORS.md](docs/INTERACTIVE-SENSORS.md) |
| **ArtLux Interactive: the chat — say what you want, look at the proposal, accept it** | [docs/INTERACTIVE-CHAT.md](docs/INTERACTIVE-CHAT.md) |
| **ArtLux Interactive: a schedule from a list — what to write, what it asks, what it cannot say** | [docs/INTERACTIVE-SCHEDULE.md](docs/INTERACTIVE-SCHEDULE.md) |
| **ArtLux Interactive: a show of several projects, also from a phone or in the browser of this PC** | [docs/INTERACTIVE-SHOW.md](docs/INTERACTIVE-SHOW.md) |
| **Example projects + written tutorials (state machine)** | [examples/README.md](examples/README.md) |
| Projector calibration (structured light + pose) | [docs/CALIBRATION.md](docs/CALIBRATION.md), [docs/AUTO-ALIGN.md](docs/AUTO-ALIGN.md), [docs/CALIB-OPTIMIZATIONS.md](docs/CALIB-OPTIMIZATIONS.md) |
| NVIDIA hardware warp/blend | [docs/NVWARP.md](docs/NVWARP.md) |
| NDI network video | [docs/NDI.md](docs/NDI.md) |
| Spout (Windows GPU video receive) | [docs/SPOUT.md](docs/SPOUT.md) |
| Syphon (macOS GPU video receive) — the Spout sibling | [docs/SYPHON.md](docs/SYPHON.md) |
| Video codecs (HAP, MP4/WebCodecs) | [docs/CODECS.md](docs/CODECS.md) |
| **AUDIO — the subsystem** (the bed vs a scene's own sound, **two clocks**, ambisonics + HRTF, insert chains, automation, the invariants) | **[docs/AUDIO.md](docs/AUDIO.md)** · hands-on: [examples/audio/tuto/](examples/audio/tuto/README.md) |
| Audio engine (JUCE addon) — build, and **"no sound?"** | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#the-audio-ui-is-all-there-and-nothing-plays--no-sound) |
| OSC control + LiDAR tracking protocol + **OSC tracks (timeline → OSC send, e.g. Arduino)** | [docs/OSC.md](docs/OSC.md), [docs/TRACKING_SYNC.md](docs/TRACKING_SYNC.md), [docs/TRACKING_TAKES.md](docs/TRACKING_TAKES.md) |
| Camera pose tracking (MediaPipe BlazePose) | [docs/MEDIAPIPE.md](docs/MEDIAPIPE.md) |
| **Virtual production — tracked cinema cameras (VIVE Mars / FreeD → the engine)** | [docs/VIRTUAL-PRODUCTION.md](docs/VIRTUAL-PRODUCTION.md) · plan: [plans/virtual-production.md](plans/virtual-production.md) |
| **AI farm — ComfyUI machines behind ComfyQ, dispatched from main (VP6-2); results + provenance into `assets/`** | [docs/AI-FARM.md](docs/AI-FARM.md) |
| Augmenta optical tracking (OSC v2) | [docs/AUGMENTA.md](docs/AUGMENTA.md) |
| **Tablet show-control remote + scheduler + project playlist** | [docs/SHOW-CONTROL.md](docs/SHOW-CONTROL.md) |
| Assets / portable projects | [docs/ASSETS.md](docs/ASSETS.md) |
| **Copying a show BETWEEN projects (state machine, scenes, cues + everything they reach)** | [docs/PROJECT-IMPORT.md](docs/PROJECT-IMPORT.md) |
| Metrics / monitoring | [docs/MONITORING.md](docs/MONITORING.md) |
| **Troubleshooting index — symptom → the page that owns the fix** | [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| Feature overview / user guide | [docs/FEATURES.md](docs/FEATURES.md), [docs/USER_GUIDE.md](docs/USER_GUIDE.md), `docs/user-guide/` |
| Build log (chronological) | [docs/PROGRESS.md](docs/PROGRESS.md), [CHANGELOG.md](CHANGELOG.md) |
| Historical / superseded docs | [docs/archive/](docs/archive/) (pre-Electron `ARCHITECTURE_PLAN`, `UI_REFACTOR`, audio acceptance/plans) |

## THE DOCUMENTATION RULE — a net-new feature ships its usage docs with it

**No net-new feature starts until the usage documentation is current** (owner's rule, 2026-07-29). The
backlog behind it was paid off the same day — [plans/documentation-wiki.md](plans/documentation-wiki.md)
Phases 0–2 — so **the gate is open and nothing is held**. The rule itself stands: write the usage page in
the *same commits* as the feature, and let `npm run verify` say so. **Not covered:** bug fixes, hardening,
and rework of something already shipped *and* already documented.

**Scope is USAGE only.** Engine internals, the SDK, build/release and `plans/` stay repo-only and never
enter the operator-facing docs. `docs/manifest.json` tags every page **`usage` / `hybrid` / `code`**
(counts live in that file — do not transcribe them here; the last hand-written totals were stale within
weeks, and nothing checks a number typed into prose), and the
hybrids — "architecture *&* usage" in one file — carry
`<!-- audience:contributor -->` / `<!-- audience:operator -->` **toggles** at the seam. A toggle switches
everything after it until the next one, so a one-line insert marks a seam and an interleaved page
(STATE-MACHINE alternates seven times) still works. **A page with no markers is entirely operator**,
which is why the `usage` pages need no edit. Contributor slices are **demoted in search, not hidden** —
still true, still findable, never the first answer to an operator.

**How docs stay true in a repo that commits ~2.6×/day — the three rules.** The shell was rebuilt three
times and the guide's *prose* survived all three while every *screenshot* went stale, so write by half-life:
1. **Never hand-write what the source already knows.** Shortcut tables, the effects catalog, OSC addresses
   and settings lists are **generated** into `<!-- generated:x -->` blocks. Chapter 15 is the cautionary
   tale: hand-maintained, edited as recently as 2026-07-28, and *still* documenting a static shortcut list
   that `SHORTCUTS.md` says was replaced. It was not neglected — it was maintained **and still wrong**.
2. **Single-source: mark, don't move.** A hybrid doc's seam is marked **in place** and the search index
   reads it. Never copy usage prose into a second file — two copies drift the first time a feature lands.
   `verify:docs` fails a `hybrid` page that marks no contributor region, because an unmarked hybrid is
   not neutral: it silently declares its whole implementation half to be operator documentation.
3. **Cap the pictures — and know that nothing measures them any more.** ~18 screenshots is a ceiling;
   prefer hand-authored SVG diagrams (shell-independent), because they do not rot when the shell moves.
   **Screenshots are HAND-MADE (owner's decision, 2026-08-07)**, so the automated staleness signal is
   **retired**: `verify:docs` no longer compares a shell hash against `images/captured.json`. The stamp
   was written by `npm run docs:capture`, so with no automated pass to refresh it the check could only
   report "the shell has changed" forever — and a check that fires on every run is one everybody skims
   past, which is worse than not checking. (`scripts/capture-docs.cjs` and its `shell-signature.cjs` are
   still in the tree and still stamp; the check can return in one commit if an automated pass ever does.)

   Two things therefore have **no guard at all**, and you have to carry them yourself:
   - **Staleness.** Assume the guide's images are older than the shell unless someone says otherwise.
     This is a deliberate step back to the situation the stamp was built to fix — a hand-written banner
     nobody remembered to add or remove, which survived three shell generations. It is a knowing trade.
   - **Redaction.** `redactPrivate()` lives inside the harness, so a hand-shot screenshot has none. It
     is what turns the tablet URL into `192.168.0.10:8788`, blanks the PIN, and rewrites the machine's
     own NIC addresses. **A real `192.168.x.x` reached this public repo once** (found and blanked
     2026-08-07; still in two historical blobs). Before committing any hand-made shot, check
     **Preferences ▸ OSC / Tracking** (bind address + the interface chips) and **▸ Show Control**
     (server URL + PIN) by eye.

Corollary for prose you write: describe **verbs and destinations**, never panel coordinates — that is what
let the text survive three shell rewrites.

**Why it is a gate and not a backlog item:** docs written after a feature don't get written here. Wave 3's
gate 2 (*"It is documented"*) was ticked ✅ and then silently re-broken by `473d259`. Three defects were live
in the tree when this rule was written, and each one is now a **check** rather than a memory — that is the
whole point of the gate:

| The defect | What it did | Now guarded by |
|---|---|---|
| chapter 15 documented the *static* shortcut list `SHORTCUTS.md` says was replaced | maintained, and still wrong | a `<!-- generated:keymap -->` block regenerated from `shortcuts/registry.ts` |
| `build-docs-html.cjs`'s hand-kept `PAGES` ended at a file that no longer existed | silently dropped two chapters from the built guide | `PAGES` is read from `docs/manifest.json` |
| `src/main/docs.ts` shipped ARCHITECTURE/DEVELOPMENT/PLUGINS/SDK to venue techs, and the Docs Browser had **no search at all** | contributor pages presented as operator documentation, unfindable | the sidebar is derived from the manifest and filtered on the `code` tag; one shared search index

So the gate is machine-checked (a `verify-docs.cjs` in `npm run verify`), not a tick in a table. **When you
touch a documented behaviour, update its usage page in the same commit.** For *how* a page should read at
each tier, see [docs/DOC-STYLE.md](docs/DOC-STYLE.md).

## Commands & the working loop

```bash
npm install
npm run build:native          # Rust crates → native/*/*.node (gitignored). Also: build:ndi / build:calib / build:nvwarp
npm run build:audio           # JUCE audio engine (native/audio-engine, cmake-js). REQUIRED for sound: plugins/audio
                              # graceful-degrades, so without it the audio UI renders and plays NOTHING, silently.
                              # build:native runs it too but only WARNS on failure; package + CI are strict.
                              # Close the app first — a running Electron locks the .node (LNK1104 → stale addon).
npm run dev                   # electron-vite dev + launch the app (hot-reloads the renderer)
```
- **Check your work (do this — there's no test suite):** `npm run verify` = **invariant guards + doc
  guards + typecheck**. `verify:docs` (`scripts/verify-docs.cjs`) is the documentation half — it holds
  `docs/manifest.json` (the ONE index) against the tree, keeps contributor pages out of the operator's
  in-app sidebar, resolves every doc link, regenerates every `<!-- generated:x -->` block and fails on a
  diff (`npm run docs:gen` rewrites them), and checks that what the guide asserts about the UI — OSC
  addresses, effect names, every `▸ Control` path — still exists in source.
  `verify:invariants` (`scripts/verify-invariants.cjs`) asserts the rules a typechecker cannot see —
  every one encodes a bug we shipped, where the code compiled, the app booted, nothing threw, and the
  symptom was "I can't select my fixtures" or "Art-Net stopped". It reads source, so it is instant,
  and `npm run package` runs it first. **When you fix a bug of that shape, add a check.**
- **Build:** `npm run build` (main + preload + renderer). Needed after adding an HTML entry / dep / native change.
- **Package:** `npm run package` (installers) or `npm run package:dir` (unpacked, fast smoke test).
- **Verify a change in the real app:** run `npm run dev` and exercise it. There is no unit-test runner;
  see DEVELOPMENT.md → Testing for the patterns (throwaway `tsc`-checked scripts for pure logic;
  `--headless --project=<file>` + a `dgram` listener parsing ArtDmx/sACN for output; the LiDAR emitter
  `node scripts/lidar-emitter.cjs` for tracking; CDP `scripts/capture-docs.cjs` for renderer screenshots).

**Loop rules:**
- **Renderer** code hot-reloads. **Main / preload** changes need a **full app restart** (stop dev, kill
  stray `electron`, relaunch).
- **Rebuilding a native `.node` while the app runs fails `EBUSY`** — stop dev + kill `electron` first.
- Native addons **degrade gracefully** when missing/unbuilt (feature disabled + a `[module] unavailable`
  log, never a crash). If a native feature "does nothing," check it built and loaded.
- **A window that must appear is NOT verifiable in dev.** `ready-to-show` does not always fire in a
  packaged build, and `npm run dev` / `electron .` always trigger it — so both pass while the shipped app
  shows nothing. A CDP probe lies too: `ARTLUX_CDP_PORT` forces a paint. Reveal on `ready-to-show` **+
  `did-finish-load` + a backstop timer**, and verify by launching the packaged `ArtLux.exe` with no CDP
  port. This cost a day in v0.19.2 (editor window) and shipped again in v0.25.0 (splash) because the rule
  lived only in DEVELOPMENT.md → Testing. `verify:invariants` now enforces it.
- This repo **commits directly to `main`** (small, scoped commits). **Push/commit only when asked.** Keep
  the tree buildable + typechecking clean. Releases are driven by a `vX.Y.Z` tag (DEVELOPMENT.md → Release).

## Repo layout

```
src/main/            Electron main: lifecycle, windows, native loading, persistence
  transport/         Art-Net/sACN output engine wrapper, sACN, discovery, input, spout/hap managers
  host/              main-side plugin activation (plugins.ts)
src/preload/         contextBridge → the typed `window.artlux` API (contextIsolation ON)
src/renderer/        React UI + the frame-generation loop
  components/        UI (Stage, panels, wizards, timeline/, Simulator3D/, calib/)
    shell/           the context-driven editor shell (WorkspaceShell, ContextRail, ActionBar)
  contexts/          the 9 core workspace contexts + the panels they compose (nav.ts = goToContext)
  state/             EditorStore — what shell panels read instead of props (App still owns the state)
  services/          engine singletons: contentSource, surfaceMedia, timeline, stateMachine,
                     cueBus, dmxSignal, addressing, mediaCache, …
  gpu/               WebGPUMapper (WGSL compute), surfaceFx, effects, palettes
                     (the WebGL fallback GPUMapper + IPixelMapper live in services/, not here)
  projector/         per-surface fullscreen output window (ProjectorApp) + MessagePort bridge
  calib/             projector-calibration logic (structured light, gray code, pose, blend) — see ROADMAP
  host/              renderer-side plugin registries + activation
shared/              protocol.ts (IPC contract + `ArtluxApi` + shared types), frameCodec.ts
native/              Rust/C++ napi crates: output-engine, spout-receiver, hap, calib, ndi, nvwarp
packages/sdk/        @artlux/sdk — internal plugin SDK (subpaths /main, /renderer)
plugins/             first-party plugins: lidar-tracking, ndi
engine/              the NATIVE engine (plans/native-engine.md, E0+): Cargo workspace, wgpu pinned; ON by default on Windows (src/main/engineHost.ts; docs/DEVELOPMENT.md, docs/BRANCHES.md)
docs/                topic docs (see index above)
scripts/             build/copy helpers, doc capture, lidar emitter
```

## ArtLux Interactive (the third app of the suite)

A desktop app of its own for a touch table, pucks and the room around it (screens, LED strips, lamps, boards). It is not a
plugin of Show. **Start with** [plans/artlux-interactive/status.md](plans/artlux-interactive/status.md) and the newest
session record in `plans/`; how it is built: [plans/artlux-interactive/build.md](plans/artlux-interactive/build.md).

- **Where:** `src/interactive/` (main, preload, renderer), `packages/ix-*` (one package for each part, borders checked),
  `tests/interactive/` (the whole app). Pages for its users: `docs/INTERACTIVE-*.md`.
- **Branch:** `dev`, like Show and the Calibrator (`feat/interactive` is frozen since 2027-01-01). Its version is `src/interactive/version.json`; only a tag `interactive-v…`
  builds and publishes it ([own-release.md](plans/artlux-interactive/own-release.md)). Commit, push and tag only when asked.
- **It has tests, unlike Show:** `npm run ix` (types, borders and all tests; run it alone, a speed test fails on a busy PC),
  or `npm run ix <package>`. Then `npm run verify:docs`, `verify:invariants`, `verify:plugins`.
  **Never `node --test` without file paths:** it opens the app on the screen.
- **Run it:** `npm run dev:interactive`, or `npm run build:interactive`.
- **After a change of nodes or skills:** `node packages/ix-code/scripts/node-table.ts`, `node packages/ix-mcp/bin/skills.ts`,
  `npm run docs:gen`. A new node comes with its help patch, pin sentences, skills and page in the same commit.
- **Neutral:** real subjects, places and people stay in the git-ignored `plans/artlux-interactive/scenarios/`.
- `show-lights.js` and `show-gdtf.js` are made from Show's own code. Change Show's file, then make them again.

## Architecture in brief (full detail: docs/ARCHITECTURE.md)

Three processes: **main** (OS access — UDP, fs, `.node` addons), **preload** (`window.artlux` over IPC),
**renderer** (React + the GPU frame loop). Renderer HTML entries: `index.html` (editor + embedded 3D +
timeline), `projector.html` (per-display fullscreen output), plus `docs.html` and `splash.html`.
**There is no `headless.html`** — the `headless.html`/`headless.tsx`/`HeadlessRunner.tsx` fork was
**retired in P6** because it had no plugin host; `--headless` now boots the *same* `index.html` with
`?headless=1` and `App.tsx` gates on it (`main/index.ts`, `App.tsx:145-149`). Headless is a **mode of
the main entry**, not a fourth entry.

- **IPC contract:** `shared/protocol.ts` — `IPC` channel constants, the `ArtluxApi` interface, shared
  types. Imported by all three processes. `.on/.send` = fire-and-forget; `.invoke/.handle` = req/response.
- **Frame pipeline** (`components/Stage.tsx` `tick()`): composite surfaces → per-surface WebGPU sampling
  (strict per-surface UVs) → universe packing (color order + gamma + channels/pixel) → publish over
  `dmx:frame` → main → native output engine.
- **Projector windows** talk to the main window over a **MessagePort** bridge
  (`renderer/projector/bridge.ts`), NOT ipc.
- **The editor shell is context-driven** (canonical: [docs/WORKSPACE.md](docs/WORKSPACE.md)). One
  **workspace context** is active at a time, chosen from the left rail, and it declares the whole
  workbench: browser column, viewport, dock tabs, parameter sections and the action bar. A context is a
  *manifest of panel ids* — it owns no components — so `contextRegistry.extend()` lets a plugin add to,
  or supply the viewport of, a context it does not own. `WorkspaceShell` imports zero panels.
  Panels read state via `useEditor()/useEditorActions()` (`state/EditorStore.tsx`), not props; **App
  still owns all state and every mutation**.
- **The timeline is a DRAWER, not a context.** Eight of the nine contexts name it as their `bottom`; the
  shell keeps it at one fixed tree position, collapsed to a 28px strip, opened per context with `Ctrl+T`.
  That is deliberate and load-bearing: the timeline is wanted *while* you work in a viewport (cutting
  against the 2D stage, recording a lighting take against the 3D rig, authoring a scene's timeline from
  the cue grid), and it also means the element never remounts on a context switch. **Do not add a context
  whose reason for existing is "so that X and the timeline are on screen together".**
- **Persistence** (`main/persistence.ts` + `projectFolder.ts`): `.artlux` JSON projects (portable
  folders with `assets/`); **all asset-path translation lives in main — the renderer always sees absolute
  paths.** Prefs in `userData/artlux-prefs.json`.
- **Domain model** (`renderer/types.ts`): `Surface` (rect + one `SurfaceContent`), `Fixture` (LED layout
  linked to one surface), `Controller` (output device), `Scene`/`Cue`, `Timeline`, `StateMachine`,
  `ProjectorOutput` (+ `ProjectorCalibration`).

## Native modules

Six napi crates in `native/`, loaded in **main** via `process.resourcesPath`-based paths, packaged as
electron-builder `extraResources`, all graceful-degrading:

| Crate | Purpose | Loaded by |
|---|---|---|
| `output-engine` | Art-Net/sACN send thread (pacer, keep-alive, sparse, ArtSync) | `transport/outputManager.ts` |
| `spout-receiver` | Windows Spout video receive | **`@artlux/plugin-spout`** |
| `hap` | HAP video codec decode | **`@artlux/plugin-hap`** |
| `ndi` | NDI network video (receive + send) | **`@artlux/plugin-ndi`** |
| `calib` | OpenCV projector calibration (needs `opencv_world4110.dll`) | `main/calibManager.ts` (→ plugin, see ROADMAP) |
| `nvwarp` | NVIDIA NVAPI scanout warp/blend (Quadro/RTX) | `main/nvwarpManager.ts` |

Toolchain: Rust (rustup, stable) + MSVC on Windows; `calib` additionally needs OpenCV + LLVM (built in a
vcvars64 env — see `scripts/build-calib.ps1`). `.node` files are gitignored.

## Plugin architecture (active migration — guide: docs/PLUGINS.md · roadmap: docs/ROADMAP.md)

The app is being restructured into an **in-process, contribution-based plugin architecture** (VS Code
style), so features become self-contained first-party plugins. Shipped: `plugins/lidar-tracking`
(fully inverted — content source, clip-kind, projector data + GPU-render channel, 3D scene-viz),
`plugins/ndi`, `plugins/calibration` (fully inverted through Stage 3 — engine, host-services,
back-channel, wizards, pose orchestration, projector-panel rendering; App/ProjectorApp import zero
calibration code), `plugins/spout` (Windows Spout receive), `plugins/hap` (HAP video codec — the first
`VideoCodec` contribution), `plugins/mp4` (GPU WebCodecs MP4 decode, **on by default**; `mp4WebCodecs` turns it off), `plugins/mediapipe`
(camera-based BlazePose tracking — a webcam pose *tracking source*, WASM in-renderer; see
[docs/MEDIAPIPE.md](docs/MEDIAPIPE.md)), and `plugins/augmenta` (Augmenta box optical tracking — an OSC v2
*tracking source* sharing the host OSC listener, renderer-only; see [docs/AUGMENTA.md](docs/AUGMENTA.md)),
and `plugins/show-control` (cross-process — an embedded HTTP+SSE server serving a tablet PWA for scene/cue/
transport/state-machine control, a wall-clock scheduler, live Grafana-style metrics, and an unattended
time-of-day multi-project broadcast playlist; adds a `host.show` SDK service + `ProjectData.schedule`; see
[docs/SHOW-CONTROL.md](docs/SHOW-CONTROL.md)).
`.mov`/`.mp4` decode dispatches through `videoCodecRegistry` from surfaces, the timeline, and thumbnails.
The SDK spans content-source, clip-kind, projector (data + GPU + panel), scene-viz, host-services, and
video-codec contributions. `npm run verify:plugins` guards single-identity. Two codecs ship (HAP + MP4);
DXV was considered and **dropped** (2026-07-03) — see ROADMAP.

- **Workspaces:** host app + `@artlux/sdk` (`packages/sdk`, subpaths `/main` + `/renderer`) + `plugins/*`.
- **SDK is internal + UNSTABLE** — no public/versioned API or third-party disk-loading yet.
- **Host wiring:** contribution registries in `src/renderer/host/registries.ts` (content source, clip
  kind, projector channel, settings section, panel); plugin activation in `src/renderer/host/plugins.ts`
  and `src/main/host/plugins.ts`.
- **Generic plugin IPC bridge** in the preload: `pluginInvoke` / `pluginSend` / `pluginOn`, channels
  namespaced `plugin:<ch>` (contextIsolation means plugins can't add named preload methods). Main-side
  plugins get a `ctx.ipc.{handle,on,send}`.

**Conventions when touching / adding plugins (non-negotiable):**
- **Barrel-only imports (this caused a real bug):** host code imports a plugin ONLY through its barrel
  (`@artlux/plugin-x`, or `@artlux/plugin-x/{main,renderer}` for cross-process plugins); the plugin's own
  files import each other **relatively**; set `"sideEffects": false` in the plugin package.json. Mixing
  the package alias with relative imports makes the bundler treat them as two modules and **duplicates
  singletons** (writers hit one instance, readers the empty other). Verify with a unique string marker —
  the singleton must appear once per window bundle (`grep -o "<marker>" out/.../*.js | wc -l`).
- **Core stays core:** persisted project types and enum values used across the app (`SourceType.NDI`/
  `TRACKING`, `ProjectorCalibration`, `SurfaceContent.ndiName`, …) stay in `shared/protocol.ts` /
  `renderer/types.ts`. Only *behavior* moves into the plugin → zero project-file migration.
- **Cross-process plugins** (native in main + UI in renderer, e.g. ndi/calib) use explicit `/main` +
  `/renderer` barrels like the SDK; renderer-only plugins (lidar-tracking) use one barrel. **Calibration
  is the exception**: `/main` + `/playback` + `/authoring`, the last loaded on demand and never
  value-imported by the host (docs/CALIBRATION.md, guarded by `verify:invariants`).
- **Structural edits don't HMR cleanly into open projector windows** — close & reopen them after such
  changes when testing.

## Conventions

**Two kinds of fixture (guarded; canonical: [docs/FIXTURE-LIBRARY.md](docs/FIXTURE-LIBRARY.md)):**
An **LED fixture** (pixel tape, sampled off a surface, Art-Net to an LED node) and a **light fixture**
(a moving head, driven by authored role values, typically USB-DMX) are two devices, not one type with
optional fields.
- **`services/fixtureKind.ts` is the ONLY place that decides which** — the same doctrine as
  `fixtureFootprint`. Never write `f.profileId ?` to ask; use `isLight`/`isPixel`/`lightState`
  (three-way: a `profileId` we cannot resolve is a *light we cannot describe*, not a pixel) or
  `profileOf`. The kind is **derived, never persisted**, so there is no migration.
- **A light's `ledCount` is pinned to 1** on the update funnel. Raising it leaves the head's own DMX
  correct while shifting every fixture patched after it in the canonical pixel buffer.
- **Every fixture inspector section declares `appliesTo: ['fixture.pixel' | 'fixture.light']`** in its
  *registration*, not with a guard in its body — the shell filters on it, and **both** render paths
  must ask `appliesToSelection` (the dock renderer once did not, which made the filter dead).
- **A light is never drawn on the 2D canvas.** `effectivePosObj` derives 3D from the 2D rect when a
  fixture has no `position3D`, so a stray rect there silently teleports a head. Lights are placed and
  positioned in the 3D scene.
- **`Controller.drives` steers auto-patch**, and its fallback chain must keep ending on
  `controllers[0]` — that rung is what makes an unclassified rig patch byte-identically to before.

**Shell + 3D rules (each is enforced by `npm run verify:invariants` — see WORKSPACE.md for the why):**
- **The frame loop is NOT in the UI.** Compositing, GPU sampling, universe packing and putting frames on
  the wire live in `renderer/engine/frameEngine.ts` — a singleton that starts its own rAF when it loads,
  reads no DOM, and imports no React. `App` feeds it one input struct; the `Stage` only lends it a canvas
  to draw the preview into. **Output does not depend on any component being mounted** (headless renders
  `null` and still outputs). Do not put a rAF back in a component, gate a frame on a ref, or send Art-Net
  from a subscriber — all three are guarded. See [plans/engine-decoupling.md](plans/engine-decoupling.md).
- **`Stage` and the single `TimelinePanel`** are passed to the shell as *persistent viewport elements* at
  fixed tree positions and hidden with CSS, never conditionally rendered — for the timeline because two
  instances double its keyboard hook and engine subscription, for the Stage to preserve its zoom/scroll/
  selection. (The Stage half used to be show-critical; it no longer is.)
- **One element, one position.** A persistent viewport named as a context's `bottom` renders there and
  nowhere else; two `TimelinePanel`s double its keyboard hook and engine subscription.
- **THE WORKSPACE IS DOCKABLE BY DEFAULT — the dock tree is what actually renders.** A context's flat
  manifest is *compiled* into a per-context split/tab tree (`services/dockTree.ts` → `DockRenderer`)
  the operator can rearrange, and `ensureTree()` is the single door to it — never read
  `layout.dockTrees[id]` raw. The hand-built browser/viewport/dock/parameters shell is still in
  `WorkspaceShell` as the **fallback path** and both ship for one release; the ways off it are
  *Preferences › Appearance › Dockable workspace* (`layout.dockingOff` — **absence means ON**, the
  key is named for the polarity so the default flip reached installs that had already saved a layout)
  and `localStorage['artlux.docking'] = '0'` per machine. **When you change the shell, check both
  paths** — `appliesTo` filtering was dead under docking for exactly this reason.
- **Docking does not break "one element, one position" — it POSITIONS instead of moving.** The tree
  renders empty `<ViewportSlot>`s and `PersistentLayer` draws the one real element over whichever
  slot wins, by direct style writes. Never `createPortal` (it moves the node, losing a canvas's
  contents), never React state (it would re-render the shell at pointer rate).
  And the dock panes assert their flex in a `useLayoutEffect`, not a `style` prop — a splitter
  writes pixels straight onto them, and React rewrites a property only when its own props change, so a
  declarative style leaves a dragged pane pinned and new space goes to nobody. All guarded; see
  [plans/dockable-workspace.md](plans/dockable-workspace.md) and [docs/WORKSPACE.md](docs/WORKSPACE.md).
- **Switch contexts only via `goToContext()`** (`contexts/nav.ts`). Calling `layoutStore.setContext`
  directly drops the `layoutRev`, and a shipped layout change then silently never reaches an operator
  who already opened that context.
- **Bump `WorkspaceContext.layoutRev`** whenever a context's default `layout` changes meaningfully — a
  banked slice (the operator's own sizes) otherwise wins forever.
- **A fixture in 3D is picked by its BODY, not its LEDs** (`Simulator3D/FixtureBodies.tsx`): one slim
  housing per fixture, drawn behind the LED line, as a single InstancedMesh sharing one unit-cylinder
  geometry — so hundreds of fixtures cost one draw call. A 12mm LED sphere is not a target an operator
  can hit. Selecting a fixture must ALSO clear `selectedModelId` (Simulator3D gates the gizmo on
  `!selectedModelId`), or the click lands with no visible effect.
- **3D picking has a priority rule.** Venue screens are big planes and LEDs are 12mm spheres sitting ON
  them, so a screen is almost always NEARER the camera. Model/plane click handlers therefore YIELD
  (skip `stopPropagation`) when an LED is in the same intersection list, and r3f carries the click
  through — see `Simulator3D/pickPriority.ts`. Also: `InstancedMesh` caches `boundingSphere` from the
  first raycast, so `InstancedLeds` must `computeBoundingSphere()` whenever it rewrites instance
  matrices or fixtures silently stop being selectable.
- **Don't mount a second WebGL/3D scene.** The `scene3d` viewport id is re-exported from the shell, never
  re-declared; the 3D canvas is lazy-but-sticky (mounting it at 0×0 leaves r3f's raycaster dead).

- **Hover/press feedback is a FLOOR, not per-button work.** One `:where()`-wrapped base-layer rule pair
  in `styles/index.css` films every `<button>`/`[role=button]`/`<summary>`/`.pressable` on `:hover` and
  `:active`, composing over whatever the control already is. Don't add `hover:bg-*`/`active:*` just to
  make a control respond — it already does. `.no-press` opts out, `.pressable` opts a non-button in.
  The `:where()` wrapping is what keeps components able to override it; `verify:invariants` guards it.
- **Match the surrounding code:** dense, heavily-commented explaining **why** (not what); the comment
  density in existing files is intentional. ES2022, strict-ish TS, `moduleResolution: "bundler"`.
- The renderer **repaints per-frame during playback** — memoize child panels (`React.memo`) or a native
  `<select>` will drop selections mid-interaction.
- Camera/mic surfaces need the main process to grant the `'media'` permission — see DEVELOPMENT.md if a
  live camera source stays blank.
- Keep commit messages quote-free-ish when authored via PowerShell here-strings (DEVELOPMENT.md gotcha).
