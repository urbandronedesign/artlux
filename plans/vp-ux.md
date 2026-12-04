# VP-UX: a better UI/UX for virtual production in ArtLux (plan, for the owner's review)

## Decisions (owner, to answer; see §11)

| Question | Decision |
|---|---|
| Tracking protocol | **FreeD** (owner, 2026-12-05). Live Link is not read ([virtual-production.md §2.4](virtual-production.md)). |
| The "VP Stage" object (§3): build it, and auto-create the hidden surfaces/bindings | _open_ |
| A Shoot mode (§5.3): a separate context, or a mode inside the VP context | _open_ |
| Who drives the shoot: the ArtLux operator only, or also the DP/gaffer from the tablet remote | _open_ |
| First UX phase to build | _open_ |

**Status:** plan only, written 2026-12-05, on branch `feat/vp`. It follows VP1, VP3 and the offline parts of VP4, which are
built ([virtual-production.md](virtual-production.md)). Everything here builds on the existing shell: contexts, dock
tree, inspector, status bar and F1 help ([docs/WORKSPACE.md](../docs/WORKSPACE.md)), and follows
[docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md). No new visual language is needed.

---

## 1. The problem, measured on what is built today

The **engine** side of VP works end to end: tracking, Virtual camera surfaces, projection from the camera, outer
frustum, Full look, LTC and delay measurement. The **operator** side is a set of correct primitives the operator must
wire by hand. The recipe in `docs/VIRTUAL-PRODUCTION.md` ("Outside the camera's view") takes **about 14 steps
across 4 places**:

| Where | What the operator sets there today |
|---|---|
| **Virtual Production** context: camera list and inspector | camera, port, axes, delay/predict, filter, lens, stage and nodal offsets, overscan, fixed eye, LTC, Measure delay |
| **3D** context: model panel | "Virtual world (VP)" toggle per model; UV source **Tracked camera ▸ …**; **Edge feather**; **Outside view** surface + **Projected from** |
| **Mapping**: surface content editor | a surface → **Virtual cam** source, its camera, its **Look** (Simple/Full); a second one for the outer frustum |
| **Calibration** (projection VP) | the projector calibration the screen meshes are mapped with |

What that costs the operator:
- **The intent is spread over primitives.** The operator thinks *"Camera A looks at Wall 1, which shows World X"*. ArtLux
  asks them to create two hidden-purpose surfaces, set a UV mode on a mesh and flag models. The pieces are right, but
  the operator has to assemble them.
- **No single place says whether it is working.** Tracking status lives in one inspector, timecode in a section of the
  same context, and the delay result in a popover. Nothing says *"this stage is ready to shoot"*.
- **No camera's-eye view.** The operator never sees what the camera sees (the inner frustum picture) except on the wall
  itself.
- **No verification overlays.** The nodal check (plan §4.4) and the frustum border that every ICVFX stack shows on the
  wall do not exist yet.
- **No shoot-time surface.** During a take the operator wants big, few, safe controls (switch world, exposure, freeze),
  not a settings inspector.

The goal of this plan: **the operator states intent once (a Stage), ArtLux compiles it into the primitives, and one
place shows health, the camera's view and the few live controls.**

## 2. Principles (the repo's rules, applied to VP)

1. **Intent over primitives, but primitives stay the truth.** A new `VpStage` *compiles into* the existing surfaces
   and bindings, the way a context manifest compiles into the dock tree (`services/dockTree.ts`). The engine contract
   does not change. Advanced users can still open the generated surfaces, which carry a "managed by Stage A" badge, so
   nothing is hidden or magic.
2. **Status = colour + glyph + words, never colour alone** (DESIGN-SYSTEM §6). Colour is used for selection and status
   only; there are no per-camera hues (the owner's rule).
3. **Live-show safety.**
   - "Tracking" means packets are actually arriving, not that a port is configured.
   - Shoot-mode controls are big, few, undoable and guarded.
   - A refusal is a toast, never a silent no-op.
4. **Empty states name the next action.** "No tracked camera yet: Connect a tracker" is wired to the action.
5. **One door per feature, plus F1.** Each VP feature gets one home, a View-menu item and a help entry. Chrome never
   duplicates a door (DESIGN-SYSTEM §6).
6. **Never a rAF or per-frame React state for live numbers.** Live telemetry is written to DOM refs or throttled
   stores, at ≤ 4 Hz for text and ≤ 20 Hz for small graphs. This is the Program Preview's rule (WORKSPACE "Live
   previews"), and existing invariants guard it.
7. **Verbs and destinations in copy and docs, never panel coordinates** (CLAUDE.md doc rule). Screenshots stay
   hand-made and few. **Redaction:** a VP screenshot shows the Mars and PC IPs, which must be blanked by hand
   (CLAUDE.md, the 2026-08-07 incident).

## 3. The core move: a **VP Stage** object

### 3.1 What it is
One persisted record per shooting setup, additive in `ProjectData.vp`, so no migration is needed:

```ts
interface VpStage {
  id: string; name: string;                 // "Stage A"
  camera: string;                           // TrackedCamera id (the inner frustum's camera)
  screens: string[];                        // scene3D model ids: the physical screens (walls / projected screens)
  world: { models: string[]; look: 'simple' | 'full' };   // what the camera sees (models stay flagged vpWorld)
  inner: { overscan: number; feather: number };
  outer: { mode: 'stageEye' | 'surface' | 'none'; eye?: string /* fixed camera id */; surfaceId?: string };
  managed: { innerSurface?: string; outerSurface?: string };   // the surfaces the Stage generated (badged)
}
```

### 3.2 The compiler: `vpStage.compile(stage, doc) → patches`
It is pure, unit-tested, and runs on every Stage edit:
- It **creates or updates** the inner Virtual camera surface (camera, look) and, for `outer: stageEye`, a fixed camera
  plus the outer Virtual camera surface.
- It sets each screen model's projection source to the camera, its feather, and its **Outside view** to the outer
  surface projected from the eye.
- It marks the world models `vpWorld`.

It is **idempotent**: compiling twice changes nothing, so it is safe to run on load. It never touches anything not in
`managed`. Deleting a Stage asks "Remove the 2 surfaces it created?" (confirm or undo). If an operator hand-edits a
managed binding, the Stage shows a **"Modified outside the Stage — Re-apply / Keep"** banner, because silently
reverting a hand edit loses work.

### 3.3 Why this design and not "a smarter inspector"
The engine contract already proved out in VP3 stays untouched, and every existing tool (copy-paste, import between
projects, undo, the shell) keeps working on the primitives. The Stage is a **view and a compiler**, the same doctrine as
contexts and dock trees, which the codebase already trusts.

## 4. The VP context, redesigned (one workbench, all intent)

```
┌ rail ┬───────────── browser ─────────────┬──────────── viewport (3D) ───────────┬── inspector ──┐
│      │ STAGES                             │                                     │ (selection)   │
│ VP ● │  ▾ Stage A            ● Ready      │   the venue + screens + world       │  Stage A      │
│      │     Camera  Cam 1     ● 50 Hz      │   camera body + frustum             │  ─ Camera     │
│      │     Screens Wall L, Wall R         │   INNER FRUSTUM BORDER on screens   │  ─ Screens    │
│      │     World   Forest (Full)          │   overscan band · outer eye         │  ─ World      │
│      │     Outer   Stage eye              │                                     │  ─ Inner/Outer│
│      │  + New stage                       │                                     │  ─ Checks     │
│      │ SYNC                               ├──── companion: CAMERA VIEW ─────────┤               │
│      │  Timecode 10:02:11:04 ● locked     │  what the camera sees (inner pic)   │               │
│      │  Genlock  — free-run (no Sync card)│  frame lines · TC burn · status     │               │
│      │  Delay    83 ms (measured 14:02)   │                                     │               │
├──────┴────────────────────────────────────┴─────────────────────────────────────┴───────────────┤
│ dock: Health (graphs) · Checks · Takes                     │ timeline drawer (28 px, Ctrl+T)    │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
status bar: … ● VP Stage A — tracking 50 Hz · TC locked · 83 ms   (click → Health)
```

- **Browser:** a **Stage outline**, a tree of Stage → Camera / Screens / World / Outer, plus a **Sync** block. Each
  row has a status glyph and words. Selecting a row drives the inspector. Tracked cameras that are not yet in a Stage
  are listed under "Cameras".
- **Viewport:** the one 3D scene (never a second WebGL scene, CLAUDE.md) with the VP overlays of §6.
- **Companion:** the **Camera View** (§5.1), via the context's `companion` viewport. The split view then gives 3D and
  Camera View side by side, which is the arrangement VP operators work in.
- **Inspector:** selection-driven sections. Stage-level settings are grouped as *Camera · Screens · World · Inner/Outer ·
  Checks*. Camera-level ones keep today's fields, regrouped as *Live · Source · Lens · Placement · Timing* (Timing holds
  delay/predict/filter + **Measure delay**).
- **Dock tabs:** **Health** (§5.2), **Checks** (§7), **Takes** (later: tracking recordings with timecode).
- **Status bar chip "VP"**, in **every** context. It shows the worst state of the active Stage: tracking, timecode and
  delay age. Clicking it opens Health. This answers "is VP working?" from anywhere, under the status-bar warnings
  channel rule (DESIGN-SYSTEM §6, live-show safety).
- `layoutRev` is bumped. `showLeft`/`showRight`/`dockOpen`/`splitView`/`bottomOpen` are all declared, as WORKSPACE
  requires.

## 5. The three new surfaces

### 5.1 Camera View (companion viewport and dock tab)
This is what the camera sees: the Stage's inner Virtual camera picture, drawn by the engine (Full or Simple look).
- **Source:** the engine already ships editor previews of films it draws (`preview.rs`, `previewOn/Off`). A VP_CAMERA
  surface becomes one more preview source. The picture is blitted at ≤ 20 Hz, with no React state per frame (the
  Program Preview rule).
- **Overlays**, toggleable and drawn on a 2D canvas over the picture:
  - frame lines for the sensor aspect, plus 90 % / 80 % safe areas;
  - the **overscan band** (the area outside the real lens, shaded): that is what will NOT be in the shot;
  - timecode burn-in, camera name, tracking-status glyph and the delay in use;
  - a centre cross.
- **Later (VP5):** the SDI camera feed with an **A/B wipe and difference mode** against the render. That is the
  fastest alignment check there is: if the wall's picture and the render disagree, the difference shows where.

### 5.2 Health (dock tab)
Small rolling graphs over the last 10 s, drawn on canvas at ≤ 20 Hz:
- packet rate;
- jitter (position σ and angle σ over 1 s);
- packet age;
- delay in use vs last measured;
- timecode lock (a strip);
- engine frame time of the Virtual camera render.

Each graph has a one-line verdict in words ("Tracking steady: 50 Hz, jitter 0.04 mm"). Thresholds come from plan §6.6
and §5.2. A breached threshold also raises the VP status-bar chip and, for tracking loss, a toast once per event.
The data is all already in `vpPose` (rate, age, bad) and the engine stats. Jitter is computed in the plugin from the
throttled stream (the raw σ is better done engine-side, as a `jit` field in vpPose).

### 5.3 Shoot mode (during a take)
A deliberately small surface for the moments the camera rolls:
- a big **Camera View** with a thin outline of the screens and the TC burn-in;
- **World switcher**: worlds (or presets of one world: time of day, weather) as large cue-like buttons. A switch can
  be a cut or a timed dissolve (reuse the scene/cue machinery: a world change *is* a cue);
- **Exposure / colour** for inner and outer separately (plan §6.4), as big scrub controls with **Reset**;
- **Freeze frustum** (hold the inner at the current pose: the standard "lock the background for a static shot" trick),
  **Hide inner** (outer only, for lighting reference shots), **Green inner** (chroma inner for post; VP8);
- **Record take** (tracking + timecode), with the REC chip in the status bar (the existing pattern).
- **Guarded:** destructive or setup controls are absent. Leaving Shoot mode is one key, but it never changes the
  output. Everything is exposed over **OSC** and the **tablet remote** (show-control plugin), so the DP or gaffer can
  switch worlds without touching the operator's machine (decision row 4).
- Whether it is its own context or a mode toggle inside VP is decision row 3. The recommendation is a **mode inside
  VP** (one rail entry, one layout swap), because a separate context would duplicate the Camera View door.

## 6. 3D-view overlays (the operator's map of the stage)
These are drawn by the existing scene-viz contribution (`VpCameraViz`), editor-side, and each one can be toggled in
the 3D view's View menu:
- **Inner-frustum border on the screens:** the outline where the camera's projected frustum meets each screen mesh, with
  the overscan band shaded and the feather drawn as a gradient edge. ICVFX stacks all show this (nDisplay's *inner
  frustum border*). It answers "where on the wall is the camera looking?" at a glance.
- **Stage eye** (fixed camera) as a distinct body. Its outer frustum is drawn as a faint wireframe.
- **Ghost of the camera N ms ago** (N = the delay in use), shown while Health is open. It makes latency *visible*,
  which is how operators understand overscan.
- **Gizmo for placement:** stage origin, nodal offset and fixed eyes are dragged in 3D (the existing gizmo), not only
  typed. A **"Set stage origin from tracker now"** action captures the current tracker pose as the origin. It is the
  ArtLux analogue of Mars's *Recenter*, so the operator never computes offsets.
- **World bounds** (generated worlds have a "good viewing area", plan §9.1): the floor outline is drawn, and the camera
  turns amber when it leaves it.

## 7. Guided flows

### 7.1 "New stage" setup assistant
Seven steps, each with a **measured** check before Next:
1. **Connect the tracker.** The engine **listens on the usual FreeD ports and reports what arrives**: source IP,
   camera ids and rate. "We see FreeD from 10.0.0.10, Rover 1, 50 Hz: use it?" One click creates the camera. This is
   small engine work: a discovery listen on a port list, reporting `{port, from, ids, hz}`. The "no packets" state
   names the usual causes (destination IP, firewall, wrong port), from plan §2 and the troubleshooting doc.
2. **Axes and origin.** "Move the camera ~1 m toward the screen". ArtLux detects which raw axis changed and with which
   sign, and fills the axis setting (or confirms Mars). Then "Set stage origin from tracker now".
3. **Lens.** Fixed lens (FOV + sensor presets for common bodies: Super 35, FF), Mars import, or the ChArUco wizard
   (VP2).
4. **Screens.** Click the screen models in 3D. For projection VP, show which calibrated projector covers each screen,
   and warn if none does.
5. **World.** Pick models / a splat / an HDRI, or **Generate** (AI farm, plan §9; goes to the existing dialogs), and
   choose the Look.
6. **Inner & outer.** Presets for overscan and feather ("Handheld: 20 %", "Tripod: 10 %"). The outer can be a stage
   eye (placed at the camera's current position), a still or none.
7. **Verify.** Run the **Checks** (§7.2). The Stage is **Ready** only when all of them pass or are knowingly skipped.

The assistant is a dock/inspector flow, not a modal: WORKSPACE "What lives where" keeps modals for global, momentary
things. It can be re-entered at any step from the Stage's inspector.

### 7.2 Checks (dock tab): the "is it right?" list
Each item is a button that runs a measurement and records the result with its time:
- **Tracking:** rate stable, zero bad packets, jitter under threshold (10 s sample).
- **Timecode:** locked, fps matches the project rate.
- **Delay:** measured within the last N hours (Measure delay), plus the confidence.
- **Nodal / slide:** projects a grid "at infinity" on the screens. The operator pans and tilts, and the slide is
  measured from the camera feed (plan §4.4), or confirmed by eye when there is no feed.
- **Lens:** the reprojection error at the calibrated stops (VP2).
- **Coverage:** every screen pixel the inner frustum can reach is covered by a projector (projection VP) or the wall
  (LED).

The Stage's status in the browser is the worst of its checks, with the stale ones shown as stale (time-boxed). A
check never auto-fixes anything. It offers **Apply** where there is a value, as Measure delay already does.

### 7.3 Daily start-up
Opening a VP project runs the **passive** checks: tracking arriving, timecode locked, the engine running the Full look.
The status-bar chip goes green when they pass. If not, it says what is missing, with a link to the step. There is
nothing to click when everything is fine.

## 8. Smaller fixes (worth doing regardless)
- **"FreeD camera: −1"** shows for "any". Make it a select: *Any · 1 · 2 · 3* (Rover ids), known since VP1 e2e.
- **Units everywhere:** mm / ° / % / ms suffixes on every number field. Drag-to-scrub on numbers (the existing
  pattern), with Shift for fine control.
- **Rotation fields** (pan/tilt/roll, already in the operator's convention) get a small orientation glyph.
- **One "Measure delay" door** (the Timing section and the Checks tab both land on the same flow).
- **Fixed camera:** "Place at the current camera position" action.
- **The calibration wizards still send world models to the projector window** (VP3-2 leftover): fix, so the
  calibration picture is the physical venue only.
- **Help:** one F1 entry per VP control (the help registry), and a View-menu item per new panel (Camera View, Health,
  Checks).
- **French hints** for every new control (contexts already carry `hint.en/fr`).

## 9. Phases, each shippable, each with a usability gate

| Phase | What | Gate |
|---|---|---|
| **UX1** | Status-bar VP chip, the **Health** dock tab, the §8 small fixes, a cleaner camera-inspector grouping, `layoutRev` bump | From any context, a pulled tracker cable is noticed within 1 s (chip + toast); the owner finds every camera setting without help |
| **UX2** | **Camera View** (engine preview of the VP_CAMERA picture + frame lines, overscan band, TC burn, status) as companion + dock tab | 20 Hz blit with no React per frame (invariant); the picture matches the wall |
| **UX3** | **VP Stage** object + compiler + the Stage outline browser + inspector; "managed by" badges; Modified-outside banner | Unit tests: compile is idempotent and leaves non-managed things untouched; the owner rebuilds the docs' 14-step recipe in **one Stage, ≤ 5 actions** |
| **UX4** | **3D overlays**: frustum border on screens, overscan band, stage eye, latency ghost, "Set origin from tracker now", gizmo placement | The border lands where the projected picture's edge is (pixel check in the engine 3D view, as test:engine-vp-outer) |
| **UX5** | **Setup assistant** (7 steps, with FreeD discovery and axis detection) + **Checks** tab | A new operator sets up a stage from scratch on the A6000 + Mars in **< 10 minutes**, timed |
| **UX6** | **Shoot mode** + OSC/tablet controls (world switch as a cue, inner/outer exposure, freeze, hide inner, record take) | A world switch from the tablet reaches the wall within 2 frames; no setup control is reachable in Shoot mode |

The recommended order is **UX1 → UX2 → UX3 → UX4 → UX5 → UX6**:
- UX1 and UX2 make Monday's hardware session easier (health and the camera's view while measuring);
- UX3 is the structural change everything after relies on;
- UX5 needs the hardware facts from VP0 (axis detection, the real FreeD ports).

## 10. Docs, invariants and tests (the repo's rules)
- `docs/VIRTUAL-PRODUCTION.md` is rewritten around **Stages** in UX3. The manual recipe moves to an "under the hood"
  section (contributor or advanced), and the operator path becomes "New stage → 7 steps".
- **Invariants:**
  - the Stage compiler touches only `managed` ids;
  - no per-frame React state in Camera View or Health (DOM-ref or canvas writes only);
  - the VP chip reads the engine's live state, not configuration (live-show safety: "tracking" = packets arriving);
  - every VP context declares all five layout keys.
- **Tests:**
  - `vpStage.compile` unit tests (tsc-checked throwaway pattern, then a committed `scripts/test-vp-stage.ts`);
  - extend `test:vp-e2e` to create a Stage from a project file and assert the generated surfaces and bindings and the
    wire result (the red-box LED test, through a Stage).
- **Screenshots:** hand-made, few, IPs redacted (§2.7).

## 11. Questions for the owner
1. **The Stage object (§3):** build it, with auto-created hidden surfaces, or keep the primitives and only improve the
   panels? The recommendation is to build it, because it is the change that turns 14 steps into one place.
2. **Shoot mode:** a mode inside the VP context (recommended) or its own rail entry?
3. **Who drives the shoot:** only the ArtLux operator, or the DP/gaffer from the tablet too? This decides how much of
   UX6 goes over the show-control remote.
4. **First phase:** UX1 + UX2 before Monday, so health and the camera's view are there for the hardware session?

## Sources (2026-12-05)
- Unreal ICVFX Editor: operator panel, inner frustum border, soft edge, overscan as latency buffer:
  https://dev.epicgames.com/documentation/en-us/unreal-engine/in-camera-vfx-editor-for-unreal-engine
- ICVFX camera settings (FrustumOffset/Rotation, BufferRatio, overscan):
  https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/DisplayClusterConfigurationICVFX_CameraCustomFrustum
- The repo's own rules: docs/DESIGN-SYSTEM.md §6 (patterns), docs/WORKSPACE.md (contexts, companion, live previews,
  layoutRev), CLAUDE.md (one element one position, no rAF in components, the doc rule, screenshot redaction).
