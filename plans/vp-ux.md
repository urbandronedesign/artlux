# VP-UX: a better UI/UX for virtual production in ArtLux (plan, for the owner's review)

## Decisions (owner, to answer; see §11)

| Question | Decision |
|---|---|
| Tracking protocol | **FreeD** (owner, 2026-12-05). Live Link is not read ([virtual-production.md §2.4](virtual-production.md)). |
| A separate "ArtLux VP" app, like the Calibrator | **No, VP stays in ArtLux Show** (owner, 2026-12-05). VP needs the engine and everything Show does (mapping, calibration, DMX, cues). It gets a built-in **"Virtual Production" named workspace** and a **"Start in Virtual Production"** option (UX1). It can be revisited after UX3/UX5. |
| Machines | **A control machine and a render machine, at some point** (owner, 2026-12-05): §12, phases R1–R4. Building it ON the planned multi-machine sync, not beside it. |
| The "VP Stage" object (§3): build it, and auto-create the hidden surfaces/bindings | **Build it** (owner, 2026-12-05) — **UX3 built** the same day (below) |
| A Shoot mode (§5.3): a separate context, or a mode inside the VP context | **A mode inside VP** (owner, 2026-12-05) — **UX6 built** the same day (below) |
| Who drives the shoot: the ArtLux operator only, or also the DP/gaffer from the tablet remote | **The DP drives from the tablet too** (owner, 2026-12-05) — built the same day (UX6, below) |
| First UX phase to build | **UX1 + UX2** (owner, 2026-12-05) — built and pushed (2bc71b18) |

**Status:** plan only, written 2026-12-05, on branch `feat/vp`. It follows VP1, VP3 and the offline parts of VP4, which are
built ([virtual-production.md](virtual-production.md)). Everything here builds on the existing shell: contexts, dock
tree, inspector, status bar and F1 help ([docs/WORKSPACE.md](../docs/WORKSPACE.md)), and follows
[docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md). No new visual language is needed.

---

**UX6 built (2026-12-05).** Shoot mode, a mode inside VP, with these decisions taken while building it:
- **The mode swaps the panels, not the layout:** the browser becomes the Shoot panel, the inspector a lock note, the 3D
  handle goes; the Camera View and Health tabs stay where they are (a plugin cannot resize the companion). Enter: the
  **Shoot mode** button at the top of the VP browser or OSC; leave: **Esc** / the button / OSC. Leaving changes nothing
  on the wire.
- **World switch = a Stage edit over WORLD PRESETS** (`VpStage.worlds`): every preset model keeps `vpWorld`, the parked
  ones are hidden, so a parked world never enters the venue. **A cut only** — no dissolve (the engine would have to draw
  two worlds and mix them; not built). A world switch is *not* a scene cue: it is a Stage edit reached by a button or
  OSC (cue → OSC works through the existing OSC tracks).
- **Exposure = a Stage edit too** (`inner/outer.exposure`, stops, saved with the show), applied by a new engine grade
  pass (`vpgrade.rs`, linear light). Outer exposure only for a stage eye's picture. **No colour** (tint/white balance) —
  exposure only.
- **Freeze and Hide inner are live, never saved.** Freeze sends the camera to the engine as a fixed camera at the held
  pose (no engine change); Hide inner promotes the outer source to the screens' only one (`vpHideInner`, at all three
  scene consumers — guarded). Both show on the status chip (FROZEN / INNER HIDDEN) from every workspace.
- **Every control is an OSC address** (`/artlux/vp/…`, docs/OSC.md), through one action layer shared with the panel.
- **The DP's tablet** (owner: the DP drives too): a **Virtual production** tab on the show-control remote — world
  presets, exposure, Freeze, Hide inner, the Stage's state in words; not Shoot mode itself, nothing from the setup. Built
  on a new show-control seam, **tablet sections** (`tabletExt.ts`): a plugin describes its tab as data, the page draws it
  generically, presses come back as `{ kind: 'ext' }` through the locked `/command` route, refusals as a `notice`.
  Gate met on the wire: a tablet world switch (`POST /command` → Art-Net) in a median **33 ms = 2.0 frames**; the Lock
  refuses it (423) and the wall does not move.
- **Record take** (built after, same day): recorded IN THE ENGINE at the packet (`vptake.rs`, a writer thread fed from
  the FreeD reader), every tracked camera, raw + world pose (unfiltered, undelayed — the measured camera) + the LTC
  frame of arrival; `<project>/assets/takes/<name>.vptake.jsonl` + a `.csv` for post written by main at stop; listed in
  a new **Takes** dock tab (VP `layoutRev` 3); Record in the Shoot panel, the Takes tab, the tablet, OSC
  `/artlux/vp/record`; ● REC / TAKE LOST on the status chip. Proven: `test:ltc` (every 50 Hz packet, every sample
  stamped, tc advancing at 25 fps), `test:vp-shoot-e2e` §8 (OSC start, tablet stop, files in the project, no gap, the
  CSV's pan = the sent pan), `test:vp-take` (the CSV). **OpenTrackIO export** (built after, same day): `vpOpenTrackIO.ts`
  writes `<name>.opentrackio.jsonl` beside the CSV (v1.0.1, Z up, the spec's signs — + pan = left; static every 2 s;
  timecode + sub-frame), a "Write again" button per take (`vp:takeExport`); every sample valid against the official
  schema. **Not done:** FBX export, replaying a take into the camera, a slate / notes per take.
- **Not done:** Green inner (VP8), a world dissolve, colour controls.
- **Gate:** `test:vp-shoot-e2e`, on the wire (Art-Net = the wall): an OSC world switch reaches the inner LED in a median
  **34 ms = 2.0 frames at 60 fps** (the gate allows 33.3 ms + 5 ms of timing slack — it is AT the gate, not under it).
  The first build took **100 ms = 6 frames**: the document path alone is 2 frames; the engine re-created the world
  renderer and re-parsed the files on every switch. Fixed: the world document carries the parked models `hidden`
  (loaded, never drawn) and the engine re-bases its renderer in place. Also on the wire: inner −1 stop 255 → 184,
  outer −2 → 134, Reset; Freeze holds through a 90° pan, unfreeze follows; no setup control reachable; Esc changes
  nothing. Full look's world switch is not measured.

**UX4 built (2026-12-05).** The §6 overlays, with these decisions taken while building it:
- **The frustum border is exact geometry, not a shader.** `ndc = k` is a world-space plane, so the border is where the
  frustum's side planes cut each screen triangle (`vpOverlay.ts`, pure), from the projection's own matrix
  (`vpProjection.vpViewProj`). Plain line segments + a band mesh: one implementation for both renderers, and checkable
  to the pixel. Three lines: **frame** (solid, what the lens frames), **picture edge** (fainter, overscan included),
  **feather start** (faintest); the overscan **band** tinted between frame and edge. Accent when its camera (or its
  Stage) is selected.
- **The ghost trails the drawn camera by `delayMs`** (the engine already reports the delayed pose, so the ghost shows the
  distance travelled in one delay — what overscan must cover). Shown while the Health panel is mounted; Health is the VP
  workspace's default dock tab, so in practice it shows in VP whenever a delay is set.
- **"Set stage origin from tracker now" takes the heading only** (yaw), puts the lens at x = z = 0 at its current height;
  tilt and roll stay the tracker's floor calibration. Not undoable, so **Restore the previous origin** is offered.
- **The handle:** a stage eye moves / turns as itself; a tracked camera's handle is its **stage origin** (turn = about the
  vertical only). Shown only while the VP browser is mounted (a plugin cannot ask which context is active). Nodal offsets
  stay typed — they are millimetres.
- **Overlay switches** ("Show in 3D", bottom of the VP browser) are a per-machine view preference, not in the show file;
  the 3D view's own View menu has no plugin seam, so they live with VP.
- **Not done:** clicking screens in 3D to add them to a Stage (the list stays); **world bounds** (needs §9's generated
  worlds to carry a viewing area); overlays in the engine's own 3D window (editor view only).
- **Gate:** `test:vp-overlay` (geometry: every border point at its `|ndc|`, lengths, band area, tessellation, misses, near
  plane; the origin maths through the engine's placement formula) and `test:vp-overlay-e2e` — in the real 3D view the
  picture-edge line sits on the projected red picture's edge (**median 0.5 px, p90 1 px**), the frame line inside it,
  both follow a 4° pan; Set origin brings the picture back to its pre-pan pixel and Restore undoes it exactly; the handle
  drag moves the origin without orbiting the view; the ghost appears with Health. Found on the way: the band at 14 %
  opacity read as a solid frame (blending is in linear light) — 6 %.

**UX3 built (2026-12-05).** As §3 says, with these decisions taken while building it:
- **What the plugin does on its own:** only **creates** — a managed surface or stage eye that is missing (a scene stored
  before the Stage removes it on recall) is put back, under the same id. Every **change** waits for the operator:
  the Stage shows *▲ Modified* with **Re-apply / Keep**. A Stage with an empty `managed` (written into a file, never
  applied) gets a full first compile on load — which is what lets a headless show open a Stage alone.
- **Keep = adopt:** a changed overscan/feather/Look/camera becomes the Stage's; a re-purposed or deleted screen or world
  model leaves the Stage; a managed outer surface re-pointed elsewhere becomes `outer: surface`.
- **The stage eye is managed** (`managed.eye`), created at the tracked camera's stage origin with ≥ 90° FOV; leaving
  *Stage eye* removes it and its surface. Managed ids are readable (`<stage>-inner/-outer/-eye`).
- **One feather per Stage** (not per screen); **the world is global** (the engine draws every `vpWorld` model in every
  Virtual camera), so two Stages with different worlds are not possible yet — a Stage *marks* its world.
- **Not undoable** (the `vp` slice is not in undo; half a Stage in an undo step would leave the two disagreeing).
  Delete asks: *Remove them too / Keep them*.
- **The screens are ticked in a list**, not clicked in 3D (that waits for UX4's 3D overlays/picking).
- **Gate:** `test:vp-stage` (compiler rules, 30 checks) and `test:vp-stage-e2e` — the recipe in **3 actions** (New stage,
  tick the screen, tick the world) in the real app, the engine's picture in the Camera View, *● Ready*, the saved
  primitives, Delete. Found on the way: the project loader dropped every `vp` key but cameras + lenses — **the VP4 LTC
  input was lost on every reopen**; fixed, with an invariant.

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
| **UX1** | Status-bar VP chip, the **Health** dock tab, the §8 small fixes, a cleaner camera-inspector grouping, `layoutRev` bump; the built-in **"Virtual Production" named workspace** + **"Start in Virtual Production"** preference + **"New VP project"** on the welcome screen | From any context, a pulled tracker cable is noticed within 1 s (chip + toast); the owner finds every camera setting without help |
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

## 12. Later: a control machine and a render machine

### 12.1 Why, and the shape
On a real stage the operator's machine and the machine that renders the camera's view should be two PCs. That is how
nDisplay, disguise and Pixotope stages are built, for three reasons:
- **Show safety.** Editing, the AI farm, the UI and a crashing panel never cost the render a frame.
- **GPU budget.** The render PC's GPU does the inner frustum, the Full look and the outputs, and nothing else.
- **Placement.** The render PC sits by the projectors or LED processors, with the Sync card and the DeckLink; the
  control PC sits with the operator, or the DP.

```
 VIVE Mars ──FreeD (direct)──────────────────────────────┐
 genlock ─────────────────────────────────────────┐      │
                                                  ▼      ▼
 ┌──────── CONTROL PC (ArtLux Show, normal UI) ─────┐  ┌──────── RENDER PC (ArtLux Show, render-node mode) ────────┐
 │ authoring: Stage, world, mapping, timeline, cues │  │ native engine: tracking (FreeD in HERE), inner/outer      │
 │ lighting/DMX out (or on the render PC — a choice)│  │ frustum, Full look, projector/LED outputs, Sync, DeckLink │
 │ show-control tablet server, AI farm dispatch     │  │ no editing UI (a status screen + local safety only)       │
 │ Camera View, Health, Checks for EVERY node       │◀─┤ back: poses 30 Hz, health, Camera View (NDI, low-res)     │
 └──────────────── project push, live edits, clock + cues ─────────────────▶│                                         │
                                                                            └─────────────────────────────────────────┘
```

**Rules:**
- **Tracking goes straight to the render PC.** Mars's FreeD destination is the render PC. A hop through the
  control PC would add latency to the one path that cannot afford it (plan §5.2, Rule 1). The control PC gets the
  throttled pose copy back for its UI, exactly as the renderer gets it from the engine today.
- **The render node is ArtLux Show** (`--broadcast` / headless, the existing mode), not a new app. Same engine, same
  project format, same plugin. This is consistent with the "no separate app" decision.
- **No pixels over the network on the show path.** Media and the world live on the render PC: the project is pushed,
  hash-diffed. Only the clock, cues, document edits and small telemetry cross the network. The only picture going back
  is the Camera View preview, as a low-res **NDI** stream from the engine, which already sends NDI of its windows
  (`ndi.rs`).

### 12.2 Built on the planned multi-machine sync, not beside it
[multi-machine-sync.md](multi-machine-sync.md) (designed 2026-08-11, not started) already decides the hard parts for
a master/slave wall:
- a frame-locked **software** clock over Ethernet, with **Quadro Sync** as the hardware answer;
- **local media** on every node;
- the **master pushes** the project, hash-diffed;
- **keep free-running** if the master is lost;
- master/slave as **a setting**;
- a **P0 measurement gate** on LAN jitter.

The VP control/render split is **that plan, with VP extras**. Control = master. Render = a node, which also:
1. receives **live document edits** (not only cues), so moving a screen or changing the world on the control PC shows
   on the wall at edit rate;
2. sends **VP telemetry** back (vpPose, health, engine stats, check results) and the Camera View over NDI;
3. owns the **tracker input** and the **LTC input** (the timecode arrives where the samples are stamped).

**Losing the control PC never stops the render.** It keeps rendering the last document from the live tracker, which is
the multi-machine plan's "keep free-running", and is right for VP: the camera can keep rolling.

### 12.3 What it changes in the UX
- The **Stage outline** gains a **Nodes** block: each render PC with its role, status, GPU, frame time, and which
  outputs and cameras it owns. A Stage names the node that renders it.
- **Health and Checks run per node.** The status-bar chip shows the worst node.
- **Camera View** on the control PC shows the NDI stream from the render node, labelled as such (latency included).
  On a single machine it is the local engine preview.
- **Shoot mode and the tablet** talk to the control PC, which forwards to the nodes. One door, wherever the render is.
- The render PC's own screen shows a **status page**: node name, connected/not, tracking, timecode, frame time, a
  big "RENDER NODE — edit on <control PC>". There are **no editing controls**, so nothing is changed by accident at
  the wall.

### 12.4 Phases (after UX3, because the Stage is what a node renders)

| Phase | What | Gate |
|---|---|---|
| **R0** | = multi-machine-sync **P0**: measure clock-offset jitter on the stage LAN (and on the A6000 + another PC) | the number decides software lock vs Quadro Sync, as that plan says |
| **R1** | **Render-node mode** of Show: discovery, pairing, project push (hash-diffed), live document edits, the status page | an edit on the control PC reaches the render node's output in < 100 ms; pulling the network cable keeps the render running |
| **R2** | **Telemetry back**: vpPose/health/stats/checks per node into the control PC's Health and Checks, plus the Nodes block | a tracker unplugged at the render PC shows on the control PC within 1 s |
| **R3** | **Camera View over NDI** from the render node (low-res, labelled) | visible on the control PC; costs < 1 ms on the render node |
| **R4** | **Several render nodes** (a wall split over PCs, several cameras): the multi-machine plan's frame lock, with the R0 answer applied | two nodes' halves of one wall stay within 1 frame (software) or 0 (Sync) |

The offline parts can be built and tested on **one PC** with two ArtLux instances (scratch profiles, loopback), the
way the VP tests already run. The real gate is the stage LAN (R0) and, for R4, the Sync card.

## 11. Questions for the owner
1. ~~**The Stage object (§3)**~~ — decided: build it (2026-12-05); UX3 built.
2. ~~**Shoot mode**~~ — decided: a mode inside VP (2026-12-05); UX6 built.
3. ~~**Who drives the shoot**~~ — decided: the DP from the tablet too (2026-12-05); built in UX6.
4. **First phase:** UX1 + UX2 before Monday, so health and the camera's view are there for the hardware session?

## Sources (2026-12-05)
- Unreal ICVFX Editor: operator panel, inner frustum border, soft edge, overscan as latency buffer:
  https://dev.epicgames.com/documentation/en-us/unreal-engine/in-camera-vfx-editor-for-unreal-engine
- ICVFX camera settings (FrustumOffset/Rotation, BufferRatio, overscan):
  https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/DisplayClusterConfigurationICVFX_CameraCustomFrustum
- The repo's own rules: docs/DESIGN-SYSTEM.md §6 (patterns), docs/WORKSPACE.md (contexts, companion, live previews,
  layoutRev), CLAUDE.md (one element one position, no rAF in components, the doc rule, screenshot redaction).
