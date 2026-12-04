//! G1-1 (plans/engine-g-gaussian-splats.md) — SPLAT FILES IN, ONE CACHE OUT.
//!
//! Every capture format the owner's scanners and tools write is read here into one `Splats` (splat.rs) in ARTLUX AXES
//! (Y up, metres as the file has them), then written once as a `.alsplat` cache beside it — what the 3D view loads.
//!
//! **Axes.** We match PlayCanvas / SuperSplat (the owner's web tool), so a capture sits in ArtLux exactly as it does
//! there: the formats in "PLY space" — 3DGS `.ply`, compressed `.ply`, `.splat`, `.spz`, SOG — are turned 180° about Z
//! (`Transform.PLY` in splat-transform: x → −x, y → −y); XGRIDS LCC / LCC2 (Z up) by Euler (90°, 0, 180°) — (x, y, z) →
//! (−x, z, y); a glTF (`KHR_gaussian_splatting`) is already Y-up (its node transforms applied). Note: SPZ's README says
//! "RUB", but files are read raw as PLY space by the reference reader (splat-transform read-spz.ts) — we do the same.
//!
//! **Formats** (layouts from the reference decoders: playcanvas/splat-transform `decompress-ply.ts`, `read-sog.ts`,
//! `read-lcc.ts`, `read-lcc2.ts`, `read-spz.ts`; nianticlabs/spz `load-spz.cc`; the Khronos `KHR_gaussian_splatting`
//! README):
//!   · `.ply` — the 3DGS trainer's float properties (+ f_rest SH), or SuperSplat's COMPRESSED ply (256-splat chunks:
//!     11-10-11 positions and log-scales against the chunk's bounds, a 2-bit smallest-three rotation, RGBA8, optional
//!     u8 SH);
//!   · `.splat` — 32 bytes a splat (antimatter15);
//!   · `.spz` — v1–3 one gzip stream (16-byte header, then position / alpha / colour / scale / rotation / SH arrays),
//!     v4 a 32-byte "NGSP" header + a table of zstd streams; 24-bit fixed positions, colour as SH DC over 0.15;
//!   · SOG — `meta.json` + WebP images (a folder, or a `.sog` zip): 16-bit log-encoded means, codebook scales and
//!     colours, rotations as smallest-three (v2) or an exp-map (v3), SH through a palette;
//!   · `.glb` / `.gltf` — POINTS primitives carrying `KHR_gaussian_splatting` (linear scale and opacity, xyzw rotation,
//!     SH_DEGREE_l_COEF_m);
//!   · XGRIDS `.lcc` (meta.lcc + index.bin + data.bin [+ shcoef.bin]: 32-byte records over a quadtree of units, its
//!     finest level read) and `.lcc2` (a JSON tree whose finest nodes name ranges of SOG / SPZ chunk files).
//!   G9: PlayCanvas Streamed SOG (`lod-meta.json`, below), Spark's `.rad` (splatrad.rs), 3D Tiles splat tilesets
//!   (splattiles.rs) — and a glTF's SPZ payload (`KHR_gaussian_splatting_compression_spz_2`, here).
//!
//! **The cache** (`.alsplat`): "ALSPLAT1", a u32 JSON length, the JSON (padded to 16), then three sections the JSON
//! locates: `gpu` — splat.rs's 48-byte GPU form (uploaded as it is); `sh` — the view-dependent colour, u8 a value
//! ((x · 128) + 128, SPZ's), [splat][coefficient][rgb]; `preview` — up to 300 000 points (position f32 × 3 + RGBA8) for
//! the editor's view. The JSON carries the count, SH degree, bounds, the source's size and modified time (a changed
//! source rebuilds), and the format read.

use crate::splat::Splats;
#[cfg(test)]
use crate::splat::pack;
use std::io::Read;
use std::path::{Path, PathBuf};

const SH_C0: f32 = 0.282_094_8;

/// Coefficients per colour channel for an SH degree.
pub fn sh_dim(degree: u8) -> usize { [0, 3, 8, 15, 24][degree.min(4) as usize] }
fn degree_of(dim: usize) -> Option<u8> { match dim { 0 => Some(0), 3 => Some(1), 8 => Some(2), 15 => Some(3), 24 => Some(4), _ => None } }

// ── axes ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/// 180° about Z, (w, x, y, z): PLY space → ArtLux.
pub const PLY_TO_ARTLUX: [f32; 4] = [0.0, 0.0, 0.0, 1.0];
/// Euler (90°, 0, 180°) (PlayCanvas's order: X first): Z-up LCC → ArtLux, (x, y, z) → (−x, z, y).
pub const LCC_TO_ARTLUX: [f32; 4] = [0.0, 0.0, std::f32::consts::FRAC_1_SQRT_2, std::f32::consts::FRAC_1_SQRT_2];

pub fn qmul(a: [f32; 4], b: [f32; 4]) -> [f32; 4] {
    let [aw, ax, ay, az] = a; let [bw, bx, by, bz] = b;
    [aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw]
}
pub fn qmat(q: [f32; 4]) -> [[f32; 3]; 3] {
    let [w, x, y, z] = q;
    [[1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - w * z), 2.0 * (x * z + w * y)],
     [2.0 * (x * y + w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - w * x)],
     [2.0 * (x * z - w * y), 2.0 * (y * z + w * x), 1.0 - 2.0 * (x * x + y * y)]]
}
fn mv(m: &[[f32; 3]; 3], v: [f32; 3]) -> [f32; 3] { [0, 1, 2].map(|i| m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) }

/// The real SH basis of bands 1–3 (the 3DGS rasteriser's, constants and signs), for direction `d`.
fn sh_basis(d: [f64; 3]) -> [f64; 15] {
    let [x, y, z] = d;
    let (xx, yy, zz) = (x * x, y * y, z * z);
    let c1 = 0.488_602_511_902_919_9;
    let c2 = [1.092_548_430_592_079_2, -1.092_548_430_592_079_2, 0.315_391_565_252_520_05, -1.092_548_430_592_079_2, 0.546_274_215_296_039_6];
    let c3 = [-0.590_043_589_926_643_5, 2.890_611_442_640_554, -0.457_045_799_464_465_8, 0.373_176_332_590_115_4, -0.457_045_799_464_465_8, 1.445_305_721_320_277, -0.590_043_589_926_643_5];
    [-c1 * y, c1 * z, -c1 * x,
     c2[0] * x * y, c2[1] * y * z, c2[2] * (2.0 * zz - xx - yy), c2[3] * x * z, c2[4] * (xx - yy),
     c3[0] * y * (3.0 * xx - yy), c3[1] * x * y * z, c3[2] * y * (4.0 * zz - xx - yy), c3[3] * z * (2.0 * zz - 3.0 * xx - 3.0 * yy),
     c3[4] * x * (4.0 * zz - xx - yy), c3[5] * z * (xx - yy), c3[6] * x * (xx - 3.0 * yy)]
}

/// Per band, the matrix taking coefficients to those of the same function turned by `r`: f'(d) = f(r⁻¹ d). Found by
/// fitting at 2l+1 directions (exact for any rotation — a band maps into itself), so no Wigner algebra to get wrong.
fn sh_rotation(r: &[[f32; 3]; 3]) -> Vec<Vec<f64>> {
    let rt = |d: [f64; 3]| -> [f64; 3] { [0, 1, 2].map(|i| (0..3).map(|k| r[k][i] as f64 * d[k]).sum()) };   // r⁻¹ = rᵀ
    let dirs: Vec<[f64; 3]> = (0..7).map(|i| { let a = 0.7 + i as f64 * 1.37; let b = 0.4 + i as f64 * 0.91; let v = [a.cos() * b.sin(), b.cos(), a.sin() * b.sin()]; let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt(); v.map(|c| c / l) }).collect();
    let mut out = Vec::new();
    for (start, n) in [(0usize, 3usize), (3, 5), (8, 7)] {
        // B[i][j] = Y_j(d_i), R[i][j] = Y_j(r⁻¹ d_i); B c' = R c  →  c' = B⁻¹ R c.
        let b: Vec<Vec<f64>> = dirs[..n].iter().map(|&d| sh_basis(d)[start..start + n].to_vec()).collect();
        let rr: Vec<Vec<f64>> = dirs[..n].iter().map(|&d| sh_basis(rt(d))[start..start + n].to_vec()).collect();
        let inv = invert(b);
        let mut m = vec![0.0; n * n];
        for i in 0..n { for j in 0..n { m[i * n + j] = (0..n).map(|k| inv[i][k] * rr[k][j]).sum(); } }
        out.push(m);
    }
    out
}
fn invert(mut a: Vec<Vec<f64>>) -> Vec<Vec<f64>> {
    let n = a.len();
    let mut inv: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| if i == j { 1.0 } else { 0.0 }).collect()).collect();
    for c in 0..n {
        let p = (c..n).max_by(|&i, &j| a[i][c].abs().total_cmp(&a[j][c].abs())).unwrap();
        a.swap(c, p); inv.swap(c, p);
        let d = a[c][c];
        for j in 0..n { a[c][j] /= d; inv[c][j] /= d; }
        for i in 0..n { if i != c { let f = a[i][c]; for j in 0..n { a[i][j] -= f * a[c][j]; inv[i][j] -= f * inv[c][j]; } } }
    }
    inv
}

impl Splats {
    /// Every splat turned by `q` (w, x, y, z), scaled by `k`, moved by `t` — positions, rotations, scales and the SH.
    pub fn transform(&mut self, q: [f32; 4], k: f32, t: [f32; 3]) {
        let r = qmat(q);
        for p in &mut self.pos { let v = mv(&r, *p); *p = [0, 1, 2].map(|i| v[i] * k + t[i]); }
        for o in &mut self.rot { *o = qmul(q, *o); }
        for s in &mut self.scale { for v in s.iter_mut() { *v *= k; } }
        let dim = sh_dim(self.sh_degree);
        if dim == 0 { return; }
        let m = sh_rotation(&r);
        let mut tmp = vec![0.0f64; dim];
        for s in self.sh.chunks_exact_mut(dim * 3) {
            for c in 0..3 {
                for (b, (start, n)) in [(0usize, 3usize), (3, 5), (8, 7)].into_iter().enumerate() {
                    if start + n > dim { break; }
                    for i in 0..n { tmp[start + i] = (0..n).map(|j| m[b][i * n + j] * s[(start + j) * 3 + c] as f64).sum(); }
                }
                for j in 0..dim.min(15) { s[j * 3 + c] = tmp[j] as f32; }
            }
        }
    }
}

// ── small readers ───────────────────────────────────────────────────────────────────────────────────────────────────

fn u16le(b: &[u8], o: usize) -> u16 { u16::from_le_bytes([b[o], b[o + 1]]) }
fn u32le(b: &[u8], o: usize) -> u32 { u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) }
fn f32le(b: &[u8], o: usize) -> f32 { f32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) }
pub(crate) fn need(b: &[u8], n: usize, what: &str) -> Result<(), String> { if b.len() < n { Err(format!("{what}: {} bytes, {n} needed", b.len())) } else { Ok(()) } }
fn sigmoid(x: f32) -> f32 { 1.0 / (1.0 + (-x).exp()) }
pub(crate) fn norm_q(q: [f32; 4]) -> [f32; 4] { let l = q.iter().map(|v| v * v).sum::<f32>().sqrt(); if l < 1e-12 { [1.0, 0.0, 0.0, 0.0] } else { q.map(|v| v / l) } }
pub(crate) fn half(h: u16) -> f32 {
    let (s, e, m) = ((h >> 15) as u32, ((h >> 10) & 31) as u32, (h & 1023) as u32);
    let v = if e == 0 { (m as f32) * 2f32.powi(-24) } else if e == 31 { if m == 0 { f32::INFINITY } else { f32::NAN } } else { f32::from_bits(((e + 112) << 23) | (m << 13)) };
    if s == 1 { -v } else { v }
}
fn gunzip(b: &[u8]) -> Result<Vec<u8>, String> { let mut o = Vec::new(); flate2::read::GzDecoder::new(b).read_to_end(&mut o).map_err(|e| format!("gzip: {e}"))?; Ok(o) }
pub(crate) fn inflate_raw(b: &[u8]) -> Result<Vec<u8>, String> { let mut o = Vec::new(); flate2::read::DeflateDecoder::new(b).read_to_end(&mut o).map_err(|e| format!("deflate: {e}"))?; Ok(o) }
fn unzstd(b: &[u8]) -> Result<Vec<u8>, String> {
    let mut d = ruzstd::decoding::StreamingDecoder::new(b).map_err(|e| format!("zstd: {e}"))?;
    let mut o = Vec::new(); d.read_to_end(&mut o).map_err(|e| format!("zstd: {e}"))?; Ok(o)
}

/// A zip's entries by name (stored or deflated — a SOG bundle's).
pub fn unzip(b: &[u8]) -> Result<std::collections::HashMap<String, Vec<u8>>, String> {
    let eocd = (0..b.len().saturating_sub(21)).rev().find(|&i| u32le(b, i) == 0x0605_4b50).ok_or("not a zip (no end record)")?;
    let n = u16le(b, eocd + 10) as usize;
    let mut cd = u32le(b, eocd + 16) as usize;
    let mut out = std::collections::HashMap::new();
    for _ in 0..n {
        need(b, cd + 46, "zip directory")?;
        if u32le(b, cd) != 0x0201_4b50 { return Err("zip directory corrupt".into()); }
        let method = u16le(b, cd + 10);
        let csize = u32le(b, cd + 20) as usize;
        let (nl, xl, cl) = (u16le(b, cd + 28) as usize, u16le(b, cd + 30) as usize, u16le(b, cd + 32) as usize);
        let local = u32le(b, cd + 42) as usize;
        let name = String::from_utf8_lossy(&b[cd + 46..cd + 46 + nl]).replace('\\', "/");
        need(b, local + 30, "zip entry")?;
        let data_at = local + 30 + u16le(b, local + 26) as usize + u16le(b, local + 28) as usize;
        need(b, data_at + csize, "zip entry data")?;
        let raw = &b[data_at..data_at + csize];
        let data = match method { 0 => raw.to_vec(), 8 => inflate_raw(raw)?, m => return Err(format!("zip method {m}")) };
        out.insert(name, data);
        cd += 46 + nl + xl + cl;
    }
    Ok(out)
}

// ── .ply ────────────────────────────────────────────────────────────────────────────────────────────────────────────

struct PlyElem { name: String, count: usize, props: Vec<(String, String)>, at: usize, stride: usize }
fn ply_size(t: &str) -> Option<usize> { Some(match t { "char" | "uchar" | "int8" | "uint8" => 1, "short" | "ushort" | "int16" | "uint16" => 2,
    "int" | "uint" | "float" | "int32" | "uint32" | "float32" => 4, "double" | "float64" => 8, _ => return None }) }
fn ply_read(b: &[u8], at: usize, t: &str) -> f32 {
    let s = &b[at..];
    match t {
        "float" | "float32" => f32le(s, 0), "double" | "float64" => f64::from_le_bytes(s[..8].try_into().unwrap()) as f32,
        "uchar" | "uint8" => s[0] as f32, "char" | "int8" => s[0] as i8 as f32,
        "ushort" | "uint16" => u16le(s, 0) as f32, "short" | "int16" => u16le(s, 0) as i16 as f32,
        "uint" | "uint32" => u32le(s, 0) as f32, _ => u32le(s, 0) as i32 as f32,
    }
}
fn ply_u32(b: &[u8], at: usize) -> u32 { u32le(b, at) }

fn ply_elems(b: &[u8]) -> Result<Vec<PlyElem>, String> {
    const END: &[u8] = b"end_header";
    let he = b.windows(END.len()).position(|w| w == END).ok_or("not a ply (no end_header)")?;
    let mut body = he + END.len();
    while body < b.len() && b[body] != b'\n' { body += 1; }
    body += 1;
    let header = std::str::from_utf8(&b[..he]).map_err(|_| "ply header is not text")?;
    let mut elems: Vec<PlyElem> = Vec::new();
    let mut le = false;
    for line in header.lines() {
        let w: Vec<&str> = line.split_whitespace().collect();
        match w.as_slice() {
            ["format", "binary_little_endian", ..] => le = true,
            ["format", f, ..] => return Err(format!("ply format {f} (binary_little_endian is read)")),
            ["element", name, n] => elems.push(PlyElem { name: name.to_string(), count: n.parse().map_err(|_| "bad ply element count")?, props: Vec::new(), at: 0, stride: 0 }),
            ["property", "list", ..] => return Err(format!("ply element '{}' has a list property", elems.last().map_or("?", |e| e.name.as_str()))),
            ["property", t, name] => elems.last_mut().ok_or("ply property before any element")?.props.push((name.to_string(), t.to_string())),
            _ => {}
        }
    }
    if !le { return Err("ply without a format line".into()); }
    let mut off = body;
    for e in &mut elems {
        e.stride = e.props.iter().map(|(_, t)| ply_size(t).ok_or(format!("ply type {t}"))).sum::<Result<usize, String>>()?;
        e.at = off;
        off += e.count * e.stride;
    }
    if off > b.len() { return Err("ply shorter than its header says".into()); }
    Ok(elems)
}
impl PlyElem {
    fn field(&self, want: &str) -> Option<(usize, &str)> {
        let mut o = 0;
        for (p, t) in &self.props { if p == want { return Some((o, t.as_str())); } o += ply_size(t).unwrap_or(0); }
        None
    }
}

/// A 3DGS `.ply` (float properties) or SuperSplat's compressed `.ply`, in PLY space.
pub fn read_ply_raw(b: &[u8]) -> Result<Splats, String> {
    let elems = ply_elems(b)?;
    let vert = elems.iter().find(|e| e.name == "vertex").ok_or("ply without a vertex element")?;
    if vert.field("packed_position").is_some() { return read_compressed_ply(b, &elems); }
    let need_f = |k: &str| vert.field(k).ok_or(format!("ply vertex has no '{k}'"));
    let (px, py, pz) = (need_f("x")?, need_f("y")?, need_f("z")?);
    let sc = [need_f("scale_0")?, need_f("scale_1")?, need_f("scale_2")?];
    let ro = [need_f("rot_0")?, need_f("rot_1")?, need_f("rot_2")?, need_f("rot_3")?];
    let op = need_f("opacity")?;
    let dc = match (vert.field("f_dc_0"), vert.field("f_dc_1"), vert.field("f_dc_2")) { (Some(a), Some(b), Some(c)) => Some([a, b, c]), _ => None };
    let rgb = [vert.field("red"), vert.field("green"), vert.field("blue")];
    if dc.is_none() && rgb.iter().any(|c| c.is_none()) { return Err("ply vertex has neither f_dc_0..2 nor red green blue".into()); }
    let rest: Vec<(usize, &str)> = (0..).map_while(|i| vert.field(&format!("f_rest_{i}"))).collect();
    let deg = degree_of(rest.len() / 3).unwrap_or(0);
    let dim = sh_dim(deg);
    let n = vert.count;
    let mut s = Splats { sh_degree: deg, ..Default::default() };
    s.sh.reserve(n * dim * 3);
    for i in 0..n {
        let v = vert.at + i * vert.stride;
        let g = |(o, t): (usize, &str)| ply_read(b, v + o, t);
        s.pos.push([g(px), g(py), g(pz)]);
        s.scale.push(sc.map(|f| g(f).exp()));
        s.rot.push(norm_q(ro.map(|f| g(f))));
        s.opacity.push(sigmoid(g(op)));
        s.color.push(match dc { Some(d) => d.map(|c| (0.5 + SH_C0 * g(c)).clamp(0.0, 1.0)), None => rgb.map(|c| (g(c.unwrap()) / 255.0).clamp(0.0, 1.0)) });
        // f_rest is channel-major (all of red's coefficients, then green's, then blue's) → [coefficient][rgb].
        for j in 0..dim { for c in 0..3 { s.sh.push(g(rest[c * dim + j])); } }
    }
    Ok(s)
}

fn read_compressed_ply(b: &[u8], elems: &[PlyElem]) -> Result<Splats, String> {
    let chunk = elems.iter().find(|e| e.name == "chunk").ok_or("compressed ply without a chunk element")?;
    let vert = elems.iter().find(|e| e.name == "vertex").unwrap();
    let names = ["min_x", "min_y", "min_z", "max_x", "max_y", "max_z", "min_scale_x", "min_scale_y", "min_scale_z", "max_scale_x", "max_scale_y", "max_scale_z"];
    let cf: Vec<(usize, &str)> = names.iter().map(|k| chunk.field(k).ok_or(format!("compressed ply chunk has no '{k}'"))).collect::<Result<_, _>>()?;
    let colr: Option<Vec<(usize, &str)>> = ["min_r", "min_g", "min_b", "max_r", "max_g", "max_b"].iter().map(|k| chunk.field(k)).collect();
    if chunk.count != vert.count.div_ceil(256) { return Err(format!("compressed ply: {} chunks for {} splats", chunk.count, vert.count)); }
    let vf: Vec<usize> = ["packed_position", "packed_rotation", "packed_scale", "packed_color"].iter().map(|k| vert.field(k).map(|f| f.0).ok_or(format!("compressed ply vertex has no '{k}'"))).collect::<Result<_, _>>()?;
    let sh = elems.iter().find(|e| e.name == "sh");
    let shf: Vec<usize> = sh.map(|e| (0..).map_while(|i| e.field(&format!("f_rest_{i}")).map(|f| f.0)).collect()).unwrap_or_default();
    let deg = degree_of(shf.len() / 3).unwrap_or(0);
    let dim = sh_dim(deg);
    let un = |v: u32, bits: u32| (v & ((1 << bits) - 1)) as f32 / ((1u32 << bits) - 1) as f32;
    let lerp = |a: f32, b: f32, t: f32| a + (b - a) * t;
    let mut s = Splats { sh_degree: deg, ..Default::default() };
    for i in 0..vert.count {
        let c = chunk.at + (i / 256) * chunk.stride;
        let cv = |k: usize| ply_read(b, c + cf[k].0, cf[k].1);
        let v = vert.at + i * vert.stride;
        let (pp, pr, ps, pc) = (ply_u32(b, v + vf[0]), ply_u32(b, v + vf[1]), ply_u32(b, v + vf[2]), ply_u32(b, v + vf[3]));
        let t3 = |w: u32| [un(w >> 21, 11), un(w >> 11, 10), un(w, 11)];
        let p = t3(pp);
        s.pos.push([lerp(cv(0), cv(3), p[0]), lerp(cv(1), cv(4), p[1]), lerp(cv(2), cv(5), p[2])]);
        let sc = t3(ps);
        s.scale.push([lerp(cv(6), cv(9), sc[0]).exp(), lerp(cv(7), cv(10), sc[1]).exp(), lerp(cv(8), cv(11), sc[2]).exp()]);
        // rot_0..rot_3 (w x y z): the largest's index in the top 2 bits, the other three in order, each over ±√½.
        let nrm = std::f32::consts::SQRT_2;
        let abc = [(un(pr >> 20, 10) - 0.5) * nrm, (un(pr >> 10, 10) - 0.5) * nrm, (un(pr, 10) - 0.5) * nrm];
        let m = (1.0 - abc.iter().map(|v| v * v).sum::<f32>()).max(0.0).sqrt();
        let which = (pr >> 30) as usize;
        let mut q = [0.0f32; 4]; let mut k = 0;
        for (j, qj) in q.iter_mut().enumerate() { if j == which { *qj = m; } else { *qj = abc[k]; k += 1; } }
        s.rot.push(norm_q(q));
        let col = [un(pc >> 24, 8), un(pc >> 16, 8), un(pc >> 8, 8)];
        let col = match &colr { Some(cr) => [0, 1, 2].map(|k| lerp(ply_read(b, c + cr[k].0, cr[k].1), ply_read(b, c + cr[k + 3].0, cr[k + 3].1), col[k])), None => col };
        s.color.push(col.map(|v| v.clamp(0.0, 1.0)));
        s.opacity.push(un(pc, 8));
        if let Some(e) = sh {
            let r = e.at + i * e.stride;
            for j in 0..dim { for ch in 0..3 {
                let byte = b[r + shf[ch * dim + j]];
                let n = if byte == 0 { 0.0 } else if byte == 255 { 1.0 } else { (byte as f32 + 0.5) / 256.0 };
                s.sh.push((n - 0.5) * 8.0);
            } }
        }
    }
    Ok(s)
}

// ── .splat ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/// antimatter15's `.splat`, in PLY space.
pub fn read_splat_raw(b: &[u8]) -> Result<Splats, String> { crate::splat::read_splat(b) }

// ── .spz ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/// Niantic's `.spz` (v1–3 gzip, v4 zstd streams), in PLY space.
pub fn read_spz_raw(b: &[u8]) -> Result<Splats, String> {
    need(b, 4, "spz")?;
    let (version, n, deg, frac, streams): (u32, usize, u8, u8, Vec<Vec<u8>>);
    if b[0] == 0x1f && b[1] == 0x8b {
        let d = gunzip(b)?;
        need(&d, 16, "spz header")?;
        if u32le(&d, 0) != 0x5053_474e { return Err("spz: bad magic".into()); }
        version = u32le(&d, 4); n = u32le(&d, 8) as usize; deg = d[12]; frac = d[13];
        if !(1..=3).contains(&version) { return Err(format!("spz version {version} in a gzip stream")); }
        let dim = sh_dim(deg);
        let sizes = [n * if version == 1 { 6 } else { 9 }, n, 3 * n, 3 * n, n * if version >= 3 { 4 } else { 3 }, n * dim * 3];
        let mut o = 16;
        let mut v = Vec::new();
        for sz in sizes { need(&d, o + sz, "spz arrays")?; v.push(d[o..o + sz].to_vec()); o += sz; }
        streams = v;
    } else {
        need(b, 32, "spz header")?;
        if u32le(b, 0) != 0x5053_474e { return Err("not an spz (neither gzip nor NGSP)".into()); }
        version = u32le(b, 4); n = u32le(b, 8) as usize; deg = b[12]; frac = b[13];
        let ns = b[15] as usize;
        let toc = u32le(b, 16) as usize;
        need(b, toc + ns * 16, "spz table")?;
        let dim = sh_dim(deg);
        let expect = [9 * n, n, 3 * n, 3 * n, 4 * n, n * dim * 3];
        let mut o = toc + ns * 16;
        let mut v = Vec::new();
        for k in 0..ns {
            let cs = u64::from_le_bytes(b[toc + k * 16..toc + k * 16 + 8].try_into().unwrap()) as usize;
            need(b, o + cs, "spz stream")?;
            v.push(unzstd(&b[o..o + cs])?);
            o += cs;
        }
        // Empty streams are omitted (degree 0: no SH stream).
        while v.len() < 6 { v.push(Vec::new()); }
        for (k, e) in expect.iter().enumerate() { if v[k].len() != *e { return Err(format!("spz stream {k}: {} bytes, {e} expected", v[k].len())); } }
        streams = v;
    }
    if deg > 4 { return Err(format!("spz SH degree {deg}")); }
    let (pos, alp, col, sca, rot, sh) = (&streams[0], &streams[1], &streams[2], &streams[3], &streams[4], &streams[5]);
    let k = 1.0 / (1u32 << frac) as f32;
    let dim = sh_dim(deg);
    let mut s = Splats { sh_degree: deg.min(3), ..Default::default() };
    let keep = sh_dim(s.sh_degree);
    for i in 0..n {
        s.pos.push(if version == 1 { [0, 1, 2].map(|a| half(u16le(pos, i * 6 + a * 2))) } else {
            [0, 1, 2].map(|a| { let o = i * 9 + a * 3; let mut f = pos[o] as i32 | (pos[o + 1] as i32) << 8 | (pos[o + 2] as i32) << 16; if f & 0x80_0000 != 0 { f |= !0xff_ffff; } f as f32 * k })
        });
        s.opacity.push(alp[i] as f32 / 255.0);
        s.color.push([0, 1, 2].map(|c| (0.5 + SH_C0 * ((col[i * 3 + c] as f32 / 255.0 - 0.5) / 0.15)).clamp(0.0, 1.0)));
        s.scale.push([0, 1, 2].map(|c| (sca[i * 3 + c] as f32 / 16.0 - 10.0).exp()));
        // x y z w → (w, x, y, z)
        let q = if version < 3 {
            let xyz = [0, 1, 2].map(|c| rot[i * 3 + c] as f32 / 127.5 - 1.0);
            [(1.0 - xyz.iter().map(|v| v * v).sum::<f32>()).max(0.0).sqrt(), xyz[0], xyz[1], xyz[2]]
        } else {
            let mut comp = u32le(rot, i * 4);
            let largest = (comp >> 30) as usize;
            let mut q = [0.0f32; 4]; let mut sum = 0.0;
            for j in (0..4).rev() { if j != largest {
                let mag = comp & 511; let neg = (comp >> 9) & 1; comp >>= 10;
                let mut v = std::f32::consts::FRAC_1_SQRT_2 * mag as f32 / 511.0; if neg == 1 { v = -v; }
                q[j] = v; sum += v * v;
            } }
            q[largest] = (1.0 - sum).max(0.0).sqrt();
            [q[3], q[0], q[1], q[2]]
        };
        s.rot.push(norm_q(q));
        for j in 0..keep { for c in 0..3 { s.sh.push((sh[i * dim * 3 + j * 3 + c] as f32 - 128.0) / 128.0); } }
    }
    Ok(s)
}

// ── SOG ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/// Where a SOG's files are: a folder (meta.json beside its images) or a `.sog` zip.
pub enum SogFiles { Dir(PathBuf), Zip(std::collections::HashMap<String, Vec<u8>>) }
impl SogFiles {
    fn get(&self, name: &str) -> Result<Vec<u8>, String> {
        match self {
            SogFiles::Dir(d) => std::fs::read(d.join(name)).map_err(|e| format!("{name}: {e}")),
            SogFiles::Zip(z) => z.iter().find(|(k, _)| k.as_str() == name || k.ends_with(&format!("/{name}"))).map(|(_, v)| v.clone()).ok_or(format!("{name} not in the bundle")),
        }
    }
}
fn webp(b: &[u8], name: &str) -> Result<image::RgbaImage, String> {
    Ok(image::load_from_memory_with_format(b, image::ImageFormat::WebP).map_err(|e| format!("{name}: {e}"))?.to_rgba8())
}

/// PlayCanvas SOG (v2, v3), in PLY space.
pub fn read_sog_raw(files: &SogFiles) -> Result<Splats, String> {
    let meta: serde_json::Value = serde_json::from_slice(&files.get("meta.json")?).map_err(|e| format!("meta.json: {e}"))?;
    let version = meta["version"].as_u64().unwrap_or(1);
    if version < 2 { return Err("SOG v1 (per-channel ranges) — re-export it with a current SuperSplat / splat-transform".into()); }
    let n = meta["count"].as_u64().ok_or("SOG meta.json has no count")? as usize;
    let fname = |k: &str, i: usize| meta[k]["files"][i].as_str().map(str::to_string).ok_or(format!("SOG meta.json: {k}.files[{i}]"));
    let img = |k: &str, i: usize| -> Result<image::RgbaImage, String> { let f = fname(k, i)?; webp(&files.get(&f)?, &f) };
    let codebook = |k: &str| -> Result<Vec<f32>, String> { meta[k]["codebook"].as_array().map(|a| a.iter().map(|v| v.as_f64().unwrap_or(0.0) as f32).collect()).ok_or(format!("SOG meta.json: {k}.codebook")) };
    let (ml, mu, sc, qt, s0) = (img("means", 0)?, img("means", 1)?, img("scales", 0)?, img("quats", 0)?, img("sh0", 0)?);
    let w = ml.width() as usize;
    if (w * ml.height() as usize) < n { return Err("SOG images smaller than the count".into()); }
    let mins: Vec<f32> = meta["means"]["mins"].as_array().ok_or("SOG means.mins")?.iter().map(|v| v.as_f64().unwrap_or(0.0) as f32).collect();
    let maxs: Vec<f32> = meta["means"]["maxs"].as_array().ok_or("SOG means.maxs")?.iter().map(|v| v.as_f64().unwrap_or(0.0) as f32).collect();
    let (scb, ccb) = (codebook("scales")?, codebook("sh0")?);
    // shN: a palette of SH sets, each splat a label into it.
    let shn = meta.get("shN").filter(|v| v.is_object());
    let (bands, pal, labels, shcb) = match shn {
        Some(v) => (v["bands"].as_u64().unwrap_or(0) as u8, Some(img("shN", 0)?), Some(img("shN", 1)?), codebook("shN")?),
        None => (0, None, None, Vec::new()),
    };
    let deg = bands.min(3);
    let dim_file = sh_dim(bands);
    let keep = sh_dim(deg);
    let px = |im: &image::RgbaImage, i: usize| { let iw = im.width() as usize; im.get_pixel((i % iw) as u32, (i / iw) as u32).0 };
    let mut s = Splats { sh_degree: deg, ..Default::default() };
    const QIDX: [usize; 12] = [1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1, 2];
    for i in 0..n {
        let (l, u) = (px(&ml, i), px(&mu, i));
        s.pos.push([0, 1, 2].map(|c| {
            let q = (u[c] as u32) << 8 | l[c] as u32;
            let v = mins[c] + (maxs[c] - mins[c]) * q as f32 / 65535.0;
            v.signum() * (v.abs().exp() - 1.0)
        }));
        let sp = px(&sc, i);
        s.scale.push([0, 1, 2].map(|c| scb.get(sp[c] as usize).copied().unwrap_or(0.0).exp()));
        let qp = px(&qt, i);
        let q = if version >= 3 {
            let p = [0, 1, 2].map(|c| (qp[c] as f32 - 128.0) / 127.0);
            let r = p.iter().map(|v| v * v).sum::<f32>().sqrt();
            let t = std::f32::consts::FRAC_PI_2 * r;
            let k = if r > 1e-12 { t.sin() / r } else { std::f32::consts::FRAC_PI_2 };
            [t.cos(), p[0] * k, p[1] * k, p[2] * k]
        } else if (252..=255).contains(&qp[3]) {
            let m = (qp[3] - 252) as usize;
            let abc = [0, 1, 2].map(|c| ((qp[c] as f32 / 255.0) * 2.0 - 1.0) / std::f32::consts::SQRT_2);
            let mut q = [0.0f32; 4];
            for k in 0..3 { q[QIDX[m * 3 + k]] = abc[k]; }
            q[m] = (1.0 - abc.iter().map(|v| v * v).sum::<f32>()).max(0.0).sqrt();
            q
        } else { [1.0, 0.0, 0.0, 0.0] };
        s.rot.push(norm_q(q));
        let c = px(&s0, i);
        s.color.push([0, 1, 2].map(|k| (0.5 + SH_C0 * ccb.get(c[k] as usize).copied().unwrap_or(0.0)).clamp(0.0, 1.0)));
        s.opacity.push(if version >= 3 { ((c[3] as f32 / 204.0).powi(2)).min(1.0) } else { c[3] as f32 / 255.0 });
        if let (Some(pal), Some(lab)) = (&pal, &labels) {
            let lp = px(lab, i);
            let label = lp[0] as usize + ((lp[1] as usize) << 8) + if version >= 3 { (lp[2] as usize) << 16 } else { 0 };
            for j in 0..keep { for ch in 0..3 {
                let x = (label % 64) * dim_file + j; let y = label / 64;
                let v = if (y as u32) < pal.height() && (x as u32) < pal.width() { shcb.get(pal.get_pixel(x as u32, y as u32).0[ch] as usize).copied().unwrap_or(0.0) } else { 0.0 };
                s.sh.push(v);
            } }
        }
    }
    Ok(s)
}

// ── glTF KHR_gaussian_splatting ─────────────────────────────────────────────────────────────────────────────────────

/// A `.glb` / `.gltf` with `KHR_gaussian_splatting` POINTS primitives, in glTF (= ArtLux) axes, node transforms applied.
pub fn read_gltf(path: &Path, b: &[u8]) -> Result<Splats, String> {
    let (json, bin): (serde_json::Value, Option<Vec<u8>>) = if b.len() >= 12 && &b[..4] == b"glTF" {
        let jl = u32le(b, 12) as usize;
        need(b, 20 + jl, "glb json")?;
        let j = serde_json::from_slice(&b[20..20 + jl]).map_err(|e| format!("glb json: {e}"))?;
        let o = 20 + jl;
        let bin = if b.len() >= o + 8 && &b[o + 4..o + 8] == b"BIN\0" { let l = u32le(b, o) as usize; need(b, o + 8 + l, "glb bin")?; Some(b[o + 8..o + 8 + l].to_vec()) } else { None };
        (j, bin)
    } else { (serde_json::from_slice(b).map_err(|e| format!("gltf json: {e}"))?, None) };
    let dir = path.parent().unwrap_or(Path::new("."));
    let buffers: Vec<Vec<u8>> = json["buffers"].as_array().cloned().unwrap_or_default().iter().enumerate().map(|(i, bf)| -> Result<Vec<u8>, String> {
        match bf["uri"].as_str() {
            None => bin.clone().ok_or(format!("buffer {i} has no uri and no BIN chunk")),
            Some(u) if u.starts_with("data:") => { use base64::Engine; base64::engine::general_purpose::STANDARD.decode(u.split_once(',').map_or("", |x| x.1)).map_err(|e| format!("buffer {i}: {e}")) }
            Some(u) => std::fs::read(dir.join(u)).map_err(|e| format!("buffer {u}: {e}")),
        }
    }).collect::<Result<_, _>>()?;
    let accessor = |idx: u64| -> Result<(Vec<f32>, usize), String> {
        let a = &json["accessors"][idx as usize];
        if a.get("sparse").is_some() { return Err("sparse accessors are not read".into()); }
        let count = a["count"].as_u64().unwrap_or(0) as usize;
        let comps = match a["type"].as_str().unwrap_or("") { "SCALAR" => 1, "VEC2" => 2, "VEC3" => 3, "VEC4" => 4, t => return Err(format!("accessor type {t}")) };
        let ct = a["componentType"].as_u64().unwrap_or(5126);
        let normalized = a["normalized"].as_bool().unwrap_or(false);
        let csz = match ct { 5120 | 5121 => 1, 5122 | 5123 => 2, 5125 | 5126 => 4, _ => return Err(format!("componentType {ct}")) };
        let bv = &json["bufferViews"][a["bufferView"].as_u64().ok_or("accessor without a bufferView")? as usize];
        let buf = buffers.get(bv["buffer"].as_u64().unwrap_or(0) as usize).ok_or("bufferView buffer")?;
        let base = bv["byteOffset"].as_u64().unwrap_or(0) as usize + a["byteOffset"].as_u64().unwrap_or(0) as usize;
        let stride = bv["byteStride"].as_u64().map_or(comps * csz, |s| s as usize);
        need(buf, base + count.saturating_sub(1) * stride + comps * csz, "accessor data")?;
        let mut out = Vec::with_capacity(count * comps);
        for i in 0..count { for c in 0..comps {
            let o = base + i * stride + c * csz;
            out.push(match ct {
                5126 => f32le(buf, o),
                5120 => { let v = buf[o] as i8 as f32; if normalized { (v / 127.0).max(-1.0) } else { v } }
                5121 => { let v = buf[o] as f32; if normalized { v / 255.0 } else { v } }
                5122 => { let v = u16le(buf, o) as i16 as f32; if normalized { (v / 32767.0).max(-1.0) } else { v } }
                5123 => { let v = u16le(buf, o) as f32; if normalized { v / 65535.0 } else { v } }
                _ => u32le(buf, o) as f32,
            });
        } }
        Ok((out, count))
    };
    // The default scene's nodes, their world matrices (column-major).
    let mut placed: Vec<(u64, [f32; 16])> = Vec::new();
    fn local(n: &serde_json::Value) -> [f32; 16] {
        if let Some(m) = n["matrix"].as_array() { let v: Vec<f32> = m.iter().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect(); if v.len() == 16 { return v.try_into().unwrap(); } }
        let g = |k: &str, d: &[f32]| -> Vec<f32> { n[k].as_array().map_or(d.to_vec(), |a| a.iter().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect()) };
        let (t, r, s) = (g("translation", &[0.0; 3]), g("rotation", &[0.0, 0.0, 0.0, 1.0]), g("scale", &[1.0; 3]));
        let m = qmat([r[3], r[0], r[1], r[2]]);
        [m[0][0] * s[0], m[1][0] * s[0], m[2][0] * s[0], 0.0, m[0][1] * s[1], m[1][1] * s[1], m[2][1] * s[1], 0.0, m[0][2] * s[2], m[1][2] * s[2], m[2][2] * s[2], 0.0, t[0], t[1], t[2], 1.0]
    }
    fn mul(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] { let mut r = [0.0; 16]; for c in 0..4 { for rr in 0..4 { r[c * 4 + rr] = (0..4).map(|k| a[k * 4 + rr] * b[c * 4 + k]).sum(); } } r }
    fn walk(json: &serde_json::Value, i: u64, parent: [f32; 16], out: &mut Vec<(u64, [f32; 16])>, depth: u32) {
        if depth > 64 { return; }
        let n = &json["nodes"][i as usize];
        let m = mul(&parent, &local(n));
        if let Some(mesh) = n["mesh"].as_u64() { out.push((mesh, m)); }
        for c in n["children"].as_array().into_iter().flatten() { if let Some(c) = c.as_u64() { walk(json, c, m, out, depth + 1); } }
    }
    let ident = [1.0, 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];
    let scene = json["scene"].as_u64().unwrap_or(0) as usize;
    let roots: Vec<u64> = json["scenes"][scene]["nodes"].as_array().map(|a| a.iter().filter_map(|v| v.as_u64()).collect())
        .unwrap_or_else(|| (0..json["nodes"].as_array().map_or(0, |a| a.len() as u64)).collect());
    for r in roots { walk(&json, r, ident, &mut placed, 0); }
    let mut all = Splats::default();
    let mut found = false;
    for (mesh, m) in placed {
        for prim in json["meshes"][mesh as usize]["primitives"].as_array().into_iter().flatten() {
            let Some(ext) = prim["extensions"].get("KHR_gaussian_splatting") else { continue };
            found = true;
            if prim["mode"].as_u64().unwrap_or(4) != 0 { return Err("a KHR_gaussian_splatting primitive whose mode is not POINTS".into()); }
            // G9-3: SPZ-compressed — the primitive's KHR_gaussian_splatting names a bufferView holding a whole `.spz`
            // (`KHR_gaussian_splatting_compression_spz_2`, the draft Cesium reads; its older name too). Its values are
            // the glTF's own axes, read raw (Cesium decodes it with coordinateSystem UNSPECIFIED); the attributes it
            // provides are not read from accessors.
            let spz = ["KHR_gaussian_splatting_compression_spz_2", "KHR_gaussian_splatting_compression_spz"].iter().find_map(|k| ext["extensions"].get(*k));
            if let Some(z) = spz {
                let bv = &json["bufferViews"][z["bufferView"].as_u64().ok_or("an SPZ splat primitive without a bufferView")? as usize];
                let buf = buffers.get(bv["buffer"].as_u64().unwrap_or(0) as usize).ok_or("SPZ bufferView buffer")?;
                let (o, l) = (bv["byteOffset"].as_u64().unwrap_or(0) as usize, bv["byteLength"].as_u64().unwrap_or(0) as usize);
                need(buf, o + l, "SPZ bufferView")?;
                let mut s = read_spz_raw(&buf[o..o + l])?;
                if ext["colorSpace"].as_str() == Some("lin_rec709_display") { for c in &mut s.color { *c = c.map(lin_to_srgb); } }
                apply_mat(&mut s, &m);
                all.append(s)?;
                continue;
            }
            let at = &prim["attributes"];
            let get = |k: &str| at[k].as_u64().ok_or(format!("splat primitive has no {k}"));
            let (p, n) = accessor(get("POSITION")?)?;
            let (r, _) = accessor(get("KHR_gaussian_splatting:ROTATION")?)?;
            let (sc, _) = accessor(get("KHR_gaussian_splatting:SCALE")?)?;
            let (op, _) = accessor(get("KHR_gaussian_splatting:OPACITY")?)?;
            let (dc, _) = accessor(get("KHR_gaussian_splatting:SH_DEGREE_0_COEF_0")?)?;
            let linear = ext["colorSpace"].as_str() == Some("lin_rec709_display");
            let mut coefs: Vec<Vec<f32>> = Vec::new();
            let mut deg = 0u8;
            for l in 1..=3u8 {
                let ks: Vec<String> = (0..(2 * l + 1)).map(|m| format!("KHR_gaussian_splatting:SH_DEGREE_{l}_COEF_{m}")).collect();
                if ks.iter().all(|k| at[k].as_u64().is_some()) { for k in &ks { coefs.push(accessor(at[k].as_u64().unwrap())?.0); } deg = l; } else { break; }
            }
            let mut s = Splats { sh_degree: deg, ..Default::default() };
            for i in 0..n {
                s.pos.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
                s.rot.push(norm_q([r[i * 4 + 3], r[i * 4], r[i * 4 + 1], r[i * 4 + 2]]));
                s.scale.push([sc[i * 3], sc[i * 3 + 1], sc[i * 3 + 2]]);
                s.opacity.push(op[i].clamp(0.0, 1.0));
                s.color.push([0, 1, 2].map(|c| { let v = (0.5 + SH_C0 * dc[i * 3 + c]).clamp(0.0, 1.0); if linear { lin_to_srgb(v) } else { v } }));
                for cf in &coefs { for c in 0..3 { s.sh.push(cf[i * 3 + c]); } }
            }
            apply_mat(&mut s, &m);
            all.append(s)?;
        }
    }
    if !found { return Err("no KHR_gaussian_splatting primitive in this glTF (a mesh model goes in as a venue model)".into()); }
    Ok(all)
}
/// A column-major 4×4 applied to every splat, as rotation + uniform scale + translation (a splat cannot shear: the
/// scale is the cube root of the columns' lengths). The identity is skipped.
pub fn apply_mat(s: &mut Splats, m: &[f32; 16]) {
    let cols = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]];
    let k = (cols.iter().map(|c| (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt()).product::<f32>()).cbrt();
    if (k - 1.0).abs() > 1e-6 || m[12] != 0.0 || m[13] != 0.0 || m[14] != 0.0 || cols.iter().enumerate().any(|(i, c)| (0..3).any(|j| (c[j] - if i == j { 1.0 } else { 0.0 }).abs() > 1e-6)) {
        let rm = cols.map(|c| c.map(|v| v / k.max(1e-12)));
        s.transform(mat_to_q([[rm[0][0], rm[1][0], rm[2][0]], [rm[0][1], rm[1][1], rm[2][1]], [rm[0][2], rm[1][2], rm[2][2]]]), k, [m[12], m[13], m[14]]);
    }
}
fn lin_to_srgb(v: f32) -> f32 { if v <= 0.003_130_8 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 } }
fn mat_to_q(m: [[f32; 3]; 3]) -> [f32; 4] {
    let t = m[0][0] + m[1][1] + m[2][2];
    let q = if t > 0.0 { let s = (t + 1.0).sqrt() * 2.0; [0.25 * s, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s] }
        else if m[0][0] > m[1][1] && m[0][0] > m[2][2] { let s = (1.0 + m[0][0] - m[1][1] - m[2][2]).sqrt() * 2.0; [(m[2][1] - m[1][2]) / s, 0.25 * s, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s] }
        else if m[1][1] > m[2][2] { let s = (1.0 + m[1][1] - m[0][0] - m[2][2]).sqrt() * 2.0; [(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, 0.25 * s, (m[1][2] + m[2][1]) / s] }
        else { let s = (1.0 + m[2][2] - m[0][0] - m[1][1]).sqrt() * 2.0; [(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, 0.25 * s] };
    norm_q(q)
}

impl Splats {
    /// `o`'s splats after these (the SH degree must agree — the lower is kept).
    pub fn append(&mut self, mut o: Splats) -> Result<(), String> {
        if self.is_empty() { *self = o; return Ok(()); }
        let deg = self.sh_degree.min(o.sh_degree);
        self.truncate_sh(deg); o.truncate_sh(deg);
        self.pos.append(&mut o.pos); self.rot.append(&mut o.rot); self.scale.append(&mut o.scale); self.opacity.append(&mut o.opacity); self.color.append(&mut o.color); self.sh.append(&mut o.sh);
        Ok(())
    }
    /// The SH cut to `deg`.
    pub fn truncate_sh(&mut self, deg: u8) {
        if deg >= self.sh_degree { return; }
        let (from, to) = (sh_dim(self.sh_degree) * 3, sh_dim(deg) * 3);
        self.sh = self.sh.chunks_exact(from).flat_map(|c| c[..to].iter().copied()).collect();
        self.sh_degree = deg;
    }
    /// Rows `[start, start + count)`.
    fn range(mut self, start: usize, count: usize) -> Splats {
        let e = (start + count).min(self.len());
        let d = sh_dim(self.sh_degree) * 3;
        Splats { pos: self.pos.drain(start..e).collect(), rot: self.rot.drain(start..e).collect(), scale: self.scale.drain(start..e).collect(),
            opacity: self.opacity.drain(start..e).collect(), color: self.color.drain(start..e).collect(), sh: if d > 0 { self.sh.drain(start * d..e * d).collect() } else { Vec::new() }, sh_degree: self.sh_degree }
    }
}

// ── XGRIDS LCC / LCC2 ───────────────────────────────────────────────────────────────────────────────────────────────

/// XGRIDS `.lcc` (meta.lcc + index.bin + data.bin [+ shcoef.bin]) — its finest level, in its own Z-up axes.
pub fn read_lcc_raw(meta_path: &Path) -> Result<Splats, String> {
    let dir = meta_path.parent().unwrap_or(Path::new("."));
    let meta: serde_json::Value = serde_json::from_slice(&std::fs::read(meta_path).map_err(|e| format!("{}: {e}", meta_path.display()))?).map_err(|e| format!("meta.lcc: {e}"))?;
    let attr = |name: &str, k: &str| -> Option<[f32; 3]> {
        meta["attributes"].as_array()?.iter().find(|a| a["name"] == name).and_then(|a| { let v: Vec<f32> = a[k].as_array()?.iter().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect(); v.get(..3).map(|s| [s[0], s[1], s[2]]) })
    };
    let (smin, smax) = (attr("scale", "min").ok_or("meta.lcc has no scale range")?, attr("scale", "max").ok_or("meta.lcc has no scale range")?);
    let has_sh = match meta["fileType"].as_str() { Some("Portable") => false, Some("Quality") => true, _ => attr("shcoef", "min").is_some() };
    let (shmin, shmax) = (attr("shcoef", "min").unwrap_or([0.0; 3]), attr("shcoef", "max").unwrap_or([0.0; 3]));
    let levels = meta["totalLevel"].as_u64().ok_or("meta.lcc has no totalLevel")? as usize;
    let counts: Vec<u64> = meta["splats"].as_array().ok_or("meta.lcc has no splats")?.iter().map(|v| v.as_u64().unwrap_or(0)).collect();
    // The finest level: the one with the most splats.
    let lod = (0..counts.len().min(levels)).max_by_key(|&i| counts[i]).ok_or("meta.lcc lists no levels")?;
    let index = std::fs::read(dir.join("index.bin")).map_err(|e| format!("index.bin: {e}"))?;
    let data = std::fs::File::open(dir.join("data.bin")).map_err(|e| format!("data.bin: {e}"))?;
    let shf = if has_sh { Some(std::fs::File::open(dir.join("shcoef.bin")).map_err(|e| format!("shcoef.bin: {e}"))?) } else { None };
    let rec = 4 + levels * 16;
    let mut s = Splats { sh_degree: if has_sh { 3 } else { 0 }, ..Default::default() };
    let read_at = |f: &std::fs::File, at: u64, len: usize| -> Result<Vec<u8>, String> {
        use std::io::{Seek, SeekFrom};
        let mut f = f; let mut v = vec![0u8; len];
        f.seek(SeekFrom::Start(at)).and_then(|_| f.read_exact(&mut v)).map_err(|e| format!("lcc read: {e}"))?;
        Ok(v)
    };
    let lerp = |a: f32, b: f32, t: f32| a + (b - a) * t;
    for u in index.chunks_exact(rec) {
        let o = 4 + lod * 16;
        let points = u32le(u, o) as usize;
        let off = u64::from_le_bytes(u[o + 4..o + 12].try_into().unwrap());
        if points == 0 { continue; }
        let d = read_at(&data, off, points * 32)?;
        let sh = match &shf { Some(f) => Some(read_at(f, off * 2, points * 64)?), None => None };
        for i in 0..points {
            let r = &d[i * 32..i * 32 + 32];
            s.pos.push([f32le(r, 0), f32le(r, 4), f32le(r, 8)]);
            s.color.push([r[12] as f32 / 255.0, r[13] as f32 / 255.0, r[14] as f32 / 255.0]);
            s.opacity.push(r[15] as f32 / 255.0);
            s.scale.push([0, 1, 2].map(|k| lerp(smin[k], smax[k], u16le(r, 16 + 2 * k) as f32 / 65535.0)));
            // x y z w, the largest's index in the top 2 bits, the other three in index order over ±√½.
            let v = u32le(r, 22);
            let d3 = (v >> 30) as usize;
            let abc = [v & 1023, (v >> 10) & 1023, (v >> 20) & 1023].map(|x| x as f32 / 1023.0 * std::f32::consts::SQRT_2 - std::f32::consts::FRAC_1_SQRT_2);
            let m = (1.0 - abc.iter().map(|x| x * x).sum::<f32>().min(1.0)).sqrt();
            let mut q = [0.0f32; 4]; let mut k = 0;
            for (j, qj) in q.iter_mut().enumerate() { if j == d3 { *qj = m; } else { *qj = abc[k]; k += 1; } }
            s.rot.push(norm_q([q[3], q[0], q[1], q[2]]));
            if let Some(sh) = &sh {
                let mut co = [[0.0f32; 3]; 15];
                for (j, c) in co.iter_mut().enumerate() {
                    let e = u32le(sh, i * 64 + j * 4);
                    *c = [lerp(shmin[0], shmax[0], (e & 0x7ff) as f32 / 2047.0), lerp(shmin[1], shmax[1], ((e >> 11) & 0x3ff) as f32 / 1023.0), lerp(shmin[2], shmax[2], ((e >> 21) & 0x7ff) as f32 / 2047.0)];
                }
                for c in co { s.sh.extend_from_slice(&c); }
            }
        }
    }
    Ok(s)
}

/// XGRIDS `.lcc2` — the finest nodes' ranges of their SOG / SPZ chunk files, in its own Z-up axes.
pub fn read_lcc2_raw(meta_path: &Path) -> Result<Splats, String> {
    let dir = meta_path.parent().unwrap_or(Path::new("."));
    let text = std::fs::read_to_string(meta_path).map_err(|e| format!("{}: {e}", meta_path.display()))?;
    let meta: serde_json::Value = serde_json::from_str(&text).or_else(|_| serde_json::from_str(&strip_trailing_commas(&text))).map_err(|e| format!("meta.lcc2: {e}"))?;
    let old = meta.get("total_splats").is_some() && meta.get("lod_3dgs_info").is_some() && meta.get("lod_level").is_some();
    let levels = meta[if old { "lod_level" } else { "totalLevels" }].as_u64().ok_or("meta.lcc2 has no totalLevels")? as usize;
    let root = &meta["root"];
    let files: Vec<String> = root[if old { "files" } else { "splatFiles" }].as_array().ok_or("meta.lcc2 has no splatFiles")?.iter().filter_map(|v| v.as_str()).map(|f| {
        let p = f.trim_start_matches('/').to_string();
        if old && !p.ends_with(".sog") { format!("{p}.sog") } else { p }
    }).collect();
    let kind = meta["splatType"].as_str().unwrap_or(".sog");
    let env = root["data"]["env"]["name"].as_u64();
    let children = |n: &serde_json::Value| -> Vec<serde_json::Value> {
        match &n["child"] { serde_json::Value::Array(a) => a.clone(), serde_json::Value::Object(o) => o.values().cloned().collect(), _ => Vec::new() }
    };
    // The finest level is the deepest (LOD = totalLevels − depth, depth 1 at the root's children).
    let mut finest: Vec<(u64, Option<u64>, Option<u64>)> = Vec::new();
    let mut stack: Vec<(serde_json::Value, usize)> = children(root).into_iter().map(|c| (c, 1)).collect();
    while let Some((n, depth)) = stack.pop() {
        if depth == levels { if let Some(g) = n["data"]["3dgs"].as_object() { if let Some(f) = g.get("name").and_then(|v| v.as_u64()) { if Some(f) != env { finest.push((f, g.get("start").and_then(|v| v.as_u64()), g.get("count").and_then(|v| v.as_u64()))); } } } }
        for c in children(&n) { stack.push((c, depth + 1)); }
    }
    if finest.is_empty() { return Err("meta.lcc2: no splats at the finest level".into()); }
    let mut cache: std::collections::HashMap<u64, Splats> = std::collections::HashMap::new();
    let mut all = Splats::default();
    finest.sort();
    for (f, start, count) in finest {
        if !cache.contains_key(&f) {
            let p = dir.join(files.get(f as usize).ok_or(format!("meta.lcc2 names chunk file {f} it does not list"))?);
            let s = if kind == ".spz" { read_spz_raw(&std::fs::read(&p).map_err(|e| format!("{}: {e}", p.display()))?)? } else { read_sog_raw(&sog_files(&p)?)? };
            cache.insert(f, s);
        }
        let s = cache[&f].clone();
        let st = start.unwrap_or(0) as usize;
        let n = count.map_or(s.len().saturating_sub(st), |c| c as usize);
        all.append(s.range(st, n))?;
    }
    Ok(all)
}
fn strip_trailing_commas(t: &str) -> String {
    let (mut out, mut in_str, mut esc) = (String::with_capacity(t.len()), false, false);
    let ch: Vec<char> = t.chars().collect();
    for (i, &c) in ch.iter().enumerate() {
        if in_str { out.push(c); if esc { esc = false; } else if c == '\\' { esc = true; } else if c == '"' { in_str = false; } continue; }
        if c == '"' { in_str = true; out.push(c); continue; }
        if c == ',' { let next = ch[i + 1..].iter().find(|c| !c.is_whitespace()); if matches!(next, Some('}') | Some(']')) { continue; } }
        out.push(c);
    }
    out
}

/// A SOG at `p`: a `.sog` bundle, a `meta.json`, or a folder holding one.
pub fn sog_files(p: &Path) -> Result<SogFiles, String> {
    if p.is_dir() { return Ok(SogFiles::Dir(p.to_path_buf())); }
    if p.file_name().is_some_and(|n| n.eq_ignore_ascii_case("meta.json")) { return Ok(SogFiles::Dir(p.parent().unwrap_or(Path::new(".")).to_path_buf())); }
    Ok(SogFiles::Zip(unzip(&std::fs::read(p).map_err(|e| format!("{}: {e}", p.display()))?)?))
}

// ── the way in ──────────────────────────────────────────────────────────────────────────────────────────────────────

// ── G9-2: PlayCanvas STREAMED SOG (`lod-meta.json`) ─────────────────────────────────────────────────────────────────
//
// A folder: `lod-meta.json` (format version 1) over chunk folders, each an unbundled SOG (meta.json + WebP — what
// `read_sog_raw` reads). Its tree's leaves name, per LOD level ("0" finest … lodLevels − 1 coarsest), a run of splats
// in one chunk file; a chunk holds ONE level, so a level is the union of the chunk files its leaves name. The levels
// are separate splats (not subsets): one level is the whole scene at that detail. The optional `environment` (a SOG
// of the far surroundings) is drawn with every level. Positions and rotations are in the PLY frame, as a SOG's.
// (PlayCanvas: developer.playcanvas.com/user-manual/gaussian-splatting/formats/streamed-sog/.)
//
// ArtLux reads ONE level into its own cache (its own LOD tree is built from it): the finest for the scan itself, the
// coarsest for a first look while the finest downloads (main/splatCache.ts — a URL's coarse-first open).

/// `--level N` (or `coarse`) of `--splat-build`: which level a build reads (default 0, the finest) — a Streamed SOG's level;
/// G9-3: for a `.rad` and a 3D Tiles tileset, 0 the finest and `coarse` the first look (their own meaning: splatrad.rs,
/// splattiles.rs).
static LODSOG_LEVEL: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);
fn lodsog_level() -> i64 { LODSOG_LEVEL.load(std::sync::atomic::Ordering::Relaxed) }

/// The chunk files (relative to the folder) one level of a Streamed SOG needs, the environment's, and the level read
/// (`level` < 0: the coarsest).
pub fn lodsog_files(meta: &serde_json::Value, level: i64) -> Result<(Vec<String>, Option<String>, i64), String> {
    if meta["version"].as_i64().unwrap_or(1) > 1 { return Err("a Streamed SOG of a newer version than this ArtLux reads".into()); }
    let levels = meta["lodLevels"].as_i64().unwrap_or(1).max(1);
    let lv = if level < 0 { levels - 1 } else { level.min(levels - 1) };
    let names: Vec<String> = meta["filenames"].as_array().ok_or("lod-meta.json has no filenames")?.iter().filter_map(|v| v.as_str().map(String::from)).collect();
    let mut used = std::collections::BTreeSet::new();
    let mut stack = vec![&meta["tree"]];
    while let Some(n) = stack.pop() {
        if let Some(c) = n["children"].as_array() { stack.extend(c.iter()); }
        if let Some(f) = n["lods"][lv.to_string()]["file"].as_u64() { used.insert(f as usize); }
    }
    if used.is_empty() { return Err(format!("lod-meta.json: no splats at level {lv}")); }
    let files = used.into_iter().map(|i| names.get(i).cloned().ok_or(format!("lod-meta.json: file {i} is not in filenames"))).collect::<Result<Vec<_>, _>>()?;
    Ok((files, meta["environment"].as_str().map(String::from), lv))
}

/// One level of the Streamed SOG at `p` (its lod-meta.json), with its environment — in the PLY frame (as a SOG).
pub fn read_lodsog_raw(p: &Path, level: i64) -> Result<Splats, String> {
    let meta: serde_json::Value = serde_json::from_slice(&std::fs::read(p).map_err(|e| format!("{}: {e}", p.display()))?).map_err(|e| format!("lod-meta.json: {e}"))?;
    let dir = p.parent().unwrap_or(Path::new("."));
    let (files, env, _) = lodsog_files(&meta, level)?;
    let mut s = Splats::default();
    for f in files.iter().chain(env.iter()) { s.append(read_sog_raw(&sog_files(&dir.join(f))?)?)?; }
    Ok(s)
}

/// Which reader a file takes, by its name (and, for a `.json`, its neighbours).
pub fn format_of(p: &Path) -> Option<&'static str> {
    let name = p.file_name()?.to_string_lossy().to_ascii_lowercase();
    let ext = p.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    Some(match ext.as_str() {
        "ply" => "ply", "splat" => "splat", "spz" => "spz", "sog" => "sog", "glb" | "gltf" => "gltf", "lcc" => "lcc", "lcc2" => "lcc2", "alsplat" => "alsplat",
        "json" if name == "meta.json" => "sog",
        "json" if name == "lod-meta.json" => "lodsog",
        // G9-3: Spark's `.rad` (its LOD tree's leaves — or a coarse first look), a 3D Tiles tileset of splat tiles.
        "rad" => "rad",
        "json" if name.ends_with("tileset.json") || crate::splattiles::is_tileset(p) => "tiles",
        _ => return None,
    })
}

/// Any supported splat file, in ArtLux axes.
pub fn read_any(path: &str) -> Result<(Splats, &'static str), String> {
    let p = Path::new(path);
    let fmt = format_of(p).ok_or(format!("{path}: not a splat file this version reads (.ply .splat .spz .sog .glb .gltf .lcc .lcc2 .rad, lod-meta.json, tileset.json)"))?;
    let rd = || std::fs::read(p).map_err(|e| format!("{path}: {e}"));
    let mut s = match fmt {
        "ply" => read_ply_raw(&rd()?)?,
        "splat" => read_splat_raw(&rd()?)?,
        "spz" => read_spz_raw(&rd()?)?,
        "sog" => read_sog_raw(&sog_files(p)?)?,
        "gltf" => read_gltf(p, &rd()?)?,
        "lcc" => read_lcc_raw(p)?,
        "lcc2" => read_lcc2_raw(p)?,
        "lodsog" => read_lodsog_raw(p, lodsog_level())?,
        "rad" => crate::splatrad::read_rad_raw(p, lodsog_level())?,
        "tiles" => crate::splattiles::read_tiles(p, lodsog_level())?,
        _ => return Err(format!("{path}: a cache is read with read_cache")),
    };
    if s.is_empty() { return Err(format!("{path}: no splats")); }
    match fmt { "gltf" | "tiles" => {}, "lcc" | "lcc2" => s.transform(LCC_TO_ARTLUX, 1.0, [0.0; 3]), _ => s.transform(PLY_TO_ARTLUX, 1.0, [0.0; 3]) }
    Ok((s, fmt))
}

// ── the cache ───────────────────────────────────────────────────────────────────────────────────────────────────────

pub const CACHE_MAGIC: &[u8; 8] = b"ALSPLAT1";
pub const PREVIEW_MAX: usize = 300_000;

/// `s` written as a `.alsplat` at `out`; `extra` goes into its JSON. Returns the JSON.
pub fn write_cache(out: &Path, s: &Splats, extra: serde_json::Value) -> Result<serde_json::Value, String> {
    let n = s.len();
    let dim = sh_dim(s.sh_degree);
    // G3-1: the gpu and sh sections hold the LOD TREE's nodes, root first (splatlod.rs) — the capture's own splats are
    // its leaves, contiguous from `lod.leafSplat`; the coarser levels before them.
    let tree = crate::splatlod::build(s);
    let lod = crate::splatlod::to_json(&tree);
    let crate::splatlod::Lod { gpu, sh, .. } = tree;
    // The preview: every k-th splat, the faint ones skipped where there are enough others.
    let step = n.div_ceil(PREVIEW_MAX).max(1);
    let mut prev = Vec::with_capacity(n.min(PREVIEW_MAX) * 16);
    let mut m = 0usize;
    for i in (0..n).step_by(step) {
        if s.opacity[i] < 0.1 && n > PREVIEW_MAX { continue; }
        for v in s.pos[i] { prev.extend_from_slice(&v.to_le_bytes()); }
        prev.extend(s.color[i].map(|c| (c * 255.0).round() as u8)); prev.push((s.opacity[i] * 255.0).round() as u8);
        m += 1;
    }
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    for p in &s.pos { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
    // G4-1: the albedo scale (splat.rs albedo_k) — how bright the capture's light made its white-ish surfaces.
    let ak = crate::splat::albedo_k(s.color.iter().copied().zip(s.opacity.iter().copied()));
    let ps = crate::splatlod::PCA_STATS.each_ref().map(|a| a.swap(0, std::sync::atomic::Ordering::Relaxed));
    let mut meta = serde_json::json!({ "count": n, "shDegree": s.sh_degree, "shDim": dim, "bbox": [lo, hi], "preview": m, "lod": lod, "albedoK": ak, "normals": { "surface": ps[0], "fewNeighbours": ps[1], "notASurface": ps[2] } });
    if let (Some(o), Some(e)) = (meta.as_object_mut(), extra.as_object()) { for (k, v) in e { o.insert(k.clone(), v.clone()); } }
    // Offsets are relative to the body (after the padded JSON), so the JSON's own length does not move them.
    meta["sections"] = serde_json::json!({ "gpu": [0, gpu.len()], "sh": [gpu.len(), sh.len()], "preview": [gpu.len() + sh.len(), prev.len()] });
    let js = serde_json::to_vec(&meta).map_err(|e| e.to_string())?;
    let pad = (16 - (12 + js.len()) % 16) % 16;
    let tmp = out.with_extension("alsplat.part");
    {
        use std::io::Write;
        let mut f = std::io::BufWriter::new(std::fs::File::create(&tmp).map_err(|e| format!("{}: {e}", tmp.display()))?);
        let w = |f: &mut std::io::BufWriter<std::fs::File>, b: &[u8]| f.write_all(b).map_err(|e| e.to_string());
        w(&mut f, CACHE_MAGIC)?; w(&mut f, &((js.len() + pad) as u32).to_le_bytes())?; w(&mut f, &js)?; w(&mut f, &vec![b' '; pad])?;
        w(&mut f, &gpu)?; w(&mut f, &sh)?; w(&mut f, &prev)?;
        f.flush().map_err(|e| e.to_string())?;
    }
    std::fs::rename(&tmp, out).map_err(|e| format!("{}: {e}", out.display()))?;
    Ok(meta)
}

/// A `.alsplat`'s JSON and its body (everything after the JSON).
pub fn read_cache(path: &Path) -> Result<(serde_json::Value, Vec<u8>), String> {
    let b = std::fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    need(&b, 12, "alsplat")?;
    if &b[..8] != CACHE_MAGIC { return Err(format!("{}: not an ArtLux splat cache", path.display())); }
    let jl = u32le(&b, 8) as usize;
    need(&b, 12 + jl, "alsplat json")?;
    let meta: serde_json::Value = serde_json::from_slice(&b[12..12 + jl]).map_err(|e| format!("alsplat json: {e}"))?;
    Ok((meta, b[12 + jl..].to_vec()))
}
/// G3-1: where a cache's FULL-DETAIL splats start (its tree's leaves, in splats) — 0 for a cache without a tree.
pub fn leaf_splat(meta: &serde_json::Value) -> usize { meta["lod"]["leafSplat"].as_u64().unwrap_or(0) as usize }
/// A section of a cache's body.
pub fn section<'a>(meta: &serde_json::Value, body: &'a [u8], name: &str) -> Option<&'a [u8]> {
    let s = meta["sections"][name].as_array()?;
    let (o, l) = (s.first()?.as_u64()? as usize, s.get(1)?.as_u64()? as usize);
    body.get(o..o + l)
}

/// The source's identity for staleness: size and modified time (ms) of the file — or, for a folder format, its index.
pub fn source_stamp(p: &Path) -> serde_json::Value {
    let md = std::fs::metadata(p).ok();
    let ms = md.as_ref().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64);
    serde_json::json!({ "size": md.map_or(0, |m| m.len()), "mtimeMs": ms })
}

/// `--splat-build <in> <out.alsplat>`: read any format, write the cache, print its JSON (one line) on stdout.
pub fn build_cli(args: &[String]) -> std::process::ExitCode {
    use std::process::ExitCode;
    let (Some(inp), Some(out)) = (args.first(), args.get(1)) else { eprintln!("usage: --splat-build <in> <out.alsplat> [--level N|coarse]"); return ExitCode::from(2); };
    // G9-2: a Streamed SOG's level (0 the finest — the default; `coarse` the coarsest).
    if let Some(i) = args.iter().position(|a| a == "--level") {
        let v = args.get(i + 1).map(|s| s.as_str()).unwrap_or("0");
        LODSOG_LEVEL.store(if v == "coarse" { -1 } else { v.parse().unwrap_or(0) }, std::sync::atomic::Ordering::Relaxed);
    }
    let t = std::time::Instant::now();
    let (s, fmt) = match read_any(inp) { Ok(v) => v, Err(e) => { eprintln!("{e}"); return ExitCode::from(1); } };
    let read_ms = t.elapsed().as_millis();
    match write_cache(Path::new(out), &s, serde_json::json!({ "format": fmt, "source": source_stamp(Path::new(inp)), "readMs": read_ms })) {
        Ok(mut m) => { m["ms"] = serde_json::json!(t.elapsed().as_millis() as u64); println!("{m}"); ExitCode::SUCCESS }
        Err(e) => { eprintln!("{e}"); ExitCode::from(1) }
    }
}

/// SPZ's six arrays (position, alpha, colour, scale, rotation, SH) for `s` as stored — `version` < 3 x y z + derived w,
/// 3+ smallest-three. The tests' encoder, and G9-3's (a glTF's SPZ payload, `--splat-write-tiles`): not a quality export.
pub fn spz_arrays(s: &Splats, version: u32) -> Vec<Vec<u8>> {
    let frac = 12;
    let dim = sh_dim(s.sh_degree);
    let mut pos = Vec::new(); let mut alp = Vec::new(); let mut col = Vec::new(); let mut sca = Vec::new(); let mut rot = Vec::new(); let mut sh = Vec::new();
    let u8c = |v: f32| v.round().clamp(0.0, 255.0) as u8;
    for i in 0..s.len() {
        for k in 0..3 { let f = (s.pos[i][k] * (1 << frac) as f32).round() as i32; pos.extend_from_slice(&f.to_le_bytes()[..3]); }
        alp.push(u8c(s.opacity[i] * 255.0));
        for k in 0..3 { let x = (s.color[i][k] - 0.5) / SH_C0; col.push(u8c(x * 0.15 * 255.0 + 127.5)); }
        for k in 0..3 { sca.push(u8c((s.scale[i][k].ln() + 10.0) * 16.0)); }
        let [w, x, y, z] = s.rot[i];
        let xyzw = [x, y, z, w];
        if version < 3 {
            let sg = if w < 0.0 { -1.0 } else { 1.0 };
            for k in 0..3 { rot.push(u8c((xyzw[k] * sg + 1.0) * 127.5)); }
        } else {
            let largest = (0..4).max_by(|&a, &b| xyzw[a].abs().total_cmp(&xyzw[b].abs())).unwrap();
            let sg = if xyzw[largest] < 0.0 { -1.0 } else { 1.0 };
            let mut comp = largest as u32;
            for j in 0..4 { if j != largest {
                let v = xyzw[j] * sg;
                let mag = (511.0 * (v.abs() / std::f32::consts::FRAC_1_SQRT_2) + 0.5) as u32;
                comp = (comp << 10) | ((v < 0.0) as u32) << 9 | mag.min(511);
            } }
            rot.extend_from_slice(&comp.to_le_bytes());
        }
        for j in 0..dim { for c in 0..3 { sh.push(u8c(s.sh[i * dim * 3 + j * 3 + c] * 128.0 + 128.0)); } }
    }
    vec![pos, alp, col, sca, rot, sh]
}

/// A whole `.spz` (v3, one gzip stream) for `s`, raw — what `read_spz_raw` reads back.
pub fn spz_file(s: &Splats) -> Vec<u8> {
    use std::io::Write;
    let mut d = Vec::new();
    for v in [0x5053_474eu32, 3, s.len() as u32] { d.extend_from_slice(&v.to_le_bytes()); }
    d.extend_from_slice(&[s.sh_degree, 12, 0, 0]);
    for a in spz_arrays(s, 3) { d.extend_from_slice(&a); }
    let mut e = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
    e.write_all(&d).unwrap();
    e.finish().unwrap()
}

/// A `.glb` of `s` (glTF axes) as one `KHR_gaussian_splatting` POINTS primitive — float accessors, or with `spz` the
/// whole set as an SPZ payload (`KHR_gaussian_splatting_compression_spz_2`, POSITION's accessor kept for its count and
/// bounds as the draft asks). G9-3's `--splat-write-tiles` and the tests; not a quality export.
pub fn glb_of(s: &Splats, spz: bool) -> Vec<u8> {
    let n = s.len();
    let dim = sh_dim(s.sh_degree).min(15);
    let mut bin: Vec<u8> = Vec::new();
    let mut views: Vec<serde_json::Value> = Vec::new(); let mut accs: Vec<serde_json::Value> = Vec::new();
    let mut add = |vals: Option<Vec<f32>>, ty: &str, minmax: Option<([f32; 3], [f32; 3])>| -> usize {
        let mut a = serde_json::json!({ "componentType": 5126, "count": n, "type": ty });
        if let Some(vals) = vals { let o = bin.len(); for v in &vals { bin.extend_from_slice(&v.to_le_bytes()); } views.push(serde_json::json!({ "buffer": 0, "byteOffset": o, "byteLength": vals.len() * 4 })); a["bufferView"] = serde_json::json!(views.len() - 1); }
        if let Some((lo, hi)) = minmax { a["min"] = serde_json::json!(lo); a["max"] = serde_json::json!(hi); }
        accs.push(a); accs.len() - 1
    };
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    for p in &s.pos { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
    let mut attrs = serde_json::Map::new();
    let mut ext = serde_json::json!({ "kernel": "ellipse", "colorSpace": "srgb_rec709_display" });
    let some = |v: Vec<f32>| if spz { None } else { Some(v) };
    attrs.insert("POSITION".into(), add(some(s.pos.iter().flatten().copied().collect()), "VEC3", Some((lo, hi))).into());
    attrs.insert("KHR_gaussian_splatting:ROTATION".into(), add(some(s.rot.iter().flat_map(|q| [q[1], q[2], q[3], q[0]]).collect()), "VEC4", None).into());
    attrs.insert("KHR_gaussian_splatting:SCALE".into(), add(some(s.scale.iter().flatten().copied().collect()), "VEC3", None).into());
    attrs.insert("KHR_gaussian_splatting:OPACITY".into(), add(some(s.opacity.clone()), "SCALAR", None).into());
    attrs.insert("KHR_gaussian_splatting:SH_DEGREE_0_COEF_0".into(), add(some(s.color.iter().flat_map(|c| c.map(|v| (v - 0.5) / SH_C0)).collect()), "VEC3", None).into());
    let mut j = 0;
    for l in 1..=3u32 { for m in 0..(2 * l + 1) { if j >= dim { break; }
        attrs.insert(format!("KHR_gaussian_splatting:SH_DEGREE_{l}_COEF_{m}"), add(some((0..n).flat_map(|i| [0, 1, 2].map(|c| s.sh[i * dim * 3 + j * 3 + c])).collect()), "VEC3", None).into());
        j += 1;
    } }
    if spz {
        let z = spz_file(s);
        let o = bin.len(); bin.extend_from_slice(&z);
        views.push(serde_json::json!({ "buffer": 0, "byteOffset": o, "byteLength": z.len() }));
        ext["extensions"] = serde_json::json!({ "KHR_gaussian_splatting_compression_spz_2": { "bufferView": views.len() - 1 } });
    }
    let mut used = vec!["KHR_gaussian_splatting"];
    if spz { used.push("KHR_gaussian_splatting_compression_spz_2"); }
    let json = serde_json::json!({ "asset": { "version": "2.0" }, "extensionsUsed": used, "scene": 0, "scenes": [{ "nodes": [0] }], "nodes": [{ "mesh": 0 }],
        "meshes": [{ "primitives": [{ "mode": 0, "attributes": attrs, "extensions": { "KHR_gaussian_splatting": ext } }] }],
        "buffers": [{ "byteLength": bin.len() }], "bufferViews": views, "accessors": accs });
    let mut js = serde_json::to_vec(&json).unwrap(); while js.len() % 4 != 0 { js.push(b' '); }
    while bin.len() % 4 != 0 { bin.push(0); }
    let mut g = b"glTF".to_vec(); g.extend_from_slice(&2u32.to_le_bytes()); g.extend_from_slice(&((12 + 8 + js.len() + 8 + bin.len()) as u32).to_le_bytes());
    g.extend_from_slice(&(js.len() as u32).to_le_bytes()); g.extend_from_slice(b"JSON"); g.extend_from_slice(&js);
    g.extend_from_slice(&(bin.len() as u32).to_le_bytes()); g.extend_from_slice(&[b'B', b'I', b'N', 0]); g.extend_from_slice(&bin);
    g
}

fn webp_lossless(w: u32, h: u32, px: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    image::codecs::webp::WebPEncoder::new_lossless(&mut out).encode(px, w, h, image::ExtendedColorType::Rgba8).unwrap();
    out
}

/// A SOG's files (meta.json + WebP) for `s` — format `version` (2 or 3). A SIMPLE encoder (evenly spaced codebooks, one
/// SH palette entry a splat: at most 65 536 splats a chunk) — the tests' and `--splat-write-lodsog`'s, not a quality
/// export: the readers' round trip is what it is for.
pub fn sog_entries(s: &Splats, version: u32) -> Vec<(&'static str, Vec<u8>)> {
    let n = s.len();
    let w = 32u32; let h = (n as u32).div_ceil(w);
    let log_t = |v: f32| v.signum() * (v.abs() + 1.0).ln();
    let (mut mins, mut maxs) = ([f32::MAX; 3], [f32::MIN; 3]);
    for p in &s.pos { for k in 0..3 { mins[k] = mins[k].min(log_t(p[k])); maxs[k] = maxs[k].max(log_t(p[k])); } }
    // 256-entry codebooks: evenly spaced over the range (the encoder's k-means is not the reader's concern).
    let cb = |lo: f32, hi: f32| (0..256).map(|i| lo + (hi - lo) * i as f32 / 255.0).collect::<Vec<f32>>();
    let nearest = |cb: &[f32], v: f32| (0..256).min_by(|&a, &b| (cb[a] - v).abs().total_cmp(&(cb[b] - v).abs())).unwrap() as u8;
    let scb = cb(-7.0, 0.0); let ccb = cb(-2.0, 2.0); let shcb = cb(-1.0, 1.0);
    let mut ml = vec![0u8; (w * h * 4) as usize]; let mut mu = ml.clone(); let mut sc = ml.clone(); let mut qt = ml.clone(); let mut s0 = ml.clone();
    let mut lab = ml.clone();
    let pw = 64 * 3; let ph = (n as u32).div_ceil(64);
    let mut pal = vec![0u8; (pw * ph * 4) as usize];
    for i in 0..n {
        let o = i * 4;
        for k in 0..3 {
            let q = (((log_t(s.pos[i][k]) - mins[k]) / (maxs[k] - mins[k])) * 65535.0).round() as u32;
            ml[o + k] = (q & 255) as u8; mu[o + k] = (q >> 8) as u8;
            sc[o + k] = nearest(&scb, s.scale[i][k].ln());
            s0[o + k] = nearest(&ccb, (s.color[i][k] - 0.5) / SH_C0);
        }
        ml[o + 3] = 255; mu[o + 3] = 255; sc[o + 3] = 255;
        s0[o + 3] = if version >= 3 { (s.opacity[i].sqrt() * 204.0).round() as u8 } else { (s.opacity[i] * 255.0).round() as u8 };
        let [qw, qx, qy, qz] = s.rot[i];
        if version >= 3 {
            let (qw, qx, qy, qz) = if qw < 0.0 { (-qw, -qx, -qy, -qz) } else { (qw, qx, qy, qz) };
            let sv = (qx * qx + qy * qy + qz * qz).sqrt();
            let k = if sv > 1e-12 { sv.atan2(qw) / sv / std::f32::consts::FRAC_PI_2 } else { 1.0 / std::f32::consts::FRAC_PI_2 };
            for (c, v) in [qx, qy, qz].into_iter().enumerate() { qt[o + c] = (v * k * 127.0 + 128.0).round().clamp(0.0, 255.0) as u8; }
            qt[o + 3] = 255;
        } else {
            let q = [qw, qx, qy, qz];
            let m = (0..4).max_by(|&a, &b| q[a].abs().total_cmp(&q[b].abs())).unwrap();
            let q = if q[m] < 0.0 { q.map(|v| -v) } else { q };
            const QIDX: [usize; 12] = [1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1, 2];
            for c in 0..3 { qt[o + c] = (((q[QIDX[m * 3 + c]] * std::f32::consts::SQRT_2) + 1.0) * 0.5 * 255.0).round() as u8; }
            qt[o + 3] = 252 + m as u8;
        }
        // Each splat its own palette entry (label = i).
        lab[o] = (i & 255) as u8; lab[o + 1] = (i >> 8) as u8; lab[o + 2] = 0; lab[o + 3] = 255;
        // (Band 1 only — a higher degree's first three coefficients; a scan without SH writes no shN.)
        if s.sh_degree >= 1 { let shn = sh_dim(s.sh_degree) * 3; for j in 0..3 { let x = (i % 64) * 3 + j; let y = i / 64; let po = (y * pw as usize + x) * 4;
            for c in 0..3 { pal[po + c] = nearest(&shcb, s.sh[i * shn + j * 3 + c]); } pal[po + 3] = 255; } }
    }
    let fl = |v: &[f32]| v.to_vec();
    let mut meta = serde_json::json!({ "version": version, "count": n,
        "means": { "mins": mins, "maxs": maxs, "files": ["means_l.webp", "means_u.webp"] },
        "scales": { "codebook": fl(&scb), "files": ["scales.webp"] }, "quats": { "files": ["quats.webp"] },
        "sh0": { "codebook": fl(&ccb), "files": ["sh0.webp"] } });
    if s.sh_degree >= 1 { meta["shN"] = serde_json::json!({ "count": n, "bands": 1, "codebook": fl(&shcb), "files": ["shN_centroids.webp", "shN_labels.webp"] }); }
    let mut v = vec![("meta.json", serde_json::to_vec(&meta).unwrap()), ("means_l.webp", webp_lossless(w, h, &ml)), ("means_u.webp", webp_lossless(w, h, &mu)),
        ("scales.webp", webp_lossless(w, h, &sc)), ("quats.webp", webp_lossless(w, h, &qt)), ("sh0.webp", webp_lossless(w, h, &s0))];
    if s.sh_degree >= 1 { v.push(("shN_centroids.webp", webp_lossless(pw, ph, &pal))); v.push(("shN_labels.webp", webp_lossless(w, h, &lab))); }
    v
}

/// G9-2 (dev / tests): `--splat-write-lodsog <in> <outdir>` — any splat file as a two-level PlayCanvas Streamed SOG folder:
/// level 0 (all of it, in two chunks split at the median x) and level 1 (every 8th splat, twice as large), with
/// lod-meta.json. What test:engine-splats serves to prove the coarse-first open; not an export for real use.
pub fn write_lodsog_cli(args: &[String]) -> std::process::ExitCode {
    use std::process::ExitCode;
    let (Some(inp), Some(out)) = (args.first(), args.get(1)) else { eprintln!("usage: --splat-write-lodsog <in> <outdir>"); return ExitCode::from(2); };
    let (mut s, _) = match read_any(inp) { Ok(v) => v, Err(e) => { eprintln!("{e}"); return ExitCode::from(1); } };
    // Back into the PLY frame (a SOG's): read_any turned it into ArtLux axes.
    s.transform(PLY_TO_ARTLUX, 1.0, [0.0; 3]);   // (a half turn about z: its own inverse)
    let n = s.len();
    let mut xs: Vec<f32> = s.pos.iter().map(|p| p[0]).collect(); xs.sort_by(f32::total_cmp);
    let mid = xs[n / 2];
    let pick = |f: &dyn Fn(usize) -> bool, grow: f32| { let mut o = Splats { sh_degree: s.sh_degree, ..Default::default() }; let shn = sh_dim(s.sh_degree) * 3;
        for i in (0..n).filter(|&i| f(i)) { o.pos.push(s.pos[i]); o.rot.push(s.rot[i]); o.scale.push(s.scale[i].map(|v| v * grow)); o.opacity.push(s.opacity[i]); o.color.push(s.color[i]); o.sh.extend_from_slice(&s.sh[i * shn..(i + 1) * shn]); } o };
    let parts = [("0_0", pick(&|i| s.pos[i][0] < mid, 1.0)), ("0_1", pick(&|i| s.pos[i][0] >= mid, 1.0)), ("1_0", pick(&|i| i % 8 == 0, 2.0))];
    let dir = Path::new(out);
    for (name, p) in &parts {
        if p.len() > 65_536 { eprintln!("{name}: {} splats — this writer holds 65 536 a chunk", p.len()); return ExitCode::from(1); }
        let _ = std::fs::create_dir_all(dir.join(name));
        for (f, b) in sog_entries(p, 3) { if let Err(e) = std::fs::write(dir.join(name).join(f), b) { eprintln!("{e}"); return ExitCode::from(1); } }
    }
    let bound = |p: &Splats| { let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]); for q in &p.pos { for k in 0..3 { lo[k] = lo[k].min(q[k]); hi[k] = hi[k].max(q[k]); } } serde_json::json!({ "min": lo, "max": hi }) };
    let (a, b2, c) = (&parts[0].1, &parts[1].1, &parts[2].1);
    let ca = (0..n).filter(|&i| i % 8 == 0 && s.pos[i][0] < mid).count();
    let meta = serde_json::json!({ "version": 1, "count": a.len() + b2.len() + c.len(), "counts": [a.len() + b2.len(), c.len()], "lodLevels": 2,
        "filenames": ["0_0/meta.json", "0_1/meta.json", "1_0/meta.json"],
        "tree": { "bound": bound(&s), "children": [
            { "bound": bound(a), "lods": { "0": { "file": 0, "offset": 0, "count": a.len() }, "1": { "file": 2, "offset": 0, "count": ca } } },
            { "bound": bound(b2), "lods": { "0": { "file": 1, "offset": 0, "count": b2.len() }, "1": { "file": 2, "offset": ca, "count": c.len() - ca } } } ] } });
    match std::fs::write(dir.join("lod-meta.json"), serde_json::to_vec_pretty(&meta).unwrap()) { Ok(()) => ExitCode::SUCCESS, Err(e) => { eprintln!("{e}"); ExitCode::from(1) } }
}

#[cfg(test)]
mod tests {
    //! Conformance: each format ENCODED here from the layout its reference decoder reads (the encoders mirror
    //! splat-transform / spz's own), then decoded by the reader — the result must be the splats that went in, within
    //! the format's quantisation.
    use super::*;

    fn sample(n: usize, deg: u8) -> Splats {
        let mut r = 0x1234_5678_9abc_def0u64;
        let mut rnd = move || { r ^= r << 13; r ^= r >> 7; r ^= r << 17; (r >> 40) as f32 / (1u64 << 24) as f32 };
        let mut s = Splats { sh_degree: deg, ..Default::default() };
        for _ in 0..n {
            s.pos.push([rnd() * 8.0 - 4.0, rnd() * 3.0, rnd() * 6.0 - 3.0]);
            let mut q = norm_q([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
            if q[0] < 0.0 { q = q.map(|v| -v); }
            s.rot.push(q);
            s.scale.push([0.01 + rnd() * 0.2, 0.01 + rnd() * 0.2, 0.002 + rnd() * 0.05]);
            s.opacity.push(0.05 + rnd() * 0.9);
            s.color.push([rnd(), rnd(), rnd()].map(|c| 0.05 + 0.9 * c));
            for _ in 0..sh_dim(deg) * 3 { s.sh.push(rnd() * 1.2 - 0.6); }
        }
        s
    }
    /// Rotations equal up to sign (q and −q are one rotation).
    fn qclose(a: [f32; 4], b: [f32; 4], tol: f32) -> bool { let d: f32 = a.iter().zip(b).map(|(x, y)| x * y).sum(); d.abs() > 1.0 - tol }
    fn close(a: &Splats, b: &Splats, tp: f32, tq: f32, ts: f32, to: f32, tc: f32, tsh: f32) {
        assert_eq!(a.len(), b.len());
        assert_eq!(a.sh_degree, b.sh_degree, "SH degree");
        for i in 0..a.len() {
            for k in 0..3 {
                assert!((a.pos[i][k] - b.pos[i][k]).abs() <= tp, "pos {i}: {:?} vs {:?}", a.pos[i], b.pos[i]);
                assert!((a.scale[i][k] / b.scale[i][k] - 1.0).abs() <= ts, "scale {i}: {:?} vs {:?}", a.scale[i], b.scale[i]);
                assert!((a.color[i][k] - b.color[i][k]).abs() <= tc, "color {i}: {:?} vs {:?}", a.color[i], b.color[i]);
            }
            assert!(qclose(a.rot[i], b.rot[i], tq), "rot {i}: {:?} vs {:?}", a.rot[i], b.rot[i]);
            assert!((a.opacity[i] - b.opacity[i]).abs() <= to, "opacity {i}: {} vs {}", a.opacity[i], b.opacity[i]);
        }
        for (i, (x, y)) in a.sh.iter().zip(&b.sh).enumerate() { assert!((x - y).abs() <= tsh, "sh {i}: {x} vs {y}"); }
    }
    fn logit(p: f32) -> f32 { (p / (1.0 - p)).ln() }

    fn ply_float(s: &Splats) -> Vec<u8> {
        let dim = sh_dim(s.sh_degree);
        let mut props: Vec<String> = ["x", "y", "z", "f_dc_0", "f_dc_1", "f_dc_2"].iter().map(|x| x.to_string()).collect();
        for i in 0..dim * 3 { props.push(format!("f_rest_{i}")); }
        props.extend(["opacity", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"].iter().map(|x| x.to_string()));
        let mut h = format!("ply\nformat binary_little_endian 1.0\nelement vertex {}\n", s.len());
        for p in &props { h += &format!("property float {p}\n"); }
        h += "end_header\n";
        let mut b = h.into_bytes();
        for i in 0..s.len() {
            let mut v: Vec<f32> = s.pos[i].to_vec();
            v.extend(s.color[i].map(|c| (c - 0.5) / SH_C0));
            for c in 0..3 { for j in 0..dim { v.push(s.sh[i * dim * 3 + j * 3 + c]); } }
            v.push(logit(s.opacity[i])); v.extend(s.scale[i].map(f32::ln)); v.extend(s.rot[i]);
            for x in v { b.extend_from_slice(&x.to_le_bytes()); }
        }
        b
    }

    #[test]
    fn float_ply_round_trips_exactly() {
        let s = sample(500, 3);
        let r = read_ply_raw(&ply_float(&s)).unwrap();
        close(&r, &s, 1e-6, 1e-6, 1e-5, 1e-5, 1e-6, 1e-6);
    }

    #[test]
    fn compressed_ply_matches_its_quantisation() {
        // splat-transform's layout: 256-splat chunks, 11-10-11 positions and log-scales over the chunk's bounds.
        let s = sample(700, 0);
        let n = s.len();
        let nc = n.div_ceil(256);
        let mut h = format!("ply\nformat binary_little_endian 1.0\nelement chunk {nc}\n");
        for p in ["min_x", "min_y", "min_z", "max_x", "max_y", "max_z", "min_scale_x", "min_scale_y", "min_scale_z", "max_scale_x", "max_scale_y", "max_scale_z"] { h += &format!("property float {p}\n"); }
        h += &format!("element vertex {n}\n");
        for p in ["packed_position", "packed_rotation", "packed_scale", "packed_color"] { h += &format!("property uint {p}\n"); }
        h += "end_header\n";
        let mut b = h.into_bytes();
        let mut bounds = Vec::new();
        for c in 0..nc {
            let r = c * 256..((c + 1) * 256).min(n);
            let (mut lo, mut hi, mut slo, mut shi) = ([f32::MAX; 3], [f32::MIN; 3], [f32::MAX; 3], [f32::MIN; 3]);
            for i in r { for k in 0..3 { lo[k] = lo[k].min(s.pos[i][k]); hi[k] = hi[k].max(s.pos[i][k]); let l = s.scale[i][k].ln(); slo[k] = slo[k].min(l); shi[k] = shi[k].max(l); } }
            for v in lo.iter().chain(&hi).chain(&slo).chain(&shi) { b.extend_from_slice(&v.to_le_bytes()); }
            bounds.push((lo, hi, slo, shi));
        }
        let q = |v: f32, bits: u32| ((v.clamp(0.0, 1.0) * ((1u32 << bits) - 1) as f32).round()) as u32;
        let t = |v: f32, a: f32, b: f32| if b > a { (v - a) / (b - a) } else { 0.0 };
        for i in 0..n {
            let (lo, hi, slo, shi) = bounds[i / 256];
            let p = s.pos[i];
            let pp = q(t(p[0], lo[0], hi[0]), 11) << 21 | q(t(p[1], lo[1], hi[1]), 10) << 11 | q(t(p[2], lo[2], hi[2]), 11);
            let sc = s.scale[i].map(f32::ln);
            let ps = q(t(sc[0], slo[0], shi[0]), 11) << 21 | q(t(sc[1], slo[1], shi[1]), 10) << 11 | q(t(sc[2], slo[2], shi[2]), 11);
            // rot_0..3 = w x y z; the largest positive, the rest over ±√½.
            let mut r = s.rot[i];
            let which = (0..4).max_by(|&a, &b| r[a].abs().total_cmp(&r[b].abs())).unwrap();
            if r[which] < 0.0 { r = r.map(|v| -v); }
            let mut pr = (which as u32) << 30; let mut sh = 20;
            for j in 0..4 { if j != which { pr |= q(r[j] / std::f32::consts::SQRT_2 + 0.5, 10) << sh; sh -= 10; } }
            let c = s.color[i];
            let pc = q(c[0], 8) << 24 | q(c[1], 8) << 16 | q(c[2], 8) << 8 | q(s.opacity[i], 8);
            for v in [pp, pr, ps, pc] { b.extend_from_slice(&v.to_le_bytes()); }
        }
        let r = read_ply_raw(&b).unwrap();
        // 10 bits over a 3 m span ≈ 3 mm; log-scale steps of ~0.004 (~0.4 %).
        close(&r, &s, 0.006, 2e-5, 0.02, 0.003, 0.003, 0.0);
    }

    // v2 stores x y z in 8 bits and DERIVES w — coarse where w is near 0 (w 0.098 read back as 0: a 0.995 dot); the FORMAT's
    // loss (why SPZ v3 went to smallest-three, 9 bits), held to 1e-2 here; v3 / v4 to 5e-4.
    fn spz_tol(r: &Splats, s: &Splats, version: u32) { close(r, s, 1.0 / 4096.0 + 1e-6, if version < 3 { 1e-2 } else { 5e-4 }, 0.035, 0.003, 0.005, 1.0 / 128.0 + 1e-6); }

    #[test]
    fn spz_gzip_v2_and_v3_round_trip() {
        use std::io::Write;
        let s = sample(400, 1);
        for version in [2u32, 3] {
            let mut d = Vec::new();
            for v in [0x5053_474eu32, version, s.len() as u32] { d.extend_from_slice(&v.to_le_bytes()); }
            d.extend_from_slice(&[s.sh_degree, 12, 0, 0]);
            for a in spz_arrays(&s, version) { d.extend_from_slice(&a); }
            let mut e = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
            e.write_all(&d).unwrap();
            let r = read_spz_raw(&e.finish().unwrap()).unwrap();
            spz_tol(&r, &s, version);
        }
    }

    #[test]
    fn spz_v4_zstd_streams_round_trip() {
        let s = sample(300, 2);
        let streams: Vec<Vec<u8>> = spz_arrays(&s, 4).into_iter().map(|a| ruzstd::encoding::compress_to_vec(&a[..], ruzstd::encoding::CompressionLevel::Fastest)).collect();
        let mut b = Vec::new();
        for v in [0x5053_474eu32, 4, s.len() as u32] { b.extend_from_slice(&v.to_le_bytes()); }
        b.extend_from_slice(&[s.sh_degree, 12, 0, streams.len() as u8]);
        b.extend_from_slice(&32u32.to_le_bytes());
        b.extend_from_slice(&[0u8; 12]);
        for st in &streams { b.extend_from_slice(&(st.len() as u64).to_le_bytes()); b.extend_from_slice(&0u64.to_le_bytes()); }
        for st in &streams { b.extend_from_slice(st); }
        spz_tol(&read_spz_raw(&b).unwrap(), &s, 4);
    }

    #[test]
    fn sog_v2_and_v3_bundles_round_trip() {
        let s = sample(333, 1);
        for version in [2u32, 3] {
            let entries = sog_entries(&s, version);
            let zip = make_zip(&entries);
            let r = read_sog_raw(&SogFiles::Zip(unzip(&zip).unwrap())).unwrap();
            let tq = if version >= 3 { 2e-3 } else { 1e-3 };
            close(&r, &s, 0.003, tq, 0.015, if version >= 3 { 0.01 } else { 0.003 }, 0.01, 0.005);
        }
    }
    #[test]
    fn streamed_sog_reads_one_level_and_its_environment() {
        // G9-2: two leaves; level 0 in two chunks (200 + 150 splats), level 1 (coarse) in one (25 + 25), an environment
        // of 20 — a level is the union of its chunk files, the environment comes with every level.
        let dir = std::env::temp_dir().join(format!("artlux-lodsog-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        for (sub, n) in [("0_0", 200usize), ("0_1", 150), ("1_0", 50), ("env", 20)] {
            std::fs::create_dir_all(dir.join(sub)).unwrap();
            for (name, b) in sog_entries(&sample(n, 1), 3) { std::fs::write(dir.join(sub).join(name), b).unwrap(); }
        }
        let meta = serde_json::json!({ "version": 1, "count": 400, "counts": [350, 50], "lodLevels": 2, "environment": "env/meta.json",
            "filenames": ["0_0/meta.json", "0_1/meta.json", "1_0/meta.json"],
            "tree": { "bound": { "min": [-1, -1, -1], "max": [1, 1, 1] }, "children": [
                { "bound": { "min": [-1, -1, -1], "max": [0, 1, 1] }, "lods": { "0": { "file": 0, "offset": 0, "count": 200 }, "1": { "file": 2, "offset": 0, "count": 25 } } },
                { "bound": { "min": [0, -1, -1], "max": [1, 1, 1] }, "lods": { "0": { "file": 1, "offset": 0, "count": 150 }, "1": { "file": 2, "offset": 25, "count": 25 } } } ] } });
        let lm = dir.join("lod-meta.json");
        std::fs::write(&lm, serde_json::to_vec(&meta).unwrap()).unwrap();
        assert_eq!(format_of(&lm), Some("lodsog"));
        assert_eq!(read_lodsog_raw(&lm, 0).unwrap().len(), 200 + 150 + 20);
        assert_eq!(read_lodsog_raw(&lm, -1).unwrap().len(), 50 + 20);
        let (f, env, lv) = lodsog_files(&meta, -1).unwrap();
        assert_eq!((f, env.as_deref(), lv), (vec!["1_0/meta.json".to_string()], Some("env/meta.json"), 1));
        assert!(lodsog_files(&serde_json::json!({ "version": 2 }), 0).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
    fn make_zip(entries: &[(&str, Vec<u8>)]) -> Vec<u8> {
        use std::io::Write;
        let mut out = Vec::new(); let mut cd = Vec::new();
        for (k, (name, data)) in entries.iter().enumerate() {
            let (method, body) = if k == 0 { let mut e = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::default()); e.write_all(data).unwrap(); (8u16, e.finish().unwrap()) } else { (0u16, data.clone()) };
            let at = out.len() as u32;
            out.extend_from_slice(&0x0403_4b50u32.to_le_bytes()); out.extend_from_slice(&[20, 0, 0, 0]); out.extend_from_slice(&method.to_le_bytes());
            out.extend_from_slice(&[0; 8]); out.extend_from_slice(&(body.len() as u32).to_le_bytes()); out.extend_from_slice(&(data.len() as u32).to_le_bytes());
            out.extend_from_slice(&(name.len() as u16).to_le_bytes()); out.extend_from_slice(&0u16.to_le_bytes()); out.extend_from_slice(name.as_bytes()); out.extend_from_slice(&body);
            cd.extend_from_slice(&0x0201_4b50u32.to_le_bytes()); cd.extend_from_slice(&[20, 0, 20, 0, 0, 0]); cd.extend_from_slice(&method.to_le_bytes());
            cd.extend_from_slice(&[0; 8]); cd.extend_from_slice(&(body.len() as u32).to_le_bytes()); cd.extend_from_slice(&(data.len() as u32).to_le_bytes());
            cd.extend_from_slice(&(name.len() as u16).to_le_bytes()); cd.extend_from_slice(&[0; 12]); cd.extend_from_slice(&at.to_le_bytes()); cd.extend_from_slice(name.as_bytes());
        }
        let cdo = out.len() as u32;
        out.extend_from_slice(&cd);
        out.extend_from_slice(&0x0605_4b50u32.to_le_bytes()); out.extend_from_slice(&[0; 4]);
        out.extend_from_slice(&(entries.len() as u16).to_le_bytes()); out.extend_from_slice(&(entries.len() as u16).to_le_bytes());
        out.extend_from_slice(&(cd.len() as u32).to_le_bytes()); out.extend_from_slice(&cdo.to_le_bytes()); out.extend_from_slice(&[0; 2]);
        out
    }

    #[test]
    fn khr_gaussian_splatting_glb_round_trips_with_its_node_transform() {
        let s = sample(200, 1);
        let n = s.len();
        let mut bin = Vec::new();
        let mut views = Vec::new(); let mut accs = Vec::new();
        let mut add = |vals: Vec<f32>, ty: &str| { let o = bin.len(); for v in &vals { bin.extend_from_slice(&v.to_le_bytes()); } views.push(serde_json::json!({ "buffer": 0, "byteOffset": o, "byteLength": vals.len() * 4 })); accs.push(serde_json::json!({ "bufferView": views.len() - 1, "componentType": 5126, "count": n, "type": ty })); accs.len() - 1 };
        let p = add(s.pos.iter().flatten().copied().collect(), "VEC3");
        let r = add(s.rot.iter().flat_map(|q| [q[1], q[2], q[3], q[0]]).collect(), "VEC4");
        let sc = add(s.scale.iter().flatten().copied().collect(), "VEC3");
        let op = add(s.opacity.clone(), "SCALAR");
        let dc = add(s.color.iter().flat_map(|c| c.map(|v| (v - 0.5) / SH_C0)).collect(), "VEC3");
        let shs: Vec<usize> = (0..3).map(|j| add((0..n).flat_map(|i| [0, 1, 2].map(|c| s.sh[i * 9 + j * 3 + c])).collect(), "VEC3")).collect();
        let mut attrs = serde_json::json!({ "POSITION": p, "KHR_gaussian_splatting:ROTATION": r, "KHR_gaussian_splatting:SCALE": sc, "KHR_gaussian_splatting:OPACITY": op, "KHR_gaussian_splatting:SH_DEGREE_0_COEF_0": dc });
        for (m, a) in shs.iter().enumerate() { attrs[format!("KHR_gaussian_splatting:SH_DEGREE_1_COEF_{m}")] = serde_json::json!(a); }
        // A node turned 90° about Y, scaled 2, moved (0, 1, 0).
        let h = std::f32::consts::FRAC_1_SQRT_2;
        let json = serde_json::json!({ "asset": { "version": "2.0" }, "extensionsUsed": ["KHR_gaussian_splatting"], "scene": 0, "scenes": [{ "nodes": [0] }],
            "nodes": [{ "mesh": 0, "rotation": [0.0, h, 0.0, h], "scale": [2.0, 2.0, 2.0], "translation": [0.0, 1.0, 0.0] }],
            "meshes": [{ "primitives": [{ "mode": 0, "attributes": attrs, "extensions": { "KHR_gaussian_splatting": { "kernel": "ellipse", "colorSpace": "srgb_rec709_display" } } }] }],
            "buffers": [{ "byteLength": bin.len() }], "bufferViews": views, "accessors": accs });
        let mut js = serde_json::to_vec(&json).unwrap(); while js.len() % 4 != 0 { js.push(b' '); }
        while bin.len() % 4 != 0 { bin.push(0); }
        let mut g = b"glTF".to_vec(); g.extend_from_slice(&2u32.to_le_bytes()); g.extend_from_slice(&((12 + 8 + js.len() + 8 + bin.len()) as u32).to_le_bytes());
        g.extend_from_slice(&(js.len() as u32).to_le_bytes()); g.extend_from_slice(b"JSON"); g.extend_from_slice(&js);
        g.extend_from_slice(&(bin.len() as u32).to_le_bytes()); g.extend_from_slice(b"BIN\0"); g.extend_from_slice(&bin);
        let got = read_gltf(Path::new("x.glb"), &g).unwrap();
        let mut want = s.clone();
        want.transform([h, 0.0, h, 0.0], 2.0, [0.0, 1.0, 0.0]);
        close(&got, &want, 1e-5, 1e-5, 1e-5, 1e-6, 1e-6, 1e-4);
    }

    #[test]
    fn lcc_finest_level_and_its_axes() {
        let s = sample(300, 3);
        let dir = std::env::temp_dir().join(format!("artlux-lcc-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (smin, smax) = ([0.0f32; 3], [0.25f32; 3]);
        let (shmin, shmax) = ([-1.0f32; 3], [1.0f32; 3]);
        // Two units, two levels: level 0 (the finest — the most splats) holds everything, level 1 a coarse stand-in.
        let mut data = Vec::new(); let mut shb = Vec::new();
        let rec = |i: usize, data: &mut Vec<u8>, shb: &mut Vec<u8>| {
            for v in s.pos[i] { data.extend_from_slice(&v.to_le_bytes()); }
            data.extend(s.color[i].map(|c| (c * 255.0).round() as u8)); data.push((s.opacity[i] * 255.0).round() as u8);
            for k in 0..3 { data.extend_from_slice(&(((s.scale[i][k] - smin[k]) / (smax[k] - smin[k]) * 65535.0).round() as u16).to_le_bytes()); }
            let [w, x, y, z] = s.rot[i]; let xyzw = [x, y, z, w];
            let l = (0..4).max_by(|&a, &b| xyzw[a].abs().total_cmp(&xyzw[b].abs())).unwrap();
            let sg = if xyzw[l] < 0.0 { -1.0 } else { 1.0 };
            let mut v = (l as u32) << 30; let mut sh = 0;
            for j in 0..4 { if j != l { v |= (((xyzw[j] * sg + std::f32::consts::FRAC_1_SQRT_2) / std::f32::consts::SQRT_2 * 1023.0).round() as u32) << sh; sh += 10; } }
            data.extend_from_slice(&v.to_le_bytes());
            data.extend_from_slice(&[0u8; 6]);
            for j in 0..15 {
                let c = [0, 1, 2].map(|c| ((s.sh[i * 45 + j * 3 + c] - shmin[c]) / (shmax[c] - shmin[c])).clamp(0.0, 1.0));
                let e = (c[0] * 2047.0).round() as u32 | ((c[1] * 1023.0).round() as u32) << 11 | ((c[2] * 2047.0).round() as u32) << 21;
                shb.extend_from_slice(&e.to_le_bytes());
            }
            shb.extend_from_slice(&[0u8; 4]);
        };
        let mut index = Vec::new();
        let halves = [0..150usize, 150..300];
        let mut lod0 = Vec::new();
        for h in &halves { let off = data.len() as u64; for i in h.clone() { rec(i, &mut data, &mut shb); } lod0.push((h.len() as u32, off, (h.len() * 32) as u32)); }
        let coarse_off = data.len() as u64; rec(0, &mut data, &mut shb);
        for (u, l0) in lod0.iter().enumerate() {
            index.extend_from_slice(&(u as i16).to_le_bytes()); index.extend_from_slice(&0i16.to_le_bytes());
            for (p, o, z) in [*l0, if u == 0 { (1, coarse_off, 32) } else { (0, 0, 0) }] { index.extend_from_slice(&p.to_le_bytes()); index.extend_from_slice(&o.to_le_bytes()); index.extend_from_slice(&z.to_le_bytes()); }
        }
        std::fs::write(dir.join("data.bin"), &data).unwrap();
        std::fs::write(dir.join("shcoef.bin"), &shb).unwrap();
        std::fs::write(dir.join("index.bin"), &index).unwrap();
        let meta = serde_json::json!({ "totalLevel": 2, "splats": [300, 1], "fileType": "Quality", "attributes": [
            { "name": "scale", "min": smin, "max": smax }, { "name": "shcoef", "min": shmin, "max": shmax }] });
        std::fs::write(dir.join("meta.lcc"), serde_json::to_vec(&meta).unwrap()).unwrap();
        let raw = read_lcc_raw(&dir.join("meta.lcc")).unwrap();
        close(&raw, &s, 1e-6, 2e-3, 0.03, 0.003, 0.003, 0.002);
        // In ArtLux: (x, y, z) → (−x, z, y) — LCC is Z-up.
        let (got, fmt) = read_any(dir.join("meta.lcc").to_str().unwrap()).unwrap();
        assert_eq!(fmt, "lcc");
        let p = s.pos[7];
        assert!((got.pos[7][0] + p[0]).abs() < 1e-5 && (got.pos[7][1] - p[2]).abs() < 1e-5 && (got.pos[7][2] - p[1]).abs() < 1e-5, "{:?} from {:?}", got.pos[7], p);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn ply_space_turns_180_about_z() {
        let mut s = sample(50, 3);
        let before = s.clone();
        s.transform(PLY_TO_ARTLUX, 1.0, [0.0; 3]);
        for i in 0..s.len() { assert!((s.pos[i][0] + before.pos[i][0]).abs() < 1e-6 && (s.pos[i][1] + before.pos[i][1]).abs() < 1e-6 && (s.pos[i][2] - before.pos[i][2]).abs() < 1e-6); }
        // The SH turns with it: evaluated at the turned direction, the same value.
        let dir = [0.3f64, 0.5, 0.81];
        let rd = [-dir[0], -dir[1], dir[2]];
        let e = |sh: &[f32], d: [f64; 3]| -> f64 { let b = sh_basis(d); (0..15).map(|j| b[j] * sh[j * 3] as f64).sum() };
        assert!((e(&before.sh[..45], dir) - e(&s.sh[..45], rd)).abs() < 1e-4);
        // A general turn too (the LCC one) — the fit is exact for any rotation.
        let mut t = before.clone();
        t.transform(LCC_TO_ARTLUX, 1.0, [0.0; 3]);
        let r = qmat(LCC_TO_ARTLUX);
        let td = [0, 1, 2].map(|i| (0..3).map(|k| r[i][k] as f64 * dir[k]).sum::<f64>());
        assert!((e(&before.sh[..45], dir) - e(&t.sh[..45], td)).abs() < 1e-4);
    }

    #[test]
    fn a_click_finds_the_point_on_a_scan() {
        // G1-3c: a wall of splats at z = −2 (x, y −1…1), the scan placed 0.5 m up; a ray from (0.3, 1.5, 3) straight
        // along −z meets it 5 m out at (0.3, 1.5, −2); cropped to x < 0 (its own coordinates) the ray misses it.
        let mut s = Splats::default();
        let mut x = -1.0f32;
        while x <= 1.0 { let mut y = -1.0f32; while y <= 1.0 { s.pos.push([x, y, -2.0]); s.rot.push([1.0, 0.0, 0.0, 0.0]); s.scale.push([0.03, 0.03, 0.003]); s.opacity.push(0.9); s.color.push([0.5; 3]); y += 0.05; } x += 0.05; }
        let packed = pack(&s);
        let up = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.5, 0.0, 1.0];
        let t = crate::view3d::pick_splat(&packed, &up, None, [0.3, 1.5, 3.0], [0.0, 0.0, -1.0]).expect("a hit");
        assert!((t - 5.0).abs() < 0.01, "{t}");
        assert!(crate::view3d::pick_splat(&packed, &up, Some(([-2.0, -2.0, -3.0], [0.0, 2.0, 0.0])), [0.3, 1.5, 3.0], [0.0, 0.0, -1.0]).is_none(), "cropped away");
        // Above the wall (y 1.5 + 0.5 > 1.5 local top + margin): nothing.
        assert!(crate::view3d::pick_splat(&packed, &up, None, [0.3, 2.2, 3.0], [0.0, 0.0, -1.0]).is_none());
    }

    #[test]
    fn cache_round_trips_the_gpu_form_and_the_preview() {
        let s = sample(1000, 2);
        let p = std::env::temp_dir().join(format!("artlux-cache-{}.alsplat", std::process::id()));
        let m = write_cache(&p, &s, serde_json::json!({ "format": "test" })).unwrap();
        let (meta, body) = read_cache(&p).unwrap();
        assert_eq!(meta["count"], 1000); assert_eq!(meta["shDegree"], 2); assert_eq!(meta["format"], "test"); assert_eq!(m["count"], meta["count"]);
        // (Every byte but each splat's last word — G4-1: its normal, from its neighbours in the cache, its own axis in pack.)
        let strip = |b: &[u8]| -> Vec<u8> { b.chunks_exact(48).flat_map(|c| c[..44].to_vec()).collect() };
        assert_eq!(strip(section(&meta, &body, "gpu").unwrap()), strip(&pack(&s)));
        assert_eq!(section(&meta, &body, "sh").unwrap().len(), 1000 * 8 * 3);
        assert_eq!(section(&meta, &body, "preview").unwrap().len(), 1000 * 16);
        let _ = std::fs::remove_file(&p);
    }
}
