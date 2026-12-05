# VP on the RTX A6000 — Monday 2026-12-07 (for the owner and for Claude)

**What this is.** The plan for the first session with the real hardware. It was written on 2026-12-04 and **rewritten
2026-12-05**, after VP1, VP3, VP4 (offline), the whole VP-UX plan (UX1–UX4, UX6) and the keyer plan. Most of what
Monday was going to *start* is now built and only tested against synthetic tracking. So Monday becomes three things:
1. **measure** the hardware (VP0, unchanged);
2. **prove** what is built, on the real camera;
3. **record** the test footage the green-screen keyer is built from (K0).

It is written for **both of us**: the owner brings the hardware and makes the calls. Claude starts the session with no
memory of this one except this page, the plans and the memory index.

**Read first (Claude):**
- this page;
- [virtual-production.md](virtual-production.md) (the why);
- [vp-ux.md](vp-ux.md) (what was built and how it behaves);
- [vp-keyer.md](vp-keyer.md) (K0);
- the operator guide [docs/VIRTUAL-PRODUCTION.md](../docs/VIRTUAL-PRODUCTION.md);
- the memory index.

## 1. Where we are (2026-12-05)

| | |
|---|---|
| Branch | **`feat/vp`** (off `feat/e0-engine`). Head at the time of writing: `93fa9f70`. The owner merges; Claude never runs `git merge`. |
| Autonomy | **Decided (owner, 2026-12-05):** Claude commits **and pushes** each verified step on `feat/vp` without asking. Identity `urbandronedesign <urbandrone@gmail.com>` + the Claude co-author line. |
| First target | **Projection VP** (owner, 2026-12-04). A green-screen composite is now planned too ([vp-keyer.md](vp-keyer.md)). |
| Hardware | VIVE Mars + **1 Rover**, **RTX A6000** PC, **DeckLink** SDI card, **genlock generator**. No FIZTrack, no LED wall, no NVIDIA Sync card. |
| Camera (owner, 2026-12-05) | **Blackmagic Pocket Cinema Camera 4K** → its **HDMI** out → an **HDMI-to-SDI converter** → the DeckLink. Usually **1080p25**. The camera has **no genlock input and no SDI** — see §4.1 for what that changes. |

**Built and tested, but only with synthetic FreeD** (`scripts/vp-freed-send.cjs`) and synthetic LTC. **Not one of these
has seen a real Mars:**

| What | Phase | Operator guide section |
|---|---|---|
| The engine reads FreeD itself: axis table, delay, predict, one-euro filter, still-camera hold, nodal + stage | VP1 | Connect a VIVE Mars · The camera's settings |
| The tracked camera + frustum in the 3D view, live numbers, VP chip, tracking-lost toasts, **VP Health** graphs | VP1, UX1 | Is it working? |
| Projection from the tracked camera onto a 3D screen (inner frustum), outer frustum, feather, overscan, fixed stage eye | VP3 | Project the world… · Outside the camera's view |
| The virtual world rendered from the tracked camera (Simple look, and **Full**: PBR, RT lights, HDRI, splats) | VP3-2/4 | Show the virtual world… |
| **Camera View** (frame lines, safe areas, overscan, TC) | UX2 | Camera View |
| **Stages** (camera + screens + world, compiled), 3D overlays, Set stage origin from tracker | UX3, UX4 | Set up a shot: the Stage · In the 3D view |
| **LTC in** (sound-card input), every sample stamped | VP4 | Timecode (LTC) |
| **Measure delay** from the camera's own picture | VP4 | Measure the tracking delay |
| **Shoot mode**: world presets, exposure, Freeze, Hide inner, OSC `/artlux/vp/*` | UX6 | Shoot mode |
| **The DP's tablet tab** (show-control remote) | UX6 | Shoot mode (and SHOW-CONTROL.md) |
| **Record take** + CSV + **OpenTrackIO** export | UX6 | Record a take |

**Not built:**
- the **lens** (VP2): a fixed FOV only, so use a prime or a taped zoom;
- **SDI out** (VP5). The DeckLink INPUT (K1) is built but untested on a card: §5.1 step 0 is its first run;
- framelock (no Sync card);
- the **setup assistant** (UX5, which waits for Monday's facts);
- a motion-aware filter. SDI program out (K7-3) is built but has never driven a card — B13 is its first run.

**The green-screen keyer — built 2026-12-05, tested only on downloaded stock clips** ([vp-keyer.md](vp-keyer.md)):

| What | Phase | Proven so far by |
|---|---|---|
| DeckLink input in the engine (v210, format detection, TC, reference lock) + recorded plates through ffmpeg | K1 | `test:engine-vp-feed` (no card: pattern + files) |
| The keyer: auto screen colour, LOCAL screen estimate, linear IBK matte, unmix, despill, shrink/soften, views | K2 | cargo `keyer::tests`, 0.89 ms at 1080p on the 5090 |
| **Learn the screen**: the empty screen measured by the tracked camera, kept in the screen's texture space | K3 | `test:engine-vp-learn`, `test:vp-learn-e2e` (synthetic camera) |
| **AI assist**: MODNet on ONNX Runtime + DirectML in the engine (768 × 448, 8.1 ms on the 5090), the app's MediaPipe as fallback; the mask fills only where sure | K4-1/2 | `test:vp-assist-e2e`, cargo `the_ai_mask…` |
| **Refined edge**: a guided filter snaps the AI's edge to the picture; it draws the outline only off the screen's hue | K4-3 | `assist::tests::mask_quality` (two clips with a synthetic green shirt) |
| Flicker measured (toggling pixels): the AI key 6–12× steadier than the colour key | K4-4 | same harness |
| **No green line around dark hair**: at the outline the AI's fill stands down on the LEARNED screen's hue (bit 16) — so it needs a learned screen; without one the line is fainter, not gone | K4-5 | `E:/zaki/artlux-vp-artifacts/tools/greenline.cjs` on `ai_assist_on_a_clip_video` (as shot over a street video, 1080p25): 50 → 0 stray green pixels |
| **Garbage matte**: the screen models through the tracked lens; off the screen = keyed / the plate / the world (a person the AI sees kept) | K5 | cargo `the_garbage_matte…`, `test:engine-vp-learn` §4 |
| **Finishing**: light wrap; the actor's shadow kept over the world (needs a learned screen) | K6 | cargo `light_wrap_and_shadow…` |
| **Green-screen Stage**: Kind = Green screen makes the feed + key; Shoot mode / tablet / OSC key controls; the take records the key | K7-1 | `test:vp-stage` §9, `test-vp-shoot-e2e` §9 |
| **Plate + matte with a take** (H.264 references + a frame index, by the engine) | K7-2 | `cargo test vprec`, `test-vp-shoot-e2e` §9 |
| **SDI program out** (the key, or key & fill, on a DeckLink's SDI) — **not run on a card yet** | K7-3 | `cargo test sdiout`, `test:engine-vp-feed` §G, `test:vp-stage` §10 |

**Monday is the keyer's first real footage.** The thresholds most likely to need retuning are the hue gates (tuned on
a *recoloured* shirt) — §6.1 says how to check them.

## 2. The machine: what an RTX A6000 means for VP

- **Ampere (GA102), 48 GB ECC, 4× DisplayPort 1.4a, professional driver.** It has 2nd-generation RT cores, so the
  engine's ray-traced paths (R4 bounce, RIS shadows, T glass, splat shadows) run on it.
- **Roughly a 3090-class card**, slower than the RTX 5090 test box. It is the **conservative reference** for VP budgets:
  record every timing with the GPU name.
- **Frame lock:** the card supports swap groups and Quadro Sync II, but **we have no Sync card**. So studio genlock of
  scanout cannot be tested (plan §5.1).
- **ECC** is on by default. Leave it on and note it.
- **DLSS:** VP is measured **without DLSS**, which is what stable ships. `scripts/build-engine.cjs` leaves it out when
  `NGX_SDK_DIR` is not set.
- **NDI in the engine** needs `NDI_SDK_DIR` at build time (the NDI 6 SDK). Without it the engine leaves NDI to the app.
  Install the NDI SDK if NDI is the fallback camera feed (§5.1).
- **NVAPI trap:** this machine has *real* NVAPI warp. Any test that touches hardware warp sets `ARTLUX_NVWARP_PRETEND`.

## 3. Setting up the A6000 (first hour; owner, Claude helps)

Follow [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) for the toolchain, with these specifics:
1. **Driver:** the current *RTX Enterprise / Production Branch* driver. Note the version in the session record.
2. **Toolchain:** Node, Rust stable via rustup, MSVC Build Tools, Git. `cargo` is not on PATH in Git Bash: prepend
   `~/.cargo/bin`.
3. **Code:**
   ```bash
   git clone https://github.com/urbandronedesign/artlux && cd artlux && git switch feat/vp
   npm install && npm run build:native && npm run fetch:dxc && npm run fetch:onnxruntime
   NDI_SDK_DIR="<NDI 6 SDK>" node scripts/build-engine.cjs     # no NGX → no DLSS, as intended
   npm run verify
   npx electron-vite build
   ```
4. **Smoke test before any hardware:**
   - run `npm run test:freed`, `npm run test:vp-take`, `npm run test:vp-stage` and `node scripts/test-vp-shoot-e2e.cjs`.
     They use a scratch profile and kill only their own processes. Their timings on this card go into the record
     (tablet world switch, take rate);
   - **the keyer's tests** (no camera needed — §6.1 lists them with what each proves): `npm run test:engine-vp-feed`,
     `npm run test:engine-vp-learn`, `npm run test:vp-learn-e2e`, the cargo keyer/learn/assist unit tests, and the
     three timings (keyer at 1080p, MODNet per frame, the AI assist live). If `onnxruntime.dll` fails to load here, the
     status line says why and the app's MediaPipe fallback takes over — record that, it is a valid outcome;
   - run `npm run dev`, then **File ▸ New VP Project** and add a camera;
   - start `node scripts/vp-freed-send.cjs`: the camera goes green and walks its circle.
5. **DeckLink:**
   - install Blackmagic **Desktop Video** and update the card's firmware;
   - **Media Express** must show the camera's SDI and say **locked to reference**;
   - get the **DeckLink SDK** now (needed for K1 / VP5) and note its version.
6. **Network:**
   - a dedicated NIC (or VLAN) for tracking, with static IPs, e.g. Mars `10.0.0.10`, render PC `10.0.0.20`;
   - in the firewall, allow **UDP in on 40000** for `artlux-engine.exe` (and for Node, for the logger).
7. **Scratch profile for every test run** (`--user-data-dir` to a temp folder). Never test in the owner's profile, and
   kill only the processes the test started.

## 4. VP0: the hardware survey (Monday morning)

**Goal:** replace every "verify (VP0)" in plan §2 with a measured fact, and leave with **recordings** that replay.

### 4.1 Physical setup (owner)
- **Base stations 2.0** (at least 2, high up, covering the working area). Run the Mars room setup / origin in its web
  console.
- **Rover rigid on the camera body.** Measure the tracker→sensor offset by tape, as a sanity value for the nodal offset.
- **Sync:** the genlock generator feeds the **Mars REF (BNC)** and the **DeckLink's reference in**.
  - **The camera cannot be genlocked.** The Pocket Cinema Camera 4K has no reference input, so its frames free-run
    against the generator: the phase between a camera frame and the tracker's sample drifts slowly (a fraction of a
    frame over minutes). Measure it in VP0 (§4.2 #11) — it decides whether one delay value holds for a whole take.
  - **LTC:** to the **Mars TC 3.5 mm** input, *and* to the A6000's **sound-card line input**, because ArtLux reads LTC
    from a sound card (§5). **The camera's timecode:** jam-sync it from the same LTC through its **3.5 mm mic input**
    (a Blackmagic staff answer on their forum: the camera jams to valid LTC there; users report it locks at **mic level**
    more reliably than line — trim the generator's LTC down; the display shows **EXT** when jammed). That uses the
    3.5 mm input, so the camera's scratch audio goes on the mini-XLR, not 3.5 mm. Then its clips, ArtLux's takes and the
    Mars agree. Whether the timecode reaches ArtLux depends on the converter (next point, and §5.1 step 0).
  - **The converter is a Blackmagic Micro Converter HDMI to SDI** (owner, 2026-12-05): Blackmagic lists HD timecode
    support on it, HDMI timecode converted to SDI — so the camera's timecode SHOULD arrive in the SDI as RP188, which
    the Camera feed reads. Not confirmed for this camera + converter pair until §5.1 step 0 shows it.
  - **The project rate: 25p** (the owner's usual) — the camera at 25 fps, its HDMI out 1080p25, the generator at 25, the
    Mars at 25 Hz.
- **Camera HDMI out → Micro Converter HDMI to SDI → DeckLink in.**
  - **HDMI overlays OFF** on the camera (its Monitor / HDMI settings — clean feed: no frame guides, no status text, no
    focus assist). Anything drawn on the HDMI picture is in the plate and gets keyed.
  - The camera's HDMI port is full-size but fragile: a cable clamp or a cage, and the camera on **DC power** (its
    battery lasts well under an hour).
  - The camera records its own BRAW / ProRes internally — that is the **master** for post. ArtLux's take plate + matte
    (K7-2) are 8-bit references of what came over the HDMI.
- **In ArtLux's camera settings:** resolution 1920 × 1080; the **sensor width** of the area the camera's recording
  format uses — the sensor is 18.96 × 10.0 mm (4096 × 2160), and a 16:9 format (UHD / HD) uses a window about
  **17.8 mm** wide (verify against Blackmagic's spec for the format you record in, then confirm with the lens lineup,
  §5 step 7); the prime's focal length (Micro Four Thirds mount — no speed booster, or its factor counted).
- **A projector + a screen** (projection first). Calibrate it with ArtLux's calibration plugin, on the UV grid. The
  screen must be in the 3D scene.
- **In the Mars console:** FreeD output for the Rover → **render PC IP : 40000**. Screenshot every option offered next
  to it (axis convention, units, rate, smoothing / filter, Live Link, timecode, lens): those *are* survey data.

### 4.2 Measurements (Claude runs the tools, the owner moves the camera)
Working folder: `E:\zaki\vp-recordings\` (outside the repo). **The logger needs the port to itself: close ArtLux (or set
its camera to another port) while it records.**

| # | What | How | Answers plan §… |
|---|---|---|---|
| 1 | **Static noise** | still on its stand, 60 s: `node scripts/vp-freed-logger.cjs --port 40000 --record 01-static.freed.jsonl --seconds 60` | jitter of a still tracker |
| 2 | **Rate, genlocked vs free** | 30 s with the reference, 30 s unplugged (02a/02b) | §2.2: locked to the reference? (gap p1..p99) |
| 3 | **Axes and units** | +X 1 m by tape, then +Y, +Z, pan right 90°, tilt up 30°, roll right (03a–03f) | §2.1: the `axes: 'mars'` row, the scale |
| 4 | **Zoom/focus without encoders** | turn the lens by hand (04) | constant, or from somewhere? |
| 5 | **Mars lens calibration** | Mars's Camera Calibration Tool with the chessboard, then repeat #1 and #3a (05) | does calibration change FreeD? |
| 6 | **User bytes** | watch `user` across all of the above | §2.1 |
| 7 | **Timecode over the network** | console options; Live Link | §2.2 |
| 8 | **Export Mars's calibration** | the file the Calibration Tool saves | VP2's import format |
| 9 | **Mars smoothing** (plan §2.4) | if the console has a smoothing/filter option: #1 + a whip-pan with it off and on (09a/09b) | whether ArtLux's one-euro is still needed |
| 10 | **Long run** | 10 min while doing other work | drops, drift, checksum errors |
| 11 | **Camera vs reference drift** (the camera cannot be genlocked) | after §5.1 gives a picture: **Measure delay** at the start, again after 10 min with no change | does the delay hold for a take, or wander? If it wanders by more than ~5 ms: note it — the delay may need re-measuring per take, and a genlockable camera (or one with SDI + reference) is the fix |

Before leaving, prove the replay: `node scripts/vp-freed-send.cjs --replay 03a.freed.jsonl --to 127.0.0.1:40001` into a
second logger.

## 5. Prove what is built, on the real camera (Monday, after VP0)

Each step is one section of the operator guide ([docs/VIRTUAL-PRODUCTION.md](../docs/VIRTUAL-PRODUCTION.md)). Follow the
guide **as written**, as an operator would, and note every place it is wrong or unclear: that is the UX5 input. For each
step, **pass** means the "Done when" line holds. On a failure, read the machine log first, before any theory.

| # | Step | Done when |
|---|---|---|
| 1 | **Connect the Mars** (guide: Connect a VIVE Mars). Add camera, port 40000, Axes = VIVE Mars. | The dot is green at the Mars's rate; walking forward / up / sideways and panning left moves the 3D camera the **same way**. If not: fix the `mars` row of the axis table from VP0 #3 (engine `trackin.rs` + the test fixture) and push. |
| 2 | **Stage origin** (Set stage origin from tracker now; offset/scale). | The 3D camera stands where the real one stands in the venue model, within ~2 cm (tape). |
| 3 | **Filter tuning** (plan §2.4 check 2). On the VP0 still and whip-pan recordings, replayed: one-euro min cutoff / beta. | Steady on the tripod, no visible lag on a whip-pan (owner's eye). Defaults updated if they change. |
| 4 | **VP Health** with the real stream. | Verdict "Tracking steady"; the jitter number recorded with and without genlock. |
| 5 | **LTC** (guide: Timecode). The generator's LTC into the sound card, the input picked in the VP browser. | **✓ locked** at the project rate; the chip says TC locked; the value matches the generator's display. |
| 6 | **A Stage** (guide: Set up a shot): the tracked camera + the calibrated projector screen + a world model. | Status **● Ready**; the 3D view shows the frustum border on the screen. |
| 7 | **Inner frustum on the real screen** (guide: Project the world…). Camera on a tripod at a measured spot, prime lens, FOV set by the lens's focal length and sensor. | Through the camera, the projected world lines up with a physical edge, and holds when panning (nodal lock-off: < 1 px slide target, plan VP3 gate). Nodal offset tuned and recorded. |
| 8 | **Measure delay** (guide: Measure the tracking delay): needs the camera picture in ArtLux, see §5.1. | A measured value with confidence "good", and it removes the swim on a pan (owner's eye). Compare with the eye-tuned value. |
| 9 | **Camera View** with the real stream: frame lines, overscan, TC. | The frame lines match the camera's own monitor framing. |
| 10 | **Shoot mode + the tablet.** Two world presets; on a real tablet on the same network, pair it (PIN in the Show Control panel) and drive the world, exposure, Freeze and Hide inner. | The world switches from the tablet with no visible delay; Lock on the Show Control panel freezes the tablet. |
| 11 | **Record a take** with LTC locked, a 30 s camera move, from the tablet. | The take is in the Takes tab with TC in → out matching the generator; the CSV and `.opentrackio.jsonl` are in `assets/takes/`. If time allows, open the OpenTrackIO file in a tool that reads it (Unreal's OpenTrackIO plugin, or a JSON check of a few samples against the camera's real moves). |
| 12 | **The Full look** on this card: Camera View / projection with the Full look and a real world. | Frame time recorded at 1080p (budget: inner ≤ 8 ms, plan VP3). |

### 5.1 The camera's picture in ArtLux: find out which door works

Steps 8 and 9 (and later the keyer) need the camera's picture as a surface. **K1 was built on 2026-12-05 without a
card** (the dev PC has none), so the first thing to try is the new door, and the others are its fallbacks. Record which
one worked and its latency, read off a timecode burn-in or a stopwatch filmed through the chain:
0. **A Camera feed surface, Input = the DeckLink** (guide: *The real camera's picture*). This is K1's first real run:
   - the card must appear in **Input** once Desktop Video is installed (if it does not, read the status line and the
     machine log for `decklink:`);
   - the status line must read `1920×1080 · 25 fps · 10-bit 4:2:2 · … · reference locked` (the DeckLink's own
     reference — the camera is not genlocked, §4.1);
   - **the timecode:** if the status line shows `TC hh:mm:ss:ff` matching the camera's, the converter passes the HDMI
     timecode on as RP188 — record that; if it shows none, the takes rely on the LTC (the frame index's `ltc` field)
     and the camera's own clips carry its timecode — record that too;
   - switching the camera's frame rate (25 → 50 and back) must be followed (format detection, through the converter);
   - pulling the HDMI cable must give *No signal*, plugging it back the picture;
   - no overlay in the picture (frame guides, text) — else turn the camera's HDMI overlays off (§4.1);
   - run Measure delay on this surface (step 8).

   A crash of the engine when the feed opens points at the hand-declared COM interfaces in `engine/artlux-engine/src/
   sdi.rs`: read the log, and compare with the IDL of the installed Desktop Video's SDK.
1. **A Camera surface** (the app's camera content). Desktop Video exposes the DeckLink as a capture device; check
   whether it appears in ArtLux's camera list. If it does, the engine shares it (camshared). Check the delay
   measurement still runs.
2. **NDI:** Blackmagic's free *Desktop Video* tools or OBS (DeckLink input → NDI output) → an NDI surface. This adds
   latency, so it is fine for measuring delay but not for the final composite.
3. **Spout:** OBS (DeckLink input) → Spout (needs OBS's Spout plugin) → a Spout surface.
4. If none works, measure the delay by eye (the Delay slider) and leave the measured value for K1.

## 6. K0: test footage for the green-screen keyer (Monday afternoon)

Why this matters: [vp-keyer.md](vp-keyer.md) §5. **Every keyer phase is judged on this footage**, and the screen's real,
uneven light is exactly what we need to capture. No code is involved.

**Record in Media Express from the DeckLink**, 10-bit (ProRes 422 HQ or DNxHR HQX), at the project rate. (Media Express and
ArtLux cannot both hold the card's input — close the Camera feed surface's project, or switch its Input to the test
pattern, while recording.) **Install ffmpeg on this machine** (`winget install Gyan.FFmpeg`) so ArtLux can play the
plates back afterwards (Camera feed ▸ Recorded plate) — and run `node scripts/test-engine-vp-feed.cjs`: its section D
(a ProRes file through ffmpeg) runs only where ffmpeg is installed. At the same
time, **record a take in ArtLux** (step 11) so each clip has its tracking and LTC. Name each clip and take by its number
below. Folder: `E:\zaki\artlux-vp-plates\`. Expect about 1–2 GB per minute.

**Set up the screen as it will be used.** Do not fix the lighting first; that is what we are measuring. Note where each
light is (a phone photo of the set from behind the camera is enough). Lens: the same prime as §5. Exposure: as the DP
would set it for the actor, not for the screen.

| # | Shot | Length | What it tests |
|---|---|---|---|
| P1 | **Empty screen, camera still** (tripod, framed as for a medium shot) | 20 s | the screen's colour and its noise, per pixel |
| P2 | **Empty screen, slow walk** covering the whole screen, including the darkest corners and the floor | 60 s | **Learn the screen** (K3): every part seen from several angles |
| P3 | **Empty screen, the camera move used in P5–P8** (repeat it) | 20 s | a clean plate for the same move |
| P4 | A **colour chart** and a **grey card** in front of the screen, still | 10 s | camera colour, black level |
| P5 | **Actor, medium shot, centre of the screen**, normal costume, slow camera move | 30 s | the baseline key |
| P6 | **Actor walks into the darkest corner** and back | 30 s | the corner fog |
| P7 | **Hair and fast moves:** the actor turns the head and waves an arm fast; loose hair if possible | 20 s | edges, motion blur |
| P8 | **Dark costume** (a black or navy jacket), and something **green-ish or reflective** (a glossy object, glasses) | 30 s | holes in the matte, spill |
| P9 | **Feet and floor shadow:** a full-body shot with the shadow on the green floor | 20 s | shadow keep / remove |
| P10 | **Same as P5 + P6 with one extra light on the dark area** (if a light is free) | 30 s | how much light fixes, versus code |

**Learn the screen** (K3 is built), live, before P5: model the green screen in the 3D scene where it really is (a plane
or the cyc), then a Key with the Camera feed (Input = the DeckLink) as its plate and **Learn the screen** — camera =
the tracked camera, screens = that model — while walking the camera over the empty set (the same walk as P2). Check
the coverage line reaches 100 % from the shooting positions, then shoot P5–P10 with the Key on and compare its Matte
with Learn off (Forget) and on. This needs the lens FOV right (a prime, its focal length and the sensor width in the
camera's settings) and the stage origin right (§5 step 2): a learned screen projected through the wrong lens or pose
lands on the wrong texels. **Learn before keying anyone with dark hair** (K4-5, 2026-12-05): with the AI on, the learned
screen is what keeps a one-pixel green line off the hair's outline — B6b checks it.

**Then key them** (K2 is built): a Camera feed surface playing each clip (Recorded plate — needs ffmpeg), a **Key**
surface with that feed as its Plate over a Virtual camera surface, and the views — Matte for fog and holes, Screen for
the under-lit areas. Also run `cargo test --release -p artlux-engine --lib keyer::tests::time_at_1080p -- --ignored
--nocapture` on the A6000 (the K2 gate is ≤ 1.5 ms at 1080p; 0.89 ms on the RTX 5090).

After recording, Claude lists every clip in [vp-keyer.md](vp-keyer.md) (§5, K0 gate) with its LTC in/out and its take
file. It also computes a first **screen evenness** number from P1: the darkest 10 % of the screen in stops below the
brightest 10 %, measured on the frame. That tells us before any keyer code how hard the problem is.

### 6.1 The keyer's tests, in order (Claude runs them; the owner judges by eye where a step says so)

Everything below uses a scratch profile and kills only its own processes. Cargo runs from `engine/artlux-engine`
with `~/.cargo/bin` and `build/onnxruntime` on PATH and `ARTLUX_ORT_DIR=<repo>/build/onnxruntime`. **The engine's
own MP4 reader (Media Foundation) cannot read ProRes / DNxHR** — the manual cargo harnesses need an H.264 copy of a
plate: `ffmpeg -i P5.mov -c:v libx264 -crf 12 -pix_fmt yuv420p -an P5.mp4` (the owner's ffmpeg from §6; the app's
Recorded plate reads the originals directly).

**A. Before any camera (part of the §3 smoke test).** All must pass; times go into the record with the GPU name.

| # | Run | Proves | Pass |
|---|---|---|---|
| A1 | `cargo test --release -p artlux-engine --lib -- keyer learn assist` | the keyer, learn and AI-fusion unit tests | 5 passed |
| A2 | `npm run test:engine-vp-feed` | K1 (pattern, v210 file, recorded plate via ffmpeg, the DeckLink enumeration), K2 over the wire, K4 masks over the wire + stale refusal | all ok (§D runs only where ffmpeg is installed) |
| A3 | `npm run test:engine-vp-learn` · `npm run test:vp-learn-e2e` | K3 learn → save → load, in the engine and from the app | all ok |
| A4 | `cargo test … keyer::tests::time_at_1080p -- --ignored --nocapture` | the K2 gate | ≤ 1.5 ms at 1080p (5090: 0.89) |
| A5 | `ARTLUX_KEY_CLIP=<any person clip .mp4> cargo test … assist::tests::modnet_on_a_clip -- --ignored --nocapture` | ONNX Runtime + DirectML load on THIS card, MODNet's time | it prints the time; the mask PNG is the person (5090: 8.1 ms at 768 × 448). Over ~16 ms → note it: at 50p the mask then trails by 2 frames (§9 q4) |
| A6 | `ARTLUX_ASSIST_FPS=25 ARTLUX_ASSIST_CLIP=<person clip .mp4, 25 fps> npm run test:vp-assist-e2e` (the 1080p25 stock clips are in `E:/zaki/artlux-vp-artifacts/test-clips/` — copy them over) | the AI assist live in the app: the ENGINE makes the masks, one tick behind, MediaPipe stood down, **at most one mask per frame** | PASS lines; record `inferMs`, `lagMs` and the masks a second (25.0 on the 5090) |

**B. With the camera (after §5.1 step 0 gives a picture).**

| # | Do | Pass |
|---|---|---|
| B1 | A Key on the DeckLink feed, empty screen, view **Matte** — Learn off, then **Learn the screen** (the K3 walk above) | the learned Matte is black edge to edge, corners included, where Learn-off showed fog; the coverage line reaches 100 % |
| B2 | Actor in, P5 framing: views **Comp**, **Matte**, **Screen**; **AI assist off** | a usable key in the lit centre; note where it fails (the dark corner, the jacket) — that is the baseline |
| B3 | **AI assist on**; the status line under the switch | reads *in the engine (DirectML)*, its ms a picture and ms behind the camera (≈ one frame); the **AI** view shows the person white |
| B4 | P8's dark jacket and the glossy / green-ish object, AI on | no holes in the jacket or the object (owner's eye, Matte view); the object keeps its own colour in Comp |
| B5 | A stand or a C-stand placed on the screen, AI on | it is gone from the Matte except where it touches the actor |
| B6 | P7: fast head turns, arm waves, loose hair, AI on | hair keeps a soft edge (not a hard cut-out); a fast arm does not leave a ghost or a hole one frame behind it |
| B6b | **Hair edge, learned vs not** (K4-5): P5/P7's talent, dark hair if possible, AI on, view **Comp** over a BRIGHT world; the Key's learned screen on (B1), then **Forget** it, then learn again | learned: no thin green line along the hair's outline (zoom the Camera View on the head; owner's eye); forgotten: a faint line may show — that is the expected difference. A line WITH the learned screen → record the frame (C3 renders it; plan vp-keyer.md K4-5 has the counter) |
| B7 | **Flicker**: camera still, actor still, 10 s, AI on vs off, Matte view full screen | no pixels sparkling inside the body; the outline steady (owner's eye) |
| B8 | A costume as close to the SCREEN's green as can be found (a green T-shirt; a green card held to the chest) | its outline is kept (the hue gate let the fill through) — if its edge is eaten, record the shirt and that frame: the 0.08–0.16 outline gate (keyer.rs MATTE bit 8) is the knob, and C2 measures it |
| B9 | **Off the screen** = World (the Key's *The green screen* section; needs the camera's lens + the screen model right — §5 steps 2 and 7): frame wide so the studio shows around the screen, pan | the studio is replaced by the world and the outline follows the pan without sliding; raise **Screen edge** until no grey line shows at the border — record the value. Then an arm past the screen's edge with AI on: kept |
| B10 | **Finishing** (needs B1's learned screen, a world behind): an actor standing on the green floor with a hard light making a shadow; **Shadow** 100 %, then **Light wrap** 30 % in front of a bright world | the shadow lies on the world where it lies on the floor, the same depth; a stand / cable makes none; the actor's outline takes the world's colour without a glow line (owner's eye) — record the values the owner likes |
| B11 | **The green-screen Stage, as the DP will run it**: a Stage with Kind = **Green screen** (its screens = the green models, its world), the made feed's Input = the DeckLink; then **Shoot mode**: Composite ↔ Matte from the panel and from the tablet, AI on / off, Off the screen = World; record a take | the composite on the monitor follows the panel and the tablet within a frame or two (owner's eye); the take's row in Takes and its file header carry the key's settings |
| B12 | **Plate + matte at the real rate**: B11's take, 60 s at 1080p50, the Full look on | the Takes row says "+ plate & matte (≈ 3000 frames)" with **0 dropped** (record the number if not); open the two MP4s in a player — the plate is the camera, the matte white where the actor is; the index's `tc` matches the camera's timecode |
| B13 | **SDI program out — the card's first run** (needs the DeckLink's SDI OUT to a monitor, and the reference in): B11's Stage, **Program out (SDI)** on, Format Auto; then Key & fill on into a mixer (or two monitors) if the card has a keyer | the status line reads the card, the format the camera runs (e.g. 1080p50), frames rising, **reference locked**; the monitor shows the composite, smooth on a pan (owner's eye — judder → the scheduled-playback path, plan K7-3); key & fill: the foreground on one SDI, white-on-black matte on the other. A crash when it opens → the IDL vs the installed Desktop Video SDK (as K1, §5.1) |

**C. On the recorded plates, afterwards (numbers for the plan).**

| # | Run | What it gives |
|---|---|---|
| C1 | `ARTLUX_KEY_CLIP=P5.mp4 ARTLUX_KEY_EVERY=10 cargo test … assist::tests::mask_quality -- --ignored --nocapture` | the yardstick on OUR light and camera: the table (holes, shirt, stand, edge, flicker, toggle) vs the colour key alone. P5 is the clean shot it rebuilds the hard plate from; compare with plan K4-3's two stock clips |
| C2 | the same with `ARTLUX_KEY_SWEEP=1`, and with `ARTLUX_NET=512x288` / `1024x576` | whether the guided filter's radius and the net size measured on stock footage hold here — and the A6000's net time at each size |
| C3 | `ARTLUX_KEY_CLIP=P8.mp4 ARTLUX_KEY_OUT=<dir> cargo test … assist::tests::ai_assist_on_a_clip_video -- --ignored --nocapture` (and P6, P7) | `ai-grid.mp4` + `ai-keyed.mp4` to look at with the owner — the K4 verdict on real footage |
| C4 | `cargo test … keyer::tests::key_a_real_clip_video` on P6 (`ARTLUX_KEY_CLIP`, `ARTLUX_KEY_OUT`) | the corner fog with one colour vs the local screen — how much the dark corner costs before the AI |

**Record** every number in the session record next to the 5090's, and add a "Monday's plates" table under plan
K4-3. A threshold changed because of a real plate is a fix to push (autonomy, §1) with its before/after numbers.

## 7. What the session must produce (Claude)

- **A session record** `plans/2026-12-07-vp-a6000-session-record.md`, in the style of the earlier session records:
  - the machine (GPU, driver), the setup;
  - every VP0 measurement with numbers;
  - each §5 step pass/fail with what was fixed;
  - the camera-picture door that worked (§5.1);
  - the K0 clip list;
  - the keyer's results (§6.1 A–C): times on this card, each B step pass/fail with the owner's verdict, the C tables;
  - surprises, and the decisions taken.
- **Plan §2 of [virtual-production.md](virtual-production.md) rewritten from facts** (FreeD, axes, rate, lens/TC
  answers, smoothing).
- **Fixes pushed** as they are found (autonomy, §1): the axis table, filter defaults, guide corrections.
- **Recordings:** a small subset (static, the axis moves, a 60 s move) committed as test fixtures under
  `scripts/fixtures/freed/`, if the owner agrees. They hold only tracker numbers, but check. The plates stay **out of
  the repo**.
- **Memory updated:** the VP entry, plus a "VP test machine (A6000)" entry with its recipes.

## 8. Who brings what

**Owner:**
- the **Pocket Cinema Camera 4K** on **DC power**, with a **cage or HDMI cable clamp**, its **HDMI → SDI converter**
  (and its power), the HDMI cable, an SDI cable to the DeckLink; the **prime** lens (or a zoom taped at one focal
  length), its focal length written down, and the **recording format** you will use (it sets the sensor width);
- a **3.5 mm cable** for LTC into the camera's mic input, if the camera can jam-sync from it;
- the Mars kit: box, Rover, tracker, base stations, the **calibration chessboard** and the PoE switch;
- the genlock generator and its cables:
  - BNC to Mars REF and the DeckLink (the camera has no reference input);
  - LTC to the Mars TC **and to the PC's line input** (a splitter or a second output);
- a projector + a screen;
- the **green screen**, the lights as they will be used, and if possible **one extra light** for P10;
- a **stand-in actor**, with a dark jacket, something glossy, and loose hair if possible;
- a **colour chart** and a **grey card**;
- a **tablet** (any browser) on the same network, for step 10;
- a tape measure and a level;
- **disk space:** ~50 GB free on E: for the plates.

**Claude:**
- reads the "Read first" list at the top;
- runs the tools and tests and writes the record;
- asks before anything that touches the owner's running apps;
- reads the logs before theorising when something is silent.

## 9. Decisions to take in the room

**Hardware and setup:**
- The **project frame rate**: **25p** (the owner's usual — confirm, then keep it for the whole test).
- Whether the FreeD recordings may be committed as fixtures (§7).
- Whether to **borrow a Quadro Sync II** (scanout genlock; LED walls later).

**The keyer** ([vp-keyer.md](vp-keyer.md) §7):
1. the screen: a painted cyc or cloth, or green shown on a wall or projection?
2. where the composite goes: a monitor, or a vision mixer — and if a mixer, composite or **key & fill** (both built, K7-3;
   B13 is the first card run)?
3. ~~live only, or takes with plate + matte?~~ Built (K7-2, on by default for a green-screen Stage) — keep it on?
4. the AI assist runs on ONNX Runtime + DirectML (decided 2026-12-05): is A5/A6's time on the A6000 good enough, or
   is the TensorRT EP (same model) needed?
5. are the screen's lights DMX fixtures ArtLux could drive?
6. which keyer step next, given §6.1's results: retuning on the real plates (the hue gates first), a motion-aware
   filter for the moving outline, scheduled SDI playback (if B13 judders), or chroma denoise?
7. the camera: is the free-running Pocket 4K's drift (§4.2 #11) acceptable, or does VP need a genlockable camera?

**Next build after Monday**, in the room, given what failed: VP2 (the lens), UX5 (setup assistant, now that the facts
exist), or the keyer's next step (q6 above).

**Later, just to list:** which **ComfyQ machines** exist on the network (VP6).
