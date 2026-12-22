//! E4a — THE 3D VIEW, DRAWN BY THE ENGINE, IN ITS OWN WINDOW (plans/native-engine.md §5 + E4;
//! plans/3d-workbench.md Phase 4 — owner, 2026-11-24: "start E4's 3D now").
//!
//! The editor's 3D view is r3f inside the editor window, and a GPU viewport cannot leave that window
//! (native-engine.md §9a: another process would duplicate the scene and every upload; a same-process
//! window still shares one main thread). The engine has neither problem: it already holds every
//! surface's picture (runtime.rs composes them for the LEDs and the projectors) and the LED colours (the
//! composed buffer the packer reads). So the detached 3D view is an ENGINE window — any screen, its own
//! swapchain at that display's refresh, moving it rebuilds nothing.
//!
//! WHAT IT DRAWS (this first step): the venue models (glTF, the same files the editor loads, placed by
//! the world matrices the editor computed — so the recentre and every transform match by construction),
//! the screens with their LIVE pictures, every pixel fixture's LEDs in their LIVE colours, light fixtures
//! as housings, and the floor grid with the world axes. Orbit / pan / zoom with the mouse, in the window.
//! E4b: every lit head's BEAM (beams.rs: the volume and the cone diagram, Shaded or Rendered) from the light
//! states the engine resolves itself. WHAT IT DOES NOT DRAW YET: labels, gizmos and picking (E4b…).
//!
//! THE SPLIT, as everywhere in the engine: the HOST describes (the scene message — what is where, from
//! the editor's own three.js scene, so nothing here re-derives a transform), the RENDER THREAD publishes
//! the live state (pictures, LED colours) into `Shared`, and one PRESENTER thread per open view draws it.
//! The windows thread (outputs.rs) owns the window and feeds mouse input into the camera here.

use crate::compose::Picture;
use crate::Gpu;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use winit::dpi::PhysicalSize;
use winit::window::Window;

// ── The scene, as the host describes it ─────────────────────────────────────────────────────────────

pub enum ModelKind {
    /// A glTF / GLB file, drawn with its own node hierarchy under `matrix` (the editor's recentred root).
    Glb(String),
    /// A screen: a w × h quad in its local XY plane, facing +Z, showing `surface`'s picture.
    /// KC3: `cutout` — the screen uses its picture's alpha (a transparent Key: premultiplied), cut at CUTOUT_AT.
    /// KC4: a cut-out screen is a TALENT CARD (`card`): see `card_matrix`.
    Plane { surface: Option<String>, w: f32, h: f32, cutout: bool, card: Option<Card> },
}
pub struct Model { pub id: String, pub kind: ModelKind, pub matrix: [f32; 16], pub content: Option<Content> }
/// G1-2 (plans/engine-g-gaussian-splats.md): a Gaussian-splat model — its `.alsplat` cache (main builds it from the
/// capture at import) under `matrix` (the editor's model transform; the cache is in the capture's own ArtLux axes, not
/// recentred). Kept OUT of `models` on purpose: every mesh path (picking, shadows, rays, projector depth, calibration)
/// walks `models`, and a splat must reach none of them until its own step (G4–G6) gives it a meaning there.
/// G1-3d: a DRAG HANDLE the editor owns (a crop box face): where it is (world), how big — a press on it in this window
/// grabs it (no orbit) and the drag's rays go back to the editor (`view3dHandle`), which moves what it moves; the
/// result comes back with the scene, live. The owner: "handles on the crop box … realtime feedback … in the 3D views".
pub struct Handle { pub id: String, pub at: [f32; 3], pub r: f32 }
pub struct SplatModel { pub id: String, pub path: String, pub matrix: [f32; 16],
    /// G1-3: the CROP box (min, max) in the capture's own coordinates — splats outside are not drawn (floaters, sky).
    pub crop: Option<([f32; 3], [f32; 3])>,
    /// G4-1: its LOOK in Rendered — relit (lit by the rig: captured × `house` + albedo × the lights, the albedo × `exposure`)
    /// or as captured (unlit, the photo).
    pub relit: bool, pub house: f32, pub exposure: f32,
    /// G4-2: how glossy its surfaces are to the rig's light (0 matte … 1 polished; roughness = 0.9 − 0.7 · shine).
    pub shine: f32 }
/// One pixel fixture: its LED world positions, in the same order as its texels in the composed buffer.
pub struct LedFix { pub id: String, pub pos: Vec<f32> }
pub struct Scene { pub models: Vec<Model>, pub splats: Vec<SplatModel>, pub handles: Vec<Handle>, pub leds: Vec<LedFix>, pub lights: Vec<LightFix>, pub lines: Vec<f32>, pub look: BeamLook, pub grid: GridLook,
    /// E4b: the editor's move gizmo, when it shows one (a selection, the Move tool) — gizmo.rs.
    pub gizmo: Option<crate::gizmo::Gizmo>,
    /// E4b: the venue model / screen selected in the editor (its bounds are outlined here).
    pub selected_model: Option<String>,
    /// D4d: the editor's 3D layout is the four views (Top / Perspective / Front / Right) — the window draws them too.
    pub quad: bool }
/// The editor's grid toggles (scene3D.gridVisible / gridLabels): the floor grid with its axes, and its numbers.
#[derive(Clone, Copy)]
pub struct GridLook { pub visible: bool, pub labels: bool }
impl Default for GridLook { fn default() -> Self { GridLook { visible: true, labels: true } } }
/// E4b: one light fixture — its housing, and (when its profile resolves) its beam's FIXED half, as the editor
/// computed it (engineView.tsx; Beams.tsx's maths): the lens apex in world space, the fixture's base rotation
/// (a quaternion, x y z w), the pan / tilt mid-points and the lens half-angle, in degrees. The MOVING half is
/// resolved by the engine every tick (`Shared::beams`).
pub struct LightFix { pub id: String, pub pos: [f32; 3], pub beam: Option<BeamFix>, pub body: Option<BodyFix> }
/// The editor's MoverBodies body of a resolved head (engineView sends it): the base's centre (lifted to its mount),
/// the three parts' sizes (base and yoke boxes; the head a barrel: radius, radius, length) and how far up the fixture's
/// local Y the yoke's centre and the head's pivot sit. Turned by the head's base rotation (BeamFix.q) and live pan / tilt.
#[derive(Clone, Copy, Debug)]
pub struct BodyFix { pub root: [f32; 3], pub base: [f32; 3], pub yoke: [f32; 3], pub head: [f32; 3], pub yoke_y: f32, pub head_y: f32 }
#[derive(Clone, Copy)]
pub struct BeamFix { pub apex: [f32; 3], pub q: [f32; 4], pub pan_mid: f32, pub tilt_mid: f32, pub lens_half: f32,
    /// Q1 (plans/engine-q-quality.md): the field angle over the beam angle (the light's 10 % edge against its 50 %), and
    /// the lens's radius in metres (the beam leaves a disc, not a point).
    pub field_ratio: f32, pub lens_r: f32 }
/// How the beams look — what Simulator3D hands its Beams: room haze, the cone diagram, the Rendered look, and
/// the heads being aimed (they get the whole diagram: axis and edge rays).
/// THE PROJECT'S RENDER SETTINGS (scene3D.render — the 3D inspector's Rendering section; owner 2026-11-30: "expose the
/// params of the rendering engine"). Every field absent in the project keeps the value the engine was tuned to (the
/// defaults here); the ARTLUX_VIEW3D_* switches still turn a feature OFF over them (A / B, the tests).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Render {
    /// Haze: in-scattering and extinction a metre (× the Haze slider), the distance the haze is computed to, how much
    /// the beams are smoothed over frames (1 − the newest frame's weight while moving), points a beam crossing (0 = auto).
    pub haze_scatter: f32, pub haze_absorb: f32, pub haze_range: f32, pub beam_smoothing: f32, pub beam_samples: u32,
    /// Bloom and exposure (post.rs).
    pub bloom: crate::post::Bloom,
    /// Lighting: the room's fill (the environment map's intensity), the traced AO's reach (m), the roughness past which
    /// nothing is traced as a reflection; the switches (each ANDed with its ARTLUX_VIEW3D_* override).
    pub env_intensity: f32, pub ao_radius: f32, pub reflect_cutoff: f32,
    pub shadows: bool, pub soft_shadows: bool, pub traced_ao: bool, pub bounce: bool, pub screen_light: bool, pub reflections: bool, pub projector_light: bool,
    /// The beams in the haze seen in reflections (ray_haze — ~1.3 ms at 4K with 100 wide heads over a glossy venue).
    pub reflect_haze: bool,
    /// Photo mode (R2): the samples it refines to, a path's bounces, the stillness before it starts (s).
    pub photo_samples: u32, pub photo_bounces: u32, pub photo_delay: f32,
    /// G3-4: SCANS — the most splats a view draws (all scans together; the LOD cut's budget) and the GPU memory their
    /// streamed page pools may take (MB).
    pub splat_budget: usize, pub splat_memory_mb: u64,
}
impl Default for Render {
    fn default() -> Self {
        Render { haze_scatter: VOL_SCATTER, haze_absorb: VOL_EXTINCT, haze_range: VOL_FAR, beam_smoothing: 1.0 - BEAM_ALPHA, beam_samples: 0,
            bloom: crate::post::Bloom::default(), env_intensity: ENV_INTENSITY_DEFAULT, ao_radius: AO_RADIUS_DEFAULT, reflect_cutoff: REFL_CUTOFF_DEFAULT,
            shadows: true, soft_shadows: true, traced_ao: true, bounce: true, screen_light: true, reflections: true, projector_light: true, reflect_haze: true,
            photo_samples: PHOTO_SAMPLES, photo_bounces: PHOTO_BOUNCES, photo_delay: PHOTO_DELAY.as_secs_f32(),
            splat_budget: crate::splat::DEFAULT_BUDGET, splat_memory_mb: crate::splat::DEFAULT_MEMORY_MB }
    }
}
impl Render {
    /// From the scene's `beams.render` — each value clamped to what the engine can draw; absent ⇒ the default.
    pub fn parse(v: &serde_json::Value) -> Render {
        let d = Render::default();
        let f = |k: &str, def: f32, lo: f32, hi: f32| v[k].as_f64().map_or(def, |x| (x as f32).clamp(lo, hi));
        let b = |k: &str| v[k].as_bool().unwrap_or(true);
        Render {
            haze_scatter: f("hazeScatter", d.haze_scatter, 0.0, 10.0), haze_absorb: f("hazeAbsorb", d.haze_absorb, 0.0, 1.0),
            haze_range: f("hazeRange", d.haze_range, 5.0, 400.0), beam_smoothing: f("beamSmoothing", d.beam_smoothing, 0.0, 0.98),
            beam_samples: f("beamSamples", 0.0, 0.0, 16.0).round() as u32,
            bloom: crate::post::Bloom { strength: f("bloomStrength", d.bloom.strength, 0.0, 4.0), radius: f("bloomRadius", d.bloom.radius, 0.0, 1.0),
                threshold: f("bloomThreshold", d.bloom.threshold, 0.0, 16.0), exposure: f("exposure", d.bloom.exposure, 0.05, 8.0) },
            env_intensity: f("envIntensity", d.env_intensity, 0.0, 2.0), ao_radius: f("aoRadius", d.ao_radius, 0.05, 5.0),
            reflect_cutoff: f("reflectCutoff", d.reflect_cutoff, 0.05, 1.0),
            shadows: b("shadows"), soft_shadows: b("softShadows"), traced_ao: b("tracedAO"), bounce: b("bounce"), screen_light: b("screenLight"),
            reflections: b("reflections"), projector_light: b("projectorLight"), reflect_haze: b("reflectHaze"),
            photo_samples: f("photoSamples", d.photo_samples as f32, 16.0, 16384.0).round() as u32,
            photo_bounces: f("photoBounces", d.photo_bounces as f32, 1.0, 8.0).round() as u32, photo_delay: f("photoDelay", d.photo_delay, 0.0, 10.0),
            // (The budget is set in MILLIONS of splats, the memory in MB.)
            splat_budget: (f("splatBudget", (d.splat_budget as f64 / 1e6) as f32, 0.25, 64.0) as f64 * 1e6).round() as usize,
            splat_memory_mb: f("splatMemory", d.splat_memory_mb as f32, 256.0, 65536.0).round() as u64,
        }
    }
}
/// P3 (plans/engine-p-pbr-hdri.md) — AN HDRI AS THE ENVIRONMENT: the atlas the app made of it with three's own
/// PMREMGenerator (src/renderer/services/envAtlas.ts → main/envAtlas.ts: "ALXENV01", w, h, RGBA half floats — the cube-UV
/// layout env_sample reads), its intensity (in the room fill's place), its turn about the vertical (radians), and P4's
/// BACKDROP: `backdrop` 0 off, 1 Sky (the panorama at infinity behind everything), 2 Grounded (Unreal's HDRI Backdrop /
/// three's GroundedSkybox: a dome of radius `ground_size` m whose bottom is the floor, the panorama projected from a
/// centre `ground_height` m above it — the ground replaces the stage floor and catches light and shadows), its `blur`.
/// Unreal's Projection Center: (`ground_x`, `ground_height`, `ground_z`); its Lighting Distance Factor: `light_dist`, the
/// share of the dome's radius round that centre where the ground catches the rig's light (beyond, the bare photograph).
/// P5: `rest_atlas` — the panorama with its bright patches lifted out (envAtlas.ts liftSuns), and `suns` those patches as
/// lights: direction (the panorama's frame), the cosine of the cone's half-angle, irradiance at normal incidence (RGB).
#[derive(Clone, Debug, PartialEq)]
pub struct EnvMap { pub atlas: String, pub intensity: f32, pub rotation: f32, pub backdrop: u8, pub blur: f32, pub ground_height: f32, pub ground_size: f32,
    pub ground_x: f32, pub ground_z: f32, pub light_dist: f32, pub rest_atlas: String, pub suns: Vec<([f32; 3], f32, [f32; 3])> }
impl EnvMap {
    fn parse(v: &serde_json::Value) -> Option<EnvMap> {
        let atlas = v["atlas"].as_str().filter(|a| !a.is_empty())?.to_string();
        let f = |k: &str, d: f32| v[k].as_f64().map_or(d, |x| x as f32);
        let backdrop = match v["backdrop"].as_str() { Some("sky") => 1, Some("grounded") => 2, _ => 0 };
        let ground_size = f("groundSize", 100.0).clamp(5.0, 2000.0);
        Some(EnvMap { atlas, intensity: f("intensity", 1.0).clamp(0.0, 16.0), rotation: f("rotation", 0.0), backdrop,
            blur: f("blur", 0.0).clamp(0.0, 1.0), ground_height: f("groundHeight", 1.7).clamp(0.05, ground_size * 0.9), ground_size,
            ground_x: f("groundX", 0.0).clamp(-ground_size, ground_size), ground_z: f("groundZ", 0.0).clamp(-ground_size, ground_size),
            light_dist: f("lightingDistance", 0.5).clamp(0.01, 1.0),
            rest_atlas: v["restAtlas"].as_str().unwrap_or("").to_string(),
            suns: v["suns"].as_array().into_iter().flatten().take(SUNS_MAX).filter_map(|x| {
                let a3 = |k: &str| -> Option<[f32; 3]> { let a = x[k].as_array()?; (a.len() == 3).then(|| [0, 1, 2].map(|i| a[i].as_f64().unwrap_or(0.0) as f32)) };
                let (d, e) = (a3("dir")?, a3("e")?);
                let n = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
                (n > 0.0 && e.iter().all(|v| v.is_finite() && *v >= 0.0)).then(|| ([d[0] / n, d[1] / n, d[2] / n], (x["cos"].as_f64().unwrap_or(1.0) as f32).clamp(-1.0, 1.0), e))
            }).collect() })
    }
}
/// P5: the HDRI lights the lights block holds (envAtlas.ts SUNS_MAX).
pub const SUNS_MAX: usize = 4;
/// P3: an environment atlas file (main/envAtlas.ts) as the texture env_map is — its size checked against three's cube-UV
/// layout (height 4 × a power-of-two face ≥ 16, width 3 × max(face, 112)), or why not.
fn env_atlas(gpu: &crate::Gpu, file: &str) -> Result<wgpu::Texture, String> {
    let b = std::fs::read(file).map_err(|e| format!("{file}: {e}"))?;
    if b.len() < 16 || &b[..8] != b"ALXENV01" { return Err(format!("{file}: not an environment atlas")); }
    let w = u32::from_le_bytes([b[8], b[9], b[10], b[11]]);
    let h = u32::from_le_bytes([b[12], b[13], b[14], b[15]]);
    let face = h / 4;
    if h % 4 != 0 || !face.is_power_of_two() || face < 16 || w != 3 * face.max(112) || h > 8192 {
        return Err(format!("{file}: {w} x {h} is not three's cube-UV atlas"));
    }
    if b.len() as u64 != 16 + w as u64 * h as u64 * 8 { return Err(format!("{file}: {} bytes for {w} x {h}", b.len())); }
    let t = gpu.device.create_texture(&wgpu::TextureDescriptor { label: Some("hdri environment"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
    gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &t, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All }, &b[16..],
        wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w * 8), rows_per_image: Some(h) }, wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
    Ok(t)
}
#[derive(Clone)]
pub struct BeamLook { pub haze: f32, pub cones: bool, pub rendered: bool, pub selected: std::collections::HashSet<String>,
    /// The project's render settings (scene3D.render).
    pub render: Render,
    /// R2-2: scene3D.refineStill — photo mode (the path tracer refines a still view, R2).
    pub refine_still: bool,
    /// P3: scene3D.environmentMap, once the app has prefiltered it — None: the built-in studio room.
    pub env_map: Option<EnvMap>,
    /// The heads' spotlights' gain (Simulator3D lightGain; 0 = the venue is not lit by the rig).
    pub light_gain: f32,
    /// The scene's Environment toggle (scene3D.environment): Shaded's fill is brighter with it on (Lighting.tsx).
    pub env: bool,
    /// scene3D.glowStrength: the Rendered bloom's strength × this (1 = BloomNode's 0.8; 0 = none).
    pub glow: f32,
    /// scene3D.projectorBeams: the projectors' light in the haze × this (D5d; 1 = the heads' physics, 0 = none).
    pub proj_beams: f32,
    /// scene3D.ledLights: the LED fixtures' light × this (D6a; 1 = beams::LED_PIXEL a pixel, 0 = they light nothing).
    pub led_lights: f32,
    /// scene3D.upscaling (R3-4): 'auto' (absent; R4-5), 'dlaa', a Super Resolution mode, or 'off' — dlss::Mode::choose reads it.
    pub upscaling: String }
impl Default for BeamLook { fn default() -> Self { BeamLook { env_map: None, haze: 0.35, cones: true, rendered: false, selected: Default::default(), light_gain: 0.0, env: true, glow: 1.0, proj_beams: 1.0, led_lights: 1.0, upscaling: "auto".into(), refine_still: false, render: Render::default() } } }

/// E4a+: WHAT A VENUE GLB WEARS, as the editor decided it (engineView.tsx `engineContent`, which reads
/// the same precedence modelScreens.assignContentMaterials applies): a list of content sources, and for
/// every MESH of the file — in three.js's traversal order, which is the glTF (node, triangle primitive)
/// order `load_glb` walks — the source it shows, or -1 for the file's own material. Mesh ORDER rather
/// than names: three sanitises and de-duplicates node names on load, so a name match would silently miss
/// exactly the `Screen.001`-style names Blender produces; the order is the one thing both loaders share.
pub struct Content { pub src: Vec<Src>, pub mesh: Vec<i32> }
/// A content source: a surface's live picture (None = one the engine cannot draw, e.g. a timeline layer —
/// shown dark, as the editor shows a binding with no frame), through the mesh's own UVs or PROJECTED from
/// a projector's view-projection (three / GL clip space, z in −1…1).
/// VP3-3 `under`: what shows where the projection does not reach (the OUTER frustum under a tracked camera's inner one) —
/// its own `proj` optional (absent: the mesh's authored UVs; present: projected too, and it may `follow` a camera); one
/// level (an under's own under is ignored). The blend is calib3d.rs's `Src::under` formula, word for word:
///   w = inside ? edgeRamp(ndc, soft) · facing · visible : 0;  col = mix(underTexel · uw, innerTexel, w)
/// (uw = the under's own edgeRamp · facing when it is projected, 1 otherwise; its projection tests no occlusion).
pub struct Src { pub surface: Option<String>, pub proj: Option<Proj>, pub under: Option<Box<Src>> }
/// `throw` (D5d): how far along the projector's view axis its target sits (clip w of the target's bounds centre, metres;
/// 0 = unknown) — where its light, as a light, lands at the picture's own brightness.
/// VP3-1: `follow` — a tracked camera's id (trackin.rs): the engine projects from THAT camera, its view-projection and
/// eye replacing `view` / `eye` every frame (`live`, written by the windows thread's `follow` step, read through `cur`).
/// Until its first packet the host's own matrix stands; a stream that stops freezes there (never snaps back).
pub struct Proj { pub view: [f32; 16], pub eye: [f32; 3], pub soft: f32, pub cull: bool, pub occlude: bool, pub bias: f32, pub throw: f32,
    pub follow: Option<String>, pub live: std::sync::Mutex<Option<([f32; 16], [f32; 3])>> }
impl Proj {
    /// The view-projection and eye to draw with THIS frame: the followed camera's, else the host's.
    pub fn cur(&self) -> ([f32; 16], [f32; 3]) { self.live.lock().unwrap().unwrap_or((self.view, self.eye)) }
    /// Sample the followed camera now; true when its matrix MOVED (a still camera samples the same bits — no redraw).
    /// The first sample also returns true: the host's placeholder is being replaced.
    fn follow(&self) -> bool {
        let (Some(id), Some(tr)) = (&self.follow, crate::trackin::global()) else { return false };
        let Some(v) = tr.view_proj_gl(id) else { return false };   // no packet yet: the host's matrix stands
        let mut l = self.live.lock().unwrap();
        if *l == Some(v) { return false; }
        *l = Some(v);
        true
    }
}

impl Scene {
    pub fn parse(v: &serde_json::Value) -> Scene {
        let m16 = |a: &serde_json::Value| -> [f32; 16] {
            let mut m = IDENT;
            if let Some(x) = a.as_array() { for (i, e) in x.iter().take(16).enumerate() { m[i] = e.as_f64().unwrap_or(0.0) as f32; } }
            m
        };
        let proj_of = |p: &serde_json::Value| p.as_object().map(|p| Proj {
            view: m16(&p["view"]),
            eye: { let a = p.get("eye").and_then(|e| e.as_array()); let g = |i: usize| a.and_then(|a| a.get(i)).and_then(|x| x.as_f64()).unwrap_or(0.0) as f32; [g(0), g(1), g(2)] },
            soft: p.get("soft").and_then(|x| x.as_f64()).unwrap_or(0.0) as f32,
            cull: p.get("cull").and_then(|x| x.as_bool()).unwrap_or(false),
            occlude: p.get("occlude").and_then(|x| x.as_bool()).unwrap_or(true),
            bias: p.get("bias").and_then(|x| x.as_f64()).unwrap_or(0.02) as f32,
            throw: p.get("throw").and_then(|x| x.as_f64()).unwrap_or(0.0) as f32,
            follow: p.get("follow").and_then(|x| x.as_str()).filter(|x| !x.is_empty()).map(str::to_string),
            live: Default::default(),
        });
        let models = v["models"].as_array().into_iter().flatten().filter_map(|m| {
            let kind = match m["kind"].as_str()? {
                "glb" => ModelKind::Glb(m["path"].as_str()?.to_string()),
                "plane" => ModelKind::Plane {
                    surface: m["surfaceId"].as_str().map(str::to_string),
                    w: m["w"].as_f64().unwrap_or(16.0 / 9.0) as f32, h: m["h"].as_f64().unwrap_or(1.0) as f32,
                    cutout: m["cutout"].as_bool().unwrap_or(false),
                    card: m["card"].as_object().map(|c| Card {
                        crop: std::array::from_fn(|i| c.get("crop").and_then(|a| a.get(i)).and_then(|x| x.as_f64()).unwrap_or(0.0).clamp(0.0, 0.45) as f32),
                        face: c.get("face").and_then(|x| x.as_bool()).unwrap_or(true),
                    }),
                },
                _ => return None,
            };
            let content = m["content"].as_object().map(|c| Content {
                src: c.get("src").and_then(|s| s.as_array()).into_iter().flatten().map(|s| Src {
                    // VP3-3: the under, parsed as a source of its own (its `under` ignored — one level).
                    under: s["under"].as_object().map(|_| Box::new(Src { surface: s["under"]["surface"].as_str().map(str::to_string), proj: proj_of(&s["under"]["proj"]), under: None })),
                    surface: s["surface"].as_str().map(str::to_string),
                    proj: proj_of(&s["proj"]),
                }).collect(),
                mesh: c.get("mesh").and_then(|s| s.as_array()).into_iter().flatten().map(|x| x.as_i64().unwrap_or(-1) as i32).collect(),
            });
            Some(Model { id: m["id"].as_str().unwrap_or("").to_string(), kind, matrix: m16(&m["matrix"]), content })
        }).collect();
        // Overlay lines (the projector frustums): x y z r g b per vertex, pairs, colours LINEAR.
        let lines = v["lines"].as_array().into_iter().flatten().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect();
        let leds = v["leds"].as_array().into_iter().flatten().map(|f| LedFix {
            id: f["id"].as_str().unwrap_or("").to_string(),
            pos: f["pos"].as_array().into_iter().flatten().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect(),
        }).collect();
        let v3 = |a: &serde_json::Value| -> Option<[f32; 3]> { let a = a.as_array()?; Some([a.first()?.as_f64()? as f32, a.get(1)?.as_f64()? as f32, a.get(2)?.as_f64()? as f32]) };
        let lights = v["lights"].as_array().into_iter().flatten().filter_map(|l| {
            // E4a sent a bare position; E4b an object.
            if let Some(p) = v3(l) { return Some(LightFix { id: String::new(), pos: p, beam: None, body: None }); }
            let beam = (|| {
                let q = l["q"].as_array()?;
                let g = |i: usize| q.get(i).and_then(|x| x.as_f64()).unwrap_or(0.0) as f32;
                Some(BeamFix { apex: v3(&l["apex"])?, q: [g(0), g(1), g(2), g(3)],
                    pan_mid: l["panMid"].as_f64().unwrap_or(0.0) as f32, tilt_mid: l["tiltMid"].as_f64().unwrap_or(0.0) as f32,
                    lens_half: l["lensHalf"].as_f64().unwrap_or(7.0) as f32,
                    field_ratio: l["fieldRatio"].as_f64().unwrap_or(1.25).clamp(1.0, 3.0) as f32,
                    lens_r: l["lensR"].as_f64().unwrap_or(0.072).clamp(0.0, 0.5) as f32 })
            })();
            let bd = &l["body"];
            let body = (|| Some(BodyFix { root: v3(&bd["root"])?, base: v3(&bd["base"])?, yoke: v3(&bd["yoke"])?, head: v3(&bd["head"])?,
                yoke_y: bd["yokeY"].as_f64()? as f32, head_y: bd["headY"].as_f64()? as f32 }))();
            Some(LightFix { id: l["id"].as_str().unwrap_or("").to_string(), pos: v3(&l["pos"])?, beam, body })
        }).collect();
        let b = &v["beams"];
        let look = BeamLook {
            haze: b["haze"].as_f64().unwrap_or(0.35) as f32,
            light_gain: b["lightGain"].as_f64().unwrap_or(0.0) as f32,
            cones: b["cones"].as_bool().unwrap_or(true),
            rendered: b["rendered"].as_bool().unwrap_or(false),
            env: b["env"].as_bool().unwrap_or(true),
            glow: b["glow"].as_f64().unwrap_or(1.0).max(0.0) as f32,
            proj_beams: b["projBeams"].as_f64().unwrap_or(1.0).max(0.0) as f32,
            led_lights: b["ledLights"].as_f64().unwrap_or(1.0).max(0.0) as f32,
            upscaling: b["upscaling"].as_str().unwrap_or("auto").to_string(),
            refine_still: b["refineStill"].as_bool().unwrap_or(false),
            env_map: EnvMap::parse(&b["envMap"]),
            render: Render::parse(&b["render"]),
            selected: b["selected"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(str::to_string)).collect(),
        };
        let g = &v["grid"];
        let grid = GridLook { visible: g["visible"].as_bool().unwrap_or(true), labels: g["labels"].as_bool().unwrap_or(true) };
        let gizmo = crate::gizmo::Gizmo::from_json(&v["gizmo"]);
        let selected_model = v["selectedModel"].as_str().map(str::to_string);
        let quad = v["layout"].as_str() == Some("quad");
        // G1-2: the splat models (kind "splat"), parsed apart from the meshes — see SplatModel.
        let splats = v["models"].as_array().into_iter().flatten().filter(|m| m["kind"] == "splat").filter_map(|m| Some(SplatModel {
            id: m["id"].as_str()?.to_string(), path: m["path"].as_str().filter(|p| !p.is_empty())?.to_string(), matrix: m16(&m["matrix"]),
            crop: (|| { let v3 = |a: &serde_json::Value| -> Option<[f32; 3]> { let a = a.as_array()?; Some([a.first()?.as_f64()? as f32, a.get(1)?.as_f64()? as f32, a.get(2)?.as_f64()? as f32]) };
                Some((v3(&m["crop"]["min"])?, v3(&m["crop"]["max"])?)) })(),
            relit: m["look"].as_str() != Some("captured"), house: m["house"].as_f64().unwrap_or(1.0).clamp(0.0, 1.0) as f32,
            exposure: m["exposure"].as_f64().unwrap_or(1.0).clamp(0.01, 16.0) as f32, shine: m["shine"].as_f64().unwrap_or(0.15).clamp(0.0, 1.0) as f32 })).collect();
        let handles = v["handles"].as_array().into_iter().flatten().filter_map(|h| {
            let a = h["at"].as_array()?;
            Some(Handle { id: h["id"].as_str()?.to_string(), at: [a.first()?.as_f64()? as f32, a.get(1)?.as_f64()? as f32, a.get(2)?.as_f64()? as f32], r: h["r"].as_f64().unwrap_or(0.02) as f32 })
        }).collect();
        Scene { models, splats, handles, leds, lights, lines, look, grid, gizmo, selected_model, quad }
    }
    /// VP3-4: the scene as a tracked camera's picture shows it (runtime.rs VpFull, the VP_CAMERA `world3d`): the
    /// virtual world, never the editor's furniture — no floor grid or numbers, no gizmo, handles, selection or overlay
    /// lines, one view — and always the Rendered look (Shaded is the editor's schematic; the full look is the point).
    pub fn for_camera(mut self) -> Scene {
        self.grid = GridLook { visible: false, labels: false };
        self.gizmo = None;
        self.selected_model = None;
        self.handles.clear();
        self.lines.clear();
        self.quad = false;
        self.look.selected.clear();
        self.look.rendered = true;
        self.look.refine_still = false;
        self
    }
}

// ── The camera: an orbit around a target, driven by the window's mouse ────────────────────────────────

#[derive(Clone, Copy)]
pub struct Cam { pub target: [f32; 3], pub yaw: f32, pub pitch: f32, pub dist: f32, pub fov: f32 }
impl Default for Cam { fn default() -> Self { Cam { target: [0.0, 1.0, 0.0], yaw: 0.6, pitch: 0.35, dist: 12.0, fov: 50.0 } } }
impl Cam {
    /// From the editor's camera: where it stands, what it looks at, its vertical field of view (degrees).
    pub fn from_pose(eye: [f32; 3], target: [f32; 3], fov: f32) -> Cam {
        let d = sub(eye, target);
        let dist = len(d).max(0.05);
        Cam { target, yaw: d[0].atan2(d[2]), pitch: (d[1] / dist).clamp(-1.0, 1.0).asin(), dist, fov: if fov > 1.0 { fov } else { 50.0 } }
    }
    pub fn eye(&self) -> [f32; 3] {
        let (cp, sp) = (self.pitch.cos(), self.pitch.sin());
        add(self.target, [self.dist * cp * self.yaw.sin(), self.dist * sp, self.dist * cp * self.yaw.cos()])
    }
    /// Left-drag: turn about the target (pixels → radians), pitch kept off the poles.
    pub fn orbit(&mut self, dx: f32, dy: f32) {
        self.yaw -= dx * 0.006;
        self.pitch = (self.pitch + dy * 0.006).clamp(-1.53, 1.53);
    }
    /// Right / middle drag: slide the target in the view plane, scaled so the point under the cursor
    /// follows it at the target's depth.
    pub fn pan(&mut self, dx: f32, dy: f32, height_px: f32) {
        let per_px = 2.0 * self.dist * (self.fov.to_radians() / 2.0).tan() / height_px.max(1.0);
        let (right, up) = self.basis();
        self.target = add(self.target, add(scale(right, -dx * per_px), scale(up, dy * per_px)));
    }
    /// Wheel: dolly toward the target, multiplicatively (each notch the same fraction at any distance).
    pub fn zoom(&mut self, notches: f32) { self.dist = (self.dist * 0.88f32.powf(notches)).clamp(0.05, 5000.0); }
    /// E4b: the ray under a window pixel (x, y from the top-left, in a w × h window): origin, unit direction.
    pub fn ray(&self, x: f32, y: f32, w: f32, h: f32) -> ([f32; 3], [f32; 3]) {
        let eye = self.eye();
        let f = norm(sub(self.target, eye));
        let (right, up) = self.basis();
        let t = (self.fov.to_radians() / 2.0).tan();
        let nx = (2.0 * x / w.max(1.0) - 1.0) * t * (w / h.max(1.0));
        let ny = (1.0 - 2.0 * y / h.max(1.0)) * t;
        (eye, norm(add(f, add(scale(right, nx), scale(up, ny)))))
    }
    fn basis(&self) -> ([f32; 3], [f32; 3]) {
        let f = norm(sub(self.target, self.eye()));
        let right = norm(cross(f, [0.0, 1.0, 0.0]));
        (right, cross(right, f))
    }
}

// ── D4d — THE FOUR VIEWS (the editor's services/view3d.ts QUAD_PANES / ORTHO_VIEWS, MultiView.tsx) ─────────────
//
// The fixed Rhino four (owner 2026-11-24: "I only need the 4 views"): Top top-left, Perspective top-right, Front
// bottom-left, Right bottom-right, a quarter each. Perspective is today's orbit camera; the three flat panes look
// along ORTHO_VIEWS with their own target and zoom (css px a metre, three's OrthographicCamera.zoom). An ortho pane is
// drawn as the editor's is — the eye STANDOFF metres back along the view's direction, an orthographic projection — and
// every "pixels × distance" term the shaders and the CPU size things by (an LED's floor, the gizmo, the grid's
// density, the pick tolerance) is handed px = world-per-pixel / STANDOFF, which holds to ~1 % across a venue's depth:
// one code path, not a second set of shaders. Shaded in all four (owner 2026-11-29: the editor's rule).

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default, Hash)]
pub enum PaneView { #[default] Persp, Top, Front, Right }
/// QUAD_PANES: (view, column, row).
pub const QUAD_PANES: [(PaneView, u32, u32); 4] = [(PaneView::Top, 0, 0), (PaneView::Persp, 1, 0), (PaneView::Front, 0, 1), (PaneView::Right, 1, 1)];
/// MultiView.tsx STANDOFF: how far back a flat pane's eye sits.
pub const STANDOFF: f32 = 1000.0;
impl PaneView {
    /// ORTHO_VIEWS: where the eye sits from the target (unit), and the screen's up.
    pub fn dir_up(self) -> ([f32; 3], [f32; 3]) {
        match self {
            PaneView::Top => ([0.0, 1.0, 0.0], [0.0, 0.0, -1.0]),
            PaneView::Front => ([0.0, 0.0, 1.0], [0.0, 1.0, 0.0]),
            PaneView::Right => ([1.0, 0.0, 0.0], [0.0, 1.0, 0.0]),
            PaneView::Persp => ([0.0, 0.0, 1.0], [0.0, 1.0, 0.0]),
        }
    }
    pub fn title(self) -> &'static str { match self { PaneView::Top => "Top", PaneView::Persp => "Perspective", PaneView::Front => "Front", PaneView::Right => "Right" } }
    /// Which of `Shared::flats` is this pane's camera (None: Perspective, the orbit camera).
    pub fn flat(self) -> Option<usize> { match self { PaneView::Top => Some(0), PaneView::Front => Some(1), PaneView::Right => Some(2), PaneView::Persp => None } }
}
/// A flat pane's camera: what it looks at, its zoom (css px a metre), and whether it has been framed on the venue.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Flat { pub target: [f32; 3], pub zoom: f32, pub framed: bool }
impl Default for Flat { fn default() -> Self { Flat { target: [0.0; 3], zoom: 40.0, framed: false } } }
/// paneRect, in the pixels of a w × h target: the left / top halves are w / 2, h / 2, the right / bottom the rest.
pub fn pane_rect(col: u32, row: u32, w: u32, h: u32) -> (u32, u32, u32, u32) {
    let (w0, h0) = (w / 2, h / 2);
    (if col == 0 { 0 } else { w0 }, if row == 0 { 0 } else { h0 }, if col == 0 { w0 } else { w - w0 }, if row == 0 { h0 } else { h - h0 })
}
/// The pane under a point of a w × h window (paneAt).
pub fn pane_at(x: f32, y: f32, w: f32, h: f32) -> PaneView {
    let (c, r) = ((x >= w / 2.0) as u32, (y >= h / 2.0) as u32);
    QUAD_PANES.iter().find(|p| p.1 == c && p.2 == r).map_or(PaneView::Persp, |p| p.0)
}
/// orthoFitZoom: the zoom that shows a sphere of `radius` (at least MIN_FRAME_RADIUS 0.5, × FRAME_MARGIN 1.15) in a pane.
pub fn ortho_fit_zoom(radius: f32, w_css: f32, h_css: f32) -> f32 { (w_css.min(h_css) / (2.0 * radius.max(0.5) * 1.15)).max(1e-4) }
/// An orthographic projection (WebGPU clip, z 0…1), half-extents in world units.
fn ortho(hw: f32, hh: f32, near: f32, far: f32) -> [f32; 16] {
    let nf = 1.0 / (near - far);
    [1.0 / hw, 0., 0., 0., 0., 1.0 / hh, 0., 0., 0., 0., nf, 0., 0., 0., near * nf, 1.]
}
/// gridSpace.setGridPlane: a flat pane's grid lies across its view — local → world columns x, y (the view's dir), z (−up).
pub fn grid_basis(v: PaneView) -> [[f32; 3]; 3] {
    let (d, u) = v.dir_up();
    let z = [-u[0], -u[1], -u[2]];
    [cross(d, z), d, z]
}
/// A pane's camera for one frame: its pixels, its matrices, its eye, the screen basis and the px term.
pub struct PaneCam { pub view: PaneView, pub rect: (u32, u32, u32, u32), pub vp: [f32; 16], pub view_m: [f32; 16], pub proj_m: [f32; 16],
    pub eye: [f32; 3], pub fwd: [f32; 3], pub up: [f32; 3], pub px: f32, pub zoom: Option<f32>, pub target: [f32; 3] }
/// The panes of a frame: the whole target (single view) or the four. `sf`: render pixels per css pixel.
pub fn pane_cams(cam: &Cam, flats: &[Flat; 3], quad: bool, w: u32, h: u32, sf: f32) -> Vec<PaneCam> {
    let persp = |rect: (u32, u32, u32, u32)| {
        let eye = cam.eye();
        let (proj_m, view_m) = (perspective(cam.fov, rect.2 as f32 / rect.3.max(1) as f32, 0.03, 4000.0), look_at(eye, cam.target));
        let (_, up) = cam.basis();
        PaneCam { view: PaneView::Persp, rect, vp: mul(&proj_m, &view_m), view_m, proj_m, eye, fwd: norm(sub(cam.target, eye)), up,
            px: 2.0 * (cam.fov.to_radians() / 2.0).tan() / rect.3.max(1) as f32, zoom: None, target: cam.target }
    };
    if !quad { return vec![persp((0, 0, w, h))]; }
    QUAD_PANES.iter().map(|&(view, c, r)| {
        let rect = pane_rect(c, r, w, h);
        let Some(k) = view.flat() else { return persp(rect) };
        let f = flats[k];
        let (d, up) = view.dir_up();
        let eye = add(f.target, scale(d, STANDOFF));
        let view_m = look_at(eye, f.target);
        let wpp = 1.0 / (f.zoom.max(1e-4) * sf);   // world per render pixel
        let proj_m = ortho(rect.2 as f32 * wpp / 2.0, rect.3 as f32 * wpp / 2.0, 1.0, 2.0 * STANDOFF + 2000.0);
        PaneCam { view, rect, vp: mul(&proj_m, &view_m), view_m, proj_m, eye, fwd: scale(d, -1.0), up, px: wpp / STANDOFF, zoom: Some(f.zoom), target: f.target }
    }).collect()
}

impl PaneCam {
    /// D4d-2: the ray under a WINDOW point (x, y in the window's pixels) through this pane's camera — Perspective as the
    /// orbit camera casts it (`Cam::ray` in the pane), a flat pane unprojected through its inverse view-projection: a
    /// parallel ray from the standoff.
    pub fn ray(&self, cam: &Cam, x: f32, y: f32) -> ([f32; 3], [f32; 3]) {
        let (rx, ry, rw, rh) = (self.rect.0 as f32, self.rect.1 as f32, self.rect.2.max(1) as f32, self.rect.3.max(1) as f32);
        if self.zoom.is_none() { return cam.ray(x - rx, y - ry, rw, rh); }
        let ndc = [(x - rx) / rw * 2.0 - 1.0, 1.0 - (y - ry) / rh * 2.0];
        let inv = invert(&self.vp);
        let un = |z: f32| { let r = |i: usize| inv[i] * ndc[0] + inv[4 + i] * ndc[1] + inv[8 + i] * z + inv[12 + i]; let w = r(3); [r(0) / w, r(1) / w, r(2) / w] };
        let (a, b) = (un(0.0), un(1.0));
        (a, norm(sub(b, a)))
    }
    /// The pane's screen right and up (unit, world).
    pub fn right(&self) -> [f32; 3] { norm(cross(self.fwd, self.up)) }
}
/// D4d-2: the panes of the window's frame for INPUT — at the window's size in its own pixels (`sf`: its scale factor) —
/// and which one is under (x, y).
pub fn input_panes(cam: &Cam, flats: &[Flat; 3], quad: bool, w: u32, h: u32, sf: f32) -> Vec<PaneCam> { pane_cams(cam, flats, quad, w, h, sf) }
pub fn pane_under(panes: &[PaneCam], quad: bool, x: f32, y: f32, w: u32, h: u32) -> usize {
    let v = if quad { pane_at(x, y, w as f32, h as f32) } else { PaneView::Persp };
    panes.iter().position(|p| p.view == v).unwrap_or(0)
}
/// D4d-2: a flat pane's wheel — MultiView's zoom ABOUT THE CURSOR (zoom × 1.0015^−deltaY; a wheel notch is 100 of
/// deltaY), the world point under the cursor kept under it. `notches` > 0 zooms in.
pub fn flat_zoom(f: &mut Flat, p: &PaneCam, sf: f32, x: f32, y: f32, notches: f32) {
    let (rx, ry, rw, rh) = (p.rect.0 as f32, p.rect.1 as f32, p.rect.2.max(1) as f32, p.rect.3.max(1) as f32);
    let (u, v) = ((x - rx) / rw * 2.0 - 1.0, 1.0 - (y - ry) / rh * 2.0);
    let (right, up) = (p.right(), p.up);
    let at = |zoom: f32| add(scale(right, u * rw / (2.0 * zoom * sf)), scale(up, v * rh / (2.0 * zoom * sf)));
    let before = at(f.zoom);
    f.zoom = (f.zoom * 1.0015f32.powf(100.0 * notches)).clamp(1e-3, 1e5);
    f.target = add(f.target, sub(before, at(f.zoom)));
}
/// D4d-2: a flat pane's right / middle drag — MultiView's pan: the target slides so the world follows the cursor.
pub fn flat_pan(f: &mut Flat, p: &PaneCam, sf: f32, dx: f32, dy: f32) {
    let k = 1.0 / (f.zoom.max(1e-4) * sf);
    f.target = add(f.target, add(scale(p.right(), -dx * k), scale(p.up, dy * k)));
}

/// D4d — the four views' chrome, as the editor's Simulator3D draws it over its canvas, in NDC over the whole w × h
/// target: a 1 px divider between the panes (line-2), and each pane's TITLE CHIP 6 css px in from its corner — 10 px
/// text, 6 / 2 px padding, surface-1 at 80 %, a 1 px border (accent and text-1 on the active pane, line-1 and text-2
/// on the others). Colours LINEAR (the frame is linear until post). Per vertex: x y (NDC) u v (u < 0: a solid fill)
/// r g b a — two triangles per quad.
pub const OVERLAY_FLOATS: usize = 8;
pub fn quad_overlay(w: u32, h: u32, sf: f32, active: PaneView, cell_aspect: f32) -> Vec<f32> {
    let (wf, hf) = (w as f32, h as f32);
    let mut v = Vec::new();
    let mut rect = |x0: f32, y0: f32, x1: f32, y1: f32, uv: [f32; 4], c: [f32; 4]| {
        let (a, b) = ((x0 / wf * 2.0 - 1.0, 1.0 - y0 / hf * 2.0), (x1 / wf * 2.0 - 1.0, 1.0 - y1 / hf * 2.0));
        for (x, y, u, t) in [(a.0, a.1, uv[0], uv[1]), (b.0, a.1, uv[2], uv[1]), (b.0, b.1, uv[2], uv[3]), (a.0, a.1, uv[0], uv[1]), (b.0, b.1, uv[2], uv[3]), (a.0, b.1, uv[0], uv[3])] {
            v.extend_from_slice(&[x, y, u, t, c[0], c[1], c[2], c[3]]);
        }
    };
    // tokens.css, sRGB → linear: line-2 #383838, line-1 #2a2a2a, surface-1 #161616, text-1 #e8e8e8, text-2 #9a9a9a.
    let (line2, line1, surf1) = ([0.0395, 0.0395, 0.0395, 1.0], [0.0232, 0.0232, 0.0232, 1.0], [0.0076, 0.0076, 0.0076, 0.8]);
    let (text1, text2) = ([0.807, 0.807, 0.807, 1.0], [0.323, 0.323, 0.323, 1.0]);
    let solid = [-1.0, 0.0, -1.0, 0.0];
    let px1 = sf.round().max(1.0);
    let (mx, my) = ((wf / 2.0).floor(), (hf / 2.0).floor());
    rect(mx, 0.0, mx + px1, hf, solid, line2);
    rect(0.0, my, wf, my + px1, solid, line2);
    let n = crate::labels::CHARS.chars().count() as f32;
    for &(view, c, r) in &QUAD_PANES {
        let (x, y, _, _) = pane_rect(c, r, w, h);
        let on = view == active;
        // The glyph cell is the atlas's (its line height), sized so its letters read as 10 px text.
        let gh = (13.0 * sf).round();
        let gw = gh * cell_aspect;
        let (pad_x, pad_y) = ((6.0 * sf).round(), (2.0 * sf).round());
        let title = view.title();
        let (cx0, cy0) = (x as f32 + (6.0 * sf).round(), y as f32 + (6.0 * sf).round());
        let (cx1, cy1) = (cx0 + 2.0 * px1 + 2.0 * pad_x + gw * title.chars().count() as f32, cy0 + 2.0 * px1 + 2.0 * pad_y + gh);
        let border = if on { [ACCENT[0], ACCENT[1], ACCENT[2], 1.0] } else { line1 };
        rect(cx0, cy0, cx1, cy1, solid, border);
        rect(cx0 + px1, cy0 + px1, cx1 - px1, cy1 - px1, solid, surf1);
        let mut tx = cx0 + px1 + pad_x;
        let ty = cy0 + px1 + pad_y;
        for ch in title.chars() {
            if let Some(ci) = crate::labels::CHARS.find(ch) {
                rect(tx, ty, tx + gw, ty + gh, [ci as f32 / n, 0.0, (ci + 1) as f32 / n, 1.0], if on { text1 } else { text2 });
            }
            tx += gw;
        }
    }
    v
}

// ── The window's place (E4b) ────────────────────────────────────────────────────────────────────────
//
// The operator puts the 3D view on a screen and sizes it; the next open (this session, after an engine restart,
// or the next day) puts it back. In the ENGINE's own physical pixels end to end — main stores the blob and never
// reads it — because Electron speaks DIPs and winit physical pixels, and converting between them on a mixed-DPI
// rig is exactly the bug that would land a window half off a screen. The engine checks a saved place against the
// monitors that exist NOW (`on_screen`), so an unplugged screen means the default place, never an invisible window.

/// Outer position and inner size in physical pixels, and whether it was maximised (then x / y / w / h are the
/// place it had before, which is where it goes when un-maximised).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place { pub x: i32, pub y: i32, pub w: u32, pub h: u32, pub max: bool }
impl Place {
    pub fn from_json(v: &serde_json::Value) -> Option<Place> {
        let i = |k: &str| v[k].as_f64().filter(|x| x.is_finite());
        let (w, h) = (i("w")?, i("h")?);
        if w < 200.0 || h < 150.0 { return None; }
        Some(Place { x: i("x")? as i32, y: i("y")? as i32, w: w as u32, h: h as u32, max: v["max"].as_bool().unwrap_or(false) })
    }
    pub fn to_json(&self) -> String {
        format!(r#"{{"x":{},"y":{},"w":{},"h":{},"max":{}}}"#, self.x, self.y, self.w, self.h, self.max)
    }
    /// Is enough of it on one of these monitors (x, y, w, h) to grab? Its title strip — the top 40 px of its
    /// middle half — must lie on a screen, or the operator could not move it back.
    pub fn on_screen(&self, monitors: &[(i32, i32, u32, u32)]) -> bool {
        let (cx0, cx1, ty) = (self.x + self.w as i32 / 4, self.x + 3 * self.w as i32 / 4, self.y + 20);
        monitors.iter().any(|&(mx, my, mw, mh)| {
            let (mx1, my1) = (mx + mw as i32, my + mh as i32);
            ty >= my && ty < my1 && cx1 > mx && cx0 < mx1
        })
    }
}

/// The view-projection (WebGPU clip), the unit look direction and the unit screen-up, for an aspect — what the
/// presenter draws with and the floor numbers lay themselves out against.
pub fn camera_frame(cam: &Cam, aspect: f32) -> ([f32; 16], [f32; 3], [f32; 3]) {
    let eye = cam.eye();
    let vp = mul(&perspective(cam.fov, aspect, 0.03, 4000.0), &look_at(eye, cam.target));
    let (_, up) = cam.basis();
    (vp, norm(sub(cam.target, eye)), up)
}

// ── Picking (E4b) ───────────────────────────────────────────────────────────────────────────────────
//
// A click in the engine window SELECTS IN THE EDITOR: the engine finds the fixture under the cursor and tells
// main, which hands it to the editor's own selection (so the inspector, the channel strip, the beams' full
// diagram and this window's highlight all follow from the one selection the editor owns). A ray, not a GPU id
// buffer: a pick happens on a click, never per frame, and a rig is tens to hundreds of fixtures — the ray is
// microseconds and needs no extra pass. As in the editor (CLAUDE.md "a fixture in 3D is picked by its BODY"),
// what is hit is the fixture's BODY, not a 12 mm LED: a light's housing box, a pixel fixture's whole strip — a
// generous tube along its LED line, at least a few pixels wide however far away it is.

/// Distance along the ray to an axis-aligned box (centre c, half-size e), if it is hit in front of the eye.
fn ray_box(o: [f32; 3], d: [f32; 3], c: [f32; 3], e: f32) -> Option<f32> {
    let (mut t0, mut t1) = (f32::NEG_INFINITY, f32::INFINITY);
    for i in 0..3 {
        let (lo, hi) = (c[i] - e - o[i], c[i] + e - o[i]);
        if d[i].abs() < 1e-9 { if lo > 0.0 || hi < 0.0 { return None; } continue; }
        let (a, b) = (lo / d[i], hi / d[i]);
        t0 = t0.max(a.min(b)); t1 = t1.min(a.max(b));
    }
    (t1 >= t0.max(0.0)).then_some(t0.max(0.0))
}
/// The ray's closest approach to segment a–b: (distance along the ray, gap between them).
fn ray_segment(o: [f32; 3], d: [f32; 3], a: [f32; 3], b: [f32; 3]) -> (f32, f32) {
    // d is a unit vector. The unclamped closest points, then the segment parameter clamped to [0, 1] and the
    // ray parameter re-solved for that point (≥ 0: behind the eye is not a hit).
    let u = sub(b, a);
    let cc = dot(u, u);
    let w0 = sub(o, a);
    let (bb, dd, ee) = (dot(d, u), dot(d, w0), dot(u, w0));
    let den = cc - bb * bb;
    let v = if cc < 1e-12 { 0.0 } else if den.abs() < 1e-9 { (ee / cc).clamp(0.0, 1.0) } else { ((ee - bb * dd) / den).clamp(0.0, 1.0) };
    let q = add(a, scale(u, v));
    let s = dot(sub(q, o), d).max(0.0);
    let p = add(o, scale(d, s));
    (s, len(sub(p, q)))
}

/// One primitive of a venue file, for picking: its node matrix and triangles (positions, indices).
pub struct PickPrim { pub local: [f32; 16], pub pos: Vec<[f32; 3]>, pub idx: Vec<u32> }

/// What a click landed on.
#[derive(Debug, PartialEq)]
pub enum Picked { Fixture(String), Model(String) }

fn xform(m: &[f32; 16], p: [f32; 3]) -> [f32; 3] {
    [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]
}
/// Möller–Trumbore: distance along the ray to the triangle, either face.
fn ray_tri(o: [f32; 3], d: [f32; 3], a: [f32; 3], b: [f32; 3], c: [f32; 3]) -> Option<f32> {
    let (e1, e2) = (sub(b, a), sub(c, a));
    let p = cross(d, e2);
    let det = dot(e1, p);
    if det.abs() < 1e-12 { return None; }
    let inv = 1.0 / det;
    let s = sub(o, a);
    let u = dot(s, p) * inv;
    if !(0.0..=1.0).contains(&u) { return None; }
    let q = cross(s, e1);
    let v = dot(d, q) * inv;
    if v < 0.0 || u + v > 1.0 { return None; }
    let t = dot(e2, q) * inv;
    (t > 1e-4).then_some(t)
}
/// The world corners of a screen quad (w × h in its local XY).
fn plane_corners(m: &[f32; 16], w: f32, h: f32) -> [[f32; 3]; 4] {
    [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(|[x, y]| xform(m, [x * w, y * h, 0.0]))
}
/// A screen's four corners as DRAWN from `eye` — a talent card (KC4) stands on its feet and faces the eye (card_matrix;
/// its w × h are the editor's cropped card, so the picture's own aspect is w / h back through the crop), every other
/// screen its centred quad. Picks, the selection outline and "fit" use this, so they follow the card.
fn plane_quad(m: &Model, eye: [f32; 3]) -> [[f32; 3]; 4] {
    match &m.kind {
        ModelKind::Plane { w, h, cutout: true, card: Some(c), .. } => {
            let [l, r, t, b] = c.crop;
            let aspect = (w / h.max(1e-4)) * (1.0 - t - b).max(0.05) / (1.0 - l - r).max(0.05);
            plane_corners(&card_matrix(&m.matrix, c, aspect, eye).0, 1.0, 1.0)
        }
        ModelKind::Plane { w, h, .. } => plane_corners(&m.matrix, *w, *h),
        ModelKind::Glb(_) => [[0.0; 3]; 4],
    }
}

/// What the click landed on: a FIXTURE wherever its body is in the ray (the editor's pick priority — a screen is
/// big and nearly always in front of the LEDs mounted on it, so a model YIELDS to any fixture under the cursor:
/// pickPriority.ts), otherwise the NEAREST venue model or screen triangle.
pub fn pick_any(sc: &Scene, meshes: &HashMap<String, Arc<Vec<PickPrim>>>, o: [f32; 3], d: [f32; 3], px: f32) -> Option<Picked> {
    if let Some(f) = pick(sc, o, d, px) { return Some(Picked::Fixture(f)); }
    let consider = |t: f32, id: &str, best: &mut Option<(f32, String)>| { if best.as_ref().is_none_or(|b| t < b.0) { *best = Some((t, id.to_string())); } };
    let mut found: Option<(f32, String)> = None;
    for m in &sc.models {
        match &m.kind {
            ModelKind::Plane { .. } => {
                let c = plane_quad(m, o);
                for t in [ray_tri(o, d, c[0], c[1], c[2]), ray_tri(o, d, c[0], c[2], c[3])].into_iter().flatten() { consider(t, &m.id, &mut found); }
            }
            ModelKind::Glb(path) => if let Some(prims) = meshes.get(path) {
                for p in prims.iter() {
                    let world = mul(&m.matrix, &p.local);
                    let wp: Vec<[f32; 3]> = p.pos.iter().map(|v| xform(&world, *v)).collect();
                    for tri in p.idx.chunks_exact(3) {
                        let (a, b, c) = (wp[tri[0] as usize], wp[tri[1] as usize], wp[tri[2] as usize]);
                        if let Some(t) = ray_tri(o, d, a, b, c) { consider(t, &m.id, &mut found); }
                    }
                }
            },
        }
    }
    found.map(|(_, id)| Picked::Model(id))
}

/// G1-3c: WHERE a click lands — the nearest point the ray meets on a venue mesh, a screen or a SPLAT SCAN, with the
/// model it is on and whether that is a scan. What the Scan card's tools (pick floor, scale by two points, align to the
/// venue) take from a click in this window: the owner could not pick in the detached view (2026-12-02). A scan is hit
/// by its splats themselves — the nearest one whose centre the ray passes within 2σ of (its largest axis), opaque enough
/// to be a surface (≥ 0.35), inside the model's crop — tested in the scan's own coordinates (the ray brought into them by
/// the inverse matrix; the distance along it is the world's, the map being affine). ~50 ms for 8.6M splats, on a click.
pub fn pick_point(sc: &Scene, meshes: &HashMap<String, Arc<Vec<PickPrim>>>, splats: &HashMap<String, Arc<(crate::splat::SplatSrc, [f32; 3])>>, o: [f32; 3], d: [f32; 3]) -> Option<(String, [f32; 3], bool)> {
    let mut best: Option<(f32, String, bool)> = None;
    let mut consider = |t: f32, id: &str, scan: bool| { if best.as_ref().is_none_or(|b| t < b.0) { best = Some((t, id.to_string(), scan)); } };
    for m in &sc.models {
        match &m.kind {
            ModelKind::Plane { .. } => {
                let c = plane_quad(m, o);
                for t in [ray_tri(o, d, c[0], c[1], c[2]), ray_tri(o, d, c[0], c[2], c[3])].into_iter().flatten() { consider(t, &m.id, false); }
            }
            ModelKind::Glb(path) => if let Some(prims) = meshes.get(path) {
                for p in prims.iter() {
                    let world = mul(&m.matrix, &p.local);
                    let wp: Vec<[f32; 3]> = p.pos.iter().map(|v| xform(&world, *v)).collect();
                    for tri in p.idx.chunks_exact(3) {
                        if let Some(t) = ray_tri(o, d, wp[tri[0] as usize], wp[tri[1] as usize], wp[tri[2] as usize]) { consider(t, &m.id, false); }
                    }
                }
            },
        }
    }
    for m in &sc.splats {
        let Some(f) = splats.get(&m.path) else { continue };
        let hit = match &f.0 { crate::splat::SplatSrc::Mem(t) => pick_splat(t.leaves(), &m.matrix, m.crop, o, d), crate::splat::SplatSrc::File(sf) => pick_splat_file(sf, &m.matrix, m.crop, o, d) };
        if let Some(t) = hit { consider(t, &m.id, true); }
    }
    best.map(|(t, id, scan)| (id, [o[0] + t * d[0], o[1] + t * d[1], o[2] + t * d[2]], scan))
}

/// G3-3: `pick_splat` for a STREAMED scan — the capture is not in memory, so the LEAVES whose bounds the ray crosses are
/// read from the cache (a few MB from the OS's file cache) and searched; the nearest hit of any of them.
pub fn pick_splat_file(sf: &crate::splat::SplatFile, world: &[f32; 16], crop: Option<([f32; 3], [f32; 3])>, o: [f32; 3], d: [f32; 3]) -> Option<f32> {
    let inv = invert(world);
    let ol = xform(&inv, o);
    let dl = [inv[0] * d[0] + inv[4] * d[1] + inv[8] * d[2], inv[1] * d[0] + inv[5] * d[1] + inv[9] * d[2], inv[2] * d[0] + inv[6] * d[1] + inv[10] * d[2]];
    let mut fh = sf.reader().ok()?;
    let mut best: Option<f32> = None;
    for (i, n) in sf.nodes.iter().enumerate().skip(sf.leaf_node as usize) {
        // The ray against the leaf's centre bounds, grown by 5 % of its size + 5 cm (a splat reaches past its centre).
        let g = 0.05 + 0.05 * (0..3).map(|k| n.hi[k] - n.lo[k]).fold(0.0f32, f32::max);
        let (mut t0, mut t1) = (0.0f32, f32::INFINITY);
        for k in 0..3 {
            let (lo, hi) = (n.lo[k] - g, n.hi[k] + g);
            if dl[k].abs() < 1e-12 { if ol[k] < lo || ol[k] > hi { t0 = f32::INFINITY; } continue; }
            let (a, b) = ((lo - ol[k]) / dl[k], (hi - ol[k]) / dl[k]);
            t0 = t0.max(a.min(b)); t1 = t1.min(a.max(b));
        }
        if t0 > t1 || best.is_some_and(|b| t0 > b) { continue; }
        let Ok((g, _)) = sf.read_node(&mut fh, i as u32) else { continue };
        if let Some(t) = pick_splat(&g, world, crop, o, d) { if best.is_none_or(|b| t < b) { best = Some(t); } }
    }
    best
}

/// The distance along a WORLD ray to the nearest surface splat of a packed scan (splat.rs pack: position, opacity, the
/// covariance's xx xy xz yy yz zz) placed by `world`. None: the ray meets none.
pub fn pick_splat(packed: &[u8], world: &[f32; 16], crop: Option<([f32; 3], [f32; 3])>, o: [f32; 3], d: [f32; 3]) -> Option<f32> {
    let inv = invert(world);
    let ol = xform(&inv, o);
    let dl = [inv[0] * d[0] + inv[4] * d[1] + inv[8] * d[2], inv[1] * d[0] + inv[5] * d[1] + inv[9] * d[2], inv[2] * d[0] + inv[6] * d[1] + inv[10] * d[2]];
    let dd = dot(dl, dl);
    if dd < 1e-20 { return None; }
    let f = |b: &[u8], k: usize| f32::from_le_bytes([b[k], b[k + 1], b[k + 2], b[k + 3]]);
    let mut best = f32::INFINITY;
    for s in packed.chunks_exact(crate::splat::SPLAT_BYTES as usize) {
        if f(s, 12) < 0.35 { continue; }
        let p = [f(s, 0), f(s, 4), f(s, 8)];
        if let Some((lo, hi)) = crop { if (0..3).any(|k| p[k] < lo[k] || p[k] > hi[k]) { continue; } }
        let v = sub(p, ol);
        let t = dot(v, dl) / dd;
        if t <= 0.0 || t >= best { continue; }
        let r2 = 4.0 * f(s, 16).max(f(s, 28)).max(f(s, 36));
        if dot(v, v) - t * t * dd < r2 { best = t; }
    }
    best.is_finite().then_some(best)
}

/// G1-3d: the drag handle under a ray — the nearest whose ball (a little larger than the drawn handle, so it is easy to
/// grab) the ray meets.
pub fn pick_handle(sc: &Scene, o: [f32; 3], d: [f32; 3]) -> Option<String> {
    let dd = dot(d, d).max(1e-12);
    let mut best: Option<(f32, &str)> = None;
    for h in &sc.handles {
        let v = sub(h.at, o);
        let t = dot(v, d) / dd;
        if t <= 0.0 { continue; }
        let r = h.r * 2.0;
        if dot(v, v) - t * t * dd <= r * r && best.is_none_or(|b| t < b.0) { best = Some((t, &h.id)); }
    }
    best.map(|(_, id)| id.to_string())
}

/// A model's world bounds (min, max) — its outline when selected.
pub fn model_bounds(m: &Model, meshes: &HashMap<String, Arc<Vec<PickPrim>>>, eye: [f32; 3]) -> Option<([f32; 3], [f32; 3])> {
    let mut lo = [f32::INFINITY; 3];
    let mut hi = [f32::NEG_INFINITY; 3];
    let mut add_pt = |p: [f32; 3]| for i in 0..3 { lo[i] = lo[i].min(p[i]); hi[i] = hi[i].max(p[i]); };
    match &m.kind {
        ModelKind::Plane { .. } => for c in plane_quad(m, eye) { add_pt(c); },
        ModelKind::Glb(path) => {
            for p in meshes.get(path)?.iter() {
                let world = mul(&m.matrix, &p.local);
                for v in &p.pos { add_pt(xform(&world, *v)); }
            }
        }
    }
    lo[0].is_finite().then_some((lo, hi))
}

/// The fixture under the cursor: the NEAREST body the ray meets. `px` is world units per pixel at 1 m (the
/// presenter's own figure), so a strip stays pickable — HALF_PX pixels either side — however far away it is.
pub fn pick(sc: &Scene, o: [f32; 3], d: [f32; 3], px: f32) -> Option<String> {
    const HOUSING: f32 = 0.15;     // a head with no body (unresolved profile) is drawn as a 0.3 m box
    const STRIP: f32 = 0.03;       // a strip's body: 3 cm either side of its LED line…
    const HALF_PX: f32 = 6.0;      // …or six pixels, whichever is wider at that distance
    let mut best: Option<(f32, &str)> = None;
    for l in &sc.lights {
        if l.id.is_empty() { continue; }
        // MoverBodies: the BASE is the click target (a tilted head is a moving target; the base never moves).
        let (c, e) = l.body.map_or((l.pos, HOUSING), |b| (b.root, 0.5 * b.base[0].max(b.base[1]).max(b.base[2])));
        if let Some(t) = ray_box(o, d, c, e) { if best.is_none_or(|b| t < b.0) { best = Some((t, &l.id)); } }
    }
    for f in &sc.leds {
        let pts: Vec<[f32; 3]> = f.pos.chunks_exact(3).map(|p| [p[0], p[1], p[2]]).collect();
        let segs: Vec<([f32; 3], [f32; 3])> = if pts.len() == 1 { vec![(pts[0], pts[0])] } else { pts.windows(2).map(|w| (w[0], w[1])).collect() };
        for (a, b) in segs {
            let (t, gap) = ray_segment(o, d, a, b);
            if gap <= STRIP.max(t * px * HALF_PX) && best.is_none_or(|bb| t < bb.0) { best = Some((t, &f.id)); }
        }
    }
    best.map(|(_, id)| id.to_string())
}

// ── What the render thread publishes and the presenter reads ─────────────────────────────────────────

#[derive(Default)]
pub struct Shared {
    /// The scene, with a version (a new message replaces it).
    pub scene: Option<(u64, Arc<Scene>)>,
    /// The composed LED buffer (RGBA per LED, document order), its generation, and each pixel fixture's
    /// first LED in it — the same offsets the packer walks (pack.rs).
    pub colors: Option<(u64, Arc<Vec<u8>>, Arc<HashMap<String, usize>>)>,
    /// surface id → (generation, picture), for the screens.
    pub pictures: HashMap<String, (u64, Arc<Picture>)>,
    /// E4b: what every light is doing this tick (lightpack Head::resolve), by fixture id.
    pub beams: Arc<HashMap<String, crate::lightpack::Beam>>,
    /// O2-5: bumped when `beams` is replaced with something different — the presenter's change key reads it.
    pub beams_gen: u64,
    pub cam: Cam,
    /// Bumped when the camera is set from OUTSIDE the window (the host's "open here"), not by its mouse.
    pub cam_set: u64,
    /// E4b: where the operator last had the window, as main saved it (machine prefs) — None: the default.
    pub place: Option<Place>,
    /// E4b: the gizmo handle under the cursor (drawn hot), and the drag in progress (its offset drawn here).
    pub hover_axis: Option<usize>,
    /// E4b: every loaded venue file's triangles (CPU), for picking a model with a click — published by the
    /// presenter when it loads a file, keyed by its path.
    pub meshes: HashMap<String, Arc<Vec<PickPrim>>>,
    /// G1-3c: every loaded splat cache's GPU form (CPU copy, shared with the presenter — not duplicated), keyed by its
    /// path, so a click in this window can find the POINT on a scan (pick_point): the Scan card's tools pick here too.
    pub splats: HashMap<String, Arc<(crate::splat::SplatSrc, [f32; 3])>>,
    pub drag: Option<crate::gizmo::Drag>,
    /// D4d: the four views' flat cameras (Top, Front, Right — `PaneView::flat`), engine-owned: framed on the venue when
    /// the four views open, and moved by their own panes' mouse.
    pub flats: [Flat; 3],
    /// D4d-2: the ACTIVE pane of the four views (the last clicked — Rhino's; its title chip in the accent).
    pub active: PaneView,
    /// R2-2: a request to save the window's next frame as a PNG (the host's id, the path) — answered `view3dSaved`.
    pub save: Option<(u64, String)>,
}

// ── Math (column-major, three.js / WGSL order) ──────────────────────────────────────────────────────

const IDENT: [f32; 16] = [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];
fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn add(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn scale(a: [f32; 3], s: f32) -> [f32; 3] { [a[0] * s, a[1] * s, a[2] * s] }
fn dot(a: [f32; 3], b: [f32; 3]) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn len(a: [f32; 3]) -> f32 { dot(a, a).sqrt() }
fn norm(a: [f32; 3]) -> [f32; 3] { let l = len(a); if l > 1e-9 { scale(a, 1.0 / l) } else { [0.0, 0.0, 1.0] } }
fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
pub fn mul(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] {
    let mut r = [0f32; 16];
    for c in 0..4 { for rr in 0..4 { r[c * 4 + rr] = (0..4).map(|k| a[k * 4 + rr] * b[c * 4 + k]).sum(); } }
    r
}
fn look_at(eye: [f32; 3], target: [f32; 3]) -> [f32; 16] {
    let f = norm(sub(target, eye));
    let mut up = [0.0, 1.0, 0.0];
    if dot(f, up).abs() > 0.999 { up = [0.0, 0.0, -1.0]; }
    let s = norm(cross(f, up));
    let u = cross(s, f);
    [s[0], u[0], -f[0], 0., s[1], u[1], -f[1], 0., s[2], u[2], -f[2], 0., -dot(s, eye), -dot(u, eye), dot(f, eye), 1.]
}
/// WebGPU clip space: z in [0, 1].
fn perspective(fov_y_deg: f32, aspect: f32, near: f32, far: f32) -> [f32; 16] {
    let f = 1.0 / (fov_y_deg.to_radians() / 2.0).tan();
    let nf = 1.0 / (near - far);
    [f / aspect, 0., 0., 0., 0., f, 0., 0., 0., 0., far * nf, -1., 0., 0., near * far * nf, 0.]
}
/// The normal matrix (inverse-transpose of the upper 3×3), as a 4×4 for the uniform.
fn normal_matrix(m: &[f32; 16]) -> [f32; 16] {
    let a = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
    let det = a[0] * (a[4] * a[8] - a[5] * a[7]) - a[3] * (a[1] * a[8] - a[2] * a[7]) + a[6] * (a[1] * a[5] - a[2] * a[4]);
    if det.abs() < 1e-12 { return IDENT; }
    let i = 1.0 / det;
    // inverse (column-major), then transposed
    let inv = [
        (a[4] * a[8] - a[5] * a[7]) * i, (a[2] * a[7] - a[1] * a[8]) * i, (a[1] * a[5] - a[2] * a[4]) * i,
        (a[5] * a[6] - a[3] * a[8]) * i, (a[0] * a[8] - a[2] * a[6]) * i, (a[2] * a[3] - a[0] * a[5]) * i,
        (a[3] * a[7] - a[4] * a[6]) * i, (a[1] * a[6] - a[0] * a[7]) * i, (a[0] * a[4] - a[1] * a[3]) * i,
    ];
    [inv[0], inv[3], inv[6], 0., inv[1], inv[4], inv[7], 0., inv[2], inv[5], inv[8], 0., 0., 0., 0., 1.]
}
fn bytes(v: &[f32]) -> Vec<u8> { v.iter().flat_map(|x| x.to_le_bytes()).collect() }

// ── glTF, loaded off the presenter thread ───────────────────────────────────────────────────────────

/// `slot`: this primitive's index among the file's three.js MESHES (see `Content`).
/// `maps` (E6i step 4): the images of its base-colour, emissive, metallic-roughness, occlusion and normal textures.
/// `extra` (E6i step 4d): per vertex, COLOR_0 (RGBA, linear, normalised as the GPU normalises it; white where the file
/// has none) then TANGENT (xyzw; (1, 0, 0, 1) where none) — 8 floats a vertex.
/// `pbr` (D2b-1): the material's metallicFactor, roughnessFactor and emissiveFactor (rgb, linear) — GLTFLoader's
/// MeshStandardMaterial metalness / roughness / emissive, glTF's defaults (1, 1, black) where the file says nothing.
/// `alpha` (D3b-1): glTF's alphaMode (0 OPAQUE, 1 MASK, 2 BLEND), alphaCutoff (0.5 by default) and doubleSided —
/// GLTFLoader's transparent / alphaTest / side.
/// `xf` (P1, plans/engine-p-pbr-hdri.md): each map's KHR_texture_transform as an affine (uv_xf), in `maps`' order;
/// `nmao`: the normal map's scale and the occlusion map's strength.
/// `tm` (T1, plans/engine-t-transmission.md): KHR_materials_transmission / _ior / _volume — transmission factor, ior,
/// thickness factor (0: thin-walled), attenuation distance (0: none — glTF's +∞), attenuation colour (rgb), 0;
/// `tmaps` their transmission (R) and thickness (G) maps, whose transforms are `xf[5]` and `xf[6]`.
pub(crate) struct CpuPrim { pub(crate) local: [f32; 16], pub(crate) verts: Vec<f32>, pub(crate) idx: Vec<u32>, pub(crate) color: [f32; 4], pub(crate) image: Option<usize>, pub(crate) unlit: bool, pub(crate) slot: usize, pub(crate) maps: [Option<usize>; 5], pub(crate) extra: Vec<f32>, pub(crate) pbr: [f32; 5], pub(crate) alpha: (u8, f32, bool), pub(crate) xf: [[f32; 6]; 7], pub(crate) nmao: [f32; 2], pub(crate) tm: [f32; 8], pub(crate) tmaps: [Option<usize>; 2] }
pub(crate) struct CpuGlb { pub(crate) prims: Vec<CpuPrim>, pub(crate) images: Vec<(u32, u32, Vec<u8>)> }

/// P1: one texture slot — its image, its UV set, and its KHR_texture_transform (offset, rotation, scale, UV-set override).
type MapSlot = Option<(usize, u32, Option<([f32; 2], f32, [f32; 2], Option<u32>)>)>;
fn info_slot(i: Option<gltf::texture::Info>) -> MapSlot {
    i.map(|i| (i.texture().source().index(), i.tex_coord(), i.texture_transform().map(|t| (t.offset(), t.rotation(), t.scale(), t.tex_coord()))))
}
/// The normal and occlusion slots carry the extension as raw JSON (gltf 1.4 types it on plain Info only).
fn raw_xf(v: Option<&gltf::json::Value>) -> Option<([f32; 2], f32, [f32; 2], Option<u32>)> {
    let v = v?;
    let f2 = |k: &str, d: [f32; 2]| v.get(k).and_then(|a| a.as_array()).filter(|a| a.len() == 2)
        .map(|a| [a[0].as_f64().unwrap_or(d[0] as f64) as f32, a[1].as_f64().unwrap_or(d[1] as f64) as f32]).unwrap_or(d);
    Some((f2("offset", [0.0; 2]), v.get("rotation").and_then(|x| x.as_f64()).unwrap_or(0.0) as f32, f2("scale", [1.0; 2]), v.get("texCoord").and_then(|x| x.as_u64()).map(|x| x as u32)))
}
/// P1: a UV transform as u' = a·u + b·v + c, v' = d·u + e·v + f. THREE's order (GLTFLoader sets offset / rotation /
/// repeat, Matrix3.setUvTransform: rotate, then scale, then offset) — the browser renderer draws the same project, so
/// the engine matches it; the same as the spec's T·R·S wherever the scale is uniform.
const XF_ID: [f32; 6] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
/// A slot's image and transform. A map on another UV set (TEXCOORD_1 — a baked AO's usual set) is LEFT OUT: the vertex
/// carries TEXCOORD_0 only, and read through the wrong UVs it would be noise.
fn slot_map(s: MapSlot, what: &str) -> (Option<usize>, [f32; 6]) {
    let Some((img, tc, t)) = s else { return (None, XF_ID) };
    let tc = t.and_then(|t| t.3).unwrap_or(tc);
    if tc != 0 { eprintln!("artlux-engine: 3D view: a {what} map on TEXCOORD_{tc} is left out (the 3D view reads TEXCOORD_0)"); return (None, XF_ID); }
    let xf = t.map_or(XF_ID, |(o, r, sc, _)| { let (sn, cs) = r.sin_cos(); [sc[0] * cs, sc[0] * sn, o[0], -sc[1] * sn, sc[1] * cs, o[1]] });
    (Some(img), xf)
}
/// P1: an object's map block after Obj's material block — nm (normal scale, occlusion strength, has a normal map, has
/// an occlusion map), T1: tm (transmission, ior, thickness, attenuation distance) and ta (attenuation colour, the maps it
/// has: 1 transmission + 2 thickness), then each map's transform as two rows (a, b, c, 0), (d, e, f, 0), in `maps`' order
/// and then the transmission and thickness maps'.
const EXT_FLOATS: usize = 12 + 7 * 8;
fn obj_ext(nm: [f32; 4], tm: [f32; 4], ta: [f32; 4], xf: &[[f32; 6]; 7]) -> [f32; EXT_FLOATS] {
    let mut v = [0f32; EXT_FLOATS];
    v[..4].copy_from_slice(&nm);
    v[4..8].copy_from_slice(&tm);
    v[8..12].copy_from_slice(&ta);
    for (k, x) in xf.iter().enumerate() { let o = 12 + k * 8; v[o..o + 3].copy_from_slice(&x[..3]); v[o + 4..o + 7].copy_from_slice(&x[3..]); }
    v
}
/// T1: a material that is not transmissive — ior 1.5 (F0 0.04, glTF's default and every material's before T1).
const TM_NONE: [f32; 4] = [0.0, 1.5, 0.0, 0.0];
/// T1: a prim's (tm, ta) block of obj_ext.
fn tm_block(p: &GpuPrim) -> ([f32; 4], [f32; 4]) {
    ([p.tm[0], p.tm[1], p.tm[2], p.tm[3]], [p.tm[4], p.tm[5], p.tm[6], p.tmaps[0].is_some() as u32 as f32 + 2.0 * p.tmaps[1].is_some() as u32 as f32])
}
/// T3: real glass's shadow tint PER CROSSING (rgba8, alpha 255) — what a shadow ray keeps each time it passes one of its
/// surfaces, order-free (a ray query reports its candidates in no order, so the stretch inside cannot be paired): (1 − F0)
/// × the transmitted colour (transmission × the base colour — its texture's mean) — for a VOLUME the square root of that ×
/// Beer over its thickness hint (thicknessFactor × the placement's scale, the spec's rasteriser hint), two crossings making
/// the whole; a thin sheet's single crossing the whole.
fn glass_tint(p: &GpuPrim, world: &[f32; 16]) -> u32 {
    let ior = if p.tm[1] > 0.0 { p.tm[1] } else { 1.5 };
    let f0 = ((ior - 1.0) / (ior + 1.0)).powi(2);
    let scale = det3(world).abs().cbrt();
    let t = p.tm[0].clamp(0.0, 1.0);
    let c: [f32; 3] = std::array::from_fn(|k| {
        let tr = t * p.albedo[k];
        let v = if p.tm[2] > 0.0 {
            let beer = if p.tm[3] > 0.0 { p.tm[4 + k].max(1e-4).powf(p.tm[2] * scale / p.tm[3]) } else { 1.0 };
            (tr * beer).max(0.0).sqrt()
        } else { tr };
        ((1.0 - f0) * v).clamp(0.0, 1.0)
    });
    let b = |x: f32| (x * 255.0).round() as u32;
    b(c[0]) | b(c[1]) << 8 | b(c[2]) << 16 | 255 << 24
}
/// What is not a glTF material (pictures, the floor, labels): no maps, identity transforms.
fn ext_none() -> [f32; EXT_FLOATS] { obj_ext([1.0, 1.0, 0.0, 0.0], TM_NONE, [1.0, 1.0, 1.0, 0.0], &[XF_ID; 7]) }
/// P2: one row of the ray hits' material table (RT_WGSL's RtMat) — base colour, emission (× strength), (metal, rough,
/// normal scale, occlusion strength), the map slots (base, emissive, MR, occlusion | normal: `t0` + the file's image, 0
/// none — a map on another UV set is already none), then the five KHR_texture_transforms as obj_ext packs them.
/// T1: tex2 = (normal, transmission, thickness, 0) slots; then tm and ta (obj_ext's) and the seven transforms.
const RTM_BYTES: usize = 336;
fn rtm_row(p: &GpuPrim, t0: u32) -> [u8; RTM_BYTES] {
    let slot = |m: Option<usize>| m.map_or(0u32, |i| t0 + i as u32);
    let (tm, ta) = tm_block(p);
    let ext = obj_ext([0.0; 4], tm, ta, &p.xf);
    let mut f: Vec<f32> = Vec::with_capacity(RTM_BYTES / 4);
    f.extend_from_slice(&p.color);
    f.extend_from_slice(&[p.pbr[2], p.pbr[3], p.pbr[4], 0.0]);
    f.extend_from_slice(&[p.pbr[0], p.pbr[1], p.nmao[0], p.nmao[1]]);
    for u in [slot(p.image), slot(p.maps[1]), slot(p.maps[2]), slot(p.maps[3]), slot(p.maps[4]), slot(p.tmaps[0]), slot(p.tmaps[1]), 0] { f.push(f32::from_bits(u)); }
    f.extend_from_slice(&ext[4..]);
    let mut out = [0u8; RTM_BYTES];
    for (k, x) in f.iter().enumerate() { out[k * 4..k * 4 + 4].copy_from_slice(&x.to_le_bytes()); }
    out
}

fn node_matrix(n: &gltf::Node) -> [f32; 16] {
    let m = n.transform().matrix();
    let mut r = [0f32; 16];
    for c in 0..4 { for rr in 0..4 { r[c * 4 + rr] = m[c][rr]; } }
    r
}

/// P3 (found testing with three's own example models — BoomBox.glb) — `gltf::import`, plus EXT_texture_webp. gltf 1.4
/// knows neither the extension nor WebP: a texture whose only image is the extension's has no `source` (the parse
/// refuses the file), the file lists the extension as REQUIRED (refused again), and its images are decoded as PNG or
/// JPEG only. So: the JSON's webp-only textures get the extension's image as their source, the extension leaves the
/// required list, and WebP images are decoded here (the `image` crate's webp); every other image as gltf decodes it.
/// A texture with both keeps its own source (the PNG / JPEG fallback the extension asks a loader to offer).
fn import_gltf(path: &str) -> Result<(gltf::Document, Vec<gltf::buffer::Data>, Vec<gltf::image::Data>), String> {
    let err = |e: &dyn std::fmt::Display| format!("{path}: {e}");
    let bytes = std::fs::read(path).map_err(|e| err(&e))?;
    let (json_bytes, blob) = if bytes.starts_with(b"glTF") {
        let g = gltf::binary::Glb::from_slice(&bytes).map_err(|e| err(&e))?;
        (g.json.into_owned(), g.bin.map(|b| b.into_owned()))
    } else { (bytes, None) };
    let mut json: serde_json::Value = serde_json::from_slice(&json_bytes).map_err(|e| err(&e))?;
    if let Some(ts) = json.get_mut("textures").and_then(|t| t.as_array_mut()) {
        for t in ts {
            if t.get("source").is_none() {
                if let Some(s) = t.pointer("/extensions/EXT_texture_webp/source").and_then(|s| s.as_u64()) { t["source"] = s.into(); }
            }
        }
    }
    if let Some(r) = json.get_mut("extensionsRequired").and_then(|r| r.as_array_mut()) { r.retain(|e| e != "EXT_texture_webp"); }
    let doc = gltf::Gltf::from_slice(&serde_json::to_vec(&json).map_err(|e| err(&e))?).map_err(|e| err(&e))?.document;
    let base = std::path::Path::new(path).parent();
    let buffers = gltf::import_buffers(&doc, base, blob).map_err(|e| err(&e))?;
    let mut images = Vec::new();
    for im in doc.images() {
        let encoded: Option<Vec<u8>> = match im.source() {
            gltf::image::Source::View { view, mime_type } if mime_type == "image/webp" => {
                let b = &buffers[view.buffer().index()].0;
                Some(b.get(view.offset()..view.offset() + view.length()).ok_or_else(|| format!("{path}: image {} is past its buffer", im.index()))?.to_vec())
            }
            gltf::image::Source::Uri { uri, mime_type } if mime_type == Some("image/webp") || uri.starts_with("data:image/webp") || uri.to_ascii_lowercase().ends_with(".webp") => {
                use base64::Engine;
                Some(match uri.strip_prefix("data:").and_then(|d| d.split_once(";base64,")) {
                    Some((_, b64)) => base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| err(&e))?,
                    None => std::fs::read(base.unwrap_or(std::path::Path::new(".")).join(uri)).map_err(|e| err(&e))?,
                })
            }
            _ => None,
        };
        images.push(match encoded {
            Some(b) => {
                let rgba = image::load_from_memory_with_format(&b, image::ImageFormat::WebP).map_err(|e| err(&e))?.to_rgba8();
                gltf::image::Data { width: rgba.width(), height: rgba.height(), format: gltf::image::Format::R8G8B8A8, pixels: rgba.into_raw() }
            }
            None => gltf::image::Data::from_source(im.source(), base, &buffers).map_err(|e| err(&e))?,
        });
    }
    Ok((doc, buffers, images))
}

pub(crate) fn load_glb(path: &str) -> Result<CpuGlb, String> {
    let (doc, buffers, images) = import_gltf(path)?;
    let mut prims = Vec::new();
    let scene = doc.default_scene().or_else(|| doc.scenes().next()).ok_or("no scene")?;
    // Three.js's GLTFLoader turns every TRIANGLES / STRIP / FAN primitive into one Mesh (points and lines
    // become Points / Line objects, which are not meshes), node by node, a node's own primitives before
    // its children — which is what three's pre-order traverse then visits. `slots` counts exactly those,
    // so `CpuPrim::slot` is the index the host's `Content::mesh` is written against.
    fn walk(n: gltf::Node, parent: [f32; 16], buffers: &[gltf::buffer::Data], out: &mut Vec<CpuPrim>, slots: &mut usize) {
        use gltf::mesh::Mode;
        let world = mul(&parent, &node_matrix(&n));
        if let Some(mesh) = n.mesh() {
            for p in mesh.primitives() {
                let mode = p.mode();
                if !matches!(mode, Mode::Triangles | Mode::TriangleStrip | Mode::TriangleFan) { continue; }
                let slot = *slots;
                *slots += 1;
                let r = p.reader(|b| Some(&buffers[b.index()]));
                let Some(pos) = r.read_positions() else { continue };
                let pos: Vec<[f32; 3]> = pos.collect();
                let raw: Vec<u32> = match r.read_indices() { Some(i) => i.into_u32().collect(), None => (0..pos.len() as u32).collect() };
                // Strips and fans, as plain triangles (winding is irrelevant: nothing here culls).
                let idx: Vec<u32> = match mode {
                    Mode::TriangleStrip => raw.windows(3).flat_map(|w| [w[0], w[1], w[2]]).collect(),
                    Mode::TriangleFan => (1..raw.len().saturating_sub(1)).flat_map(|i| [raw[0], raw[i], raw[i + 1]]).collect(),
                    _ => raw,
                };
                let nrm: Vec<[f32; 3]> = match r.read_normals() {
                    Some(n) => n.collect(),
                    None => {
                        // Smooth normals from the faces (a GLB without normals is rare; flat would need
                        // un-indexing every vertex).
                        let mut acc = vec![[0f32; 3]; pos.len()];
                        for t in idx.chunks_exact(3) {
                            let (a, b, c) = (pos[t[0] as usize], pos[t[1] as usize], pos[t[2] as usize]);
                            let fnrm = cross(sub(b, a), sub(c, a));
                            for &k in t { acc[k as usize] = add(acc[k as usize], fnrm); }
                        }
                        acc.into_iter().map(norm).collect()
                    }
                };
                let uv: Vec<[f32; 2]> = r.read_tex_coords(0).map(|t| t.into_f32().collect()).unwrap_or_else(|| vec![[0.0, 0.0]; pos.len()]);
                let mut verts = Vec::with_capacity(pos.len() * 8);
                for i in 0..pos.len() {
                    let n = nrm.get(i).copied().unwrap_or([0.0, 1.0, 0.0]);
                    let t = uv.get(i).copied().unwrap_or([0.0, 0.0]);
                    verts.extend_from_slice(&[pos[i][0], pos[i][1], pos[i][2], n[0], n[1], n[2], t[0], t[1]]);
                }
                let cols: Option<Vec<[f32; 4]>> = r.read_colors(0).map(|c| c.into_rgba_f32().collect());
                let tans: Option<Vec<[f32; 4]>> = r.read_tangents().map(|t| t.collect());
                let mut extra = Vec::with_capacity(pos.len() * 8);
                for i in 0..pos.len() {
                    extra.extend_from_slice(&cols.as_ref().and_then(|c| c.get(i).copied()).unwrap_or([1.0; 4]));
                    extra.extend_from_slice(&tans.as_ref().and_then(|t| t.get(i).copied()).unwrap_or([1.0, 0.0, 0.0, 1.0]));
                }
                let mat = p.material();
                let pbr = mat.pbr_metallic_roughness();
                // P1: KHR_materials_emissive_strength scales the emissive factor (three: emissiveIntensity).
                let es = mat.emissive_strength().unwrap_or(1.0);
                let em = mat.emissive_factor().map(|c| c * es);
                let (m0, x0) = slot_map(info_slot(pbr.base_color_texture()), "base colour");
                let (m1, x1) = slot_map(info_slot(mat.emissive_texture()), "emissive");
                let (m2, x2) = slot_map(info_slot(pbr.metallic_roughness_texture()), "metallic-roughness");
                let (m3, x3) = slot_map(mat.occlusion_texture().map(|t| (t.texture().source().index(), t.tex_coord(), raw_xf(t.extension_value("KHR_texture_transform")))), "occlusion");
                let (m4, x4) = slot_map(mat.normal_texture().map(|t| (t.texture().source().index(), t.tex_coord(), raw_xf(t.extension_value("KHR_texture_transform")))), "normal");
                let nmao = [mat.normal_texture().map_or(1.0, |t| t.scale()), mat.occlusion_texture().map_or(1.0, |t| t.strength())];
                // T1: KHR_materials_transmission / _ior / _volume, as GLTFLoader reads them into MeshPhysicalMaterial
                // (transmission, ior, thickness, attenuationDistance — +∞ by default, kept as 0 — and attenuationColor).
                let tr = mat.transmission();
                let vo = mat.volume();
                let (m5, x5) = slot_map(info_slot(tr.as_ref().and_then(|t| t.transmission_texture())), "transmission");
                let (m6, x6) = slot_map(info_slot(vo.as_ref().and_then(|v| v.thickness_texture())), "thickness");
                let ad = vo.as_ref().map_or(0.0, |v| v.attenuation_distance());
                let ac = vo.as_ref().map_or([1.0; 3], |v| v.attenuation_color());
                let tm = [tr.as_ref().map_or(0.0, |t| t.transmission_factor()), mat.ior().unwrap_or(1.5), vo.as_ref().map_or(0.0, |v| v.thickness_factor()),
                          if ad.is_finite() && ad > 0.0 { ad } else { 0.0 }, ac[0], ac[1], ac[2], 0.0];
                out.push(CpuPrim {
                    xf: [x0, x1, x2, x3, x4, x5, x6], nmao, tm, tmaps: [m5, m6],
                    extra, pbr: [pbr.metallic_factor(), pbr.roughness_factor(), em[0], em[1], em[2]],
                    alpha: (match mat.alpha_mode() { gltf::material::AlphaMode::Opaque => 0, gltf::material::AlphaMode::Mask => 1, gltf::material::AlphaMode::Blend => 2 },
                            mat.alpha_cutoff().unwrap_or(0.5), mat.double_sided()),
                    local: world, verts, idx, color: pbr.base_color_factor(),
                    image: m0,
                    unlit: mat.unlit(), slot,
                    maps: [m0, m1, m2, m3, m4],
                });
            }
        }
        for c in n.children() { walk(c, world, buffers, out, slots); }
    }
    let mut slots = 0usize;
    for n in scene.nodes() { walk(n, IDENT, &buffers, &mut prims, &mut slots); }
    let images = images.into_iter().map(|im| {
        let px = im.width as usize * im.height as usize;
        let rgba = match im.format {
            gltf::image::Format::R8G8B8A8 => im.pixels,
            gltf::image::Format::R8G8B8 => im.pixels.chunks_exact(3).flat_map(|c| [c[0], c[1], c[2], 255]).collect(),
            gltf::image::Format::R8 => im.pixels.iter().flat_map(|&v| [v, v, v, 255]).collect(),
            gltf::image::Format::R8G8 => im.pixels.chunks_exact(2).flat_map(|c| [c[0], c[0], c[0], c[1]]).collect(),
            _ => vec![200u8; px * 4],   // 16-bit / float textures: a neutral grey rather than a refusal
        };
        (im.width, im.height, rgba)
    }).collect();
    Ok(CpuGlb { prims, images })
}

// ── The presenter ───────────────────────────────────────────────────────────────────────────────────

// D1 (plans/engine-optimisation-and-deferred-3d.md §4.5): the scene shader is three texts — the head, the LIGHTS
// (spots, shadows, the surface's shading) and the tail — so the deferred lighting pass (`deferred_wgsl`) shades with
// the SAME text the forward pass does, not a copy that drifts.
/// R1-3: on a ray-tracing device every module that holds LIGHTS_WGSL also holds the ray core (RT_CORE_WGSL — the TLAS and
/// `spot_ray`, which `spot_shadow` traces), opened by `enable wgpu_ray_query;`; elsewhere its stub.
fn rt_prefix(rt: bool) -> &'static str { if rt { "enable wgpu_ray_query;\n" } else { "" } }
fn rt_core(rt: bool) -> &'static str { if rt { RT_CORE_WGSL } else { RT_CORE_STUB_WGSL } }
fn scene_wgsl(rt: bool) -> String { format!("{}{CAM_WGSL}{SHADER_HEAD}{LIGHTS_WGSL}{}{}{CLUSTER_WGSL}{SHADER_TAIL}", rt_prefix(rt), rt_core(rt), if rt { SUN_WGSL } else { SUN_STUB_WGSL }) }
const CAM_WGSL: &str = r#"
struct Cam { vp: mat4x4<f32>, eye: vec4<f32>, px: vec4<f32> };   // px.x = world units per pixel at 1 m; px.y = haze, px.z = 1 for the Rendered look; eye.w × px.w = the viewport in pixels
@group(0) @binding(0) var<uniform> cam: Cam;
"#;
const SHADER_HEAD: &str = r#"
// flags: textured, unlit, srgb-texture. PROJECTED content (projectedMapping.ts, the same maths):
// proj = the projector's view-projection (GL clip), pe = its eye + edge softness, pf = projected, cull,
// occlusion (a depth map in group 2), self-shadow bias in metres.
// D2b-1: pbr = metalness, roughness (MeshStandardMaterial's, from the glTF), D3b-1: pbr.z = a MASK material's
// alphaCutoff (0 = not a mask); emi.rgb = emissive (linear).
// P1 (plans/engine-p-pbr-hdri.md): nm = (normal map scale, occlusion strength, has a normal map, has an occlusion map);
// xf = each map's UV transform as two rows (a, b, c), (d, e, f) — base, emissive, metallic-roughness, occlusion, normal.
// T1 (plans/engine-t-transmission.md): tm = (transmission, ior, thickness, attenuation distance), ta = (attenuation colour,
// its maps: 1 transmission + 2 thickness); xf[10..14] the transmission and thickness maps' transforms.
struct Obj { model: mat4x4<f32>, nrm: mat4x4<f32>, color: vec4<f32>, flags: vec4<f32>, proj: mat4x4<f32>, pe: vec4<f32>, pf: vec4<f32>, pbr: vec4<f32>, emi: vec4<f32>,
             nm: vec4<f32>, tm: vec4<f32>, ta: vec4<f32>, xf: array<vec4<f32>, 14>,
             uproj: mat4x4<f32>, upe: vec4<f32>, upf: vec4<f32> };
// VP3-3 — a projected source's UNDER (Src::under): uproj / upe as proj / pe; upf = (has an under, it is projected, its
// facing test, it has a picture). Its picture is bound at thtex (binding 8): a content mesh has no thickness map (ta.w 0),
// so the slot is free there, and a new binding would cost every mesh pipeline a sampled texture.
@group(1) @binding(0) var<uniform> obj: Obj;
@group(1) @binding(1) var tex: texture_2d<f32>;
@group(1) @binding(2) var samp: sampler;
// D2b-1: the material's metallicRoughnessTexture (linear: G roughness, B metalness) and emissiveTexture (sRGB) —
// white where it has none, so the factor times the texel is the factor (three multiplies only where a map exists).
@group(1) @binding(3) var mrtex: texture_2d<f32>;
@group(1) @binding(4) var emtex: texture_2d<f32>;
// P1: the occlusion map (R, linear) and the tangent-space normal map — white where the material has none (gated by nm).
@group(1) @binding(5) var aotex: texture_2d<f32>;
@group(1) @binding(6) var nmtex: texture_2d<f32>;
// T1: the transmission map (R) and the thickness map (G) — white where none (gated by ta.w).
@group(1) @binding(7) var trtex: texture_2d<f32>;
@group(1) @binding(8) var thtex: texture_2d<f32>;
fn map_uv(k: u32, uv: vec2<f32>) -> vec2<f32> { let a = obj.xf[k * 2u]; let b = obj.xf[k * 2u + 1u]; return vec2<f32>(dot(a.xy, uv) + a.z, dot(b.xy, uv) + b.z); }
// The projector's view of the venue: distance along its view axis (clip w, metres) per texel.
@group(2) @binding(0) var pdepth: texture_2d<f32>;

struct VOut { @builtin(position) pos: vec4<f32>, @location(0) n: vec3<f32>, @location(1) uv: vec2<f32>, @location(2) w: vec3<f32> };

@vertex fn vs_mesh(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(2) uv: vec2<f32>) -> VOut {
  var o: VOut;
  let wp = obj.model * vec4<f32>(p, 1.0);
  o.pos = cam.vp * wp;
  o.n = (obj.nrm * vec4<f32>(n, 0.0)).xyz;
  o.uv = uv;
  o.w = wp.xyz;
  return o;
}
fn to_linear(c: vec3<f32>) -> vec3<f32> { return pow(max(c, vec3<f32>(0.0)), vec3<f32>(2.2)); }
"#;
const LIGHTS_WGSL: &str = r#"
// E4b: the heads as real lights (beams.rs `spots`, the editor's MoverLights) — three.js's physically based
// SpotLight: distance falloff 1 / max(d^decay, 0.01) × (1 − (d / range)^4)^2, the cone smoothstep(cos outer,
// cos inner), Lambert (albedo / π × N·L × colour × intensity).
struct Spot { pos: vec4<f32>, dir: vec4<f32>, color: vec4<f32>, cone: vec4<f32>, gob0: vec4<f32>, gob1: vec4<f32>, ext: vec4<f32> };
// n.x: spots in use; n.y: 1 = Rendered (a dark room); n.z: 1 = the spots cast SHADOWS (Rendered); n.w: how many have a
// shadow map. WHICH ones is each spot's own cone.z (D3a-1): its slot in `shadows` + 1, 0 for none.
// m.x (D3b-2): 1 when this frame's cluster lists are built (deferred Rendered) — the glass reads them then.
// q (Q3): the frame (the noise's turn), shadow rays a spot, soft shadows on; q.w (Q4): ray-traced AO — 1 on, 2 the
// frame shows the AO term alone (ARTLUX_VIEW3D_AO_ONLY).
// pt (R2): photo mode — x the sample this frame adds (1: the accumulation starts again), y the bounces a path takes.
// r.x (R4-2): 1 when the deferred pass traces its shadows by ReSTIR (ris_spots) — lights.q.y picks, not rays a light;
// r.y (R4-4): 1 when the deferred pass traces glossy reflections (rt_reflect);
// r.z (R4-3): 1 when the deferred pass adds one bounce of light (rt_bounce); r.w (R4-3b): the screens sampled as area
// lights (rt_screens).
// env / fl (the project's render settings): env.x the room fill's intensity, env.y the traced AO's reach (m), env.z / w
// the roughness the traced reflections stop at / are full below; fl.x 1 when the screens light the room; fl.y / z / w the
// haze a reflected ray crosses — in-scattering and extinction a metre (× Haze), its range (0 scattering: no haze there).
// ev (P3): the environment's turn about the vertical — cos, sin — and (P4) the backdrop (0 off, 1 Sky, 2 Grounded) and
// its blur; bd (P4): Grounded's projection height, dome radius and the projection centre's x, z (m); bd2.x: the lighting
// distance (the share of the radius where the ground catches the rig's light); bd2.y (P5): how many of the HDRI's bright
// patches are lit as lights (sun: per light its direction in the panorama's frame + the cosine of its cone, then its
// irradiance) — 0 unless the rest atlas is bound in env_map.
struct Lights { n: vec4<f32>, m: vec4<f32>, q: vec4<f32>, r: vec4<f32>, pt: vec4<f32>, env: vec4<f32>, fl: vec4<f32>, ev: vec4<f32>, bd: vec4<f32>, bd2: vec4<f32>,
                sun: array<vec4<f32>, 8> };
@group(3) @binding(0) var<uniform> lights: Lights;
// Q3: the pixel the shading is for (set by the entry points that have one) — the soft shadows' noise.
var<private> g_px: vec2<f32>;
// V1: shadow rays a sample when set (> 0) — the haze's beams take one (their own accumulation averages them), surfaces lights.q.y.
var<private> g_rays: f32 = 0.0;
// R4-2: added to a shadow's lens-point seed — two ReSTIR picks of one light aim at two points of its lens.
var<private> g_salt: u32 = 0u;
// R4-4: how much of the environment's prefiltered REFLECTION a surface keeps (env_light) — 1 but where the lighting pass
// traced the reflection itself (rt_reflect), which then stands in for it.
var<private> g_env_spec: f32 = 1.0;
// P1: the surface's occlusion map (1 = none) — the INDIRECT light only (the environment, the room fill, the bounce), as
// three's aoMap: the heads and the projectors are direct light and keep their own shadows.
var<private> g_occ: f32 = 1.0;
// G5-1: how far toward a light a relit scan pixel's shadow ray starts (fs_light sets it; 0 for everything else).
var<private> g_scan_push: f32 = 0.0;
// T1 (plans/engine-t-transmission.md): the surface's dielectric F0 — from KHR_materials_ior, ((ior − 1) / (ior + 1))², 0.04
// at glTF's default 1.5 (every material before T1) — and how much of its DIFFUSE is left, 1 − transmission (a transmissive
// surface passes that share on instead of scattering it: fresnel_mix(ior, mix(diffuse, btdf, transmission), specular)).
var<private> g_f0: f32 = 0.04;
var<private> g_kd: f32 = 1.0;
fn f0_of(ior: f32) -> f32 { if (ior <= 0.0) { return 0.04; } let r = (ior - 1.0) / (ior + 1.0); return r * r; }
// Sets both for a surface of transmission tm.x and ior tm.y.
fn set_tm(tm: vec4<f32>) { g_f0 = f0_of(tm.y); g_kd = 1.0 - clamp(tm.x, 0.0, 1.0); }
fn noise_l(p: vec2<f32>) -> f32 { return fract(52.9829189 * fract(dot(p, vec2<f32>(0.06711056, 0.00583715)))); }
// Q3: two independent uniforms per (pixel, frame, salt) — a PCG hash (Jarzynski & Olano 2020). Interleaved-gradient
// noise with its axes swapped varied too slowly along a row: a whole row aimed at the same point of the lens, and where
// that point's ray was cut the row went dark together (a line across the haze).
fn pcg3(v0: vec3<u32>) -> vec3<u32> {
  var v = v0 * 1664525u + 1013904223u;
  v.x = v.x + v.y * v.z; v.y = v.y + v.z * v.x; v.z = v.z + v.x * v.y;
  v = v ^ (v >> vec3<u32>(16u));
  v.x = v.x + v.y * v.z; v.y = v.y + v.z * v.x; v.z = v.z + v.x * v.y;
  return v;
}
fn rand2(p: vec2<f32>, salt: u32) -> vec2<f32> {
  let h = pcg3(vec3<u32>(vec2<u32>(max(p, vec2<f32>(0.0))), salt + u32(lights.q.x) * 7919u));
  return vec2<f32>(h.xy >> vec2<u32>(8u)) / 16777216.0;
}
// D3a-1 — THE SHADOW ATLAS (plans/engine-d3-shadows.md): one depth texture cut into tiles; a slot is the light's
// shadow camera (three's SpotLightShadow) and its tile in atlas uv — (u0, v0, size, one texel).
struct Shadow { m: mat4x4<f32>, tile: vec4<f32> };
@group(3) @binding(7) var<storage, read> shadows: array<Shadow>;
// D2a-1: the spots themselves, in a STORAGE buffer — sized by the engine's light budget (beams::MAX_LIGHTS), not a
// uniform block's fixed 8.
@group(3) @binding(3) var<storage, read> spots: array<Spot>;
@group(3) @binding(1) var shadow_maps: texture_depth_2d;
@group(3) @binding(2) var shadow_cmp: sampler_comparison;
// D2b-2: three's DFG lookup (DFGLUT.js, 16 × 16 RG half floats: u roughness, v N·V), linear, clamped.
@group(3) @binding(4) var dfg_lut: texture_2d<f32>;
@group(3) @binding(5) var dfg_samp: sampler;
// D2b-3: the editor's environment — three's RoomEnvironment as three's WebGPU PMREMGenerator prefilters it
// (RenderedMode.tsx: fromScene(new RoomEnvironment(), 0.04)), the cube-UV atlas itself (assets/room-env.png, made by
// scripts/gen-room-env.cjs), sampled through dfg_samp (linear, clamped — the render target's own filtering).
@group(3) @binding(6) var env_map: texture_2d<f32>;
// P5: the WHOLE panorama's atlas — what is SEEN (the backdrop, the photographed ground). env_map is the light: with the
// HDRI's bright patches lit as lights (lights.bd2.y), the atlas with them lifted out; else this same atlas.
@group(3) @binding(22) var bd_map: texture_2d<f32>;
// D5b: the fixture library's gobos (gobos.rs), one layer each with its mips, and their sampler.
@group(3) @binding(11) var gobo_tex: texture_2d_array<f32>;
@group(3) @binding(12) var gobo_samp: sampler;
// E4b: how much of spot k reaches w — the editor's Rendered shadows (PCFSoftShadowMap, bias −0.0005, normalBias
// 0.02 m): the point pushed along its normal, projected into the spot's map, a 3 × 3 comparison average.
// D3a-1: the map is the spot's TILE of the atlas; every tap is kept half a texel inside the tile — what clamp-to-edge
// gave the spot's own map, and never a read of the neighbour's.
fn spot_shadow(k: u32, w: vec3<f32>, n: vec3<f32>) -> vec3<f32> {
  // R1-3: a SHADOW RAY for every spot (lights.m.w: this frame traces them) — no 64-tile cap; an LED segment (an omni
  // light, cos −2) casts none, as before. Else the atlas, as before.
  if (lights.m.w > 0.5) {
    if (lights.n.z < 0.5 || spots[k].cone.x < -1.0) { return vec3<f32>(1.0); }
    // Q3 (plans/engine-q-quality.md) — SOFT: the ray aims at a point of the LENS's disc (its radius: the cone's apex
    // offset × the field's tangent), a new point each frame and pixel; DLAA's accumulation turns the few rays into the
    // penumbra a real lens throws (without DLSS, lights.q.y rays a pixel).
    let sp = spots[k];
    let c = sp.cone.x;
    let lr = sp.color.w * sqrt(max(1.0 - c * c, 0.0)) / max(c, 1e-4);
    // The ray stops at the head's own LENS FACE (beams.rs ext.x: the barrel's front, ahead of the light's point — the
    // pivot, inside the barrel), never nearer than the old 0.3 m: a deep head's barrel (a MAC Viper's reaches 0.33 m)
    // caught every ray it threw. A base or yoke truly in front of the lens (an upright head aimed down through its own
    // base) still stops it, as it would the real light. `a`: how far ahead of the light's point the shaded point is.
    // (G5-1: from a relit scan pixel the ray also starts SCAN_PUSH toward the light — past its own surface's coarse
    // shadow stand-ins, which stick out of it further than its lift; the scan's contact shadows nearer than that are lost.)
    let o = w + n * 0.02 + normalize(sp.pos.xyz - w) * g_scan_push;
    let a = dot(o - sp.pos.xyz, sp.dir.xyz);
    let stop = max(sp.ext.x + 0.02, 0.3);
    if (a <= stop) { return vec3<f32>(1.0); }
    // Every target below lies in the plane through the light's point across its axis, so the ray from `o` crosses the
    // lens face's plane at the fraction 1 − stop / a of its length.
    let keep = 1.0 - stop / a;
    if (lights.q.z < 0.5 || lr <= 1e-4) { return spot_ray(o, sp.pos.xyz, keep); }
    let d = sp.dir.xyz;
    let u = normalize(cross(d, select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), abs(d.x) > 0.9)));
    let v = cross(d, u);
    let nr = select(max(lights.q.y, 1.0), g_rays, g_rays > 0.0);
    let r2 = vec2<f32>(0.7548777, 0.5698403);
    let base = rand2(g_px, k * 2654435761u + g_salt);
    var vis = vec3<f32>(0.0);
    for (var i = 0.0; i < nr; i = i + 1.0) {
      let xi = fract(base + r2 * (i * 17.0));
      let ph = 6.2831853 * xi.y;
      vis = vis + spot_ray(o, sp.pos.xyz + (u * cos(ph) + v * sin(ph)) * (lr * sqrt(xi.x)), keep);
    }
    return vis / nr;
  }
  let slot = spots[k].cone.z;
  if (lights.n.z < 0.5 || slot < 0.5) { return vec3<f32>(1.0); }
  let sh = shadows[u32(slot) - 1u];
  // G5-2: a relit scan pixel looks its map up SCAN_PUSH toward the light, as its rays start (past its own stand-ins).
  let c = sh.m * vec4<f32>(w + n * 0.02 + normalize(spots[k].pos.xyz - w) * g_scan_push, 1.0);
  if (c.w <= 0.0) { return vec3<f32>(1.0); }
  let p = c.xyz / c.w;
  if (any(abs(p.xy) > vec2<f32>(1.0)) || p.z > 1.0) { return vec3<f32>(1.0); }
  let uv = sh.tile.xy + vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5) * sh.tile.z;
  let texel = sh.tile.w;
  let lo = sh.tile.xy + vec2<f32>(0.5 * texel);
  let hi = sh.tile.xy + vec2<f32>(sh.tile.z - 0.5 * texel);
  var lit = 0.0;
  for (var y = -1; y <= 1; y = y + 1) {
    for (var x = -1; x <= 1; x = x + 1) {
      lit = lit + textureSampleCompareLevel(shadow_maps, shadow_cmp, clamp(uv + vec2<f32>(f32(x), f32(y)) * texel, lo, hi), p.z - 0.0005);
    }
  }
  return vec3<f32>(lit / 9.0);
}
// D2b-2 — A SURFACE as the lighting sees it: albedo, normal (towards the viewer's side), the direction to the eye,
// and MeshStandardMaterial's metalness and roughness (getRoughness already applied). The forward pass builds it from
// a Mat, the deferred pass from the G-buffer.
struct Surf { base: vec3<f32>, n: vec3<f32>, v: vec3<f32>, metal: f32, rough: f32 };
// three r184's direct light on a MeshStandardMaterial (PhysicalLightingModel.direct), line for line: diffuse
// BRDF_Lambert(diffuseColor × (1 − metalness)), specular BRDF_GGX_Multiscatter(f0 = mix(0.04, albedo, metalness),
// f90 = 1). Rendered only — Shaded keeps the plain Lambert it always had (the editor's Shaded is not the reference
// for the engine's lighting; D2b changes Rendered).
// The editor draws its venue with the SAME MeshStandardMaterial in Shaded and Rendered (only the lights around it
// change), so a head lights a surface through three's BRDF in both looks.
fn brdf_direct(s: Surf, l: vec3<f32>) -> vec3<f32> {
  let f0 = mix(vec3<f32>(g_f0), s.base, s.metal);
  return s.base * (1.0 - s.metal) * g_kd * 0.31830988 + ggx_multi(l, s.v, s.n, f0, s.rough);
}
fn dfg(rough: f32, nv: f32) -> vec2<f32> { return textureSampleLevel(dfg_lut, dfg_samp, vec2<f32>(rough, nv), 0.0).rg; }
// BRDF_GGX: F_Schlick (three's spherical-gaussian exponent) × V_GGX_SmithCorrelated × D_GGX, alpha = roughness².
fn ggx(l: vec3<f32>, v: vec3<f32>, n: vec3<f32>, f0: vec3<f32>, rough: f32) -> vec3<f32> {
  let alpha = rough * rough;
  let h = normalize(l + v);
  let nl = clamp(dot(n, l), 0.0, 1.0);
  let nv = clamp(dot(n, v), 0.0, 1.0);
  let nh = clamp(dot(n, h), 0.0, 1.0);
  let vh = clamp(dot(v, h), 0.0, 1.0);
  let fres = exp2((-5.55473 * vh - 6.98316) * vh);
  let F = f0 * (1.0 - fres) + vec3<f32>(fres);   // f90 = 1
  let a2 = alpha * alpha;
  let gv = nl * sqrt(a2 + (1.0 - a2) * nv * nv);
  let gl = nv * sqrt(a2 + (1.0 - a2) * nl * nl);
  let V = 0.5 / max(gv + gl, 1e-6);
  let den = 1.0 - nh * nh * (1.0 - a2);
  let D = a2 / (den * den) * 0.31830988;
  return F * (V * D);
}
// BRDF_GGX_Multiscatter: the single-scatter lobe plus the energy it loses at high roughness (Fdez-Agüera / Turquin).
fn ggx_multi(l: vec3<f32>, v: vec3<f32>, n: vec3<f32>, f0: vec3<f32>, rough: f32) -> vec3<f32> {
  let single = ggx(l, v, n, f0, rough);
  let nl = clamp(dot(n, l), 0.0, 1.0);
  let nv = clamp(dot(n, v), 0.0, 1.0);
  let dv = dfg(rough, nv);
  let dl = dfg(rough, nl);
  let fv = f0 * dv.x + vec3<f32>(dv.y);
  let fl = f0 * dl.x + vec3<f32>(dl.y);
  let ev = 1.0 - (dv.x + dv.y);
  let el = 1.0 - (dl.x + dl.y);
  let favg = f0 + (1.0 - f0) * 0.047619;
  let fms = fv * fl * favg / (vec3<f32>(1.0) - ev * el * favg * favg + vec3<f32>(1e-6));
  return single + fms * (ev * el);
}
// Spot k's light at `w` reflected by surface `s` toward the eye: zero outside its cone, past its range, or facing
// away. Irradiance (N·L × colour × falloff × cone × shadow) × the BRDF. ONE text for both loops — the forward pass's
// over every spot (spot_light) and the deferred pass's over its cluster's (D2a-2).
// D6a — an LED segment as a LINE light (plans/engine-d6-led-lights.md): its centre pos, its axis dir, its half length
// cone.w; its intensity spread evenly along it. The 1 / r² of every element integrated over the line, at `w` (s along the
// axis from the centre, p off it): (atan((h − s) / p) + atan((h + s) / p)) / (2h · p) — 1 / d² far off, 1 / d beside it —
// and the point of the segment nearest `w`, which N·L is taken towards (the representative point).
// Q1 (plans/engine-q-quality.md) — how much of a head's beam reaches `w` across it: 1 inside, a half at the BEAM angle,
// nothing past the FIELD angle (cone.x = cos field half-angle, cone.y = cos of the angle that puts the half at the beam
// angle). The cone's apex sits color.w behind the lens — so the beam leaves a disc the lens's width, not a point — and
// nothing behind the lens is lit. An omni light (an LED segment: cone.x −2) is lit all round.
fn spot_cone(sp: Spot, w: vec3<f32>) -> f32 {
  if (sp.cone.x < -1.0) { return 1.0; }
  if (dot(w - sp.pos.xyz, sp.dir.xyz) <= 0.0) { return 0.0; }
  let v = w - (sp.pos.xyz - sp.dir.xyz * sp.color.w);
  return smoothstep(sp.cone.x, sp.cone.y, dot(v, sp.dir.xyz) / max(length(v), 1e-5));
}
fn line_light(sp: Spot, w: vec3<f32>) -> vec4<f32> {
  let a = sp.dir.xyz;
  let h = sp.cone.w;
  let v = w - sp.pos.xyz;
  let s = dot(v, a);
  let p = max(length(v - a * s), 0.02);
  let f = (atan((h - s) / p) + atan((h + s) / p)) / (2.0 * h * p);
  return vec4<f32>(sp.pos.xyz + a * clamp(s, -h, h), f);
}
// R4-2: the light WITHOUT its shadow (one_spot_u) — exact and cheap; the shadow is the ray, and ReSTIR (ris_spots)
// decides which lights get one.
fn one_spot_u(k: u32, w: vec3<f32>, s: Surf) -> vec3<f32> {
  let sp = spots[k];
  // D6a: a LINE source (an LED segment) is lit from its point nearest `w`, with the line's own falloff.
  var lp = sp.pos.xyz;
  var lf = -1.0;
  if (sp.cone.w > 0.0) { let q = line_light(sp, w); lp = q.xyz; lf = q.w; }
  let l = lp - w;
  let d = length(l);
  let ld = l / max(d, 1e-5);
  let ndl = max(dot(s.n, ld), 0.0);
  if (ndl <= 0.0) { return vec3<f32>(0.0); }
  var fall = 1.0 / max(pow(d, sp.dir.w), 0.01);
  if (lf >= 0.0) { fall = lf; }
  if (sp.pos.w > 0.0) { let r = clamp(1.0 - pow(d / sp.pos.w, 4.0), 0.0, 1.0); fall = fall * r * r; }
  let cone = spot_cone(sp, w);
  if (cone <= 0.0) { return vec3<f32>(0.0); }
  return sp.color.rgb * (ndl * fall * cone * gobo_light(sp, w)) * brdf_direct(s, ld);
}
fn one_spot(k: u32, w: vec3<f32>, s: Surf) -> vec3<f32> {
  let u = one_spot_u(k, w, s);
  if (all(u <= vec3<f32>(0.0))) { return u; }
  return u * spot_shadow(k, w, s.n);
}
// D5b — what the head's optics let through to `w`: the point seen down the cone (−1…1 at the cone's edge, the edge the
// gobo image's inscribed circle), cut by the iris (its open fraction of the radius), and — with a gobo — the image
// there, turned by its angle, softened by the frost (a coarser mip), repeated around the axis by a prism (each
// facet a copy pushed out by half the radius). 1 for a plain open head.
fn gobo_light(sp: Spot, w: vec3<f32>) -> f32 {
  let g0 = sp.gob0; let g1 = sp.gob1;
  if (g0.w < 0.0 && g1.y >= 0.999 && g1.w < 0.5) { return 1.0; }
  let d = sp.dir.xyz;
  let l = w - (sp.pos.xyz - d * sp.color.w);   // Q1: from the cone's apex, behind the lens
  let z = max(dot(l, d), 1e-4);
  let u = g0.xyz;
  let v = cross(u, d);
  let tan_o = sqrt(max(1.0 - sp.cone.x * sp.cone.x, 0.0)) / max(sp.cone.x, 1e-4);
  let p = vec2<f32>(dot(l, u), dot(l, v)) / (z * tan_o);
  let iris = 1.0 - smoothstep(g1.y - 0.03, g1.y + 0.03, length(p));
  if (g0.w < 0.0) { return iris; }
  let ca = cos(g1.x); let sa = sin(g1.x);
  let n = max(g1.w, 1.0);
  var acc = 0.0;
  for (var i = 0u; i < 8u; i = i + 1u) {
    if (f32(i) >= n) { break; }
    var q = p;
    if (g1.w > 0.5) { let a = f32(i) / n * 6.2831853; q = (p - 0.5 * vec2<f32>(cos(a), sin(a))) * 2.0; }
    let r = vec2<f32>(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
    // The gobo's own disc stops just inside the image's edge (the library draws it at ~95 %): what lies beyond is the
    // image's surround, not an opening — without this a thin ring of light circled every gobo'd pool.
    let inside = 1.0 - smoothstep(0.90, 0.94, length(r));
    acc = acc + inside * textureSampleLevel(gobo_tex, gobo_samp, vec2<f32>(r.x * 0.5 + 0.5, 0.5 - r.y * 0.5), i32(g0.w), g1.z).r;
  }
  return iris * acc / n;
}
// ── D2b-3: THE ENVIRONMENT — three r184 PMREMUtils.textureCubeUV, line for line, on the atlas bound ───────────────
// (PMREMNode's _generateCubeUVSize: maxMip log2(height) − 2, texel 1 / width × 1 / height — the studio room's is
// 768 × 1024, maxMip 8; P3: an HDRI's is sized by its panorama — a 2K one 1536 × 2048, maxMip 9).
fn cubeuv_max_mip() -> f32 { return log2(f32(textureDimensions(env_map).y)) - 2.0; }
// RenderedMode's scene.environmentIntensity — "a trace: enough for PBR materials to read".
const ENV_INTENSITY: f32 = 0.08;
fn cube_face(d: vec3<f32>) -> f32 {
  let a = abs(d);
  if (a.x > a.z) {
    if (a.x > a.y) { return select(3.0, 0.0, d.x > 0.0); }
    return select(4.0, 1.0, d.y > 0.0);
  }
  if (a.z > a.y) { return select(5.0, 2.0, d.z > 0.0); }
  return select(4.0, 1.0, d.y > 0.0);
}
fn cube_uv(d: vec3<f32>, face: f32) -> vec2<f32> {
  var uv: vec2<f32>;
  if (face == 0.0) { uv = vec2<f32>(d.z, d.y) / abs(d.x); }
  else if (face == 1.0) { uv = vec2<f32>(-d.x, -d.z) / abs(d.y); }
  else if (face == 2.0) { uv = vec2<f32>(-d.x, d.y) / abs(d.z); }
  else if (face == 3.0) { uv = vec2<f32>(-d.z, d.y) / abs(d.x); }
  else if (face == 4.0) { uv = vec2<f32>(-d.x, d.z) / abs(d.y); }
  else { uv = vec2<f32>(d.x, d.y) / abs(d.z); }
  return 0.5 * (uv + 1.0);
}
fn rough_to_mip(r: f32) -> f32 {
  if (r >= 0.8) { return (1.0 - r) * (-1.0 - -2.0) / (1.0 - 0.8) + -2.0; }
  if (r >= 0.4) { return (0.8 - r) * (2.0 - -1.0) / (0.8 - 0.4) + -1.0; }
  if (r >= 0.305) { return (0.4 - r) * (3.0 - 2.0) / (0.4 - 0.305) + 2.0; }
  if (r >= 0.21) { return (0.305 - r) * (4.0 - 3.0) / (0.305 - 0.21) + 3.0; }
  return -2.0 * log2(1.16 * r);
}
fn bilinear_cube_uv(d: vec3<f32>, mip_in: f32) -> vec3<f32> {
  var face = cube_face(d);
  let filter_int = max(4.0 - mip_in, 0.0);
  let mip = max(mip_in, 4.0);
  let face_size = exp2(mip);
  var uv = cube_uv(d, face) * (face_size - 2.0) + 1.0;
  if (face > 2.0) { uv.y = uv.y + face_size; face = face - 3.0; }
  uv.x = uv.x + face * face_size;
  uv.x = uv.x + filter_int * 3.0 * 16.0;
  uv.y = uv.y + 4.0 * (exp2(cubeuv_max_mip()) - face_size);
  return textureSampleLevel(env_map, dfg_samp, uv / vec2<f32>(textureDimensions(env_map)), 0.0).rgb;
}
// The environment's light along world direction `dir` at `rough` (PMREMNode turns y over before the lookup).
// P3: turned as three turns scene.environment — materialEnvRotation, the TRANSPOSE of the rotation about Y (lights.ev:
// cos, sin), applied to the flipped direction.
fn env_sample(dir: vec3<f32>, rough: f32) -> vec3<f32> {
  let fl = vec3<f32>(dir.x, -dir.y, dir.z);
  let d = vec3<f32>(lights.ev.x * fl.x - lights.ev.y * fl.z, fl.y, lights.ev.y * fl.x + lights.ev.x * fl.z);
  let mip = clamp(rough_to_mip(rough), -2.0, cubeuv_max_mip());
  let f = fract(mip);
  let mi = floor(mip);
  var c = bilinear_cube_uv(d, mi);
  if (f != 0.0) { c = mix(c, bilinear_cube_uv(d, mi + 1.0), f); }
  return c;
}
// P4 (plans/engine-p-pbr-hdri.md; owner: "like the HDRI Backdrop plugin in Unreal Engine") — THE BACKDROP. lights.ev.z:
// 0 off, 1 SKY — the panorama at infinity behind everything; 2 GROUNDED — three's GroundedSkybox, Unreal's HDRI Backdrop:
// a dome of radius bd.y about C = (bd.z, bd.x, bd.w) — Unreal's Projection Center — cut flat by the floor, the panorama projected onto it FROM C (the
// camera that shot it stood bd.x above its ground): a ray from o along d leaving the scene meets the dome's wall or its
// flat floor at p, and shows the panorama along p − C. Analytic, per pixel — no mesh: the wall is behind everything the
// stage holds, and the editor's Rendered view (RenderedMode.tsx) evaluates the same function. The panorama is read from
// the environment's atlas at the blur's roughness (0: its sharpest level — three's backgroundBlurriness).
fn bd_dir(o: vec3<f32>, d: vec3<f32>) -> vec3<f32> {
  if (lights.ev.z < 1.5) { return d; }
  let c = vec3<f32>(lights.bd.z, lights.bd.x, lights.bd.w);
  let oc = o - c;
  let b = dot(oc, d);
  let disc = b * b - (dot(oc, oc) - lights.bd.y * lights.bd.y);
  if (disc < 0.0) { return d; }
  var p = o + d * (-b + sqrt(disc));
  // Below the floor: the ray met the dome's flat bottom first.
  if (p.y < 0.0 && d.y < 0.0 && o.y >= 0.0) { p = o + d * (-o.y / d.y); }
  return normalize(p - c);
}
// The backdrop's light along a ray that leaves the scene (× the environment's intensity: the panorama as it lights).
fn bd_radiance(o: vec3<f32>, d: vec3<f32>) -> vec3<f32> { return bd_sample(bd_dir(o, d), max(lights.ev.w, 1e-3)) * lights.env.x; }
// P5: env_sample's lookup on the whole panorama (bd_map) — the same atlas layout and size as env_map.
fn bd_cube_uv(d: vec3<f32>, mip_in: f32) -> vec3<f32> {
  var face = cube_face(d);
  let filter_int = max(4.0 - mip_in, 0.0);
  let mip = max(mip_in, 4.0);
  let face_size = exp2(mip);
  var uv = cube_uv(d, face) * (face_size - 2.0) + 1.0;
  if (face > 2.0) { uv.y = uv.y + face_size; face = face - 3.0; }
  uv.x = uv.x + face * face_size;
  uv.x = uv.x + filter_int * 3.0 * 16.0;
  let top = log2(f32(textureDimensions(bd_map).y)) - 2.0;
  uv.y = uv.y + 4.0 * (exp2(top) - face_size);
  return textureSampleLevel(bd_map, dfg_samp, uv / vec2<f32>(textureDimensions(bd_map)), 0.0).rgb;
}
fn bd_sample(dir: vec3<f32>, rough: f32) -> vec3<f32> {
  let fl = vec3<f32>(dir.x, -dir.y, dir.z);
  let d = vec3<f32>(lights.ev.x * fl.x - lights.ev.y * fl.z, fl.y, lights.ev.y * fl.x + lights.ev.x * fl.z);
  let mip = clamp(rough_to_mip(rough), -2.0, log2(f32(textureDimensions(bd_map).y)) - 2.0);
  let f = fract(mip);
  let mi = floor(mip);
  var c = bd_cube_uv(d, mi);
  if (f != 0.0) { c = mix(c, bd_cube_uv(d, mi + 1.0), f); }
  return c;
}
fn ground_on() -> bool { return lights.ev.z > 1.5; }
// GROUNDED: the photographed ground replaces the stage floor and CATCHES LIGHT AND SHADOWS (owner). Its room light is the
// photograph itself (env_light returns it, × the occlusion, + the editor's fill — g_gnd), so unlit and unshadowed it
// is exactly the panorama; the heads, the projectors and the bounce light it through the albedo that photograph implies
// — what it shows ÷ the environment's light on a floor (env_light's irradiance: the atlas along +Y at roughness 1).
fn ground_albedo(photo: vec3<f32>) -> vec3<f32> {
  // The whole panorama's light on a floor (bd_map): the photograph was lit by all of it, its sun included.
  return clamp(photo / max(bd_sample(vec3<f32>(0.0, 1.0, 0.0), 1.0) * lights.env.x, vec3<f32>(1e-4)), vec3<f32>(0.0), vec3<f32>(1.0));
}
// Unreal's Lighting Distance Factor: inside bd2.x × the radius round the projection centre the ground catches the rig's
// light (and so its shadows), beyond it the bare photograph — its albedo × this, faded over the last 15 %.
fn ground_fade(p: vec3<f32>) -> f32 {
  let l = lights.bd2.x * lights.bd.y;
  return 1.0 - smoothstep(l * 0.85, l, length(p.xz - lights.bd.zw));
}
var<private> g_gnd: bool = false;
var<private> g_gphoto: vec3<f32>;
// Rendered's INDIRECT light on a MeshStandardMaterial, as three r184 computes it: Lighting.tsx's trace of fill (ambient
// 0.04 + hemisphere 0.06, sky white, ground #101010 — linear 0.00518) through BRDF_Lambert, then EnvironmentNode's
// radiance (the reflection bent toward the normal by roughness⁴, at the surface's roughness) and irradiance (along
// the normal at level 1, × π), both × the intensity, through PhysicalLightingModel.indirectSpecular's multiscattering
// — dielectric (F0 0.04) and metallic (F0 = albedo) computed apart and mixed by metalness, the diffuse kept by the
// dielectric's leftover energy. (Its ambientOcclusion term is 1 with no aoMap.)
fn env_light(s: Surf) -> vec3<f32> {
  let diffc = s.base * (1.0 - s.metal) * g_kd;
  let hemi = mix(vec3<f32>(0.0051815), vec3<f32>(1.0), s.n.y * 0.5 + 0.5) * 0.06;
  var o = (vec3<f32>(0.04) + hemi) * diffc * 0.31830988 * g_occ;
  // P4: the Grounded backdrop's ground — the photograph in the environment's place (its reflection included: it IS the
  // light leaving that ground), under the same occlusion.
  if (g_gnd) { return o + g_gphoto * g_occ; }
  let nv = clamp(dot(s.n, s.v), 0.0, 1.0);
  // P1: three's computeSpecularOcclusion(dotNV, ambientOcclusion, roughness) — exactly 1 with no occlusion map.
  let spec_occ = clamp(pow(nv + g_occ, exp2(-16.0 * s.rough - 1.0)) - 1.0 + g_occ, 0.0, 1.0);
  let r4 = s.rough * s.rough * s.rough * s.rough;
  let refl = normalize(mix(reflect(-s.v, s.n), s.n, r4));
  let radiance = env_sample(refl, s.rough) * lights.env.x;
  let cos_irr = env_sample(s.n, 1.0) * lights.env.x;   // iblIrradiance (× π) × 1 / π
  let fab = dfg(s.rough, nv);
  let ess = fab.x + fab.y;
  let ems = 1.0 - ess;
  // computeMultiscattering, dielectric then metallic (f90 = 1).
  let fd = vec3<f32>(g_f0);
  let ssd = fd * fab.x + vec3<f32>(fab.y);
  let favd = fd + (1.0 - fd) * 0.047619;
  let msd = ssd * favd / (1.0 - ems * favd) * ems;
  let fm = s.base;
  let ssm = fm * fab.x + vec3<f32>(fab.y);
  let favm = fm + (1.0 - fm) * 0.047619;
  let msm = ssm * favm / (1.0 - ems * favm) * ems;
  let single = mix(ssd, ssm, s.metal);
  let multi = mix(msd, msm, s.metal);
  o = o + radiance * single * g_env_spec * spec_occ + (multi * cos_irr + diffc * (1.0 - (ssd + msd)) * cos_irr) * g_occ;
  return o;
}
// The forward pass's loop (Shaded, and Rendered with ARTLUX_VIEW3D_DEFERRED=0): every spot up to the EDITOR's 8 —
// the fallback keeps the editor's look and cost; only the clustered deferred pass lights with more (D2a-3).
fn spot_light(w: vec3<f32>, s: Surf) -> vec3<f32> {
  var sum = vec3<f32>(0.0);
  for (var k = 0u; k < min(u32(lights.n.x), 8u); k = k + 1u) { sum = sum + one_spot(k, w, s); }
  return sum;
}
// A lit surface's colour, at `w`. Shaded: the editor's Lighting.tsx — an ambient and a hemisphere light (sky white,
// ground #101010) at its intensities (0.8 / 0.7 with the scene's Environment on, 0.35 / 0.3 off: Lights.m.y / .z),
// three's indirect diffuse (irradiance × the diffuse colour / π; no environment map, so no reflections), plus the heads.
// It was a hand-made studio light (sky 0.18–0.42 + a key from over the shoulder, matte) — about twice the editor's
// brightness on a car, its glass lit white. Rendered: a dark room where the rig is the light, with the editor's trace
// of fill and its RoomEnvironment (env_light, D2b-3). Forward (fs_mesh) and deferred (fs_light) both call it.
// D5d — THE PROJECTORS AS LIGHTS (plans/engine-d5-volumetrics-gobos.md): a calibrated projector throws its PICTURE into
// the room — onto its target (which shows it as content, unlit: untouched here), and onto everything else in its frame:
// the floor, a model, a truss, the haze. A cookie light at its pose: the picture is the cookie, its depth map (the one
// the projected content already tests against) is its shadow. Up to PROJ_MAX of them; the engine's PROJ_MAX in Rust.
// THE THROW — where the light lands at the picture's own brightness (falling off as 1 / w² from there, at most 16×): what
// the projector's depth map sees at its frame's centre and four taps around it, the farthest of them (the target is
// what it is aimed at; a truss or a performer in front of the centre is nearer, not the screen); k.x, the editor's
// estimate (clip w of the target's bounds centre), only when none of them sees anything. k.y: the self-shadow bias (m).
struct PLight { vp: mat4x4<f32>, eye: vec4<f32>, k: vec4<f32> };
// n.x: how many; n.y: the beams' strength in the haze (scene3D.projectorBeams).
struct PLights { n: vec4<f32>, l: array<PLight, 4> };
@group(3) @binding(13) var<uniform> plights: PLights;
@group(3) @binding(14) var proj_pic: texture_2d_array<f32>;
@group(3) @binding(15) var proj_depth: texture_2d_array<f32>;
// How much of projector i's light reaches w (before the surface's albedo): its picture (linear) × the throw's falloff ×
// the frame's edge ramp × N·L — 0 outside its frame, behind it, or where its depth map sees something nearer (its shadow).
// n = the surface's normal; zero in the AIR (no N·L, the plain bias).
fn proj_one(i: u32, w: vec3<f32>, n: vec3<f32>) -> vec3<f32> {
  let p = plights.l[i];
  let pc = p.vp * vec4<f32>(w, 1.0);
  if (pc.w <= 0.0) { return vec3<f32>(0.0); }
  let ndc = pc.xyz / pc.w;
  if (abs(ndc.x) >= 1.0 || abs(ndc.y) >= 1.0) { return vec3<f32>(0.0); }
  let uv = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let e = max(p.eye.w, 1e-4);
  let edge = (1.0 - smoothstep(1.0 - e, 1.0, abs(ndc.x))) * (1.0 - smoothstep(1.0 - e, 1.0, abs(ndc.y)));
  var ndl = 1.0;
  var bias = p.k.y;
  if (dot(n, n) > 0.0) {
    ndl = max(dot(n, normalize(p.eye.xyz - w)), 0.0);
    bias = p.k.y * (1.0 + 4.0 * (1.0 - ndl));
  }
  if (ndl <= 0.0) { return vec3<f32>(0.0); }
  let dim = vec2<f32>(textureDimensions(proj_depth));
  let px = clamp(vec2<i32>(uv * dim), vec2<i32>(0), vec2<i32>(dim) - 1);
  if (pc.w > textureLoad(proj_depth, px, i32(i), 0).r + bias) { return vec3<f32>(0.0); }
  let c = textureSampleLevel(proj_pic, gobo_samp, uv, i32(i), 0.0).rgb;
  var thr = 0.0;
  for (var j = 0; j < 5; j = j + 1) {
    let o = select(vec2<f32>(0.0), vec2<f32>(select(-0.25, 0.25, (j & 1) == 1), select(-0.25, 0.25, (j & 2) == 2)), j > 0);
    let s = textureLoad(proj_depth, vec2<i32>((vec2<f32>(0.5) + o) * dim), i32(i), 0).r;
    if (s < 1e8) { thr = max(thr, s); }
  }
  if (thr <= 0.0) { thr = p.k.x; }
  var g = 1.0;
  if (thr > 0.0) { let t = thr / pc.w; g = min(t * t, 16.0); }
  return pow(max(c, vec3<f32>(0.0)), vec3<f32>(2.2)) * (g * edge * ndl);
}
// A surface's light from the projectors (Rendered): Lambert — on a white surface at the throw, facing the projector,
// exactly the picture its target shows.
fn proj_light(w: vec3<f32>, s: Surf) -> vec3<f32> {
  if (lights.n.y < 0.5) { return vec3<f32>(0.0); }
  var sum = vec3<f32>(0.0);
  for (var i = 0u; i < u32(plights.n.x); i = i + 1u) { sum = sum + proj_one(i, w, s.n); }
  return sum * s.base * (1.0 - s.metal);
}
// The same light in the air (the haze volume): π × it — the intensity whose Lambert reflection is proj_light's, as a
// spot's colour × intensity is.
fn proj_air(w: vec3<f32>) -> vec3<f32> {
  if (lights.n.y < 0.5) { return vec3<f32>(0.0); }
  var sum = vec3<f32>(0.0);
  for (var i = 0u; i < u32(plights.n.x); i = i + 1u) { sum = sum + proj_one(i, w, vec3<f32>(0.0)); }
  return sum * (3.14159265 * plights.n.y);
}
fn lit_surface(s: Surf, w: vec3<f32>) -> vec3<f32> {
  return lit_from(s, spot_light(w, s) + proj_light(w, s));
}
// The same, given the spots' summed reflected light (`spots_in`) — the deferred pass sums only its cluster's (D2a-2).
fn lit_from(s: Surf, spots_in: vec3<f32>) -> vec3<f32> {
  if (lights.n.y > 0.5) { return env_light(s) + spots_in; }
  let hemi = mix(vec3<f32>(0.0051815), vec3<f32>(1.0), s.n.y * 0.5 + 0.5) * lights.m.z;
  return (vec3<f32>(lights.m.y) + hemi) * s.base * (1.0 - s.metal) * 0.31830988 * g_occ + spots_in;
}

// Moved from the haze module (beams-in-reflections): the light in the air, a ray's stretch in a cone, an LED's glow —
// shared by the haze passes and the reflections' haze (ray_haze). spot_air_u is spot_air without its shadow.
// One spot's light reaching the air at `w` (no surface: no N·L, no BRDF) — the cone, the distance, the shadow atlas, the gobo.
fn spot_air_u(k: u32, w: vec3<f32>) -> vec3<f32> {
  let sp = spots[k];
  // D6a: a LINE source (an LED segment) is lit from its point nearest `w`, with the line's own falloff.
  var lp = sp.pos.xyz;
  var lf = -1.0;
  if (sp.cone.w > 0.0) { let q = line_light(sp, w); lp = q.xyz; lf = q.w; }
  let l = lp - w;
  let d = length(l);
  let ld = l / max(d, 1e-5);
  var fall = 1.0 / max(pow(d, sp.dir.w), 0.01);
  if (lf >= 0.0) { fall = lf; }
  if (sp.pos.w > 0.0) { let r = clamp(1.0 - pow(d / sp.pos.w, 4.0), 0.0, 1.0); fall = fall * r * r; }
  let cone = spot_cone(sp, w);
  if (cone <= 0.0) { return vec3<f32>(0.0); }
  return sp.color.rgb * (fall * cone * gobo_light(sp, w));
}
fn spot_air(k: u32, w: vec3<f32>) -> vec3<f32> {
  let u = spot_air_u(k, w);
  if (all(u <= vec3<f32>(0.0))) { return u; }
  return u * spot_shadow(k, w, vec3<f32>(0.0));
}
// The stretch [lo, hi] of o + t·r (t in [a, b]) inside spot `sp`'s cone, in front of its lens and within its range; lo > hi: none.
fn cone_span(sp: Spot, o: vec3<f32>, r: vec3<f32>, a: f32, b: f32) -> vec2<f32> {
  let none = vec2<f32>(1.0, 0.0);
  let dd = sp.dir.xyz;
  var lo = a;
  var hi = b;
  // In front of the lens, and short of the range (planes across the axis).
  let rd = dot(r, dd);
  let h0 = dot(o - sp.pos.xyz, dd);
  let range = select(1e6, sp.pos.w, sp.pos.w > 0.0);
  if (abs(rd) < 1e-6) { if (h0 < 0.0 || h0 > range) { return none; } }
  else if (rd > 0.0) { lo = max(lo, -h0 / rd); hi = min(hi, (range - h0) / rd); }
  else { hi = min(hi, -h0 / rd); lo = max(lo, (range - h0) / rd); }
  if (lo >= hi) { return none; }
  // Inside the cone: ((p − A)·D)² ≥ cos² · |p − A|² — a quadratic in t; the lens clip above keeps its forward nappe.
  let c2 = sp.cone.x * sp.cone.x;
  let co = o - (sp.pos.xyz - dd * sp.color.w);
  let cd = dot(co, dd);
  let qa = rd * rd - c2;
  let qb = 2.0 * (rd * cd - c2 * dot(r, co));
  let qc = cd * cd - c2 * dot(co, co);
  if (abs(qa) < 1e-7) {
    if (abs(qb) < 1e-9) { return select(none, vec2<f32>(lo, hi), qc >= 0.0); }
    let t = -qc / qb;
    if (qb > 0.0) { lo = max(lo, t); } else { hi = min(hi, t); }
    return vec2<f32>(lo, hi);
  }
  let disc = qb * qb - 4.0 * qa * qc;
  if (disc < 0.0) { return select(none, vec2<f32>(lo, hi), qa > 0.0); }
  let sq = sqrt(disc);
  let t0 = min((-qb - sq) / (2.0 * qa), (-qb + sq) / (2.0 * qa));
  let t1 = max((-qb - sq) / (2.0 * qa), (-qb + sq) / (2.0 * qa));
  if (qa < 0.0) { return vec2<f32>(max(lo, t0), min(hi, t1)); }
  // qa > 0 (the ray runs steeper than the cone's side): inside before t0 or after t1 — one of them the forward nappe.
  let p1 = vec2<f32>(lo, min(hi, t0));
  let p2 = vec2<f32>(max(lo, t1), hi);
  let fwd1 = dot(o + r * (0.5 * (p1.x + p1.y)) - (sp.pos.xyz - dd * sp.color.w), dd) > 0.0;
  if (p1.x < p1.y && fwd1) { return p1; }
  if (p2.x < p2.y) { return p2; }
  return none;
}
// V1 — an LED segment's GLOW in the haze, in closed form: its light (a point at the segment's centre, 1 / d², no
// shadow) integrated along the ray between a and b — ∫ dt / (h² + (t − t0)²) = (atan((b − t0) / h) − atan((a − t0) / h)) / h,
// the ray clipped to the light's range. Exact, so no noise; the grid's 5 × 5 px cells blurred it into a smear.
fn omni_glow(sp: Spot, o: vec3<f32>, r: vec3<f32>, a: f32, b: f32, ext: f32) -> vec3<f32> {
  let t0 = dot(sp.pos.xyz - o, r);
  let h2 = max(dot(o + r * t0 - sp.pos.xyz, o + r * t0 - sp.pos.xyz), 0.0025);   // not closer than 5 cm: it is a segment
  let range = select(1e6, sp.pos.w, sp.pos.w > 0.0);
  let half = sqrt(max(range * range - h2, 0.0));
  let lo = max(a, t0 - half);
  let hi = min(b, t0 + half);
  if (lo >= hi) { return vec3<f32>(0.0); }
  let h = sqrt(h2);
  return sp.color.rgb * ((atan((hi - t0) / h) - atan((lo - t0) / h)) / h) * exp(-ext * max(t0, 0.0));
}
"#;
const SHADER_TAIL: &str = r#"
// A mesh fragment's MATERIAL — its colour after texture and projected content, its normal, whether it is unlit (a
// picture: shown as sent), and (D2b-1) MeshStandardMaterial's metalness, roughness and emitted light. fs_mesh shades
// it in place; fs_gbuf (D1) writes it to the G-buffer for fs_light.
// T1: tm = (transmission × its map, ior, thickness × its map, 0).
struct Mat { base: vec3<f32>, n: vec3<f32>, unlit: bool, metal: f32, rough: f32, emis: vec3<f32>, alpha: f32, occ: f32, tm: vec4<f32> };
// three's getRoughness (nodes/functions/material/getRoughness.js): never under 0.0525 (a 256 cube map's base mip),
// plus getGeometryRoughness — how fast the normal turns across the pixel — capped at 1. Three differentiates the
// VIEW-space normal; this is the world-space one (no view matrix in Cam): the same length, a per-axis maximum that can
// differ by a rotation's worth — a term that is zero on a flat face and small on a smooth one.
fn rough_of(r: f32, n: vec3<f32>) -> f32 {
  let dxy = max(abs(dpdx(n)), abs(dpdy(n)));
  return min(max(r, 0.0525) + max(max(dxy.x, dxy.y), dxy.z), 1.0);
}
fn material(i: VOut, front: bool) -> Mat {
  // The maps first, in uniform control flow (derivatives): roughnessmap / metalnessmap / emissivemap, P1 aomap and
  // normalmap — each through its own KHR_texture_transform.
  let tmr = textureSample(mrtex, samp, map_uv(2u, i.uv));
  let tem = textureSample(emtex, samp, map_uv(1u, i.uv));
  let tao = textureSample(aotex, samp, map_uv(3u, i.uv));
  let nuv = map_uv(4u, i.uv);
  let tnm = textureSample(nmtex, samp, nuv);
  let ttr = textureSample(trtex, samp, map_uv(5u, i.uv));
  let tth = textureSample(thtex, samp, map_uv(6u, i.uv));
  // dpdy runs DOWN the frame here (WebGPU's framebuffer y; calib3d draws bottom-up, so its port needs no sign): negated,
  // q1 / st1 are GL's dFdy and getTangentFrame's T, B are three's — dP/dU, dP/dV (P2 found the X lean mirrored).
  let q0 = dpdx(i.w);
  let q1 = -dpdy(i.w);
  let st0 = dpdx(nuv);
  let st1 = -dpdy(nuv);
  let rough = rough_of(obj.pbr.y * tmr.g, normalize(i.n));
  var base = obj.color;
  var uv = map_uv(0u, i.uv);
  var vis = 1.0;
  // VP3-3: the under — its lookup (authored UVs, or projected as below) and its own weight, sampled here in uniform
  // control flow. Its projection tests no occlusion (an outer frustum from a stage eye over a wall has nothing between).
  let upc = obj.uproj * vec4<f32>(i.w, 1.0);
  let uprojd = obj.upf.y > 0.5;
  let undc = upc.xyz / max(upc.w, 1e-6);
  let utx = textureSample(thtex, samp, select(map_uv(0u, i.uv), vec2<f32>(undc.x * 0.5 + 0.5, 0.5 - undc.y * 0.5), uprojd));
  let ue = max(obj.upe.w, 1e-4);
  let undl = dot(normalize(i.n), normalize(obj.upe.xyz - i.w));
  let uramp = select(1.0, 0.0, upc.w <= 0.0) * (1.0 - smoothstep(1.0 - ue, 1.0, abs(undc.x))) * (1.0 - smoothstep(1.0 - ue, 1.0, abs(undc.y)))
    * step(abs(undc.z), 1.0) * mix(1.0, step(0.0, undl), obj.upf.z);
  let uw = obj.upf.x * select(1.0, uramp, uprojd);
  let ucol = select(vec3<f32>(0.008), select(utx.rgb, to_linear(utx.rgb), obj.flags.z > 0.5), obj.upf.w > 0.5);
  if (obj.pf.x > 0.5) {
    // PROJECTED UVs — projectedMapping.ts BODY_FRAG, line for line: nothing behind the projector, the
    // picture upright as a fullscreen image from its viewpoint (v = 0 at the top: the picture's row 0
    // is its top here, so no bitmap flip compensation is needed), an edge ramp, the optional back-face
    // test, and the depth test that stops a nearer surface's content spraying onto what is behind it.
    let pc = obj.proj * vec4<f32>(i.w, 1.0);
    if (pc.w <= 0.0) { vis = 0.0; }
    let ndc = pc.xyz / max(pc.w, 1e-6);
    uv = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
    let e = max(obj.pe.w, 1e-4);
    vis = vis * (1.0 - smoothstep(1.0 - e, 1.0, abs(ndc.x))) * (1.0 - smoothstep(1.0 - e, 1.0, abs(ndc.y))) * step(abs(ndc.z), 1.0);
    let ndl = dot(normalize(i.n), normalize(obj.pe.xyz - i.w));
    vis = vis * mix(1.0, step(0.0, ndl), obj.pf.y);
    if (obj.pf.z > 0.5 && vis > 0.0) {
      let dim = vec2<f32>(textureDimensions(pdepth));
      // The depth map was rendered by THIS API: texel row 0 is the top of the projector's frame.
      let px = clamp(vec2<i32>(vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5) * dim), vec2<i32>(0), vec2<i32>(dim) - 1);
      let seen = textureLoad(pdepth, px, 0).r;
      let bias = obj.pf.w * (1.0 + 4.0 * (1.0 - abs(ndl)));
      if (pc.w > seen + bias) { vis = 0.0; }
    }
  }
  if (obj.flags.x > 0.5) {
    var t = textureSample(tex, samp, uv);
    // KC3: flags.z 2 = a PREMULTIPLIED picture (a cut-out screen's transparent Key) — divided back to straight first.
    if (obj.flags.z > 1.5) { t = vec4<f32>(t.rgb / max(t.a, 1e-4), t.a); }
    if (obj.flags.z > 0.5) { t = vec4<f32>(to_linear(t.rgb), t.a); }
    base = base * t;
  }
  // VP3-3: col = mix(under · uw, inner, w) — with no under (upf.x 0) that is inner · w, as it always was.
  base = vec4<f32>(mix(ucol * uw, base.rgb, vis), base.a);
  // D3b-1: a MASK material (GLTFLoader's alphaTest) is cut out where its alpha (factor × map) is under the cutoff.
  if (obj.pbr.z > 0.0 && base.a < obj.pbr.z) { discard; }
  // P1 — THE NORMAL MAP, three's no-tangent path (GLTFLoader's usual case; calib3d.rs ports the same): normal_fragment_
  // begin's tbn = getTangentFrame(position, normal, normalMapUv) × faceDirection, then normal_fragment_maps: mapN =
  // texel × 2 − 1, mapN.xy *= normalScale, normal = normalize(tbn × mapN). World space here (three's is view space:
  // the same frame, turned).
  var n = facing(i.n, front);
  if (obj.nm.z > 0.5) {
    let q1p = cross(q1, n);
    let q0p = cross(n, q0);
    let T = q1p * st0.x + q0p * st1.x;
    let B = q1p * st0.y + q0p * st1.y;
    let det = max(dot(T, T), dot(B, B));
    let sc = select(inverseSqrt(det), 0.0, det == 0.0) * select(-1.0, 1.0, front);
    let mn = tnm.xyz * 2.0 - 1.0;
    // GLTFLoader with derivative tangents (no TANGENT attribute — the engine reads none) flips normalScale.y.
    n = normalize(T * (mn.x * obj.nm.x * sc) - B * (mn.y * obj.nm.x * sc) + n * mn.z);
  }
  // aomap_fragment: ambientOcclusion = (texel.r − 1) × aoMapIntensity + 1.
  let occ = select(1.0, (tao.r - 1.0) * obj.nm.y + 1.0, obj.nm.w > 0.5);
  // P4: Rendered's stage floor (obj.flags.w) under a Grounded backdrop is the photographed ground — its albedo for the
  // direct light, and metalness −1 marking it for the lighting (shade, fs_light: the photograph as its room light).
  if (obj.flags.w > 0.5 && ground_on()) {
    let ph = bd_radiance(cam.eye.xyz, normalize(i.w - cam.eye.xyz));
    return Mat(ground_albedo(ph) * ground_fade(i.w), n, false, -1.0, rough, vec3<f32>(0.0), 1.0, occ, vec4<f32>(0.0, 1.5, 0.0, 0.0));
  }
  // T1: KHR_materials_transmission (× its map's R) and _volume's thickness (× its map's G) — three's transmissionmap /
  // thicknessmap fragments.
  let trm = obj.tm.x * select(1.0, ttr.r, (u32(obj.ta.w) & 1u) != 0u);
  let thk = obj.tm.z * select(1.0, tth.g, (u32(obj.ta.w) & 2u) != 0u);
  return Mat(base.rgb, n, obj.flags.y > 0.5, obj.pbr.x * tmr.b, rough, obj.emi.rgb * to_linear(tem.rgb), base.a, occ, vec4<f32>(trm, obj.tm.y, thk, 0.0));
}
// The normal towards the viewer's side (a double-sided surface seen from behind is lit on that side).
fn facing(n0: vec3<f32>, front: bool) -> vec3<f32> {
  var n = normalize(n0);
  if (!front) { n = -n; }
  return n;
}
// A material shaded in place (forward) — every opaque fragment, a mesh's or a housing's, goes through here.
fn shade(m: Mat, w: vec3<f32>) -> vec4<f32> {
  if (m.unlit) { return vec4<f32>(m.base, 1.0); }
  g_occ = m.occ;
  set_tm(m.tm);
  // P4: the Grounded backdrop's ground (material: metalness −1).
  if (m.metal < -0.5) { g_gnd = true; g_gphoto = bd_radiance(cam.eye.xyz, normalize(w - cam.eye.xyz)); }
  let c = lit_surface(Surf(m.base, m.n, normalize(cam.eye.xyz - w), max(m.metal, 0.0), m.rough), w);
  g_gnd = false;
  return vec4<f32>(c + m.emis, 1.0);
}
@fragment fn fs_mesh(i: VOut, @builtin(front_facing) front: bool) -> @location(0) vec4<f32> {
  return shade(material(i, front), i.w);
}
// V5 — THE HOUSINGS, INSTANCED, as the editor's MoverBodies draws them: per head a BASE and a YOKE (boxes) and a
// barrel HEAD, all bases and yokes in one draw and all heads in another, per pass and per shadow map. An instance is
// its transform (base: the fixture's rotation; yoke: + pan; head: + tilt, pivoting at the yoke's top) and its colour
// with the part in w (0 base, 1 yoke, 2 head — each MoverBodies' own MeshStandardMaterial roughness / metalness). The
// instance scale is non-uniform, so the normal takes the inverse scale first (the beam's rule).
struct HOut { @builtin(position) pos: vec4<f32>, @location(0) n: vec3<f32>, @location(1) w: vec3<f32>, @location(2) c: vec4<f32> };
@vertex fn vs_house(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(3) c0: vec4<f32>, @location(4) c1: vec4<f32>,
                    @location(5) c2: vec4<f32>, @location(6) c3: vec4<f32>, @location(7) c: vec4<f32>) -> HOut {
  let m = mat4x4<f32>(c0, c1, c2, c3);
  var o: HOut;
  o.w = (m * vec4<f32>(p, 1.0)).xyz;
  o.pos = cam.vp * vec4<f32>(o.w, 1.0);
  let sc = max(vec3<f32>(length(c0.xyz), length(c1.xyz), length(c2.xyz)), vec3<f32>(1e-6));
  o.n = normalize(mat3x3<f32>(c0.xyz / sc.x, c1.xyz / sc.y, c2.xyz / sc.z) * (n / sc));
  o.c = c;
  return o;
}
// MoverBodies' materials: base roughness 0.7 / metalness 0.15, yoke 0.65 / 0.2, head 0.5 / 0.25.
fn house_mat(i: HOut, front: bool) -> Mat {
  let k = i.c.w;
  let rough = select(select(0.5, 0.65, k < 1.5), 0.7, k < 0.5);
  let metal = select(select(0.25, 0.2, k < 1.5), 0.15, k < 0.5);
  return Mat(i.c.rgb, facing(i.n, front), false, metal, rough_of(rough, normalize(i.n)), vec3<f32>(0.0), 1.0, 1.0, vec4<f32>(0.0, 1.5, 0.0, 0.0));
}
@fragment fn fs_house(i: HOut, @builtin(front_facing) front: bool) -> @location(0) vec4<f32> {
  return shade(house_mat(i, front), i.w);
}
// D1 — THE G-BUFFER (Rendered, deferred): what fs_light needs to shade the pixel later, once. GB0 albedo + (D2b-1)
// metalness, GB1 the normal + roughness, GB2 emitted light + the UNLIT flag (a picture passes straight through —
// never through an 8-bit albedo: all three are 16-bit float, so the re-plumb changes no shade). The world position is
// rebuilt from the depth.
// T1: GB3 — (transmission, ior, thickness, 0); zeros where nothing transmissive (ior 0 reads as 1.5: f0_of).
struct GBOut { @location(0) albedo: vec4<f32>, @location(1) normal: vec4<f32>, @location(2) emis: vec4<f32>, @location(3) trn: vec4<f32> };
@fragment fn fs_gbuf(i: VOut, @builtin(front_facing) front: bool) -> GBOut { return gbuf(material(i, front)); }
// D3b-2 — GLASS (glTF BLEND: GLTFLoader's transparent, no depth write): drawn after the opaque scene, far to near, lit
// as MeshStandard with the SAME lights — the frame's cluster lists when the frame is deferred (every head), the
// forward loop's 8 otherwise — and blended over what is behind it by its alpha (three's NormalBlending).
@group(3) @binding(8) var<uniform> gclu: Clu;
@group(3) @binding(9) var<storage, read> gccount: array<u32>;
@group(3) @binding(10) var<storage, read> gcidx: array<u32>;
@fragment fn fs_glass(i: VOut, @builtin(front_facing) front: bool) -> @location(0) vec4<f32> {
  let m = material(i, front);
  if (m.unlit) { return vec4<f32>(m.base, m.alpha); }
  g_occ = m.occ;
  set_tm(m.tm);
  let s = Surf(m.base, m.n, normalize(cam.eye.xyz - i.w), m.metal, m.rough);
  var sum = vec3<f32>(0.0);
  if (lights.m.x > 0.5) {
    let c = cluster_index(gclu, i.pos.xy, i.w);
    for (var k = 0u; k < gccount[c]; k = k + 1u) { sum = sum + one_spot(gcidx[c * CMAX + k], i.w, s); }
  } else {
    sum = spot_light(i.w, s);
  }
  // P5: the panorama's lifted lights (the sun) — the rest atlas bound for the deferred frame no longer holds them.
  // T5: REAL glass drawn here (the Shaded look, the forward fallback — one MSAA pass, no frame behind it to sample): see-
  // through but unbent, covering as much as it does not transmit.
  let a = select(m.alpha, 1.0 - 0.8 * clamp(m.tm.x, 0.0, 1.0), m.tm.x > 0.0);
  return vec4<f32>(lit_from(s, sum + proj_light(i.w, s) + env_suns_glass(i.w, s)) + m.emis, a);
}
// T5 (plans/engine-t-transmission.md) — REAL GLASS WITHOUT RAYS (a deferred frame on a GPU that does not trace): three's
// screen-space transmission (getIBLVolumeRefraction), drawn after the lit opaque frame — which real glass stayed out of —
// reading its mip-mapped copy (trans_src): the view ray refracted by the ior and carried the thickness hint
// (thicknessFactor × its map × the placement's scale), projected to the frame, sampled there at three's LOD
// (log2(width) × roughness × clamp(2·ior − 2, 0, 1)), dimmed by Beer over that length; the transmitted share (fs_light's
// trw) of it on top of the surface's own reflection. What is off screen behind it cannot be seen (the method's limit).
@group(2) @binding(1) var trans_src: texture_2d<f32>;
@group(2) @binding(2) var trans_samp: sampler;
@fragment fn fs_trans(i: VOut, @builtin(front_facing) front: bool) -> @location(0) vec4<f32> {
  let m = material(i, front);
  if (m.unlit) { return vec4<f32>(m.base, 1.0); }
  g_occ = m.occ;
  set_tm(m.tm);
  let v = normalize(cam.eye.xyz - i.w);
  let s = Surf(m.base, m.n, v, m.metal, m.rough);
  var sum = vec3<f32>(0.0);
  if (lights.m.x > 0.5) {
    let c = cluster_index(gclu, i.pos.xy, i.w);
    for (var k = 0u; k < gccount[c]; k = k + 1u) { sum = sum + one_spot(gcidx[c * CMAX + k], i.w, s); }
  } else {
    sum = spot_light(i.w, s);
  }
  let lit = lit_from(s, sum + proj_light(i.w, s)) + m.emis;
  let sc = (length(obj.model[0].xyz) + length(obj.model[1].xyz) + length(obj.model[2].xyz)) / 3.0;
  let ior = max(m.tm.y, 1.0);
  let ray = normalize(refract(-v, s.n, 1.0 / ior)) * (m.tm.z * sc);
  let ex = cam.vp * vec4<f32>(i.w + ray, 1.0);
  let uv = vec2<f32>(ex.x / ex.w * 0.5 + 0.5, 0.5 - ex.y / ex.w * 0.5);
  let lod = log2(f32(textureDimensions(trans_src).x)) * s.rough * clamp(ior * 2.0 - 2.0, 0.0, 1.0);
  let behind = textureSampleLevel(trans_src, trans_samp, uv, lod).rgb;
  var att = vec3<f32>(1.0);
  if (obj.tm.w > 0.0) { att = pow(max(obj.ta.rgb, vec3<f32>(1e-4)), vec3<f32>(length(ray) / obj.tm.w)); }
  let fab = dfg(s.rough, clamp(dot(s.n, v), 0.0, 1.0));
  let trw = s.base * ((1.0 - s.metal) * clamp(m.tm.x, 0.0, 1.0) * max(1.0 - (g_f0 * fab.x + fab.y), 0.0));
  return vec4<f32>(lit + trw * att * behind, 1.0);
}
@fragment fn fs_house_gbuf(i: HOut, @builtin(front_facing) front: bool) -> GBOut { return gbuf(house_mat(i, front)); }
fn gbuf(m: Mat) -> GBOut {
  var o: GBOut;
  if (m.unlit) {
    o.albedo = vec4<f32>(0.0); o.normal = vec4<f32>(0.0); o.emis = vec4<f32>(m.base, 1.0);
  } else {
    // P1: GB2's alpha (unlit > 0.5) carries the occlusion map as (1 − occ) / 2 — 0, unoccluded, is what it always held.
    o.albedo = vec4<f32>(m.base, m.metal); o.normal = vec4<f32>(m.n, m.rough); o.emis = vec4<f32>(m.emis, (1.0 - m.occ) * 0.5);
    o.trn = m.tm;
  }
  return o;
}

// LEDs: a camera-facing disc per LED, at least 3 px across so a far rig never vanishes.
struct LOut { @builtin(position) pos: vec4<f32>, @location(0) c: vec3<f32>, @location(1) q: vec2<f32> };
@vertex fn vs_led(@builtin(vertex_index) vi: u32, @location(0) p: vec3<f32>, @location(1) c: vec4<f32>) -> LOut {
  var corners = array<vec2<f32>, 6>(vec2(-1.,-1.), vec2(1.,-1.), vec2(1.,1.), vec2(-1.,-1.), vec2(1.,1.), vec2(-1.,1.));
  let q = corners[vi];
  let d = max(distance(cam.eye.xyz, p), 0.01);
  // As big as the editor's (12 mm radius), never under ~3 px across.
  let r = max(0.012, d * cam.px.x * 1.6);   // the editor's LEDs: 12 mm radius
  let f = normalize(p - cam.eye.xyz);
  let rr = normalize(cross(f, vec3<f32>(0.0, 1.0, 1e-4)));
  let uu = cross(rr, f);
  var o: LOut;
  o.pos = cam.vp * vec4<f32>(p + (rr * q.x + uu * q.y) * r, 1.0);
  o.c = to_linear(c.rgb);
  o.q = q;
  return o;
}
@fragment fn fs_led(i: LOut) -> @location(0) vec4<f32> {
  if (dot(i.q, i.q) > 1.0) { discard; }
  // A dark LED still reads as a dot on the rig, as in the editor.
  return vec4<f32>(max(i.c, vec3<f32>(0.035)), 1.0);
}

// Lines: the grid and the world axes.
struct GOut { @builtin(position) pos: vec4<f32>, @location(0) c: vec4<f32>, @location(1) w: vec3<f32> };
@vertex fn vs_line(@location(0) p: vec3<f32>, @location(1) c: vec4<f32>) -> GOut {
  var o: GOut; o.pos = cam.vp * vec4<f32>(p, 1.0); o.c = c; o.w = p; return o;
}
// Faded with distance from the viewer, as the editor's grid is: far lines bunch into a bright band at
// the horizon otherwise (measured in the first capture).
@fragment fn fs_line(i: GOut) -> @location(0) vec4<f32> {
  let d = distance(i.w.xz, cam.eye.xz);
  let fade = 1.0 - smoothstep(12.0, 40.0, d);
  return vec4<f32>(i.c.rgb, i.c.a * fade);
}
// Overlay lines (projector frustums) keep their colour at any distance — they reach across the venue.
@fragment fn fs_line_flat(i: GOut) -> @location(0) vec4<f32> { return i.c; }
// D1-2 — AN ANTI-ALIASED LINE (the deferred path has no MSAA): each segment of a line list, read as ONE instance
// (its two vertices, 56 bytes), drawn as a strip facing the screen. 1 px of ink with a 1 px box filter — a tent
// 2 px across, which is what 4× MSAA made of a 1 px line — so the grid, the frustums and the cone diagrams keep
// their weight and stop breaking into dashes at the horizon. Clipped at the near plane first (a frustum reaching
// behind the viewer must not flip through infinity).
struct AOut { @builtin(position) pos: vec4<f32>, @location(0) c: vec4<f32>, @location(1) d: f32 };
const LINE_INK: f32 = 1.0;   // px
@vertex fn vs_aaline(@builtin(vertex_index) vi: u32, @location(0) p0: vec3<f32>, @location(1) c0: vec4<f32>,
                     @location(2) p1: vec3<f32>, @location(3) c1: vec4<f32>) -> AOut {
  var a = cam.vp * vec4<f32>(p0, 1.0);
  var b = cam.vp * vec4<f32>(p1, 1.0);
  var ca = c0; var cb = c1;
  var o: AOut;
  if (a.z < 0.0 && b.z < 0.0) { o.pos = vec4<f32>(0.0, 0.0, -1.0, 1.0); o.c = vec4<f32>(0.0); o.d = 9.0; return o; }
  if (a.z < 0.0) { let t = a.z / (a.z - b.z); a = mix(a, b, t); ca = mix(c0, c1, t); }
  if (b.z < 0.0) { let t = b.z / (b.z - a.z); b = mix(b, a, t); cb = mix(c1, c0, t); }
  let half_vp = 0.5 * vec2<f32>(cam.eye.w, cam.px.w);
  let sa = a.xy / a.w * half_vp;
  let sb = b.xy / b.w * half_vp;
  var dir = sb - sa;
  let l = length(dir);
  dir = select(vec2<f32>(1.0, 0.0), dir / l, l > 1e-6);
  let nrm = vec2<f32>(-dir.y, dir.x);
  var corner = array<vec2<f32>, 6>(vec2(0., -1.), vec2(1., -1.), vec2(1., 1.), vec2(0., -1.), vec2(1., 1.), vec2(0., 1.));
  let k = corner[vi];
  let ext = 0.5 * LINE_INK + 0.5;   // half the ink + half the filter
  let p = select(a, b, k.x > 0.5);
  let off = nrm * (k.y * ext) + dir * (select(-1.0, 1.0, k.x > 0.5) * 0.5 * LINE_INK);
  o.pos = p + vec4<f32>(off / half_vp * p.w, 0.0, 0.0);
  o.c = select(ca, cb, k.x > 0.5);
  o.d = k.y * ext;
  return o;
}
@fragment fn fs_aaline(i: AOut) -> @location(0) vec4<f32> {
  let cover = clamp(0.5 * LINE_INK + 0.5 - abs(i.d), 0.0, 1.0);
  return vec4<f32>(i.c.rgb, i.c.a * cover);
}

// E4b - A BEAM'S VOLUME (Beams.tsx VERT / FRAG and its node build): an additive cone of haze, apex at the lens.
// The instance scale is non-uniform (thin in x / y, long in z), so the normal takes the inverse scale first.
// Brightness is the CHORD through the haze, approximated by how squarely the shell faces the eye.
struct BOut { @builtin(position) pos: vec4<f32>, @location(0) local: vec3<f32>, @location(1) n: vec3<f32>, @location(2) w: vec3<f32>, @location(3) tint: vec3<f32> };
@vertex fn vs_beam(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>,
                   @location(2) c0: vec4<f32>, @location(3) c1: vec4<f32>, @location(4) c2: vec4<f32>, @location(5) c3: vec4<f32>, @location(6) tint: vec4<f32>) -> BOut {
  let m = mat4x4<f32>(c0, c1, c2, c3);
  let w = m * vec4<f32>(p, 1.0);
  let sc = max(vec3<f32>(length(c0.xyz), length(c1.xyz), length(c2.xyz)), vec3<f32>(1e-6));
  let rot = mat3x3<f32>(c0.xyz / sc.x, c1.xyz / sc.y, c2.xyz / sc.z);
  var o: BOut;
  o.pos = cam.vp * w;
  o.local = p;
  o.n = rot * (n / sc);
  o.w = w.xyz;
  o.tint = tint.rgb;
  return o;
}
@fragment fn fs_beam(i: BOut) -> @location(0) vec4<f32> {
  let t = clamp(-i.local.z, 0.0, 1.0);
  let solid = cam.px.z;
  let facing0 = abs(dot(normalize(i.n), normalize(cam.eye.xyz - i.w)));
  // Rendered: a softer edge and ~45 % left at the floor instead of (1 - t)^2.
  let facing = mix(facing0, pow(facing0, 0.6), solid);
  let fall = mix((1.0 - t) * (1.0 - t), 1.0 - t * 0.55, solid);
  let throat = smoothstep(0.0, 0.05, t);
  let a = facing * fall * throat * cam.px.y * mix(1.0, 2.2, solid);
  if (a <= 0.002) { discard; }
  return vec4<f32>(i.tint * a, a);
}

// E4b — the floor numbers (labels.rs): glyph quads lying on the floor, the atlas's alpha the coverage, the
// vertex colour the ink (already faded).
struct TOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32>, @location(1) c: vec3<f32> };
@vertex fn vs_label(@location(0) p: vec3<f32>, @location(1) uv: vec2<f32>, @location(2) c: vec3<f32>) -> TOut {
  var o: TOut; o.pos = cam.vp * vec4<f32>(p, 1.0); o.uv = uv; o.c = c; return o;
}
@fragment fn fs_label(i: TOut) -> @location(0) vec4<f32> {
  let a = textureSample(tex, samp, i.uv).a;
  if (a < 0.01) { discard; }
  return vec4<f32>(i.c, a);
}
// D4d — the four views' titles and rules, in screen space (NDC) over everything: a glyph of the floor numbers' atlas
// (u >= 0) or a solid fill (u < 0). Sampled unconditionally — a sample under a varying branch breaks uniformity.
struct OOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32>, @location(1) c: vec4<f32> };
@vertex fn vs_overlay(@location(0) p: vec2<f32>, @location(1) uv: vec2<f32>, @location(2) c: vec4<f32>) -> OOut {
  var o: OOut; o.pos = vec4<f32>(p, 0.0, 1.0); o.uv = uv; o.c = c; return o;
}
@fragment fn fs_overlay(i: OOut) -> @location(0) vec4<f32> {
  // The atlas has no mips and a cell is ~5x the text: a 3 x 3 box over the pixel's footprint, or the glyphs break up.
  let uv = max(i.uv, vec2<f32>(0.0));
  let du = dpdx(uv); let dv = dpdy(uv);
  var g = 0.0;
  for (var a = -1; a <= 1; a = a + 1) { for (var b = -1; b <= 1; b = b + 1) {
    g = g + textureSample(tex, samp, uv + du * (f32(a) / 3.0) + dv * (f32(b) / 3.0)).a;
  } }
  g = g / 9.0;
  let a = i.c.a * select(g, 1.0, i.uv.x < 0.0);
  if (a < 0.01) { discard; }
  return vec4<f32>(i.c.rgb, a);
}

// A projector's depth map: the venue seen from the projector, distance along its view axis per texel.
struct DOut { @builtin(position) pos: vec4<f32>, @location(0) d: f32 };
@vertex fn vs_depth(@location(0) p: vec3<f32>) -> DOut {
  var o: DOut;
  o.pos = cam.vp * (obj.model * vec4<f32>(p, 1.0));
  o.d = o.pos.w;
  return o;
}
@fragment fn fs_depth(i: DOut) -> @location(0) vec4<f32> { return vec4<f32>(i.d, 0.0, 0.0, 1.0); }
// A spot's shadow map: depth only.
// D3a-1: a tile of the shadow atlas cleared to the far plane — a full-viewport triangle at depth 1, drawn with the
// tile's viewport + scissor (a render pass can only clear its WHOLE attachment, and the other tiles must survive).
@vertex fn vs_clear_far(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let xy = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4<f32>(xy * 2.0 - 1.0, 1.0, 1.0);
}
// D3b-1: a MASK mesh's shadow is cut out like the mesh (three's depth material keeps alphaTest).
struct SMOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_shadow_mask(@location(0) p: vec3<f32>, @location(2) uv: vec2<f32>) -> SMOut {
  var o: SMOut;
  o.pos = cam.vp * (obj.model * vec4<f32>(p, 1.0));
  o.uv = uv;
  return o;
}
@fragment fn fs_shadow_mask(i: SMOut) {
  let t = textureSample(tex, samp, map_uv(0u, i.uv));
  let a = obj.color.a * select(1.0, t.a, obj.flags.x > 0.5);
  if (a < obj.pbr.z) { discard; }
}
@vertex fn vs_shadow(@location(0) p: vec3<f32>) -> @builtin(position) vec4<f32> { return cam.vp * (obj.model * vec4<f32>(p, 1.0)); }
@vertex fn vs_house_shadow(@location(0) p: vec3<f32>, @location(3) c0: vec4<f32>, @location(4) c1: vec4<f32>, @location(5) c2: vec4<f32>, @location(6) c3: vec4<f32>) -> @builtin(position) vec4<f32> {
  return cam.vp * (mat4x4<f32>(c0, c1, c2, c3) * vec4<f32>(p, 1.0));
}
"#;

// D1 — THE LIGHTING PASS: every G-buffer pixel shaded once, with the forward pass's own LIGHTS_WGSL. Groups: 0 the
// camera, 1 the G-buffer + depth + the inverse view-projection, 2 unused (the mesh layout's depth-map slot), 3 the lights.
/// R1-2: on a ray-tracing device the lighting pass also reads the TLAS (RT_WGSL, after `enable wgpu_ray_query;`, which
/// must open the module); elsewhere a stub stands in for its functions.
fn deferred_wgsl(rt: bool) -> String {
    if rt { format!("enable wgpu_ray_query;\nenable wgpu_binding_array;\n{CAM_WGSL}{LIGHTS_WGSL}{RT_CORE_WGSL}{SUN_WGSL}{CLUSTER_WGSL}{RT_WGSL}{LIGHT_PASS_WGSL}{PATH_WGSL}") }
    else { format!("{CAM_WGSL}{LIGHTS_WGSL}{RT_CORE_STUB_WGSL}{SUN_STUB_WGSL}{CLUSTER_WGSL}{RT_STUB_WGSL}{LIGHT_PASS_WGSL}") }
}
/// R2 (plans/engine-r-pathtracing-dlss.md) — PHOTO MODE: the lighting pass's other entry point, a path tracer whose
/// samples are averaged while the view is still (a storage buffer of running sums, the count in .w). The primary hit is
/// the G-buffer's; a path of up to `lights.pt.y` bounces follows through R4-3's pools and records. At each vertex: the
/// stage lights by RIS (the cluster's at the primary, every light's further on: bounce_light, which brings the
/// projectors too), one soft shadow ray; the flat screens sampled directly for the DIFFUSE lobe. The next direction by
/// lobe — cosine (diffuse) or GGX visible normals (specular), chosen ∝ the lobes' albedos; a SPECULAR ray that meets a
/// screen counts its picture (the diffuse share came from the direct sampling — disjoint, never twice), a picture or an
/// unlit mesh its own light, the open room the environment + the editor's fill as radiance. Russian roulette past the
/// second bounce. Each vertex draws its own random numbers (g_px moved by the bounce).
const PATH_WGSL: &str = r#"
@group(1) @binding(14) var<storage, read_write> pt_acc: array<vec4<f32>>;
// The room a ray leaves into: the environment map and the editor's fill (ambient 0.04 + hemisphere 0.06, sky white, ground
// #101010) as radiance — the light whose cosine-weighted average is env_light's diffuse. Read PREFILTERED at `rough`: the
// room has small, very bright panels, and a diffuse ray reading the sharp map found one now and then — a grain that
// cleared slowly (3.7 after ~700 samples on the test floor). A diffuse lobe averages the room over its hemisphere
// anyway, so the blurred map (rough 1) gives it the same light with little of the noise; a glossy lobe reads the map
// at its own roughness.
fn pt_sky(d: vec3<f32>, rough: f32) -> vec3<f32> {
  let hemi = mix(vec3<f32>(0.0051815), vec3<f32>(1.0), d.y * 0.5 + 0.5) * 0.06;
  return env_sample(d, rough) * lights.env.x + (vec3<f32>(0.04) + hemi) * 0.31830988;
}
fn pt_lum(c: vec3<f32>) -> f32 { return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722)); }
fn pt_path(w0: vec3<f32>, s0: Surf, tm0: vec4<f32>, c: u32, cnt: u32, px: vec2<f32>) -> vec3<f32> {
  var l = vec3<f32>(0.0);
  var thr = vec3<f32>(1.0);
  var p = w0;
  var s = s0;
  let nb = u32(lights.pt.y);
  // T4: the vertex's transmission (Mat.tm: transmission, ior, thickness) and whether the path is LEAVING glass there
  // (the hit's face turned away from it — inside the volume).
  var tm = tm0;
  var lv = false;
  // The vertex's OCCLUSION (the first: fs_path's g_occ, from GB2's alpha; then each hit's hm.occ) — it scales the light
  // that reaches the vertex INDIRECTLY (the path's continuation: the room, the bounce), never the lights sampled at it:
  // fs_light's rule (lit_from's fill × g_occ, the bounce × g_occ). Without it photo mode lit a relit scan at house 1 a
  // second time with the room its capture already holds (the test's wall 210 against 201, its floor 145 against 105),
  // and an occlusion map darkened nothing in photo mode.
  var occ = g_occ;
  for (var b = 0u; b <= nb; b = b + 1u) {
    g_px = px + vec2<f32>(f32(b) * 4099.0, f32(b) * 2311.0);
    let dist = length(cam.eye.xyz - p);
    // The stage lights (and the projectors) at this vertex.
    if (b == 0u) { l = l + thr * (ris_spots(c, cnt, p, s) + proj_light(p, s) + env_suns(p, s, false)); }
    else { l = l + thr * bounce_light(p, s); }
    // The flat screens, for the diffuse lobe.
    let diff_w = s.base * (1.0 - s.metal) * g_kd;
    l = l + thr * diff_w * rt_screens(p, s.n, dist);
    if (b == nb) { break; }
    // The next direction.
    let fab = dfg(s.rough, clamp(dot(s.n, s.v), 0.0, 1.0));
    let spec_w = mix(vec3<f32>(g_f0), s.base, s.metal) * fab.x + vec3<f32>(fab.y);
    // T4: real glass's third lobe — the transmitted share (fs_light's trw). Without it the lobes are drawn as before.
    let trw = s.base * ((1.0 - s.metal) * (1.0 - g_kd) * max(1.0 - (g_f0 * fab.x + fab.y), 0.0));
    let lt = pt_lum(trw);
    var ps = clamp(pt_lum(spec_w) / max(pt_lum(spec_w) + pt_lum(diff_w), 1e-4), 0.05, 0.95);
    var pt = 0.0;
    if (lt > 0.0) {
      ps = clamp(pt_lum(spec_w) / max(pt_lum(spec_w) + pt_lum(diff_w) + lt, 1e-4), 0.05, 0.9);
      pt = (1.0 - ps) * lt / max(lt + pt_lum(diff_w), 1e-4);
    }
    let xi = rand2(g_px, 0x6a09e667u);
    let xs = rand2(g_px, 0xbb67ae85u);
    let spec = xi.x < ps;
    let trans = !spec && xi.x < ps + pt;
    var through = false;
    var d: vec3<f32>;
    if (spec) {
      d = ggx_vndf(s, xs);
      if (dot(d, s.n) <= 0.0) { break; }
      // (env_light's specular occlusion — 1 wherever occ is 1, so a surface without an occlusion map is unchanged.)
      let nv = clamp(dot(s.n, s.v), 0.0, 1.0);
      thr = thr * spec_w / ps * clamp(pow(nv + occ, exp2(-16.0 * s.rough - 1.0)) - 1.0 + occ, 0.0, 1.0);
    } else if (trans) {
      // Into (or out of) the glass: bent by the ior through a GGX microfacet; total internal reflection turns it back; a
      // thin sheet lets it straight on (its reflection lobe mirrored through the surface) — rt_refract's rules.
      if (tm.z <= 0.0) { let r = ggx_vndf(s, xs); d = normalize(r - 2.0 * dot(r, s.n) * s.n); through = true; }
      else {
        let hx = ggx_h(s, xs);
        d = refract(-s.v, hx, select(1.0 / max(tm.y, 1.0), max(tm.y, 1.0), lv));
        through = dot(d, d) > 1e-6;
        if (!through) { d = reflect(-s.v, hx); }
      }
      thr = thr * trw / pt;
    } else {
      let u = normalize(cross(s.n, select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), abs(s.n.x) > 0.9)));
      let v = cross(s.n, u);
      let rr = sqrt(xs.x);
      let ph = 6.2831853 * xs.y;
      d = normalize(u * (rr * cos(ph)) + v * (rr * sin(ph)) + s.n * sqrt(max(1.0 - xs.x, 0.0)));
      thr = thr * diff_w / (1.0 - ps - pt) * occ;
    }
    // A ray THROUGH glass leaves from its far side; every other from the side it arrived on.
    let o = p + s.n * (select(1.0, -1.0, through) * (0.01 + 0.002 * dist));
    // T4: a query of its own per trace (trace_seen) — ONE query re-initialised round this loop kept answering its first
    // trace in the HLSL naga writes (found in rt_refract: a glass ball went grey), so every bounce past the first met the
    // first bounce's surface again.
    let h = trace_seen(o, d);
    // A mirrored (or refracted) ray crosses the haze: the beams' light along it, and what lies behind dimmed.
    let mirror = spec || trans;
    if (mirror) {
      let miss = !h.hit;
      let hz = ray_haze(o, d, select(h.t, 1e9, miss));
      l = l + thr * hz.rgb;
      if (!miss) { thr = thr * hz.w; }   // the room (a miss) is not dimmed — the reflections' rule
    }
    // P4: a mirrored ray that leaves sees the backdrop where it meets it (the dome's wall, Grounded); the rest the room.
    if (!h.hit) { l = l + thr * pt_sky(select(d, bd_dir(o, d), mirror), select(1.0, s.rough, mirror)); break; }
    let rec = rt_inst[h.ci];
    let kind = rec.off.z;
    if (kind == 3u) { l = l + thr * hit_unlit(rec, h.prim, h.b); break; }   // an unlit mesh: as shown
    if (kind != 0u) {
      // A picture (its light at the hit: by its UVs, or its average when projected); a SCREEN only by a specular ray.
      if (kind == 4u && !mirror) { break; }
      if (!mirror && lights.fl.x < 0.5) { break; }   // the screens do not light the room (Rendering): seen in a mirror only
      var e = rec.alb.rgb;
      if (rec.off.w > 0u) {
        var uv = vec2<f32>(0.5);
        var lod = f32(textureNumLevels(emit_tex) - 1u);
        if (kind != 2u && rec.off.x != 0xffffffffu) { uv = card_uv(rec, hit_uv(rec, h.prim, h.b)); lod = 0.0; }
        e = e * textureSampleLevel(emit_tex, emit_samp, uv, i32(rec.off.w - 1u), lod).rgb;
      }
      l = l + thr * e;
      break;
    }
    // A lit surface: its maps at the hit (P2 — hit_mat; the average colour and factors without a material), and its own
    // light (emission) seen along the path.
    let hm = hit_mat(rec, h.prim, h.b, o, d, h.o2w, h.w2o);
    // T4: real glass met from inside (its face turned away from the ray) — Beer's law over the stretch just crossed.
    lv = false;
    if (hm.tm.x > 0.0 && mat_row(rec) && rec.off.x != 0xffffffffu) {
      lv = dot(hit_n_out(rec, h.prim, h.b, h.w2o), d) > 0.0;
      let mtm = rt_mat[rec.ext.x - 1u].tm;
      let mta = rt_mat[rec.ext.x - 1u].ta;
      if (lv && mtm.w > 0.0) { thr = thr * pow(max(mta.rgb, vec3<f32>(1e-4)), vec3<f32>(h.t / mtm.w)); }
    }
    l = l + thr * hm.emis;
    occ = hm.occ;
    p = o + d * h.t;
    s = hm.s;
    tm = hm.tm;
    set_tm(hm.tm);   // T1: the vertex's own F0 and diffuse
    // Russian roulette past the second bounce: a dim path ends early, a kept one is weighted up.
    if (b >= 1u) {
      let q = clamp(max(thr.x, max(thr.y, thr.z)), 0.05, 0.95);
      if (rand2(g_px, 0x3c6ef373u).x > q) { break; }
      thr = thr / q;
    }
  }
  return l;
}
@fragment fn fs_path(@builtin(position) pos: vec4<f32>) -> LightOut {
  g_px = pos.xy;
  let px = vec2<i32>(pos.xy);
  let e = textureLoad(gb2, px, 0);
  let dd = textureLoad(gdepth, px, 0);
  let nk = max(u32(lights.pt.z), 1u);
  var col = e.rgb;
  if (e.a <= 0.5) {
    let uv = pos.xy / vec2<f32>(textureDimensions(gdepth));
    let hw = inv_vp * vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, dd, 1.0);
    let w = hw.xyz / hw.w;
    let g0 = textureLoad(gb0, px, 0);
    let g1 = textureLoad(gb1, px, 0);
    // P4: the Grounded ground's marker (metalness −1) is a dielectric here — its photographed albedo, path traced.
    // (G4-1: a scan's GB1.w is 2 + its roughness — the marker the AO skips; gb_rough reads the roughness back.)
    let s = Surf(g0.rgb, g1.xyz, normalize(cam.eye.xyz - w), max(g0.a, 0.0), select(g1.w, min(g1.w - 2.0, 1.0), g1.w > 1.5));
    let c = cluster_of(pos.xy, w);
    let tmv = textureLoad(gb3, px, 0);
    g_occ = 1.0 - 2.0 * e.a;   // P1 / G4-1: the occlusion map — a relit scan's 1 − house (pt_path's first vertex)
    // R2-3: lights.pt.z paths a pixel this pass (the engine sizes it to the frame time) — each its own random numbers.
    var sum = vec3<f32>(0.0);
    for (var k = 0u; k < nk; k = k + 1u) { set_tm(tmv); sum = sum + pt_path(w, s, tmv, c, ccount[c], pos.xy + vec2<f32>(f32(k) * 8191.0, f32(k) * 5813.0)); }
    col = e.rgb * f32(nk) + sum;
  } else { col = bd_pixel(pos.xy, dd, col) * f32(nk); }
  // The running sum (the sample count in .w): the first sample of a still view starts it again.
  let dims = textureDimensions(gdepth);
  let i = u32(px.y) * dims.x + u32(px.x);
  var a = vec4<f32>(col, f32(nk));
  if (lights.pt.x > 1.5) { a = pt_acc[i] + a; }
  pt_acc[i] = a;
  return lo(vec4<f32>(a.rgb / a.w, 1.0), vec3<f32>(0.5), vec3<f32>(0.0));
}
"#;
/// R1-2 — RAYS (rt.rs builds the TLAS): the first hit along a ray, and the `ARTLUX_VIEW3D_GB=rt` check — every lit pixel's
/// ray from the eye must first hit the surface the raster drew there (green), not nearer or further (red), not nothing
/// (blue): the acceleration structures hold the scene where the raster draws it.
const RT_WGSL: &str = r#"
// R4-3 (plans/engine-r-pathtracing-dlss.md) — ONE BOUNCE OF LIGHT: a pool on the floor lights the walls and the truss.
// One cosine-distributed ray a pixel from the surface; where it lands (rt.rs: the instance's record and its triangle
// from the pools — the normal rebuilt from the three vertices, turned by the instance's inverse) the stage lights are
// reflected by the hit's AVERAGE colour, rough and matte, toward the pixel. Off screen too, so the clusters (screen
// tiles) cannot say which lights reach it: RIS over the whole rig — BOUNCE_M lights drawn uniformly (all of them when
// there are fewer), one kept ∝ its unshadowed light, one shadow ray, weighted Σw · N / (M · w) — unbiased. The pixel
// gets its diffuse colour × that light (the cosine sampling cancels the 1 / π and the cosine). A ray that leaves the
// room adds nothing (the environment is lit_from's already). R4-3b: a ray that hits a PICTURE brings back the picture's
// own light there — the emission atlas at the hit's UV (PICTURE_MEAN: the layer's last mip, its average), × its tint;
// an LED wall lights the floor in front of it in its colours, left to right. Noisy by design: Ray Reconstruction is its
// denoiser (a small bright screen far off is found by few rays — no light sampling of screens yet).
@group(1) @binding(11) var emit_tex: texture_2d_array<f32>;
@group(1) @binding(12) var emit_samp: sampler;
// R4-3b — THE SCREENS AS AREA LIGHTS (next-event estimation): a bounce ray finds a screen by chance — far from it, rarely,
// and each find is a bright speck Ray Reconstruction cannot always remove. So the flat screens are also sampled
// DIRECTLY: one screen drawn uniformly, a point on it uniformly by area, its picture there (the atlas, linear), a
// shadow ray to it: Le · cos θ · cos θ' · A / d² · n / π — the light it sends, reflected by a matte surface (the caller
// multiplies the diffuse colour). Both faces emit, as the raster draws both. A bounce ray that hits such a SCREEN brings
// nothing back (it is counted here). Unbiased; noise only where the screen is partly hidden.
struct Emitter { p0: vec4<f32>, eu: vec4<f32>, ev: vec4<f32>, tint: vec4<f32> };
@group(1) @binding(13) var<storage, read> screens: array<Emitter>;
fn rt_screens(w: vec3<f32>, n: vec3<f32>, dist: f32) -> vec3<f32> {
  let ne = u32(lights.r.w);
  if (ne == 0u || lights.fl.x < 0.5) { return vec3<f32>(0.0); }
  let o = w + n * (0.01 + 0.002 * dist);
  let xi = rand2(g_px, 0x1b873593u);
  let st = rand2(g_px, 0xcc9e2d51u);
  let e = screens[min(u32(xi.x * f32(ne)), ne - 1u)];
  let p = e.p0.xyz + e.eu.xyz * st.x + e.ev.xyz * st.y;
  let l = p - o;
  let d2 = max(dot(l, l), 1e-6);
  let dl = sqrt(d2);
  let ld = l / dl;
  let cs = dot(n, ld);
  if (cs <= 0.0) { return vec3<f32>(0.0); }
  let c = cross(e.eu.xyz, e.ev.xyz);
  let area = length(c);
  if (area <= 1e-8) { return vec3<f32>(0.0); }
  let cl = abs(dot(c / area, ld));
  var le = e.tint.rgb;
  if (e.p0.w > 0.5) { le = le * textureSampleLevel(emit_tex, emit_samp, vec2<f32>(st.x, 1.0 - st.y), i32(e.p0.w - 1.0), 0.0).rgb; }
  // Seen from here: anything in between (the screen itself casts — the ray stops just short of it).
  var rq: ray_query;
  rayQueryInitialize(&rq, tlas, RayDesc(RAY_FLAG_TERMINATE_ON_FIRST_HIT, 1u, 0.0, max(dl - 0.01, 0.0), o, ld));
  while (rayQueryProceed(&rq)) { let cand = rayQueryGetCandidateIntersection(&rq); if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); } }
  if (rayQueryGetCommittedIntersection(&rq).kind != RAY_QUERY_INTERSECTION_NONE) { return vec3<f32>(0.0); }
  return le * (cs * cl * area / d2 * f32(ne) * 0.31830988);
}
// R2-3: a record's material — alb.w packs 1 + metalness·255·256 + roughness·255 (0: the old default, rough and matte).
fn rec_rm(rec: RtInst) -> vec2<f32> {
  if (rec.alb.w < 0.5) { return vec2<f32>(1.0, 0.0); }
  let v = rec.alb.w - 1.0;
  let m = floor(v / 256.0);
  return vec2<f32>((v - m * 256.0) / 255.0, m / 255.0);
}
const BOUNCE_MAX: f32 = 60.0;
const BOUNCE_M: u32 = 8u;
fn rt_vnormal(i: u32) -> vec3<f32> { return vec3<f32>(rt_vtx[i * 8u + 3u], rt_vtx[i * 8u + 4u], rt_vtx[i * 8u + 5u]); }
fn rt_vpos(i: u32) -> vec3<f32> { return vec3<f32>(rt_vtx[i * 8u], rt_vtx[i * 8u + 1u], rt_vtx[i * 8u + 2u]); }
// P2 (plans/engine-p-pbr-hdri.md) — EVERY MAP AT A RAY HIT. A LIT record that names a material row (rt.rs ext.x: a glTF
// primitive's — view3d's rtm_row) is shaded where a ray lands as the raster shades it there: the base colour, emissive,
// metal-roughness, occlusion and normal maps (each through its KHR_texture_transform), all of every file's textures in
// one bindless array (slot 0 white). The UV and the normal are the triangle's, from the pools; the normal map's frame is
// the triangle's own dP/dU, dP/dV (the exact form of three's derivative tangents — the raster's), green flipped as
// GLTFLoader does. Mip 0: the venue's textures have no mips (the raster samples the same). Without a row — the floor, a
// housing, a file past the slots — the record's average colour and factors, as before.
// T1: tex2 = (normal, transmission, thickness, 0) map slots; tm / ta as Obj's; xf[10..14] those two maps' transforms.
struct RtMat { base: vec4<f32>, emis: vec4<f32>, pbr: vec4<f32>, tex: vec4<u32>, tex2: vec4<u32>, tm: vec4<f32>, ta: vec4<f32>, xf: array<vec4<f32>, 14> };
@group(4) @binding(0) var<storage, read> rt_mat: array<RtMat>;
@group(4) @binding(1) var rt_tex: binding_array<texture_2d<f32>, 1024>;
@group(4) @binding(2) var rt_samp: sampler;
// The surface a ray hit, its own light (emission) and its occlusion map's value (the indirect light's, as g_occ); gnd
// (P4): the Grounded backdrop's ground there — the photograph (w 1), its room light (env_light's g_gphoto).
// T1: tm — the hit's (transmission × its map, ior, thickness × its map, 0), as Mat's.
struct HitMat { s: Surf, emis: vec3<f32>, occ: f32, gnd: vec4<f32>, tm: vec4<f32> };
// P4: rt.rs ext.x of Rendered's stage floor — not a material row.
const GROUND_REC: u32 = 0xffffffffu;
// G6: rt.rs SCAN_REC — a scan's stand-in (its colour and normal at its vertices), not a material row either.
const SCAN_REC: u32 = 0xfffffffeu;
fn mat_row(rec: RtInst) -> bool { return rec.ext.x != 0u && rec.ext.x < SCAN_REC; }
// G6: a stand-in vertex's packed base colour (splat.rs scan_rgb: sRGB bytes in the low 24 bits), linear — the relit
// view's own `lin`.
fn scan_col(w: f32) -> vec3<f32> {
  let u = bitcast<u32>(w);
  let c = vec3<f32>(f32(u & 0xffu), f32((u >> 8u) & 0xffu), f32((u >> 16u) & 0xffu)) / 255.0;
  return select(pow((c + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045));
}
fn mat_uv(mi: u32, k: u32, uv: vec2<f32>) -> vec2<f32> {
  let a = rt_mat[mi].xf[k * 2u];
  let b = rt_mat[mi].xf[k * 2u + 1u];
  return vec2<f32>(dot(a.xy, uv) + a.z, dot(b.xy, uv) + b.z);
}
fn mat_tex(slot: u32, uv: vec2<f32>) -> vec4<f32> { return textureSampleLevel(rt_tex[slot], rt_samp, uv, 0.0); }
// The raster's to_linear (the scene module's), for the base colour and emissive maps.
fn hit_lin(c: vec3<f32>) -> vec3<f32> { return pow(max(c, vec3<f32>(0.0)), vec3<f32>(2.2)); }
// An UNLIT mesh (a baked venue — DARK) where a ray hit it: its colour as the raster shows it — the base colour × its
// map at the hit (its average without a material row). It still lights nothing (rt_bounce): a baked venue's light is
// in its pictures already.
fn hit_unlit(rec: RtInst, prim: u32, b: vec2<f32>) -> vec3<f32> {
  if (rec.ext.x == 0u || rec.off.x == 0xffffffffu) { return rec.alb.rgb; }
  let mi = rec.ext.x - 1u;
  var c = rt_mat[mi].base.rgb;
  if (rt_mat[mi].tex.x > 0u) {
    let t3 = rec.off.y + prim * 3u;
    let uv = rt_vuv(rec.off.x + rt_idx[t3]) * (1.0 - b.x - b.y) + rt_vuv(rec.off.x + rt_idx[t3 + 1u]) * b.x + rt_vuv(rec.off.x + rt_idx[t3 + 2u]) * b.y;
    c = c * hit_lin(mat_tex(rt_mat[mi].tex.x, mat_uv(mi, 0u, uv)).rgb);
  }
  return c;
}
// rec / prim / b: the record, triangle and barycentrics hit; ro, d: the ray; o2w / w2o: the placement's transforms.
fn hit_mat(rec: RtInst, prim: u32, b: vec2<f32>, ro: vec3<f32>, d: vec3<f32>, o2w: mat4x3<f32>, w2o: mat4x3<f32>) -> HitMat {
  let rm = rec_rm(rec);
  var o = HitMat(Surf(rec.alb.rgb, -d, -d, rm.y, max(rm.x, 0.0525)), vec3<f32>(0.0), 1.0, vec4<f32>(0.0), vec4<f32>(0.0, 1.5, 0.0, 0.0));
  if (rec.off.x == 0xffffffffu) { return o; }
  let t3 = rec.off.y + prim * 3u;
  let i0 = rec.off.x + rt_idx[t3];
  let i1 = rec.off.x + rt_idx[t3 + 1u];
  let i2 = rec.off.x + rt_idx[t3 + 2u];
  let w0 = 1.0 - b.x - b.y;
  // The inverse-transpose of the placement: (n · world→object) — a scaled or mirrored placement's normal stays one.
  let nw = ((rt_vnormal(i0) * w0 + rt_vnormal(i1) * b.x + rt_vnormal(i2) * b.y) * w2o).xyz;
  if (dot(nw, nw) > 1e-12) { o.s.n = normalize(nw); }
  if (dot(o.s.n, d) > 0.0) { o.s.n = -o.s.n; }   // the side the ray came from (a back face, a two-sided leaf)
  // G6 — A SCAN where a ray hit its stand-in: the splat's base colour (its vertex's) as the relit view shades it — the
  // albedo (× the look's scale, capped at 1) lit by the rig, plus the CAPTURED light × house as its own glow; captured
  // look: the capture's light alone, unlit. Its normal is the splat's (every vertex of its octahedron carries it).
  if (rec.ext.x == SCAN_REC) {
    let c = scan_col(rt_vtx[i0 * 8u + 6u]);
    // (Its OCCLUSION 1 − house, as fs_consolidate_relit's GB2 alpha gives the pixel: the capture already holds its room's
    // light, so the room fill lights it × (1 − house) — at occlusion 1 a reflection showed the wall brighter than the wall.)
    if (rec.alb.z > 0.5) { o.s.base = min(c * rec.alb.y, vec3<f32>(1.0)); o.emis = c * rec.alb.x; o.occ = clamp(1.0 - rec.alb.x, 0.0, 1.0); }
    else { o.s.base = vec3<f32>(0.0); o.emis = c; }
    return o;
  }
  // P4: the stage floor — under a Grounded backdrop the photographed ground where the ray meets it (material()'s rule).
  if (rec.ext.x == GROUND_REC) {
    if (ground_on()) {
      let ph = bd_radiance(ro, d);
      o.s.base = ground_albedo(ph) * ground_fade(ro + d * (-ro.y / min(d.y, -1e-6)));
      o.gnd = vec4<f32>(ph, 1.0);
    }
    return o;
  }
  if (rec.ext.x == 0u) { return o; }
  let mi = rec.ext.x - 1u;
  let tx = rt_mat[mi].tex;
  let pb = rt_mat[mi].pbr;
  let u0 = rt_vuv(i0);
  let u1 = rt_vuv(i1);
  let u2 = rt_vuv(i2);
  let uv = u0 * w0 + u1 * b.x + u2 * b.y;
  var base = rt_mat[mi].base.rgb;
  if (tx.x > 0u) { base = base * hit_lin(mat_tex(tx.x, mat_uv(mi, 0u, uv)).rgb); }
  var emis = rt_mat[mi].emis.rgb;
  if (tx.y > 0u) { emis = emis * hit_lin(mat_tex(tx.y, mat_uv(mi, 1u, uv)).rgb); }
  var metal = pb.x;
  var rough = pb.y;
  if (tx.z > 0u) { let t = mat_tex(tx.z, mat_uv(mi, 2u, uv)); rough = rough * t.g; metal = metal * t.b; }
  if (tx.w > 0u) { o.occ = (mat_tex(tx.w, mat_uv(mi, 3u, uv)).r - 1.0) * pb.w + 1.0; }
  // T1: the hit's transmission and thickness (× their maps), its ior.
  let tmr = rt_mat[mi].tm;
  var trm = tmr.x;
  var thk = tmr.z;
  if (rt_mat[mi].tex2.y > 0u) { trm = trm * mat_tex(rt_mat[mi].tex2.y, mat_uv(mi, 5u, uv)).r; }
  if (rt_mat[mi].tex2.z > 0u) { thk = thk * mat_tex(rt_mat[mi].tex2.z, mat_uv(mi, 6u, uv)).g; }
  o.tm = vec4<f32>(trm, tmr.y, thk, 0.0);
  let ns = rt_mat[mi].tex2.x;
  if (ns > 0u) {
    // T = dP/dU, B = dP/dV of the triangle (world space, through the normal map's own transform), scaled together as
    // three's getTangentFrame scales them; mapN.xy × (scale, −scale) — GLTFLoader's flip for derivative tangents.
    let s0 = mat_uv(mi, 4u, u0);
    let d1 = mat_uv(mi, 4u, u1) - s0;
    let d2 = mat_uv(mi, 4u, u2) - s0;
    let q0 = rt_vpos(i0);
    let e1 = o2w * vec4<f32>(rt_vpos(i1) - q0, 0.0);
    let e2 = o2w * vec4<f32>(rt_vpos(i2) - q0, 0.0);
    let det_uv = d1.x * d2.y - d2.x * d1.y;
    if (abs(det_uv) > 1e-20) {
      let T = (e1 * d2.y - e2 * d1.y) / det_uv;
      let B = (e2 * d1.x - e1 * d2.x) / det_uv;
      let det = max(dot(T, T), dot(B, B));
      let sc = select(inverseSqrt(det), 0.0, det == 0.0) * pb.z;
      let mn = mat_tex(ns, mat_uv(mi, 4u, uv)).xyz * 2.0 - 1.0;
      let nn = T * (mn.x * sc) - B * (mn.y * sc) + o.s.n * mn.z;
      if (dot(nn, nn) > 1e-12) { o.s.n = normalize(nn); }
    }
  }
  o.s.base = base;
  o.s.metal = metal;
  o.s.rough = max(rough, 0.0525);
  o.emis = emis;
  return o;
}
// The light leaving hit surface `hs` at `p` toward the pixel: one RIS pick over every light — the rig's and (P5) the
// HDRI's — its shadow traced. A head is drawn among the rig's (BOUNCE_M of them, uniformly: weight × N / M), the HDRI's
// lights are all candidates; the pick is weighted Σw / its own — one ray however many.
fn bounce_light(p: vec3<f32>, hs: Surf) -> vec3<f32> {
  let nl = u32(lights.n.x);
  let ns = u32(lights.bd2.y);
  var sum = proj_light(p, hs);
  if (nl == 0u && ns == 0u) { return sum; }
  let m = min(nl, BOUNCE_M);
  var wsum = 0.0;
  var pick = 0u;
  var pu = vec3<f32>(0.0);
  var pw = 1.0;
  var psun = false;
  var pl = vec3<f32>(0.0, 1.0, 0.0);
  for (var c = 0u; c < m; c = c + 1u) {
    let r = rand2(g_px, 0x7f4a7c15u + c * 2u);
    let k = select(min(u32(r.x * f32(nl)), nl - 1u), c, m == nl);
    let u = one_spot_u(k, p, hs);
    let wl = dot(u, vec3<f32>(0.2126, 0.7152, 0.0722));
    if (wl <= 0.0) { continue; }
    let ws = wl * f32(nl) / f32(m);
    wsum = wsum + ws;
    if (r.y * wsum < ws) { pick = k; pu = u; pw = wl; psun = false; }
  }
  for (var k = 0u; k < ns; k = k + 1u) {
    let r = rand2(g_px, 0x2545f491u + k * 2u);
    let l = sun_dir(k, rand2(g_px, 0x2545f492u + k * 2u));
    let u = sun_u(k, l, hs);
    let wl = dot(u, vec3<f32>(0.2126, 0.7152, 0.0722));
    if (wl <= 0.0) { continue; }
    wsum = wsum + wl;
    if (r.y * wsum < wl) { pu = u; pw = wl; psun = true; pl = l; }
  }
  if (wsum <= 0.0) { return sum; }
  var vis = vec3<f32>(1.0);
  if (psun) { vis = sun_vis(p, hs.n, pl); }
  else {
    g_rays = 1.0;
    g_salt = 0x3c6ef372u;
    vis = spot_shadow(pick, p, hs.n);
    g_rays = 0.0;
    g_salt = 0u;
  }
  return sum + pu * (vis * wsum / pw);
}
// R4-4 (plans/engine-r-pathtracing-dlss.md) — GLOSSY REFLECTIONS. One ray a glossy pixel, its direction drawn from the
// surface's GGX microfacets as the eye sees them (visible-normal sampling, Dupuy & Benyoub 2023 — a mirror's ray is the
// mirror direction, a satin floor's a spread lobe), shaded where it lands: a screen or a picture its picture there (the
// atlas, blurrier the rougher), a lit surface its own light (the room's fill + the stage lights by the bounce's RIS
// pick), an unlit mesh its colour. A ray that meets nothing keeps the environment's PREFILTERED reflection — what the
// pixel had (no noise where nothing is mirrored). The caller weighs it by the specular albedo (the split sum env_light
// uses) and drops env_light's own reflection where it traced. .a: the hit distance (Ray Reconstruction's specular).
fn hit_uv(rec: RtInst, prim: u32, b: vec2<f32>) -> vec2<f32> {
  let t3 = rec.off.y + prim * 3u;
  return rt_vuv(rec.off.x + rt_idx[t3]) * (1.0 - b.x - b.y) + rt_vuv(rec.off.x + rt_idx[t3 + 1u]) * b.x + rt_vuv(rec.off.x + rt_idx[t3 + 2u]) * b.y;
}
// A reflected direction drawn from surface s's GGX microfacets as the eye sees them (Dupuy & Benyoub 2023) — R4-4's
// reflections and R2's paths.
fn ggx_vndf(s: Surf, xi: vec2<f32>) -> vec3<f32> { return reflect(-s.v, ggx_h(s, xi)); }
// T2: the GGX visible microfacet normal itself — a reflection mirrors about it, a refraction bends through it.
fn ggx_h(s: Surf, xi: vec2<f32>) -> vec3<f32> {
  let n = s.n;
  let tu = normalize(cross(n, select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), abs(n.x) > 0.9)));
  let tv = cross(n, tu);
  let vl = vec3<f32>(dot(s.v, tu), dot(s.v, tv), max(dot(s.v, n), 1e-4));
  let a = max(s.rough * s.rough, 1e-3);
  let vh = normalize(vec3<f32>(a * vl.x, a * vl.y, vl.z));
  let phi = 6.2831853 * xi.x;
  let z = (1.0 - xi.y) * (1.0 + vh.z) - vh.z;
  let st = sqrt(clamp(1.0 - z * z, 0.0, 1.0));
  let hh = vec3<f32>(st * cos(phi), st * sin(phi), z) + vh;
  let hl = normalize(vec3<f32>(a * hh.x, a * hh.y, max(hh.z, 0.0)));
  return normalize(tu * hl.x + tv * hl.y + n * hl.z);
}
// BEAMS IN REFLECTIONS (owner 2026-11-30: "fix the beams in reflections") — the haze along a REFLECTED ray o + t·d
// (t < tmax, the haze's range at most): what the beams scatter toward its origin, and how much of what lies behind gets
// through (rgb, transmittance). Every light's crossing of the ray (cone_span) gets one equiangular point, UNSHADOWED;
// one crossing is kept ∝ its light (RIS) and its shadow traced, weighted Σw / w — unbiased, one ray however many beams
// cross; the LED lights' glow in closed form. Isotropic phase × the in-scattering coefficient, as the haze pass's.
// The reflected stretch only — the view ray's own haze is the haze pass's, laid over the frame as before.
fn ray_haze(o: vec3<f32>, d: vec3<f32>, tmax: f32) -> vec4<f32> {
  let sig = lights.fl.y;
  let ext = lights.fl.z;
  let tm = min(tmax, lights.fl.w);
  if (tm <= 0.0) { return vec4<f32>(0.0, 0.0, 0.0, 1.0); }
  let tr = exp(-ext * tm);
  if (sig <= 0.0) { return vec4<f32>(0.0, 0.0, 0.0, tr); }
  let nl = u32(lights.n.x);
  // The pick's weight is each crossing's ∫ 1 / d² along the ray — (tb − ta) / h, exact for a point light — × its colour
  // and the haze before it: cheap (no gobo, no cone falloff), close to the light it brings. Only the PICKED crossing is
  // evaluated in full (one equiangular point, its shadow), divided by its share of the weights: unbiased. Evaluating
  // every crossing to weigh it cost 2 ms of the lighting pass at 4K with 100 wide heads.
  var glow = vec3<f32>(0.0);
  var wsum = 0.0;
  var pw = 1.0;
  var pk = 0u;
  var pg = vec4<f32>(0.0);   // the pick's t0, h, ta, tb
  let r = rand2(g_px, 0x5bd1e995u);
  for (var k = 0u; k < nl; k = k + 1u) {
    let sp = spots[k];
    if (sp.cone.x < -1.0) { glow = glow + omni_glow(sp, o, d, 0.0, tm, ext); continue; }
    let span = cone_span(sp, o, d, 0.0, tm);
    if (span.x >= span.y) { continue; }
    let t0 = dot(sp.pos.xyz - o, d);
    let hh = max(length(o + d * t0 - sp.pos.xyz), 1e-3);
    let ta = atan((span.x - t0) / hh);
    let tb = atan((span.y - t0) / hh);
    let wl = (tb - ta) / hh * dot(sp.color.rgb, vec3<f32>(0.2126, 0.7152, 0.0722)) * exp(-ext * max(span.x, 0.0));
    if (wl <= 0.0) { continue; }
    wsum = wsum + wl;
    if (fract(r.y + f32(k) * 0.6180340) * wsum < wl) { pw = wl; pk = k; pg = vec4<f32>(t0, hh, ta, tb); }
  }
  var sc = glow;
  if (wsum > 0.0) {
    let t = pg.x + pg.y * tan(mix(pg.z, pg.w, r.x));
    let u = spot_air_u(pk, o + d * t) * ((pg.w - pg.z) * (pg.y * pg.y + (t - pg.x) * (t - pg.x)) / pg.y * exp(-ext * t));
    if (any(u > vec3<f32>(0.0))) {
      g_rays = 1.0;
      sc = sc + u * (spot_shadow(pk, o + d * t, vec3<f32>(0.0)) * wsum / pw);
      g_rays = 0.0;
    }
  }
  return vec4<f32>(sc * sig * 0.0795775, tr);
}
// What the reflected ray brings back (`c`, from `t` along it) seen through the haze it crosses.
fn haze_over(c: vec3<f32>, o: vec3<f32>, d: vec3<f32>, t: f32) -> vec3<f32> { let h = ray_haze(o, d, t); return c * h.w + h.rgb; }
fn rt_reflect(w: vec3<f32>, s: Surf, dist: f32) -> vec4<f32> {
  let n = s.n;
  let d = ggx_vndf(s, rand2(g_px, 0x2b1f6e4du));
  // The environment's own answer (env_light's direction: the mirror bent toward the normal by roughness⁴).
  let r4 = s.rough * s.rough * s.rough * s.rough;
  let o = w + n * (0.01 + 0.002 * dist);
  // P4: the backdrop where the mirrored ray meets it (Grounded: the dome's wall), as sharp as the surface allows.
  let env = env_sample(bd_dir(o, normalize(mix(reflect(-s.v, n), n, r4))), s.rough) * lights.env.x;
  if (dot(d, n) <= 0.0) { return vec4<f32>(env, 1000.0); }
  var rq: ray_query;
  rayQueryInitialize(&rq, tlas, RayDesc(0u, 2u, 0.001, BOUNCE_MAX, o, d));
  while (rayQueryProceed(&rq)) { let cand = rayQueryGetCandidateIntersection(&rq); if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); } }
  let hit = rayQueryGetCommittedIntersection(&rq);
  // A miss sees the ENVIRONMENT — the room's light round the stage, not a wall 60 m off: the beams the ray crosses are
  // added, nothing dims it (dimmed by the haze's whole range the floor's room reflection fell to 0.54×; the haze here
  // adds no glow of its own from the room light to make up for it). A hit is dimmed by the haze in front of it.
  if (hit.kind == RAY_QUERY_INTERSECTION_NONE) { return vec4<f32>(env + ray_haze(o, d, 1e9).rgb, 1000.0); }
  return vec4<f32>(seen_at(o, d, hit.t, hit.instance_custom_data, hit.primitive_index, hit.barycentrics, hit.object_to_world, hit.world_to_object, s.rough), hit.t);
}
// What a ray from o along d sees where it lands (t along it — instance ci, triangle prim, barycentrics bary, the
// placement's transforms), through the haze in front of it: an unlit mesh as shown, a picture from the atlas (as sharp as
// `rough` allows), a lit surface by its own maps, the room light and RIS — R4-4's reflection, shared by T2's refraction.
fn seen_at(o: vec3<f32>, d: vec3<f32>, t: f32, ci: u32, prim: u32, bary: vec2<f32>, o2w: mat4x3<f32>, w2o: mat4x3<f32>, rough: f32) -> vec3<f32> {
  let rec = rt_inst[ci];
  if (rec.off.z == 3u) { return haze_over(hit_unlit(rec, prim, bary), o, d, t); }   // an unlit mesh: as shown
  if (rec.off.z != 0u) {
    // A picture or a screen: its picture at the hit (projected content: its average), as sharp as the surface is smooth.
    if (rec.off.w == 0u) { return haze_over(rec.alb.rgb, o, d, t); }
    let top = f32(textureNumLevels(emit_tex) - 1u);
    var uv = vec2<f32>(0.5);
    var lod = top;
    if (rec.off.z != 2u && rec.off.x != 0xffffffffu) { uv = card_uv(rec, hit_uv(rec, prim, bary)); lod = min(rough * 6.0, top); }
    return haze_over(rec.alb.rgb * textureSampleLevel(emit_tex, emit_samp, uv, i32(rec.off.w - 1u), lod).rgb, o, d, t);
  }
  // P2: the hit's own maps (hit_mat) — its occlusion map dims the room light there (env_light's g_occ, restored after).
  let hm = hit_mat(rec, prim, bary, o, d, o2w, w2o);
  let p = o + d * t;
  let occ0 = g_occ;
  let f00 = g_f0;
  let kd0 = g_kd;
  g_occ = hm.occ;
  set_tm(hm.tm);   // T1: the hit's F0 and diffuse while it is lit, the pixel's after
  g_gnd = hm.gnd.w > 0.5;
  g_gphoto = hm.gnd.rgb;
  // The hit's reflection of the room is the environment's, in full: g_env_spec is the PIXEL's (0 where fs_light traced
  // its own reflection — a smooth glass pane), and rt_refract runs after it is set — so a floor seen through clear glass
  // lost its room reflection, nearly all a dark floor shows (2 against 11 beside the pane).
  let es0 = g_env_spec;
  g_env_spec = 1.0;
  let env_hit = env_light(hm.s);
  g_env_spec = es0;
  g_gnd = false;
  g_occ = occ0;
  let lit_hit = bounce_light(p, hm.s);
  // T4: real glass seen in a reflection — its transmitted share × the room straight through it (one level: seen_at cannot
  // trace on through rt_refract, which calls it), so a mirror shows the glass clear, not an empty specular shell.
  var thru = vec3<f32>(0.0);
  if (hm.tm.x > 0.0) {
    let fab = dfg(hm.s.rough, clamp(dot(hm.s.n, hm.s.v), 0.0, 1.0));
    thru = hm.s.base * ((1.0 - hm.s.metal) * clamp(hm.tm.x, 0.0, 1.0) * max(1.0 - (g_f0 * fab.x + fab.y), 0.0)) * seen_room(p, d, rough);
  }
  g_f0 = f00;
  g_kd = kd0;
  return haze_over(env_hit + lit_hit + thru + hm.emis, o, d, t);
}
// T2 (plans/engine-t-transmission.md) — REAL GLASS (KHR_materials_transmission / _ior / _volume), traced. What a
// transmissive pixel sees through itself (`tm` its GB3: transmission, ior, thickness — 0 thin-walled): the ray refracted
// through a GGX microfacet (rough glass is frosted; Ray Reconstruction smooths it, as the reflections), into the volume,
// to its REAL far side — the spec's thickness is a hint for rasterisers — where it bends out again (total internal
// reflection turns it back inside), tinted on the way by Beer's law over the distance inside (attenuationColor ^
// (d / attenuationDistance), the far side's material row). The ray is FOLLOWED through every glass surface it meets —
// out of a concave shape and into it again (a dragon's coils), into another piece of glass, through a thin sheet — up to
// REFR_STEPS interfaces; what it then meets is seen_at's, a miss the room, and a ray still in glass after the last
// step the room along its way (never black: a lost path is the dark speck Ray Reconstruction keeps). Thin-walled: straight
// on, a rough sheet spreading it as its reflection lobe mirrored through the surface; later glass is tinted by its base
// colour as the first is (fs_light's weight). Something solid inside the glass is seen where the ray meets it.
const REFR_STEPS: u32 = 8u;
fn seen_room(o: vec3<f32>, d: vec3<f32>, rough: f32) -> vec3<f32> { return env_sample(bd_dir(o, d), rough) * lights.env.x + ray_haze(o, d, 1e9).rgb; }
// One SEEN ray's hit, from a query of its own: one ray_query re-initialised round rt_refract's loop kept answering its
// FIRST trace in the HLSL naga writes (the ball's far side found again and again: a grey ball — test:engine-transmission),
// and declared inside the loop it has no zero value there. A function-local query is fresh at every call.
struct RHit { hit: bool, t: f32, ci: u32, prim: u32, b: vec2<f32>, o2w: mat4x3<f32>, w2o: mat4x3<f32> };
fn trace_seen(o: vec3<f32>, d: vec3<f32>) -> RHit {
  var rq: ray_query;
  rayQueryInitialize(&rq, tlas, RayDesc(0u, 2u, 0.0005, BOUNCE_MAX, o, d));
  while (rayQueryProceed(&rq)) { let cand = rayQueryGetCandidateIntersection(&rq); if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); } }
  let h = rayQueryGetCommittedIntersection(&rq);
  return RHit(h.kind != RAY_QUERY_INTERSECTION_NONE, h.t, h.instance_custom_data, h.primitive_index, h.barycentrics, h.object_to_world, h.world_to_object);
}
// The hit's interpolated normal as the file has it (outward), unflipped — which side of the glass the ray met.
fn hit_n_out(rec: RtInst, prim: u32, b: vec2<f32>, w2o: mat4x3<f32>) -> vec3<f32> {
  let t3 = rec.off.y + prim * 3u;
  let n = (rt_vnormal(rec.off.x + rt_idx[t3]) * (1.0 - b.x - b.y) + rt_vnormal(rec.off.x + rt_idx[t3 + 1u]) * b.x + rt_vnormal(rec.off.x + rt_idx[t3 + 2u]) * b.y) * w2o;
  return n.xyz;
}
fn rt_refract(w: vec3<f32>, s: Surf, tm: vec4<f32>, dist: f32) -> vec3<f32> {
  let xi = rand2(g_px, 0x1b873593u);
  let eps = 0.01 + 0.002 * dist;
  var d: vec3<f32>;
  if (tm.z <= 0.0) { let r = ggx_vndf(s, xi); d = normalize(r - 2.0 * dot(r, s.n) * s.n); }
  else { d = refract(-s.v, ggx_h(s, xi), 1.0 / max(tm.y, 1.0)); }
  if (dot(d, d) < 1e-6) { return vec3<f32>(0.0); }
  var o = w - s.n * eps;
  var thr = vec3<f32>(1.0);
  for (var k = 0u; k < REFR_STEPS; k = k + 1u) {
    let h = trace_seen(o, d);
    if (!h.hit) { return thr * seen_room(o, d, s.rough); }
    let rec = rt_inst[h.ci];
    // Not glass (a picture, something solid, the floor): seen where the ray meets it.
    var glass = rec.off.z == 0u && mat_row(rec) && rec.off.x != 0xffffffffu;
    if (glass) { glass = rt_mat[rec.ext.x - 1u].tm.x > 0.0; }
    if (!glass) { return thr * seen_at(o, d, h.t, h.ci, h.prim, h.b, h.o2w, h.w2o, s.rough); }
    // (field by field: naga's HLSL writer cannot copy the whole row out of the storage buffer)
    let mtm = rt_mat[rec.ext.x - 1u].tm;
    let mta = rt_mat[rec.ext.x - 1u].ta;
    let leaving = dot(hit_n_out(rec, h.prim, h.b, h.w2o), d) > 0.0;
    // Beer's law over the stretch just crossed inside this glass (its far side's material).
    if (leaving && mtm.w > 0.0) { thr = thr * pow(max(mta.rgb, vec3<f32>(1e-4)), vec3<f32>(h.t / mtm.w)); }
    let hm = hit_mat(rec, h.prim, h.b, o, d, h.o2w, h.w2o);
    let p = o + d * h.t;
    let n = hm.s.n;   // toward the side the ray came from
    if (!leaving) { thr = thr * hm.s.base; }   // entering more glass: its colour, as the first surface's
    if (mtm.z <= 0.0) { o = p - n * 0.002; continue; }   // a thin sheet: straight through
    let hx = ggx_h(Surf(hm.s.base, n, -d, 0.0, hm.s.rough), rand2(g_px, 0x5bd1e995u + k * 2u));
    let out = refract(d, hx, select(1.0 / max(mtm.y, 1.0), max(mtm.y, 1.0), leaving));
    if (dot(out, out) < 1e-6) { d = reflect(d, hx); o = p + n * 0.002; continue; }   // total internal reflection
    d = out;
    o = p - n * 0.002;
  }
  return thr * seen_room(o, d, s.rough);
}
fn rt_bounce(w: vec3<f32>, n: vec3<f32>, dist: f32) -> vec3<f32> {
  let o = w + n * (0.01 + 0.002 * dist);
  let u = normalize(cross(n, select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), abs(n.x) > 0.9)));
  let v = cross(n, u);
  let xi = rand2(g_px, 0x51ed270bu);
  let rr = sqrt(xi.x);
  let ph = 6.2831853 * xi.y;
  let d = normalize(u * (rr * cos(ph)) + v * (rr * sin(ph)) + n * sqrt(max(1.0 - xi.x, 0.0)));
  var rq: ray_query;
  rayQueryInitialize(&rq, tlas, RayDesc(0u, 2u, 0.001, BOUNCE_MAX, o, d));
  while (rayQueryProceed(&rq)) { let cand = rayQueryGetCandidateIntersection(&rq); if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); } }
  let h = rayQueryGetCommittedIntersection(&rq);
  if (h.kind == RAY_QUERY_INTERSECTION_NONE) { return vec3<f32>(0.0); }
  let rec = rt_inst[h.instance_custom_data];
  if (rec.off.z == 3u || rec.off.z == 4u) { return vec3<f32>(0.0); }   // DARK; a SCREEN (rt_screens counts its light)
  if (rec.off.z != 0u && lights.fl.x < 0.5) { return vec3<f32>(0.0); }   // the screens do not light the room (Rendering)
  if (rec.ext.z != 0u) { return vec3<f32>(0.0); }   // KC5: a talent card is a person, not a light — it only stops the bounce
  if (rec.off.z != 0u) {
    // A PICTURE: its own light at the hit.
    if (rec.off.w == 0u) { return rec.alb.rgb; }
    var uv = vec2<f32>(0.5);
    var lod = f32(textureNumLevels(emit_tex) - 1u);
    if (rec.off.z == 1u && rec.off.x != 0xffffffffu) {
      let t3 = rec.off.y + h.primitive_index * 3u;
      let b = h.barycentrics;
      uv = rt_vuv(rec.off.x + rt_idx[t3]) * (1.0 - b.x - b.y) + rt_vuv(rec.off.x + rt_idx[t3 + 1u]) * b.x + rt_vuv(rec.off.x + rt_idx[t3 + 2u]) * b.y;
      lod = 0.0;
    }
    return rec.alb.rgb * textureSampleLevel(emit_tex, emit_samp, uv, i32(rec.off.w - 1u), lod).rgb;
  }
  // P2: the hit's own maps (hit_mat); its glow lights the room as a picture's does (the same Rendering switch).
  let hm = hit_mat(rec, h.primitive_index, h.barycentrics, o, d, h.object_to_world, h.world_to_object);
  let f00 = g_f0;
  let kd0 = g_kd;
  set_tm(hm.tm);   // T1: the hit's own F0 and diffuse
  let lit_hit = bounce_light(o + d * h.t, hm.s);
  g_f0 = f00;
  g_kd = kd0;
  return lit_hit + select(vec3<f32>(0.0), hm.emis, lights.fl.x > 0.5);
}
fn rt_first_hit(o: vec3<f32>, d: vec3<f32>, tmax: f32) -> f32 {
  var rq: ray_query;
  rayQueryInitialize(&rq, tlas, RayDesc(0u, 0xFFu, 0.0, tmax, o, d));
  while (rayQueryProceed(&rq)) { let cand = rayQueryGetCandidateIntersection(&rq); if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); } }
  let h = rayQueryGetCommittedIntersection(&rq);
  if (h.kind == RAY_QUERY_INTERSECTION_NONE) { return -1.0; }
  return h.t;
}
fn rt_debug(w: vec3<f32>) -> vec4<f32> {
  let o = cam.eye.xyz;
  let v = w - o;
  let dist = length(v);
  let t = rt_first_hit(o, v / max(dist, 1e-6), dist * 2.0 + 1.0);
  if (t < 0.0) { return vec4<f32>(0.0, 0.0, 1.0, 1.0); }
  if (abs(t - dist) < 0.01 + 0.005 * dist) { return vec4<f32>(0.0, 1.0, 0.0, 1.0); }
  return vec4<f32>(1.0, 0.0, 0.0, 1.0);
}
"#;
/// P5 — the HDRI's lifted lights (sun_dir … env_suns), in every module that lights with the rest atlas on a ray-tracing
/// device: the lighting pass, and (glass) the forward scene module.
const SUN_WGSL: &str = r#"
// P5 (plans/engine-p-pbr-hdri.md) — THE HDRI'S BRIGHT PART AS LIGHTS (envAtlas.ts liftSuns: the sun, a studio's
// softboxes — what was lifted out of env_map's atlas, so nothing is lit twice). Each is a disc of directions: a point of
// it drawn per pixel and frame (its soft shadow, which Ray Reconstruction smooths), its light the irradiance it carries
// × the surface's BRDF × the cosine, a ray to the sky for its shadow. Turned with the environment (lights.ev: azimuth φ
// becomes φ − θ — P3's sun test).
fn sun_dir(k: u32, xi: vec2<f32>) -> vec3<f32> {
  let a = lights.sun[k * 2u];
  let c = normalize(vec3<f32>(lights.ev.x * a.x + lights.ev.y * a.z, a.y, -lights.ev.y * a.x + lights.ev.x * a.z));
  let ct = 1.0 - xi.x * (1.0 - a.w);
  let st = sqrt(max(1.0 - ct * ct, 0.0));
  let ph = 6.2831853 * xi.y;
  let u = normalize(cross(c, select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), abs(c.x) > 0.9)));
  let v = cross(c, u);
  return normalize(u * (st * cos(ph)) + v * (st * sin(ph)) + c * ct);
}
fn sun_u(k: u32, l: vec3<f32>, s: Surf) -> vec3<f32> {
  return lights.sun[k * 2u + 1u].rgb * lights.env.x * brdf_direct(s, l) * max(dot(s.n, l), 0.0);
}
// What of the sky along l reaches p: nothing that CASTS in the way (alpha-cut leaves cut it) — glass (BLEND) is in the scene
// only to be SEEN (with every mask a glass roof stopped the sun as if it were solid) — and (T3) real glass tinting it.
fn sun_vis(p: vec3<f32>, n: vec3<f32>, l: vec3<f32>) -> vec3<f32> {
  return shadow_ray(p + n * (0.01 + 0.002 * length(cam.eye.xyz - p)), l, 1e5);
}
// The HDRI's lights at a pixel: one picked ∝ its light (RIS over at most four), one ray. `gnd` — the Grounded backdrop's
// ground, whose photograph ALREADY holds the sunlight: what it gets is only the shadow, the light × (V − 1).
fn env_suns(p: vec3<f32>, s: Surf, gnd: bool) -> vec3<f32> {
  let ns = u32(lights.bd2.y);
  if (ns == 0u) { return vec3<f32>(0.0); }
  var wsum = 0.0;
  var pu = vec3<f32>(0.0);
  var pw = 1.0;
  var pl = vec3<f32>(0.0, 1.0, 0.0);
  let r = rand2(g_px, 0x85ebca6bu);
  for (var k = 0u; k < ns; k = k + 1u) {
    let l = sun_dir(k, rand2(g_px, 0x9e3779b9u + k * 2u));
    let u = sun_u(k, l, s);
    let wl = dot(u, vec3<f32>(0.2126, 0.7152, 0.0722));
    if (wl <= 0.0) { continue; }
    wsum = wsum + wl;
    if (fract(r.x + f32(k) * 0.6180340) * wsum < wl) { pu = u; pw = wl; pl = l; }
  }
  if (wsum <= 0.0) { return vec3<f32>(0.0); }
  let e = pu * (wsum / pw);
  let vis = sun_vis(p, s.n, pl);
  return select(e * vis, e * (vis - 1.0), gnd);
}
// GLASS (fs_glass, forward over the deferred frame): it reads the same rest atlas, so without these the panorama's sun
// is missing from it altogether. Every lifted light at its cone's centre, one ray each (≤ 4) — no per-pixel pick: the
// glass is blended over the frame after Ray Reconstruction's guides are laid down, so a stochastic pick would stay grain.
fn env_suns_glass(p: vec3<f32>, s: Surf) -> vec3<f32> {
  let ns = u32(lights.bd2.y);
  var sum = vec3<f32>(0.0);
  for (var k = 0u; k < ns; k = k + 1u) {
    let l = sun_dir(k, vec2<f32>(0.0));
    let u = sun_u(k, l, s);
    if (dot(u, vec3<f32>(1.0)) <= 0.0) { continue; }
    sum = sum + u * sun_vis(p, s.n, l);
  }
  return sum;
}
"#;
const SUN_STUB_WGSL: &str = r#"
fn env_suns(p: vec3<f32>, s: Surf, gnd: bool) -> vec3<f32> { return vec3<f32>(0.0); }
fn env_suns_glass(p: vec3<f32>, s: Surf) -> vec3<f32> { return vec3<f32>(0.0); }
"#;
const RT_STUB_WGSL: &str = r#"
fn rt_debug(w: vec3<f32>) -> vec4<f32> { return vec4<f32>(1.0, 0.0, 1.0, 1.0); }
fn rt_bounce(w: vec3<f32>, n: vec3<f32>, dist: f32) -> vec3<f32> { return vec3<f32>(0.0); }
fn rt_screens(w: vec3<f32>, n: vec3<f32>, dist: f32) -> vec3<f32> { return vec3<f32>(0.0); }
fn rt_reflect(w: vec3<f32>, s: Surf, dist: f32) -> vec4<f32> { return vec4<f32>(0.0, 0.0, 0.0, 1000.0); }
// T5 replaces it (screen-space): without rays, the room behind it.
fn rt_refract(w: vec3<f32>, s: Surf, tm: vec4<f32>, dist: f32) -> vec3<f32> { return env_sample(-s.v, s.rough) * lights.env.x; }
"#;
/// R1-3 — THE SHADOW RAY: is the light at `l` seen from `o`? Only placements that CAST (mask bit 1, rt.rs) stop it, the
/// first hit ends the search, and the ray stops 0.3 m short of the light — as the atlas's shadow camera began 0.5 m out,
/// so a head's own housing round its lens never shadows it.
const RT_CORE_WGSL: &str = r#"
@group(3) @binding(16) var tlas: acceleration_structure;
// R4-3 / R1-3b — what a ray hit (rt.rs): the instance records, the vertex and index pools — in the lights group, so every
// module that traces reads them (R1-3b: the shadow rays of the forward pass and the haze too) — and the alpha masks.
struct RtInst { off: vec4<u32>, alb: vec4<f32>, ext: vec4<u32> };   // P2: ext.x — its material row + 1 (0: none)
@group(3) @binding(17) var<storage, read> rt_inst: array<RtInst>;
@group(3) @binding(18) var<storage, read> rt_vtx: array<f32>;
@group(3) @binding(19) var<storage, read> rt_idx: array<u32>;
@group(3) @binding(20) var mask_tex: texture_2d_array<f32>;
@group(3) @binding(21) var mask_samp: sampler;
fn rt_vuv(i: u32) -> vec2<f32> { return vec2<f32>(rt_vtx[i * 8u + 6u], rt_vtx[i * 8u + 7u]); }
// R1-3b — ALPHA-MASKED LEAVES: a candidate hit on a masked material (its BLAS not opaque) counts only where its texture is
// solid — the mask atlas at the hit's UV against the material's cutoff (rt::mask_code); every other hit counts. Each ray
// query proceeds through its candidates with this (`while rayQueryProceed … confirm`): an opaque scene has none.
fn rt_alpha_ok(inst: u32, prim: u32, b: vec2<f32>) -> bool {
  let rec = rt_inst[inst];
  // KC5: a TALENT CARD (a picture record) carries its live matte in ext.z — tested like a leaf's mask; else a lit / dark
  // record's own mask in off.w.
  var code = rec.off.w;
  if (rec.ext.z != 0u) { code = rec.ext.z; } else if (rec.off.z != 0u && rec.off.z != 3u) { return true; }
  let mw = code & 0xffffu;
  if (mw == 0u || rec.off.x == 0xffffffffu) { return true; }
  let t3 = rec.off.y + prim * 3u;
  let uv = rt_vuv(rec.off.x + rt_idx[t3]) * (1.0 - b.x - b.y) + rt_vuv(rec.off.x + rt_idx[t3 + 1u]) * b.x + rt_vuv(rec.off.x + rt_idx[t3 + 2u]) * b.y;
  return textureSampleLevel(mask_tex, mask_samp, uv, i32(mw - 1u), 0.0).r >= f32(code >> 16u) / 255.0;
}
// KC5: a talent card's picture is sampled through its crop (ext.w, rt.rs card_crop); every other record as it is.
fn card_uv(rec: RtInst, uv: vec2<f32>) -> vec2<f32> {
  if (rec.ext.w == 0u) { return uv; }
  let c = unpack4x8unorm(rec.ext.w);
  return vec2<f32>(c.x + uv.x * c.y, c.z + uv.y * c.w);
}
// Q4 (plans/engine-q-quality.md) — RAY-TRACED AMBIENT OCCLUSION: cosine-distributed rays of RT_AO_R metres from the
// surface against the scene's casters (no halo past an edge; what is off screen still occludes), each hit weighed by
// how near it is; a new set of directions each frame and pixel, which DLAA's accumulation averages (lights.q.y rays
// a pixel: 1 with DLSS, 4 alone).
const RT_AO_R: f32 = 0.6;
fn rt_ao(w: vec3<f32>, n: vec3<f32>, dist: f32) -> f32 {
  // Off the surface by more the further it is: the depth it was rebuilt from loses precision with distance, and a far
  // floor seen at a grazing angle must not occlude itself.
  let o = w + n * (0.01 + 0.002 * dist);   // dist: the eye's distance (this text has no camera of its own)
  let u = normalize(cross(n, select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), abs(n.x) > 0.9)));
  let v = cross(n, u);
  let nr = max(lights.q.y, 1.0);
  let r2 = vec2<f32>(0.7548777, 0.5698403);
  let base = rand2(g_px, 0x9e3779b9u);
  var occ = 0.0;
  // At function scope: declared in the loop, naga's HLSL writer zero-fills it each turn and cannot name the type (a
  // panic at pipeline creation — shader_tests).
  var rq: ray_query;
  for (var i = 0.0; i < nr; i = i + 1.0) {
    let xi = fract(base + r2 * (i * 17.0));
    let rr = sqrt(xi.x);
    let ph = 6.2831853 * xi.y;
    let d = u * (rr * cos(ph)) + v * (rr * sin(ph)) + n * sqrt(max(1.0 - xi.x, 0.0));
    rayQueryInitialize(&rq, tlas, RayDesc(0u, 1u, 0.001, lights.env.y, o, d));
    while (rayQueryProceed(&rq)) { let cand = rayQueryGetCandidateIntersection(&rq); if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); } }
    let h = rayQueryGetCommittedIntersection(&rq);
    if (h.kind != RAY_QUERY_INTERSECTION_NONE) { occ = occ + (1.0 - h.t / lights.env.y); }
  }
  // Squared: about the strength of the screen-space term it replaces (POWER 3 over its own estimate).
  let a = clamp(1.0 - occ / nr, 0.0, 1.0);
  return a * a;
}
// A head's shadow ray: from `o` toward `l` (a point of its lens disc), the first `keep` of the way — up to its lens face.
fn spot_ray(o: vec3<f32>, l: vec3<f32>, keep: f32) -> vec3<f32> {
  let v = l - o;
  let d = length(v);
  return shadow_ray(o, v / max(d, 1e-5), d * keep);
}
// T3 (plans/engine-t-transmission.md) — what of a light reaches o along dir (tmax short of it), as a COLOUR: 0 where a
// caster (CASTS) stands in the way, else the product of the real glass it crosses (TINTS — each crossing the record's
// ext.y tint, view3d's glass_tint): an amber dragon throws an amber shadow; no caustics (the light is not focused).
fn shadow_ray(o: vec3<f32>, dir: vec3<f32>, tmax: f32) -> vec3<f32> {
  var rq: ray_query;
  rayQueryInitialize(&rq, tlas, RayDesc(RAY_FLAG_TERMINATE_ON_FIRST_HIT, 5u, 0.0, tmax, o, dir));
  var tint = vec3<f32>(1.0);
  while (rayQueryProceed(&rq)) {
    let cand = rayQueryGetCandidateIntersection(&rq);
    let tc = rt_inst[cand.instance_custom_data].ext.y;
    if (tc != 0u) { tint = tint * unpack4x8unorm(tc).rgb; }
    else if (rt_alpha_ok(cand.instance_custom_data, cand.primitive_index, cand.barycentrics)) { rayQueryConfirmIntersection(&rq); }
  }
  let h = rayQueryGetCommittedIntersection(&rq);
  return select(tint, vec3<f32>(0.0), h.kind != RAY_QUERY_INTERSECTION_NONE);
}
"#;
const RT_CORE_STUB_WGSL: &str = r#"
fn spot_ray(o: vec3<f32>, l: vec3<f32>, keep: f32) -> vec3<f32> { return vec3<f32>(1.0); }
fn rt_ao(w: vec3<f32>, n: vec3<f32>, dist: f32) -> f32 { return 1.0; }
"#;
fn cluster_cs_wgsl() -> String { format!("{CLUSTER_WGSL}{CLUSTER_CS_WGSL}") }
fn volume_wgsl(rt: bool) -> String { format!("{}{LIGHTS_WGSL}{}{CLUSTER_WGSL}{VOLUME_WGSL}", rt_prefix(rt), rt_core(rt)) }

// D5c — THE HAZE AS A VOLUME (plans/engine-d5-volumetrics-gobos.md; owner 2026-11-29: a froxel grid, the haze the
// scene's slider). The view's frustum cut into VOL_X × VOL_Y × VOL_Z cells — the depth in slices growing exponentially
// from VOL_NEAR to VOL_FAR, as the lighting's clusters are cut — each lit by the spots its cluster lists (D2a), through
// the SAME shadow atlas (D3a: a beam is cut by a truss) and the SAME gobo (D5b: its pattern hangs in the air) as the
// surfaces; then each column integrated front to back (in-scattered light, transmittance); then each pixel takes what
// lies in front of its depth. It replaces Rendered's additive cones (which a truss never stopped).
pub const VOL_X: u32 = 256;
pub const VOL_Y: u32 = 144;
pub const VOL_Z: u32 = 64;
const VOL_NEAR: f32 = 0.3;
/// Q2b: this frame's share of the accumulated beams (the rest the moved history) — ~20 frames to settle.
const BEAM_ALPHA: f32 = 0.15;
const VOL_FAR: f32 = 60.0;
/// The haze's look at the slider's value h: in-scattering VOL_SCATTER × h (an isotropic phase), extinction
/// VOL_EXTINCT × h a metre — a stage haze barely dims what is behind it; tuned against the D4 cones' brightness.
const VOL_SCATTER: f32 = 0.9;
const VOL_EXTINCT: f32 = 0.025;
/// Q4: ARTLUX_VIEW3D_RTAO=0 — the screen-space AO (ao.rs) again where rays could trace it (an A / B).
fn rt_ao_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_RTAO").map_or(true, |v| v != "0"))
}
/// Q3: ARTLUX_VIEW3D_SOFT=0 — the shadow rays aim at the lens's centre again (hard shadows; an A / B).
fn soft_shadows_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_SOFT").map_or(true, |v| v != "0"))
}
/// R4-3: ARTLUX_VIEW3D_BOUNCE — 0 no bounce; 'all' a bounce in every ray-traced Rendered frame; else (the default) only
/// where Ray Reconstruction denoises it (one noisy ray a pixel is its input, not a picture without it).
fn bounce_mode() -> u8 {
    static M: std::sync::OnceLock<u8> = std::sync::OnceLock::new();
    *M.get_or_init(|| match std::env::var("ARTLUX_VIEW3D_BOUNCE").as_deref() { Ok("0") => 0, Ok("all") => 2, _ => 1 })
}
/// R2: photo mode (the path tracer refining a still view) — `ARTLUX_VIEW3D_PHOTO=1` until R2-2's toggle.
fn photo_env() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_PHOTO").is_ok_and(|v| v == "1"))
}
/// R2-2: one line of JSON to the host (main relays it to the editor) — as every engine message, under stdout's lock.
fn tell_host(line: String) {
    use std::io::Write;
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
}
/// R2-2: photo mode's progress for the editor's 3D panel: refining (samples so far), done, idle.
fn photo_msg(state: &str, samples: u32, of: u32) -> String {
    format!(r#"{{"type":"view3dPhoto","state":"{state}","samples":{samples},"of":{of}}}"#)
}
/// R2-2 — SAVE STILL: the frame about to be presented, copied out (the surface was configured COPY_SRC where it can be),
/// read back, and written as a PNG on a thread of its own (a 4K PNG takes a while to compress); answered `view3dSaved`.
/// What the window shows is what is saved — overlays (a selection's handles) included.
fn save_frame(gpu: &Gpu, tex: &wgpu::Texture, format: wgpu::TextureFormat, id: u64, path: String) {
    let answer = move |ok: Result<String, String>| tell_host(match ok {
        Ok(p) => serde_json::json!({ "type": "view3dSaved", "id": id, "ok": true, "path": p }).to_string(),
        Err(e) => serde_json::json!({ "type": "view3dSaved", "id": id, "ok": false, "error": e }).to_string(),
    });
    if !tex.usage().contains(wgpu::TextureUsages::COPY_SRC) { answer(Err("this window cannot be copied (the display driver does not allow it)".into())); return; }
    let bgra = matches!(format, wgpu::TextureFormat::Bgra8Unorm | wgpu::TextureFormat::Bgra8UnormSrgb);
    if !bgra && !matches!(format, wgpu::TextureFormat::Rgba8Unorm | wgpu::TextureFormat::Rgba8UnormSrgb) { answer(Err(format!("the window's format {format:?} is not 8-bit"))); return; }
    let (w, h) = (tex.width(), tex.height());
    let row = (w * 4).div_ceil(256) * 256;
    let d = &gpu.device;
    let buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("save still"), size: row as u64 * h as u64, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let mut enc = d.create_command_encoder(&Default::default());
    enc.copy_texture_to_buffer(tex.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &buf, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: Some(h) } },
        wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
    gpu.queue.submit([enc.finish()]);
    let (tx, rx) = std::sync::mpsc::channel();
    buf.slice(..).map_async(wgpu::MapMode::Read, move |r| { let _ = tx.send(r); });
    let idx = gpu.queue.submit(std::iter::empty()); let _ = d.poll(wgpu::PollType::Wait { submission_index: Some(idx), timeout: None });
    if !matches!(rx.recv(), Ok(Ok(()))) { answer(Err("the frame could not be read back".into())); return; }
    let mut rgba = Vec::with_capacity((w * h * 4) as usize);
    {
        let Ok(data) = buf.slice(..).get_mapped_range() else { answer(Err("the frame could not be read back".into())); return; };
        for y in 0..h as usize {
            let line = &data[y * row as usize..y * row as usize + w as usize * 4];
            for px in line.chunks_exact(4) { if bgra { rgba.extend_from_slice(&[px[2], px[1], px[0], 255]); } else { rgba.extend_from_slice(&[px[0], px[1], px[2], 255]); } }
        }
    }
    buf.unmap();
    let _ = std::thread::Builder::new().name("save still".into()).spawn(move || {
        let r = image::save_buffer(&path, &rgba, w, h, image::ColorType::Rgba8).map(|_| path.clone()).map_err(|e| e.to_string());
        if let Ok(p) = &r { eprintln!("artlux-engine: 3D view saved {p} ({w}×{h})"); }
        answer(r);
    });
}
/// R1-3b: the alpha-mask atlas — layers (masked file images at once) and their size.
const MASK_LAYERS: u32 = 64;
const MASK_SIZE: u32 = 512;
/// KC5: the atlas's LAST layers are the talent cards' live mattes (a cut-out screen's picture alpha, cropped, rewritten
/// when its picture changes) — files fill from the first. A card past these casts no ray shadow.
const CARD_MASKS: u32 = 8;
/// KC5: a card's matte into its mask layer — the picture's alpha through the card's crop (uv' = (cw·u + l, ch·v + t)).
const CARD_MASK_WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> xf: vec4<f32>;
struct O { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> O {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  var o: O;
  o.pos = vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  o.uv = vec2<f32>(x, y);
  return o;
}
@fragment fn fs(i: O) -> @location(0) vec4<f32> {
  return vec4<f32>(textureSampleLevel(src, smp, vec2<f32>(xf.z + i.uv.x * xf.x, xf.w + i.uv.y * xf.y), 0.0).a, 0.0, 0.0, 1.0);
}
"#;
/// R1-3b: an RGBA8 image's ALPHA, box-filtered to MASK_SIZE² (each texel the mean of what it covers) — what a ray tests.
fn mask_alpha(w: u32, h: u32, px: &[u8]) -> Vec<u8> {
    let (w, h) = (w.max(1) as usize, h.max(1) as usize);
    let n = MASK_SIZE as usize;
    let mut out = vec![255u8; n * n];
    if px.len() < w * h * 4 { return out; }
    for ty in 0..n {
        let (y0, y1) = (ty * h / n, ((ty + 1) * h / n).max(ty * h / n + 1).min(h));
        for tx in 0..n {
            let (x0, x1) = (tx * w / n, ((tx + 1) * w / n).max(tx * w / n + 1).min(w));
            let (mut s, mut c) = (0u32, 0u32);
            for y in y0..y1 { for x in x0..x1 { s += px[(y * w + x) * 4 + 3] as u32; c += 1; } }
            out[ty * n + tx] = (s / c.max(1)) as u8;
        }
    }
    out
}
/// R2: what a frame is drawn from, in parts (the key is their hash) — named for photo mode's log.
const KEY_PARTS: usize = 7;
const KEY_PART_NAMES: [&str; KEY_PARTS] = ["the window's size", "the scene", "the LED colours", "the heads", "the camera", "a picture", "the pointer, a load or a drag"];
/// R2: how long the view is still before photo mode begins; the samples it draws without pause; a path's bounces.
const PHOTO_DELAY: Duration = Duration::from_millis(300);
const PHOTO_SAMPLES: u32 = 1024;
const PHOTO_BOUNCES: u32 = 3;
/// The values the engine was tuned to, now the defaults of the project's render settings (the shaders read them from the
/// lights block): the room fill's intensity, the traced AO's reach (m), the roughness traced reflections stop at, and
/// the share of it below which they are full (0.45 of 0.75).
const ENV_INTENSITY_DEFAULT: f32 = 0.08;
const AO_RADIUS_DEFAULT: f32 = 0.6;
const REFL_CUTOFF_DEFAULT: f32 = 0.75;
const REFL_FULL_RATIO: f32 = 0.6;
/// R2-3: the frame time photo mode aims at (several paths a pixel a frame, up to PHOTO_K_MAX) — short enough that a move
/// is answered within a frame or two.
const PHOTO_FRAME: Duration = Duration::from_millis(30);
const PHOTO_K_MAX: u32 = 16;
/// R4-4: ARTLUX_VIEW3D_RR_SPEC_HIT=0 — Ray Reconstruction is not given the reflections' hit distance (an A / B).
fn spec_hit_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_RR_SPEC_HIT").map_or(true, |v| v != "0"))
}
/// Beams in reflections: ARTLUX_VIEW3D_REFLECT_HAZE=0 — a reflected ray crosses no haze (an A / B).
fn reflect_haze_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_REFLECT_HAZE").map_or(true, |v| v != "0"))
}
/// R4-4: ARTLUX_VIEW3D_REFLECT — 0 no traced reflections (the environment's alone); 'all' in every ray-traced Rendered
/// frame; else (the default) where Ray Reconstruction denoises them.
fn reflect_mode() -> u8 {
    static M: std::sync::OnceLock<u8> = std::sync::OnceLock::new();
    *M.get_or_init(|| match std::env::var("ARTLUX_VIEW3D_REFLECT").as_deref() { Ok("0") => 0, Ok("all") => 2, _ => 1 })
}
/// R4-3b: ARTLUX_VIEW3D_SCREEN_NEE=0 — the screens' light is found by the bounce rays alone (no direct sampling; an A / B).
fn screen_nee_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_SCREEN_NEE").map_or(true, |v| v != "0"))
}
/// R4-2: ARTLUX_VIEW3D_RIS=0 — every light in a pixel's cluster traces its own shadow rays again (an A / B).
fn ris_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_RIS").map_or(true, |v| v != "0"))
}
/// R4-1: ARTLUX_VIEW3D_RR=0 — DLSS without Ray Reconstruction where it could denoise (R3's, an A / B).
fn rr_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_RR").map_or(true, |v| v != "0"))
}
/// R4-1: ARTLUX_VIEW3D_RR_LAYER=0 — under Ray Reconstruction the haze is laid over the frame it denoises (an A / B).
fn rr_haze_layer_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_RR_LAYER").map_or(true, |v| v != "0"))
}
/// Q2: ARTLUX_VIEW3D_BEAMS_PX=0 puts the heads' beams back in the froxel grid (an A / B).
fn beams_px_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_BEAMS_PX").map_or(true, |v| v != "0"))
}
/// ARTLUX_VIEW3D_VOLUME=0: Rendered draws the additive cones again (an A / B, and a fallback).
fn volume_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_VOLUME").map_or(true, |v| v != "0"))
}
const VOLUME_WGSL: &str = r#"
const VX: u32 = 256u;
const VY: u32 = 144u;
const VZ: u32 = 64u;
// eye; fwd (unit); right × tan(half fov) × aspect; up × tan(half fov) — a cell's ray is fwd + right·x + up·y (x, y in
// NDC), so a point at view depth z is eye + ray·z. z: near, far, ln(far / near), extinction per metre; k: in-scattering,
// target width, height, A; k2: B (the view-depth of a depth-buffer value: B / (d + A)).
struct Vol { eye: vec4<f32>, fwd: vec4<f32>, right: vec4<f32>, up: vec4<f32>, z: vec4<f32>, k: vec4<f32>, k2: vec4<f32> };
@group(0) @binding(0) var<uniform> vol: Vol;
@group(0) @binding(1) var scat_out: texture_storage_3d<rgba16float, write>;
@group(3) @binding(8) var<uniform> gclu: Clu;
@group(3) @binding(9) var<storage, read> gccount: array<u32>;
@group(3) @binding(10) var<storage, read> gcidx: array<u32>;
fn slice_depth(z: f32) -> f32 { return vol.z.x * exp(vol.z.z * z / f32(VZ)); }
@compute @workgroup_size(8, 8, 1) fn cs_scatter(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= VX || g.y >= VY || g.z >= VZ) { return; }
  let f = vec2<f32>((f32(g.x) + 0.5) / f32(VX), (f32(g.y) + 0.5) / f32(VY));
  let ndc = vec2<f32>(f.x * 2.0 - 1.0, 1.0 - f.y * 2.0);
  let ray = vol.fwd.xyz + vol.right.xyz * ndc.x + vol.up.xyz * ndc.y;
  let w = vol.eye.xyz + ray * slice_depth(f32(g.z) + 0.5);
  let c = cluster_index(gclu, f * vol.k.yz, w);
  var sum = vec3<f32>(0.0);
  let n = min(gccount[c], CMAX);
  for (var i = 0u; i < n; i = i + 1u) {
    let k = gcidx[c * CMAX + i];
    // Q2 / V1: the heads' cones AND the LED lights are per pixel (cs_beams); the grid keeps the projectors.
    if (vol.k2.z > 0.5) { continue; }
    sum = sum + spot_air(k, w);
  }
  sum = sum + proj_air(w);   // D5d: the projectors' beams
  // Isotropic phase (1 / 4π) × the in-scattering coefficient; alpha: the extinction.
  textureStore(scat_out, g, vec4<f32>(sum * vol.k.x * 0.0795775, vol.z.w));
}

// Q2 (plans/engine-q-quality.md) — THE HEADS' BEAMS PER PIXEL. The froxel grid samples a cell (~5 × 5 px) once: a beam
// narrower than a cell came out stair-stepped, or as beads. Here each pixel walks its tile's clusters from the eye to
// its surface; in each depth slice, every spot the cluster lists is clipped to the stretch of the view ray inside its
// cone (the cone's two sides, in front of the lens, within its range) and that stretch sampled at Q2_N jittered points
// through spot_air — the same light the grid used (distance, cone, shadow, gobo). The jitter moves every frame; DLAA's
// accumulation smooths it (without DLSS, more points). Output: the light scattered toward the eye, for fs_vol_apply.
@group(0) @binding(2) var bdepth: texture_depth_2d;
@group(0) @binding(3) var beam_out: texture_storage_2d<rgba16float, write>;
fn ign(p: vec2<f32>) -> f32 { return fract(52.9829189 * fract(dot(p, vec2<f32>(0.06711056, 0.00583715)))); }
// B1 (plans/engine-r-pathtracing-dlss.md, after R4-2) — EACH CROSSING ONCE. The beams used to walk the pixel's 24
// cluster slices and, in each, clip every listed spot to the slice and sample that piece: a wide cone seen along its
// length was tested and sampled in every slice it crossed (each sample a shadow ray) and, with 100 overlapping heads,
// every pixel ran ~a thousand cone tests, nearly all repeats (4K, 100 wide heads: 16 ms, spikes past 150 ms). Now the
// workgroup first gathers the UNION of what its tiles' columns list — a bitmask over the light budget, in workgroup
// memory — and each pixel meets each of those spots once, over its whole ray to the surface: one cone test, and the
// crossing (ONE stretch: a cone is convex, the lens plane cuts its back nappe) sampled once, whole. The union is a
// superset for a given pixel; a spot its ray misses costs one cone test and adds nothing.
const MASK_WORDS: u32 = 32u;   // beams::MAX_LIGHTS / 32 (asserted beside the pipeline)
var<workgroup> wmask: array<atomic<u32>, 32>;
@compute @workgroup_size(8, 8, 1) fn cs_beams(@builtin(global_invocation_id) g: vec3<u32>, @builtin(workgroup_id) wg: vec3<u32>,
    @builtin(local_invocation_index) li: u32) {
  let size = vec2<u32>(u32(vol.k.y), u32(vol.k.z));
  if (vol.k2.z < 0.5) {
    if (g.x < size.x && g.y < size.y) { textureStore(beam_out, vec2<i32>(g.xy), vec4<f32>(0.0)); }
    return;
  }
  // The union of the columns of the (at most 2 × 2) tiles this workgroup's 8 × 8 pixels fall in.
  if (li < MASK_WORDS) { atomicStore(&wmask[li], 0u); }
  workgroupBarrier();
  let p0 = vec2<f32>(wg.xy * 8u);
  let p1 = min(p0 + 7.5, vec2<f32>(size) - 0.5);
  let t0x = min(u32(p0.x / gclu.dim.x * f32(CX)), CX - 1u);
  let t1x = min(u32(p1.x / gclu.dim.x * f32(CX)), CX - 1u);
  let t0y = min(u32(p0.y / gclu.dim.y * f32(CY)), CY - 1u);
  let t1y = min(u32(p1.y / gclu.dim.y * f32(CY)), CY - 1u);
  let ntx = t1x - t0x + 1u;
  let ntiles = ntx * (t1y - t0y + 1u);
  for (var q = li; q < ntiles * CZ; q = q + 64u) {
    let tile = q % ntiles;
    let c = ((q / ntiles) * CY + t0y + tile / ntx) * CX + t0x + tile % ntx;
    let n = min(gccount[c], CMAX);
    for (var i = 0u; i < n; i = i + 1u) {
      let k = gcidx[c * CMAX + i];
      atomicOr(&wmask[k >> 5u], 1u << (k & 31u));
    }
  }
  workgroupBarrier();
  if (g.x >= size.x || g.y >= size.y) { return; }
  g_rays = 1.0;
  let px = vec2<f32>(g.xy) + 0.5;
  let f = px / vol.k.yz;
  let ray = vol.fwd.xyz + vol.right.xyz * (f.x * 2.0 - 1.0) + vol.up.xyz * (1.0 - f.y * 2.0);
  let rl = length(ray);
  let r = ray / rl;
  let o = vol.eye.xyz;
  let zs = min(vol.k2.x / (textureLoad(bdepth, vec2<i32>(g.xy), 0) + vol.k.w), 200.0);   // the surface's view depth (sky: 200 m)
  let tz = zs * rl;
  let nn = max(vol.k2.w, 1.0);
  let jit = fract(ign(px) + vol.k2.y * 0.6180340);
  var sum = vec3<f32>(0.0);
  for (var wi = 0u; wi < MASK_WORDS; wi = wi + 1u) {
    var bits = atomicLoad(&wmask[wi]);
    while (bits != 0u) {
      let k = wi * 32u + firstTrailingBit(bits);
      bits = bits & (bits - 1u);
      let sp = spots[k];
      if (sp.cone.x < -1.0) { sum = sum + omni_glow(sp, o, r, 0.0, tz, vol.z.w); continue; }
      let span = cone_span(sp, o, r, 0.0, tz);
      if (span.x >= span.y) { continue; }
      // V1 — EQUIANGULAR sampling (Kulla & Fajardo 2012): the points spread evenly in the ANGLE seen from the lens, so
      // they crowd where the light does — near the lens, where the haze glows hardest. Spread evenly along the ray
      // they missed that glow, or hit it once and spiked; then the bloom had to fake it.
      let t0 = dot(sp.pos.xyz - o, r);
      let hh = max(length(o + r * t0 - sp.pos.xyz), 1e-3);
      let ta = atan((span.x - t0) / hh);
      let tb = atan((span.y - t0) / hh);
      for (var j = 0.0; j < nn; j = j + 1.0) {
        let th = mix(ta, tb, (j + jit) / nn);
        let t = t0 + hh * tan(th);
        let w_t = (tb - ta) * (hh * hh + (t - t0) * (t - t0)) / (hh * nn);   // 1 / (pdf · n)
        g_px = px + vec2<f32>(j * 37.0, f32(k) * 11.0);   // Q3: each sample its own point of the lens
        sum = sum + spot_air(k, o + r * t) * (w_t * exp(-vol.z.w * t));
      }
    }
  }
  textureStore(beam_out, vec2<i32>(g.xy), vec4<f32>(sum * vol.k.x * 0.0795775, 1.0));
}
"#;
// Q2b — THE BEAMS ACCUMULATED OVER FRAMES. A few jittered points per crossing make the per-pixel beams flicker frame
// to frame — worst on a thin feature (a gobo's sheet seen edge on: most frames miss it, one hits it hard), and DLAA
// clamps flicker as aliasing: it kept a third of such a sheet's light, and left a seam across it. So the beams are
// resolved here first: the last result, moved by the motion vectors, blended with this frame's (BEAM_ALPHA new),
// clamped to this frame's neighbourhood (mean ± 2.5 σ over 3 × 3) so a moving beam leaves no trail.
const BEAM_ACCUM_WGSL: &str = r#"
struct BA { size: vec4<f32> };   // w, h, alpha (1 = no history), 0
@group(0) @binding(0) var<uniform> ba: BA;
@group(0) @binding(1) var bcur: texture_2d<f32>;
@group(0) @binding(2) var bhist: texture_2d<f32>;
@group(0) @binding(3) var bmv: texture_2d<f32>;
@group(0) @binding(4) var bsamp: sampler;
@group(0) @binding(5) var bout: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1) fn cs_beam_accum(@builtin(global_invocation_id) g: vec3<u32>) {
  let size = vec2<i32>(ba.size.xy);
  let p = vec2<i32>(g.xy);
  if (p.x >= size.x || p.y >= size.y) { return; }
  let c = textureLoad(bcur, p, 0).rgb;
  var m1 = vec3<f32>(0.0);
  var m2 = vec3<f32>(0.0);
  for (var y = -1; y <= 1; y = y + 1) {
    for (var x = -1; x <= 1; x = x + 1) {
      let s = textureLoad(bcur, clamp(p + vec2<i32>(x, y), vec2<i32>(0), size - 1), 0).rgb;
      m1 = m1 + s; m2 = m2 + s * s;
    }
  }
  m1 = m1 / 9.0;
  let sd = sqrt(max(m2 / 9.0 - m1 * m1, vec3<f32>(0.0)));
  let prev = (vec2<f32>(p) + 0.5 + textureLoad(bmv, p, 0).xy) / ba.size.xy;
  var outc = c;
  if (ba.size.z < 1.0 && all(prev >= vec2<f32>(0.0)) && all(prev <= vec2<f32>(1.0))) {
    let h = clamp(textureSampleLevel(bhist, bsamp, prev, 0.0).rgb, max(m1 - 2.5 * sd, vec3<f32>(0.0)), m1 + 2.5 * sd);
    outc = mix(h, c, ba.size.z);
  }
  textureStore(bout, p, vec4<f32>(outc, 1.0));
}
"#;
const VOLUME_INTEGRATE_WGSL: &str = r#"
const VX: u32 = 256u;
const VY: u32 = 144u;
const VZ: u32 = 64u;
struct Vol { eye: vec4<f32>, fwd: vec4<f32>, right: vec4<f32>, up: vec4<f32>, z: vec4<f32>, k: vec4<f32>, k2: vec4<f32> };
@group(0) @binding(0) var<uniform> vol: Vol;
@group(0) @binding(1) var scat_in: texture_3d<f32>;
@group(0) @binding(2) var integ_out: texture_storage_3d<rgba16float, write>;
// Front to back along each column: the light scattered toward the eye so far, and what is left of what lies behind.
// A slice's own contribution is integrated over its thickness (S σ_s (1 − e^(−σ_t ds)) / σ_t) — the energy-conserving form.
@compute @workgroup_size(8, 8, 1) fn cs_integrate(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= VX || g.y >= VY) { return; }
  let f = vec2<f32>((f32(g.x) + 0.5) / f32(VX), (f32(g.y) + 0.5) / f32(VY));
  let ray_len = length(vol.fwd.xyz + vol.right.xyz * (f.x * 2.0 - 1.0) + vol.up.xyz * (1.0 - f.y * 2.0));
  var light = vec3<f32>(0.0);
  var trans = 1.0;
  var z0 = 0.0;
  for (var z = 0u; z < VZ; z = z + 1u) {
    let s = textureLoad(scat_in, vec3<i32>(i32(g.x), i32(g.y), i32(z)), 0);
    let z1 = vol.z.x * exp(vol.z.z * f32(z + 1u) / f32(VZ));
    let ds = (z1 - z0) * ray_len;
    let sigma = max(s.a, 1e-5);
    let tr = exp(-sigma * ds);
    light = light + trans * s.rgb * (1.0 - tr) / sigma;
    trans = trans * tr;
    textureStore(integ_out, vec3<i32>(i32(g.x), i32(g.y), i32(z)), vec4<f32>(light, trans));
    z0 = z1;
  }
}
"#;
const VOLUME_APPLY_WGSL: &str = r#"
struct Vol { eye: vec4<f32>, fwd: vec4<f32>, right: vec4<f32>, up: vec4<f32>, z: vec4<f32>, k: vec4<f32>, k2: vec4<f32> };
@group(0) @binding(0) var<uniform> vol: Vol;
@group(0) @binding(1) var integ: texture_3d<f32>;
@group(0) @binding(2) var vsamp: sampler;
@group(0) @binding(3) var vdepth: texture_depth_2d;
@group(0) @binding(4) var vbeams: texture_2d<f32>;   // Q2: the heads' beams, per pixel (cs_beams)
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let xy = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0);
}
// The pixel takes the haze in front of its surface (the sky: all of it, to the volume's far end): out = in·T + L, by
// the blend (src One, dst SrcAlpha).
fn vol_at(pos: vec4<f32>) -> vec4<f32> {
  let d = textureLoad(vdepth, vec2<i32>(pos.xy), 0);
  let zv = vol.k2.x / (d + vol.k.w);
  let s = clamp(log(max(zv, vol.z.x) / vol.z.x) / vol.z.z, 0.0, 1.0);
  let uv = pos.xy / vol.k.yz;
  let v = textureSampleLevel(integ, vsamp, vec3<f32>(uv, s), 0.0);
  return vec4<f32>(v.rgb + textureLoad(vbeams, vec2<i32>(pos.xy), 0).rgb, v.a);
}
@fragment fn fs_vol_apply(@builtin(position) pos: vec4<f32>) -> @location(0) vec4<f32> { return vol_at(pos); }
// R4-1: the same haze as DLSS Ray Reconstruction's TRANSPARENCY LAYER — premultiplied (the light it scatters to the
// eye) with its opacity 1 − T, so RR lays it over the frame it denoised and does not smooth the beams as lighting.
@fragment fn fs_vol_layer(@builtin(position) pos: vec4<f32>) -> @location(0) vec4<f32> {
  let v = vol_at(pos);
  return vec4<f32>(v.rgb, 1.0 - v.a);
}
"#;
// D2a-2 — CLUSTERED LIGHTING (plans/engine-d2-many-lights.md): the view cut into CX × CY screen tiles × CZ depth
// slices (exponential from the near plane to the far), and per cluster the list of spots whose CONE can reach it —
// so a pixel adds up its cluster's spots, not every spot. Shared by the compute pass that fills the lists and the
// lighting pass that reads them; the Rust side's CL_* constants are the same numbers (guarded).
const CLUSTER_WGSL: &str = r#"
const CX: u32 = 16u;
const CY: u32 = 9u;
const CZ: u32 = 24u;
const CMAX: u32 = 128u;   // spots per cluster; past it the brightest CMAX are kept (spots are sorted brightest-first)
// view: world → view; inv_proj: clip → view; zi: near, far, ln(far / near), debug (1 = the cluster heat map);
// dim: the target's width, height in pixels, the spots in use.
struct Clu { view: mat4x4<f32>, inv_proj: mat4x4<f32>, zi: vec4<f32>, dim: vec4<f32> };
// The cluster of a pixel at `px` (pixels, top-left origin) whose surface is at world `w` — ONE text for the lighting
// pass and (D3b-2) the glass drawn forward over it.
fn cluster_index(c: Clu, px: vec2<f32>, w: vec3<f32>) -> u32 {
  let vz = max(-(c.view * vec4<f32>(w, 1.0)).z, c.zi.x);
  let z = min(u32(max(log(vz / c.zi.x) / c.zi.z * f32(CZ), 0.0)), CZ - 1u);
  let x = min(u32(px.x / c.dim.x * f32(CX)), CX - 1u);
  let y = min(u32(px.y / c.dim.y * f32(CY)), CY - 1u);
  return (z * CY + y) * CX + x;
}
"#;
const CLUSTER_CS_WGSL: &str = r#"
// The same layout as LIGHTS_WGSL's Spot (pos + range, dir + decay, colour, cone cosines).
struct CSpot { pos: vec4<f32>, dir: vec4<f32>, color: vec4<f32>, cone: vec4<f32>, gob0: vec4<f32>, gob1: vec4<f32>, ext: vec4<f32> };
@group(0) @binding(0) var<uniform> clu: Clu;
@group(0) @binding(1) var<storage, read> spots: array<CSpot>;
@group(0) @binding(2) var<storage, read_write> ccount: array<u32>;
@group(0) @binding(3) var<storage, read_write> cidx: array<u32>;
// D2a-3: how many clusters had more spots than CMAX this frame (the brightest CMAX kept) — read back and logged.
@group(0) @binding(4) var<storage, read_write> over: atomic<u32>;
// The view-space point on the ray through `ndc` at view distance `z` (positive, in front of the eye).
fn at_depth(ndc: vec2<f32>, z: f32) -> vec3<f32> {
  let p = clu.inv_proj * vec4<f32>(ndc, 1.0, 1.0);
  let r = p.xyz / p.w;
  return r * (z / -r.z);
}
@compute @workgroup_size(64) fn cs_cluster(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = g.x;
  if (c >= CX * CY * CZ) { return; }
  let x = c % CX;
  let y = (c / CX) % CY;
  let z = c / (CX * CY);
  let z0 = clu.zi.x * exp(clu.zi.z * f32(z) / f32(CZ));
  let z1 = clu.zi.x * exp(clu.zi.z * f32(z + 1u) / f32(CZ));
  // Tiles count from the TOP of the screen (pixel rows go down; NDC y goes up).
  let x0 = -1.0 + 2.0 * f32(x) / f32(CX);
  let x1 = -1.0 + 2.0 * f32(x + 1u) / f32(CX);
  let y0 = 1.0 - 2.0 * f32(y + 1u) / f32(CY);
  let y1 = 1.0 - 2.0 * f32(y) / f32(CY);
  var mn = vec3<f32>(1e30);
  var mx = vec3<f32>(-1e30);
  for (var i = 0u; i < 8u; i = i + 1u) {
    let q = at_depth(vec2<f32>(select(x0, x1, (i & 1u) != 0u), select(y0, y1, (i & 2u) != 0u)), select(z0, z1, (i & 4u) != 0u));
    mn = min(mn, q);
    mx = max(mx, q);
  }
  let centre = 0.5 * (mn + mx);
  let rad = 0.5 * length(mx - mn);
  var cnt = 0u;
  for (var k = 0u; k < u32(clu.dim.z); k = k + 1u) {
    let s = spots[k];
    let apex = (clu.view * vec4<f32>(s.pos.xyz - s.dir.xyz * max(s.color.w, 0.0), 1.0)).xyz;   // Q1: the cone's apex
    let axis = normalize((clu.view * vec4<f32>(s.dir.xyz, 0.0)).xyz);
    let range = select(1e9, s.pos.w, s.pos.w > 0.0);
    let cos_o = clamp(s.cone.x, -1.0, 1.0);
    let sin_o = sqrt(max(1.0 - cos_o * cos_o, 0.0));
    // A sphere round the cluster against the spot's cone (Wronski's cone test) — conservative: a spot listed
    // here may still give a pixel nothing (one_spot returns zero there), a spot left out gives nothing anywhere
    // in the cluster.
    let v = centre - apex;
    let v1 = dot(v, axis);
    let dc = cos_o * sqrt(max(dot(v, v) - v1 * v1, 0.0)) - v1 * sin_o;
    // D6a: an OMNI light (an LED segment: its cone the whole sphere, cos −2) is a sphere of its range round its centre,
    // grown by its half length — the cone test would drop the clusters behind its axis.
    if (s.cone.x < -1.0) { if (length(v) > rad + range + s.cone.w) { continue; } }
    else if (dc > rad || v1 > rad + range + max(s.color.w, 0.0) || v1 < -rad) { continue; }
    if (cnt < CMAX) { cidx[c * CMAX + cnt] = k; }
    cnt = cnt + 1u;
  }
  ccount[c] = min(cnt, CMAX);
  if (cnt > CMAX) { atomicAdd(&over, 1u); }
}
"#;
const LIGHT_PASS_WGSL: &str = r#"
@group(1) @binding(0) var gb0: texture_2d<f32>;
@group(1) @binding(1) var gb1: texture_2d<f32>;
@group(1) @binding(2) var gb2: texture_2d<f32>;
@group(1) @binding(3) var gdepth: texture_depth_2d;
@group(1) @binding(8) var gb3: texture_2d<f32>;
@group(1) @binding(4) var<uniform> inv_vp: mat4x4<f32>;
@group(1) @binding(5) var<uniform> clu: Clu;
@group(1) @binding(6) var<storage, read> ccount: array<u32>;
@group(1) @binding(7) var<storage, read> cidx: array<u32>;
fn cluster_of(px: vec2<f32>, w: vec3<f32>) -> u32 { return cluster_index(clu, px, w); }
// R4-2 — ReSTIR DI's first stage (RIS over the cluster): every listed light's UNSHADOWED light is summed exactly (cheap);
// lights.q.y of them are drawn ∝ its luminance by weighted reservoir sampling — one stream, a reservoir a pick — and
// only those get a shadow ray, the pick's light × its visibility ÷ its probability (u · V · Σw / w: unbiased). A light
// that casts no shadow (an LED segment) is added as is. So the rays a pixel are the picks whatever the rig: 100 heads
// overlapping cost one; a lone head is exactly its old one-ray shadow.
fn ris_spots(c: u32, cnt: u32, w: vec3<f32>, s: Surf) -> vec3<f32> {
  let ns = u32(clamp(lights.q.y, 1.0, 4.0));
  var sum = vec3<f32>(0.0);
  var wsum = 0.0;
  var pick = array<u32, 4>(0u, 0u, 0u, 0u);
  var pu = array<vec3<f32>, 4>(vec3<f32>(0.0), vec3<f32>(0.0), vec3<f32>(0.0), vec3<f32>(0.0));
  var pw = array<f32, 4>(1.0, 1.0, 1.0, 1.0);
  for (var i = 0u; i < cnt; i = i + 1u) {
    let k = cidx[c * CMAX + i];
    let u = one_spot_u(k, w, s);
    let wl = dot(u, vec3<f32>(0.2126, 0.7152, 0.0722));
    if (wl <= 0.0) { continue; }
    if (spots[k].cone.x < -1.0) { sum = sum + u; continue; }
    wsum = wsum + wl;
    for (var j = 0u; j < ns; j = j + 1u) {
      if (rand2(g_px, 0x68bc21ebu + i * 8u + j).x * wsum < wl) { pick[j] = k; pu[j] = u; pw[j] = wl; }
    }
  }
  if (wsum <= 0.0) { return sum; }
  g_rays = 1.0;
  var est = vec3<f32>(0.0);
  for (var j = 0u; j < ns; j = j + 1u) {
    g_salt = j * 0x9e3779b9u;
    est = est + pu[j] * (spot_shadow(pick[j], w, s.n) * wsum / pw[j]);
  }
  g_rays = 0.0;
  g_salt = 0u;
  return sum + est / f32(ns);
}
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let xy = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0);
}
// R4-1: the lit frame and DLSS Ray Reconstruction's two guides — the diffuse and the specular albedo (the DFG term the
// shading uses: F0 · A + B), what RR divides the light by so the noise it removes is the LIGHTING's, not the texture's.
// R4-4: and the reflection's hit distance (0 where none was traced).
struct LightOut { @location(0) c: vec4<f32>, @location(1) diff: vec4<f32>, @location(2) spec: vec4<f32>, @location(3) hit: vec4<f32> };
// R4-4: traced reflections below REFL_FULL roughness, blended into the environment's up to REFL_MAX.
const REFL_FULL: f32 = 0.45;
const REFL_MAX: f32 = 0.75;
fn lo(c: vec4<f32>, diff: vec3<f32>, spec: vec3<f32>) -> LightOut { return LightOut(c, vec4<f32>(diff, 1.0), vec4<f32>(spec, 1.0), vec4<f32>(0.0)); }
// P4: what a pixel with nothing drawn shows — the backdrop along its view ray (its clear colour `c` with none).
fn bd_pixel(px: vec2<f32>, d: f32, c: vec3<f32>) -> vec3<f32> {
  if (d < 1.0 || lights.ev.z < 0.5) { return c; }
  let uv = px / vec2<f32>(textureDimensions(gdepth));
  let h = inv_vp * vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.5, 1.0);
  return bd_radiance(cam.eye.xyz, normalize(h.xyz / h.w - cam.eye.xyz));
}
// G5-1: how far a relit scan pixel is lit from its surface (fs_light) — clear of its own shadow stand-ins.
const SCAN_LIFT: f32 = 0.05;
const SCAN_PUSH: f32 = 0.12;
@fragment fn fs_light(@builtin(position) pos: vec4<f32>) -> LightOut {
  g_px = pos.xy;
  let px = vec2<i32>(pos.xy);
  let e = textureLoad(gb2, px, 0);
  let d = textureLoad(gdepth, px, 0);
  // Unlit (a picture) or nothing drawn (the background, the clear colour): emitted as is (open, in the AO-only view).
  // RR's guides: a picture's own colour as its diffuse albedo (a video is detail, not light to smooth — divided by it
  // the picture is flat), the sky the guide's 0.5 grey; neither reflects.
  if (e.a > 0.5) {
    let dg = select(clamp(e.rgb, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(0.5), d >= 1.0);
    return lo(select(vec4<f32>(bd_pixel(pos.xy, d, e.rgb), 1.0), vec4<f32>(1.0), lights.q.w > 1.5), dg, vec3<f32>(0.0));
  }
  let uv = pos.xy / vec2<f32>(textureDimensions(gdepth));
  let h = inv_vp * vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0);
  let g0 = textureLoad(gb0, px, 0);
  let g1 = textureLoad(gb1, px, 0);
  let nrm = g1.xyz;
  // G5-1: a relit SCAN pixel (GB1's marker, with a normal) is lit from SCAN_LIFT off its surface, toward its viewer: its
  // own splats' shadow stand-ins sit right on that surface, and every ray from it — shadow, haze, AO — would start inside
  // them (a scan shadowing itself everywhere). Its traced AO is left out (the capture holds its own occlusion).
  let scan = g1.w > 1.5 && dot(nrm, nrm) > 0.5;
  let w = select(h.xyz / h.w, h.xyz / h.w + nrm * SCAN_LIFT, scan);
  g_scan_push = select(0.0, SCAN_PUSH, scan);
  g_occ = 1.0 - 2.0 * e.a;   // P1: the occlusion map (gbuf)
  // P4: metalness −1 — the Grounded backdrop's ground (material()).
  let gnd = g0.a < -0.5;
  // G4-1: gb_rough — a scan pixel's GB1.w is 2 + its roughness (the SCAN marker the AO skips; splat.rs fs_consolidate).
  let s = Surf(g0.rgb, nrm, normalize(cam.eye.xyz - w), max(g0.a, 0.0), select(g1.w, min(g1.w - 2.0, 1.0), g1.w > 1.5));
  // T1: KHR_materials_transmission / _ior (GB3): the F0 and the diffuse left (g_f0, g_kd — every lighting term reads them).
  let tmv = textureLoad(gb3, px, 0);
  set_tm(tmv);
  let fab = dfg(s.rough, clamp(dot(s.n, s.v), 0.0, 1.0));
  let diff_g = s.base * (1.0 - s.metal) * g_kd;
  let spec_g = mix(vec3<f32>(g_f0), s.base, s.metal) * fab.x + vec3<f32>(fab.y);
  let c = cluster_of(pos.xy, w);
  let cnt = ccount[c];
  // R1-2, ARTLUX_VIEW3D_GB=rt: the TLAS against the raster (rt_debug).
  if (clu.zi.w > 1.5) { return lo(rt_debug(w), diff_g, spec_g); }
  // ARTLUX_VIEW3D_GB=clusters: how many spots each cluster lists — dark blue none, through green, to red at 8+.
  if (clu.zi.w > 0.5) {
    let t = clamp(f32(cnt) / 8.0, 0.0, 1.0);
    return lo(vec4<f32>(select(vec3<f32>(0.0, 0.0, 0.05), mix(vec3<f32>(0.0, 0.6, 0.1), vec3<f32>(1.0, 0.05, 0.0), t), cnt > 0u), 1.0), diff_g, spec_g);
  }
  // R4-4: a glossy surface's reflection traced (lights.r.y) — fully below REFL_FULL roughness, blended into the
  // environment's prefiltered one up to REFL_MAX (no seam), none above (a matte surface's reflection is the env's blur).
  var refl = vec3<f32>(0.0);
  var hitd = 0.0;
  if (lights.r.y > 0.5 && s.rough < lights.env.z && !gnd) {
    let t = smoothstep(lights.env.w, lights.env.z, s.rough);
    let rr = rt_reflect(w, s, length(cam.eye.xyz - w));
    refl = spec_g * rr.rgb * (1.0 - t);
    g_env_spec = t;
    hitd = rr.a;
  }
  var sum = vec3<f32>(0.0);
  if (lights.r.x > 0.5) { sum = ris_spots(c, cnt, w, s); }
  else { for (var i = 0u; i < cnt; i = i + 1u) { sum = sum + one_spot(cidx[c * CMAX + i], w, s); } }
  // P5: the HDRI's bright part, lit as lights with traced shadows (on the Grounded ground: only their shadow).
  sum = sum + env_suns(w, s, gnd);
  // Q4: traced AO on the surface's light (not its emission, not the haze in front of it); ao.rs then only copies.
  var ao = 1.0;
  if (lights.q.w > 0.5 && !scan) { ao = rt_ao(w, nrm, length(cam.eye.xyz - w)); }
  if (lights.q.w > 1.5) { return lo(vec4<f32>(vec3<f32>(ao), 1.0), diff_g, spec_g); }
  // R4-3: one bounce of the stage's light (lights.r.z) — the diffuse colour × what the bounce ray brings back; not under
  // the AO (that darkens the ambient fill, which this is not).
  var ind = vec3<f32>(0.0);
  if (lights.r.z > 0.5) { let dist = length(cam.eye.xyz - w); ind = diff_g * (rt_bounce(w, nrm, dist) + rt_screens(w, nrm, dist)) * g_occ; }
  if (gnd) { g_gnd = true; g_gphoto = bd_radiance(cam.eye.xyz, normalize(w - cam.eye.xyz)); }
  let lit = lit_from(s, sum + proj_light(w, s));
  g_gnd = false;
  // T2: real glass — the transmitted share (the dielectric's diffuse given over, past the Fresnel reflection, tinted by
  // the base colour) × what is seen through it. RR's guide: that share is specular albedo (light passing a smooth
  // interface), so the denoiser keeps the refracted picture's detail rather than smoothing it as diffuse.
  var trn = vec3<f32>(0.0);
  var trw = vec3<f32>(0.0);
  if (tmv.x > 0.0) {
    trw = s.base * ((1.0 - s.metal) * clamp(tmv.x, 0.0, 1.0) * max(1.0 - (g_f0 * fab.x + fab.y), 0.0));
    trn = trw * rt_refract(w, s, tmv, length(cam.eye.xyz - w));
  }
  var out = lo(vec4<f32>(lit * ao + ind + refl + trn + e.rgb, 1.0), diff_g, spec_g + trw);
  out.hit = vec4<f32>(hitd, 0.0, 0.0, 0.0);
  return out;
}
"#;

/// A file's geometry, shared by every placement of it.
/// `maps` / `pbr` (D2b-1): CpuPrim's — [base, emissive, metallic-roughness, occlusion, normal] images and the factors.
/// `albedo` (R4-3): the average colour a bounce ray sees on it — the base colour × its texture's mean (linear).
/// `mask` (R1-3b): an alpha-MASKED material's layer in the mask atlas and its cutoff (÷ the colour's alpha) — rays cut it.
struct GpuPrim { vb: wgpu::Buffer, ib: wgpu::Buffer, n: u32, local: [f32; 16], color: [f32; 4], image: Option<usize>, unlit: bool, slot: usize, maps: [Option<usize>; 5], pbr: [f32; 5], alpha: (u8, f32, bool), albedo: [f32; 3], mask: Option<(u32, f32)>, xf: [[f32; 6]; 7], nmao: [f32; 2], tm: [f32; 8], tmaps: [Option<usize>; 2] }
/// `_held` (O5-2a): the shared buffers and textures (scenegpu.rs) the prims and views are of — held while drawn.
struct GpuGlb { prims: Vec<GpuPrim>, texs: Vec<wgpu::TextureView>, _held: (Arc<crate::scenegpu::GlbBufs>, Vec<Arc<wgpu::Texture>>) }
/// One PLACEMENT's per-primitive state: its own uniforms (its matrix, its content) and the bind group for
/// the texture it currently wears. Per model, not per file — two placements of one file used to share a
/// uniform buffer, so both drew wherever the last one was written.
/// D3b-1: `cull` — which faces this placement draws (CULL_* index) in the view and in a shadow map, and whether it is a
/// MASK (cut out below its cutoff, in both) or BLEND (no shadow) material.
/// `at` (D3b-2): its world position — what three sorts transparent objects by.
/// `trans` (T1): a KHR_materials_transmission material — no shadow-map caster (T3 tints the rays' shadow).
struct PrimInst { ub: wgpu::Buffer, bind: wgpu::BindGroup, key: (i32, u64), cull: (usize, usize), mask: bool, blend: bool, trans: bool, at: [f32; 3] }
struct PlaneGpu { ub: wgpu::Buffer, bind: wgpu::BindGroup, pic_gen: u64 }
/// A projected source's depth map (one per model that projects with occlusion on).
struct DepthMap { view: wgpu::TextureView, bind: wgpu::BindGroup, _cam: wgpu::Buffer, cam_bind: wgpu::BindGroup, depth: wgpu::TextureView, key: String, tex: wgpu::Texture }
/// R4-3: an sRGB RGBA8 image's mean colour in LINEAR light (what a surface reflects on average), from at most ~64 k
/// pixels — a bounce is soft; the texture's detail is the rasterised surface's, not the light it throws.
fn image_mean(w: u32, h: u32, px: &[u8]) -> [f32; 3] {
    let n = (w as usize * h as usize).min(px.len() / 4);
    if n == 0 { return [1.0; 3]; }
    let step = (n / 65536).max(1);
    let lin = |c: u8| { let c = c as f32 / 255.0; if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) } };
    let (mut s, mut k) = ([0f64; 3], 0usize);
    let mut i = 0;
    while i < n { for c in 0..3 { s[c] += lin(px[i * 4 + c]) as f64; } k += 1; i += step; }
    [(s[0] / k as f64) as f32, (s[1] / k as f64) as f32, (s[2] / k as f64) as f32]
}
/// D5d: how many projectors light the room (the WGSL's PLights array), and their pictures' and depth maps' layer size.
pub const PROJ_MAX: usize = 4;
const PROJ_PIC: u32 = 1024;
/// P5: `ARTLUX_VIEW3D_ENV_SUNS=0` — the HDRI's bright part stays in the image (image-based, no traced shadows: A/B, the tests).
fn env_suns_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_ENV_SUNS").map_or(true, |v| v != "0"))
}
/// D6a: `ARTLUX_VIEW3D_LED_LIGHTS=0` — the LED fixtures light nothing again (A/B, the tests).
fn led_lights_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_LED_LIGHTS").map_or(true, |v| v != "0"))
}
/// D5d: `ARTLUX_VIEW3D_PROJ_LIGHTS=0` — the projectors light nothing but their targets again (A/B, the tests).
fn proj_lights_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_PROJ_LIGHTS").map_or(true, |v| v != "0"))
}
/// R4-3b: the pictures' light atlas — layers (pictures lighting the room at once), their size, their mips (32 → 1).
const EMIT_LAYERS: u32 = 32;
const EMIT_SIZE: u32 = 32;
const EMIT_MIPS: u32 = 6;
/// R4-3b: the flat screens sampled directly as area lights — at most this many a frame (more are found by the bounce
/// rays alone), each a corner + layer, the u edge, the v edge, the tint.
const EMITTERS_MAX: usize = 16;
const EMITTER_FLOATS: usize = 16;
/// R4-3b: picture `sid` (generation `gen`) placed this light frame — its atlas layer + 1 (0: the atlas is full), queued
/// for a blit when it is new there or its picture moved. A layer whose picture was not placed last frame is free.
fn emit_assign(slots: &mut [(String, u64, u32)], sid: &str, gen: u64, frame: u32, blit: &mut Vec<usize>) -> u32 {
    let i = match slots.iter().position(|s| s.0 == sid) {
        Some(i) => i,
        None => match slots.iter().position(|s| s.0.is_empty() || frame.wrapping_sub(s.2) > 1) {
            Some(i) => { slots[i] = (sid.to_string(), u64::MAX, frame); i }
            None => return 0,
        },
    };
    if slots[i].1 != gen && !blit.contains(&i) { blit.push(i); }
    slots[i].1 = gen;
    slots[i].2 = frame;
    i as u32 + 1
}
/// R4-3b: a picture into its atlas layer — a box of four taps from the picture's mip that matches the layer's texel, to
/// LINEAR (the picture's colour is sRGB-ish, as the raster's to_linear takes it); and each mip of the layer from the
/// one above (already linear).
const EMIT_BLIT_WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct BO { @builtin(position) p: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_blit(@builtin(vertex_index) i: u32) -> BO {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  var o: BO;
  o.p = vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  o.uv = vec2<f32>(x, y);
  return o;
}
fn box4(uv: vec2<f32>) -> vec3<f32> {
  let sd = vec2<f32>(textureDimensions(src));
  let texel = abs(vec2<f32>(dpdx(uv.x), dpdy(uv.y)));
  let lod = clamp(log2(max(texel.x * sd.x, texel.y * sd.y)) - 1.0, 0.0, f32(textureNumLevels(src) - 1u));
  let o = texel * 0.25;
  return (textureSampleLevel(src, smp, uv + vec2<f32>(-o.x, -o.y), lod).rgb + textureSampleLevel(src, smp, uv + vec2<f32>(o.x, -o.y), lod).rgb
    + textureSampleLevel(src, smp, uv + vec2<f32>(-o.x, o.y), lod).rgb + textureSampleLevel(src, smp, uv + vec2<f32>(o.x, o.y), lod).rgb) * 0.25;
}
@fragment fn fs_emit_pic(i: BO) -> @location(0) vec4<f32> { return vec4<f32>(pow(max(box4(i.uv), vec3<f32>(0.0)), vec3<f32>(2.2)), 1.0); }
@fragment fn fs_emit_mip(i: BO) -> @location(0) vec4<f32> { return vec4<f32>(box4(i.uv), 1.0); }
"#;
/// D5d: a picture into a layer of the projector lights' array — a full-screen triangle, the picture's mips filtering it.
const PROJ_BLIT_WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct BO { @builtin(position) p: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_blit(@builtin(vertex_index) i: u32) -> BO {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  var o: BO;
  o.p = vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  o.uv = vec2<f32>(x, y);
  return o;
}
@fragment fn fs_blit(i: BO) -> @location(0) vec4<f32> { return textureSample(src, smp, i.uv); }
"#;
const DEPTH_SIZE: u32 = 1024;   // as the editor's (projectorDepth.ts)
/// GL clip (z −1…1, what three's matrices produce) → WebGPU clip (z 0…1): z' = (z + w) / 2.
const GL_TO_WGPU: [f32; 16] = [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 0.5, 0., 0., 0., 0.5, 1.];

/// three r184 DFGLUT.js DATA, verbatim: 16 × 16 RG half floats — (scale, bias) of the split-sum DFG term, u = roughness,
/// v = N·V (row 0 = N·V 0), linear filtering, clamped (D2b-2).
pub const DFG_LUT: [u16; 512] = [
    0x30b5, 0x3ad1, 0x314c, 0x3a4d, 0x33d2, 0x391c, 0x35ef, 0x3828, 0x37f3, 0x36a6, 0x38d1, 0x3539, 0x3979, 0x3410, 0x39f8, 0x3252, 0x3a53, 0x30f0, 0x3a94, 0x2fc9, 0x3abf, 0x2e35, 0x3ada, 0x2d05, 0x3ae8, 0x2c1f, 0x3aed, 0x2ae0, 0x3aea, 0x29d1, 0x3ae1, 0x28ff,
    0x3638, 0x38e4, 0x364a, 0x38ce, 0x3699, 0x385e, 0x374e, 0x372c, 0x3839, 0x35a4, 0x38dc, 0x3462, 0x396e, 0x32c4, 0x39de, 0x3134, 0x3a2b, 0x3003, 0x3a59, 0x2e3a, 0x3a6d, 0x2ce1, 0x3a6e, 0x2bba, 0x3a5f, 0x2a33, 0x3a49, 0x290a, 0x3a2d, 0x2826, 0x3a0a, 0x26e8,
    0x3894, 0x36d7, 0x3897, 0x36c9, 0x38a3, 0x3675, 0x38bc, 0x35ac, 0x38ee, 0x349c, 0x393e, 0x3332, 0x3997, 0x3186, 0x39e2, 0x3038, 0x3a13, 0x2e75, 0x3a29, 0x2cf5, 0x3a2d, 0x2bac, 0x3a21, 0x29ff, 0x3a04, 0x28bc, 0x39dc, 0x2790, 0x39ad, 0x261a, 0x3978, 0x24fa,
    0x39ac, 0x34a8, 0x39ac, 0x34a3, 0x39ae, 0x3480, 0x39ae, 0x3423, 0x39b1, 0x330e, 0x39c2, 0x31a9, 0x39e0, 0x3063, 0x39fc, 0x2eb5, 0x3a0c, 0x2d1d, 0x3a14, 0x2bcf, 0x3a07, 0x29ff, 0x39e9, 0x28a3, 0x39be, 0x273c, 0x3989, 0x25b3, 0x394a, 0x2488, 0x3907, 0x2345,
    0x3a77, 0x3223, 0x3a76, 0x321f, 0x3a73, 0x3204, 0x3a6a, 0x31b3, 0x3a58, 0x3114, 0x3a45, 0x303b, 0x3a34, 0x2eb6, 0x3a26, 0x2d31, 0x3a1e, 0x2bef, 0x3a0b, 0x2a0d, 0x39ec, 0x28a1, 0x39c0, 0x271b, 0x3987, 0x2580, 0x3944, 0x2449, 0x38fa, 0x22bd, 0x38ac, 0x2155,
    0x3b07, 0x2fca, 0x3b06, 0x2fca, 0x3b00, 0x2fb8, 0x3af4, 0x2f7c, 0x3adb, 0x2eea, 0x3ab4, 0x2e00, 0x3a85, 0x2cec, 0x3a5e, 0x2bc5, 0x3a36, 0x2a00, 0x3a0d, 0x2899, 0x39dc, 0x2707, 0x39a0, 0x2562, 0x395a, 0x2424, 0x390b, 0x2268, 0x38b7, 0x20fd, 0x385f, 0x1fd1,
    0x3b69, 0x2cb9, 0x3b68, 0x2cbb, 0x3b62, 0x2cbb, 0x3b56, 0x2cae, 0x3b3b, 0x2c78, 0x3b0d, 0x2c0a, 0x3acf, 0x2ae3, 0x3a92, 0x2998, 0x3a54, 0x2867, 0x3a17, 0x26d0, 0x39d3, 0x253c, 0x3989, 0x2402, 0x3935, 0x2226, 0x38dc, 0x20bd, 0x387d, 0x1f54, 0x381d, 0x1db3,
    0x3ba9, 0x296b, 0x3ba8, 0x296f, 0x3ba3, 0x297b, 0x3b98, 0x2987, 0x3b7f, 0x2976, 0x3b4e, 0x2927, 0x3b0e, 0x2895, 0x3ac2, 0x27b7, 0x3a73, 0x263b, 0x3a23, 0x24e7, 0x39d0, 0x239b, 0x3976, 0x21d9, 0x3917, 0x207e, 0x38b2, 0x1ee7, 0x384b, 0x1d53, 0x37c7, 0x1c1e,
    0x3bd2, 0x25cb, 0x3bd1, 0x25d3, 0x3bcd, 0x25f0, 0x3bc2, 0x261f, 0x3bad, 0x2645, 0x3b7d, 0x262d, 0x3b3e, 0x25c4, 0x3aec, 0x250f, 0x3a93, 0x243a, 0x3a32, 0x22ce, 0x39d0, 0x215b, 0x3969, 0x202a, 0x38fe, 0x1e6e, 0x388f, 0x1cf1, 0x381f, 0x1b9b, 0x3762, 0x19dd,
    0x3be9, 0x21ab, 0x3be9, 0x21b7, 0x3be5, 0x21e5, 0x3bdd, 0x2241, 0x3bc9, 0x22a7, 0x3ba0, 0x22ec, 0x3b62, 0x22cd, 0x3b0f, 0x2247, 0x3aae, 0x2175, 0x3a44, 0x2088, 0x39d4, 0x1f49, 0x3960, 0x1dbe, 0x38e9, 0x1c77, 0x3870, 0x1ae8, 0x37f1, 0x1953, 0x3708, 0x181b,
    0x3bf6, 0x1cea, 0x3bf6, 0x1cfb, 0x3bf3, 0x1d38, 0x3bec, 0x1dbd, 0x3bda, 0x1e7c, 0x3bb7, 0x1f25, 0x3b7d, 0x1f79, 0x3b2c, 0x1f4c, 0x3ac6, 0x1ea6, 0x3a55, 0x1dbb, 0x39da, 0x1cbd, 0x395a, 0x1b9d, 0x38d8, 0x1a00, 0x3855, 0x18ac, 0x37ab, 0x173c, 0x36b7, 0x1598,
    0x3bfc, 0x1736, 0x3bfc, 0x1759, 0x3bf9, 0x17e7, 0x3bf4, 0x1896, 0x3be4, 0x1997, 0x3bc6, 0x1aa8, 0x3b91, 0x1b84, 0x3b43, 0x1bd2, 0x3ade, 0x1b8a, 0x3a65, 0x1acd, 0x39e2, 0x19d3, 0x3957, 0x18cd, 0x38ca, 0x17b3, 0x383e, 0x1613, 0x376d, 0x14bf, 0x366f, 0x135e,
    0x3bff, 0x101b, 0x3bff, 0x1039, 0x3bfc, 0x10c8, 0x3bf9, 0x1226, 0x3bea, 0x1428, 0x3bcf, 0x1584, 0x3b9f, 0x16c5, 0x3b54, 0x179a, 0x3af0, 0x17ce, 0x3a76, 0x1771, 0x39ea, 0x16a4, 0x3956, 0x15a7, 0x38bf, 0x14a7, 0x3829, 0x1379, 0x3735, 0x11ea, 0x362d, 0x10a1,
    0x3c00, 0x061b, 0x3c00, 0x066a, 0x3bfe, 0x081c, 0x3bfa, 0x0a4c, 0x3bed, 0x0d16, 0x3bd5, 0x0fb3, 0x3ba9, 0x114d, 0x3b63, 0x127c, 0x3b01, 0x132f, 0x3a85, 0x1344, 0x39f4, 0x12d2, 0x3957, 0x120d, 0x38b5, 0x1122, 0x3817, 0x103c, 0x3703, 0x0ed3, 0x35f0, 0x0d6d,
    0x3c00, 0x007a, 0x3c00, 0x0089, 0x3bfe, 0x011d, 0x3bfb, 0x027c, 0x3bf0, 0x04fa, 0x3bda, 0x0881, 0x3bb1, 0x0acd, 0x3b6f, 0x0c97, 0x3b10, 0x0d7b, 0x3a93, 0x0df1, 0x39fe, 0x0def, 0x3959, 0x0d8a, 0x38af, 0x0ce9, 0x3808, 0x0c31, 0x36d5, 0x0af0, 0x35b9, 0x09a3,
    0x3c00, 0x0000, 0x3c00, 0x0001, 0x3bff, 0x0015, 0x3bfb, 0x0059, 0x3bf2, 0x00fd, 0x3bdd, 0x01df, 0x3bb7, 0x031c, 0x3b79, 0x047c, 0x3b1d, 0x05d4, 0x3aa0, 0x06d5, 0x3a08, 0x075a, 0x395d, 0x075e, 0x38aa, 0x06f7, 0x37f4, 0x0648, 0x36ac, 0x0576, 0x3586, 0x049f,
];
/// D2b-3: three's prefiltered RoomEnvironment (scripts/gen-room-env.cjs) — a 16-bit PNG whose channels are the
/// half-float bits of the cube-UV atlas three's WebGPU PMREMGenerator made, uploaded as they are (Rgba16Float).
const ROOM_ENV_PNG: &[u8] = include_bytes!("../assets/room-env.png");
pub(crate) const ROOM_ENV_W: u32 = 768;
pub(crate) const ROOM_ENV_H: u32 = 1024;
fn room_env(gpu: &crate::Gpu) -> wgpu::Texture {
    let img = image::load_from_memory(ROOM_ENV_PNG).expect("the environment atlas (assets/room-env.png) decodes").to_rgba16();
    assert_eq!((img.width(), img.height()), (ROOM_ENV_W, ROOM_ENV_H), "room-env.png is not the 768 x 1024 atlas the shader reads");
    let t = gpu.device.create_texture(&wgpu::TextureDescriptor { label: Some("room environment"), size: wgpu::Extent3d { width: ROOM_ENV_W, height: ROOM_ENV_H, depth_or_array_layers: 1 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
    gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &t, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
        &img.as_raw().iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(),
        wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(ROOM_ENV_W * 8), rows_per_image: Some(ROOM_ENV_H) }, wgpu::Extent3d { width: ROOM_ENV_W, height: ROOM_ENV_H, depth_or_array_layers: 1 });
    t
}
const SAMPLES: u32 = 4;
/// The Obj uniform (D2b-1): 256 bytes of matrices, colour, flags and projection, then pbr + emi.
const OBJ_BYTES: u64 = 288 + 272 + 96;   // P1: + the map block (obj_ext); T1: + tm / ta and two maps' transforms; VP3-3: + the under block
/// VP3-3: where Obj's under block (uproj, upe, upf) starts — after the map block.
const OBJ_UNDER_AT: u64 = 288 + 272;
const _: () = assert!(EXT_FLOATS * 4 == 272, "OBJ_BYTES and obj_ext disagree");
/// D2b-1: [metalness, roughness, emissive rgb, D3b-1: MASK cutoff (0 = none)] for what is not a glTF material.
/// Rendered's stage floor is RenderedMode's MeshStandardMaterial (roughness 0.8, metalness 0); a picture is unlit (the
/// values are never read).
const MAT_FLOOR: [f32; 6] = [0.0, 0.8, 0.0, 0.0, 0.0, 0.0];
const MAT_NONE: [f32; 6] = [0.0, 1.0, 0.0, 0.0, 0.0, 0.0];
/// KC4: a TALENT CARD — a cut-out screen that stands on its feet: `crop` [left, right, top, bottom] of its picture cut
/// away, `face` = turn about the vertical to face the camera drawing it (else the model's own orientation).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Card { pub crop: [f32; 4], pub face: bool }

/// KC4: a talent card's quad matrix (the unit quad, centred, +z its front) — its FEET at the model's position, its height
/// the model's vertical scale, its width that × the picture's aspect after the crop (`aspect` = picture w / h), turned
/// to `eye` about the world's vertical when it faces the camera. And the crop as the base map's uv transform (uv' =
/// (a·u + c, e·v + f): the quad's uv runs 0..1 left→right, top→bottom).
pub fn card_matrix(m: &[f32; 16], c: &Card, aspect: f32, eye: [f32; 3]) -> ([f32; 16], [f32; 6]) {
    let col = |i: usize| [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]];
    let len3 = |v: [f32; 3]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    let [l, r, t, b] = c.crop;
    let (cw, ch) = ((1.0 - l - r).max(0.05), (1.0 - t - b).max(0.05));
    let hgt = len3(col(1)).max(1e-4);
    let wid = hgt * aspect.max(0.05) * cw / ch;
    let p = col(3);
    let (right, up, fwd) = if c.face {
        let (dx, dz) = (eye[0] - p[0], eye[2] - p[2]);
        let n = (dx * dx + dz * dz).sqrt();
        let f = if n > 1e-5 { [dx / n, 0.0, dz / n] } else { [0.0, 0.0, 1.0] };
        ([f[2], 0.0, -f[0]], [0.0, 1.0, 0.0], f)
    } else {
        let nz = |v: [f32; 3]| { let k = len3(v).max(1e-6); [v[0] / k, v[1] / k, v[2] / k] };
        (nz(col(0)), nz(col(1)), nz(col(2)))
    };
    let mid = [p[0] + up[0] * hgt * 0.5, p[1] + up[1] * hgt * 0.5, p[2] + up[2] * hgt * 0.5];
    ([right[0] * wid, right[1] * wid, right[2] * wid, 0.0, up[0] * hgt, up[1] * hgt, up[2] * hgt, 0.0, fwd[0], fwd[1], fwd[2], 0.0, mid[0], mid[1], mid[2], 1.0],
     [cw, 0.0, l, 0.0, ch, t])
}

/// KC3: where a cut-out screen's matte is cut — half covered and up is the person (the soft edge is the upscaler's / the
/// SMAA's to smooth; a blended edge pass is the refinement).
const CUTOUT_AT: f32 = 0.5;
/// D3b-1: the faces a pipeline variant draws — wgpu bakes culling into the pipeline, so each mesh pipeline comes in
/// three, indexed by these.
const CULL_NONE: usize = 0;
const CULL_BACK: usize = 1;
const CULL_FRONT: usize = 2;
fn cull_face(i: usize) -> Option<wgpu::Face> { [None, Some(wgpu::Face::Back), Some(wgpu::Face::Front)][i] }
/// The determinant of a column-major matrix's upper 3 × 3 — negative for a mirrored placement.
fn det3(m: &[f32; 16]) -> f32 {
    m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2])
}
/// D3a (plans/engine-d3-shadows.md; owner 2026-11-28: 64 shadowed heads, 4096² — 8 × 1024, 24 × 512, 32 × 256):
/// the atlas, its slots and their tiles live in shadowslots.rs (D3a-3: which head gets which, and which are drawn).
use crate::shadowslots::{tile as tile_of, ATLAS, SLOTS as SHADOW_SLOTS};
/// A slot: the shadow camera (16) and the tile in atlas uv (u0, v0, size, one texel) — 20 floats.
const SHADOW_FLOATS: usize = 20;
/// D3a-3: the four SIDE planes of a view-projection (column-major), inside where a·x + b·y + c·z + d ≥ 0 — the same in
/// GL and WebGPU clip conventions (near / far are the ones that differ, and the side planes already meet at the eye).
fn frustum_sides(m: &[f32; 16]) -> [[f32; 4]; 4] {
    let row = |r: usize| [m[r], m[4 + r], m[8 + r], m[12 + r]];
    let (r0, r1, r3) = (row(0), row(1), row(3));
    let add4 = |a: [f32; 4], b: [f32; 4], k: f32| [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2], a[3] + k * b[3]];
    [add4(r3, r0, 1.0), add4(r3, r0, -1.0), add4(r3, r1, 1.0), add4(r3, r1, -1.0)]
}
/// D3a-3: can any of a spot's cone (apex, unit axis, cos of the outer half-angle, range) be in view? The cone is the
/// hull of its apex and its far disc; it is out only if both lie outside one side plane. A light whose cone cannot be
/// seen lights nothing the viewer sees — it needs no map while it stays there.
fn cone_in_view(planes: &[[f32; 4]; 4], apex: [f32; 3], dir: [f32; 3], cos_o: f32, range: f32) -> bool {
    let c = cos_o.clamp(0.05, 1.0);
    let r = range * (1.0 - c * c).sqrt() / c;
    let base = add(apex, [dir[0] * range, dir[1] * range, dir[2] * range]);
    planes.iter().all(|p| {
        let n = [p[0], p[1], p[2]];
        let at = |q: [f32; 3]| n[0] * q[0] + n[1] * q[1] + n[2] * q[2] + p[3];
        let nu = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2];
        let far = at(base) + r * (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] - nu * nu).max(0.0).sqrt();
        at(apex) >= 0.0 || far >= 0.0
    })
}
/// The selection accent (FixtureBodies' SELECTED, #27b6c4), in linear.
const ACCENT: [f32; 3] = [0.0203, 0.4678, 0.5520];
const DEPTH: wgpu::TextureFormat = wgpu::TextureFormat::Depth32Float;
/// D1: the G-buffer's three targets — 16-bit float each (24 B a pixel with no depth; WebGPU's budget is 32), so the
/// re-plumb rounds no shade the forward pass did not (the plan's 8-bit albedo waits until bandwidth says so).
const GBUF: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;
fn gb_tex(binding: u32) -> wgpu::BindGroupLayoutEntry {
    wgpu::BindGroupLayoutEntry { binding, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None }
}
/// D1-3: Rendered draws DEFERRED (G-buffer + one lighting pass + SMAA) by default; `ARTLUX_VIEW3D_DEFERRED=0` keeps
/// the forward 4× MSAA path for a machine where the new one misbehaves (read once per process). Shaded is always
/// forward + MSAA — it has no lights to defer.
fn deferred_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_DEFERRED").map_or(true, |v| v != "0"))
}
/// D2a-2: the cluster grid — the same numbers as CLUSTER_WGSL's CX / CY / CZ / CMAX (guarded).
const CL_X: u32 = 16;
const CL_Y: u32 = 9;
const CL_Z: u32 = 24;
const CL_MAX: u32 = 128;
const CL_N: u32 = CL_X * CL_Y * CL_Z;
/// ARTLUX_VIEW3D_RENDER_SCALE=k (1–4): the scene, post and AA run at k × the window's size and are scaled down onto
/// it — a MEASUREMENT switch (D2a-3's exit is "4K" and the RTX box's screen is 1920 × 1080: a maximised window × 2 is
/// 3840 × 2160 of work). The window, picking and the floor numbers keep the window's own pixels.
fn render_scale() -> u32 {
    static K: std::sync::OnceLock<u32> = std::sync::OnceLock::new();
    *K.get_or_init(|| std::env::var("ARTLUX_VIEW3D_RENDER_SCALE").ok().and_then(|v| v.parse().ok()).unwrap_or(1).clamp(1, 4))
}
/// ARTLUX_VIEW3D_BEAMS=0: the beams' haze volumes are not drawn — a diagnostic (the ARTLUX_VIEW3D_SHADOWS=0 pattern),
/// so a test sees the light ON the floor alone: Rendered forces haze ≥ 0.35, and from above a pool sits under its cone.
fn beams_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_BEAMS").map_or(true, |v| v != "0"))
}
/// ARTLUX_VIEW3D_GB=clusters: the deferred lighting pass draws the cluster heat map (spots per cluster) instead.
/// `ARTLUX_VIEW3D_GB`: the lighting pass's debug views — 1 `clusters` (D2a-2), 2 `rt` (R1-2), else 0.
fn gb_debug_mode() -> f32 {
    static ON: std::sync::OnceLock<f32> = std::sync::OnceLock::new();
    *ON.get_or_init(|| match std::env::var("ARTLUX_VIEW3D_GB").as_deref() { Ok("clusters") => 1.0, Ok("rt") => 2.0, _ => 0.0 })
}
/// Rendered's stage floor: the unit quad, 400 × 400 m, laid flat 3 mm under the grid (RenderedMode) — drawn, and (R1-2) traced.
const FLOOR_M: [f32; 16] = [400., 0., 0., 0., 0., 0., -400., 0., 0., 1., 0., 0., 0., -0.003, 0., 1.];
/// P4: the stage floor's ray record names this instead of a material row — the Grounded backdrop's ground (hit_mat).
const GROUND_REC: u32 = u32::MAX;
/// Rendered's stage floor colour (linear) — drawn, and (R4-3) what the bounce sees where a ray meets it.
const FLOOR_COL: [f32; 3] = [0.0113, 0.0113, 0.0113];
/// D4d — what one pane draws of the frame's shared buffers: instance / vertex ranges, and whether the floor numbers.
#[derive(Clone, Copy)]
struct PaneDraw { cones: (u32, u32), blines: (u32, u32), grid: (u32, u32), gnomon: (u32, u32), handles: (u32, u32), labels: bool }

/// D1's per-size targets: GB0 albedo, GB1 normal, GB2 emitted + UNLIT; their depth; the lighting pass's bind group.
/// R4-1: the textures too (DLSS Ray Reconstruction reads GB1 as its normals + roughness) and the lighting pass's two
/// guides — `guide` diffuse and specular albedo.
/// `pool_gen` (R4-3): the rt pools' generation `bind` names — made again when a pool is replaced. `acc` (R2): photo mode's
/// running sums, a vec4 a pixel (a stand-in of one when photo mode is not enabled).
struct Defer { gb: [wgpu::TextureView; 4], gb_tex: [wgpu::Texture; 4], guide: [wgpu::TextureView; 3], guide_tex: [wgpu::Texture; 3], depth: wgpu::TextureView, depth_tex: wgpu::Texture, bind: wgpu::BindGroup, pool_gen: u64, acc: wgpu::Buffer }

// ── VP3-4: one presenter, two kinds of target ───────────────────────────────────────────────────────
//
// plans/virtual-production.md §6.1b: a Virtual camera surface's picture can be the FULL 3D look (PBR, the traced
// lights, HDRI, splats, beams and haze) seen from a tracked camera. That renderer is this presenter, and it was tied to
// a window. The seam is the smallest that keeps one renderer: `present_to` takes a `Target`, and only five things
// differ for an offscreen one — its size (the camera's picture, fixed), the camera (trackin's pose and lens, every
// frame, instead of the orbit `Cam`), its pace (one frame per runtime tick asked, never the display's vsync), where the
// frame goes (a fresh texture published to `Offscreen::out` after its submit, instead of the swapchain), and what is
// switched off (DLSS — stable has none and VP budgets assume none, §6.6 —, photo mode, the heartbeat). Everything
// editor-only in the scene (grid, labels, gizmo, selection, the four views) is stripped from the scene by
// `Scene::for_camera` where runtime parses it, so the loop has no branch for it.

/// Where a presenter's frames go.
pub enum Target {
    /// The engine's 3D window (outputs.rs open_view) — unchanged since before VP3-4.
    Window { window: Arc<Window>, surface: wgpu::Surface<'static> },
    /// VP3-4: a VP_CAMERA surface's picture (runtime.rs VpFull).
    Offscreen(Arc<Offscreen>),
}

/// VP3-4: the hand-off between an offscreen presenter and the runtime. The presenter draws into a texture it made for
/// that frame, SUBMITS, and only then sets `out` — so whatever the runtime then submits reading it is queued after the
/// write (one queue). A fresh texture per drawn frame (vpworld.rs's rule): a projector presenter or the 3D window may
/// still hold the previous picture's texture, and a texture never written twice can never be read half-drawn.
pub struct Offscreen {
    /// The tracked camera (trackin.rs id) the frame is drawn from.
    pub cam: String,
    /// The picture's size (the VP_CAMERA content's w × h) — fixed for the presenter's life (a new size is a new one).
    pub size: (u32, u32),
    /// Bumped by the runtime every tick: the presenter draws at most one frame per value (the tick is the pace).
    pub tick: std::sync::atomic::AtomicU64,
    /// The last finished frame: (generation, texture — Rgba8Unorm holding sRGB-encoded bytes, as every picture).
    pub out: Mutex<Option<(u64, wgpu::Texture)>>,
}

/// VP3-4: the offscreen picture's texel format — what pictures hold (vpworld.rs: Rgba8Unorm with sRGB-encoded bytes).
/// It is RENDERED through an sRGB view, so the post pass writes linear light and the hardware encodes, exactly as the
/// window's sRGB swapchain does: the picture is the window's pixels.
const OFF_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
const OFF_VIEW: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8UnormSrgb;

/// VP3-4: a tracked camera's frame as the main pane's camera. trackin hands three's GL matrices (column-major; clip z in
/// −1…1, the lens's own near/far); the presenter's convention is WebGPU clip (z 0…1, not reversed — `perspective`) with
/// near/far 0.03/4000, which the clusters, the haze and the AO all assume. So the x, y and w rows are the lens's
/// (overscan, any off-axis term — m[8], m[9] — kept), and the z row is rewritten for the presenter's range.
pub fn tracked_pane(view: &[f32; 16], proj_gl: &[f32; 16], eye: [f32; 3], w: u32, h: u32) -> PaneCam {
    let (near, far) = (0.03f32, 4000.0f32);
    let nf = 1.0 / (near - far);
    let mut proj_m = *proj_gl;
    proj_m[2] = 0.0; proj_m[6] = 0.0; proj_m[10] = far * nf; proj_m[14] = near * far * nf;
    // The view is rigid (trackin view_matrix): its rows are right, up and −forward.
    let up = norm([view[1], view[5], view[9]]);
    let fwd = norm([-view[2], -view[6], -view[10]]);
    PaneCam { view: PaneView::Persp, rect: (0, 0, w, h), vp: mul(&proj_m, view), view_m: *view, proj_m, eye, fwd, up,
        px: 2.0 / (proj_gl[5].abs().max(1e-6) * h.max(1) as f32), zoom: None, target: add(eye, fwd) }
}
/// VP3-4: the vertical field of view (degrees) a GL projection draws — the AO and the haze read it (they assume a
/// symmetric frustum; the lens is one).
pub fn fov_of(proj_gl: &[f32; 16]) -> f32 { (2.0 * (1.0 / proj_gl[5].abs().max(1e-6)).atan()).to_degrees() }

/// One open 3D view: draw `shared` into `window` until `stop`. Never returns early on a missing file or
/// a refused texture — the view just shows less (logged once).
/// ARTLUX_VIEW3D_CRASH_TEST fired (once per engine).
static CRASHED: AtomicBool = AtomicBool::new(false);
pub fn present(gpu: Arc<Gpu>, window: Arc<Window>, surface: wgpu::Surface<'static>, stop: Arc<AtomicBool>, shared: Arc<Mutex<Shared>>) {
    present_to(gpu, Target::Window { window, surface }, stop, shared)
}

/// The presenter, to a window or (VP3-4) offscreen — see `Target`.
pub fn present_to(gpu: Arc<Gpu>, target: Target, stop: Arc<AtomicBool>, shared: Arc<Mutex<Shared>>) {
    let d = &gpu.device;
    let (window, surface, off) = match target { Target::Window { window, surface } => (Some(window), Some(surface), None), Target::Offscreen(o) => (None, None, Some(o)) };
    let caps = surface.as_ref().map(|s| s.get_capabilities(&gpu.adapter));
    let surf_format = caps.as_ref().map_or(OFF_VIEW, |caps| caps.formats.iter().copied().find(|f| f.is_srgb()).unwrap_or(caps.formats[0]));
    // VP3-4: the offscreen presenter's pace (the last runtime tick it drew for), its frames' generation, its one log line.
    let mut off_tick = 0u64;
    let mut off_gen = 0u64;
    let mut off_said = false;
    let stats_name = if off.is_some() { "vpfull" } else { "view3d" };
    // E4b: the scene is drawn LINEAR into an HDR target and finished by post.rs (a copy in Shaded; bloom and AgX in
    // Rendered) — so every scene pipeline below targets the HDR format, and only the last pass the surface's.
    let format = crate::post::HDR;
    let mut post = crate::post::Post::new(d, surf_format);
    // R3-3: with DLSS Super Resolution the scene is drawn SMALLER than the window — `post` holds its frame (render size),
    // `post_out` the upscaled one, where the bloom, the tone map and the copy to the window run (output size).
    let mut post_out = crate::post::Post::new(d, surf_format);
    let mut sr_size: Option<((u32, u32), crate::dlss::Mode, (u32, u32), bool)> = None;
    let mut scene_size = (0u32, 0u32);
    let mut ao = crate::ao::Ao::new(d, true);
    let mut ao1 = crate::ao::Ao::new(d, false);   // D1: over the G-buffer's single-sample depth
    // D1-2: the deferred path's anti-aliasing — the editor's SMAA, after the tone map (smaa.rs).
    let mut smaa = deferred_on().then(|| crate::smaa::Smaa::new(d, &gpu.queue, surf_format));
    // R3-1: the deferred frame's motion vectors (and jitter) — what DLSS reads (motion.rs).
    let mut motion = deferred_on().then(|| crate::motion::Motion::new(d));
    let mut motion_ran = false;
    // R3-2: DLSS (dlss.rs) — asked for by ARTLUX_VIEW3D_DLSS, made on first need (deferred Rendered, one view); a failure is
    // logged once and the view keeps SMAA. Its output (the output size, writable), and frames to draw after a change so
    // its history converges while nothing moves (the view draws only on change).
    // R3-4: chosen each frame from the project (scene3D.upscaling), ARTLUX_VIEW3D_DLSS overriding it.
    let mut dlss_mode = crate::dlss::Mode::choose("auto", (0, 0));
    let mut dlss: Option<crate::dlss::Dlss> = None;
    let mut dlss_failed = false;
    let mut dlss_out: Option<(wgpu::Texture, (u32, u32))> = None;
    let mut dlss_settle = 0u32;
    let mut last_frame_at = std::time::Instant::now();
    // D2a-0: the GPU's own time per pass (gputime.rs) — only with ARTLUX_ENGINE_STATS=1 on an adapter that has it.
    let mut gt = crate::gputime::GpuTimer::new(&gpu);
    let mut depth_gen = 0usize;
    // R1: a ray-tracing device (DXC, an RT GPU, ARTLUX_VIEW3D_RT not 0) — every module holding the lighting traces rays.
    let rt_on = gpu.has_rt();
    let module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("view3d"), source: wgpu::ShaderSource::Wgsl(scene_wgsl(rt_on).into()) });

    let cam_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("cam"), entries: &[wgpu::BindGroupLayoutEntry {
        binding: 0, visibility: wgpu::ShaderStages::VERTEX_FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None }] });
    let obj_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("obj"), entries: &[
        wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::VERTEX_FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
        // D2b-1: the metallic-roughness and emissive maps.
        wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 4, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        // P1: the occlusion and normal maps.
        wgpu::BindGroupLayoutEntry { binding: 5, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 6, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        // T1: the transmission and thickness maps.
        wgpu::BindGroupLayoutEntry { binding: 7, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 8, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
    ] });
    let depth_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("pdepth"), entries: &[
        wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
    ] });
    // Group 2 is its own group (not a binding in the object's): the depth pass draws with the object
    // groups while writing the map, and a bind group naming the map would be a usage conflict there.
    // R1-2: a ray-tracing device (DXC, an RT GPU, ARTLUX_VIEW3D_RT not 0): the scene for rays (rt.rs), in the lights group.
    let mut rtsc = rt_on.then(|| crate::rt::RtScene::new(d));
    let light_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("lights"), entries: &[
        wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Depth, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Comparison), count: None },
        wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        // D2b-2: three's DFG lookup and its linear, clamped sampler.
        wgpu::BindGroupLayoutEntry { binding: 4, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 5, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
        // D3b-2: the frame's cluster grid and lists, for the glass lit forward over the deferred frame.
        wgpu::BindGroupLayoutEntry { binding: 8, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 9, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 10, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        // D3a-1: the shadow slots (camera + tile).
        wgpu::BindGroupLayoutEntry { binding: 7, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        // P5: the whole panorama's atlas (the backdrop, the photographed ground) — env_map may hold it with its sun lifted.
        wgpu::BindGroupLayoutEntry { binding: 22, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        // D2b-3: the environment's cube-UV atlas.
        wgpu::BindGroupLayoutEntry { binding: 6, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        // D5b: the gobos (a texture array with mips) and their sampler.
        wgpu::BindGroupLayoutEntry { binding: 11, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2Array, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 12, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
        // D5d: the projectors as lights — their poses, their pictures, their depth maps (a layer each).
        wgpu::BindGroupLayoutEntry { binding: 13, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 14, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2Array, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 15, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2Array, multisampled: false }, count: None },
    ].into_iter().chain(
        // R1-2: the scene for rays (rt.rs), on a ray-tracing device.
        rt_on.then_some(wgpu::BindGroupLayoutEntry { binding: 16, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::AccelerationStructure { vertex_return: false }, count: None })
    ).chain(
        // R4-3 / R1-3b: what a ray hit — the instance records, the vertex and index pools — and the alpha masks, for every
        // module that traces (the forward pass's and the haze's shadow rays cut the leaves' holes too).
        (17..20).filter(|_| rt_on).map(|b| wgpu::BindGroupLayoutEntry { binding: b, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None })
    ).chain(rt_on.then_some([
        wgpu::BindGroupLayoutEntry { binding: 20, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2Array, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 21, visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
    ]).into_iter().flatten()).collect::<Vec<_>>() });
    // R1-3b: the alpha masks — each masked material's texture alpha, a layer each (repeat-addressed: tiled leaves).
    let mask_tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("alpha masks"), size: wgpu::Extent3d { width: MASK_SIZE, height: MASK_SIZE, depth_or_array_layers: MASK_LAYERS },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::R8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST | wgpu::TextureUsages::RENDER_ATTACHMENT, view_formats: &[] });
    // KC5: the cards' matte pass and their layers (model id → layer, and what was last written: picture gen + crop).
    let card_mask_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("card mask"), source: wgpu::ShaderSource::Wgsl(CARD_MASK_WGSL.into()) });
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor { label: Some("card mask"), layout: None,
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs"), targets: &[Some(wgpu::TextureFormat::R8Unorm.into())], compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None })
    };
    let card_mask_samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, ..Default::default() });
    let mut card_masks: HashMap<String, (u32, u64, [f32; 6])> = HashMap::new();
    let mask_all = mask_tex.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2Array), ..Default::default() });
    let mask_samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
        address_mode_u: wgpu::AddressMode::Repeat, address_mode_v: wgpu::AddressMode::Repeat, ..Default::default() });
    let mut mask_slots: HashMap<(String, usize), u32> = HashMap::new();
    // P2 (plans/engine-p-pbr-hdri.md) — A RAY HIT'S OWN MAPS: the lighting pass's group 4, on a ray-tracing device — the
    // material table (rtm_row: a glTF primitive's factors, map slots and KHR_texture_transforms; a LIT record names its
    // row, rt.rs) and every venue file's textures in ONE binding array (slot 0 white), sampled at the hit's UV. A group of
    // its own: wgpu will not put a binding array beside a uniform buffer (the lights group has three).
    let rtmat_layout = rt_on.then(|| d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("ray hit materials"), entries: &[
        wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: std::num::NonZeroU32::new(crate::RT_TEX_SLOTS) },
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
    ] }));
    // n (4) — D2a-1: the spots in their own storage buffer (MAX_LIGHTS × 16); D3a-1: the shadow slots in theirs.
    let mut light_frame = 0u32;
    let mut rt_ao_frame: bool;
    let light_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("lights"), size: 288, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let shadow_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("shadow slots"), size: (SHADOW_SLOTS * SHADOW_FLOATS * 4) as u64, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let spot_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("spots"), size: (crate::beams::MAX_LIGHTS * crate::beams::SPOT_FLOATS * 4) as u64, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    // E4b: the spots' shadow maps, and a camera per spot. D3a-1: ONE atlas, ATLAS² — each map a tile of it.
    let shadow_tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("shadow atlas"), size: wgpu::Extent3d { width: ATLAS, height: ATLAS, depth_or_array_layers: 1 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: DEPTH, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
    let shadow_all = shadow_tex.create_view(&Default::default());
    let shadow_cmp = d.create_sampler(&wgpu::SamplerDescriptor { compare: Some(wgpu::CompareFunction::LessEqual), mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
        address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
    // D2b-2: three's DFG LUT (DFGLUT.js) as it builds it — RG half floats, 16 × 16, LinearFilter, ClampToEdge, no mips.
    let dfg_tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("dfg lut"), size: wgpu::Extent3d { width: 16, height: 16, depth_or_array_layers: 1 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rg16Float, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
    gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &dfg_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
        &DFG_LUT.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(),
        wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(16 * 4), rows_per_image: Some(16) }, wgpu::Extent3d { width: 16, height: 16, depth_or_array_layers: 1 });
    let dfg_view = dfg_tex.create_view(&Default::default());
    let dfg_samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
        address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
    let clu_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("clusters"), size: 160, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let ccount_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("cluster counts"), size: CL_N as u64 * 4, usage: wgpu::BufferUsages::STORAGE, mapped_at_creation: false });
    let cidx_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("cluster lights"), size: (CL_N * CL_MAX) as u64 * 4, usage: wgpu::BufferUsages::STORAGE, mapped_at_creation: false });
    // P3: the studio room, or the project's HDRI atlas (env_file: the atlas shown; env_view: what group 3 binds).
    let room_view = room_env(&gpu).create_view(&Default::default());
    let mut env_view = room_view.clone();
    let mut env_file = String::new();
    // D5b: the gobos, uploaded once — every layer and its mips; a key → layer map for the spots.
    let gobos = crate::gobos::load();
    let gobo_layers: HashMap<u64, u32> = gobos.as_ref().map(|g| g.keys.iter().enumerate().map(|(i, k)| (crate::gobos::key_id(k), i as u32)).collect()).unwrap_or_default();
    let gobo_view = {
        let (size, layers, mips) = gobos.as_ref().map_or((1, 1, 1), |g| (g.size, g.keys.len().max(1) as u32, g.levels.first().map_or(1, |l| l.len() as u32)));
        let t = d.create_texture(&wgpu::TextureDescriptor { label: Some("gobos"), size: wgpu::Extent3d { width: size, height: size, depth_or_array_layers: layers },
            mip_level_count: mips, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::R8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
        if let Some(g) = &gobos {
            for (layer, chain) in g.levels.iter().enumerate() {
                for (mip, px) in chain.iter().enumerate() {
                    let s = (g.size >> mip).max(1);
                    gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &t, mip_level: mip as u32, origin: wgpu::Origin3d { x: 0, y: 0, z: layer as u32 }, aspect: wgpu::TextureAspect::All },
                        px, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(s), rows_per_image: Some(s) }, wgpu::Extent3d { width: s, height: s, depth_or_array_layers: 1 });
                }
            }
            eprintln!("artlux-engine: 3D view gobos: {} at {}² with {} mips", g.keys.len(), g.size, mips);
        } else { eprintln!("artlux-engine: 3D view gobos: the pack did not load — heads draw no gobo"); }
        t.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2Array), ..Default::default() })
    };
    let gobo_samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, mipmap_filter: wgpu::MipmapFilterMode::Linear,
        address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
    // D5d: the projector lights' uniform (n + PROJ_MAX × 24 floats), their pictures (blitted in when a picture moves)
    // and their depth maps (copied in when a map is redrawn) — fixed arrays, so the light group never rebinds.
    let pl_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("projector lights"), size: ((4 + PROJ_MAX * 24) * 4) as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let pl_ext = wgpu::Extent3d { width: PROJ_PIC, height: PROJ_PIC, depth_or_array_layers: PROJ_MAX as u32 };
    let pl_pic = d.create_texture(&wgpu::TextureDescriptor { label: Some("projector light pictures"), size: pl_ext, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
    let pl_depth = d.create_texture(&wgpu::TextureDescriptor { label: Some("projector light depths"), size: wgpu::Extent3d { width: DEPTH_SIZE, height: DEPTH_SIZE, depth_or_array_layers: PROJ_MAX as u32 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::R32Float, usage: wgpu::TextureUsages::COPY_DST | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
    let pl_pic_all = pl_pic.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2Array), ..Default::default() });
    let pl_depth_all = pl_depth.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2Array), ..Default::default() });
    let pl_layers: Vec<wgpu::TextureView> = (0..PROJ_MAX as u32).map(|i| pl_pic.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2), base_array_layer: i, array_layer_count: Some(1), ..Default::default() })).collect();
    let pl_blit_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("projector light blit"), entries: &[
        wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
    ] });
    let pl_blit = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("projector light blit"), source: wgpu::ShaderSource::Wgsl(PROJ_BLIT_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&pl_blit_layout)], immediate_size: 0 });
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor { label: Some("projector light blit"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_blit"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs_blit"), compilation_options: Default::default(), targets: &[Some(wgpu::TextureFormat::Rgba8Unorm.into())] }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None })
    };
    // Which projector each layer holds and the picture generation blitted into it (D5d).
    let mut pl_slot: Vec<(String, u64)> = vec![(String::new(), u64::MAX); PROJ_MAX];
    // R4-3b — THE PICTURES' LIGHT: each picture a screen shows, downsampled into a layer of a small mipped atlas (linear),
    // which a bounce ray that hits the screen reads at the hit's UV. A layer is re-blitted when its picture's generation
    // moves; a picture not placed for a frame frees its layer. (surface id, its generation, the light frame last placed.)
    let mut emit_slot: Vec<(String, u64, u32)> = vec![(String::new(), u64::MAX, 0); EMIT_LAYERS as usize];
    let mut emit_blit: Vec<usize> = Vec::new();
    let emitter_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("screen lights"), size: (EMITTERS_MAX * EMITTER_FLOATS * 4) as u64, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let emit_tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("picture light atlas"), size: wgpu::Extent3d { width: EMIT_SIZE, height: EMIT_SIZE, depth_or_array_layers: EMIT_LAYERS },
        mip_level_count: EMIT_MIPS, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
    let emit_all = emit_tex.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2Array), ..Default::default() });
    let emit_view = |layer: u32, mip: u32| emit_tex.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2), base_array_layer: layer, array_layer_count: Some(1), base_mip_level: mip, mip_level_count: Some(1), ..Default::default() });
    let (emit_pic_pipe, emit_mip_pipe) = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("picture light blit"), source: wgpu::ShaderSource::Wgsl(EMIT_BLIT_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&pl_blit_layout)], immediate_size: 0 });
        let mk = |fs: &str| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor { label: Some("picture light blit"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_blit"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some(fs), compilation_options: Default::default(), targets: &[Some(wgpu::TextureFormat::Rgba16Float.into())] }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None });
        (mk("fs_emit_pic"), mk("fs_emit_mip"))
    };
    let started = std::time::Instant::now();
    // R4-3 / R1-3b: made again when a pool is replaced (rt.rs `gen`) — the group names the pools.
    let mk_light_bind = |rt: Option<&crate::rt::RtScene>, env_view: &wgpu::TextureView, bd_view: &wgpu::TextureView| d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &light_layout, entries: &[
        wgpu::BindGroupEntry { binding: 22, resource: wgpu::BindingResource::TextureView(bd_view) },
        wgpu::BindGroupEntry { binding: 0, resource: light_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&shadow_all) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&shadow_cmp) },
        wgpu::BindGroupEntry { binding: 3, resource: spot_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::TextureView(&dfg_view) },
        wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::Sampler(&dfg_samp) },
        wgpu::BindGroupEntry { binding: 6, resource: wgpu::BindingResource::TextureView(env_view) },
        wgpu::BindGroupEntry { binding: 11, resource: wgpu::BindingResource::TextureView(&gobo_view) },
        wgpu::BindGroupEntry { binding: 12, resource: wgpu::BindingResource::Sampler(&gobo_samp) },
        wgpu::BindGroupEntry { binding: 13, resource: pl_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 14, resource: wgpu::BindingResource::TextureView(&pl_pic_all) },
        wgpu::BindGroupEntry { binding: 15, resource: wgpu::BindingResource::TextureView(&pl_depth_all) },
        wgpu::BindGroupEntry { binding: 7, resource: shadow_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 8, resource: clu_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 9, resource: ccount_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 10, resource: cidx_buf.as_entire_binding() },
    ].into_iter().chain(rt.into_iter().flat_map(|r| [
        wgpu::BindGroupEntry { binding: 16, resource: r.tlas.as_binding() },
        wgpu::BindGroupEntry { binding: 17, resource: r.inst_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 18, resource: r.pool_v.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 19, resource: r.pool_i.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 20, resource: wgpu::BindingResource::TextureView(&mask_all) },
        wgpu::BindGroupEntry { binding: 21, resource: wgpu::BindingResource::Sampler(&mask_samp) },
    ])).collect::<Vec<_>>() });
    // P5: bd_view — the whole panorama (what is seen); env_view the light (with the sun lifted when its rays cast it).
    let mut bd_view = room_view.clone();
    let mut rest_file = String::new();
    let mut suns_live = false;
    let mut light_bind = mk_light_bind(rtsc.as_ref(), &env_view, &bd_view);
    let mut light_gen = rtsc.as_ref().map_or(0, |r| r.gen);
    let shadow_cams: Vec<(wgpu::Buffer, wgpu::BindGroup)> = (0..SHADOW_SLOTS).map(|_| {
        let b = d.create_buffer(&wgpu::BufferDescriptor { label: Some("spot cam"), size: 96, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let g = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &cam_layout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: b.as_entire_binding() }] });
        (b, g)
    }).collect();
    let mesh_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&cam_layout), Some(&obj_layout), Some(&depth_layout), Some(&light_layout)], immediate_size: 0 });
    let depth_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&cam_layout), Some(&obj_layout)], immediate_size: 0 });
    let cam_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&cam_layout)], immediate_size: 0 });
    let ds = |write: bool| Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(write), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() });
    let ms = wgpu::MultisampleState { count: SAMPLES, mask: !0, alpha_to_coverage_enabled: false };
    let ms1 = wgpu::MultisampleState::default();   // D1: the deferred path draws single-sample (SMAA, not MSAA)
    // D3b-1: [both faces, front only, back only] — a single-sided glTF material draws its front (CULL_BACK).
    let mesh_pipes: [wgpu::RenderPipeline; 3] = std::array::from_fn(|c| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("mesh"), layout: Some(&mesh_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_mesh"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x2] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_mesh"), targets: &[Some(format.into())], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: cull_face(c), ..Default::default() },
        depth_stencil: ds(true), multisample: ms, multiview_mask: None, cache: None,
    }));
    let mk_led_pipe = |ms: wgpu::MultisampleState| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("leds"), layout: Some(&cam_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_led"), compilation_options: Default::default(), buffers: &[
            Some(wgpu::VertexBufferLayout { array_stride: 12, step_mode: wgpu::VertexStepMode::Instance, attributes: &wgpu::vertex_attr_array![0 => Float32x3] }),
            Some(wgpu::VertexBufferLayout { array_stride: 4, step_mode: wgpu::VertexStepMode::Instance, attributes: &wgpu::vertex_attr_array![1 => Unorm8x4] }),
        ] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_led"), targets: &[Some(format.into())], compilation_options: Default::default() }),
        primitive: Default::default(), depth_stencil: ds(true), multisample: ms, multiview_mask: None, cache: None,
    });
    let (led_pipe, led_pipe1) = (mk_led_pipe(ms), mk_led_pipe(ms1));
    let mk_flat_line_pipe = |ms: wgpu::MultisampleState| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("overlay lines"), layout: Some(&cam_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_line"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 28, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x4] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_line_flat"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { topology: wgpu::PrimitiveTopology::LineList, ..Default::default() },
        depth_stencil: ds(false), multisample: ms, multiview_mask: None, cache: None,
    });
    let (flat_line_pipe, flat_line_pipe1) = (mk_flat_line_pipe(ms), mk_flat_line_pipe(ms1));
    // D1-2: the same line lists as anti-aliased strips — one instance per segment, straight from the same buffers.
    let aaline_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("aa lines"), layout: Some(&cam_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_aaline"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 56, step_mode: wgpu::VertexStepMode::Instance, attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x4, 2 => Float32x3, 3 => Float32x4] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_aaline"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: ds(false), multisample: ms1, multiview_mask: None, cache: None,
    });
    // The gizmo's handles: flat-coloured triangles drawn OVER everything (depth ignored), as TransformControls'.
    let mk_handle_pipe = |ms: wgpu::MultisampleState| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("gizmo"), layout: Some(&cam_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_line"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 28, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x4] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_line_flat"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(false), depth_compare: Some(wgpu::CompareFunction::Always), stencil: Default::default(), bias: Default::default() }),
        multisample: ms, multiview_mask: None, cache: None,
    });
    let (handle_pipe, handle_pipe1) = (mk_handle_pipe(ms), mk_handle_pipe(ms1));
    let mk_label_pipe = |ms: wgpu::MultisampleState| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("floor numbers"), layout: Some(&depth_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_label"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: (crate::labels::VERT_FLOATS * 4) as u64, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x2, 2 => Float32x3] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_label"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: ds(false), multisample: ms, multiview_mask: None, cache: None,
    });
    let (label_pipe, label_pipe1) = (mk_label_pipe(ms), mk_label_pipe(ms1));
    // D4d — the four views' titles and rules (Shaded, so the MSAA pass only).
    let overlay_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("four views overlay"), layout: Some(&depth_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_overlay"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: (OVERLAY_FLOATS * 4) as u64, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x2, 1 => Float32x2, 2 => Float32x4] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_overlay"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(false), depth_compare: Some(wgpu::CompareFunction::Always), stencil: Default::default(), bias: Default::default() }),
        multisample: ms, multiview_mask: None, cache: None,
    });
    // The beams' volume: additive (three's AdditiveBlending: src x alpha + dst), depth-tested, never written.
    let additive = wgpu::BlendState {
        color: wgpu::BlendComponent { src_factor: wgpu::BlendFactor::SrcAlpha, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Add },
        alpha: wgpu::BlendComponent { src_factor: wgpu::BlendFactor::SrcAlpha, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Add },
    };
    let mk_beam_pipe = |ms: wgpu::MultisampleState| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("beams"), layout: Some(&cam_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_beam"), compilation_options: Default::default(), buffers: &[
            Some(wgpu::VertexBufferLayout { array_stride: 24, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3] }),
            Some(wgpu::VertexBufferLayout { array_stride: (crate::beams::CONE_FLOATS * 4) as u64, step_mode: wgpu::VertexStepMode::Instance,
                attributes: &wgpu::vertex_attr_array![2 => Float32x4, 3 => Float32x4, 4 => Float32x4, 5 => Float32x4, 6 => Float32x4] }),
        ] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_beam"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(additive), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: ds(false), multisample: ms, multiview_mask: None, cache: None,
    });
    let (beam_pipe, beam_pipe1) = (mk_beam_pipe(ms), mk_beam_pipe(ms1));
    // D1 — THE DEFERRED PATH (Rendered; ARTLUX_VIEW3D_DEFERRED=1 while it is judged against the forward one): the
    // opaque geometry into a G-buffer (fs_gbuf: the same material as fs_mesh), then one full-screen pass shading each
    // pixel once (fs_light: the same LIGHTS_WGSL), then everything else forward over it, single-sample.
    let gb_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("gbuffer"), entries: &[
        gb_tex(0), gb_tex(1), gb_tex(2), gb_tex(8),
        wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Depth, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 4, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 5, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 6, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 7, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
    ].into_iter().chain(rt_on.then_some([
        // R4-3b: the pictures' light atlas and its sampler.
        wgpu::BindGroupLayoutEntry { binding: 11, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2Array, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 12, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
        // R4-3b: the screens as area lights.
        wgpu::BindGroupLayoutEntry { binding: 13, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }, count: None },
        // R2: photo mode's running sums (fs_path writes them).
        wgpu::BindGroupLayoutEntry { binding: 14, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: false }, has_dynamic_offset: false, min_binding_size: None }, count: None },
    ]).into_iter().flatten()).collect::<Vec<_>>() });
    let gbuf_pipes: [wgpu::RenderPipeline; 3] = std::array::from_fn(|c| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("gbuffer"), layout: Some(&mesh_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_mesh"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x2] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_gbuf"), targets: &[Some(GBUF.into()), Some(GBUF.into()), Some(GBUF.into()), Some(GBUF.into())], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: cull_face(c), ..Default::default() },
        depth_stencil: ds(true), multisample: ms1, multiview_mask: None, cache: None,
    }));
    // D3b-2: the glass — GLTFLoader's transparent material: NormalBlending (src alpha, one minus src alpha), depth
    // tested against the opaque scene, never written (depthWrite false). Three faces variants; MSAA (forward fallback)
    // and single-sample (the deferred frame's forward pass).
    let mk_glass = |ms: wgpu::MultisampleState| -> [wgpu::RenderPipeline; 3] { std::array::from_fn(|c| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("glass"), layout: Some(&mesh_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_mesh"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x2] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_glass"), targets: &[Some(wgpu::ColorTargetState {
            format, blend: Some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: cull_face(c), ..Default::default() },
        depth_stencil: ds(false), multisample: ms, multiview_mask: None, cache: None,
    })) };
    let glass_pipes = mk_glass(ms);
    let glass_pipes1 = mk_glass(ms1);
    // T5: real glass without rays — group 2 is the projector depth (material() may read it) + the frame behind, mipped.
    let trans_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("transmission"), entries: &[
        wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
    ] });
    let trans_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&cam_layout), Some(&obj_layout), Some(&trans_layout), Some(&light_layout)], immediate_size: 0 });
    let trans_pipes1: [wgpu::RenderPipeline; 3] = std::array::from_fn(|c| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("transmission"), layout: Some(&trans_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_mesh"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x2] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_trans"), targets: &[Some(format.into())], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: cull_face(c), ..Default::default() },
        depth_stencil: ds(true), multisample: ms1, multiview_mask: None, cache: None,
    }));
    let light_module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("view3d lighting"), source: wgpu::ShaderSource::Wgsl(deferred_wgsl(rt_on).into()) });
    // P2: + the ray hits' materials (group 4) on a ray-tracing device.
    let light_groups: Vec<Option<&wgpu::BindGroupLayout>> = [Some(&cam_layout), Some(&gb_layout), Some(&depth_layout), Some(&light_layout)].into_iter()
        .chain(rtmat_layout.as_ref().map(Some)).collect();
    let light_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &light_groups, immediate_size: 0 });
    let light_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("lighting"), layout: Some(&light_pl),
        vertex: wgpu::VertexState { module: &light_module, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
        fragment: Some(wgpu::FragmentState { module: &light_module, entry_point: Some("fs_light"), targets: &[Some(format.into()), Some(GBUF.into()), Some(GBUF.into()), Some(wgpu::TextureFormat::R16Float.into())], compilation_options: Default::default() }),
        primitive: Default::default(), depth_stencil: None, multisample: ms1, multiview_mask: None, cache: None,
    });
    // R2: photo mode's pipeline — the lighting pass's path-tracing entry point (a ray-tracing device only).
    let path_pipe = rt_on.then(|| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("photo paths"), layout: Some(&light_pl),
        vertex: wgpu::VertexState { module: &light_module, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
        fragment: Some(wgpu::FragmentState { module: &light_module, entry_point: Some("fs_path"), targets: &[Some(format.into()), Some(GBUF.into()), Some(GBUF.into()), Some(wgpu::TextureFormat::R16Float.into())], compilation_options: Default::default() }),
        primitive: Default::default(), depth_stencil: None, multisample: ms1, multiview_mask: None, cache: None,
    }));
    let mut photo: bool;
    let mut photo_was = false;
    let mut pt_n = 0u32;
    // R2-3: paths a pixel per photo frame (steered by the frame time), and how many the frame just drawn took.
    let mut pt_k = 1u32;
    let mut pt_k_drawn: u32;
    let mut photo_at = std::time::Instant::now();
    let mut last_parts = [0u64; KEY_PARTS];
    let mut still_at = std::time::Instant::now();
    let inv_vp_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("inverse view-projection"), size: 64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    // R4-3: the lighting pass's group — the G-buffer, the clusters and (on a ray-tracing device) the bounce's pools.
    let gb_bind = |gb: &[wgpu::TextureView; 4], depth: &wgpu::TextureView, rt: Option<&crate::rt::RtScene>, acc: &wgpu::Buffer| d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("gbuffer"), layout: &gb_layout, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&gb[0]) },
        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&gb[1]) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&gb[2]) },
        wgpu::BindGroupEntry { binding: 8, resource: wgpu::BindingResource::TextureView(&gb[3]) },
        wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(depth) },
        wgpu::BindGroupEntry { binding: 4, resource: inv_vp_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 5, resource: clu_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 6, resource: ccount_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 7, resource: cidx_buf.as_entire_binding() },
    ].into_iter().chain(rt.into_iter().flat_map(|_| [
        wgpu::BindGroupEntry { binding: 11, resource: wgpu::BindingResource::TextureView(&emit_all) },
        wgpu::BindGroupEntry { binding: 12, resource: wgpu::BindingResource::Sampler(&gobo_samp) },
        wgpu::BindGroupEntry { binding: 13, resource: emitter_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 14, resource: acc.as_entire_binding() },
    ])).collect::<Vec<_>>() });
    // D2a-2: the clusters — their uniform (Clu: view, inverse projection, depth slicing, the target, the spot count),
    // the spots-per-cluster counts and the per-cluster index lists (CL_MAX slots each), and the compute pass filling them.
    let cs_entry = |b: u32, ty: wgpu::BufferBindingType| wgpu::BindGroupLayoutEntry { binding: b, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty, has_dynamic_offset: false, min_binding_size: None }, count: None };
    let cs_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("cluster build"), entries: &[
        cs_entry(0, wgpu::BufferBindingType::Uniform), cs_entry(1, wgpu::BufferBindingType::Storage { read_only: true }),
        cs_entry(2, wgpu::BufferBindingType::Storage { read_only: false }), cs_entry(3, wgpu::BufferBindingType::Storage { read_only: false }),
        cs_entry(4, wgpu::BufferBindingType::Storage { read_only: false }),
    ] });
    // D2a-3: the overflow count (clusters past CL_MAX spots) and its read-back — only looked at while more than
    // CL_MAX spots are lit (below that no cluster can overflow), a map polled without waiting.
    let over_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("cluster overflow"), size: 4, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let over_read = d.create_buffer(&wgpu::BufferDescriptor { label: Some("cluster overflow read"), size: 4, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let over_state = std::sync::Arc::new(std::sync::atomic::AtomicU8::new(0));   // 0 free, 1 copied, 2 mapping, 3 mapped
    let mut over_logged = 0u32;
    let mut over_logged_at = std::time::Instant::now() - Duration::from_secs(60);
    let mut over_tick = 0u32;
    let cs_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("cluster build"), layout: &cs_layout, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: clu_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 1, resource: spot_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 2, resource: ccount_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 3, resource: cidx_buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 4, resource: over_buf.as_entire_binding() },
    ] });
    let cs_module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("view3d clusters"), source: wgpu::ShaderSource::Wgsl(cluster_cs_wgsl().into()) });
    let cs_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&cs_layout)], immediate_size: 0 });
    let cluster_pipe = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("cluster build"), layout: Some(&cs_pl), module: &cs_module, entry_point: Some("cs_cluster"), compilation_options: Default::default(), cache: None });
    // D5c — the haze volume: two froxel grids (in-scattering + extinction; integrated light + transmittance), three passes.
    let vol_tex = |label: &str| d.create_texture(&wgpu::TextureDescriptor { label: Some(label), size: wgpu::Extent3d { width: VOL_X, height: VOL_Y, depth_or_array_layers: VOL_Z },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D3, format: wgpu::TextureFormat::Rgba16Float,
        usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }).create_view(&Default::default());
    let (vol_scat, vol_integ) = (vol_tex("haze scattering"), vol_tex("haze integrated"));
    let vol_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("haze"), size: 112, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let ub_entry = |b: u32, vis: wgpu::ShaderStages| wgpu::BindGroupLayoutEntry { binding: b, visibility: vis, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None };
    let st_entry = |b: u32| wgpu::BindGroupLayoutEntry { binding: b, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::StorageTexture { access: wgpu::StorageTextureAccess::WriteOnly, format: wgpu::TextureFormat::Rgba16Float, view_dimension: wgpu::TextureViewDimension::D3 }, count: None };
    let t3_entry = |b: u32, vis: wgpu::ShaderStages, filterable: bool| wgpu::BindGroupLayoutEntry { binding: b, visibility: vis, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable }, view_dimension: wgpu::TextureViewDimension::D3, multisampled: false }, count: None };
    let vs_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("haze scatter"), entries: &[ub_entry(0, wgpu::ShaderStages::COMPUTE), st_entry(1)] });
    let vi_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("haze integrate"), entries: &[ub_entry(0, wgpu::ShaderStages::COMPUTE), t3_entry(1, wgpu::ShaderStages::COMPUTE, false), st_entry(2)] });
    let va_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("haze apply"), entries: &[ub_entry(0, wgpu::ShaderStages::FRAGMENT), t3_entry(1, wgpu::ShaderStages::FRAGMENT, true),
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
        wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Depth, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 4, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None }] });
    // Q2 — the beams per pixel: the haze's uniform, the frame's depth, the beams out (render size, made on first need).
    let vb_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("haze beams"), entries: &[ub_entry(0, wgpu::ShaderStages::COMPUTE),
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Depth, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::StorageTexture { access: wgpu::StorageTextureAccess::WriteOnly, format: wgpu::TextureFormat::Rgba16Float, view_dimension: wgpu::TextureViewDimension::D2 }, count: None }] });
    let mut beam_tex: Option<(wgpu::TextureView, (u32, u32))> = None;
    // Q2b: the accumulated beams, two (this frame writes one, reads the other), and whether the history is good.
    let mut beam_acc: Option<[wgpu::TextureView; 2]> = None;
    let mut beam_hist_ok = false;
    let ba_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("beam accum"), size: 16, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let ba_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("beam accum"), entries: &[ub_entry(0, wgpu::ShaderStages::COMPUTE),
        wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        wgpu::BindGroupLayoutEntry { binding: 4, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
        wgpu::BindGroupLayoutEntry { binding: 5, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::StorageTexture { access: wgpu::StorageTextureAccess::WriteOnly, format: wgpu::TextureFormat::Rgba16Float, view_dimension: wgpu::TextureViewDimension::D2 }, count: None }] });
    let ba_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("beam accum"), source: wgpu::ShaderSource::Wgsl(BEAM_ACCUM_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&ba_layout)], immediate_size: 0 });
        d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("beam accum"), layout: Some(&pl), module: &m, entry_point: Some("cs_beam_accum"), compilation_options: Default::default(), cache: None })
    };
    // A zero vector field for a frame without motion vectors (no history is used then anyway).
    let no_mv = d.create_texture(&wgpu::TextureDescriptor { label: Some("no motion"), size: wgpu::Extent3d { width: 1, height: 1, depth_or_array_layers: 1 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rg16Float, usage: wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }).create_view(&Default::default());
    let mut haze_frame = 0u32;
    // G0 (plans/engine-g-gaussian-splats.md): a splat scene from ARTLUX_VIEW3D_SPLAT, read off this thread and drawn
    // unlit in the deferred forward pass — before the glass, depth-tested against the meshes, no depth write. The spike's
    // way in; G1/G2 make it a project model (and draw it in Shaded too).
    let splat_rx = crate::splat::env_load();
    // G1-2: every splat model of the scene, by model id: its GPU state (its own sort buffers and camera — each model is
    // projected through its own matrix), its draw pipeline and its centre. Files are read off this thread, once per path
    // (two models of one capture share the bytes); `splat_files` holds None while one is read. G0's variable is kept as a
    // model of its own (identity matrix) for the tests.
    const SPLAT_ENV: &str = "@ARTLUX_VIEW3D_SPLAT";
    let mut splat_scene: std::collections::HashMap<String, (String, crate::splat::SplatGpu, wgpu::RenderPipeline, [f32; 3])> = std::collections::HashMap::new();
    let mut last_splat_cfg = (0usize, 0u64);
    // G4-1: per scan, its RELIT draw pipeline (four targets: colour, depth, albedo, normal — the deferred Rendered pass)
    // and its capture's albedo scale.
    let mut splat_relit: std::collections::HashMap<String, (wgpu::RenderPipeline, f32)> = std::collections::HashMap::new();
    // G3-4: when each file was asked for — its first frame's readiness is logged against it ("up in N ms").
    let mut splat_asked: std::collections::HashMap<String, std::time::Instant> = std::collections::HashMap::new();
    // G5-1: each loaded scan's SHADOW STAND-IN (splat.rs shadow_proxy), built off this thread — its vertex and index buffers
    // (BLAS input) and index count, placed in the ray-traced scene each frame by the scan's matrix.
    let mut splat_proxy: std::collections::HashMap<String, (wgpu::Buffer, wgpu::Buffer, u32)> = std::collections::HashMap::new();
    // G5-2: stand-ins arrived (a shadow tile's key: one that lands redraws the maps), and each scan's placement for the
    // spot shadow pass (group 1: the model matrix is all vs_shadow reads).
    let mut proxies = 0u64;
    let mut splat_shadow_obj: HashMap<String, (wgpu::Buffer, wgpu::BindGroup)> = HashMap::new();
    let (proxy_tx, proxy_rx) = std::sync::mpsc::channel::<(String, Option<(Vec<u8>, Vec<u8>, u32, usize)>)>();
    // G2-3: and into the forward 4× frame (Shaded, the four views).
    let mut splat_layer = crate::splat::SplatLayer::new(d, crate::post::HDR, Some(DEPTH), Some(GBUF)).with_msaa(d, format, DEPTH, SAMPLES);
    // G3-2: each file's whole LOD tree (splat.rs SplatData: every level packed, its SH, the nodes) and the capture's
    // centre (its leaves'), shared with the windows thread for picking (which reads the leaves only).
    let mut splat_files: std::collections::HashMap<String, Option<Arc<(crate::splat::SplatSrc, [f32; 3])>>> = std::collections::HashMap::new();
    type SplatLoad = (crate::splat::SplatSrc, [f32; 3]);
    let (splat_tx, splat_load_rx) = std::sync::mpsc::channel::<(String, Result<SplatLoad, String>)>();
    if let Some(rx) = splat_rx {
        let tx = splat_tx.clone();
        splat_files.insert(SPLAT_ENV.into(), None);
        std::thread::spawn(move || { if let Ok(r) = rx.recv() { let _ = tx.send((SPLAT_ENV.into(), r.map(|(p, sh)| { let c = crate::splat::packed_centre(&p); (crate::splat::SplatSrc::Mem(crate::splat::SplatData::flat(p, sh)), c) }))); } });
    }
    let mut beam_acc_size = (0u32, 0u32);
    let mut beam_last = 0u32;
    // V1: frames drawn since the view last changed — while still, the beams average as a running mean.
    let mut beam_still = 0u32;
    let vs_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("haze scatter"), layout: &vs_layout, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: vol_buf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&vol_scat) }] });
    let vi_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("haze integrate"), layout: &vi_layout, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: vol_buf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&vol_scat) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&vol_integ) }] });
    let vol_samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
        address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, address_mode_w: wgpu::AddressMode::ClampToEdge, ..Default::default() });
    let vol_scatter_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("haze scatter"), source: wgpu::ShaderSource::Wgsl(volume_wgsl(rt_on).into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&vs_layout), None, None, Some(&light_layout)], immediate_size: 0 });
        d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("haze scatter"), layout: Some(&pl), module: &m, entry_point: Some("cs_scatter"), compilation_options: Default::default(), cache: None })
    };
    // B1: cs_beams gathers its spots as a bitmask of MASK_WORDS (32) words — one bit a light of the budget.
    const _: () = assert!(crate::beams::MAX_LIGHTS == 32 * 32, "cs_beams' MASK_WORDS no longer covers MAX_LIGHTS");
    let vol_beams_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("haze beams"), source: wgpu::ShaderSource::Wgsl(volume_wgsl(rt_on).into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&vb_layout), None, None, Some(&light_layout)], immediate_size: 0 });
        d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("haze beams"), layout: Some(&pl), module: &m, entry_point: Some("cs_beams"), compilation_options: Default::default(), cache: None })
    };
    let vol_integrate_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("haze integrate"), source: wgpu::ShaderSource::Wgsl(VOLUME_INTEGRATE_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&vi_layout)], immediate_size: 0 });
        d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("haze integrate"), layout: Some(&pl), module: &m, entry_point: Some("cs_integrate"), compilation_options: Default::default(), cache: None })
    };
    let vol_apply_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("haze apply"), source: wgpu::ShaderSource::Wgsl(VOLUME_APPLY_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&va_layout)], immediate_size: 0 });
        let blend = wgpu::BlendState { color: wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::SrcAlpha, operation: wgpu::BlendOperation::Add },
            alpha: wgpu::BlendComponent { src_factor: wgpu::BlendFactor::Zero, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Add } };
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor { label: Some("haze apply"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_full"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs_vol_apply"), targets: &[Some(wgpu::ColorTargetState { format: crate::post::HDR, blend: Some(blend), write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None })
    };
    // R4-1: the haze into Ray Reconstruction's transparency layer (no blend — the layer is cleared and written whole).
    let vol_layer_pipe = {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("haze layer"), source: wgpu::ShaderSource::Wgsl(VOLUME_APPLY_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&va_layout)], immediate_size: 0 });
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor { label: Some("haze layer"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_full"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs_vol_layer"), targets: &[Some(wgpu::ColorTargetState { format: crate::post::HDR, blend: None, write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None })
    };
    let mut haze_layer: Option<(wgpu::Texture, wgpu::TextureView, (u32, u32))> = None;
    let shadow_pipes: [wgpu::RenderPipeline; 3] = std::array::from_fn(|c| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("spot shadow"), layout: Some(&depth_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_shadow"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3] })] },
        fragment: None,
        primitive: wgpu::PrimitiveState { cull_mode: cull_face(c), ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
        multisample: Default::default(), multiview_mask: None, cache: None,
    }));
    // D3b-1: a MASK mesh into a shadow map — the uv and a fragment stage that cuts it out. The offsets are written
    // out: vertex_attr_array! packs its attributes back to back, which would read the uv (byte 24 of the venue's
    // 32-byte vertex) from the normal at byte 12 (measured: every mask shadow came out wrong).
    const SHADOW_MASK_V: [wgpu::VertexAttribute; 2] = [
        wgpu::VertexAttribute { format: wgpu::VertexFormat::Float32x3, offset: 0, shader_location: 0 },
        wgpu::VertexAttribute { format: wgpu::VertexFormat::Float32x2, offset: 24, shader_location: 2 },
    ];
    let shadow_mask_pipes: [wgpu::RenderPipeline; 3] = std::array::from_fn(|c| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("spot shadow (mask)"), layout: Some(&depth_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_shadow_mask"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex, attributes: &SHADOW_MASK_V })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_shadow_mask"), targets: &[], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: cull_face(c), ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
        multisample: Default::default(), multiview_mask: None, cache: None,
    }));
    // D3a-1: a tile cleared to the far plane (depth 1, compare Always) inside the tile's viewport — no groups at all.
    let empty_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[], immediate_size: 0 });
    let clear_far_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("shadow tile clear"), layout: Some(&empty_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_clear_far"), compilation_options: Default::default(), buffers: &[] },
        fragment: None,
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::Always), stencil: Default::default(), bias: Default::default() }),
        multisample: Default::default(), multiview_mask: None, cache: None,
    });
    // V5: the housings' pipelines — the box's or the barrel's vertices (32 B: position, normal, uv) + one instance per
    // part (80 B: its transform's four columns, its colour + part). Groups: the camera and the lights; no per-object group.
    const HOUSE_V: [wgpu::VertexAttribute; 2] = wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3];
    const HOUSE_V_SHADOW: [wgpu::VertexAttribute; 1] = wgpu::vertex_attr_array![0 => Float32x3];
    const HOUSE_I: [wgpu::VertexAttribute; 5] = wgpu::vertex_attr_array![3 => Float32x4, 4 => Float32x4, 5 => Float32x4, 6 => Float32x4, 7 => Float32x4];
    let house_vb = |inst: bool| [
        Some(wgpu::VertexBufferLayout { array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex, attributes: if inst { &HOUSE_V } else { &HOUSE_V_SHADOW } }),
        Some(wgpu::VertexBufferLayout { array_stride: HOUSE_BYTES, step_mode: wgpu::VertexStepMode::Instance, attributes: &HOUSE_I }),
    ];
    // The MESH layout, groups 1 and 2 unused by the housings' shaders: with empty slots there (as it was) the pipeline's
    // DX12 root signature put the lights at another root slot than the meshes' — and wgpu, seeing the same lights bind
    // group already set, does not set it again: the housings read the LAST MODEL'S Obj uniform as their lights (found
    // 2026-11-29 — an "ambient" of 6, the car's scale; every housing since V5 was lit wrong). One layout, one signature.
    let house_pl = &mesh_pl;
    let mk_house = |fs: &str, targets: &[Option<wgpu::ColorTargetState>], ms: wgpu::MultisampleState| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("housings"), layout: Some(&house_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_house"), compilation_options: Default::default(), buffers: &house_vb(true) },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some(fs), targets, compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: ds(true), multisample: ms, multiview_mask: None, cache: None,
    });
    let house_pipe = mk_house("fs_house", &[Some(format.into())], ms);
    let house_gbuf_pipe = mk_house("fs_house_gbuf", &[Some(GBUF.into()), Some(GBUF.into()), Some(GBUF.into()), Some(GBUF.into())], ms1);
    let house_shadow_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("housing shadows"), layout: Some(&cam_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_house_shadow"), compilation_options: Default::default(), buffers: &house_vb(false) },
        fragment: None,
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState { format: DEPTH, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
        multisample: Default::default(), multiview_mask: None, cache: None,
    });
    let depth_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("projector depth"), layout: Some(&depth_pl),
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_depth"), compilation_options: Default::default(), buffers: &[Some(wgpu::VertexBufferLayout {
            array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3] })] },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs_depth"), targets: &[Some(wgpu::TextureFormat::R32Float.into())], compilation_options: Default::default() }),
        primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
        depth_stencil: ds(true), multisample: Default::default(), multiview_mask: None, cache: None,
    });

    let cam_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("cam"), size: 96, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let cam_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &cam_layout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: cam_buf.as_entire_binding() }] });
    // D4d: one camera per pane of the four views (QUAD_PANES order).
    let pane_cam: Vec<(wgpu::Buffer, wgpu::BindGroup)> = (0..QUAD_PANES.len()).map(|_| {
        let b = d.create_buffer(&wgpu::BufferDescriptor { label: Some("pane cam"), size: 96, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let g = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &cam_layout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: b.as_entire_binding() }] });
        (b, g)
    }).collect();
    let sampler = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
        mipmap_filter: wgpu::MipmapFilterMode::Linear, address_mode_u: wgpu::AddressMode::Repeat, address_mode_v: wgpu::AddressMode::Repeat, ..Default::default() });
    let white = tex_rgba(&gpu, 1, 1, &[255, 255, 255, 255]);
    let white_view = white.create_view(&Default::default());

    // A venue mesh in its own material binds its metallic-roughness and emissive maps too (obj_bind_pbr); everything
    // else (the floor, pictures, labels) white ones — the factor alone.
    let obj_bind_pbr = |ub: &wgpu::Buffer, view: &wgpu::TextureView, mr: &wgpu::TextureView, em: &wgpu::TextureView, ao: &wgpu::TextureView, nm: &wgpu::TextureView, trm: &wgpu::TextureView, thk: &wgpu::TextureView| d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &obj_layout, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: ub.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(view) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&sampler) },
        wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(mr) },
        wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::TextureView(em) },
        wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::TextureView(ao) },
        wgpu::BindGroupEntry { binding: 6, resource: wgpu::BindingResource::TextureView(nm) },
        wgpu::BindGroupEntry { binding: 7, resource: wgpu::BindingResource::TextureView(trm) },
        wgpu::BindGroupEntry { binding: 8, resource: wgpu::BindingResource::TextureView(thk) },
    ] });
    let obj_bind = |ub: &wgpu::Buffer, view: &wgpu::TextureView| obj_bind_pbr(ub, view, &white_view, &white_view, &white_view, &white_view, &white_view, &white_view);
    // 288 bytes: the matrices, colour, flags and projection (256) + D2b-1's material block (pbr, emi).
    let obj_ub_ = || d.create_buffer(&wgpu::BufferDescriptor { label: Some("obj"), size: OBJ_BYTES, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    // The housings' groups 1 and 2 (unused by their shaders, required by the shared mesh layout).
    let house_obj = obj_bind(&obj_ub_(), &white_view);
    let obj_ub = || d.create_buffer(&wgpu::BufferDescriptor { label: Some("obj"), size: OBJ_BYTES, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let write_obj_p = |ub: &wgpu::Buffer, m: &[f32; 16], color: [f32; 4], flags: [f32; 4], proj: Option<(&Proj, bool)>, mat: [f32; 6], ext: &[f32; EXT_FLOATS]| {
        let mut v = Vec::with_capacity(64);
        v.extend_from_slice(m); v.extend_from_slice(&normal_matrix(m)); v.extend_from_slice(&color); v.extend_from_slice(&flags);
        match proj {
            Some((p, has_depth)) => {
                let (pv, pe) = p.cur();   // VP3-1: a followed camera's, this frame
                v.extend_from_slice(&pv);
                v.extend_from_slice(&[pe[0], pe[1], pe[2], p.soft]);
                v.extend_from_slice(&[1.0, p.cull as u32 as f32, has_depth as u32 as f32, p.bias]);
            }
            None => v.extend_from_slice(&[0.0; 24]),
        }
        v.extend_from_slice(&[mat[0], mat[1], mat[5], 0.0, mat[2], mat[3], mat[4], 0.0]);
        v.extend_from_slice(ext);
        v.extend_from_slice(&[0.0; 24]);   // VP3-3: no under (the content path writes its own over this, after)
        gpu.queue.write_buffer(ub, 0, &bytes(&v));
    };
    let ext_plain = ext_none();
    let write_obj = |ub: &wgpu::Buffer, m: &[f32; 16], color: [f32; 4], flags: [f32; 4], mat: [f32; 6], ext: &[f32; EXT_FLOATS]| write_obj_p(ub, m, color, flags, None, mat, ext);
    // Every mesh draw binds a depth map; the ones that do not project bind this 1 × 1 stand-in.
    let mk_depth_bind = |view: &wgpu::TextureView| d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &depth_layout, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(view) }] });
    let no_depth = d.create_texture(&wgpu::TextureDescriptor { label: Some("no depth"), size: wgpu::Extent3d { width: 1, height: 1, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
        dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::R32Float, usage: wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
    let no_depth_bind = mk_depth_bind(&no_depth.create_view(&Default::default()));
    // T5: the lit opaque frame behind real glass, mip-mapped (made at the frame's size on first need), and its group 2.
    let no_depth_view = no_depth.create_view(&Default::default());
    let mut trans_src: Option<(wgpu::Texture, (u32, u32), u32, wgpu::BindGroup)> = None;

    // A unit box (a light's housing), as a mesh.
    let cube = {
        let mut v: Vec<f32> = Vec::new(); let mut idx: Vec<u32> = Vec::new();
        for (n, u, w) in [([1., 0., 0.], [0., 1., 0.], [0., 0., 1.]), ([-1., 0., 0.], [0., 1., 0.], [0., 0., -1.]), ([0., 1., 0.], [0., 0., 1.], [1., 0., 0.]),
                          ([0., -1., 0.], [0., 0., -1.], [1., 0., 0.]), ([0., 0., 1.], [1., 0., 0.], [0., 1., 0.]), ([0., 0., -1.], [-1., 0., 0.], [0., 1., 0.])] {
            let base = (v.len() / 8) as u32;
            for (a, b) in [(-1., -1.), (1., -1.), (1., 1.), (-1., 1.)] {
                let p = add(scale(n, 0.5), add(scale(u, 0.5 * a), scale(w, 0.5 * b)));
                v.extend_from_slice(&[p[0], p[1], p[2], n[0], n[1], n[2], 0.0, 0.0]);
            }
            idx.extend_from_slice(&[base, base + 1, base + 2, base, base + 2, base + 3]);
        }
        let rt = if rt_on { wgpu::BufferUsages::BLAS_INPUT | wgpu::BufferUsages::COPY_SRC } else { wgpu::BufferUsages::empty() };
        let vb = buf_init(&gpu, "cube vb", &bytes(&v), wgpu::BufferUsages::VERTEX | rt);
        let ib = buf_init(&gpu, "cube ib", &idx.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), wgpu::BufferUsages::INDEX | rt);
        (vb, ib, idx.len() as u32)
    };
    // MoverBodies' head: three's CylinderGeometry(1, 1, 1, 12, 1) turned onto Z — radius 1, length 1, capped, 12 sides.
    let barrel = {
        const SEG: usize = 12;
        let mut v: Vec<f32> = Vec::new(); let mut idx: Vec<u32> = Vec::new();
        for i in 0..=SEG {
            let a = i as f32 / SEG as f32 * std::f32::consts::TAU;
            let (c, s) = (a.cos(), a.sin());
            v.extend_from_slice(&[c, s, -0.5, c, s, 0.0, 0.0, 0.0, c, s, 0.5, c, s, 0.0, 0.0, 0.0]);
        }
        for i in 0..SEG as u32 { let (a, b) = (i * 2, i * 2 + 2); idx.extend_from_slice(&[a, b, a + 1, a + 1, b, b + 1]); }
        for z in [-0.5f32, 0.5] {
            let centre = (v.len() / 8) as u32;
            v.extend_from_slice(&[0.0, 0.0, z, 0.0, 0.0, z.signum(), 0.0, 0.0]);
            for i in 0..=SEG {
                let a = i as f32 / SEG as f32 * std::f32::consts::TAU;
                v.extend_from_slice(&[a.cos(), a.sin(), z, 0.0, 0.0, z.signum(), 0.0, 0.0]);
            }
            // Counter-clockwise from OUTSIDE: the lens-end cap (z = −0.5) the other way round — wound inward, the housing
            // shader (double-sided: a back face's normal flipped) lit it from inside, by its own spot, white.
            for i in 0..SEG as u32 { if z > 0.0 { idx.extend_from_slice(&[centre, centre + 1 + i, centre + 2 + i]); } else { idx.extend_from_slice(&[centre, centre + 2 + i, centre + 1 + i]); } }
        }
        let rt = if rt_on { wgpu::BufferUsages::BLAS_INPUT | wgpu::BufferUsages::COPY_SRC } else { wgpu::BufferUsages::empty() };
        let vb = buf_init(&gpu, "barrel vb", &bytes(&v), wgpu::BufferUsages::VERTEX | rt);
        let ib = buf_init(&gpu, "barrel ib", &idx.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), wgpu::BufferUsages::INDEX | rt);
        (vb, ib, idx.len() as u32)
    };
    // The beams: one unit cone (instanced), and per-frame buffers for the instances and the diagram's lines,
    // grown when a frame needs more (never shrunk: a rig's size is stable).
    let cone = {
        let (v, idx) = crate::beams::unit_cone();
        (buf_init(&gpu, "cone vb", &bytes(&v), wgpu::BufferUsages::VERTEX), buf_init(&gpu, "cone ib", &idx.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), wgpu::BufferUsages::INDEX), idx.len() as u32)
    };
    let mut cone_inst: Option<wgpu::Buffer> = None;
    let mut beam_lines: Option<wgpu::Buffer> = None;
    let grow = |slot: &mut Option<wgpu::Buffer>, data: &[f32], label: &str| {
        let need = (data.len() * 4) as u64;
        if need == 0 { return; }
        if slot.as_ref().is_none_or(|b| b.size() < need) {
            *slot = Some(d.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size: need.next_power_of_two().max(256), usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false }));
        }
        gpu.queue.write_buffer(slot.as_ref().unwrap(), 0, &bytes(data));
    };
    let mut beams_logged = (0u32, 0u32, false, 0usize);
    let mut beams_logged_at = std::time::Instant::now() - std::time::Duration::from_secs(2);
    // The floor numbers' glyph atlas, rasterised once (labels.rs), bound through an object group (its texture slot).
    let label_atlas = crate::labels::atlas();
    let label_bind = label_atlas.as_ref().map(|a| {
        eprintln!("artlux-engine: 3D view floor numbers: glyph atlas {} x {}", a.w, a.h);
        let t = tex_rgba(&gpu, a.w, a.h, &a.rgba);
        obj_bind(&obj_ub(), &t.create_view(&Default::default()))
    });
    if label_atlas.is_none() { eprintln!("artlux-engine: 3D view: no monospace system font — the floor has no numbers"); }
    let cell_aspect = label_atlas.as_ref().map_or(0.6, |a| a.cell_aspect);
    let mut label_state = crate::labels::State::default();
    let mut label_buf: Option<wgpu::Buffer> = None;
    let mut labels_logged = false;
    // E4b: the adaptive floor grid (grid.rs) and the origin gnomon, rebuilt when the density or the reference moved.
    let mut grid_lines: Option<(wgpu::Buffer, u32)> = None;
    let mut grid_key = (i64::MIN, i64::MIN, i64::MIN);
    let mut gnomon_buf: Option<wgpu::Buffer> = None;
    let mut handle_buf: Option<wgpu::Buffer> = None;
    // D4d: the four views' grids (rebuilt each frame they are up) and their titles / rules; the layout last frame, and
    // the venue's bounds while they settle (the flat panes are framed once they have held still for half a second).
    let mut quad_grid_buf: Option<wgpu::Buffer> = None;
    let mut quad_ui_buf: Option<wgpu::Buffer> = None;
    let mut was_quad = false;
    let mut shown = false;   // the window is shown by its first presented frame
    let mut frame_settle = (String::new(), std::time::Instant::now());
    // E4b: how many spots cast shadows this frame (Rendered only, as in the editor).
    #[allow(unused_assignments)]
    // D3a-2: the slots whose tile is redrawn this frame (set each frame from the per-tile keys).
    let mut shadow_dirty: Vec<usize>;
    // E4b: Rendered's matte stage floor (RenderedMode: 400 × 400 m, #1c1c1c, 3 mm under the grid), lit by the rig.
    let floor_ub = obj_ub();
    // P4: flags.w — the stage floor, the Grounded backdrop's ground when one is on (material()).
    write_obj(&floor_ub, &FLOOR_M, [FLOOR_COL[0], FLOOR_COL[1], FLOOR_COL[2], 1.0], [0.0, 0.0, 0.0, 1.0], MAT_FLOOR, &ext_plain);
    let floor_bind = obj_bind(&floor_ub, &white_view);
    // E4b: the selected model's outline (its world bounds), rebuilt when the selection, the scene or a file changes.
    let mut model_outline: Option<(wgpu::Buffer, u32)> = None;
    let mut model_outline_key = String::new();
    // E4b: the drawing of a drag in progress — the selection's LEDs, housings and beams moved by the offset.
    let mut drag_drawn: Option<crate::gizmo::Gesture> = None;

    // The screen quad: 1 × 1 in XY facing +Z, scaled per plane (PlaneGeometry's UVs: v = 0 at the bottom,
    // and the picture's row 0 is its TOP, so the quad samples (u, 1 - v)).
    let quad = {
        let v: [f32; 32] = [-0.5, -0.5, 0., 0., 0., 1., 0., 1., 0.5, -0.5, 0., 0., 0., 1., 1., 1., 0.5, 0.5, 0., 0., 0., 1., 1., 0., -0.5, 0.5, 0., 0., 0., 1., 0., 0.];
        let idx: [u32; 6] = [0, 1, 2, 0, 2, 3];
        let rt = if rt_on { wgpu::BufferUsages::BLAS_INPUT | wgpu::BufferUsages::COPY_SRC } else { wgpu::BufferUsages::empty() };
        (buf_init(&gpu, "quad vb", &bytes(&v), wgpu::BufferUsages::VERTEX | rt), buf_init(&gpu, "quad ib", &idx.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), wgpu::BufferUsages::INDEX | rt))
    };

    // glTF: loaded on a helper thread, uploaded here.
    let (load_tx, load_rx) = std::sync::mpsc::channel::<(String, Result<Arc<crate::scenegpu::Loaded>, String>)>();
    let mut glbs: HashMap<String, Option<GpuGlb>> = HashMap::new();   // None = loading (or failed)
    let mut insts: HashMap<String, Vec<PrimInst>> = HashMap::new();    // model id → its placement's prims
    // P2: the ray hits' material table and texture slots — made again when a venue file arrives (rtm_dirty): per file its
    // first row (rtm_base; a file whose textures pass the slots has none — its hits keep the record's average colour).
    let rtm_samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
        address_mode_u: wgpu::AddressMode::Repeat, address_mode_v: wgpu::AddressMode::Repeat, ..Default::default() });
    let mk_rtm_buf = |size: u64| d.create_buffer(&wgpu::BufferDescriptor { label: Some("ray hit materials"), size, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let mut rtm_buf = mk_rtm_buf(RTM_BYTES as u64 * 64);
    let mk_rtm_bind = |buf: &wgpu::Buffer, views: &[&wgpu::TextureView]| rtmat_layout.as_ref().map(|l| d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("ray hit materials"), layout: l, entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: buf.as_entire_binding() },
        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureViewArray(views) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&rtm_samp) },
    ] }));
    let mut rtm_bind = mk_rtm_bind(&rtm_buf, &[&white_view]);
    let mut rtm_base: HashMap<String, u32> = HashMap::new();
    let mut rtm_dirty = false;
    let mut planes: HashMap<String, PlaneGpu> = HashMap::new();
    let mut plane_tex: HashMap<String, (u64, wgpu::Texture)> = HashMap::new();
    let mut depths: HashMap<String, DepthMap> = HashMap::new();         // model id → its projector's depth map
    let mut depth_dirty = true;
    let mut house_buf: Option<wgpu::Buffer> = None;   // V5: the housings' instances (house_insts), rewritten each frame
    let mut led_bufs: Option<(wgpu::Buffer, wgpu::Buffer, u32)> = None;
    let mut overlay: Option<(wgpu::Buffer, u32)> = None;
    let mut scene_ver = 0u64;
    // O2-5 — PRESENT ON CHANGE (the projector outputs' E6i rule, now the 3D view's): what the last presented frame was
    // drawn from, when it was presented, how many file loads have landed; and what the spots' shadow maps were drawn
    // from — a still view drew 8 shadow maps, the 4× MSAA scene, AO and bloom at the display's rate (60–144 a second).
    let mut last_key = 0u64;
    let mut last_present = std::time::Instant::now() - Duration::from_secs(1);
    let mut loads = 0u64;
    // D3a-3: which head holds which tile, what each tile was drawn for (shadowslots.rs), and the camera each tile's
    // map was DRAWN with — what the lighting must project with while a moving head's redraw waits its turn.
    let mut atlas = crate::shadowslots::Atlas::new();
    let mut slot_mats = vec![[0f32; 16]; SHADOW_SLOTS];
    let mut colors_gen = u64::MAX;
    // R1-3: whether the shadows last fell back to the atlas for an alpha-masked caster (logged on a change).
    let mut mask_logged = false;
    // D6a: how many LED lights were last logged, and when (at most once a second).
    let mut led_logged = usize::MAX;
    let mut last_led_log = std::time::Instant::now() - Duration::from_secs(2);
    let mut scene: Option<Arc<Scene>> = None;
    // VP3-1: bumped when a projection that follows a tracked camera moves (a change-key part), and the (model, camera)
    // bindings already logged — one line per binding, not one per scene version.
    let mut follow_gen = 0u64;
    let mut follow_logged: std::collections::HashSet<(String, String)> = Default::default();

    // A surface's live picture as a texture, re-uploaded only when its generation moves. Shared by the
    // flat screens and the venue meshes that wear content, so one surface is one upload.
    fn ensure_pic(gpu: &Gpu, cache: &mut HashMap<String, (u64, wgpu::Texture)>, pics: &HashMap<String, (u64, Arc<Picture>)>, sid: &str) -> Option<u64> {
        let (g, p) = pics.get(sid)?;
        if cache.get(sid).map(|t| t.0) != Some(*g) {
            // O1-3: into the surface's own texture when the size is the same (it was a new one per video frame).
            let reuse = cache.remove(sid).map(|c| c.1);
            let t = match &p.tex { Some(t) => crate::projector::content_texture_from_into(gpu, t, p.crop.unwrap_or([0, 0, p.w, p.h]), reuse), None => crate::projector::content_texture_into(gpu, p.w, p.h, &p.rgba, reuse) };
            cache.insert(sid.to_string(), (*g, t));
        }
        Some(*g)
    }

    let mut configured: Option<PhysicalSize<u32>> = None;
    // Each look's targets are made the first time a frame at this size NEEDS them, and dropped on a resize: the 4×
    // MSAA colour + depth only for a forward frame (Shaded, or Rendered with deferred off), the G-buffer + SMAA only
    // for a deferred one — at 4K the MSAA pair alone is ~400 MB, and a view that stays in one look pays for one set.
    let mut targets: Option<(wgpu::TextureView, wgpu::TextureView)> = None;   // (msaa colour, depth)
    let mut defer: Option<Defer> = None;
    let mut configure_fails = 0u32;
    // Test hook (test:engine-view-resize): the view's thread dies once, this many seconds in — outputs.rs reopens it.
    let crash_at = if off.is_none() && !CRASHED.load(Ordering::SeqCst) { std::env::var("ARTLUX_VIEW3D_CRASH_TEST").ok().and_then(|v| v.parse::<f64>().ok()).map(|s| std::time::Instant::now() + Duration::from_secs_f64(s)) } else { None };

    while !stop.load(Ordering::SeqCst) {
        if crash_at.is_some_and(|t| std::time::Instant::now() >= t) { CRASHED.store(true, Ordering::SeqCst); panic!("the 3D view's crash test"); }
        // VP3-4: offscreen, one frame per runtime tick at most (nothing paces it like a vsync'd present would).
        if let Some(o) = &off {
            let t = o.tick.load(Ordering::Acquire);
            if t == off_tick { std::thread::sleep(Duration::from_millis(1)); continue; }
            off_tick = t;
        }
        let size = match (&window, &off) { (Some(w), _) => w.inner_size(), (_, Some(o)) => PhysicalSize::new(o.size.0.max(1), o.size.1.max(1)), _ => unreachable!() };
        if size.width == 0 || size.height == 0 { std::thread::sleep(Duration::from_millis(50)); continue; }
        if configured != Some(size) {
            // Tried again on the next pass when the device was not idle — never a panic (windows.rs `configure`): the window
            // went white on opening, or froze on a resize / maximise, for good.
            if let (Some(surface), Some(caps)) = (&surface, &caps) { if let Err(e) = crate::windows::configure(d, surface, &wgpu::SurfaceConfiguration {
                // R2-2: COPY_SRC where the surface offers it — Save still copies the frame out before it is presented.
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT | (caps.usages & wgpu::TextureUsages::COPY_SRC), format: surf_format, width: size.width, height: size.height,
                present_mode: wgpu::PresentMode::Fifo, desired_maximum_frame_latency: 2, alpha_mode: caps.alpha_modes[0],
                view_formats: vec![], color_space: wgpu::SurfaceColorSpace::Auto,
            }) {
                configure_fails += 1;
                if configure_fails % 250 == 0 { eprintln!("artlux-engine: 3D view: swapchain {}x{} not configured yet ({configure_fails}×) — retrying: {e}", size.width, size.height); }
                std::thread::sleep(Duration::from_millis(4));
                continue;
            } }
            if configure_fails > 0 { eprintln!("artlux-engine: 3D view: swapchain {}x{} configured after {configure_fails} retr{}", size.width, size.height, if configure_fails == 1 { "y" } else { "ies" }); configure_fails = 0; }
            depth_gen += 1;
            targets = None;
            defer = None;
            post.ensure(d, size.width * render_scale(), size.height * render_scale());
            configured = Some(size);
        }

        // What the render thread and the window published.
        let frame_at = std::time::Instant::now();
        let (sc, colors, pics, cam, beam_states, hover_axis, mut drag, beams_gen, mut flats, active) = {
            let s = shared.lock().unwrap();
            (s.scene.clone(), s.colors.clone(), s.pictures.clone(), s.cam, s.beams.clone(), s.hover_axis, s.drag.clone(), s.beams_gen, s.flats, s.active)
        };
        // VP3-4: offscreen, the camera is the TRACKED one — read here, once a frame, at the moment the frame is drawn
        // (trackin's live pose: delay, prediction, lens and overscan applied), so it is also a change-key part below.
        // A camera the tracker does not know (yet) draws nothing: the surface keeps its last picture.
        let tracked = off.as_ref().and_then(|o| crate::trackin::global().and_then(|t| t.view_and_proj_gl(&o.cam)));
        if off.is_some() && tracked.is_none() { continue; }
        // The vertical fov the AO and the haze read — the orbit camera's, or the tracked lens's (overscan included).
        let fov_y = tracked.as_ref().map_or(cam.fov, |t| fov_of(&t.1));
        // A finished drag's offset is drawn until the scene that carries the committed positions arrives.
        if let (Some(dg), Some((ver, _))) = (&drag, &sc) {
            if dg.ended_at_scene.is_some_and(|e| *ver > e) {
                shared.lock().unwrap().drag = None;
                drag = None;
            }
        }

        // A new scene: start loading files never seen, (re)write every placement.
        if let Some((ver, sc)) = &sc {
            if *ver != scene_ver {
                scene_ver = *ver;
                for m in &sc.models {
                    if let ModelKind::Glb(path) = &m.kind {
                        if !glbs.contains_key(path) {
                            glbs.insert(path.clone(), None);
                            let (tx, p) = (load_tx.clone(), path.clone());
                            let _ = std::thread::Builder::new().name("glb".into()).spawn(move || { let r = crate::scenegpu::cpu(&p); let _ = tx.send((p, r)); });
                        }
                    }
                }
                // (The light housings are built every frame — they turn with the heads: house_insts.)
                // LED positions: one instance buffer for the whole rig (colours follow below).
                let pos: Vec<f32> = sc.leds.iter().flat_map(|f| f.pos.iter().copied()).collect();
                let n = (pos.len() / 3) as u32;
                led_bufs = if n == 0 { None } else {
                    let pb = buf_init(&gpu, "led pos", &bytes(&pos), wgpu::BufferUsages::VERTEX);
                    let cb = d.create_buffer(&wgpu::BufferDescriptor { label: Some("led col"), size: n as u64 * 4, usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
                    gpu.queue.write_buffer(&cb, 0, &vec![20u8; n as usize * 4]);
                    Some((pb, cb, n))
                };
                // Overlay lines (projector frustums): x y z r g b → the line pipeline's x y z r g b a.
                let mut ov: Vec<f32> = sc.lines.chunks_exact(6).flat_map(|v| [v[0], v[1], v[2], v[3], v[4], v[5], 1.0]).collect();
                // A SELECTED pixel fixture: its LED line traced in the accent (the editor tints its body).
                for f in sc.leds.iter().filter(|f| sc.look.selected.contains(&f.id)) {
                    let pts: Vec<&[f32]> = f.pos.chunks_exact(3).collect();
                    for w in pts.windows(2) {
                        for q in [w[0], w[1]] { ov.extend_from_slice(&[q[0], q[1], q[2], ACCENT[0], ACCENT[1], ACCENT[2], 1.0]); }
                    }
                }
                overlay = if ov.is_empty() { None } else { Some((buf_init(&gpu, "overlay", &bytes(&ov), wgpu::BufferUsages::VERTEX), (ov.len() / 7) as u32)) };
                colors_gen = u64::MAX;
                drag_drawn = None;   // a drag's offset is re-applied over the new positions
                planes.retain(|id, _| sc.models.iter().any(|m| &m.id == id));
                insts.retain(|id, _| sc.models.iter().any(|m| &m.id == id && matches!(m.kind, ModelKind::Glb(_))));
                depths.retain(|id, _| sc.models.iter().any(|m| &m.id == id));
                depth_dirty = true;   // anything moved, anything re-projected
                scene = Some(sc.clone());
            }
        }
        // VP3-1 — PROJECTIONS THAT FOLLOW A TRACKED CAMERA: sampled ONCE here, before anything reads them (the change
        // key, the depth maps, the objects' uniforms, the projector lights all go through `Proj::cur`), so one frame
        // projects from one pose. A move redraws the view and its projector depth maps; a still camera costs a compare.
        if let Some(sc) = &scene {
            let mut moved = false;
            for m in &sc.models {
                // VP3-3: an under's projection follows too (the outer frustum from a stage eye).
                for p in m.content.iter().flat_map(|c| c.src.iter()).flat_map(|s| s.proj.as_ref().into_iter().chain(s.under.as_ref().and_then(|u| u.proj.as_ref()))) {
                    if !p.follow() { continue; }
                    moved = true;
                    let id = p.follow.clone().unwrap_or_default();
                    if follow_logged.insert((m.id.clone(), id.clone())) {
                        eprintln!("artlux-engine: 3D view: projection follows tracked camera {id} (model {})", m.id);
                    }
                }
            }
            if moved { follow_gen = follow_gen.wrapping_add(1); depth_dirty = true; }
        }
        // G3-4: the scans' budget and memory (Rendering ▸ Scans; the env variables override them, for the tests). Either
        // changed: every scan's GPU state is made again (its sort's capacity and its pool are sized when it is made).
        let splat_cfg = { let r = scene.as_ref().map_or(Render::default(), |s| s.look.render); (crate::splat::budget_or(r.splat_budget), crate::splat::memory_or(r.splat_memory_mb)) };
        if splat_cfg != last_splat_cfg { if !splat_scene.is_empty() { eprintln!("artlux-engine: view3d splats — budget {} splats, memory {} MB: scans made again", splat_cfg.0, splat_cfg.1 >> 20); } splat_scene.clear(); last_splat_cfg = splat_cfg; }
        // G1-2: the splat models — a file not yet asked for is read off this thread; a model whose file has landed gets its
        // GPU state (made once per model id; made again when its path changes); models gone are dropped.
        {
            let mut want: Vec<(String, String)> = scene.as_ref().map_or(Vec::new(), |sc| sc.splats.iter().map(|m| (m.id.clone(), m.path.clone())).collect());
            if splat_files.contains_key(SPLAT_ENV) { want.push((SPLAT_ENV.into(), SPLAT_ENV.into())); }
            for (_, path) in &want {
                if !splat_files.contains_key(path) {
                    splat_files.insert(path.clone(), None);
                    splat_asked.insert(path.clone(), std::time::Instant::now());
                    let (tx, p) = (splat_tx.clone(), path.clone());
                    let _ = std::thread::Builder::new().name("splat load".into()).spawn(move || {
                        // G3-3: a streamed cache reads its header and tree only (the first frame is its root, uploaded
                        // when the model's GPU state is made); anything else is read whole.
                        let at = std::time::Instant::now();
                        let r = crate::splat::SplatSrc::load(&p).map(|t| { let c = t.centre(); (t, c) });
                        eprintln!("artlux-engine: view3d splats — read in {} ms", at.elapsed().as_millis());
                        let _ = tx.send((p, r));
                    });
                }
            }
            while let Ok((path, r)) = splat_load_rx.try_recv() {
                match r {
                    Ok((t, c)) if matches!(t, crate::splat::SplatSrc::File(_)) || t.total() as u64 <= crate::splat::SplatGpu::max_splats(d) => {
                        if t.sh_degree() > 0 { eprintln!("artlux-engine: view3d splats — {path}: view-dependent colour, SH degree {}", t.sh_degree()); }
                        let leaves: u64 = t.nodes().iter().filter(|n| n.children.is_empty()).map(|n| n.count as u64).sum();
                        if t.nodes().len() > 1 { eprintln!("artlux-engine: view3d splats — {path}: LOD tree, {} nodes, {} splats over {} leaves{}", t.nodes().len(), t.total(), leaves,
                            if matches!(t, crate::splat::SplatSrc::File(_)) { ", streamed" } else { "" }); }
                        let a = Arc::new((t, c));
                        // G5-1: its shadow stand-in, on a thread of its own (a fixed cut, read from the cache if streamed).
                        // G5-2: on every device — traced where it traces, drawn into the spots' shadow atlas where not.
                        if crate::splat::shadows_on() {
                            let (tx, a2, p2) = (proxy_tx.clone(), a.clone(), path.clone());
                            let _ = std::thread::Builder::new().name("splat shadow".into()).spawn(move || {
                                let at = std::time::Instant::now();
                                let r = crate::splat::shadow_proxy(&a2.0, crate::splat::shadow_splats());
                                if let Some(x) = &r { eprintln!("artlux-engine: view3d splats — {p2}: shadow stand-in of {} splats in {} ms", x.3, at.elapsed().as_millis()); }
                                let _ = tx.send((p2, r));
                            });
                        }
                        shared.lock().unwrap().splats.insert(path.clone(), a.clone());
                        splat_files.insert(path, Some(a));
                    }
                    Ok(v) => eprintln!("artlux-engine: view3d splats — {path}: {} is more than this device binds", v.0.total()),
                    Err(e) => eprintln!("artlux-engine: view3d splats — {e}"),
                }
            }
            splat_scene.retain(|id, (p, ..)| want.iter().any(|(i, q)| i == id && q == p));
            splat_relit.retain(|id, _| splat_scene.contains_key(id));
            for (id, path) in &want {
                if splat_scene.contains_key(id) { continue; }
                if let Some(Some(f)) = splat_files.get(path) {
                    // G3-3: a streamed scan's pool gets the memory setting's share by tree size (the scans known now).
                    let tot: usize = want.iter().filter_map(|(_, p)| splat_files.get(p).and_then(|x| x.as_ref())).map(|x| x.0.total()).sum::<usize>().max(1);
                    let mem = (splat_cfg.1 as f64 * f.0.total() as f64 / tot as f64) as u64;
                    let made = std::time::Instant::now();
                    let sg = crate::splat::SplatGpu::new_src(d, &gpu.queue, &f.0, crate::splat::keybits_env(), splat_cfg.0, mem);
                    let made = made.elapsed().as_millis();
                    if let Some((_, pages, ..)) = sg.pool() { eprintln!("artlux-engine: view3d splats — {} streamed: a pool of {pages} pages ({} MB), the root up", id, mem >> 20); }
                    if let Some(t) = splat_asked.remove(path) { eprintln!("artlux-engine: view3d splats — {id}: up in {} ms (asked → its first frame can draw; its GPU state {made} ms)", t.elapsed().as_millis()); }
                    eprintln!("artlux-engine: view3d splats — {} drawn ({}){}", sg.leaves, if id == SPLAT_ENV { "ARTLUX_VIEW3D_SPLAT" } else { id.as_str() },
                        if sg.lod { format!(", through a cut of at most {}", sg.n) } else { String::new() });
                    // G2-1: drawn into the display-space splat layer (splat.rs LAYER_WGSL), not the HDR frame.
                    sg.display.set(true);
                    let pipe = sg.draw_pipeline(d, crate::splat::LAYER_FORMAT, Some(DEPTH), true);
                    splat_relit.insert(id.clone(), (sg.draw_pipeline_r(d, crate::splat::LAYER_FORMAT, Some(DEPTH), true, true), f.0.albedo_k()));
                    splat_scene.insert(id.clone(), (path.clone(), sg, pipe, f.1));
                    loads += 1;
                }
            }
            // G5-1: shadow stand-ins that are ready — up as BLAS input (built into the ray-traced scene with the next frame's).
            // G5-2: without rays, vertex + index buffers the spot shadow pass draws (BLAS_INPUT needs the RT feature).
            while let Ok((path, r)) = proxy_rx.try_recv() {
                if let Some((vb, ib, n, _)) = r {
                    // G6: COPY_SRC — with rays its vertices are copied into the bounce's pools (what a ray that hits it sees).
                    let u = wgpu::BufferUsages::COPY_DST | if rt_on { wgpu::BufferUsages::BLAS_INPUT | wgpu::BufferUsages::COPY_SRC } else { wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::INDEX };
                    let (bv, bi) = (d.create_buffer(&wgpu::BufferDescriptor { label: Some("splat shadow vb"), size: vb.len() as u64, usage: u, mapped_at_creation: false }),
                        d.create_buffer(&wgpu::BufferDescriptor { label: Some("splat shadow ib"), size: ib.len() as u64, usage: u, mapped_at_creation: false }));
                    gpu.queue.write_buffer(&bv, 0, &vb);
                    gpu.queue.write_buffer(&bi, 0, &ib);
                    splat_proxy.insert(path, (bv, bi, n));
                    proxies += 1;
                }
            }
            // G3-2: the budget is the VIEW's, shared by every scan in it — each scan's cut gets its share by its tree's size.
            let tot: usize = splat_scene.values().map(|v| v.1.total as usize).sum();
            for v in splat_scene.values() { v.1.budget.set((splat_cfg.0 as f64 * v.1.total as f64 / tot.max(1) as f64) as usize); }
            // G3-3: streamed scans — last frame's loads up, this frame's asks out (before any camera cuts).
            // (Stats, as "ms": pages in use, the pool's pages, reads in flight, pages evicted so far.)
            let (mut used, mut cap, mut infl, mut ev) = (0u32, 0u32, 0usize, 0u64);
            for v in splat_scene.values() { v.1.stream(&gpu.queue); if let Some((u, c, f, _, e)) = v.1.pool() { used += u; cap += c; infl += f; ev += e; } }
            if cap > 0 {
                for (k, x) in [("splat.pages", used as f64), ("splat.pool", cap as f64), ("splat.reads", infl as f64), ("splat.evicted", ev as f64)] { crate::prof::add(k, std::time::Duration::from_secs_f64(x * 1e-3)); }
            }
        }
        // Files that finished loading: upload.
        while let Ok((path, r)) = load_rx.try_recv() {
            loads += 1;
            match r {
                Ok(l) => {
                    let cpu = &l.cpu;
                    // E4b: the triangles, kept for picking (positions only; the vertex stride is 8 floats).
                    let picks: Vec<PickPrim> = cpu.prims.iter().map(|p| PickPrim { local: p.local, pos: p.verts.chunks_exact(8).map(|v| [v[0], v[1], v[2]]).collect(), idx: p.idx.clone() }).collect();
                    shared.lock().unwrap().meshes.insert(path.clone(), Arc::new(picks));
                    model_outline_key = String::new();   // a file that loads may be the selected one
                    // O5-2a: the file's images and buffers from the shared store (scenegpu.rs) — the parse is the one the
                    // calibrated outputs use too.
                    let held: Vec<Arc<wgpu::Texture>> = cpu.images.iter().enumerate().map(|(i, (w, h, px))| crate::scenegpu::image(&gpu, &l.key, i, crate::scenegpu::ImageUse::View, || tex_rgba(&gpu, *w, *h, px))).collect();
                    let texs: Vec<wgpu::TextureView> = held.iter().map(|t| t.create_view(&Default::default())).collect();
                    let bufs = crate::scenegpu::bufs(&gpu, &l, false);
                    // R4-3: each image's mean colour (linear), once — what a bounce ray sees of a textured surface.
                    let means: Vec<[f32; 3]> = cpu.images.iter().map(|(w, h, px)| image_mean(*w, *h, px)).collect();
                    let prims = cpu.prims.iter().enumerate().map(|(i, p)| {
                        let m = p.image.and_then(|k| means.get(k)).copied().unwrap_or([1.0; 3]);
                        let albedo = [p.color[0] * m[0], p.color[1] * m[1], p.color[2] * m[2]];
                        // R1-3b: an alpha-MASKED material's texture alpha into the mask atlas (once per file image).
                        let mask = (rt_on && p.alpha.0 == 1).then_some(()).and_then(|_| p.image).and_then(|k| {
                            let key = (path.clone(), k);
                            let layer = match mask_slots.get(&key) {
                                Some(&l) => l,
                                None => {
                                    if mask_slots.len() as u32 >= MASK_LAYERS - CARD_MASKS { eprintln!("artlux-engine: 3D view: the alpha-mask atlas is full ({}) — {path} image {k} casts solid", MASK_LAYERS - CARD_MASKS); return None; }
                                    let l = mask_slots.len() as u32;
                                    let (w, h, px) = &cpu.images[k];
                                    gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &mask_tex, mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                                        &mask_alpha(*w, *h, px), wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(MASK_SIZE), rows_per_image: Some(MASK_SIZE) },
                                        wgpu::Extent3d { width: MASK_SIZE, height: MASK_SIZE, depth_or_array_layers: 1 });
                                    mask_slots.insert(key, l);
                                    l
                                }
                            };
                            Some((layer, (p.alpha.1 / p.color[3].max(1e-3)).clamp(0.0, 1.0)))
                        });
                        GpuPrim { vb: bufs.vb[i].clone(), ib: bufs.ib[i].clone(), n: p.idx.len() as u32, local: p.local, color: p.color, image: p.image, unlit: p.unlit, slot: p.slot, maps: p.maps, pbr: p.pbr, alpha: p.alpha, albedo, mask, xf: p.xf, nmao: p.nmao, tm: p.tm, tmaps: p.tmaps }
                    }).collect::<Vec<_>>();
                    eprintln!("artlux-engine: 3D view loaded {path} ({} meshes)", prims.iter().map(|p: &GpuPrim| p.slot + 1).max().unwrap_or(0));
                    // Placements of this file built before it loaded (none) or against an older load: rebuild.
                    if let Some(sc) = &scene { for m in &sc.models { if matches!(&m.kind, ModelKind::Glb(p) if *p == path) { insts.remove(&m.id); } } }
                    glbs.insert(path, Some(GpuGlb { prims, texs, _held: (bufs, held) }));
                    rtm_dirty = true;
                    depth_dirty = true;
                }
                Err(e) => eprintln!("artlux-engine: 3D view: {e}"),
            }
        }
        // P2: a venue file arrived — the ray hits' material table and texture slots again, every loaded file's in path order.
        if rtm_dirty && rtmat_layout.is_some() {
            rtm_dirty = false;
            rtm_base.clear();
            let mut views: Vec<&wgpu::TextureView> = vec![&white_view];
            let mut rows: Vec<u8> = Vec::new();
            let mut paths: Vec<&String> = glbs.iter().filter(|(_, g)| g.is_some()).map(|(p, _)| p).collect();
            paths.sort();
            for path in paths {
                let Some(g) = glbs[path].as_ref() else { continue };
                let t0 = views.len() as u32;
                if views.len() + g.texs.len() > crate::RT_TEX_SLOTS as usize {
                    eprintln!("artlux-engine: 3D view: {path} — its textures pass the ray hits' {} slots: reflections and the bounce see its average colours", crate::RT_TEX_SLOTS);
                    continue;
                }
                views.extend(g.texs.iter());
                rtm_base.insert(path.clone(), (rows.len() / RTM_BYTES) as u32);
                for p in &g.prims { rows.extend_from_slice(&rtm_row(p, t0)); }
            }
            if rows.len() as u64 > rtm_buf.size() { rtm_buf = mk_rtm_buf((rows.len() as u64).next_power_of_two()); }
            if !rows.is_empty() { gpu.queue.write_buffer(&rtm_buf, 0, &rows); }
            rtm_bind = mk_rtm_bind(&rtm_buf, &views);
        }
        // O2-5: everything a frame is drawn from. Unchanged (and the heartbeat not due — a window the compositor lost is
        // never left empty): nothing is drawn, nothing presented; the compositor keeps showing the last frame.
        // R2: kept in named PARTS — the key is their hash, and photo mode's log says which part moved when it ends.
        let key_parts: [u64; KEY_PARTS] = {
            use std::hash::{Hash, Hasher};
            fn hs<T: Hash>(t: T) -> u64 { let mut h = std::collections::hash_map::DefaultHasher::new(); t.hash(&mut h); h.finish() }
            // D5b: a spinning gobo (or prism) turns with time — every frame is a new picture while one does.
            let spin = beam_states.values().any(|b| b.gobo_spin.is_some_and(|s| s != 0.0) || b.prism_spin.is_some_and(|s| s != 0.0));
            let mut hc = std::collections::hash_map::DefaultHasher::new();
            [cam.target[0], cam.target[1], cam.target[2], cam.yaw, cam.pitch, cam.dist, cam.fov].map(f32::to_bits).hash(&mut hc);
            // VP3-4: a moving tracked camera redraws every tick, a still one never.
            if let Some((v, p, e)) = &tracked { v.map(f32::to_bits).hash(&mut hc); p.map(f32::to_bits).hash(&mut hc); e.map(f32::to_bits).hash(&mut hc); }
            for f in &flats { [f.target[0], f.target[1], f.target[2], f.zoom].map(f32::to_bits).hash(&mut hc); f.framed.hash(&mut hc); }
            active.hash(&mut hc);
            [hs((size.width, size.height)), hs((sc.as_ref().map(|s| s.0), follow_gen)), hs(colors.as_ref().map(|c| c.0)),
                hs((beams_gen, spin.then(|| started.elapsed().as_nanos()))), hc.finish(),
                // Pictures, order-free (a cloned map need not iterate in the same order).
                pics.iter().map(|(sid, (g, _))| hs((sid, g))).fold(0u64, |a, x| a ^ x),
                hs((hover_axis, loads, drag.as_ref().map(|dg| format!("{dg:?}"))))]
        };
        let key = { use std::hash::{Hash, Hasher}; let mut h = std::collections::hash_map::DefaultHasher::new(); key_parts.hash(&mut h); h.finish() };
        // R3-2: with DLSS, a still view keeps drawing a few dozen frames after a change — its jittered history converges.
        // (48: the beams' own accumulation (Q2b, ~20 frames) and then DLAA's.)
        if key != last_key { dlss_settle = 48; beam_still = 0; still_at = std::time::Instant::now(); } else { beam_still = beam_still.saturating_add(1); }
        // R2: photo mode — the view still for PHOTO_DELAY (nothing in the key moved), Rendered, one view: the paths refine
        // the picture, a sample a frame, drawn without pause up to PHOTO_SAMPLES; anything that moves ends it that instant.
        // The project's render settings (scene3D.render) for this frame.
        let rp = scene.as_ref().map_or(Render::default(), |s| s.look.render);
        photo = rt_on && key == last_key && still_at.elapsed().as_secs_f32() >= rp.photo_delay && deferred_on()
            && scene.as_ref().is_some_and(|s| s.look.rendered && !s.quad && (s.look.refine_still || photo_env()));
        // VP3-4: never offscreen (a previs still is not a camera's live picture — §6.6).
        if off.is_some() { photo = false; }
        if photo && !photo_was { photo_at = std::time::Instant::now(); tell_host(photo_msg("refining", 0, rp.photo_samples)); eprintln!("artlux-engine: 3D view photo: refining (paths of {} bounces, up to {} samples)", rp.photo_bounces, rp.photo_samples); }
        if !photo && photo_was {
            let moved: Vec<&str> = KEY_PART_NAMES.iter().zip(key_parts.iter().zip(last_parts.iter())).filter(|(_, (a, b))| a != b).map(|(n, _)| *n).collect();
            eprintln!("artlux-engine: 3D view photo: ended after {pt_n} samples ({} changed)", if moved.is_empty() { "the look".to_string() } else { moved.join(", ") });
            tell_host(photo_msg("idle", 0, rp.photo_samples));
        }
        if !photo { pt_n = 0; pt_k = 1; }
        pt_k_drawn = pt_k;
        // R2-2: a save asked for draws a frame (the window's picture as it stands, the refined one in photo mode).
        let save_now = shared.lock().unwrap().save.take();
        // VP3-4: offscreen, no heartbeat (no compositor can lose a texture) and no sleep (the tick paces it, above).
        if off.is_some() && key == last_key && dlss_settle == 0 { continue; }
        if key == last_key && dlss_settle == 0 && !(photo && pt_n < rp.photo_samples) && save_now.is_none() && last_present.elapsed() < Duration::from_millis(250) { std::thread::sleep(Duration::from_millis(4)); continue; }
        if dlss_settle > 0 { dlss_settle -= 1; }
        if dlss.is_none() && dlss_settle > 0 && !(dlss_mode.is_some() && !dlss_failed) { dlss_settle = 0; }
        // LED colours: the composed buffer, fixture by fixture at the packer's offsets.
        if let (Some((g, raw, bases)), Some((_, cb, n)), Some(sc)) = (&colors, &led_bufs, &scene) {
            if *g != colors_gen {
                colors_gen = *g;
                let mut out = Vec::with_capacity(*n as usize * 4);
                for f in &sc.leds {
                    let count = f.pos.len() / 3;
                    let base = bases.get(&f.id).copied();
                    for i in 0..count {
                        let px = base.map(|b| (b + i) * 4).filter(|&k| k + 3 < raw.len()).map(|k| [raw[k], raw[k + 1], raw[k + 2], 255]).unwrap_or([0, 0, 0, 255]);
                        out.extend_from_slice(&px);
                    }
                }
                out.resize(*n as usize * 4, 0);
                gpu.queue.write_buffer(cb, 0, &out);
            }
        }

        // The camera.
        let aspect = size.width as f32 / size.height as f32;
        // D4d: the editor's layout. Four views are Shaded (owner 2026-11-29, the editor's rule — its Rendered is one view).
        let four = scene.as_ref().is_some_and(|s| s.quad);
        // The size the frame is SHOWN at (the window's, × ARTLUX_VIEW3D_RENDER_SCALE when measuring) — and (R3-3) the size
        // the scene is DRAWN at: the same, or with DLSS Super Resolution (ARTLUX_VIEW3D_DLSS=quality | balanced |
        // performance | ultra) the smaller one NGX picks for the mode, upscaled to the output after the AO.
        let osize = (size.width * render_scale(), size.height * render_scale());
        let rendered_pre = scene.as_ref().is_some_and(|s| s.look.rendered) && !four;
        // R4-5: 'auto' (the default) picks by the output's size — DLAA up to 1440p, Quality above.
        dlss_mode = crate::dlss::Mode::choose(scene.as_ref().map_or("auto", |s| s.look.upscaling.as_str()), osize);
        // VP3-4: never offscreen — stable has no DLSS, and the VP budget (§6.6) assumes none.
        if off.is_some() { dlss_mode = None; }
        if rendered_pre && deferred_on() && dlss_mode.is_some() && !dlss_failed && dlss.is_none() {
            match crate::dlss::Dlss::new(&gpu) {
                Ok(x) => { eprintln!("artlux-engine: DLSS ready (NGX) — {}", dlss_mode.map_or("", |m| m.name())); dlss = Some(x); }
                Err(e) => { eprintln!("artlux-engine: DLSS unavailable — {e}; the 3D view keeps SMAA"); dlss_failed = true; }
            }
        }
        // R4-1: on a ray-tracing GPU DLSS is Ray Reconstruction (it denoises as well) where NGX offers it.
        let rr_pre = rt_on && rr_on() && dlss.as_ref().is_some_and(|dl| dl.rr_available());
        // R2: a photo frame is drawn at the window's full size (the accumulation is the antialiasing and the denoiser).
        let sr_mode = dlss_mode.filter(|m| *m != crate::dlss::Mode::Dlaa && rendered_pre && deferred_on() && !dlss_failed && dlss.is_some() && !photo);
        let rsize = match (sr_mode, dlss.as_mut()) {
            (Some(m), Some(dl)) => {
                if sr_size.is_none_or(|s| s.0 != osize || s.1 != m || s.3 != rr_pre) {
                    let r = dl.render_size(m, osize, rr_pre);
                    eprintln!("artlux-engine: DLSS {} draws the scene at {}×{} for {}×{}", m.name(), r.0, r.1, osize.0, osize.1);
                    sr_size = Some((osize, m, r, rr_pre));
                }
                sr_size.expect("set above").2
            }
            _ => osize,
        };
        // The scene's targets at the render size, the upscaled frame's at the output size (both no-ops once sized).
        post.ensure(d, rsize.0, rsize.1);
        if rsize != osize { post_out.ensure(d, osize.0, osize.1); }
        // The scene's targets follow the render size (a resize, or DLSS picking its size after the first frames).
        if scene_size != rsize { targets = None; defer = None; depth_gen += 1; scene_size = rsize; }
        let sf = window.as_ref().map_or(1.0, |w| w.scale_factor().max(0.1) as f32) * rsize.0 as f32 / size.width.max(1) as f32;   // render px per css px
        // The flat panes, framed on the venue when the four views open — MultiView: the models' bounding sphere, once
        // their bounds have held still (files load late) for half a second.
        if four && !was_quad { flats.iter_mut().for_each(|f| f.framed = false); shared.lock().unwrap().flats.iter_mut().for_each(|f| f.framed = false); }
        if !four && was_quad { shared.lock().unwrap().active = PaneView::Persp; }   // MultiView: back to one view, Perspective active
        was_quad = four;
        if four && flats.iter().any(|f| !f.framed) {
            if let Some(sc) = &scene {
                let meshes = shared.lock().unwrap().meshes.clone();
                let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
                for m in &sc.models { if let Some((a, b)) = model_bounds(m, &meshes, cam.eye()) { for i in 0..3 { lo[i] = lo[i].min(a[i]); hi[i] = hi[i].max(b[i]); } } }
                if lo[0] <= hi[0] {
                    let key = format!("{lo:?}{hi:?}");
                    if key != frame_settle.0 { frame_settle = (key, std::time::Instant::now()); }
                    else if frame_settle.1.elapsed() >= Duration::from_millis(500) {
                        let (c, r) = (scale(add(lo, hi), 0.5), len(sub(hi, lo)) / 2.0);
                        let mut s = shared.lock().unwrap();
                        for &(view, col, row) in &QUAD_PANES {
                            let Some(i) = view.flat() else { continue };
                            let (_, _, pw, ph) = pane_rect(col, row, rsize.0, rsize.1);
                            flats[i] = Flat { target: c, zoom: ortho_fit_zoom(r, pw as f32 / sf, ph as f32 / sf), framed: true };
                            s.flats[i] = flats[i];
                        }
                        eprintln!("artlux-engine: 3D view four views: the flat panes framed on the venue (centre [{:.2}, {:.2}, {:.2}], radius {:.2} m, zoom {:.2} px/m)", c[0], c[1], c[2], r, flats[0].zoom);
                    }
                }
            }
        }
        // VP3-4: offscreen, the one pane is the tracked camera's (the scene is never four views there — Scene::for_camera).
        let panes = match &tracked { Some((v, p, e)) => vec![tracked_pane(v, p, *e, rsize.0, rsize.1)], None => pane_cams(&cam, &flats, four, rsize.0, rsize.1, sf) };
        // The MAIN pane — the whole view, or Perspective of the four: what the deferred frame, its clusters and AO use.
        let main_k = panes.iter().position(|p| p.view == PaneView::Persp).expect("a perspective pane");
        let main = &panes[main_k];
        let (eye, proj_m, view_m, vp) = (main.eye, main.proj_m, main.view_m, main.vp);
        let mut look = scene.as_ref().map(|s| s.look.clone()).unwrap_or_default();
        // G1-3c: a splat scan (a project model) is in the scene — Rendered's stage floor is left out (the scan's own ground).
        let has_scan = scene.as_ref().is_some_and(|s| !s.splats.is_empty());
        if four { look.rendered = false; }
        // A pane's camera uniform: its view-projection, its eye and width, its px term, the look, its height.
        let cam_u = |p: &PaneCam| -> Vec<f32> {
            let mut cu = Vec::with_capacity(24);
            cu.extend_from_slice(&p.vp); cu.extend_from_slice(&[p.eye[0], p.eye[1], p.eye[2], p.rect.2 as f32]); cu.extend_from_slice(&[p.px, look.haze, look.rendered as u32 as f32, p.rect.3 as f32]);
            cu
        };
        let mut cu = cam_u(main);
        // R3-1: the Rendered frame's JITTER (motion.rs) — the camera it is drawn with offset by a sub-pixel amount; the
        // unjittered `vp` stays the reference (motion vectors, clusters, AO). Deferred Rendered, one view only.
        let dlss_want = look.rendered && !four && deferred_on() && dlss_mode.is_some() && !dlss_failed && !photo;
        // R4-1: this frame's DLSS is Ray Reconstruction (the guides, the haze as its layer, one ray a pixel).
        let rr_frame = dlss_want && rr_pre;
        // R4-1: the haze went into RR's transparency layer this frame (set where it is drawn).
        let mut haze_in_layer = false;
        // R4-4: the glossy reflections are traced this frame (set with the lights block).
        let refl_frame: bool;
        let jitter_px = (look.rendered && !four && deferred_on() && (crate::motion::jitter_env() || dlss_want || photo))
            .then(|| crate::motion::jitter(motion.as_ref().map_or(0, |m| m.frame)));
        let vp_j = jitter_px.map_or(vp, |j| crate::motion::jittered(&vp, j, rsize.0, rsize.1));
        cu[..16].copy_from_slice(&vp_j);

        // The beams, from this tick's resolved states.
        // The selected model's outline: the twelve edges of its world bounds, in the accent.
        let want_key = scene.as_ref().and_then(|s| s.selected_model.clone().map(|m| format!("{m}@{scene_ver}@{:?}", drag.as_ref().map(|d| d.g)))).unwrap_or_default();
        if want_key != model_outline_key {
            model_outline_key = want_key;
            model_outline = scene.as_ref().and_then(|s| {
                let id = s.selected_model.as_ref()?;
                let m0 = s.models.iter().find(|m| &m.id == id)?;
                let meshes = shared.lock().unwrap().meshes.clone();
                let moved = drag.as_ref().filter(|d| d.ids.contains(id)).map(|d| Model { id: m0.id.clone(), kind: match &m0.kind { ModelKind::Glb(p) => ModelKind::Glb(p.clone()), ModelKind::Plane { surface, w, h, cutout, card } => ModelKind::Plane { surface: surface.clone(), w: *w, h: *h, cutout: *cutout, card: *card } }, matrix: mul(&d.matrix(), &m0.matrix), content: None });
                let (lo, hi) = model_bounds(moved.as_ref().unwrap_or(m0), &meshes, eye)?;
                let c = |i: u32| [if i & 1 == 0 { lo[0] } else { hi[0] }, if i & 2 == 0 { lo[1] } else { hi[1] }, if i & 4 == 0 { lo[2] } else { hi[2] }];
                let mut v: Vec<f32> = Vec::new();
                for (a, b) in [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)] {
                    for p in [c(a), c(b)] { v.extend_from_slice(&[p[0], p[1], p[2], ACCENT[0], ACCENT[1], ACCENT[2], 1.0]); }
                }
                Some((buf_init(&gpu, "model outline", &bytes(&v), wgpu::BufferUsages::VERTEX), (v.len() / 7) as u32))
            });
        }

        // A drag in progress transforms the selection's drawing (gizmo.rs Drag::apply): the beams leave from the
        // moved lenses, turned with their heads.
        let moved_lights: Option<Vec<LightFix>> = match (&drag, &scene) {
            (Some(dg), Some(s)) => Some(s.lights.iter().map(|l| {
                let mine = dg.ids.contains(&l.id);
                LightFix {
                    id: l.id.clone(),
                    pos: if mine { dg.apply(l.pos) } else { l.pos },
                    beam: l.beam.as_ref().map(|b| if mine { BeamFix { apex: dg.apply(b.apex), q: dg.turn(b.q), ..*b } } else { *b }),
                    body: l.body.map(|b| if mine { BodyFix { root: dg.apply(b.root), ..b } } else { b }),
                }
            }).collect()),
            _ => None,
        };
        // D4d: each pane spends the beams' budget on what IT sees (in its own screens); one buffer, a range per pane.
        let mut bf = crate::beams::Frame { cones: Vec::new(), lines: Vec::new(), capped: 0, screens: 0.0 };
        let mut pane_beams: Vec<((u32, u32), (u32, u32))> = Vec::with_capacity(panes.len());
        for p in &panes {
            let (c0, l0) = ((bf.cones.len() / crate::beams::CONE_FLOATS) as u32, (bf.lines.len() / crate::beams::LINE_FLOATS) as u32);
            if let Some(s) = &scene {
                let f = crate::beams::build(moved_lights.as_deref().unwrap_or(&s.lights), &beam_states, &s.look, Some(&p.vp));
                bf.cones.extend_from_slice(&f.cones); bf.lines.extend_from_slice(&f.lines); bf.capped += f.capped; bf.screens += f.screens;
            }
            pane_beams.push(((c0, (bf.cones.len() / crate::beams::CONE_FLOATS) as u32), (l0, (bf.lines.len() / crate::beams::LINE_FLOATS) as u32)));
        }
        // The gizmo, at the anchor (moved with the drag), its held / hovered handle hot.
        // D4d: sized and oriented for each pane's camera (the editor hands each pane's pass the gizmo its own camera).
        let mut handle_verts = Vec::new();
        let mut pane_handles: Vec<(u32, u32)> = Vec::with_capacity(panes.len());
        for p in &panes {
            let h0 = (handle_verts.len() / 7) as u32;
            if let Some(mut g) = scene.as_ref().and_then(|s| s.gizmo) {
                if let Some(dg) = &drag { g.at = add(g.at, dg.g.delta); }
                handle_verts.extend(crate::gizmo::geometry(&g, p.eye, p.px, drag.as_ref().map(|d| d.axis).or(hover_axis)));
            }
            pane_handles.push((h0, (handle_verts.len() / 7) as u32));
        }
        let n_handle_verts = (handle_verts.len() / 7) as u32;
        grow(&mut handle_buf, &handle_verts, "gizmo");
        // The housings, every frame: MoverBodies' bodies turn with the live pan / tilt and follow a drag (the moved
        // lights carry the moved roots and turned rotations). Their content keys the shadow maps' casters below.
        let (house_v, n_house_box, n_house_head) = scene.as_ref()
            .map(|s| house_insts(moved_lights.as_deref().unwrap_or(&s.lights), &beam_states, &s.look.selected)).unwrap_or((Vec::new(), 0, 0));
        grow(&mut house_buf, &house_v, "housings");
        // R1-2 / R1-3: this frame's scene for rays begins here — the housings (base and yoke boxes, the head's barrel: casters,
        // as in the shadow atlas), then the floor, the venue and the screens (the placements, below).
        if let Some(r) = rtsc.as_mut() {
            r.begin();
            for (i, part) in house_v.chunks_exact(HOUSE_FLOATS).enumerate() {
                let m: [f32; 16] = part[..16].try_into().expect("16 floats");
                // R4-3: the housings' colours as the bounce sees them (MoverBodies' greys — near black).
                if (i as u32) < n_house_box { r.geom(d, "@cube", 0, &cube.0, &cube.1, cube.2, &m, crate::rt::CASTS | crate::rt::SEEN, crate::rt::LIT, YOKE_COL, 0, 0.0, false, 0); }
                else { r.geom(d, "@barrel", 0, &barrel.0, &barrel.1, barrel.2, &m, crate::rt::CASTS | crate::rt::SEEN, crate::rt::LIT, HEAD_COL, 0, 0.0, false, 0); }
            }
        }
        let houses = house_buf.as_ref().filter(|_| !house_v.is_empty()).map(|b| (b, n_house_box, n_house_head));
        let house_key = { use std::hash::{Hash, Hasher}; let mut h = std::collections::hash_map::DefaultHasher::new(); house_v.iter().for_each(|x| x.to_bits().hash(&mut h)); h.finish() };
        // LED positions follow the drag (rewritten only while the offset changes).
        let want_drawn = drag.as_ref().map(|d| d.g);
        if want_drawn != drag_drawn {
            if let Some(s) = &scene {
                let mv = |id: &str, p: [f32; 3]| -> [f32; 3] { match drag.as_ref().filter(|d| d.ids.contains(id)) { Some(d) => d.apply(p), None => p } };
                if let Some((pb, _, _)) = &led_bufs {
                    let pos: Vec<f32> = s.leds.iter().flat_map(|f| f.pos.chunks_exact(3).flat_map(|p| mv(&f.id, [p[0], p[1], p[2]])).collect::<Vec<_>>()).collect();
                    gpu.queue.write_buffer(pb, 0, &bytes(&pos));
                }
            }
            drag_drawn = want_drawn;
        }
        // The heads as lights, this frame (moved with a drag, as the beams are) — and how many (D2a-2: the clusters test each).
        // R1-3: shadows by RAY wherever the device traces. R1-3b: an alpha-MASKED caster (a cut-out leaf, a lattice) no
        // longer sends the scene back to the atlas — every ray query cuts its holes (rt_alpha_ok, the mask atlas).
        let rays_shadow = rt_on;
        if rt_on && !mask_logged { mask_logged = true; eprintln!("artlux-engine: 3D view shadows: traced (every lit head; alpha-masked materials cut by their textures)"); }
        let n_lights = {
            let (mut v, n, idx) = scene.as_ref().map(|s| crate::beams::spots(moved_lights.as_deref().unwrap_or(&s.lights), &beam_states, s.look.light_gain, &|id| gobo_layers.get(&id).copied(), started.elapsed().as_secs_f64())).unwrap_or((vec![0.0; crate::beams::MAX_LIGHTS * crate::beams::SPOT_FLOATS], 0, Vec::new()));
            // ARTLUX_VIEW3D_SHADOWS=0: the spots light the room WITHOUT shadow maps — a diagnostic, to measure what the
            // shadows cost while heads move (2026-11-28 chase bench); the look is wrong with it (light through trusses).
            static SHADOWS: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
            let shadows_on = *SHADOWS.get_or_init(|| std::env::var("ARTLUX_VIEW3D_SHADOWS").map_or(true, |v| v != "0")) && rp.shadows;
            shadow_dirty = Vec::new();
            let mut shadowed = 0usize;
            // R1-3: with rays the shadows are traced — the atlas's maps are not drawn (rt_on: no tiles assigned, none redrawn).
            if let (true, true, true, false, Some(sc)) = (look.rendered, shadows_on, n > 0, rays_shadow, scene.as_ref()) {
                use std::hash::{Hash, Hasher};
                const SF: usize = crate::beams::SPOT_FLOATS;
                let lights_src = moved_lights.as_deref().unwrap_or(&sc.lights);
                let id_of = |k: usize| { let mut h = std::collections::hash_map::DefaultHasher::new(); lights_src[idx[k]].id.hash(&mut h); h.finish() };
                // Spot k's shadow camera: three's SpotLightShadow — fov twice the cone, square, near 0.5, far its range.
                let cam_of = |k: usize| -> ([f32; 16], [f32; 3]) {
                    let o = k * SF;
                    let (p, dir) = ([v[o], v[o + 1], v[o + 2]], [v[o + 4], v[o + 5], v[o + 6]]);
                    let angle = v[o + 12].clamp(-1.0, 1.0).acos();
                    (mul(&perspective((2.0 * angle).to_degrees().clamp(1.0, 179.0), 1.0, 0.5, v[o + 3].max(1.0)), &look_at(p, add(p, dir))), p)
                };
                // D3a-3 — IMPORTANCE: the light it puts out (colour × intensity), if any of its cone can be seen.
                // D4d: seen in ANY pane of the four views.
                let planes: Vec<[[f32; 4]; 4]> = panes.iter().map(|p| frustum_sides(&p.vp)).collect();
                let mut ranked: Vec<(f32, usize)> = (0..n).filter_map(|k| {
                    let o = k * SF;
                    planes.iter().any(|pl| cone_in_view(pl, [v[o], v[o + 1], v[o + 2]], [v[o + 4], v[o + 5], v[o + 6]], v[o + 12], v[o + 3].max(1.0)))
                        .then_some((v[o + 8] + v[o + 9] + v[o + 10], k))
                }).collect();
                ranked.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
                atlas.assign(&ranked.iter().map(|&(_, k)| id_of(k)).collect::<Vec<u64>>());
                let k_of: HashMap<u64, usize> = (0..n).map(|k| (id_of(k), k)).collect();
                // O2-5 / D3a-2: a tile's key — the casters (the scene, the files loaded, a drag) × its tile × its head's
                // shadow camera by CONTENT; a tile is drawn again only when its key moves.
                let casters = {
                    let mut h = std::collections::hash_map::DefaultHasher::new();
                    (scene_ver, loads, house_key, proxies).hash(&mut h);   // the housings turn with pan / tilt: a moved body moves its shadow
                    if let Some(dg) = &drag { format!("{dg:?}").hash(&mut h); }
                    h.finish()
                };
                let mut keys = [None; SHADOW_SLOTS];
                let mut cams = vec![([0f32; 16], [0f32; 3]); SHADOW_SLOTS];
                for sl in 0..SHADOW_SLOTS {
                    let Some(&k) = atlas.owner(sl).and_then(|o| k_of.get(&o)) else { continue };
                    let (m, p) = cam_of(k);
                    let mut h = std::collections::hash_map::DefaultHasher::new();
                    (casters, tile_of(sl)).hash(&mut h);
                    for x in &m { x.to_bits().hash(&mut h); }
                    keys[sl] = Some(h.finish());
                    cams[sl] = (m, p);
                }
                // D3a-3 — the tiles drawn this frame: every changed top-class tile, and the round-robin's share of the rest.
                shadow_dirty = atlas.plan(&keys);
                for &sl in &shadow_dirty {
                    let (m, p) = cams[sl];
                    slot_mats[sl] = m;
                    let mut cv = m.to_vec();
                    cv.extend_from_slice(&[p[0], p[1], p[2], 1.0, 0.0, 0.0, 0.0, 0.0]);
                    gpu.queue.write_buffer(&shadow_cams[sl].0, 0, &bytes(&cv));
                }
                // The round-robin's backlog, one `v.shadow.wait` a waiting tile (its count per report is the backlog).
                for _ in 0..atlas.backlog().0 { crate::prof::add("v.shadow.wait", std::time::Duration::ZERO); }
                // A head uses its tile only once the tile holds ITS map (cone.z = slot + 1); otherwise it is unshadowed
                // for the frame or two until its turn — never another head's map.
                for sl in 0..SHADOW_SLOTS {
                    if !atlas.ready(sl) { continue; }
                    if let Some(&k) = atlas.owner(sl).and_then(|o| k_of.get(&o)) { v[k * SF + 14] = (sl + 1) as f32; shadowed += 1; }
                }
            }
            // Every slot: the camera its map was drawn with, and its tile in atlas uv.
            let mut slots = vec![0f32; SHADOW_SLOTS * SHADOW_FLOATS];
            let a = ATLAS as f32;
            for sl in 0..SHADOW_SLOTS {
                let (tx, ty, ts) = tile_of(sl);
                slots[sl * SHADOW_FLOATS..sl * SHADOW_FLOATS + 16].copy_from_slice(&slot_mats[sl]);
                slots[sl * SHADOW_FLOATS + 16..(sl + 1) * SHADOW_FLOATS].copy_from_slice(&[tx as f32 / a, ty as f32 / a, ts as f32 / a, 1.0 / a]);
            }
            // m.x: the cluster lists are built this frame (deferred Rendered) — the glass reads them.
            let clusters = look.rendered && deferred_on();
            // m.y / m.z: Shaded's ambient and hemisphere intensities (Lighting.tsx: Environment on 0.8 / 0.7, off 0.35 / 0.3).
            let (amb, hemi) = if look.env { (0.8f32, 0.7f32) } else { (0.35, 0.3) };
            // D6a — THE LED FIXTURES AS LIGHTS (Rendered): their segments after the heads (whose places and shadow slots
            // they never take), in the same clusters, lighting the same surfaces and haze.
            let mut n = n;
            if look.rendered && led_lights_on() {
                if let (Some(sc), Some((_, raw, bases))) = (scene.as_ref(), colors.as_ref()) {
                    let color = |f: usize, i: usize| -> [u8; 3] {
                        sc.leds.get(f).and_then(|fx| bases.get(&fx.id)).map(|b| (b + i) * 4).filter(|&k| k + 2 < raw.len()).map_or([0, 0, 0], |k| [raw[k], raw[k + 1], raw[k + 2]])
                    };
                    let leds = crate::beams::led_lights(&sc.leds, &color, look.led_lights, crate::beams::MAX_LIGHTS - n);
                    for (j, l) in leds.iter().enumerate() {
                        let o = (n + j) * crate::beams::SPOT_FLOATS;
                        v[o..o + crate::beams::SPOT_FLOATS].copy_from_slice(l);
                    }
                    if leds.len() != led_logged && last_led_log.elapsed() > Duration::from_secs(1) {
                        eprintln!("artlux-engine: 3D view LED lights: {} segment light(s) from {} LED fixture(s)", leds.len(), sc.leds.len());
                        led_logged = leds.len();
                        last_led_log = std::time::Instant::now();
                    }
                    n += leds.len();
                }
            }
            // R4-4: the glossy reflections are traced this frame (lights.r.y; and their hit distance goes to RR).
            refl_frame = rt_on && look.rendered && deferred_on() && rp.reflections && match reflect_mode() { 0 => false, 2 => true, _ => rr_frame };
            // R1-3: with rays every spot is shadowed (n.z), traced (m.w) — Rendered, shadows not switched off.
            let rt_shadows = rays_shadow && look.rendered && shadows_on && n > 0;
            // Q4: the deferred Rendered frame's AO is traced wherever the scene is (an alpha-masked caster: the screen-space one).
            rt_ao_frame = rays_shadow && look.rendered && deferred_on() && rt_ao_on() && rp.traced_ao;
            // Q3: the frame (the soft shadows' noise turns), rays a spot (DLAA accumulates one; alone four), soft on.
            gpu.queue.write_buffer(&light_buf, 0, &bytes(&[n as f32, look.rendered as u32 as f32, (shadowed > 0 || rt_shadows) as u32 as f32, shadowed as f32, clusters as u32 as f32, amb, hemi, rt_shadows as u32 as f32,
                // R4-1: Ray Reconstruction is the denoiser — one ray a pixel is its input (the guide: raw, independent samples).
                (light_frame % 4096) as f32, if rr_frame { 1.0 } else if dlss_want { 2.0 } else { 4.0 }, (soft_shadows_on() && rp.soft_shadows) as u32 as f32,
                if rt_ao_frame { 1.0 + crate::ao::ao_only() as u32 as f32 } else { 0.0 },
                // R4-2: the deferred pass's shadows by ReSTIR — q.y picks over the cluster, not q.y rays a light.
                // R4-3: one bounce, where Ray Reconstruction denoises it (ARTLUX_VIEW3D_BOUNCE=all: under any DLSS too).
                // R4-3b: not tied to the spots' traced shadows — a screen lights the room with no head on, and an alpha-masked
                // caster (which keeps the shadows on the atlas) does not switch the bounce off.
                // R4-4: the glossy reflections, under the same rule (ARTLUX_VIEW3D_REFLECT: 0 off, 'all' under any DLSS).
                (rt_shadows && ris_on()) as u32 as f32, refl_frame as u32 as f32,
                (rt_on && look.rendered && deferred_on() && rp.bounce && match bounce_mode() { 0 => false, 2 => true, _ => rr_frame }) as u32 as f32, 0.0]));
            // The project's render settings the shaders read (lights.env, lights.fl).
            // P3: an HDRI's own intensity in the room fill's place; its turn and (P4) backdrop in lights.ev, Grounded's
            // projection height and dome radius in lights.bd. The backdrop is Rendered's (the stage floor is).
            let em = scene.as_ref().and_then(|s| s.look.env_map.clone());
            let backdrop = if look.rendered { em.as_ref().map_or(0, |e| e.backdrop) } else { 0 };
            gpu.queue.write_buffer(&light_buf, 112, &bytes(&[em.as_ref().map_or(1.0, |e| e.rotation.cos()), em.as_ref().map_or(0.0, |e| e.rotation.sin()),
                backdrop as f32, em.as_ref().map_or(0.0, |e| e.blur),
                em.as_ref().map_or(1.7, |e| e.ground_height), em.as_ref().map_or(100.0, |e| e.ground_size), em.as_ref().map_or(0.0, |e| e.ground_x), em.as_ref().map_or(0.0, |e| e.ground_z),
                em.as_ref().map_or(0.5, |e| e.light_dist), if suns_live { em.as_ref().map_or(0, |e| e.suns.len()) as f32 } else { 0.0 }, 0.0, 0.0]));
            // P5: the HDRI's lights (lights.sun) — direction + cone, then irradiance; read only up to bd2.y.
            let mut sv = [0f32; 32];
            if let Some(e) = em.as_ref() {
                for (i, (dir, cos, irr)) in e.suns.iter().take(SUNS_MAX).enumerate() {
                    sv[i * 8..i * 8 + 8].copy_from_slice(&[dir[0], dir[1], dir[2], *cos, irr[0], irr[1], irr[2], 0.0]);
                }
            }
            gpu.queue.write_buffer(&light_buf, 160, &bytes(&sv));
            gpu.queue.write_buffer(&light_buf, 80, &bytes(&[em.as_ref().map_or(rp.env_intensity, |e| e.intensity), rp.ao_radius, rp.reflect_cutoff, rp.reflect_cutoff * REFL_FULL_RATIO,
                rp.screen_light as u32 as f32,
                // Beams in reflections: the haze along a reflected ray (off with the haze, or ARTLUX_VIEW3D_REFLECT_HAZE=0).
                if volume_on() && beams_on() && look.haze > 0.0 && reflect_haze_on() && rp.reflect_haze { rp.haze_scatter * look.haze } else { 0.0 },
                if volume_on() && beams_on() && look.haze > 0.0 && reflect_haze_on() && rp.reflect_haze { rp.haze_absorb * look.haze } else { 0.0 }, rp.haze_range]));
            // R2: the sample this photo frame adds (1 starts the sums again) and the bounces a path takes.
            gpu.queue.write_buffer(&light_buf, 64, &bytes(&[if photo { pt_n as f32 + 1.0 } else { 0.0 }, rp.photo_bounces as f32, pt_k as f32, 0.0]));
            light_frame = light_frame.wrapping_add(1);
            gpu.queue.write_buffer(&shadow_buf, 0, &bytes(&slots));
            gpu.queue.write_buffer(&spot_buf, 0, &bytes(&v[..n.max(1) * crate::beams::SPOT_FLOATS]));
            n
        };
        let n_cones = (bf.cones.len() / crate::beams::CONE_FLOATS) as u32;
        let n_beam_verts = (bf.lines.len() / crate::beams::LINE_FLOATS) as u32;
        // The floor numbers, laid out against this frame's camera, in css pixels.
        let grid_look = scene.as_ref().map(|s| s.grid).unwrap_or_default();
        // The floor grid and the gnomon, against the same reference the numbers use.
        let css_h0 = size.height as f32 / window.as_ref().map_or(1.0, |w| w.scale_factor().max(0.1) as f32);
        let mut n_gnomon = 0u32;
        // D4d: per pane, the grid's lines and the gnomon (ranges into one buffer each).
        let mut pane_grid: Vec<((u32, u32), (u32, u32))> = Vec::with_capacity(panes.len());
        if four {
            // The four views: every pane's grid against its own camera, each frame — a flat pane's across its view
            // (gridSpace.setGridPlane), its density the pane's zoom, centred on its target.
            grid_key = (i64::MIN, i64::MIN, i64::MIN);   // back to one view, its grid is built afresh
            const VF: usize = crate::grid::VERT_FLOATS;
            let (mut gl, mut gn) = (Vec::new(), Vec::new());
            for p in &panes {
                let (g0, n0) = ((gl.len() / VF) as u32, (gn.len() / VF) as u32);
                if grid_look.visible {
                    let refp = match p.zoom {
                        None => crate::labels::reference(&p.vp, p.eye, p.fwd, p.up, p.rect.3 as f32 / sf),
                        Some(z) => { let b = grid_basis(p.view); Some(([dot(p.target, b[0]), 0.0, dot(p.target, b[2])], z)) }
                    };
                    if let Some((at, ppm)) = refp {
                        let mut lv = crate::grid::lines(at, ppm);
                        if p.zoom.is_some() {
                            let b = grid_basis(p.view);
                            for q in lv.chunks_exact_mut(VF) { let l = [q[0], q[1], q[2]]; for i in 0..3 { q[i] = b[0][i] * l[0] + b[1][i] * l[1] + b[2][i] * l[2]; } }
                        }
                        gl.extend_from_slice(&lv);
                        gn.extend_from_slice(&crate::grid::gnomon(ppm, p.eye));
                    }
                }
                pane_grid.push(((g0, (gl.len() / VF) as u32), (n0, (gn.len() / VF) as u32)));
            }
            grow(&mut quad_grid_buf, &gl, "four views grid");
            n_gnomon = (gn.len() / VF) as u32;
            grow(&mut gnomon_buf, &gn, "gnomon");
        }
        let reference = if four { None } else { let (vpm, fwd, up) = camera_frame(&cam, aspect); crate::labels::reference(&vpm, eye, fwd, up, css_h0) };
        if let (Some((at, ppm)), true) = (reference, grid_look.visible) {
            let fine = crate::grid::families(ppm).first().map_or(1.0, |f| f.0);
            let key = (((ppm.max(1e-6)).log2() * 32.0).round() as i64, (at[0] / fine * 4.0).round() as i64, (at[2] / fine * 4.0).round() as i64);
            if key != grid_key {
                grid_key = key;
                let v = crate::grid::lines(at, ppm);
                grid_lines = (!v.is_empty()).then(|| (buf_init(&gpu, "floor grid", &bytes(&v), wgpu::BufferUsages::VERTEX), (v.len() / crate::grid::VERT_FLOATS) as u32));
            }
            let g = crate::grid::gnomon(ppm, eye);
            n_gnomon = (g.len() / crate::grid::VERT_FLOATS) as u32;
            grow(&mut gnomon_buf, &g, "gnomon");
        }
        if !four { pane_grid.push(((0, grid_lines.as_ref().map_or(0, |g| g.1)), (0, n_gnomon))); }
        // The floor numbers: the one view's, or Perspective's of the four (the editor keeps them there).
        let label_verts = if grid_look.visible && grid_look.labels && label_bind.is_some() {
            let (vpm, fwd, up, css_h) = if four { (main.vp, main.fwd, main.up, main.rect.3 as f32 / sf) } else {
                let (vpm, fwd, up) = camera_frame(&cam, aspect);
                (vpm, fwd, up, size.height as f32 / window.as_ref().map_or(1.0, |w| w.scale_factor().max(0.1) as f32))
            };
            crate::labels::build(&mut label_state, &vpm, eye, fwd, up, css_h, cell_aspect)
        } else { Vec::new() };
        // D4d: the titles and rules over the four views.
        let quad_ui = if four && label_bind.is_some() { quad_overlay(rsize.0, rsize.1, sf, active, cell_aspect) } else { Vec::new() };
        let n_quad_ui = (quad_ui.len() / OVERLAY_FLOATS) as u32;
        grow(&mut quad_ui_buf, &quad_ui, "four views overlay");
        // What each pane draws of the shared buffers.
        let pane_draws: Vec<PaneDraw> = (0..panes.len()).map(|k| PaneDraw {
            cones: pane_beams[k].0, blines: pane_beams[k].1, grid: pane_grid[k].0, gnomon: pane_grid[k].1, handles: pane_handles[k], labels: k == main_k,
        }).collect();
        let n_label_verts = (label_verts.len() / crate::labels::VERT_FLOATS) as u32;
        grow(&mut label_buf, &label_verts, "floor numbers");
        if !labels_logged && n_label_verts > 0 { labels_logged = true; eprintln!("artlux-engine: 3D view floor numbers: {} glyph(s)", n_label_verts / 6); }
        grow(&mut cone_inst, &bf.cones, "beam instances");
        grow(&mut beam_lines, &bf.lines, "beam lines");
        // Logged on the first beams and again whenever the look or the count changes (a test reads it) — at most once a
        // second: since D4b the count follows the CAMERA (a cone off screen is not drawn), so an orbit changes it every
        // frame. The budget biting is said, never silent: "N cut by the fill budget".
        let beams_key = (n_cones, n_beam_verts, look.rendered, bf.capped);
        if beams_key != beams_logged && (n_cones > 0 || n_beam_verts > 0) && beams_logged_at.elapsed().as_secs_f32() >= 1.0 {
            beams_logged = beams_key;
            beams_logged_at = std::time::Instant::now();
            let cut = if bf.capped > 0 { format!(", {} cut by the fill budget ({} screens)", bf.capped, crate::beams::beam_screens()) } else { String::new() };
            eprintln!("artlux-engine: 3D view beams: {} volume(s) covering {:.1} screen(s), {} diagram segment(s) (haze {}, {}){cut}", n_cones, bf.screens, n_beam_verts / 2, look.haze, if look.rendered { "Rendered" } else { "Shaded" });
        }
        gpu.queue.write_buffer(&cam_buf, 0, &bytes(&cu));
        if four { for (k, p) in panes.iter().enumerate() { gpu.queue.write_buffer(&pane_cam[k].0, 0, &bytes(&cam_u(p))); } }
        if defer.is_some() {
            // R3-1: the lighting rebuilds world points through the camera the G-buffer was drawn with (jittered).
            gpu.queue.write_buffer(&inv_vp_buf, 0, &bytes(&invert(&vp_j)));
            // D2a-2: the clusters' frame — the camera the grid is cut from, its depth range, the target, the spots.
            let (near, far) = (0.03f32, 4000.0f32);
            let mut cl = view_m.to_vec();
            cl.extend_from_slice(&invert(&proj_m));
            cl.extend_from_slice(&[near, far, (far / near).ln(), gb_debug_mode(), rsize.0 as f32, rsize.1 as f32, n_lights as f32, 0.0]);
            gpu.queue.write_buffer(&clu_buf, 0, &bytes(&cl));
        }

        // Depth maps: one per model projecting with occlusion on, keyed by its projector matrix (a
        // re-solve or a different projector makes a new one; a moved mesh re-renders via depth_dirty).
        if let Some(sc) = &scene {
            for m in &sc.models {
                // D5d: for every projected source, occlusion on or off — the projector as a LIGHT needs its shadow;
                // the content still tests against it only with occlusion on (write_obj_p's pj.occlude).
                let want = m.content.as_ref().and_then(|c| c.src.iter().find_map(|s| s.proj.as_ref()));
                match want {
                    None => { depths.remove(&m.id); }
                    Some(p) => {
                        let (pv, pe) = p.cur();
                        let key = format!("{:?}", pv);
                        // VP3-1: a map that exists only changed projector — a tracked camera moves it every frame — so its
                        // camera is rewritten in place (no new 1024² targets per frame, no re-bound prims) and redrawn.
                        if let Some(x) = depths.get_mut(&m.id).filter(|x| x.key != key) {
                            let mut cv = mul(&GL_TO_WGPU, &pv).to_vec();
                            cv.extend_from_slice(&[pe[0], pe[1], pe[2], 1.0, 0.0, 0.0, 0.0, 0.0]);
                            gpu.queue.write_buffer(&x._cam, 0, &bytes(&cv));
                            x.key = key;
                            depth_dirty = true;
                        } else if !depths.contains_key(&m.id) {
                            let ext = wgpu::Extent3d { width: DEPTH_SIZE, height: DEPTH_SIZE, depth_or_array_layers: 1 };
                            let color = d.create_texture(&wgpu::TextureDescriptor { label: Some("projector depth"), size: ext, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
                                format: wgpu::TextureFormat::R32Float, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
                            let zbuf = d.create_texture(&wgpu::TextureDescriptor { label: Some("projector z"), size: ext, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
                                format: DEPTH, usage: wgpu::TextureUsages::RENDER_ATTACHMENT, view_formats: &[] });
                            let view = color.create_view(&Default::default());
                            let cam = d.create_buffer(&wgpu::BufferDescriptor { label: Some("projector cam"), size: 96, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
                            let mut cv = mul(&GL_TO_WGPU, &pv).to_vec();
                            cv.extend_from_slice(&[pe[0], pe[1], pe[2], 1.0, 0.0, 0.0, 0.0, 0.0]);
                            gpu.queue.write_buffer(&cam, 0, &bytes(&cv));
                            let cam_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &cam_layout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: cam.as_entire_binding() }] });
                            let bind = mk_depth_bind(&view);
                            depths.insert(m.id.clone(), DepthMap { view, bind, _cam: cam, cam_bind, depth: zbuf.create_view(&Default::default()), key, tex: color });
                            insts.remove(&m.id);   // its prims must bind the new map
                            depth_dirty = true;
                        }
                    }
                }
            }
        }

        // Placements (cheap: a uniform write per primitive; scenes are tens to hundreds of them). A venue model under
        // a gizmo drag (E4b) is drawn moved by it (gizmo.rs Drag::matrix) until the committed scene arrives.
        // R1-2: this frame's placements are also the TLAS's (rt.rs) — the floor (Rendered draws it), each primitive, each screen.
        if let Some(r) = rtsc.as_mut() {
            if look.rendered && !has_scan { r.geom(d, "@quad", 0, &quad.0, &quad.1, 6, &FLOOR_M, crate::rt::CASTS | crate::rt::SEEN, crate::rt::LIT, FLOOR_COL, 0, crate::rt::pack_rm(MAT_FLOOR[1], MAT_FLOOR[0]), false, GROUND_REC); }
            // G5-1: each scan's shadow stand-in, where the scan is (its gizmo drag too) — a scanned pillar shadows the floor,
            // a captured truss cuts a beam.
            if let Some(sc) = &scene {
                for m in &sc.splats {
                    let Some((vb, ib, n)) = splat_proxy.get(&m.path) else { continue };
                    let mm = drag.as_ref().filter(|g| g.ids.contains(&m.id)).map_or(m.matrix, |g| mul(&g.matrix(), &m.matrix));
                    // G6: with the scan's look (last frame's — set where it is drawn), for what a ray that hits it sees.
                    let lk = splat_scene.get(&m.id).map_or([1.0, 1.0, 0.0, 0.8], |v| v.1.look.get());
                    r.proxy(d, &format!("@scan:{}", m.path), vb, ib, *n, &mm, lk);
                }
            }
        }
        // R4-3b: this frame's flat screens as area lights (EMITTER_FLOATS each), for the lighting pass's direct sampling.
        let mut emitters: Vec<f32> = Vec::new();
        if let Some(sc) = &scene {
            for m in &sc.models {
                let mm = drag.as_ref().filter(|d| d.ids.contains(&m.id)).map_or(m.matrix, |d| mul(&d.matrix(), &m.matrix));
                match &m.kind {
                    ModelKind::Glb(path) => if let Some(Some(g)) = glbs.get(path) {
                        let list = insts.entry(m.id.clone()).or_insert_with(|| g.prims.iter().map(|_| { let ub = obj_ub(); let bind = obj_bind(&ub, &white_view); PrimInst { ub, bind, key: (i32::MIN, 0), cull: (CULL_NONE, CULL_NONE), mask: false, blend: false, trans: false, at: [0.0; 3] } }).collect());
                        for (pi, (p, inst)) in g.prims.iter().zip(list.iter_mut()).enumerate() {
                            let world = mul(&mm, &p.local);
                            // Which source this mesh shows (the editor's choice), or its own material.
                            let src = m.content.as_ref().and_then(|c| {
                                let k = *c.mesh.get(p.slot)?;
                                if k < 0 { None } else { c.src.get(k as usize).map(|s| (k, s)) }
                            });
                            // R1-2 / R1-3: in the scene for rays — every solid mesh CASTS (a screen, projected content and an
                            // unlit mesh too: the owner, 2026-11-29 — "the beams go through the screens"); only glass lets
                            // the light through. (The editor's MeshBasic pictures cast none; the engine is the reference.)
                            if let Some(r) = rtsc.as_mut() {
                                // T3: real glass (KHR_materials_transmission) passes the light, tinted (TINTS, not CASTS).
                                let trans = p.tm[0] > 0.0;
                                let casts = p.alpha.0 != 2 && !trans;
                                // R4-3: a mesh's average colour to the bounce. R4-3b: a mesh showing content EMITS it (its
                                // picture's atlas layer — by its UVs, or its average when projected); an unlit mesh without
                                // content is DARK (a baked venue must not light the room).
                                let (kind, alb, layer) = match src {
                                    Some((_, s)) => {
                                        let gen = s.surface.as_deref().and_then(|sid| ensure_pic(&gpu, &mut plane_tex, &pics, sid).map(|g| (sid, g)));
                                        let layer = gen.map_or(0, |(sid, g)| emit_assign(&mut emit_slot, sid, g, light_frame, &mut emit_blit));
                                        (if s.proj.is_some() { crate::rt::PICTURE_MEAN } else { crate::rt::PICTURE }, if gen.is_some() { [1.0; 3] } else { [0.008; 3] }, layer)
                                    }
                                    None if p.unlit => (crate::rt::DARK, p.albedo, p.mask.map_or(0, |(l, c)| crate::rt::mask_code(l, c))),
                                    None => (crate::rt::LIT, p.albedo, p.mask.map_or(0, |(l, c)| crate::rt::mask_code(l, c))),
                                };
                                // R1-3b: its BLAS not opaque — a ray cuts its holes (rt_alpha_ok).
                                let masked = src.is_none() && (p.mask.is_some() || trans);
                                // R2-3: its metalness and roughness (the factors — the material's maps are the raster's).
                                let rm = if kind == crate::rt::LIT { crate::rt::pack_rm(p.pbr[1], p.pbr[0]) } else { 0.0 };
                                // P2: a LIT (or unlit — DARK) mesh's material row — its maps at the hit.
                                let mat = if kind == crate::rt::LIT || kind == crate::rt::DARK { rtm_base.get(path).map_or(0, |b| b + pi as u32 + 1) } else { 0 };
                                r.geom(d, path, pi, &p.vb, &p.ib, p.n, &world, if casts { crate::rt::CASTS | crate::rt::SEEN } else if trans && src.is_none() { crate::rt::SEEN | crate::rt::TINTS } else { crate::rt::SEEN }, kind, alb, layer, rm, masked, mat);
                                if trans && src.is_none() { r.tint(glass_tint(p, &world)); }
                            }
                            match src {
                                None => {
                                    if inst.key != (-1, 0) {
                                        inst.key = (-1, 0);
                                        let map = |k: usize| p.maps[k].and_then(|i| g.texs.get(i)).unwrap_or(&white_view);
                                        let tmap = |m: Option<usize>| m.and_then(|i| g.texs.get(i)).unwrap_or(&white_view);
                                        inst.bind = obj_bind_pbr(&inst.ub, p.image.and_then(|i| g.texs.get(i)).unwrap_or(&white_view), map(2), map(1), map(3), map(4), tmap(p.tmaps[0]), tmap(p.tmaps[1]));
                                    }
                                    // D3b-1: three's FrontSide for a single-sided material, its SHADOW from the back faces
                                    // (Renderer's _shadowSide: Front → Back); a mirrored placement (negative determinant)
                                    // turns its faces over, as three's frontFaceCW does.
                                    let (mode, cutoff, double) = p.alpha;
                                    let flip = det3(&world) < 0.0;
                                    inst.cull = if double { (CULL_NONE, CULL_NONE) } else if flip { (CULL_FRONT, CULL_BACK) } else { (CULL_BACK, CULL_FRONT) };
                                    inst.mask = mode == 1;
                                    inst.blend = mode == 2;
                                    inst.trans = p.tm[0] > 0.0;
                                    inst.at = [world[12], world[13], world[14]];
                                    write_obj(&inst.ub, &world, p.color, [p.image.is_some() as u32 as f32, p.unlit as u32 as f32, 1.0, 0.0],
                                        [p.pbr[0], p.pbr[1], p.pbr[2], p.pbr[3], p.pbr[4], if inst.mask { cutoff } else { 0.0 }],
                                        &{ let (tm, ta) = tm_block(p); obj_ext([p.nmao[0], p.nmao[1], p.maps[4].is_some() as u32 as f32, p.maps[3].is_some() as u32 as f32], tm, ta, &p.xf) });
                                }
                                Some((k, s)) => {
                                    let gen = s.surface.as_deref().and_then(|sid| ensure_pic(&gpu, &mut plane_tex, &pics, sid));
                                    // VP3-3: the under's picture too — its generation is part of the bind key.
                                    let under = s.under.as_deref();
                                    let ugen = under.and_then(|u| u.surface.as_deref()).and_then(|sid| ensure_pic(&gpu, &mut plane_tex, &pics, sid));
                                    let key = (k, gen.unwrap_or(u64::MAX).wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ ugen.map_or(u64::MAX, |g| g.rotate_left(29)) ^ under.is_some() as u64);
                                    if inst.key != key {
                                        inst.key = key;
                                        let pic = |g: Option<u64>, sid: Option<&String>| match (g, sid) { (Some(_), Some(sid)) => plane_tex[sid].1.create_view(&Default::default()), _ => white.create_view(&Default::default()) };
                                        let view = pic(gen, s.surface.as_ref());
                                        inst.bind = if under.is_some() {
                                            let uv = pic(ugen, under.and_then(|u| u.surface.as_ref()));
                                            obj_bind_pbr(&inst.ub, &view, &white_view, &white_view, &white_view, &white_view, &white_view, &uv)
                                        } else { obj_bind(&inst.ub, &view) };
                                    }
                                    let has = gen.is_some();
                                    // Unlit, as the editor's content material: the picture at the colour it is sent;
                                    // no picture → the editor's #161616 stand-in (linear 0.008).
                                    let color = if has { [1.0; 4] } else { [0.008, 0.008, 0.008, 1.0] };
                                    let proj = s.proj.as_ref().map(|pj| (pj, pj.occlude && depths.contains_key(&m.id)));
                                    inst.cull = (CULL_NONE, CULL_NONE);
                                    inst.mask = false;
                                    inst.blend = false;
                                    inst.trans = false;
                                    write_obj_p(&inst.ub, &world, color, [has as u32 as f32, 1.0, 1.0, 0.0], proj, MAT_NONE, &ext_plain);
                                    // VP3-3: the under block (uproj, upe, upf) over write_obj_p's zeros.
                                    if let Some(u) = under {
                                        let mut ub = Vec::with_capacity(24);
                                        match &u.proj {
                                            Some(up) => { let (pv, pe) = up.cur(); ub.extend_from_slice(&pv); ub.extend_from_slice(&[pe[0], pe[1], pe[2], up.soft, 1.0, 1.0, up.cull as u32 as f32, ugen.is_some() as u32 as f32]); }
                                            None => { ub.extend_from_slice(&[0.0; 16]); ub.extend_from_slice(&[0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, ugen.is_some() as u32 as f32]); }
                                        }
                                        gpu.queue.write_buffer(&inst.ub, OBJ_UNDER_AT, &bytes(&ub));
                                    }
                                }
                            }
                        }
                    },
                    ModelKind::Plane { surface, w, h, cutout, card } => {
                        let gen = surface.as_deref().and_then(|sid| ensure_pic(&gpu, &mut plane_tex, &pics, sid));
                        let entry = planes.entry(m.id.clone()).or_insert_with(|| { let ub = obj_ub(); let bind = obj_bind(&ub, &white_view); PlaneGpu { ub, bind, pic_gen: u64::MAX } });
                        let g0 = gen.unwrap_or(0);
                        if entry.pic_gen != g0 {
                            entry.pic_gen = g0;
                            let view = match (gen, surface) { (Some(_), Some(sid)) => plane_tex[sid].1.create_view(&Default::default()), _ => white.create_view(&Default::default()) };
                            entry.bind = obj_bind(&entry.ub, &view);
                        }
                        // KC4: a talent card — on its feet, its picture's aspect, cropped, facing this view's camera.
                        let card_at = card.as_ref().filter(|_| *cutout).map(|c| {
                            let aspect = surface.as_deref().and_then(|sid| pics.get(sid)).map_or(*w / h.max(1e-4), |(_, p)| { let [_, _, cw, ch] = p.crop.unwrap_or([0, 0, p.w, p.h]); cw as f32 / (ch as f32).max(1.0) });
                            card_matrix(&mm, c, aspect, eye)
                        });
                        let sm = match &card_at { Some((cm, _)) => *cm, None => mul(&mm, &[*w, 0., 0., 0., 0., *h, 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.]) };
                        // A flat screen: a solid panel — it stops the light (and the beams in the haze) behind it.
                        // R4-3b: and it EMITS its picture into the room (its atlas layer; no picture: the dark stand-in) —
                        // sampled directly as an area light (the emitter list) while there is room in it, else found by the
                        // bounce rays alone.
                        // KC5: a talent card in the rays — a CASTER of the person's shape: its BLAS not opaque, its record DARK
                        // with its matte's mask layer, so every ray (the shadows, the AO, the bounce's shadow) tests the matte
                        // as it does a leaf's (rt_alpha_ok). Not SEEN: a reflection would show it black (KC5 later: its picture).
                        if let (Some(r), Some((_, cxf)), Some(sid), Some(g)) = (rtsc.as_mut().filter(|_| *cutout), card_at.as_ref(), surface.as_deref(), gen) {
                            let next = CARD_MASKS.min(MASK_LAYERS) - card_masks.len().min(CARD_MASKS as usize) as u32;
                            let slot = match card_masks.get(&m.id) { Some(s) => Some(s.0), None if next > 0 => { let l = MASK_LAYERS - next; card_masks.insert(m.id.clone(), (l, u64::MAX, [0.0; 6])); Some(l) }, None => None };
                            if let (Some(layer), Some((_, tex))) = (slot, plane_tex.get(sid)) {
                                let e = card_masks.get_mut(&m.id).expect("inserted above");
                                if e.1 != g || e.2 != *cxf {
                                    e.1 = g; e.2 = *cxf;
                                    let ub = wgpu::util::DeviceExt::create_buffer_init(d, &wgpu::util::BufferInitDescriptor { label: Some("card mask"),
                                        contents: &[cxf[0], cxf[4], cxf[2], cxf[5]].iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), usage: wgpu::BufferUsages::UNIFORM });
                                    let src = tex.create_view(&Default::default());
                                    let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &card_mask_pipe.get_bind_group_layout(0), entries: &[
                                        wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&src) },
                                        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&card_mask_samp) },
                                        wgpu::BindGroupEntry { binding: 2, resource: ub.as_entire_binding() },
                                    ] });
                                    let dst = mask_tex.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2), base_array_layer: layer, array_layer_count: Some(1), ..Default::default() });
                                    let mut enc = d.create_command_encoder(&Default::default());
                                    {
                                        let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("card mask"),
                                            color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &dst, depth_slice: None, resolve_target: None,
                                                ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })],
                                            ..Default::default() });
                                        pass.set_pipeline(&card_mask_pipe);
                                        pass.set_bind_group(0, &bind, &[]);
                                        pass.draw(0..3, 0..1);
                                    }
                                    gpu.queue.submit([enc.finish()]);
                                }
                                // SEEN too: a reflection (a glossy floor, glass) shows the person — its picture from the emission
                                // atlas, through the crop, cut by the same matte. Its own light lights nothing (seen_bounce).
                                let el = emit_assign(&mut emit_slot, sid, g, light_frame, &mut emit_blit);
                                if el > 0 {
                                    r.geom_ext(d, "@cardquad", 0, &quad.0, &quad.1, 6, &sm, crate::rt::CASTS | crate::rt::SEEN, crate::rt::PICTURE, [1.0; 3], el, 0.0, true, 0, [crate::rt::mask_code(layer, CUTOUT_AT), crate::rt::card_crop(cxf)]);
                                } else {
                                    r.geom(d, "@cardquad", 0, &quad.0, &quad.1, 6, &sm, crate::rt::CASTS, crate::rt::DARK, [0.0; 3], crate::rt::mask_code(layer, CUTOUT_AT), 0.0, true, 0);
                                }
                            }
                        }
                        if let Some(r) = rtsc.as_mut().filter(|_| !*cutout) {
                            let layer = match (gen, surface.as_deref()) { (Some(g), Some(sid)) => emit_assign(&mut emit_slot, sid, g, light_frame, &mut emit_blit), _ => 0 };
                            let tint = if gen.is_some() { [1.0; 3] } else { [0.008; 3] };
                            let nee = screen_nee_on() && emitters.len() < EMITTERS_MAX * EMITTER_FLOATS;
                            if nee {
                                // The unit quad's corner (−½, −½) is uv (0, 1); +x is +u, +y is −v.
                                let p0 = [sm[12] - 0.5 * (sm[0] + sm[4]), sm[13] - 0.5 * (sm[1] + sm[5]), sm[14] - 0.5 * (sm[2] + sm[6])];
                                emitters.extend_from_slice(&[p0[0], p0[1], p0[2], layer as f32, sm[0], sm[1], sm[2], 0.0, sm[4], sm[5], sm[6], 0.0, tint[0], tint[1], tint[2], 0.0]);
                            }
                            r.geom(d, "@quad", 0, &quad.0, &quad.1, 6, &sm, crate::rt::CASTS | crate::rt::SEEN, if nee { crate::rt::SCREEN } else { crate::rt::PICTURE }, tint, layer, 0.0, false, 0);
                        }
                        // Unlit, like the editor's MeshBasicMaterial: content shows at the colour it is sent.
                        let has = gen.is_some();
                        // No picture: the editor's #161616, in LINEAR (the target is sRGB — 0.086 came out mid-grey).
                        // KC3: a CUT-OUT screen — its picture is premultiplied (a transparent Key): flags.z 2 divides it back
                        // before the cutoff (mat[5]), so the kept edge keeps its colour instead of darkening to black.
                        let (fz, mat) = if *cutout && has { (2.0, [0.0, 1.0, 0.0, 0.0, 0.0, CUTOUT_AT]) } else { (1.0, MAT_NONE) };
                        let ext_card = card_at.map(|(_, xf)| { let mut x = [XF_ID; 7]; x[0] = xf; obj_ext([1.0, 1.0, 0.0, 0.0], TM_NONE, [1.0, 1.0, 1.0, 0.0], &x) });
                        write_obj(&entry.ub, &sm, if has { [1.0; 4] } else { [0.008, 0.008, 0.008, 1.0] }, [has as u32 as f32, 1.0, fz, 0.0], mat, ext_card.as_ref().unwrap_or(&ext_plain));
                    }
                }
            }
        }

        // D0: the frame's stages — `v.prep` (everything up to here: scene, beams, LED gather, placements), `v.acquire`
        // (the swapchain image: the vsync wait lives here, so `frame` alone said little), `v.encode` (passes to submit).
        crate::prof::add("v.prep", frame_at.elapsed());
        let acquire_at = std::time::Instant::now();
        // VP3-4: offscreen, the frame's own new texture (see `Offscreen`) instead of the swapchain's image.
        let (frame, off_tex) = match &surface {
            Some(surface) => (Some(match surface.get_current_texture() {
                wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
                wgpu::CurrentSurfaceTexture::Timeout | wgpu::CurrentSurfaceTexture::Occluded => { std::thread::sleep(Duration::from_millis(8)); continue; }
                _ => { configured = None; continue; }
            }), None),
            None => (None, Some(d.create_texture(&wgpu::TextureDescriptor { label: Some("vp full picture"), size: wgpu::Extent3d { width: size.width, height: size.height, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: OFF_FORMAT,
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[OFF_VIEW] }))),
        };
        crate::prof::add("v.acquire", acquire_at.elapsed());
        let encode_at = std::time::Instant::now();
        let view = match (&frame, &off_tex) {
            (Some(frame), _) => frame.texture.create_view(&Default::default()),
            (_, Some(t)) => t.create_view(&wgpu::TextureViewDescriptor { format: Some(OFF_VIEW), ..Default::default() }),
            _ => unreachable!(),
        };
        // The targets this frame's look draws into (made on first need at this size — see `targets`).
        if look.rendered && deferred_on() {
            if defer.is_none() {
                let mk1 = |f: wgpu::TextureFormat, label: &str| d.create_texture(&wgpu::TextureDescriptor { label: Some(label), size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                    mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: f, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
                let gb_tex = [mk1(GBUF, "gb0 albedo"), mk1(GBUF, "gb1 normal"), mk1(GBUF, "gb2 emitted"), mk1(GBUF, "gb3 transmission")];
                let gb = [gb_tex[0].create_view(&Default::default()), gb_tex[1].create_view(&Default::default()), gb_tex[2].create_view(&Default::default()), gb_tex[3].create_view(&Default::default())];
                // R4-4: and the reflections' hit distance (FP16 metres; 0 where none was traced).
                let guide_tex = [mk1(GBUF, "rr diffuse albedo"), mk1(GBUF, "rr specular albedo"), mk1(wgpu::TextureFormat::R16Float, "rr specular hit distance")];
                let guide = [guide_tex[0].create_view(&Default::default()), guide_tex[1].create_view(&Default::default()), guide_tex[2].create_view(&Default::default())];
                // R3-2: the depth as a texture too — DLSS's depth input.
                let depth_tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("gbuffer depth"), size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                    mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: DEPTH, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
                let depth = depth_tex.create_view(&Default::default());
                // R2-2: a stand-in until photo mode first needs the sums (grown below, then kept at this size).
                let acc = d.create_buffer(&wgpu::BufferDescriptor { label: Some("photo accumulation"), size: 16, usage: wgpu::BufferUsages::STORAGE, mapped_at_creation: false });
                let bind = gb_bind(&gb, &depth, rtsc.as_ref(), &acc);
                defer = Some(Defer { gb, gb_tex, guide, guide_tex, depth, depth_tex, bind, pool_gen: rtsc.as_ref().map_or(0, |r| r.gen), acc });
                if let Some(sm) = smaa.as_mut() { sm.ensure(d, rsize.0, rsize.1); }
            }
            // R4-3: a pool grew (rt.rs) — the lighting pass's group names the new buffers; the G-buffer itself is kept.
            if let (Some(df), Some(r)) = (defer.as_mut(), rtsc.as_ref()) {
                if df.pool_gen != r.gen { df.bind = gb_bind(&df.gb, &df.depth, Some(r), &df.acc); df.pool_gen = r.gen; }
            }
            // R2-2: photo mode's running sums, a vec4 a pixel — made the first time a still view refines at this size.
            if let Some(df) = defer.as_mut().filter(|_| photo) {
                let need = rsize.0 as u64 * rsize.1 as u64 * 16;
                if df.acc.size() < need {
                    df.acc = d.create_buffer(&wgpu::BufferDescriptor { label: Some("photo accumulation"), size: need, usage: wgpu::BufferUsages::STORAGE, mapped_at_creation: false });
                    df.bind = gb_bind(&df.gb, &df.depth, rtsc.as_ref(), &df.acc);
                }
            }
        } else if targets.is_none() {
            // The depth is also READ (ao.rs, Rendered's ambient occlusion), so it is a binding too.
            let mk = |f: wgpu::TextureFormat| d.create_texture(&wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: SAMPLES, dimension: wgpu::TextureDimension::D2, format: f, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }).create_view(&Default::default());
            targets = Some((mk(format), mk(DEPTH)));
        }
        let mut enc = d.create_command_encoder(&Default::default());
        if let Some(t) = gt.as_mut() { t.begin(&mut enc); }
        // R1-2: the scene for rays, built before any pass reads it.
        if let Some(r) = rtsc.as_mut() { r.build(&gpu.queue, &mut enc); }

        // D5d — THE PROJECTORS AS LIGHTS (Rendered): every projected source with a picture and a depth map, one light
        // per projector and picture (two models projected by one projector are one light, not two), up to PROJ_MAX.
        let mut pls: Vec<(String, String, String, [f32; 24])> = Vec::new();   // key, model (its depth map), surface, uniform
        if look.rendered && proj_lights_on() && rp.projector_light {
            if let Some(sc) = &scene {
                for m in &sc.models {
                    let Some(c) = &m.content else { continue };
                    for s in &c.src {
                        let (Some(p), Some(sid)) = (&s.proj, &s.surface) else { continue };
                        if !plane_tex.contains_key(sid) || !depths.contains_key(&m.id) { continue; }
                        let (pv, pe) = p.cur();
                        let key = format!("{:?}{sid}", pv);
                        if pls.len() >= PROJ_MAX || pls.iter().any(|x| x.0 == key) { continue; }
                        let mut u = [0f32; 24];
                        u[..16].copy_from_slice(&pv);
                        u[16..20].copy_from_slice(&[pe[0], pe[1], pe[2], p.soft]);
                        u[20..24].copy_from_slice(&[p.throw, p.bias, 0.0, 0.0]);
                        pls.push((key, m.id.clone(), sid.clone(), u));
                    }
                }
            }
        }
        {
            let mut u = vec![pls.len() as f32, scene.as_ref().map_or(1.0, |s| s.look.proj_beams), 0.0, 0.0];
            for x in &pls { u.extend_from_slice(&x.3); }
            u.resize(4 + PROJ_MAX * 24, 0.0);
            gpu.queue.write_buffer(&pl_buf, 0, &bytes(&u));
        }
        // A layer's picture is re-blitted when its projector or its picture's generation moves; its depth map is
        // re-copied when the projector moves into the layer or the maps are redrawn (below, after they are).
        let mut pl_moved = [false; PROJ_MAX];
        for (i, x) in pls.iter().enumerate() {
            let gen = plane_tex[&x.2].0;
            pl_moved[i] = pl_slot[i].0 != x.0;
            if pl_moved[i] || pl_slot[i].1 != gen {
                let src = plane_tex[&x.2].1.create_view(&Default::default());
                let bg = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pl_blit_layout, entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&src) },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&gobo_samp) },
                ] });
                let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("projector light picture"),
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &pl_layers[i], depth_slice: None, resolve_target: None,
                        ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })],
                    ..Default::default() });
                pass.set_pipeline(&pl_blit);
                pass.set_bind_group(0, &bg, &[]);
                pass.draw(0..3, 0..1);
            }
            pl_slot[i] = (x.0.clone(), gen);
        }
        // R1-3b: the lights group names the pools — made again when one was replaced by this frame's placements (before
        // any pass reads it: the forward pass's and the haze's shadow rays read the records and pools too).
        // P3: the project's HDRI changed (or went): its atlas in the studio room's place — group 3 made again with it.
        let want_env = scene.as_ref().and_then(|s| s.look.env_map.as_ref()).map_or(String::new(), |e| e.atlas.clone());
        // P5: the atlas with the bright part lifted, used only where its lights are lit with rays — the deferred Rendered
        // frame on a ray-tracing GPU (ARTLUX_VIEW3D_ENV_SUNS=0: never — the whole panorama, image-based, as P3).
        let want_rest = scene.as_ref().and_then(|s| s.look.env_map.as_ref())
            .filter(|e| rt_on && deferred_on() && env_suns_on() && !e.suns.is_empty() && !e.rest_atlas.is_empty())
            .map_or(String::new(), |e| e.rest_atlas.clone());
        let mut env_changed = false;
        if want_env != env_file || want_rest != rest_file {
            if want_env != env_file {
                env_file = want_env;
                bd_view = if env_file.is_empty() { room_view.clone() } else {
                    match env_atlas(&gpu, &env_file) {
                        Ok(t) => { eprintln!("artlux-engine: 3D view: the environment is {env_file} ({} x {})", t.width(), t.height()); t.create_view(&Default::default()) }
                        Err(e) => { eprintln!("artlux-engine: 3D view: the HDRI atlas did not load ({e}) — the studio room stays"); room_view.clone() }
                    }
                };
            }
            rest_file = want_rest;
            suns_live = false;
            env_view = bd_view.clone();
            if !rest_file.is_empty() {
                match env_atlas(&gpu, &rest_file) {
                    Ok(t) if (t.width(), t.height()) == (bd_view.texture().width(), bd_view.texture().height()) => {
                        eprintln!("artlux-engine: 3D view: the HDRI's bright part is lit as lights with traced shadows ({rest_file})");
                        env_view = t.create_view(&Default::default());
                        suns_live = true;
                    }
                    Ok(_) => eprintln!("artlux-engine: 3D view: the lifted atlas is not the panorama's size — image-based light only"),
                    Err(e) => eprintln!("artlux-engine: 3D view: the lifted atlas did not load ({e}) — image-based light only"),
                }
            }
            env_changed = true;
        }
        if env_changed || rtsc.as_ref().is_some_and(|r| r.gen != light_gen) {
            light_bind = mk_light_bind(rtsc.as_ref(), &env_view, &bd_view);
            if let Some(r) = rtsc.as_ref() { light_gen = r.gen; }
        }
        // R4-3b: the screens as area lights, and how many (lights.r.w — the lights block was written before the placements).
        if rtsc.is_some() {
            if !emitters.is_empty() { gpu.queue.write_buffer(&emitter_buf, 0, &bytes(&emitters)); }
            gpu.queue.write_buffer(&light_buf, 60, &bytes(&[(emitters.len() / EMITTER_FLOATS) as f32]));
        }
        // R4-3b: the pictures' light — a moved picture into its atlas layer (linear), then that layer's mips, each from
        // the one above (the box a light wants: the mean of what it covers).
        for layer in emit_blit.drain(..) {
            let Some((_, tex)) = plane_tex.get(&emit_slot[layer].0) else { continue };
            for mip in 0..EMIT_MIPS {
                let src = if mip == 0 { tex.create_view(&Default::default()) } else { emit_view(layer as u32, mip - 1) };
                let bg = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pl_blit_layout, entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&src) },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&gobo_samp) },
                ] });
                let dst = emit_view(layer as u32, mip);
                let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("picture light"),
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &dst, depth_slice: None, resolve_target: None,
                        ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })],
                    ..Default::default() });
                pass.set_pipeline(if mip == 0 { &emit_pic_pipe } else { &emit_mip_pipe });
                pass.set_bind_group(0, &bg, &[]);
                pass.draw(0..3, 0..1);
            }
        }
        let pdepth_redrawn = depth_dirty && !depths.is_empty();

        // E4b: the spots' shadow maps (Rendered): every caster seen from each spot — the venue meshes that wear their
        // own material (a picture is a MeshBasic screen in the editor: no shadow), and the heads' housings.
        if !shadow_dirty.is_empty() {
            let shadow_at = std::time::Instant::now();
            // G5-2: the scans' placements (a gizmo drag too) for their stand-ins in the maps.
            if let Some(sc) = &scene {
                splat_shadow_obj.retain(|id, _| sc.splats.iter().any(|m| &m.id == id));
                for m in &sc.splats {
                    if !splat_proxy.contains_key(&m.path) { continue; }
                    let mm = drag.as_ref().filter(|g| g.ids.contains(&m.id)).map_or(m.matrix, |g| mul(&g.matrix(), &m.matrix));
                    let (ub, _) = splat_shadow_obj.entry(m.id.clone()).or_insert_with(|| { let ub = obj_ub(); let bind = obj_bind(&ub, &white_view); (ub, bind) });
                    gpu.queue.write_buffer(ub, 0, &bytes(&mm));
                }
            }
            if let Some(sc) = &scene {
                for &k in &shadow_dirty {
                    let map_at = std::time::Instant::now();
                    // D3a-1: the atlas is LOADED (the other tiles are other lights' maps); this tile is cleared to the
                    // far plane by a draw inside its viewport, then drawn.
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("spot shadow"), color_attachments: &[],
                        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &shadow_all, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store }), stencil_ops: None }),
                        ..Default::default()
                    });
                    let (tx, ty, ts) = tile_of(k);
                    pass.set_viewport(tx as f32, ty as f32, ts as f32, ts as f32, 0.0, 1.0);
                    pass.set_scissor_rect(tx, ty, ts, ts);
                    pass.set_pipeline(&clear_far_pipe);
                    pass.draw(0..3, 0..1);
                    pass.set_bind_group(0, &shadow_cams[k].1, &[]);
                    for m in &sc.models {
                        if let ModelKind::Glb(path) = &m.kind {
                            if let (Some(Some(g)), Some(list)) = (glbs.get(path), insts.get(&m.id)) {
                                for (p, inst) in g.prims.iter().zip(list) {
                                    // D3b-1: glass (BLEND) casts no shadow — RenderedMode's "transparent → no cast". Every other
                                    // mesh does, a screen's or projected content's too (the owner: beams went through screens).
                                    if inst.blend || inst.trans { continue; }
                                    pass.set_pipeline(if inst.mask { &shadow_mask_pipes[inst.cull.1] } else { &shadow_pipes[inst.cull.1] });
                                    pass.set_bind_group(1, &inst.bind, &[]);
                                    pass.set_vertex_buffer(0, p.vb.slice(..));
                                    pass.set_index_buffer(p.ib.slice(..), wgpu::IndexFormat::Uint32);
                                    pass.draw_indexed(0..p.n, 0, 0..1);
                                }
                            }
                        }
                    }
                    // The flat screens: solid panels, double-sided casters (the same rule as the rays').
                    for m in &sc.models {
                        if let (ModelKind::Plane { cutout, .. }, Some(pg)) = (&m.kind, planes.get(&m.id)) {
                            // KC3: a cut-out screen casts its person's shape (the MASK caster tests the picture's alpha).
                            pass.set_pipeline(if *cutout { &shadow_mask_pipes[CULL_NONE] } else { &shadow_pipes[CULL_NONE] });
                            pass.set_bind_group(1, &pg.bind, &[]);
                            pass.set_vertex_buffer(0, quad.0.slice(..));
                            pass.set_index_buffer(quad.1.slice(..), wgpu::IndexFormat::Uint32);
                            pass.draw_indexed(0..6, 0, 0..1);
                        }
                    }
                    // G5-2: each scan's shadow stand-in (no ray tracing — with rays it is in the TLAS, and no tile is drawn):
                    // the octahedra are closed solids, drawn double-sided as the screens are.
                    for m in &sc.splats {
                        let (Some((vb, ib, n)), Some((_, bind))) = (splat_proxy.get(&m.path), splat_shadow_obj.get(&m.id)) else { continue };
                        pass.set_pipeline(&shadow_pipes[CULL_NONE]);
                        pass.set_bind_group(1, bind, &[]);
                        pass.set_vertex_buffer(0, vb.slice(..));
                        pass.set_index_buffer(ib.slice(..), wgpu::IndexFormat::Uint32);
                        pass.draw_indexed(0..*n, 0, 0..1);
                    }
                    if let Some((hb, nb, nh)) = &houses {
                        pass.set_pipeline(&house_shadow_pipe);
                        pass.set_vertex_buffer(1, hb.slice(..));
                        for (mesh, r) in [(&cube, 0..*nb), (&barrel, *nb..*nb + *nh)] {
                            if r.is_empty() { continue; }
                            pass.set_vertex_buffer(0, mesh.0.slice(..));
                            pass.set_index_buffer(mesh.1.slice(..), wgpu::IndexFormat::Uint32);
                            pass.draw_indexed(0..mesh.2, 0, r);
                        }
                    }
                    drop(pass);
                    // D3a-2: one `v.shadow.map` per map redrawn — its count per report is how many tiles were drawn.
                    crate::prof::add("v.shadow.map", map_at.elapsed());
                }
            }
            // The shadow maps' share of the CPU encode, and how often they are redrawn (the count) — their GPU cost is
            // `gpu.shadow` (D2a-0).
            crate::prof::add("v.shadow", shadow_at.elapsed());
            if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.shadow"); }
        }

        // The projectors' depth maps, before the view: every caster (venue files and screens, as the
        // editor's projectorDepth.ts registers them) seen from each projector. Only when something moved.
        if depth_dirty && !depths.is_empty() {
            if let Some(sc) = &scene {
                for dm in depths.values() {
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("projector depth"),
                        color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &dm.view, depth_slice: None, resolve_target: None,
                            ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color { r: 1e9, g: 0.0, b: 0.0, a: 1.0 }), store: wgpu::StoreOp::Store } })],
                        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &dm.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Discard }), stencil_ops: None }),
                        ..Default::default()
                    });
                    pass.set_pipeline(&depth_pipe);
                    pass.set_bind_group(0, &dm.cam_bind, &[]);
                    for m in &sc.models {
                        match &m.kind {
                            ModelKind::Glb(path) => if let (Some(Some(g)), Some(list)) = (glbs.get(path), insts.get(&m.id)) {
                                for (p, inst) in g.prims.iter().zip(list) {
                                    pass.set_bind_group(1, &inst.bind, &[]);
                                    pass.set_vertex_buffer(0, p.vb.slice(..));
                                    pass.set_index_buffer(p.ib.slice(..), wgpu::IndexFormat::Uint32);
                                    pass.draw_indexed(0..p.n, 0, 0..1);
                                }
                            },
                            ModelKind::Plane { .. } => if let Some(pg) = planes.get(&m.id) {
                                pass.set_bind_group(1, &pg.bind, &[]);
                                pass.set_vertex_buffer(0, quad.0.slice(..));
                                pass.set_index_buffer(quad.1.slice(..), wgpu::IndexFormat::Uint32);
                                pass.draw_indexed(0..6, 0, 0..1);
                            },
                        }
                    }
                }
            }
            depth_dirty = false;
            if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.pdepth"); }
        }
        // D5d: each projector light's depth map into its layer — the same map its content tests against.
        for (i, x) in pls.iter().enumerate() {
            if !(pl_moved[i] || pdepth_redrawn) { continue; }
            if let Some(dm) = depths.get(&x.1) {
                enc.copy_texture_to_texture(dm.tex.as_image_copy(),
                    wgpu::TexelCopyTextureInfo { texture: &pl_depth, mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: i as u32 }, aspect: wgpu::TextureAspect::All },
                    wgpu::Extent3d { width: DEPTH_SIZE, height: DEPTH_SIZE, depth_or_array_layers: 1 });
            }
        }
        {
            let bg = 0.0039546;   // the editor's background #0d0d0d, in linear (13 / 255 / 12.92) — it was 0.008, which shows as #161616
            // The OPAQUE geometry — Rendered's floor, the venue models and screens, the housings — under the mesh layout
            // (whichever of fs_mesh / fs_gbuf the pass set), and everything ELSE drawn over it: the LEDs, the beams, the
            // lines, the labels, the gizmo — with the pipelines of the pass's sample count (`pp`).
            // T5: where REAL glass is drawn — into the G-buffer where the frame traces it (T2); without rays, after the lit
            // frame by three's screen-space method (fs_trans); in a forward frame (Shaded, the fallback) with the glass.
            let tr_traced = rt_on && look.rendered && defer.is_some();
            let tr_ss = !rt_on && look.rendered && defer.is_some();
            if tr_ss && trans_src.as_ref().map_or(true, |t| t.1 != rsize) {
                let mips = (32 - rsize.0.max(rsize.1).max(1).leading_zeros()).min(10);
                let tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("transmission frame"), size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                    mip_level_count: mips, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
                    usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
                let all = tex.create_view(&Default::default());
                let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("transmission"), layout: &trans_layout, entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&no_depth_view) },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&all) },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&gobo_samp) },
                ] });
                trans_src = Some((tex, rsize, mips, bind));
            }
            let draw_opaque = |pass: &mut wgpu::RenderPass<'_>, house: &wgpu::RenderPipeline, meshes: &[wgpu::RenderPipeline; 3]| {
            // Rendered's floor, under everything — not with a splat scan in the scene (G1-3c: the scan brings its own ground,
            // which the floor at 0 would bury; RenderedMode leaves it out too).
            if look.rendered && !has_scan {
                pass.set_bind_group(1, &floor_bind, &[]);
                pass.set_vertex_buffer(0, quad.0.slice(..));
                pass.set_index_buffer(quad.1.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..6, 0, 0..1);
            }
            if let Some(sc) = &scene {
                for m in &sc.models {
                    match &m.kind {
                        ModelKind::Glb(path) => if let (Some(Some(g)), Some(list)) = (glbs.get(path), insts.get(&m.id)) {
                            pass.set_bind_group(2, depths.get(&m.id).map_or(&no_depth_bind, |dm| &dm.bind), &[]);
                            for (p, inst) in g.prims.iter().zip(list) {
                                // D3b-2: glass is drawn after the opaque scene (draw_glass), never into it. T5: real glass
                                // only where the frame traces it.
                                if inst.blend || (inst.trans && !tr_traced) { continue; }
                                // D3b-1: the faces its material draws (a single-sided glTF material: the front).
                                pass.set_pipeline(&meshes[inst.cull.0]);
                                pass.set_bind_group(1, &inst.bind, &[]);
                                pass.set_vertex_buffer(0, p.vb.slice(..));
                                pass.set_index_buffer(p.ib.slice(..), wgpu::IndexFormat::Uint32);
                                pass.draw_indexed(0..p.n, 0, 0..1);
                            }
                            pass.set_pipeline(&meshes[CULL_NONE]);
                            pass.set_bind_group(2, &no_depth_bind, &[]);
                        },
                        ModelKind::Plane { .. } => if let Some(pg) = planes.get(&m.id) {
                            pass.set_bind_group(1, &pg.bind, &[]);
                            pass.set_vertex_buffer(0, quad.0.slice(..));
                            pass.set_index_buffer(quad.1.slice(..), wgpu::IndexFormat::Uint32);
                            pass.draw_indexed(0..6, 0, 0..1);
                        },
                    }
                }
            }
            // The housings last: bases + yokes with the box, heads with the barrel — two instanced draws, under their own
            // pipeline (the caller's is not restored).
            if let Some((hb, nb, nh)) = &houses {
                pass.set_pipeline(house);
                pass.set_bind_group(1, &house_obj, &[]);
                pass.set_bind_group(2, &no_depth_bind, &[]);
                pass.set_vertex_buffer(1, hb.slice(..));
                for (mesh, r) in [(&cube, 0..*nb), (&barrel, *nb..*nb + *nh)] {
                    if r.is_empty() { continue; }
                    pass.set_vertex_buffer(0, mesh.0.slice(..));
                    pass.set_index_buffer(mesh.1.slice(..), wgpu::IndexFormat::Uint32);
                    pass.draw_indexed(0..mesh.2, 0, r);
                }
            }
            };
            // D3b-2: the glass, over the opaque scene — far to near by placement (three's transparent sort), a
            // double-sided pane back faces first then front faces (three's two-pass transparent DoubleSide).
            let draw_glass = |pass: &mut wgpu::RenderPass<'_>, pipes: &[wgpu::RenderPipeline; 3], eye: [f32; 3]| {
                let Some(sc) = &scene else { return };
                let mut glass: Vec<(f32, &GpuPrim, &PrimInst)> = Vec::new();
                for m in &sc.models {
                    if let ModelKind::Glb(path) = &m.kind {
                        if let (Some(Some(g)), Some(list)) = (glbs.get(path), insts.get(&m.id)) {
                            for (p, inst) in g.prims.iter().zip(list) {
                                if inst.blend || (inst.trans && !tr_traced && !tr_ss) { let dd = sub(inst.at, eye); glass.push((dot(dd, dd), p, inst)); }
                            }
                        }
                    }
                }
                if glass.is_empty() { return; }
                glass.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
                pass.set_bind_group(2, &no_depth_bind, &[]);
                pass.set_bind_group(3, &light_bind, &[]);
                for (_, p, inst) in glass {
                    pass.set_bind_group(1, &inst.bind, &[]);
                    pass.set_vertex_buffer(0, p.vb.slice(..));
                    pass.set_index_buffer(p.ib.slice(..), wgpu::IndexFormat::Uint32);
                    let faces: &[usize] = if inst.cull.0 == CULL_NONE { &[CULL_FRONT, CULL_BACK] } else { std::slice::from_ref(&inst.cull.0) };
                    for &f in faces { pass.set_pipeline(&pipes[f]); pass.draw_indexed(0..p.n, 0, 0..1); }
                }
            };
            // T5: real glass without rays, over the finished frame — T6: drawn after the haze (depth tested and written). Alpha-blend
            // glass in FRONT of real glass is drawn before it, so real glass covers it there (rare; behind it, it shows through).
            let draw_trans = |pass: &mut wgpu::RenderPass<'_>| {
                let (Some(sc), Some(ts)) = (&scene, trans_src.as_ref()) else { return };
                pass.set_bind_group(2, &ts.3, &[]);
                pass.set_bind_group(3, &light_bind, &[]);
                for m in &sc.models {
                    if let ModelKind::Glb(path) = &m.kind {
                        if let (Some(Some(g)), Some(list)) = (glbs.get(path), insts.get(&m.id)) {
                            for (p, inst) in g.prims.iter().zip(list) {
                                if !inst.trans { continue; }
                                pass.set_pipeline(&trans_pipes1[inst.cull.0]);
                                pass.set_bind_group(1, &inst.bind, &[]);
                                pass.set_vertex_buffer(0, p.vb.slice(..));
                                pass.set_index_buffer(p.ib.slice(..), wgpu::IndexFormat::Uint32);
                                pass.draw_indexed(0..p.n, 0, 0..1);
                            }
                        }
                    }
                }
            };
            type Pp<'p> = (&'p wgpu::RenderPipeline, &'p wgpu::RenderPipeline, &'p wgpu::RenderPipeline, &'p wgpu::RenderPipeline, &'p wgpu::RenderPipeline, bool);
            // A line list (`n` vertices, two per segment): as GPU lines under MSAA, or (pp.5, D1-2) as AA strips.
            // D4d: vertices s..e of it (a pane's range of a shared buffer).
            let lines = |pass: &mut wgpu::RenderPass<'_>, pp: &Pp<'_>, b: &wgpu::Buffer, s: u32, e: u32| {
                if e <= s { return; }
                pass.set_vertex_buffer(0, b.slice(..));
                if pp.5 { pass.set_pipeline(&aaline_pipe); pass.draw(0..6, s / 2..e / 2); } else { pass.set_pipeline(pp.2); pass.draw(s..e, 0..1); }
            };
            let grid_vb = if four { quad_grid_buf.as_ref() } else { grid_lines.as_ref().map(|g| &g.0) };
            let draw_rest = |pass: &mut wgpu::RenderPass<'_>, pp: Pp<'_>, r: &PaneDraw| {
            if let Some((pb, cb, n)) = &led_bufs {
                pass.set_pipeline(pp.0);
                pass.set_vertex_buffer(0, pb.slice(..));
                pass.set_vertex_buffer(1, cb.slice(..));
                pass.draw(0..6, 0..*n);
            }
            if let (Some(ib), true, true) = (&cone_inst, r.cones.1 > r.cones.0 && n_cones > 0, beams_on()) {
                pass.set_pipeline(pp.1);
                pass.set_vertex_buffer(0, cone.0.slice(..));
                pass.set_vertex_buffer(1, ib.slice(..));
                pass.set_index_buffer(cone.1.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..cone.2, 0, r.cones.0..r.cones.1);
            }
            if let (Some(lb), true) = (&beam_lines, n_beam_verts > 0) { lines(pass, &pp, lb, r.blines.0, r.blines.1); }
            if scene.as_ref().is_none_or(|s| s.grid.visible) {
                if let Some(gb) = grid_vb { lines(pass, &pp, gb, r.grid.0, r.grid.1); }
            }
            if let (Some(lb), Some(bind), true) = (&label_buf, &label_bind, r.labels && n_label_verts > 0) {
                pass.set_pipeline(pp.3);
                pass.set_bind_group(1, bind, &[]);
                pass.set_vertex_buffer(0, lb.slice(..));
                pass.draw(0..n_label_verts, 0..1);
            }
            if let Some((ob, n)) = &overlay { lines(pass, &pp, ob, 0, *n); }
            if let Some((ob, n)) = &model_outline { lines(pass, &pp, ob, 0, *n); }
            if let (Some(gb), true) = (&gnomon_buf, n_gnomon > 0 && r.gnomon.1 > r.gnomon.0) {
                pass.set_pipeline(pp.4);
                pass.set_vertex_buffer(0, gb.slice(..));
                pass.draw(r.gnomon.0..r.gnomon.1, 0..1);
            }
            if let (Some(hb), true) = (&handle_buf, n_handle_verts > 0 && r.handles.1 > r.handles.0) {
                pass.set_pipeline(pp.4);
                pass.set_vertex_buffer(0, hb.slice(..));
                pass.draw(r.handles.0..r.handles.1, 0..1);
            }
            };
            let deferred = look.rendered && defer.is_some();
            if let (true, Some(df), Some(hdr)) = (deferred, defer.as_ref(), post.hdr()) {
                // D1: G-buffer → lighting → the rest forward, single-sample, over the G-buffer's depth.
                {
                    fn att(v: &wgpu::TextureView, c: wgpu::Color) -> Option<wgpu::RenderPassColorAttachment<'_>> { Some(wgpu::RenderPassColorAttachment { view: v, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(c), store: wgpu::StoreOp::Store } }) }
                    let none = wgpu::Color { r: 0.0, g: 0.0, b: 0.0, a: 0.0 };
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("view3d gbuffer"),
                        // Nothing drawn = the background, emitted as is (GB2 alpha 1 = unlit).
                        color_attachments: &[att(&df.gb[0], none), att(&df.gb[1], none), att(&df.gb[2], wgpu::Color { r: bg, g: bg, b: bg, a: 1.0 }), att(&df.gb[3], none)],
                        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &df.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }), stencil_ops: None }),
                        ..Default::default()
                    });
                    pass.set_bind_group(0, &cam_bind, &[]);
                    pass.set_pipeline(&gbuf_pipes[CULL_NONE]);
                    pass.set_bind_group(2, &no_depth_bind, &[]);
                    pass.set_bind_group(3, &light_bind, &[]);
                    draw_opaque(&mut pass, &house_gbuf_pipe, &gbuf_pipes);
                }
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.gbuffer"); }
                // D2a-2: each cluster's spot list, for the lighting pass below (one thread per cluster).
                gpu.queue.write_buffer(&over_buf, 0, &0u32.to_le_bytes());
                {
                    let mut cp = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("view3d clusters"), timestamp_writes: None });
                    cp.set_pipeline(&cluster_pipe);
                    cp.set_bind_group(0, &cs_bind, &[]);
                    cp.dispatch_workgroups(CL_N.div_ceil(64), 1, 1);
                }
                over_tick = over_tick.wrapping_add(1);
                if n_lights > CL_MAX as usize && over_tick % 30 == 0 && over_state.load(std::sync::atomic::Ordering::Acquire) == 0 {
                    enc.copy_buffer_to_buffer(&over_buf, 0, &over_read, 0, 4);
                    over_state.store(1, std::sync::atomic::Ordering::Release);
                }
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.cluster"); }
                // G0: the splats projected and sorted for this camera (jittered as the G-buffer was). G1-2: each model through
                // its own matrix, the models drawn FAR FIRST by their centres (each is sorted within itself; two that
                // interleave in depth blend in model order until G3 sorts them as one).
                // A gizmo drag in THIS window (E4b) moves a scan live as it moves the meshes (the drag's matrix over the
                // committed one) — the owner asked for realtime feedback while translating / rotating / scaling (2026-12-02).
                let splat_mat = |id: &str| scene.as_ref().and_then(|sc| sc.splats.iter().find(|m| m.id == id)).map_or(IDENT, |m| match drag.as_ref().filter(|d| d.ids.contains(id)) {
                    Some(d) => mul(&d.matrix(), &m.matrix), None => m.matrix });
                let splat_crop = |id: &str| scene.as_ref().and_then(|sc| sc.splats.iter().find(|m| m.id == id)).and_then(|m| m.crop);
                let splat_order: Vec<String> = {
                    let mut v: Vec<(String, f32)> = splat_scene.iter().map(|(id, (_, _, _, c))| {
                        let mm = splat_mat(id);
                        let w = [mm[0] * c[0] + mm[4] * c[1] + mm[8] * c[2] + mm[12], mm[1] * c[0] + mm[5] * c[1] + mm[9] * c[2] + mm[13], mm[2] * c[0] + mm[6] * c[1] + mm[10] * c[2] + mm[14]];
                        (id.clone(), (0..3).map(|k| (w[k] - eye[k]).powi(2)).sum::<f32>())
                    }).collect();
                    v.sort_by(|a, b| b.1.total_cmp(&a.1));
                    v.into_iter().map(|x| x.0).collect()
                };
                let pj_splat = jitter_px.map_or(proj_m, |j| crate::motion::jittered(&proj_m, j, rsize.0, rsize.1));
                // (G4-2: whether the splat pass below is the relit one — set there, read by the consolidation.)
                let mut splat_relit_frame = false;
                // G4-1: ARTLUX_VIEW3D_SPLAT_RELIT=0 — every scan as captured (the before / after; the test's proof).
                let splat_lit = std::env::var("ARTLUX_VIEW3D_SPLAT_RELIT").map_or(true, |v| v != "0");
                if !splat_order.is_empty() {
                    let pj = pj_splat;
                    for id in &splat_order {
                        let (_, sg, _, _) = &splat_scene[id];
                        // G4-1: its look — relit: [house, exposure ÷ the capture's albedo scale, 1, roughness].
                        let lk = scene.as_ref().and_then(|sc| sc.splats.iter().find(|m| &m.id == id));
                        let ak = splat_relit.get(id).map_or(1.0, |r| r.1).max(1e-3);
                        sg.look.set(match lk { Some(m) if m.relit && splat_lit => [m.house, m.exposure / ak, 1.0, 0.9 - 0.7 * m.shine], _ => [1.0, 1.0, 0.0, 0.8] });
                        sg.set_camera(&gpu.queue, &view_m, &pj, &splat_mat(id), splat_crop(id), rsize.0, rsize.1);
                        sg.project(&mut enc);
                        sg.sort(&mut enc);
                    }
                    // G3-2: the cut's size (all scans), reported as "ms" = THOUSANDS of splats (stats only).
                    let cut: u32 = splat_order.iter().map(|id| splat_scene[id].1.cut_count(0)).sum();
                    crate::prof::add("splat.cutK", std::time::Duration::from_secs_f64(cut as f64 * 1e-6));
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.splat.sort"); }
                }
                // G2-1: the splats into their own layer, blended in DISPLAY space (as their trainer blended them), depth-
                // tested against the meshes; the layer is laid over the lit frame at the forward pass's start.
                if !splat_order.is_empty() {
                    splat_layer.target(d, rsize.0, rsize.1);
                    let clear = wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store };
                    {
                        // G4-1: four targets — the colour and depth as G2, the albedo and normal a relit scan lights with.
                        let (lt, zt) = splat_layer.target(d, rsize.0, rsize.1);
                        let (lt, zt) = (lt.clone(), zt.clone());
                        let (at, nt, zm) = splat_layer.relit_targets().expect("made by target");
                        let far = wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color { r: 65504.0, g: 65504.0, b: 0.0, a: 0.0 }), store: wgpu::StoreOp::Store };
                        fn att(v: &wgpu::TextureView, ops: wgpu::Operations<wgpu::Color>) -> Option<wgpu::RenderPassColorAttachment<'_>> { Some(wgpu::RenderPassColorAttachment { view: v, depth_slice: None, resolve_target: None, ops }) }
                        // (No scan relit this frame: the two targets G2 drew into — the albedo / normal ones would be fill
                        // for nothing; they are cleared, so the consolidation sees no relit pixel.)
                        let any_relit = splat_order.iter().any(|id| splat_scene[id].1.look.get()[2] > 0.5);
                        let atts = if any_relit { vec![att(&lt, clear), att(at, clear), att(nt, clear), att(zm, far)] } else { vec![att(&lt, clear), att(&zt, clear)] };
                        splat_relit_frame = any_relit;
                        if !any_relit {
                            for v in [at, nt] { let _ = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("view3d splat albedo clear"), color_attachments: &[att(v, clear)], ..Default::default() }); }
                        }
                        let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                            label: Some("view3d splats"),
                            color_attachments: &atts,
                            depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &df.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store }), stencil_ops: None }),
                            ..Default::default()
                        });
                        for id in &splat_order {
                            let (_, sg, pipe, _) = &splat_scene[id];
                            match splat_relit.get(id) { Some((pr, _)) if any_relit => sg.draw(&mut pass, pr), _ => sg.draw(&mut pass, pipe) }
                        }
                    }
                    // G8: the splat pass's own time (it was inside gpu.light — the table needs it apart).
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.splat.draw"); }
                    // G2-2: the scan's depth into the frame's where it covers half a pixel (splat.rs fs_consolidate) — before
                    // the motion vectors, the haze, the AO and everything drawn forward read it.
                    splat_layer.set_proj(&gpu.queue, &pj_splat);
                    // G4-2: the relit scans' house (their largest: one value a frame — see splat.rs set_house).
                    let house = splat_order.iter().map(|id| splat_scene[id].1.look.get()).filter(|l| l[2] > 0.5).map(|l| l[0]).fold(None, |m: Option<f32>, h| Some(m.map_or(h, |m| m.max(h)))).unwrap_or(1.0);
                    splat_layer.set_house(&gpu.queue, house);
                    splat_layer.set_relit_frame(&gpu.queue, splat_relit_frame);
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("view3d splat depth"),
                        color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &df.gb[1], depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store } })],
                        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &df.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store }), stencil_ops: None }),
                        ..Default::default()
                    });
                    // (ARTLUX_VIEW3D_SPLAT_DEPTH=0: left out — the G0–G2-1 frame, for comparing.)
                    if std::env::var("ARTLUX_VIEW3D_SPLAT_DEPTH").map_or(true, |v| v != "0") { splat_layer.consolidate(&mut pass); }
                    drop(pass);
                    // G4-1: a relit scan's albedo, emission (captured × house) and no transmission into GB0 / GB2 / GB3, so the
                    // lighting below lights it as a surface (splat.rs fs_consolidate_relit).
                    if std::env::var("ARTLUX_VIEW3D_SPLAT_DEPTH").map_or(true, |v| v != "0") {
                        let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                            label: Some("view3d splat surfaces"),
                            color_attachments: &[0, 2, 3].map(|k| Some(wgpu::RenderPassColorAttachment { view: &df.gb[k], depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store } })),
                            ..Default::default()
                        });
                        splat_layer.consolidate_relit(&mut pass);
                    }
                    // G8: the consolidation (depth + a relit scan's surfaces), apart from the lighting after it.
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.splat.consolidate"); }
                }
                // G4-1: THE LIGHTING after the scans — a relit scan's consolidated pixels are G-buffer surfaces now (albedo,
                // normal, its captured × house as emission), lit by every light as a mesh is. Nothing above reads it.
                {
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("view3d lighting"),
                        color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: hdr, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } }),
                            Some(wgpu::RenderPassColorAttachment { view: &df.guide[0], depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } }),
                            Some(wgpu::RenderPassColorAttachment { view: &df.guide[1], depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } }),
                            Some(wgpu::RenderPassColorAttachment { view: &df.guide[2], depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })],
                        ..Default::default()
                    });
                    // R2: a photo frame's paths in the lighting pass's place (their running mean is its output).
                    pass.set_pipeline(match (&path_pipe, photo) { (Some(pp), true) => pp, _ => &light_pipe });
                    pass.set_bind_group(0, &cam_bind, &[]);
                    pass.set_bind_group(1, &df.bind, &[]);
                    pass.set_bind_group(2, &no_depth_bind, &[]);
                    pass.set_bind_group(3, &light_bind, &[]);
                    if let Some(b) = rtm_bind.as_ref() { pass.set_bind_group(4, b, &[]); }
                    pass.draw(0..3, 0..1);
                }
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.light"); }
                // G4-2: a relit scan's soft edges take the light of its nearest lit pixel (splat.rs FRINGE_WGSL) — added when
                // the layer is laid over below.
                // (ARTLUX_VIEW3D_SPLAT_FRINGE=0: left out — the before / after; the target then stays as it was made: clear.)
                if !splat_order.is_empty() && std::env::var("ARTLUX_VIEW3D_SPLAT_FRINGE").map_or(true, |v| v != "0") { splat_layer.fringe(d, &mut enc, hdr, &df.gb[0], &df.gb[2]); if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.splat.fringe"); } }
                // R3-1: the motion vectors, from the frame's depth (no history after a frame without them: a reset) — made
                // here, after the lighting, so a scan's consolidated depth (G2-2) moves with the camera too.
                if let Some(mo) = motion.as_mut() {
                    if !motion_ran { mo.reset(); }
                    mo.run(d, &gpu.queue, &mut enc, &df.depth, &vp_j, &vp, rsize.0, rsize.1);
                    motion_ran = true;
                }
                {
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("view3d forward"),
                        color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: hdr, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store } })],
                        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &df.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store }), stencil_ops: None }),
                        ..Default::default()
                    });
                    if !splat_order.is_empty() { splat_layer.over(&mut pass); }
                    pass.set_bind_group(0, &cam_bind, &[]);
                    draw_glass(&mut pass, &glass_pipes1, eye);
                    // D5c: with the haze a volume, the additive cones are not drawn (the volume is the beams).
                    let haze_vol = volume_on() && beams_on() && look.haze > 0.0;
                    let pd = &pane_draws[main_k];
                    let rest = PaneDraw { cones: if haze_vol { (0, 0) } else { pd.cones }, ..*pd };
                    draw_rest(&mut pass, (&led_pipe1, &beam_pipe1, &flat_line_pipe1, &label_pipe1, &handle_pipe1, true), &rest);
                }
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.forward"); }
                // D5c — THE HAZE: scattering per cell (the clusters built above list its spots), integrated per column,
                // laid over the frame by its depth.
                // (Not in the traced AO-only view — the frame is the occlusion term, as ao.rs shows it.)
                if volume_on() && beams_on() && look.haze > 0.0 && !(rt_ao_frame && crate::ao::ao_only()) {
                    let (near, far) = (0.03f32, 4000.0f32);
                    let nf = 1.0 / (near - far);
                    let t = (fov_y.to_radians() / 2.0).tan();
                    let aspect_r = rsize.0 as f32 / rsize.1.max(1) as f32;
                    let (rt, upv) = (norm(cross(main.fwd, main.up)), main.up);
                    let vu: Vec<f32> = [eye[0], eye[1], eye[2], 0.0, main.fwd[0], main.fwd[1], main.fwd[2], 0.0,
                        rt[0] * t * aspect_r, rt[1] * t * aspect_r, rt[2] * t * aspect_r, 0.0, upv[0] * t, upv[1] * t, upv[2] * t, 0.0,
                        VOL_NEAR, rp.haze_range, (rp.haze_range / VOL_NEAR).ln(), rp.haze_absorb * look.haze,
                        // k2: B; Q2's frame (the jitter's turn), the beams per pixel on, the points per crossing (DLAA smooths 3; alone 8).
                        rp.haze_scatter * look.haze, rsize.0 as f32, rsize.1 as f32, far * nf, near * far * nf, (haze_frame % 4096) as f32, if beams_px_on() { 1.0 } else { 0.0 },
                        // R2: a photo frame too (the beams' own accumulation averages a still view's frames).
                        if rp.beam_samples > 0 { rp.beam_samples as f32 } else if dlss_want || photo { 3.0 } else { 8.0 }].to_vec();
                    haze_frame = haze_frame.wrapping_add(1);
                    gpu.queue.write_buffer(&vol_buf, 0, &bytes(&vu));
                    {
                        let mut cp = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("haze scatter"), timestamp_writes: None });
                        cp.set_pipeline(&vol_scatter_pipe);
                        cp.set_bind_group(0, &vs_bind, &[]);
                        cp.set_bind_group(3, &light_bind, &[]);
                        cp.dispatch_workgroups(VOL_X.div_ceil(8), VOL_Y.div_ceil(8), VOL_Z);
                    }
                    // B1: the haze's stages timed apart (ARTLUX_ENGINE_STATS=1) — gpu.haze is what is left after them (the apply).
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.haze.grid"); }
                    if beam_tex.as_ref().is_none_or(|b| b.1 != rsize) {
                        beam_tex = Some((d.create_texture(&wgpu::TextureDescriptor { label: Some("haze beams"), size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                            mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
                            usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }).create_view(&Default::default()), rsize));
                    }
                    if beam_acc_size != rsize {
                        let mk = || d.create_texture(&wgpu::TextureDescriptor { label: Some("haze beams accumulated"), size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                            mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
                            usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }).create_view(&Default::default());
                        beam_acc = Some([mk(), mk()]);
                        beam_acc_size = rsize;
                        beam_hist_ok = false;
                    }
                    let bt = &beam_tex.as_ref().expect("made above").0;
                    {
                        // Q2: the heads' beams per pixel (off: a black texture — the grid keeps them).
                        let vb_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("haze beams"), layout: &vb_layout, entries: &[
                            wgpu::BindGroupEntry { binding: 0, resource: vol_buf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&df.depth) },
                            wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(bt) }] });
                        let mut cp = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("haze beams"), timestamp_writes: None });
                        cp.set_pipeline(&vol_beams_pipe);
                        cp.set_bind_group(0, &vb_bind, &[]);
                        cp.set_bind_group(3, &light_bind, &[]);
                        cp.dispatch_workgroups(rsize.0.div_ceil(8), rsize.1.div_ceil(8), 1);
                    }
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.haze.beams"); }
                    // Q2b: resolved over frames (history from the other texture, moved by this frame's motion vectors).
                    let acc = beam_acc.as_ref().expect("made above");
                    let (wr, rd) = (haze_frame as usize % 2, 1 - haze_frame as usize % 2);
                    let mv_view = motion.as_ref().filter(|_| motion_ran).and_then(|m| m.view());
                    // History only from the frame just before (a frame without the haze leaves none) with its vectors.
                    let hist_ok = beam_hist_ok && beam_last.wrapping_add(1) == light_frame && mv_view.is_some() && !motion.as_ref().is_some_and(|m| m.was_reset_frame());
                    // Moving (the camera, a light): BEAM_ALPHA, so nothing trails; still: a running mean (1 / n, down to 0.04) —
                    // the frames drawn after a change all count, and the grain of a few samples a frame averages out.
                    let alpha = (1.0 / (beam_still as f32 + 1.0)).clamp(0.04, (1.0 - rp.beam_smoothing).max(0.04));
                    gpu.queue.write_buffer(&ba_buf, 0, &bytes(&[rsize.0 as f32, rsize.1 as f32, if hist_ok { alpha } else { 1.0 }, 0.0]));
                    {
                        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("beam accum"), layout: &ba_layout, entries: &[
                            wgpu::BindGroupEntry { binding: 0, resource: ba_buf.as_entire_binding() },
                            wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(bt) },
                            wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&acc[rd]) },
                            wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(mv_view.unwrap_or(&no_mv)) },
                            wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::Sampler(&vol_samp) },
                            wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::TextureView(&acc[wr]) }] });
                        let mut cp = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("beam accum"), timestamp_writes: None });
                        cp.set_pipeline(&ba_pipe);
                        cp.set_bind_group(0, &bind, &[]);
                        cp.dispatch_workgroups(rsize.0.div_ceil(8), rsize.1.div_ceil(8), 1);
                    }
                    beam_hist_ok = true;
                    beam_last = light_frame;
                    let bt = &acc[wr];
                    {
                        let mut cp = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("haze integrate"), timestamp_writes: None });
                        cp.set_pipeline(&vol_integrate_pipe);
                        cp.set_bind_group(0, &vi_bind, &[]);
                        cp.dispatch_workgroups(VOL_X.div_ceil(8), VOL_Y.div_ceil(8), 1);
                    }
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.haze.resolve"); }
                    let va_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("haze apply"), layout: &va_layout, entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: vol_buf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&vol_integ) },
                        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&vol_samp) }, wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(&df.depth) },
                        wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::TextureView(bt) }] });
                    // R4-1: with Ray Reconstruction the haze is its transparency layer (cleared, written whole), not over the frame.
                    if rr_frame && haze_layer.as_ref().is_none_or(|l| l.2 != rsize) {
                        let t = d.create_texture(&wgpu::TextureDescriptor { label: Some("rr haze layer"), size: wgpu::Extent3d { width: rsize.0, height: rsize.1, depth_or_array_layers: 1 },
                            mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: crate::post::HDR,
                            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
                        let v = t.create_view(&Default::default());
                        haze_layer = Some((t, v, rsize));
                    }
                    let layer_view = haze_layer.as_ref().filter(|_| rr_frame && rr_haze_layer_on()).map(|l| &l.1);
                    let (target, load) = match layer_view { Some(v) => (v, wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT)), None => (hdr, wgpu::LoadOp::Load) };
                    haze_in_layer = layer_view.is_some();
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("haze apply"),
                        color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: target, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load, store: wgpu::StoreOp::Store } })],
                        ..Default::default() });
                    pass.set_pipeline(if haze_in_layer { &vol_layer_pipe } else { &vol_apply_pipe });
                    pass.set_bind_group(0, &va_bind, &[]);
                    pass.draw(0..3, 0..1);
                    drop(pass);
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.haze"); }
                }
            } else if let Some((msaa, depth)) = targets.as_ref() {
                // G2-3: with a scan in the scene the 4× frame is drawn in TWO passes — the opaque meshes, then (after the
                // splats are drawn into their layer against those meshes' depth, a pane at a time) the layer laid over,
                // tested per sample, its depth written, and the glass and the rest drawn over it — the deferred frame's
                // order (G2-2). Without one, the single pass it always was.
                let scan = !splat_scene.is_empty();
                // One pane's camera, viewport and scissor (the four views) or the frame's own camera (one view).
                let pane_at = |pass: &mut wgpu::RenderPass<'_>, k: usize| {
                    if four {
                        let (x, y, w, h) = panes[k].rect;
                        pass.set_viewport(x as f32, y as f32, w.max(1) as f32, h.max(1) as f32, 0.0, 1.0);
                        pass.set_scissor_rect(x, y, w.max(1), h.max(1));
                        pass.set_bind_group(0, &pane_cam[k].1, &[]);
                    } else { pass.set_bind_group(0, &cam_bind, &[]); }
                };
                let opaque = |pass: &mut wgpu::RenderPass<'_>, k: usize| {
                    pane_at(pass, k);
                    pass.set_pipeline(&mesh_pipes[CULL_NONE]);
                    pass.set_bind_group(2, &no_depth_bind, &[]);
                    pass.set_bind_group(3, &light_bind, &[]);
                    draw_opaque(pass, &house_pipe, &mesh_pipes);
                };
                let after = |pass: &mut wgpu::RenderPass<'_>, k: usize| {
                    pane_at(pass, k);
                    draw_glass(pass, &glass_pipes, if four { panes[k].eye } else { eye });
                    draw_rest(pass, (&led_pipe, &beam_pipe, &flat_line_pipe, &label_pipe, &handle_pipe, false), &pane_draws[k]);
                };
                // D4d — THE FOUR VIEWS: one clear (the pass's), then each pane in its own viewport and scissor, through
                // its own camera — the scene resident once, drawn four times; the titles and rules over all of it.
                let chrome = |pass: &mut wgpu::RenderPass<'_>| if four {
                    pass.set_viewport(0.0, 0.0, rsize.0 as f32, rsize.1 as f32, 0.0, 1.0);
                    pass.set_scissor_rect(0, 0, rsize.0, rsize.1);
                    if let (Some(ub), Some(bind), true) = (&quad_ui_buf, &label_bind, n_quad_ui > 0) {
                        pass.set_pipeline(&overlay_pipe);
                        pass.set_bind_group(1, bind, &[]);
                        pass.set_vertex_buffer(0, ub.slice(..));
                        pass.draw(0..n_quad_ui, 0..1);
                    }
                };
                let n_panes = if four { panes.len() } else { 1 };
                let colour = |load, resolve: bool| Some(wgpu::RenderPassColorAttachment { view: msaa, depth_slice: None, resolve_target: if resolve { post.hdr() } else { None },
                    ops: wgpu::Operations { load, store: if resolve { wgpu::StoreOp::Discard } else { wgpu::StoreOp::Store } } });
                let depth_att = |load| Some(wgpu::RenderPassDepthStencilAttachment { view: depth, depth_ops: Some(wgpu::Operations { load, store: wgpu::StoreOp::Store }), stencil_ops: None });
                let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                    label: Some("view3d"),
                    color_attachments: &[colour(wgpu::LoadOp::Clear(wgpu::Color { r: bg, g: bg, b: bg, a: 1.0 }), !scan)],
                    depth_stencil_attachment: depth_att(wgpu::LoadOp::Clear(1.0)),
                    ..Default::default()
                });
                for k in 0..n_panes {
                    opaque(&mut pass, k);
                    if !scan { after(&mut pass, k); }
                }
                if !scan { chrome(&mut pass); }
                drop(pass);
                if scan {
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.scene.opaque"); }
                    // Each pane's splats: projected and sorted for its camera (far models first, from its eye), drawn into
                    // the layer in its rect, against the meshes' depth resolved to its farthest sample.
                    let ids: Vec<String> = splat_scene.keys().cloned().collect();
                    let model_of = |id: &str| scene.as_ref().and_then(|sc| sc.splats.iter().find(|m| m.id == id)).map(|m| (match drag.as_ref().filter(|d| d.ids.contains(id)) {
                        Some(d) => mul(&d.matrix(), &m.matrix), None => m.matrix }, m.crop)).unwrap_or((IDENT, None));
                    let mut layer_panes: Vec<((u32, u32, u32, u32), [f32; 16], f32)> = Vec::with_capacity(n_panes);
                    // Per pane: the models far first, each with what a FLAT pane's kept order depends on (splat.rs
                    // prepare_slot: the view's rotation, the model's matrix, its crop) — None: sorted every frame.
                    let mut orders: Vec<Vec<(String, Option<Vec<f32>>)>> = Vec::with_capacity(n_panes);
                    for k in 0..n_panes {
                        let p = &panes[if four { k } else { main_k }];
                        // A flat pane's eye stands STANDOFF back: its depths are kept about its target (splat.rs cmin.w).
                        let zoff = if p.zoom.is_some() { STANDOFF } else { 0.0 };
                        let mut v: Vec<(String, f32, Option<Vec<f32>>)> = ids.iter().map(|id| {
                            let (mm, crop) = model_of(id);
                            let (_, sg, _, c) = &splat_scene[id];
                            // (G4-1: Shaded and the four views show a scan as captured — the relit look is the Rendered one.)
                            sg.look.set([1.0, 1.0, 0.0, 0.8]);
                            sg.set_camera_slot(&gpu.queue, k, &p.view_m, &p.proj_m, &mm, crop, p.rect.2.max(1), p.rect.3.max(1), zoff);
                            let w = [mm[0] * c[0] + mm[4] * c[1] + mm[8] * c[2] + mm[12], mm[1] * c[0] + mm[5] * c[1] + mm[9] * c[2] + mm[13], mm[2] * c[0] + mm[6] * c[1] + mm[10] * c[2] + mm[14]];
                            let keep = p.zoom.is_some().then(|| {
                                let (lo, hi) = crop.unwrap_or(([0.0; 3], [0.0; 3]));
                                [0, 1, 2, 4, 5, 6, 8, 9, 10].iter().map(|&i| p.view_m[i]).chain(mm).chain(lo).chain(hi).chain([crop.is_some() as u8 as f32]).collect::<Vec<f32>>()
                            });
                            (id.clone(), (0..3).map(|i| (w[i] - p.eye[i]).powi(2)).sum::<f32>(), keep)
                        }).collect();
                        v.sort_by(|a, b| b.1.total_cmp(&a.1));
                        if k == 0 { let cut: u32 = ids.iter().map(|id| splat_scene[id].1.cut_count(0)).sum(); crate::prof::add("splat.cutK", std::time::Duration::from_secs_f64(cut as f64 * 1e-6)); }
                        orders.push(v.into_iter().map(|x| (x.0, x.2)).collect());
                        layer_panes.push((p.rect, p.proj_m, zoff));
                    }
                    splat_layer.set_panes(&gpu.queue, &layer_panes);
                    splat_layer.target(d, rsize.0, rsize.1);
                    if let Some(zs) = splat_layer.resolve_depth(d, &mut enc, depth, DEPTH, rsize.0, rsize.1).cloned() {
                        if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.splat.resolve"); }
                        for (k, order) in orders.iter().enumerate() {
                            for (id, keep) in order { splat_scene[id].1.prepare_slot(d, &mut enc, k, keep.as_deref()); }
                            if let Some(t) = gt.as_mut() { t.mark(&mut enc, ["gpu.splat.sort0", "gpu.splat.sort1", "gpu.splat.sort2", "gpu.splat.sort3"][k.min(3)]); }
                            let (lt, zt) = splat_layer.target(d, rsize.0, rsize.1);
                            let ops = wgpu::Operations { load: if k == 0 { wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT) } else { wgpu::LoadOp::Load }, store: wgpu::StoreOp::Store };
                            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                                label: Some("view3d splats (forward)"),
                                color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: lt, depth_slice: None, resolve_target: None, ops }),
                                    Some(wgpu::RenderPassColorAttachment { view: zt, depth_slice: None, resolve_target: None, ops })],
                                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &zs, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store }), stencil_ops: None }),
                                ..Default::default()
                            });
                            let (x, y, w, h) = layer_panes[k].0;
                            pass.set_viewport(x as f32, y as f32, w.max(1) as f32, h.max(1) as f32, 0.0, 1.0);
                            pass.set_scissor_rect(x, y, w.max(1), h.max(1));
                            for (id, keep) in order { let (_, sg, pipe, _) = &splat_scene[id]; sg.draw_slot(&mut pass, pipe, k, keep.is_some()); }
                            drop(pass);
                            if let Some(t) = gt.as_mut() { t.mark(&mut enc, ["gpu.splat.draw0", "gpu.splat.draw1", "gpu.splat.draw2", "gpu.splat.draw3"][k.min(3)]); }
                        }
                    }
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.splat"); }
                    let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                        label: Some("view3d after splats"),
                        color_attachments: &[colour(wgpu::LoadOp::Load, true)],
                        depth_stencil_attachment: depth_att(wgpu::LoadOp::Load),
                        ..Default::default()
                    });
                    splat_layer.over_ms(&mut pass);
                    if std::env::var("ARTLUX_VIEW3D_SPLAT_DEPTH").map_or(true, |v| v != "0") { splat_layer.consolidate_ms(&mut pass); }
                    for k in 0..n_panes { after(&mut pass, k); }
                    chrome(&mut pass);
                    drop(pass);
                }
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.scene"); }
            }
            // Rendered: ambient occlusion from the pass's own depth, laid into the frame before the bloom (ao.rs).
            if look.rendered {
                if let (Some(hdr), Some(lit)) = (post.hdr(), post.lit()) {
                    match (deferred, defer.as_ref()) {
                        // D4c: the deferred frame's AO reads the G-buffer's own normals (GB1); the forward one rebuilds them from depth.
                        (true, Some(df)) => {
                            ao1.run(d, &gpu.queue, &mut enc, &df.depth, depth_gen, Some((&df.gb[1], &view_m)), hdr, lit, rsize.0, rsize.1, fov_y, 0.03, 4000.0, rt_ao_frame);
                            if tr_ss {
                                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.ao"); }
                                // T5: the finished frame (real glass is not in it) into the transmission copy, then its mips, each from the
                                // one above — what fs_trans reads behind the glass, blurred by roughness — and the glass drawn over it.
                                // T6 (2026-12-02): AFTER the haze and the AO, over `lit` (hdr · ao), not before them. Copied before the
                                // haze, what lay behind the glass had none and the haze stopped at the depth the glass wrote — every pane
                                // cut a dark window through it (the 4K bench: 102 inside a pane, 162 beside it); drawn before the AO, the
                                // AO read the glass's depth with the G-buffer's normal of what is behind it and darkened everything seen
                                // through it (a lit floor through a clear pane 0.4 × itself). Now what is behind is hazed and AO'd as if
                                // the glass were not there — as the traced path's seen_at — and the glass takes no AO of its own.
                                if let Some(ts) = trans_src.as_ref() {
                                    for mip in 0..ts.2 {
                                        let src = if mip == 0 { lit.clone() } else { ts.0.create_view(&wgpu::TextureViewDescriptor { base_mip_level: mip - 1, mip_level_count: Some(1), ..Default::default() }) };
                                        let dst = ts.0.create_view(&wgpu::TextureViewDescriptor { base_mip_level: mip, mip_level_count: Some(1), ..Default::default() });
                                        let bg = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pl_blit_layout, entries: &[
                                            wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&src) },
                                            wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&gobo_samp) },
                                        ] });
                                        let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("transmission copy"),
                                            color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &dst, depth_slice: None, resolve_target: None,
                                                ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })],
                                            ..Default::default() });
                                        pass.set_pipeline(&emit_mip_pipe);
                                        pass.set_bind_group(0, &bg, &[]);
                                        pass.draw(0..3, 0..1);
                                    }
                                }
                                let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                                    label: Some("view3d transmission"),
                                    color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: lit, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store } })],
                                    depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &df.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store }), stencil_ops: None }),
                                    ..Default::default()
                                });
                                pass.set_bind_group(0, &cam_bind, &[]);
                                draw_trans(&mut pass);
                                drop(pass);
                            }
                        }
                        _ => if let Some((_, depth)) = targets.as_ref() { ao.run(d, &gpu.queue, &mut enc, depth, depth_gen, None, hdr, lit, rsize.0, rsize.1, fov_y, 0.03, 4000.0, false) },
                    }
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, if tr_ss && deferred { "gpu.trans" } else { "gpu.ao" }); }
                }
            }
        }
        // R3-2 — DLSS (dlss.rs), DLAA for now (the render size is the output's): the AO'd HDR frame, its depth and motion
        // vectors in; the scene's encoder ends with them readable and the output writable (the states NGX expects) and is
        // submitted, DLSS runs on its own list on the same queue, and the post chain continues on a new encoder from the
        // output copied back into the frame — no SMAA after it.
        let mut dlss_done = false;
        let mut sr_done = false;
        if dlss_want {
            if let (Some(dl), Some(mode), Some(df), Some(mo), Some(lit_tex)) = (dlss.as_mut(), dlss_mode, defer.as_ref(), motion.as_ref(), post.lit_tex()) {
                if let Some(mv) = mo.texture() {
                    let out_size = osize;   // R3-3: the window's; = rsize for DLAA
                    if dlss_out.as_ref().is_none_or(|o| o.1 != out_size) {
                        dlss_out = Some((d.create_texture(&wgpu::TextureDescriptor { label: Some("dlss output"), size: wgpu::Extent3d { width: out_size.0, height: out_size.1, depth_or_array_layers: 1 },
                            mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
                            usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] }), out_size));
                    }
                    let out = &dlss_out.as_ref().expect("made above").0;
                    let layer = haze_layer.as_ref().filter(|_| haze_in_layer).map(|l| &l.0);
                    let res = |t| wgpu::wgt::TextureTransition { texture: t, selector: None, state: wgpu::wgt::TextureUses::RESOURCE };
                    let mut tr = vec![res(lit_tex), res(&df.depth_tex), res(mv),
                        wgpu::wgt::TextureTransition { texture: out, selector: None, state: wgpu::wgt::TextureUses::STORAGE_READ_WRITE }];
                    // R4-1: Ray Reconstruction's guides readable too.
                    if rr_frame { tr.extend([res(&df.guide_tex[0]), res(&df.guide_tex[1]), res(&df.guide_tex[2]), res(&df.gb_tex[1])]); tr.extend(layer.map(res)); }
                    enc.transition_resources(std::iter::empty(), tr.into_iter());
                    let scene_enc = std::mem::replace(&mut enc, d.create_command_encoder(&Default::default()));
                    gpu.queue.submit([scene_enc.finish()]);
                    let now = std::time::Instant::now();
                    let frame_ms = (now - last_frame_at).as_secs_f32() * 1000.0;
                    let inputs = crate::dlss::Inputs { color: lit_tex, depth: &df.depth_tex, motion: mv, output: out, render: rsize, out: out_size,
                        jitter: jitter_px.unwrap_or([0.0, 0.0]), reset: mo.was_reset_frame() || photo_was, frame_ms,
                        rr: rr_frame.then(|| crate::dlss::RrInputs { diffuse: &df.guide_tex[0], specular: &df.guide_tex[1], normals: &df.gb_tex[1], layer,
                            spec_hit: (refl_frame && spec_hit_on()).then_some(&df.guide_tex[2]),
                            world_to_view: view_m, view_to_clip: proj_m }) };
                    match dl.evaluate(&gpu, mode, &inputs) {
                        Ok(()) => {
                            // DLAA: back into the frame it came from; Super Resolution: into the output-size frame.
                            let dst = if out_size == rsize { Some(lit_tex) } else { post_out.lit_tex() };
                            if let Some(dst) = dst {
                                enc.copy_texture_to_texture(out.as_image_copy(), dst.as_image_copy(), wgpu::Extent3d { width: out_size.0, height: out_size.1, depth_or_array_layers: 1 });
                                dlss_done = true;
                                sr_done = out_size != rsize;
                            }
                        }
                        Err(e) => { eprintln!("artlux-engine: DLSS failed — {e}; the 3D view keeps SMAA"); dlss_failed = true; dlss = None; }
                    }
                    if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.dlss"); }
                }
            }
        }
        last_frame_at = std::time::Instant::now();
        // The last step: bloom + AgX in Rendered, a straight copy in Shaded (post.rs).
        // D1-2: deferred Rendered has no MSAA — the tone-mapped frame goes through SMAA on its way to the window (not after DLSS).
        if sr_done {
            // R3-3: the bloom, the tone map and the copy to the window at the output size, from the upscaled frame.
            post_out.finish(&gpu.queue, &mut enc, &view, true, look.glow, rp.bloom);
            if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.post"); }
        } else {
        match smaa.as_ref().filter(|_| look.rendered && defer.is_some() && !dlss_done).and_then(|sm| sm.ldr().map(|l| (sm, l))) {
            Some((sm, ldr)) => {
                post.finish(&gpu.queue, &mut enc, ldr, true, look.glow, rp.bloom);
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.post"); }
                sm.run(&mut enc, &view);
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.smaa"); }
            }
            None => {
                post.finish(&gpu.queue, &mut enc, &view, look.rendered, look.glow, rp.bloom);
                if let Some(t) = gt.as_mut() { t.mark(&mut enc, "gpu.post"); }
            }
        }
        }
        if let Some(t) = gt.as_mut() { t.end(&mut enc); }
        gpu.queue.submit([enc.finish()]);
        // R3-1: a frame drawn without the deferred path leaves the vectors without history; the probe reads its texel back.
        if !(look.rendered && deferred_on() && !four) { motion_ran = false; }
        if let Some(mo) = motion.as_mut() { mo.after_submit(); }
        if let Some(t) = gt.as_mut() { t.after_submit(d); }
        // D2a-3: the overflow count, when one was copied — mapped, then read a frame or more later, logged on change.
        {
            use std::sync::atomic::Ordering;
            match over_state.load(Ordering::Acquire) {
                1 => {
                    over_state.store(2, Ordering::Release);
                    let st = over_state.clone();
                    over_read.slice(..).map_async(wgpu::MapMode::Read, move |r| st.store(if r.is_ok() { 3 } else { 0 }, Ordering::Release));
                }
                2 => { let _ = d.poll(wgpu::PollType::Poll); }
                3 => {
                    let n = over_read.slice(..).get_mapped_range().map(|v| u32::from_le_bytes([v[0], v[1], v[2], v[3]])).unwrap_or(0);
                    over_read.unmap();
                    over_state.store(0, Ordering::Release);
                    // Logged when it starts and when it ends, and at most every 10 s while it lasts — a moving rig
                    // changes the count every read, and a log line per half-second is noise in a show's log.
                    if (n > 0) != (over_logged > 0) || (n > 0 && over_logged_at.elapsed() >= Duration::from_secs(10)) {
                        over_logged = n;
                        over_logged_at = std::time::Instant::now();
                        if n > 0 { eprintln!("artlux-engine: 3D view lights: {n} cluster(s) reached by more than {CL_MAX} spots — the brightest {CL_MAX} light them ({n_lights} spots lit)"); }
                        else { eprintln!("artlux-engine: 3D view lights: no cluster over {CL_MAX} spots any more ({n_lights} spots lit)"); }
                    }
                }
                _ => {}
            }
        }
        crate::prof::add("v.encode", encode_at.elapsed());
        match (frame, &window, &off, off_tex) {
            (Some(frame), Some(window), _, _) => {
                if let Some((id, path)) = save_now { save_frame(&gpu, &frame.texture, surf_format, id, path); }
                window.pre_present_notify();
                gpu.queue.present(frame);   // wgpu 30: presenting is the queue's, after the submit
                // The window opens hidden (outputs.rs open_view): shown once it has a frame to show — never a white client.
                if !shown { shown = true; window.set_visible(true); }
            }
            // VP3-4: published AFTER the submit above — the runtime's reads queue behind this frame's writes.
            (_, _, Some(o), Some(t)) => {
                off_gen += 1;
                // ARTLUX_VPFULL_DEBUG=<dir>: every published frame saved there as a PNG, with the change-key parts that
                // drew it — what found that a lit white reaches an RGBW LED as W alone (test-engine-vp-full.cjs).
                if let Ok(dir) = std::env::var("ARTLUX_VPFULL_DEBUG") {
                    let moved: Vec<&str> = KEY_PART_NAMES.iter().zip(key_parts.iter().zip(last_parts.iter())).filter(|(_, (a, b))| a != b).map(|(n, _)| *n).collect();
                    eprintln!("artlux-engine: vpfull frame {off_gen}: drawn for {moved:?}");
                    save_frame(&gpu, &t, OFF_FORMAT, off_gen, format!("{dir}/vpfull-{off_gen}.png"));
                }
                *o.out.lock().unwrap() = Some((off_gen, t));
                if !off_said { off_said = true; eprintln!("artlux-engine: VP world (full look) drawn from tracked camera {} ({}×{}, {})", o.cam, size.width, size.height, if rt_on { "ray-traced lighting" } else { "no ray tracing on this GPU" }); }
            }
            _ => {}
        }
        // R2-3: the time since the last present — a photo frame's length, steering its paths a pixel.
        let present_gap = last_present.elapsed();
        last_key = key; last_parts = key_parts; last_present = std::time::Instant::now();
        // R2: a photo frame added a sample; the frame after the last one resets DLSS's history (it saw none of them).
        if photo {
            // R2-3: the paths a pixel the next frame takes, steered to PHOTO_FRAME — a frame that left time to spare (the
            // 60 Hz present waits on its own) takes one more, one past it one fewer; a move still ends it within a frame.
            let took = present_gap;
            if pt_n > 0 { if took < PHOTO_FRAME.mul_f32(0.8) && pt_k < PHOTO_K_MAX { pt_k += 1; } else if took > PHOTO_FRAME.mul_f32(1.2) && pt_k > 1 { pt_k -= 1; } }
            let before = pt_n;
            pt_n = pt_n.saturating_add(pt_k_drawn);
            if before / 32 != pt_n / 32 && pt_n < rp.photo_samples { tell_host(photo_msg("refining", pt_n, rp.photo_samples)); }
            // R2-2: the editor's progress line — every 32 samples, and when the cap is reached.
            if before < rp.photo_samples && pt_n >= rp.photo_samples { tell_host(photo_msg("done", pt_n, rp.photo_samples)); eprintln!("artlux-engine: 3D view photo: {} samples in {:.1} s ({}×{})", rp.photo_samples, photo_at.elapsed().as_secs_f32(), rsize.0, rsize.1); }
        }
        photo_was = photo;
        crate::prof::add("frame", frame_at.elapsed());
        crate::prof::report(stats_name);
    }
}

/// V5: one housing instance per head — its centre (moved by `mv`, a drag in progress) and size, and its colour: the
/// selection ACCENT when the editor has it selected (E4b; FixtureBodies' #27b6c4, linear), else the housing grey.
const HOUSE_BYTES: u64 = (HOUSE_FLOATS * 4) as u64;
const HOUSE_FLOATS: usize = 20;
const HOUSE_SIZE: f32 = 0.3;
/// MoverBodies' colours, linear (three's Color('#232323') etc. in the working space): base, yoke, head.
const BASE_COL: [f32; 3] = [0.0168, 0.0168, 0.0168];
const YOKE_COL: [f32; 3] = [0.0273, 0.0273, 0.0273];
const HEAD_COL: [f32; 3] = [0.0116, 0.0116, 0.0116];
/// The housings' instances for one frame (MoverBodies' useFrame): every resolved head's base, yoke and barrel head —
/// pan turning the yoke about the fixture's up, tilt the head about the yoke's right, pivoting at the yoke's top — the
/// base in the accent when selected, the head carrying the light's own colour × intensity (15 % of the way to the
/// head grey: never quite black). A head with no body (an unresolved profile) is a 0.3 m grey box. Bases and yokes
/// first (drawn with the box), then the heads (the barrel): (instances, boxes, heads).
fn house_insts(lights: &[LightFix], states: &HashMap<String, crate::lightpack::Beam>, selected: &std::collections::HashSet<String>) -> (Vec<f32>, u32, u32) {
    use crate::beams::{compose, qaxis, qmul, qrot};
    let deg = std::f32::consts::PI / 180.0;
    let (mut boxes, mut heads) = (Vec::new(), Vec::new());
    let accent = [ACCENT[0], ACCENT[1], ACCENT[2]];
    let put = |v: &mut Vec<f32>, m: [f32; 16], c: [f32; 3], part: f32| { v.extend_from_slice(&m); v.extend_from_slice(&[c[0], c[1], c[2], part]); };
    for l in lights {
        let sel = selected.contains(&l.id);
        match (&l.body, &l.beam) {
            (Some(b), Some(bf)) => {
                let st = states.get(&l.id);
                let (pan, tilt) = st.map_or((bf.pan_mid, bf.tilt_mid), |s| (s.pan as f32, s.tilt as f32));
                let q = bf.q;
                let yq = qmul(q, qaxis([0.0, 1.0, 0.0], (pan - bf.pan_mid) * deg));
                let hq = qmul(yq, qaxis([1.0, 0.0, 0.0], (tilt - bf.tilt_mid) * deg));
                put(&mut boxes, compose(b.root, q, b.base), if sel { accent } else { BASE_COL }, 0.0);
                put(&mut boxes, compose(add(b.root, qrot(q, [0.0, b.yoke_y, 0.0])), yq, b.yoke), YOKE_COL, 1.0);
                let lit = st.map_or(HEAD_COL, |s| { let k = s.intensity as f32; [s.r as f32 * k, s.g as f32 * k, s.b as f32 * k] });
                let col = [0, 1, 2].map(|i| lit[i] + (HEAD_COL[i] - lit[i]) * 0.15);
                put(&mut heads, compose(add(b.root, qrot(q, [0.0, b.head_y, 0.0])), hq, b.head), col, 2.0);
            }
            _ => put(&mut boxes, compose(l.pos, [0.0, 0.0, 0.0, 1.0], [HOUSE_SIZE; 3]), if sel { accent } else { [0.16, 0.16, 0.17] }, 0.0),
        }
    }
    let (nb, nh) = ((boxes.len() / HOUSE_FLOATS) as u32, (heads.len() / HOUSE_FLOATS) as u32);
    boxes.extend_from_slice(&heads);
    (boxes, nb, nh)
}

/// The inverse of a column-major 4 × 4 (cofactors), or the identity for a singular one.
pub(crate) fn invert(m: &[f32; 16]) -> [f32; 16] {
    let a: Vec<f64> = m.iter().map(|&x| x as f64).collect();
    let mut inv = [0f64; 16];
    inv[0] = a[5]*a[10]*a[15] - a[5]*a[11]*a[14] - a[9]*a[6]*a[15] + a[9]*a[7]*a[14] + a[13]*a[6]*a[11] - a[13]*a[7]*a[10];
    inv[4] = -a[4]*a[10]*a[15] + a[4]*a[11]*a[14] + a[8]*a[6]*a[15] - a[8]*a[7]*a[14] - a[12]*a[6]*a[11] + a[12]*a[7]*a[10];
    inv[8] = a[4]*a[9]*a[15] - a[4]*a[11]*a[13] - a[8]*a[5]*a[15] + a[8]*a[7]*a[13] + a[12]*a[5]*a[11] - a[12]*a[7]*a[9];
    inv[12] = -a[4]*a[9]*a[14] + a[4]*a[10]*a[13] + a[8]*a[5]*a[14] - a[8]*a[6]*a[13] - a[12]*a[5]*a[10] + a[12]*a[6]*a[9];
    inv[1] = -a[1]*a[10]*a[15] + a[1]*a[11]*a[14] + a[9]*a[2]*a[15] - a[9]*a[3]*a[14] - a[13]*a[2]*a[11] + a[13]*a[3]*a[10];
    inv[5] = a[0]*a[10]*a[15] - a[0]*a[11]*a[14] - a[8]*a[2]*a[15] + a[8]*a[3]*a[14] + a[12]*a[2]*a[11] - a[12]*a[3]*a[10];
    inv[9] = -a[0]*a[9]*a[15] + a[0]*a[11]*a[13] + a[8]*a[1]*a[15] - a[8]*a[3]*a[13] - a[12]*a[1]*a[11] + a[12]*a[3]*a[9];
    inv[13] = a[0]*a[9]*a[14] - a[0]*a[10]*a[13] - a[8]*a[1]*a[14] + a[8]*a[2]*a[13] + a[12]*a[1]*a[10] - a[12]*a[2]*a[9];
    inv[2] = a[1]*a[6]*a[15] - a[1]*a[7]*a[14] - a[5]*a[2]*a[15] + a[5]*a[3]*a[14] + a[13]*a[2]*a[7] - a[13]*a[3]*a[6];
    inv[6] = -a[0]*a[6]*a[15] + a[0]*a[7]*a[14] + a[4]*a[2]*a[15] - a[4]*a[3]*a[14] - a[12]*a[2]*a[7] + a[12]*a[3]*a[6];
    inv[10] = a[0]*a[5]*a[15] - a[0]*a[7]*a[13] - a[4]*a[1]*a[15] + a[4]*a[3]*a[13] + a[12]*a[1]*a[7] - a[12]*a[3]*a[5];
    inv[14] = -a[0]*a[5]*a[14] + a[0]*a[6]*a[13] + a[4]*a[1]*a[14] - a[4]*a[2]*a[13] - a[12]*a[1]*a[6] + a[12]*a[2]*a[5];
    inv[3] = -a[1]*a[6]*a[11] + a[1]*a[7]*a[10] + a[5]*a[2]*a[11] - a[5]*a[3]*a[10] - a[9]*a[2]*a[7] + a[9]*a[3]*a[6];
    inv[7] = a[0]*a[6]*a[11] - a[0]*a[7]*a[10] - a[4]*a[2]*a[11] + a[4]*a[3]*a[10] + a[8]*a[2]*a[7] - a[8]*a[3]*a[6];
    inv[11] = -a[0]*a[5]*a[11] + a[0]*a[7]*a[9] + a[4]*a[1]*a[11] - a[4]*a[3]*a[9] - a[8]*a[1]*a[7] + a[8]*a[3]*a[5];
    inv[15] = a[0]*a[5]*a[10] - a[0]*a[6]*a[9] - a[4]*a[1]*a[10] + a[4]*a[2]*a[9] + a[8]*a[1]*a[6] - a[8]*a[2]*a[5];
    let det = a[0] * inv[0] + a[1] * inv[4] + a[2] * inv[8] + a[3] * inv[12];
    if det.abs() < 1e-30 { return IDENT; }
    let mut out = [0f32; 16];
    for i in 0..16 { out[i] = (inv[i] / det) as f32; }
    out
}

fn buf_init(gpu: &Gpu, label: &str, data: &[u8], usage: wgpu::BufferUsages) -> wgpu::Buffer {
    let size = (data.len().max(4) as u64 + 3) & !3;
    let b = gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size, usage: usage | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let mut padded = data.to_vec(); padded.resize(size as usize, 0);
    gpu.queue.write_buffer(&b, 0, &padded);
    b
}

fn tex_rgba(gpu: &Gpu, w: u32, h: u32, px: &[u8]) -> wgpu::Texture {
    let t = gpu.device.create_texture(&wgpu::TextureDescriptor { label: Some("view3d tex"), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 },
        mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm,
        usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
    gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &t, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All }, px,
        wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w * 4), rows_per_image: Some(h) }, wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
    t
}

#[cfg(test)]
mod webp_tests {
    /// P3: a texture whose only image is EXT_texture_webp's (three's example models), the extension REQUIRED — the file
    /// loads and the image decodes to its pixels.
    #[test]
    fn a_webp_only_texture_loads() {
        use base64::Engine;
        let px: Vec<u8> = vec![255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255];
        let mut webp = Vec::new();
        image::codecs::webp::WebPEncoder::new_lossless(&mut webp).encode(&px, 2, 2, image::ExtendedColorType::Rgba8).unwrap();
        let pos: Vec<u8> = [0f32, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0].iter().flat_map(|f| f.to_le_bytes()).collect();
        let b64 = |b: &[u8]| base64::engine::general_purpose::STANDARD.encode(b);
        let json = serde_json::json!({
            "asset": { "version": "2.0" }, "extensionsUsed": ["EXT_texture_webp"], "extensionsRequired": ["EXT_texture_webp"],
            "scene": 0, "scenes": [{ "nodes": [0] }], "nodes": [{ "mesh": 0 }],
            "meshes": [{ "primitives": [{ "attributes": { "POSITION": 0 }, "material": 0 }] }],
            "materials": [{ "pbrMetallicRoughness": { "baseColorTexture": { "index": 0 } } }],
            "textures": [{ "extensions": { "EXT_texture_webp": { "source": 0 } } }],
            "images": [{ "uri": format!("data:image/webp;base64,{}", b64(&webp)) }],
            "buffers": [{ "byteLength": 36, "uri": format!("data:application/octet-stream;base64,{}", b64(&pos)) }],
            "bufferViews": [{ "buffer": 0, "byteLength": 36 }],
            "accessors": [{ "bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0, 0, 0], "max": [1, 1, 0] }],
        });
        let f = std::env::temp_dir().join(format!("artlux-webp-{}.gltf", std::process::id()));
        std::fs::write(&f, serde_json::to_vec(&json).unwrap()).unwrap();
        let g = super::load_glb(f.to_str().unwrap());
        let _ = std::fs::remove_file(&f);
        let g = g.expect("a webp-only glTF loads");
        assert_eq!(g.images.len(), 1);
        assert_eq!((g.images[0].0, g.images[0].1), (2, 2));
        assert_eq!(g.images[0].2, px, "the webp's pixels");
        assert_eq!(g.prims.len(), 1);
        assert_eq!(g.prims[0].image, Some(0), "the material's base map is the webp image");
    }
}
#[cfg(test)]
mod pick_tests {
    use super::*;
    fn scene() -> Scene {
        Scene {
            splats: Vec::new(), handles: Vec::new(),
            models: Vec::new(),
            // A strip along X at y = 2, z = 0, and a light housing in front of it (nearer the camera at +Z).
            leds: vec![LedFix { id: "strip".into(), pos: (0..10).flat_map(|i| [i as f32 * 0.1 - 0.5, 2.0, 0.0]).collect() }],
            lights: vec![LightFix { id: "head".into(), pos: [0.2, 2.0, 2.0], beam: None, body: None }],
            lines: Vec::new(), look: BeamLook::default(), grid: GridLook::default(), gizmo: None, selected_model: None, quad: false,
        }
    }
    #[test]
    fn a_click_picks_the_nearest_body() {
        let sc = scene();
        let cam = Cam::from_pose([0.0, 2.0, 10.0], [0.0, 2.0, 0.0], 50.0);
        let (w, h) = (1000.0, 600.0);
        let px = 2.0 * (25f32).to_radians().tan() / h;
        // Through the middle: the strip (the housing sits 0.2 m to the right).
        let (o, d) = cam.ray(500.0, 300.0, w, h);
        assert_eq!(pick(&sc, o, d, px).as_deref(), Some("strip"));
        // Aimed at the housing: it is NEARER than the strip behind it, so it wins.
        let (o, d) = (cam.eye(), norm(sub([0.2, 2.0, 2.0], cam.eye())));
        assert_eq!(pick(&sc, o, d, px).as_deref(), Some("head"));
        // Well above both: nothing.
        let (o, d) = cam.ray(500.0, 40.0, w, h);
        assert_eq!(pick(&sc, o, d, px), None);
    }
    #[test]
    fn the_ray_under_the_centre_is_the_view_axis() {
        let cam = Cam::from_pose([3.0, 4.0, 5.0], [0.0, 1.0, 0.0], 40.0);
        let (o, d) = cam.ray(400.0, 300.0, 800.0, 600.0);
        let f = norm(sub([0.0, 1.0, 0.0], cam.eye()));
        assert!(len(sub(o, cam.eye())) < 1e-5 && len(sub(d, f)) < 1e-5);
    }
}

#[cfg(test)]
mod place_tests {
    use super::*;

    /// KC4: a talent card stands on its feet at the model's position, is the model's scale tall and its picture's
    /// cropped aspect wide, faces the eye about the vertical (never tilting), and crops through the base map's transform.
    #[test]
    fn a_talent_card_stands_on_its_feet_and_faces_the_camera() {
        // The model: at (2, 0.5, -1), scale 1.8, turned 30° (ignored when it faces the camera).
        let (sn, cs) = (30f32.to_radians().sin(), 30f32.to_radians().cos());
        let m = [cs * 1.8, 0., -sn * 1.8, 0., 0., 1.8, 0., 0., sn * 1.8, 0., cs * 1.8, 0., 2.0, 0.5, -1.0, 1.0];
        let c = Card { crop: [0.25, 0.25, 0.0, 0.1], face: true };
        let eye = [2.0, 5.0, 4.0];   // in front (+z) and above: the card must not tilt up to it
        let (q, xf) = card_matrix(&m, &c, 16.0 / 9.0, eye);
        let at = |u: f32, v: f32| [q[0] * u + q[4] * v + q[12], q[1] * u + q[5] * v + q[13], q[2] * u + q[6] * v + q[14]];
        let feet = at(0.0, -0.5);
        assert!((feet[0] - 2.0).abs() < 1e-5 && (feet[1] - 0.5).abs() < 1e-5 && (feet[2] + 1.0).abs() < 1e-5, "feet {feet:?}");
        let top = at(0.0, 0.5);
        assert!((top[1] - 2.3).abs() < 1e-4 && (top[0] - 2.0).abs() < 1e-5, "height / upright {top:?}");
        let width = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt();
        assert!((width - 1.8 * (16.0 / 9.0) * 0.5 / 0.9).abs() < 1e-4, "width {width}");
        assert!(q[8].abs() < 1e-5 && (q[10] - 1.0).abs() < 1e-5 && q[9] == 0.0, "faces +z toward the eye, level: {:?}", &q[8..11]);
        assert_eq!(xf, [0.5, 0.0, 0.25, 0.0, 0.9, 0.0]);
        // Fixed: the model's own orientation (the 30° turn) is kept.
        let (q2, _) = card_matrix(&m, &Card { face: false, ..c }, 16.0 / 9.0, eye);
        assert!((q2[8] - sn).abs() < 1e-5 && (q2[10] - cs).abs() < 1e-5, "fixed keeps the turn: {:?}", &q2[8..11]);
    }
    #[test]
    fn a_saved_place_is_used_only_while_its_screen_exists() {
        let two = [(0, 0, 2560, 1440), (2560, 0, 1920, 1080)];
        let on_second = Place { x: 2700, y: 100, w: 1280, h: 760, max: false };
        assert!(on_second.on_screen(&two));
        assert!(!on_second.on_screen(&two[..1]), "the second screen unplugged: back to the default");
        // Mostly off the left edge, but its title strip's middle still on screen: kept.
        assert!(Place { x: -500, y: 10, w: 1280, h: 760, max: false }.on_screen(&two[..1]));
        // Its title bar above every screen: not grabbable.
        assert!(!Place { x: 100, y: -300, w: 1280, h: 760, max: false }.on_screen(&two));
        let back = Place::from_json(&serde_json::from_str(&on_second.to_json()).unwrap()).unwrap();
        assert_eq!(back, on_second);
        assert!(Place::from_json(&serde_json::json!({"x": 0, "y": 0, "w": 10, "h": 10})).is_none(), "a degenerate size is refused");
    }
}

#[cfg(test)]
mod model_pick_tests {
    use super::*;
    #[test]
    fn a_fixture_on_a_screen_wins_and_the_screen_alone_is_picked() {
        // A 4 × 2 m screen facing +Z at z = 0, an LED strip mounted 2 cm in front of it.
        let screen = Model { id: "scr".into(), kind: ModelKind::Plane { surface: None, w: 4.0, h: 2.0, cutout: false, card: None }, matrix: [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 1., 0., 1.], content: None };
        let sc = Scene { splats: Vec::new(), handles: Vec::new(),
            models: vec![screen],
            leds: vec![LedFix { id: "strip".into(), pos: (0..10).flat_map(|i| [i as f32 * 0.2 - 1.0, 1.0, 0.02]).collect() }],
            lights: Vec::new(), lines: Vec::new(), look: BeamLook::default(), grid: GridLook::default(), gizmo: None, selected_model: None, quad: false,
        };
        let meshes = HashMap::new();
        let px = 0.001;
        let eye = [0.0, 1.0, 8.0];
        let toward = |p: [f32; 3]| norm(sub(p, eye));
        // Through the strip: the fixture, though the screen is hit too.
        assert_eq!(pick_any(&sc, &meshes, eye, toward([0.3, 1.0, 0.0]), px), Some(Picked::Fixture("strip".into())));
        // The screen above the strip: the model.
        assert_eq!(pick_any(&sc, &meshes, eye, toward([0.3, 1.7, 0.0]), px), Some(Picked::Model("scr".into())));
        // Past its edge: nothing.
        assert_eq!(pick_any(&sc, &meshes, eye, toward([2.5, 1.7, 0.0]), px), None);
        let (lo, hi) = model_bounds(&sc.models[0], &meshes, [0.0, 0.0, 10.0]).unwrap();
        assert_eq!((lo, hi), ([-2.0, 0.0, 0.0], [2.0, 2.0, 0.0]));
    }
}
#[cfg(test)]
mod shader_tests {
    // Every 3D-view shader module through naga's WGSL front, its validator and its HLSL back — what the engine does at
    // pipeline creation on DX12, where a type the HLSL writer cannot name PANICS the view's thread (Q2-4 hit one: the
    // view came up white). With and without rays (`enable wgpu_ray_query;` and the TLAS, or the stubs).
    fn hlsl(name: &str, src: &str) {
        eprintln!("shader: {name}");
        let module = naga::front::wgsl::parse_str(src).unwrap_or_else(|e| panic!("{name}: {}", e.emit_to_string(src)));
        let info = naga::valid::Validator::new(naga::valid::ValidationFlags::all(), naga::valid::Capabilities::all())
            .validate(&module).unwrap_or_else(|e| panic!("{name}: {e:?}"));
        let options = naga::back::hlsl::Options { shader_model: naga::back::hlsl::ShaderModel::V6_5, ..Default::default() };
        let pipeline = naga::back::hlsl::PipelineOptions { entry_point: None };
        let mut out = String::new();
        naga::back::hlsl::Writer::new(&mut out, &options, &pipeline).write(&module, &info, None).unwrap_or_else(|e| panic!("{name}: {e:?}"));
    }
    #[test]
    fn every_view3d_module_writes_hlsl() {
        for rt in [false, true] {
            hlsl(&format!("scene rt={rt}"), &super::scene_wgsl(rt));
            hlsl(&format!("deferred rt={rt}"), &super::deferred_wgsl(rt));
            hlsl(&format!("volume rt={rt}"), &super::volume_wgsl(rt));
        }
        hlsl("volume integrate", super::VOLUME_INTEGRATE_WGSL);
        hlsl("volume apply", super::VOLUME_APPLY_WGSL);
        hlsl("beam accum", super::BEAM_ACCUM_WGSL);
        hlsl("cluster", &super::cluster_cs_wgsl());
        hlsl("picture light blit", super::EMIT_BLIT_WGSL);
    }
    /// P2 spike: a bindless texture array, indexed non-uniformly per ray hit, beside inline ray queries.
    #[test]
    fn bindless_beside_ray_queries_writes_hlsl() {
        hlsl("bindless spike", r#"
enable wgpu_ray_query;
enable wgpu_binding_array;
@group(0) @binding(0) var acc: acceleration_structure;
@group(0) @binding(1) var mats: binding_array<texture_2d<f32>, 256>;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var<storage, read> idx: array<u32>;
@fragment fn fs(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
  var rq: ray_query;
  rayQueryInitialize(&rq, acc, RayDesc(0u, 0xFFu, 0.0, 100.0, vec3<f32>(0.0), vec3<f32>(0.0, 0.0, 1.0)));
  while (rayQueryProceed(&rq)) { }
  let h = rayQueryGetCommittedIntersection(&rq);
  let k = idx[h.instance_custom_data];
  return textureSampleLevel(mats[k], smp, h.barycentrics, 2.0);
}
"#);
    }
}

#[cfg(test)]
mod render_settings_tests {
    use super::Render;
    /// The project's render settings: absent ⇒ the engine's own defaults; out of range ⇒ clamped; a switch off stays off.
    #[test]
    fn absent_is_the_default_and_values_are_clamped() {
        assert_eq!(Render::parse(&serde_json::json!({})), Render::default());
        assert_eq!(Render::parse(&serde_json::Value::Null), Render::default());
        let r = Render::parse(&serde_json::json!({ "hazeScatter": 99.0, "exposure": 0.0, "photoSamples": 5, "bounce": false, "bloomRadius": 0.25 }));
        assert_eq!(r.haze_scatter, 10.0);
        assert_eq!(r.bloom.exposure, 0.05);
        assert_eq!(r.photo_samples, 16);
        assert!(!r.bounce && r.shadows);
        assert_eq!(r.bloom.radius, 0.25);
    }
}

