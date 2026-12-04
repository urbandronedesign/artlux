# G — Gaussian splats in the 3D view: import, render, relight, stream (evaluation + plan, for the owner's review)

## Decisions (owner, 2026-12-02 — answers to §7)

| Question | Decision |
|---|---|
| What gets splatted | **Venues** — big static scans: placement and LOD streaming first |
| Relighting | **House-lights mix** (§4.3) first; AI delighting stays a later decision |
| The editor's view | **A real splat renderer** in the editor (G7: WebGPU, the true look, ~1M budget) |
| Streaming | **All three:** huge scans from disk (G3), **open from a URL / cloud (G9)**, **4D volumetric video (G10)** |
| Capture sources | **Pro scanners (XGRIDS LCC / LCC2) and SuperSplat / web** (compressed `.ply`, `.sog`, Streamed SOG, Spark `.rad`, glTF `KHR_gaussian_splatting`) — G1's day-one readers; the plain 3DGS `.ply` comes free with them |
| Shadows without rays | **Raster fallback** — the shadow LOD drawn into the spot atlas on non-RTX machines (G5) |

Still wanted: one real venue capture from the owner as the test asset (G0 uses a public capture until then).

**Status:** decided 2026-12-02 — **G0 done** (§5, measured) — next is **G1**. The owner's ask: *"include ability to import and render gaussian
splats inside the 3D view and relight them — start with a plan, I need the latest technology, streaming etc."* Follows
the T plan ([engine-t-transmission.md](engine-t-transmission.md), done). Branch `feat/e0-engine`. The engine part is
Windows only (the engine is); §7 asks what the editor's own 3D view (the only one on macOS) should do.

## 1. The short answer

- **What a splat scene is.** A photo/video capture of a real place, trained into millions of small coloured,
  semi-transparent 3D Gaussians (position, rotation, scale, opacity, colour + view-dependent "SH" colour). It looks
  photographic from any angle — for us, **a scanned venue that looks like the venue**, in place of a hand-built mesh.
- **The format question is settled (2026).** Khronos **ratified `KHR_gaussian_splatting`** for glTF (release candidate
  Feb 2026, ratified since); Niantic's **SPZ** is the compression it pairs with (`KHR_gaussian_splatting_compression_spz`
  — its own ratification not confirmed by our search). Cesium ships it. Everything else is a tool's own format we read on
  import: `.ply` (the 3DGS reference + SuperSplat's compressed ply), `.spz`, `.splat`, PlayCanvas `.sog`, Spark `.rad`.
- **Streaming = level of detail, paged.** The 2026 state of the art is a **LOD tree of merged splats, cut each frame to
  a splat budget, its chunks paged in and out of a fixed GPU pool** — Spark 2.0 (World Labs, April 2026: 100M+ splats,
  `.rad` chunks of 64K splats, a 16M-splat GPU pool, LRU), PlayCanvas Streamed SOG (same idea, a global budget), Cesium
  (3D Tiles + KHR splats). That is what makes a whole-venue capture (tens of millions of splats) draw at 60 fps on any
  card. We build the same: a LOD cache made once at import, streamed from disk. Network streaming (a URL) and **4D
  splats** (volumetric video: moving people) are optional later steps — 4D has **no standard yet** (MPEG GS4 over DASH
  was shown at IBC 2026; the rest is research).
- **Relighting is the hard part, and nobody ships "true" relighting of an arbitrary capture.** A capture's colours have
  the light of the day it was shot baked in. Research decomposes them (Relightable 3DGS, GS-ID ICCV 2025, GHPT CVPR 2026,
  diffusion-based albedo 2026) — slow, per-scene training, blurry albedo. **What production renderers do** (NVIDIA's
  `vk_gaussian_splatting`, the reference) is: give each splat a **normal from its geometry**, treat its colour as a
  **material**, and light it with ordinary point/spot/directional lights and **ray-traced shadows** — splats and meshes
  shadowing each other. That is exactly a previs's need, with one addition of ours (§4.3): **a "house lights" dimmer** —
  the venue as captured fades down to black and our moving heads light the splats' estimated albedo. A lighting designer
  wants the venue in blackout, lit by the rig — that works without inverse rendering.
- **How it fits our engine — the key idea: deferred splats.** Our engine is already a deferred renderer (G-buffer →
  clustered, RIS-sampled lighting pass with traced shadows, gobos, haze, AO, DLSS). Splats are **sorted and drawn into
  the same G-buffer** (albedo, normal, depth taken where the splats become opaque) — then *every* light we have (heads,
  gobos, projectors with their content, LED lines, screens' light, the HDRI sun), the haze, AO and DLSS light them **with
  no new lighting code**. That is NVIDIA's "deferred shading for rasterized splats" (front-to-back pass, depth
  consolidation), on our pipeline. Shadows *cast by* splats use **ray-traced proxies** (NVIDIA's 3DGRT method: a small
  closed proxy per splat in a BLAS, the Gaussian evaluated at each hit — our glass's tinted-shadow loop already does the
  accumulation).

**Recommendation:** nine steps, each shipping on its own. G1–G3 (~4 weeks) give imported, placed, cropped captures drawn
"as captured", streamed at any size; G4–G5 (~4 weeks) relight them with the rig, with shadows both ways; G6–G8 finish
(rays, editor, measurements). ~3 months to G8. Network streaming, 4D splats and in-app training are separate decisions
(§6).

## 2. The state of the art (researched 2026-12-02)

| Topic | Where it is | What we take |
|---|---|---|
| **Format** | `KHR_gaussian_splatting` ratified (Khronos); POINTS primitive, POSITION + rotation / scale / opacity / SH attributes; SPZ compression extension; Cesium JS/Unreal ship it | Our **interchange** — import it, and the export target if a capture is ever handed back |
| **Compression** | SPZ (~10× vs ply), SOG (WebP-coded attribute textures), Spark `.rad` (Gzip'd columns per 64K chunk); research codecs (2026) not shipped | Read all on import; store our own LOD cache (§4.2) |
| **LOD + streaming** | Spark 2.0 (WebGL2; continuous LOD tree, "Tiny-LoD" voxel merge / "Bhatt-LoD" pair merge, a priority-queue cut to a budget of 0.5–2.5M, 16M pool in 64K pages, LRU, parent drawn while children load, foveation); PlayCanvas Streamed SOG (chunks per level, global budget, coarse-first); Cesium 3D Tiles splats; LapisGS (layered progressive) | Spark's design, in Rust on the engine's threads; a budget in the Rendering settings |
| **Rendering** | Raster: per-frame GPU **radix sort** + instanced quads (all viewers). Ray traced: **3DGRT** (NVIDIA, k-buffer any-hit over proxies — icosahedron or AABB), **3DGUT** (raster with secondary rays); NVIDIA `vk_gaussian_splatting` (Vulkan sample): raster, RT and **hybrid** (raster primaries + RT secondaries: 199 vs 54 fps pure RT), meshes and splats composited by depth, point/spot/directional lights, **ray-traced shadows splat↔mesh**, deferred shading of rasterized splats | Hybrid: **raster primaries into our G-buffer, rays for shadows / reflections / bounce / glass** — the same split our engine already has |
| **Relighting** | Production: normal from the Gaussian ("max-density plane": n = Σ⁻¹(μ − o)), colour as material, standard lights. Research: R3DG (BRDF + baked visibility), BiGS (OLAT capture, point lights), GaRe (outdoor), GS-ID (ICCV 2025), **GHPT (CVPR 2026, real-time relight with hybrid path tracing on planar Gaussians)**, LuxRemix (indoor light decomposition, 2026), diffusion albedo (2026, no relight, blurry) | Production model + our house-light mix (§4.3); read per-splat albedo/normal/roughness when a relightable capture provides them; AI delighting as an optional offline tool (§6) |
| **Rust prior art** | **Brush** (Rust + wgpu + Burn, Apache-2.0: trains and renders, WGSL kernels incl. sort); `wgpu-3dgs-viewer` crate | Read Brush's sort/projection kernels; our code stays in view3d's style (no new runtime dependency beyond parsers) |
| **4D / volumetric video** | No standard: MPEG V3C/GS4 over DASH (Nokia, IBC 2026), PackUV (CVPR 2026: splats as video-codec UV atlases), anchor/residual codecs; Gracia commercial | Later decision (§6): a 4D clip on the timeline |

## 3. Where it starts (measured in the source, 2026-12-02)

- **Nothing exists**: no splat, ply or spz code, no point clouds, **no GPU sort anywhere** (the only sort is the CPU
  far-to-near of glass prims, `view3d.rs` `draw_glass`). `load_glb` skips POINTS primitives.
- **Import:** `handleAddModel` (`App.tsx:897`) → `pickModel` (`main/ipc.ts:173`, glb/gltf/blend) → `SceneModel`
  (`protocol.ts:878`, `kind: 'mesh' | 'plane'`). Assets: `ASSET_CATEGORIES.models` (`projectFolder.ts:18`), one
  path visitor `mapScene3D` (`:118`). The `.blend` path is the precedent for an import that **converts** (`blendImport.ts`
  → a cached GLB beside the source).
- **Editor:** three r184 **WebGPURenderer** by default (`renderer3d.ts:53`), Rendered look = `RenderedMode.tsx`
  (GTAO, bloom, SMAA). Spark 2.0 — the best web splat renderer — is **WebGL2 only**, so it cannot draw into our canvas.
- **Hand-off:** `engineView.tsx buildScene` → `{kind:'glb', path, matrix}` per model at ≤ 4 Hz → `view3d::Scene::parse`.
- **Engine frame** (deferred, `present()`): RT build → spot shadow atlas → projector depth → **G-buffer** (4× RGBA16F +
  D32) → motion → clusters → **lighting** (`fs_light` / `fs_path`) → forward (glass, LEDs, cones) → **haze** → AO /
  screen-space glass → DLSS → post. The splat pass slots in **after the opaque G-buffer, before motion** (§4.4).
- **RT:** `rt.rs` BLAS per (file, prim), non-opaque BLASes for masked/transmissive materials with any-hit loops in all
  ray queries (R1-3b, T3) — the machinery splat proxies need.
- **The box:** RTX 5090, 32 GB. A 6M-splat capture with SH3 is ~1.4 GB raw (248 B/splat); compressed in the GPU pool
  (§4.2) ~0.3 GB.

## 4. The design

### 4.1 The splat model in the project (core types stay core)

`SceneModel.kind` gains **`'splat'`** (persisted type, so it lives in `protocol.ts`; zero migration — absent kind is
still a mesh). It reuses position / rotation / scale / visible / layer and adds `splat?: { crop?: Box | Sphere,
floorFix?: matrix, look: 'captured' | 'relit', house: number /* 0–1 */, exposure: number, shadows: boolean,
sh: 0|1|2|3 }`. Assets: a new category `splats` (`ply spz splat sog rad glb`†), the path in `mapScene3D` — so portable
projects, collect, relativize all follow. † a `.glb` is a splat only when its primitive carries `KHR_gaussian_splatting`;
the picker sniffs it.

**Placing a capture in the venue** is half the work for a real user, so it ships with import (G1):
- **Up-axis fix** — captures come in COLMAP / OpenCV axes (Y down, Z forward) or arbitrary; the importer detects a
  dominant floor plane (RANSAC over splat centres) and offers "level to floor" (the floor at y = 0, up = +Y).
- **Crop** — a box or sphere per splat model drops floaters and the sky (applied in the cull compute, free).
- **Scale** — "these two points are N metres apart" (two picks on the splats).
- **Align to the venue model** — three point pairs (splat ↔ mesh) solve the rigid transform + scale (Umeyama) — the
  same picking the calibration wizard uses for 3D points.

### 4.2 Import → the LOD cache (the streaming format)

Import reads any supported file **in the engine** (a `artlux-engine --splat-build <in> <out>` mode, run by main like the
`.blend` converter, progress to the UI) and writes **one cache file beside it** (`<name>.alsplat`, gitignored-style
derived asset, rebuilt when the source's hash changes):
- **A LOD tree** (Spark's design): splats merged pairwise up to one root (moment-matched Gaussians: weight = opacity ×
  area; colour and SH weighted; Spark's "D" opacity-falloff term so a merged blob keeps its coverage). Tree ~1.3–1.4× the
  input. Two builders as Spark: a fast voxel merge at import, an optional better pair-merge ("Optimise") run in the
  background.
- **Chunks of 64K splats**, spatially coherent, chunk 0 = the root and the largest splats (so a first frame exists after
  one read). Each chunk stores **quantised columns**: position 16-bit relative to the chunk's box, rotation as smallest-
  three 10-10-10, log-scale 8-bit, opacity 8-bit, base colour 8-bit sRGB, SH1–3 8-bit (or dropped at the user's `sh`), and
  — when the capture provides them or G4 has computed them — **normal (oct 16), albedo, roughness**. ~40–60 B/splat with SH3,
  ~16 B without.
- **Streaming at run time:** a **GPU page pool** (default 16M splats, sized from VRAM; the Rendering setting "Splat
  memory"), 64K-splat pages, **LRU** with priority from the cut. A **cut thread** walks the tree each frame (priority
  queue on projected size, stop at < 1 px or the **budget** — Rendering setting "Splat budget", default 3M on the 5090,
  shared by every splat model and every view), asks the loader thread for missing chunks (memory-mapped file reads →
  staging → `write_buffer`), draws a parent while its children load. Foveation from Spark (bigger splats behind the camera
  and outside the view cone) so the cut does not waste budget off-screen. One cut per view (the four views share pages).
- **Coarse first:** a 30M-splat venue shows its root level within a frame of opening the project; detail streams in.

### 4.3 Relighting — what a splat's colour means

Three looks per splat model (`look` + `house`):

| Look | What a splat shows | Use |
|---|---|---|
| **Captured** | its captured colour with view-dependent SH, unlit (emissive) — exactly the photo | presentation of the venue as it is; the default for the first frame |
| **Relit** (default once G4 lands) | `captured × house` **+** `albedo × Σ(our lights) + albedo × env × envIntensity` | the venue in **blackout (house 0) lit by the rig**; house 0.2 = a dim working light |
| **Relit, material capture** | as Relit, with the capture's own albedo / normal / roughness (a relightable capture: R3DG / GS-ID / a future KHR material) | when a better capture exists |

- **Albedo estimate** (the honest version of "delighting"): a capture is albedo × the light it was shot in. With no
  inverse rendering we assume that light was **roughly uniform** (true of the scans venues make: work lights, overcast) and
  recover `albedo = captured_SH0 / k`, `k` from the capture's luminance distribution (the 90th percentile of a white-ish
  surface ≈ 0.8 albedo) with a user **Exposure** slider. Directionally-lit captures keep baked shadows — said so in the guide.
  The view-dependent SH bands (shine) scale with `house` so a blacked-out venue does not glint.
- **Normals:** per splat, the **shortest axis** of a flat splat (well defined: most splats of a trained venue are thin),
  oriented toward the side it was seen from; for round splats the **max-density plane** n = Σ⁻¹(μ − o) (NVIDIA), and at
  import an optional **neighbourhood PCA** of the centres (k-NN in the LOD build) that smooths noisy normals. Accumulated
  front-to-back like colour (§4.4), so a pixel's normal is the blend of what is visible.
- **Roughness:** default 0.8 (matte), metalness 0; overridable per model; a material capture's own.

### 4.4 Rendering in the engine — deferred splats (hybrid)

Per view, per frame:
1. **Cull + project (compute):** the cut's splats → frustum + crop cull, 2D covariance (EWA), screen extent, view-
   dependent colour from SH, depth key. Writes a compact visible list.
2. **Sort (compute):** **GPU radix sort** of 32-bit depth keys (4 passes of 8 bits, subgroup-ops where wgpu exposes
   them; Brush's kernels as reference). Measured in G0: target < 1.5 ms for 3M splats at any resolution (sort cost is per
   splat, not per pixel).
3. **Splat pass (raster, after the opaque G-buffer):** instanced quads, **front to back**, depth-tested against the
   meshes' depth (splats behind a mesh vanish; a mesh behind splats is seen through their transmittance). Writes a
   **splat layer**: premultiplied albedo, premultiplied normal, coverage (1 − T), and — where T first drops below the
   iso threshold (0.7, NVIDIA's) — the **picked depth**. Without lighting needs (the Captured look) it draws back-to-
   front straight into the HDR target, cheaper.
4. **Depth consolidation:** a full-screen pass writes the picked depth into the G-buffer's depth and the splat layer's
   albedo/normal/roughness into the G-buffer targets **where coverage ≥ the threshold** — those pixels are now ordinary
   surfaces: the **lighting pass lights them unchanged** (clusters, RIS, gobos, projectors with content, LED lines, screens'
   light, HDRI, traced shadows + contact AO), **haze** marches to their depth, **AO** and **DLSS** (motion = camera motion
   on static splats; RR guides from the same albedo/normal) see them.
5. **Fringe:** pixels with 0 < coverage < threshold (edges, wisps) keep the mesh behind as the G-buffer surface; the
   lighting pass shades the splat layer there **as a second surface** (one extra light evaluation, only on fringe
   pixels) and composites `splat_lit + mesh_lit × T`. Measured in G4; the fallback is the splat's colour lit by the
   cluster's ambient only.

The Shaded look (forward, MSAA) draws Captured splats back-to-front after the opaque meshes, before glass.

### 4.5 Shadows, rays, glass, photo mode

- **Splats receive** shadows for free (step 4 above: they are G-buffer surfaces; `shadow_ray` and the atlas work).
- **Splats cast** (G5): **ray-traced proxies** — for a *shadow LOD* (a fixed cut of the tree, ~0.5–1M of the largest,
  most opaque splats; rebuilt only when the model moves), a **stretched octahedron** (8 triangles) per splat in a
  **non-opaque BLAS per chunk**; the any-hit evaluates the Gaussian at the hit (density along the ray) and the shadow ray
  **accumulates transmittance** exactly as T3's tinted glass shadows do (`shadow_ray` mask 5 loop). The haze's shadow
  rays see them too, so beams are cut by a captured truss. Without rays: the shadow LOD drawn as discs into the spot atlas
  (opacity > 0.5).
- **Rays that hit a splat** (G6): reflections, the bounce, refraction through glass (`seen_at`), screens' light and
  **photo mode** (`fs_path`) shade a proxy hit with the splat's albedo/normal — so a captured stage reflects in a
  mirror floor and shows through a glass pane. The proxy is coarse (shadow LOD), which is right for secondary rays.
- **Projection mapping** onto a captured venue works through projector lights (they light G-buffer surfaces). Calibration
  geometry stays meshes (a splat has no UV) — out of scope, said in the guide.

### 4.6 The editor's 3D view (G7)

three r184 WebGPU has no splat renderer and Spark is WebGL2. The editor needs splats **for placing them** (gizmo, crop,
align picks) and, on macOS/Linux, as the only view. Proposal: our own small **WebGPU (TSL compute) splat renderer** in
`Simulator3D/` — the same cut (the LOD cut code compiled to WASM from the engine's Rust, one implementation), a low
budget (1M), GPU sort, Captured look in Shaded, a simple Relit (albedo × our three.js lights, no splat shadows) in
Rendered. Picking: the picked-depth buffer read back at the click. If the owner prefers (§7 Q3), a cheaper first cut:
**centres as points** (coloured, budget 300K) for placement only, the real look in the engine window.

## 5. Steps

| Step | What | Proof (test + guard + docs, each step) | Size |
|---|---|---|---|
| **G0 spike** | engine reads a `.ply`, GPU radix sort + unlit quads in the forward pass; measure sort/draw at 1080p/4K with 1M / 3M / 6M splats on the 5090; licences of test captures; Brush's sort read | numbers in this plan; decides budget defaults | 3–4 d |
| **G1 import + placement** | `kind:'splat'`, assets category, readers (XGRIDS LCC/LCC2, ply, compressed ply, sog, KHR glb, rad; spz, splat), `--splat-build` cache (flat chunks, no LOD yet), level-to-floor, crop, scale, 3-point align; editor point preview | `test:splat-import` (every format → same splat count/bbox; a project round-trip through collect); guard: the path visitor knows `splats`; guide: "Bringing in a scanned venue" | 1.5 wk |
| **G2 draw "Captured"** | §4.4 steps 1–3 back-to-front into HDR, depth-composed with meshes, haze over it, SMAA / DLSS / motion; Shaded look; the `engineView` hand-off | `test:engine-splats` (a known capture: pixels vs a reference still; a mesh in front occludes; haze reaches the splat depth); guard: the splat pass sits after the opaque G-buffer | 1.5 wk |
| **G3 LOD + streaming** | the tree build, the page pool, the cut and loader threads, budget + memory settings, coarse-first | a 30M-splat capture opens in < 1 s to a first frame, holds 60 fps at 4K within the budget; pool never exceeds its size; guide: the two settings | 1.5 wk |
| **G4 relight** | front-to-back splat layer, normals, albedo estimate, depth consolidation, fringe, the three looks + house/exposure in the inspector | a capture at house 0 under one wash: lit pool where the head points, black elsewhere; house 1 = Captured (|Δ| small); a gobo is sharp on a captured wall; guide: "Lighting a scanned venue" | 2 wk |
| **G5 shadows** | proxy BLAS per chunk of the shadow LOD, any-hit transmittance, haze shadow rays; atlas fallback | a captured pillar shadows the floor (traced ≈ raster within the test's band); a mesh shadows the splats; beams cut | 1.5 wk |
| **G6 rays** | proxy hits shaded in reflections, bounce, glass, screens' light, photo mode | a mirror floor reflects the capture; photo mode converges with splats | 1 wk |
| **G7 editor** | the WebGPU splat renderer (or the points preview, §7 Q3), picking, gizmo | the editor and engine frame the same capture at the same place (pixel-centroid check) | 1.5–2 wk |
| **G8 measured** | 4K cost table (sort, pass, consolidation, fringe, shadows), defaults set from it, guide's limits section | numbers in this plan | 2–3 d |
| **G9 URL streaming** (decided) | the pager's reader over HTTP range requests: our cache served from a URL, plus Streamed SOG, Spark `.rad`, 3D Tiles splats read remotely; a disk cache of fetched chunks; offline = what is cached | a capture opens from a local test server with throttled bandwidth, coarse first, never stalls a frame | 1–1.5 wk |
| **G10 4D splats** (decided) | a **4D splat clip kind** on the timeline: per-frame (or keyframe + delta) splat sets streamed through the same pool on the timeline clock; format chosen in a G10-0 survey (PackUV / GS4 / a vendor export) since no standard exists | a 4D clip scrubs frame-exact and plays at its rate beside a video clip | 3–5 wk |

**Order:** G0 → G1 → G2 → G3 → G4 → G5 → G6 → G7 → G8 → G9 → G10 (G7 can run beside G4–G6). G1–G3 alone (~1 month) are already a
usable feature: a real venue, any size, as captured, with our beams and haze in it.

> ✅ **G0 done (2026-12-02) — splats in the engine, sorted on the GPU, measured.** `engine/artlux-engine/src/splat.rs`:
> readers for the 3DGS `.ply` (binary, the trainer's properties; a compressed or ASCII ply is refused, not misread) and
> `.splat`; the 3D covariance made on the CPU (48 B a splat on the GPU); **project** (compute: EWA 2D covariance, the
> eigen-axes at 3σ, the visible count straight into the draw's indirect arguments); **sort** — our own stable LSD radix
> sort, 4 bits a pass (count → two-level scan → scatter ranked by a workgroup scan, so equal keys keep their order),
> keys = inverted view depth (far first, culled last); **draw** — instanced quads, the Gaussian per fragment,
> premultiplied over, depth-tested against the meshes, no depth write. Into the 3D view through
> `ARTLUX_VIEW3D_SPLAT=<file>` (+ `_FLIP`, `_AT`, `_KEYS`): read and packed on its own thread, projected and sorted after
> the lighting, drawn in the deferred forward pass BEFORE the glass (`gpu.splat.sort` in the stats). Not in Shaded yet.
> **Proof:** `--splat-bench` checks every sort (keys in order, a stable permutation, the visible count) — OK at every size
> to 16M; `test:engine-splats` (the real app, packaged): a red splat wall, a blue box in front of it, green splats in
> front of the box — the wall drawn, the box hides it, the green shows over the box and over the wall; no variable,
> nothing drawn. verify:invariants pins the order (far first, culled last, stable scatter, after the lighting, before
> the glass). Five unit tests (ply / splat readers, covariance, the COLMAP flip, the synthetic venue).
>
> **Measured** (RTX 5090, `--splat-bench`, a synthetic venue — floor, walls, columns, 2 % floaters — orbited from inside,
> ~47 % of it in view; p50 ms):
>
> | splats | 1080p project / sort / draw / **total** | 4K project / sort / draw / **total** | 16-bit keys' sort |
> |---|---|---|---|
> | 1M | 0.05 / 0.32 / 0.34 / **0.71** | 0.06 / 0.32 / 0.92 / **1.30** | 0.16 |
> | 3M | 0.20 / 0.76 / 0.80 / **1.77** | 0.23 / 0.76 / 1.30 / **2.29** | 0.38 |
> | 6M | 0.46 / 1.36 / 1.52 / **3.36** | 0.49 / 1.36 / 1.93 / **3.79** | 0.67 |
> | 10M | 0.81 / 2.25 / 2.49 / **5.61** | 0.84 / 2.26 / 2.92 / **6.03** | 1.11 |
> | 16M | 1.33 / 3.54 / 3.96 / **8.94** | 1.36 / 3.54 / 4.45 / **9.41** | 1.75 |
> | a REAL capture (1.03M, "train", 59 % in view) | 0.06 / 0.32 / 1.52 / **1.90** | 0.08 / 0.32 / **5.21** / **5.61** (p95 7.8) | 0.16 |
>
> What it says:
> - **The sort is cheap and linear**: 0.22 ms per million splats (32-bit keys, 8 passes), whatever the screen size — the
>   §8 risk is gone (the literature's 1–1.5 ms for 3M: we do 0.76). 16-bit keys halve it, but even LOG-spaced (a 0.018 %
>   step) they flip a few near splats' order (0.17 % of a capture's pixels move by > 8 levels; linear 0–200 m: 1.5 %):
>   **32-bit stays the default**, 16 the option for a big budget.
> - **The draw is what costs, and it is FILL**: a real capture's big, overlapping, semi-transparent splats cost 3.4× at
>   4K what they cost at 1080p (5.2 ms for 1M) where the synthetic venue's thin surface splats cost 1.3 ms. So G2 must
>   cut fill, not sort: (1) a quad sized by the splat's OPACITY (the extent where α·e^(−½r²) reaches 1/255 —
>   √(2 ln(255 α)) σ, not a flat 3σ: a faint splat's quad shrinks), (2) DLSS's render size (Auto renders 4K from ~1440p:
>   the fill of 1440p), (3) G3's foveated LOD cut (distant splats merged, so fewer and bigger only where they are small
>   on screen).
> - **Budget:** at the 3M default proposed for G3 the whole splat cost is ~2.3 ms at 4K on the synthetic venue — the fill
>   of a real capture decides the rest; G2 measures it again with the opacity-sized quads and DLSS.
> - Reading + packing is CPU: ~0.4 s a million (G1's cache makes it a file map). The GPU binding limit (1 GiB here, 48 B a
>   splat) caps one buffer at ~22M — G3's pages remove it.
> - **Colour:** G0 blends in LINEAR light (the engine's HDR target); the trainers blend in sRGB, so soft edges come out a
>   little different from the capture's own viewer — G2 decides (blend in display space for the Captured look).
>
> Test assets: the synthetic venue (`synth:N`, made by the engine — no licence) and, for looking only, antimatter15's
> public `train.splat` demo (not committed; `E:/zaki/artlux-engine-test/G0-splats/`). **Next: G1** (import + placement).

> ✅ **G1-1 done (2026-12-02) — every format in, one cache out.** `engine/artlux-engine/src/splatio.rs`: readers for 3DGS
> `.ply`, SuperSplat's compressed `.ply`, `.splat`, `.spz` (v1–3 gzip, v4 zstd streams), PlayCanvas SOG v2 / v3 (a
> folder or a `.sog` zip, stored or deflated), `KHR_gaussian_splatting` `.glb` / `.gltf` (node transforms applied;
> the SPZ-compressed variant refused with a message), XGRIDS `.lcc` (its finest level) and `.lcc2` (the finest nodes'
> ranges of their SOG / SPZ chunks). Layouts from the reference decoders (playcanvas/splat-transform, nianticlabs/spz,
> the Khronos README) — LCC / LCC2 are documented nowhere public, so their layout is splat-transform's reader's.
> **Axes = SuperSplat's**: PLY space turned 180° about Z, LCC (Z up) by Euler (90°, 0, 180°), glTF as is — the SH
> turned with the splats (per-band matrices fitted at 2l+1 directions: exact, no Wigner algebra). The `.alsplat` cache:
> the GPU form as it uploads, the SH as u8, a ≤ 300k-point preview, the source's size + mtime; `--splat-build` writes
> it (1M splats: 0.27 s). New deps: flate2 (already in the lock), ruzstd (pure Rust). **Proof:** `cargo test splatio` —
> each format ENCODED from its documented layout and read back within its quantisation (SPZ v2's derived w is the
> format's own loss: a 0.995 dot); the axes and the SH turn; the cache round-trip. test:engine-splats re-run (its scene now
> authored in PLY space). verify:invariants pins the axes. Spark `.rad` moves to G9 (its 1 800-line codec only matters
> for streaming from Spark). Running PlayCanvas's own converter (`npx @playcanvas/splat-transform`) to cross-check was
> blocked by the session's permissions — a real LCC from the owner's scanner is still the best check.

> ✅ **G1-2 done (2026-12-02) — a scan is a project model.** `SceneModel.kind: 'splat'` (the capture as picked — so it
> relativises, resolves and collects like any model); the **+** in OBJECTS takes every format (a `.glb` counts as a scan only
> when it carries `KHR_gaussian_splatting`). main's `splatCache.ts` makes the cache with the engine (`--splat-build`) under
> userData/splat-cache — keyed by path, size and date, never written into the capture's folder, rebuilt per machine.
> **Collect** copies a multi-file capture's whole folder (`splatFiles.ts`: LCC, an unzipped SOG, LCC2 with chunks beside
> it). The engine draws every splat model through its own matrix (the covariance through A Σ Aᵀ; models far first by
> centre) — kept in `Scene.splats`, never `Scene.models`, so no mesh path sees one. The editor shows the cache's preview
> as octahedra sized from the scan's robust spacing: **the owner saw nothing in the editor's view** — `THREE.Points` is
> drawn 1 px wide by WebGPU — and test:engine-splats now checks the editor's frame (before the engine window pauses it).
> Every "not a plane = a mesh" test became `isMeshModel()` (useModelUrls, the model panel's content / screens / UV / fit
> rows, venueLink, calibration's projector, viewport, scene, registrar, import panel); a guard keeps the idiom out — it
> caught the panel's fit row on its first run. **Proof:** test:engine-splats — `model` (the project's scan = the variable's,
> wall / box / green all right; the editor's view shows it) and `moved` (raised 0.6 m in the project, raised in the
> window); its engine-window camera is now CHECKED (the horizon mid-frame — a lost camera command measured the editor's
> default view once and failed 6 checks); test:splat-collect. Guide ch. 9 "Bring in a scanned venue". Next: **G1-3**
> (level to floor, crop, scale by two points, 3-point align).

> ✅ **G1-3 done (2026-12-02) — placing a scan; G1 DONE.** The Scan card (`scanTools.tsx`), each tool one undo step:
> **Level to floor** (`splatPlace.findFloor`: RANSAC over the preview, each trial scored by inliers × how one-sided the scan
> is about it × how near "up" it faces — what tells the floor from a wall and from the ceiling — then a least-squares
> refit), **Crop to a box** (`SceneModel.splat.crop`, the scan's own coordinates; culled in the engine's projection before
> the sort, and in the preview; Fit = the 1st–99th percentile bounds + 5 %), **Scale by two points**, **Align to venue**
> (3+ pairs, scan → venue model: Horn's quaternion rotation + Umeyama's scale, the residual shown). Picks go through
> `services/pointPick.ts` (a scan's or a mesh's click is the answer while a tool asks). The tools need the editor's 3D
> view: in a panel moved to its own window the card says so (and the panel-window bundle guard kept 3D code out of it —
> it caught pointPick's first home under Simulator3D). **Proof:** test:splat-place (a room turned upright / tilted 25° /
> at random: floor within 0.16°, levelled within 7 mm; three pairs exact, mm click noise 1.1 mm rms; Euler = three's);
> test:engine-splats `crop` (the right half gone in the engine) and `level` (tilted 20°, the card's own button, the wall
> stands again). Guide ch. 9. Not done: a dragged crop gizmo (typed corners + Fit for now), a sphere crop.
> **Next: G2** (the Captured look done properly: Shaded too, opacity-sized quads to cut the fill, display-space blending).

> ✅ **G1-3b (2026-12-02) — "align visually like LichtFeld Studio": the three-click floor.** The owner chose, of four
> visual tools offered (3-point floor, a gizmo on the real splats in the engine window, a draggable crop box, picks on the
> real splats), the **3-point floor**: **Pick floor (3 points)** in the Scan card — three clicks on the scan's floor in the
> editor's 3D view, an accent dot on each (`PickMarks`), the plane through them levelled at y 0 (`splatPlace.floorFromPoints`:
> "up" = the side the scan is on, whatever the click order; **Flip**; a normal within 3° of a scan axis snaps to it —
> SuperSplat 2.32's rule). The other tools' picks show dots too. **Found by clicking it for real** (an Electron instance
> on a scratch profile, the floor clicked through CDP): (1) the scan's gizmo sits on its origin — often ON the floor
> being clicked — and a click moved the scan: the gizmo now hides while a tool asks; (2) a click that missed the scan
> deselected it, closing the card mid-pick: a miss now waits; (3) ONE click counted TWICE (r3f delivers a click per object
> the ray hits — the preview's little solids — and the pick that answered the first started the next ask, answered by the
> same click): one physical click now gives one pick (its DOM event). The 3° snap had hidden (3) on the first try. Then
> three clicks levelled a 20°-tilted scan to rotation 0/0/0, the floor at −10 mm (the preview solids' radius); Flip turned
> it over and back. test:splat-place gains the three-click floor (plane, up-side, click order, Flip, snap, collinear).

> ⚠ **Found on the owner's own atelier (2026-12-02) — Level to floor put a Z-UP scan on its side.** Nerfstudio orients its
> scenes +Z up; ArtLux reads a `.ply` as PLY space (Y down) and turns it 180° about Z only — so a Nerfstudio capture
> arrives on its side, and findFloor's up-prior (×0.25…1 by the normal's Y) let a WALL facing +Y (25 % of the scan) beat
> the real floor (43 %). Its trials (600) also lost the floor to a side wall one seed in three. Now the prior only breaks
> ties (×0.8…1) and 3 000 trials: the atelier's floor (normal +Z) is found on 12 of 12 seeds; levelled, the room is
> 2.4 × 2.7 × 5 m. test:splat-place gains a Z-up room. (The first demo frame that looked upright was most likely the
> editor's own camera, the test camera command having been lost.) Open question for G2/G3: detect a Z-up capture at
> import (Nerfstudio / gsplat metadata, or this floor test) and turn it upright then, not only on Level.

> ✅ **G1-3c (2026-12-02) — picking in the detached view; one-to-one overlays.** The owner: *"i can't pick point in the
> detached view"* — then *"a box helper for the crop box and in general a one to one parity between the detached 3D view and
> the regular one"*. A click in the engine's window now also finds WHERE it landed (`view3d::pick_point`): the nearest
> venue mesh / screen triangle, or a scan's nearest surface splat (`pick_splat`: the ray in the scan's own coordinates,
> within 2σ of a splat's centre, opacity ≥ 0.35, inside the crop — ~50 ms on 8.6M splats; the loaded caches are shared
> with the windows thread, not copied); `view3dPick` carries it, main relays it, and Simulator3D hands it to the waiting
> tool (`pointPick.takeWorld`, each object registering its world→own converter). A click on a scan in that window also
> SELECTS it now. Parity: the crop box (Box3Helper) and the pick marks — now three-axis crosses, lines — are tagged
> `engineLine`, so the window draws the same marks; the scan's handles hide in BOTH views while a tool waits. Found on the
> way: (1) the three-click floor came out UPSIDE DOWN once its test floor was as dense as a real one — the floor's own
> points, rounding either side of the plane, outvoted the room: only points beyond 1 % of the scan vote now; (2) the
> test harness captured windows by TITLE and copied the screen — with the owner's ArtLux Dev open it measured THAT
> window: capture and clicks now find this run's engine by its process (PrintWindow, posted clicks — no cursor moves),
> and `--packaged` may name electron.exe to test the tree's build while an installed ArtLux Dev runs. test:engine-splats
> `pickfloor` (three clicks POSTED to the engine window level a 20°-tilted scan); a unit test for pick_splat; the test
> scene's floor made the scan's largest plane (a realistic one — Level to floor once took its denser wall). Pending:
> "Not the floor? Try another" for Level to floor (the top few planes). **Done after:** the stage floor is left out
> (editor RenderedMode `noFloor` + engine `has_scan`, drawn and traced) while a scan is in the scene — the owner's truck
> was sunk to its windscreen in it; the harness's camera check moved from the stage floor's horizon to the blue box; an
> INACTIVE engine window holds posted clicks until activated (a real click activates it) — the harness raises it first.

> ✅ **G1-3d (2026-12-02) — crop handles and live feedback, in both views.** The owner: *"i need handles on the crop
> box, i need a realtime feedback for translate rotate scale etc in the 3d views"*. Measured first: a drag in the editor
> reached the engine's window at 4 Hz (EngineViewLink's 250 ms) — it jumped after the drag; a gizmo drag IN the engine's
> window moved meshes live (gizmo Drag matrix) but not scans (their own list ignored it). Now: (1) EngineViewLink ticks
> at 33 ms and builds every tick while a drag is live (`engineLive` begin/end from the model gizmos and the crop
> handles), 4 Hz otherwise; (2) the engine applies its live drag to scans; (3) **crop handles** — one per face, in the
> scan's own coordinates; dragged in the editor (a window-capture press, the orbit held, the click swallowed) or in the
> engine's window: the scene carries `handles` (id, world position, size), a press there hit-tests them before any
> orbit (`pick_handle`), grabs, and streams the pointer's ray back (`view3dHandle` start / move / end) to the same drag
> the editor's pointer drives (`services/dragHandles.ts`); the face follows the point of its axis nearest the ray; the
> box, preview and engine follow live; the release commits (one undo step, ModelTransform.splat). Bugs found doing it:
> the handles were rebuilt per crop change and tore their own drag down on the first move (now made once, moved in
> place); the test's PowerShell helper `LP` was the built-in alias `lp` (Out-Printer) — every posted press failed
> silently. test:engine-splats `cropdrag` (the +X handle dragged in the engine window from x 2 to 0 cuts the wall there).
> Not yet: a crop SPHERE; the editor's own handle drag isn't automated (the editor view is paused while the engine window
> is open, so the engine-window path is the one tested).

> ✅ **G2-1 (2026-12-03) — opacity-sized quads; splats blended in display space.** (1) Each quad spans kσ with
> k = √(2 ln(255 α)) (3σ at most), where the splat fades to 1/255, not a flat 3σ. Measured on the owner's own captures
> (`--splat-bench`, RTX 5090, p50 draw): truck (1.0M) 2.44 → 2.12 ms at 1080p, **8.59 → 7.61 ms at 4K**; atelier
> (8.6M, Nerfstudio) 2.45 → 2.23 / 7.66 → 6.72 ms. That is only ~12 %: real captures are mostly OPAQUE splats, so most
> quads keep their 3σ. The image barely moves: mean 0.035 levels, the worst pixel 11/255 (many cut tails summed),
> 0.24 % of pixels > 2 levels (`ARTLUX_SPLAT_FLAT3=1` gives the old quads for the comparison). Fill stays the cost; DLSS's
> render size and G3's LOD are the real cuts. (2) **Display-space blending, decided by looking:** the 3D view draws
> splats into a LAYER in sRGB values, premultiplied, blended as the trainer blended them; one full-screen pass
> linearises it per pixel and lays it over the lit frame (`splat.rs` LAYER_WGSL). Blended in linear light (G0) the
> truck came out washed out — grey tyres, pale paint, 13 levels off on average and 55 % of pixels > 8 levels. Only the
> scan's edge against a mesh still blends in linear light. `--splat-bench --display` draws that way.

> ✅ **G2-2 (2026-12-03) — the scan is solid to the rest of the frame.** The splat pass writes a second target: the view
> depth premultiplied like the colour, so the "over" blend sums z·αᵢ·Tᵢ, and ÷ coverage gives the depth the colour came
> from. **Depth consolidation** (`fs_consolidate`): where coverage ≥ 0.5, that depth goes into the G-buffer's depth
> (LessEqual), and GB1 gets a SCAN marker (no normal, w = 2). Everything after reads it: the **haze** marches to the scan,
> not past it to the sky; **LEDs, lines and glass** behind a scanned wall are hidden (before this, a tape behind the wall
> showed straight through it); the **motion vectors** moved after it, so DLSS moves a scan with the camera rather than
> with the sky behind it; **AO** skips marked pixels (a capture's light already holds its own occlusion; SSAO darkened
> every corner twice, and its neighbour normals on fuzzy splat depth would be noisy). `ARTLUX_VIEW3D_SPLAT_DEPTH=0`
> leaves the consolidation out. **Proof:** test:engine-splats `leds` — a white LED tape behind the wall reads red (the
> wall), one in front reads white; with `SPLAT_TEST_NO_DEPTH=1` the hidden-tape check FAILS (green 165, the tape through
> the wall), so it measures what it claims. verify:invariants pins layer → consolidation → motion → forward → layer over
> → glass, the display-space pipeline, the threshold + marker and AO's skip.

> ✅ **G2-3 (2026-12-03) — the scan in Shaded and in the four views.** The forward 4× frame drew no scan at all. With a
> scan it is now two MSAA passes: the opaque meshes (colour + depth stored); their depth resolved to the FARTHEST sample
> (`RESOLVE_WGSL`); each pane's splats projected, sorted and drawn into the layer in its own rect against it; then the
> layer laid over with the scan's coverage-weighted depth as the fragment's, tested PER SAMPLE (`fs_layer_z`: a mesh in
> front keeps its anti-aliased edge — the layer holds the scan there, the samples the mesh covers refuse it), the depth
> written where it covers half a pixel (`fs_consolidate_z`), and only then the glass and the rest — the deferred order.
> Three things the four views needed: (1) **a camera per pane made current in the encoder** (`set_camera_slot` into a
> staging buffer, `use_camera` copies it before the pane's projection — a queue write lands before all of the frame's
> commands, so every pane projected with the last one's); (2) **an orthographic EWA** (the Jacobian is the scale alone),
> and the layer's depth kept about the pane's target (`cmin.w`: the flat eye stands 1 km back, where half floats step
> 0.5 m); the layer's uniform carries each pane's rect + projection, a pixel takes its pane's (`ndc_at`); (3) **flat panes
> keep their order**: an orthographic pane's order depends on its direction, the model's matrix and its crop only, so
> PROJECT_WGSL keeps its off-screen splats in it (empty quads) and `prepare_slot` sorts it only when that changes — a pan
> or a zoom re-projects (0.6 ms) without re-sorting. **Measured** (RTX 5090, the owner's 8.6M atelier, the camera
> orbiting — a STILL Shaded view redraws seldom and the GPU drops to P5 / 810 MHz memory, which read as 33 ms and is
> not the cost): one view Shaded 6.6 ms = Rendered's 2.5 sort + 4.1 draw; four views 31 → **24.7 ms** with the kept
> orders — what is left is FILL: each flat pane frames the whole venue and draws ~all 8.6M splats (4.3–5.4 ms a pane);
> G3's LOD is the cut. Proof: test:engine-splats `shaded` (wall, box over it, green over both; the tape behind the wall
> hidden — FAILS with `SPLAT_TEST_NO_DEPTH=1` — the one in front shown) and `quad` (the Perspective quarter as one view;
> the Front pane 80 % the wall's red); test:engine-quad and test:engine-faces unchanged (both now accept `--packaged
> electron.exe`). Rendered's forward fallback (`ARTLUX_VIEW3D_DEFERRED=0`) gets the scan too; its AO rebuilds normals
> from depth and so does darken a scan's corners (rare path, accepted).
> **Next: G2-4** — SH (view-dependent colour: the cache holds it as u8) and measuring with DLSS at 4K; then G3.

> ✅ **G2-4 (2026-12-03) — the scan's colour changes with where it is seen from.** The cache always held the SH bands
> (u8) and the GPU drew the base colour alone. `read_packed_sh` hands the cache's `sh` section (or a read capture's, as
> `ShGpu::of`) to `SplatGpu::new`, which uploads it padded to whole words a splat (binding 6 of the projection);
> PROJECT_WGSL adds bands 1–3 toward the EYE IN THE MODEL'S COORDINATES (`model_eye`: model⁻¹ · view⁻¹ · origin — the SH
> were turned into the scan's axes at import, so a moved or turned scan is asked from its own frame) in the 3DGS basis
> (sh_basis's constants and signs, guarded together), clamped as the trainer clamps — only for splats on screen, so a
> flat pane's kept order is unaffected (its colours re-project each frame, its order does not re-sort). The env / bench
> flip now uses `transform` (it turns the SH; flip_x180 did not). `ARTLUX_VIEW3D_SPLAT_SH=0` = base colour only; the
> bench takes `--no-sh`. The camera uniform grew to 288 B (slots of 512). **Cost: nothing measurable** — the bench's 1M
> truck: project 0.056 → 0.082 ms; the 8.6M atelier at 4K: 12.43 ms with, 12.55 without (noise). **4K with DLSS**
> (maximised 1080p × render scale 2, Rendered, orbiting, the 8.6M atelier, RTX 5090, gpu.frame p50 / p99): **Auto
> (→ Quality) 12.4 / 12.9 ms** — sort 2.7 (per splat, not per pixel), the splats' draw inside forward 6.2, RR 3.1;
> DLAA 21.3 / 24.3 (forward 11.3, RR 5.7); Off (SMAA) 14.4 / 15.1. A 60 Hz 4K frame holds the full atelier at Auto with
> 4 ms to spare; G3's cut is what makes the larger scans and DLAA fit. **Proof:** test:engine-splats `shL` / `shR` — a
> PLY with SH degree 1 through the real import (main's cache): its wall red from the left (197/77/82), blue from the
> right (72/87/199); with SPLAT_TEST_NO_SH=1 both FAIL (purple, 142/65/143, from both sides). cargo test: `sh_eye_in_model_space`,
> `sh_gpu_layout` (17 splat tests). The full suite otherwise passed but for `cropdrag` / `pickfloor` (posted clicks into
> the engine window): `pickfloor` fails identically with the engine as pushed (1ba12a3) on this run, `cropdrag` is the same posted input — the owner's ArtLux Dev was
> open on the box, holding the ports and the foreground — environmental, to re-run on a quiet box.
> **Next: G3** — LOD + streaming (the tree build, the page pool, the cut).

> **G3 — the steps (2026-12-03, as built; the plan's §4.2 made concrete).** Four commits, each with its proof:
> - **G3-1 the tree in the cache.** `--splat-build` writes a LOD tree (`splatlod.rs`): the capture split 8-ways by
>   median cuts (each part cut only while it holds more than a PAGE, 65 536 splats) down to leaves of at most a page;
>   every inner node is its children MERGED into at most a page (and ≥ 4× fewer) — a voxel grid sized to fit, each voxel's
>   splats moment-matched into one Gaussian (weight = opacity × area, area from the covariance's second invariant; the
>   merged opacity = Σ αA ⁄ A, so coverage is kept). Nodes are stored root first (a coarse frame is one read), inner nodes
>   then leaves, each node a page or less; its record: start, count, children, bounds, its voxel size (the cut's error).
>   The cache version moves to `alsplat2` (old caches rebuild). The runtime still draws the leaves only — nothing on screen
>   changes yet. Proof: unit tests (every splat in exactly one leaf, children inside their parent's bounds, a merge keeps
>   the mass's centre and spread, counts ≤ a page), build time and size on the truck and the atelier.
> - ✅ **G3-1 done (2026-12-03).** `splatlod.rs` as above; `write_cache` stores the tree (`lod`: page, leafNode, leafSplat,
>   total, per node start / count / voxel size / bounds / children); `read_packed(_sh)` take the leaves (both sections from
>   `leafSplat`); main's CACHE_VERSION → `alsplat2`. **Measured** (`--splat-build`, RTX box, 32 threads): the owner's truck
>   1.0M → 25 nodes (9 inner), the tree 1.31× the capture, read 0.38 s + tree 0.92 s; the atelier 8.6M → 329 nodes (73
>   inner), 1.32×, read 3.3 s + tree 4.9 s, the cache 1.06 GB; the root 62k / 65k splats (voxels 36 / 20 cm).
>   `--splat-bench <cache> --level k` draws the cut at depth k from the same camera: the truck at level 1 (250k, 4× merged)
>   is only a little softer than the capture close up; the root close up is blobs, as it should be (the cut takes it only
>   where it is small) — no holes, the coverage kept. Proof: cargo test splatlod (5: every splat in one leaf, bounds, a
>   merge's centre / spread / coverage, each splat's SH kept through the reorder via the real cache, a level covers the
>   capture once); verify:invariants G3-1; test:engine-splats (everything but the posted-click pair) through the new cache.
> - **G3-2 the cut.** The whole tree on the GPU; per view, a CPU cut each frame: from the root, the node whose voxel
>   looks biggest on screen is replaced by its children until every node is under ~1 px or the BUDGET is reached;
>   off-screen nodes stay coarse. The projection reads a segment table (the cut's nodes) instead of 0..n; the sort runs
>   over min(budget, total). The four views: one cut per pane, a flat pane's kept order keyed by its cut too.
> - ✅ **G3-2 done (2026-12-03) — the cut.** `splatlod::cut` per camera (perspective: the voxel at the node's nearest point
>   to the eye; orthographic: a metre's pixels; off screen / outside the crop: not refined); `SplatData` / `read_tree` load
>   the whole tree, `SplatGpu` takes a budget (the sort's capacity = min(tree, budget)), stages each camera slot's cut as
>   segments (binding 7, copied in with the camera; runs of contiguous nodes merged), the projection finds its splat by a
>   binary search and reads the SH by the tree index; every sort slot is written (culled past the cut). The view's budget
>   is shared by its scans by tree size. Env: `ARTLUX_VIEW3D_SPLAT_BUDGET` (default **4M**), `_TAU` (1 px), `_LOD=0`;
>   stats `splat.cutK` (thousands); the bench `--lod --budget N --tau px`. **The node size moved 64k → 16k**: measured on
>   the atelier at 4K, 64k nodes left most of a budget OFF screen (2M budget: 25 % of the cut visible — refining a
>   half-seen node brings all eight children); 16k nodes: 43 % at 2M, 64 % at 4M (1 609 nodes, tree 1.33×, build 6.4 s).
>   **Look:** at 4M the atelier frame is indistinguishable from all 8.6M (bench PNGs); at 2M the mid-distance shelves
>   soften. **Cost, the real app** (4K = maximised 1080p × 2, Rendered, Auto, orbiting; the owner's ArtLux Dev was open on
>   the same GPU, so compare within the run): all 8.6M (`_LOD=0`) frame 14.3 ms, sort 2.70; **cut at 4M 12.2 ms, sort
>   1.33**; at 2M 10.2 ms. Inside a room the draw is FILL, which merging does not cut (the merged splats cover the same
>   pixels): the cut's win there is the sort and, with G3-3, memory — and a scan of any size costing what its budget
>   costs. (The run's DLAA rows measured like Auto — the env did not take there; rechecked in G3-4.) Proof:
>   test:engine-splats `lodfull` (near, default budget: the cut = every leaf, 36 590) / `lodcoarse` (a one-node budget:
>   the merged root, 9 130 splats, the wall still red, nothing above it); the whole suite (Shaded, the four views, SH,
>   depth) through the cut; cargo test splatlod (the cut covers once, keeps the budget, refines ahead before behind);
>   verify:invariants G3-2.
> - **G3-3 streaming.** A fixed GPU PAGE POOL (the "Splat memory" setting); a loader thread reads nodes from the cache on
>   demand (coarse first — the root at open), LRU eviction of pages no cut uses; a parent stays drawn until all its
>   children are in. Picking reads the leaves the ray crosses from the file, not a whole CPU copy.
> - ✅ **G3-3 done (2026-12-03) — streaming.** `SplatSrc` (splat.rs): a cache whose tree has page-sized nodes is a
>   `File` — `SplatFile::open` reads the header and node table only; anything else (a capture file, a 64k-node cache, the
>   env scene, the bench) is read whole (`Mem`, G3-2's path). `SplatGpu::new_src` gives a File a POOL of 16k-splat pages
>   (the memory setting's share by tree size — `ARTLUX_VIEW3D_SPLAT_MEMORY` MB, default 2048 — capped by one binding:
>   1 365 pages here), uploads the ROOT at once, and a `splat pages` thread reads nodes on demand; `stream()` each frame
>   uploads ≤ 32 pages and asks ≤ 48 reads, biggest-looking first, never more than there are pages for. The cut refines
>   only into fully loaded children (`cut_resident`), else keeps the node and asks. Eviction: LRU, not used by a cut
>   last frame or this one, not the root, no loaded child; a loaded page is kept 60 frames (GRACE). Picking a streamed
>   scan reads the leaves the ray crosses from the file (`pick_splat_file`). Stats: splat.pages / pool / reads / evicted.
>   `ARTLUX_VIEW3D_SPLAT_STREAM=0` reads a cache whole. **Measured** (the 8.6M atelier, 4K, Rendered, Auto, orbiting): the
>   default pool (1 365 pages, 1 141 used, no eviction) = the frame read whole (12.3 vs 12.9 ms); a STARVED 400 MB pool
>   (266 pages for a 1 609-node tree) first thrashed — 32 750 evictions in 36 s, the cut at 1.2M: a node's first children
>   were evicted for their siblings, so a set never completed — then with GRACE + room-limited asks: 542 evictions,
>   steady 8.1 ms, the cut 1.25M (a drawn node needs its ancestors in, and a small node still takes a page). The pool never
>   exceeded its pages (pages = pool in every report). Proof: test:engine-splats `lodfull` (streamed: pool + root first,
>   then every leaf) and the suite through the pool; cargo test `a_cut_over_what_is_loaded_asks_for_the_rest`;
>   verify:invariants G3-3.
> - **G3-4 settings, the 30M proof, measured.** Rendering ▸ Splat budget + Splat memory (project-saved with the other
>   Rendering settings); a 30M-splat synthetic venue opens to a first frame in < 1 s and holds 60 fps at 4K; the pool never
>   exceeds its size; the guide's two settings.
> - ✅ **G3-4 done (2026-12-03) — settings, the 30M proof, measured; G3 DONE.** Rendering ▸ **Scans**: *Splat budget*
>   (millions, default 4) and *Splat memory* (MB, default 2048) — `scene3D.render.splatBudget / splatMemory`, saved with
>   the show; the engine's `Render` reads them (the env variables still override, for tests); either changed re-makes the
>   scans' GPU state (the sort's capacity and the pool are sized then). The defaults guard holds RENDER_DEFAULTS ≡
>   splat.rs DEFAULT_BUDGET / DEFAULT_MEMORY_MB. `--splat-synth N out.splat` writes the synthetic venue as a capture.
>   **The 30M proof** (venue-30M.splat, 960 MB, imported like any capture: cache 9.6 s, 2 633 nodes, 1.29×): its GPU state
>   — the header read (1 ms), the pool (1 365 pages, 2 GB), the ROOT up — in **0.49 s**: a first frame of the whole venue
>   in < 1 s (the engine window's own first frame — DLSS's creation and its pipelines — takes ~4.5 s more, scan or no
>   scan); read whole it would not fit one binding (38.7M × 48 B > 1 GiB). At 4K (maximised 1080p × 2, Rendered,
>   orbiting): **Auto 7.1 ms** (DLSS RR 3.2 inside), DLAA 12.0, Off 6.6 — 60 fps with room; 705 of 1 365 pages, no
>   eviction, the pool never above its size. **Correction to G3-2/G3-3's numbers:** those engines were built with plain
>   `cargo build` — WITHOUT NGX — so every "Auto" there was SMAA at full 4K (hence "DLAA = Auto"); always build with
>   `scripts/build-engine.cjs`. Re-measured with DLSS on the 8.6M atelier: Auto 12.7 ms whole → **10.2 through the cut**;
>   DLAA 21.3 → **17.8**. Fixed on the way: `_LOD=0` with streaming drew the root alone (a stream needs the cut) — LOD off
>   now reads a cache whole. Proof: test:engine-splats `lodbig` (a 403k-splat scan at the default budget: the cut = every
>   leaf) / `lodsetting` (the PROJECT's Splat budget 0.25 M: the cut 214k, the wall still drawn); the whole suite;
>   verify:invariants (the defaults guard). Guide ch. 9: Rendering ▸ Scans, and "a big scan opens at once".
>   **Next: G4** (relight). Leftovers: re-run cropdrag / pickfloor on a quiet box; "Not the floor? Try another"; a crop
>   sphere; Z-up detection at import; the pool's page fill (a small node still takes a whole page — pack several).

> ✅ **G4-1 done (2026-12-03) — a scan lit by the rig.** The Scan card's **Light**: *Look* (Lit by the rig — the default —
> / As captured), *House* (0–100 %), *Exposure* (`SceneModel.splat.look / house / exposure`, sent with the crop). In
> Rendered a relit scan is drawn into two more targets — the ALBEDO (the base colour, no SH, ÷ the capture's albedo scale
> × exposure; `albedo_k` = the 90th percentile of the opaque splats' linear luminance read as albedo 0.8, in the cache
> meta) and the NORMAL (n/2 + 1/2, house in its alpha) — 8-bit, premultiplied; where it covers half a pixel the
> consolidation writes GB1 the normal (w = 2 + roughness 0.8: the scan marker; `select(g1.w, g1.w − 2, g1.w > 1.5)` in the
> lighting and the path tracer), and `fs_consolidate_relit` (a pass of its own, discarding captured pixels) GB0 the
> albedo, GB2 captured × house as EMISSION with house/2 as the occlusion term, GB3 zero. **The lighting pass moved after
> the splats** — it lights the scan as any surface: every head, gobo, projector, screen, the HDRI, and the traced
> shadows of meshes and housings (a wash's own housing shadowed the truck's door). The layer is not laid over those
> pixels again. Normals: the GPU form's last word (octahedral 16+16), from the NEIGHBOURHOOD at cache build where it is a
> surface (smallest variance < ½ the middle one; 4 σ, ≤ 64, per leaf) — a trained splat is often a disc facing the
> cameras that shot it (the owner's truck: 82 % of splats flatter than their neighbourhood, and with their own axes the
> scan's normals faced the camera); merged splats average their members'. Cache `alsplat3`. **Found on the way:** (1) the
> room fill lit the albedo ON TOP of a capture that already holds its room's light — at house 1 the test floor came out
> +75 %; now the fill lights a scan × (1 − house) (house 1 = 201/78/64 vs captured 200/77/64); house 0 keeps the fill, so
> a true blackout is Room fill 0 (said in the guide). (2) Four targets cost 3.5 ms at 4K on the atelier whether or not a
> scan was relit (fill-bound): no relit scan → the two G2 targets; relit ones 8-bit. **Cost** (4K, Auto, the 8.6M
> atelier): as captured 10.2 ms (= G3), relit **12.4 ms**. Proof: test:engine-splats `relit0` (house 0, Room fill 0: a
> wash's pool 245 on the scanned floor, the floor beside it 33, the wall 47/0/1), `relit1` (house 1: the wall as captured,
> the pool on top), `captured` (the rig does not touch it) — relit0 FAILS with SPLAT_TEST_NO_RELIT=1; the whole suite;
> cargo test (normals: a disc's axis, the covariance's, octahedral round trip, merged floor discs stay up, round blobs on
> a tilted plane take its normal); `ARTLUX_VIEW3D_SPLAT_NORMALS=1` shows the normals the lighting gets;
> `SPLAT_TEST_TRUCK=<capture>` renders a real one relit for looking. Guide ch. 9 "Your rig lights it".
> **Next: G4-2** — the fringe (soft edges and wisps lit too, not just ≥ half-covered pixels), per-model roughness, and a
> look at the owner's atelier under a rig.

> ✅ **G4-2 done (2026-12-03) — edges, depth, Shine; looked at on the atelier.** (1) **The FRINGE** (`FRINGE_WGSL`, after
> the lighting): a relit pixel under half covered takes the irradiance of its nearest lit scan pixel (rings out to 4 px:
> lit − emission, ÷ albedo) × its own albedo × its relit coverage, added when the layer is laid over (0.12 ms at 4K).
> Measured: the fringe pixels' coverage is mostly the splats' faint tails, so it is a modest change — the owner's truck
> 2.8 % of pixels > 8 levels brighter, none darker (the renders are deterministic: the same run twice differs by 0).
> (2) **The PICKED depth** — the atelier under two washes showed a bright white RIM round every near edge: a pixel
> straddling the near shelving and the room behind was consolidated at the coverage-weighted depth, a point in MID-AIR,
> lit nearer the heads. A depth-spread test (z² accumulated) flagged whole real surfaces (a capture blends splats over a
> range of depths everywhere: black patches) — dropped. Now a min-blended target holds the nearest splat ≥ 30 % opaque at
> the pixel (and its roughness), and a relit frame consolidates there; the rims are gone and the room behind takes the
> washes with a natural fall-off (it had read flat white — mid-air too). (3) **Shine** on the card (roughness = 0.9 −
> 0.7 · shine, default 15 % = 0.8). Polished, a scan takes the room's traced reflections — not of itself (scans join the
> ray-traced scene in G6). (4) **Two bugs found by the tests on the way:** five targets came to 34 bytes a sample (WebGPU
> counts an RGBA8 target 8) — validation failed, a black frame; and the normal target's ALPHA carried house (G4-1), which
> weighted that target's own blend — normals blended wrongly below house 1. Now every target's alpha is its coverage, the
> depth target is two half floats, house one value a frame (the relit scans' largest), and a relit frame drops the
> coverage-weighted depth target (its consolidation uses the picked one) — a fifth target cost 2 ms. **Cost** (4K, Auto,
> the 8.6M atelier): as captured 10.2 ms, relit **12.5 ms**. Proof: test:engine-splats `fringe` / `fringeoff` (the sparse
> floor's pool: 15 % of pixels brighter, 0.02 % darker), `shine0` / `shine1`, the relit and depth checks again; the
> atelier and truck frames (`SPLAT_TEST_TRUCK`, `SPLAT_TEST_POSE`, `SPLAT_TEST_CAM`). verify:invariants G4-2.
> **Next: G5** — shadows from the scan (a proxy BLAS of the shadow LOD; the atlas fallback). Leftovers: per-pixel house
> for two scans at different houses; a scan in Shaded relit; the polished scan reflecting itself (G6).

> ✅ **G5-1 done (2026-12-03) — a scan casts shadows (ray-traced).** `splat.rs shadow_proxy`: the capture's own splats
> (the leaves — read from the cache when streamed), the SOLID ones (opacity ≥ ½; past `ARTLUX_VIEW3D_SPLAT_SHADOW_N`,
> default 1M, the largest), each an octahedron along its covariance's axes to the half-opacity extent, the two larger axes
> × √2 (a diamond on an ellipse covers 64 % of it — the test's table top let a third of the wash through), the thin one
> not. Built on a thread when a scan loads (the truck 87k solid splats of 1M in 72 ms; the atelier 257k of 8.6M in
> 0.43 s); `rt.rs proxy` places it CASTS-only (shadow rays and the haze's — not reflections nor the bounce: G6), no
> pool copies, by the scan's matrix (its drag too) each frame. A relit scan pixel is lit SCAN_LIFT (5 cm) off its
> surface toward its viewer, its shadow rays start SCAN_PUSH (12 cm) toward the light, its traced AO is left out.
> **The path there:** the plan's "shadow LOD" (a fixed coarse cut) failed on the owner's truck — a coarse level's merged
> splats are mostly semi-transparent and the few solid ones thick: the lit door shadowed itself in patches; the leaves
> (thin, on their surfaces) do not. **Seen:** the atelier under two washes — identical with and without scan shadows
> except a cabinet door now in the shadow of what hangs over it, no self-shadowing; the truck lit from 3.5 m — a
> trained outdoor capture's AIR is full of solid floaters, which cast too (said in the guide: crop them). Proof:
> test:engine-splats `shadow` / `shadowoff` (the scanned floor under a scanned table 48 vs 236 beside, 236 with the
> scan's shadows off; the lit floor and the table top unchanged — no self-shadowing), also with hard shadows
> (`ARTLUX_VIEW3D_SOFT=0`). `ARTLUX_VIEW3D_SPLAT_SHADOWS=0` leaves them out. verify:invariants G5-1. Guide ch. 9.
> **Next: G5-2** — the raster fallback (no ray tracing: the stand-in into the spot atlas) and the beams cut by a
> scan (the haze's shadow rays — to measure); per-splat transparency in the stand-in (any-hit) if the solid cut shows.

> ✅ **G5-2 done (2026-12-03) — scan shadows without ray tracing; a scan cuts a beam.** The owner's decided raster
> fallback: the G5-1 stand-in is now built on EVERY device (buffers VERTEX / INDEX without the RT feature, BLAS_INPUT
> with it) and, without rays, drawn into each spot shadow tile redrawn — double-sided, by the scan's matrix (its drag
> too), its arrival part of the tiles' key (else it lands after the maps were drawn and never shows). A relit scan pixel
> looks the atlas up SCAN_PUSH toward the light, as its rays start. **Beams:** the haze reads the same shadow rays / atlas,
> so a scan cuts a beam either way — nothing new was needed, now measured. **Proof** (test:engine-splats):
> `shadowraster` / `shadowrasteroff` (ARTLUX_VIEW3D_RT=0) give the traced numbers exactly — the floor under the table 48
> vs 234 beside, the top unchanged; `beamcut*` — the haze under the table 170 vs 182 with the scan's shadows off, beside
> it 174 both, traced and atlas alike (a 0.3 m column inside a ~2 m beam seen through all of it: levels, not black).
> **Cost** (the atelier, RT off, 257k-octahedra stand-in ≈ 2M triangles): a map redraw 0.17 ms vs 0.10 without; tiles
> redraw only when a light or a caster moves (D3a), so a still rig pays nothing per frame. verify:invariants G5-2.
> Guide ch. 9. **Not done:** per-splat transparency in the stand-in (any-hit) — the solid cut has not shown a need yet.
> **G5 DONE. Next: G6** — rays that hit a scan (reflections, the bounce, glass, photo mode).

> ✅ **G6 done (2026-12-03) — rays see a scan.** The G5 stand-in is SEEN too (`rt.rs proxy`: CASTS | SEEN, its vertices
> copied into the pools as a mesh's), a LIT record marked `SCAN_REC` carrying the scan's look in its alb (house, albedo
> scale, relit / captured, packed roughness). Each octahedron's six vertices carry the splat's NORMAL (the relit view's,
> so the bounce's interpolation gives it exactly) and its base colour in uv.x (`splat.rs scan_rgb`: 0x3F in the top
> byte keeps the float normal — no NaN or denormal pattern through the pools). `hit_mat` shades it as the relit view
> does: relit — the albedo (× scale, ≤ 1) lit + the capture × house as its glow; captured — the capture alone. So
> reflections, the bounce, glass (`seen_at`) and photo mode (`pt_path`) all see it, with no change in any of them.
> `mat_row()`: SCAN_REC and GROUND_REC are not material rows (the glass checks would have indexed `rt_mat` with
> SCAN_REC). `ARTLUX_VIEW3D_SPLAT_RAYS=0`: G5's casters only. **Proof** (test:engine-splats): `mirror` — a mirror
> on the scanned floor 210/94/82 against the wall 201/78/64, 71 grey with rays off; the real-time scan itself
> unchanged (105 both); `mirrorrelit` the same relit; `mirrorphoto` — photo mode converges (1024 samples) and reflects
> it; `relit0` / `relit0nb` — the lit pool on the scanned floor now BOUNCES onto the scanned wall (85/2/5 against
> 39/0/0 with the bounce off; the blackout check now reads direct light). **Cost** (the atelier, 4K Auto, orbiting):
> 12.91 ms against 12.58 with rays off (+0.33); the pools +47 / +23 MiB. **Seen / open:** a polished scan reflects
> itself only faintly (floor under the wall +14 red, +11 farther — mostly bounce); only the SOLID splats are seen (the
> truck: 9 % of them — its reflection will have holes); in photo mode a captured scan reads brighter than in real
> time (the test's wall 210 vs 201, floor 134 vs 105) with rays on or off — the photo frame's presentation, NOT the
> paths under it (skipping paths on a captured pixel changed nothing); to find. **Next: G7** — the editor's splat view.
>
> ✅ **Fixed 2026-12-04 — photo mode no longer lights a relit scan twice.** The scan was the test's default look, RELIT
> at house 1, not captured (the zero-a-captured-pixel experiment skipped it: it carries a normal). In real time a
> pixel's occlusion (`g_occ` = 1 − 2·GB2.a: an occlusion map, and for a relit scan 1 − house) scales its INDIRECT light
> only (the room fill, the bounce) — the capture already holds its room's light. The path tracer never applied it:
> `fs_path` did not set `g_occ`, `pt_path`'s continuation (the room reaches a vertex only that way — `bounce_light` is
> direct light) ignored it, and a ray that hit a scan got occlusion 1. Now `fs_path` sets it, `pt_path` carries `occ`
> per vertex (diffuse × occ, specular × env_light's specular occlusion, each hit's `hm.occ`), and a relit scan hit's
> occ is 1 − house. **Proof** (test:engine-splats): `mirrorphoto` wall 201/78/64, floor 105/105/105 = `mirror`'s
> (were 210/94/80, 145/135/139); the mirror shows the wall 199/76/62, no longer brighter than it (was 210/94/82). DLSS
> and Ray Reconstruction were ruled out first (real time reads 201/78/64 without either). Side effect, intended: a
> mesh's occlusion map now darkens its indirect light in photo mode as it does in real time. Guard: verify:invariants
> "photo mode scales what reaches a vertex INDIRECTLY by its occlusion".
>
> ✅ **G7-1 done (2026-12-03) — the editor draws the real splats.** `Simulator3D/splatDraw.ts`: three r184 WebGPU, a node
> material, no compute — one quad instanced once a splat (`mesh.count`), the vertex stage reading the splat (four vec4:
> centre + opacity, the covariance's six, the colour made linear) through a SORTED order, projecting the covariance (EWA,
> + 0.3 px²; the Jacobian perspective or orthographic from P[3][3], so the four views' flat panes draw it), the quad's
> corners along the ellipse's axes; the fragment the Gaussian, blended back to front, depth-tested, no depth written. The
> sort is a WORKER's (a Blob URL: the same in dev and packaged) — a 16-bit counting sort of the centres' view depth,
> re-run only when the depth row of the model-view moves. What it draws is a FIXED CUT, not the engine's per-view one:
> main's `splatCache.editorCut` walks the cache's LOD tree from the root, biggest voxel first, while the children fit
> `EDITOR_SPLAT_BUDGET` (1M — 64 MB on the GPU, under WebGPU's 128 MB default binding); a scan under it comes back as its
> leaves. Picking stays on the POINT PREVIEW — kept in the group, its material hidden (the renderer skips it, the
> raycaster does not), so the three-click floor and the align picks land as before; the splat mesh has no raycast.
> The crop is a uniform (live while a face is dragged). The WebGL path keeps the preview. **Departures from §4.6:** the
> cut is fixed and computed in main (not the engine's cut in WASM) and the sort is a CPU worker (not a GPU sort) —
> 1M splats orbit at 60 fps on the 5090 (atelier, Shaded, worst frame 18 ms), so neither earned its complexity yet; the
> picked-depth readback was not needed (the preview's solids already answer picks). **Proof:** test:engine-splats
> `framed` — the engine's window given the EDITOR's camera; the red wall's centroid in view heights equal to 3 decimals
> (−0.021, −0.343 both) and its area 0.165 vs 0.166; with the renderer off (the preview only) the area read 0.153 (the
> band is 5 %) and the "draws the splats" check failed. Real captures: the truck (1M of its splats) and the atelier
> (990k of 30M) show as captured in both looks and all four views, 60 fps still and orbiting. Guard G7; guide ch. 9
> "Where you see it". **Not yet:** the Relit look in the editor (§4.6's albedo × three's lights — the editor shows
> every scan as captured), the SH (view-dependent colour: base colour only), a cut that follows the view (a big venue
> is evenly coarser at 1M). **Next: G7-2** — Relit in the editor's Rendered look, the SH; then G8.
> **G7-1 fix (2026-12-03, the owner: "the splat is not very well rendered"):** the first build NEVER SORTED — its
> re-sort trigger compared against NaN (`NaN > ε` is false), so the splats drew in file order: on the truck the floor
> painted over it, as if seen from below (the test wall's file order happens to be right, so the pixels passed). And the
> worker's 16-bit keys over the depth RANGE were 12 cm wide on a real capture (floaters from −833 m to +7 340 m) — now a
> 32-bit radix sort of the distance's float bits (two 16-bit passes). test:engine-splats `framed` now checks the sort
> itself (a read-only diagnostic: the first / mid / last splat's view depth); guard G7 holds both.
>
> ✅ **G7-2a done (2026-12-03) — the editor's view-dependent colour (SH).** `editorCut` sends each splat's SH bytes with the
> cut (the same indices in the cache's sh section); `splatDraw.ts` packs them to whole words as the engine does and
> evaluates `splat.rs sh_colour` line for line, unrolled for the scan's degree: toward the eye in the scan's own
> coordinates (updated every frame — the sort's busy frames too), added to the DISPLAY colour, clamped, then linear.
> **Proof:** test:engine-splats `framedSH` — the SH wall from the editor's camera: red − blue on its left / right half
> −35 / 32 in the editor and −35 / 32 in the engine (with the editor's SH forced off: −3 / −2, the check fails). The truck
> (SH 3, 1M): 60 fps still and orbiting, worst frame 25 ms. Next: **G7-2b** — Relit in the editor's Rendered look.
>
> ✅ **G7-2b done (2026-12-03) — a relit scan lit by the rig in the editor's Rendered look; G7 DONE.** Not a light loop
> of our own: the same vertex stage ends, for a relit scan, in the corners turned back into the scan's OWN coordinates
> (`positionNode` = M⁻¹ · V⁻¹ · the view-space corner), so three's `MeshStandardNodeMaterial` places them and lights
> each pixel where it lies — the heads' spotlights and their shadows, the environment — with the engine's terms: albedo
> lin(base) × exposure ÷ albedo_k (≤ 1, the base colour: no SH), the capture (with SH) × house as emission, the fill
> through `aoNode` at (1 − house) × the project's Room fill ÷ its default (the editor's Rendered look adds a faint
> ambient of its own; following Room fill is what makes 0 a true blackout, as in the engine), roughness 0.9 − 0.7 ·
> shine. Shaded and the four views stay as captured. **Proof:** test:engine-splats `framedRelit` (house 0, Room fill 0,
> one wash): the editor's pool 251, the floor away and the wall 0 (the engine: 251, 38, 82 — its BOUNCE, which the
> editor does not have); first run 102 away: the editor's own ambient, fixed by the Room fill term. `framedRelit1`
> (house 1): the editor's wall 200/77/64, the engine's 201/78/64. Guard G7. **Not in the editor (the engine window's):**
> the bounce, a scan's own shadows, reflections, the fringe's second surface. Next: **G8** — measured (4K cost table,
> defaults, the guide's limits).
>
> ✅ **G8 done (2026-12-03) — measured.** `npm run bench:splats` (scripts/bench-splats.cjs): the engine window at 4K
> (1080p maximised × render scale 2, Upscaling Auto = DLSS Quality), orbiting the atelier (30M splats, SH 3), p50 / p99
> ms of each GPU stage — `gpu.splat.draw` and `gpu.splat.consolidate` are new marks (they were inside `gpu.light`):
>
> | Run | cut | frame | sort | splat pass | consolidate | lighting | fringe | DLSS |
> |---|---|---|---|---|---|---|---|---|
> | default (relit, budget 4M, shadows + rays) | 3 997k | 12.88 / 13.75 | 1.29 | 7.42 | 0.05 | 0.51 | 0.12 | 3.04 |
> | as captured (SPLAT_RELIT=0) | 3 997k | 9.38 / 9.78 | 1.29 | 4.52 | 0.03 | 0.07 | 0.01 | 3.04 |
> | no scan shadows | 3 997k | 12.59 / 13.26 | 1.30 | 7.46 | 0.05 | 0.17 | 0.12 | 3.06 |
> | rays do not see it | 3 997k | 12.60 / 13.27 | 1.29 | 7.45 | 0.05 | 0.18 | 0.12 | 3.07 |
> | budget 1M | 989k | 8.52 / 8.92 | 0.38 | 3.99 | 0.04 | 0.50 | 0.12 | 3.05 |
> | budget 2M | 1 999k | 10.26 / 10.71 | 0.69 | 5.41 | 0.04 | 0.51 | 0.12 | 3.06 |
> | budget 8M | 7 196k | 17.14 / 21.41 | 2.47 | 9.49 | 0.29 | 0.51 | 0.12 | 3.08 |
>
> **Read:** the SPLAT PASS is the scan's cost — 7.4 ms relit (four blended targets) against 4.5 captured (one): the
> relit layer is +2.9 ms of fill, everything after it (consolidation, fringe, the lights on the scan's pixels) under
> 0.7 ms. The sort is linear in the cut (0.32 ms a million). Shadows and rays each cost ~0.33 ms in the lighting (their
> rays on the scan's pixels). **Defaults, set from it (unchanged):** Splat budget **4M** — 12.9 ms leaves ~3.8 ms of a
> 60 fps frame for a rig (R4's 4K rig frame was 9.5 ms with no scan: a full rig AND a full-frame 30M scan will not hold
> 60 at 4K — lower the budget, the guide says so); 8M leaves none (p99 21 ms). Splat memory **2048 MB** — the 4M cut
> held 1 167 of its 1 365 pages, no evictions while orbiting. The editor's **1M** — 60 fps still and orbiting (G7).
> **Limits, in the guide** ("What a scan costs", and macOS/Linux: the editor draws the scan). **Still open (not G8):**
> rays see only solid splats; the editor has no bounce / scan shadows /
> reflections. Next: **G9** — URL streaming.
>
> ✅ **G9-1 done (2026-12-03) — our own cache opened from a URL.** A splat model's path may be `https://…/x.alsplat` (the
> Scan card's **Save for streaming…** copies the prepared cache; OBJECTS' link button, *Add a scan from a URL*, adds it).
> **Engine** (`splatnet.rs`, `ureq` 2 + rustls): `SplatFile` reads through a `NodeReader` — its file, or HTTP range
> requests (two a node: its splats, its SH); a server answering 200 is refused (every node would download the venue).
> Every pager read goes through it (the loader thread, the shadow stand-in, the engine window's picking). The ROOT is
> now read at OPEN, on the load thread (`take_root`) — the render thread used to read it, a network round trip in a
> frame. **One disk cache** (`userData/splat-net/<fnv1a64(url|size)>/head.bin, preview.bin, <node>.bin`, the engine
> told it by `ARTLUX_SPLAT_NET_CACHE`): main's `splatNet.ts` (the header for the card, the preview, the editor's 1M cut —
> node by node, six at a time) writes the same files, so a node downloads once; offline, the head is found by the URL's
> last size and the scan opens with what was fetched. The project's path mapper leaves a URL alone (it was joined onto
> the project folder; Collect skips it). **Proof:** test:engine-splats — a range-serving, throttleable server of the
> run's own: `url` (drawn as from its file — wall, box over it, green over both; the editor too), `urlbig` (the 400k
> scan through 4 MB/s, the shared cache emptied after the editor's cut so the engine's reads cross the link: header +
> root in 239 ms of a 7.0 s download; asked → first frame 2 341 ms against 2 358 from the local file; frame p99 5.1 ms
> while streaming — the first stats line's ~0.5 s frame is the window's own start, a local file has it too), `urloff`
> (server down: drawn from the cache). Guard G9-1; guide ch. 9 "Open a scan from a web address". **Limits:** the
> shadow stand-in reads every leaf, so a hosted scan downloads whole in the background (shadows / reflections come when
> it has); the stand-in and the pager may fetch a node twice at first (32.2 MB served for 28.2); Save for streaming's
> dialog was not driven by the test. **Next: G9-2** — Streamed SOG, Spark `.rad`, 3D Tiles splats read remotely.
>
> ✅ **G9-2 done (2026-12-03) — PlayCanvas Streamed SOG, on disk and from a URL, coarse first.** The three formats were
> read first (web specs, 2026-12-03): **Streamed SOG** is fully specified (lod-meta.json v1: `filenames`, a binary `tree`
> whose leaves name per level a run `{file, offset, count}` in a chunk; a chunk is ONE level, an unbundled SOG; the levels
> are separate splats; an optional `environment` SOG drawn always); **Spark `.rad`**'s layout is known only from its
> writer (`rust/spark-lib/src/rad.rs`, MIT: 'RAD0' + JSON + 64K-splat chunks 'RADC' of raw-DEFLATE'd property blobs —
> the decoders, `oct88r8` and `r8_delta` were not readable) and **3D Tiles splats** leave REFINE (ADD vs REPLACE) and
> the SPZ compression extension (a draft) unsettled — both deferred to G9-3 after reading their sources. **Streamed
> SOG:** a WebP chunk cannot be read by a byte range, so the unit is a chunk folder. Engine: `lod-meta.json` is a format
> (`lodsog`); `--splat-build … --level N|coarse` reads ONE level (the union of its leaves' chunk files + the
> environment, `lodsog_files`) into an ordinary cache with ArtLux's own tree. Main (`splatNet.ts lodSogMeta /
> lodSogFetch`, the same level rule): a hosted one is mirrored under splat-net/<key(url)>/files — its COARSEST level's
> folders fetched and built first (the scan's first look), the finest in the background, built into the real cache, then
> `SPLAT_READY` → every window re-prepares (SplatObject's `rev`) and the engine is handed the new cache. A folder on disk
> imports like any capture (Collect copies it whole). `--splat-write-lodsog` (dev / tests) writes a two-level Streamed SOG
> from any scan with the tests' SOG encoder, now outside the test module (handles SH 0). **Proof:** engine test
> `streamed_sog_reads_one_level_and_its_environment`; test:engine-splats `lodsog` (the folder drawn as the scan),
> `lodsogurl` (1 KB/s a connection: builds [4574, 36591], the engine DREW 4574 then 36591, the full scan in place),
> `lodsogoff` (server down: from the mirror). Guard G9-2; guide ch. 9. **Limits:** a Streamed SOG's finest level is
> downloaded WHOLE before it shows (no per-chunk refinement — ArtLux's own cache, Save for streaming, streams node by
> node); its intermediate levels are not used. **Next: G9-3** — Spark `.rad` and 3D Tiles splats (read their decoders /
> Cesium's refine first), or G10 (4D) — the owner's call.
>
> ✅ **G9-3 done (2026-12-04) — Spark `.rad` and 3D Tiles splat tilesets, on disk and from a URL, coarse first.** Read
> from their SOURCES first (2026-12-04): Spark's `rust/spark-lib/src/rad.rs` holds the DECODER too (`RadDecoder`, every
> `decode_*`; `splat_encode.rs` `decode_quat_oct888` / `decode_scale8`; `splatVertex.glsl` `lodInflate`), and Cesium's
> `GaussianSplatPrimitive.js` / `GaussianSplat3DTileContent.js` / `GltfSpzLoader.js`. Findings: a `.rad` is 'RAD0' + JSON
> + 64K chunks 'RADC' of PLANAR raw-deflate properties (oct88r8 interleaved), values as ArtLux's (display rgb, linear
> scales, xyzw) in its source's frame (PLY space); its tree is ROOT FIRST (`chunk_tree`), so chunk 0 is a coarse cut;
> inner nodes carry an LOD opacity 1..2 drawn INFLATED (d = min(4a − 3, 5), scales × exp((d² − 1)/e)^⅓, alpha 1).
> 3D Tiles: REFINE is the core spec's — Cesium's splat path draws whatever its ordinary traversal selected, merged;
> a tile is placed computedTransform × Y-up→Z-up × node, then into an ENU frame at the tileset's centre; the SPZ
> extension Cesium reads is `KHR_gaussian_splatting_compression_spz_2` (a bufferView holding a whole `.spz`, decoded
> raw = the glTF's axes). **Engine:** `splatrad.rs` (reader: level 0 the leaves, `coarse` chunk 0's frontier; chunked
> `.radc` too; an SH palette) and `splattiles.rs` (the walk: finest = leaves + ADD parents, coarse = first content down
> each branch; external tilesets; CESIUM_RTC; ENU at the root transform's origin when on the globe — the capture's
> origin stays ArtLux's — else at the bounding centre; implicit tiling and b3dm/pnts refused with a message); glTF SPZ
> payloads in `read_gltf`; `--splat-write-rad` / `--splat-write-tiles` (dev / tests). **Main:** splatNet.ts `hosted()`
> — one shape (`local(level)`, `fetch(level)`, `layered`) for Streamed SOG, `.rad` (header + chunk 0 by ONE range
> request for the first look, the whole file streamed to disk for the finest) and tilesets (the same walk as the
> engine; tiles must sit under the tileset's folder); splatCache `prepareHosted` replaces prepareLodSog. Collect copies
> a tileset / chunked `.rad` folder whole. **Proof:** engine tests (99/99) — `.rad` in Spark's default AND its other
> encodings, the tree's finest = the leaves, coarse = chunk 0's cut, a truncated file reads coarse; a tileset with SPZ
> tiles, an external tileset, placed on the globe reads back where it was; ADD keeps the parent; Cesium's ENU frame.
> test:engine-splats `rad` / `tiles` (on disk, drawn as the scan), `radurl` (builds [4052, 36591], the engine DREW
> 4052 then 36591) / `tilesurl` ([4574, 36591], drew 4574 then 36591), `radoff` / `tilesoff` (server down: from the
> mirror); url / urloff / lodsog* re-run green. Guard G9-3; guide ch. 9; help `scene3d.add-scan-url`. **Limits:** the
> finest of a hosted `.rad` / tileset is downloaded whole before it shows (no per-chunk / per-tile refinement — ArtLux's
> own cache, Save for streaming, streams node by node); a `.rad`'s and a tileset's own coarser levels are not used
> beyond the first look (ArtLux builds its own tree); implicit tiling, `.b3dm`/`.pnts`, tiles outside the tileset's
> folder, Cesium ion's tokens not read. Spark's `.rad` written from a real capture was not available offline: the
> reader is held to Spark's own decoder, not to a file Spark wrote. **Next: G10** (4D splats) — the owner's call.

### G10-0 — the 4D survey and the design (2026-12-04)

> **POSTPONED by the owner, 2026-12-04** — asked to choose the inputs (frame folder + `.splat4d`), what a model shows
> outside its clips and what the editor shows, the owner postponed the whole feature. The survey and design below
> stand as the starting point; those three questions are still open. **The G plan ends at G9.**

**What exists (researched 2026-12-04).** Still **no standard**: MPEG's Gaussian splat coding is an *exploration*
(Part 45; a V-PCC splat profile at CDAM, a G-PCC one at WD) and dynamic splats are only a topic for a later version.
The vendors each ship a closed container: **Gracia** (`.mint`; its web SDK is "Proprietary — all rights reserved",
a minified Emscripten/WASM bundle, no format text — **not readable**, and not ours to reverse), 4DV.ai, Volinga,
4Dviews (splat export in its Unity plugin). Research codecs (PackUV, 4DGC, 4DGCPro, SAGA anchors) have no shipped
tool. The one **open** container is **`.splat4d`** (splats4D, MIT, Rust CLI + spec): `SP4D` + JSON header with a GOP
table, a static section (per-attribute "this splat never moves" bitmaps + base values), then closed GOPs (default
30 frames) of a zigzag keyframe + integer temporal deltas, zstd, byte-plane-shuffled; seek = one GOP. Its limits:
**no SH**, and **a constant splat count with index correspondence** (a per-frame reconstruction whose splats are
born and die does not fit). Upstream 61 stars.

**What every pipeline does write** is a **numbered sequence of per-frame splat files** (`frame_0000.ply` …, also
`.spz` / `.splat` / `.sog`): 4DGS research code, the Dynamic 3D Gaussians dataset, the splats4D encoder's own
input, ChronoSplat-style players. So the **input** is a frame folder in any format G1 already reads (+ `.splat4d`),
and — exactly as G3 did for static scans — ArtLux **plays from its own cache**, never from the vendor's file.

**What the code gives (measured 2026-12-04).** The engine is told the clock every tick (`nativeLink` → `tick` →
`Transport`), and MP4 is frame-exact because **the app sends the frame time it draws** (`mp4[sid]`) and an
`Mp4Worker` keeps a read-ahead ring (`LEAD_US` 120 ms, 2–6 pictures; a scrub waits for its frame; `preroll.rs`
opens files before the cut). The splat side has **no pool shared across models** — each model owns its
`SplatGpu`; a changed `path` rebuilds buffers *and pipelines* (`view3d.rs` ~4983) — but the **sort runs every frame
anyway**, so a frame swap costs only its **upload**: 48 B/splat (+ SH), i.e. 100k–300k splats = 4.8–14.4 MB a
frame, 144–432 MB/s at 30 fps — fine for PCIe, **not** for a disk read raw. No clip kind or automation lane drives a
scene model today (`ClipKindContribution` is flags + `preWarm`); the editor's splats (G7) are a one-shot LOD cut over
IPC.

**The design.**
- **The cache `.al4d`** (built once at import, `--splat-build-4d <folder|.splat4d> <out>`): `ALSPLAT4` + JSON (fps,
  frame count, max splats, SH degree, bbox of all frames, a frame table of offsets) and **per-frame independent
  records** — quantized SPZ-style (24-bit position in the clip's bbox, log scale u8, smallest-three quaternion,
  RGBA8, SH u8) then zstd (ruzstd, already in for SPZ v4 — no new dependency). **Every frame is a keyframe**: frame-exact scrubbing costs one read, and splats may be
  born and die freely (per-frame reconstructions don't keep identities). ~12–16 B/splat before zstd ⇒ 100k splats
  ≈ 1.5 MB/frame ≈ 45 MB/s at 30 fps — an SSD's easy rate. Temporal deltas (`.splat4d`-style GOPs when the source
  keeps identities) are an **optional later step**, not the baseline.
- **Playback in the engine:** a `Splat4dWorker` beside `Mp4Worker` — the same contract: the app sends the **clip-local
  frame time it wants** (`s4d[modelId]` on the tick, like `mp4[sid]`); the worker keeps a ring (~4 frames ahead,
  wrapping on loops), decodes into the 48 B gpu form off the render thread; the render thread **writes the frame
  into a fixed buffer sized for the clip's max count** (no rebuild — `count` changes, pipelines stay) and the
  per-frame sort does the rest. A scrub waits for its frame; preroll opens the clip before its cut. No LOD tree per
  frame (a performer is 50k–500k splats — under the budget); the per-view budget still applies.
- **In the project:** the 4D capture is a **`SceneModel` of kind `splat`** whose source is a `.al4d` (placed,
  cropped, relit like any scan: G2/G4/G5 for free) and **played by a timeline clip** of a new core kind **`'volume'`**
  on a video-style track that **names the model** (`VideoClip.volume = {modelId, in, rate, loop}`) — trim, move,
  loop and speed are the timeline's existing verbs. Outside every clip the model shows its **first frame** (or is
  hidden — owner's call). Core types stay core (the clip kind and the model field in `types.ts` / `protocol.ts`).
- **The editor's 3D view:** shows the frame at the playhead, fetched from the cache over IPC (one frame, not a ring)
  — live while paused/scrubbing, **throttled while playing** (the engine window is the true playback).

**Steps.**
| Step | What | Done when |
|---|---|---|
| **G10-1** | `.al4d` writer + reader; frame-folder input in every G1 format; `--splat-write-seq` test data (a moving synthetic scan) | engine tests: a folder → cache → frame N bit-for-bit (within quantization) of frame N; births/deaths across frames |
| **G10-2** | `Splat4dWorker` + the fixed frame buffer + `s4d` on the tick + preroll | a test drives the clock: the engine draws frame N at time N/fps, scrubbed and looped, no rebuild per frame |
| **G10-3** | the `'volume'` clip kind, import (OBJECTS + a frame folder), the clip on the timeline, save/load, Collect | a project plays a 4D capture on the timeline beside a video clip, frame-exact |
| **G10-4** | the editor shows the frame at the playhead | the editor's 3D view follows scrubbing |
| **G10-5** | `.splat4d` as an input (MIT spec; no SH) | a `.splat4d` imports and plays as its frame folder does |
| **G10-6** | measured: disk rate, upload, frame time at 100k / 300k splats, 30 / 60 fps; guide + help | numbers in the plan; ch. 9 + help |

## 6. Later, separate decisions

- **Network streaming:** the cache's chunks fetched by HTTP range from a URL (Spark `.rad`, Streamed SOG, 3D Tiles
  splats) — a venue hosted once, opened anywhere. The pager is the same; only the reader changes. ~1 wk.
- **4D splats (volumetric video):** a captured performer as a **timeline clip kind** — frames of splats or a keyframe +
  motion-delta stream on the timeline clock. No standard to pick (§2); wait, or support one vendor's export. 3–5 wk.
- **AI delighting:** an offline "estimate materials" job (diffusion albedo / GS-ID-style decomposition) writing albedo and
  roughness into the cache — Python + CUDA outside the app, or a model in ONNX. Research-grade quality today. 2–4 wk.
- **Capture inside ArtLux:** train a splat from photos / a phone video **in the app** with Brush (Rust + wgpu, Apache-2.0,
  runs on our GPU) — scan the venue on site, import the result. 2–3 wk to integrate.

## 7. Questions for the owner

1. **What gets splatted?** Mostly **venues** (big, static, scanned once — LOD and placement first) or also **props and
   people** (small, many, maybe 4D)?
2. **Relighting depth:** is the "house lights" model (captured light dims to blackout, the rig lights an estimated
   albedo) what you want first — or is true material recovery (AI delighting, §6) needed from the start?
3. **The editor's view:** a real splat renderer in the editor (needed for macOS/Linux users and for placing a capture
   with its true look), or a points preview for placement with the real look only in the engine window?
4. **"Streaming":** which one do you mean — (a) huge captures paged from disk (in the plan, G3), (b) captures opened from a
   URL / cloud (§6), (c) 4D volumetric video (§6), or several?
5. **Where do your captures come from?** (Polycam / Luma / Scaniverse / XGRIDS / Postshot / SuperSplat / your own training)
   — it sets which readers G1 must have on day one; and could you share one real venue capture as the test asset?
6. **Splat shadows without ray tracing** (non-RTX machines): the atlas fallback (G5), or ray-traced only?

## 8. Risks

- **Sort cost at the budget.** Radix sort is per splat: 3M splats ≈ 1–1.5 ms on a 5090 by the literature; G0 measures.
  Fallback: sort every other frame when the camera is still, the cut's budget lower.
- **Fringe and consolidation artefacts** (a splat edge lit as the wrong surface; a halo where coverage crosses the
  threshold) — NVIDIA's own deferred path accepts minor artefacts; the fringe pass (§4.4 step 5) is our answer, measured.
- **Relit captures can look flat or wrong** where the capture's light was strongly directional (baked shadows don't
  move). Said in the guide; the material capture path and AI delighting are the remedies.
- **Proxy BLAS memory/build time** for the shadow LOD: 1M splats × 8 tris; built once per model placement, not per frame.
  Bounded by the shadow LOD size setting.
- **Normals of round splats are ill-defined** — the max-density plane is view-dependent and can flicker under DLSS; the
  import-time PCA normal is the stable fallback.
- **Parsers:** `KHR_gaussian_splatting`'s namespaced attributes may not pass the `gltf` crate's validation — read the
  primitive from the raw JSON (we already enable `extensions`).
- **wgpu:** no subgroup sort primitives guaranteed on DX12 via naga — a plain shared-memory radix sort is the baseline.

## Sources

- Khronos `KHR_gaussian_splatting`: https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_gaussian_splatting/README.md ·
  https://www.khronos.org/news/press/gltf-gaussian-splatting-press-release · Cesium LOD: https://cesium.com/blog/2026/04/27/3d-gaussian-splats-lod/
- Spark 2.0: https://worldlabs.ai/blog/spark-2.0 · https://sparkjs.dev/2.0.0-preview/docs/new-spark-renderer/
- PlayCanvas Streamed SOG: https://developer.playcanvas.com/user-manual/gaussian-splatting/formats/streamed-sog/
- NVIDIA `vk_gaussian_splatting`: https://nvpro-samples.github.io/vk_gaussian_splatting/ (deep dives: lighting and shadows,
  hybrid rendering, ray tracing 3D Gaussians) · 3DGRUT: https://github.com/nv-tlabs/3dgrut
- Relighting: R3DG https://arxiv.org/abs/2311.16043 · BiGS https://arxiv.org/abs/2408.13370 · GaRe
  https://arxiv.org/abs/2507.20512 · GS-ID (ICCV 2025) · GHPT (CVPR 2026) · LuxRemix https://arxiv.org/abs/2601.15283 ·
  intrinsic splat editing https://arxiv.org/abs/2606.31637
- 4D: https://radiancefields.com/4d-gaussian-splatting · Nokia IBC 2026 GS4/DASH · PackUV (CVPR 2026)
- Brush (Rust/wgpu): https://github.com/ArthurBrussee/brush
