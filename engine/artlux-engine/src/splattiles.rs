//! G9-3 (plans/engine-g-gaussian-splats.md, G9) — A 3D TILES TILESET OF SPLATS, READ.
//!
//! Cesium serves Gaussian splats as 3D Tiles 1.1 whose tiles' content is a glTF with `KHR_gaussian_splatting` (ratified
//! by Khronos), its payload usually SPZ (`KHR_gaussian_splatting_compression_spz_2`, a draft — splatio `read_gltf`). What
//! this reads, and where each rule comes from (read 2026-12-04: CesiumGS/cesium `GaussianSplat3DTileContent.js`,
//! `GaussianSplatPrimitive.js` `transformTile`, `GltfSpzLoader.js`; the 3D Tiles 1.1 core spec):
//!
//! - **The tree** is the core spec's: a tile's `transform` (column-major) composes down the tree; `refine` (REPLACE or
//!   ADD, on the root, inherited when a tile does not say); `content.uri` (1.0's `url` too) or `contents[]`; a content
//!   that is a `.json` is an EXTERNAL tileset whose root hangs there. Cesium's splat path changes none of it: it draws
//!   whatever the ordinary traversal selected, every selected tile's splats merged into one sorted set.
//! - **Placing a tile's splats** (`transformTile`): computedTransform × (Y-up → Z-up) × the glTF's node matrix — then
//!   into an EAST-NORTH-UP frame at the tileset's centre, so the numbers stay metre-scale. We do the same and end in
//!   ArtLux's Y-up: Z-up → Y-up × ENU⁻¹ × tile × Y-up → Z-up × node (an identity tileset leaves the glTF's coordinates as
//!   they are). The ENU frame is taken at the ROOT TRANSFORM's origin when that is on the globe (a site placed by its
//!   transform — the capture's own origin stays ArtLux's origin), else at the root bounding volume's centre when THAT
//!   is (content baked in Earth-centred coordinates), else none (a local tileset). glTF `CESIUM_RTC` adds its centre in
//!   the tile's frame.
//!
//! **Which tiles.** ArtLux does not traverse per view — the cache's own LOD tree does that — it reads one SET:
//! - `level` 0, the FINEST: every content a full-detail view selects — a tile's content counts when the tile has no
//!   children, or when its children ADD to it (REPLACE drops a parent once its children are there);
//! - `coarse` (< 0), the first look while a hosted tileset downloads: down each branch, the FIRST tile with content.
//!
//! Not read (refused with a message): implicit tiling (subtree files), `.b3dm` / `.pnts` / `.i3dm` content.
use crate::splat::Splats;
use crate::splatio::{apply_mat, read_gltf};
use std::path::{Path, PathBuf};

type M = [f64; 16];
const I: M = [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];
/// glTF Y-up → 3D Tiles Z-up (Cesium's Axis.Y_UP_TO_Z_UP): (x, y, z) → (x, −z, y).
const Y2Z: M = [1., 0., 0., 0., 0., 0., 1., 0., 0., -1., 0., 0., 0., 0., 0., 1.];
/// Z-up → ArtLux Y-up: (x, y, z) → (x, z, −y).
const Z2Y: M = [1., 0., 0., 0., 0., 0., -1., 0., 0., 1., 0., 0., 0., 0., 0., 1.];

fn mul(a: &M, b: &M) -> M { let mut r = [0.0; 16]; for c in 0..4 { for rr in 0..4 { r[c * 4 + rr] = (0..4).map(|k| a[k * 4 + rr] * b[c * 4 + k]).sum(); } } r }
fn mat(v: &serde_json::Value) -> M {
    v.as_array().filter(|a| a.len() == 16).map(|a| { let mut m = [0.0; 16]; for (i, x) in a.iter().enumerate() { m[i] = x.as_f64().unwrap_or(0.0); } m }).unwrap_or(I)
}
fn pt(m: &M, p: [f64; 3]) -> [f64; 3] { [0, 1, 2].map(|r| m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) }
fn len3(p: [f64; 3]) -> f64 { (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt() }

/// WGS84.
const A: f64 = 6_378_137.0;
const B: f64 = 6_356_752.314_245_179;
/// Cesium's eastNorthUpToFixedFrame at `o` (Earth-centred): columns east, north, up (the ellipsoid's normal), o.
pub fn enu(o: [f64; 3]) -> M {
    let n = [o[0] / (A * A), o[1] / (A * A), o[2] / (B * B)];
    let l = len3(n).max(1e-30);
    let up = n.map(|v| v / l);
    let e = [-o[1], o[0], 0.0];
    let le = len3(e);
    let east = if le < 1e-9 { [0.0, 1.0, 0.0] } else { e.map(|v| v / le) };
    let north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
    [east[0], east[1], east[2], 0., north[0], north[1], north[2], 0., up[0], up[1], up[2], 0., o[0], o[1], o[2], 1.]
}
/// A rigid frame's inverse.
fn rigid_inv(m: &M) -> M {
    let r = |i: usize, j: usize| m[j * 4 + i];
    let t = [m[12], m[13], m[14]];
    let mut o = I;
    for i in 0..3 { for j in 0..3 { o[j * 4 + i] = r(j, i); } }
    for i in 0..3 { o[12 + i] = -(0..3).map(|k| r(k, i) * t[k]).sum::<f64>(); }
    o
}
/// Geodetic (radians, metres) → Earth-centred.
pub fn geodetic(lon: f64, lat: f64, h: f64) -> [f64; 3] {
    let e2 = 1.0 - (B * B) / (A * A);
    let n = A / (1.0 - e2 * lat.sin() * lat.sin()).sqrt();
    [(n + h) * lat.cos() * lon.cos(), (n + h) * lat.cos() * lon.sin(), (n * (1.0 - e2) + h) * lat.sin()]
}

/// ENU⁻¹ for the tileset rooted at `root` (see the module note), or the identity.
fn site(root: &serde_json::Value) -> M {
    let m0 = mat(&root["transform"]);
    let t = [m0[12], m0[13], m0[14]];
    if len3(t) > 1e5 { return rigid_inv(&enu(t)); }
    let bv = &root["boundingVolume"];
    let num = |v: &serde_json::Value, i: usize| v[i].as_f64().unwrap_or(0.0);
    let c = if let Some(b) = bv.get("box") { Some(pt(&m0, [num(b, 0), num(b, 1), num(b, 2)])) }
        else if let Some(s) = bv.get("sphere") { Some(pt(&m0, [num(s, 0), num(s, 1), num(s, 2)])) }
        else { bv.get("region").map(|r| geodetic((num(r, 0) + num(r, 2)) / 2.0, (num(r, 1) + num(r, 3)) / 2.0, (num(r, 4) + num(r, 5)) / 2.0)) };
    match c { Some(c) if len3(c) > 1e5 => rigid_inv(&enu(c)), _ => I }
}

/// Whether `p` is a 3D Tiles tileset (a `.json` with `asset` + `root` + `geometricError`).
pub fn is_tileset(p: &Path) -> bool {
    if !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("json")) { return false; }
    let Ok(b) = std::fs::read(p) else { return false };
    let h = &b[..b.len().min(1 << 16)];
    let has = |s: &str| h.windows(s.len()).any(|w| w == s.as_bytes());
    has("\"geometricError\"") && has("\"root\"") && has("\"asset\"")
}

/// A content URI as a path under `dir` (query and fragment dropped, %xx decoded).
pub fn uri_path(dir: &Path, uri: &str) -> PathBuf {
    let u = uri.split(['?', '#']).next().unwrap_or("");
    let b = u.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() { if let Ok(v) = u8::from_str_radix(&u[i + 1..i + 3], 16) { out.push(v); i += 3; continue; } }
        out.push(b[i]); i += 1;
    }
    dir.join(String::from_utf8_lossy(&out).as_ref())
}
/// A tile's content URIs.
pub fn tile_uris(t: &serde_json::Value) -> Vec<String> {
    let one = |c: &serde_json::Value| c["uri"].as_str().or_else(|| c["url"].as_str()).map(String::from);
    let mut v: Vec<String> = t.get("content").and_then(one).into_iter().collect();
    for c in t["contents"].as_array().into_iter().flatten() { if let Some(u) = one(c) { v.push(u); } }
    v
}
fn is_json(u: &str) -> bool { u.split(['?', '#']).next().unwrap_or("").to_ascii_lowercase().ends_with(".json") }

/// Every content of the level, with the matrix that places it in ArtLux.
pub fn contents(p: &Path, level: i64) -> Result<Vec<(PathBuf, M)>, String> {
    let load = |p: &Path| -> Result<serde_json::Value, String> { serde_json::from_slice(&std::fs::read(p).map_err(|e| format!("{}: {e}", p.display()))?).map_err(|e| format!("{}: {e}", p.display())) };
    let ts = load(p)?;
    let root = &ts["root"];
    if root.is_null() { return Err(format!("{}: not a 3D Tiles tileset (no root)", p.display())); }
    let pre = mul(&Z2Y, &site(root));
    let mut out = Vec::new();
    let mut budget = 200_000usize;   // tiles visited, at most (a cycle of external tilesets ends here)
    #[allow(clippy::too_many_arguments)]
    fn walk(t: &serde_json::Value, dir: &Path, parent: &M, refine: &str, coarse: bool, out: &mut Vec<(PathBuf, M)>, budget: &mut usize, pre: &M,
            load: &dyn Fn(&Path) -> Result<serde_json::Value, String>) -> Result<(), String> {
        if *budget == 0 { return Err("3D Tiles: more than 200 000 tiles (or external tilesets that include each other)".into()); }
        *budget -= 1;
        if t.get("implicitTiling").is_some() { return Err("3D Tiles implicit tiling (subtree files) is not read yet — export the tileset with explicit tiles".into()); }
        let m = mul(parent, &mat(&t["transform"]));
        let refine = t["refine"].as_str().map(|s| s.to_ascii_uppercase()).unwrap_or_else(|| refine.to_string());
        let uris = tile_uris(t);
        let (ext, draw): (Vec<String>, Vec<String>) = uris.into_iter().partition(|u| is_json(u));
        for u in &draw {
            let low = u.split(['?', '#']).next().unwrap_or("").to_ascii_lowercase();
            if !(low.ends_with(".glb") || low.ends_with(".gltf")) { return Err(format!("3D Tiles content {u}: only glTF splat tiles are read (not .b3dm / .pnts / .i3dm)")); }
        }
        let mut kids: Vec<(serde_json::Value, PathBuf)> = t["children"].as_array().into_iter().flatten().map(|c| (c.clone(), dir.to_path_buf())).collect();
        for u in &ext { let q = uri_path(dir, u); let e = load(&q)?; kids.push((e["root"].clone(), q.parent().unwrap_or(Path::new(".")).to_path_buf())); }
        let place = |u: &String| (uri_path(dir, u), mul(pre, &mul(&m, &Y2Z)));
        if coarse && !draw.is_empty() { out.extend(draw.iter().map(place)); return Ok(()); }
        if !coarse && !draw.is_empty() && (kids.is_empty() || refine == "ADD") { out.extend(draw.iter().map(place)); }
        for (k, d) in &kids { walk(k, d, &m, &refine, coarse, out, budget, pre, load)?; }
        Ok(())
    }
    let dir = p.parent().unwrap_or(Path::new("."));
    walk(root, dir, &I, "REPLACE", level < 0, &mut out, &mut budget, &pre, &load)?;
    if out.is_empty() { return Err(format!("{}: no tile content", p.display())); }
    Ok(out)
}

/// The glTF's JSON (a `.glb`'s chunk, or the `.gltf`).
fn gltf_json(b: &[u8]) -> Option<serde_json::Value> {
    if b.len() >= 20 && &b[..4] == b"glTF" { let l = u32::from_le_bytes([b[12], b[13], b[14], b[15]]) as usize; serde_json::from_slice(b.get(20..20 + l)?).ok() }
    else { serde_json::from_slice(b).ok() }
}

/// The tileset at `p`, one level of it (0 the finest, < 0 the coarse first look), in ArtLux axes.
pub fn read_tiles(p: &Path, level: i64) -> Result<Splats, String> {
    let mut all = Splats::default();
    let mut first_err = None;
    for (f, m) in contents(p, level)? {
        let b = std::fs::read(&f).map_err(|e| format!("{}: {e}", f.display()))?;
        // CESIUM_RTC: its centre, in the tile's (Z-up) frame — between the tile's transform and the axis turn.
        let rtc = gltf_json(&b).and_then(|j| j["extensions"]["CESIUM_RTC"]["center"].as_array().map(|c| [0, 1, 2].map(|i| c.get(i).and_then(|v| v.as_f64()).unwrap_or(0.0))));
        let m = match rtc { Some(c) => { let mut t = I; t[12] = c[0]; t[13] = c[1]; t[14] = c[2]; mul(&mul(&m, &mul(&Z2Y, &t)), &Y2Z) } None => m };
        match read_gltf(&f, &b) {
            Ok(mut s) => { apply_mat(&mut s, &m.map(|v| v as f32)); all.append(s)?; }
            Err(e) => { first_err.get_or_insert(format!("{}: {e}", f.display())); }
        }
    }
    if all.is_empty() { return Err(first_err.unwrap_or_else(|| "3D Tiles: no splats".into())); }
    Ok(all)
}

// ── a writer (dev / tests) ──────────────────────────────────────────────────────────────────────────────────────────

/// `s` (ArtLux axes) as a small splat tileset in `dir`: the root (REPLACE) holds a coarse stand-in (every 8th splat,
/// twice as large), its two children the two halves at the median x — the second through an EXTERNAL tileset
/// (`sub/tileset.json`). `spz` writes the second half SPZ-compressed; `geo` places the site on the globe (the root's
/// transform an ENU frame at Nantes), which reading must undo. `add` makes the root ADD (its stand-in stays).
pub fn write_tiles(s: &Splats, dir: &Path, spz: bool, geo: bool, add: bool) -> Result<(), String> {
    let n = s.len();
    let mut xs: Vec<f32> = s.pos.iter().map(|p| p[0]).collect(); xs.sort_by(f32::total_cmp);
    let mid = xs[n / 2];
    let shn = crate::splatio::sh_dim(s.sh_degree) * 3;
    let pick = |f: &dyn Fn(usize) -> bool, grow: f32| { let mut o = Splats { sh_degree: s.sh_degree, ..Default::default() };
        for i in (0..n).filter(|&i| f(i)) { o.pos.push(s.pos[i]); o.rot.push(s.rot[i]); o.scale.push(s.scale[i].map(|v| v * grow)); o.opacity.push(s.opacity[i]); o.color.push(s.color[i]); o.sh.extend_from_slice(&s.sh[i * shn..(i + 1) * shn]); } o };
    let (root, a, b) = (pick(&|i| i % 8 == 0, 2.0), pick(&|i| s.pos[i][0] < mid, 1.0), pick(&|i| s.pos[i][0] >= mid, 1.0));
    let w = |p: PathBuf, b: Vec<u8>| -> Result<(), String> { if let Some(d) = p.parent() { let _ = std::fs::create_dir_all(d); } std::fs::write(&p, b).map_err(|e| format!("{}: {e}", p.display())) };
    w(dir.join("root.glb"), crate::splatio::glb_of(&root, false))?;
    w(dir.join("a.glb"), crate::splatio::glb_of(&a, false))?;
    w(dir.join("sub").join("b.glb"), crate::splatio::glb_of(&b, spz))?;
    // A box (centre + half axes) in the tile's Z-up frame around `x`.
    let bx = |x: &Splats| { let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]); for p in &x.pos { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
        let c = [0, 1, 2].map(|k| (lo[k] + hi[k]) as f64 / 2.0); let h = [0, 1, 2].map(|k| ((hi[k] - lo[k]) as f64 / 2.0).max(1e-3));
        serde_json::json!({ "box": [c[0], -c[2], c[1], h[0], 0, 0, 0, h[2], 0, 0, 0, h[1]] }) };
    let mut rt = serde_json::json!({ "boundingVolume": bx(s), "geometricError": 2.0, "refine": if add { "ADD" } else { "REPLACE" }, "content": { "uri": "root.glb" },
        "children": [
            { "boundingVolume": bx(&a), "geometricError": 0.0, "content": { "uri": "a.glb" } },
            { "boundingVolume": bx(&b), "geometricError": 0.0, "content": { "uri": "sub/tileset.json" } } ] });
    if geo { rt["transform"] = serde_json::json!(enu(geodetic(-1.5536f64.to_radians(), 47.2184f64.to_radians(), 30.0)).to_vec()); }
    let ts = serde_json::json!({ "asset": { "version": "1.1" }, "geometricError": 8.0, "root": rt });
    let sub = serde_json::json!({ "asset": { "version": "1.1" }, "geometricError": 0.0, "root": { "boundingVolume": bx(&b), "geometricError": 0.0, "refine": "REPLACE", "content": { "uri": "b.glb" } } });
    w(dir.join("tileset.json"), serde_json::to_vec_pretty(&ts).unwrap())?;
    w(dir.join("sub").join("tileset.json"), serde_json::to_vec_pretty(&sub).unwrap())
}

/// `--splat-write-tiles <in> <outdir> [--spz] [--geo] [--add]` (dev / tests).
pub fn write_tiles_cli(args: &[String]) -> std::process::ExitCode {
    use std::process::ExitCode;
    let (Some(inp), Some(out)) = (args.first(), args.get(1)) else { eprintln!("usage: --splat-write-tiles <in> <outdir> [--spz] [--geo] [--add]"); return ExitCode::from(2); };
    let (s, _) = match crate::splatio::read_any(inp) { Ok(v) => v, Err(e) => { eprintln!("{e}"); return ExitCode::from(1); } };
    let has = |f: &str| args.iter().any(|a| a == f);
    match write_tiles(&s, Path::new(out), has("--spz"), has("--geo"), has("--add")) { Ok(()) => ExitCode::SUCCESS, Err(e) => { eprintln!("{e}"); ExitCode::from(1) } }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(n: usize) -> Splats {
        let mut r = 0x9e37_79b9_7f4a_7c15u64;
        let mut rnd = move || { r ^= r << 13; r ^= r >> 7; r ^= r << 17; (r >> 40) as f32 / (1u64 << 24) as f32 };
        let mut s = Splats { sh_degree: 1, ..Default::default() };
        for _ in 0..n {
            s.pos.push([rnd() * 8.0 - 4.0, rnd() * 3.0, rnd() * 6.0 - 3.0]);
            let q = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]; let l = q.iter().map(|v| v * v).sum::<f32>().sqrt();
            s.rot.push(q.map(|v| v / l)); s.scale.push([0.05, 0.03, 0.01]); s.opacity.push(0.8); s.color.push([0.5, 0.4, 0.3]);
            for _ in 0..9 { s.sh.push(rnd() * 0.4 - 0.2); }
        }
        s
    }
    fn sum(x: &Splats) -> [f64; 3] { x.pos.iter().fold([0.0; 3], |a, p| [a[0] + p[0] as f64, a[1] + p[1] as f64, a[2] + p[2] as f64]) }
    fn tmp(name: &str) -> PathBuf { let d = std::env::temp_dir().join(format!("artlux-tiles-{}-{name}", std::process::id())); let _ = std::fs::remove_dir_all(&d); std::fs::create_dir_all(&d).unwrap(); d }

    #[test]
    fn tileset_finest_replaces_coarse_is_the_root_and_the_site_comes_home() {
        // REPLACE: the finest is the two halves (the root's stand-in dropped), through an external tileset and an SPZ
        // tile; the coarse look is the root's stand-in. Placed on the globe (an ENU frame at Nantes, 6 378 km from the
        // centre) it reads back where it was — the frame undone — within SPZ's 1/4096 m steps and f32 at the composition.
        let s = sample(800);
        for (geo, spz) in [(false, false), (true, true)] {
            let d = tmp(&format!("r{geo}{spz}"));
            write_tiles(&s, &d, spz, geo, false).unwrap();
            let p = d.join("tileset.json");
            assert!(is_tileset(&p));
            assert_eq!(crate::splatio::format_of(&p), Some("tiles"));
            let fine = read_tiles(&p, 0).unwrap();
            assert_eq!(fine.len(), 800);
            let (a, b) = (sum(&fine), sum(&s));
            for k in 0..3 { assert!((a[k] - b[k]).abs() / 800.0 < 2e-3, "geo {geo}: mean {:?} vs {:?}", a.map(|v| v / 800.0), b.map(|v| v / 800.0)); }
            assert_eq!(read_tiles(&p, -1).unwrap().len(), 100);
            let _ = std::fs::remove_dir_all(&d);
        }
    }

    #[test]
    fn tileset_add_keeps_the_parent_and_implicit_tiling_is_refused() {
        let s = sample(400);
        let d = tmp("add");
        write_tiles(&s, &d, false, false, true).unwrap();
        let p = d.join("tileset.json");
        assert_eq!(read_tiles(&p, 0).unwrap().len(), 400 + 50);
        assert_eq!(read_tiles(&p, -1).unwrap().len(), 50);
        let ts = serde_json::json!({ "asset": { "version": "1.1" }, "geometricError": 1.0, "root": { "boundingVolume": { "box": [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }, "geometricError": 1.0, "refine": "REPLACE", "implicitTiling": { "subdivisionScheme": "OCTREE" } } });
        std::fs::write(&p, serde_json::to_vec(&ts).unwrap()).unwrap();
        assert!(read_tiles(&p, 0).err().unwrap().contains("implicit"));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn enu_frame_is_cesiums() {
        // At (lon 0, lat 0) on the surface: east = +y, north = +z, up = +x (Cesium's eastNorthUpToFixedFrame).
        let m = enu([A, 0.0, 0.0]);
        let col = |c: usize| [m[c * 4], m[c * 4 + 1], m[c * 4 + 2]];
        assert_eq!(col(0), [0.0, 1.0, 0.0]); assert_eq!(col(1), [0.0, 0.0, 1.0]); assert!((col(2)[0] - 1.0).abs() < 1e-12);
        let p = geodetic(0.3, 0.8, 100.0);
        let back = pt(&rigid_inv(&enu(p)), p);
        assert!(len3(back) < 1e-6);
    }

    #[test]
    fn spz_compressed_gltf_reads_like_the_plain_one() {
        let s = sample(300);
        let plain = read_gltf(Path::new("p.glb"), &crate::splatio::glb_of(&s, false)).unwrap();
        let spz = read_gltf(Path::new("z.glb"), &crate::splatio::glb_of(&s, true)).unwrap();
        assert_eq!(spz.len(), 300);
        for i in 0..300 { for k in 0..3 { assert!((plain.pos[i][k] - spz.pos[i][k]).abs() <= 1.0 / 4096.0 + 1e-6); } }
    }
}
