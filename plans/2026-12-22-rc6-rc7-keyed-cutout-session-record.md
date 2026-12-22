# rc.6 + rc.7 releases, the keyed cutout (KC1–KC5) — session record (2026-12-21 → 12-22)

For the owner and for the next session: what was released, what testing found and fixed, the keyed cutout feature
(how to use it, how it is built, what was measured), the recipes that worked on the RTX box, and what is open.
Branch: **feat/e0-engine** (worktree `E:\zaki\artlux-dev`). feat/vp (`E:\zaki\artlux`) untouched. Every commit
below is pushed.

> **Continued in [2026-12-22-rc8-session-record.md](2026-12-22-rc8-session-record.md)**: rc.8 replaces rc.7, and is the one installed.

## Commits

| Commit | What |
|---|---|
| `e46b2536` | Engine: a GPU fault names itself in the machine log (D3D12 DRED) — one `GPU LOST:` line with the reason, the GPU work in flight and the faulting allocation. `ARTLUX_ENGINE_DRED=0` turns it off. Cost: none measurable (12.86 vs 12.93 ms). |
| `7f349287` | CI Windows green again: ONNX Runtime + MODNet fetched; the take recorder's test waits for a free slot on WARP. |
| `5a836143`, `c9cda6c1` | CI: **Windows rc builds carry NVIDIA DLSS** (rc tags only) and every Windows engine **NDI**. See *DLSS in the rc builds* below. |
| `5d12c135` | **v0.39.0-rc.6** version + changelog. |
| `aa50b74e` | The Calibrator drops every `engine/` resource (ONNX/MODNet had slipped in) — the rc.6 tag was MOVED onto this commit (nothing had been published from the first tag). |
| `1dfbe6d1` | Engine 3D window: a screen playing a timeline track shows it (it was black). |
| `5e3931b2` | **v0.39.0-rc.7** version + changelog. |
| `5d41fd15` | The machine log keeps the engine's timing lines whole (stats lines up to 4000 characters; others still 600). |
| `7d4b578b` | Keyed cutout **KC1–KC3**. |
| `fd6f0c79` | Keyed cutout **KC4–KC5**. |
| `91809355` | A talent card is picked, outlined and framed as drawn (engine window). |

## Releases

- **v0.39.0-rc.6** — published pre-release (GitHub), Windows/macOS/Linux, Show + Calibrator. First rc with DLSS.
  The first tag build failed on the **Calibrator** (`resources\engine exists`): the VP merge added ONNX Runtime + MODNet
  to the Windows `engine/` resources and the Calibrator's drop list never named them — invisible until CI started
  fetching ONNX (`7f349287`). Fix: the Calibrator drops anything bound for `engine/`, and `verify:invariants` checks
  the Calibrator config. The tag was deleted and re-pushed on the fix (owner's choice; nothing had been published).
- **v0.39.0-rc.7** — published pre-release. Over rc.6: the engine window's timeline-track screens.
- **Installed on the RTX box:** *ArtLux Show 0.39.0-rc.7* (`C:\Program Files\ArtLux`, replaced rc.2 → rc.6 → rc.7).
  Installed files checked: DLSS DLLs and licence match the pinned SHA-256, the engine links NGX and NDI, the rc.7
  app carries the timeline-screen fix. *ArtLux Dev* is still the older local rc.5-line build.

### DLSS in the rc builds (owner, 2026-12-21)

The owner asked for DLSS + NDI in the rc builds ("learning purpose, non commercial"). The NVIDIA RTX SDKs licence
allows redistributing the runtime inside an application, with conditions — implemented:
- the DLLs come from NVIDIA's **public** DLSS repo, tag v310.9.16, every file **SHA-256-pinned**
  (`scripts/fetch-dlss.cjs`); their licence ships beside them (`engine/NVIDIA-DLSS-LICENSE.txt`);
- the credit is on the **splash and in About** (`shared/credits.ts` `LICENSE_DLSS`, only when the package carries it);
- **rc tags only** (`ARTLUX_RELEASE_DLSS`, set by `build.yml` on a Windows `v*-rc.N` tag; `package-app.cjs` refuses
  it for any other version) — a **final** release still has no DLSS. NVIDIA must be told before a commercial release.
- NDI: CI installs the NDI 6 SDK (Authenticode-checked, Vizrt), so every Windows engine has NDI.

## Found by testing, and fixed

| Found | Fix |
|---|---|
| **3D → VP with Rendered on froze the screen ~10 s** (owner). Not reproducible in 240 + 2000 + 240 loop cycles; the TDRs in the event log matched other moments. | Not fixed — **made visible**: DRED (`e46b2536`). If it happens again the machine log has one `GPU LOST:` line saying what faulted (docs/LOGGING.md → *A frozen screen*). |
| **Engine 3D window: a screen showing a timeline track was black** (owner, truck scene, rc.6). The editor sent such a screen with no surface; and nothing composited the layer for the window unless a Virtual camera existed. | `1dfbe6d1`: the screen names the layer's hidden surface (`venuelayer:<id>`, now in `engine/venueLayerId.ts`), and nativeLink composites the scene's layers while the window is open. |
| **The machine log cut the engine's stats lines at 600 characters** — a Full-look profile lost every GPU pass after the splats. | `5d41fd15`: `consoleTap.ts` keeps `artlux-engine: stats …` lines up to 4000. |
| **A selected talent card's outline was a box beside the person** (engine window; also its click area and framing). | `91809355`: `plane_quad` — picks, outline and framing use the card as drawn. |
| Calibrator packaging refused (rc.6). | `aa50b74e` (above). |

Not fixed, noted:
- **NVIDIA warp regions restored from a Claude temp file** in the OWNER's profile at every start:
  `restored 3 region(s) from …\AppData\Local\Temp\claude\battle\blendtest\rig-3p-2026-10-25.mpcdi` (a 2026-10-25
  battle-test calibration). Left alone (owner's profile) — check *Outputs* if a screen looks warped.
- Broadcast mode logs once at start: `No handler registered for 'panel-window:out'` (harmless; a full-editor channel).
- The engine's DLSS only starts when the 3D window is opened from the editor with Rendered on (by design).

## Measured on the truck scene (installed rc.6 / rc.7 and test builds)

- **Editor load** (`test:editor-load`, truck-scan, rate 60, 30 s): editor 60.0 fps, p99 16.8 ms, 0 frames > 25 ms;
  engine 300 ticks / 5 s, tick p99 5.3 ms; wire 30.0 changes/s (29.97 film), 0 hitches. Same as rc.5.
- **Video smooth** (`test:video-smooth`, the 5.7K truck film): all 14 checks OK (loop region, across the end, 18
  paused steps). The steps logged 8 short seek waits (18–94 ms; rc.5's run had 2), all inside the 600 ms limit.
- **Engine window**: DLSS Quality + Ray Reconstruction start ("DLSS Quality draws the scene at 853×507 for 1280×760").
- **Broadcast windowed, Virtual camera Full look** (engine timing on, 2 min, steady state):

| | look3 (no talent) | truck-talent (keyed 1080p60 dancer) |
|---|---|---|
| engine tick p50 / p99 | 0.68 / 1.69 ms | 2.19 / 3.56 ms (key 0.93 ms + a second film) |
| Virtual camera frame p50 / p99 | 3.78 / 15.4 ms | 4.83 / 6.8 ms |
| ↳ GPU (whole frame) | 2.54 ms | 2.46 ms — the card costs nothing measurable |
| ↳ GPU splat draw + sort (1M splats) | 1.58 + 0.48 ms | 1.46 + 0.47 ms |
| ↳ CPU recording the GPU commands | 3.30 ms | 3.70 ms — the biggest single cost |
| output window | 60 fps | 60 fps |
| editor | 60 fps, 0 slow frames | 60 fps, 0 slow frames |
| engine CPU / GPU / power | 45 % of a core / 23 % / 108 W | 64 % / 30 % / 120 W |

The ray-traced lighting, AO, haze and SMAA together are well under 1 ms of GPU in this scene. One 13 ms late film
frame in the look3 run (two 59.6 windows) was not pinned down (loop wrap or disk).

## The keyed cutout — a green-screen person standing IN the 3D scene

Plan + decisions: `plans/keyed-cutout.md` (owner surveyed UE5 / disguise / Aximmetry / Zero Density first, then
decided: build KC1–KC5, the card **faces the camera**, light **as shot**, test with Mixkit clips; the Shaded look
shows it too). Usage: `docs/VIRTUAL-PRODUCTION.md` → *A keyed person in the 3D scene*.

### How to use it (operator)

1. A surface for the green-screen video (a clip, or a Camera feed).
2. A **Key** surface: *Plate* = that surface, *Over* = **Transparent (a cutout)**. Set the key (look at *Matte*).
3. In the 3D view add a **Screen**, show the Key on it, tick **Cut out**. It is now a **talent card**:
   **Height** (m), **Crop** left/right/top/bottom (%), **Face the camera** (on), **Stand here…** (then click the floor).
4. With *Rendering ▸ Shadows / Reflections* on, the person casts their own shadow and shows in reflections.

### How it is built

- **KC1** `keyer.rs`: `Settings.transparent` — the composite is the foreground **premultiplied**, alpha = the matte (no
  world, no finishing). `preview.rs set_alpha`: a transparent Key's preview to the editor keeps its alpha.
  Test: `keyer::tests::transparent_is_the_premultiplied_foreground_with_the_matte` (α = matte exactly, screen 100 %
  clear, actor 100 % solid, Black unchanged).
- **KC2** editor: `SceneModel.cutout`; `surfaceTextureCache` shows an engine-drawn surface's own picture
  (`previewDrawable`, as the Output Preview) instead of its info card; `PlaneObject` alpha-tests + blends.
- **KC3** engine: a cut-out plane draws at a 0.5 cutoff (`CUTOUT_AT`), its premultiplied picture divided back
  (`flags.z` 2), casts its shape through the mask shadow caster.
- **KC4** `card_matrix` (view3d.rs) and `PlaneObject`: feet at the model's position, height = scale, width = picture
  aspect after the crop, yaw toward each view's camera (or fixed). `SceneModel.cardFixed`, `cardCrop`. The editor
  sends a card its FEET (group matrix). Unit test `a_talent_card_stands_on_its_feet_and_faces_the_camera`.
- **KC5** the rays: each card's live matte is written (GPU, `CARD_MASK_WGSL`, when its picture or crop changes) into
  the alpha-mask atlas's last `CARD_MASKS` (8) layers; its record is a PICTURE with `ext.z` = the matte
  (`mask_code`) and `ext.w` = the crop (`card_crop`) — `rt_alpha_ok` tests the matte like a leaf's, `card_uv` crops its
  picture in reflections / photo mode, the bounce skips it (a person is not a light).
- Guards in `verify:invariants` (the talent-card check; the Calibrator config; the engine-window layer surfaces).

### Measured

- `npm run test:engine-card-shadow` — floor under the card's transparent squares **226.4** (= no card), under its solid
  squares **116.0** (= an opaque card).
- `npm run test:engine-card-reflect` — solid squares reflected green **63.0** (= opaque card), transparent **0.0** (= no card).
- Regression on the same build: `test:engine-leaves`, `test:engine-reflect`, `test:engine-shadows` all pass.

### Demo projects (copies, `E:\zaki\rc2-test\vp-truck\`, not in git)

| File | What |
|---|---|
| `truck-talent.artlux` | **the demo**: Mixkit 28289 dancer (1080p60) keyed, cut out, standing on the street in front of the truck (placed with Stand here, crop 32/32/12/0 %, 1.5 m). Ray features off (the owner's look3 look). |
| `truck-key.artlux` | Mixkit 28286 (medium shot) behind the cab. |
| `truck-key-shadow.artlux` | the same with the driveway HDRI + rays on, scan relit (the relit scan looks patchy). |
| `card-shadow.artlux` | the card alone on the stage floor under an HDRI. |

Clips: `E:\zaki\artlux-vp-artifacts\test-clips\` (28286 / 28293) and `…\test-clips\web\mixkit-28289-1080.mp4` — Mixkit
free licence, testing only, not in the repo.

### Open (keyed cutout)

- The engine's card edge is a hard 0.5 cutoff smoothed by DLAA/SMAA — a **blended edge pass** is the refinement.
- **KC6** projector / LED path (calib3d), **KC7** a card following a tracked person (LiDAR / Augmenta / MediaPipe) — later.
- Untested in the truck demo: the shadow / reflection (its rays are off and its scan "as captured" takes no light).
- A dancer's arms can leave a 32 % side crop; 25 % suits that clip better.

## Recipes that worked (RTX box)

- **Build the engine** (only this way — plain cargo has no DLSS):
  `PATH=/c/Users/Ateliernum/.cargo/bin:$PATH NGX_SDK_DIR=E:/zaki/STREAMLINE/sl/external/ngx-sdk NDI_SDK_DIR='C:\Program Files\NDI\NDI 6 SDK' LIBCLANG_PATH='C:\Program Files\LLVM\bin' ARTLUX_ENGINE_NDI=1 node scripts/build-engine.cjs`
- **A test app**: `node scripts/package-app.cjs show --channel=dev --dir --no-engine` → `release/dev/win-unpacked/ArtLux Dev.exe`
  (check its exit code — a failed `verify:invariants` inside it leaves the OLD build in place, and a test then
  measures the old code: it happened once this session).
- **Engine tests**: `node scripts/test-engine-<name>.cjs --packaged "release/dev/win-unpacked/ArtLux Dev.exe"` with
  `MSYS_NO_PATHCONV=1`; each launches and closes its own instance.
- **Profiling**: launch with `ARTLUX_ENGINE_STATS=1` (+ `--broadcast` for the show path); the machine log then has
  `stats render / vpfull / output / mp4 / stdin` lines every 5 s (now whole). Aggregate steady state (skip ~15 s).
- **Capturing the engine window**: it is a native window — CDP cannot see it. Screen-copy its rect after bringing it
  to the front (an ALT key tap first, or Windows refuses `SetForegroundWindow` and you capture what covers it).
- **Driving the editor**: CDP port via `ARTLUX_CDP_PORT`; a real mouse click at coordinates for 3D picks (Stand here);
  React inputs set through the native value setter + `input` event.
- Always: a scratch `--user-data-dir`, `ARTLUX_NVWARP_PRETEND=1`, ONE instance at a time (count 0 before launching,
  `taskkill /PID <own> /T /F`, count 0 after). Never the owner's profile or session without asking.
