//! E4b — THE FRAME'S LAST STEP in the engine's 3D view: the scene is drawn into a linear HDR target (Rgba16Float), and
//! this turns it into what the window shows.
//!
//!   - SHADED: a straight copy — the swapchain is sRGB, so linear in, display out, exactly as before;
//!   - RENDERED (the editor's RenderedMode.tsx): BLOOM — three's BloomNode(strength 0.8, radius 0.4, threshold 0.6)
//!     LINE FOR LINE (D4a-1, plans/engine-d4-beams-views.md): a luminosity high-pass at half resolution, then five
//!     levels, each half the last, each blurred by a separable GAUSSIAN of 6 / 10 / 14 / 18 / 22 taps at its own
//!     resolution (σ = taps / 3, three's coefficients), summed with the radius-lerped factors × the strength into a
//!     half-resolution glow added to the frame — then AgX tone mapping at exposure 1.1 (three.js ToneMapping AgX,
//!     line for line) — over EVERYTHING, screens included, as the editor's render pipeline does ("colours are tone-
//!     mapped: use Shaded to judge content" says its button).
//!     Before D4a-1 the bloom was a 13-tap dual-filter chain: the same five levels and weights, a fraction of the
//!     spread — next to an emissive panel the floor read 6 where the editor reads 33, and the editor's veil over a
//!     hazy rig (the wide levels reach ~700 px at 4K) was missing.
//!
//! One module, one bind layout (a texture, a sampler, a small uniform) for every pass.

pub const HDR: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;
const LEVELS: usize = 5;
/// three's BloomNode as RenderedMode uses it: strength, radius, threshold; RenderedMode's exposure.
/// V1 (owner 2026-11-29: "the bloom is washing out the rendered scene"): the glow round a light is the HAZE's now —
/// traced per pixel, equiangular at the lens (view3d cs_beams) — so the bloom is only what a lens does to a light it
/// looks at: from 2.0 (well past white), a quarter of three's strength, and no pixel feeding it more than 8 (the shader's BLOOM_CAP). Three's
/// 0.6 / 0.8, uncapped, spread every lit pool and beam over the whole frame once beams kept their flux (Q1).
const STRENGTH: f32 = 0.2;
const RADIUS: f32 = 0.4;
const THRESHOLD: f32 = 2.0;
const EXPOSURE: f32 = 1.1;
/// UnrealBloom's bloomFactors (1, 0.8, 0.6, 0.4, 0.2) lerped toward their mirror (1.2 − f) by the radius: the wider
/// levels weigh in more as the radius grows. × the strength, as compositePass ends (and × scene3D.glowStrength, in finish).
fn bloom_factor(i: usize, strength: f32, radius: f32) -> f32 { let f = [1.0f32, 0.8, 0.6, 0.4, 0.2][i]; (f + (1.2 - f - f) * radius) * strength }
/// The project's bloom and exposure (scene3D.render — the 3D inspector's Rendering section); absent, the constants above.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Bloom { pub strength: f32, pub radius: f32, pub threshold: f32, pub exposure: f32 }
impl Default for Bloom { fn default() -> Self { Bloom { strength: STRENGTH, radius: RADIUS, threshold: THRESHOLD, exposure: EXPOSURE } } }
/// BloomNode's kernelSizeArray — the taps of each level's Gaussian (one side, centre included) — and smoothWidth.
const KERNELS: [usize; LEVELS] = [6, 10, 14, 18, 22];
const SMOOTH_WIDTH: f32 = 0.01;
/// One blur pass's uniform: direction + 1 / the level's size, the tap count, 24 coefficients (6 × vec4).
const BLUR_UBYTES: usize = 16 + 16 + 6 * 16;

/// ARTLUX_VIEW3D_BLOOM=0: Rendered without the glow — a diagnostic (the ARTLUX_VIEW3D_BEAMS=0 pattern), so a test that
/// measures LIGHT on a floor is not reading the glow of the pool next to it (D4a-1: three's wide levels spread a bright
/// pool's glow over a shadow a metre away). ARTLUX_VIEW3D_AO_ONLY=1 implies it: that frame is the occlusion term alone.
fn bloom_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_BLOOM").map_or(true, |v| v != "0")
        && !std::env::var("ARTLUX_VIEW3D_AO_ONLY").is_ok_and(|v| v == "1"))
}

/// three's `_getSeparableBlurMaterial`: NOT normalised — 0.39894 · e^(−½ i² / σ²) / σ, σ = taps / 3.
fn gaussian(taps: usize) -> Vec<f32> {
    let sigma = taps as f32 / 3.0;
    (0..taps).map(|i| 0.39894 * (-0.5 * (i * i) as f32 / (sigma * sigma)).exp() / sigma).collect()
}
/// three's setSize: half the drawing buffer, then each level half the last — Math.round each time.
fn level_sizes(w: u32, h: u32) -> [(u32, u32); LEVELS] {
    let mut out = [(1, 1); LEVELS];
    let (mut x, mut y) = ((w as f32 / 2.0).round(), (h as f32 / 2.0).round());
    for o in out.iter_mut() {
        *o = ((x as u32).max(1), (y as u32).max(1));
        x = (x / 2.0).round();
        y = (y / 2.0).round();
    }
    out
}

const SHADER: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> p: vec4<f32>;   // x: rendered, y: threshold, z: weight (up) / strength (final), w: texel size x (down)
@group(1) @binding(0) var bloom: texture_2d<f32>;

struct FOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> FOut {
  let xy = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  var o: FOut;
  o.pos = vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec2<f32>(xy.x, 1.0 - xy.y);
  return o;
}

const BLOOM_CAP: f32 = 8.0;
fn luma(c: vec3<f32>) -> f32 { return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722)); }

// BloomNode's luminosityHighPass, into the half-resolution bright target: mix(0, texel, smoothstep(t, t + w, lum)).
@fragment fn fs_high(i: FOut) -> @location(0) vec4<f32> {
  let c = textureSample(src, samp, i.uv);
  let l = luma(c.rgb);
  // V1: capped — a beam seen head-on is thousands; its glare is not.
  return vec4<f32>(c.rgb * min(1.0, BLOOM_CAP / max(l, 1e-4)) * smoothstep(p.y, p.y + p.z, l), c.a);
}

// three.js AgXToneMapping (src/renderers/shaders/ShaderChunk/tonemapping_pars_fragment.glsl.js).
fn agx_contrast(x: vec3<f32>) -> vec3<f32> {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
fn agx(c0: vec3<f32>, exposure: f32) -> vec3<f32> {
  let srgb_to_2020 = mat3x3<f32>(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956);
  let r2020_to_srgb = mat3x3<f32>(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
  let inset = mat3x3<f32>(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);
  let outset = mat3x3<f32>(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
  let min_ev = -12.47393;
  let max_ev = 4.026069;
  var c = c0 * exposure;
  c = srgb_to_2020 * c;
  c = inset * c;
  c = max(c, vec3<f32>(1e-10));
  c = log2(c);
  c = (c - min_ev) / (max_ev - min_ev);
  c = clamp(c, vec3<f32>(0.0), vec3<f32>(1.0));
  c = agx_contrast(c);
  c = outset * c;
  c = pow(max(vec3<f32>(0.0), c), vec3<f32>(2.2));
  c = r2020_to_srgb * c;
  return clamp(c, vec3<f32>(0.0), vec3<f32>(1.0));
}

// RenderedMode: renderOutput(lit + glow) — the glow is BloomNode's output (its composite, strength already in it).
@fragment fn fs_final(i: FOut) -> @location(0) vec4<f32> {
  var c = textureSample(src, samp, i.uv).rgb;
  if (p.x > 0.5) {
    c = c + textureSample(bloom, samp, i.uv).rgb;
    c = agx(c, p.w);
  }
  return vec4<f32>(c, 1.0);
}
"#;

const FULL_VS: &str = r#"
struct FOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> FOut {
  let xy = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  var o: FOut;
  o.pos = vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec2<f32>(xy.x, 1.0 - xy.y);
  return o;
}
"#;

// BloomNode's separableBlurPass: the centre × c[0], then each tap i both ways × c[i], the offset direction × invSize × i
// — invSize being the OUTPUT level's texel, whatever the input's size (three's; the input is sampled bilinearly).
const BLUR: &str = r#"
struct B { dir: vec4<f32>, k: vec4<f32>, c: array<vec4<f32>, 6> };   // dir.xy direction, dir.zw 1 / level size; k.x taps
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> b: B;
fn coef(i: i32) -> f32 { return b.c[i / 4][i % 4]; }
@fragment fn fs_blur(i: FOut) -> @location(0) vec4<f32> {
  var sum = textureSample(src, samp, i.uv).rgb * coef(0);
  let n = i32(b.k.x);
  for (var k = 1; k < n; k = k + 1) {
    let off = b.dir.xy * b.dir.zw * f32(k);
    sum += (textureSample(src, samp, i.uv + off).rgb + textureSample(src, samp, i.uv - off).rgb) * coef(k);
  }
  return vec4<f32>(sum, 1.0);
}
"#;

// BloomNode's compositePass: Σ lerp(factor_i, 1.2 − factor_i, radius) · blur_i, × strength (folded into f on the CPU).
const COMPOSITE: &str = r#"
@group(0) @binding(0) var b0: texture_2d<f32>;
@group(0) @binding(1) var b1: texture_2d<f32>;
@group(0) @binding(2) var b2: texture_2d<f32>;
@group(0) @binding(3) var b3: texture_2d<f32>;
@group(0) @binding(4) var b4: texture_2d<f32>;
@group(0) @binding(5) var samp: sampler;
@group(0) @binding(6) var<uniform> f: array<vec4<f32>, 2>;
@fragment fn fs_comp(i: FOut) -> @location(0) vec4<f32> {
  let c = textureSample(b0, samp, i.uv).rgb * f[0].x + textureSample(b1, samp, i.uv).rgb * f[0].y
        + textureSample(b2, samp, i.uv).rgb * f[0].z + textureSample(b3, samp, i.uv).rgb * f[0].w
        + textureSample(b4, samp, i.uv).rgb * f[1].x;
  return vec4<f32>(c, 1.0);
}
"#;

pub struct Post {
    layout: wgpu::BindGroupLayout,
    bloom_layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    high: wgpu::RenderPipeline,
    blur: wgpu::RenderPipeline,
    comp: wgpu::RenderPipeline,
    comp_layout: wgpu::BindGroupLayout,
    fin: wgpu::RenderPipeline,
    /// Per size: the HDR resolve target and the bloom chain (views), and their bind groups.
    sized: Option<Sized>,
    dummy_bloom: wgpu::BindGroup,
}
struct Sized {
    size: (u32, u32),
    hdr: wgpu::TextureView,
    /// Rendered: the frame with ambient occlusion laid in (ao.rs writes it) — what the bloom and the tone map read.
    lit: wgpu::TextureView,
    /// R3-2: the same as a texture — DLSS reads it and DLAA's output is copied back into it.
    lit_tex: wgpu::Texture,
    /// BloomNode's targets: the bright pass (half size), and per level a horizontal and a vertical one; the
    /// composite is written into horizontal[0] (three's — the glow the final pass adds).
    bright: wgpu::TextureView,
    horiz: Vec<wgpu::TextureView>,
    vert: Vec<wgpu::TextureView>,
    high_bind: wgpu::BindGroup,
    /// Per level: the horizontal pass's bind (bright or the previous level's vertical) and the vertical's (horiz[i]).
    blur_binds: Vec<(wgpu::BindGroup, wgpu::BindGroup)>,
    comp_bind: wgpu::BindGroup,
    final_bind: wgpu::BindGroup,
    final_lit: wgpu::BindGroup,
    final_bloom: wgpu::BindGroup,
    ubufs: Vec<wgpu::Buffer>,
    /// The composite's factors (bloom_factor × the glow) and the glow and bloom they were last written for.
    comp_u: wgpu::Buffer,
    glow: std::cell::Cell<(f32, Bloom)>,
}

impl Post {
    pub fn new(d: &wgpu::Device, surface_format: wgpu::TextureFormat) -> Post {
        let module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("view3d post"), source: wgpu::ShaderSource::Wgsl(SHADER.into()) });
        let layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("post"), entries: &[
            wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
            wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
            wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        ] });
        let bloom_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("post bloom"), entries: &[
            wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
        ] });
        let one = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout)], immediate_size: 0 });
        let two = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout), Some(&bloom_layout)], immediate_size: 0 });
        let pipe = |label: &str, pl: &wgpu::PipelineLayout, fs: &str, fmt: wgpu::TextureFormat, blend: Option<wgpu::BlendState>| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(label), layout: Some(pl),
            vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_full"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some(fs), targets: &[Some(wgpu::ColorTargetState { format: fmt, blend, write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        });
        let sampler = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
            address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
        let t = d.create_texture(&wgpu::TextureDescriptor { label: Some("no bloom"), size: wgpu::Extent3d { width: 1, height: 1, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: HDR, usage: wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
        let dummy_bloom = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &bloom_layout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&t.create_view(&Default::default())) }] });
        let full = |name: &str, body: &str| d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some(name), source: wgpu::ShaderSource::Wgsl(format!("{FULL_VS}{body}").into()) });
        let blur_module = full("bloom blur", BLUR);
        let comp_module = full("bloom composite", COMPOSITE);
        let tex_entry = |b: u32| wgpu::BindGroupLayoutEntry { binding: b, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None };
        let comp_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("bloom composite"), entries: &[
            tex_entry(0), tex_entry(1), tex_entry(2), tex_entry(3), tex_entry(4),
            wgpu::BindGroupLayoutEntry { binding: 5, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
            wgpu::BindGroupLayoutEntry { binding: 6, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
        ] });
        let comp_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&comp_layout)], immediate_size: 0 });
        let pipe_in = |label: &str, m: &wgpu::ShaderModule, pl: &wgpu::PipelineLayout, fs: &str| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(label), layout: Some(pl),
            vertex: wgpu::VertexState { module: m, entry_point: Some("vs_full"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: m, entry_point: Some(fs), targets: &[Some(wgpu::ColorTargetState { format: HDR, blend: None, write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        });
        Post {
            high: pipe("bloom high pass", &one, "fs_high", HDR, None),
            blur: pipe_in("bloom blur", &blur_module, &one, "fs_blur"),
            comp: pipe_in("bloom composite", &comp_module, &comp_pl, "fs_comp"),
            fin: pipe("view3d final", &two, "fs_final", surface_format, None),
            layout, bloom_layout, comp_layout, sampler, sized: None, dummy_bloom,
        }
    }

    /// The HDR target and the bloom chain at this size (re-created when it changes).
    pub fn ensure(&mut self, d: &wgpu::Device, w: u32, h: u32) {
        if self.sized.as_ref().map(|s| s.size) != Some((w, h)) {
            let tex = |label: &str, w: u32, h: u32| d.create_texture(&wgpu::TextureDescriptor { label: Some(label), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: HDR,
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }).create_view(&Default::default());
            let hdr = tex("view3d hdr", w, h);
            let lit_tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("view3d lit"), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: HDR,
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[] });
            let lit = lit_tex.create_view(&Default::default());
            let sizes = level_sizes(w, h);
            let bright = tex("bloom bright", sizes[0].0, sizes[0].1);
            let horiz: Vec<wgpu::TextureView> = sizes.iter().map(|&(x, y)| tex("bloom h", x, y)).collect();
            let vert: Vec<wgpu::TextureView> = sizes.iter().map(|&(x, y)| tex("bloom v", x, y)).collect();
            let ubuf = |v: &[f32]| {
                let b = d.create_buffer(&wgpu::BufferDescriptor { label: Some("post params"), size: (v.len() * 4) as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: true });
                b.slice(..).get_mapped_range_mut().expect("a buffer mapped at creation").copy_from_slice(&v.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>());
                b.unmap();
                b
            };
            let bind = |view: &wgpu::TextureView, u: &wgpu::Buffer| d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.layout, entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(view) },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&self.sampler) },
                wgpu::BindGroupEntry { binding: 2, resource: u.as_entire_binding() },
            ] });
            let mut ubufs = Vec::new();
            let uh = ubuf(&[0.0, THRESHOLD, SMOOTH_WIDTH, 0.0]);
            let high_bind = bind(&lit, &uh);
            ubufs.push(uh);
            let mut blur_binds = Vec::new();
            for i in 0..LEVELS {
                let (lw, lh) = sizes[i];
                let coefs = gaussian(KERNELS[i]);
                let blur_u = |dx: f32, dy: f32| {
                    let mut v = vec![0f32; BLUR_UBYTES / 4];
                    v[..4].copy_from_slice(&[dx, dy, 1.0 / lw as f32, 1.0 / lh as f32]);
                    v[4] = KERNELS[i] as f32;
                    v[8..8 + coefs.len()].copy_from_slice(&coefs);
                    ubuf(&v)
                };
                let (ux, uy) = (blur_u(1.0, 0.0), blur_u(0.0, 1.0));
                blur_binds.push((bind(if i == 0 { &bright } else { &vert[i - 1] }, &ux), bind(&horiz[i], &uy)));
                ubufs.push(ux);
                ubufs.push(uy);
            }
            let factor = |i| bloom_factor(i, STRENGTH, RADIUS);
            // × scene3D.glowStrength: rewritten by `finish` when it (or the project's bloom) changes (`glow`).
            let uc = ubuf(&[factor(0), factor(1), factor(2), factor(3), factor(4), 0.0, 0.0, 0.0]);
            let comp_u = uc.clone();
            fn tv(b: u32, v: &wgpu::TextureView) -> wgpu::BindGroupEntry<'_> { wgpu::BindGroupEntry { binding: b, resource: wgpu::BindingResource::TextureView(v) } }
            let comp_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("bloom composite"), layout: &self.comp_layout, entries: &[
                tv(0, &vert[0]), tv(1, &vert[1]), tv(2, &vert[2]), tv(3, &vert[3]), tv(4, &vert[4]),
                wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::Sampler(&self.sampler) },
                wgpu::BindGroupEntry { binding: 6, resource: uc.as_entire_binding() },
            ] });
            ubufs.push(uc);
            let uf = ubuf(&[0.0, 0.0, 0.0, EXPOSURE]);
            let final_bind = bind(&hdr, &uf);
            let final_lit = bind(&lit, &uf);
            ubufs.push(uf);
            let final_bloom = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.bloom_layout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&horiz[0]) }] });
            self.sized = Some(Sized { size: (w, h), hdr, lit, lit_tex, bright, horiz, vert, high_bind, blur_binds, comp_bind, final_bind, final_lit, final_bloom, ubufs, comp_u, glow: std::cell::Cell::new((1.0, Bloom::default())) });
        }
    }
    /// The single-sample HDR target the scene's MSAA pass resolves into (after `ensure`).
    pub fn hdr(&self) -> Option<&wgpu::TextureView> { self.sized.as_ref().map(|s| &s.hdr) }
    /// The Rendered frame with ambient occlusion in it (written by ao.rs before `finish`).
    pub fn lit(&self) -> Option<&wgpu::TextureView> { self.sized.as_ref().map(|s| &s.lit) }
    /// R3-2: the AO'd frame as a texture (DLSS's colour input).
    pub fn lit_tex(&self) -> Option<&wgpu::Texture> { self.sized.as_ref().map(|s| &s.lit_tex) }

    /// The frame's last passes into `out`: bloom (Rendered only) and the final copy / tone map.
    /// `glow`: scene3D.glowStrength — the composite's factors × it (0: no bloom passes at all).
    pub fn finish(&self, q: &wgpu::Queue, enc: &mut wgpu::CommandEncoder, out: &wgpu::TextureView, rendered: bool, glow: f32, bl: Bloom) {
        let Some(s) = self.sized.as_ref() else { return };
        if s.glow.get() != (glow, bl) {
            s.glow.set((glow, bl));
            let f: Vec<f32> = (0..LEVELS).map(|i| bloom_factor(i, bl.strength, bl.radius) * glow).chain([0.0; 3]).collect();
            q.write_buffer(&s.comp_u, 0, &f.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>());
            // V1: the Glow slider also lowers where the glare starts — at 1 (the default) from 2.0, a lens's glare on
            // what is past white; at 3 from ~0.67, near three's 0.6 — so turning it up still makes the picture glow.
            q.write_buffer(&s.ubufs[0], 4, &(bl.threshold / glow.max(1.0)).to_le_bytes());
            // The tone map's exposure (the final pass's w).
            q.write_buffer(s.ubufs.last().expect("the final pass's"), 12, &bl.exposure.to_le_bytes());
        }
        // The final pass's mode (x): written each frame, the rest is fixed per size.
        q.write_buffer(s.ubufs.last().unwrap(), 0, &(if rendered { 1.0f32 } else { 0.0 }).to_le_bytes());
        let pass = |enc: &mut wgpu::CommandEncoder, view: &wgpu::TextureView, load: wgpu::LoadOp<wgpu::Color>, pipe: &wgpu::RenderPipeline, bind: &wgpu::BindGroup, bloom: Option<&wgpu::BindGroup>| {
            let mut p = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("view3d post"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment { view, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load, store: wgpu::StoreOp::Store } })],
                ..Default::default() });
            p.set_pipeline(pipe);
            p.set_bind_group(0, bind, &[]);
            if let Some(b) = bloom { p.set_bind_group(1, b, &[]); }
            p.draw(0..3, 0..1);
        };
        let bloom = rendered && bloom_on() && glow > 0.0;
        if bloom {
            // BloomNode.updateBefore: 1. the bright areas, 2. each level blurred across then down (the next level reads
            // this one's vertical result), 3. the composite into horizontal[0].
            let clear = wgpu::LoadOp::Clear(wgpu::Color::BLACK);
            pass(enc, &s.bright, clear, &self.high, &s.high_bind, None);
            for i in 0..LEVELS {
                pass(enc, &s.horiz[i], clear, &self.blur, &s.blur_binds[i].0, None);
                pass(enc, &s.vert[i], clear, &self.blur, &s.blur_binds[i].1, None);
            }
            pass(enc, &s.horiz[0], clear, &self.comp, &s.comp_bind, None);
        }
        pass(enc, out, wgpu::LoadOp::Clear(wgpu::Color::BLACK), &self.fin, if rendered { &s.final_lit } else { &s.final_bind }, Some(if bloom { &s.final_bloom } else { &self.dummy_bloom }));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn levels_are_three_s_sizes() {
        // 1920 × 1080: 960 × 540, 480 × 270, 240 × 135, 120 × 68 (135 / 2 = 67.5 → 68), 60 × 34.
        assert_eq!(level_sizes(1920, 1080), [(960, 540), (480, 270), (240, 135), (120, 68), (60, 34)]);
    }
    #[test]
    fn the_gaussians_are_three_s_and_sum_near_one() {
        for &k in &KERNELS {
            let c = gaussian(k);
            assert_eq!(c.len(), k);
            assert!(c.len() <= 24, "the uniform holds 24 coefficients");
            let sum = c[0] + 2.0 * c[1..].iter().sum::<f32>();
            assert!((sum - 1.0).abs() < 0.01, "{k}: {sum}");
        }
        // σ = 2: c[0] = 0.39894 / 2.
        assert!((gaussian(6)[0] - 0.19947).abs() < 1e-5);
    }
}
#[cfg(test)]
mod shader_tests {
    // The post shader through naga's WGSL front, validator and HLSL back — what DX12 pipeline creation does (view3d's
    // shader_tests: a type the HLSL writer cannot name panics the view).
    #[test]
    fn post_writes_hlsl() {
        let module = naga::front::wgsl::parse_str(super::SHADER).unwrap_or_else(|e| panic!("{}", e.emit_to_string(super::SHADER)));
        let info = naga::valid::Validator::new(naga::valid::ValidationFlags::all(), naga::valid::Capabilities::all()).validate(&module).expect("valid");
        let mut out = String::new();
        naga::back::hlsl::Writer::new(&mut out, &naga::back::hlsl::Options { shader_model: naga::back::hlsl::ShaderModel::V6_5, ..Default::default() },
            &naga::back::hlsl::PipelineOptions { entry_point: None }).write(&module, &info, None).expect("hlsl");
    }
}
