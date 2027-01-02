# ArtLux — `@artlux/sdk` API surface & stability policy

The **contract reference** and **stability policy** for the plugin SDK. For *how to build* a plugin
(step-by-step, anatomy, gotchas) see [PLUGINS.md](PLUGINS.md); for *what's next* see [ROADMAP.md](ROADMAP.md).
This doc answers: what is the API surface, what may I depend on, and what has to happen before it becomes
a real (versioned, third-party) plugin API.

## Stability status: **UNSTABLE / INTERNAL**

`@artlux/sdk` is a **source workspace package** consumed by first-party, in-tree plugins only. It is
**not** published, versioned, or loaded from disk. There is **no compatibility guarantee** between
commits — a contract may change in the same commit that updates every caller. That is deliberate: the
contracts are still being discovered by extracting real features, and an in-tree monorepo lets a
breaking change land atomically across the SDK + all plugins.

Concretely, today:

- **Trusted, in-process.** Plugins bundle into the app's own main + renderer contexts and share
  memory/GPU. No sandbox (required for 61 fps realtime + GPU paths). First-party only.
- **Statically imported.** `src/{renderer,main}/host/plugins.ts` import each plugin barrel and activate
  it. No manifest discovery, no dynamic `import()` of user code.
- **Two subpaths.** `@artlux/sdk/renderer` (React/GPU types) and `@artlux/sdk/main` (Node/native types)
  keep renderer-only and main-only surface apart. A cross-process plugin uses both.

Do **not** treat anything here as a frozen API. When that changes, this section changes.

## The API surface

Everything a plugin can touch is one of: a **contribution registry** (the plugin gives the host
something), a **host service** (the host gives the plugin a capability), or the **IPC bridge** (a plugin
talks to its own main-process half). All are handed to the plugin in its `activate(ctx)` context.

### Contribution registries (`ctx.*`)

| Registry (`ctx.…`) | Contribution | What it does | Example plugin |
|---|---|---|---|
| `contentSources` | `ContentSourceProvider` | A new surface/clip content type: `getDrawable`/`release` (+ optional `getAspect`). Its `editor` / `pickerButton` here are **transitional**: put the settings fragment in the UI half instead (next row). | lidar (`TRACKING`), ndi, spout |
| `live` *(both halves)* | `PluginLiveOwner` / `PluginLiveView` | **What only the runtime knows, for the UI half in any window.** The runtime publishes in `activate()`: `ctx.live.stream(name, { watch, read })` / `ctx.live.call(name, fn)`, inert outside the editor. The UI half reads in `activateUi()`: `ctx.live.subscribe` / `call` (+ `peek` in the editor), or the `useLiveValue(view, name, params, initial)` hook. Local in the editor, the live channel in a panel window. Names `<plugin id>.<name>`, refused otherwise. | spout, syphon, text, shader |
| `contentSourceUi` *(UI half only)* | `ContentSourceUi` | The **drawing** half of a content type: `{ type, editor?, pickerButton? }`, registered from `RendererPluginUi.activateUi(ctx)` (the plugin's `/ui` entry). Every window with a content editor activates it, a detached panel window included, and that window has no runtime. Register an entry for every type you own: one with no `editor` means "nothing to set up". | augmenta, mediapipe, lidar, ndi |
| `clipKinds` | `ClipKindContribution` | Teach the timeline engine how to treat a lane kind (`skipVideoSync`, `excludeFromProgram`, `preWarm`). | lidar (`tracking`) |
| `projectorChannels` | `ProjectorChannel` | Stream data to projector windows (`subscribe`/`build`/`apply`) **and/or** render into the projector's source FBO (`projectorSourceSize`/`renderSource`/`onConfig`). | lidar |
| `sceneViz` | `SceneVizContribution` | A react-three-fiber overlay mounted inside the editor's 3D `<Canvas>`. Its component gets `scene3D` and `htmlPosition` — pass the latter to drei `<Html calculatePosition>` so a DOM label lands in the right pane when the 3D view shows four views. | lidar (blob markers, zone names) |
| `smTriggers` | `SmTriggerContribution` | **A condition the show graph can transition on**, owned by a plugin: `fires(params, ctx)` evaluated once per frame per candidate edge, plus an optional `Inspector` (the params editor the state-graph editor mounts), `describe` (the edge label) and `explain` (the same as a sentence for the assistant, with the names of what the trigger needs and the project does not have). The project persists only `SmTrigger { kind:'plugin', source, params }` — a **core** shape, so files open on any build and an unregistered `source` is inert rather than truthy. ⚠ **Return an EDGE, not a level**, unless a level is really what the author asked for: a state can be re-entered while the world is still in the condition that caused the last hop (someone is *still standing in the zone*), and a level then re-fires on the new state's first frame, forever. `ctx.stateEnteredAtSec` is what you compare your own event against. ⚠ **You are asked every frame, including while the transition's guard is closed** — the host evaluates a trigger *then* applies `requireEnd`, precisely so a stateful source keeps a complete history; a source that is only asked once the guard opens sees somebody *standing* where it should have seen them *arrive*. Do not assume a call means the transition is eligible. | lidar (`lidar.zone` — trigger zones) |
| `trackingSurfaces` | `TrackingSurfaceContribution` | **A surface trigger zones can sit on**, owned by a plugin that knows where people are: `points()` returns this frame's `TrackedPoint { u, v, person, part? }` in the surface's 0..1 bottom-left space, `parts` lists what a zone may filter on, `available()` says whether it is calibrated, `aspect()` gives true proportions for the editor, `acquire(owner)` keeps the source running while a zone listens (returns a release), and `calibrateAction` / `warning()` feed the zone editor, and optional `toWorld(u, v)` says where a surface point sits in the 3D scene (null while the provider's own overlay is off) so the zone owner draws zones on it. The zone engine (lidar-tracking) counts **distinct `person`s** with a qualifying point inside a zone; plugins never import each other — this registry is the only link. Persisted as `TrackingZone.surface` = `key`; a key no plugin provides is inert. | mediapipe (`POSE` — the camera interaction area) |
| `videoCodecs` | `VideoCodecContribution` | A pluggable decoder for non-`<video>` file content (`canDecode`/`probe`/`openSurface`/`surfaceFrame`/`layerFrame`/`thumbnail`/…), and — SDK v2 — what the native engine draws for its files (`nativeSource` / `nativeSourceAhead`, below). | hap, mp4 |
| `projectorPanels` | `ProjectorPanelContribution` | A full-window React overlay mounted **in projector output windows** (pattern/crosshair/render), with a bidirectional bridge. | calibration |
| `automationTargets` | `AutomationTargetProvider` | **Publishes automatable parameters into the core curve engine** — `enumerate()` the targets a plugin owns, `write()`/`writeFade()` the two override layers, `release()`/`releaseFade()` to hand a path back, `get()` (authored) / `getLive()` (what is actually sounding). This is how an audio lane on the timeline is *the same object* as any other lane. A target may also declare `display { unit, min, max }` — a linear map from storage onto the unit the operator reads (a Pan lane showing `270 deg` while storing `0.50`). It is read by the lane UI only: `min`/`max` are what `compileAutomation` **clamps** to and what reaches `write()`, so publishing the display range there would let a curve be drawn past the parameter's real limit. ⚠ Undocumented here until 2026-07-14 — the table listed 8 of the 9 registries. | audio |
| `settings` | `SettingsSection` | A Preferences section (`{settings, onChange}` Component). The persisted field stays core; only the editor moves. | mp4 (Video) |
| `panels` | `PanelContribution` | A host-mounted UI panel. `mount:'modal'` is a global dialog toggled by a `menuAction` (host mounts it while open, passes `onClose`); `'browser'`/`'inspector'`/`'dock'`/`'viewport'` are the workspace-shell mounts — a `WorkspaceContext` names the panel by id and the shell renders it into that column. `'inspector'` panels declare `appliesTo` (selection kinds) and are filtered by the live selection. | lidar (OSC Monitor), core (every shell panel) |
| `contexts` | `WorkspaceContext` | **A whole workbench** — title/icon/rail cluster plus the panel ids filling its browser, viewport, dock and parameter columns, its `ContextAction[]` (the functions on its action bar), and its default `layout` (+ `layoutRev`, bumped so a revised layout reaches installs that already banked their own). Owns no components, so `contextRegistry.extend(id, …)` adds to a context someone else declared — lists append, `viewport` replaces (how a plugin claims a workbench's main surface, e.g. audio's mixer). Two more fields worth knowing: **`bottom`** names the panel this context offers in the full-width bottom **drawer** (collapsed to a title strip, opened per context via `WorkspaceLayout.bottomOpen` — this is how the timeline reaches every workbench without being one), and **`companion`** names the viewport for the *other* pane while split view is on, which only a context whose own viewport is the 3D scene needs (the host pins that scene to the right pane). ⚠ Declare **every** banked visibility flag in `layout` (`showLeft`/`showRight`/`dockOpen`/`splitView`/`bottomOpen`): the host spreads only the keys you declare, so an omitted one silently inherits the *outgoing* context's value. | core (9 contexts), tracking plugins + show-control (extend) |
| `assistantTools` | `AssistantTool` | **What an AI chat program may ask**: `{ name, title, description, inputSchema, run }`, served by the assistant plugin while the person has it on. `run` answers in plain sentences and changes nothing. Few and small: every chat carries the whole list. See [ASSISTANT.md](ASSISTANT.md). | core (`look`, `check`, `find`, `now`) |

Registries are plain Map/array singletons in `src/renderer/host/registries.ts` (+ main transports). The
host reads them from the compositor, timeline, projector bridge, Preferences, and the panel/menu host.

### `status?()` — the plugin's own boot report (both processes)

Optional on `MainPlugin` **and** `RendererPlugin`, called by the host immediately after `activate()`:

```ts
status?(): { state: 'ok' | 'degraded' | 'off' | 'error'; detail?: string }
```

It exists because **graceful degradation is silent by construction.** A missing `.node` disables its
feature, logs one line, and the app boots looking perfectly healthy — so "there is no NDI on this machine"
or "the audio UI works and nothing ever plays" cost real minutes to diagnose on a load-in. The host
collects these into the boot report the startup splash renders (`main/bootReport.ts`).

- `degraded` = activated, but something it needs is missing (addon, runtime, DLL). `off` = deliberately
  inactive (a setting is off, or the feature can't apply to this platform/GPU) — **use `off`, not
  `degraded`, when nothing is wrong**, or the splash cries wolf on a normal machine.
- `error` is filled in **by the host** when `activate()` throws. A plugin never reports it.
- **Cheap and synchronous.** It runs on the path a venue is waiting on: report what is already knowable,
  never probe hardware. A `status()` that throws is logged and treated as `ok` — the plugin is up, only
  its self-report is broken.
- **Say only what your half knows.** A main half knows whether its addon loaded; a renderer half knows
  what it contributed. Neither may speak for the other, and neither should guess at a setting that
  arrives with the project *after* activation ("codec registered — opt-in via Video settings", not "GPU
  decode active"). The splash merges a cross-process plugin's two halves at the display edge, worst state
  winning (`components/splash/bootRows.ts`).

### Host services (`ctx.host`) — `RendererHostServices`

Capabilities a *feature* plugin needs to reach back into app state. Generic/opaque in the SDK; the host
injects real implementations at activation. In **projector** windows these are inert no-ops (no editor
state there); `projectors.onMessage` only fires in the main window (it owns the bridge ports).

| Service | Methods | Notes |
|---|---|---|
| `projectorOutputs` | `get`/`list`/`patch`/`subscribe` | Read + patch persisted `ProjectorOutput`s (calibration, useCalibration, …). |
| `surfaces` | `list`/`get`/`subscribe`; optional `setContent`, `upsert`, `remove` | A view of the project's `Surface`s (a plugin that samples or targets surfaces). The optional writers are narrow: `setContent` swaps a surface's content (calibration's test source); `upsert`/`remove` create and delete **only surfaces the plugin records as its own** — the VP Stage's managed surfaces, and `verify:invariants` allows no other caller. |
| `scene3D` | `get`/`patch`/`subscribe` | Read + patch the 3D scene (venue, camMask, markerMap, tracking flags). |
| `projectors` | `send(surfaceId,msg)` / `onMessage(cb)` | main→projector send + projector→main back-channel (patternShown/crosshair/confirm). |
| `ui` | `goToContext(id)` · `menuAction(action)` | Optional (no shell in a projector window). `menuAction` runs a menu action — it opens (toggles) the panel that declares it wherever it is mounted, so one plugin's panel can open another's by id alone (the zone editor's **Calibrate…** → `pose-calibrate`). |
| `settings` | `get()` / `subscribe(cb)` | **Read-only** view of persisted `AppSettings`. For UI with no props path (e.g. a modal panel). Editing goes through a `SettingsSection`. |
| `show` | `getStateMachine`/`getScenes`/`getCueBanks`/`getSchedule` · `setFsmEnabled`/`setSchedule` · `subscribe` · live transport+FSM status | Read-mostly view of the project **show model** (state machine + scenes + cue banks + schedule) for a plugin that presents/controls it out-of-band (e.g. the tablet remote). Reads are live host state; writes go back through App. **Two playheads, one transport** — `playhead` is the bound doc's time; `showTime` is the show clock the bed rides (see [TIMELINE.md](TIMELINE.md)). |
| `audio` | `getMix`/`setMix` · `getTimelineAudio` · `getVideoAudio` · `patchTimelineClip` · `subscribe` | The three audio containers: the **bed** (`getMix`/`setMix`), the bound timeline's **own audio** (`getTimelineAudio`, on the playhead), and the bound timeline's **video clips' soundtracks** (`getVideoAudio` — DERIVED + read-only). Used by `@artlux/plugin-audio`; a plugin registers a `boot` probe so a show does not open with the bed silent. |
| `boot` | `registerProbe(id, fn)` / `isBooting()` | **Cold start.** On a project open the host holds the state machine until the opening look is decoded, then arms it (see [STATE-MACHINE.md](STATE-MACHINE.md#the-cold-start--the-show-waits-for-its-content-servicesbootgatets)). A plugin that loads content of its own registers a probe so the show also waits for *it* — the audio plugin does, or a show would open with its bed silent for the first bar. Register **once at activate**; the probe is polled ~10 Hz and must be a cheap synchronous read (no await, no IPC). **Never block on something that may never arrive** (a live feed, a camera) — the gate fails open on a deadline, but such a probe burns the venue's patience on every start. A throwing probe is treated as ready and logged. |

### The generic IPC bridge (`ctx.ipc` main-side, preload forwarders renderer-side)

contextIsolation means a plugin can't add named preload methods, so all plugin IPC rides three generic
forwarders — `pluginInvoke`/`pluginSend`/`pluginOn` (renderer) ↔ `ctx.ipc.{handle,on,send}` (main) —
over channels namespaced `plugin:<ch>`. See PLUGINS.md → "The generic plugin IPC bridge".

### SDK v2 — render contributions describe; the native engine draws

The native engine (`plans/native-engine.md`) draws everything it can measure to be identical to the app, and
the browser engine is on its way out (E6). A render contribution therefore has **two halves**, and only the
second survives that deletion:

- **The browser half** — `ContentSourceProvider.getDrawable`, `VideoCodecContribution.surfaceFrame` /
  `layerFrame`, `ProjectorChannel.renderSource(gl)`: a canvas or a WebGL draw. Legacy; do not grow it.
- **The engine half** — a DESCRIPTION, typed as **`NativeSource`** (`@artlux/sdk/renderer`): one variant per
  kind the engine draws (`image`, `hap`, `mp4`, `spout`, `ndi`, `camera`, `effect`, `shader`, `raster`, `blobs`,
  `comp`, `slice`, `none`), or `{ kind: 'unsupported', why }`, which keeps that output on the app *with the reason
  shown*. A content type answers with `nativeSource(key, content)` and, per frame, `nativeTick(key, content, t)`;
  a picture only the app can draw (text) answers `{ kind: 'raster' }` and ships it with `nativeRaster`. A codec
  answers for its own files with `nativeSource(path, frame?)` — `frame` being the app's own decoded frame, to
  judge by (the mp4 codec checks its colour space) — and `nativeSourceAhead(path)` for a clip the app has not
  decoded yet.

Rules:

- **Opt in per kind, by measurement.** Return a kind only for content the engine was measured to draw as the
  app does (the parity tests in `scripts/test-*-parity.cjs`); everything else is `unsupported` with a sentence.
- **The host owns paths.** Return the path the app plays; the host turns it into the file the engine opens.
- **The list is closed.** A new kind is an engine change first (`runtime.rs doc`), then a variant here —
  `verify:invariants` holds the SDK's kinds and the engine's parser equal, and fails core if it names a codec id
  to decide what the engine draws.
- **What you publish FROM a projector window, the engine publishes while it shows the outputs.** A main plugin
  gets `ctx.nativeEngine?.onProjectorsOwned(cb)` (present only with the engine on): `cb(true)` while the engine's
  windows show the projector outputs — the app's are covered and stop drawing, so anything captured from them
  stops too — and `cb(false)` when it gives them back or dies. Stand down while owned and come back after;
  plugins/ndi releases its NDI senders this way, and the engine sends them under the same names (E6f).

### UI helpers — `useDraggable` (the only runtime export in `/renderer`)

Everything else in `@artlux/sdk/renderer` is a type contract; `useDraggable` is the exception — a small,
**host-agnostic** React hook that makes a centered overlay (a modal) draggable by a handle. It stays
decoupled by *injecting* persistence: you pass `load` / `onCommit`, so the SDK never touches host storage.

```ts
import { useDraggable } from '@artlux/sdk/renderer';

const { positionerStyle, handleProps } = useDraggable({
  load: () => /* DragOffset | null (sync or async) */,   // resolved once on mount; falsy = centered
  onCommit: (pos) => /* persist pos */,                  // after a drag ends or a double-click recenter
});
// <div style={positionerStyle}>            {/* wrapper — carries the translate offset */}
//   <div role="dialog" onClick={stopProp}> {/* your dialog, keeps its entrance animation */}
//     <div {...handleProps} className="… cursor-move select-none"> {/* header = drag handle */}
```

The offset is a **translate delta from the element's normal (flex-centered) position**, so `{0,0}` is
"centered" and it composes with `animate-modal-in`. Drags that start on a `button`/`input`/`select` are
ignored (controls still work); **double-clicking the handle recenters** (rescues an off-screen modal).

Persistence is the caller's choice: the host wraps this as `useDraggableModal(id)` → app **prefs**
(`Prefs.modalPositions`, keyed by modal id); a plugin (which can't reach host prefs) wraps it with
**localStorage** — see `plugins/lidar-tracking/src/OscMonitor.tsx`.

### The UI half — `RendererPluginUi` (`@artlux/plugin-x/ui`)

A detached **panel window** (E5/W5) runs no plugin runtime, but it still needs what a plugin contributes
to the UI it shows. That is the plugin's **UI half**: a separate entry, exported from the plugin's
`package.json` as `./ui`, whose `ui: RendererPluginUi` has an `activateUi(ctx: RendererPluginUiContext)`.
`ctx.window` is `'main' | 'projector' | 'panel'`; the registries are `ctx.contentSourceUi`, `ctx.panels`
(a `detachable: true` panel may open in its own window) and `ctx.settings` (Preferences sections —
Preferences may open in a window, which shows only sections a UI half registered), with `ctx.live` for
the runtime's state, `ctx.ipc` for the plugin's main half (the same bridge in every window), and
`ctx.host` (`PluginUiHost`: `settings`, `scene3D` get/subscribe/patch, `ui.menuAction`) for the host's.
The host lists UI halves in `src/renderer/host/pluginUi.ts` and activates them in **every** window,
before the runtimes. Three rules, each checked by `verify:invariants`:

1. **Import nothing that runs.** No store, receiver, drawable, engine or host seam, and never your own
   `plugin.renderer.ts` or barrel. Talk to your main half (`pluginInvoke`), read the content you are
   handed, or read what your runtime publishes through `ctx.live` (keep the view in a module of your
   own, set from `activateUi`; the check fails a UI that reads it without setting it).
2. **Register a UI contribution once,** in the UI half, and never again from `activate()`. A
   detachable panel may only be registered there. Read the host through `ctx.host`, never through the
   host `activate()` captured (in a panel window that one does not exist).
3. **Ship it as `./ui` in `exports`**, so the bundler resolves it the same way in every window.

## Invariants a plugin MUST uphold

These are enforced (build + typecheck + `npm run verify:plugins`), not optional:

1. **Barrel-only imports (single identity).** Host code imports a plugin ONLY through its barrel
   (`@artlux/plugin-x`, or `/main` + `/renderer`); the plugin's own files import each other **relatively**;
   `"sideEffects": false` in the package. Mixing the alias with relative imports duplicates a singleton
   (writers hit one instance, readers the empty other — a real bug we shipped once). Guarded by
   `verify:plugins`.
2. **Core stays core.** Persisted project types and any enum value/field used across the app
   (`SourceType.*`, `ProjectorCalibration`, `SurfaceContent.ndiName`, `AppSettings` fields, …) stay in
   `shared/protocol.ts` / `renderer/types.ts`. Only *behavior* moves into the plugin → **zero
   project-file migration**.
3. **Open content types, closed core enum.** `SurfaceContent.type` is `SourceType | 'EFFECT' | (string &
   {})` — a plugin may introduce a **new** content type string with no core enum edit (the compositor
   dispatches unknown types through `contentSourceRegistry`). New *core* types still get an enum value so
   existing projects deserialize unchanged.
4. **Plugin-local settings namespace.** Cross-app settings the host also reads stay top-level `AppSettings`
   fields (e.g. `mp4WebCodecs`). Genuinely plugin-private prefs go under `AppSettings.plugins?.['<id>']`
   (the plugin owns the shape).
5. **Native modules stay root.** electron-builder reads only the root `package.json`, so a plugin's
   `.node` + DLLs are `extraResources` in the **root** build config, not the plugin package.

## How the contracts are tested (layered)

There is no unit-test runner (see CLAUDE.md). Plugin conformance is guarded in three layers:

1. **Type conformance (compile time).** `src/{renderer,main}/host/plugins.ts` type the plugin arrays as
   `RendererPlugin[]` / `MainPlugin[]`, so `npx tsc --noEmit` fails if any plugin's barrel export drifts
   from the contract (manifest shape, `activate` signature, contribution types).
2. **Single-identity + contribution coverage (post-build).** `npm run verify:plugins`
   (`scripts/verify-plugins.cjs`) greps the built bundles: each plugin singleton marker must live in
   exactly one renderer chunk / once in main (identity), **and** each guarded UI contribution string must
   be present (coverage — catches a settings section / panel that silently stops registering).
3. **Runtime behavior (manual, on rig).** Activation side-effects, registry population at runtime, IPC
   round-trips, and native paths are exercised by running `npm run dev` and driving the feature. A
   headless behavioral harness (mock context → assert registrations → assert IPC round-trip) is
   **deferred** — plugins import host `@/` modules + browser/GPU globals at import time, so it needs a
   headless activation environment that doesn't exist yet. Tracked in ROADMAP.

## Road to a public, third-party plugin API

The gate to publishing `@artlux/sdk` as a versioned API and allowing third-party / disk-loaded plugins —
none of this exists yet; each is a deliberate future step:

- **Contract soak.** Enough first-party plugins (currently 10: lidar-tracking, ndi, calibration, spout, hap, mp4, mediapipe, augmenta, audio, show-control)
  across every registry that the shapes stop changing. Mostly reached for the shipped registries; the
  newest (settings/panels, host-services) are one-consumer-deep.
- **Semver + host-range.** Version the SDK; a plugin manifest declares a compatible host range; the host
  refuses mismatches.
- **Capability model.** A manifest declares which registries/services/IPC namespaces a plugin may touch,
  so an untrusted plugin can't reach arbitrary host state.
- **Sandboxing for non-realtime plugins.** Realtime/GPU plugins must stay in-process; a UI/data-only
  plugin could run sandboxed (separate context / worker) behind the same contracts.
- **Disk loading + lifecycle.** Manifest discovery, dynamic import, enable/disable/`deactivate`,
  per-plugin failure isolation (one bad plugin can't crash the app).

## Recorded design decisions

- ~~**Panel mounts trimmed to `'modal'`.**~~ **Superseded.** The rule was to add a mount kind *together
  with* its host mount point, once a real consumer appeared. The **workspace-context shell** is that
  consumer: `PanelMount` is now `'modal' | 'browser' | 'inspector' | 'dock' | 'viewport'`, and each new
  kind ships with its mount point in `components/shell/WorkspaceShell.tsx`. `PanelContribution` gained
  `icon`/`appliesTo`/`defaultOpen`/`grow`/`bare`/`HeaderActions` for those mounts; `mount:'modal'`
  behaviour is unchanged. `WorkspaceContext` + `ContextRegistry` landed alongside them.
- **Contexts are manifests of panel IDs, not components.** A context can therefore be extended by a
  plugin that does not own it (`contextRegistry.extend`), and the shell imports zero panels. Extends
  arriving before their target registers are queued, so activation order is not something a plugin has
  to know.
- **`SurfaceContent.type` opened to `(string & {})`** and **`AppSettings.plugins`** namespace added — both
  make the SDK third-party-ready without touching the closed core enum or persisted top-level fields
  (invariants 3–4). Backward compatible: every existing value/field is unchanged.
- **`host.settings` added** so a props-less modal panel can read live settings (OSC Monitor's status
  strip) without coupling the generic panel registry to `AppSettings`.

## The dockable workspace changes nothing here

The dockable workspace — **the default shell since v0.25.0** ([WORKSPACE.md](WORKSPACE.md), [plans/dockable-workspace.md](../plans/dockable-workspace.md)) — lets an operator rearrange a context into split and tabbed groups. **`WorkspaceContext` is untouched, and no contribution shape changed.** The arrangement is *compiled* from the flat manifest a context already declares — `browser[]` / `dock[]` / `inspector[]` / `viewport` — so a plugin keeps declaring what it declares today and lands where it always did.

Two consequences worth knowing when writing a panel:

- **A panel registered late still appears.** `mergePluginPanels` inserts it into the group tagged with its region even if the operator banked their arrangement before your plugin was enabled — and it creates that region's group if the context never declared one.
- **`mount: 'modal'` panels are not dockable, structurally.** They render outside `<EditorStore>`, so a `useEditor()` call inside one would throw the instant it was docked; the Add-Panel menu does not offer them.

- **Two renderers can mount your panel**, since the pre-docking fixed shell still ships as a fallback. Declare behaviour (`appliesTo`, `bare`, `grow`, `HeaderActions`) in the *registration* and never infer it from the container you think you are in — `appliesTo` was silently dead under docking for one release because only the hand-built column applied it.

A panel id the registry cannot resolve is **kept in the tree and skipped at render**, never dropped: disabling a plugin must not erase the placement its panel had.
