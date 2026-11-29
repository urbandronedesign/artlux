# D5 — gobos, beam optics and volumetric beams in the engine's 3D view (design, for the owner's review)

**Status:** design, 2026-11-29 — **decided by the owner the same day** (below). Parent plan:
[engine-optimisation-and-deferred-3d.md](engine-optimisation-and-deferred-3d.md) §4.4–4.5 (D5 row: *volumetric beams —
a froxel grid sampling the shadow atlas + gobos —, gobo / iris / focus / prism roles in `lightpack` + the gobo array;
projectors as picture-cookie lights* — exit: *a gobo'd beam in haze occluded by a truss; parity of the new roles with the
app's precedence stack, `test:light-pack-parity` extended*). Follows D4 (done, `bcddd99`). Branch `feat/e0-engine`.
Windows only (the engine is).

## Where this starts

- **The look is the engine's to lead now** (owner decision D3, 2026-11-26: the engine becomes the reference at D2). D2–D4
  matched the editor; D5 goes PAST it — the editor draws neither gobos nor volumetrics.
- **Beams** are additive cones (the editor's shader): no occlusion (a beam passes through a truss), no gobo, a fixed
  falloff; the haze is one scene slider (`Scene3D.hazeDensity`).
- **The heads light the room** as three's SpotLights (D2), 64 of them shadowed (D3); a spot's cone is round and plain.
- **The data exists:** the fixture library's roles include `goboWheel`, `goboRotation`, `iris`, `focus`, `frost`,
  `prism`, `prismRotation`, `zoom` and `fog` (a hazer on the wire); `ProfileRange.goboKey` names an image among the
  library's 46 gobos (OFL). The editor's `fixtureSignal` already resolves `goboKey`; the engine's `lightpack` resolves
  dimmer / shutter / pan / tilt / zoom / colour (its `Beam` has no gobo, iris, prism, frost).
- **Projectors** project their picture onto the venue (calibrated, occluded) but light nothing else.

## The plan's D5, split

| | **D5a — beam optics** | **D5b — gobos on surfaces** | **D5c — volumetric beams** | **D5d — projectors as lights** |
|---|---|---|---|---|
| What | `lightpack::Beam` grows gobo (key + rotation), iris, focus, frost, prism; held to the app's resolution by `test:light-pack-parity` | a gobo texture array (the library's images, by key); a spot's light on surfaces is its gobo projected (a cookie), rotated, softened by focus / frost, cut by the iris | haze as a VOLUME: a froxel grid lit by the spots — shadowed by the atlas, patterned by the gobos — in place of the additive cones | a calibrated projector lights the room with its picture (a cookie light at its pose, its occlusion map as its shadow) |
| Look | none on its own (data) | pools become gobo patterns | beams cut by trusses, gobo patterns in the air, haze density | the room lit by the content |
| Risk | parity of five new roles with the app's precedence stack | image filtering at a pool's size; prism (several images) | GPU cost at 4K with many heads; temporal noise | the projected picture vs the projector's own preview path |
| Size | ~1 week | ~1–1.5 weeks | ~2 weeks | ~1 week |

**Recommendation: D5a → D5b → D5c → D5d.** D5a is data and measurable on its own (the parity test); D5b is the most
visible gain for the least risk (three's own SpotLight.map does exactly this, so the editor could follow); D5c is the
big one and needs D5b's gobo array; D5d reuses D5b's cookie path.

## D5c, the volumetric approach

- **Froxels** (the plan's choice): the view frustum cut into a grid (e.g. 160 × 90 × 64, log depth), each cell's
  in-scattered light summed from the spots that reach it (the D2 clusters already list them per cell), each spot's
  contribution × its shadow-atlas visibility × its gobo, then integrated front to back into the frame. Cost is the grid,
  not the screen — predictable at 4K; soft (a cell is centimetres to metres).
- **Per-beam ray march** (the alternative): each cone marched along the view ray in its own shader — sharper gobo detail
  in the air, but the cost grows with heads × overdraw, which D4b had to budget.
- **The haze level:** the scene's Haze slider as today, optionally raised by hazer fixtures on the wire (`fog` role).

## Questions for the owner

1. **Order:** D5a → D5b → D5c → D5d, each signed off (recommended) — or another order / a subset.
2. **The editor:** stays as it is (additive cones, plain pools — the engine window is where the show is judged) —
   or gets gobos on its spotlights too in D5b (three's SpotLight.map: cheap, single-sided parity).
3. **Volumetrics:** froxel grid (recommended — fixed cost, soft) or per-beam ray march (sharper, cost per head).
4. **Haze:** the scene slider only (recommended for D5c), or also driven by hazer fixtures (`fog` role) on the wire.

> ✅ **Decided by the owner 2026-11-29 — all four recommendations:** D5a → D5b → D5c → D5d, each signed off on its own; the
> editor stays as it is (no gobos there); volumetrics by a froxel grid; the haze from the scene's slider only.

> **D5a built (2026-11-29) — the beam's optics as numbers, the same in the app and the engine.** The library had only the
> bands' LABELS for an iris, a focus, a frost, a rotation, a prism ("Iris", "WheelSlotRotation", "3-Facet"); OFL's
> numbers were dropped. `build-fixture-library.mjs` `opticsOf` keeps them (OFL's keyword table, units Hz / rpm / % / deg):
> a band's `q` / `a` / `facets`, a continuous channel's `fraction` / `turns/s` range. Rebuilt at the MANIFEST's pinned sha
> (`e911c7f`): 31 files, and a check that every one differs from the committed library ONLY by those fields. Coverage:
> prism 52 / 52 channels, prism rotation 41 / 41, gobo rotation 70 / 70, focus 58 / 66, iris 18 / 19, frost 35 / 35.
> `FixtureState` (fixtureSignal.ts) and `lightpack::Beam` grew iris, focus, frost, goboSpin / goboAngle, prism,
> prismSpin / prismAngle (and the engine its gobo: the band that selects it). **test:light-pack-parity** compares them
> and the gobo key on every mode of the library: 6732 states, 0 difference; mutation-probed (the band interpolation
> halved: goboSpin / prismSpin / goboAngle mismatches). Nothing is drawn from them yet (D5b). Guarded.

> **D5b built (2026-11-29) — gobos on surfaces.** `scripts/gen-gobos.cjs` (npm run gen:gobos) rasterises the library's 46
> gobos (17 PNG, 29 SVG via the existing @resvg/resvg-js dev dependency) to 256² grey — the image composited over white,
> its luminance the light passed (black is the metal, white or transparent the opening, as the library draws them) — into
> `engine/artlux-engine/assets/gobos.bin` (2.9 MB, embedded like room-env.png). `gobos.rs` loads it with box-filtered mips
> (9 levels) into an R8 texture array; a head's gobo is found by `key_id` (FNV-1a of the key), which lightpack now puts in
> `Beam::gobo_id`. `beams::spots` grows to 24 floats a spot: the head's right axis (turns with pan / tilt) + its layer, and
> the gobo's angle (+ spin × 2π × t, a spinning gobo redrawing every frame), the iris's open fraction, the frost as a mip
> level (5 × frost; focus is resolved but not drawn — how sharp a gobo lands depends on the throw), the prism's facets.
> `gobo_light` (LIGHTS_WGSL, so forward, deferred and glass alike): the point seen down the cone (the cone's edge the image's
> inscribed circle), the iris clipping it, the image turned and sampled at the frost's mip, a prism's facets as copies
> pushed out half a radius; the image's surround beyond 0.94 of the radius is not an opening (a thin ring circled every
> pool before). **test:engine-gobo** (new): two Hero Spot 230s aimed down — the open one's pool round (0.72 × 0.89 m), the
> bar gobo's a bar (0.05 × 0.70 m). The editor unchanged (owner). Guarded (the spot layout on all three sides, the shared
> key_id, the pack's count against the library's).

> **D5c-1 built (2026-11-29) — the haze is a volume; D5's exit met.** Three passes after the deferred frame's forward pass:
> `cs_scatter` (a cell of a 256 × 144 × 64 froxel grid — the depth in exponential slices from 0.3 to 60 m, as the clusters
> are cut — lit by `spot_air`: the spots its cluster lists, each × its distance falloff × its cone × `spot_shadow` (the
> D3 atlas) × `gobo_light` (D5b); an isotropic phase; in-scattering 0.9 × haze, extinction 0.025 × haze a metre),
> `cs_integrate` (each column front to back, the energy-conserving slice integral: light so far + transmittance),
> `fs_vol_apply` (each pixel the haze in front of its depth, blended `in·T + L`). The light group is visible to compute
> (the volume reads the spots, the atlas, the gobos and the cluster lists through LIGHTS_WGSL itself). Rendered draws no
> additive cone under it (`ARTLUX_VIEW3D_VOLUME=0` brings them back); Shaded and the forward fallback keep the cones.
> **Resolution:** 160 × 90 first — a 5 cm bar gobo's sheet broke into dots (one cell ≈ 9 cm there; peak 8.7) and the
> beams' edges stepped; 256 × 144: the sheet solid (peak 160). Cost at 4K, 100 washes orbiting: `gpu.haze` p50 0.22 –
> 0.56 ms across runs (p99 ~1.5 ms).
> **test:engine-haze** (new; D5's exit "a gobo'd beam in haze occluded by a truss"): head A's beam half under a box —
> below it the covered half 47 against the open 179 (background 10), above it both lit (197 · 222); head B's bar gobo's
> beam seen edge on 0.07 m wide against the open beam's 0.42. Guarded (one lighting text, the cluster spots, the shadow +
> gobo factors, no cones under the volume, the grid's size Rust ↔ WGSL).

> **D5d-1 built (2026-11-29) — the projectors light the room; D5 done.** Every projected source with a picture is a light
> at its projector (up to `PROJ_MAX` = 4, one per projector + picture): `proj_one` (LIGHTS_WGSL) — the picture (blitted
> into a layer of a 1024² array when its generation moves) × (throw / w)² capped at 16 × N·L × the frame's edge ramp,
> cut by the projector's depth map (copied into a layer of an R32F array after it is redrawn: the SAME map the projected
> content is occluded with — now made for every projected source, occlusion on or off). The throw: the farthest of five
> depth-map taps round the frame's centre (the editor's bounds-centre estimate, `proj.throw`, only when they see
> nothing) — a white surface facing the projector at the throw shows exactly the picture its target shows. It lights all
> three lit paths (forward, deferred, glass) and the haze (`proj_air`, π × it, as a spot's intensity). Rendered only;
> its target, unlit content, is untouched. `ARTLUX_VIEW3D_PROJ_LIGHTS=0` turns them off.
> **test:engine-projector-light** (new): a red | green picture on a wall — the box in front lit red (243 145 132), the
> one behind it in its shadow (red over green 10 vs 98), the one in the open green, the floor red | green, the beam in
> the haze 246 207 158 against 1 above its frame; all five fail on D5c, and the shadow check alone on a build without the
> depth test. Guarded. **Cost** at 4K, one projector, orbiting: `gpu.light` p50 0.14 → 0.20 ms, `gpu.haze` 0.29 → 0.32.
> **Noted:** a frame wider than its target throws a sliver of light past its edges for 60 m (real, and it aliases into
> dots in the froxel grid); the beams are strong — the same physics as the heads', and Rendered keeps haze ≥ 0.35.

> **Two strengths (owner, 2026-11-29: "a separate strength setting for projector beams … a way to manually set the glow").**
> `scene3D.projectorBeams` (Projector beams, beside Haze; 0–4, absent ⇒ 1) scales the projectors' light in the haze only
> (`proj_air` × `plights.n.y`; what they light on surfaces is unchanged). `scene3D.glowStrength` (Glow; 0–4, absent ⇒ 1)
> scales the Rendered bloom on BOTH sides — the editor's BloomNode strength uniform (0.8 × it, live) and the engine's
> composite factors (`post.rs` `finish(.., glow)`; 0 skips the bloom passes) — so the two windows still match. A new key:
> the old boolean `glow` stays ignored. test:engine-projector-light grew both: Projector beams 0 leaves the room's faint
> haze (10) against the beam's 454; the wall 0.2 m above the picture's edge reads 0 at Glow 0, 57 141 33 at Glow 3 — both
> fail on the D5d-1 engine. Guarded.
