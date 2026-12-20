# VP — Virtual production with VIVE Mars CamTrack (evaluation + plan, for the owner's review)

## Decisions (owner, 2026-12-04 — answers to §12)

| Question | Decision |
|---|---|
| First target | **Projection VP** (rear projection / a projection-mapped set) first. LED-wall ICVFX and green screen / AR follow, served by the same VP3 core. |
| Hardware on hand | **VIVE Mars kit with 1 Rover**, a **professional RTX card**, a **Blackmagic DeckLink SDI card**, and a **genlock generator**. **No** FIZTrack, **no** LED wall/processor, **no** NVIDIA Sync card. |
| Lens data | **Import Mars's calibration, then verify in ArtLux** (§4.4). Recalibrate in ArtLux (ChArUco wizard) only when the check fails. |
| Generative AI | **ComfyUI through ComfyQ** (github.com/b2renger/ComfyQ), on **several machines**, so the show/server PC computes nothing. **ArtLux dispatches** the jobs (§9.0). |
| Unreal interop | **OpenTrackIO output, later.** It is small once VP1 exists. ArtLux stays the main renderer. |

**What the answers change:**
- **Projection first.** VP3's first wall is a projected screen calibrated with our calibration plugin, and LED-specific
  work (canvas maps to an LED processor, pixel pitch, moiré, frame multiplexing) moves after VP8 until a wall is
  available.
- **One Rover**, so multi-camera (VP9) cannot be tested and is parked.
- **No FIZTrack**, so zoom and focus are fixed: a prime or a taped zoom, one lens-profile sample per focus mark, entered
  by hand. Lens encoders are wired in only when one is borrowed.
- **No Sync card** (§5.1). The pro RTX can join swap groups across its *own* outputs, but locking to the **studio
  genlock** needs the Sync card. Until one is borrowed, we lock **render** to the Mars packet clock (Mars takes the
  generator's reference) and to the **DeckLink's reference input**, not **scanout**. That is good enough for projection,
  because projectors re-time their input anyway, and it is not good enough for LED walls.

**Status:** planned and decided 2026-12-04, on branch **`feat/vp`** (off `feat/e0-engine`). The VP0 tools exist (`scripts/vp-freed-logger.cjs`, `scripts/vp-freed-send.cjs`, `scripts/lib/freed.cjs`). **VP0 starts Monday 2026-12-07 on the RTX A6000 machine**, and the runbook is [vp-kickoff-a6000.md](vp-kickoff-a6000.md). The owner's ask: *"implement virtual production in
artlux using vive mars system — a very detailed plan using state of the art in 2026, also taking into account the
latest technologies of generative AI."* Branch `feat/e0-engine`. The rendering half needs the **native engine**,
so it is **Windows only**, the same as the engine. The editor's own 3D view on macOS/Linux
gets a preview and nothing more.

---

## 1. The short answer

- **What virtual production means here.** A real cinema camera films actors in front of a screen. The screen shows a
  3D world drawn **from where the camera is, through the lens it has on**, so the background has the right parallax,
  perspective and focus in camera. The camera's position, rotation, zoom and focus come 30–60 times a second from a
  tracking system. That system is the **VIVE Mars CamTrack**.
- **What Mars gives us.** One small box plus up to **three Rovers** (one Rover = one VIVE Tracker 3.0 on a camera) and
  SteamVR Base Stations 2.0. It sends each camera's pose and its lens encoders over the network as **FreeD**, the
  29-byte broadcast standard, or as **Unreal Live Link**, which only Unreal reads. It has a **genlock input (BNC)**, a
  **timecode input (3.5 mm)**, and up to three USB lens encoders (**VIVE Mars FIZTrack**, LOLED Indiemark 2). Its
  Camera Calibration Tool solves the **nodal offset** and the **lens distortion** against the chessboard board that
  comes in the kit. **We read FreeD.** That needs no SDK and no licence, and FreeD also opens the door to every other
  tracker: Mo-Sys, Stype, Ncam, the Sony FR7, OptiTrack's FreeD bridge.
- **The 2026 standard to adopt alongside FreeD is OpenTrackIO.** It is SMPTE RIS-OSVP's free, open camera-and-lens
  protocol: v1.0 released January 2025, Unreal supports it from 5.6, and Mo-Sys, Sony (FR7 v4.00) and Stage Precision
  ship it. Unlike FreeD it carries **timecode, a real lens model** (distortion, entrance pupil, focal length in mm) and
  units. **ArtLux's internal camera-and-lens model should be OpenTrackIO's.** FreeD then becomes the reader that fills
  it, and OpenTrackIO input (and output, for recording takes) comes almost free.
- **What ArtLux already has that matters.** We are not starting from zero:
  - a native **ray-traced renderer** with DLSS (dev only), PBR, HDRI and **Gaussian splats** (G plan, streamed, relit);
  - **output windows** per display with warp/blend and NVAPI scanout warp (`outputs.rs`, `nvwarpManager.ts`);
  - **projective texturing** from a solved camera, in `calib3d.rs`, `projectedMapping.ts` and `projectorBake.ts`. That is
    the same maths as an inner frustum: *draw the world from camera X, project that picture onto screen meshes*;
  - OpenCV calibration in the `calib` crate, NDI and Spout in and out, OSC, and **tracking takes**;
  - **DMX lights and pixel tape driven from the same 3D world.** No LED-volume tool does that natively today, and it is
    our edge (§7).
- **What we do not have.** FreeD/OpenTrackIO input, a **6-DoF camera pose type** (tracking today is 2D people/blobs),
  **off-axis/asymmetric projection** as a general engine feature, a **lens model**, **genlock / frame lock**,
  **timecode input**, **SDI capture and output** (no DeckLink/AJA code), a **keyer**, **colour management** (OCIO/ACES),
  **pixel pitch**, and **any AI runtime** beyond MediaPipe's WASM.
- **The honest position.** Unreal nDisplay, Disguise, Pixotope, Aximmetry and Zero Density own large-scale ICVFX. ArtLux
  should not try to beat nDisplay on a 2000 m² volume. The case for doing VP in ArtLux is three things:
  - **small and medium volumes, run by one operator**, with no Unreal project to maintain;
  - **projection-based VP** (rear projection, projection mapping), where our calibration stack is already strong;
  - **lighting from the virtual world**: DMX heads, pixel tape and LED practicals all follow the scene. That is what a
    lighting and pixel-mapping app adds to a volume.

## 2. What the VIVE Mars sends, exactly

### 2.1 FreeD (type D1, 29 bytes, UDP, one stream per Rover)

| Bytes | Field | Encoding |
|---|---|---|
| 0 | message type | `0xD1` |
| 1 | camera id | 0–255 (Mars: one per Rover) |
| 2–4 | pan | signed 24-bit big-endian, **1/32768 °** |
| 5–7 | tilt | same |
| 8–10 | roll | same |
| 11–13 | X | signed 24-bit, **1/64 mm** |
| 14–16 | Y | same |
| 17–19 | Z (height) | same |
| 20–22 | zoom | unsigned 24-bit **raw encoder** |
| 23–25 | focus | unsigned 24-bit **raw encoder** |
| 26–27 | user / spare | 16-bit (Mars: may carry iris — **verify, VP0**) |
| 28 | checksum | `(0x40 − Σ bytes[0..27]) & 0xFF` |

What FreeD does **not** carry is as important as what it does:
- **No timecode and no timestamp.** We stamp each packet on arrival (`QueryPerformanceCounter` in the engine), and a
  per-camera **delay** aligns it with video (§5.4).
- **No lens model.** Zoom and focus are raw counts. Turning them into a field of view, a focus distance, distortion and a
  nodal shift needs a **lens profile** (§4). Whether Mars puts *calibrated* or *raw* values on the wire once its own lens
  calibration has run is **the first thing VP0 measures on hardware**. The Aximmetry guide implies raw values routed
  through FreeD.
- **No axis convention in the spec.** FreeD is Z-up with pan about the vertical, and each vendor adds its own sign
  flips. Mars has an "Unreal axis" option. ArtLux is Y-up (three.js) in the editor and in the engine. **One function**
  converts FreeD to ArtLux, it has a table test, and every new tracker adds a row to that table and not a new function.

### 2.2 Timing on the Mars side
- With a **reference signal on the REF/BNC input**, Mars sends one packet per video frame, locked to the camera's
  frame rate (23.976 / 24 / 25 / 29.97 / 30 / 50 / 59.94 / 60). Without it, it free-runs. **VP needs genlock to be
  usable on a real shoot.**
- **Timecode in** (LTC on the 3.5 mm jack) appears in the Mars dashboard. FreeD cannot carry it, and Live Link can.
  Whether Mars also outputs TC over the network is to be checked (VP0). If it does not, ArtLux reads **LTC itself**
  (§5.3).

### 2.3 Calibration the Mars tool already does
- **Nodal offset:** the vector from the tracker puck to the lens's entrance pupil (the "nodal point").
- **Lens distortion:** solved against the chessboard board.
- **Origin / floor:** the stage origin is set from a Rover placed on the floor.

We should **import** these rather than redo them when they are good (decision row 3). We should **verify** them with our
own check (§4.4), because a bad nodal offset is the most common reason "the background slides" in VP.

### 2.4 Mars's Live Link output, and why ArtLux reads FreeD (checked 2026-12-05)
The owner asked whether Mars's **Live Link** stream (the one Unreal uses, said to include smoothing) can be used.
What VIVE's own pages state:
- **Transport.** It is **Unreal's Message Bus over UDP** (UdpMessaging). In Unreal you add Mars as a **static
  endpoint** (*Project Settings ▸ Plugins ▸ UDP Messaging ▸ Static Endpoints*, Mars IP + the port from the Mars
  network settings, e.g. 6666), then a *Message Bus Source* of the **"VIVE Live Link"** type.
- **Content.** Each Rover appears as a Live Link **subject** ("Rover 1", …) that drives a CineCameraActor through a
  *Live Link Controller*, under a "Stage Center" actor, after *Recenter* on the Mars dashboard.
- **Not stated anywhere:** no smoothing, filter, interpolation or delay setting is documented for either output. Nor
  is it stated whether Live Link carries zoom/focus or timecode. FreeD does carry FIZTrack zoom/focus (Aximmetry's
  and VIVE's FreeD pages).

**Decision: ArtLux keeps reading FreeD, and does not implement Live Link.**
- **Proprietary format.** Live Link from Mars is Unreal's Message Bus wire format: a segmented UDP protocol with
  Unreal's own struct serialisation, plus VIVE's message type on top. Neither is published.
- **Fragile and legally awkward.** Reading it outside Unreal would mean reverse-engineering both from packet
  captures. That is fragile across Unreal and Mars versions. Epic's source is under the Unreal EULA, so it cannot be
  copied into ArtLux.
- **Where the smoothing probably lives.** It is most likely Unreal-side: Live Link's buffering and interpolation,
  per source. Third-party plugins report that this interpolation itself can cause jitter (Assimilate's Live Link
  plugin turns it off and evaluates "Latest"). It is probably not a better signal coming out of Mars.
- **ArtLux already does the same work, on FreeD and measured:**
  - a one-euro filter (adaptive smoothing: strong when still, light when moving);
  - delay and prediction;
  - the still-camera hold (§5.4, VP fix 83532eb6);
  - automatic delay measurement, which accounts for whatever the smoothing costs in latency.

**VP0 (Monday) adds three checks:**
1. Look in the Mars dashboard for any smoothing/filter option. If one exists, record FreeD with it off and on
   (logger), and compare the still jitter and the lag. If it applies to FreeD, ArtLux gets it for free.
2. Tune ArtLux's one-euro filter on the real still and panning recordings until the picture is steady on the tripod
   without visible lag on a whip-pan.
3. If Mars ever ships **OpenTrackIO**, the open SMPTE protocol, prefer it: it is documented, carries timecode and a
   lens model, and ArtLux already has a reader slot for it (§3.1, `source.kind: 'opentrackio'`).

## 3. Architecture

```
   VIVE Mars ──FreeD/UDP──▶ ┌──────────────── artlux-engine (Rust, Windows) ─────────────────┐
   (Rovers 1–3)             │ trackin.rs  socket per Rover, QPC stamp, ring buffer (2 s)      │
   OpenTrackIO ─UDP/mcast─▶ │ lens.rs     raw zoom/focus → focal, k1..k3, p1,p2, EP shift      │
   LTC (audio in) ───────▶  │ tc.rs       LTC decode → timecode per frame                       │
                            │ vp.rs       inner frustum(s) + outer + wall projection          │
   genlock ─▶ NVIDIA Sync ─▶│ outputs.rs  frame-locked present to LED processors              │
                            │ sdi.rs      DeckLink in (camera feed) / out (program, key+fill)  │
                            └───────▲────────────────────────────────────────┬──────────────┘
                                    │ stdio JSON (config only, ~1 Hz)          │ throttled pose (30 Hz)
                            ┌───────┴────────── main (Electron) ──────────────▼──────────────┐
                            │ plugins/virtual-production/main  — settings, takes, file export │
                            └───────▲────────────────────────────────────────┬──────────────┘
                                    │ plugin IPC                                │
                            ┌───────┴────────── renderer (React) ─────────────▼──────────────┐
                            │ plugins/virtual-production/renderer — VP context, lens editor,  │
                            │ 3D view gizmo of the tracked camera + its frustum, wall setup    │
                            └────────────────────────────────────────────────────────────────┘
```

**Rule 1: the pose never crosses IPC on the show path.** Today the OSC/UDP listeners run in main
(`oscManager.ts`) and forward to the renderer. That is fine for people tracking at 30 Hz, but **VP cannot afford two
hops of JSON** between the packet and the frame that uses it. **The engine binds the FreeD/OpenTrackIO sockets
itself** and samples the pose at render time. Main only sends *configuration* (ports, delays, lens profiles) through the
existing `doc` message. The renderer gets a **throttled copy** for the UI. It is the same "output does not depend on the
UI" doctrine as [engine-decoupling.md](engine-decoupling.md), and it becomes a `verify:invariants` check: *no FreeD
parse in main or renderer on the show path*.

**Rule 2: core stays core.** Persisted types go in `shared/protocol.ts` / `renderer/types.ts`, and behaviour goes in a
cross-process plugin `plugins/virtual-production` with `/main` + `/renderer` barrels (barrel-only imports,
`sideEffects: false`), as CLAUDE.md requires.

**Rule 3: the browser path is untouched.** VP adds nothing to the browser frame engine. On macOS/Linux, and with the
engine switched off in Preferences, the VP context shows a preview of the tracked camera in the editor's 3D view and
says why it cannot output.

### 3.1 New persisted types (sketch)

```ts
// shared/protocol.ts — everything the project file holds; no behaviour.
interface TrackedCamera {
  id: string; name: string;
  source: { kind: 'freed'; port: number; cameraId?: number }
        | { kind: 'opentrackio'; multicast?: string; port: number; sourceNumber?: number };
  axes: 'mars' | 'freed-zup' | 'unreal' | 'custom';   // one convention table, §2.1
  delayMs: number;                                    // tracking→video alignment, §5.4
  predictMs: number;                                  // extrapolation to hide render lag, §5.4
  filter: { kind: 'none' | 'one-euro'; minCutoff: number; beta: number };
  nodal: { t: Vec3; r: Quat };                        // tracker → entrance pupil (from Mars or §4.4)
  stage: { t: Vec3; r: Quat; scale: number };         // stage origin → project world
  lensProfileId: string | null;
  sensor: { widthMm: number; heightMm: number; resolution: [number, number] };
  colour: string;                                     // UI only (selection colour rule: neutral by default)
}
interface LensProfile {                               // OpenTrackIO's lens model, sampled on a grid
  id: string; name: string;
  encoders: { zoom: [number, number]; focus: [number, number] };   // raw range seen
  samples: Array<{ zoom: number; focus: number;                    // normalised 0..1
    focalMm: number; cx: number; cy: number;                       // principal point, normalised
    k: [number, number, number]; p: [number, number];              // Brown–Conrady
    entrancePupilMm: number;                                       // shift along the optical axis
    focusDistanceM: number }>;
}
interface VpVolume {
  walls: string[];            // screen ids (existing screens / GLB modelScreens)
  pitchMm: Record<string, number>;   // per wall: LED pixel pitch (new concept; moiré, §6.5)
  innerFrustum: { cameras: string[]; overscan: number; featherPx: number; mode: 'render' | 'chroma' | 'grid' };
  outer: { source: 'scene' | 'hdri' | 'static'; exposure: number };
  colour: { working: 'acescg'; wallOutput: 'rec709' | 'rec2020-pq' | 'p3-pq'; ocioConfig?: string };
}
```

These are additive optional fields, so no project-file migration is needed and v0.38/v0.39 open such a project and ignore
them.

## 4. Lens: the part that decides whether VP looks real

### 4.1 Model
We use **Brown–Conrady** (k1, k2, k3, p1, p2), a principal point, a focal length in mm, and an **entrance-pupil
shift**, all as functions of (zoom, focus). That is OpenTrackIO's model and the one OpenCV solves. It is stored as a
**sampled grid**, interpolated bilinearly in zoom × focus. Prime lenses are a 1 × N grid (focus only).

### 4.2 Where profiles come from (in order of preference)
1. **Mars's own calibration**, imported from its export or read live if Mars sends calibrated values (VP0 decides).
2. **ArtLux's own solve.** A ChArUco board (better than a plain chessboard, because partial views still solve) is shown
   to the camera through the **SDI/NDI camera feed**. The existing `calib` crate (OpenCV 4.11) runs
   `calibrateCameraCharuco` at each zoom/focus stop the operator steps through. A guided wizard covers it, reusing the
   calibration plugin's wizard frame.
3. **Imported lens files:** OpenTrackIO JSON, Unreal `.ulens` (JSON inside), and the CSVs Mo-Sys/Stype export.
4. **Lens metadata from the camera body.** Cooke /i, ZEISS eXtended Data and ARRI LDS arrive over SDI ancillary data
   or the lens mount. It is a later step (VP8) and needs the SDI path first.

### 4.3 Distortion in the render
The engine renders the inner frustum **undistorted with overscan** (e.g. 10–20 %). A post pass then **applies the lens
distortion**, so that the wall shows what the real lens would bend. That matters for walls near the frame edge and
for AR composites, where a straight CG line on a distorted plate looks pasted on. For the LED case, whether to distort the
inner frustum at all is debated in 2026. Most ICVFX stacks do not, because the *real* lens distorts the wall it films. **We
default to off for LED and on for composite**, and that default is a documented rule.

### 4.4 Verification: a check, not a feeling
- **Nodal check:** a "lock-off" test. The operator pans and tilts the camera on its head while a **grid is drawn on the
  wall at infinity** (a virtual far plane). If the nodal offset is right, the grid does not slide against a physical
  marker on the wall. ArtLux measures the slide automatically from the camera feed (`calib` feature tracking) and
  reports it in pixels.
- **Lens check:** a virtual ChArUco is drawn *on the wall*, the camera films it, and the reprojection error is measured
  in pixels at a set of zoom/focus stops. That gives a red/amber/green per stop. It is the same doctrine as
  `projection-mapping-verification.md`: what the operator is told must be *measured*.

## 5. Sync, latency and time

### 5.1 Genlock and frame lock
- **The target is studio genlock**: one tri-level or black-burst reference feeds the camera, the Mars box, the **NVIDIA
  Sync card (Quadro Sync II / RTX PRO Sync)** on the render PC, and the LED processors (Brompton Tessera, Megapixel
  HELIOS). Then the camera shutter, the tracker sample, the GPU scanout and the LED refresh all tick together.
- The engine already presents with **FIFO, frame latency 1** (`outputs.rs`). We add an **NVAPI frame-lock path** behind
  the same switch that `nvwarpManager.ts` already uses (NVAPI is already a dependency): `NvAPI_D3D1x_*`/Mosaic + Sync
  topology query, swap-group/swap-barrier join for the output windows (DX12 path: `NvAPI_D3D12_*` swap-group, or
  `IDXGIOutput` + Sync's framelock). Swap groups require a **professional RTX/Quadro** card. **On GeForce there is no
  hardware frame lock**, so VP runs free-running there and says so in the UI. That is acceptable for rehearsal and
  previs and not for a shoot. Remember the NVAPI trap on the GeForce test box: tests set
  `ARTLUX_NVWARP_PRETEND`.
- **Without a Sync card**, as a software fallback: the render loop is driven by the FreeD packet arrival (genlocked by
  Mars), with a phase offset. That gives Mars-locked *render*, but not locked *scanout*.

### 5.2 The latency budget (typical, 50 fps genlocked)

| Stage | Frames | Notes |
|---|---|---|
| Mars sample → packet | ~1 | Mars internal; vendor figure to measure |
| Network + parse | <0.05 | engine-side socket |
| Engine render (inner + outer + walls) | 1 | must fit in one frame at the wall's resolution |
| Present (FIFO, latency 1) | 1 | |
| LED processor | 1–2 | Brompton "low latency" mode ≈ 1 |
| Panel + camera exposure | ~0.5 | |
| **Total motion-to-wall** | **≈ 4–5 frames (80–100 ms)** | industry ICVFX is 4–8 frames |

That latency is **visible as the inner frustum lagging a fast whip-pan**. It is mitigated in the following order:
- **overscan** (the frustum is bigger than the lens's view, so a lag does not show the outer frustum's edge);
- **prediction** of `predictMs` with a one-euro filter + a constant-velocity extrapolation (the scene3D "predict (ms)"
  idea, generalised);
- **keeping the render in one frame** (the VP budget forbids 4K path-traced inner frusta; §6.6).

### 5.3 Timecode
- **LTC in:** decode audio LTC from a sound-card input (JUCE engine already opens devices, or a tiny WASAPI reader in the
  engine). It is a well-known algorithm (biphase-mark, 80-bit frame, sync word `0x3FFD`) and lives in `tc.rs`.
- **OpenTrackIO** carries timecode natively.
- **SDI embedded timecode (RP188/VITC)** comes free once the DeckLink path exists (VP5).
- Timecode is attached to **every recorded tracking sample** and to the ArtLux transport. A *"chase timecode"* mode lets
  the scene timeline follow TC, which `plans/multi-machine-sync.md` also wants. One implementation serves both.

### 5.4 Delay calibration, automated
Tracking and video arrive with different latencies. The usual "nudge a slider until it stops swimming" is slow and
subjective, so:
- **Auto-delay:** the operator does a few sharp pans. The engine correlates the **tracker's angular velocity** with the
  **camera feed's global optical flow** (computed on the GPU on the SDI/NDI input), and the lag at the peak of the
  cross-correlation is the delay. It is accurate to a millisecond-scale sub-frame with parabolic peak interpolation.
  Mo-Sys and Pixotope ship variants of this, and it is the 2026 norm.
- The **manual slider + grid overlay** stays as a fallback.

## 6. Rendering: inner frustum, outer frustum, walls

### 6.1 The model (what nDisplay does, built on our pieces)
For each LED wall (a screen mesh, flat or curved, from our existing screens or a GLB's `modelScreens`):
1. **Outer frustum.** This is what the wall shows where the camera is *not* looking. It lights the actors and fills
   reflections. It is rendered **once per wall from a fixed "stage eye"** (or from a cubemap at the stage centre) and
   mapped onto the wall. It can run at reduced resolution and frame rate.
2. **Inner frustum.** The scene is rendered **from the tracked camera**: position = tracker × nodal offset, rotation from
   FreeD, **asymmetric projection** from the lens (focal length + sensor size + principal point), plus overscan.
3. **Projection onto the wall.** For every wall pixel (its 3D position is known from the mesh), project it into the
   inner camera's clip space. If it lands inside, take the inner image (with a **feathered edge**), and otherwise
   take the outer. This is **projective texturing**, i.e. exactly `calib3d.rs`'s render-from-projector and
   `projectedMapping.ts`. It is one compute pass per wall, and it handles curved walls, corners and ceilings for free.
4. **Pixel map to the processor.** Each wall's pixel grid maps to a rectangle of a GPU output that feeds the LED
   processor (HDMI/DP/SDI) through a **canvas map**. It is the projector-output machinery with a new "LED processor
   output" type: no warp, exact 1:1 pixels, per-tile offsets.

### 6.1b How VP3 is built on what exists (found 2026-12-04, while starting VP3)
The engine **already has the inner-frustum mechanism**, as *projected mapping*. A 3D model's content can be projected
from a viewpoint (`Scene3DModel.uvMode: 'projected'`), and that viewpoint can already be **live**: `uvProjFrom` = a
calibrated projector, re-resolved when it moves. It is drawn in both the engine's 3D view (`view3d.rs` `Src.proj`) and
the calibrated projector outputs (`calib3d.rs`, render-from-projector), with occlusion. So VP3 is four steps, and no
new renderer:
- **VP3-1:** a third live source, *project from a tracked camera* (`uvProjFrom = 'vp:<id>'`, `proj.follow`). The
  engine replaces the projection's view/eye **every frame** from its own tracker, with no IPC hop, and redraws while the
  pose moves. Whatever a surface shows (a test grid, a video) is then projected onto the screen meshes from where the
  real camera is. That is the projection-VP inner frustum, and the grid version of it is the nodal check of §4.4.
- **VP3-2:** the surface's picture *is* the virtual world seen from that camera: an offscreen render of a chosen
  "world" (GLB / splat) from the tracked pose with the lens's off-axis projection (`lens.rs`). The first cut reuses
  `calib3d::Renderer` (unlit/own materials, already offscreen-capable). The full `view3d` look (RT, splats) needs
  `present()` split from its window, which is a larger refactor, and is VP3-4.
- **VP3-3:** the outer frustum + feather + overscan, i.e. the part of the screen outside the camera's view, shows the
  outer content, with a soft edge (the projected source's `soft` already exists).
- **VP3-4:** the full renderer offscreen (RT lighting, splats, HDRI) for the world, with budgets measured (§6.6).

### 6.2 Engine work
- **`Cam` grows an off-axis form.** Today `view3d.rs` builds a symmetric `perspective(fov, aspect)`. VP needs
  `Projection::OffAxis { l, r, b, t, n, f }` (or a full 4×4) and **jitter compatibility** for DLSS (dev) / TAA. We add it
  once in the engine's camera type and *everything* gets it: VP, render-from-projector, and a future head-tracked
  anamorphic mode.
- **Multiple views per frame.** Today we have the 4-pane view (`PaneView`). VP needs N inner frusta + M walls +
  outer passes per frame, sharing one scene upload (TLAS, splat sort *per view*: splats are view-dependent and must be
  sorted from the inner camera, which is the most expensive part, see §6.6).
- **Render resolution is set by the camera, not the wall.** The inner frustum resolution = the share of the camera sensor
  that sees the wall × a quality factor. Rendering the inner frustum at 4K when the camera sees 1/3 of a wall is waste.
  We size it from the projected wall area each frame (an adaptive budget, like the splat budget).

### 6.3 Multi-camera (up to three Rovers)
- **Two cameras, one wall:** the inner frusta overlap. The priority is the *active* camera (from a tally input: SDI
  tally, OSC, or the show-control remote). The inactive one gets a "green" or "grey" inner. That is the standard.
- **Frame multiplexing** (Ghostframe, Brompton Frame Remapping, Megapixel's equivalent). The wall runs at 2–4× the
  camera rate, and each camera's shutter is phased to see only "its" sub-frame, so several cameras see their own inner
  frustum at once and a hidden green/tracking frame can be added. It needs **processor support + genlock + shutter
  phasing**. The ArtLux side only renders N full frames per camera frame and tags them in sequence. That is a late phase
  (VP9) and needs the hardware.

### 6.4 Colour (the thing that makes it look like film and not a TV)
- **Working space ACEScg (scene-linear).** The engine already renders linear HDR. We add an **OCIO v2 config**
  (ACES 2.0 studio config, the 2025/2026 default) via a baked 3D LUT + a 1D shaper on the GPU. We do not link the OCIO
  C++ library into the hot path. We bake from it at load in main, or with `opencolorio` Python at build, and ship LUTs.
- **Wall output transform:** Rec.709 / P3 / **Rec.2020 PQ** for HDR walls, with a **calibrated wall** (Brompton
  HDR/Dynamic Calibration, Megapixel) measured *through the camera*. There is a per-wall **camera-matched colour
  correction**: shoot a colour chart *displayed on the wall* and solve a 3×3 + LUT so the wall in camera matches the
  render. That is the ARRI/ICVFX "in-camera colour" workflow, and it reuses the camera feed + `calib` patch detection.
- **Inner and outer exposure separately**, because the outer frustum lights skin and the inner is what the camera reads.

### 6.5 Moiré and pitch
A new **pixel pitch per wall** feeds a **moiré predictor**. From the sensor size, focal length, focus distance and the
camera-to-wall distance, compute the size of one LED pixel *on the sensor* and the circle of confusion at the wall.
When the wall is close to sharp *and* the pixel period is near the sensor's photosite period, the UI warns ("move the
focus 0.4 m off the wall, or open up"). It is cheap, uses data we already have, and nobody wants to discover moiré in
the dailies.

### 6.6 Budgets (to be measured in VP3, these are targets)
- **Inner frustum ≤ 8 ms** at the camera-derived resolution on a 4090/5090-class card, 50 fps.
- **Path tracer (R2) is not a VP inner render.** It is for previs stills. Ray-traced lighting (R4: one bounce, RIS
  shadows) is allowed if it fits.
- **Splats in the inner frustum**: sort cost scales with views. With 3 cameras + 1 outer we need 4 sorts. Use the G3
  LOD cut *per view* with a smaller budget for outer views.
- **DLSS is dev-only**. In stable, VP uses TAA/DLAA-less paths, so the budget assumes no DLSS.

## 7. Lighting from the virtual world — ArtLux's own contribution

This is what we can do that the big VP systems leave to a separate lighting console and a separate pixel-mapper:
- **Image-based lighting to DMX.** Every light fixture in the volume (Kino Flo MIMIK, Quasar Rainbow, ARRI SkyPanel, a
  pixel-tape cove) samples the **virtual scene's light at its position, toward the actors**. Sampling is a cubemap or
  probe at the fixture position, integrated over its beam, and then written as RGB/CCT/intensity to DMX. When the virtual
  sun sets, the real key light warms. LED-volume crews do this today by hand-patching "Pixel mapping from nDisplay"
  through a separate tool (e.g. a media server or a lighting console's pixel mapper). We already sample surfaces onto LED
  fixtures (`sample.rs`) and already drive light fixtures (`fixtureKind.ts`), so it is a new **sample source** ("the
  scene at this point") and not a new subsystem.
- **Pixel tape as a light card.** Linear LED tape on the volume's edges takes the outer frustum along its edge, which
  is what Megapixel's "ceiling bleed" does with panels, but on cheap tape.
- **Lightning, fire, police lights** come from the existing effects/shader content and are synced to the scene.
- **Spectral caveat.** RGB LED panels and RGB pixel tape render skin badly (a narrow spectrum). The 2026 answer is
  RGBW/RGBWW or "spectrally tuned" fixtures. We output to those through the profiles (`FIXTURE-LIBRARY.md`) and map scene
  RGB → fixture emitters with a **spectral solve** per profile (a later step; the first cut is a 3×N matrix).

## 8. Composite modes (no LED wall, or beyond its edge)

All of these need **the camera's picture in the engine**, which today we have only via NDI/webcam:
- **SDI I/O (VP5):** a new engine module `sdi.rs` on the **Blackmagic DeckLink SDK** (DirectShow-free COM API, free SDK,
  redistributable). Capture is 10-bit YUV 4:2:2 at 1080p/2160p, with embedded **RP188 timecode**, uploaded to a texture
  zero-copy where possible (DeckLink's GPUDirect needs a pro card, otherwise one copy). Output is program + **key & fill**
  for a downstream vision mixer, genlocked to the DeckLink's reference input. AJA NTV2 is the second (VP8+). NDI stays
  for low-cost/remote setups, but it adds latency, so it is not for tracking-critical composites.
- **Green screen (virtual studio):** a **GPU keyer** in the engine. The baseline is a modern colour-difference keyer with
  spill suppression, edge blending and a garbage matte from the *known* wall geometry. It is **AI-assisted** (§9.3) where
  a key is hard.
- **AR (graphics in front of talent):** a virtual object renders over the camera feed. Occlusion of the actor comes from
  a **depth/matte** (AI segmentation, §9.3).
- **Set extension:** beyond the LED wall's edge in the camera frame (top, sides), the engine replaces the camera image
  with the render. The wall's silhouette in camera space is *known* from geometry + lens, so the mask is analytic and
  needs no keying. That is the single most useful composite for a small volume.

## 9. Generative AI — what the 2026 state of the art can and cannot do on set

### 9.0 Where generation runs: a ComfyUI farm behind ComfyQ, dispatched by ArtLux (owner's decision)
The owner already runs **ComfyQ**: a booking and queue front-end for ComfyUI, written in Node, Express, Socket.IO and
SQLite. It has one "lane" per served workflow, each lane runs its own ComfyUI process, and machines are found on the
LAN by a beacon and `GET /federation/self`. ComfyQ itself is **one machine per server**, and its own plan calls
multi-node "future work" with "no cross-instance job routing". The owner wants several machines so that **the
show/server PC computes nothing**. **ArtLux does the dispatching**, and ComfyQ stays unchanged:
- **Discovery.** Main-side, the plugin listens for ComfyQ's LAN beacon and asks each machine for `/federation/self`. That
  gives its served workflow(s), its lanes' ComfyUI ports and whether it is busy. A machine list in the VP settings can
  pin or exclude machines, or add one by address (for networks where broadcast is blocked).
- **Jobs.** Each ArtLux AI feature *is* a ComfyUI workflow, stored in API format (`*.api.json`) with a small manifest of
  its inputs and outputs, i.e. the same `workflows/<id>/` + `.meta.json` shape ComfyQ uses, so the same folder serves
  both. Examples: depth + segmentation layers, inpaint/outpaint, text → panorama/HDRI, image → 3D prop, video matting
  for prep, and later Marble-style world nodes when ComfyUI nodes exist. ArtLux picks a free machine that serves the
  workflow, uploads the inputs (`/upload/image`), posts the graph to that lane's **ComfyUI `/prompt`** with the
  parameters filled in, follows progress on ComfyUI's WebSocket, and fetches the results from `/history` + `/view`
  into the project's `assets/`, with the provenance sidecar (§9.6, adding machine and workflow hash).
  - We talk to **ComfyUI's own HTTP API**, which is stable and documented, and **not** to ComfyQ's internal job routes
    and Socket.IO events, which are undocumented and could change.
  - We respect ComfyQ's bookings: a machine whose lane is booked by someone else is "busy". A **reservation** is made through
    ComfyQ's booking event when we can do so without guessing its API, at the latest in VP6-2, after reading
    `server/routes/jobs.js` and `realtimeBus.js`.
- **Balancing.** Each job goes to the least-loaded machine that serves its workflow. A batch (e.g. 12 layers to
  inpaint) is split across machines. A machine that drops out has its jobs re-queued, and a job is retried at most twice.
- **Show safety.** All dispatch traffic runs in **main**, and none of it runs in the engine. The show PC does no
  inference. **No job is dispatched while the transport plays in show mode** (a guard and an invariant), and results
  only *land* as files, so nothing generative reaches the wall live.
- **Security.** ComfyQ is classroom-trust (a typed username, an optional admin password) and ComfyUI has no auth at all.
  The farm therefore belongs on the production LAN, never on the internet. ArtLux shows each machine's address and
  never sends project media to a machine the operator has not listed or accepted.
- **Licence.** ComfyQ states no licence (read 2026-12-04). We **do not copy its code**, we only speak ComfyUI's API to
  machines it runs on. Ask the author before reusing anything from the repo.
- **Cloud models** (Marble, hosted image models) stay possible as an *extra* ComfyUI node or a direct call with the
  operator's key (§9.1), always optional.

**One rule over everything:** generative models are **preparation tools, never the show path**. Every generated
result is **baked to a file in the project's `assets/`** (portable, reproducible offline, the venue has no internet).
Nothing generative runs between the tracker and the wall. Two reasons:
- **Temporal consistency.** 2026 real-time video models still hallucinate and drift under a moving camera, and the parallax
  is not physically right.
- **Show stability:** a GPU-hungry model next to the renderer will drop frames.

Practitioners report the same thing in 2026: AI fills **backgrounds and surfaces**, while the creative team keeps the
**structure**. An AI environment is hard to edit *on the wall* once generated, and it brings perspective
inconsistencies and legal/training-data questions (Definition, Post Magazine, BUAs ICVFX report).

### 9.1 Worlds: text/image → a 3D background we can render with parallax
- **World Labs Marble** (generally available since late 2025) generates a navigable 3D world from text, images or
  video and **exports Gaussian splats** (`.spz`, `.ply`; ~2M and ~500K tiers, **real-world units, OpenGL or OpenCV
  convention since Jan 2026**) plus a textured mesh (GLB). From Oct 2026 a `posedImages2Splats` API turns posed RGB-D
  views into a refined splat. **Our G-plan renderer already reads `.spz`/`.ply` and relights, streams and shadows
  splats**, so a Marble world is a VP background with real parallax on day one. The integration is:
  1. **Import** (already works: the `.spz`/`.ply` readers; verify units + axis with a Marble export, VP6-1).
  2. **Generate from inside ArtLux** (optional): a "Generate world" dialog calls the World Labs API with **the
     operator's own API key** (stored in the OS keychain via Electron `safeStorage`, never in the project). Prompt and
     reference images go in, and the result downloads into `assets/` with a provenance sidecar (§9.6). The Pro plan's
     commercial-use terms are the operator's responsibility, and the dialog says so.
- **Others to evaluate in the same slot** (the same import path, no per-vendor code): Tencent **HunyuanWorld** (open
  weights, panorama → layered 3D), Google **Genie 3** / Odyssey-style interactive world models (**not exportable**, only
  streamed video, so they are previs only, see §9.4), and **Skybox-style 360° panorama** generators for the outer
  frustum / HDRI.
- **Limits to state in the docs.** Generated worlds are **static** (no moving characters or dynamics), and detail falls off
  away from the generated "viewing area". Keep the camera's moves inside it, and use the G-plan **floor / bounds** tools to
  show that area in the editor.

### 9.2 2.5D: a still image → parallax layers (fast, cheap, art-directable)
This is the Cuebric approach, and very effective for VP backgrounds that are far away:
- **Monocular depth.** We run **Depth Anything 3** / **MoGe-2** (metric depth + normals, 2025–2026 state of the art,
  permissive licences for the small models: *check each at VP6*) on a still. Then we **segment it into depth layers**
  (SAM 2/3 for object masks) and **inpaint** each layer's disoccluded background (FLUX.1 Fill / SDXL inpaint class
  models, or the cloud equivalents). The result is cards at their depths in the scene, which gives good parallax for a
  camera that moves less than the scene depth.
- **Runtime (superseded by §9.0: these run as ComfyUI workflows on the farm).** The original idea, kept as the fallback
  for a single-machine install with no farm: they run in a **separate sidecar process**
  (`artlux-ai.exe`, ONNX Runtime with **DirectML** on any GPU, **TensorRT EP** on NVIDIA when present), launched on demand
  and killed after. The model weights are downloaded on first use into `userData/models/` with a hash check, the same
  doctrine as `fetch-dxc.cjs`. **Nothing ships inside the installer.** The sidecar is never running while the show plays
  (a guard in `engineHost`-style code: the sidecar refuses to start while the transport is playing in *show mode*).

### 9.3 AI for keying, mattes and depth (the composite modes)
- **Real-time matting.** Robust Video Matting-class / **MatAnyone** (2025) / SAM 2-3 video segmentation give an actor
  matte *without* a green screen. That makes AR occlusion and set extension work when the actor crosses the wall's edge.
  Real-time at 1080p is feasible in TensorRT on a 4090/5090. It runs **in the engine process on its own CUDA/DX stream**
  only if measured to stay inside the frame budget. Otherwise it runs at half rate and is temporally upsampled. This is
  the **one** AI feature allowed near the show path, it is **opt-in per camera**, and its frame time is shown live.
- **Hard keys:** AI refinement of hair and motion blur from a colour-difference key + a learned refinement net.
- **Depth for AR occlusion:** a stereo/mono depth net at low resolution, used only as an occlusion hint and never for
  geometry.

### 9.4 Real-time generative video ("neural rendering") — research spike, not a feature
- Causal/streaming video diffusion (StreamDiffusion v2, Self-Forcing-class autoregressive models, interactive world
  models like Genie 3 and Odyssey) can restyle or "dream" a frame stream at interactive rates in 2026. **None is
  geometrically consistent under a tracked camera**, and the inner frustum needs exact parallax.
- What they *can* do on a VP stage, in decreasing order of usefulness:
  1. **Look-dev and previs:** restyle the engine's render ("rainy night", "1970s film stock") on a monitor, *not the
     wall*, to agree on a look before building it properly;
  2. **The outer frustum's ambient content:** sky, clouds, crowd far away. It is lit and reflected but not read by the lens,
     so inconsistency is invisible;
  3. **Texture and detail enhancement** guided by our depth + normals + motion vectors. This is the "neural render pass"
     direction (NVIDIA RTX Neural Rendering / neural materials). It is promising, and it is DLSS-licence territory.
- **Plan:** one spike (VP10) that feeds our G-buffer (depth, normals, albedo, motion vectors) to a streaming diffusion
  model over Spout/NDI from a separate process. It reports quality and latency, and it builds no product code until the owner
  sees it.

### 9.5 Generative assets and an AI operator assistant
- **Text/image → 3D props:** TRELLIS 2 / Hunyuan3D 2.5-class models (open weights) or cloud services produce GLB props
  for set dressing. The import path is the existing GLB path, so the only work is a "Generate prop" dialog on the same
  sidecar/keys framework.
- **Text → HDRI / panorama** for the outer frustum and the image-based lighting (§7): the same framework.
- **Outpainting a splat or panorama** beyond its captured area, to fill holes where the camera sees past the capture.
- **Natural-language operator assistant (optional, VP11):** an LLM (Claude via the Anthropic API, the operator's key)
  with **tools over the ArtLux scene graph**, e.g. "move the sun 20° lower", "warm the outer frustum 300 K",
  "store this as cue 12". It reuses the OSC/show-control command surface as the tool set, so the model can only do what an
  OSC client can. It is cheap to build once the commands exist, and it is never required.

### 9.6 Provenance, rights and privacy (non-negotiable)
- **Every generated asset gets a sidecar** `<asset>.gen.json`: model, version, provider, prompt, seed, input images'
  hashes, date, and the licence/terms URL. If the provider supplies **C2PA** credentials, we keep them. Productions are
  asked for this in 2026 (studio AI policies, union agreements), and the sidecar is what answers.
- **Nothing leaves the machine without an explicit operator action** on a dialog that names the provider. No telemetry,
  and no prompt or image is sent by default. API keys are kept per machine in the OS keychain, never in projects and never in
  logs (`machine logging` redacts them: a `verify:invariants` check).
- **Talent likeness:** we do not build features that generate or alter performers' faces or voices. Matting and
  segmentation (§9.3) only *separate* the performer from the background.

## 10. Phases — each one shippable, each with a gate

| Phase | What | Gate (measured, not felt) |
|---|---|---|
| **VP0** | **Hardware survey.** Mars on the network with the owner's camera. Capture FreeD with a dgram logger script (`scripts/freed-logger.cjs`, a `dgram` listener in the style of the existing ArtDmx test listeners). Record raw vs calibrated zoom/focus, axis signs, packet rate with/without genlock, user bytes, TC availability. | A written table in this plan's §2, from the real device |
| **VP1** | **Camera tracking input.** Engine `trackin.rs`: FreeD reader (+ OpenTrackIO JSON/CBOR reader), axis table, per-camera ring buffer, delay, one-euro filter + prediction. `TrackedCamera` type. VP plugin: a **Virtual Production** context (rail entry), a camera list, live numbers, **the tracked camera drawn in the 3D view** with its frustum. A replay mode from a recorded FreeD file, so everything after this can be developed without the hardware. | A FreeD file replays; a test script sends synthetic FreeD and asserts the engine's camera pose within 0.1 mm / 0.01°; the axis table test |
| **VP2** | **Lens.** `LensProfile`, Mars import, ChArUco wizard via the `calib` crate, OpenTrackIO / `.ulens` import, encoder → FOV/distortion interpolation; the 3D view's frustum follows zoom live. | Reprojection error < 0.5 px at every calibrated stop on the owner's lens |
| **VP3** | **Inner frustum on a wall.** Engine `Projection::OffAxis`, multi-view per frame, outer (stage-eye) + inner + per-wall projection pass + feather + overscan; "LED processor output" canvas map. Works on any 3D screens, including a **projector screen** (projection VP comes free here). | Nodal lock-off test < 1 px slide at 50 fps; inner ≤ 8 ms on the RTX box at 1080p wall share; frame time logged |
| **VP4** | **Sync + latency.** NVIDIA Sync framelock (pro cards), free-run fallback on GeForce (UI says so), auto-delay from optical flow, LTC reader, timecode on the transport + takes. | Measured motion-to-wall in frames with the moving-bar test card + a high-speed phone; auto-delay within ±2 ms of manual |
| **VP5** | **SDI.** DeckLink in/out (`sdi.rs`), RP188 TC, key & fill out, camera feed in the 3D view and in the wizards. | 1080p50 in→out loop latency measured; TC frame-accurate over a 10-min run |
| **VP6** | **Generative worlds (prep), on the ComfyQ farm (§9.0).** VP6-1: Marble `.spz/.ply` import verified (units/axes). VP6-2: the farm dispatcher in main (beacon + `/federation/self` discovery, machine list, ComfyUI `/prompt` + WebSocket + `/history`, least-loaded balancing, retries, results → `assets/` + provenance). VP6-3: the ArtLux workflow pack (`workflows/<id>/`: depth layers, inpaint/outpaint, text → panorama/HDRI, image → prop) and the "Generate" dialogs. | A 12-layer inpaint batch split across ≥2 machines with nothing computed on the show PC (GPU load logged); no dispatch in show mode (invariant); a Marble world on the projected wall with correct parallax and scale; provenance file on every generated asset |
| **VP7** | **Lighting from the world.** A scene-probe sample source for DMX + pixel fixtures (§7), per-fixture beam integration, RGBW mapping. | A virtual sunset drives a real RGBW fixture; colour measured with a meter within ΔE 3 of the predicted |
| **VP8** | **Colour + composite.** OCIO/ACES 2.0 LUT bake, wall output transforms (PQ), camera-matched wall correction via chart; keyer; set extension with an analytic wall mask; AR with AI matte (opt-in); moiré predictor; lens metadata from SDI. | ΔE through camera < 2 on a chart displayed on the wall; set-extension seam invisible on a slow pan (owner's judgement + pixel diff) |
| **VP9** | **Multi-camera.** Up to 3 Rovers, tally-driven priority, frame-multiplexing output (needs processor support). | Two cameras each see their own inner frustum on one wall in camera |
| **VP10** | **Spike: real-time generative video** on the G-buffer (outer frustum / look-dev only). | A report + a video for the owner; no product code |
| **VP11** | **Optional: operator assistant** (LLM tools over the OSC/show-control command set). | Every tool call is one the OSC surface already allows |

**The order and why.** VP0–VP3 is the smallest useful system: *a tracked camera + a lens + an inner frustum on a wall
or a projected screen*. That is enough for a real test shoot. VP4 is what makes it shootable on a set, and VP5 opens the
composite modes. The AI work (VP6) is **independent** of VP3–VP5 and can run in parallel, because it only produces
assets the existing renderer already draws.

**Rough size**, by comparison with the engine plans (one plan of D/G size ≈ 2–4 weeks of focused sessions):
- VP0 + VP1: about one G-plan step each;
- VP2: one;
- VP3: the biggest (like D4);
- VP4 and VP5: one each, but **hardware-bound**;
- VP6: one plus the sidecar framework;
- VP7–VP9: one each;
- VP10–11: small.

## 11. Documentation, invariants, tests (the repo's rules applied)

- **Usage docs ship with each phase** (THE DOCUMENTATION RULE): a new `docs/VIRTUAL-PRODUCTION.md` (`hybrid`: setup and
  usage first, a contributor section on the engine passes), in `docs/manifest.json`. A short tutorial in `examples/`
  uses a recorded FreeD file so it works without hardware. The OSC addresses for VP (active camera, delay, overscan) go
  in the generated OSC block.
- **New `verify:invariants` checks:**
  - no FreeD/OpenTrackIO parsing outside the engine on the show path;
  - no AI job is dispatched to the farm (and no sidecar starts) in show mode;
  - API keys never reach the project file or the machine log;
  - the FreeD axis table has a test row for every `axes` value;
  - VP output windows use the same reveal rule (`ready-to-show` + `did-finish-load` + backstop) as every window.
- **Tests** in the `scripts/test-*.cjs` + `scripts/lib/test-app.cjs` style, with a scratch profile (--user-data-dir):
  - `test-freed.cjs`: synthetic FreeD → engine pose;
  - `test-vp-wall.cjs`: render a known inner frustum on a known wall and compare against a golden image;
  - `test-lens.cjs`: a profile interpolation table;
  - `bench:vp`: inner/outer/wall timing at 1–3 cameras.
- **No DLSS in stable**: VP budgets are measured with DLSS off.

## 12. Questions for the owner (answered 2026-12-04 — see Decisions at the top)

1. **First target.** LED wall ICVFX, green-screen virtual studio / AR, or **projection VP** (our strength: rear
   projection or a mapped set, much cheaper than LED)? VP3 serves all three, and the order of VP5/VP7/VP8 changes with the answer.
2. **Hardware.** Do you have (or can you borrow):
   - a Mars kit, and how many Rovers;
   - a FIZTrack;
   - an LED wall + which processor (Brompton/Megapixel/Novastar);
   - a DeckLink card;
   - a **professional** RTX card + Sync card for framelock? (The RTX test box is a GeForce 5090, so no framelock.)
3. **Lens data.** Trust Mars's calibration and import it, or always calibrate in ArtLux (better control, more operator time)?
4. **Generative AI policy.** Cloud services with the operator's own keys (Marble, image models), local open-weight models
   only, or both? Any studio/client AI-use constraints to design for?
5. **Unreal interop.** Do you want ArtLux to *send* OpenTrackIO/Live Link out (so ArtLux drives an Unreal scene while doing
   the lighting), or is ArtLux the only renderer? Supporting OpenTrackIO output is small once VP1 exists.

## Sources (2026-12-04)

- VIVE Mars CamTrack specs (FreeD / Live Link, genlock BNC, TC 3.5 mm, 3 Rovers, encoders): https://mars.vive.com/specs
- Mars + Aximmetry via FreeD (FIZ in the FreeD stream): https://www.vive.com/au/support/camtrack/category_howto/enabling-freed-and-adding-mars-to-aximmetry.html ·
  https://aximmetry.com/learn/virtual-production-workflow/tracking/setting-up-specific-tracking-systems/htc-vive-mars-setup/
- FIZTrack: https://mars.vive.com/post/vive-mars-fiztrack-lens-encoder-now-available-for-purchase · Mars SU7 (jitter): https://mars.vive.com/post/su7-release
- OpenTrackIO v1.0.1 (SMPTE RIS-OSVP): https://ris-pub.smpte.org/ris-osvp-metadata-camdkit/ · Sony FR7 + UE 5.6: https://pro.sony/ue_US/technology/opentrackio · Mo-Sys: https://mo-sys.com/news/smpte/
- Marble exports (SPZ/PLY, units, OpenCV convention): https://docs.worldlabs.ai/marble/export/gaussian-splat.md · https://docs.worldlabs.ai/marble/export/specs ·
  https://radiancefields.com/world-labs-opens-gaussian-splat-creation-in-marble
- AI in VP practice 2026: https://definitionmagazine.com/features/ai-on-the-virtual-stage/ ·
  https://www.postmagazine.com/Publications/Post-Magazine/2025/November-December-2025/Outlook-The-future-of-AI-in-virtual-production.aspx ·
  https://cradle.buas.nl/gem/short-report-ai-tools-in-icvfx/ · Splats in VP (Filmakademie): https://blog.siggraph.org/?p=20591 · Cuebric: https://theasc.com/article/seyhan-lee-launches-cuebric/
- Not verified by search for this plan, so it is to be confirmed at the phase that uses it:
  - model names/licences in §9.2–9.5 (Depth Anything 3, MoGe-2, MatAnyone, TRELLIS 2, Hunyuan3D, StreamDiffusion v2);
  - NVIDIA swap-group API details for DX12/Vulkan under wgpu (§5.1);
  - whether Mars outputs calibrated lens values or TC over the network (§2).
