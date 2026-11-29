# D3 — shadows for many heads, and glass, in the engine's 3D view (design, for the owner's review)

**Status:** design, 2026-11-28 — **decided by the owner the same day** (below). D3a-1 pushed (`9c48995`), D3a-2 (`ba10582`); D3a-3 (`35965ea`) — D3a done; D3b-1 (`9d0ce2b`); D3b-2 built — D3's exit met. Parent plan:
[engine-optimisation-and-deferred-3d.md](engine-optimisation-and-deferred-3d.md) §4.5 (D3 row: *shadow atlas: top-N by
importance, static casters cached, round-robin updates when many heads move; transparents (BLEND) forward over the
clusters; `doubleSided` / `alphaMode` honoured* — exit: *`test:engine-shadows` re-based; a glTF with BLEND glass
correct; a moving 50-head chase holds frame rate*). Follows [engine-d2-many-lights.md](engine-d2-many-lights.md) (D2
done, `7f36e62`). Branch `feat/e0-engine`. Windows only (the engine is).

## Where this starts

After D2 every lit head lights the room (up to 1 024), through three's MeshStandard BRDF and the editor's room light.
The shadows are still E4b's, the editor's rule:

- **8 shadow maps**, a `Depth32Float` 1024² array (32 MB), one per brightest head; three's `SpotLightShadow` camera
  (fov twice the cone, near 0.5, far the range), PCF 3 × 3, bias −0.0005, normal bias 0.02 m.
- **All 8 redrawn together** when any of their cameras, the scene, a file load or a drag changes (one hash) — a head
  that is still is redrawn because another moved, and when the brightest-8 set reshuffles, every map moves slot.
- **Heads 9+ light unshadowed** (the owner's D2a decision, "until D3"): on the 300-head bench most of the room's light
  goes through trusses and walls.
- **What a map costs** (D2a-3 exit, 4K, the 694 k-triangle venue): `gpu.shadow` 1.71 ms p50 for 8 maps ≈ **0.2 ms a
  map, set by the venue's triangles, not the map's resolution** (the D0 chase bench said the same: draws and
  triangles, not pixels). 64 maps redrawn every frame would be ~13 ms — most of a 60 Hz frame.
- **Glass and faces:** `load_glb` reads neither `alphaMode` / `alphaCutoff` nor `doubleSided`. Every mesh is drawn
  opaque, both faces (every pipeline is `cull_mode: None`). The editor (GLTFLoader → MeshStandardMaterial) makes
  BLEND `transparent` (sorted, blended, no depth write, and RenderedMode excludes it from casting), MASK an
  `alphaTest`, and a single-sided material `FrontSide` — whose SHADOW is drawn with its back faces (three's
  `_shadowSide`: Front → Back).

## The plan's D3 is two things — split it again

| | **D3a — shadows for many heads** | **D3b — glass and faces** |
|---|---|---|
| What | a shadow ATLAS, a budget of shadowed lights by importance, a map redrawn only when ITS light moves, a per-frame redraw budget | `alphaMode` (OPAQUE / MASK / BLEND), `alphaCutoff`, `doubleSided` read from the glTF; BLEND drawn forward over the clusters after the lighting pass |
| Look vs today | ≤ 8 lit heads: identical (the same 8 maps at 1024); more heads: their shadows appear | only on glTFs with glass / cut-outs / single-sided faces — none of the examples |
| Risk | performance with many heads MOVING; a stale shadow while a map waits its turn | parity — judged against the editor (it is still the reference for what it can show) |
| Size | ~2 weeks | ~1 week |

**Recommendation: D3a first, then D3b,** each signed off on its own — the same reasoning as D2: D3a is measurable
against today's captures (≤ 8 heads must not move); D3b is a look change on files the examples do not have.

## D3a — shadows for many heads

### The atlas

One `Depth32Float` texture, **4096 × 4096 (64 MB)**, cut into tiles by importance:

| class | tile | count | texels |
|---|---|---|---|
| the 8 most important | 1024² (the editor's "high") | 8 | 8 M |
| the next 24 | 512² (the editor's "low") | 24 | 6 M |
| the next 32 | 256² | 32 | 2 M |
| **total** | | **64 shadowed lights** | 16 M = 4096² |

Past 64, lights stay unshadowed (as 9+ are today). The 8 → 64 step is the budget question below; the atlas size is
what it costs in VRAM (8192², 256 shadowed lights, would be 256 MB).

The shadow matrices leave the `Lights` uniform (its fixed `array<mat4x4, 8>`) for the spot STORAGE buffer — each
shadowed spot gains its matrix and its tile (offset, size) — and `spot_shadow` maps its projected uv into the tile and
keeps its 3 × 3 PCF taps half a texel inside the tile's edge (a tap must never read the neighbour's map). Same bias,
same normal bias, texel size from the tile.

### Importance — which lights get a tile, and which size

Today: brightness. D3a: **brightness × whether its light lands in view**, so a head lighting the floor behind the
camera does not take a 1024 tile from one in front of it:

- a light whose cone (apex, axis, angle, range) misses the view frustum scores 0 — it still lights what it lights, it
  just is not given a map while it cannot be seen;
- the rest by luminous intensity, as `beams::spots` already sorts them.

**Hysteresis:** a light keeps its tile while it stays inside its class's band (a margin of a few places), so a
flickering chase does not reshuffle the atlas every frame — a reshuffled tile is a redraw.

### Cached maps — a map is redrawn only when ITS light moves

Each tile remembers what it was drawn from: its light's shadow camera, its tile rect, and the casters' version (the
scene, file loads, a drag). Today one hash covers all 8; D3a keys **each tile**. In a show the casters are static (the
venue, the screens, the housings — a head's housing does not move when it pans) — so a parked head is drawn once, and
only the heads that move cost anything.

### The per-frame redraw budget — round-robin when many heads move

A map costs ~0.2 ms on the big venue whatever its size, so the budget counts **maps per frame**, not texels:

- every frame, at most **R maps** are redrawn — the dirty tiles in order of importance, then of how long they waited;
- a tile waiting its turn keeps its previous map: **its shadow lags its head by a few frames**, then catches up;
- **the 8 most important are always current** (redrawn the frame they move — today's behaviour, today's cost), and R
  is shared by the rest.

With R = 8 extra maps per frame (≈ today's 1.7 ms again, on the big venue), 56 other shadowed heads all moving at once
are each refreshed every 7 frames — ~120 ms at 60 Hz. A slow pan hides that; a fast chase shows its shadows trailing.
This is the second budget question.

### The forward path and Shaded

The forward fallback (`ARTLUX_VIEW3D_DEFERRED=0`) keeps the editor's 8 lights, now shadowed from the atlas's 1024
tiles — the same pictures as today. Shaded has no shadows (unchanged).

### Measurement and tests

- `gpu.shadow` already measured per frame (D2a-0); a `v.shadow.maps` count (maps redrawn per frame) and the longest
  wait of a dirty tile are added to the stats lines.
- **`test:engine-shadows` re-based** — the atlas's 1024 tile must give today's 131–133 shadowed ring (identical at ≤ 8
  heads); `--ao` unchanged.
- **New `test:engine-many-shadows`:** 24 heads, each over its own box on the floor (the many-lights grid with a caster
  under every head): today 8 rings are shadowed and 16 pools are full discs; after D3a all 24 have the ring.
- **The 50-head chase** (bench `--move=50`, big venue, thin rig): 60 frames/s presented while orbiting, `gpu.shadow`
  p99 inside the budget, the waiting count reported.
- The ≤ 8-head captures (the three examples, Rendered and Shaded) identical to D2b-3.

### Steps

| Step | What | Done when |
|---|---|---|
| **D3a-1** | the atlas: the 8 maps become eight 1024 tiles of a 4096² texture; matrices + tiles into the spot buffer; `spot_shadow` reads its tile with edge-clamped PCF. Still 8, still all redrawn together | captures identical; shadows 131–133 |
| **D3a-2** | per-tile cache keys — a map redrawn only when its own light, tile or the casters change | identical; a bench with 8 shadowed heads, 1 moving, redraws 1 map a frame, not 8 |
| **D3a-3** | importance (in-view × intensity, hysteresis) and the 64-light budget in three tile classes; the per-frame redraw budget R with the top 8 always current | `test:engine-many-shadows` 24/24; the 50-head chase holds 60/s; ≤ 8 heads identical |

## D3b — glass and faces (after D3a is signed off)

- **Read** `alphaMode`, `alphaCutoff` (default 0.5) and `doubleSided` in `load_glb`; base-colour alpha (factor ×
  texture) reaches `material()`.
- **Faces:** a single-sided material culls its back faces in the view and the G-buffer (three's `FrontSide`); its
  SHADOW is drawn with its back faces (three's `_shadowSide`); double-sided as now. Pipelines become per cull mode
  (two variants of each, not a per-draw state — wgpu bakes culling into the pipeline).
- **MASK:** a fragment below the cutoff is discarded — in the G-buffer, the forward pass, and the shadow maps (which
  then need a fragment stage for MASK meshes only; opaque ones keep the depth-only pass).
- **BLEND:** not in the G-buffer. After the lighting pass, drawn forward into the HDR target, depth-tested against
  the G-buffer's depth with no depth write, sorted back to front by object (three's `transparent` sort), lit by the
  same clusters (`cluster_of` + `one_spot`, the D2a-2 lists — forward+), blended `src-alpha / one-minus-src-alpha`
  (three's NormalBlending, premultiplied as three does). Not a shadow caster (RenderedMode: "transparent → no cast").
  Under the beams' additive haze, which stays last.
- **Exit:** a glTF made for the test — a tinted glass pane (BLEND, alpha 0.3) in front of a coloured box, a leaf
  cut-out (MASK) and a single-sided plane seen from behind — captured in the editor and the engine through
  `D2b/compare.cjs`'s same-camera method, within a tolerance the owner signs off.

## Risks

- **R-a ≤ 8 heads drift** in D3a-1 (the atlas re-plumb): guarded by identical captures and the shadows test.
- **R-b Stale shadows on fast chases** — the round-robin's price; the 8 most important never wait, the rest wait ≤
  64 / R frames. Reported in the stats so it is seen, not guessed.
- **R-c PCF bleeding between tiles** — the taps are clamped inside the tile; a test head at a tile's edge.
- **R-d Importance churn** (a chase reorders brightness every frame): hysteresis; the redraw count shows it.
- **R-e Sorting BLEND by object, not by triangle** (three's own limitation) — two interpenetrating glass meshes can
  sort wrong, as they do in the editor.
- **R-f Beams** are still the editor's 48 volumes and differ from the editor on wide washes / heavy haze (found in the
  D2b comparison) — D4, not here.

## Owner questions

1. **D3a then D3b, separate sign-offs** — agreed? (Recommendation: yes.)
2. **How many heads get a shadow:** 64, in a 4096² atlas (64 MB VRAM)? (Recommendation: 64. Alternatives: 32 in
   2048 + 4096 tiles (32 MB); 256 in 8192² (256 MB).) Past the budget, lights stay unshadowed, as 9+ are today.
3. **When many heads move:** the 8 most important always current, the others refreshed round-robin, at most 8 extra
   maps a frame (their shadows can trail a fast chase by ~0.1 s)? (Recommendation: yes. Alternative: every moved
   map redrawn every frame — exact, and ~13 ms a frame on a big venue with 64 heads moving.)

> ✅ **Decided by the owner 2026-11-28 — all three recommendations:** D3a then D3b, each signed off on its own; 64
> shadowed heads in a 4096² atlas (8 × 1024, 24 × 512, 32 × 256; 64 MB); the 8 most important always current, the
> others refreshed round-robin with at most 8 extra maps a frame.

> **D3a-1 built (2026-11-28) — the atlas, identical.** The 8 maps of a `Depth32Float` 1024² array became 1024 tiles of
> one 4096² atlas (64 MB; slot k at column k % 4, row k / 4). The shadow matrices left the `Lights` uniform (now just
> `n`) for a `shadows` storage buffer of 64 slots (camera + tile in atlas uv: u0, v0, size, one texel); a spot names its
> slot in its spare `cone.z` (slot + 1, 0 = none) so D3a-3 can give tiles by importance, not by brightness order. Each
> tile is drawn in a pass that LOADS the atlas: a far-plane triangle (`vs_clear_far`, compare Always) inside the tile's
> viewport + scissor clears it, then the casters. `spot_shadow` maps into the tile and keeps the 3 × 3 PCF taps half a
> texel inside it — what clamp-to-edge gave the per-light map, so nothing moves. Still 8 slots, still all redrawn
> together (D3a-2 keys them one by one).
> **Measured identical:** test:engine-shadows 132.8 (as D2b-3), forward fallback 132.9; AO 223.1; many-lights 24/24;
> specular deferred / forward unchanged; the lighting / multi-projector examples within 2 levels of D2b-3 (0.00 % > 8),
> interactive-show 0.37 % on its video. Guarded: one atlas texture, 4096² / 64 slots, taps clamped to the tile, the
> pass loads, a tile cleared by a draw in its viewport (mutation-probed: Clear instead of Load, unclamped taps).

> **D3a-2 built (2026-11-28) — a map redrawn only when its own light moves.** The one hash over all 8 cameras became
> a key PER TILE: the casters' version (scene, loads, a drag) × the tile × the slot's shadow camera, by CONTENT — so a
> brightness reshuffle that leaves a slot's camera where it was redraws nothing. The shadow pass draws only the dirty
> tiles (the atlas loaded, each tile cleared in its viewport — D3a-1's design was for this), and records one
> `v.shadow.map` per map redrawn (its count per report is the maps drawn).
> **Measured** (bench, 8 heads, 1 moving, the 694 k-triangle venue, back to back, GPU ms p50 / p99):
>
> | | D3a-1 (all 8 redrawn) | D3a-2 (1 redrawn) |
> |---|---|---|
> | maps drawn | 8 a frame | **1 a frame** (151 in 5 s at 151 frames) |
> | `gpu.shadow` | 1.19 / 3.26 | **0.50 / 0.56** |
> | `gpu.frame` | 1.51 / 3.98 | **1.14 / 1.23** |
>
> **Identical** to D3a-1: shadows 132.8, AO 223.1, many-lights 24/24, the lighting / multi-projector examples (max 2 /
> 0 levels). Guarded: the per-tile key and the dirty-only pass, in the atlas check and in O2-5's "does nothing when
> nothing changed" (mutation-probed: a tile pushed without its key changing trips both).

> **D3a-3 built (2026-11-28) — every head's shadow, by importance, within the budget. D3a's exit met.**
> `shadowslots.rs` (pure, six unit tests): the atlas's 64 tiles in the owner's three classes (1024 × 8 in two rows
> of four, 512 × 24 in three rows of eight, 256 × 32 in two rows of sixteen — exactly the 4096², no overlap, tested);
> `assign` gives tiles to the heads ranked by IMPORTANCE — luminous output (colour × intensity) among the heads whose
> cone can reach the view (`cone_in_view`: the cone's apex and far disc against the view's four side planes) — best
> class with a free tile, with hysteresis (a holder keeps class c while its rank < end + 2 / 6 / 8); `plan` draws every
> changed top-class tile and the 8 longest-waiting others a frame. A head uses its tile only once the tile holds ITS
> map (`ready`), and a tile is projected with the camera it was DRAWN with (`slot_mats`), so a waiting tile's shadow
> trails its head rather than mis-projecting. `beams::spots` now returns which light each spot is (tiles follow a
> head, not a rank). Stats: `v.shadow.map` (maps drawn), `v.shadow.wait` (the backlog).
> **New `test:engine-many-shadows`:** the many-lights grid with a near-black 0.5 m box floating 2.5 m under every
> head; per pool, the floor 0.3 m from the centre toward the view's centre (clear of the box's parallax-shifted image)
> against the lit pool 1.1 m that way. D3a-3: **24 of 24 shadowed** (6–7 vs 116–121); the D3a-2 binary: 8 of 24.
> **Unchanged at ≤ 8 heads:** shadows 132.8 (forward 132.9), AO 223.1, many-lights 24 / forward 8, specular, beams,
> view-place; the lighting / multi-projector examples within 2 / 4 levels of D3a-1 (interactive-show: its video and
> trigger outline only).
> **The 50-head chase** (thin rig, all 50 moving, the 694 k-triangle venue, 1080p; back to back with D3a-2's 8 maps):
>
> | | D3a-2 (8 shadowed) | D3a-3 (all 50) |
> |---|---|---|
> | maps drawn / frame, still · orbit | 8 · 4 | 16 · 12 |
> | `gpu.shadow` still, p50 / p99 | 1.22 / 3.29 | 2.22 / 6.26 |
> | `gpu.frame` orbit, p50 / p99 | 0.77 / 2.77 | 1.32 / 2.93 |
> | presented while orbiting | 60/s | **60/s** |
>
> The backlog with all 50 moving: ~30–34 lower tiles waiting, each refreshed every ~5 updates — ~0.09 s orbiting
> (60 redraws/s), ~0.17 s with the view still (it redraws at the show's 30/s). **300 moving heads at 4K** (render
> scale 2): `gpu.frame` 5.37 / 5.53 ms still (16 maps a frame), 2.28 / 2.66 orbiting at 60/s; heads past 64 light
> unshadowed, as decided. Guarded: the budget (4096², 64, the three classes), "top 8 always, 8 others a frame", a
> head reads only its own drawn map, a tile projected with its drawn camera, the editor's 1024 as the top class, O2-5
> (mutation-probed: 64 a frame; a slot named before it is drawn).

### D3b steps (owner: "go", 2026-11-28, after D3a)

| Step | What | Done when |
|---|---|---|
| **D3b-1** | `alphaMode` / `alphaCutoff` / `doubleSided` read; single-sided faces culled (shadow from the back faces), MASK cut out in view and shadow, BLEND not a caster | `test:engine-faces`; everything else identical |
| **D3b-2** | BLEND drawn forward after the lighting pass, sorted, lit by the clusters | the parity capture against the editor (glass, cut-out, single-sided) |

> **D3b-1 built (2026-11-28).** `CpuPrim.alpha` = (alphaMode, alphaCutoff — 0.5 by default, doubleSided). A placement
> wearing its own material takes three's rule: single-sided → the view culls BACK faces and the shadow pass FRONT
> ones (`_shadowSide`), both turned over when the placement is mirrored (negative determinant, three's
> `frontFaceCW`); content-wearing meshes, planes and the floor stay double-sided. Each mesh pipeline (forward, G-buffer,
> shadow) comes in three cull variants. MASK: `obj.pbr.z` carries the cutoff, `material()` discards below it, and a
> mask shadow pipeline (`vs_shadow_mask` / `fs_shadow_mask`) cuts the shadow too — its uv read at byte 24 with
> explicit offsets (`vertex_attr_array!` packs attributes back to back: the first build read the normal and drew
> solid shadows). BLEND: no shadow caster (RenderedMode), still drawn opaque until D3b-2.
> **New `test:engine-faces`:** a double-sided MASK quad with a 2 × 2 alpha checker under a head — its floor shadow
> 6–7 under the opaque quadrants, 114–119 through the holes; two single-sided glowing panels — facing the camera 161,
> facing away 7 (culled). The D3a-3 binary: shadow solid (7 / 6 everywhere), the far panel 161 — both FAIL.
> **Unchanged:** shadows 132.8 (its box is single-sided: the shadow now from its back faces, same ring), AO 223.1,
> many-lights, many-shadows 24/24, specular, beams; lighting / multi-projector examples within 2 levels (the example
> venues are all double-sided, opaque); the car against the editor, heads dark, every patch as at D2b-3 (it is
> double-sided). Guarded (mutation-probed: the uv offset back to 12).

> **D3b-2 built (2026-11-28) — glass. D3's exit met.** BLEND placements leave `draw_opaque` (the G-buffer / the
> forward opaque pass) and are drawn by `draw_glass` after it — in the deferred frame's forward pass before the LEDs
> and beams, and in the forward fallback after the opaque scene: sorted far to near by placement (three's transparent
> sort), a double-sided pane back faces then front faces (three's two-pass transparent DoubleSide), alpha-blended with
> no depth write (`mk_glass`, three cull variants × MSAA / single-sample). `fs_glass` shades `material()` as
> MeshStandard with the frame's cluster lists (`Lights.m.x` = the lists are built this frame) through
> `cluster_index()` — moved into `CLUSTER_WGSL`, the one text `fs_light`'s `cluster_of` now calls — or the forward
> loop's 8 on the fallback. `Mat` carries alpha; the light group binds the cluster grid and lists (bindings 8–10).
> **test:engine-faces** grew a tinted glass pane (BLEND, alpha 0.4) over half the facing panel: through it the panel
> reads 175 of 224 (0.78); the D3b-1 binary's opaque sheet 93 of 222 (0.42) — FAIL; `--forward` the same numbers.
> (Found on the way: a model is placed by its bounding box's CENTRE, as the editor places it — the test's quads are
> built centred.)
> **The parity capture** (`D2b/compare.cjs --project=… --eye=0,6,8 --target=0,0.5,0`, the faces scene in the editor and
> the engine from one camera): the single-sided panels (drawn / culled), the glass (dimming the panel behind it:
> editor 180/181/184 · engine 174/176/179; the panel in the clear 211 · 222) and the cut-out shadow (a checker in
> both) agree. **Not D3's, found here:** around a bright emissive panel the editor's bloom halo is much wider (the
> floor 0.3 m from it: editor 33 · engine 6–7; far from it 7–9 · 6–7) — so the glass over that floor reads darker in
> the engine (37/59/89 vs 69/82/104); and the wash's haze cone is brighter in the engine (D4's beam work).
> **Unchanged:** shadows 132.8, AO 223.1, many-lights 24 / 8, many-shadows 24/24, specular (both paths), beams,
> view-place; the lighting / multi-projector examples within 2 / 6 levels. Guarded (mutation-probed: glass drawn back
> into the opaque pass).
