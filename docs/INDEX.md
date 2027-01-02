# Documentation index

Every page, by topic. `npm run verify:docs` fails when a page of `docs/manifest.json` is missing here.
The rules most tasks need: [CLAUDE.md](../CLAUDE.md). The long ones: [CONTRIBUTOR-RULES.md](CONTRIBUTOR-RULES.md).

| Topic | Doc |
|---|---|
| **Contributor rules in full: documentation, plugins, fixtures, shell and 3D** (this index is INDEX.md) | [CONTRIBUTOR-RULES.md](CONTRIBUTOR-RULES.md) |
| **How the system fits together (canonical)** | [docs/ARCHITECTURE.md](ARCHITECTURE.md) · zoomable map: [docs/architecture-map.html](architecture-map.html) |
| **Setup / build / test / release + env gotchas** | [docs/DEVELOPMENT.md](DEVELOPMENT.md) |
| **Two lines: stable `main` + dev `dev` — worktrees, ArtLux Dev (local builds), merging** | [docs/BRANCHES.md](BRANCHES.md) |
| **Installing on a real machine (build PC + venue PC) + the preflight** | [docs/INSTALL.md](INSTALL.md) |
| **The Launcher (separate installer app) + the contracts it depends on** | [docs/LAUNCHER.md](LAUNCHER.md) |
| **Plugin architecture — developer guide** | [docs/PLUGINS.md](PLUGINS.md) |
| **Plugin SDK — API surface + stability policy** | [docs/SDK.md](SDK.md) |
| **Plugin-architecture roadmap + next extraction plan** | [docs/ROADMAP.md](ROADMAP.md) |
| **Unattended self-healing watchdog (crash/hang recovery + OS supervisor)** | [docs/WATCHDOG.md](WATCHDOG.md) |
| **Machine logging (what this install did: config, timings, media, failures)** | [docs/LOGGING.md](LOGGING.md) |
| **Design system — tokens, type, primitives, patterns (READ before adding UI)** | [docs/DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) |
| **Doc style — the three tiers and how to pitch each (READ before writing docs)** | [docs/DOC-STYLE.md](DOC-STYLE.md) |
| UI/UX audit history + token-adherence guardrails | [docs/UI-UX-AUDIT.md](UI-UX-AUDIT.md) |
| **Workspace contexts (the editor shell), layout + high-DPI UI scaling** | [docs/WORKSPACE.md](WORKSPACE.md) |
| **Configurable keyboard shortcuts (registry + editor + rebinding)** | [docs/SHORTCUTS.md](SHORTCUTS.md) |
| Surfaces engine (content/mapping model) | [docs/SURFACES.md](SURFACES.md) |
| Outputs / controllers / routing | [docs/OUTPUTS.md](OUTPUTS.md) |
| **DMX fixture library (profiles / personalities) + the generator** | [docs/FIXTURE-LIBRARY.md](FIXTURE-LIBRARY.md) |
| **Encoding a light show — takes, lighting clips, phase spread, precedence** | [docs/LIGHTING-SHOW.md](LIGHTING-SHOW.md) |
| LED map / fixture geometry (pixel fixtures) | [docs/LEDMAP.md](LEDMAP.md) |
| Timeline NLE | [docs/TIMELINE.md](TIMELINE.md) |
| Scenes & cues | [docs/SCENES.md](SCENES.md) |
| **Project state machine (the "Show" graph over scenes)** | [docs/STATE-MACHINE.md](STATE-MACHINE.md) |
| **Per-scene timelines + per-state authoring loop** | [docs/SCENE-TIMELINES.md](SCENE-TIMELINES.md) |
| Effects & palettes (generative content) | [docs/EFFECTS.md](EFFECTS.md) |
| **Text on a surface — typed copy, fonts that travel, motion** | [docs/TEXT.md](TEXT.md) |
| **Baking — pre-rendering a surface to video (non-realtime, MP4 + AAC)** | [docs/BAKE.md](BAKE.md) · plan: [plans/offline-bake.md](../plans/offline-bake.md) |
| **Shaders — GPU generative content on a surface** | [docs/SHADERS.md](SHADERS.md) · plan: [plans/shader-plugin.md](../plans/shader-plugin.md) |
| **Writing shaders — grids, lines, SDF, Voronoi, noise** | [docs/SHADER-COOKBOOK.md](SHADER-COOKBOOK.md) |
| **Every shader node — ports, defaults and the GLSL it emits (generated)** | [docs/SHADER-NODES.md](SHADER-NODES.md) |
| **ArtLux Interactive: start here — the first ten minutes, the words, from the desk to the room** | [docs/INTERACTIVE-START.md](INTERACTIVE-START.md) |
| **ArtLux Interactive: every node — inputs, outputs, start values, what goes into what (generated)** | [docs/INTERACTIVE-NODES.md](INTERACTIVE-NODES.md) |
| **ArtLux Interactive: make your own node — blocks, three.js code, shaders** | [docs/INTERACTIVE-YOUR-NODES.md](INTERACTIVE-YOUR-NODES.md) |
| **ArtLux Interactive: a living 3D scene — particles, characters, links between things, day and night** | [docs/INTERACTIVE-LIVING-SCENES.md](INTERACTIVE-LIVING-SCENES.md) |
| **ArtLux Interactive: shapes that melt — SDF shapes, cut, bend, skin** | [docs/INTERACTIVE-SHAPES.md](INTERACTIVE-SHAPES.md) |
| **ArtLux Interactive: a land without an edge — mountains, islands, snow, water, a flight** | [docs/INTERACTIVE-WORLDS.md](INTERACTIVE-WORLDS.md) |
| **ArtLux Interactive: slices — one picture cut into parts, on one or several projectors** | [docs/INTERACTIVE-SLICES.md](INTERACTIVE-SLICES.md) |
| **ArtLux Interactive: lights — DMX lamps and moving heads from the library, by Art-Net, sACN or a USB box** | [docs/INTERACTIVE-LIGHTS.md](INTERACTIVE-LIGHTS.md) |
| **ArtLux Interactive: devices — boards with Wi-Fi, sensors, other programs (WebSocket, OSC)** | [docs/INTERACTIVE-DEVICES.md](INTERACTIVE-DEVICES.md) |
| **ArtLux Interactive: people on a floor — try without a sensor, two projectors, zones that do not flicker** | [docs/INTERACTIVE-SENSORS.md](INTERACTIVE-SENSORS.md) |
| **ArtLux Interactive: the chat — say what you want, look at the proposal, accept it** | [docs/INTERACTIVE-CHAT.md](INTERACTIVE-CHAT.md) |
| **ArtLux Interactive: a schedule from a list — what to write, what it asks, what it cannot say** | [docs/INTERACTIVE-SCHEDULE.md](INTERACTIVE-SCHEDULE.md) |
| **ArtLux Interactive: a show of several projects, also from a phone or in the browser of this PC** | [docs/INTERACTIVE-SHOW.md](INTERACTIVE-SHOW.md) |
| **Example projects + written tutorials (state machine)** | [examples/README.md](../examples/README.md) |
| Projector calibration (structured light + pose) | [docs/CALIBRATION.md](CALIBRATION.md), [docs/AUTO-ALIGN.md](AUTO-ALIGN.md), [docs/CALIB-OPTIMIZATIONS.md](CALIB-OPTIMIZATIONS.md) |
| NVIDIA hardware warp/blend | [docs/NVWARP.md](NVWARP.md) |
| NDI network video | [docs/NDI.md](NDI.md) |
| Spout (Windows GPU video receive) | [docs/SPOUT.md](SPOUT.md) |
| Syphon (macOS GPU video receive) — the Spout sibling | [docs/SYPHON.md](SYPHON.md) |
| Video codecs (HAP, MP4/WebCodecs) | [docs/CODECS.md](CODECS.md) |
| **AUDIO — the subsystem** (the bed vs a scene's own sound, **two clocks**, ambisonics + HRTF, insert chains, automation, the invariants) | **[docs/AUDIO.md](AUDIO.md)** · hands-on: [examples/audio/tuto/](../examples/audio/tuto/README.md) |
| Audio engine (JUCE addon) — build, and **"no sound?"** | [docs/DEVELOPMENT.md](DEVELOPMENT.md#the-audio-ui-is-all-there-and-nothing-plays--no-sound) |
| OSC control + LiDAR tracking protocol + **OSC tracks (timeline → OSC send, e.g. Arduino)** | [docs/OSC.md](OSC.md), [docs/TRACKING_SYNC.md](TRACKING_SYNC.md), [docs/TRACKING_TAKES.md](TRACKING_TAKES.md) |
| Camera pose tracking (MediaPipe BlazePose) | [docs/MEDIAPIPE.md](MEDIAPIPE.md) |
| **Virtual production — tracked cinema cameras (VIVE Mars / FreeD → the engine)** | [docs/VIRTUAL-PRODUCTION.md](VIRTUAL-PRODUCTION.md) · plan: [plans/virtual-production.md](../plans/virtual-production.md) |
| **AI farm — ComfyUI machines behind ComfyQ, dispatched from main (VP6-2); results + provenance into `assets/`** | [docs/AI-FARM.md](AI-FARM.md) |
| **Assistant — an AI chat program on this PC reads the open project (MCP)** | [docs/ASSISTANT.md](ASSISTANT.md) |
| Augmenta optical tracking (OSC v2) | [docs/AUGMENTA.md](AUGMENTA.md) |
| **Tablet show-control remote + scheduler + project playlist** | [docs/SHOW-CONTROL.md](SHOW-CONTROL.md) |
| Assets / portable projects | [docs/ASSETS.md](ASSETS.md) |
| **Copying a show BETWEEN projects (state machine, scenes, cues + everything they reach)** | [docs/PROJECT-IMPORT.md](PROJECT-IMPORT.md) |
| Metrics / monitoring | [docs/MONITORING.md](MONITORING.md) |
| **Troubleshooting index — symptom → the page that owns the fix** | [docs/TROUBLESHOOTING.md](TROUBLESHOOTING.md) |
| Feature overview / user guide | [docs/FEATURES.md](FEATURES.md), [docs/USER_GUIDE.md](USER_GUIDE.md), `docs/user-guide/` |
| Build log (chronological) | [docs/PROGRESS.md](PROGRESS.md), [CHANGELOG.md](../CHANGELOG.md) |
| Historical / superseded docs | [docs/archive/](archive/) (pre-Electron `ARCHITECTURE_PLAN`, `UI_REFACTOR`, audio acceptance/plans) |
