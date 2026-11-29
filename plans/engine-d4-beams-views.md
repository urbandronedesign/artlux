# D4 — beams for every head, the editor's glow, AO on real normals, four views (design, for the owner's review)

**Status:** design, 2026-11-29 — **decided by the owner the same day** (below). D4a-1 pushed (`4e22509`); D4a-2 (`d6d1425`, D4a-3 closed by it) — D4a done; D4b (`0a916e9`, the editor's cap lifted too); D4c built. Parent plan:
[engine-optimisation-and-deferred-3d.md](engine-optimisation-and-deferred-3d.md) §4.5 (D4 row: *AO on G-buffer
normals; beams kept as additive cones but fed by the light list (no 48 cap — a fill-rate budget instead); LED /
overlay passes after lighting; four-view layout (3d-workbench Phase 2 on the engine)* — exit: *`test:engine-ao`
re-based; four views at once with one scene resident*). Follows [engine-d3-shadows.md](engine-d3-shadows.md) (D3 done,
`bfd2749`). Branch `feat/e0-engine`. Windows only (the engine is).

## Where this starts

- **Lights:** every lit head lights the room (up to 1 024, D2), the 64 most important cast shadows (D3a), glass and
  cut-outs are right (D3b).
- **Beams:** still E4b's, the editor's rule — the **48 brightest** heads get a haze volume (`beams::MAX_BEAMS`,
  `Beams.tsx` MAX_BEAMS), the rest only their floor outline. Since D2 a head can light the floor with no beam above it
  (R-e in the D2 plan).
- **LED / overlay passes after lighting:** already true since D1 (`draw_rest` runs in the deferred frame's forward
  pass, after the lighting pass and the glass). **Nothing left to do** — listed so the row is closed.
- **AO:** already reads the G-buffer's single-sample depth in the deferred path (D1, `Ao::new(d, false)`), but its
  normals are still **rebuilt from depth** (`ao.rs` `fs_ao`: the cross product of two neighbours) — wrong on edges,
  noisy on a grazing floor. The G-buffer has the real normal (GB1).
- **Four views:** the editor has them (3d-workbench Phase 2, closed by the owner 2026-11-24: *"I only need the 4
  views"* — Top, Perspective, Front, Right, fixed, Ctrl+Alt+Q). The engine window draws one view.

## What the comparisons found, and what causes it

The D2b and D3b captures (`E:/zaki/artlux-engine-test/D2b/{car12,wash-h0,faces-d3b2}`) left two differences that are
NOT the lights' and NOT the shadows':

1. **The glow (bloom) is much narrower in the engine.** Next to an emissive panel the floor reads 33 in the editor and
   6 in the engine; at haze 0.6 over 12 wide washes the editor greys the WHOLE frame (a veil to the horizon), the
   engine keeps the room black. **Cause, from three's source:** the editor's `BloomNode(0.8, 0.4, 0.6)` blurs each of
   its 5 mips with a separable GAUSSIAN of 6 / 10 / 14 / 18 / 22 taps at that mip's resolution (σ = taps / 3) — the
   last mip at 1/32 resolution spreads ~700 screen pixels. `post.rs` uses a 13-tap dual-filter down / up chain: the
   same five levels, the same weights, but a fraction of the spread. The threshold also differs (three: luminance
   through `smoothstep(t, t + 0.01)`, a near-hard cut). **This is a port, not a judgement** — `post.rs` becomes
   BloomNode line for line, as the lighting became MeshStandard in D2b.
2. **Wide beams look different.** The editor draws a 40° wash as a flat WEDGE (one straight edge, ending in a point
   on the floor); the engine draws the full round cone ending in an ellipse on the floor. The shader is the same
   text on both sides (`fs_beam` ↔ Beams.tsx's node build: the chord term `|n·v|`, the Rendered falloff), the cone
   mesh the same (`unit_cone` ↔ `ConeGeometry(1, 1, 28, 1, true)`), the blending the same (SrcAlpha / One). So one of
   the two is putting the shell's NORMAL or the instance's SCALE somewhere else — **not yet found**. The engine's
   picture is what a cone of haze looks like; the editor's is not. D4a-2 finds which line differs **before** anything
   is changed (Question 2 decides what happens then).

## The plan's D4 is four things — split it

| | **D4a — look parity** | **D4b — every head a beam** | **D4c — AO on real normals** | **D4d — four views** |
|---|---|---|---|---|
| What | bloom = three's BloomNode; find the wide-beam difference and resolve it | beams from the light list, no 48 cap; a fill-rate budget instead | `ao.rs` reads GB1's normal in the deferred path | Top / Perspective / Front / Right in the engine window, following the editor's Ctrl+Alt+Q |
| Look vs today | glow wider (the editor's); beams per Question 2 | heads 49+ get their volume | AO cleaner on edges / grazing floors; Shaded unchanged | — (a new layout) |
| Risk | bloom cost (5 × 2 Gaussian passes vs 10 cheap taps) | fill rate: a 300-head rig of wide washes covers the screen many times over | small | the biggest: ortho cameras, picks / gizmo / grid / orbit per pane, four G-buffers or one at quarter size |
| Size | ~1 week | ~3–4 days | ~2 days | ~1.5–2 weeks |
| Exit | the faces halo and the car veil within a stated tolerance of the editor; `gpu.post` measured | 300 heads → 300 volumes at 60 Hz 4K on the RTX box, or the budget logged when it bites | `test:engine-ao` re-based | four views at once, one scene resident (VRAM once), picks + gizmo in every pane |

**Recommendation: D4a → D4b → D4c → D4d,** each signed off on its own. D4a first because every later capture is
judged by eye against the editor, and today the glow alone moves a whole frame; D4b next because it closes the gap
D2 opened (a lit floor with no beam); D4c is small; D4d last — it is a feature, not parity, and the biggest.

## D4a — look parity

| Step | What | Check |
|---|---|---|
| D4a-1 | `post.rs` bloom = three's BloomNode: luminosity high-pass (`smoothstep(0.6, 0.61, lum)`), 5 mips from half resolution, each a horizontal + vertical Gaussian (6/10/14/18/22 taps, σ = taps / 3, three's coefficients), composite with the lerped factors (radius 0.4), × strength 0.8, added before AgX | faces halo profile (floor 0.3 / 1 / 3 m from the panel) and the car veil vs the editor, back to back; `gpu.post` before / after at 4K; a new `test:engine-bloom` (an emissive square on black: the halo's radius at half-maximum against a number taken from the editor) |
| D4a-2 | Find the wide-beam difference: one 40° head at a known pose, the editor's instance matrix and normal read back from three (a CDP probe), the engine's from `beams::build` | the line that differs, written down; then per Question 2 |
| D4a-3 | Haze brightness: with D4a-1 in, re-measure the haze cone on the faces scene (the engine's read brighter) — likely the bloom, re-checked | the cone within tolerance, or the cause found |

## D4b — every head a beam

- `beams::build` stops truncating at 48. Order by intensity as now; walk down the list adding each cone's
  **estimated screen coverage** (its projected silhouette area × the shell's two layers, from the camera — cheap, CPU,
  per frame) until a budget (proposed: **12 × the view's pixels**, ~100 M fragments at 4K — measured, not guessed, in
  the step) is spent; log when it bites (`v.beams.capped`), never silently.
- The editor stays at 48 (as it stayed at 8 lights in D2) — the engine is where the rig is uncapped.
- Exit bench: 300 MAC 250 Beams (thin) and 300 wide washes at 4K, orbit — `gpu.forward` p50 / p99.

## D4c — AO on real normals

- In the deferred path `fs_ao` reads GB1's normal (view-space, from the G-buffer's world normal × the view matrix)
  instead of the cross product of its neighbours. The forward fallback keeps today's (no G-buffer).
- `test:engine-ao` re-based: today's numbers are taken first, the new ones stated, the difference explained.

## D4d — four views

- **Follows the editor's layout state** (Ctrl+Alt+Q, the `view3d` store): the engine window shows the same four panes
  when the editor does — Top / Perspective / Front / Right, Perspective the working pane, the flat panes ortho,
  framed on Home, wheel zooms about the cursor, right / middle drag pans.
- **One scene resident:** `SceneGpu`, the light list, the shadow atlas (view-independent) shared; per pane a camera,
  its clusters and its G-buffer **viewport** (one G-buffer at full size, each pane a quarter of it — one allocation,
  scissored, as the editor's spike found works), AO and post over the whole target once.
- **Per pane:** the grid re-solved for its plane, picks through its camera, the gizmo in whichever pane the pointer is
  over (3d-workbench increment 2 part 1, the editor's rule), orbit only in Perspective.
- Exit: four views at once, VRAM the same as one view + the panes' cluster buffers, a pick and a gizmo drag in every
  pane, 60 Hz at 4K with the interactive-show example.

## Questions for the owner

1. **Order:** D4a → D4b → D4c → D4d, each signed off (recommended) — or another order / leave D4d for later.
2. **Wide beams:** if D4a-2 finds the EDITOR is the one drawing the wedge wrong — fix the editor too so both draw
   the round cone (recommended: the engine's is the physically right picture), or make the engine match the editor.
3. **Beam budget:** by estimated fill rate, logged when it bites (recommended), or a fixed larger count (e.g. 256).
4. **The editor's beams:** stay at 48 (recommended, as the lights stayed at 8 in D2) or lift them too.

> ✅ **Decided by the owner 2026-11-29 — all four recommendations:** D4a → D4b → D4c → D4d, each signed off on its
> own; if the wedge is the editor's, the editor is fixed too (both draw the round cone); the engine's beams limited by
> estimated screen coverage, logged when it bites; the editor's beams stay at 48.

## Risks

- **R-a Bloom cost.** Ten Gaussian passes over five mips at 4K; three runs it in the editor at every frame, so it is
  affordable on the editor's own GPUs, but it is measured in D4a-1, not assumed.
- **R-b The veil is the editor's look.** Matching it greys a hazy room — that IS the reference (the editor's
  Rendered); if the owner prefers the engine's black room, that is a look decision for after parity, not a reason to
  keep the narrower filter.
- **R-c Fill rate (D4b).** 300 wide washes are ~300 overlapping screen-sized cones; the budget is the guard and it is
  logged.
- **R-d Four views multiply the per-view work** (clusters, lighting, beams, overlays) by four over quarter-size
  panes — pixels the same, draws ×4; the D0 bench said draws, not pixels, cost. Measured in D4d.

> **D4a-1 built (2026-11-29) — the bloom is three's BloomNode.** `post.rs`: `fs_high` (BloomNode's luminosityHighPass,
> `smoothstep(0.6, 0.61, lum)`, into a half-size bright target), then per level (sizes by Math.round, from half the
> frame) a horizontal and a vertical `fs_blur` (three's unnormalised coefficients, 6/10/14/18/22 taps, σ = taps / 3,
> the offset in the OUTPUT level's texels — the input sampled bilinearly, as three does), then `fs_comp` (Σ the lerped
> factors × the strength) into horizontal[0], which `fs_final` adds before AgX — RenderedMode's `lit.add(glow)`.
> **The faces scene against the editor** (`D2b/compare.cjs`, `halo.cjs` — the air left of the glowing panel, mean
> green): 10 / 30 / 60 / 100 / 160 px out, editor 96 / 58 / 37 / 22 / 14, engine before 46 / 16 / 7 / 7 / 7, **after
> 93 / 61 / 35 / 23 / 14**; below the panel 25 · 6 → 24; far corners unchanged (7 · 7, 14 · 16). **The car at haze
> 0.6** (`car12-d4a1`): the engine now veils the frame as the editor does. Still different, and NOT the bloom: next to
> the beam's apex 16 · 67 — the engine's cone is brighter, which is D4a-2 below.
> **D4a-2's cause, found on the way:** the editor's Beams node build reads `positionLocal.z` as "how far down the
> beam" — but three's InstanceNode ASSIGNS `positionLocal = instanceMatrix × position` (InstanceNode.js), so on the
> WebGPU renderer (the default) it is the WORLD z: every beam is cut by the plane z = 0 (`throat` = 0 there — the wedge's
> straight edge) and has no falloff along its length. The WebGL GLSL path (`vLocal = position`) and the engine
> (`i.local`) read the cone's own z. Per the owner's decision the editor is fixed (D4a-2).
> **Cost** (back to back, 100 heads, orbit, 4K — `bench.cjs --max --scale=2`): `gpu.post` p50 0.17 → 0.25 ms, `gpu.frame`
> p50 1.05–1.09 → 1.14 ms.
> **Tests:** the shadow and AO tests now run with `ARTLUX_VIEW3D_BLOOM=0` (new; `AO_ONLY` implies it) — they measure the
> floor's light, and the wide glow of the pool spilled onto the shadowed ring (132.8 → 165.6, a FAIL); without it
> shadows 127.0 → 155.5 when the box goes, AO 188.7 vs 205.0 open. Everything else unchanged (many-lights 24, many-
> shadows 24/24, specular 254.2 / 86.8, faces both paths, beams, view-place).
> **test:engine-faces** grew a glow check (0.3 / 1.5 / 3.5 m left of the panel): 81 / 20 / 9; the D3b-2 binary 34 / 7 / 7 — FAIL. Guarded: the kernels, σ, the
> coefficients, the high-pass width, the level count and sizes, the composite factors held to three's BloomNode source
> (mutation-probed: a kernel 22 → 20).

> **D4a-2 built (2026-11-29) — the editor's beams are cones again.** `Beams.tsx`'s node build reads t from
> `positionGeometry.z` (the raw attribute) instead of `positionLocal.z` (which three's InstanceNode overwrites with the
> instance-space position). Verified in the packaged Show (`npm run build`, the `out/` folder repacked into
> show-test14's app.asar; the previous asar kept at `O34/app-before-d4a2.asar`): the 12-wash car at haze 0.6 and 0.35
> (`car12-d4a2`, `wash-h0-d4a2`) — the editor now draws the same round cones, ellipses on the floor and falloff as the
> engine; the faces scene: next to the beam's apex editor 72 · engine 67 (was 16 · 67), the panel's glow 97/61/41/26/18
> · 93/61/35/23/14. **D4a-3 closed by it:** the engine's "brighter haze" was the editor's half-discarded cone. Left: the
> editor reads 2–5 levels brighter across the dark room (far corners 9 · 7, 20 · 16) — within tolerance, noted.
> The Shaded look changes in the editor too (WebGPU): its (1 − t)² falloff used to reach 0 at world z = −1, so a beam
> past it vanished; now it fades down its own 8 m, as the GLSL path and the engine always drew it.
> Guarded (mutation-probed: positionLocal back).

> **D4b built (2026-11-29) — beams by fill, not by head; the EDITOR's 48 cap lifted too** (owner, at "go": *"if possible
> can we remove the 48 cap in the editor"* — reversing Question 4's answer). One rule, one number, both sides
> (`beams.rs` `coverage` / `build`, `Beams.tsx` `coverage` / its useFrame): each lit head, brightest first, costs the
> screen area its cone's 12 fan triangles rasterise — clipped in CLIP space against the four sides and the eye, so a
> cone reaching past the camera costs what it covers (a first version that counted "a point behind the eye" as a
> whole screen cut 300 washes to 12) — until **BEAM_SCREENS = 64** screens are spent; a strict brightest-first run (once
> one does not fit none dimmer is drawn — else beams pop as the camera moves); off screen costs nothing and is not drawn.
> **Measured** (engine, 4K = `bench.cjs --max --scale=2`, orbit, 300 heads, haze 0.6, Rendered): the old cap drew 48;
> with no budget the 300 MAC 250 washes are ~266 volumes covering **~104 screens** (`gpu.forward` p50 1.47–1.74 ms),
> 300 thin XS-1 beams ~260 covering **~10 screens** (0.23 ms) — drawn whole under the budget; at 64 the washes keep
> their brightest 150–159 (`gpu.forward` 1.57 ms) and log *"107–119 cut by the fill budget (64 screens)"*. Why 64: the
> editor's own old worst case (Beams.tsx: camera inside the rig, every cone covering the view once or twice) was 48
> cones ≈ 64 screens — that worst case is held, every other view draws far more.
> **The editor** (`E:/zaki/artlux-engine-test/D4/editor-fps.cjs`, packaged, window maximised, 1256 × 592 canvas,
> Rendered and Shaded): 300 wide washes from outside and from INSIDE the rig, and 300 thin beams from across the room
> (hundreds of beams visible) — **60 fps** in every case (vsync).
> **The engine logs** the count with its cost — `N volume(s) covering S screen(s)` — at most once a second, since the count
> now follows the camera; `ARTLUX_VIEW3D_BEAM_SCREENS` sets the budget when measuring (0 = none). test:engine-beams
> reads the LATEST beam line (the first was written at the editor's camera, before the test framed the rig — 3 of 5
> volumes in view). Unit tests: coverage (centred / off / half / larger than the screen / behind / half behind), the
> budget (100 one-screen cones → the 64 brightest, 36 counted). Guarded: no head cap on either side, the same
> coverage and the same strict run in both (mutation-probed: the run made non-strict).

> **D4c built (2026-11-29) — AO on the G-buffer's normals.** `ao.rs` `fs_ao`: in the deferred frame (`dbg.y` = 1) each
> pixel's normal is GB1's — the surface's own, world → view by the camera's rotation (`v0..v2`, the view matrix's
> columns) — with the depth-rebuilt normal kept as the fallback (no G-buffer normal, and the forward path, which binds a
> 1 × 1 stand-in). **What it changes** (AO alone, `ARTLUX_VIEW3D_AO_ONLY=1`): on the car (`D2b/ao-d4b` · `ao-d4c`) the far
> floor near the horizon is clean (σ 0.70 → 0.10, darkest 195 → 204) and the contact under the car darker (197.5 →
> 193.7, σ 8.9 → 13.4 — the shading follows the body); open floor unchanged (205). **test:engine-ao re-based:** the box's
> contact 188.7 → **184.5** against open 205.0 (forward fallback 188.3 — unchanged); a new low-eye capture (eye 0.9 m up,
> across the room) reads the WHOLE frame but Base and the strip it hides: **204.0** — the D4b binary **195.0**, a dark blob
> on the head's housing up in the air (FAIL). Guarded (the deferred call hands GB1 + the view; the fallback kept).
