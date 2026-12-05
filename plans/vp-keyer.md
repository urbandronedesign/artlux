# VP-K: a real-time green-screen keyer for an unevenly lit screen (plan, for the owner's review)

**Status:** plan only, written 2026-12-05 on `feat/vp`. Nothing in the tree keys today. This is the "keyer" item of
VP8 and the "Green screen (virtual studio)" paragraph of [virtual-production.md §8](virtual-production.md), made concrete.
Its one hard requirement comes from the owner: **the green screen is not well lit**, so a keyer that assumes one green
colour will not do.

## 1. What is already built, and what is missing

**Already built (on `feat/vp`), each a piece a composite needs:**

| Piece | Where | State |
|---|---|---|
| Tracked camera pose, delay, predict, filter | engine `trackin.rs`, VP plugin | built (VP1, VP4) |
| The virtual world rendered **from the tracked camera** (the background plate) | engine `vpworld.rs`, `runtime.rs vp_out`, the Virtual camera surface | built (VP3); fixed lens only (no encoders yet, VP2) |
| Exposure on that render | `vpgrade.rs` | built (UX6) |
| Video INTO the engine | `cam.rs`/`camshared.rs` (Media Foundation, UVC), `ndi.rs` (NDI in), `spout.rs` | built, but **no DeckLink**: the camera's SDI cannot reach the engine yet |
| Video OUT of the engine | engine windows (`outputs.rs`), NDI send (`ndi.rs NdiSend`) | built; **no SDI out** (no key & fill) |
| The physical screens as 3D geometry | scene models + `VpStage.screens` | built: a Stage's screens are known meshes |
| A matte travelling with video | `src/renderer/gpu/matteGL.ts` (baked surfaces) | unrelated to keying: it recombines a pre-rendered matte |
| Takes with timecode | `vptake.rs`, OpenTrackIO export | built (UX6) |
| LTC | `ltc.rs` | built; RP188 from SDI not yet |

**Missing:**
1. **The camera picture in the engine**, from the DeckLink, at full quality: 10-bit 4:2:2 with its timecode (VP5's input
   half). The owner's rig is camera SDI → DeckLink, genlocked ([vp-kickoff-a6000.md](vp-kickoff-a6000.md)).
   Media Foundation does not see a DeckLink (DirectShow only, `cam.rs` says so), and NDI adds latency, so neither is
   the path. Both stay as fallbacks for tests.
2. **The keyer itself**, the subject of this plan.
3. **The composite:** keyed plate over the world render, both at the camera's frame and resolution, and out.
4. **Somewhere to see and judge it:** a matte view, a screen view, a composite view in the Camera View.

## 2. Why a plain chroma key fails here, and what works

A badly lit green screen is not "a green": it goes from a bright, saturated green near the lights to a dark,
grey-green in the corners and behind the actor's shadow. A key built on one green colour has to choose:
- tight thresholds: the dark corners stay in the matte as grey fog;
- loose thresholds: it eats into hair, skin and the dark parts of the costume.

Pulling the matte harder only makes both worse.

**What works, in order of strength.** The plan builds them in this order, each a fallback for the next.

1. **Key against the LOCAL screen colour, not a global one** (Nuke's IBK idea, done on the GPU). The keyer first
   estimates, for every pixel, *what the screen would look like there with nobody in front of it*. It fills the
   foreground holes from the surrounding screen with a push–pull mip pyramid, which takes a few hundred microseconds.
   It then pulls the colour difference against that local colour. A dark corner is then compared with a dark green, and
   reads as fully screen. This alone fixes most uneven-light keys.
2. **Let tracking LEARN the empty screen. No other keyer can do this; ArtLux can, because it knows where the camera is
   and where the screen is.** Before the shoot, the operator presses **Learn the screen** and walks the camera over the
   empty set for half a minute.
   - **What it stores.** Every frame is projected back onto the screen meshes (their UVs), and each texel accumulates
     the screen's colour and its noise (mean + variance, with outlier rejection).
   - **What it gives.** During the shoot, the learned screen texture is rendered from the live tracked pose with the
     same projection as the world. That yields a **clean plate that moves with the camera**: the real, measured screen
     colour behind every pixel, including the parts the actor is covering.
   - **Thresholds.** The variance sets each pixel's threshold on its own: noisy dark corners get a wider tolerance than
     the clean centre, with no slider.
   - **Drift.** Slow light changes are tracked by a global gain and colour match. It is fitted every frame on the pixels
     that are confidently screen.
   - **Fallback.** Where nothing was learned, item 1 covers.
3. **Garbage matte from the geometry, free.** The screen meshes, seen through the tracked lens, say exactly where the
   screen is in the frame. Outside it is never keyed (or is replaced by the world: set extension). Rigging, stands and
   the studio ceiling go without a hand-drawn mask, and the mask follows the camera.
4. **AI where colour cannot decide (opt-in, measured).** A real-time video-matting net, RVM-class, run through TensorRT.
   It works where a colour key cannot:
   - deep shadow on the floor;
   - a green-ish costume;
   - motion blur;
   - the dark corners nothing was learned for.

   The net never replaces the colour key at the edges, where it is soft and laggy. **Fusion:** the AI gives a solid core
   (no holes in a dark jacket) and a sure background (no fog). The colour key draws the edge, hair and transparency in
   the band between them. Per the VP plan (§9.3) it is opt-in per camera, its frame time is shown live, and at half rate
   it is temporally upsampled.
5. **Despill against the local screen colour too.** Spill is "greener than this pixel's own screen colour predicts",
   not "greener than a constant". The green is then replaced, not just removed. It is pulled toward the world render's
   luminance and colour behind it, a light wrap, so an actor lit by a dim green bounce sits in the virtual light instead
   of going grey.
6. **Temporal stability.** A dark, noisy plate makes a flickering matte. Two treatments:
   - the plate is denoised in chroma before keying, and its 4:2:2 chroma is rebuilt edge-aware, never just stretched;
   - the matte is filtered over time, with the tracked camera's motion compensated (the background moves by a known
     amount), so a still edge is stable without smearing a moving one.
7. **Tell the gaffer where to light.** The learned screen is also a measurement. The **Screen evenness** view paints the
   screen in the 3D view and the Camera View from "good" to "too dark to key", in stops below the brightest area. It
   points at the area to light, before the shoot, not after.
   - **Later (K6), if the screen's lights are DMX fixtures ArtLux drives:** close the loop and let ArtLux set their
     levels for an even screen. No other keyer can do this either.

**What we do not do:**
- No hand-drawn masks: the geometry gives them.
- No per-shot key colour picking: the learned screen gives it.
- Nothing on the show path that is not measured inside the frame budget.

## 3. Where it lives

Everything happens in the **engine**, on the GPU, at the camera's frame rate. The picture never crosses into the
renderer (Rule 1, plan §3).

```
DeckLink SDI ─▶ sdi.rs (10-bit 4:2:2 + RP188) ─▶ keyer.rs ──────────────▶ vpcomp.rs ─▶ engine window / NDI / (SDI out, VP5)
                                                  ▲  ▲  ▲                   ▲
       learned screen (screen UVs) ── rendered from the tracked pose     world render from the tracked pose (vp_out),
       screen meshes through the lens ── garbage matte                   delayed to the plate (delayMs), graded
       AI matte (TensorRT, opt-in) ── core / background hint
```

- **`sdi.rs`** (VP5, input half first): DeckLink SDK via COM. Capture 10-bit YUV 4:2:2 into a texture, read the RP188
  timecode, signal "locked to reference". Fallback inputs for tests and a laptop: `camshared` (a UVC capture box), NDI,
  and a **recorded plate** (a file played as if live), which is what makes the keyer developable without the studio.
- **`keyer.rs`**: WGSL compute, on the plate's linear RGB. Steps: chroma rebuild → denoise → screen estimate (learned or
  pyramid fill) → colour difference → matte controls (clip, shrink / grow, soften) → temporal filter → despill.
  Outputs premultiplied foreground + alpha, kept in HDR (Rgba16Float) until the end.
- **`vpcomp.rs`**: the world render over the plate's timing, the keyed foreground over it, optional light wrap and a
  shadow pass (§5). Then the output transform.
- **The VP plugin**: a Stage gets a **kind** (`wall` = today's LED/projection Stage, `greenscreen` = a keyed Stage). For
  a green-screen Stage, its **screens are the physical green screen** (the same model list, a different meaning). Its
  inspector gets a **Key** section, and its output goes to an engine window or NDI.
- **Persisted:** `VpStage.key` (settings; absent = no key, so old projects are unchanged). The learned screen goes into
  `assets/vp-screens/<stage>.exr`, beside the project, so it travels.

## 4. The operator's side

- **Stage inspector ▸ Key** (green-screen Stages):
  - **Screen:** Learn the screen / Relearn, and when it was learned.
  - **Screen colour:** Learned / Estimated from the picture (the pyramid fill).
  - **Strength**, one slider: how hard it keys. It moves black and white clip together, scaled by the learned noise.
    The individual clips are under **More**.
  - **Edge:** shrink / grow, soften.
  - **Spill:** amount; replace with the world / grey.
  - **Shadows:** keep as darkening / remove.
  - **AI assist:** off / on, with its frame time shown.
  - **Outside the screen:** world (set extension) / camera.
- **Camera View** gets view pills: **Composite** (default) · **Matte** · **Plate** · **Screen evenness** · **Spill**.
  Each is one click, and the tablet gets the same as a choice row, so the DP can check the matte on the floor.
- **VP Health** gets a keyer line: "Key: learned screen · 1.2 ms · AI 5.8 ms", with a verdict when it degrades, e.g.
  "Screen 2.5 stops darker at the top left — key is soft there".
- **Shoot mode / tablet / OSC:** Matte view, key on/off, AI on/off, Strength. These use the same actions as everywhere
  (`vpShootActions.ts`). Setup (learning, edges) stays out of Shoot mode, like every other setup.
- **Takes:**
  - the key settings go into the take header;
  - optionally, the take also records the **plate and the matte** (a ProRes 4444 pair, or the plate plus a luma
    matte, the matteGL convention), so post can refine the key on the same frames.

## K1 status (2026-12-05)

**Built, tested without a card** (the dev PC has none; the A6000's DeckLink is the first real run — kickoff §5.1 step 0):
- engine `v210.rs` (10-bit 4:2:2 → the picture on the GPU, edge-aware chroma), `plate.rs` (live inputs on their own
  threads: DeckLink, a recorded plate — `.v210plate` or any camera file through ffmpeg — and a test pattern; timecode
  per frame; status lines in the 30 Hz report), `sdi.rs` (the DeckLink, SDK 12.0 COM interfaces declared by hand;
  format detection; RP188; signal + reference lock);
- the **Camera feed** content type (`VP_SDI`) in the VP plugin: input picker (cards by persistent ID, a file, the
  pattern), live status line, browser-path card; Measure delay and the Camera View list it.
- Proven: `cargo test` (v210 + plate), `npm run test:engine-vp-feed` (bars exact on the wire; a plate's frames and
  timecode; a missing card black with its reason; ProRes via ffmpeg where installed — not run here: no ffmpeg on the dev
  PC), `verify:invariants` (the COM method order, IIDs, the engine-only rule — proven to fire).
- **Not yet:** the K1 gates (0 dropped frames over 10 min at 1080p50; capture → texture ≤ 1 frame; the chroma rebuild
  vs a 4:4:4 chart) need the card; a `.v210plate` is not written by anything but tests (plates come from Media Express
  + ffmpeg); 4:4:4 / RGB SDI is captured as 4:2:2 (the card converts); the float plate for the keyer is K2's.

## K2 status (2026-12-05)

**Built** — the baseline keyer in the engine (`keyer.rs`) and the **Key** content type (`VP_KEY`): auto screen colour,
local screen colour by push–pull, IBK matte (linear difference), strength, unmix against the local colour, despill,
shrink / grow / soften, premultiplied composite over any surface; views Composite / Matte / Plate / Screen / Foreground;
listed in the Camera View.

**Measured:**
- synthetic badly lit screen (2.5 stops of falloff, known matte, 480×270): one colour fogs **66.5 %** of the screen,
  local **0.0 %**, no holes, mean |α error| **0.0006** (one colour: 0.225);
- two real Mixkit clips (720p, a man and a woman on green, downloaded 2026-12-05 for testing — not in the repo), as shot
  and darkened 2.5 stops to the corners: the local key is clean where one colour fogs the corners; two edge bugs were
  found on them and fixed (a yellow-green line on skin edges: the matte's difference was not linear in the mix, and the
  unmix used the clipped α);
- time: **0.89 ms** per 1080p key on the RTX 5090 (gate ≤ 1.5 ms — to measure on the A6000).

**Not yet** (K2 as planned had them): the **geometry garbage matte** (the screen meshes through the tracked lens) —
needs the lens model of the camera feed's surface lined up with the tracked camera; the key works on the 8-bit picture
(the 10-bit float plate path is K3's, with linear light); **out to an engine window / NDI** works as for any surface
(project it, or send it), no dedicated output yet.

## K3 status (2026-12-05)

**Built** — learn the screen (`learn.rs`, the keyer's `key_learned`, the Key's **Learn the screen** section): the
distance map, the UV-space gather (Welford mean + variance, capped count), the shoot render (colour, coverage,
variance), blending with K2's estimate by coverage, the drift gain match, per-pixel black clip from the learned noise,
saved / read in `assets/vp-screens/`.

**Measured (synthetic cyc, wall + floor, hot spot + 2.5 stops + shadow band):** learned screen from a new pose
**0.85 %** from the truth (gate < 3 %), 100 % covered; a 50 % see-through veil: |α − 0.5| **0.042** learned vs **0.395**
estimated (the estimate takes the veil for screen and keys it out); a 30 % light drop after learning: no fog, no holes.
In the engine and in the app: learning, coverage, save, Forget, read back after restart.

**Not yet:** the K3 gate "fog-free on the K0 plates at a strength where K2 fogs" needs the real plates (Monday) — and
real plates need the camera's TRACKING recorded with them (the takes), plus the LENS (a fixed FOV until VP2: a prime or
a taped zoom). Coverage of a screen never seen stays the estimate's (by design). The **Screen evenness** view (stops
below the brightest) and the Health verdict line are not built — the Screen view shows the learned screen meanwhile.
Learning from a recorded plate + take (offline) is not built: today learning needs the live tracker.

## K4 status (2026-12-05)

**Built (K4-1)** — the FUSION in the keyer (any person mask: sure-core fills, sure-outside clears, the colour key keeps
the edge band, a core pixel keeps its own colour), the engine's `keyMask` input (fresh ≤ 0.4 s), and a FIRST mask
source with no new binary: MediaPipe's landscape selfie segmenter in the app (`vpAssist.ts`) on the engine's preview of
the plate. The Key's **AI assist** switch + status, the **AI** view.

**Measured:** synthetic — a green shirt, 100 % holes → 0 % inside the lag band (53 % still within ~19 px of its own
outline: the colour key's call there), a light stand on the screen removed, fog 0; real clip (Mixkit 28286, 720p, RTX
5090) — 12.5 ms a picture, 15 masks/s, the mask is the person (white 255 on him, 0 in the screen's corners).

**Not measured:** the mask's LAG end to end (~60–110 ms by its parts: preview ≤ 20 Hz, inference, IPC). The plan's gate
("≤ 6 ms at full rate, or half rate with no visible lag on a fast arm move") is NOT met by this path — it is the
baseline that makes the gate's question concrete.

**Decision for the owner (this is §7 q4, now sharper):** the production mask runtime —
1. **keep MediaPipe in the app** (no new binary, any GPU, 15 Hz, 3–6 frames late — the margin absorbs it for a
   presenter; a fast arm outruns it);
2. **ONNX Runtime + DirectML in the engine** (any DX12 GPU, the plate at full rate with no IPC; ships onnxruntime.dll +
   DirectML.dll, ~25 MB; a model to choose — MODNet (Apache-2.0) or a selfie segmenter converted);
3. **TensorRT in the engine** (NVIDIA only, fastest, the largest runtime download — the plan's original line);
4. **a small segmenter written in WGSL on the engine's own GPU path** (no dependency, works where wgpu works — weeks of
   work). Licences: RVM is GPL-3.0 (out); MatAnyone / RMBG are non-commercial (compatible with ArtLux's own non-commercial
   licence, still the owner's call).

## K4-2 status (2026-12-05) — owner's decision: ONNX Runtime + DirectML

**Built** — the mask in the engine: `assist.rs` (ONNX Runtime 1.24.4 DirectML, loaded at run time; MODNet 512 × 288; a
worker per Key fed by a GPU shrink + read-back the worker waits for), `fetch-onnxruntime.cjs` (Microsoft NuGet packages +
MODNet, pinned, Authenticode-checked), build-engine copy, package + NOTICE. The app's MediaPipe path is the fallback.
**Measured (RTX 5090):** 5.2 ms median a frame (p90 5.8) — the plan's gate (≤ 6 ms at full rate) met at the median; the
picture behind the mask in use 34 ms old at a 30 Hz tick (one tick); on the real clip the mask is the person.
**Not yet:** the A6000's number (Monday); fp16 MODNet (half the size, maybe faster on DirectML) not tried; TensorRT EP
switchable later with the same model if the A6000 needs it; zero-copy (DirectML on the engine's own D3D12 device)
instead of the 590 KB read-back — not needed at these numbers.

## K4-3 status (2026-12-05) — "we still haven't a perfect mask": measured, then fixed in order

**The yardstick:** `assist::tests::mask_quality` (manual, ignored). Truth = the keyer's α on the clip AS SHOT (clean,
lit); the plate is REBUILT hard from it (shirt → screen green, a grey stand, 2.5 stops of falloff), so the truth is
exact for the hard plate (caveat: our keyer on a clean plate, not hand-made). Every 10th frame (plus the next one, for
flicker) of two Mixkit 720p clips — kept OUTSIDE the repo in `E:/zaki/artlux-vp-artifacts/test-clips/` (with their
sources and the commands, README.md; the pages and videos shown to the owner are beside them). `ARTLUX_NET=<w>x<h>` and
`ARTLUX_KEY_SWEEP=1` sweep the net size and the filter.

| clip 28286 (green shirt to the edge) | \|Δα\|‰ | holes % | shirt holes % | stand left % | edge \|Δα\|‰ | toggle‱ |
|---|---|---|---|---|---|---|
| colour key only | 205 | 60.9 | 100 | 100 | 218 | 27.5 |
| K4-2 (512 × 288, sure core / outside) | 10.4 | 2.64 | 4.34 | 30 | 217 | ~20 |
| **K4-3 default** (768 × 448, refined edge, gates) | **1.21** | **0.04** | **0.06** | **3.5** | **53.3** | **2.2** |

| clip 28293 (green shirt under a jacket) | \|Δα\|‰ | holes % | shirt holes % | stand left % | edge \|Δα\|‰ | toggle‱ |
|---|---|---|---|---|---|---|
| colour key only | 29.9 | 9.43 | 100 | 100 | 59.5 | 33.1 |
| K4-2 | 2.34 | 0.65 | 6.80 | 8.1 | 60.3 | ~10 |
| **K4-3 default** | **0.96** | **0.03** | **0.32** | **0** | **48.2** | **6.1** |

**What did it, step by step:** (1) the guided filter snaps the mask's edge to the picture and its q fills like the core
(holes 2.6 → 0.1 %); (2) outside(q) and a hue gate against screen0 (the LOCAL estimate backfired — it learns a green
costume as screen); (3) a sharper net: 768 × 448 costs 8.1 ms vs 6.0 (1024 × 576: 10.4 ms, no better) and takes the
stand from 28 % to 3.5 %; but it fogged 28293's hair (edge 59.5 → 78‰) — (4) the OUTLINE GATE (bit 8) fixed that: at
the outline the fill needs a pixel clearly off the screen's hue (0.08–0.16; ≥ 0.10 starts losing the shirt's edge on
28286 — a costume closer to the screen's hue falls back to the colour key's edge, not to a hole inside).
**Tried and dropped (no gain worth the code):** fp16 not tried (8 ms is within budget); a motion-adaptive temporal
blend of the mask (flicker 50.7 → 50.0‰); softer fill thresholds (less flicker, more holes — the clips disagree).
**Flicker — measured properly (K4-4, the same day).** *toggle‱* = pixels, anywhere in the frame, the truth held still
(|Δα_T| < 0.02) whose α jumped (> 0.1), per 10,000 — what the eye sees as flicker. The AI key flickers 6–12× LESS than
the colour key alone (its toggling holes in a green shirt are gone; the |Δα| images show only a 1 px line on the outline,
like the colour key's own). An earlier "flicker" column (the edge band's |Δα − Δα_T|) read as worse — it measures how a
MOVING outline's error changes frame to frame ("boil", 52 vs 37‰ on 28293), not shimmer; it stays in the harness as
`flicker‰`. **Tried and dropped:** a STEADY MATTE (last frame's α kept where the plate did not change, judged over 3 × 3):
a green costume moving over the green screen barely changes the plate, so it read as still and trailed — edge error up
(52 → 58–110‰), toggles not down. Defaults are tuned on TWO clips with a synthetic costume — Monday's real plates are the
real test.
**At full HD (the same day, the 1080p60 versions of both clips, `mixkit-<id>-1080.mp4` in the same folder):** nothing
retuned — the margin and the filter radius are in MASK texels, so they scale with the plate. K4-3 default: 28286
|Δα| 1.03‰, shirt holes 0.20 %, stand 5.3 %, edge 56.0‰, toggle 3.7‱; 28293 0.74‰, 0.61 %, 0.2 %, 47.9‰, 4.5‱ —
the same as 720p within the clips' noise (the colour key alone: toggle 29.0 / 31.4‱). MODNet 8.3 ms (it always sees
768 × 448); the key 0.84 ms at 1080p; `test-vp-assist-e2e` live on the 1080p60 clip: 45 masks/s, picture behind the mask
33 ms old. The stand (8 px wide at any size) is a thinner target at 1080p — 3.5 → 5.3 % left on 28286.
**At 1080p25, the camera's on-set rate (the same day):** both clips retimed by `assist::tests::retime_clip` (nearest
frame, no added 1/50 s blur; `mixkit-<id>-1080p25.mp4`), measured with `ARTLUX_KEY_EVERY=4`. K4-3 default: 28286
|Δα| 1.01‰, shirt holes 0.09 %, stand 5.2 %, edge 61.6‰, toggle 2.8‱ (colour key alone 44.3‱); 28293 0.89‰, 0.53 %,
0.2 %, 60.0‰, 6.6‱ (colour key 50.2‱). The matte is per frame, so it holds; the edge error rises a little (48 → 60‰ on
28293) because a moving outline travels 2.4× further between frames. Live: mask 33 ms behind a 40 ms frame.
**"Extra masks" on video files — a TEST bug, fixed:** `test-vp-assist-e2e` printed ~38 masks/s on the 25 fps clip
(45/s on 60 fps). Logged in the engine, every plate generation the net was fed was a NEW frame (192 of 203 steps exactly
40 000 µs, the rest ±1 µs, one start-up jump) — the engine was right. The test read its starting count before its ~2 s lag
loop and divided by the last 4 s only. Fixed: re-read before the window; with `ARTLUX_ASSIST_FPS=<rate>` it now checks
at most one mask per frame — 25.0/s on both 25 fps clips; 30.0/s on the 1080p60 file (the net runs once per picture the
engine SHOWS, and that file shows 30 new pictures a second in this test).

**The green line on hair (K4-5, 2026-12-05).** Seen on the as-shot 1080p25 clips over a street video: a one-pixel green
line along the reporter's dark hair, with AI only (the colour key alone had none). Cause: the refined fill claimed plain
screen just outside the hair — bit 8 judges hue against screen0 (the frame's mean), and the screen near the top is a
different shade — and the forced pixel kept the plate's own colour. Measured by `E:/zaki/artlux-vp-artifacts/tools/greenline.cjs <out>/ai-grid-mid.png` (pixels with g > max(r,b)
+ 24 in the AI comp minus the no-AI comp, mid frame): 50 on 28293, 2 on 28286.
Tried and DROPPED: a LOCAL-estimate hue gate at the outline — the line went (50 → 3) but the local estimate takes a green
costume as screen: green-shirt edge 62 → 226‰, shirt holes 0.1 → 3 %, even at a 0.004–0.012 threshold. An unconditional
green limit on the outline's colour turned the green shirt's outline into a grey band.
SHIPPED: **bit 16** (default on) — the outline's hue gate against the LEARNED screen (× coverage) only; and the outline's
forced colour keeps the plate's own only in the core, elsewhere its green limited to max(r, b) as far as the colour key
sees foreground (`smoothstep(0.08, 0.30, ar)`). Results — with a learned screen (mask_quality `ARTLUX_KEY_LEARN=1`: the
hard plate's background, no person): 28293 edge 54.4 → 37.8‰, toggle 5.6 → 2.3‱, shirt holes unchanged; 28286 edge
60.1 → 59.4‰; the line 50 → 0 and 2 → 0. Without one: mask numbers identical to K4-3, the line 50 → 29, the green shirt's
colour unchanged (0.09 % of pixels, ≤ 36/255). Usage note in docs/VIRTUAL-PRODUCTION.md (learn the screen for dark
hair). Videos: `E:/zaki/artlux-vp-artifacts/09-hair-line-fixed/`.

## K5 (garbage matte) status (2026-12-05)

**Built** — the plan's §2 item 3, "garbage matte from the geometry, free": the screens' models through the tracked lens
(the K3 learned-screen render, which now always returns the footprint, learned or not) decide what is OFF the screen —
**Keyed** (off, the default: old Keys unchanged), **Plate** (never keyed) or **World** (set extension; with the AI
assist, a person past the screen's edge kept by the AI's edge). Screen edge (grow / shrink, default +8 px) and Edge
softness (4 px). Editor: *Off the screen* under **The green screen** (was *Learn the screen*). Tests: cargo
`the_garbage_matte…`, `test:engine-vp-learn` §4 (a real pan past the plane's edge through the engine, also with nothing
learned). **Not yet:** clicked in the running app (the editor is typechecked only); a real lens and pose (Monday —
the outline is as exact as both); the plan table's K5 temporal / finishing items (light wrap, shadow keep) remain.
**Renamed:** the plan table's "K5 temporal + finishing" is now K6-scope; this K5 is the garbage matte the owner
asked for (2026-12-05).

## K6 (finishing) status (2026-12-05)

**Built** — the finishing items of the plan's table row "K5 temporal + finishing": **light wrap** (the world's light on
the actor's edge, two rings of 8 taps) and **shadow keep** (the actor's shadow on the screen carried onto the world —
against the LEARNED screen only, gated by the screen's hue so a stand or a wall is never a shadow). Both off by default;
editor section *Finishing*. Unit test `light_wrap_and_shadow_finish_the_composite`; 1080p cost within noise.
**Found while building:** the shadow cannot be read against the local screen estimate — it learns a broad shadow as
screen (a 45 % shadow measured as none). So *shadow keep needs Learn the screen*; the UI says so.
**Not built, and why:** the temporal matte filter — measured and dropped in K4-4 (a steady matte trailed a green
costume; the AI key already toggles 6–12× less than the colour key); chroma denoise — the DeckLink path already rebuilds
4:2:2 chroma edge-aware, judge on Monday's 10-bit plates before adding a pass; edge colour correction beyond the unmix +
light wrap — wait for a real plate that needs it. **Not yet:** the controls clicked in the running app; a real shadow
on a real learned floor (Monday, runbook B10). **Naming:** the plan table's "K6 shoot integration + out" is now K7.

## K7-1 (shoot integration) status (2026-12-05)

**Built** — the first slice of the plan table's "shoot integration + out" (renamed K7): a Stage's **Kind** — LED /
projection wall (as before) or **Green screen**: its screens are the physical green (never projected), and the Stage
makes and keeps a **Camera feed** (DeckLink) and a **Key** of it over the world from the tracked camera, with the Stage's
camera + screens for Learn / Off the screen; it owns only those routing fields — the operator's key settings never drift.
**Shoot mode** gets a **Key** group (Composite / Matte / Plate, AI assist, Off the screen) — the same actions on the
tablet's VP tab and over OSC `/artlux/vp/key/{view,ai,offscreen}`; a take records the key's settings (header +
project). Tests: `test:vp-stage` §9 (17 checks), `test-vp-shoot-e2e` §9 in the real app (Stage switched to green →
feed + key made, Shoot panel's Key group, OSC + tablet writes, the take's key). Found on the way: a key edited over OSC
did not refresh the Shoot panel / tablet (a surface change re-rendered them only for world / drift changes) — fixed
(`readKeys`); and the take normalizer dropped the new field — fixed.
**Next (K7-2, K7-3):** recording the plate + matte with a take (for post); SDI program out / key & fill (VP5's output
half — needs the DeckLink output on the card, Monday's hardware); closed-loop screen lighting stays optional.

## K7-2 (plate + matte recording) status (2026-12-05)

**Built** — a green-screen Stage's take records its key's **plate** and **matte** beside the take file: two H.264 MP4s
(the engine's own encoder — NVENC here) and a **frame index** (frame n ↔ time, the plate's timecode, the LTC), as
REFERENCES for post (the camera's 10-bit recording stays the master). Recorded by the engine on its own threads: a pack
pass + two read-backs per new plate frame, a worker waits for the maps and encodes; a frame with no free slot is dropped
and counted — the show is never slowed. On by default for a green-screen Stage (*Record plate + matte with takes*).
Tests: `cargo test vprec` (recorded then DECODED back: colours and matte exact, timecodes, none dropped) and the shoot
e2e §9 in the real app (45 frames at 25 fps, 0 dropped). Found on the way: main's take bridge rebuilt the engine
message from fixed fields and dropped `record` — fixed.
**Not yet:** a 10-bit / ProRes plate (Media Foundation has no ProRes encoder — the camera's own recording covers it);
the A6000's 1080p50 rate with the Full look running (Monday: runbook B12); audio.

## K7-3 (SDI program out) status (2026-12-05)

**Built, NOT tested on a card** (this PC has none — runbook B13 is its first run): a Stage's **Program out (SDI)** — the
green screen's key (its composite, or **key & fill** on two SDIs from the card's own external keyer) or a wall's
camera view, played out by the engine on a DeckLink (`sdiout.rs` + `sdi.rs play`: IDeckLinkOutput, DisplayVideoFrameSync,
BGRA). **Auto** format = the plate's own (a genlocked studio runs one format). Only an OPEN card costs the render thread
anything (a pack pass + a read-back, never waited for); a missing card says why and is retried every 5 s.
Tests without a card: the mode table, the pack pass read back (scaling, BGRA, α), the missing-card path on the wire
and in the app's inspector. **Choices to revisit on the card:** DisplayVideoFrameSync shows the NEWEST frame at the
card's next boundary — a render rate below the output rate repeats frames, above it skips; scheduled playback
(ScheduleVideoFrame + a completion callback) is the smoother path if B13 shows judder. 8-bit BGRA out (10-bit v210 out
would need a pack to v210 — not needed for a monitor or a mixer's preview). The fill for key & fill is PREMULTIPLIED
(shaped) — check the mixer expects that (most do; some want unshaped).

## 5. Phases

| Phase | What | Gate (measured, not felt) |
|---|---|---|
| **K0** | **Test plates, before any code.** On Monday's A6000 session, record from the DeckLink (Media Express, ProRes / DNxHR 10-bit): the **empty green screen** with the tracked camera moving (and the FreeD + LTC take beside it), then the owner or a stand-in in front of it — dark costume, hair, a fast arm move, a walk into the darkest corner, a shadow on the floor. Plus the same with a small extra light. This is the corpus every phase is judged on. | Files + takes in `E:\zaki\artlux-vp-plates`, listed in this plan with their timecode |
| **K1** | **The plate in the engine.** `sdi.rs` DeckLink input (10-bit 4:2:2 → linear RGB on the GPU, edge-aware chroma rebuild), RP188 → the sample's timecode; a **recorded-plate source** (file plays as if live, at its own frame rate); the plate shown in the Camera View. | 1080p50 in, 0 dropped frames over 10 min; capture → texture ≤ 1 frame (measured with a timecode burn-in vs RP188); chroma rebuild: no colour fringe on a test chart edge (pixel diff vs a 4:4:4 reference) |
| **K2** | **Baseline keyer + composite.** `keyer.rs`: local-screen colour difference with the **pyramid fill**, clips / shrink / soften, despill against the local colour, geometry garbage matte; `vpcomp.rs` over the delayed world render; the view pills; out to an engine window + NDI. | Keyer ≤ 1.5 ms at 1080p on the A6000; on the K0 empty-screen plate, **no pixel inside the screen above alpha 0.02** (residual fog) with the default Strength; the owner judges the actor plates |
| **K3** | **Learn the screen.** Accumulation in screen UV (mean, variance, outlier rejection, coverage), the learned clean plate rendered from the live pose, per-pixel thresholds from the variance, the global gain/colour drift match, the **Screen evenness** view + the Health verdict. | On K0 plates: fog-free at a Strength where K2 still fogs the dark corners, and edge detail (hair) at least as good (owner's A/B + residual metric); clean plate re-render error < 3 % in the learned area on a camera move |
| **K4** | **AI assist.** Spike first: 2–3 real-time matting nets on the A6000 through TensorRT (in-engine stream vs sidecar), measured at 1080p; then the fusion (AI core + background, colour edge band), half-rate with temporal upsampling if needed, opt-in per camera. | AI ≤ 6 ms at full rate *or* ≤ 6 ms at half rate with no visible lag on a fast arm move; the K0 dark-costume and floor-shadow plates key without holes (owner) |
| **K5** | **Temporal + finishing.** Motion-compensated temporal matte filter (tracking-aware), chroma denoise, light wrap, shadow keep/remove, edge colour correction. | Matte flicker (mean \|Δα\| on still edges over 2 s) halved vs K3; no smear on the fast move |
| **K6** | **Shoot integration + out.** Stage kind `greenscreen`, Key section, Shoot / tablet / OSC controls, take header + optional plate/matte recording, docs page "Key a green screen"; SDI program out / key & fill (rest of VP5). Optional: **closed-loop screen lighting** when the screen's lights are ArtLux DMX fixtures. | Full shoot loop on the A6000: camera → key → composite → monitor, motion-to-composite latency measured in frames; a 10-min take with no dropped frame |

**Order and size.** K0 costs no code and decides everything after it, so it is Monday. K1 is VP5's input half and is
needed for any composite at all. K2 is already a usable keyer. **K3 is the answer to the badly lit screen** and the
piece no off-the-shelf keyer has. K4 is the safety net for what colour cannot decide. By the engine plans' measure,
K1–K3 are about one plan of D/G size (2–4 weeks of focused sessions), and K4–K6 another.

## 6. Risks

- **DeckLink SDK integration** (COM, threading, 10-bit formats) is new to the engine. It is mitigated by the
  recorded-plate source: everything from K2 on can be built and tested from files.
- **A screen too dark to key at all.** If the corners sit in the camera's noise floor, no keyer recovers them. K3's
  evenness view says so before the shoot, and the fix is light, not code. The plan must not promise otherwise.
- **The lens.** The learned screen and the garbage matte are only as exact as the lens model. With a fixed lens (no
  encoders, VP2 not built) a zoom breaks the reprojection, so K3 needs a prime or a taped zoom until VP2. The pyramid
  fill (K2) needs no lens and keeps working.
- **AI in the frame budget.** It runs only when measured inside it; it is opt-in and never required for a key.
- **Moving light on the screen** (a practical sweeping over it) breaks the learned plate locally. The drift match is
  global, so local changes fall back to the pyramid fill, wherever the learned value disagrees with the live screen by
  more than its variance allows.

## 7. Decisions for the owner

1. **The screen:** a painted green cyc / cloth (what this plan assumes), or green shown on the LED wall / a projection
   (VP8's "green inner": then the green is emitted, even and controllable, and K3 is mostly unnecessary)?
2. **Where the composite goes:** a monitor (engine window), NDI to a recorder or mixer, or SDI program / key & fill to a
   vision mixer (needs the SDI out half of VP5)?
3. **Live only, or also post:** should takes record the plate + matte (disk: about 1 GB/min at 1080p ProRes 4444)?
4. **AI on the show PC:** OK to add TensorRT (a large runtime download on first use, NVIDIA only) for K4?
5. **The screen's lights:** are they DMX fixtures ArtLux could drive (K6 closed loop), or house lights?
6. **First step:** K0 on Monday alongside VP0 (recommended), then K1?
