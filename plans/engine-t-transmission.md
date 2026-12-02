# T — real refractive glass (glTF KHR_materials_transmission + _ior + _volume) in the engine

Owner, 2026-12-02: *"use the glTF extension for real refractive glass"*. Branch `feat/e0-engine`. Follows the P plan
([engine-p-pbr-hdri.md](engine-p-pbr-hdri.md)), whose decision had left transmission out of scope.

## Decisions (owner, 2026-12-02)

| Question | Decision |
|---|---|
| How the engine window refracts | **Traced** on a ray-tracing GPU: the refracted ray enters the mesh, meets its REAL back face, leaves bent again and finds what is behind — on screen or not; rough glass is frosted; the tint deepens with the distance travelled inside. **Screen-space** (three's method — the picture already drawn behind, bent and blurred) only where rays are not traced. |
| The shadow real glass casts | **Tinted light through**: the stage lights and the HDRI's sun pass through, coloured and dimmed by the glass (an amber dragon throws an amber shadow). No caustics (the light is not focused). |
| The editor's Rendered view | Unchanged: three r184's GLTFLoader already makes these materials a `MeshPhysicalMaterial` with transmission, ior, thickness and attenuation, refracted in screen space by the WebGPU renderer (seen 2026-12-02 on Khronos' DragonAttenuation: amber, refracting). Its shadow is three's (solid). |

## Where it starts (measured 2026-12-02)

- The engine reads no transmission: `KHR_materials_transmission` keeps the material's `alphaMode` (OPAQUE), so a
  transmissive dragon is drawn **solid white** (its base colour) in the engine window, refracting amber in the editor.
- `gltf` 1.4.1 has the features `KHR_materials_transmission`, `KHR_materials_ior`, `KHR_materials_volume` (off today).
- Every glass asset on the machine is BLEND (D3b-2's `fs_glass`, three's transparent MeshStandard — stays as it is);
  test models: Khronos glTF-Sample-Assets in `E:\zaki\artlux-p3-assets\transmission\` — TransmissionTest,
  DragonAttenuation (transmission 1, volume: thickness 2.27 + map, attenuation amber over 0.155), TransmissionRoughnessTest,
  IORTestGrid.

## What the extensions say (and what a tracer uses)

- **transmission** (factor × texture R): the share of the DIELECTRIC part that is transmitted instead of diffusely
  reflected — `fresnel_mix(ior, mix(diffuse, specular_btdf × baseColor, transmission), specular_brdf)`. The specular
  reflection is unchanged; the diffuse is × (1 − transmission); the transmitted light is tinted by the base colour.
- **ior** (default 1.5): the refraction, and F0 = ((ior − 1) / (ior + 1))² for the whole material (1.5 → 0.04, today's).
- **volume**: thickness (factor × texture G, mesh units) — **"a hint for renderers that cannot trace"**: a tracer uses the
  real geometry; `thicknessFactor` 0 means THIN-WALLED (no refraction, the ray goes straight on). Attenuation: Beer —
  light × attenuationColor^(d / attenuationDistance) over the distance d travelled inside.

## Steps

**T1 — read and carry the material.** The three `gltf` features; `CpuPrim` gains transmission (factor, map), ior,
thickness (factor, map), attenuation (colour, distance); `Obj` and the hits' material row (`rtm_row`) carry them (two more
maps and their KHR_texture_transforms); the G-buffer gains a target for (transmission, ior, thin / volume). F0 from the
ior everywhere a surface is lit (a `g_f0` beside `g_occ`; 0.04 when absent — no change for any other material). The
transmissive BLAS is built non-opaque and enters the TLAS with a new mask bit (TINTS), not CASTS. Nothing refracts yet;
the diffuse is already × (1 − transmission), so the dragon turns from white to a clear specular shell.
Test: the dragon is no longer drawn solid (its diffuse gone), every other material byte-identical (pbr / hdri suites).

**T2 — traced refraction in the lighting pass.** In `fs_light`, a transmissive pixel traces a refracted ray (a GGX
microfacet per pixel for rough glass — Ray Reconstruction smooths it, as the reflections): into the volume, to the first
hit — its own back face (the same record, facing away) → refracted out (total internal reflection → reflected inside, a
few interfaces at most), Beer over the distance inside from the record's material row; thin-walled → straight through.
The ray that leaves is shaded as `rt_reflect` shades its hit (hit_mat, env_light, bounce_light, the haze in front of it)
or the backdrop on a miss. Tinted by the base colour, × (1 − F). RR's guides: the transmitted share is specular albedo.
Test (new `test:engine-transmission`): a stripe board behind a glass sphere — the stripes reversed through it (a lens);
a thin pane — the board straight through, unbent; DragonAttenuation — thin parts pale, thick parts deep amber; rough
transmission — the board's high-pass energy down through frosted glass.

> **T1 + T2 done (2026-12-02).** T1: the three gltf features; CpuPrim / GpuPrim `tm` (transmission, ior, thickness,
> attenuation distance — glTF's +∞ kept as 0 — attenuation colour) and `tmaps` (transmission R, thickness G) with their
> transforms as xf[5], xf[6]; Obj grew tm / ta and four xf rows (OBJ_BYTES 288 + 272, a const assert ties it to
> EXT_FLOATS); group 1 binds the two maps (bindings 7, 8 — the mesh pass then reads 16 sampled textures a stage, wgpu's
> default ceiling, so the device asks for the adapter's up to 32); the material row 240 → 336 B (tex2.y / z the maps'
> slots); GB3 (Rgba16Float: transmission, ior, thickness). `g_f0` (((ior − 1) / (ior + 1))², 0.04 at 1.5) and `g_kd`
> (1 − transmission) in brdf_direct, env_light, the RR guides and the path tracer; a hit's own, saved and restored round
> its lighting (seen_at, rt_bounce). Real glass casts nothing in T1 (no CASTS, no shadow map) until T3. T2: `rt_refract`
> — the transmitted share base × (1 − metal) × transmission × (1 − F) in fs_light, into RR's specular guide; a GGX
> microfacet refraction FOLLOWED through every glass surface (leaving: Beer over the real stretch, bent out by the ior;
> TIR back inside; entering more glass: its colour; a thin sheet straight through) up to REFR_STEPS = 8, then
> `seen_at` (rt_reflect's hit shading, now shared) or the room — never black. **Two naga traps:** a `var rq: ray_query`
> declared in a loop has no HLSL zero value (`unreachable!` in the writer), and ONE query re-initialised round a loop kept
> answering its FIRST trace (the ball went flat grey, the amber blocks black) — each trace is now `trace_seen`, a function
> with its own query; and copying a whole RtMat row out of storage also hits the writer's `unreachable!` (read field by
> field). Measured (`test:engine-transmission`, DLAA): the ball lens reverses the board (left 90/128/208 blue, right
> 209/105/95 red; the board alone 211/107/97 | 92/130/209); a thin pane straight through (209/105/95 | 91/128/208);
> frosted (roughness 0.5) the red − blue step across the edge 226 → 10; amber over 0.3 m, blue / red 0.88 through 0.1 m,
> 0.38 through 0.8 m. Khronos' DragonAttenuation refracts the cloth behind it, deep amber where thick. Regression on
> ArtLux Dev: pbr, reflect, bounce, photo, shaded, rt, faces (both paths), rr, reflect-haze, leaves, hdri, sun, backdrop
> all pass. Photo mode does not refract yet (T4); the no-rays fallback shows the room behind (T5).

**T3 — tinted shadows.** Every shadow ray (the heads' `rt_visible`, the sun's `sun_vis`, the haze's beams, the bounce's
pick) traces CASTS | TINTS: an opaque caster ends it (0); a transmissive candidate is NOT confirmed but multiplies the
light by its crossing — (1 − F₀) × √(baseColor × attenuationColor^(thickness / attenuationDistance)) for a volume (two
crossings make the whole: candidates come unordered, so the volume's real path cannot be paired — the spec's thickness
hint is what it is for), the full tint for a thin wall. The raster shadow maps (no rays): glass casts none (as BLEND).
Test: the floor under an amber block — amber (R > B) and brighter than under an opaque block; under clear glass ≈ unlit by
it; the beams in haze pass through it tinted.

> **T3 done (2026-12-02).** Real glass enters the TLAS as SEEN | TINTS (rt.rs `TINTS` = 4), not CASTS; its BLAS is
> non-opaque (as the alpha-masked leaves) with NO_DUPLICATE_ANY_HIT_INVOCATION, and its record's spare `ext.y` carries its
> tint PER CROSSING (`glass_tint`, rgba8: (1 − F0) × transmission × the base colour's mean — a volume's square root of that
> × Beer over thicknessFactor × the placement's scale, two crossings making the whole; a thin sheet's one crossing the
> whole). The tint lives in the RECORD, not the material table, because the forward scene module and the haze module
> trace shadows too and have no group 4. `shadow_ray` (RT_CORE) traces CASTS | TINTS (mask 5): a caster stops it, each glass
> candidate multiplies its tint in, unconfirmed — and `rt_visible`, `sun_vis`, `spot_shadow` return a COLOUR now (every
> caller already multiplied a colour by them; the bounce's `vis` became a vec3). Raster shadow maps: real glass casts none.
> test:engine-transmission `shadow` (the sky HDRI's sun at +X, 1 m blocks): before (T2), the floor behind amber glass
> 72.8 against 79.3 open, untinted; now 52.4 (opaque 32.8, open 79.2), (red − blue) / brightness 0.34 against −0.06.
> Regression on ArtLux Dev: shadows, many-shadows, ris, bounce, photo, haze, gobo, beams, specular, leaves, faces,
> reflect-haze, led-light, projector-light, sun — all pass.

**T4 — where else a ray meets glass.** A reflection or a bounce that hits transmissive glass: its reflection + the
environment along the refracted direction × the tint (one level — no recursion); photo mode (`pt_path`): a specular
transmission lobe at every vertex (the path refracts, enters, leaves), so the refined still converges to real glass.
Test: a mirror floor shows the glass refracting; photo mode's sphere reverses the stripes.

> **T4 done (2026-12-02).** Photo mode (`pt_path`) takes the primary's GB3 and gains a third lobe at every vertex: the
> transmitted share (fs_light's trw), drawn ∝ its luminance beside the specular and diffuse lobes (exactly the old two
> where there is no transmission) — refracted by the ior through a GGX microfacet (out of the glass when the vertex is
> its far side, `lv` from hit_n_out), total internal reflection turned back, a thin sheet straight through, the ray then
> leaving from the far side; Beer over the stretch inside where the path leaves. A refracted ray is treated as a mirrored
> one (the haze along it, the backdrop and screens it meets). A reflection that meets real glass (`seen_at`) shows its
> transmitted share × the room straight through (one level — seen_at cannot call rt_refract, which calls it). **Latent
> R2 bug found and fixed on the way:** pt_path re-initialised ONE ray query round its loop — the trap T2 found — so every
> bounce past the first re-found the FIRST bounce's surface and was lit at a point off the surfaces. Each bounce now traces
> with `trace_seen`. Same means (test:engine-photo: pool 228.1 vs R2's 228.0, wall 116.2 vs 117.3), real interreflections:
> the settled grain is ~1.4 after 1024 samples (was 0.45–0.52 — smooth and wrong); the test's bound is now "far below one
> sample's 13.8" (< 2.0) with the reason beside it. test:engine-transmission `photo`: the ball reversed in photo mode too
> (90/127/206 | 208/104/94; before T4 1/1/1 — black). reflect, bounce, render, reflect-haze pass.

**T5 — screen-space where rays are not traced.** Without ray tracing (and the forward path): three's method — transmissive
meshes drawn after the opaque scene, reading a mip-mapped copy of the frame behind them, offset by the refracted
direction × thickness, blurred by roughness, tinted by Beer over the thickness. Test: the sphere's board bent, and
`ARTLUX_VIEW3D_RT=0` matches the editor's look.

> **T5 done (2026-12-02).** Where the frame is not traced, real glass stays out of the opaque scene. A **deferred
> Rendered frame without rays** (a GPU that does not trace; `ARTLUX_VIEW3D_RT=0`): the lit opaque frame is blitted into a
> mip-mapped copy (`trans_src`, the emission atlas's box-filter blit, mip by mip), then `fs_trans` draws real glass over it
> — three's getIBLVolumeRefraction: the view ray refracted by the ior × the thickness hint (thicknessFactor × its map ×
> the placement's scale), projected, sampled at log2(width) × roughness × clamp(2·ior − 2, 0, 1), Beer over that length,
> the transmitted share on top of its own reflection; depth written, so BLEND glass after it sorts. Group 2 of its layout
> is the projector depth stand-in + the copy + a sampler. **Shaded and the forward fallback** (one MSAA pass — no frame
> behind to sample): real glass joins the BLEND glass pass, see-through and unbent (coverage 1 − 0.8 × transmission).
> test:engine-transmission (before → after): without rays the pane / ball / amber blocks showed the grey room (52–55) →
> the board straight through the pane, the board behind the ball (shifted, not reversed — the method's limit, stated in
> the guide), thin 0.86 / deep 0.38 blue / red; Shaded: a flat 163 grey → the board through the ball (220/94/94 |
> 94/109/220). The test now SETS the look (aria-pressed) instead of toggling it: after the Shaded run a blind click
> turned Rendered off for every later run (photo, frosted, the shadow all "failed"); and it re-sends the camera before a
> capture (one run kept the editor's own view).

**T6 — measured and defaulted; docs.** 4K with the heavy venue plus glass in view; a Rendering switch if it costs;
the user guide (09-3d-scene: real glass, what each renderer does, the shadow), help entry, troubleshooting row.

> **T6 done (2026-12-02) — measured, defaulted, and two screen-space bugs fixed. T DONE.** The D0 bench grew `--glass`
> (eight clear balls on a 4 m ring round the orbit's target, four amber blocks, two 3 × 2.4 m thin panes — real glass in
> view all the way round): `bench.cjs --only=orbit --wide --venue=big --max --scale=2 [--glass] [--env=ARTLUX_VIEW3D_RT=0]`,
> 100 MAC 250 in haze 0.6 over the 694 k-triangle venue, 4K work, Upscaling Auto, packaged ArtLux Dev, RTX 5090:
>
> | Run | gpu.light p50 | glass pass p50 | gpu.frame p50 / p99 |
> |---|---|---|---|
> | traced, no glass | 2.66 | — | 12.49 / 13.87 |
> | traced, glass | 4.07 | (in the lighting pass) | 13.04 / 15.30 |
> | no rays, no glass | 0.59 | — | 6.36 / 8.16 |
> | no rays, glass (final) | 0.58 | gpu.trans 0.18 | 6.61 / 8.10 |
>
> Every run 60 frames a second (301 / 5 s). **Traced glass costs +1.4 ms of lighting pass with a lot of it on screen,
> screen-space 0.2 ms; neither is worth a switch — defaults kept, the guide says so.** The non-opaque BLAS (the risk
> above) costs nothing measurable: the no-glass lighting pass is P6's (2.58). The frame's ± 2 ms between runs is the
> beams (haze.beams p50 4.2–6.6 depending on the arc of the orbit a run samples), not the glass.
>
> **Found and fixed by looking at the frame, not the numbers** (a still from the front, rays off): the screen-space path
> (T5) drew the glass over a copy of the frame taken BEFORE the haze and BEFORE the AO. (1) The haze is laid up to the
> depth the glass writes and the copy had none behind it — every pane cut a dark window through the haze (102 inside a
> pane, 162 beside it; amber 145 vs traced 196). (2) The AO read the glass's depth with the G-buffer's normal of what is
> behind it and darkened everything seen through it (a lit floor through a clear pane 126 against 186 with no pane). The
> copy is now taken from `lit` (hdr · ao) after both, and the glass drawn over `lit`: 168 inside the pane vs 169 beside,
> amber 198/166/161 vs traced 196/168/163, the floor through a pane 184 vs 186. Cost unchanged. test:engine-transmission
> gained haze / ss-haze / nopane / ss-nopane (a pane in haze, two heads throwing a pool behind it); the pool check FAILS
> on the T5 engine (126 vs 186) and passes now; verify:invariants pins the order (copy after the AO, from `lit`).
> Alpha-blend glass IN FRONT of real glass is now covered by it without rays (it is drawn before) — rare, noted in code.
>
> **~~Open, not glass~~ — RESOLVED after T6 (2026-12-02):** "two MAC 250s 2.6 m over the floor aimed straight down
> light no pool, traced" was the TEST's heads: no `mount`, so they stood UPRIGHT, and tilted down they pointed through
> their own base — traced, the base rightly stopped every ray (raster lit it: its shadow camera starts 0.5 m out). The
> "shadows off changes nothing" note was wrong (it lights: 185). Hung (mount ceiling, tilt 0.83) the pool is 197 traced
> and raster. Chasing it found a REAL bug: the light's point is the head's PIVOT, inside its barrel, and the shadow ray
> stopped a fixed 0.3 m short of it — a barrel deeper than that (11 library heads: MAC Viper 0.33 m, Robe ColorSpot
> 2500E AT, Proteus Hybrid…) caught its own rays in its lens face: hung Vipers aimed down, pool 65 traced against 221.
> Fixed: each spot carries its lens face's distance (beams.rs `lens_face` → `ext.x`, SPOT_FLOATS 28) and the ray
> stops at that plane (never nearer than 0.3 m). The test's heads now hang, its traced pool check runs, and `deep` /
> `ss-deep` hold the Vipers' pool traced = raster. The dark stage floor seen through traced glass
> (2 against 11) — also RESOLVED: fs_light sets `g_env_spec = 0` on a smooth glass pixel (its own reflection is
> traced) BEFORE rt_refract, so seen_at shaded every hit through the glass without its room reflection — nearly all a
> dark floor shows. seen_at now shades its hit with g_env_spec 1 and restores it (guarded; the test's `dark` point).

Each step ships its usage docs and test in the same commit and is committed + pushed when verified (the engine-plan rule).

## Risks

- **Ray Reconstruction on refracted content**: one specular hit distance per pixel (the reflection's); a moving camera may
  smear what is seen through glass. Measured in T2 (test:engine-motion pattern); fallback: the refraction's own distance
  where transmission dominates.
- **Non-opaque BLAS cost**: only transmissive (and alpha-MASK) geometry is non-opaque; every opaque caster still commits
  in hardware. Measured in T6.
- **A mesh that is not closed** (a single-sided "glass" sheet marked as a volume): the refracted ray finds no back face —
  treated as leaving at the first hit beyond (or the miss), logged once per file.
