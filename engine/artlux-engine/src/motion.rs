//! R3-1 (plans/engine-r-pathtracing-dlss.md) — MOTION VECTORS AND JITTER, what DLSS needs from the 3D view.
//!
//! JITTER: each Rendered frame's camera is offset by a sub-pixel amount (Halton 2, 3 — the sequence DLSS documents), so
//! successive frames sample different points of each pixel; the offset is handed to DLSS separately (Streamline's
//! `jitterOffset`, in pixels) and the motion vectors are computed WITHOUT it (`motionVectorsJittered` false).
//!
//! MOTION VECTORS by DEPTH REPROJECTION (the integration checklist's baseline): each pixel's world point is rebuilt from
//! the G-buffer's depth through the JITTERED camera (the one it was rasterised with), then projected through this frame's
//! and the last frame's UNJITTERED cameras; the vector is previous − current, in render pixels (Streamline's `mvecScale`
//! 1 / size normalises it). This covers everything that does not move by itself between frames: the venue, the floor, the
//! screens, the LEDs, the haze laid over them — i.e. all camera motion. KNOWN GAP: a head's housing turning, a model under
//! a drag — their own motion is not in the vectors (DLSS may ghost them briefly); per-object vectors are a later step.
//!
//! `ARTLUX_VIEW3D_MV_PROBE=x,y` reads one pixel's vector back each drawn frame and logs it — the test's exact check.

/// The Halton sequence's `i`-th value in base `b` (i ≥ 1), in [0, 1).
pub fn halton(mut i: u32, b: u32) -> f32 {
    let (mut f, mut r) = (1.0f32, 0.0f32);
    while i > 0 { f /= b as f32; r += f * (i % b) as f32; i /= b; }
    r
}

/// Frame `n`'s jitter in pixels, each axis in [−0.5, 0.5) — Halton (2, 3), a cycle of 32.
pub fn jitter(n: u64) -> [f32; 2] {
    let i = (n % 32) as u32 + 1;
    [halton(i, 2) - 0.5, halton(i, 3) - 0.5]
}

/// `vp` offset by `j` pixels on a `w` × `h` target: clip x += 2 j.x / w · w_clip, y −= 2 j.y / h · w_clip (pixel rows go
/// down, NDC y up) — a translation applied after the projection (column-major, the 3D view's).
pub fn jittered(vp: &[f32; 16], j: [f32; 2], w: u32, h: u32) -> [f32; 16] {
    let (dx, dy) = (2.0 * j[0] / w.max(1) as f32, -2.0 * j[1] / h.max(1) as f32);
    let mut m = *vp;
    // Row 0 += dx · row 3, row 1 += dy · row 3 (clip.x += dx · clip.w): column-major, element (r, c) at c * 4 + r.
    for c in 0..4 { m[c * 4] += dx * vp[c * 4 + 3]; m[c * 4 + 1] += dy * vp[c * 4 + 3]; }
    m
}

/// Whether the frame jitters (R3-1: `ARTLUX_VIEW3D_JITTER=1`; R3-2 turns it on with DLSS).
pub fn jitter_env() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_JITTER").is_ok_and(|v| v == "1"))
}

fn probe_env() -> Option<(u32, u32)> {
    static P: std::sync::OnceLock<Option<(u32, u32)>> = std::sync::OnceLock::new();
    *P.get_or_init(|| {
        let v = std::env::var("ARTLUX_VIEW3D_MV_PROBE").ok()?;
        let (x, y) = v.split_once(',')?;
        Some((x.trim().parse().ok()?, y.trim().parse().ok()?))
    })
}

const MV_WGSL: &str = r#"
// inv_vp_j: the jittered camera's inverse (how the depth was rasterised); vp / vp_prev: this and the last frame's
// unjittered cameras; size: the target in pixels.
struct M { inv_vp_j: mat4x4<f32>, vp: mat4x4<f32>, vp_prev: mat4x4<f32>, size: vec4<f32> };
@group(0) @binding(0) var<uniform> m: M;
@group(0) @binding(1) var depth: texture_depth_2d;
@group(0) @binding(2) var mv_out: texture_storage_2d<rg16float, write>;
fn to_px(c: vec4<f32>) -> vec2<f32> {
  let n = c.xy / c.w;
  return vec2<f32>((n.x * 0.5 + 0.5) * m.size.x, (0.5 - n.y * 0.5) * m.size.y);
}
@compute @workgroup_size(8, 8, 1) fn cs_mv(@builtin(global_invocation_id) g: vec3<u32>) {
  if (f32(g.x) >= m.size.x || f32(g.y) >= m.size.y) { return; }
  let d = textureLoad(depth, vec2<i32>(g.xy), 0);
  let uv = (vec2<f32>(g.xy) + 0.5) / m.size.xy;
  let h = m.inv_vp_j * vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0);
  let w = vec4<f32>(h.xyz / h.w, 1.0);
  let cur = to_px(m.vp * w);
  let prev = to_px(m.vp_prev * w);
  textureStore(mv_out, vec2<i32>(g.xy), vec4<f32>(prev - cur, 0.0, 0.0));
}
"#;

pub struct Motion {
    pipe: wgpu::ComputePipeline,
    layout: wgpu::BindGroupLayout,
    ubuf: wgpu::Buffer,
    tex: Option<(wgpu::Texture, wgpu::TextureView, (u32, u32))>,
    /// The last frame's unjittered camera (None: no history — the vectors are zero, a reset).
    prev_vp: Option<[f32; 16]>,
    probe: Option<(u32, u32)>,
    probe_buf: wgpu::Buffer,
    /// The probe's readback: 0 idle, 1 copied (map it), 2 mapping, 3 mapped (read it).
    probe_state: std::sync::Arc<std::sync::atomic::AtomicU8>,
    probe_last: Option<[u16; 2]>,
    /// The frame the texel in flight belongs to.
    probe_frame: u64,
    last_reset: bool,
    pub frame: u64,
}

impl Motion {
    pub fn new(d: &wgpu::Device) -> Motion {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("motion vectors"), source: wgpu::ShaderSource::Wgsl(MV_WGSL.into()) });
        let layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("motion vectors"), entries: &[
            wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
            wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Depth, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
            wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::COMPUTE, ty: wgpu::BindingType::StorageTexture { access: wgpu::StorageTextureAccess::WriteOnly, format: wgpu::TextureFormat::Rg16Float, view_dimension: wgpu::TextureViewDimension::D2 }, count: None },
        ] });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout)], immediate_size: 0 });
        let pipe = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("motion vectors"), layout: Some(&pl), module: &m, entry_point: Some("cs_mv"), compilation_options: Default::default(), cache: None });
        let ubuf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("motion vectors"), size: 208, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let probe_buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("mv probe"), size: 256, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        Motion { pipe, layout, ubuf, tex: None, prev_vp: None, probe: probe_env(), probe_buf, probe_state: Default::default(), probe_last: None, probe_frame: 0, last_reset: true, frame: 0 }
    }

    /// The vectors (render pixels, previous − current), once a frame has made them.
    pub fn view(&self) -> Option<&wgpu::TextureView> { self.tex.as_ref().map(|t| &t.1) }
    /// The same as a texture (DLSS's input).
    pub fn texture(&self) -> Option<&wgpu::Texture> { self.tex.as_ref().map(|t| &t.0) }
    /// Whether the LAST `run` had no history (its vectors are zero): DLSS's `reset` for that frame.
    pub fn was_reset_frame(&self) -> bool { self.last_reset }

    /// No history: the next frame's vectors are zero (a cut, a resize, the look switched) — DLSS's `reset`.
    pub fn reset(&mut self) { self.prev_vp = None; }

    /// Whether the last `run` had no history (the vectors are zero; DLSS must reset).
    pub fn was_reset(&self) -> bool { self.prev_vp.is_none() }

    /// This frame's vectors from `depth` (w × h): `vp_j` the jittered camera it was drawn with, `vp` the same unjittered.
    pub fn run(&mut self, d: &wgpu::Device, q: &wgpu::Queue, enc: &mut wgpu::CommandEncoder, depth: &wgpu::TextureView, vp_j: &[f32; 16], vp: &[f32; 16], w: u32, h: u32) {
        // A readback that landed since the last drawn frame (frames are drawn on change) is read before a new one is copied.
        self.read_probe();
        if self.tex.as_ref().is_none_or(|t| t.2 != (w, h)) {
            let t = d.create_texture(&wgpu::TextureDescriptor { label: Some("motion vectors"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rg16Float,
                usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
            let v = t.create_view(&Default::default());
            self.tex = Some((t, v, (w, h)));
            self.prev_vp = None;   // a new size: no history
        }
        self.last_reset = self.prev_vp.is_none();
        let prev = self.prev_vp.unwrap_or(*vp);
        let inv = crate::view3d::invert(vp_j);
        let mut u: Vec<f32> = Vec::with_capacity(52);
        u.extend_from_slice(&inv); u.extend_from_slice(vp); u.extend_from_slice(&prev); u.extend_from_slice(&[w as f32, h as f32, 0.0, 0.0]);
        q.write_buffer(&self.ubuf, 0, &u.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>());
        let (tex, view, _) = self.tex.as_ref().expect("made above");
        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.layout, entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: self.ubuf.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(depth) },
            wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(view) },
        ] });
        {
            let mut cp = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("motion vectors"), timestamp_writes: None });
            cp.set_pipeline(&self.pipe);
            cp.set_bind_group(0, &bind, &[]);
            cp.dispatch_workgroups(w.div_ceil(8), h.div_ceil(8), 1);
        }
        self.prev_vp = Some(*vp);
        self.frame += 1;
        // The probe: this frame's texel is copied — mapped after the submit, logged once read (a readback that landed
        // since the last drawn frame was read at the start of `run`).
        // The probe: one texel to a readback buffer (mapped and logged on a later frame), if the last one has landed.
        if let Some((px, py)) = self.probe.filter(|&(x, y)| x < w && y < h) {
            if self.probe_state.load(std::sync::atomic::Ordering::Acquire) == 0 {
                enc.copy_texture_to_buffer(wgpu::TexelCopyTextureInfo { texture: tex, mip_level: 0, origin: wgpu::Origin3d { x: px, y: py, z: 0 }, aspect: wgpu::TextureAspect::All },
                    wgpu::TexelCopyBufferInfo { buffer: &self.probe_buf, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(256), rows_per_image: Some(1) } },
                    wgpu::Extent3d { width: 1, height: 1, depth_or_array_layers: 1 });
                self.probe_state.store(1, std::sync::atomic::Ordering::Release);
                self.probe_frame = self.frame;
            }
        }
    }

    /// After the frame's submit: map the probe's texel, and log it once mapped (when it changed).
    pub fn after_submit(&mut self) {
        use std::sync::atomic::Ordering;
        if self.probe.is_none() { return; }
        match self.probe_state.load(Ordering::Acquire) {
            1 => {
                self.probe_state.store(2, Ordering::Release);
                let st = self.probe_state.clone();
                self.probe_buf.slice(..4).map_async(wgpu::MapMode::Read, move |r| st.store(if r.is_ok() { 3 } else { 0 }, Ordering::Release));
            }
            3 => self.read_probe(),
            _ => {}
        }
    }

    fn read_probe(&mut self) {
        use std::sync::atomic::Ordering;
        let Some((px, py)) = self.probe else { return };
        match self.probe_state.load(Ordering::Acquire) {
            3 => {
                let Ok(r) = self.probe_buf.slice(..4).get_mapped_range() else { self.probe_state.store(0, Ordering::Release); return; };
                let v = { [u16::from_le_bytes([r[0], r[1]]), u16::from_le_bytes([r[2], r[3]])] };
                drop(r);
                self.probe_buf.unmap();
                self.probe_state.store(0, Ordering::Release);
                if self.probe_last != Some(v) {
                    self.probe_last = Some(v);
                    eprintln!("artlux-engine: mv probe ({px}, {py}): {:.3} {:.3} (frame {})", f16_to_f32(v[0]), f16_to_f32(v[1]), self.probe_frame);
                }
            }
            _ => {}
        }
    }
}

/// IEEE half → f32 (the probe reads an Rg16Float texel).
fn f16_to_f32(h: u16) -> f32 {
    let s = if h & 0x8000 != 0 { -1.0f32 } else { 1.0 };
    let e = ((h >> 10) & 0x1f) as i32;
    let m = (h & 0x3ff) as f32;
    match e { 0 => s * m * 2f32.powi(-24), 31 => if m == 0.0 { s * f32::INFINITY } else { f32::NAN }, _ => s * (1.0 + m / 1024.0) * 2f32.powi(e - 15) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn halton_and_jitter() {
        assert!((halton(1, 2) - 0.5).abs() < 1e-6 && (halton(2, 2) - 0.25).abs() < 1e-6 && (halton(1, 3) - 1.0 / 3.0).abs() < 1e-6);
        for n in 0..64 { let j = jitter(n); assert!(j[0] >= -0.5 && j[0] < 0.5 && j[1] >= -0.5 && j[1] < 0.5); }
        assert_eq!(f16_to_f32(0x3c00), 1.0);
        assert_eq!(f16_to_f32(0xc000), -2.0);
    }
    #[test]
    fn jitter_moves_a_point_by_its_pixels() {
        // An identity camera on a 100 × 50 target: a point at NDC (0, 0) lands at pixel (50, 25); jittered by (0.25, −0.5)
        // pixels it lands at (50.25, 24.5).
        let id = [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];
        let m = jittered(&id, [0.25, -0.5], 100, 50);
        let c = [m[12], m[13], m[15]];   // the image of (0, 0, 0, 1)
        let (px, py) = ((c[0] / c[2] * 0.5 + 0.5) * 100.0, (0.5 - c[1] / c[2] * 0.5) * 50.0);
        assert!((px - 50.25).abs() < 1e-4 && (py - 24.5).abs() < 1e-4, "{px} {py}");
    }
}
