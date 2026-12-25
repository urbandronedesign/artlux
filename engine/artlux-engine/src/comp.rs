//! E3a — THE TIMELINE COMPOSITE in the engine (plans/native-engine.md E3: "timeline composite and blend modes
//! in-engine"). The app keeps evaluating the timeline (timeline.nativeLayers: which clip, its fades, gating);
//! this draws what `compositeLayers` draws with them, in Canvas2D's terms:
//!   - the canvas starts TRANSPARENT (clearRect), 8-bit RGBA, PREMULTIPLIED — as a 2D canvas stores it;
//!   - each track, back-most first, is `drawImage(d, 0, 0, w, h)`: stretched to the whole canvas, bilinear
//!     (imageSmoothingEnabled, quality 'low' — no mips), with globalAlpha = track opacity, and the clip's own
//!     alpha (content opacity × fades) baked into its picture first (fadedDrawable) — here, one multiply;
//!   - globalCompositeOperation: normal → source-over, add → lighter, screen, multiply — the W3C compositing
//!     formulas on premultiplied colour;
//!   - every draw lands in an 8-bit target (a ping-pong pair), as each Canvas2D draw does.
//!
//! A PLACED LAYER (ArtLux Interactive's "Transform 2D"): a layer may carry a place, a 2D affine in PIXELS OF THE CANVAS
//! (`Place`), and is then moved, turned and scaled as a sheet of the canvas's size about the canvas's centre. Nothing
//! outside it, its edges antialiased. It has a pipeline of its own, so a layer WITHOUT a place — every layer of ArtLux
//! Show — runs the very shader, uniforms and draw it always did, bit for bit.

const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;

const WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var dst: texture_2d<f32>;
struct U { alpha: f32, mode: u32, w: f32, h: f32 };
@group(0) @binding(3) var<uniform> u: U;
struct V { @builtin(position) p: vec4<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  var a = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  var o: V; o.p = vec4<f32>(a[i], 0.0, 1.0); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4<f32> {
  // drawImage(d, 0, 0, w, h): the destination pixel's centre maps to the same fraction of the source.
  let uv = v.p.xy / vec2<f32>(u.w, u.h);
  // premultiplied × globalAlpha, held in 8 bits before it is blended — measured: Chromium rounds the modulated
  // source first (an Add at 0.5 went from 288 channels apart, up to 2, to 12 within 1 once this was modelled).
  let s = round(textureSampleLevel(src, samp, uv, 0.0) * u.alpha * 255.0) / 255.0;
  let d = textureLoad(dst, vec2<i32>(v.p.xy), 0);
  var o: vec4<f32>;
  if (u.mode == 1u) {          // lighter: plus, clamped
    o = min(s + d, vec4<f32>(1.0));
  } else if (u.mode == 2u) {   // screen: cs + cb − cs·cb (premultiplied, separable)
    o = vec4<f32>(s.rgb + d.rgb - s.rgb * d.rgb, s.a + d.a - s.a * d.a);
  } else if (u.mode == 3u) {   // multiply: cs(1−ab) + cb(1−as) + cs·cb
    o = vec4<f32>(s.rgb * (1.0 - d.a) + d.rgb * (1.0 - s.a) + s.rgb * d.rgb, s.a + d.a - s.a * d.a);
  } else {                     // source-over
    o = s + d * (1.0 - s.a);
  }
  return o;
}
"#;

/// The placed layer. Its own module and entry: the shader above must not change by one instruction.
const PLACED_WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var dst: texture_2d<f32>;
struct U { alpha: f32, mode: u32, size: vec2<f32>, inv: vec4<f32>, t: vec2<f32>, taps: vec2<f32>, spread: vec2<f32>, edge: vec2<f32>, level: f32, pad0: f32, pad1: f32, pad2: f32 };
@group(0) @binding(3) var<uniform> u: U;
struct V { @builtin(position) p: vec4<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  var a = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  var o: V; o.p = vec4<f32>(a[i], 0.0, 1.0); return o;
}
// A pixel of the canvas (from its centre) → the layer's own pixel (from ITS centre).
fn local(q: vec2<f32>) -> vec2<f32> { return vec2<f32>(u.inv.x * q.x + u.inv.z * q.y, u.inv.y * q.x + u.inv.w * q.y); }
@fragment fn fs(v: V) -> @location(0) vec4<f32> {
  let d = textureLoad(dst, vec2<i32>(v.p.xy), 0);
  let q = v.p.xy - 0.5 * u.size - u.t;
  let l = local(q);
  // How much of this pixel the layer covers: its distance to each edge in SCREEN pixels, half a pixel of ramp on each
  // side. The two edges of an axis are added, not multiplied, so a layer thinner than a pixel fades instead of flashing.
  let near = clamp((l + 0.5 * u.size) * u.edge + 0.5, vec2<f32>(0.0), vec2<f32>(1.0));
  let far = clamp((0.5 * u.size - l) * u.edge + 0.5, vec2<f32>(0.0), vec2<f32>(1.0));
  let c = max(near + far - 1.0, vec2<f32>(0.0));
  let cover = c.x * c.y;
  if (cover <= 0.0) { return d; }
  // A layer made SMALLER is averaged over the pixel's footprint: one bilinear sample of a film at a
  // quarter of its size would shimmer as it moves. The spread grows from zero at full size, so nothing jumps when a
  // layer begins to shrink.
  let n = vec2<i32>(u.taps);
  var sum = vec4<f32>(0.0);
  for (var j = 0; j < n.y; j++) {
    for (var i = 0; i < n.x; i++) {
      let o = (vec2<f32>(f32(i), f32(j)) / max(u.taps - 1.0, vec2<f32>(1.0)) - 0.5 * step(vec2<f32>(1.5), u.taps)) * u.spread;
      sum += textureSampleLevel(src, samp, local(q + o) / u.size + 0.5, u.level);
    }
  }
  // From here on as above: held in 8 bits, then blended.
  let s = round(sum / (u.taps.x * u.taps.y) * cover * u.alpha * 255.0) / 255.0;
  var o: vec4<f32>;
  if (u.mode == 1u) { o = min(s + d, vec4<f32>(1.0)); }
  else if (u.mode == 2u) { o = vec4<f32>(s.rgb + d.rgb - s.rgb * d.rgb, s.a + d.a - s.a * d.a); }
  else if (u.mode == 3u) { o = vec4<f32>(s.rgb * (1.0 - d.a) + d.rgb * (1.0 - s.a) + s.rgb * d.rgb, s.a + d.a - s.a * d.a); }
  else { o = s + d * (1.0 - s.a); }
  return o;
}
"#;

/// Where a layer stands: `[a, b, c, d, e, f]`, the order of CSS `matrix()` and Canvas2D `transform()`:
///   x' = a·x + c·y + e      y' = b·x + d·y + f
/// x to the right, y DOWN, measured from the CENTRE of the canvas, one unit = one pixel of the canvas on both axes — so a
/// turn never shears, whatever the canvas's proportions. The layer at rest fills the canvas, so its centre is the origin.
pub type Place = [f64; 6];

/// A place from the tick. None = the layer as it always was: absent, not six numbers, or exactly the identity (the
/// unplaced path draws that one, so a transform brought back to rest gives back the very same bytes).
pub fn place_from(v: &serde_json::Value) -> Option<Place> {
    let a = v.as_array().filter(|a| a.len() == 6)?;
    let mut p = [0.0; 6];
    for (o, x) in p.iter_mut().zip(a) { *o = x.as_f64().filter(|x| x.is_finite())?; }
    (p != [1.0, 0.0, 0.0, 1.0, 0.0, 0.0]).then_some(p)
}

/// A layer that stands still beside layers that may move, its picture more than twice the canvas: drawn as a placed one at
/// rest, from the smaller copy that one reads. Else its look changed (the unplaced path skips texels) the moment it moved.
pub const AT_REST: Place = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
pub fn too_large(tex: &wgpu::Texture, w: u32, h: u32) -> bool { tex.width() > 2 * w || tex.height() > 2 * h }

/// The most samples along one axis: exact down to a sixteenth of the size.
const MAX_TAPS: f64 = 16.0;

/// The placed shader's uniforms, or None when nothing of the layer can be seen (flat, or outside the canvas): its draw is
/// then left out, since a transparent source changes nothing in any of the four blend modes.
/// `tex`: the picture's own size and its mip levels.
fn placed(p: &Place, alpha: f32, mode: u32, w: u32, h: u32, tex: (u32, u32, u32)) -> Option<[u8; 80]> {
    let [a, b, c, d, e, f] = *p;
    let (cw, ch) = (w as f64, h as f64);
    let det = a * d - b * c;
    if alpha <= 0.0 || !det.is_finite() || det.abs() < 1e-9 { return None; }
    // The box around it, one pixel wider than its soft edge.
    if e.abs() - (a.abs() * cw + c.abs() * ch) / 2.0 > cw / 2.0 + 1.0 || f.abs() - (b.abs() * cw + d.abs() * ch) / 2.0 > ch / 2.0 + 1.0 { return None; }
    let inv = [d / det, -b / det, -c / det, a / det];
    // One pixel of the canvas, to the right and down, in the layer's pixels: above 1 the layer is reduced that way.
    let foot = [inv[0].hypot(inv[1]), inv[2].hypot(inv[3])];
    let taps = foot.map(|l| (l - 1e-3).ceil().clamp(1.0, MAX_TAPS));
    let spread = foot.map(|l| (1.0 - 1.0 / l).max(0.0));
    let edge = [1.0 / inv[0].hypot(inv[2]), 1.0 / inv[1].hypot(inv[3])];
    // A picture much larger than what it covers (a 4K film on a strip of 100 lamps) leaves gaps between the samples: a
    // bilinear one covers two texels, so a smaller copy of the picture is read as soon as more than two lie between them. Not
    // sooner: a 4K film on a full-HD canvas would turn softer the moment it starts to move. The wider axis decides for both.
    let gap = (foot[0] / taps[0] * tex.0 as f64 / cw).max(foot[1] / taps[1] * tex.1 as f64 / ch);
    let level = ((gap - 1e-3).max(1.0).log2().ceil() - 1.0).clamp(0.0, tex.2.saturating_sub(1) as f64);
    let mut u = [0u8; 80];
    let mut put = |i: usize, x: [u8; 4]| u[i * 4..i * 4 + 4].copy_from_slice(&x);
    put(0, alpha.to_le_bytes());
    put(1, mode.to_le_bytes());
    for (i, x) in [cw, ch, inv[0], inv[1], inv[2], inv[3], e, f, taps[0], taps[1], spread[0], spread[1], edge[0], edge[1], level].into_iter().enumerate() { put(i + 2, (x as f32).to_le_bytes()); }
    Some(u)
}

/// A track to draw: its picture's texture (+ the picture's visible rect, normalised), the clip alpha, the
/// track's opacity and its blend mode as the timeline names it.
pub struct Layer<'a> { pub tex: &'a wgpu::Texture, pub alpha: f32, pub opacity: f32, pub blend: &'a str, pub place: Option<Place> }

pub struct Compositor { pipe: wgpu::RenderPipeline, placed: std::sync::OnceLock<wgpu::RenderPipeline>, layout: wgpu::BindGroupLayout, samp: wgpu::Sampler }

impl Compositor {
    pub fn new(gpu: &crate::Gpu) -> Compositor {
        let d = &gpu.device;
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("timeline composite"), source: wgpu::ShaderSource::Wgsl(WGSL.into()) });
        let tex = |b: u32, filterable: bool| wgpu::BindGroupLayoutEntry { binding: b, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None };
        let layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("composite"), entries: &[
            tex(0, true),
            wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
            tex(2, false),
            wgpu::BindGroupLayoutEntry { binding: 3, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        ] });
        let pipe = Self::pipeline(d, &layout, &m, "timeline composite");
        let samp = d.create_sampler(&wgpu::SamplerDescriptor { label: Some("drawImage"), address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge,
            mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, mipmap_filter: wgpu::MipmapFilterMode::Nearest, ..Default::default() });
        Compositor { pipe, placed: std::sync::OnceLock::new(), layout, samp }
    }
    fn pipeline(d: &wgpu::Device, layout: &wgpu::BindGroupLayout, m: &wgpu::ShaderModule, label: &str) -> wgpu::RenderPipeline {
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(layout)], immediate_size: 0 });
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(label), layout: Some(&pl),
            vertex: wgpu::VertexState { module: m, entry_point: Some("vs"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: m, entry_point: Some("fs"), targets: &[Some(FORMAT.into())], compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        })
    }
    /// The placed layer's pipeline, made when it is first asked for: a show without places never compiles it. It takes some
    /// 20 ms on the thread that draws, so a host that will move layers says so early (`compPlace: {}`, runtime.rs).
    pub fn placed_pipe(&self, d: &wgpu::Device) -> &wgpu::RenderPipeline {
        self.placed.get_or_init(|| {
            let at = std::time::Instant::now();
            let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("placed layer"), source: wgpu::ShaderSource::Wgsl(PLACED_WGSL.into()) });
            let p = Self::pipeline(d, &self.layout, &m, "placed layer");
            eprintln!("artlux-engine: placed layers: pipeline ready in {:.0} ms", at.elapsed().as_secs_f64() * 1e3);
            p
        })
    }

    /// Composite `layers` (back-most first) into a fresh w × h picture: transparent, then each draw.
    pub fn render(&self, gpu: &crate::Gpu, w: u32, h: u32, layers: &[Layer]) -> wgpu::Texture {
        let d = &gpu.device;
        let mk = || d.create_texture(&wgpu::TextureDescriptor { label: Some("composite"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: FORMAT, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
        let mut a = mk();
        let mut b = mk();
        let mut enc = d.create_command_encoder(&Default::default());
        {
            // clearRect: transparent.
            let v = a.create_view(&Default::default());
            let _ = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("clear"), color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &v, depth_slice: None, resolve_target: None,
                ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } })], ..Default::default() });
        }
        let mut keep = Vec::new();   // the per-draw buffers and bind groups, alive until the submit
        for l in layers {
            let mode: u32 = match l.blend { "add" => 1, "screen" => 2, "multiply" => 3, _ => 0 };
            let alpha = (l.alpha.clamp(0.0, 1.0)) * l.opacity.clamp(0.0, 1.0);
            let mut plain = [0u8; 16];
            plain[0..4].copy_from_slice(&alpha.to_le_bytes());
            plain[4..8].copy_from_slice(&mode.to_le_bytes());
            plain[8..12].copy_from_slice(&(w as f32).to_le_bytes());
            plain[12..16].copy_from_slice(&(h as f32).to_le_bytes());
            let moved = match &l.place { None => None, Some(p) => match placed(p, alpha, mode, w, h, (l.tex.width(), l.tex.height(), l.tex.mip_level_count())) { Some(u) => Some(u), None => continue } };
            let ub: &[u8] = moved.as_ref().map_or(&plain, |u| u);
            let ubuf = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: ub.len() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            gpu.queue.write_buffer(&ubuf, 0, ub);
            let sv = l.tex.create_view(&wgpu::TextureViewDescriptor { mip_level_count: if moved.is_some() { None } else { Some(1) }, ..Default::default() });
            let dv = a.create_view(&Default::default());
            let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.layout, entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&sv) },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&self.samp) },
                wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&dv) },
                wgpu::BindGroupEntry { binding: 3, resource: ubuf.as_entire_binding() },
            ] });
            {
                let ov = b.create_view(&Default::default());
                let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("layer"), color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &ov, depth_slice: None, resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } })], ..Default::default() });
                pass.set_pipeline(if moved.is_some() { self.placed_pipe(d) } else { &self.pipe });
                pass.set_bind_group(0, &bind, &[]);
                pass.draw(0..3, 0..1);
            }
            keep.push((ubuf, bind));
            std::mem::swap(&mut a, &mut b);
        }
        gpu.queue.submit([enc.finish()]);
        drop(keep);
        a
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    use crate::test_gpu as gpu;
    /// A film's picture of the canvas's size: every pixel its own colour, so a wrong one is seen.
    fn chart(w: u32, h: u32) -> Vec<u8> { (0..w * h).flat_map(|i| { let (x, y) = (i % w, i / w); [(x * 7 % 251) as u8, (y * 5 % 241) as u8, ((x ^ y) & 255) as u8, 255] }).collect() }
    fn plain(w: u32, h: u32, c: [u8; 4]) -> Vec<u8> { (0..w * h).flat_map(|_| c).collect() }
    // Not projector::content_texture: its mips keep a pipeline per device, and a test elsewhere with a device of its own is
    // mistaken for this one (each has an instance of its own, so their ids are equal).
    fn tex(g: &crate::Gpu, w: u32, h: u32, px: &[u8]) -> wgpu::Texture {
        let t = g.device.create_texture(&wgpu::TextureDescriptor { label: Some("test film"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: FORMAT, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
        g.queue.write_texture(t.as_image_copy(), px, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w * 4), rows_per_image: Some(h) }, wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
        t
    }
    fn draw(g: &crate::Gpu, k: &Compositor, w: u32, h: u32, l: &[Layer]) -> Vec<u8> { crate::read_texture_rgba(g, &k.render(g, w, h, l), w, h) }
    fn at(px: &[u8], w: u32, x: u32, y: u32) -> [u8; 4] { let i = ((y * w + x) * 4) as usize; px[i..i + 4].try_into().unwrap() }
    fn turn(deg: f64, s: f64, e: f64, f: f64) -> Place { let (n, c) = deg.to_radians().sin_cos(); [c * s, n * s, -n * s, c * s, e, f] }
    /// A 16:9 and a portrait screen. (w − h) / 2 whole: a quarter turn then lands pixel on pixel.
    const SCREENS: [(u32, u32); 2] = [(320, 180), (180, 320)];

    #[test]
    fn a_place_is_six_numbers_and_the_identity_is_none() {
        assert_eq!(place_from(&json!([2, 0, 0, 2, 10.5, -3])), Some([2.0, 0.0, 0.0, 2.0, 10.5, -3.0]));
        for v in [json!(null), json!([1, 0, 0, 1, 0]), json!([1, 0, 0, 1, 0, null]), json!("x"), json!([1, 0, 0, 1, 0, 0]), json!([1.0, -0.0, 0, 1, 0, 0])] { assert_eq!(place_from(&v), None, "{v}"); }
    }

    #[test]
    fn what_cannot_be_seen_is_not_drawn() {
        let seen = |p: Place, a: f32| placed(&p, a, 0, 320, 180, (320, 180, 1)).is_some();
        assert!(seen([1.0, 0.0, 0.0, 1.0, 319.0, 0.0], 1.0) && seen([1.0, 0.0, 0.0, 1.0, 0.0, -179.0], 1.0));
        assert!(!seen([1.0, 0.0, 0.0, 1.0, 322.0, 0.0], 1.0) && !seen([1.0, 0.0, 0.0, 1.0, 0.0, -182.0], 1.0));
        assert!(!seen([0.0; 6], 1.0) && !seen([1.0, 1.0, 1.0, 1.0, 0.0, 0.0], 1.0), "flat");
        assert!(!seen([1.0, 0.0, 0.0, 1.0, 9.0, 0.0], 0.0), "opacity 0");
    }

    #[test]
    fn a_smaller_copy_is_read_only_when_samples_leave_gaps() {
        let level = |s: f64, w: u32, h: u32| f32::from_le_bytes(placed(&[s, 0.0, 0.0, s, 1.0, 0.0], 1.0, 0, w, h, (3840, 2160, 5)).unwrap()[64..68].try_into().unwrap());
        assert_eq!([level(1.0, 3840, 2160), level(0.2, 3840, 2160), level(1.0, 1920, 1080), level(0.3, 1920, 1080)], [0.0; 4], "a screen, at any usual size");
        assert_eq!([level(1.0, 960, 540), level(1.0, 480, 270), level(1.0, 100, 1)], [1.0, 2.0, 4.0]);
    }

    #[test]
    fn placed_layers_pixel_by_pixel() {
        let Some((g, _one)) = gpu() else { return };
        let k = Compositor::new(&g);
        for (w, h) in SCREENS {
            let src = chart(w, h);
            let t = tex(&g, w, h, &src);
            let one = |place, alpha| draw(&g, &k, w, h, &[Layer { tex: &t, alpha, opacity: 1.0, blend: "normal", place }]);
            assert!(one(None, 1.0) == src, "{w}x{h}: no place = the film's own bytes");

            // Moved by whole pixels: the same bytes, elsewhere; nothing where it was. Half outside on both axes.
            for (e, f) in [(40i32, -30i32), (w as i32 / 2, 0), (-(w as i32) / 2, h as i32 / 2)] {
                let got = one(Some([1.0, 0.0, 0.0, 1.0, e as f64, f as f64]), 1.0);
                for y in 0..h as i32 { for x in 0..w as i32 {
                    let (sx, sy) = (x - e, y - f);
                    let want = if sx >= 0 && sy >= 0 && sx < w as i32 && sy < h as i32 { at(&src, w, sx as u32, sy as u32) } else { [0; 4] };
                    assert_eq!(at(&got, w, x as u32, y as u32), want, "{w}x{h} moved ({e}, {f}) at ({x}, {y})");
                } }
            }

            // A quarter turn, clockwise: what was at the top is at the right. Not sheared: every pixel of the film that is
            // still on the canvas is there, unchanged. Exact up to the rounding of the sine (within 1).
            let got = one(Some(turn(90.0, 1.0, 0.0, 0.0)), 1.0);
            let o = (w as i32 - h as i32) / 2;
            for y in 0..h as i32 { for x in 0..w as i32 {
                let (sx, sy) = (y + o, h as i32 - 1 - (x - o));
                let want = if sx >= 0 && sy >= 0 && sx < w as i32 && sy < h as i32 { at(&src, w, sx as u32, sy as u32) } else { [0; 4] };
                let is = at(&got, w, x as u32, y as u32);
                assert!(is.iter().zip(want).all(|(a, b)| a.abs_diff(b) <= 1), "{w}x{h} turned at ({x}, {y}): {is:?}, not {want:?}");
            } }

            // Half the size: each pixel is the mean of four of the film's.
            let got = one(Some([0.5, 0.0, 0.0, 0.5, 0.0, 0.0]), 1.0);
            for y in 0..h { for x in 0..w {
                let is = at(&got, w, x, y);
                let inside = x >= w / 4 && x < w - w / 4 && y >= h / 4 && y < h - h / 4;
                let (sx, sy) = (2 * (x as i32 - w as i32 / 4), 2 * (y as i32 - h as i32 / 4));
                for c in 0..4 {
                    let want = if !inside { 0.0 } else { [(0, 0), (1, 0), (0, 1), (1, 1)].iter().map(|(i, j)| at(&src, w, (sx + i) as u32, (sy + j) as u32)[c] as f32).sum::<f32>() / 4.0 };
                    assert!((is[c] as f32 - want).abs() <= 1.0, "{w}x{h} half at ({x}, {y}) channel {c}: {}, not {want}", is[c]);
                }
            } }

            // Opacity: as the unplaced layer rounds it.
            let (faded, full) = (one(Some([1.0, 0.0, 0.0, 1.0, 40.0, 0.0]), 0.5), one(None, 0.5));
            for y in 0..h { for x in 40..w { assert_eq!(at(&faded, w, x, y), at(&full, w, x - 40, y)); } }
        }
    }

    /// Any angle: the area and the shape of a white sheet at 0.45 of the size, against what geometry says, and soft edges.
    #[test]
    fn a_turned_layer_keeps_its_shape_and_has_soft_edges() {
        let Some((g, _one)) = gpu() else { return };
        let k = Compositor::new(&g);
        for (w, h) in SCREENS {
            let t = tex(&g, w, h, &plain(w, h, [255; 4]));
            for deg in [7.0, 30.0, 45.0, 133.0] {
                let (e, f) = (6.25, -4.5);
                let px = draw(&g, &k, w, h, &[Layer { tex: &t, alpha: 1.0, opacity: 1.0, blend: "normal", place: Some(turn(deg, 0.45, e, f)) }]);
                let (n, c) = f64::to_radians(deg).sin_cos();
                let (mut area, mut mx, mut my, mut uu, mut vv, mut uv, mut soft) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0);
                for y in 0..h { for x in 0..w {
                    let a = at(&px, w, x, y)[3] as f64 / 255.0;
                    if a > 0.0 && a < 1.0 { soft += 1; }
                    let (dx, dy) = (x as f64 + 0.5 - w as f64 / 2.0 - e, y as f64 + 0.5 - h as f64 / 2.0 - f);
                    let (u, v) = (dx * c + dy * n, -dx * n + dy * c);   // along the layer's own axes
                    area += a; mx += a * dx; my += a * dy; uu += a * u * u; vv += a * v * v; uv += a * u * v;
                } }
                let (sw, sh) = (w as f64 * 0.45, h as f64 * 0.45);
                assert!((area / (sw * sh) - 1.0).abs() < 2e-3, "{w}x{h} at {deg}: area {area}");
                assert!((mx / area).abs() < 0.05 && (my / area).abs() < 0.05, "{w}x{h} at {deg}: its centre");
                // A rectangle's own moments: side² / 12 along each axis, none across. A sheared one has some across.
                assert!((uu / area * 12.0 / (sw * sw) - 1.0).abs() < 5e-3 && (vv / area * 12.0 / (sh * sh) - 1.0).abs() < 5e-3, "{w}x{h} at {deg}: its sides");
                assert!((uv / area).abs() < 0.2, "{w}x{h} at {deg}: sheared ({})", uv / area);
                assert!(soft > ((sw + sh) * 1.5) as usize, "{w}x{h} at {deg}: hard edges ({soft})");
            }
            // Half a pixel to the right: half a pixel of edge.
            let px = draw(&g, &k, w, h, &[Layer { tex: &t, alpha: 1.0, opacity: 1.0, blend: "normal", place: Some([0.5, 0.0, 0.0, 0.5, 0.5, 0.0]) }]);
            assert_eq!([w / 4 - 1, w / 4, w / 4 + 1].map(|x| at(&px, w, x, h / 2)[0]), [0, 128, 255]);
            assert_eq!([w - w / 4 - 1, w - w / 4, w - w / 4 + 1].map(|x| at(&px, w, x, h / 2)[0]), [255, 128, 0]);
        }
    }

    #[test]
    fn two_layers_and_every_blend_mode() {
        let Some((g, _one)) = gpu() else { return };
        let k = Compositor::new(&g);
        for (w, h) in SCREENS {
            let (back, top) = (tex(&g, w, h, &chart(w, h)), tex(&g, w, h, &plain(w, h, [40, 90, 160, 255])));
            let under = Layer { tex: &back, alpha: 1.0, opacity: 1.0, blend: "normal", place: None };
            let base = draw(&g, &k, w, h, &[Layer { place: None, ..under }]);
            for blend in ["normal", "add", "screen", "multiply"] {
                let two = |place| draw(&g, &k, w, h, &[Layer { place: None, ..under }, Layer { tex: &top, alpha: 0.6, opacity: 1.0, blend, place }]);
                let (full, moved) = (two(None), two(Some([1.0, 0.0, 0.0, 1.0, w as f64 / 2.0, 0.0])));
                for y in 0..h { for x in 0..w {
                    // Beside the layer the picture under it, untouched; under it, the unplaced blend.
                    let want = if x < w / 2 { at(&base, w, x, y) } else { at(&full, w, x, y) };
                    assert_eq!(at(&moved, w, x, y), want, "{w}x{h} {blend} at ({x}, {y})");
                } }
            }
            // A layer that is outside leaves the others exactly as they were.
            assert!(draw(&g, &k, w, h, &[Layer { place: None, ..under }, Layer { tex: &top, alpha: 1.0, opacity: 1.0, blend: "normal", place: Some([1.0, 0.0, 0.0, 1.0, 0.0, 9999.0]) }]) == base);
        }
    }
}
