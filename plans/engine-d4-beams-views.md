# D4 — beams for every head, the editor's glow, AO on real normals, four views (design, for the owner's review)

**Status:** design, 2026-11-29 — **decided by the owner the same day** (below). D4a-1 pushed (`4e22509`); D4a-2 (`d6d1425`, D4a-3 closed by it) — D4a done; D4b (`0a916e9`, the editor's cap lifted too); D4c (`7e1c1d7`); D4d designed and decided; D4d-1 (`a8d1271`), look fixes (`425fe6e`, `2ed0bd1`), D4d-2 (`f4c45ba`), D4d-3 measured — **D4 done**. Parent plan:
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

## D4d design — four views in the engine window (2026-11-29)

### Where it starts

- **The editor's four views** (3d-workbench Phase 2, `MultiView.tsx` + `services/view3d.ts`; closed by the owner
  2026-11-24 — fixed Top / Perspective / Front / Right, no per-pane switching): one canvas, `QUAD_PANES` (Top top-left,
  Perspective top-right, Front bottom-left, Right bottom-right, each a quarter), `ORTHO_VIEWS` (dir + screen-up per
  flat view). Perspective holds the orbit; each flat pane has its own ORTHOGRAPHIC camera (target + zoom, framed on
  Home), wheel zooms it about the cursor, right / middle drag pans it, a click selects through it; the gizmo works in
  whichever pane the pointer is over (locked while a handle is held); the grid is re-solved per pane, its NUMBERS in
  Perspective only; the corner widget hidden. **Rendered is off in four views** (`renderedLook = … && !quad`) — the
  editor draws all four Shaded.
- **The engine window** draws one perspective view: `Cam` (target / yaw / pitch / dist / fov), its mouse in
  `outputs.rs` (left orbit, right / middle pan, wheel dolly, a click picks through `Cam::ray`, a press on a gizmo handle
  grabs it), the frame in `view3d::present`. It knows nothing of the editor's layout, and has no orthographic camera.
- **Everything sized on screen assumes perspective** — `px × distance` (the LEDs' 12 mm floor, the gizmo's handle
  length, the grid's and the floor numbers' density, the pick tolerance).

### The shape

| Piece | How |
|---|---|
| **The toggle** | the editor's layout rides the view message (`layout: 'quad' | 'single'`); the engine follows it. Ctrl+Alt+Q pressed IN the engine window asks the editor to flip it (one state, the editor's — Question 2). |
| **Cameras** | Perspective = today's `Cam` (orbit, unchanged). Three flat cameras, engine-owned: target + world-per-pixel, framed on the scene's extents when four views first open and on Home. Ortho as perspective's limit: an eye at a 1 000 m STANDOFF along the view's `dir` (the editor's own `STANDOFF`) with an ortho projection — so every "`px × distance`" term (LED size, gizmo, grid density, pick tolerance) is fed `px = world_per_px / STANDOFF` and stays right to ~1 % across a venue's depth, with no second code path in the shaders. |
| **Drawing** | one frame, one target, ONE clear, four viewports (scissored) — the editor spike's finding (WebGPU clears an attachment, not a scissor). Per pane: its camera uniform (a 4-slot buffer, dynamic offset), its beams (D4b's budget is spent per pane, on what THAT pane sees), its grid; the floor numbers in Perspective only, as in the editor. Shared across panes: the scene resident ONCE (`SceneGpu`), the lights, the shadow atlas (lights are view-independent; the importance test asks "in ANY pane"). Pane titles + the active pane's outline drawn with the floor numbers' glyph atlas. |
| **The look** | per Question 1: Shaded in all four (the editor's rule) — the forward path, MSAA, cost ≈ one view; the deferred Rendered frame stays single-view. |
| **Input** | the pane under the pointer owns it (locked for a drag): left in Perspective orbits, in a flat pane does nothing but click-select (the editor's); right / middle pans that pane; wheel dollies Perspective, zooms a flat pane about the cursor; a click picks through that pane's ray (ortho: parallel rays from the standoff); a gizmo handle hovers / grabs through that pane's camera. The active pane is the last clicked. |
| **One scene resident** | measured: VRAM with four views vs one (the exit's "one scene resident") — the panes add four camera slots and per-pane beam / grid buffers, nothing per model. |

### Steps

| Step | What | Check |
|---|---|---|
| D4d-1 | the layout message; flat cameras (standoff ortho, framed on extents); one clear + four viewports, Shaded; grid per pane, numbers in Perspective; beams per pane; titles + active outline | `test:engine-quad` (new): the editor flips to four views → the engine window shows four panes; a known object lands where each pane's projection puts it (Top / Front / Right, ±2 px); back to one view → identical to today's single-view capture |
| D4d-2 | input per pane: orbit / pan / wheel / pick / gizmo hover + drag; the active pane; Ctrl+Alt+Q from the engine window | the test picks a fixture in each flat pane (the editor's selection follows), drags a gizmo handle in Front (the editor's object moves on the right axis), wheel-zooms Top without moving Perspective |
| D4d-3 | measured: 60 Hz at 4K with the interactive-show example, VRAM vs one view; docs (the user guide's engine-window section) | the D0 bench with `--quad`: `frame` / `gpu.frame` p50 / p99; VRAM delta |

### Questions for the owner

1. **The look in four views:** Shaded in all four, as the editor (recommended — the editor's Rendered is single-view
   too; cost ≈ one view) · Rendered in the Perspective pane only, Shaded in the flat ones (more work: the deferred frame
   into one quarter) · Rendered in all four (four G-buffers' worth of lighting).
2. **The toggle:** follow the editor's layout, and Ctrl+Alt+Q in the engine window flips the editor's too — one state
   (recommended) · follow the editor only.
3. **Maximise a pane** (the editor's increment 1 had double-click a title → that view, single): include it (a small
   addition) · leave it out (recommended — the owner closed Phase 2 at "only the 4 views").

> ✅ **Decided by the owner 2026-11-29 — all three recommendations:** Shaded in all four panes (the editor's rule;
> Rendered stays single-view); the engine follows the editor's layout and Ctrl+Alt+Q in the engine window flips the
> editor's too (one state); no maximise-a-pane.

> **D4d-1 built (2026-11-29) — the four views drawn.** The editor's layout rides the view message (`layout`,
> engineView.tsx ← Simulator3D's `quad`); `Scene.quad`. `view3d.rs`: `PaneView` / `QUAD_PANES` / `dir_up` (ORTHO_VIEWS),
> `Flat` cameras in `Shared::flats` (engine-owned), `pane_cams` (one pane, or the four: Perspective = the orbit `Cam` at
> its quarter's aspect, a flat pane an `ortho` projection with its eye `STANDOFF` m back and px = world-per-pixel /
> STANDOFF — the LEDs, gizmo, grid density and pick tolerance size themselves through it unchanged). The frame: the
> flat panes framed on the models' bounds (MultiView's rule — once they have held still 0.5 s; logged), one MSAA pass,
> ONE clear, each pane its viewport + scissor + camera slot (`pane_cam`), the beams (each pane spends D4b's budget on
> what it sees), the gizmo and the grid as RANGES of the shared buffers (`PaneDraw`) — a flat pane's grid across its
> view (`grid_basis`, gridSpace.setGridPlane), the floor numbers in Perspective only; the shadow atlas's importance asks
> "in ANY pane"; the chrome (`quad_overlay`, `vs_overlay` / `fs_overlay`): 1 px dividers (line-2) and each pane's title
> chip (the editor's: 6 px in, surface-1, accent border on the active pane) in the floor numbers' glyphs — `labels::CHARS`
> grew the titles' letters, the overlay box-filters the mip-less atlas. Four views are Shaded (`look.rendered = false`).
> **test:engine-quad** (new): two glowing cubes; one view captured; the editor flipped to four views → framed on the
> cubes' bounds (centre [0.25, 0.75, 0.25] — exact), dividers 100 % / 100 %, every cube in every pane within **0.3–1.1 px**
> of where that pane's camera puts it (Top / Front / Right ortho at the logged zoom × devicePixelRatio, Perspective the
> camera at its quarter's aspect); flipped back → **identical** to the first capture (mean 0.000 levels). The parity
> capture (`D2b/compare.cjs --quad`, the car, 8 thin heads): the same four pictures as the editor's — layout, framing,
> projections. **Found, not D4d's:** the engine's SHADED car is brighter than the editor's with white glass — the same
> in one view (`D2b/shaded-single`) — and the floor numbers count differently (both pre-existing; for the owner).
> Guarded (the panes, the views' dir / up, STANDOFF, the framing margin, Shaded both sides, the viewport loop —
> mutation-probed: STANDOFF 1000 → 900).

## Look fixes before D4d-2 (owner 2026-11-29: "fix all first then continue the plan")

> **Shaded, the heads' bodies, the background — and a binding bug (built 2026-11-29).** The comparison list at D4d-1
> named the engine's Shaded car brighter with white glass, grey boxes for the heads, a lighter background.
> - **Shaded lighting:** the engine's Shaded was a hand-made studio light (sky 0.18–0.42 + a key over the shoulder,
>   matte). The editor's (Lighting.tsx) is an ambient and a hemisphere light (0.8 / 0.7 with Environment on, 0.35 / 0.3
>   off) on the SAME MeshStandard materials as Rendered. `lit_from` is now three's indirect diffuse for those two lights
>   (irradiance × diffuse / π; the intensities in `Lights.m.y / .z`, the toggle sent as `beams.env`), and `brdf_direct`
>   is three's in both looks. The car (`D2b/shaded-fx1`): door 53 · 56, hood 56 · 54, windscreen 21 · 20 (it was white).
> - **Background:** 0.008 linear showed as #161616; the editor's #0d0d0d is 0.0039546 — sky 13 · 13 (was 22).
> - **The heads:** MoverBodies' base / yoke / barrel head (from the profile's physical size × the fixture's per-axis
>   scale, lifted to the mount — engineView sends `body`), turned by the live pan / tilt every frame (`house_insts`), the
>   head in the light's colour × intensity, the base in the accent when selected; picked by the base. A head with no
>   profile keeps the 0.3 m box. The barrel's lens-end cap was wound inward at first — the double-sided housing shader lit
>   it from inside, by its own spot, white.
> - **The bug:** the housings' pipeline layout left groups 1 / 2 empty. On DX12 that gave it another root slot for the
>   lights group, and wgpu — the lights bind group already set — did not set it again: the housings read the LAST MODEL'S
>   Obj uniform as their lights (a diagnostic shader read `lights.m.y` = 6.0, the car's scale, where 0.8 was written;
>   the meshes read 0.8 in the same frame). Every housing since V5 was lit wrong, in Rendered too. They now share
>   `mesh_pl` (a placeholder object group bound). Dark heads: editor 15 · engine 15 (was 45); a lit green head
>   75/133/86 · 75/133/86 (was 163/255/186).
> **test:engine-shaded** (new): a dark wash beside a × 6 cube, Shaded — the housing at most 30 (22; the editor 15–22).
> Guarded: Lighting.tsx's intensities, three's formula, the Environment toggle sent, #0d0d0d, the shared layout
> (mutation-probed: the empty-group layout back), MoverBodies' colours / proportions / stacking.

> **The rest of the list (2026-11-29).**
> - **The floor numbers, the horizon band, the far glow — not faults: the comparison's sizes.** The captures put the editor's
>   776 × 460 canvas beside a 1280 × 760 engine window; the floor numbers' decade, the grid's density and the bloom's
>   reach are all set in PIXELS. `compare.cjs --engine-size=776x460` (the engine window's saved place) draws both at one
>   size: the grid row by row 52.2 · 52.2, 36.9 · 36.9, 25.0 · 25.0; the faces scene far from the panel 20 · 20, 9 · 8,
>   the beam's apex 72 · 72; the dark car 4 · 4 (sky), 7 · 7 (floor), car within 1–4. **Left, small:** within 10–60 px of a
>   glowing panel's edge the engine's glow is 4–8 levels under the editor's (97 / 61 / 41 · 89 / 55 / 37) — the panel itself
>   equal (median 173 · 174); every BloomNode term checked, the cause not found.
> - **interactive-show "differs on its video" — not a fault:** that was the engine against its own earlier builds, on an
>   animated screen (its frame moves between runs).
> - **The white capture:** the 3D view window was created VISIBLE, so Windows painted its client white until the first
>   frame was presented. It now opens hidden; the presenter shows it after its first present; a 2 s backstop in the window
>   loop shows it anyway (CLAUDE.md's rule for a window that must appear). view-place (reopen, maximised), beams, quad,
>   shaded, faces pass; the backstop never fired. Guarded.

> **D4d-2 built (2026-11-29) — the mouse per pane.** `outputs.rs`: a press belongs to the pane it went down in
> (`input_panes` / `pane_under`: the frame's panes at the window's own pixels) and makes it the ACTIVE pane (`Shared::active`,
> its title chip in the accent); left orbits Perspective only; right / middle pans — Perspective its orbit camera (by its
> pane's height), a flat pane its target (`flat_pan`); the wheel dollies Perspective and zooms a flat pane about the
> cursor (`flat_zoom`, MultiView's × 1.0015^−deltaY, a notch 100); a click picks and the gizmo hovers / grabs through that
> pane's camera (`PaneCam::ray` — Perspective `Cam::ray` in its quarter, a flat pane unprojected: a parallel ray), a grab
> keeping its pane to the release. Ctrl+Alt+Q in the window → `view3dLayout` → main → the editor's `setLayout` (the window
> follows the editor back). **test:engine-quad** grew the input: a click in Front picks the cyan cube *in the Front pane*;
> a click in Top picks the head; its Y handle grabbed in Front and pulled 60 px moves it **0.869 m (want 0.869)**; two
> notches in Top zoom about the cursor (each cube from the cursor × 1.35, ±0.6 px); a right drag in Front pans it 40.0 px;
> Perspective unmoved (0.0 px); Ctrl+Alt+Q flips the editor to one view. (The test's synthetic keys carry SCAN codes —
> winit names a key by its scan code; the engine also accepts the logical "q".) One view unchanged: beams 42, view-place
> 10, shaded, faces pass. Guarded.

> **D4d-3 measured (2026-11-29) — D4's exit met.** `E:/zaki/artlux-engine-test/D4/quad-bench.cjs`: the interactive-show
> example (its video animates: a redraw on every new frame — 150 per 5 s, the content's 30 fps; the window presents on
> change) in the engine window maximised and drawn at 2× (4K on the 1080p RTX box), Shaded, one view then four:
>
> | | one view | four views |
> |---|---|---|
> | `frame` (CPU) p50 / p99 | 1.67 / 3.17 ms | 2.02 / 3.20 ms |
> | `gpu.frame` p50 / p99 | 0.53 / 1.21 ms | 0.38 / 0.87 ms |
> | `gpu.scene` p50 | 0.38 ms | 0.25 ms |
> | GPU memory in use | 3536 MiB | 3539 MiB |
>
> Four views at once with ONE scene resident: +3 MiB (four camera slots, the panes' grid / overlay buffers), +0.35 ms CPU
> (four passes' encoding), less GPU (three flat panes draw little). A 60 Hz frame is 16.7 ms.
