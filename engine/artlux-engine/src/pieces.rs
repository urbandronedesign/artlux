//! SEVERAL OBJECTS LIT BY ONE PROJECTOR, AND MASKS (ArtLux Interactive; ArtLux Show sends neither to be drawn).
//!
//! A projector of the document may carry `pieces`, back to front: each has its own surface, corners or curve, soft edge,
//! opacity, mask and crop. The machine's part (gamma, colour gain, black lift) stays in `output` and is done once, at the
//! end. The message is in the header of runtime.rs. Without `pieces` and without a mask nothing here runs.
//!
//!   - ONE piece with no mask, full opacity and no crop is drawn by today's `projector::Warp`, its fields put into `Opts`:
//!     the same bytes as the same case through `output`, outline included.
//!   - otherwise each piece is laid over the ones behind it, on two 4x smoothed targets: C (its light, and in alpha A how
//!     opaque all is), and G (how much of a pixel lies inside any piece's shape). Then one pass:
//!     `C x gain + lift x max(0, G - A)`, brightness, gamma. So two pieces that overlap lift the black once, and outside
//!     every shape it stays black. C is 16-bit: with 8 the gain and the gamma would be done on rounded values.
//!   - the opacity and the mask are blended AS THE SOFT EDGE IS, after its gamma: `a = share x mask x opacity`.
//!   - drawn BOTTOM-UP, as everything of projector.rs (see `projector::render`).
//!
//! A piece that is wrong is left out, with the reason for the author; the others go on.
//!
//! A picture's own transparency is NOT looked at: where a PNG is empty the piece is black, and covers what is behind it, as
//! the formula above says (`a` has no picture in it) and as the editor draws it. An object of another shape has a mask.

use crate::compose::Picture;
use crate::projector::{self, Opts};
use crate::Gpu;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub const MOST: usize = 16;
const MOST_SHAPES: usize = 32;
const MOST_POINTS: usize = 256;

/// Shapes in places (0..1) of the PICTURE, before it is bent. Shapes of fewer than three points are gone already.
#[derive(Clone, Debug, PartialEq)]
pub struct Mask { pub polys: Vec<Vec<[f64; 2]>>, pub keep: bool }

#[derive(Clone, Debug, PartialEq)]
pub struct Piece {
    pub id: String,
    pub surface: String,
    pub pin: [[f64; 2]; 4],
    pub bezier: Option<Vec<[f64; 2]>>,
    pub soft: [f64; 4],
    pub blend_gamma: f64,
    pub opacity: f64,
    pub mask: Option<Arc<Mask>>,
    pub crop: [f64; 4],
}

impl Piece {
    /// Nothing that today's path cannot draw.
    fn plain(&self) -> bool { self.mask.is_none() && self.opacity == 1.0 && self.crop == [0.0, 0.0, 1.0, 1.0] }
    /// The machine's settings with this piece's geometry and edges.
    fn opts(&self, machine: &Opts) -> Opts { Opts { pin: self.pin, bezier: self.bezier.clone(), soft: self.soft, blend_gamma: self.blend_gamma, ..machine.clone() } }
}

// -- reading --

/// Why a mask is not used: `Many` leaves the piece without it, a bad `Number` leaves the piece out.
pub enum Bad { Many(String), Number }
const NUMBER: &str = "one of its numbers is not a number";

/// A number that must be there and be one. JSON has no NaN: a host's comes as null. Anything the graphics card would read as
/// infinite (it has 32 bits) is none either.
fn number(v: &Value) -> Option<f64> { v.as_f64().filter(|x| (*x as f32).is_finite()) }
/// A field that is not there takes `d`; one that is there must be a number.
fn field(o: &Value, k: &str, d: f64) -> Option<f64> { match o.get(k) { None => Some(d), Some(v) => number(v) } }
fn spot(v: &Value) -> Option<[f64; 2]> { let a = v.as_array().filter(|a| a.len() >= 2)?; Some([number(&a[0])?, number(&a[1])?]) }

pub fn read_mask(v: &Value) -> Result<Option<Mask>, Bad> {
    let Some(polys) = v["polys"].as_array() else { return Ok(None) };
    if polys.len() > MOST_SHAPES { return Err(Bad::Many(format!("its mask has {} shapes, more than {MOST_SHAPES}", polys.len()))); }
    let mut all = Vec::new();
    for p in polys {
        let p = p.as_array().ok_or(Bad::Number)?;
        if p.len() > MOST_POINTS { return Err(Bad::Many(format!("a shape of its mask has {} points, more than {MOST_POINTS}", p.len()))); }
        let p = p.iter().map(|q| spot(q).ok_or(Bad::Number)).collect::<Result<Vec<_>, _>>()?;
        if p.len() > 2 { all.push(p); }
    }
    // No shape: no mask, also with `keep` (it would be a black picture the author cannot explain).
    Ok((!all.is_empty()).then(|| Mask { polys: all, keep: v["keep"].as_bool().unwrap_or(false) }))
}

fn read_piece(p: &Value, known: &dyn Fn(&str) -> bool) -> Result<(Piece, Option<String>), String> {
    let bad = || NUMBER.to_string();
    let surface = p["surfaceId"].as_str().unwrap_or_default().to_string();
    if !known(&surface) { return Err("its surface is not in the document".into()); }
    let mut pin = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]];
    for (at, k) in pin.iter_mut().zip(["tl", "tr", "br", "bl"]) { if let Some(v) = p["cornerPin"].get(k) { *at = spot(v).ok_or_else(bad)?; } }
    let bezier = if p["warp"].is_null() { None } else {
        let pts = p["warp"]["points"].as_array().filter(|a| a.len() == 16).ok_or("its curve does not have 16 points")?;
        Some(pts.iter().map(spot).collect::<Option<Vec<_>>>().ok_or_else(bad)?)
    };
    let se = &p["softEdge"];
    let edge = |k: &str| field(se, k, 0.0).ok_or_else(bad);
    let soft = [edge("left")?, edge("right")?, edge("top")?, edge("bottom")?];
    let crop = if p["crop"].is_null() { [0.0, 0.0, 1.0, 1.0] } else {
        let a = p["crop"].as_array().filter(|a| a.len() == 4).ok_or("its part of the picture is not four numbers")?;
        let mut c = [0.0; 4];
        for (c, v) in c.iter_mut().zip(a) { *c = number(v).ok_or_else(bad)?; }
        // A hair over 1 is a host's adding (0.4 + 0.6000000001), not a place outside.
        const HAIR: f64 = 1e-6;
        if c[2] <= 0.0 || c[3] <= 0.0 { return Err("its part of the picture is empty".into()); }
        if c[0] < -HAIR || c[1] < -HAIR || c[0] + c[2] > 1.0 + HAIR || c[1] + c[3] > 1.0 + HAIR { return Err("its part of the picture lies outside of it".into()); }
        c
    };
    let (mask, said) = match read_mask(&p["mask"]) { Ok(m) => (m.map(Arc::new), None), Err(Bad::Many(w)) => (None, Some(w)), Err(Bad::Number) => return Err(bad()) };
    Ok((Piece {
        id: p["id"].as_str().unwrap_or_default().to_string(), surface, pin, bezier, soft,
        blend_gamma: field(se, "gamma", 2.2).ok_or_else(bad)?.max(0.1),
        opacity: field(p, "opacity", 1.0).ok_or_else(bad)?.clamp(0.0, 1.0), mask, crop,
    }, said))
}

/// What a projector of the document asks for here, read: the valid pieces (None: it has no `pieces`), or the mask of its
/// one picture; and for the author, by piece ('mask' for the one picture's, '' for the projector), what is not as it was made.
#[derive(Default)]
pub struct Reading { pub pieces: Option<Vec<Piece>>, pub mask: Option<Arc<Mask>>, pub why: Map<String, Value> }

/// None: neither is asked for. `masks`: this host wants `output.projMask` drawn (runtime.rs says why that is asked).
pub fn read(p: &Value, masks: bool, known: &dyn Fn(&str) -> bool) -> Option<Reading> {
    let mut r = Reading::default();
    if let Some(list) = p["pieces"].as_array() {
        let (mut out, mut ids) = (Vec::new(), HashSet::new());
        for (i, q) in list.iter().enumerate() {
            let id = q["id"].as_str().filter(|s| !s.is_empty());
            let Some(id) = id else { r.why.insert(format!("#{}", i + 1), json!("it has no name")); continue };
            if !ids.insert(id.to_string()) { r.why.insert(id.into(), json!("another one has the same name")); continue; }
            match read_piece(q, known) {
                Ok((x, said)) => { if let Some(w) = said { r.why.insert(id.into(), json!(w)); } out.push(x); }
                Err(w) => { r.why.insert(id.into(), json!(w)); }
            }
        }
        // The ones in front stay: they are what the author sees.
        let behind = out.len().saturating_sub(MOST);
        for x in out.drain(..behind) { r.why.insert(x.id, json!(format!("a projector lights {MOST} at most"))); }
        if p["baked"].is_object() || p["calib"].is_object() { r.why.insert(String::new(), json!("a calibration file cannot be used with several pieces")); }
        r.pieces = Some(out);
        return Some(r);
    }
    let m = p["output"].get("projMask").filter(|m| masks && !m.is_null())?;
    match read_mask(m) {
        Ok(Some(_)) if p["calib"].is_object() => { r.why.insert("mask".into(), json!("a mask is not used where the projector shows a room in 3D")); }
        Ok(m) => r.mask = m.map(Arc::new),
        Err(Bad::Many(w)) => { r.why.insert("mask".into(), json!(w)); }
        Err(Bad::Number) => { r.why.insert("mask".into(), json!(NUMBER)); }
    }
    Some(r)
}

/// The answer the host waits for, one line per projector and document.
pub fn answer(rev: u64, id: &str, r: &Reading) -> Value {
    let drawn: Vec<&str> = r.pieces.iter().flatten().map(|p| p.id.as_str()).collect();
    json!({ "type": "pieces", "rev": rev, "id": id, "drawn": drawn, "why": r.why })
}

// -- masks --

/// Heights at which a row of a mask is read; along the row its edges are exact.
const LINES: usize = 8;

/// The mask as one byte a pixel, `w` x `h`, top row first: how much of the pixel is lit. By hand and not by the card: a
/// shape that crosses itself is even-odd, several are ONE area (two that touch must show no seam between them), and this is
/// the presenter's own thread, so a drag in the largest mask never makes the lamps wait.
pub fn coverage(m: &Mask, w: u32, h: u32) -> Vec<u8> {
    let (wu, hu) = (w as usize, h as usize);
    let out_of = |a: f32| { let v = (a * 255.0).round() as u8; if m.keep { v } else { 255 - v } };
    let mut out = vec![out_of(0.0); wu * hu];
    struct Edge { from: f64, to: f64, x: f64, slope: f64 }   // x at height 0; heights in LINES
    let shapes: Vec<Vec<Edge>> = m.polys.iter().map(|p| {
        // Far outside is as good as a million pictures away, and the sums stay finite.
        let at = |q: [f64; 2]| (q[0].clamp(-1e6, 1e6) * w as f64, q[1].clamp(-1e6, 1e6) * (hu * LINES) as f64);
        let mut e: Vec<Edge> = (0..p.len()).filter_map(|i| {
            let (a, b) = (at(p[i]), at(p[(i + 1) % p.len()]));
            let (a, b) = if a.1 <= b.1 { (a, b) } else { (b, a) };
            (b.1 > a.1).then(|| { let slope = (b.0 - a.0) / (b.1 - a.1); Edge { from: a.1, to: b.1, x: a.0 - slope * a.1, slope } })
        }).collect();
        e.sort_by(|a, b| a.from.total_cmp(&b.from));
        e
    }).collect();
    let mut next = vec![0usize; shapes.len()];
    let mut live: Vec<Vec<usize>> = vec![Vec::new(); shapes.len()];
    let (mut part, mut step) = (vec![0f32; wu + 2], vec![0i32; wu + 2]);
    let (mut cross, mut runs): (Vec<f64>, Vec<(f64, f64)>) = (Vec::new(), Vec::new());
    for y in 0..hu {
        let mut any = false;
        for l in 0..LINES {
            let at = (y * LINES + l) as f64 + 0.5;
            runs.clear();
            for (s, edges) in shapes.iter().enumerate() {
                while next[s] < edges.len() && edges[next[s]].from <= at { live[s].push(next[s]); next[s] += 1; }
                live[s].retain(|&i| edges[i].to > at);
                cross.clear();
                cross.extend(live[s].iter().map(|&i| (edges[i].x + edges[i].slope * at).clamp(0.0, w as f64)));
                cross.sort_by(f64::total_cmp);
                runs.extend(cross.chunks_exact(2).filter(|c| c[1] > c[0]).map(|c| (c[0], c[1])));
            }
            if runs.is_empty() { continue; }
            any = true;
            runs.sort_by(|a, b| a.0.total_cmp(&b.0));
            let mut lay = |a: f64, b: f64| {
                let (i, j) = (a as usize, b as usize);
                if i == j { part[i] += (b - a) as f32; return; }
                part[i] += (i as f64 + 1.0 - a) as f32;
                part[j] += (b - j as f64) as f32;
                step[i + 1] += 1; step[j] -= 1;
            };
            let mut run = runs[0];
            for r in &runs[1..] { if r.0 <= run.1 { run.1 = run.1.max(r.1); } else { lay(run.0, run.1); run = *r; } }
            lay(run.0, run.1);
        }
        if !any { continue; }
        let mut full = 0;
        for (x, o) in out[y * wu..(y + 1) * wu].iter_mut().enumerate() { full += step[x]; *o = out_of(((full as f32 + part[x]) / LINES as f32).min(1.0)); }
        part.fill(0.0); step.fill(0);
    }
    out
}

/// How large a picture stands on the projector, for its mask: about one point of the mask a pixel, so its edge is a pixel
/// soft. In steps of 64, so a corner that is dragged does not make the mask new at every pixel. Never more points than the
/// longer side of the projector: a picture that reaches far beyond it (a corner dragged away) took 67 MB and a second to make,
/// for the few of its points that are seen.
fn size_on(pin: &[[f64; 2]; 4], bezier: Option<&Vec<[f64; 2]>>, w: u32, h: u32) -> (u32, u32) {
    let far = |a: [f64; 2], b: [f64; 2]| ((a[0] - b[0]) * w as f64).hypot((a[1] - b[1]) * h as f64);
    let (x, y) = match bezier {
        Some(net) => {
            const N: usize = 8;
            let p = projector::tessellate(net, N);
            let line = |at: &dyn Fn(usize) -> usize| (0..N).map(|i| far(p[at(i)], p[at(i + 1)])).sum::<f64>();
            ((0..=N).map(|j| line(&|i| j * (N + 1) + i)).fold(0.0, f64::max), (0..=N).map(|i| line(&|j| j * (N + 1) + i)).fold(0.0, f64::max))
        }
        None => { let [tl, tr, br, bl] = *pin; (far(tl, tr).max(far(bl, br)), far(tl, bl).max(far(tr, br))) }
    };
    let most = w.max(h).div_ceil(64).clamp(1, 128);   // 8192: the largest texture the device is opened for
    let round = |v: f64| ((v / 64.0).ceil() as u32).clamp(1, most) * 64;
    (round(x), round(y))
}

/// A mask on the card, made again only when its shapes or its size are others.
#[derive(Default)]
struct Drawn { have: Option<(Arc<Mask>, (u32, u32), wgpu::TextureView)> }
impl Drawn {
    fn get(&mut self, gpu: &Gpu, m: &Arc<Mask>, size: (u32, u32)) -> &wgpu::TextureView {
        if !self.have.as_ref().is_some_and(|(o, s, _)| *s == size && (Arc::ptr_eq(o, m) || **o == **m)) {
            self.have = Some((m.clone(), size, one_channel(gpu, size.0, size.1, &coverage(m, size.0, size.1))));
        }
        &self.have.as_ref().unwrap().2
    }
}
fn one_channel(gpu: &Gpu, w: u32, h: u32, px: &[u8]) -> wgpu::TextureView {
    let size = wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 };
    let t = gpu.device.create_texture(&wgpu::TextureDescriptor { label: Some("mask"), size, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::R8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
    gpu.queue.write_texture(t.as_image_copy(), px, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w), rows_per_image: Some(h) }, size);
    t.create_view(&Default::default())
}

// -- drawing --

/// `BLEND` is put before both: the soft edge's own functions, out of the warp's shader, so there is one text of them.
const LAY_WGSL: &str = r#"
struct U { soft: vec4<f32>, crop: vec4<f32>, blend_gamma: f32, opacity: f32, light: f32, _p: f32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> u: U;
@group(0) @binding(3) var mask: texture_2d<f32>;
struct V { @builtin(position) pos: vec4<f32>, @location(0) uvq: vec3<f32> };
struct O { @location(0) c: vec4<f32>, @location(1) g: vec4<f32> };
@vertex
fn vs(@location(0) pos: vec2<f32>, @location(1) uvq: vec3<f32>) -> V { return V(vec4<f32>(pos.x, -pos.y, 0.0, 1.0), uvq); }
@fragment
fn fs(v: V) -> O {
    let uv = v.uvq.xy / v.uvq.z;
    let c = textureSample(tex, samp, u.crop.xy + uv * u.crop.zw);
    let a = signal(share(uv, u.soft), u.blend_gamma) * textureSampleLevel(mask, samp, uv, 0.0).r * u.opacity;
    return O(vec4<f32>(c.rgb * u.light * a, a), vec4<f32>(1.0));
}
"#;
const LAST_WGSL: &str = r#"
struct U { gain: vec4<f32>, lift: vec4<f32>, gamma: f32, brightness: f32, _p: f32, _q: f32 };
@group(0) @binding(0) var light: texture_2d<f32>;
@group(0) @binding(1) var shape: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: U;
@vertex
fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> { return vec4<f32>(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0); }
@fragment
fn fs(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
    let c = textureLoad(light, vec2<i32>(p.xy), 0);
    let g = textureLoad(shape, vec2<i32>(p.xy), 0).r;
    var rgb = c.rgb * u.gain.rgb + u.lift.rgb * max(0.0, g - c.a);
    rgb = pow(max(rgb * u.brightness, vec3<f32>(0.0)), vec3<f32>(1.0 / u.gamma));
    return vec4<f32>(rgb, 1.0);
}
"#;
const LIGHT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;
const SHAPE: wgpu::TextureFormat = wgpu::TextureFormat::R8Unorm;

/// What one piece keeps between draws.
#[derive(Default)]
struct Slot { mesh: Option<(Vec<f32>, wgpu::Buffer)>, u: Option<wgpu::Buffer>, mask: Drawn, left: Option<Instant> }
struct Targets { key: (u32, u32, u32), ms: Option<[wgpu::TextureView; 2]>, one: [wgpu::TextureView; 2] }

/// Compiled once for each target and kept for good, as the warp's are: an object comes and goes with its picture, and each
/// time it did they were compiled again, in the show.
type Pipes = (wgpu::RenderPipeline, wgpu::RenderPipeline, wgpu::Sampler);
static PIPES: crate::PerDevice<(u32, wgpu::TextureFormat), Pipes> = crate::PerDevice::new();
/// What is not used any more is kept this long: an object without a picture has one again in a moment.
const KEPT: Duration = Duration::from_secs(10);

struct Stack { samp: wgpu::Sampler, lay: wgpu::RenderPipeline, last: wgpu::RenderPipeline, samples: u32, format: wgpu::TextureFormat, u: wgpu::Buffer, none: wgpu::TextureView, targets: Option<Targets>, slots: HashMap<String, Slot> }

fn floats(v: &[f64]) -> Vec<u8> { v.iter().flat_map(|x| (*x as f32).to_le_bytes()).collect() }
fn uniform(gpu: &Gpu, have: &mut Option<wgpu::Buffer>, v: &[f64]) -> wgpu::Buffer {
    let b = have.get_or_insert_with(|| gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some("piece u"), size: v.len() as u64 * 4, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false }));
    gpu.queue.write_buffer(b, 0, &floats(v));
    b.clone()
}

impl Stack {
    fn new(gpu: &Gpu, samples: u32, format: wgpu::TextureFormat) -> Self {
        let (lay, last, samp) = Self::pipes(gpu, samples, format);
        Stack { samp, lay, last, samples, format, u: uniform(gpu, &mut None, &[0.0; 12]), none: one_channel(gpu, 1, 1, &[255]), targets: None, slots: HashMap::new() }
    }

    fn pipes(gpu: &Gpu, samples: u32, format: wgpu::TextureFormat) -> Pipes { PIPES.get(&gpu.device, (samples, format), || Self::compile(&gpu.device, samples, format)) }
    fn compile(d: &wgpu::Device, samples: u32, format: wgpu::TextureFormat) -> Pipes {
        let module = |label, text: String| d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some(label), source: wgpu::ShaderSource::Wgsl(text.into()) });
        let (lay, last) = (module("piece", format!("{}{LAY_WGSL}", projector::blend_wgsl())), module("pieces, last pass", LAST_WGSL.into()));
        // Premultiplied `over` for the light and its opacity; the shape is the largest of all, so an overlap counts once.
        let over = wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING;
        let most = { let c = wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Max }; wgpu::BlendState { color: c, alpha: c } };
        let to = |format, blend| Some(wgpu::ColorTargetState { format, blend, write_mask: wgpu::ColorWrites::ALL });
        let pipe = |label, module: &wgpu::ShaderModule, buffers: &[Option<wgpu::VertexBufferLayout>], targets: &[Option<wgpu::ColorTargetState>], count| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(label), layout: None,
            vertex: wgpu::VertexState { module, entry_point: Some("vs"), buffers, compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module, entry_point: Some("fs"), targets, compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: wgpu::MultisampleState { count, ..Default::default() }, multiview_mask: None, cache: None,
        });
        let mesh = wgpu::VertexBufferLayout { array_stride: 20, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x2, 1 => Float32x3] };
        (pipe("piece", &lay, &[Some(mesh)], &[to(LIGHT, Some(over)), to(SHAPE, Some(most))], samples), pipe("pieces, last pass", &last, &[], &[to(format, None)], 1), projector::content_sampler(d))
    }

    /// `list`: back to front, each with the light of its surface (its opacity in the document) and its picture.
    fn draw(&mut self, gpu: &Gpu, list: &[(&Piece, f64, &wgpu::Texture)], machine: &Opts, target: &wgpu::TextureView, w: u32, h: u32) {
        use wgpu::util::DeviceExt;
        let d = &gpu.device;
        let key = (w, h, self.samples);
        if self.targets.as_ref().map(|t| t.key) != Some(key) {
            let make = |format, count, usage| d.create_texture(&wgpu::TextureDescriptor { label: Some("pieces"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: count,
                dimension: wgpu::TextureDimension::D2, format, usage, view_formats: &[] }).create_view(&Default::default());
            let draw = wgpu::TextureUsages::RENDER_ATTACHMENT;
            self.targets = None;   // the old ones first: at 4K they are some 370 MB
            self.targets = Some(Targets { key, ms: (self.samples > 1).then(|| [LIGHT, SHAPE].map(|f| make(f, self.samples, draw))), one: [LIGHT, SHAPE].map(|f| make(f, 1, draw | wgpu::TextureUsages::TEXTURE_BINDING)) });
        }
        // One that is gone keeps its mask for a while: it may be back with its next picture.
        self.slots.retain(|id, s| { if list.iter().any(|p| p.0.id == *id) { s.left = None; } else { s.left.get_or_insert_with(Instant::now); } s.left.is_none_or(|t| t.elapsed() < KEPT) });
        let mut ready = Vec::new();
        for (p, light, content) in list {
            let slot = self.slots.entry(p.id.clone()).or_default();
            let geo = projector::geometry(&p.opts(machine));
            if slot.mesh.as_ref().map(|m| &m.0) != Some(&geo) {
                let b = d.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("piece mesh"), contents: &geo.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>(), usage: wgpu::BufferUsages::VERTEX });
                slot.mesh = Some((geo, b));
            }
            let (s, c) = (p.soft, p.crop);
            let u = uniform(gpu, &mut slot.u, &[s[0], s[1], s[2], s[3], c[0], c[1], c[2], c[3], p.blend_gamma, p.opacity, *light, 0.0]);
            let mask = match &p.mask { Some(m) => slot.mask.get(gpu, m, size_on(&p.pin, p.bezier.as_ref(), w, h)), None => &self.none };
            let view = content.create_view(&Default::default());
            let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.lay.get_bind_group_layout(0), entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&view) },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&self.samp) },
                wgpu::BindGroupEntry { binding: 2, resource: u.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(mask) },
            ] });
            let (geo, b) = slot.mesh.as_ref().unwrap();
            ready.push((bind, b.clone(), (geo.len() / 5) as u32));
        }
        let (g, l) = (machine.color_gain, machine.black_lift);
        gpu.queue.write_buffer(&self.u, 0, &floats(&[g[0], g[1], g[2], 0.0, l[0], l[1], l[2], 0.0, machine.gamma, machine.brightness, 0.0, 0.0]));
        let t = self.targets.as_ref().unwrap();
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let to = |i: usize| { let (view, resolve_target) = match &t.ms { Some(m) => (&m[i], Some(&t.one[i])), None => (&t.one[i], None) };
                Some(wgpu::RenderPassColorAttachment { view, depth_slice: None, resolve_target, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: if resolve_target.is_some() { wgpu::StoreOp::Discard } else { wgpu::StoreOp::Store } } }) };
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("pieces"), color_attachments: &[to(0), to(1)], ..Default::default() });
            pass.set_pipeline(&self.lay);
            for (bind, mesh, n) in &ready { pass.set_bind_group(0, bind, &[]); pass.set_vertex_buffer(0, mesh.slice(..)); pass.draw(0..*n, 0..1); }
        }
        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.last.get_bind_group_layout(0), entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&t.one[0]) },
            wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&t.one[1]) },
            wgpu::BindGroupEntry { binding: 2, resource: self.u.as_entire_binding() },
        ] });
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("pieces, last pass"), color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: target, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })], ..Default::default() });
            pass.set_pipeline(&self.last); pass.set_bind_group(0, &bind, &[]); pass.draw(0..3, 0..1);
        }
        gpu.queue.submit([enc.finish()]);
    }
}

/// The pieces of one projector as published: each with the light of its surface (its opacity in the document).
pub type List = Vec<(Piece, f64)>;
pub type Pictures = HashMap<String, (u64, Arc<Picture>)>;

/// What one projector's presenter keeps for all this.
#[derive(Default)]
pub struct Painter { contents: HashMap<String, (u64, wgpu::Texture)>, warp: Option<projector::Warp>, stack: Option<Stack>, mask: Drawn, way: Way, since: Option<Instant>, warm: bool }
/// How the last picture was drawn: `since` when, `rest` lets go what the other ways keep.
#[derive(Clone, Copy, Default, PartialEq)]
enum Way { #[default] Black, Alone, Stack }

impl Painter {
    /// Onto a `w` x `h` target, bottom-up. `pics`: by surface; a piece without one is left out. Returns how many were new.
    pub fn draw(&mut self, gpu: &Gpu, list: &List, pics: &Pictures, machine: &Opts, target: &wgpu::TextureView, format: wgpu::TextureFormat, w: u32, h: u32) -> u32 {
        let mut new = 0;
        let samples = if machine.aa > 1 { 4 } else { 1 };
        // Both ways at the first picture: later the second one would be compiled at the moment another object appears.
        if !self.warm { self.warm = true; Stack::pipes(gpu, samples, format); projector::Warp::warm(gpu, format, samples); }
        self.contents.retain(|s, _| pics.contains_key(s) && list.iter().any(|(p, _)| p.surface == *s));
        for (p, _) in list {
            let Some((g, pic)) = pics.get(&p.surface) else { continue };
            if self.contents.get(&p.surface).map(|c| c.0) == Some(*g) { continue; }
            let reuse = self.contents.remove(&p.surface).map(|c| c.1);
            self.contents.insert(p.surface.clone(), (*g, match &pic.tex {
                Some(t) => projector::content_texture_from_into(gpu, t, pic.crop.unwrap_or([0, 0, pic.w, pic.h]), reuse),
                None => projector::content_texture_into(gpu, pic.w, pic.h, &pic.rgba, reuse),
            }));
            new += 1;
        }
        let there: Vec<(&Piece, f64, &wgpu::Texture)> = list.iter().filter_map(|(p, l)| Some((p, *l, &self.contents.get(&p.surface)?.1))).collect();
        // By the LIST, not by the pictures there are: an outline must not change when another picture comes.
        let alone = list.len() == 1 && list[0].0.plain();
        let way = if there.is_empty() { Way::Black } else if alone { Way::Alone } else { Way::Stack };
        if self.way != way { (self.way, self.since) = (way, Some(Instant::now())); }
        if there.is_empty() {
            let mut enc = gpu.device.create_command_encoder(&Default::default());
            enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("black"), color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: target, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })], ..Default::default() });
            gpu.queue.submit([enc.finish()]);
        } else if alone {
            let (p, light, ct) = there[0];
            // As one picture has it: the surface's opacity is part of the brightness.
            let o = Opts { brightness: machine.brightness * light, ..p.opts(machine) };
            self.warp.get_or_insert_with(|| projector::Warp::new(gpu)).draw(gpu, ct, &o, target, format, w, h);
        } else {
            if self.stack.as_ref().is_some_and(|s| (s.samples, s.format) != (samples, format)) { self.stack = None; }
            self.stack.get_or_insert_with(|| Stack::new(gpu, samples, format)).draw(gpu, &there, machine, target, w, h);
        }
        new
    }

    /// Asked in every pass, also when nothing is drawn: at 4K the targets that are not used are hundreds of megabytes.
    pub fn rest(&mut self) {
        if self.since.is_none_or(|t| t.elapsed() < KEPT) { return; }
        if self.way != Way::Stack { self.stack = None; }
        if self.way != Way::Alone { self.warp = None; }
        self.since = None;
    }

    /// The mask of a projector's ONE picture (`output.projMask`), for `projector::Warp::draw_masked` and `draw_baked_masked`.
    pub fn mask(&mut self, gpu: &Gpu, m: &Arc<Mask>, o: &Opts, baked: bool, w: u32, h: u32) -> wgpu::TextureView {
        // With a calibration file the corners say nothing: the picture is about as large as the projector.
        let size = if baked { size_on(&[[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]], None, w, h) } else { size_on(&o.pin, o.bezier.as_ref(), w, h) };
        self.mask.get(gpu, m, size).clone()
    }
}

/// Offscreen, top row first (as `projector::render`): one projector's list with these pictures, for `--project-once` and the tests.
pub fn render(gpu: &Gpu, painter: &mut Painter, list: &List, pics: &Pictures, machine: &Opts, w: u32, h: u32) -> Result<Vec<u8>, String> {
    projector::raster(gpu, w, h, |t, f| { painter.draw(gpu, list, pics, machine, t, f, w, h); })
}

#[cfg(test)]
#[path = "pieces_tests.rs"]
mod tests;
