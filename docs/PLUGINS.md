# ArtLux — Plugin architecture (developer guide)

How the in-process plugin system works and how to build a plugin. For the forward-looking plan +
backlog (and the calibration extraction) see [ROADMAP.md](ROADMAP.md); for the big picture see
[ARCHITECTURE.md](ARCHITECTURE.md).

> **Status: internal + UNSTABLE.** The SDK has no public/versioned API and there is no third-party
> disk-loading. Everything here is for **first-party, in-tree** plugins and will change as the
> migration proceeds.

## Why

Features were wired by direct import across `App.tsx`, `contentSource.ts`, `ipc.ts`, the preload, etc.
The plugin architecture makes a feature a **self-contained package** that *registers contributions*
into the host instead of the host reaching into it — VS-Code style. **Ten plugins ship today:**
`plugins/lidar-tracking` (fully inverted — content source, clip-kind, projector data + GPU render,
3D scene-viz), `plugins/ndi`, `plugins/calibration` (fully inverted through Stage 3 — engine,
host-services, back-channel, wizards *are* the calib-context viewport, pose orchestration), `plugins/spout`,
`plugins/hap` (the first `VideoCodec` contribution), `plugins/mp4` (GPU WebCodecs, **on by default** — `mp4WebCodecs` absent ⇒ true — turn it off in Preferences › Video),
`plugins/mediapipe` (camera BlazePose pose tracking — a renderer-only tracking source, WASM in-renderer;
see [MEDIAPIPE.md](MEDIAPIPE.md)), `plugins/augmenta` (Augmenta OSC-v2 optical tracking, sharing the host
OSC listener; see [AUGMENTA.md](AUGMENTA.md)), `plugins/audio` (the JUCE sound engine — an
`automationTarget` provider + `boot` probe; see [AUDIO.md](AUDIO.md)), and `plugins/show-control`
(cross-process: an embedded HTTP+SSE tablet remote + scheduler + broadcast playlist; adds a `host.show`
service; see [SHOW-CONTROL.md](SHOW-CONTROL.md)). Two goals: shrink the core, and let features own their
main + renderer + IPC in one place.

## Layout

```
packages/tracking/       @artlux/tracking — pure tracking code (OSC reading, blobs, people, smoothing, takes), shared
                         with ArtLux Interactive. State is handed in; Show's lives in plugins/lidar-tracking.
                         `npm run test:tracking`: every number as before the move
packages/sdk/            @artlux/sdk — the (unstable) SDK: shared types + contribution contracts
  src/index.ts           platform-neutral types (OscMessage, PluginManifest, …)
  src/main.ts            @artlux/sdk/main — main-process contracts (MainPluginContext.ipc, MainPlugin)
  src/renderer.ts        @artlux/sdk/renderer — renderer contracts (registries, RendererPluginContext)
plugins/<name>/          a first-party plugin (workspace package)
src/renderer/host/       renderer host: registries.ts (contribution registries) + plugins.ts (activation)
src/main/host/           main host: plugins.ts (activation + the generic ipc context)
src/preload/index.ts     the generic plugin IPC bridge: pluginInvoke / pluginSend / pluginOn
```

Workspaces are declared in the root `package.json` (`"workspaces": ["packages/*", "plugins/*"]`). Each
package is aliased in **all three** electron-vite targets (`electron.vite.config.ts`) + `tsconfig.json`
`paths`, so imports resolve to source with no build step.

## Core concepts

### The SDK is contracts, the host owns the instances

`@artlux/sdk` defines **interfaces** (contribution shapes, registry shapes, the plugin context). The
**host** owns the concrete registry singletons (`src/renderer/host/registries.ts`) and builds the
context passed to each plugin's `activate()`. The SDK contribution interfaces are **generic** over the
host domain types (e.g. `ContentSourceProvider<Content>`), so the runtime dependency direction stays
clean (plugin → sdk only; the plugin never imports host modules for types beyond a thin transitional
`@/types`).

### Contribution registries (renderer)

`src/renderer/host/registries.ts` exposes the contribution singletons. **Not all are consumed yet** — the table is
honest about what's wired end-to-end today:

| Registry | Contract (`@artlux/sdk/renderer`) | Wired today? |
|---|---|---|
| `contentSourceRegistry` | `ContentSourceProvider` (`type`, `acquire?`, `release?`, `getDrawable`, `getAspect?`, `editor?`, `pickerButton?`) | ✅ NDI + LiDAR TRACKING. The compositor's `getDrawable`/`acquire`/`release` default-arm dispatches unknown `content.type` through it; `ContentEditor` renders `provider.editor`. |
| `clipKindRegistry` | `ClipKindContribution` (`kind`, `preWarm?`, `excludeFromProgram?`, `skipVideoSync?`) | ✅ LiDAR registers `tracking`; `timeline.ts` reads the registry instead of `kind === 'tracking'` literals. |
| `projectorChannelRegistry` | `ProjectorChannel` (`channel`, `appliesTo?`, `subscribe?`, `build?`, `throttleMs?`, `apply?` + the GPU-render trio `projectorSourceSize?`, `renderSource?`, `onConfig?`) | ✅ LiDAR. Two halves: **data** (`build`→`{t:'pluginData'}` bridge→`apply`) and **GPU render** (host `drawComposited` calls `renderSource` — see Projector contributions below). |
| `sceneVizRegistry` | `SceneVizContribution` (`id`, `enabled?(scene3D)`, `Component` — props `scene3D`, `htmlPosition`) | ✅ LiDAR `TrackingViz`. `Simulator3D` maps the registry inside its R3F `<Canvas>` instead of importing the component. |
| `projectorPanelRegistry` | `ProjectorPanelContribution` (`id`, `Component: {ctx: ProjectorPanelContext, size}`) | ✅ calibration `CalibProjector` (pattern / crosshair / render-from-projector). `ProjectorApp` mounts every registered panel over its base canvas + fans the message stream to them. |
| `settingsSectionRegistry` | `SettingsSection` (`id`, `title`, `Component`, `defaults`) | ⏳ scaffolded, unused. No clean first consumer yet: the obvious candidate (OSC receive settings) is **shared core infra** — the OSC listener drives both external control and LiDAR tracking — so it stays core (see Core stays core). |
| `panelRegistry` | `PanelContribution` (`id`, `mount`, `menuAction?`, `title?`, `icon?`, `appliesTo?`, `grow?`, `bare?`, `HeaderActions?`, `Component`) | ✅ LiDAR/MediaPipe/Augmenta/show-control modals **and every core shell panel**. `mount` is now `'modal' | 'browser' | 'inspector' | 'dock' | 'viewport'`: modals are global (menu-toggled), the other four are placed by whichever `WorkspaceContext` names the panel id. |
| `contextRegistry` | `WorkspaceContext` (`id`, `title`, `shortTitle?`, `icon`, `cluster`, `order`, `viewport`, `browser?`, `dock?`, `inspector?`, `actions?`, `layout?`, `hint?`) | ✅ core registers 11 contexts in `src/renderer/contexts/index.tsx`. A context is a **manifest of panel ids** — it owns no components — so `extend(id, {browser, dock, inspector, actions})` lets a plugin add itself to a workbench it does not own (the three tracking plugins → `tracking`). Extends queue if the target hasn't registered yet. |
| `smTriggerRegistry` | `SmTriggerContribution` (`source`, `label`, `fires(params, ctx)`, `describe?`, `explain?`) | ✅ LiDAR registers `lidar.zone` — the state machine calls `fires()` once per frame per candidate edge to drive a transition from a trigger zone / combination. See [STATE-MACHINE.md](STATE-MACHINE.md) + [TRACKING_SYNC.md](TRACKING_SYNC.md). |
| `videoCodecRegistry` | `VideoCodecContribution` (`id`, `canDecode`, `probe`/`probed`, `aspect`, `openSurface`/`decode` — **keyed by file path** so N consumers of one file share one decoder) | ✅ HAP + MP4. Surfaces, the timeline, and thumbnails dispatch `.mov`/`.mp4` through the registry. See [CODECS.md](CODECS.md). |
| `automationTargetRegistry` | `AutomationTargetProvider` (`namespaces` — the path heads it owns — + everything automatable right now, for the target picker) | ✅ audio owns `['audio']`; core owns `['surfaces','fixtures','globalBrightness']`. One owner per path head, so an audio lane is the *same object* as any other automation lane. See [AUDIO.md](AUDIO.md). |
| `assistantToolRegistry` | `AssistantTool` (`name`, `title`, `description`, `inputSchema`, `run`) | ✅ core registers the four tools of the project (`src/renderer/assistant/`); the assistant plugin serves them. See [ASSISTANT.md](ASSISTANT.md). |

A plugin's renderer `activate(ctx)` registers into these via the context (`ctx.contentSources`,
`ctx.clipKinds`, `ctx.projectorChannels`, `ctx.sceneViz`, `ctx.projectorPanels`, `ctx.settings`,
`ctx.panels`, `ctx.contexts`).

### The generic plugin IPC bridge

contextIsolation means a plugin can't add named methods to `window.artlux`. So the preload exposes three
generic forwarders, and channels are namespaced `plugin:<channel>`:

```ts
// src/preload/index.ts
pluginInvoke(channel, ...args)  // → ipcRenderer.invoke('plugin:'+channel, ...)   (request/response)
pluginSend(channel, ...args)    // → ipcRenderer.send('plugin:'+channel, ...)      (fire-and-forget)
pluginOn(channel, cb)           // → ipcRenderer.on('plugin:'+channel, cb) → unsubscribe
```

On the **main** side, a plugin's `activate(ctx)` gets `ctx.ipc` with the mirror:

```ts
// @artlux/sdk/main → MainPluginIpc
ipc.handle(channel, handler)  // ipcMain.handle('plugin:'+channel, …)   — invoke/discovery
ipc.on(channel, handler)      // ipcMain.on('plugin:'+channel, …)       — configure/control
ipc.send(channel, ...args)    // getWindow().webContents.send('plugin:'+channel, …) — frame/event push
```

`pluginOn` supports multiple subscribers, and delivery preserves the caller's argument shape (batch a
firehose into one arg — e.g. NDI pushes a whole frame, LiDAR taps OSC batches).

> The first cut had an OSC-shaped `MainTransport` (`push: OscMessage[]`). NDI (binary frames +
> request/response discovery) didn't fit it — that's why the general `ipc.{handle,on,send}` exists.

### Projector contributions (`ProjectorChannel`)

Projector output windows are separate renderer windows linked to the main window by a **MessagePort**,
not IPC (`src/renderer/projector/bridge.ts`). A plugin drives per-output behavior through a single
`ProjectorChannel`, registered in **both** windows (the host calls whichever half applies to the window
it's in). It has two independent halves — use either or both:

- **Data half** (producer in main → consumer in projector). The main window's generic producer loop
  (`App.tsx`) watches every channel: `subscribe(onChange)` fires → `build()` returns a payload → the
  host sends a generic `{ t:'pluginData', channel, payload }` over the port (throttled by `throttleMs`,
  gated per surface by `appliesTo`). The projector window's consumer applies it via `apply(payload)`.
  This replaced the old hardcoded `{ t:'tracking' }` bridge message — the core bridge is now content-
  agnostic. (LiDAR streams blob snapshots this way.)
- **GPU-render half** (consumer in projector). A channel can also render its content straight into the
  projector's WebGL pipeline. Per frame, `ProjectorApp` finds a channel with `renderSource` whose
  `appliesTo(surface)` holds, asks `projectorSourceSize(surface)` (null → fall through to the host's
  default draw), then calls `ProjectorGL.drawComposited(w, h, composite, opts)`: the host binds + sizes
  a **source framebuffer**, the plugin's `renderSource(gl, surface, host)` composites into it with raw
  WebGL, and the host warps the result through its corner-pin / soft-edge / gamma stage. The plugin gets
  only what it needs via `ProjectorRenderHost` (`timeMs`, `getLayerDrawable(id)`) — no host-service
  import. `onConfig(surface, render)` delivers per-output config on each `config` message (LiDAR reads
  `trackingSmoothing`/`trackingPredictMs`). (LiDAR composites bg + trails + blob discs + `#id` overlay
  in `plugins/lidar-tracking/src/trackingProjector.ts`; the host's `ProjectorGL`/`ProjectorApp` no
  longer import the plugin.)

> **Per-GL-context resources.** Each projector window owns its own WebGL context, so a plugin that keeps
> textures/programs for `renderSource` must key them by the `gl` it's handed (LiDAR uses a
> `WeakMap<WebGLRenderingContext, …>`) — a single module-level handle would be shared across contexts and
> crash the GPU process.

A third seam — the **`ProjectorPanelContribution`** (`ctx.projectorPanels`) — is for content that isn't a
source-texture-to-warp: a plugin contributes a full-window **React** overlay the projector window mounts
over its base canvas, with a bidirectional `ProjectorPanelContext` = `{ onMessage, send, setRenderSource }`
(the projector's MessagePort bridge) + a reactive `size`. `setRenderSource(canvas)` lets a panel that draws
the **whole** output offer its canvas as the window's picture, so the host can put it through the base
warp stage instead of leaving it on top as an opaque overlay — that is how a calibrated output stays
nudgeable with the ordinary warp handles. The host reads it only while a residual warp exists, so the
un-warped case still costs nothing; pass `null` to withdraw. `ProjectorApp` mounts every registered panel and fans the
main→projector message stream to them; the panel owns its own React tree, input, and back-channel acks.
Calibration uses it (`CalibProjector.tsx`) for the structured-light pattern (raw pixel-exact 2D canvas,
**bypassing** the GL warp), the pose crosshair (pointer/key capture → `calibCrosshair`/`calibConfirm`), and
render-from-projector 3D. With this, `ProjectorApp`/`ProjectorGL` import **no** plugin — the projector
window is fully generic.

### Activation

- **Renderer:** `src/renderer/host/plugins.ts` holds `const FIRST_PARTY = [lidarTracking, ndi,
  calibration, spout, hap, mp4, mediapipe, augmenta, showControl, audio]` (**10**) and
  `activateRendererPlugins(window, hostServices?)`. It builds `RendererPluginContext` — the **eleven
  contribution registries** + `ipc` + `onPlayhead` + `onRenderStats` + `host` (host-services) — and calls
  each plugin's `activate(ctx)`. The context is activated **once per window**:
  - `App.tsx` (main editor window) calls `activateRendererPlugins('main', pluginHost)` — `pluginHost`
    is the real `RendererHostServices` (see Host services below). A stable object whose methods delegate
    to live refs, so a plugin captures it once yet always sees current state.
  - each **projector output window** (`ProjectorApp`) calls `activateRendererPlugins('projector')`,
    which uses the inert `NOOP_HOST` (no editor state there) so a channel's `apply()` (data) and
    `renderSource()` (GPU) still run. `ctx.window` tells a plugin which side it's on. Idempotent per window.
- **UI halves (E5/W5):** a plugin can ship a second renderer entry, `@artlux/plugin-x/ui` (`src/ui.ts`,
  exported in its `package.json`). It exports a `RendererPluginUi`, whose `activateUi(ctx)` registers
  only contributions that draw: `ctx.contentSourceUi` (a source type's settings fragment), `ctx.panels`
  (panels; mark one `detachable: true` and it may open in its own window — Trigger Zones, the OSC,
  Augmenta and Pose monitors) and `ctx.settings` (Preferences sections). A detachable panel, and the
  Preferences section of a plugin that has a UI half, are registered from the UI half only. `ctx.ipc`
  reaches the plugin's main half from any window (Audio's device setup, Show Control's LAN address).
  - **One list, every window.** `src/renderer/host/pluginUi.ts` lists the UI halves (Augmenta,
    MediaPipe, LiDAR, NDI, Spout, Syphon, Text, Shader). `activateRendererPlugins` runs that list
    first, and a **panel window** (`panel.tsx`) runs *only* that list. No plugin runtime activates
    there: a panel window has no receivers, engines or drawables of its own.
  - **What only the runtime knows travels through `live`.** The runtime publishes it in `activate()`
    (`ctx.live.stream('spout.status', …)`); the UI half keeps `ctx.live` (a plugin-local `uiLink.ts`)
    and reads it with the SDK's `useLiveValue`. In the editor that is a local subscription to the same
    stream; in a panel window it crosses the live channel. Names are `<plugin id>.<name>`, enforced.
    Examples: `spout.status` / `syphon.status` (the receiver's verdict), `text.fontState` (an imported
    face's load state), `shader.compile` and `shader.gpu` (the editor's GL context),
    `lidar-tracking.zoneView` (occupancy, blobs and people, one frame per frame while a map is on
    screen), `mediapipe.monitor` (the pose engine's status), and the shader panels' `shader.check`
    (a compile verdict — never the program), `shader.library` / `shader.subpatches` and
    `shader.librarySave` (named by SURFACE: the editor reads its content and live values itself).
  - **Every name a UI half asks for must be one its runtime publishes** (`verify:invariants` reads
    both sides): a name nobody registered fails silently at run time — a subscription that never
    answers, a compile that never compiles.
  - **A runtime module whose name does not say "runtime"** (`shaderParams.ts` with its live overrides,
    `libraryClient.ts`, LiDAR's `zones.ts` / `people.ts`) is banned from the panel window by path. Split
    the pure part out (`shaderInputs.ts`, `libraryTypes.ts`) rather than import it.
  - **What the host knows travels through `ctx.host`** (`PluginUiHost`: `settings`, `scene3D` read and
    patch, `ui.menuAction`). In the editor it is the host's own services; in a panel window it reads the
    replica and sends every write to the editor (`live/uiHostRemote.ts` → the `host.scene3DPatch` /
    `host.menuAction` calls). A UI panel never uses the host its runtime captured in `activate()`.
  - **A same-window handle** (a `MediaStream`) cannot cross windows. The runtime may hand its UI half a
    getter through `uiLink.ts` (the Pose Monitor's picture); in a panel window nothing sets it, and the
    panel says where the thing is instead of opening a second one.
  - **OSC** reaches any window that listens: each `onOscMessage` listener taps main (`IPC.OSC_TAP`), so
    a monitor in a panel window sees the wire itself, and costs nothing once closed.
  - **So the UI half must reach nothing that runs.** It reads the content it is handed and talks to its
    main half (`pluginInvoke`); NDI's discovery was moved out of `ndiReceiver.ts` into
    `ndiDiscovery.ts` for exactly this. `verify:invariants` bundles the panel window and refuses a UI
    half that reaches the plugin's activation, a barrel, or a module named for runtime work.
  - **Register the fragment once**, in the UI half. A plugin with a UI half may not also put `editor:`
    on its runtime provider; the check fails if it does. (The provider's `editor` is still read, after
    the UI registry, for a plugin that has none; a panel window then says the source is set up in the
    editor.) Constants the fragment shares with the runtime go in a file of their own
    (`textDefaults.ts`, `shaderDefaults.ts`), never imported from the drawable.
- **Main:** `src/main/host/plugins.ts` holds `FIRST_PARTY = [ndi, calibration, spout, hap, showControl,
  audio]` (**6** — the plugins with a native/main half) and `activateMainPlugins(getWindow)`, called from
  `registerIpc()` in `ipc.ts`. It builds `MainPluginContext` (the `ipc` handle bound to the active window)
  and activates each. (`lidar-tracking`, `mp4`, `mediapipe`, `augmenta` are renderer-only — e.g. LiDAR/
  Augmenta OSC ingestion taps the core `window.artlux.onOscMessage`, so they need no main plugin.)

### Host services (`ctx.host`)

Contribution registries cover content/clip/projector/scene-viz, but a **feature** plugin (calibration)
also needs to reach core app state. `RendererPluginContext.host: RendererHostServices` is that surface
— generic in the SDK, concrete in the host:

- `projectorOutputs` — `get(id)` / `list()` / `patch(id, partial)` / `subscribe(cb)` over `ProjectorOutput`.
- `scene3D` — `get()` / `patch(partial)` / `subscribe(cb)` over the 3D scene (replaced the old `getScene3D()`).
- `projectors` — `send(surfaceId, msg)` (main→projector) + `onMessage(cb)` (the projector→main
  **back-channel**, tagged by surface).

`App.tsx` builds one **stable** `pluginHost` (a `useMemo([])`) whose methods delegate to live refs +
subscriber `Set`s, so a plugin can capture it at activation yet always read current state; projector
windows get the inert `NOOP_HOST`. First consumers: the calibration renderer plugin taps
`projectors.onMessage` for structured-light `patternShown` (was hardcoded in `App`); LiDAR reads
`scene3D.get()`. The remaining `patch`/`send` land for the calibration wizard move (ROADMAP → Stage 2b).

### Core stays core

Persisted project types and cross-app enum values **do not move** into plugins:
`SourceType.NDI`/`TRACKING`, `ProjectorCalibration`, `SurfaceContent.ndiName`, etc. stay in
`shared/protocol.ts` / `renderer/types.ts`. Only *behavior* moves → **zero project-file migration**
(existing `.artlux` projects load unchanged). Transient RPC payloads (e.g. NDI frame types) move into
the plugin.

## The barrel rule (non-negotiable — this caused a real bug)

Host code imports a plugin **only through its barrel**; the plugin's own files import each other
**relatively**; the plugin `package.json` sets `"sideEffects": false`.

Why: if host code deep-imports `@artlux/plugin-x/foo` via the package alias while the plugin's internals
import `./foo` relatively, the bundler treats them as **two modules** and duplicates any singleton —
writers hit one instance, readers the empty other. (Symptom we hit: the LiDAR 3D view showed blobs but
the projector got none, because `App`'s snapshot bridge and the OSC-tap `trackingStore` were two copies.)

- **Renderer-only plugin** (lidar-tracking): one barrel, `src/index.ts` (`export * as trackingStore from
  './trackingStore'`, …). Host imports `{ trackingStore } from '@artlux/plugin-lidar-tracking'`.
- **Cross-process plugin** (ndi, calib): explicit `/main` + `/renderer` barrels (like the SDK), so a
  main bundle never pulls renderer code and vice-versa. Host imports `@artlux/plugin-ndi/main` /
  `@artlux/plugin-ndi/renderer`.
- **Calibration has THREE barrels** (2026-10-25): `/main`, `/playback` and `/authoring`. `/authoring`
  is loaded on demand — the host may only `import type` from it and reaches its values through the
  loader `/playback` exports — because it is the half ArtLux Show will not ship. See
  [CALIBRATION.md ▸ How it works](CALIBRATION.md#how-it-works-architecture).

**Verify single identity** after wiring, with the automated harness:
```bash
npm run build && npm run verify:plugins
```
`scripts/verify-plugins.cjs` greps the built bundles for a per-plugin marker (a string literal unique to
one singleton module) and asserts it lives in **exactly one renderer chunk** (a marker in 2+ chunks =
a duplicated module) / occurs **once** in the single main bundle. It exits non-zero on any violation, so
it doubles as a CI/pre-commit gate. When you add a plugin, add a marker to the `CHECKS` array. To check
by hand, the same idea: `grep -o "tracking] subscriber" out/renderer/assets/*.js | wc -l` → expect 1.

## Anatomy of a cross-process plugin (`plugins/ndi`)

```
plugins/ndi/
  package.json          name @artlux/plugin-ndi, "sideEffects": false, exports ./main + ./renderer
  src/
    types.ts            NDI-domain types (moved out of shared/protocol)
    ndiManager.ts       native calib/NDI addon wrapper (node) — loaded via process.resourcesPath
    ndiReceiver.ts      renderer receiver — talks over pluginInvoke/Send/On
    ndiContentSource.ts the ContentSourceProvider (refcounted receiver + editor)
    NdiEditor.tsx       the inspector fragment (discovery via the plugin bridge)
    plugin.main.ts      export const plugin: MainPlugin — registers IPC via ctx.ipc.{handle,on,send}
    plugin.renderer.ts  export const plugin: RendererPlugin — registers the content source
    main.ts             barrel: export * as ndiManager + export { plugin } from './plugin.main'
    renderer.ts         barrel: export { plugin } from './plugin.renderer'
```

`plugin.main.ts` (shape):
```ts
export const plugin: MainPlugin = {
  manifest: { id: 'ndi', name: 'NDI', version: '0.0.0' },
  activate(ctx) {
    ctx.ipc.handle('ndi:available', () => ndi.available());
    ctx.ipc.handle('ndi:list', () => ndi.listSources());
    ctx.ipc.on('ndi:configure', (cfg) => { /* start/stop recv; push frames via ctx.ipc.send('ndi:frame', f) */ });
    ctx.ipc.on('ndi:send-configure', (cfg) => { /* … */ });
    ctx.ipc.on('ndi:send-frame', (id, w, h, data) => { /* … */ });
  },
  deactivate() { ndi.stopAllSenders(); ndi.stopRecv(); },
};
```

`plugin.renderer.ts` (shape):
```ts
export const plugin: RendererPlugin = {
  manifest: { id: 'ndi', name: 'NDI', version: '0.0.0' },
  activate(ctx) { ctx.contentSources.register(ndiContentSource as ContentSourceProvider); },
};
```

The renderer-only `lidar-tracking` plugin is the simpler template (one barrel, no `/main`; its OSC
ingestion taps the core `window.artlux.onOscMessage` since OSC stays a core transport).

## Adding a new plugin — checklist

1. `mkdir plugins/<name>/src`; add `package.json` (`name @artlux/plugin-<name>`, `"type":"module"`,
   `"sideEffects": false`, `exports` for `./main`/`./renderer` if cross-process, dep `"@artlux/sdk":"*"`).
2. Add the alias in **`electron.vite.config.ts`** (`sdkAliases`) and **`tsconfig.json`** `paths`
   (bare barrel for renderer-only; `/main` + `/renderer` for cross-process).
3. Write the plugin: modules (relative imports internally), the barrel(s), and `plugin.main.ts` /
   `plugin.renderer.ts` exporting a `MainPlugin` / `RendererPlugin`.
4. Register it in the host activation list(s): `FIRST_PARTY` in `src/renderer/host/plugins.ts` and/or
   `src/main/host/plugins.ts`.
5. Invert the seam in core: route the host's dispatch through the relevant registry (content source) or
   the plugin bridge (main IPC); delete the core code that moved. Keep persisted types core.
6. **Run `npm install`** — new workspace packages must land in `package-lock.json` or CI's `npm ci`
   (and electron-builder's workspace detection) fail (see [DEVELOPMENT.md](DEVELOPMENT.md) → release
   gotchas).
7. Verify: `npm run build` + `npx tsc -p tsconfig.json --noEmit` + `npm run verify:plugins` (add your
   plugin's marker to its `CHECKS`) + run the app (`npm run dev`) and exercise the feature.

## Gotchas

- **Barrel / single identity** — see above. The #1 source of "writes go nowhere" bugs.
- **`npm install` after adding a workspace package** — the lockfile must include it; otherwise CI
  (`npm ci`) and electron-builder both fail. This broke a release once.
- **Structural import edits don't HMR cleanly into an already-open projector window** — close & reopen
  projector outputs after such changes when testing.
- **Main/preload changes need a full app restart** (only the renderer hot-reloads).
- **Tailwind must scan `plugins/`** — `tailwind.config.js` `content` includes `./plugins/**/*.{ts,tsx}`.
  When you move UI into a plugin, any Tailwind class used ONLY in a plugin file is otherwise never
  generated, so that element renders unstyled/sizeless (a calibration wizard's `w-[340px]` was dropped
  → the panel lost its width and sprawled over the camera preview — looked like a z-order bug, wasn't).
  After moving plugin UI, confirm a plugin-unique arbitrary class appears in `out/renderer/assets/*.css`.

## Not yet (see ROADMAP.md)

- `settingsSection` still has **no consumer** — its natural candidate is shared core infra (OSC
  settings), so it waits for a host-services surface rather than being force-fit. (`panel` no longer
  belongs on this list: core registers the two take docks through it, and the calibration and
  show-control plugins register their own.)
- **The Tracking Takes panel is host-registered, and should not be.** The recorder is the lidar
  plugin's, but the finished take is committed into `Timeline.trackingTakes`, and `RendererHostServices`
  has no way to write a timeline. Until a `host.takes` service exists (the shape `host.show` already
  set), `src/renderer/contexts/panels/takes.tsx` stays core and imports the plugin barrel — the same
  transitional arrangement `TakesBin` had.
- **Calibration is fully inverted (Stage 1 → 3).** Engine + logic + host-services + back-channel; wizard
  UIs co-located; write path via `calibHost.ts`; pose-pairing orchestration in `calibWorkspace.ts`; and
  the projector-side rendering (pattern / crosshair / render-from-projector) in `CalibProjector.tsx` via a
  `ProjectorPanelContribution`. `App`, `ProjectorApp`, and `ProjectorGL` no longer import calibration; core
  keeps only the persisted types + the Stage rendering App owns (embedded-3D + camera portal). All
  calibration *behavior* is rig-verified (build/tsc/boot pass; the actual pass needs camera+projector).
- **Host services are minimal by design** — `ctx.host` covers projectorOutputs/scene3D/projectors; the
  *workspace* handles the wizards need (venue-mesh pick mode, camera portal, split layout) are not in
  the SDK yet and move with the wizards (ROADMAP → Stage 2b).
- No public/versioned API, no third-party / disk-loaded plugins. The only automated plugin gate so far
  is `npm run verify:plugins` (single-identity); no broader contract/behavior harness yet.
