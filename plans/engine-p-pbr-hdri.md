# P — full PBR and HDRI environments (native engine + browser renderer)

Owner, 2026-12-01: *"i want full pbr and hdri environment support"*. Branch `feat/e0-engine`.

## Decisions (owner, 2026-12-01)

| Question | Decision |
|---|---|
| How far "full PBR" goes | **glTF core everywhere**: normal + occlusion maps in the raster view, and every map at ray hits (reflections, bounce, photo mode); plus the cheap common extensions `KHR_materials_emissive_strength` and `KHR_texture_transform`. Clearcoat / transmission / sheen / specular are NOT in scope. |
| An HDRI's sun | **Traced shadows**: the HDRI is importance-sampled like a light on RT GPUs, so its sun and bright windows cast ray-traced shadows; photo mode converges without fireflies. The rasterised fallback stays image-based. |
| HDRI as the backdrop | **A switch, off by default** (a stage is usually indoors), with a blur amount. |
| The browser renderer | **Both engines**: one project setting drives three.js too (editor Rendered view, macOS / Linux). |

## Where it starts (measured in the source, 2026-12-01)

- `view3d.rs` reads all five glTF maps per material (`CpuPrim.maps`: base, emissive, metallic-roughness, occlusion,
  normal) but binds three: base (`tex`), MR (`mrtex`), emissive (`emtex`). **Normal and occlusion are loaded and
  never used.** The vertex is 8 floats (pos, normal, uv) — no tangents.
- Ray hits (`rt_inst` records) carry one albedo + packed rough/metal per instance (`PICTURE_MEAN` for a picture):
  reflections, bounce and photo mode see flat colours.
- The environment is three's RoomEnvironment, prefiltered by three on the build machine (`scripts/gen-room-env.cjs`)
  into a 768 × 1024 cube-UV atlas (`assets/room-env.png`); `env_sample(dir, rough)` reads it everywhere (raster IBL,
  reflections' misses, bounce misses, `pt_sky`). Intensity is `scene3D.render.envIntensity` (0.08).
- The browser renderer (`RenderedMode.tsx`) does full glTF PBR already (three's MeshStandardMaterial) and lights it
  with `PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)`.

## Steps

**P1 — normal + occlusion maps, emissive strength, texture transform (raster).** Bind the normal and occlusion maps
in group 1; the normal map's frame from screen derivatives (three's no-tangent path — `calib3d.rs` already ports it);
occlusion multiplies the INDIRECT light only (env diffuse + specular, as three's aoMap), never the heads. Forward,
deferred G-buffer and glass all take it. `gltf` features `KHR_materials_emissive_strength`, `KHR_texture_transform`.
Test: a generated glTF wall with a bump normal map under a grazing head (lit variance up; flat without the map); an
occlusion map darkens the env term only.

> **P1 done (2026-12-01).** Group 1 binds the occlusion (5) and normal (6) maps; `Obj` grew a map block (`nm`: normal
> scale, occlusion strength, has-normal, has-occlusion; `xf`: five 2 × 3 UV transforms) — `OBJ_BYTES` 288 + 176. The
> normal map's frame is three's derivative one (`calib3d.rs`'s port), × faceDirection. Occlusion is `g_occ`: env_light's
> diffuse and fill × occ, its reflection × three's `computeSpecularOcclusion` (exactly 1 with no map), the bounce × occ;
> never a head. Deferred: GB2's alpha = (1 − occ) / 2, so every other writer's 0 still reads "unoccluded" and > 0.5
> still "unlit". KHR_texture_transform in THREE's order (rotate, scale, offset — the browser renderer draws the same
> project); the normal / occlusion slots read it from the raw extension JSON (gltf 1.4 types it on plain `Info` only). A
> map on TEXCOORD_1 is left out with a log line. `test:engine-pbr` (before → after): normal-map ripple 0.10 → 4.23
> (flat tile 0.10); the transform moves the stripes from 4 to 8 cycles a metre (2.93 / 0.18 → 0.22 / 2.92); occlusion,
> env-lit, the occluded half 214 → 43.5 (unoccluded 214); head-lit 159 vs 163; emissive strength 5 vs 1: 137 → 205.
> **Spike for P2 passed**: naga writes HLSL for a SIZED `binding_array<texture_2d<f32>, N>` (an unsized one hits an
> `unreachable!` in the HLSL writer) beside ray queries; the RTX 5090's DX12 adapter offers TEXTURE_BINDING_ARRAY,
> non-uniform indexing and PARTIALLY_BOUND (≈ 1 M elements). Kept as `bindless_beside_ray_queries_writes_hlsl`.
> The engine suite (29 + pbr + reflect-haze) on a packaged ArtLux Dev with the P1 engine: all pass. RIS failed once in
> the suite (its first run captured an unsettled frame: lit 34.4, grain 6.64) and passed alone (114.0 vs 113.7, |Δ| 0.10);
> test:engine-preview read 0 % CPU on ArtLux Dev (it summed processes named `ArtLux.exe`) — now by the launched exe's name.

**P2 — every map at a ray hit.** Material textures as a bindless `binding_array<texture_2d<f32>>` (wgpu
`TEXTURE_BINDING_ARRAY` + non-uniform indexing, DX12), indices in the instance record; the hit interpolates the UV
from the pools, picks a LOD from the ray cone, and builds the normal map's frame from the triangle's dP/dUV. Feeds
`rt_reflect`, `bounce_light`'s hit, `pt_path`. **Spike first**: naga's HLSL for a binding array beside ray queries.
Fallback if it fails: a fixed-size texture-array atlas (as the mask atlas). Test: a checker wall in a mirror floor —
the reflection's variance (today ~0: the mean colour).

> **P2 done (2026-12-01).** The device asks for ray queries only WITH bindless textures (TEXTURE_BINDING_ARRAY,
> non-uniform indexing, PARTIALLY_BOUND) and a fifth bind group: the hits' materials are the lighting pass's GROUP 4 —
> wgpu refuses a binding array in a layout that has a uniform buffer, and the lights group has three. Group 4: the
> material table (`rtm_row`, 240 B: base, emission × strength, metal / rough / normal scale / occlusion strength, five
> map slots, the five KHR_texture_transforms), `binding_array<texture_2d<f32>, 1024>` (RT_TEX_SLOTS; slot 0 white),
> a repeat sampler. Rebuilt when a venue file loads, every file's textures in path order; a file past the slots gets
> no rows (its average colours, logged). The instance record grew 32 → 48 B (`ext.x` = row + 1, LIT and DARK).
> `hit_mat` shades a hit for `rt_reflect`, `rt_bounce` and `pt_path` (one function instead of three copies); the
> normal map's frame is the triangle's dP/dU, dP/dV through the map's transform, green flipped (GLTFLoader with
> derivative tangents); a hit's emission is seen in a reflection and along a path, and lights the room under the
> screens' switch; its occlusion map dims env_light there. `hit_unlit`: a DARK (baked) mesh is reflected with its base
> map, and still lights nothing. Mip 0 only — the venue's textures have no mips (the raster samples the same), so no
> ray-cone LOD yet. **P1 bug found and fixed:** the raster normal map's frame was mirrored in X — WebGPU's `dpdy` runs
> DOWN the frame (calib3d draws bottom-up, so its port was right) and GLTFLoader's green flip was missing: q1 / st1 now
> negated, `− B · y`. `test:engine-pbr` grew u± / v± (the lean's direction: from +X, u+ 172 → 178 against u− 178 →
> 172 — P1 had it backwards; green was right by the two errors cancelling) and a mirror floor facing a wall (high-pass
> energy of its reflection, the plain wall 0.00): base-colour checker 0.32 → 25.9, emissive checker 22.5, normal-map
> stripes 0.62 (faint as the room-lit wall itself), unlit checker 37.9 (DARK records named no row before). The engine suite (29 + pbr + reflect-haze)
> on ArtLux Dev: all pass. Cost at 4K: measured in P6.

**P3 — HDRI as the environment (image-based).** `scene3D.environmentMap { path, intensity, rotation, background,
blur }` (absent = today's studio room, byte-identical). `.hdr` + `.exr` (`image` features `hdr`, `exr`). The engine
loads the equirect and prefilters it on the GPU INTO THE SAME cube-UV atlas layout `env_sample` reads (GGX
importance-sampled per level, three's roughness ↔ mip map), so every reader changes nothing. Asset path translation
in main (portable projects). Browser: `RGBELoader` / `EXRLoader` → `PMREMGenerator.fromEquirectangular` →
`scene.environment` + `environmentRotation`. UI under Rendering ▸ Environment. Docs.

> **P3 done (2026-12-01) — with a change of route: the engine does NOT prefilter.** Porting three's PMREMGenerator
> (equirect → cube, a GGX importance-sampled blur per level, the extra small LODs) would be a second implementation to
> drift from the editor's. Instead the renderer runs THREE'S OWN prefilter (`services/envAtlas.ts`: a small
> WebGPURenderer of its own, `fromEquirectangular`, `readRenderTargetPixelsAsync`) on the SAME texture the editor's
> Rendered look prefilters (`loadPanorama`: three's HDRLoader / EXRLoader, ≤ 2048 wide), main caches the atlas
> (`main/envAtlas.ts`, userData/env-atlas, key = path + size + date + three's revision, the newest 6 kept), and the
> engine reads it exactly as it reads the studio room's (`env_atlas` checks three's cube-UV layout; `cubeuv_max_mip`
> and the texel size now come from the bound texture — a 2K panorama's atlas is 1536 × 2048, maxMip 9). The same route
> `gen-room-env.cjs` took for the room. Rotation: three's `materialEnvRotation` (Rᵀ about Y on the y-flipped
> direction), `lights.ev` (cos, sin; P4's background and blur) — the lights block 112 → 128 B. An HDRI lights at its
> own intensity (default 1) in the room fill's place. The path is a project asset (`mapScene3D`). The atlas is made
> while the engine window is open; until then the studio room. **Found on the way:** three's own example models are
> `EXT_texture_webp` with no fallback (BoomBox.glb) — gltf 1.4 refuses the file (no `source`, an unsupported required
> extension, PNG / JPEG only): `import_gltf` points the texture at the extension's image, drops it from the required
> list and decodes WebP (`image` feature `webp`); unit test `a_webp_only_texture_loads`. `test:engine-hdri` (assets:
> Poly Haven CC0 studio_small_09 .hdr + .exr, kloofendal_48d_partly_cloudy_puresky; three's BoomBox.glb): studio HDRI
> box 190 against the room's 110; .exr vs .hdr largest face Δ 0.2; the sky's sun (found from the panorama's brightest
> pixel: azimuth 34.2°, 48° up) turned to +X lights +X 150.6 / +Z 106.4, to +Z +Z 150.5 / +X 107.1, the top 155 in
> both; BoomBox loads, detail 62.9, 102 under the studio HDRI against 50 in the room; the editor's own view of it, by
> eye, the same.

**P4 — the backdrop.** "Show as background" + blur (three's `backgroundBlurriness`; the engine reads the atlas at
the blur's roughness), both engines.

> **P4 re-decided (owner, 2026-12-01): "like the HDRI Backdrop plugin in Unreal Engine".** A three-way choice, both
> engines: **Off** (default — today's dark stage), **Sky** (the panorama at infinity behind everything, the stage floor
> kept), **Grounded** (Unreal's HDRI Backdrop / three's `GroundedSkybox`: a dome of radius *Size* whose bottom is
> flattened into the ground, the panorama projected from a centre at *Projection height* above the floor — models stand
> on the photo's ground). In Grounded **the ground replaces the stage floor and catches light and shadows**: heads'
> pools and LED spill add light on it, models and heads shadow it (it darkens). **Blur** for both Sky and Grounded
> (0 = the sharp photo; more reads the prefiltered atlas at that roughness).

> **P4 done (2026-12-02).** One function, `bd_dir` (view3d.rs), repeated in TSL by RenderedMode.tsx: Sky → the view
> direction; Grounded → the ray meets the dome (radius Size about C = (Centre X, Camera height, Centre Z)) or its flat
> floor at p and reads the panorama along p − C — analytic per pixel, no mesh, from the environment's own atlas at the
> blur's roughness. The engine shows it where nothing is drawn (fs_light / fs_path `bd_pixel`), in a reflection's or a
> mirrored path's miss; three as `scene.backgroundNode`. The ground: Rendered's stage floor (obj flags.w; its ray record
> `GROUND_REC`, not a material row) — its ROOM light is the photograph (env_light under `g_gnd`, + the editor's fill),
> its albedo the photograph ÷ the environment's light on a floor (atlas +Y at roughness 1) for the heads, the projectors
> and the bounce, × the LIGHTING DISTANCE fade (Unreal's Lighting Distance Factor: the share of Size round the centre).
> three: a MeshStandardNodeMaterial, colour = that albedo × fade, emission = the photograph, `setupEnvironment` → null
> (no second environment light). Unreal's Projection Center (owner asked, 2026-12-01: "a param to correct the projection
> … with a gizmo"): X / Z beside Camera height, dragged by `BackdropGizmo` (TransformControls in the editor's 3D view,
> throttled writes so both renderers follow the drag, one undo step a gesture; the ring = the lighting distance; a
> session tool state, services/backdropGizmo.ts). lights 144 → 160 B (bd: h, R, cx, cz; bd2.x lighting distance).
> `test:engine-backdrop`: Off dark (4.0); Sky blue (101, rgb 96/101/113) with the stage floor unchanged (15.9 / 15.9),
> the editor's too (71.7 vs 12.9); blur detail 0.26 → 0.05 at mean 101 → 90; Grounded's ground the photo's white floor
> (196 vs the stage floor's 56) with the dome's wall behind (208); two cameras read the same ground points (Δ ≤ 0.2);
> a head's pool 195.5 → 242.0 with the slab's shadow left at 197.4; the centre moved 3 m changes the ground (88); a
> lighting distance short of the pool leaves it unlit (198 vs 195.5). Gizmo dragged by CDP on ArtLux Dev: Centre X 0 →
> 1.73, the ground moved. Engine suite (29 + hdri + backdrop + takeover): all pass. **Found on the way:** packaging
> ArtLux Dev does NOT rebuild the engine — `node scripts/build-engine.cjs` (vcvars + NGX_SDK_DIR) first, or the window
> runs the last engine.

**P5 — the HDRI casts traced shadows.** A luminance CDF of the equirect (marginal + conditional, GPU-built). Realtime:
the HDRI is split into its bright part (the sun, windows — above a luminance threshold), sampled as one more RIS
candidate with a shadow ray, and the rest, kept image-based (prefiltered + AO) — stable under DLSS RR. Photo mode:
full env importance sampling with MIS against the BRDF. Test: a generated sun HDRI — a box's shadow falls opposite the
sun; photo mode's grain against BRDF-only sampling.

> **P5 done (2026-12-02) — with a change of route: the bright part is LIFTED OUT, not importance-sampled from a CDF.**
> `envAtlas.ts liftSuns` (renderer, CPU, ~30 ms on a 2K panorama): pixels over T = 8 × the panorama's average radiance
> (Σ L dω / 4π) are bright; 4-connected patches (wrapping in azimuth) carrying ≥ 2 % of the light, the 4 strongest, are
> dimmed to T in a SECOND panorama — prefiltered by three into the "rest" atlas (cached like P3's, its own key, the lights
> in a JSON sidecar beside it: main/envAtlas.ts `meta`) — and each becomes a light carrying exactly what was taken,
> Σ (L − T) dω, from its light-weighted direction, as wide as its light is spread (√(2⟨θ²⟩): the patch's whole solid angle
> made the sky's sun 4.4° across; now 0.85°). The image and the lights add up to the panorama (kloofendal: 4.19 + 4.54
> = 8.73; the sun found at 34.3° / 47.9°, P3's test said 34.2° / 47.9°; the studio: three softboxes, 10 / 6 / 5 %). The
> engine binds the rest atlas as env_map ONLY where it casts the lights — the deferred frame on a ray-tracing GPU
> (ARTLUX_VIEW3D_ENV_SUNS=0: never) — and the whole atlas as the new `bd_map` (binding 22: the backdrop, the ground's
> photograph and albedo). `env_suns`: one light picked ∝ its unshadowed light (RIS, ≤ 4), a point of its cone per pixel
> and frame (soft shadows, RR's to smooth), one ray to the sky; `bounce_light` takes them as RIS candidates beside the
> heads (the heads' weights × N / M where drawn — still one ray); photo mode at the primary + the bounces. No MIS needed:
> a lifted direction is reached ONLY as a light (the rest atlas no longer holds it). The Grounded ground's photograph
> already holds the sunlight: it gets only the shadow, light × (V − 1). lights 160 → 288 B (sun: 4 × direction + cone,
> irradiance; bd2.y the count). The editor's Rendered view stays image-based (the owner's decision: the raster fallback).
> `test:engine-sun` (box under the sky, its sun turned to +X): the floor past the box on −X 5.1 against 28.5 lit — none
> image-based (20.9 / 25.5); the open floor 27.3 with the lights against 24.5 image-based (+11 %: the prefilter's
> roughness-1 lobe is not the cosine); photo mode 2.9 / 28.4, open floor 25.7; the studio's softboxes lifted too. Engine
> suite (29 + sun + backdrop + hdri + takeover): all pass. Glass (forward over the deferred frame) gets no sun light yet.

**P6 — measured and defaulted; docs.** Cost at 4K with the heavy venue; troubleshooting rows.

> **P6 done (2026-12-02) — measured and defaulted. P DONE.** R4-5's bench (`E:/zaki/artlux-engine-test/D0-heads/bench.cjs
> --only=orbit --wide --venue=big --max --scale=2`: 4K work, 100 MAC 250 in haze 0.6 orbiting over the 694 k-triangle
> venue — which carries base, metal-roughness, occlusion and normal maps, so P1 / P2 are in every run — Upscaling Auto,
> everything on), on the packaged ArtLux Dev with P5's engine, RTX 5090; the bench grew `--hdri=sky|studio`,
> `--backdrop=…`, `--nosun` and `--env=K=V`:
>
> | Run | gpu.light p50 | gpu.frame p50 / p99 |
> |---|---|---|
> | no HDRI (the studio room) | 2.58 | 10.24 / 13.8 |
> | sky HDRI, its sun lifted as a light (P5) | 2.69 | 10.25 / 13.8 |
> | sky HDRI, image-based (`ENV_SUNS=0`) | 2.60 | 10.00 / 13.2 |
> | sky HDRI, Grounded backdrop | 2.70 | 10.58 / 14.0 |
> | studio HDRI, three softboxes lifted | 2.74 | 10.65 / 14.1 |
>
> Every run shows 60 frames a second (301 / 5 s). **An HDRI costs ≈ 0.1 ms, its lifted lights ≈ 0.1 more, the Grounded
> ground nothing measurable on the lighting pass** (the frame's ±0.4 ms is the beams' own spread between runs). The
> lighting pass is 0.88 → 2.58 ms since R4-5, split by the switches (no HDRI): without the bounce 2.17, without the
> reflections 1.14, without the beams in reflections 1.32, without both bounce and reflections 0.78. So: **beams in
> reflections 1.26 ms** (shipped after R4-5, measured then at +1.3, its own Rendering switch), the bounce 0.41, the
> reflections themselves 0.18, the rest 0.78. Against R4-5 (0.64 base + 0.24 bounce + reflections) the P plan's own
> cost is ≈ 0.45 ms: the raster's normal / occlusion maps +0.14, every map at a ray hit +0.3. **Defaults kept**: no
> HDRI (the studio room), Backdrop Off, the sun lights on wherever rays are traced; nothing worth a switch. The guide
> says an HDRI "costs little" and names Beams in reflections as the costliest switch; TROUBLESHOOTING's "the engine's
> 3D window is slow" row says the same. **Open after P:** glass gets no sun light; a ray-cone LOD for hit textures (the
> venue's textures have no mips); the editor's Rendered view stays image-based (decided).

> **Glass lit by the sun (2026-12-02, owner: "fix the glass not getting sun light and make sure we are using the right
> shader for glass").** Worse than "no sun shadow": glass (fs_glass, forward over the deferred frame) shares the light
> group, so with the sun lifted it read the REST atlas and never added the lights back — the sun was missing from it.
> The sun's text is now `SUN_WGSL` (sun_dir … env_suns + `env_suns_glass`), in the lighting pass AND the forward scene
> module on a ray-tracing device (`SUN_STUB_WGSL` elsewhere); fs_glass adds every lifted light at its cone's centre,
> one ray each (≤ 4) — no per-pixel pick, since the glass is blended after Ray Reconstruction's guides and a stochastic
> pick would stay as grain (so its sun shadows are hard). A second bug on the way: `sun_vis` traced mask 0xFF, so glass
> (in the ray scene as SEEN only) stopped the sun as if solid — now the CASTS mask, as `rt_visible`. **The shader is the
> right one:** no local glTF uses KHR_materials_transmission; every glass is BLEND, which GLTFLoader makes a transparent
> MeshStandardMaterial in the editor and fs_glass matches (glTF's BLEND is coverage — the whole lit colour × alpha,
> three's NormalBlending). Real refractive glass (transmission) stays out of scope (P's decision). test:engine-sun grew
> two BLEND panes (one in a second box's shadow): before, the open pane 105.7 with the lights against 146.5 image-based
> and no shadow on the glass (105.7 / 105.7); after: the open pane 153.0 against 146.5, the shaded one 105.7 (the sky
> without the sun), image-based 146.7 / 146.5. test:engine-sun all pass; faces (D3b glass, both paths), hdri, backdrop pass.

Each step ships its usage docs (09-3d-scene.md, help entries) in the same commit and is committed + pushed when
verified (owner's engine-plan rule).
