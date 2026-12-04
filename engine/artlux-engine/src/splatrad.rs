//! G9-3 (plans/engine-g-gaussian-splats.md, G9) — SPARK'S `.rad`, READ.
//!
//! Spark 2 (sparkjsdev/spark, MIT) writes its LOD tree as a `.rad`; the layout and every encoding here are its decoder's,
//! `rust/spark-lib/src/rad.rs` (`RadDecoder`, `decode_*`) and `splat_encode.rs` (`decode_quat_oct888`, `decode_scale8`),
//! read 2026-12-04 at 32a5be7:
//!
//! - **File:** u32 'RAD0', u32 JSON length, the JSON (padded to 8). The JSON (`RadMeta`): `version` 1, `type` "gsplat",
//!   `count`, `maxSh`, `lodTree`, `chunkSize` (65 536 as Spark writes), `allChunkBytes`, `chunks` [{`offset`, `bytes`,
//!   `filename`?}] — offsets from the end of the padded JSON; a `filename` means the chunk is its own file (Spark's
//!   `--rad-chunked`: `<name>-<i>.radc` beside the `.rad`), `shCodeCount` when the SH is a palette.
//! - **Chunk:** u32 'RADC', u32 JSON length, the JSON (padded to 8), u64 payload length, then the properties, each padded
//!   to 8. The JSON (`RadChunkMeta`): `base`, `count`, `properties` [{`offset` (from the payload), `bytes`, `property`,
//!   `encoding`, `compression` ("gz" = RAW deflate, not gzip), `min`, `max`}].
//! - **Properties** are PLANAR (every splat's x, then every y …) unless said: `center` (f32 / f16 / their `_lebytes`
//!   forms — byte planes), `alpha` (f32 / f16 / r8 over min..max), `rgb` (f32 / f16 / r8 / r8_delta — a running sum per
//!   channel, wrapping), `scales` (f32 / ln_f16 / ln_0r8: 0 is a zero scale, else exp(min + (v − 1)·(max − min)/254)),
//!   `orientation` (f32 / f16 xyz with w derived, or `oct88r8`: per splat [u, v, r] INTERLEAVED — an octahedral axis and
//!   the angle), `sh1`/`sh2`/`sh3` (9 / 15 / 21 values a splat, [coefficient][rgb]; f32 / f16 / r8 / s8 (v/127·max) /
//!   their deltas), or `sh1_code`… (a palette, in chunk 0 only, `shCodeCount` entries) + `sh_label` (u16 / u32 a splat),
//!   `child_count` (u16) and `child_start` (u32) — the tree.
//! - **Values:** `rgb` is the DISPLAY colour (0.5 + SH_C0 · f_dc, as ArtLux's), `alpha` the opacity, scales linear,
//!   quaternions xyzw — in the frame of the file it was built from (a `.ply`'s: PLY space, turned like the others).
//!
//! **The tree.** Spark stores it ROOT FIRST (`chunk_tree`): splat 0 is the root, a node's children are contiguous
//! (`child_start .. + child_count`), biggest features first — so the first chunk alone is a coarse cut of the whole
//! scene. Its LEAVES are the original splats (`build-lod --unlod` drops the rest). Inner nodes carry an "LOD opacity" in
//! 1..2 that Spark draws INFLATED (splatVertex.glsl, `lodInflate`): d = min(4a − 3, 5), the opacity exp((d² − 1)/e), the
//! scales × its cube root, alpha 1.
//!
//! So `level` 0 (the finest) reads every chunk and keeps the leaves (all of it without a tree); `coarse` (< 0) reads chunk
//! 0 only and keeps its frontier — from the root down, a node is drawn where its children are not all in what was read
//! (inflated), a leaf always — main/splatCache.ts's first look while a hosted `.rad` downloads.
use crate::splat::Splats;
use crate::splatio::{half, inflate_raw, need, norm_q};
use std::path::Path;

const RAD_MAGIC: u32 = 0x3044_4152;   // 'RAD0'
const CHUNK_MAGIC: u32 = 0x4344_4152; // 'RADC'

fn u32at(b: &[u8], o: usize) -> u32 { u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) }
fn up8(n: usize) -> usize { (n + 7) & !7 }

/// The file's JSON and where its chunks start (or `None` when `b` is not a `.rad`).
pub fn head(b: &[u8]) -> Result<(serde_json::Value, usize), String> {
    need(b, 8, "rad")?;
    if u32at(b, 0) != RAD_MAGIC { return Err("not a Spark .rad (no RAD0)".into()); }
    let l = u32at(b, 4) as usize;
    need(b, 8 + l, "rad header")?;
    let meta: serde_json::Value = serde_json::from_slice(&b[8..8 + l]).map_err(|e| format!("rad header: {e}"))?;
    if meta["version"].as_u64() != Some(1) { return Err(format!("a .rad of version {} (this ArtLux reads 1)", meta["version"])); }
    if meta["type"].as_str() != Some("gsplat") { return Err(format!("a .rad of type {} (this ArtLux reads gsplat)", meta["type"])); }
    Ok((meta, 8 + up8(l)))
}

/// One chunk, decoded: its splats' values, planar property arrays turned per splat.
#[derive(Default)]
struct Chunk { base: usize, count: usize, center: Vec<f32>, alpha: Vec<f32>, rgb: Vec<f32>, scales: Vec<f32>, quat: Vec<f32>,
    sh: [Vec<f32>; 3], codes: [Vec<f32>; 3], labels: Vec<u32>, child_count: Vec<u16>, child_start: Vec<u32> }

/// Planar `dims × count` values (`w` bytes each, `get` one) → per splat.
fn planar(d: &[u8], dims: usize, count: usize, w: usize, get: impl Fn(&[u8]) -> f32) -> Result<Vec<f32>, String> {
    need(d, dims * count * w, "rad property")?;
    let mut o = Vec::with_capacity(dims * count);
    for i in 0..count { for k in 0..dims { let at = (k * count + i) * w; o.push(get(&d[at..at + w])); } }
    Ok(o)
}
/// The `_lebytes` forms: byte b of value (splat i, dim k) at `b · count · dims + k · count + i`.
fn lebytes(d: &[u8], dims: usize, count: usize, w: usize, f16: bool) -> Result<Vec<f32>, String> {
    need(d, dims * count * w, "rad property")?;
    let stride = count * dims;
    let mut o = Vec::with_capacity(dims * count);
    for i in 0..count { for k in 0..dims {
        let at = k * count + i;
        let mut by = [0u8; 4];
        for (b, x) in by.iter_mut().enumerate().take(w) { *x = d[at + stride * b]; }
        o.push(if f16 { half(u16::from_le_bytes([by[0], by[1]])) } else { f32::from_le_bytes(by) });
    } }
    Ok(o)
}
fn r8(d: &[u8], dims: usize, count: usize, min: f32, max: f32, delta: bool) -> Result<Vec<f32>, String> {
    need(d, dims * count, "rad property")?;
    let mut o = vec![0.0; dims * count];
    for k in 0..dims { let mut last = 0u8; for i in 0..count {
        let v = if delta { last = last.wrapping_add(d[k * count + i]); last } else { d[k * count + i] };
        o[i * dims + k] = v as f32 / 255.0 * (max - min) + min;
    } }
    Ok(o)
}
fn s8(d: &[u8], dims: usize, count: usize, max: f32, delta: bool) -> Result<Vec<f32>, String> {
    need(d, dims * count, "rad property")?;
    let mut o = vec![0.0; dims * count];
    for k in 0..dims { let mut last = 0u8; for i in 0..count {
        let v = if delta { last = last.wrapping_add(d[k * count + i]); last } else { d[k * count + i] };
        o[i * dims + k] = (v as i8) as f32 / 127.0 * max;
    } }
    Ok(o)
}
/// Spark's `decode_quat_oct888` → xyzw.
fn oct888(u: u8, v: u8, r: u8) -> [f32; 4] {
    let (x, y) = (u as f32 / 255.0 * 2.0 - 1.0, v as f32 / 255.0 * 2.0 - 1.0);
    let z = 1.0 - x.abs() - y.abs();
    let t = (-z).max(0.0);
    let (x, y) = (if x >= 0.0 { x - t } else { x + t }, if y >= 0.0 { y - t } else { y + t });
    let l = (x * x + y * y + z * z).sqrt().max(1e-12);
    let h = r as f32 / 255.0 * 0.5 * std::f32::consts::PI;
    let (s, w) = h.sin_cos();
    [x / l * s, y / l * s, z / l * s, w]
}

fn chunk(b: &[u8], sh_codes: usize) -> Result<Chunk, String> {
    need(b, 8, "rad chunk")?;
    if u32at(b, 0) != CHUNK_MAGIC { return Err("rad: a chunk without RADC".into()); }
    let l = u32at(b, 4) as usize;
    need(b, 8 + up8(l) + 8, "rad chunk header")?;
    let m: serde_json::Value = serde_json::from_slice(&b[8..8 + l]).map_err(|e| format!("rad chunk: {e}"))?;
    if m["version"].as_u64() != Some(1) { return Err(format!("a .rad chunk of version {}", m["version"])); }
    let payload = 8 + up8(l) + 8;
    let count = m["count"].as_u64().unwrap_or(0) as usize;
    let mut c = Chunk { base: m["base"].as_u64().unwrap_or(0) as usize, count, ..Default::default() };
    for p in m["properties"].as_array().into_iter().flatten() {
        let (o, n) = (p["offset"].as_u64().unwrap_or(0) as usize, p["bytes"].as_u64().unwrap_or(0) as usize);
        need(b, payload + o + n, "rad property")?;
        let raw = &b[payload + o..payload + o + n];
        let d = match p["compression"].as_str() { None => raw.to_vec(), Some("gz") => inflate_raw(raw)?, Some(z) => return Err(format!("rad: compression {z}")) };
        let enc = p["encoding"].as_str().unwrap_or("");
        let (min, max) = (p["min"].as_f64().map(|v| v as f32), p["max"].as_f64().map(|v| v as f32));
        let mm = || -> Result<(f32, f32), String> { Ok((min.ok_or("rad: a property without min")?, max.ok_or("rad: a property without max")?)) };
        let name = p["property"].as_str().unwrap_or("");
        // Values a splat (or a palette entry, for the codes — `shCodeCount` of them).
        let floats = |dims: usize, n: usize| -> Result<Vec<f32>, String> { match enc {
            "f32" => planar(&d, dims, n, 4, |x| f32::from_le_bytes([x[0], x[1], x[2], x[3]])),
            "f16" => planar(&d, dims, n, 2, |x| half(u16::from_le_bytes([x[0], x[1]]))),
            "f32_lebytes" => lebytes(&d, dims, n, 4, false),
            "f16_lebytes" => lebytes(&d, dims, n, 2, true),
            "r8" | "r8_delta" => { let (a, z) = mm()?; r8(&d, dims, n, a, z, enc == "r8_delta") }
            "s8" | "s8_delta" => s8(&d, dims, n, max.ok_or("rad: a property without max")?, enc == "s8_delta"),
            e => Err(format!("rad: {name} encoded {e}")),
        } };
        match name {
            "center" => c.center = floats(3, count)?,
            "alpha" => c.alpha = floats(1, count)?,
            "rgb" => c.rgb = floats(3, count)?,
            "scales" => c.scales = match enc {
                "ln_0r8" => { let (a, z) = mm()?; need(&d, 3 * count, "rad scales")?; let mut o = vec![0.0; 3 * count];
                    for k in 0..3 { for i in 0..count { let v = d[k * count + i]; o[i * 3 + k] = if v == 0 { 0.0 } else { (a + (v - 1) as f32 * (z - a) / 254.0).exp() }; } } o }
                "ln_f16" => planar(&d, 3, count, 2, |x| half(u16::from_le_bytes([x[0], x[1]])).exp())?,
                _ => floats(3, count)?,
            },
            "orientation" => c.quat = if enc == "oct88r8" {
                need(&d, 3 * count, "rad orientation")?;
                (0..count).flat_map(|i| oct888(d[i * 3], d[i * 3 + 1], d[i * 3 + 2])).collect()
            } else {
                let xyz = floats(3, count)?;
                xyz.chunks_exact(3).flat_map(|v| [v[0], v[1], v[2], (1.0 - v[0] * v[0] - v[1] * v[1] - v[2] * v[2]).max(0.0).sqrt()]).collect()
            },
            "sh1" => c.sh[0] = floats(9, count)?,
            "sh2" => c.sh[1] = floats(15, count)?,
            "sh3" => c.sh[2] = floats(21, count)?,
            "sh1_code" => c.codes[0] = floats(9, sh_codes)?,
            "sh2_code" => c.codes[1] = floats(15, sh_codes)?,
            "sh3_code" => c.codes[2] = floats(21, sh_codes)?,
            "sh_label" => c.labels = match enc {
                "u16" => { need(&d, 2 * count, "rad sh_label")?; (0..count).map(|i| u16::from_le_bytes([d[2 * i], d[2 * i + 1]]) as u32).collect() }
                "u32" => { need(&d, 4 * count, "rad sh_label")?; (0..count).map(|i| u32at(&d, 4 * i)).collect() }
                e => return Err(format!("rad: sh_label encoded {e}")),
            },
            "child_count" => { if enc != "u16" { return Err(format!("rad: child_count encoded {enc}")); } need(&d, 2 * count, "rad child_count")?; c.child_count = (0..count).map(|i| u16::from_le_bytes([d[2 * i], d[2 * i + 1]])).collect(); }
            "child_start" => { if enc != "u32" { return Err(format!("rad: child_start encoded {enc}")); } need(&d, 4 * count, "rad child_start")?; c.child_start = (0..count).map(|i| u32at(&d, 4 * i)).collect(); }
            _ => {}   // a property a later Spark adds: not needed to draw
        }
    }
    for (what, v, k) in [("center", &c.center, 3), ("alpha", &c.alpha, 1), ("rgb", &c.rgb, 3), ("scales", &c.scales, 3), ("orientation", &c.quat, 4)] {
        if v.len() != k * count { return Err(format!("rad: chunk without its {what}")); }
    }
    Ok(c)
}

/// The `.rad` at `p` — `level` 0 the finest (its tree's leaves; everything without a tree), < 0 chunk 0's coarse cut —
/// in its file's frame (PLY space for a capture from a `.ply`: splatio turns it like the others).
pub fn read_rad_raw(p: &Path, level: i64) -> Result<Splats, String> {
    let b = std::fs::read(p).map_err(|e| format!("{}: {e}", p.display()))?;
    let (meta, at) = head(&b)?;
    let n = meta["count"].as_u64().unwrap_or(0) as usize;
    let deg = meta["maxSh"].as_u64().unwrap_or(0).min(3) as u8;
    let tree = meta["lodTree"].as_bool().unwrap_or(false);
    let codes = meta["shCodeCount"].as_u64().unwrap_or(0) as usize;
    let chunks = meta["chunks"].as_array().cloned().unwrap_or_default();
    if chunks.is_empty() { return Err("rad: no chunks".into()); }
    let want = if level < 0 { 1 } else { chunks.len() };
    let dir = p.parent().unwrap_or(Path::new("."));
    // The chunks read, in order — their splats `0 .. end` (every chunk's base is where the last ended).
    let mut all: Vec<Chunk> = Vec::with_capacity(want);
    let mut end = 0usize;
    for (i, ch) in chunks.iter().take(want).enumerate() {
        let (o, l) = (ch["offset"].as_u64().unwrap_or(0) as usize, ch["bytes"].as_u64().unwrap_or(0) as usize);
        let c = match ch["filename"].as_str() {
            Some(f) => { let q = dir.join(f); chunk(&std::fs::read(&q).map_err(|e| format!("{}: {e}", q.display()))?, codes)? }
            None => { need(&b, at + o + l, &format!("rad chunk {i} (the file is shorter than its header says)"))?; chunk(&b[at + o..at + o + l], codes)? }
        };
        if c.base != end { return Err(format!("rad: chunk {i} starts at splat {}, {end} expected", c.base)); }
        end += c.count;
        all.push(c);
    }
    let shn = [0, 9, 24, 45][deg as usize];
    let palette: Vec<f32> = if codes > 0 && deg > 0 {
        let c0 = &all[0];
        (0..codes).flat_map(|k| (0..deg as usize).flat_map(move |l| { let w = [9, 15, 21][l]; c0.codes[l][k * w..(k + 1) * w].to_vec() })).collect()
    } else { Vec::new() };
    // Splat i's chunk and index in it.
    let at_of = |i: usize| -> (&Chunk, usize) { let mut k = i; for c in &all { if k < c.count { return (c, k); } k -= c.count; } unreachable!() };
    let mut s = Splats { sh_degree: deg, ..Default::default() };
    let mut push = |i: usize, inflate: bool| {
        let (c, j) = at_of(i);
        let mut sc = [c.scales[j * 3], c.scales[j * 3 + 1], c.scales[j * 3 + 2]];
        let mut a = c.alpha[j];
        if inflate && a > 1.0 {
            let d = (a * 4.0 - 3.0).min(5.0);
            let k = ((d * d - 1.0) / std::f32::consts::E).exp().cbrt();
            sc = sc.map(|v| v * k);
            a = 1.0;
        }
        s.pos.push([c.center[j * 3], c.center[j * 3 + 1], c.center[j * 3 + 2]]);
        let q = &c.quat[j * 4..j * 4 + 4];
        s.rot.push(norm_q([q[3], q[0], q[1], q[2]]));
        s.scale.push(sc.map(|v| v.max(1e-7)));
        s.opacity.push(a.clamp(0.0, 1.0));
        s.color.push([0, 1, 2].map(|k| c.rgb[j * 3 + k].clamp(0.0, 1.0)));
        if shn > 0 {
            if !palette.is_empty() && !c.labels.is_empty() {
                let lb = (c.labels[j] as usize).min(codes - 1);
                s.sh.extend_from_slice(&palette[lb * shn..(lb + 1) * shn]);
            } else {
                for l in 0..deg as usize { let w = [9, 15, 21][l]; let v = &c.sh[l]; if v.len() >= (j + 1) * w { s.sh.extend_from_slice(&v[j * w..(j + 1) * w]); } else { s.sh.extend(std::iter::repeat_n(0.0, w)); } }
            }
        }
    };
    let has_tree = tree && all.iter().all(|c| c.child_count.len() == c.count && c.child_start.len() == c.count);
    if !has_tree {
        for i in 0..end { push(i, false); }
    } else {
        // From the root down: a node whose children were all read is replaced by them; else it is drawn (an inner one
        // inflated). Children come after their parent (root first), so each splat is visited once — guarded anyway.
        let mut stack = vec![0usize];
        let mut seen = 0usize;
        while let Some(i) = stack.pop() {
            seen += 1;
            if seen > end { return Err("rad: the tree is not a tree (a node visited twice)".into()); }
            let (c, j) = at_of(i);
            let (cc, cs) = (c.child_count[j] as usize, c.child_start[j] as usize);
            if cc == 0 { push(i, false); }
            else if cs > i && cs + cc <= end { stack.extend((cs..cs + cc).rev()); }
            else { push(i, true); }
        }
    }
    if level >= 0 && n != end { return Err(format!("rad: {end} splats read, its header says {n}")); }
    Ok(s)
}

// ── a writer (dev / tests) ──────────────────────────────────────────────────────────────────────────────────────────

/// How `write_rad` encodes — Spark's own defaults (`f32_lebytes` centres, r8 alpha, r8_delta colour, ln_0r8 scales,
/// oct88r8, s8 SH), or the OTHER forms its decoder reads (`alt`: f16_lebytes, f16, r8, ln_f16, f32 xyz, s8_delta and an
/// SH palette) — so a test meets every decoder path.
pub struct RadOpts { pub chunk: usize, pub tree: bool, pub alt: bool, pub chunked: Option<String> }

fn deflate(b: &[u8]) -> Vec<u8> { use std::io::Write; let mut e = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::fast()); e.write_all(b).unwrap(); e.finish().unwrap() }
fn plane_f32(v: &[f32], dims: usize, n: usize) -> Vec<u8> { let mut o = Vec::new(); for k in 0..dims { for i in 0..n { o.extend_from_slice(&v[i * dims + k].to_le_bytes()); } } o }
fn f16(v: f32) -> u16 {
    let b = v.to_bits(); let s = ((b >> 16) & 0x8000) as u16; let e = ((b >> 23) & 0xff) as i32 - 127 + 15; let m = b & 0x7f_ffff;
    if e <= 0 { if e < -10 { return s; } let m = (m | 0x80_0000) >> (1 - e); return s | ((m + 0x1000) >> 13) as u16; }
    if e >= 31 { return s | 0x7c00; }
    let r = s as u32 | ((e as u32) << 10) | (m >> 13); (r + ((m >> 12) & 1)) as u16
}
fn plane_f16(v: &[f32], dims: usize, n: usize) -> Vec<u8> { let mut o = Vec::new(); for k in 0..dims { for i in 0..n { o.extend_from_slice(&f16(v[i * dims + k]).to_le_bytes()); } } o }
fn lebytes_w(v: &[f32], dims: usize, n: usize, half: bool) -> Vec<u8> {
    let w = if half { 2 } else { 4 };
    let mut o = Vec::new();
    for b in 0..w { for k in 0..dims { for i in 0..n { let x = v[i * dims + k]; o.push(if half { f16(x).to_le_bytes()[b] } else { x.to_le_bytes()[b] }); } } }
    o
}
fn r8_w(v: &[f32], dims: usize, n: usize, min: f32, max: f32, delta: bool) -> Vec<u8> {
    let mut o = Vec::new();
    for k in 0..dims { let mut last = 0u8; for i in 0..n { let q = ((v[i * dims + k] - min) / (max - min) * 255.0).clamp(0.0, 255.0).round() as u8; o.push(if delta { q.wrapping_sub(last) } else { q }); last = q; } }
    o
}
fn s8_w(v: &[f32], dims: usize, n: usize, max: f32, delta: bool) -> Vec<u8> {
    let mut o = Vec::new();
    for k in 0..dims { let mut last = 0u8; for i in 0..n { let q = (v[i * dims + k] / max * 127.0).clamp(-127.0, 127.0).round() as i8 as u8; o.push(if delta { q.wrapping_sub(last) } else { q }); last = q; } }
    o
}
/// Spark's `encode_quat_oct888` (xyzw in).
fn oct888_w(q: [f32; 4]) -> [u8; 3] {
    let q = if q[3] < 0.0 { q.map(|x| -x) } else { q };
    let theta = 2.0 * q[3].clamp(0.0, 1.0).acos();
    let s = (theta * 0.5).sin();
    let axis = if s.abs() < 1e-6 { [1.0, 0.0, 0.0] } else { [q[0] / s, q[1] / s, q[2] / s] };
    let sum = axis[0].abs() + axis[1].abs() + axis[2].abs();
    let mut p = [axis[0] / sum, axis[1] / sum];
    if axis[2] < 0.0 { p = [(1.0 - p[1].abs()) * if p[0] >= 0.0 { 1.0 } else { -1.0 }, (1.0 - p[0].abs()) * if p[1] >= 0.0 { 1.0 } else { -1.0 }]; }
    let u8f = |x: f32, lo: f32, hi: f32| ((x - lo) / (hi - lo) * 255.0).clamp(0.0, 255.0).round() as u8;
    [u8f(p[0], -1.0, 1.0), u8f(p[1], -1.0, 1.0), u8f(theta, 0.0, std::f32::consts::PI)]
}

/// `s` as a `.rad` (file bytes; with `chunked`, the chunks as `(file name, bytes)` beside it). With `tree`, `s` is taken
/// as the LEAVES and a two-level tree is built over them the way Spark lays one out (root, one merged parent a voxel,
/// the leaves grouped under their parents; parents carry an LOD opacity of 1.25 and scales that inflate back to their
/// group's size) — a test of the reader's cut, not of Spark's merge.
pub fn write_rad(leaves: &Splats, o: &RadOpts) -> (Vec<u8>, Vec<(String, Vec<u8>)>) {
    let deg = leaves.sh_degree.min(3);
    let shn = [0usize, 9, 24, 45][deg as usize];
    let lshn = crate::splatio::sh_dim(leaves.sh_degree) * 3;
    // The order written and each node's children.
    let mut s = Splats { sh_degree: deg, ..Default::default() };
    let mut kids: Vec<(u16, u32)> = Vec::new();
    let copy = |s: &mut Splats, i: usize, src: &Splats| { s.pos.push(src.pos[i]); s.rot.push(src.rot[i]); s.scale.push(src.scale[i]); s.opacity.push(src.opacity[i]); s.color.push(src.color[i]); s.sh.extend_from_slice(&src.sh[i * lshn..i * lshn + shn]); };
    if !o.tree {
        for i in 0..leaves.len() { copy(&mut s, i, leaves); }
    } else {
        let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
        for p in &leaves.pos { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
        let ext = (0..3).map(|k| hi[k] - lo[k]).fold(0.0f32, f32::max).max(1e-3);
        let v = ext / ((leaves.len() as f32 / 16.0).cbrt().max(1.0));
        let mut groups: std::collections::BTreeMap<[i32; 3], Vec<usize>> = Default::default();
        for (i, p) in leaves.pos.iter().enumerate() { groups.entry([0, 1, 2].map(|k| ((p[k] - lo[k]) / v).floor() as i32)).or_default().push(i); }
        let groups: Vec<Vec<usize>> = groups.into_values().collect();
        let k_infl = ((4.0f32 - 1.0) / std::f32::consts::E).exp().cbrt();   // a = 1.25 → d = 2
        let parent = |s: &mut Splats, idx: &[usize], size: f32| {
            let w: f32 = idx.iter().map(|&i| leaves.opacity[i]).sum::<f32>().max(1e-6);
            let m = [0, 1, 2].map(|k| idx.iter().map(|&i| leaves.pos[i][k] * leaves.opacity[i]).sum::<f32>() / w);
            s.pos.push(m); s.rot.push([1.0, 0.0, 0.0, 0.0]); s.scale.push([size / k_infl; 3]); s.opacity.push(1.25);
            s.color.push([0, 1, 2].map(|k| idx.iter().map(|&i| leaves.color[i][k] * leaves.opacity[i]).sum::<f32>() / w));
            for j in 0..shn { s.sh.push(idx.iter().map(|&i| leaves.sh[i * lshn + j] * leaves.opacity[i]).sum::<f32>() / w); }
        };
        let all: Vec<usize> = (0..leaves.len()).collect();
        parent(&mut s, &all, ext * 0.5);
        kids.push((groups.len() as u16, 1));
        let mut next = 1 + groups.len() as u32;
        for g in &groups { parent(&mut s, g, v * 0.5); kids.push((g.len() as u16, next)); next += g.len() as u32; }
        for g in &groups { for &i in g { copy(&mut s, i, leaves); kids.push((0, 0)); } }
    }
    let n = s.len();
    let q = |a: &[f32]| { let mut v = a.to_vec(); v.sort_by(f32::total_cmp); v };
    let rgb_all: Vec<f32> = s.color.iter().flatten().copied().collect();
    let srt = q(&rgb_all);
    let (rgb_min, rgb_max) = (srt.first().copied().unwrap_or(0.0).min(0.0), srt.last().copied().unwrap_or(1.0).max(1.0));
    let (ln_min, ln_max) = (-12.0f32, 9.0f32);
    let sh_max = |l: usize| -> f32 { let w = [9, 15, 21][l]; let off = [0, 9, 24][l]; (0..n).flat_map(|i| s.sh[i * shn + off..i * shn + off + w].to_vec()).fold(1.0f32, |m, v| m.max(v.abs())) };
    let sh_cols = |l: usize, idx: &mut dyn Iterator<Item = usize>| -> Vec<f32> { let w = [9, 15, 21][l]; let off = [0, 9, 24][l]; idx.flat_map(|i| s.sh[i * shn + off..i * shn + off + w].to_vec()).collect() };
    let mut out_chunks: Vec<Vec<u8>> = Vec::new();
    let mut base = 0;
    while base < n {
        let cnt = (n - base).min(o.chunk);
        let r = base..base + cnt;
        let mut props: Vec<(serde_json::Value, Vec<u8>)> = Vec::new();
        let mut prop = |name: &str, enc: &str, bytes: Vec<u8>, mm: Option<(f32, f32)>| {
            let mut j = serde_json::json!({ "property": name, "encoding": enc, "compression": "gz" });
            if let Some((a, b)) = mm { j["min"] = serde_json::json!(a); j["max"] = serde_json::json!(b); }
            props.push((j, deflate(&bytes)));
        };
        let pos: Vec<f32> = r.clone().flat_map(|i| s.pos[i]).collect();
        if o.alt { prop("center", "f16_lebytes", lebytes_w(&pos, 3, cnt, true), None); } else { prop("center", "f32_lebytes", lebytes_w(&pos, 3, cnt, false), None); }
        let amax = if o.tree { 2.0 } else { 1.0 };
        let al: Vec<f32> = r.clone().map(|i| s.opacity[i]).collect();
        if o.alt { prop("alpha", "f16", plane_f16(&al, 1, cnt), None); } else { prop("alpha", "r8", r8_w(&al, 1, cnt, 0.0, amax, false), Some((0.0, amax))); }
        let rgb: Vec<f32> = r.clone().flat_map(|i| s.color[i]).collect();
        prop("rgb", if o.alt { "r8" } else { "r8_delta" }, r8_w(&rgb, 3, cnt, rgb_min, rgb_max, !o.alt), Some((rgb_min, rgb_max)));
        let sc: Vec<f32> = r.clone().flat_map(|i| s.scale[i]).collect();
        if o.alt { prop("scales", "ln_f16", plane_f16(&sc.iter().map(|v| v.ln()).collect::<Vec<_>>(), 3, cnt), None); }
        else { prop("scales", "ln_0r8", sc.chunks_exact(3).fold(vec![Vec::new(); 3], |mut acc, v| { for k in 0..3 { acc[k].push(if v[k] <= 0.0 || v[k].ln() <= -30.0 { 0 } else { (((v[k].ln() - ln_min) / (ln_max - ln_min)) * 254.0).clamp(0.0, 254.0).round() as u8 + 1 }); } acc }).concat(), Some((ln_min, ln_max))); }
        if o.alt {
            let xyz: Vec<f32> = r.clone().flat_map(|i| { let [w, x, y, z] = s.rot[i]; let g = if w < 0.0 { -1.0 } else { 1.0 }; [x * g, y * g, z * g] }).collect();
            prop("orientation", "f32", plane_f32(&xyz, 3, cnt), None);
        } else { prop("orientation", "oct88r8", r.clone().flat_map(|i| { let [w, x, y, z] = s.rot[i]; oct888_w([x, y, z, w]) }).collect(), None); }
        for l in 0..deg as usize {
            let w = [9, 15, 21][l]; let mx = sh_max(l);
            if o.alt {
                // A palette: every splat its own entry (labels i), the codes in chunk 0.
                if base == 0 { prop(["sh1_code", "sh2_code", "sh3_code"][l], "s8_delta", s8_w(&sh_cols(l, &mut (0..n)), w, n, mx, true), Some((-mx, mx))); }
            } else { prop(["sh1", "sh2", "sh3"][l], "s8", s8_w(&sh_cols(l, &mut r.clone()), w, cnt, mx, false), Some((-mx, mx))); }
        }
        if o.alt && deg > 0 { prop("sh_label", "u32", r.clone().flat_map(|i| (i as u32).to_le_bytes()).collect(), None); }
        if o.tree {
            prop("child_count", "u16", r.clone().flat_map(|i| kids[i].0.to_le_bytes()).collect(), None);
            prop("child_start", "u32", r.clone().flat_map(|i| kids[i].1.to_le_bytes()).collect(), None);
        }
        let mut off = 0usize;
        for (j, d) in &mut props { j["offset"] = serde_json::json!(off); j["bytes"] = serde_json::json!(d.len()); off += up8(d.len()); }
        let cm = serde_json::json!({ "version": 1, "base": base, "count": cnt, "payloadBytes": off, "maxSh": deg, "lodTree": o.tree, "properties": props.iter().map(|p| p.0.clone()).collect::<Vec<_>>() });
        let js = serde_json::to_vec(&cm).unwrap();
        let mut c = Vec::new();
        c.extend_from_slice(&CHUNK_MAGIC.to_le_bytes()); c.extend_from_slice(&(js.len() as u32).to_le_bytes()); c.extend_from_slice(&js); c.resize(8 + up8(js.len()), 0);
        c.extend_from_slice(&(off as u64).to_le_bytes());
        for (_, d) in &props { c.extend_from_slice(d); c.resize(up8(c.len()), 0); }
        out_chunks.push(c);
        base += cnt;
    }
    let mut ranges = Vec::new(); let mut off = 0usize;
    for (i, c) in out_chunks.iter().enumerate() {
        match &o.chunked { Some(pre) => ranges.push(serde_json::json!({ "offset": 0, "bytes": c.len(), "filename": format!("{pre}{i}.radc") })), None => ranges.push(serde_json::json!({ "offset": off, "bytes": c.len() })) }
        off += c.len();
    }
    let mut meta = serde_json::json!({ "version": 1, "type": "gsplat", "count": n, "maxSh": deg, "chunkSize": o.chunk, "allChunkBytes": off, "chunks": ranges });
    if o.tree { meta["lodTree"] = serde_json::json!(true); }
    if o.alt && deg > 0 { meta["shCodeCount"] = serde_json::json!(n); }
    let js = serde_json::to_vec_pretty(&meta).unwrap();
    let mut f = Vec::new();
    f.extend_from_slice(&RAD_MAGIC.to_le_bytes()); f.extend_from_slice(&(js.len() as u32).to_le_bytes()); f.extend_from_slice(&js); f.resize(8 + up8(js.len()), 0);
    match &o.chunked {
        Some(pre) => (f, out_chunks.into_iter().enumerate().map(|(i, c)| (format!("{pre}{i}.radc"), c)).collect()),
        None => { for c in out_chunks { f.extend_from_slice(&c); } (f, Vec::new()) }
    }
}

/// `--splat-write-rad <in> <out.rad> [--tree] [--chunk N] [--alt] [--chunked]` (dev / tests): any splat file as a Spark
/// `.rad` — what test:engine-splats serves to prove the reader and the coarse-first open.
pub fn write_rad_cli(args: &[String]) -> std::process::ExitCode {
    use std::process::ExitCode;
    let (Some(inp), Some(out)) = (args.first(), args.get(1)) else { eprintln!("usage: --splat-write-rad <in> <out.rad> [--tree] [--chunk N] [--alt] [--chunked]"); return ExitCode::from(2); };
    let (mut s, _) = match crate::splatio::read_any(inp) { Ok(v) => v, Err(e) => { eprintln!("{e}"); return ExitCode::from(1); } };
    s.transform(crate::splatio::PLY_TO_ARTLUX, 1.0, [0.0; 3]);   // back to PLY space (a half turn: its own inverse)
    let has = |f: &str| args.iter().any(|a| a == f);
    let chunk = args.iter().position(|a| a == "--chunk").and_then(|i| args.get(i + 1)).and_then(|v| v.parse().ok()).unwrap_or(65_536usize).max(1);
    let outp = Path::new(out);
    let stem = outp.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let o = RadOpts { chunk, tree: has("--tree"), alt: has("--alt"), chunked: has("--chunked").then(|| format!("{stem}-")) };
    let (f, extra) = write_rad(&s, &o);
    let dir = outp.parent().unwrap_or(Path::new("."));
    for (name, b) in std::iter::once((outp.to_path_buf(), f)).chain(extra.into_iter().map(|(n, b)| (dir.join(n), b))) {
        if let Err(e) = std::fs::write(&name, b) { eprintln!("{}: {e}", name.display()); return ExitCode::from(1); }
    }
    ExitCode::SUCCESS
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(n: usize, deg: u8) -> Splats {
        let mut r = 0x2545_f491_4f6c_dd1du64;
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
            for _ in 0..crate::splatio::sh_dim(deg) * 3 { s.sh.push(rnd() * 1.2 - 0.6); }
        }
        s
    }
    fn tmp(name: &str) -> std::path::PathBuf { let d = std::env::temp_dir().join(format!("artlux-rad-{}-{name}", std::process::id())); let _ = std::fs::remove_dir_all(&d); std::fs::create_dir_all(&d).unwrap(); d }
    /// Same splats in the same order, within a format's steps.
    fn close(a: &Splats, b: &Splats, tp: f32, tq: f32, ts: f32, to: f32, tc: f32, tsh: f32) {
        assert_eq!(a.len(), b.len()); assert_eq!(a.sh_degree, b.sh_degree);
        for i in 0..a.len() {
            for k in 0..3 {
                assert!((a.pos[i][k] - b.pos[i][k]).abs() <= tp, "pos {i}: {:?} vs {:?}", a.pos[i], b.pos[i]);
                assert!((a.scale[i][k] / b.scale[i][k] - 1.0).abs() <= ts, "scale {i}: {:?} vs {:?}", a.scale[i], b.scale[i]);
                assert!((a.color[i][k] - b.color[i][k]).abs() <= tc, "color {i}");
            }
            let d: f32 = a.rot[i].iter().zip(b.rot[i]).map(|(x, y)| x * y).sum();
            assert!(d.abs() > 1.0 - tq, "rot {i}: {:?} vs {:?}", a.rot[i], b.rot[i]);
            assert!((a.opacity[i] - b.opacity[i]).abs() <= to, "opacity {i}");
        }
        for (i, (x, y)) in a.sh.iter().zip(&b.sh).enumerate() { assert!((x - y).abs() <= tsh, "sh {i}: {x} vs {y}"); }
    }

    #[test]
    fn rad_round_trips_in_sparks_default_and_its_other_encodings() {
        // Spark's defaults: f32 centres exact, oct88r8 (8-bit axis + angle: ~1 % in the dot), r8 colour over 0..1,
        // ln_0r8 scales (21 / 254 in ln ≈ 4 %), s8 SH over its max; then the other forms (f16 centres, ln_f16, f32 xyz,
        // s8_delta palette) — and chunks of 300, the last short.
        let s = sample(1000, 3);
        let d = tmp("enc");
        for alt in [false, true] {
            let (f, _) = write_rad(&s, &RadOpts { chunk: 300, tree: false, alt, chunked: None });
            let p = d.join(format!("a{alt}.rad"));
            std::fs::write(&p, f).unwrap();
            let r = read_rad_raw(&p, 0).unwrap();
            let shm = s.sh.iter().fold(1.0f32, |m, v| m.max(v.abs()));
            if alt { close(&r, &s, 4e-3, 1e-5, 3e-3, 1e-3, 1.0 / 255.0 + 1e-6, shm / 127.0 * 0.51 + 1e-6); }
            else { close(&r, &s, 0.0, 0.03, 0.045, 1.0 / 255.0 + 1e-6, 1.0 / 255.0 + 1e-6, shm / 127.0 * 0.51 + 1e-6); }
        }
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn rad_tree_finest_is_the_leaves_and_coarse_is_chunk_zeros_cut() {
        // A tree over 2 000 leaves in chunks of 512: the finest level is exactly the leaves (in their group order); chunk 0
        // holds the root and every parent (so the coarse cut is parents + the leaves that also fit in chunk 0), and every
        // parent drawn is inflated back (alpha 1, scale × exp(3/e)^⅓). Chunked (.radc beside it) reads the same.
        let s = sample(2000, 1);
        let d = tmp("tree");
        for chunked in [false, true] {
            let (f, extra) = write_rad(&s, &RadOpts { chunk: 512, tree: true, alt: false, chunked: chunked.then(|| "t-".to_string()) });
            let p = d.join("t.rad");
            std::fs::write(&p, &f).unwrap();
            for (n, b) in &extra { std::fs::write(d.join(n), b).unwrap(); }
            let fine = read_rad_raw(&p, 0).unwrap();
            assert_eq!(fine.len(), 2000);
            assert!(fine.opacity.iter().all(|&a| a <= 1.0));
            let sum = |x: &Splats| x.pos.iter().fold([0.0f64; 3], |a, p| [a[0] + p[0] as f64, a[1] + p[1] as f64, a[2] + p[2] as f64]);
            let (a, b) = (sum(&fine), sum(&s));
            for k in 0..3 { assert!((a[k] - b[k]).abs() < 1.0, "the leaves are the capture: {a:?} vs {b:?}"); }
            let coarse = read_rad_raw(&p, -1).unwrap();
            let (meta, _) = head(&f).unwrap();
            assert!(meta["lodTree"].as_bool().unwrap());
            assert!(coarse.len() < 512 && coarse.len() > 20, "coarse {}", coarse.len());
            // The parents drawn: alpha 1 (inflated) — the leaves in chunk 0 keep theirs (< 1 in the sample).
            assert!(coarse.opacity.iter().any(|&a| a == 1.0));
        }
        // A truncated file (header + chunk 0, what a URL's first look downloads) reads coarse; the finest refuses.
        let (f, _) = write_rad(&s, &RadOpts { chunk: 512, tree: true, alt: false, chunked: None });
        let (meta, at) = head(&f).unwrap();
        let c0 = meta["chunks"][0]["bytes"].as_u64().unwrap() as usize;
        let p = d.join("cut.rad");
        std::fs::write(&p, &f[..at + c0]).unwrap();
        assert!(read_rad_raw(&p, -1).unwrap().len() > 20);
        assert!(read_rad_raw(&p, 0).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn rad_oct888_matches_sparks_decoder() {
        // Spark's decode_quat_oct888 at its corners: (128, 128, 0) the identity; r = 255 a half turn about +z at (128,128).
        let q = oct888(128, 128, 0); assert!((q[3] - 1.0).abs() < 1e-6);
        let q = oct888(128, 128, 255); assert!(q[2] > 0.999 && q[3].abs() < 1e-6, "{q:?}");
        for q in [[0.3f32, -0.5, 0.2, 0.787], [-0.6, 0.1, -0.7, 0.374]] {
            let l = q.iter().map(|v| v * v).sum::<f32>().sqrt(); let q = q.map(|v| v / l);
            let [u, v, r] = oct888_w(q); let b = oct888(u, v, r);
            let d: f32 = q.iter().zip(b).map(|(x, y)| x * y).sum();
            assert!(d.abs() > 0.99, "{q:?} → {b:?}");
        }
    }
}
