//! VP-K K3 (plans/vp-keyer.md §2 item 2) — LEARN THE SCREEN: the empty green screen, measured by the tracked camera and
//! kept in the screen's OWN texture space, so the keyer knows the real screen colour behind every pixel — behind the
//! actor too — from any camera position. No other keyer can do this: it needs the camera's pose and the screen's shape.
//!
//! LEARNING (the operator walks the camera over the empty set for half a minute). Each new camera frame:
//!   1. DISTANCE: the screen meshes are drawn from the camera into a distance map (R16Float, metres from the eye) — the
//!      part of the screen that is actually visible from here (a cyc's floor hides behind its own curve);
//!   2. GATHER: every mesh is drawn IN ITS OWN UV LAYOUT into its layer of the atlas; each texel projects its world
//!      position through the camera, and when it is in frame, visible (its distance matches the map) and the pixel there
//!      is green (a passing person or a light stand is not learned), the texel's RUNNING MEAN and M2 (Welford) take
//!      the pixel — one sample per texel per frame, no atomics. The count is capped, so a long learn keeps adapting.
//! SHOOTING: the meshes are drawn from the live camera sampling the atlas → per pixel the learned screen colour, its
//! variance (the screen's noise there, measured) and a coverage weight (0 where nothing was learned) — what keyer.rs
//! compares the live picture with.
//!
//! Coordinates: the tracker's (trackin.rs): view and projection column-major, GL clip; drawn here with wgpu's y-up NDC so
//! the output raster is TOP-DOWN like the camera picture (no flip pass). A mesh's vertex buffer is calib3d's: 32 bytes —
//! position, normal, UV (location 0, 1, 2).

// ── status (the 30 Hz vpPose report carries it, as `learn` — plate.rs's pattern) ──────────────────────────────────
static STATUS: std::sync::Mutex<std::collections::BTreeMap<String, serde_json::Value>> = std::sync::Mutex::new(std::collections::BTreeMap::new());
pub fn set_status(sid: &str, v: serde_json::Value) { STATUS.lock().unwrap().insert(sid.to_string(), v); }
pub fn forget(sid: &str) { STATUS.lock().unwrap().remove(sid); }
pub fn status_json() -> serde_json::Value { serde_json::Value::Array(STATUS.lock().unwrap().values().cloned().collect()) }
pub fn on() -> bool { !STATUS.lock().unwrap().is_empty() || !ASSIST.lock().unwrap().is_empty() }

// K4 — the AI assist's line per Key (on, the last mask's age in ms, masks received) — `assist` in the vpPose report.
static ASSIST: std::sync::Mutex<std::collections::BTreeMap<String, serde_json::Value>> = std::sync::Mutex::new(std::collections::BTreeMap::new());
/// The Key's assist line (None = assist off: removed). K4-2: `source` = "engine" (ONNX Runtime in this process) or "app".
pub fn set_assist(sid: &str, line: Option<serde_json::Value>) {
    let mut a = ASSIST.lock().unwrap();
    match line { None => { a.remove(sid); } Some(mut v) => { v["surface"] = sid.into(); a.insert(sid.to_string(), v); } }
}
pub fn assist_json() -> serde_json::Value { serde_json::Value::Array(ASSIST.lock().unwrap().values().cloned().collect()) }

/// One screen mesh as drawn: calib3d's buffers, its world matrix (column-major), and its atlas layer.
pub struct Mesh { pub vb: wgpu::Buffer, pub ib: wgpu::Buffer, pub n: u32, pub world: [f32; 16], pub layer: u32 }

/// The camera of a frame: view-projection (GL clip, column-major) and view (for distances).
#[derive(Clone, Copy)]
pub struct Cam { pub vp: [f32; 16], pub view: [f32; 16] }

const COMMON: &str = r#"
struct C { vp: mat4x4<f32>, view: mat4x4<f32>, size: vec4<f32> };      // size: plate w, h, atlas n, count cap
struct M { world: mat4x4<f32>, layer: vec4<u32> };
@group(0) @binding(0) var<uniform> cam: C;
@group(1) @binding(0) var<uniform> obj: M;
struct In { @location(0) p: vec3<f32>, @location(1) nrm: vec3<f32>, @location(2) uv: vec2<f32> };
fn clip(world: vec4<f32>) -> vec4<f32> { let c = cam.vp * world; return vec4<f32>(c.x, c.y, (c.z + c.w) * 0.5, c.w); }
"#;

/// The distance map: metres from the eye, per pixel, of the nearest screen surface.
const DIST: &str = r#"
// The VIEW-SPACE POSITION is interpolated and its length taken per pixel — interpolating the distance itself is wrong
// across a big triangle (distance is not linear over a plane: a 4 m wall in two triangles read ~9 % long in its middle,
// and the visibility test then refused nearly every texel).
struct O { @builtin(position) pos: vec4<f32>, @location(0) v: vec3<f32> };
@vertex fn vs(i: In) -> O {
    let w = obj.world * vec4<f32>(i.p, 1.0);
    var o: O; o.pos = clip(w); o.v = (cam.view * w).xyz; return o;
}
@fragment fn fs(o: O) -> @location(0) vec4<f32> { return vec4<f32>(length(o.v), 0.0, 0.0, 1.0); }
"#;

/// The gather: each texel of a mesh's UV layout, updated from the camera frame (Welford).
const GATHER: &str = r#"
@group(2) @binding(0) var plate: texture_2d<f32>;
@group(2) @binding(1) var smp: sampler;
@group(2) @binding(2) var dist: texture_2d<f32>;
@group(2) @binding(3) var mean0: texture_2d_array<f32>;
@group(2) @binding(4) var m20: texture_2d_array<f32>;
struct O { @builtin(position) pos: vec4<f32>, @location(0) w: vec3<f32> };
struct F { @location(0) mean: vec4<f32>, @location(1) m2: vec4<f32> };
@vertex fn vs(i: In) -> O {
    var o: O;
    o.pos = vec4<f32>(i.uv.x * 2.0 - 1.0, 1.0 - i.uv.y * 2.0, 0.5, 1.0);   // the texel of this point in the atlas
    o.w = (obj.world * vec4<f32>(i.p, 1.0)).xyz;
    return o;
}
@fragment fn fs(o: O) -> F {
    let t = vec2<i32>(o.pos.xy);
    let l = i32(obj.layer.x);
    let mean = textureLoad(mean0, t, l, 0);
    let m2 = textureLoad(m20, t, l, 0);
    var f: F; f.mean = mean; f.m2 = m2;
    let c = cam.vp * vec4<f32>(o.w, 1.0);
    if (c.w <= 1e-4) { return f; }
    let uv = vec2<f32>(c.x / c.w * 0.5 + 0.5, 0.5 - c.y / c.w * 0.5);
    if (any(uv < vec2<f32>(0.002)) || any(uv > vec2<f32>(0.998))) { return f; }
    // Visible from here: its distance from the eye is the distance map's (2 %: the map is half-precision and bilinear).
    let d = length((cam.view * vec4<f32>(o.w, 1.0)).xyz);
    let dm = textureSampleLevel(dist, smp, uv, 0.0).r;
    if (abs(d - dm) > 0.02 * d + 0.01) { return f; }
    let x = textureSampleLevel(plate, smp, uv, 0.0).rgb;
    // Only green is learned: a pixel whose green dominance, for its brightness, is a screen's (keyer.rs CONF's measure).
    if ((x.g - max(x.r, x.b)) / max(x.g, 1e-3) < 0.35 || x.g < 0.03) { return f; }
    // Welford; at the count cap the oldest weight decays (an exponential window: a long learn keeps adapting).
    let full = mean.a >= cam.size.w;
    let n = select(mean.a + 1.0, cam.size.w, full);
    let delta = x - mean.rgb;
    let nm = mean.rgb + delta / n;
    f.mean = vec4<f32>(nm, n);
    f.m2 = vec4<f32>(select(m2.rgb, m2.rgb * ((n - 1.0) / n), full) + delta * (x - nm), 1.0);
    return f;
}
"#;

/// The shoot: the learned screen from the camera — colour + coverage, and variance.
const SHOOT: &str = r#"
@group(2) @binding(0) var mean: texture_2d_array<f32>;
@group(2) @binding(1) var m2: texture_2d_array<f32>;
@group(2) @binding(2) var smp: sampler;
struct O { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
struct F { @location(0) screen: vec4<f32>, @location(1) var_: vec4<f32> };
@vertex fn vs(i: In) -> O { var o: O; o.pos = clip(obj.world * vec4<f32>(i.p, 1.0)); o.uv = i.uv; return o; }
@fragment fn fs(o: O) -> F {
    let l = i32(obj.layer.x);
    let m = textureSampleLevel(mean, smp, o.uv, l, 0.0);
    let q = textureSampleLevel(m2, smp, o.uv, l, 0.0);
    var f: F;
    // Coverage: ramps in over the first samples (a texel seen once is a guess, seen eight times a measurement).
    f.screen = vec4<f32>(m.rgb, clamp(m.a / 8.0, 0.0, 1.0));
    f.var_ = vec4<f32>(q.rgb / max(m.a - 1.0, 1.0), 1.0);
    return f;
}
"#;

pub struct Learner {
    pub n: u32,
    pub layers: u32,
    mean: [wgpu::Texture; 2],
    m2: [wgpu::Texture; 2],
    cur: usize,
    dist: wgpu::RenderPipeline,
    gather: wgpu::RenderPipeline,
    shoot: wgpu::RenderPipeline,
    smp: wgpu::Sampler,
    pub frames: u64,
    pub cap: f32,
}

fn atlas(d: &wgpu::Device, n: u32, layers: u32, label: &str) -> wgpu::Texture {
    d.create_texture(&wgpu::TextureDescriptor {
        label: Some(label), size: wgpu::Extent3d { width: n, height: n, depth_or_array_layers: layers.max(1) }, mip_level_count: 1, sample_count: 1,
        dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC | wgpu::TextureUsages::COPY_DST, view_formats: &[],
    })
}
fn target(d: &wgpu::Device, w: u32, h: u32, f: wgpu::TextureFormat, label: &str) -> wgpu::Texture {
    d.create_texture(&wgpu::TextureDescriptor {
        label: Some(label), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
        dimension: wgpu::TextureDimension::D2, format: f,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[],
    })
}
fn layer_view(t: &wgpu::Texture, l: u32) -> wgpu::TextureView {
    t.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2), base_array_layer: l, array_layer_count: Some(1), ..Default::default() })
}
fn array_view(t: &wgpu::Texture) -> wgpu::TextureView { t.create_view(&wgpu::TextureViewDescriptor { dimension: Some(wgpu::TextureViewDimension::D2Array), ..Default::default() }) }

/// f32 → IEEE half (round to nearest; finite values in the normal range and zero — what the tests write).
pub fn f16_bits(x: f32) -> u16 {
    let b = x.to_bits();
    let sign = ((b >> 16) & 0x8000) as u16;
    let exp = ((b >> 23) & 0xff) as i32 - 127 + 15;
    if x == 0.0 || exp <= 0 { return sign; }
    if exp >= 31 { return sign | 0x7c00; }
    let mant = b & 0x7f_ffff;
    let r = ((exp as u32) << 10) | (mant >> 13);
    sign | (r + ((mant >> 12) & 1)) as u16
}

fn mat_bytes(m: &[f32; 16]) -> Vec<u8> { m.iter().flat_map(|x| x.to_le_bytes()).collect() }

impl Learner {
    /// A learner for `layers` screen meshes, each with an `n × n` texel layout (512: ~1 cm a texel on a 5 m wall).
    pub fn new(gpu: &crate::Gpu, n: u32, layers: u32) -> Learner {
        let d = &gpu.device;
        let vb = wgpu::VertexBufferLayout { array_stride: 32, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x2] };
        let pipe = |label: &str, src: String, targets: &[Option<wgpu::ColorTargetState>], depth: bool| {
            let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some(label), source: wgpu::ShaderSource::Wgsl(src.into()) });
            d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(label), layout: None,
                vertex: wgpu::VertexState { module: &m, entry_point: Some("vs"), buffers: &[Some(vb.clone())], compilation_options: Default::default() },
                fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs"), targets, compilation_options: Default::default() }),
                primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
                depth_stencil: depth.then(|| wgpu::DepthStencilState { format: wgpu::TextureFormat::Depth32Float, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
                multisample: Default::default(), multiview_mask: None, cache: None,
            })
        };
        let t = |f: wgpu::TextureFormat| Some(wgpu::ColorTargetState { format: f, blend: None, write_mask: wgpu::ColorWrites::ALL });
        let dist = pipe("learn dist", format!("{COMMON}{DIST}"), &[t(wgpu::TextureFormat::R16Float)], true);
        let gather = pipe("learn gather", format!("{COMMON}{GATHER}"), &[t(wgpu::TextureFormat::Rgba16Float), t(wgpu::TextureFormat::Rgba16Float)], false);
        let shoot = pipe("learn shoot", format!("{COMMON}{SHOOT}"), &[t(wgpu::TextureFormat::Rgba16Float), t(wgpu::TextureFormat::Rgba16Float)], true);
        let smp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
        let l = layers.max(1);
        Learner { n, layers: l, mean: [atlas(d, n, l, "learn mean a"), atlas(d, n, l, "learn mean b")], m2: [atlas(d, n, l, "learn m2 a"), atlas(d, n, l, "learn m2 b")], cur: 0, dist, gather, shoot, smp, frames: 0, cap: 255.0 }
    }

    fn cam_buf(gpu: &crate::Gpu, cam: &Cam, w: u32, h: u32, n: u32, cap: f32) -> wgpu::Buffer {
        let mut b = mat_bytes(&cam.vp);
        b.extend(mat_bytes(&cam.view));
        for x in [w as f32, h as f32, n as f32, cap] { b.extend(x.to_le_bytes()); }
        let buf = gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some("learn cam"), size: b.len() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        gpu.queue.write_buffer(&buf, 0, &b);
        buf
    }
    fn obj_bufs(gpu: &crate::Gpu, meshes: &[Mesh]) -> Vec<wgpu::Buffer> {
        meshes.iter().map(|m| {
            let mut b = mat_bytes(&m.world);
            for x in [m.layer, 0, 0, 0] { b.extend(x.to_le_bytes()); }
            let buf = gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some("learn obj"), size: b.len() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            gpu.queue.write_buffer(&buf, 0, &b);
            buf
        }).collect()
    }
    fn group(gpu: &crate::Gpu, p: &wgpu::RenderPipeline, i: u32, res: &[wgpu::BindingResource]) -> wgpu::BindGroup {
        gpu.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None, layout: &p.get_bind_group_layout(i),
            entries: &res.iter().enumerate().map(|(k, r)| wgpu::BindGroupEntry { binding: k as u32, resource: r.clone() }).collect::<Vec<_>>(),
        })
    }

    /// The distance map of the screens from `cam`, at w × h (R16Float, metres; 0 where no screen).
    fn distance(&self, gpu: &crate::Gpu, meshes: &[Mesh], cam: &Cam, w: u32, h: u32) -> wgpu::Texture {
        let d = &gpu.device;
        let out = target(d, w, h, wgpu::TextureFormat::R16Float, "learn dist");
        let depth = target(d, w, h, wgpu::TextureFormat::Depth32Float, "learn dist depth");
        let cb = Self::cam_buf(gpu, cam, w, h, self.n, self.cap);
        let objs = Self::obj_bufs(gpu, meshes);
        let g0 = Self::group(gpu, &self.dist, 0, &[cb.as_entire_binding()]);
        let g1: Vec<_> = objs.iter().map(|b| Self::group(gpu, &self.dist, 1, &[b.as_entire_binding()])).collect();
        let (ov, dv) = (out.create_view(&Default::default()), depth.create_view(&Default::default()));
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("learn dist"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &ov, resolve_target: None, depth_slice: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &dv, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }), stencil_ops: None }),
                timestamp_writes: None, occlusion_query_set: None, multiview_mask: None,
            });
            rp.set_pipeline(&self.dist);
            rp.set_bind_group(0, &g0, &[]);
            for (m, g) in meshes.iter().zip(&g1) {
                rp.set_bind_group(1, g, &[]);
                rp.set_vertex_buffer(0, m.vb.slice(..));
                rp.set_index_buffer(m.ib.slice(..), wgpu::IndexFormat::Uint32);
                rp.draw_indexed(0..m.n, 0, 0..1);
            }
        }
        gpu.queue.submit([enc.finish()]);
        out
    }

    /// LEARN one camera frame: `plate` (the camera picture, top-down, any filterable format) seen from `cam`.
    pub fn learn(&mut self, gpu: &crate::Gpu, meshes: &[Mesh], cam: &Cam, plate: &wgpu::Texture) {
        let d = &gpu.device;
        let (w, h) = (plate.width(), plate.height());
        let dist = self.distance(gpu, meshes, cam, w, h);
        let (src, dst) = (self.cur, 1 - self.cur);
        let cb = Self::cam_buf(gpu, cam, w, h, self.n, self.cap);
        let objs = Self::obj_bufs(gpu, meshes);
        let g0 = Self::group(gpu, &self.gather, 0, &[cb.as_entire_binding()]);
        let (pv, dv, mv, qv) = (plate.create_view(&Default::default()), dist.create_view(&Default::default()), array_view(&self.mean[src]), array_view(&self.m2[src]));
        let g2 = Self::group(gpu, &self.gather, 2, &[wgpu::BindingResource::TextureView(&pv), wgpu::BindingResource::Sampler(&self.smp), wgpu::BindingResource::TextureView(&dv), wgpu::BindingResource::TextureView(&mv), wgpu::BindingResource::TextureView(&qv)]);
        let mut enc = d.create_command_encoder(&Default::default());
        // Every layer: first carry the whole previous state over (texels outside this frame keep their values), then
        // draw the meshes of that layer, which write the updated texels.
        for l in 0..self.layers {
            enc.copy_texture_to_texture(
                wgpu::TexelCopyTextureInfo { texture: &self.mean[src], mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                wgpu::TexelCopyTextureInfo { texture: &self.mean[dst], mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                wgpu::Extent3d { width: self.n, height: self.n, depth_or_array_layers: 1 });
            enc.copy_texture_to_texture(
                wgpu::TexelCopyTextureInfo { texture: &self.m2[src], mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                wgpu::TexelCopyTextureInfo { texture: &self.m2[dst], mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                wgpu::Extent3d { width: self.n, height: self.n, depth_or_array_layers: 1 });
            let (a, b) = (layer_view(&self.mean[dst], l), layer_view(&self.m2[dst], l));
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("learn gather"),
                color_attachments: &[
                    Some(wgpu::RenderPassColorAttachment { view: &a, resolve_target: None, depth_slice: None, ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store } }),
                    Some(wgpu::RenderPassColorAttachment { view: &b, resolve_target: None, depth_slice: None, ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store } }),
                ],
                depth_stencil_attachment: None, timestamp_writes: None, occlusion_query_set: None, multiview_mask: None,
            });
            rp.set_pipeline(&self.gather);
            rp.set_bind_group(0, &g0, &[]);
            rp.set_bind_group(2, &g2, &[]);
            for (m, ob) in meshes.iter().zip(&objs).filter(|(m, _)| m.layer == l) {
                let g1 = Self::group(gpu, &self.gather, 1, &[ob.as_entire_binding()]);
                rp.set_bind_group(1, &g1, &[]);
                rp.set_vertex_buffer(0, m.vb.slice(..));
                rp.set_index_buffer(m.ib.slice(..), wgpu::IndexFormat::Uint32);
                rp.draw_indexed(0..m.n, 0, 0..1);
            }
        }
        gpu.queue.submit([enc.finish()]);
        self.cur = dst;
        self.frames += 1;
    }

    /// The learned screen seen from `cam` at w × h: (colour + coverage in α, variance in rgb) — Rgba16Float, top-down.
    pub fn render(&self, gpu: &crate::Gpu, meshes: &[Mesh], cam: &Cam, w: u32, h: u32) -> (wgpu::Texture, wgpu::Texture) {
        let d = &gpu.device;
        let screen = target(d, w, h, wgpu::TextureFormat::Rgba16Float, "learned screen");
        let var = target(d, w, h, wgpu::TextureFormat::Rgba16Float, "learned variance");
        let depth = target(d, w, h, wgpu::TextureFormat::Depth32Float, "learned depth");
        let cb = Self::cam_buf(gpu, cam, w, h, self.n, self.cap);
        let objs = Self::obj_bufs(gpu, meshes);
        let g0 = Self::group(gpu, &self.shoot, 0, &[cb.as_entire_binding()]);
        let (mv, qv) = (array_view(&self.mean[self.cur]), array_view(&self.m2[self.cur]));
        let g2 = Self::group(gpu, &self.shoot, 2, &[wgpu::BindingResource::TextureView(&mv), wgpu::BindingResource::TextureView(&qv), wgpu::BindingResource::Sampler(&self.smp)]);
        let (sv, vv, dv) = (screen.create_view(&Default::default()), var.create_view(&Default::default()), depth.create_view(&Default::default()));
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("learned screen"),
                color_attachments: &[
                    Some(wgpu::RenderPassColorAttachment { view: &sv, resolve_target: None, depth_slice: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } }),
                    Some(wgpu::RenderPassColorAttachment { view: &vv, resolve_target: None, depth_slice: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } }),
                ],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &dv, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }), stencil_ops: None }),
                timestamp_writes: None, occlusion_query_set: None, multiview_mask: None,
            });
            rp.set_pipeline(&self.shoot);
            rp.set_bind_group(0, &g0, &[]);
            rp.set_bind_group(2, &g2, &[]);
            for (m, ob) in meshes.iter().zip(&objs) {
                let g1 = Self::group(gpu, &self.shoot, 1, &[ob.as_entire_binding()]);
                rp.set_bind_group(1, &g1, &[]);
                rp.set_vertex_buffer(0, m.vb.slice(..));
                rp.set_index_buffer(m.ib.slice(..), wgpu::IndexFormat::Uint32);
                rp.draw_indexed(0..m.n, 0, 0..1);
            }
        }
        gpu.queue.submit([enc.finish()]);
        (screen, var)
    }

    /// Forget everything learned.
    /// Fresh textures rather than `clear_texture` (that needs a device feature not every adapter grants; a new texture is
    /// zeroed by wgpu on any device).
    pub fn clear(&mut self, gpu: &crate::Gpu) {
        let (d, n, l) = (&gpu.device, self.n, self.layers);
        self.mean = [atlas(d, n, l, "learn mean a"), atlas(d, n, l, "learn mean b")];
        self.m2 = [atlas(d, n, l, "learn m2 a"), atlas(d, n, l, "learn m2 b")];
        self.cur = 0;
        self.frames = 0;
    }

    /// SAVE what was learned (`.vpscreen`: a JSON header line padded to 256 bytes — n, layers, frames — then every
    /// layer's mean then m2, Rgba16Float rows). The project keeps it: a learned screen survives a restart.
    pub fn save(&self, gpu: &crate::Gpu, path: &str) -> Result<(), String> {
        let n = self.n;
        let row = n * 8;
        let mut head = serde_json::json!({ "type": "artluxScreen", "version": 1, "n": n, "layers": self.layers, "frames": self.frames }).to_string().into_bytes();
        head.resize(255, b' '); head.push(b'\n');
        let mut out = head;
        for t in [&self.mean[self.cur], &self.m2[self.cur]] {
            for l in 0..self.layers {
                let buf = gpu.device.create_buffer(&wgpu::BufferDescriptor { label: None, size: (row * n) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false });
                let mut enc = gpu.device.create_command_encoder(&Default::default());
                enc.copy_texture_to_buffer(wgpu::TexelCopyTextureInfo { texture: t, mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                    wgpu::TexelCopyBufferInfo { buffer: &buf, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: Some(n) } }, wgpu::Extent3d { width: n, height: n, depth_or_array_layers: 1 });
                gpu.queue.submit([enc.finish()]);
                let sl = buf.slice(..);
                sl.map_async(wgpu::MapMode::Read, |_| {});
                let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: None });
                out.extend_from_slice(&sl.get_mapped_range().map_err(|e| e.to_string())?);
            }
        }
        if let Some(dir) = std::path::Path::new(path).parent() { let _ = std::fs::create_dir_all(dir); }
        std::fs::write(path, out).map_err(|e| format!("{path}: {e}"))
    }

    /// LOAD a saved learned screen; refused (Err) when its size or mesh count is not this learner's — a project whose
    /// screens changed relearns rather than reading another screen's texels.
    pub fn load(&mut self, gpu: &crate::Gpu, path: &str) -> Result<(), String> {
        let b = std::fs::read(path).map_err(|e| format!("{path}: {e}"))?;
        if b.len() < 256 { return Err(format!("{path}: too short")); }
        let h: serde_json::Value = serde_json::from_slice(b[..256].trim_ascii_end()).map_err(|e| format!("{path}: {e}"))?;
        if h["type"] != "artluxScreen" || h["n"].as_u64() != Some(self.n as u64) || h["layers"].as_u64() != Some(self.layers as u64) {
            return Err(format!("{path}: learned for another screen ({} × {}², this one {} × {}²)", h["layers"], h["n"], self.layers, self.n));
        }
        let (n, row) = (self.n, self.n * 8);
        let layer = (row * n) as usize;
        if b.len() < 256 + 2 * self.layers as usize * layer { return Err(format!("{path}: truncated")); }
        let mut at = 256;
        for t in [&self.mean[self.cur], &self.m2[self.cur]] {
            for l in 0..self.layers {
                gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: t, mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: l }, aspect: wgpu::TextureAspect::All },
                    &b[at..at + layer], wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: Some(n) }, wgpu::Extent3d { width: n, height: n, depth_or_array_layers: 1 });
                at += layer;
            }
        }
        self.frames = h["frames"].as_u64().unwrap_or(1).max(1);
        Ok(())
    }

    /// How much of the screen visible in a `render` result is LEARNED (coverage ≥ 0.99 among the screen's pixels) —
    /// one small reduction and an 8-byte read-back: for the status line, about once a second, never per frame.
    pub fn coverage(&self, gpu: &crate::Gpu, screen: &wgpu::Texture, var: &wgpu::Texture) -> f32 {
        const CS: &str = r#"
@group(0) @binding(0) var scr: texture_2d<f32>;
@group(0) @binding(1) var vr: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> n: array<atomic<u32>, 2>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let d = textureDimensions(scr);
    if (id.x >= d.x || id.y >= d.y) { return; }
    if (textureLoad(vr, id.xy, 0).a < 0.5) { return; }
    atomicAdd(&n[0], 1u);
    if (textureLoad(scr, id.xy, 0).a >= 0.99) { atomicAdd(&n[1], 1u); }
}
"#;
        let d = &gpu.device;
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("learn coverage"), source: wgpu::ShaderSource::Wgsl(CS.into()) });
        let p = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("learn coverage"), layout: None, module: &m, entry_point: Some("main"), compilation_options: Default::default(), cache: None });
        let buf = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: 8, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let rb = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: 8, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false });
        let (sv, vv) = (screen.create_view(&Default::default()), var.create_view(&Default::default()));
        let bg = Self::group_c(gpu, &p, &[wgpu::BindingResource::TextureView(&sv), wgpu::BindingResource::TextureView(&vv), buf.as_entire_binding()]);
        let mut enc = d.create_command_encoder(&Default::default());
        { let mut cp = enc.begin_compute_pass(&Default::default()); cp.set_pipeline(&p); cp.set_bind_group(0, &bg, &[]); cp.dispatch_workgroups(screen.width().div_ceil(8), screen.height().div_ceil(8), 1); }
        enc.copy_buffer_to_buffer(&buf, 0, &rb, 0, 8);
        gpu.queue.submit([enc.finish()]);
        let sl = rb.slice(..);
        sl.map_async(wgpu::MapMode::Read, |_| {});
        let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: None });
        let Ok(v) = sl.get_mapped_range() else { return 0.0 };
        let (all, ok) = (u32::from_le_bytes([v[0], v[1], v[2], v[3]]), u32::from_le_bytes([v[4], v[5], v[6], v[7]]));
        if all == 0 { 0.0 } else { ok as f32 / all as f32 }
    }
    fn group_c(gpu: &crate::Gpu, p: &wgpu::ComputePipeline, res: &[wgpu::BindingResource]) -> wgpu::BindGroup {
        gpu.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None, layout: &p.get_bind_group_layout(0),
            entries: &res.iter().enumerate().map(|(k, r)| wgpu::BindGroupEntry { binding: k as u32, resource: r.clone() }).collect::<Vec<_>>(),
        })
    }

    /// Write the TRUTH into the atlas (tests: a known screen, so a synthetic camera picture can be drawn by `render`).
    pub fn set_layer(&mut self, gpu: &crate::Gpu, layer: u32, rgb: &dyn Fn(u32, u32) -> [f32; 3]) {
        let n = self.n;
        let half = |x: f32| f16_bits(x).to_le_bytes();
        let bytes: Vec<u8> = (0..n).flat_map(|y| (0..n).map(move |x| (x, y))).flat_map(|(x, y)| { let c = rgb(x, y); [half(c[0]), half(c[1]), half(c[2]), half(64.0)].concat() }).collect();
        gpu.queue.write_texture(wgpu::TexelCopyTextureInfo { texture: &self.mean[self.cur], mip_level: 0, origin: wgpu::Origin3d { x: 0, y: 0, z: layer }, aspect: wgpu::TextureAspect::All },
            &bytes, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(n * 8), rows_per_image: Some(n) }, wgpu::Extent3d { width: n, height: n, depth_or_array_layers: 1 });
    }
}

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use wgpu::util::DeviceExt;

    fn gpu() -> Option<crate::Gpu> { crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }).ok() }

    fn f16_to_f32(h: u16) -> f32 {
        let (s, e, m) = ((h >> 15) as u32, ((h >> 10) & 0x1f) as i32, (h & 0x3ff) as u32);
        let v = if e == 0 { m as f32 / 1024.0 * 2f32.powi(-14) } else { (1.0 + m as f32 / 1024.0) * 2f32.powi(e - 15) };
        if s == 1 { -v } else { v }
    }
    /// An Rgba16Float texture → RGBA f32, row 0 first.
    fn read16(gpu: &crate::Gpu, t: &wgpu::Texture) -> Vec<[f32; 4]> {
        let (w, h) = (t.width(), t.height());
        let stride = (w * 8).div_ceil(256) * 256;
        let buf = gpu.device.create_buffer(&wgpu::BufferDescriptor { label: None, size: (stride * h) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false });
        let mut enc = gpu.device.create_command_encoder(&Default::default());
        enc.copy_texture_to_buffer(t.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &buf, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(stride), rows_per_image: None } }, wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
        gpu.queue.submit([enc.finish()]);
        let s = buf.slice(..);
        s.map_async(wgpu::MapMode::Read, |_| {});
        let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: None });
        let data = s.get_mapped_range().unwrap().to_vec();
        (0..h).flat_map(|y| (0..w).map(move |x| (x, y))).map(|(x, y)| {
            let o = (y * stride + x * 8) as usize;
            std::array::from_fn(|c| f16_to_f32(u16::from_le_bytes([data[o + 2 * c], data[o + 2 * c + 1]])))
        }).collect()
    }
    fn upload8(gpu: &crate::Gpu, w: u32, h: u32, px: &[u8]) -> wgpu::Texture {
        gpu.device.create_texture_with_data(&gpu.queue, &wgpu::TextureDescriptor {
            label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[],
        }, wgpu::util::TextureDataOrder::LayerMajor, px)
    }

    /// A w × h plane in its local XY (+Z normal), UV (0,0) top-left — calib3d's 32-byte vertex.
    fn plane(gpu: &crate::Gpu, w: f32, h: f32) -> (wgpu::Buffer, wgpu::Buffer, u32) {
        let v: Vec<f32> = [(-0.5, 0.5, 0.0, 0.0), (0.5, 0.5, 1.0, 0.0), (-0.5, -0.5, 0.0, 1.0), (0.5, -0.5, 1.0, 1.0)].iter()
            .flat_map(|&(x, y, u, t)| [x * w, y * h, 0.0, 0.0, 0.0, 1.0, u, t]).collect();
        let i: [u32; 6] = [0, 2, 1, 2, 3, 1];
        let d = &gpu.device;
        (d.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: &v.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<_>>(), usage: wgpu::BufferUsages::VERTEX }),
         d.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: &i.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<_>>(), usage: wgpu::BufferUsages::INDEX }), 6)
    }

    // Column-major 4×4 helpers.
    fn mul(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] { std::array::from_fn(|k| { let (c, r) = (k / 4, k % 4); (0..4).map(|i| a[i * 4 + r] * b[c * 4 + i]).sum() }) }
    fn translate(x: f32, y: f32, z: f32) -> [f32; 16] { [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., x, y, z, 1.] }
    fn rot_x(a: f32) -> [f32; 16] { let (s, c) = a.sin_cos(); [1., 0., 0., 0., 0., c, s, 0., 0., -s, c, 0., 0., 0., 0., 1.] }
    fn look_at(eye: [f32; 3], at: [f32; 3]) -> [f32; 16] {
        let sub = |a: [f32; 3], b: [f32; 3]| [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        let norm = |a: [f32; 3]| { let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt(); [a[0] / l, a[1] / l, a[2] / l] };
        let cross = |a: [f32; 3], b: [f32; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let dot = |a: [f32; 3], b: [f32; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        let z = norm(sub(eye, at)); let x = norm(cross([0., 1., 0.], z)); let y = cross(z, x);
        [x[0], y[0], z[0], 0., x[1], y[1], z[1], 0., x[2], y[2], z[2], 0., -dot(x, eye), -dot(y, eye), -dot(z, eye), 1.]
    }
    fn cam(eye: [f32; 3]) -> Cam {
        let view = look_at(eye, [0.0, -0.2, -3.0]);
        let p = crate::trackin::Lens { fov_deg: 60.0, aspect: 16.0 / 9.0, near: 0.05, far: 50.0, overscan: 0.0 }.projection_gl();
        let proj: [f32; 16] = std::array::from_fn(|i| p[i] as f32);
        Cam { vp: mul(&proj, &view), view }
    }

    /// THE STUDIO: a green cyc — a 4 × 2.4 m wall at z = −3 (layer 0) and a 4 × 3 m floor at y = −1.2 (layer 1) — lit
    /// badly: a hot spot high left, 2.5 stops of falloff, a darker band (a shadow) across the wall.
    fn studio(gpu: &crate::Gpu) -> Vec<Mesh> {
        let (wv, wi, wn) = plane(gpu, 4.0, 2.4);
        let (fv, fi, fn_) = plane(gpu, 4.0, 3.0);
        vec![
            Mesh { vb: wv, ib: wi, n: wn, world: translate(0.0, 0.0, -3.0), layer: 0 },
            Mesh { vb: fv, ib: fi, n: fn_, world: mul(&translate(0.0, -1.2, -1.5), &rot_x(-std::f32::consts::FRAC_PI_2)), layer: 1 },
        ]
    }
    fn truth(layer: u32, u: f32, v: f32) -> [f32; 3] {
        let (x, y) = if layer == 0 { (u, v * 0.6) } else { (u, 0.6 + v * 0.4) };
        let hot = (-((x - 0.3).powi(2) + (y - 0.25).powi(2)) / 0.06).exp();
        let mut light = 0.18 + 0.82 * hot;
        if layer == 0 && (0.45..0.55).contains(&v) { light *= 0.6; }   // a shadow band
        [0.08 * light + 0.02, 0.62 * light + 0.03, 0.18 * light + 0.02]
    }

    /// The camera picture of the studio from `c`: the truth drawn by a learner that holds it, plus camera noise, and —
    /// when asked — an actor (a soft-edged skin-and-jacket disc) at the picture's (ax, ay) of radius ar. Returns
    /// (RGBA8, true α).
    fn picture(gpu: &crate::Gpu, t: &Learner, m: &[Mesh], c: &Cam, w: u32, h: u32, seed: u32, actor: Option<(f32, f32, f32)>) -> (Vec<u8>, Vec<f32>) {
        let (scr, _) = t.render(gpu, m, c, w, h);
        let s = read16(gpu, &scr);
        let mut px = vec![0u8; (w * h * 4) as usize];
        let mut al = vec![0f32; (w * h) as usize];
        for y in 0..h { for x in 0..w {
            let i = (y * w + x) as usize;
            let r = (x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663) ^ seed.wrapping_mul(83492791)).wrapping_mul(1103515245).wrapping_add(12345);
            let n = (((r >> 16) & 0xff) as f32 / 255.0 - 0.5) * 0.03;
            let mut col = [s[i][0] + n, s[i][1] + n, s[i][2] + n];
            if let Some((ax, ay, ar)) = actor {
                let d = ((x as f32 - ax * w as f32).powi(2) + (y as f32 - ay * h as f32).powi(2)).sqrt();
                let a = ((ar * h as f32 - d) / 2.0 + 0.5).clamp(0.0, 1.0);
                let fg = if (y as f32) > ay * h as f32 { [0.07, 0.07, 0.09] } else { [0.70, 0.52, 0.45] };
                for k in 0..3 { col[k] = fg[k] * a + col[k] * (1.0 - a); }
                al[i] = a;
            }
            for k in 0..3 { px[i * 4 + k] = (col[k].clamp(0.0, 1.0) * 255.0).round() as u8; }
            px[i * 4 + 3] = 255;
        } }
        (px, al)
    }

    /// The studio's empty screen from `c` (noise-free RGBA8): the veil test's background.
    fn px_screen(gpu: &crate::Gpu, t: &Learner, m: &[Mesh], c: &Cam, w: u32, h: u32) -> Vec<u8> {
        read16(gpu, &t.render(gpu, m, c, w, h).0).iter().flat_map(|p| [(p[0].clamp(0.0, 1.0) * 255.0) as u8, (p[1].clamp(0.0, 1.0) * 255.0) as u8, (p[2].clamp(0.0, 1.0) * 255.0) as u8, 255]).collect()
    }

    #[test]
    fn the_learned_screen_is_the_screen_and_keys_better() {
        let Some(gpu) = gpu() else { eprintln!("no GPU: skipped"); return };
        let (w, h) = (320u32, 180u32);
        let meshes = studio(&gpu);
        let mut truth_l = Learner::new(&gpu, 256, 2);
        for l in 0..2 { truth_l.set_layer(&gpu, l, &|x, y| truth(l, (x as f32 + 0.5) / 256.0, (y as f32 + 0.5) / 256.0)); }
        // LEARN: 40 frames of the EMPTY set from a camera walking left to right and back, at two heights.
        let mut l = Learner::new(&gpu, 256, 2);
        for k in 0..40u32 {
            let s = k as f32 / 39.0;
            let eye = [-1.2 + 2.4 * (s * 2.0 - (s * 2.0).floor()), 0.1 + 0.3 * (k % 2) as f32, 1.0 + 0.6 * s];
            let c = cam(eye);
            let (px, _) = picture(&gpu, &truth_l, &meshes, &c, w, h, k, None);
            l.learn(&gpu, &meshes, &c, &upload8(&gpu, w, h, &px));
        }
        // The WALL's texels: the walk sees it whole from every position, so nearly every texel must have been learned
        // many times. (When the visibility map interpolated the distance, 6 % were — the rest refused as hidden.)
        {
            let a0 = read16(&gpu, &l.mean[l.cur]);
            let ge8 = a0.iter().filter(|p| p[3] >= 8.0).count() as f32 / a0.len() as f32;
            assert!(ge8 > 0.95, "the wall's texels are learned, each many times ({:.1} % seen ≥ 8×)", ge8 * 100.0);
        }
        // (a) From a NEW position, the learned screen is the true screen (the K3 gate: < 3 % in the learned area).
        let c = cam([0.35, 0.2, 1.3]);
        let (learned, var) = l.render(&gpu, &meshes, &c, w, h);
        let (tr, _) = truth_l.render(&gpu, &meshes, &c, w, h);
        let (lv, tv) = (read16(&gpu, &learned), read16(&gpu, &tr));
        let covered: Vec<usize> = (0..lv.len()).filter(|&i| lv[i][3] > 0.99 && tv[i][1] > 0.05).collect();
        let err = covered.iter().map(|&i| (lv[i][1] - tv[i][1]).abs() / tv[i][1]).sum::<f32>() / covered.len().max(1) as f32;
        let frac = covered.len() as f32 / tv.iter().filter(|p| p[1] > 0.05).count().max(1) as f32;
        eprintln!("learned screen from a new pose: {:.0} % of the visible screen covered, mean |error| {:.2} % of the green", frac * 100.0, err * 100.0);
        assert!(frac > 0.9, "the walk covered the screen seen from here ({frac})");
        assert!(err < 0.03, "the learned screen is the screen, within 3 % ({err})");
        // (b) KEY an actor standing in front of the hot spot's edge — where the light changes fastest behind them.
        let (px, truth_a) = picture(&gpu, &truth_l, &meshes, &c, w, h, 999, Some((0.36, 0.42, 0.22)));
        let plate = upload8(&gpu, w, h, &px);
        let mut k = crate::keyer::Keyer::new(&gpu);
        let matte = |k: &mut crate::keyer::Keyer, learned: Option<crate::keyer::Learned<'_>>| -> Vec<f32> {
            let s = crate::keyer::Settings { view: crate::keyer::View::Matte, ..Default::default() };
            let o = k.key_learned(&gpu, &plate, None, learned, &s);
            crate::read_texture_rgba(&gpu, &o, w, h).chunks_exact(4).map(|p| p[0] as f32 / 255.0).collect()
        };
        let score = |m: &[f32]| {
            let fog = (0..m.len()).filter(|&i| truth_a[i] == 0.0 && tv[i][1] > 0.05 && m[i] > 0.02).count() as f32 / (0..m.len()).filter(|&i| truth_a[i] == 0.0 && tv[i][1] > 0.05).count() as f32;
            let holes = (0..m.len()).filter(|&i| truth_a[i] == 1.0 && m[i] < 0.98).count() as f32 / truth_a.iter().filter(|a| **a == 1.0).count() as f32;
            let err = (0..m.len()).filter(|&i| tv[i][1] > 0.05).map(|i| (m[i] - truth_a[i]).abs()).sum::<f32>() / m.len() as f32;
            (fog, holes, err)
        };
        let k2 = score(&matte(&mut k, None));
        let k3 = score(&matte(&mut k, Some(crate::keyer::Learned { screen: &learned, var: &var })));
        eprintln!("K2 (estimate): fog {:.2} %, holes {:.2} %, mean |α error| {:.4}", k2.0 * 100.0, k2.1 * 100.0, k2.2);
        eprintln!("K3 (learned):  fog {:.2} %, holes {:.2} %, mean |α error| {:.4}", k3.0 * 100.0, k3.1 * 100.0, k3.2);
        assert!(k3.0 < 0.005 && k3.1 < 0.01, "the learned key is clean: fog {} holes {}", k3.0, k3.1);
        assert!(k3.2 <= k2.2, "and no worse than the estimate ({} vs {})", k3.2, k2.2);
        // (b2) A SEE-THROUGH foreground — hair, smoke, motion blur: a large 50 % veil across the hot spot and the shadow
        // band. Behind it the estimate can only GUESS the screen from around the veil (and the light changes fast there);
        // the learned screen KNOWS it. The matte inside the veil must read 0.5.
        let (vx0, vx1, vy0, vy1) = (w / 5, w * 3 / 5, h / 6, h * 2 / 3);
        let veil: Vec<u8> = px_screen(&gpu, &truth_l, &meshes, &c, w, h).chunks_exact(4).enumerate().flat_map(|(i, p)| {
            let (x, y) = (i as u32 % w, i as u32 / w);
            if (vx0..vx1).contains(&x) && (vy0..vy1).contains(&y) {
                let f = [0.40, 0.38, 0.36];
                std::array::from_fn::<u8, 4, _>(|k| if k == 3 { 255 } else { ((p[k] as f32 / 255.0 * 0.5 + f[k] * 0.5) * 255.0).round() as u8 })
            } else { [p[0], p[1], p[2], 255] }
        }).collect();
        let plate_v = upload8(&gpu, w, h, &veil);
        let s = crate::keyer::Settings { view: crate::keyer::View::Matte, strength: 0.0, ..Default::default() };
        let inside = |m: &[f32]| { let ids: Vec<usize> = (0..m.len()).filter(|&i| { let (x, y) = (i as u32 % w, i as u32 / w); (vx0 + 3..vx1 - 3).contains(&x) && (vy0 + 3..vy1 - 3).contains(&y) }).collect(); ids.iter().map(|&i| (m[i] - 0.5).abs()).sum::<f32>() / ids.len() as f32 };
        let mv2: Vec<f32> = crate::read_texture_rgba(&gpu, &k.key_learned(&gpu, &plate_v, None, None, &s), w, h).chunks_exact(4).map(|p| p[0] as f32 / 255.0).collect();
        let mv3: Vec<f32> = crate::read_texture_rgba(&gpu, &k.key_learned(&gpu, &plate_v, None, Some(crate::keyer::Learned { screen: &learned, var: &var }), &s), w, h).chunks_exact(4).map(|p| p[0] as f32 / 255.0).collect();
        let (e2, e3) = (inside(&mv2), inside(&mv3));
        eprintln!("a 50 % veil over the hot spot: mean |α − 0.5| — K2 (estimate) {e2:.3}, K3 (learned) {e3:.3}");
        assert!(e3 < 0.05 && e3 < 0.5 * e2, "the learned screen reads a see-through foreground right ({e3} vs {e2})");
        // (c) DRIFT: the light comes down 30 % after learning — the gain match keeps the key clean.
        let dim: Vec<u8> = px.chunks_exact(4).flat_map(|p| [(p[0] as f32 * 0.7) as u8, (p[1] as f32 * 0.7) as u8, (p[2] as f32 * 0.7) as u8, 255]).collect();
        let plate_d = upload8(&gpu, w, h, &dim);
        let s = crate::keyer::Settings { view: crate::keyer::View::Matte, ..Default::default() };
        let md: Vec<f32> = crate::read_texture_rgba(&gpu, &k.key_learned(&gpu, &plate_d, None, Some(crate::keyer::Learned { screen: &learned, var: &var }), &s), w, h).chunks_exact(4).map(|p| p[0] as f32 / 255.0).collect();
        let kd = score(&md);
        eprintln!("K3, light 30 % down since learning: fog {:.2} %, holes {:.2} %", kd.0 * 100.0, kd.1 * 100.0);
        assert!(kd.0 < 0.01 && kd.1 < 0.01, "drift matched: fog {} holes {}", kd.0, kd.1);
    }
}
