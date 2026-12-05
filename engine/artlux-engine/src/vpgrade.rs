//! UX6 (plans/vp-ux.md §5.3) — EXPOSURE OF A VIRTUAL CAMERA PICTURE, for Shoot mode's inner / outer exposure.
//!
//! The host sends `content.vpExposure` (stops) on a VP_CAMERA surface. Both looks (vpworld.rs's simple renderer and the
//! full-look presenter) end in a top-down picture; this pass copies that picture into a fresh texture with its colour
//! scaled by 2^stops IN LINEAR LIGHT (the picture's 8-bit values are sRGB-encoded — the runtime's pictures are display
//! referred — so: decode, scale, encode; an `*Srgb` format is already decoded by the sampler and re-encoded on write).
//! Alpha is kept. A fresh texture per graded frame for the same reason as vpworld's flip: a projector presenter on
//! another thread may still hold the last one.
//!
//! COST: one fullscreen triangle per NEW picture (or per exposure change), and nothing at 0 stops — the runtime hands
//! the ungraded picture straight through.

use crate::Gpu;
use std::collections::HashMap;

const SHADER: &str = r#"
struct U { gain: f32, manual: f32, _a: f32, _b: f32 };
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<uniform> u: U;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  return vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
}
fn dec(c: vec3<f32>) -> vec3<f32> { return select(pow((c + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045)); }
fn enc(c: vec3<f32>) -> vec3<f32> { return select(1.055 * pow(c, vec3<f32>(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3<f32>(0.0031308)); }
@fragment fn fs(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
  let t = textureLoad(src, vec2<i32>(i32(p.x), i32(p.y)), 0);
  var c = t.rgb;
  if (u.manual > 0.5) { c = enc(clamp(dec(c) * u.gain, vec3<f32>(0.0), vec3<f32>(1.0))); }
  else { c = clamp(c * u.gain, vec3<f32>(0.0), vec3<f32>(1.0)); }
  return vec4<f32>(c, t.a);
}
"#;

/// The grade pipelines, one per picture format (the two looks may hand different ones).
#[derive(Default)]
pub struct Grade { pipes: HashMap<wgpu::TextureFormat, wgpu::RenderPipeline> }

impl Grade {
    /// `src` (w × h, top-down) scaled by 2^stops; a new texture of the same format.
    pub fn apply(&mut self, gpu: &Gpu, src: &wgpu::Texture, w: u32, h: u32, stops: f32) -> wgpu::Texture {
        use wgpu::util::DeviceExt;
        let d = &gpu.device;
        let format = src.format();
        let pipe = self.pipes.entry(format).or_insert_with(|| {
            let module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("vp grade"), source: wgpu::ShaderSource::Wgsl(SHADER.into()) });
            d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("vp grade"), layout: None,
                vertex: wgpu::VertexState { module: &module, entry_point: Some("vs"), buffers: &[], compilation_options: Default::default() },
                fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs"), compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState { format, blend: None, write_mask: wgpu::ColorWrites::ALL })] }),
                primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
            })
        });
        let manual = if format.is_srgb() { 0.0f32 } else { 1.0 };
        let gain = 2f32.powf(stops.clamp(-8.0, 8.0));
        let ub = d.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("vp grade"), contents: &[gain, manual, 0.0, 0.0].iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), usage: wgpu::BufferUsages::UNIFORM });
        let out = d.create_texture(&wgpu::TextureDescriptor { label: Some("vp graded picture"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
        let sv = src.create_view(&Default::default());
        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pipe.get_bind_group_layout(0), entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&sv) },
            wgpu::BindGroupEntry { binding: 1, resource: ub.as_entire_binding() },
        ] });
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let ov = out.create_view(&Default::default());
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("vp grade"), color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: &ov, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })], ..Default::default() });
            pass.set_pipeline(pipe);
            pass.set_bind_group(0, &bind, &[]);
            pass.draw(0..3, 0..1);
        }
        gpu.queue.submit([enc.finish()]);
        out
    }
}
