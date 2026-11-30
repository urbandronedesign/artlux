# R — path tracing and DLSS in the engine's 3D view (evaluation + plan, for the owner's review)

**Status:** evaluation, 2026-11-29 — **not decided**. The owner's ask: *"I want DLSS 5 and realtime path tracing — evaluate
a plan and research the state of the art of light-show sim rendering engines like disguise."* Follows D1–D6 of
[engine-optimisation-and-deferred-3d.md](engine-optimisation-and-deferred-3d.md) (all done: deferred, clustered many
lights, shadow atlas, bloom/AO/SMAA, four views, gobos, froxel haze, projector and LED lights). Branch `feat/e0-engine`.
Windows only (the engine is).

## 1. The short answer

- **Real-time path tracing is feasible in our engine, and measured to be reachable from where we are.** wgpu 30 (the
  version we pin) exposes hardware **ray queries on DX12** on the RTX 5090 — *but only with the DXC shader compiler*:
  with the default FXC compiler it reports none (probe, this machine, 2026-11-29 — §4). DXC is one DLL we ship
  (`dxcompiler.dll`). No backend change, no rewrite: the deferred G-buffer stays and rays are added to it.
- **"DLSS 5" is not what makes path tracing possible.** DLSS 5 is NVIDIA's new *neural rendering* filter (it re-lights and
  re-materials a finished frame to look photoreal). What makes real-time path tracing possible is **DLSS Ray
  Reconstruction** (the AI denoiser) plus **DLSS Super Resolution** (render fewer pixels) — both in NVIDIA's shipping
  Streamline SDK. DLSS 5 is a separate, optional layer on top, RTX 50 only, and its SDK is **not public yet** (§3).
- **DLSS 5 is a risk for a previs tool.** It is a generative model trained on games (skin, hair, fabric, sky) that
  *changes* lighting and materials. A previs is judged on whether it shows what the rig will really do — a model that
  invents light, shifts a colour or softens a gobo is the opposite. It can be a "presentation" look, masked off LED
  screens and projected content, never the reference. It must be measured on our scenes before anyone relies on it.
- **The state of the art in show previs is not path traced.** disguise's own visualiser is a raster stage sim; for
  photoreal it hands rendering to Unreal / Notch / Omniverse through RenderStream (Omniverse offers an RTX Path Tracing
  mode). Depence R4 advertises "physically based real-time ray-traced beams". Capture, WYSIWYG and Vision are real-time
  raster. Unreal (DMX plugin + MegaLights + its offline path tracer) is the high end. **ArtLux's engine is already level
  with the raster previs tools** (shadowed volumetric haze with gobos, projector and LED lights are things most of them
  do not do) — path tracing would put it past them.

**Recommendation:** build it in five steps, each useful on its own — R1 ray foundation + ray-traced shadows → R2 a
**progressive path tracer** (converges to the true image when the camera is still: the "photo" mode) → R3 DLSS Super
Resolution + DLAA → R4 real-time ReSTIR lighting + DLSS Ray Reconstruction → R5 DLSS 5 as an optional presentation look,
*after* NVIDIA grants the SDK and *after* it passes a look test on our scenes. ~4–5 months; R1 + R2 alone (~6 weeks)
give "path-traced" stills and slow orbits.

## 2. The state of the art — light-show previs renderers

| Tool | How it renders | Path tracing | Notes |
|---|---|---|---|
| **disguise Designer** | own raster visualiser; photoreal through **RenderStream** (Unreal, Notch, Omniverse) | Omniverse **RTX Path Tracing** mode via RenderStream | disguise's Unreal guidance: *bake lighting, avoid real-time ray tracing* — temporal denoisers make seams across a render cluster |
| **Depence R4** (Syncronorm) | real-time, PBR, tone mapping | "physically based real-time **ray-traced beams**", haze/cloud parameters, lens scattering | the closest to what we build; their rendering details are marketing-level only |
| **Capture 2026** | real-time raster | none found | lighting + video + laser in real time |
| **WYSIWYG / Vectorworks Vision** | real-time raster | none found | fed from grandMA3 via the viz-key; Vectorworks' Redshift is architectural, not previs |
| **Unreal Engine 5** (DMX plugin) | Lumen + **MegaLights** (orders of magnitude more shadowed dynamic lights, stochastic, into volumetric fog) | offline path tracer (stills/sequences) | MegaLights: noise/ghosting with fast motion; "production-ready in 5.8" claimed by a third party, not confirmed |
| **NVIDIA RTX Kit** (the building blocks) | RTXDI **ReSTIR DI / ReSTIR PT** (2026.2), SHaRC radiance cache, DLSS Ray Reconstruction; the open **RTX Path Tracing** sample (D3D12/Vulkan) | real time | the reference design for many-light path tracing |
| Research | volumetric ReSTIR — interactive volumetric path tracing with arbitrary dynamic lights | real time (research) | exactly beams in haze; not in a shipping SDK |

**What a show previs needs that games do not:** hundreds of *moving* spot lights with gobos, volumetric beams in haze as
the main subject, emissive LED surfaces and projected pictures that must stay **colour-accurate**, glossy stage floors
reflecting beams, and determinism (the same cue looks the same every time). Path tracing gives the reflections, the
bounce light off a lit floor and the soft shadows; ReSTIR is what makes hundreds of lights tractable.

## 3. DLSS — what each part is, and what it needs from us

| | What it does | Needs | Hardware | SDK |
|---|---|---|---|---|
| **Super Resolution / DLAA** | renders at a lower resolution and reconstructs (or AA at native) | jittered frames, **motion vectors**, depth, exposure | RTX 20+ | Streamline, public |
| **Ray Reconstruction** | replaces hand-made denoisers for path-traced lighting | the above + G-buffer (albedo, normals, roughness), specular hit distance | RTX 20+ | Streamline, public |
| **Frame Generation** | invents frames between rendered ones | motion vectors, depth, the UI separate | RTX 40+/50 | Streamline, public |
| **DLSS 5 (3D-guided neural rendering)** | re-lights and re-materials the final frame to look photoreal; intensity and semantic masks | colour + motion vectors, one frame in, one out | **RTX 50 only** | Streamline / UE5 plugin — **access via NVIDIA's developer program**; developers report the public Streamline packages list the feature without its runtime or guide (Oct 2026) |

**Integration with our engine.** The engine is wgpu on **D3D12**. The Rust crate `dlss_wgpu` (Bevy's) is **Vulkan-only**
— switching the engine to Vulkan would break the D3D12 shared-texture paths (Spout, the editor previews, the outputs).
So we bind Streamline ourselves on D3D12, through wgpu-hal's raw device and command lists — the same `as_hal` route
share.rs / spout.rs / preview.rs already take. Moderate work, no unknowns except the SDK's own. **Motion vectors** are
the new requirement for everything DLSS: the G-buffer grows a velocity target (camera motion + moving heads, models under
a gizmo drag).

**Frame generation** adds latency; for the editor's interactive view that is the wrong trade. Listed, not proposed.

## 4. Path tracing in our engine — what was measured

**Probe** (wgpu 30.0.2, this machine, 2026-11-29): adapter features per backend.

| Backend | ray query | ray hit vertex | passthrough shaders |
|---|---|---|---|
| Vulkan, RTX 5090 | ✅ | ✅ | ✅ |
| DX12, RTX 5090, **FXC** (wgpu's fallback — what the engine runs today) | ❌ | ❌ | ✅ |
| DX12, RTX 5090, **DXC** (`dxcompiler.dll`, the Windows SDK's) | ✅ | ❌ | ✅ |

So: **inline ray queries (DXR 1.1) from WGSL compute and fragment shaders, on our backend, with DXC.** No ray-tracing
*pipelines* on DX12 in wgpu (Vulkan only) — inline queries are enough for a compute path tracer and for ReSTIR.
**Passthrough shaders** also mean NVIDIA's HLSL libraries (RTXDI, NRD) could be compiled with DXC to DXIL and used as-is,
instead of being ported to WGSL. Risks: the ray API is marked *experimental* in wgpu (it may change on upgrade — we pin
the version), and the engine must ship `dxcompiler.dll` (+ `dxil.dll` where Windows lacks it).

**The architecture — hybrid, not "replace everything":**
- Primary visibility stays the **G-buffer** (raster is cheaper and exact for the first hit; the LEDs, lines, labels,
  gizmo stay forward).
- **Acceleration structures:** one BLAS per glTF primitive (venue meshes, screens — static, built once), the heads'
  housings and fixtures as instances in a TLAS rebuilt (refit) each frame.
- **Rays replace the approximations**: shadow rays instead of the 64-slot atlas (every head shadowed, any number);
  visibility in the froxel haze by rays; glossy reflections of beams and LED walls in the stage floor; one or two
  bounces of indirect light (the lit floor lighting the set).
- **Many lights:** ReSTIR DI picks, per pixel, the few lights worth tracing out of hundreds of heads + projector and LED
  lights — the clusters become its candidate lists.
- **Noise:** DLSS Ray Reconstruction on NVIDIA; a temporal denoiser of our own as the fallback (AMD / Intel, and
  machines without the NVIDIA runtime) — the deferred raster look stays the fallback of last resort and the default
  on any GPU without ray queries.
- **Progressive mode:** when nothing moves (camera, show), keep tracing and **accumulate** — the image converges to the
  noise-free truth in seconds (multi-bounce, volumetric scattering in the haze traced, not approximated). This is what
  Omniverse's Path Tracing mode and Unreal's path tracer give; it is the cheapest route to "path-traced" pictures and
  the natural engine for stills and the bake.

## 5. The plan

| Step | What | Gives | Size | Risk |
|---|---|---|---|---|
| **R1 — ray foundation** | DXC on (ship `dxcompiler.dll`), `EXPERIMENTAL_RAY_QUERY`, BLAS per primitive, TLAS per frame; **ray-traced shadows** for every lit head (the atlas stays the fallback); rays for the haze's visibility | every head shadowed (no 64 cap), sharper contact shadows | ~3 wk | wgpu's experimental RT on DX12 (tested only by the probe so far) |
| **R2 — progressive path tracer** | a compute path tracer over the same scene (materials, spots with gobos, projector and LED lights, emissive screens, haze as a participating medium); accumulates while still, the deferred look while moving; usable by the bake | true multi-bounce, reflections, soft shadows, volumetric scattering — "photo" mode; path-traced bakes | ~3 wk | convergence time in dense haze |
| **R3 — DLSS SR / DLAA** | Streamline bound on D3D12 via wgpu-hal; jitter + **motion vectors** in the G-buffer; DLAA replaces SMAA on NVIDIA, SR renders 4K from ~1440p | sharper AA, the headroom R4 needs at 4K | ~2–3 wk | Streamline + wgpu-hal plumbing |
| **R4 — real-time path-traced lighting** | ReSTIR DI over the clusters' candidates, 1–2 bounce indirect (ReSTIR GI or a radiance cache), glossy reflections; **DLSS Ray Reconstruction** to denoise (own temporal denoiser as fallback) | path-traced look while the camera and the show move | ~5–6 wk | the biggest: noise/ghosting on fast-moving beams (MegaLights' known weakness), cost at 4K with hundreds of heads |
| **R5 — DLSS 5** | the neural-rendering pass as an optional "presentation" look: masks keep LED screens, projected content and the beams' colours untouched; intensity exposed | a game-style photoreal finish for client presentations | ~1–2 wk *after* SDK access | SDK access (NVIDIA developer program); RTX 50 only; **whether it alters the show** — a look test on our scenes decides if it ships at all |

**Order:** R1 → R2 → R3 → R4 → R5. R1 + R2 (~6 weeks) already give path-traced stills, slow orbits and bakes; R3 is
independent and could move earlier if sharper 4K matters first; R5 can start whenever NVIDIA grants access (its
integration rides on R3's Streamline binding).

**Through every step:** the current deferred look stays the default on any machine without ray queries (AMD, older
NVIDIA, Intel) and the fallback if anything fails; every look is A/B switchable (`ARTLUX_VIEW3D_*`) and measured with
the existing scene tests (shadows, haze, gobos, projector/LED lights) re-based, as D1–D6 were.

## 6. Questions for the owner

1. **What is it for?** Interactive (the camera and the show moving, full speed) → all of R1–R4. Presentation quality
   (stills, slow orbits, rendered videos for clients) → R1 + R2 first gives most of it in ~6 weeks.
2. **Hardware.** Which GPUs will run the 3D view? Path tracing wants RTX 30/40/50-class; DLSS 5 needs **RTX 50**. If the
   venue and design machines differ, the presentation features can live on the design machines only.
3. **DLSS 5's changes to the picture.** OK as an optional presentation look with masks, or out — a previs must not lie?
4. **NVIDIA developer access for DLSS 5.** ✅ **The owner has NVIDIA developer access (2026-11-29).** Still to confirm:
   that it includes the DLSS 5 neural-rendering runtime (`sl.dlss_nr` — developers report the public Streamline
   packages list it without the plugin, header or guide).
5. **Order:** R1 → R2 → R3 → R4 → R5 (recommended), or DLSS first (R3), or stop after R2.

## Sources

- NVIDIA — DLSS 5 announcement and developer post: <https://nvidianews.nvidia.com/news/nvidia-dlss-5-delivers-ai-powered-breakthrough-in-visual-fidelity-for-games>,
  <https://developer.nvidia.com/blog/whats-new-for-game-developers-dlss-5-with-3d-guided-neural-rendering-nvidia-ace-updates-and-new-rtx-kit-capabilities/>,
  <https://www.nvidia.com/en-us/geforce/news/dlss-5-faster-ai-model-hogwarts-legacy-rtx-spark-laptops/>
- DLSS 5 SDK access reports (NVIDIA developer forums): <https://forums.developer.nvidia.com/t/dlss-5-3d-guided-neural-rendering-for-an-indie-rust-wgpu-dx12-renderer-sdk-or-early-access/386792>,
  <https://forums.developer.nvidia.com/t/dlss-5-neural-rendering-sdk-access-for-a-custom-windows-engine/384226>
- RTX Kit, ReSTIR PT, RTX Path Tracing sample: <https://www.nvidia.com/en-us/geforce/news/gdc-2026-nvidia-geforce-rtx-announcements/>,
  <https://github.com/NVIDIA-RTX/RTXPT/blob/main/Docs/intro-sample.md>
- wgpu ray tracing: <https://github.com/gfx-rs/wgpu/issues/6762>, <https://github.com/gfx-rs/wgpu/blob/trunk/docs/api-specs/ray_tracing.md>;
  `dlss_wgpu` (Vulkan only): <https://github.com/bevyengine/dlss_wgpu>
- disguise: <https://help.disguise.one/workflows/renderstream/nvidia-omniverse/rtx-renderer>,
  <https://help.disguise.one/workflows/renderstream/unreal-engine/ue-scene-optimisation>, <https://download.disguise.one/designer/release-notes/r31>
- Depence R4: <https://pangolin.com/products/depence-stage-lighting-module>, <https://www.syncronorm.com/fileadmin/Public_Downloads/R4_Broschure_2025_web.pdf>
- Capture: <https://www.capture.se/>, <https://clearlight.com.au/collections/capture>
- Unreal MegaLights / DMX previs: <https://dev.epicgames.com/documentation/en-us/unreal-engine/megalights-in-unreal-engine>,
  <https://www.provideocoalition.com/how-to-previsualize-complex-live-lighting-and-effects-with-unreal/>
- grandMA3 viz-key (WYSIWYG, Vision): <https://www.malighting.com/news/article/grandma3-viz-key-announced-1093/>
- Volumetric ReSTIR (research): <https://en.wikipedia.org/wiki/Volumetric_path_tracing> and the ReSTIR many-light literature
  (<https://www.researchgate.net/publication/390922011_Many-Light_Rendering_Using_ReSTIR-Sampled_Shadow_Maps>)

> ✅ **Decided by the owner 2026-11-29.** **Real-time first:** R1 ray foundation + ray-traced shadows → R3 DLSS Super
> Resolution / DLAA (motion vectors) → R4 real-time path-traced lighting (ReSTIR + DLSS Ray Reconstruction) → R2 the
> progressive path tracer → R5 DLSS 5. **RTX 50 on every machine** (design and venue): DLSS everywhere, no non-NVIDIA
> denoiser needed — the deferred raster look stays only as the fallback (no ray queries, `ARTLUX_VIEW3D_RT=0`).
> **DLSS 5: optional, masked, tested** — a switchable presentation look, masked off LED screens and projected content,
> shipped only if a look test on our scenes shows it does not change the show. **SDK:** the owner's NVIDIA developer
> access includes the DLSS 5 neural-rendering SDK (asked for at R5).
>
> **R1, split:** R1-1 — DXC on (`dxcompiler.dll` beside the engine, an explicit path; FXC and no rays if it is missing,
> logged), `EXPERIMENTAL_RAY_QUERY` requested where offered; EVERY existing shader is then compiled by DXC instead of FXC
> — the whole engine suite must pass on it before anything else. R1-2 — acceleration structures: a BLAS per venue
> primitive / screen / housing, a TLAS of their placements each frame; a debug view proves them. R1-3 — ray-traced
> shadows for every lit head (no 64-tile cap; the atlas the fallback), and the haze's visibility by rays.

> **R1-1 done (2026-11-29) — DXC on, ray queries offered.** `lib.rs` `dx12_compiler`: `dxcompiler.dll` from beside the
> engine (explicit path), else FXC; `EXPERIMENTAL_RAY_QUERY` requested where the adapter offers it (opted in as wgpu's
> experimental feature). `build-engine.cjs` copies DXC from the newest Windows SDK; the installer ships it. On the RTX 5090:
> `shaders compiled by DXC — hardware ray queries ON`. **Every shader now goes through DXC instead of FXC:** the whole
> engine suite passes on it (shadows, AO, faces, many-lights, many-shadows, specular, shaded, four views, beams, gobo,
> haze, projector-light, led-light, view-place, hold, preview, video-frame-clock, native-projectors plain / windowed /
> calibrated / hold, takeover). Guarded. Next R1-2: acceleration structures.

> **R1-2 done (2026-11-29) — the scene for rays.** `rt.rs`: a BLAS per venue primitive (built once, from scenegpu's
> buffers — BLAS_INPUT on a ray-tracing device) and one for the unit quad (every screen, Rendered's 400 m floor); a TLAS
> (up to 65 536 placements) filled from the SAME placements loop that writes the draw matrices and built at the start of
> each frame's encoder. Bound as `acceleration_structure` (lights group, binding 16) only on a ray-tracing device; the
> lighting module opens with `enable wgpu_ray_query;` there, a stub elsewhere. **test:engine-rt** (new,
> `ARTLUX_VIEW3D_GB=rt`): three cubes (turned, stretched) on the floor — 90 % of the window green (the ray's first hit
> is the surface the raster drew), 1 red + 9 blue pixels of 876 619; with the instance matrix transposed (mutation) 88 %
> wrong; with `ARTLUX_VIEW3D_RT=0` magenta (no rays) — both fail it. Guarded. Next R1-3: the heads' housings in the TLAS,
> ray-traced shadows for every lit head, the haze's visibility.

> **R1-3 done (2026-11-29) — ray-traced shadows for every head.** `spot_shadow` traces a shadow ray (`rt_visible`) from the
> surface — and from each haze cell — to the head, for EVERY spot (the atlas held 64), through CASTERS only (an instance
> mask: a mesh in its own material, a housing, the floor; not a picture, projected content or glass — the atlas's rule),
> stopping 0.3 m short of the light; LED segments still cast none. The heads' housings (unit cube, barrel) are in the
> TLAS; every module holding the lighting holds the ray core (a stub without rays); the atlas is not drawn while rays
> shadow. **test:engine-many-shadows --grid 10x10** (new option): 100 heads, 100 of 100 shadowed with rays (3 runs; one
> first-launch run captured before the boxes loaded), 64 of 100 with the atlas (`ARTLUX_VIEW3D_RT=0`). **Cost**, 100
> moving narrow heads at 4K, orbiting: `gpu.light` 0.28 ms (atlas 0.27), `gpu.haze` 0.27 (atlas 0.32 — a ray is cheaper
> than 9 PCF taps), `gpu.frame` 1.62 ms (1.46 — the TLAS build and, before the atlas was skipped, its maps too). Shadows
> are hard (one ray to the lens's centre): soft shadows come with R4's sampling and Ray Reconstruction. **An alpha-MASKED
> caster** (a cut-out texture — test:engine-faces caught it: the shadow ray treated the MASK quad as solid) keeps the
> scene on the atlas, logged, until **R1-3b** gives the shadow ray an any-hit alpha test (the material's texture and UVs
> reachable from the ray query). Guarded.
> **R1 done.** Next R3: DLSS Super Resolution / DLAA (motion vectors, Streamline on D3D12).

> **Screens stop the light (2026-11-29, `1a2dbfd`; the owner: "the beams of the lights go through the screens").** Both
> the rays and the atlas skipped pictures — the editor's rule (its MeshBasic screens cast nothing). Now every solid mesh
> casts, screens and projected content too; only glass lets light through. test:engine-shadows `--screen`.

> ✅ **DLSS 4.5 (owner, 2026-11-29: "can you implement DLSS 4.5" — "OK GO").** The SDK the owner downloaded is Streamline
> 2.14.16: DLSS Super Resolution with the 4.5 transformer presets (K for DLAA / Quality, M Performance, L Ultra
> Performance), Ray Reconstruction (preset F), frame generation (not used: latency); it has NO `sl.dlss_nr` (DLSS 5),
> though its changelog names it. R3 is: R3-1 motion vectors + jitter → R3-2 Streamline on the engine's D3D12 device, DLAA
> in SMAA's place → R3-3 Super Resolution (the scene at the render size, bloom / tone map / window at the output) → R3-4
> packaging, guards, docs.
>
> **R3-1 done (2026-11-29) — motion vectors and jitter.** `motion.rs`: a compute pass after the G-buffer rebuilds each
> pixel's world point from depth through the JITTERED camera and projects it through this and the last frame's
> UNJITTERED cameras — RG16F, render pixels, previous − current (Streamline: `motionVectorsJittered` false, `mvecScale`
> 1 / size); no history after a resize or a frame without the deferred path (a reset). Halton (2, 3) jitter on the
> Rendered camera (`ARTLUX_VIEW3D_JITTER=1` until DLSS turns it on); the lighting rebuilds through the jittered camera.
> Covers all camera motion (venue, floor, screens, LEDs, haze); a turning housing or a dragged model's own motion is not
> in the vectors yet (a known gap). **test:engine-motion** (new): a 0.4 m pan — the probe 60.375 px against 60.410
> computed (one half-float step), the same with the jitter on, zero on the next still frame; the mutant (vectors from the
> jittered camera) fails 3 checks. Guarded.

> **R3-2's route changes: NGX, not Streamline (2026-11-29, found reading the SDK).** Streamline needs its
> `presentCommon()` run every frame — with manual hooking by wrapping the app's DXGI swap chain (`slUpgradeInterface`) and
> presenting through the wrapper ("failing to invoke `presentCommon()` will lead to incorrect behavior and memory
> growth"). The engine's swap chain is wgpu's own, created and presented inside wgpu-hal: there is no wrapper to present
> through. DLSS's own API, **NGX** — which Streamline is built on, shipped in the same package
> (`external/ngx-sdk`: headers + `nvsdk_ngx_d.lib`) — has no present hook at all: init on the D3D12 device
> (`NVSDK_NGX_D3D12_Init_with_ProjectID`, extern "C"), create the DLSS feature, evaluate it on a command list with the
> parameters set through its C functions (`NVSDK_NGX_Parameter_Set*`). The same DLSS 4.5 presets (K / L / M) and, for R4,
> Ray Reconstruction (`dlssd`). **DLSS 5 (`sl.dlss_nr`) exists only as a Streamline plugin** — R5 meets the present hook
> again (a decision for then: present through our own DXGI swap chain for the 3D window, or a Streamline build path).
> The NGX lib is linked behind a cargo feature (`dlss`, like `ndi`): an engine built without the SDK draws with SMAA.

> **R3-2 done (2026-11-29) — DLAA through NGX, the default.** Streamline 2.14.16 wants `presentCommon` through a DXGI
> swapchain it wraps — wgpu owns the 3D view's swapchain — so `dlss.rs` drives NGX's C API directly
> (`nvsdk_ngx_d.lib`, linked statically, `nvngx_dlss.dll` beside the engine). The scene's encoder transitions the AO'd
> HDR frame, depth and motion vectors to shader-readable and the output to UAV and is submitted; NGX evaluates on our own
> D3D12 command list on wgpu's queue; the post chain continues from the output copied back into the frame, without
> SMAA. The jitter (R3-1) is on with DLSS; NGX's sign judged on the picture. Preset K. **test:engine-dlss** (new): up,
> mean |Δ| 0.03 from the SMAA frame, still (0.01) while the jitter cycles, edges 18.2 vs SMAA's 18.7 and the flipped
> sign's 15.4. 4K orbit, 100 heads: `gpu.dlss` 1.09 ms; the frame 1.65 → 1.82 ms (SMAA's 0.21 ms gone). **DLAA is the
> default** wherever the engine is built with DLSS (owner, 2026-11-29 — plans/engine-q-quality.md: the soft shadows and
> traced AO lean on its accumulation); `ARTLUX_VIEW3D_DLSS=off` keeps SMAA. All 17 engine tests pass with it on.
> Next in R3 — after Q (the owner put the light quality first): R3-3 Super Resolution.

> **R3-3 + R3-4 done (2026-11-30) — Super Resolution, chosen by the operator.** Quality / Balanced / Performance /
> Ultra draw the scene at NGX's optimal render size (Quality 853×507 and Performance 640×380 for 1280×760; presets K /
> M / L) and DLSS rebuilds the window's; every scene target follows the render size (rebuilt when it changes — it is
> known only once DLSS is made), and a second post chain runs the bloom and tone map at the output size. The mode is
> the project's **scene3D.upscaling** — the 3D panel's **Upscaling** (DLAA default, Off = SMAA) — switchable live;
> `ARTLUX_VIEW3D_DLSS` overrides it. 4K orbit, 100 heads in haze: frame p50 / worst 3.61 / 7.5 ms (DLAA) → 2.48 / 4.2
> (Quality) → 2.16 / 3.1 (Performance). test:engine-dlss runs Performance from the project (half size, |Δ| 0.29 from
> DLAA, still). User guide ch. 9 documents it. Open: a negative texture LOD bias at the reduced sizes (venue textures a
> touch soft); the editor's own viewport has no DLSS. R3 DONE — next per the plan: R4 (ReSTIR + Ray Reconstruction).

> **R4 designed (2026-11-30) — read in NVIDIA's DLSS-RR Integration Guide (SDK 2.14.16 `docs/`) and the NGX headers
> (`nvsdk_ngx_helpers_dlssd_d3d.h`; `nvngx_dlssd.dll` ships in the same `bin/x64`).** Ray Reconstruction is DLSS with
> its denoiser: the same quality modes and render sizes (DLAA … Ultra), so it REPLACES R3's DLSS on the ray-traced
> Rendered path rather than adding a knob — the Upscaling setting stays the one choice. What it needs that we do not
> have: a diffuse and a specular albedo guide (the specular one is the DFG term the shading already uses), the normals
> with LINEAR roughness packed in alpha (GB1 is that), hardware depth, the motion vectors, the world→view and view→clip
> matrices (row-major, unjittered). Its rules that bind us: white, uncorrelated noise per pixel and frame (PCG — Q3
> already); ≥ 32 jitter phases (Halton 32 — R3-1 already); no exposure / sharpening; the input is the RAW noisy frame
> (no pre-denoise); ReSTIR's reuse must be permuted (it assumes independent samples). Volumetrics are the trap:
> demodulated by the surface's albedo the haze would be smeared like lighting — the guide's TRANSPARENCY LAYER
> (premultiplied rgb + the blend factor, "upscaled, not denoised") is where the haze goes, as (L, 1 − T).
>
> **The split:**
> - **R4-1 — Ray Reconstruction in DLSS's place.** `dlss.rs` creates the RayReconstruction feature (denoise mode
>   DLUnified, roughness packed, HW depth, preset default) when the engine can trace and `nvngx_dlssd.dll` is beside
>   it; fs_light writes the two albedo guides (pictures: their colour as the diffuse guide, so a video is not smeared
>   as "lighting"; the sky 0.5 grey, specular 0, normal 0); the haze is drawn into the transparency layer instead of
>   over the frame. The soft shadows and the AO drop to ONE ray a pixel (RR is the denoiser). Fallback: no dlssd, no
>   rays, or `ARTLUX_VIEW3D_RR=0` → R3's DLSS. Test: grain in a lit pool below DLAA's, the picture on a screen as
>   sharp as DLAA's, a moved light's old pool gone within a few frames (no ghost), the haze present.
> - **R4-2 — every light's shadow from ONE ray: ReSTIR DI.** The unshadowed light of a pixel's cluster is cheap and
>   exact; the rays are the cost (one per light per pixel today). Pick ONE light ∝ its unshadowed contribution (RIS),
>   trace its shadow, weight it — unbiased, one ray whatever the rig — then reuse reservoirs over time (permuted, as RR
>   asks) and space. 100 heads overlapping cost what one does.
> - **R4-3 — one bounce of light.** A diffuse ray per pixel; at its hit the light that lands there (the same RIS over
>   every light — a world-space pick, the hit may be off screen), times the hit's albedo: a pool on the floor lights
>   the walls and the truss. Needs the hit's MATERIAL from the ray: a per-instance material table (colour, texture,
>   alpha cut-off) indexed by the TLAS instance — which is also R1-3b's alpha-masked shadow (R1-3b folds in here).
> - **R4-4 — glossy reflections.** A GGX-sampled ray from the G-buffer, shaded at the hit as R4-3; the specular hit
>   distance to RR (its specular motion).
> - **R4-5 — measured and defaulted.** 4K, 100 heads in haze, each mode; the docs.
>
> **R4-1 done (2026-11-30) — Ray Reconstruction in DLSS's place.** `dlss.rs` makes the RayReconstruction feature
> (DLUnified, roughness packed in GB1's alpha, hardware depth, the default preset) wherever the engine traces and
> `nvngx_dlssd.dll` is beside it (`build-engine.cjs` copies it, the installer ships it) — every Upscaling mode but Off;
> `ARTLUX_VIEW3D_RR=0` is R3's DLSS. fs_light writes the diffuse / specular albedo guides (the specular one the shading's
> own DFG term; a picture's colour as its diffuse guide, the sky 0.5); the haze goes to RR's transparency layer as
> (L, 1 − T) (`ARTLUX_VIEW3D_RR_LAYER=0` lays it over the frame instead — measured: the same beam, and the edge the same
> by eye; the layer kept as the documented route); the soft shadows and the traced AO take ONE ray a pixel.
> **test:engine-rr** (new): grain over the penumbra / AO band 0.67 against DLAA's 1.53 (with two rays; DLAA with one:
> 1.55 vs RR 0.57 in the measuring run), pool 117.0 vs 117.2, shadow ×7.16 vs ×7.21, beam 94.8 vs 95.6, still, no lag
> after a camera move (0.03 vs 0.03). Mutant — RR's inputs withheld (plain DLAA on one ray): no RR, and the haze drawn
> into a layer nobody composites is LOST (13.6 vs 95.6). Guarded. Next: R4-2 (ReSTIR DI — one shadow ray whatever the rig).

> **R4-2 done (2026-11-30) — the surfaces' shadows by RIS (ReSTIR DI's first stage).** `ris_spots` in the deferred pass
> sums every listed light's UNSHADOWED light exactly (`one_spot_u`) and draws `lights.q.y` of them ∝ luminance by
> weighted reservoir sampling — one stream, a reservoir a pick; only the picks trace a shadow, weighted u · V · Σw / w
> (unbiased). An LED segment (no shadow) is added as is; two picks of one light aim at two points of its lens. The rays
> a pixel are the picks — one under RR — however many heads overlap; a lone head is exactly its old shadow.
> `ARTLUX_VIEW3D_RIS=0` is R4-1's ray a light. **test:engine-ris** (new): 48 washes in four rings over one pool, a 1.2 m
> box under them (a core in every shadow, a penumbra of 48): the same picture as a ray a light (whole-frame |Δ| 0.09;
> lit floor 113.9 vs 113.7; the shadows patch by patch within 2.3 % of the lit floor), grain 0.14 vs 0.14 under RR, still;
> gpu.light 0.38 vs 0.53 ms (there a ray that meets one box is nearly free — the 48 unshadowed lights are most of it).
> 4K orbit, 100 MAC 250 (`--wide`) over the 694 k-triangle venue: gpu.light **0.95 vs 1.22 ms**.
> **No reservoir reuse (temporal / spatial) yet, on purpose:** the candidates are already every light of the cluster,
> evaluated exactly — reuse would only share VISIBILITY, which RR's own temporal accumulation already does; the test
> shows no grain left to remove. It comes back if a rig measures grainy.
>
> **Found while measuring — the frame there is NOT the surfaces'** (4K, 100 wide heads, haze): gpu.frame **24 ms p50**,
> of which **gpu.haze 16 ms (p99 150–180 ms)** and **gpu.dlss 6.2 ms** (Ray Reconstruction at DLAA size; R3's plain
> DLAA was 1.1). The haze is the per-pixel beams (Q2/V1): every pixel samples every wide cone it crosses, each sample a
> shadow ray — shadows off it is still 12.8 ms (p99 37): the SAMPLING is the base, the rays the spikes; the venue mesh
> changes nothing. R3's 3.6 ms frame was the thin-beam rig, so this was unmeasured, not a regression of R4.

> **B1 done (2026-11-30, owner: "fix the beam") — each beam crossing met ONCE.** `cs_beams` walked its 24 cluster slices
> and, in each, clipped every listed spot to the slice and sampled that piece: a wide cone seen along its length was
> cone-tested and sampled (3 points, each a shadow ray) in every slice it crossed — with 100 overlapping heads ~a
> thousand cone tests a pixel, nearly all repeats. Now the 8 × 8 workgroup ORs its tiles' 24-slice columns into a
> bitmask in workgroup memory (one bit a light of MAX_LIGHTS, asserted) and each pixel meets each spot once over its
> whole ray: one cone test, the crossing (one stretch — a cone is convex, the lens plane cuts its back nappe) sampled
> once. New GPU marks split gpu.haze into `.grid` / `.beams` / `.resolve`. 4K orbit, 100 MAC 250 over the 694 k venue:
> **gpu.haze.beams 10.0 ms p50, p99 19 (was 16, p99 150–180); gpu.frame 17.9 / 26.3 (was 24 / 156).** The picture is
> the same: the still frame A/B mean |Δ| 0.17 (average 201.3 both); test:engine-haze's shadowed half 28.1 vs 26.5.
> Of the 10 ms, the shadow rays are ~5 (shadows off: 4.9). **Tried and dropped — B2, one shadow ray a crossing picked
> along it (RIS, as R4-2):** 6.3 ms and frame 13.6, but the edge where a box cuts a beam shattered and the shadowed haze
> went 26.5 → 9.0 — one 0/1 visibility a crossing a frame against the beams' resolve, whose neighbourhood clamp pulls an
> all-dark neighbourhood's history to black. Rays in the beams come back only with a resolve that keeps a penumbra
> (or a denoiser that sees the beams). Ray Reconstruction at DLAA size (6.2 ms at 4K) is the other half — R4-5.

> **R4-5a done (2026-11-30, owner: "set the RR size first") — Upscaling 'Auto', the new default.** DLAA up to a
> 2560 × 1440 output, Quality above (`dlss::Mode::resolve`, chosen per frame for the output's size; AUTO_DLAA_MAX_PX).
> Ray Reconstruction at DLAA size costs with the output's pixels, and so does everything drawn before it. 4K orbit,
> 100 MAC 250 over the 694 k venue, haze: **DLAA 17.9 ms → Auto (Quality, 2560×1345) 9.25 ms p50 / 12.8 p99** (RR
> 6.2 → 3.2, beams 10.0 → 5.0; Balanced 7.3); at 1080p Auto stays DLAA (5.3 ms). The 4K still A/B (DLAA vs Auto) on
> this 1080p screen: mean |Δ| 0.08 — the softness of 1440p-in-4K is for a real 4K screen to judge. At 1080p a Quality
> frame would come from 720p, so the owner's DLAA default (2026-11-29) holds there. A project that saved a mode keeps it;
> absent → Auto (panel, Simulator3D, the engine). Guarded (the R3-4 check). Still open in R4-5: the docs' full pass and
> the measured table per mode.

> **R4-3a done (2026-11-30) — one bounce of light.** Under Ray Reconstruction (`ARTLUX_VIEW3D_BOUNCE`: 0 off, `all` under
> any DLSS) each lit pixel sends one cosine-distributed ray; the pixel gets its diffuse colour × the light leaving the hit
> toward it. A ray query gives an instance, a triangle and barycentrics, not a surface: `rt.rs` now COPIES every BLAS's
> vertices and indices (GPU to GPU) into two pools (growing by doubling, the lighting pass rebinding on `gen`) and writes
> a RECORD per TLAS instance (custom index = slot): pool offsets, LIT / PICTURE, the average colour (base colour × the
> texture's mean, linear — `image_mean`, ~64 k samples at load). The hit's normal is rebuilt from the three vertices and
> turned by `world_to_object` (the inverse-transpose); the stage lights at the hit by RIS over EVERY light (the hit can
> be off screen — no clusters): 8 drawn uniformly, one kept ∝ its unshadowed light, one shadow ray, Σw·N/(M·w);
> projector light added exactly. A PICTURE (screen, projected content, unlit mesh) bounces nothing yet. Trap found: the
> light pass then binds 9 storage buffers a stage — past wgpu's default 8 the 3D view's thread PANICKED (a white window);
> lib.rs asks a ray-tracing device for up to 16, and the pools bind there only. **test:engine-bounce** (new): a lit white
> slab lights a wall the cone misses +16.3 (grey: +16.3 / 16.3 / 16.2), a red slab +15.2 / 2.1 / 0.9; the pool itself
> unchanged (228.3 vs 228.2); still. Cost (4K Auto, 100 wide heads, 694 k venue): gpu.light 0.53 → 0.68 ms, frame 9.2 →
> 9.3. Rendered's room fill is always on in the engine (the wall reads ~96 unbounced), so the gain is the measure.
> **Not yet (R4-3b):** the LED walls' and pictures' own light (the per-frame mean of a picture — its last mip), alpha-
> masked leaves cut out (R1-3b: needs the texture at the hit), reclaiming pool space when a file is dropped.

> **R4-3b done (2026-11-30, owner: "LED walls lighting the room") — screens light the room.** Each picture a screen
> shows is downsampled into a layer of a 32-layer, 32 × 32, mipped `Rgba16Float` atlas (to linear as the raster's
> to_linear; re-blitted when the picture's generation moves; a picture not placed for a frame frees its layer). A bounce
> ray that hits a PICTURE reads it at the hit's UV (from the pools); projected content (PICTURE_MEAN) its average; an
> unlit mesh without content is DARK (a baked venue must not light the room). Found by the bounce rays alone the screen
> left SPECKS Ray Reconstruction kept (116 on the test floor), so flat screens (planes, up to 16) are also sampled
> DIRECTLY — next-event estimation: one screen, a point by area, its picture there, a shadow ray, Le·cosθ·cosθ′·A/d²·n/π —
> and are marked SCREEN, so a bounce ray that hits one returns nothing (counted once). `ARTLUX_VIEW3D_SCREEN_NEE=0`
> leaves them to the bounce. Trap: the bounce was switched on by the spots' traced shadows, which need a lit head — with
> no head lit the screen lit nothing; it now needs only rays + Rendered + deferred (an alpha-masked caster no longer
> switches it off either). **test:engine-bounce** (screen scene: red | green screen, the wash off): the floor before
> the red half +44.2 / 14.6 / 2.5, before the green +18.6 / 39.3 / 3.9; the bounce-only estimator agrees (+44.3 red);
> specks 0 against 116; still. 4K bench: gpu.light 0.68 → 0.72 ms, frame 9.37. Not yet: content MESHES sampled directly
> (they are found by the bounce rays — specks possible far from a small one), alpha-masked leaves (R1-3b), pool reclaim.

> **R4-4 done (2026-11-30) — glossy reflections.** Under Ray Reconstruction (`ARTLUX_VIEW3D_REFLECT`: 0 off, `all` under
> any DLSS) a pixel smoother than REFL_MAX (0.75) traces one ray drawn from its GGX visible normals (Dupuy & Benyoub
> 2023) and shows what it meets — a screen / picture from the emission atlas (blurrier the rougher), a lit surface its
> room fill + the stage lights (the bounce's RIS pick, one shadow ray), an unlit mesh its average colour (DARK now
> carries it — for reflections only; the bounce still ignores it). A miss keeps the environment's PREFILTERED reflection
> (no noise where nothing is mirrored). The traced term REPLACES env_light's reflection (`g_env_spec`), blended from
> REFL_FULL (0.45) to REFL_MAX — no seam, never on top of it — weighted by the specular albedo (spec_g: the split sum RR
> demodulates by). The hit distance (FP16, a third guide) goes to RR as `DLSSD.SpecularHitDistance` with the matrices
> (`ARTLUX_VIEW3D_RR_SPEC_HIT=0` withholds it — measured the same lag here, 0.25 both; kept as the guide's route).
> **test:engine-reflect** (new): a metal mirror floor (0.1) shows the red | green screen (221/92/74 and 134/201/102 —
> the screen itself 225/96/77) and the lit box (116 vs 65) where without them the spots are neutral grey (76); a rough
> floor (0.9) unchanged (|Δ| 0.03); still; caught up 0.4 s after a camera move (0.25). 4K bench: gpu.light 0.80 →
> 0.87 ms (this venue is mostly rough; a glossy one costs about another bounce). **Not yet:** the beams in the haze in a
> reflection (marching the volume along the reflected ray), a second bounce inside a reflection, the sparkle at a
> reflected edge on a mirror (a few specks left — RR's to clean).
> **Found on the way — test:engine-motion was phase-lucky.** With the jitter on it expected the vector of the floor point at
> the pixel's CENTRE; the pixel shows the point at centre + that frame's Halton offset, whose move differs by up to
> 0.07 px with the phase. R4-4's longer shader compile drew one frame fewer before the move (frame 37, phase 5: 60.344
> against 60.410) and failed its 0.05 px check; HEAD's engine, built and run the same, measured at frame 38 (60.406).
> The vectors were right in both (a logged jitter per frame showed it); the test now expects the jittered point's move.

> **R4-5 done (2026-11-30) — measured and defaulted. R4 DONE.** 4K (render × 2 on the maximised 1080p window: 3840 ×
> 2018), orbit, 100 MAC 250 (`--wide`) in haze over the 694 k-triangle venue, everything on (RIS shadows, RR, bounce,
> screens, reflections, B1 beams), D0-heads bench, RTX 5090:
>
> | Upscaling | renders at | gpu.frame p50 / p99 | RR (gpu.dlss) | beams | light | shown / 5 s |
> |---|---|---|---|---|---|---|
> | **Auto → Quality** (default) | 2560 × 1345 | **9.46 / 12.6 ms** | 3.26 | 4.83 | 0.88 | 301 (60/s) |
> | Balanced | 2227 × 1170 | 7.60 / 10.5 | 2.72 | 3.78 | 0.65 | 300 |
> | Performance | 1920 × 1009 | 5.91 / 7.8 | 2.21 | 2.81 | 0.50 | 300 |
> | DLAA | 3840 × 2018 | 18.66 / 26.2 | 6.33 | 10.04 | 1.44 | 254 |
> | Off (SMAA, no RR, no traced light) | 3840 × 2018 | 22.04 / 43.7 | — | 20.01 | 1.23 | 201 |
>
> The bounce + reflections cost 0.24 ms at Auto (9.22 without). The thin-beam rig (the bench's default) at Auto: 4.95 ms.
> A still view redraws 4 / s at ~30 ms a frame (the GPU clocks down between them; 14 % load). Where R4 began (this
> morning, DLAA default, before B1): 24 ms p50 with 150–180 ms spikes. **Defaults kept:** Auto (Quality past 1440p);
> the bounce, the screens' light and the reflections on wherever Ray Reconstruction runs. **Off is the slowest mode,
> not the fastest** — without DLSS the beams take 8 points a crossing (3 with it): the user guide and the Upscaling help
> now say so, and TROUBLESHOOTING routes "the engine's 3D window is slow" and "no bounce / no reflections / grainy" to
> ch. 9. The guide states the modes' costs as relations (Auto ~half DLAA; Off the longest), not milliseconds — numbers
> typed into prose rot. **Open after R4:** the beams in a reflection; alpha-masked leaves (R1-3b); content meshes
> sampled directly as lights; fewer beam points without DLSS (Off's 20 ms); the pools' space when a file is dropped;
> R5 (DLSS 5) when NVIDIA grants the SDK; R2 (the progressive path tracer) — per the decided order.

> **R2 designed (2026-11-30) — PHOTO MODE, the owner's three decisions:** (1) a **"Refine when still"** toggle in the 3D
> panel, **off by default** (the picture visibly changes when refining starts); (2) the **haze stays today's beams**,
> drawn over the refined surfaces (no volumetric path tracing — dense haze converges slowly, the plan's named risk);
> (3) **rendered videos of the 3D view are a later step** of their own (R2 ships the refined still + saving it as a PNG).
> The design builds on R4's pieces rather than a second renderer:
> - **One more entry point of the lighting pass, `fs_path`** — same bindings, same G-buffer: each pixel's PRIMARY hit is
>   the G-buffer's (no primary ray), and a path of up to 3 bounces follows through R4-3's pools and records. At every
>   vertex: the stage lights by RIS (the cluster's at the primary, the whole rig's further on), one soft shadow ray; the
>   projectors' light; the flat screens by direct sampling for the DIFFUSE lobe. The next direction is drawn by lobe —
>   cosine for diffuse, GGX visible normals for specular — and a specular ray that meets a screen counts its picture
>   (the diffuse lobe's share came from the direct sampling: the two never overlap). A miss sees the room: the
>   environment map + the editor's fill as radiance. Russian roulette past the second bounce.
> - **Accumulation**: a storage buffer of running sums (the sample count in .w), the picture = the mean; the first
>   sample after any change resets it. **Photo frames** draw at the window's full size, jitter on (the accumulation is
>   the antialiasing), DLSS off (the accumulation is the denoiser), and keep drawing until the sample cap; anything that
>   moves (the camera, the show, a light) ends the photo frame that instant — the real-time look returns.
> - Steps: **R2-1** the path tracer + accumulation behind `ARTLUX_VIEW3D_PHOTO=1` (test: converges — the noise falls
>   as 1 / √n; the open scene's light matches the real-time look's; what only paths give — the room lit through two
>   bounces — appears; moving drops it at once). **R2-2** the toggle in the 3D panel (scene3D) and the progress
>   (samples) + Save PNG; docs. **R2-3** the hits' own materials (metalness / roughness in the records: a metal truss
>   reflecting in a reflection), measured convergence times at 4K.

> **R2-1 done (2026-11-30) — the path tracer, behind `ARTLUX_VIEW3D_PHOTO=1`.** `fs_path` (PATH_WGSL, the lighting pass's
> module on a ray-tracing device) as designed above; the photo pipeline takes the lighting pass's place once the key has
> not moved for PHOTO_DELAY (0.3 s), up to PHOTO_SAMPLES (1024) drawn without pause, 3 bounces. Found and fixed on the
> way: (1) the diffuse lobe read the SHARP room map — its small bright panels left a grain of 3.7 after ~700 samples;
> read prefiltered (rough 1; a glossy lobe at its own roughness) it is 0.52 — the hemisphere average is the same; (2) a
> photo frame's beams took 8 points a crossing (DLSS off) — 13.8 ms of a 23 ms sample at 4K; the beams' own accumulation
> averages a still view, so 3 (5.6 ms); (3) the key is now named PARTS (window, scene, LED colours, heads, camera,
> pictures, pointer / loads / drag) — photo mode's log says which moved when it ends. **test:engine-photo** (new):
> starts; converges (grain 1.22 → 0.52), settles (|Δ| 0.19); the directly lit pool the real-time look's (228.0 vs
> 228.4); the wall more than the real-time single bounce (117.3 vs 112.1); the camera moved, it ends at once (the log
> names the camera) and the picture is the real-time look again (|Δ| 4.4). Mutant (no running sum): grain 13.8 → 13.6,
> fails. **4K: 1024 samples in 17.1 s** on the 100-wide-head venue and on the thin rig alike — the present's 60 Hz is the
> cap (a sample a presented frame): several samples a present is R2-3's first lever. Next: R2-2 (the toggle, the
> progress, Save PNG, docs).
> test:engine-motion again: the suite's run read frame 37's jitter phase under the label 36 — the probe's readback label
> can sit a frame from the vector (the engine's G-buffer and vectors share one jittered camera a frame, as the per-frame
> log showed); the test now takes the labelled frame's phase or a neighbour's, still within 0.05 px.

> **R2-2 done (2026-11-30) — photo mode in the app.** `scene3D.refineStill` — **Refine when still** in the 3D panel's
> Lighting section, under Upscaling, off by default — reaches the engine in the scene and turns photo mode on per frame
> (`ARTLUX_VIEW3D_PHOTO=1` still forces it). The accumulation buffer is a stand-in until a still view first refines (then
> sized to the frame). Progress: the engine says `view3dPhoto` (refining every 32 samples, done, idle) on stdout; main
> relays it; the panel's line reads *Refining… n / 1024* then *Refined (1024 samples)*. **Save still…**: the renderer
> asks with no argument, MAIN picks the path (a save dialog; `ARTLUX_VIEW3D_SAVE_TO` for the tests) and sends
> `view3dSave`; the engine copies the next frame before it is presented (the surface configured COPY_SRC where offered),
> writes the PNG on a thread of its own and answers `view3dSaved` (refused at once when its 3D window is closed).
> What the window draws is saved — a selection's handles included (the docs say clear it first). Docs: user guide ch. 9
> (Refine when still, Save still) and two help entries. test:engine-photo now drives the project's switch: progress heard
> up to 1024 samples; the PNG 1280 × 760, |Δ| 0.19 from the window; everything R2-1 checked. The panel itself, in the
> packaged app: the switch and the button are there, and clicking the switch starts the engine refining (its log).
> Next: R2-3 (several samples a presented frame — the 60 Hz cap; the hits' own metalness / roughness).

> **R2-3 done (2026-11-30) — R2 DONE.** (1) **Several paths a pixel a frame:** `fs_path` traces `lights.pt.z` paths a
> pixel a pass (each its own random numbers) and adds their COUNT to the sum; the engine steers the count (1…16) to a
> ~30 ms frame — the gap between presents — so a move is still answered within a frame or two. **1024 samples: 1.3 s at
> 1280 × 760 (was ~17), 2.2 s at 4K on the 100-head venue (was 17.1), 1.2 s on the thin rig.** (2) **The hits' own
> material:** each record carries the primitive's roughness and metalness (`rt::pack_rm` into alb.w — 1 + m·255·256 +
> r·255, exact in f32, a round-trip unit test; 0 keeps the old matte default; the stage floor its 0.8), decoded by
> `rec_rm` wherever a ray lands — the paths, R4-4's reflections, R4-3's bounce. Seen: a mirror-metal box beside the
> screen is a dark mirror in the mirror floor's reflection, as it is seen directly — matte it is a grey box in both
> (the material factors only: a material's maps stay the raster's). test:engine-photo: the converged grain (0.45; one
> sample alone ~13.8) and 1024 samples in under 4 s at its size (1.3). **Open after R2:** rendered videos of the 3D view
> (the owner's later step); the beams through a photo (volumetric paths — the owner chose today's beams); the haze in a
> reflection; alpha-masked leaves (R1-3b); the material's maps at a hit; R5 (DLSS 5) when the SDK is granted.

> **The rendering engine's settings exposed (2026-11-30, owner: "expose the params of the volumetric shader, the haze,
> the bloom — all the params of the rendering engine").** Owner's choices: the LOOK + QUALITY settings (debug views and
> A/B switches stay environment variables), saved IN THE PROJECT (`scene3D.render` — the same look on every machine),
> in a new **Rendering** section of the 3D inspector beside Lighting. Haze (scattering, absorption, range, beam
> smoothing, beam samples), Bloom & exposure (strength, radius, threshold, exposure), Lighting (room fill, contact
> shadow reach, reflections' roughness cut-off; switches for shadows, soft shadows, traced contact shadows, bounces,
> screens' light, reflections, projectors' light), Photo mode (samples, bounces, start delay). Every field absent keeps
> the value the engine was tuned to: `RENDER_DEFAULTS` (protocol.ts) and `Render::default` (view3d.rs) — two tables,
> held equal by verify:invariants. The engine reads them per frame (`Render::parse`, clamped; a unit test); the
> shaders' former constants (the room fill, the AO reach, the reflection cut-off) moved into the lights block, the
> haze's into the volume uniform, the bloom's into post.rs `Bloom`. Each switch is ANDed with its ARTLUX_VIEW3D_*
> override. ↺ per value, Reset all. **test:engine-render** (new): an empty settings object draws the same picture
> (|Δ| 0.06); Exposure 2.2 brightens it (92.4 → 112.1); haze Scattering ×2 brightens the beam (175 → 202); Room fill 0
> darkens it (92.4 → 81.2); Photo Samples 64 refines to 64. User guide ch. 9 and four help entries.
> Open: in ONE run the exposure frame read 104.3 / wall 210.7 (steady over two captures) where every other run reads
> 112.1 / 229.6 — not reproduced in three runs since; the test waits for a settled picture (the suite's first launch
> after a build once captured an unlit frame) and would catch it again.

> **R1-3b done (2026-11-30, owner: "fix the alpha leaves") — the rays cut the alpha-masked materials.** A masked
> material's BLAS is built NOT opaque (rt.rs `size_of(…, masked)`), so every candidate hit comes back to the shader;
> each of the seven ray queries proceeds through them (`while rayQueryProceed … rayQueryConfirmIntersection`) and keeps
> a hit only where the material's texture alpha reaches its cutoff (`rt_alpha_ok`): a 64-layer, 512² R8 MASK ATLAS
> (each masked file image's alpha, box-filtered at load, repeat-addressed) at the hit's UV from the pools; the record's
> 4th offset carries the layer and the cutoff ÷ the colour's alpha (`rt::mask_code`) for LIT and DARK records. Opaque
> geometry reports no candidates — no cost where there are no leaves. The records, pools and masks moved from the
> lighting pass's group to the LIGHTS group (17–21), so the forward pass's and the haze's shadow rays read them too;
> that group is made again when a pool grows. The atlas fallback for a scene with a masked caster is gone (rays
> everywhere). **test:engine-leaves** (new): a 1 × 1 m checker leaf (MASK 0.5) under a wash — the floor under its
> holes 226.4 (no leaf: 226.4), under its solid squares 116.0 = the opaque panel's shadow; traced shadows kept. The
> opaque run is the old behaviour (every hole dark).

> **Beams in reflections done (2026-11-30, owner: "fix the beams in reflections").** A traced reflection (R4-4) and
> photo mode's specular rays now cross the haze: `ray_haze(o, d, tmax)` integrates the beams' in-scatter along the
> reflected stretch — every light's crossing (cone_span, now shared in LIGHTS_WGSL with spot_air / spot_air_u and
> omni_glow) weighed by its closed-form ∫ 1/d² × colour, ONE kept and evaluated in full (one equiangular point, gobo,
> cone, its shadow) ÷ its share: unbiased, one shadow ray; the LED lights' glow in closed form. A HIT is dimmed by the
> haze in front of it; a MISS — the environment, the room's light — is NOT (dimmed over the haze's whole 60 m range the
> floor's room reflection fell to 0.54×, the floor dark). Cost (4K, 100 wide heads over the 694 k venue): evaluating
> every crossing to weigh it, +2 ms on the lighting pass; with the cheap weight, +1.3 ms (frame 9.25 → ~10.4). A
> stochastic ¼ (×4) saved little — a 32-pixel group runs as its slowest — so it is full quality, with a Rendering switch
> (Beams in reflections, on; `reflectHaze`). `ARTLUX_VIEW3D_REFLECT_HAZE=0` is the A / B. **test:engine-reflect-haze**
> (new): a metal mirror floor, one wash in haze 0.6 — the floor mirroring the beam 213 against 74; where the reflection
> misses it 72.2 against 72.5; still. Not included: the projectors' beams in a reflection (proj_air), the haze's own
> glow from the room light.
