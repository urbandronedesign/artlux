//! VP-K K1 (plans/vp-keyer.md) — 10-BIT 4:2:2 VIDEO (v210) → the picture, on the GPU.
//!
//! v210 is what a DeckLink hands over for 10-bit YUV (`bmdFormat10BitYUV`), and what ffmpeg writes for a raw 10-bit
//! plate: every 16 bytes (four little-endian u32 words, three 10-bit values each in bits 0–9, 10–19, 20–29) hold SIX
//! pixels — `Cb0 Y0 Cr0 | Y1 Cb1 Y2 | Cr1 Y3 Cb2 | Y4 Cr2 Y5` — and a row is padded to a multiple of 48 pixels
//! (128 bytes). Chroma is 4:2:2 CO-SITED: sample i sits on luma 2i (SMPTE 274M / BT.709), so an even pixel has its own
//! chroma and an odd one has none.
//!
//! THE ODD PIXELS ARE THE KEYER'S PROBLEM. A plain upsample averages the two neighbours' chroma, which puts a one-pixel
//! fringe of mixed colour on every hard edge — on a green screen, a green rim around the actor that no keyer setting
//! removes. So the missing chroma is rebuilt EDGE-AWARE, guided by the luma (a two-tap joint bilateral): the neighbour
//! whose luma is closer to this pixel's weighs more. Across an edge the pixel takes the chroma of the side it belongs
//! to; in a flat area both weigh the same and it is the plain average. `edge_aware_beats_linear` measures it.
//!
//! COLOUR: BT.709, LIMITED range at 10 bits (Y' 64–940, C 64–960 around 512) — what SDI carries and what the MP4 path
//! draws (yuv.rs). The picture is the R'G'B' signal itself (the camera's transfer is not undone), drawn onto the
//! 8-bit canvas as the app draws a camera — the keyer (K2) linearises from its own copy.
//!
//! The CPU functions here are the REFERENCE (the tests hold the GPU to them, within one 8-bit level) and the PACKER the
//! test pattern and the tests use.

/// Bytes in one row of a v210 picture `w` pixels wide (rows are padded to 48 pixels = 128 bytes).
pub fn stride(w: u32) -> usize { (w as usize).div_ceil(48) * 128 }

/// One 10-bit Y'CbCr pixel (code values).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Ycc { pub y: u16, pub cb: u16, pub cr: u16 }

/// BT.709 limited range: R'G'B' 0..1 → 10-bit code values (rounded, clamped to the legal 4..1019).
pub fn ycc_of(rgb: [f32; 3]) -> Ycc {
    let (kr, kb) = (0.2126f32, 0.0722f32);
    let kg = 1.0 - kr - kb;
    let y = kr * rgb[0] + kg * rgb[1] + kb * rgb[2];
    let cb = (rgb[2] - y) / (2.0 * (1.0 - kb));
    let cr = (rgb[0] - y) / (2.0 * (1.0 - kr));
    let q = |v: f32| v.round().clamp(4.0, 1019.0) as u16;
    Ycc { y: q(64.0 + 876.0 * y), cb: q(512.0 + 896.0 * cb), cr: q(512.0 + 896.0 * cr) }
}

/// BT.709 limited range: 10-bit code values (chroma as floats: an upsampled sample) → R'G'B', unclamped.
pub fn rgb_of(y: f32, cb: f32, cr: f32) -> [f32; 3] {
    let (kr, kb) = (0.2126f32, 0.0722f32);
    let kg = 1.0 - kr - kb;
    let l = (y - 64.0) / 876.0;
    let u = (cb - 512.0) / 896.0;
    let v = (cr - 512.0) / 896.0;
    let r = l + 2.0 * (1.0 - kr) * v;
    let b = l + 2.0 * (1.0 - kb) * u;
    let g = (l - kr * r - kb * b) / kg;
    [r, g, b]
}

/// The luma distance (10-bit code values) at which a neighbour's weight has fallen to 1/e. Small enough that a real
/// edge (tens to hundreds of codes) picks its side; large enough that camera noise (a few codes) averages as usual.
pub const SIGMA: f32 = 24.0;

/// The chroma of an ODD pixel from its two co-sited neighbours, guided by luma (the GPU shader's formula, verbatim).
pub fn odd_chroma(y: f32, yl: f32, cl: f32, yr: f32, cr: f32) -> f32 {
    let wl = (-((y - yl) / SIGMA).powi(2)).exp() + 1e-4;
    let wr = (-((y - yr) / SIGMA).powi(2)).exp() + 1e-4;
    (wl * cl + wr * cr) / (wl + wr)
}

/// Pack a picture (row-major, `w × h`) into v210. Chroma is taken at the even pixel (co-sited decimation — what the
/// tests need: the odd pixels' chroma is exactly what the decoder must rebuild).
pub fn pack(w: u32, h: u32, px: &[Ycc]) -> Vec<u8> {
    let st = stride(w);
    let mut out = vec![0u8; st * h as usize];
    for row in 0..h as usize {
        let at = |x: usize| px[row * w as usize + x.min(w as usize - 1)];
        let mut words: Vec<u32> = Vec::with_capacity(st / 4);
        let mut x = 0usize;
        while words.len() < st / 4 {
            // Six pixels: (Cb0 Y0 Cr0) (Y1 Cb1 Y2) (Cr1 Y3 Cb2) (Y4 Cr2 Y5); past the row, the last pixel repeats.
            let p: [Ycc; 6] = std::array::from_fn(|i| at(x + i));
            let w3 = |a: u16, b: u16, c: u16| (a as u32 & 0x3ff) | ((b as u32 & 0x3ff) << 10) | ((c as u32 & 0x3ff) << 20);
            words.push(w3(p[0].cb, p[0].y, p[0].cr));
            words.push(w3(p[1].y, p[2].cb, p[2].y));
            words.push(w3(p[2].cr, p[3].y, p[4].cb));
            words.push(w3(p[4].y, p[4].cr, p[5].y));
            x += 6;
        }
        for (i, wd) in words.iter().enumerate() { out[row * st + i * 4..row * st + i * 4 + 4].copy_from_slice(&wd.to_le_bytes()); }
    }
    out
}

/// Unpack one row's luma and co-sited chroma (Y per pixel; Cb, Cr per PAIR) — the reference reader.
fn unpack_row(data: &[u8], w: u32, row: usize) -> (Vec<u16>, Vec<u16>, Vec<u16>) {
    let st = stride(w);
    let words: Vec<u32> = data[row * st..(row + 1) * st].chunks_exact(4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let (mut y, mut cb, mut cr) = (Vec::new(), Vec::new(), Vec::new());
    for g in words.chunks_exact(4) {
        let v = |wd: u32, i: u32| ((wd >> (10 * i)) & 0x3ff) as u16;
        cb.push(v(g[0], 0)); y.push(v(g[0], 1)); cr.push(v(g[0], 2));
        y.push(v(g[1], 0)); cb.push(v(g[1], 1)); y.push(v(g[1], 2));
        cr.push(v(g[2], 0)); y.push(v(g[2], 1)); cb.push(v(g[2], 2));
        y.push(v(g[3], 0)); cr.push(v(g[3], 1)); y.push(v(g[3], 2));
    }
    (y, cb, cr)
}

/// Chroma rebuild: `edge` = the luma-guided rebuild; false = the plain average (the tests' comparison).
pub fn decode_f32(data: &[u8], w: u32, h: u32, edge: bool) -> Vec<[f32; 3]> {
    let mut out = Vec::with_capacity((w * h) as usize);
    for row in 0..h as usize {
        let (y, cb, cr) = unpack_row(data, w, row);
        let pairs = (w as usize).div_ceil(2);
        for x in 0..w as usize {
            let i = x / 2;
            let (c_b, c_r) = if x % 2 == 0 {
                (cb[i] as f32, cr[i] as f32)
            } else {
                // The right neighbour is the next pair's co-sited sample; at the row's end, this pair's again.
                let j = (i + 1).min(pairs - 1);
                let yl = y[x - 1] as f32;
                let yr = if j == i { yl } else { y[(x + 1).min(w as usize - 1)] as f32 };
                if edge {
                    (odd_chroma(y[x] as f32, yl, cb[i] as f32, yr, cb[j] as f32), odd_chroma(y[x] as f32, yl, cr[i] as f32, yr, cr[j] as f32))
                } else {
                    ((cb[i] as f32 + cb[j] as f32) / 2.0, (cr[i] as f32 + cr[j] as f32) / 2.0)
                }
            };
            out.push(rgb_of(y[x] as f32, c_b, c_r));
        }
    }
    out
}

/// The 8-bit RGBA the GPU must make (opaque): round(clamp(R'G'B') × 255).
pub fn decode_rgba8(data: &[u8], w: u32, h: u32) -> Vec<u8> {
    decode_f32(data, w, h, true).iter().flat_map(|p| {
        let q = |v: f32| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
        [q(p[0]), q(p[1]), q(p[2]), 255]
    }).collect()
}

// ───────────────────────────────────────── the GPU ─────────────────────────────────────────────────────────────────

const WGSL: &str = r#"
struct P { w: u32, h: u32, stride_words: u32, sigma: f32 };
@group(0) @binding(0) var<storage, read> src: array<u32>;
@group(0) @binding(1) var<uniform> p: P;
@group(0) @binding(2) var out: texture_storage_2d<rgba8unorm, write>;

fn val(wd: u32, i: u32) -> f32 { return f32((wd >> (10u * i)) & 0x3ffu); }
fn rgb(y: f32, cb: f32, cr: f32) -> vec3<f32> {
    let kr = 0.2126; let kb = 0.0722; let kg = 1.0 - kr - kb;
    let l = (y - 64.0) / 876.0; let u = (cb - 512.0) / 896.0; let v = (cr - 512.0) / 896.0;
    let r = l + 2.0 * (1.0 - kr) * v; let b = l + 2.0 * (1.0 - kb) * u; let g = (l - kr * r - kb * b) / kg;
    return vec3<f32>(r, g, b);
}
fn odd(y: f32, yl: f32, cl: f32, yr: f32, cr: f32) -> f32 {
    let wl = exp(-pow((y - yl) / p.sigma, 2.0)) + 1e-4;
    let wr = exp(-pow((y - yr) / p.sigma, 2.0)) + 1e-4;
    return (wl * cl + wr * cr) / (wl + wr);
}
fn put(x: u32, row: u32, c: vec3<f32>) {
    if (x < p.w) { textureStore(out, vec2<u32>(x, row), vec4<f32>(round(clamp(c, vec3(0.0), vec3(1.0)) * 255.0) / 255.0, 1.0)); }
}

// One invocation = one 6-pixel group of one row (plus the next group's first chroma, for pixel 5).
@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let groups = p.stride_words / 4u;
    let g = id.x; let row = id.y;
    if (g >= groups || row >= p.h || g * 6u >= p.w) { return; }
    let base = row * p.stride_words + g * 4u;
    let w0 = src[base]; let w1 = src[base + 1u]; let w2 = src[base + 2u]; let w3 = src[base + 3u];
    var y: array<f32, 6>; var cb: array<f32, 4>; var cr: array<f32, 4>;
    cb[0] = val(w0, 0u); y[0] = val(w0, 1u); cr[0] = val(w0, 2u);
    y[1] = val(w1, 0u); cb[1] = val(w1, 1u); y[2] = val(w1, 2u);
    cr[1] = val(w2, 0u); y[3] = val(w2, 1u); cb[2] = val(w2, 2u);
    y[4] = val(w3, 0u); cr[2] = val(w3, 1u); y[5] = val(w3, 2u);
    // The next group's first pair (co-sited on pixel 6), or — at the row's real end — this group's last pair again.
    let x0 = g * 6u;
    let pairs = (p.w + 1u) / 2u;
    var yr6 = y[4];
    if (x0 / 2u + 3u < pairs) {
        let n = src[base + 4u];
        cb[3] = val(n, 0u); yr6 = val(n, 1u); cr[3] = val(n, 2u);
    } else { cb[3] = cb[2]; cr[3] = cr[2]; }
    for (var k = 0u; k < 6u; k = k + 1u) {
        let x = x0 + k;
        if (x >= p.w) { return; }
        let i = k / 2u;
        if (k % 2u == 0u) {
            put(x, row, rgb(y[k], cb[i], cr[i]));
        } else {
            // The right neighbour: the next pair; at the row's end (no next pair), this pair again (as the reference).
            let last = x0 / 2u + i + 1u >= pairs;
            var yr = 0.0; var cbr = 0.0; var crr = 0.0;
            if (last) { yr = y[k - 1u]; cbr = cb[i]; crr = cr[i]; }
            else if (k == 5u) { yr = yr6; cbr = cb[3]; crr = cr[3]; }
            else { yr = y[min(k + 1u, 5u)]; cbr = cb[i + 1u]; crr = cr[i + 1u]; }
            put(x, row, rgb(y[k], odd(y[k], y[k - 1u], cb[i], yr, cbr), odd(y[k], y[k - 1u], cr[i], yr, crr)));
        }
    }
}
"#;

/// The decoder pipeline (one per device) and the upload buffer it reuses while the size holds.
pub struct GpuV210 { pipeline: wgpu::ComputePipeline, buf: Option<(wgpu::Buffer, u64)>, uni: wgpu::Buffer }

impl GpuV210 {
    pub fn new(gpu: &crate::Gpu) -> Self {
        let d = &gpu.device;
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("v210 decode"), source: wgpu::ShaderSource::Wgsl(WGSL.into()) });
        let pipeline = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("v210 decode"), layout: None, module: &m, entry_point: Some("main"), compilation_options: Default::default(), cache: None,
        });
        let uni = d.create_buffer(&wgpu::BufferDescriptor { label: Some("v210 params"), size: 16, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        GpuV210 { pipeline, buf: None, uni }
    }

    /// One v210 frame → an RGBA8 texture `w × h` (opaque; usable as a Picture::gpu_frame).
    pub fn decode(&mut self, gpu: &crate::Gpu, data: &[u8], w: u32, h: u32) -> Result<wgpu::Texture, String> {
        let need = stride(w) * h as usize;
        if w == 0 || h == 0 || data.len() < need { return Err(format!("v210 frame of {} bytes for {w}×{h} (needs {need})", data.len())); }
        let d = &gpu.device;
        // One spare word: a group's lookahead at the very end of the buffer reads past the last row only if guarded
        // wrongly — the pad keeps a mistake there a wrong colour, not a device loss.
        let size = (need as u64 + 16).next_multiple_of(4);
        if self.buf.as_ref().is_none_or(|(_, s)| *s != size) {
            self.buf = Some((d.create_buffer(&wgpu::BufferDescriptor { label: Some("v210 frame"), size, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false }), size));
        }
        let (buf, _) = self.buf.as_ref().unwrap();
        gpu.queue.write_buffer(buf, 0, &data[..need]);
        let mut uni = [0u8; 16];
        uni[0..4].copy_from_slice(&w.to_le_bytes());
        uni[4..8].copy_from_slice(&h.to_le_bytes());
        uni[8..12].copy_from_slice(&((stride(w) / 4) as u32).to_le_bytes());
        uni[12..16].copy_from_slice(&SIGMA.to_le_bytes());
        gpu.queue.write_buffer(&self.uni, 0, &uni);
        let tex = d.create_texture(&wgpu::TextureDescriptor {
            label: Some("v210 picture"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[],
        });
        let view = tex.create_view(&Default::default());
        let bg = d.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("v210 decode"), layout: &self.pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: self.uni.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&view) },
            ],
        });
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let mut cp = enc.begin_compute_pass(&Default::default());
            cp.set_pipeline(&self.pipeline);
            cp.set_bind_group(0, &bg, &[]);
            cp.dispatch_workgroups(((stride(w) / 16) as u32).div_ceil(64), h, 1);
        }
        gpu.queue.submit([enc.finish()]);
        Ok(tex)
    }
}

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn picture(w: u32, h: u32, f: impl Fn(u32, u32) -> [f32; 3]) -> Vec<Ycc> {
        (0..h).flat_map(|y| (0..w).map(move |x| (x, y))).map(|(x, y)| ycc_of(f(x, y))).collect()
    }

    #[test]
    fn pack_unpack_round_trips_every_even_pixel() {
        let (w, h) = (50u32, 3u32);   // not a multiple of 6 or 48: the padding path
        let px = picture(w, h, |x, y| [x as f32 / w as f32, y as f32 / h as f32, 0.5]);
        let data = pack(w, h, &px);
        assert_eq!(data.len(), stride(w) * h as usize);
        assert_eq!(stride(48), 128);
        assert_eq!(stride(1920), 5120);
        for row in 0..h as usize {
            let (y, cb, cr) = unpack_row(&data, w, row);
            for x in 0..w as usize {
                let p = px[row * w as usize + x];
                assert_eq!(y[x], p.y, "luma at {x},{row}");
                if x % 2 == 0 { assert_eq!((cb[x / 2], cr[x / 2]), (p.cb, p.cr), "chroma at {x},{row}"); }
            }
        }
    }

    #[test]
    fn colour_bars_decode_to_their_rgb() {
        // 100 % bars: each decodes to its R'G'B' within one 8-bit level (10-bit quantisation is ¼ of a level).
        let bars = [[1.0, 1.0, 1.0], [1.0, 1.0, 0.0], [0.0, 1.0, 1.0], [0.0, 1.0, 0.0], [1.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 0.0, 0.0]];
        let (w, h) = (96u32, 2u32);
        let px = picture(w, h, |x, _| bars[(x / 12) as usize]);
        let rgba = decode_rgba8(&pack(w, h, &px), w, h);
        for x in 0..w as usize {
            if x % 12 == 11 { continue; }   // the odd pixel ON a bar boundary is the edge case, tested below
            let want = bars[x / 12].map(|v| (v * 255.0) as u8);
            let got = &rgba[x * 4..x * 4 + 3];
            for c in 0..3 { assert!((got[c] as i32 - want[c] as i32).abs() <= 1, "bar pixel {x}: {got:?} vs {want:?}"); }
        }
    }

    #[test]
    fn edge_aware_beats_linear() {
        // A green screen edge: grey actor | green screen, the boundary at an ODD pixel (the one with no chroma of its
        // own). The rebuilt colour of that pixel must be the side its LUMA says, not a green-grey mix.
        let (w, h) = (24u32, 1u32);
        let grey = [0.45, 0.42, 0.40];
        let green = [0.10, 0.65, 0.20];
        let src = |x: u32| if x < 11 { grey } else { green };
        let px = picture(w, h, |x, _| src(x));
        let data = pack(w, h, &px);
        let err = |rec: &[[f32; 3]]| -> f32 { (0..w).map(|x| { let s = src(x); (0..3).map(|c| (rec[x as usize][c] - s[c]).abs()).fold(0f32, f32::max) }).fold(0.0, f32::max) };
        let lin = err(&decode_f32(&data, w, h, false));
        let edge = err(&decode_f32(&data, w, h, true));
        assert!(lin > 0.08, "the plain average fringes (worst {lin})");
        assert!(edge < 0.01, "the luma-guided rebuild does not (worst {edge}, plain {lin})");
        // …and in a flat area it IS the plain average (noise is not sharpened).
        assert!((odd_chroma(500.0, 500.0, 300.0, 500.0, 340.0) - 320.0).abs() < 1e-3);
    }

    #[test]
    fn the_gpu_matches_the_reference() {
        let Ok(gpu) = crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: std::env::var("ARTLUX_ENGINE_SOFTWARE").is_ok() }) else {
            eprintln!("no GPU adapter: skipped"); return;
        };
        // Odd sizes on purpose: a width that is not a multiple of 6 or 48, an edge at odd pixels, a ramp, noise.
        for (w, h) in [(100u32, 7u32), (1921, 3), (48, 2)] {
            let px = picture(w, h, |x, y| {
                let s = (x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663)).wrapping_mul(1103515245).wrapping_add(12345);
                let n = ((s >> 16) & 0xff) as f32 / 255.0 * 0.04;
                if (x / 7 + y) % 2 == 0 { [0.1 + n, 0.7, 0.2] } else { [x as f32 / w as f32, 0.4 + n, 1.0 - y as f32 / h as f32] }
            });
            let data = pack(w, h, &px);
            let want = decode_rgba8(&data, w, h);
            let mut dec = GpuV210::new(&gpu);
            let tex = dec.decode(&gpu, &data, w, h).unwrap();
            let got = crate::read_texture_rgba(&gpu, &tex, w, h);
            let mut worst = 0i32;
            for i in 0..want.len() { worst = worst.max((got[i] as i32 - want[i] as i32).abs()); }
            assert!(worst <= 1, "{w}×{h}: GPU vs reference differ by {worst} levels");
        }
    }
}
