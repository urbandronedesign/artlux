# Engine Q — the 3D view's light quality: cones, shadows, AO

**Owner, 2026-11-29:** *"first we should fix the shadows and AO quality and also fix the cones of the light fixtures"*
— ahead of the rest of R3 (DLSS Super Resolution). Parent: [engine-r-pathtracing-dlss.md](engine-r-pathtracing-dlss.md).

## What was wrong (seen in the engine's own test captures)

| | Symptom | Cause |
|---|---|---|
| **Cones in haze** | A narrow beam is a stack of stair-stepped segments; a thin beam seen side-on breaks into beads; the beam starts a hand's width below the lens | D5c's froxel grid: 256 × 144 × 64 cells, ~5 × 5 px a cell at 1280 wide, ONE sample a cell, no jitter, no temporal filter. A 3° beam a few metres out is narrower than a cell |
| **Cone shape** | Pools a fifth too small, with a wide soft rim; the beam leaves a point | three's SpotLight model kept for parity: `angle` = the beam half-angle, penumbra 0.4 — so the light is half at 0.8 × the beam angle and gone AT it. No field angle, no lens size (the library has neither) |
| **Shadows** | Razor-hard, stair-stepped edges | R1-3's one shadow ray to the lens POINT — a real head's lens is 5–15 cm wide, so a real shadow has a penumbra |
| **AO** | A soft grey halo round objects, bleeding past edges; nothing off-screen occludes | E4b's screen-space AO: half resolution, a 4 × 4 blur that ignores depth |

## Owner decisions (2026-11-29)

- **Cones: both** — the resolution AND the shape.
- **Shadows: lens-sized, DLAA cleans.** Shadow rays from random points on each head's lens, few a frame; DLAA's
  accumulation removes the grain. So **DLAA is the default antialiasing** wherever the engine is built with DLSS
  (RTX 50 everywhere — the R decisions); `ARTLUX_VIEW3D_DLSS=off` keeps SMAA.
- **AO: ray-traced** — short rays against the TLAS (the shadows' scene), grain cleaned by DLAA. The screen-space AO
  stays for an engine without rays.

## Steps

- **Q0 — DLAA by default** (R3-2, `dlss.rs`): NGX DLAA in SMAA's place; on unless `ARTLUX_VIEW3D_DLSS=off`.
- **Q1 — the beam's shape.** The light is half at the BEAM angle and gone at the FIELD angle (the smoothstep's middle
  on the beam angle); field / beam from GDTF's `FieldAngle`, else the lens kind (`BeamType`: Beam 1.08, Wash / PC /
  Fresnel 1.6), else 1.25. The beam leaves the lens's disc: the cone's apex sits `lens_r / tan(field)` behind the
  lens (lit only in front of it); `lens_r` from GDTF's `BeamRadius`, else 0.24 × the body's width (MoverBodies'
  barrel). New optional profile fields `fieldDeg`, `beamRadiusMm`, `beamType` — no migration. test:engine-beam-shape.
- **Q2 — beams per pixel.** Each spot's cone traced along each pixel's view ray (the cone's entry and exit, sampled
  with a per-pixel jittered offset through the shadow and the gobo, up to the surface's depth) — crisp at any width,
  from the lens. The froxel grid keeps the projectors' and the LED lights' haze.
- **Q3 — soft shadows.** The shadow ray aims at a random point on the lens disc (a new point each frame), DLAA
  accumulates; without DLSS a few rays a pixel.
- **Q4 — ray-traced AO.** Cosine-distributed short rays against the TLAS from each pixel, jittered per frame, DLAA
  accumulates; the screen-space AO when the engine has no rays.

## Done (2026-11-29) — Q0–Q4 in one step

- **Q0** DLAA the default (`3b03fc7`).
- **Q1** shape: half at the beam angle, gone at the field angle, from a lens of real width — test:engine-beam-shape: a
  40° wash 5 m up ends at 2.33 m (field edge 2.40 m; three's cone 1.82 m). **And brightness:** a head keeps its FLUX
  across angles (reference a 40° wash, so washes are unchanged; a 20° spot ×4, a 3° beam ×177) — three gave every
  SpotLight one intensity whatever its angle. `ARTLUX_VIEW3D_FLUX=0` brings that back. A look change the owner should
  judge on a real rig.
- **Q2** beams per pixel (cone entry/exit per cluster slice, jittered samples through spot_air), the grid keeping the
  projectors and LED lights. **Q2b**: resolved over frames before DLAA (motion-vector reprojection, 15 % new, clamped to
  mean ± 2.5 σ) — without it DLAA kept a third of a thin gobo sheet's light and drew a seam across it; with it 91–94 %.
- **Q3** soft shadows: rays to points of the lens's disc (a PCG hash per pixel and frame — interleaved-gradient noise
  with swapped axes aimed whole rows at one point).
- **Q4** traced AO in the lighting pass (0.6 m rays, offset growing with distance), not on emission or haze;
  screen-space without rays. Contact 186 vs open 205 (test:engine-shadows --ao).
- **naga HLSL**: a `ray_query` declared in a loop panicked the writer (the view came up white) — `shader_tests` puts
  every 3D-view module through it.
- 4K orbit, 100 heads, haze on: gpu.haze 1.73 ms p50 (3.85 p99), gpu.frame 3.33 ms p50.
- Tests re-pinned where they had pinned the old cone, not the picture: dlss / motion (features off they don't measure),
  specular and gobo (bloom off; gobo at dimmer 0.18 — flux saturated its pools), haze (a 1.2 m box; measured about the
  drawn axis, the lens 5 cm off the fixture), the grazing AO check (excludes the housing: yoke against barrel is real).
- Open: a fine grain left in soft penumbras after the 48 settle frames; LED lights and projectors still in the grid.

## V1 (2026-11-29) — the glow is the haze's, not the bloom's

Owner: *"we need a volumetric shader for the lights the bloom is washing out the rendered scene."* Q1's flux (a 3°
beam ×177) fed three's bloom (from 0.6, strength 0.8, uncapped) and it tinted the whole frame.

- **Beams sample equiangularly** (Kulla & Fajardo 2012) — evenly in the angle seen from the lens, so the samples crowd
  where the light is densest: each lens gets its glow in the haze, clean.
- **LED lights' glow in closed form, per pixel** (`omni_glow`: ∫ dt / (h² + (t − t0)²), clipped to the range) — crisp
  tubes with a halo; the grid keeps only the projectors.
- **Bloom is a lens's glare**: from 2.0, strength 0.2, a pixel feeding it at most 8; the Glow slider also lowers the
  threshold (2.0 / Glow — Glow 3 ≈ three's 0.6), so turning it up still glows a picture.
- Shadow rays: 2 a pixel on surfaces (with DLAA), 1 per haze sample (the beams' accumulation averages them); while the
  view is still the beams' history is a running mean (1 / n, down to 0.04).
- 4K orbit, 100 heads, haze: gpu.haze 2.02 ms p50 / 6.1 worst (Q: 1.73 / 6.0), frame 3.59 / 7.5 ms.
- test:engine-faces now asserts the panel does NOT wash the air at the default Glow; projector-light reads the
  brightest channel. Open: the haze glow of very bright LED bars tints the sky at haze 0.6; ~2 % grain in lit pools.
