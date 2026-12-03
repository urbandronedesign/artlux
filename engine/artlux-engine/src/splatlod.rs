//! G3-1 (plans/engine-g-gaussian-splats.md §4.2, "G3 — the steps") — A CAPTURE'S LEVEL-OF-DETAIL TREE.
//!
//! A venue scan is tens of millions of splats, and most of them are, from any one place, far smaller than a pixel: the
//! far wall's 2 million splats cover the screen's few thousand pixels there. G3 draws a CUT through a tree instead — the
//! original splats where they are big on screen, merged ones where they are small — and streams the tree's nodes from
//! disk, so a scan's size is no longer bounded by the GPU (G0: one binding holds ~22M) nor its open time by its file.
//!
//! The tree (built here, once, at `--splat-build`):
//! - **Leaves = the capture's own splats**, untouched, in spatially coherent groups of at most a PAGE (16 384 — the
//!   streaming unit: one node is one page of the GPU pool; G3-2 measured 64k-splat nodes spending most of a budget off
//!   screen: refining a half-seen node brings in all its children). The groups come from median cuts on the longest axis of the
//!   centres' bounds: a node is cut in two, then each half again, three times (8 parts) — a part is cut only while it
//!   holds more than a page, so a leaf holds between half a page and a page.
//! - **Inner nodes = their children merged**: at most a page, and at least 4× fewer than the children hold together (so
//!   every level is worth a step of the cut). A voxel grid over the node, sized (bisected) so that the occupied voxels fit,
//!   and each voxel's splats MOMENT-MATCHED into one Gaussian: weights w = opacity × area (area = √ of the covariance's
//!   second invariant — √(λ₁λ₂) for a flat splat, what it covers seen face on), the mean and covariance of the mixture
//!   (Σ = Σ w (Σᵢ + dᵢdᵢᵀ) / W), colour and SH weighted alike, and the merged OPACITY = Σ αᵢ Aᵢ ⁄ A (≤ 1): what the voxel
//!   covered is what the merged splat covers, so a far wall stays a wall and a sparse spray of floaters stays faint.
//!   The voxel size is the node's ERROR: the cut replaces a node by its children while that size, projected, is bigger
//!   than a pixel or so.
//! - Merging works on the children's MERGED splats (not the originals), so an inner node costs ≤ 8 pages of work, and a
//!   child's working copy lives only until its parent has merged it (the build holds one path of the tree, not all of it).
//!
//! Stored ROOT FIRST (`order`): inner nodes breadth-first, then the leaves depth-first — the first page read is the whole
//! venue, coarse; each level after it refines it; and the leaves stay contiguous (the full-detail scene, G3-1's runtime).
use crate::splat::{covariance, Splats, SPLAT_BYTES};

/// Splats per node at most — the streaming unit (G3-3's pool pages).
pub const PAGE: usize = 16_384;

/// One node as stored: its splats `start .. start + count` (in the cache's gpu / sh sections, in splats), its children
/// (node indices), the bounds of every centre below it, and its voxel size in metres (0 for a leaf: the capture itself).
#[derive(Clone, Debug, PartialEq)]
pub struct Node { pub start: u32, pub count: u32, pub children: Vec<u32>, pub lo: [f32; 3], pub hi: [f32; 3], pub size: f32 }

/// The built tree: nodes root first, every node's splats packed (SPLAT_BYTES each) and its SH (`sh_dim · 3` u8 each,
/// the cache's form), `leaf_node` the first leaf's index and `leaf_splat` its first splat (the leaves are contiguous).
pub struct Lod { pub nodes: Vec<Node>, pub gpu: Vec<u8>, pub sh: Vec<u8>, pub leaf_node: u32, pub leaf_splat: u32 }

/// Splats as the merge works on them: the covariance (not rotation + scale — a merged splat has only that), full-precision
/// colour and SH.
#[derive(Default)]
struct Set { p: Vec<[f32; 3]>, cov: Vec<[f32; 6]>, a: Vec<f32>, c: Vec<[f32; 3]>, sh: Vec<f32>, n: Vec<[f32; 3]> }
impl Set {
    fn len(&self) -> usize { self.p.len() }
    fn of(s: &Splats, idx: &[u32], shn: usize) -> Set {
        let mut o = Set::default();
        for &i in idx {
            let i = i as usize;
            o.p.push(s.pos[i]); o.cov.push(covariance(s.rot[i], s.scale[i])); o.a.push(s.opacity[i]); o.c.push(s.color[i]);
            o.n.push(crate::splat::splat_normal(s.rot[i], s.scale[i]));
            o.sh.extend_from_slice(&s.sh[i * shn..(i + 1) * shn]);
        }
        o
    }
    fn append(&mut self, o: Set) { self.p.extend(o.p); self.cov.extend(o.cov); self.a.extend(o.a); self.c.extend(o.c); self.sh.extend(o.sh); self.n.extend(o.n); }
    /// The GPU form (splat.rs `pack`'s layout and rounding) and the cache's u8 SH.
    fn pack(&self) -> (Vec<u8>, Vec<u8>) {
        let mut g = Vec::with_capacity(self.len() * SPLAT_BYTES as usize);
        for i in 0..self.len() {
            let (p, c) = (self.p[i], self.cov[i]);
            let q = |v: f32| (v * 255.0).round().clamp(0.0, 255.0) as u8;
            let rgba = u32::from_le_bytes([q(self.c[i][0]), q(self.c[i][1]), q(self.c[i][2]), q(self.a[i])]);
            for v in [p[0], p[1], p[2], self.a[i], c[0], c[1], c[2], c[3], c[4], c[5]] { g.extend_from_slice(&v.to_le_bytes()); }
            g.extend_from_slice(&rgba.to_le_bytes());
            // G4-1: the normal (a leaf's shortest axis; a merged splat's covariance's — merge_group).
            g.extend_from_slice(&crate::splat::oct_normal(self.n[i]).to_le_bytes());
        }
        (g, self.sh.iter().map(|&x| (x * 128.0 + 128.0).round().clamp(0.0, 255.0) as u8).collect())
    }
}

/// √ of the second invariant (λ₁λ₂ + λ₁λ₃ + λ₂λ₃, the sum of the 2×2 principal minors): ≈ √(λ₁λ₂), the area a flat
/// splat covers face on (up to π), without an eigen-decomposition.
fn area(c: &[f32; 6]) -> f64 {
    let [xx, xy, xz, yy, yz, zz] = c.map(|v| v as f64);
    (xx * yy - xy * xy + xx * zz - xz * xz + yy * zz - yz * yz).max(0.0).sqrt()
}

fn bounds(p: &[[f32; 3]], idx: impl Iterator<Item = usize>) -> ([f32; 3], [f32; 3]) {
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    for i in idx { for k in 0..3 { lo[k] = lo[k].min(p[i][k]); hi[k] = hi[k].max(p[i][k]); } }
    if lo[0] > hi[0] { ([0.0; 3], [0.0; 3]) } else { (lo, hi) }
}

/// The index groups: a leaf (≤ PAGE) or up to 8 parts.
enum Part { Leaf(Vec<u32>), Inner(Vec<Part>) }

fn halve(pos: &[[f32; 3]], mut p: Vec<u32>) -> [Vec<u32>; 2] {
    let (lo, hi) = bounds(pos, p.iter().map(|&i| i as usize));
    let k = (0..3).max_by(|&a, &b| (hi[a] - lo[a]).total_cmp(&(hi[b] - lo[b]))).unwrap_or(0);
    let mid = p.len() / 2;
    p.select_nth_unstable_by(mid, |&a, &b| pos[a as usize][k].total_cmp(&pos[b as usize][k]));
    let b = p.split_off(mid);
    [p, b]
}

fn split(pos: &[[f32; 3]], idx: Vec<u32>) -> Part {
    if idx.len() <= PAGE { return Part::Leaf(idx); }
    let mut parts = vec![idx];
    for _ in 0..3 { parts = parts.into_iter().flat_map(|p| if p.len() > PAGE { halve(pos, p).into_iter().collect::<Vec<_>>() } else { vec![p] }).collect(); }
    let big = parts.iter().map(Vec::len).sum::<usize>() > 2_000_000;
    let kids: Vec<Part> = if big {
        std::thread::scope(|sc| { let h: Vec<_> = parts.into_iter().map(|p| sc.spawn(move || split(pos, p))).collect(); h.into_iter().map(|h| h.join().unwrap()).collect() })
    } else { parts.into_iter().map(|p| split(pos, p)).collect() };
    Part::Inner(kids)
}

/// Occupied voxels of size `v` over `lo` (keys sorted, unique), with each splat's key.
fn voxel_keys(p: &[[f32; 3]], lo: [f32; 3], v: f32) -> Vec<u64> {
    let m = (1u64 << 21) - 1;
    p.iter().map(|q| {
        let c = |k: usize| (((q[k] - lo[k]) / v).floor().max(0.0) as u64).min(m);
        (c(0) << 42) | (c(1) << 21) | c(2)
    }).collect()
}
fn occupied(p: &[[f32; 3]], lo: [f32; 3], v: f32) -> usize {
    let mut k = voxel_keys(p, lo, v);
    k.sort_unstable();
    k.dedup();
    k.len()
}

/// `s` merged into at most `target` splats: the voxel size (bisected in log space) whose occupied voxels fit, each voxel
/// moment-matched. Returns the merged set and the voxel size.
fn merge(s: &Set, target: usize, shn: usize) -> (Set, f32) {
    let (lo, hi) = bounds(&s.p, 0..s.len());
    let diag = (0..3).map(|k| (hi[k] - lo[k]).powi(2)).sum::<f32>().sqrt().max(1e-6);
    // The smallest size whose voxels fit: v_hi always fits (a handful of voxels), v_lo = diag / 2^20 (the key's range).
    let (mut a, mut b) = ((diag / (1 << 20) as f32).ln(), (diag * 1.001).ln());
    if occupied(&s.p, lo, a.exp()) <= target { b = a; }
    for _ in 0..14 { let m = 0.5 * (a + b); if occupied(&s.p, lo, m.exp()) <= target { b = m; } else { a = m; } }
    let v = b.exp();
    let keys = voxel_keys(&s.p, lo, v);
    let mut ord: Vec<u32> = (0..s.len() as u32).collect();
    ord.sort_unstable_by_key(|&i| keys[i as usize]);
    let mut out = Set::default();
    let mut g = 0;
    while g < ord.len() {
        let mut e = g + 1;
        while e < ord.len() && keys[ord[e] as usize] == keys[ord[g] as usize] { e += 1; }
        merge_group(s, &ord[g..e], shn, &mut out);
        g = e;
    }
    (out, v)
}

/// One voxel's splats as one Gaussian (the module's doc: weights, mixture moments, coverage-kept opacity).
fn merge_group(s: &Set, idx: &[u32], shn: usize, out: &mut Set) {
    if idx.len() == 1 {
        let i = idx[0] as usize;
        out.p.push(s.p[i]); out.cov.push(s.cov[i]); out.a.push(s.a[i]); out.c.push(s.c[i]); out.sh.extend_from_slice(&s.sh[i * shn..(i + 1) * shn]);
        out.n.push(s.n[i]);
        return;
    }
    let ar: Vec<f64> = idx.iter().map(|&i| area(&s.cov[i as usize])).collect();
    let mut w: Vec<f64> = idx.iter().zip(&ar).map(|(&i, &a)| s.a[i as usize] as f64 * a).collect();
    let mut tw: f64 = w.iter().sum();
    if !(tw > 1e-30) { w.iter_mut().for_each(|x| *x = 1.0); tw = w.len() as f64; }
    let mut mu = [0f64; 3];
    for (j, &i) in idx.iter().enumerate() { for k in 0..3 { mu[k] += w[j] * s.p[i as usize][k] as f64; } }
    mu = mu.map(|v| v / tw);
    let mut cv = [0f64; 6];
    let (mut col, mut sh) = ([0f64; 3], vec![0f64; shn]);
    for (j, &i) in idx.iter().enumerate() {
        let i = i as usize;
        let d = [0, 1, 2].map(|k| s.p[i][k] as f64 - mu[k]);
        let c = s.cov[i].map(|v| v as f64);
        let dd = [d[0] * d[0], d[0] * d[1], d[0] * d[2], d[1] * d[1], d[1] * d[2], d[2] * d[2]];
        for k in 0..6 { cv[k] += w[j] * (c[k] + dd[k]); }
        for k in 0..3 { col[k] += w[j] * s.c[i][k] as f64; }
        for k in 0..shn { sh[k] += w[j] * s.sh[i * shn + k] as f64; }
    }
    let cov = cv.map(|v| (v / tw) as f32);
    let am = area(&cov);
    let cover: f64 = idx.iter().zip(&ar).map(|(&i, &a)| s.a[i as usize] as f64 * a).sum();
    let alpha = if am > 1e-30 { (cover / am).min(1.0) } else { idx.iter().map(|&i| s.a[i as usize] as f64).fold(0.0, f64::max) };
    out.p.push(mu.map(|v| v as f32)); out.cov.push(cov); out.a.push(alpha as f32);
    // The members' normals averaged (each turned to agree with the first; a normal's sign is free) — they carry the
    // neighbourhood's surface (pca_normals); a merged blob's own smallest axis would not.
    let n0 = s.n[idx[0] as usize];
    let mut nn = [0f64; 3];
    for (j, &i) in idx.iter().enumerate() { let v = s.n[i as usize]; let sg = if v[0] * n0[0] + v[1] * n0[1] + v[2] * n0[2] < 0.0 { -1.0 } else { 1.0 }; for k in 0..3 { nn[k] += w[j] * sg * v[k] as f64; } }
    let l = (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]).sqrt();
    out.n.push(if l > 1e-12 { nn.map(|v| (v / l) as f32) } else { crate::splat::cov_normal(&cov) });
    out.c.push(col.map(|v| (v / tw) as f32)); out.sh.extend(sh.iter().map(|v| (v / tw) as f32));
}

/// G4-1: SURFACE NORMALS from the neighbourhood. A trained capture's splats are often round blobs or needles, whose
/// "shortest axis" is arbitrary (seen on the owner's truck: most of the ground faced the camera). Each splat's normal is
/// the smallest principal axis of its neighbours' centres (within 4 of its own largest σ, the leaf's median, on a hash
/// grid; up to 64, opacity-weighted) when they lie roughly on a surface (smallest variance < ½ the middle one); else its
/// own shortest axis is kept. Within the leaf only (a leaf is a spatially coherent group: its border splats see fewer).
/// (Counts, for the build's report: splats given their neighbourhood's normal, too few neighbours, not a surface.)
pub static PCA_STATS: [std::sync::atomic::AtomicU64; 3] = [std::sync::atomic::AtomicU64::new(0), std::sync::atomic::AtomicU64::new(0), std::sync::atomic::AtomicU64::new(0)];
fn pca_normals(set: &mut Set) {
    let n = set.len();
    if n < 8 { return; }
    let bump = |k: usize| PCA_STATS[k].fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let mut rs: Vec<f32> = set.cov.iter().map(|c| 4.0 * c[0].max(c[3]).max(c[5]).sqrt()).collect();
    let mid = rs.len() / 2;
    let h = (*rs.select_nth_unstable_by(mid, |a, b| a.total_cmp(b)).1).max(1e-5);
    let key = |p: &[f32; 3]| -> (i32, i32, i32) { ((p[0] / h).floor() as i32, (p[1] / h).floor() as i32, (p[2] / h).floor() as i32) };
    let mut grid: std::collections::HashMap<(i32, i32, i32), Vec<u32>> = std::collections::HashMap::with_capacity(n);
    for (i, p) in set.p.iter().enumerate() { grid.entry(key(p)).or_default().push(i as u32); }
    let h2 = h * h;
    for i in 0..n {
        let p = set.p[i];
        let (cx, cy, cz) = key(&p);
        let (mut w, mut m, mut c) = (0f64, [0f64; 3], [0f64; 6]);
        let mut k = 0;
        'cells: for dx in -1..=1 { for dy in -1..=1 { for dz in -1..=1 {
            let Some(v) = grid.get(&(cx + dx, cy + dy, cz + dz)) else { continue };
            for &j in v {
                let q = set.p[j as usize];
                let d2 = (q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2) + (q[2] - p[2]).powi(2);
                if d2 > h2 { continue; }
                let a = set.a[j as usize].max(0.05) as f64;
                let q = q.map(|x| x as f64);
                w += a;
                for t in 0..3 { m[t] += a * q[t]; }
                let o = [q[0] * q[0], q[0] * q[1], q[0] * q[2], q[1] * q[1], q[1] * q[2], q[2] * q[2]];
                for t in 0..6 { c[t] += a * o[t]; }
                k += 1;
                if k >= 64 { break 'cells; }
            }
        } } }
        if k < 6 { bump(1); continue; }
        let mu = m.map(|x| x / w);
        let cov = [c[0] / w - mu[0] * mu[0], c[1] / w - mu[0] * mu[1], c[2] / w - mu[0] * mu[2], c[3] / w - mu[1] * mu[1], c[4] / w - mu[1] * mu[2], c[5] / w - mu[2] * mu[2]].map(|x| x as f32);
        let (nrm, l) = crate::splat::cov_eigen(&cov);
        // The NEIGHBOURHOOD decides wherever it looks like a surface (smallest variance under half the middle one): a
        // trained splat is often a thin disc facing the cameras that shot it, not lying on the surface — its own flatness
        // says nothing about the surface's way (measured on the owner's truck: 82 % of splats flatter than their
        // neighbourhood, and the scan's normals faced the camera).
        if l[0] < 0.5 * l[1] { set.n[i] = nrm; bump(0); } else { bump(2); }
    }
}

/// A built node before ordering: its packed splats, bounds, error, children.
struct Built { gpu: Vec<u8>, sh: Vec<u8>, lo: [f32; 3], hi: [f32; 3], size: f32, kids: Vec<Built> }

fn build_part(s: &Splats, part: Part, shn: usize) -> (Built, Set) {
    match part {
        Part::Leaf(idx) => {
            let mut set = Set::of(s, &idx, shn);
            pca_normals(&mut set);
            let (lo, hi) = bounds(&set.p, 0..set.len());
            let (gpu, sh) = set.pack();
            (Built { gpu, sh, lo, hi, size: 0.0, kids: Vec::new() }, set)
        }
        Part::Inner(parts) => {
            let n: usize = parts.iter().map(count_of).sum();
            let res: Vec<(Built, Set)> = if n > 2_000_000 {
                std::thread::scope(|sc| { let h: Vec<_> = parts.into_iter().map(|p| sc.spawn(move || build_part(s, p, shn))).collect(); h.into_iter().map(|h| h.join().unwrap()).collect() })
            } else { parts.into_iter().map(|p| build_part(s, p, shn)).collect() };
            let mut all = Set::default();
            let mut kids = Vec::with_capacity(res.len());
            let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
            for (b, set) in res { for k in 0..3 { lo[k] = lo[k].min(b.lo[k]); hi[k] = hi[k].max(b.hi[k]); } kids.push(b); all.append(set); }
            let target = PAGE.min(all.len().div_ceil(4)).max(1);
            let (set, size) = merge(&all, target, shn);
            let (gpu, sh) = set.pack();
            (Built { gpu, sh, lo, hi, size, kids }, set)
        }
    }
}
fn count_of(p: &Part) -> usize { match p { Part::Leaf(v) => v.len(), Part::Inner(k) => k.iter().map(count_of).sum() } }

/// The tree of `s` (any size; an empty capture gives one empty leaf).
pub fn build(s: &Splats) -> Lod {
    let shn = crate::splatio::sh_dim(s.sh_degree) * 3;
    let part = split(&s.pos, (0..s.len() as u32).collect());
    let (root, _) = build_part(s, part, shn);
    order(root, shn)
}

/// Root first: inner nodes breadth-first, then the leaves depth-first (spatially coherent, contiguous).
fn order(root: Built, shn: usize) -> Lod {
    // Number the nodes: inner ones in BFS order, leaves after them in DFS order.
    let mut inner: Vec<&Built> = Vec::new();
    let mut leaves: Vec<&Built> = Vec::new();
    {
        let mut q = std::collections::VecDeque::from([&root]);
        while let Some(b) = q.pop_front() { if b.kids.is_empty() { continue; } inner.push(b); q.extend(b.kids.iter()); }
        fn dfs<'a>(b: &'a Built, out: &mut Vec<&'a Built>) { if b.kids.is_empty() { out.push(b); } else { for k in &b.kids { dfs(k, out); } } }
        dfs(&root, &mut leaves);
    }
    let all: Vec<&Built> = inner.iter().chain(leaves.iter()).copied().collect();
    let id = |b: &Built| all.iter().position(|x| std::ptr::eq(*x, b)).unwrap() as u32;
    let (mut gpu, mut sh, mut nodes) = (Vec::new(), Vec::new(), Vec::with_capacity(all.len()));
    for b in &all {
        let start = (gpu.len() / SPLAT_BYTES as usize) as u32;
        gpu.extend_from_slice(&b.gpu);
        sh.extend_from_slice(&b.sh);
        nodes.push(Node { start, count: (b.gpu.len() / SPLAT_BYTES as usize) as u32, children: b.kids.iter().map(id).collect(), lo: b.lo, hi: b.hi, size: b.size });
    }
    let _ = shn;
    let leaf_node = inner.len() as u32;
    let leaf_splat = nodes[leaf_node as usize].start;
    Lod { nodes, gpu, sh, leaf_node, leaf_splat }
}

/// The tree's JSON (the cache's `lod`): `page`, `leafNode`, `leafSplat`, `total` splats, and per node
/// `[start, count, size, lo.x, lo.y, lo.z, hi.x, hi.y, hi.z, [children]]`.
pub fn to_json(l: &Lod) -> serde_json::Value {
    let nodes: Vec<serde_json::Value> = l.nodes.iter().map(|n| serde_json::json!([n.start, n.count, n.size, n.lo[0], n.lo[1], n.lo[2], n.hi[0], n.hi[1], n.hi[2], n.children])).collect();
    serde_json::json!({ "page": PAGE, "leafNode": l.leaf_node, "leafSplat": l.leaf_splat, "total": l.gpu.len() / SPLAT_BYTES as usize, "nodes": nodes })
}
/// The nodes back from a cache's `lod` JSON (None for a cache without a tree: one flat level).
pub fn nodes_of(lod: &serde_json::Value) -> Option<Vec<Node>> {
    lod["nodes"].as_array()?.iter().map(|n| {
        let f = |k: usize| n[k].as_f64().map(|v| v as f32);
        Some(Node { start: n[0].as_u64()? as u32, count: n[1].as_u64()? as u32, size: f(2)?, lo: [f(3)?, f(4)?, f(5)?], hi: [f(6)?, f(7)?, f(8)?],
            children: n[9].as_array()?.iter().map(|c| c.as_u64().map(|v| v as u32)).collect::<Option<Vec<u32>>>()? })
    }).collect()
}

/// G3-1: the cut at tree DEPTH `k` (the root is 0): the nodes at that depth, and the leaves shallower than it — every part
/// of the capture once, at that level's detail (`k` past the deepest leaf = the leaves: the capture itself). For looking
/// at a level (`--splat-bench <cache> --level k`) and as G3-2's fixed-depth cut.
pub fn level(nodes: &[Node], k: usize) -> Vec<u32> {
    let mut out = Vec::new();
    let mut st = vec![(0u32, 0usize)];
    while let Some((i, d)) = st.pop() {
        let n = &nodes[i as usize];
        if d == k || n.children.is_empty() { out.push(i); } else { st.extend(n.children.iter().rev().map(|&c| (c, d + 1))); }
    }
    out
}

// ── the cut (G3-2) ──────────────────────────────────────────────────────────────────────────────────────────────────

/// What a cut is made for: one camera (column-major view and projection, depth 0–1, as the splats are projected), the
/// model's matrix, its crop (its own coordinates), the target in pixels.
pub struct CutView<'a> { pub view: &'a [f32; 16], pub proj: &'a [f32; 16], pub model: &'a [f32; 16], pub crop: Option<([f32; 3], [f32; 3])>, pub w: u32, pub h: u32, pub eye: [f32; 3] }

fn mul4(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] { let mut r = [0.0; 16]; for c in 0..4 { for rr in 0..4 { r[c * 4 + rr] = (0..4).map(|k| a[k * 4 + rr] * b[c * 4 + k]).sum(); } } r }

/// How big node `n`'s voxel looks, in pixels — 0 for a leaf (nothing finer to show), for a node wholly off screen or
/// wholly outside the crop (refining what is not seen spends the budget for nothing; the parent stays, so turning
/// toward it shows the coarse level for one frame, then the cut refines it). `eye` = the camera in the model's own
/// coordinates (splat.rs model_eye); `k` = metres per model unit; `mvp` = proj · view · model.
fn error_px(n: &Node, v: &CutView, mvp: &[f32; 16], k: f32) -> f32 {
    if n.children.is_empty() || n.size <= 0.0 { return 0.0; }
    if let Some((lo, hi)) = v.crop { if (0..3).any(|a| n.hi[a] < lo[a] || n.lo[a] > hi[a]) { return 0.0; } }
    // Off screen: all eight corners beyond one clip plane (x, y within ±w; in front of the near plane; before the far).
    let mut out = [true; 6];
    for c in 0..8 {
        let p = [if c & 1 == 0 { n.lo[0] } else { n.hi[0] }, if c & 2 == 0 { n.lo[1] } else { n.hi[1] }, if c & 4 == 0 { n.lo[2] } else { n.hi[2] }];
        let cl = [0, 1, 2, 3].map(|r| mvp[r] * p[0] + mvp[4 + r] * p[1] + mvp[8 + r] * p[2] + mvp[12 + r]);
        let t = [cl[0] < -cl[3], cl[0] > cl[3], cl[1] < -cl[3], cl[1] > cl[3], cl[2] < 0.0, cl[2] > cl[3]];
        for i in 0..6 { out[i] &= t[i]; }
    }
    if out.iter().any(|&o| o) { return 0.0; }
    let focal = v.proj[0] * v.w as f32 * 0.5;
    let size = n.size * k;
    // Orthographic (the four views' flat panes): a metre is the same pixels at every depth.
    if v.proj[11] == 0.0 { return size * focal; }
    // Perspective: at the box's nearest point to the eye (inside it: as near as can be).
    let q = [0, 1, 2].map(|a| v.eye[a].clamp(n.lo[a], n.hi[a]));
    let d = (0..3).map(|a| (q[a] - v.eye[a]).powi(2)).sum::<f32>().sqrt() * k;
    size * focal / d.max(0.05)
}

/// G3-2: THE CUT — the nodes to draw for one camera. From the root, the node whose voxel looks biggest on screen is
/// replaced by its children, again and again, until every node left looks smaller than `tau` pixels or the next
/// refinement would pass `budget` splats. So the detail goes where it shows (near, on screen) and the far wall is
/// drawn from merged splats a few to a pixel; a small scan near the camera is simply its leaves. Every part of the
/// capture is covered exactly once (each node replaced by ALL its children). Node indices, unsorted.
pub fn cut(nodes: &[Node], v: &CutView, budget: usize, tau: f32) -> Vec<u32> { cut_resident(nodes, v, budget, tau, |_| true, &mut Vec::new(), &mut Vec::new()) }

/// G3-3: the cut over what is RESIDENT (streamed): a node is replaced only when all its children are loaded — else it
/// stays drawn and its missing children go into `wants` (with the node's error: the biggest-looking first). `touched`
/// gets every node the cut refined (the drawn nodes' ancestors) — with the drawn ones, what the pool must keep.
#[allow(clippy::too_many_arguments)]
pub fn cut_resident(nodes: &[Node], v: &CutView, budget: usize, tau: f32, resident: impl Fn(u32) -> bool, wants: &mut Vec<(f32, u32)>, touched: &mut Vec<u32>) -> Vec<u32> {
    if nodes.is_empty() { return Vec::new(); }
    let mvp = mul4(&mul4(v.proj, v.view), v.model);
    let k = [0, 4, 8].map(|c| (v.model[c].powi(2) + v.model[c + 1].powi(2) + v.model[c + 2].powi(2)).sqrt()).into_iter().fold(0.0f32, f32::max).max(1e-9);
    #[derive(PartialEq)] struct E(f32, u32);
    impl Eq for E {}
    impl PartialOrd for E { fn partial_cmp(&self, o: &Self) -> Option<std::cmp::Ordering> { Some(self.cmp(o)) } }
    impl Ord for E { fn cmp(&self, o: &Self) -> std::cmp::Ordering { self.0.total_cmp(&o.0).then(o.1.cmp(&self.1)) } }
    let mut chosen = vec![false; nodes.len()];
    chosen[0] = true;
    let mut total = nodes[0].count as usize;
    let mut heap = std::collections::BinaryHeap::from([E(error_px(&nodes[0], v, &mvp, k), 0)]);
    while let Some(E(err, i)) = heap.pop() {
        if err <= tau { break; }
        let n = &nodes[i as usize];
        let more: usize = n.children.iter().map(|&c| nodes[c as usize].count as usize).sum::<usize>();
        if total - n.count as usize + more > budget { continue; }
        if !n.children.iter().all(|&c| resident(c)) { wants.extend(n.children.iter().filter(|&&c| !resident(c)).map(|&c| (err, c))); continue; }
        touched.push(i);
        total = total - n.count as usize + more;
        chosen[i as usize] = false;
        for &c in &n.children { chosen[c as usize] = true; heap.push(E(error_px(&nodes[c as usize], v, &mvp, k), c)); }
    }
    (0..nodes.len() as u32).filter(|&i| chosen[i as usize]).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn venue(n: usize, deg: u8) -> Splats {
        let mut s = crate::splat::synth(n);
        s.sh_degree = deg;
        let shn = crate::splatio::sh_dim(deg) * 3;
        s.sh = (0..n * shn).map(|i| ((i * 7919 % 255) as f32 / 128.0 - 1.0) * 0.5).collect();
        s
    }

    #[test]
    fn every_splat_in_exactly_one_leaf_and_the_tree_is_sound() {
        let s = venue(300_000, 1);
        let l = build(&s);
        let shn = 9;
        assert_eq!(l.sh.len(), l.gpu.len() / SPLAT_BYTES as usize * shn);
        // The leaves are the capture itself: the same splats (as a multiset of centres), contiguous, each ≤ a page.
        let leaves = &l.nodes[l.leaf_node as usize..];
        assert!(leaves.iter().all(|n| n.children.is_empty() && n.count as usize <= PAGE && n.count as usize > PAGE / 4));
        assert_eq!(leaves.iter().map(|n| n.count as usize).sum::<usize>(), s.len());
        assert_eq!(l.leaf_splat as usize, leaves[0].start as usize);
        let at = |i: usize| -> [f32; 3] { let b = &l.gpu[i * 48..]; [0, 1, 2].map(|k| f32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap())) };
        let mut got: Vec<[u32; 3]> = (l.leaf_splat as usize..l.gpu.len() / 48).map(|i| at(i).map(f32::to_bits)).collect();
        let mut want: Vec<[u32; 3]> = s.pos.iter().map(|p| p.map(f32::to_bits)).collect();
        got.sort_unstable(); want.sort_unstable();
        assert_eq!(got, want);
        // Root first; every inner node: ≤ a page, ≥ 4× fewer than its children, inside the union of its children's bounds,
        // its children contiguous in the splat sections' order of their nodes.
        assert_eq!(l.nodes[0].start, 0);
        for n in &l.nodes[..l.leaf_node as usize] {
            assert!(!n.children.is_empty() && n.count as usize <= PAGE && n.size > 0.0);
            let kids: usize = n.children.iter().map(|&c| l.nodes[c as usize].count as usize).sum();
            assert!(n.count as usize <= kids.div_ceil(4), "{} vs {kids}", n.count);
            for &c in &n.children { let k = &l.nodes[c as usize]; for a in 0..3 { assert!(k.lo[a] >= n.lo[a] && k.hi[a] <= n.hi[a]); } }
        }
        // Every node reachable once from the root.
        let mut seen = vec![0; l.nodes.len()];
        let mut st = vec![0u32];
        while let Some(i) = st.pop() { seen[i as usize] += 1; st.extend(&l.nodes[i as usize].children); }
        assert!(seen.iter().all(|&c| c == 1));
        // The JSON round-trips.
        assert_eq!(nodes_of(&to_json(&l)).unwrap(), l.nodes);
    }

    #[test]
    fn a_merge_keeps_the_mass_centre_spread_and_coverage() {
        // Four flat 1 cm splats tiling a 2 × 2 cm patch, opaque: one Gaussian at its centre, its spread the patch's,
        // opaque (they covered it); the same four at 10 % opacity: faint.
        let mut s = Set::default();
        for (x, y) in [(-0.005f32, -0.005f32), (0.005, -0.005), (-0.005, 0.005), (0.005, 0.005)] {
            s.p.push([x, y, 0.0]); s.cov.push(covariance([1.0, 0.0, 0.0, 0.0], [0.005, 0.005, 1e-4])); s.a.push(1.0); s.c.push([0.2, 0.4, 0.6]); s.n.push([0.0, 0.0, 1.0]);
        }
        let mut out = Set::default();
        merge_group(&s, &[0, 1, 2, 3], 0, &mut out);
        assert!(out.p[0].iter().all(|v| v.abs() < 1e-7));
        let c = out.cov[0];
        assert!((c[0] - (0.005f32 * 0.005 * 2.0)).abs() < 1e-8 && (c[3] - c[0]).abs() < 1e-9 && c[1].abs() < 1e-9 && c[5] < 1e-7);
        assert!(out.a[0] > 0.99 && (out.c[0][1] - 0.4).abs() < 1e-6);
        s.a.iter_mut().for_each(|a| *a = 0.1);
        let mut faint = Set::default();
        merge_group(&s, &[0, 1, 2, 3], 0, &mut faint);
        assert!((faint.a[0] - 0.2).abs() < 0.01, "{}", faint.a[0]);
        // One splat merges to itself.
        let mut one = Set::default();
        merge_group(&s, &[2], 0, &mut one);
        assert_eq!((one.p[0], one.cov[0], one.a[0]), (s.p[2], s.cov[2], s.a[2]));
    }

    #[test]
    fn the_cache_hands_the_runtime_the_leaves_with_their_own_sh() {
        // Through the real cache: read_packed_sh gives every splat once (the leaves), and each splat's SH is still ITS
        // SH after the tree's reordering (matched by centre).
        let s = venue(150_000, 2);
        let p = std::env::temp_dir().join(format!("artlux-lod-{}.alsplat", std::process::id()));
        crate::splatio::write_cache(&p, &s, serde_json::json!({})).unwrap();
        let (gpu, sh) = crate::splat::read_packed_sh(p.to_str().unwrap()).unwrap();
        let _ = std::fs::remove_file(&p);
        assert_eq!(gpu.len() / 48, s.len());
        let shn = crate::splatio::sh_dim(2) * 3;
        let mut by: std::collections::HashMap<[u32; 3], usize> = std::collections::HashMap::new();
        for (i, q) in s.pos.iter().enumerate() { by.insert(q.map(f32::to_bits), i); }
        for j in (0..s.len()).step_by(997) {
            let b = &gpu[j * 48..];
            let q: [f32; 3] = [0, 1, 2].map(|k| f32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()));
            let i = by[&q.map(f32::to_bits)];
            let want: Vec<u8> = s.sh[i * shn..(i + 1) * shn].iter().map(|&x| (x * 128.0 + 128.0).round().clamp(0.0, 255.0) as u8).collect();
            assert_eq!(&sh.bytes[j * sh.words as usize * 4..][..shn], &want[..]);
        }
    }

    #[test]
    fn a_level_covers_the_capture_once() {
        let s = venue(600_000, 0);
        let l = build(&s);
        let leaves: Vec<u32> = (l.leaf_node..l.nodes.len() as u32).collect();
        assert_eq!(level(&l.nodes, 0), vec![0]);
        let mut deep = level(&l.nodes, 99); deep.sort_unstable();
        assert_eq!(deep, leaves);
        // Every level: each leaf is under exactly one chosen node.
        for k in 0..4 {
            let cut = level(&l.nodes, k);
            let mut under = vec![0; l.nodes.len()];
            for &c in &cut { let mut st = vec![c]; while let Some(i) = st.pop() { under[i as usize] += 1; st.extend(&l.nodes[i as usize].children); } }
            assert!(leaves.iter().all(|&i| under[i as usize] == 1), "level {k}");
        }
    }

    fn look(eye: [f32; 3], at: [f32; 3]) -> [f32; 16] { crate::splat::look_at(eye, at) }
    const ID: [f32; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

    #[test]
    fn the_cut_covers_once_refines_near_and_keeps_the_budget() {
        let s = venue(2_000_000, 0);
        let l = build(&s);
        let leaves: Vec<u32> = (l.leaf_node..l.nodes.len() as u32).collect();
        let covers_once = |cut: &[u32]| {
            let mut under = vec![0; l.nodes.len()];
            for &c in cut { let mut st = vec![c]; while let Some(i) = st.pop() { under[i as usize] += 1; st.extend(&l.nodes[i as usize].children); } }
            leaves.iter().all(|&i| under[i as usize] == 1)
        };
        let count = |cut: &[u32]| cut.iter().map(|&i| l.nodes[i as usize].count as usize).sum::<usize>();
        let proj = crate::splat::perspective(50f32.to_radians(), 16.0 / 9.0, 0.05, 500.0);
        let (view, eye) = (look([0.0, 1.7, 0.0], [10.0, 1.7, 0.0]), [0.0, 1.7, 0.0]);
        let v = CutView { view: &view, proj: &proj, model: &ID, crop: None, w: 1920, h: 1080, eye };
        // A huge budget and a tiny tau: every visible leaf; the whole capture is still covered once.
        let all = cut(&l.nodes, &v, usize::MAX, 0.0);
        assert!(covers_once(&all));
        // The budget holds (above the root's page) and still covers once.
        for b in [PAGE, 300_000, 800_000] { let c = cut(&l.nodes, &v, b, 0.5); assert!(count(&c) <= b && covers_once(&c), "budget {b}: {}", count(&c)); }
        // Looking one way, the nodes in front are finer than those behind: the mean depth of chosen nodes' trees.
        let c = cut(&l.nodes, &v, 600_000, 0.5);
        let ahead = c.iter().filter(|&&i| { let n = &l.nodes[i as usize]; 0.5 * (n.lo[0] + n.hi[0]) > 2.0 }).map(|&i| l.nodes[i as usize].size).fold(0.0f32, f32::max);
        let behind = c.iter().filter(|&&i| { let n = &l.nodes[i as usize]; 0.5 * (n.lo[0] + n.hi[0]) < -2.0 }).map(|&i| l.nodes[i as usize].size).fold(0.0f32, f32::max);
        assert!(behind > ahead, "behind {behind} vs ahead {ahead}");
        // A crop that keeps nothing: nothing is refined past the root.
        let vc = CutView { crop: Some(([100.0; 3], [101.0; 3])), ..v };
        assert_eq!(cut(&l.nodes, &vc, usize::MAX, 0.0), vec![0]);
    }

    #[test]
    fn a_cut_over_what_is_loaded_asks_for_the_rest() {
        let s = venue(1_000_000, 0);
        let l = build(&s);
        let proj = crate::splat::perspective(50f32.to_radians(), 16.0 / 9.0, 0.05, 500.0);
        let view = look([0.0, 1.7, 0.0], [10.0, 1.7, 0.0]);
        let v = CutView { view: &view, proj: &proj, model: &ID, crop: None, w: 1920, h: 1080, eye: [0.0, 1.7, 0.0] };
        // Only the root loaded: the cut is the root, and it asks for the root's children.
        let (mut wants, mut touched) = (Vec::new(), Vec::new());
        let c = cut_resident(&l.nodes, &v, usize::MAX, 0.5, |i| i == 0, &mut wants, &mut touched);
        assert_eq!(c, vec![0]);
        let mut w: Vec<u32> = wants.iter().map(|x| x.1).collect(); w.sort_unstable();
        let mut kids = l.nodes[0].children.clone(); kids.sort_unstable();
        assert_eq!(w, kids);
        assert!(touched.is_empty());
        // Everything loaded: the same as the plain cut, and the root touched.
        let (mut w2, mut t2) = (Vec::new(), Vec::new());
        let all = cut_resident(&l.nodes, &v, 400_000, 0.5, |_| true, &mut w2, &mut t2);
        assert_eq!(all, cut(&l.nodes, &v, 400_000, 0.5));
        assert!(w2.is_empty() && t2.contains(&0));
    }

    #[test]
    fn a_splats_normal_is_its_shortest_axis_and_survives_the_merge() {
        use crate::splat::{cov_normal, oct_decode, oct_normal, splat_normal};
        // A disc thin along Y, turned 30° about X: its normal is the turned Y.
        let (h, a) = (15f32.to_radians().cos(), 15f32.to_radians().sin());
        let q = [h, a, 0.0, 0.0];
        let n = splat_normal(q, [0.1, 0.001, 0.1]);
        let want = [0.0, 30f32.to_radians().cos(), 30f32.to_radians().sin()];
        assert!((n[0] * want[0] + n[1] * want[1] + n[2] * want[2]).abs() > 0.9999, "{n:?}");
        // The covariance's smallest axis is the same direction.
        let m = cov_normal(&covariance(q, [0.1, 0.001, 0.1]));
        assert!((m[0] * want[0] + m[1] * want[1] + m[2] * want[2]).abs() > 0.9999, "{m:?}");
        // Octahedral round trip, every octant.
        for v in [[0.3f32, -0.5, 0.8], [-0.7, 0.1, -0.7], [0.0, 0.0, -1.0], [1.0, 0.0, 0.0]] {
            let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
            let u = v.map(|x| x / l);
            let r = oct_decode(oct_normal(u));
            assert!(u.iter().zip(r).map(|(a, b)| a * b).sum::<f32>() > 0.99999, "{u:?} → {r:?}");
        }
        // Four coplanar discs on the floor merge to a disc whose normal is still up.
        let mut st = Set::default();
        for (x, z) in [(-0.01f32, -0.01f32), (0.01, -0.01), (-0.01, 0.01), (0.01, 0.01)] {
            st.p.push([x, 0.0, z]); st.cov.push(covariance([1.0, 0.0, 0.0, 0.0], [0.01, 0.0005, 0.01])); st.a.push(1.0); st.c.push([0.5; 3]); st.n.push([0.0, 1.0, 0.0]);
        }
        let mut out = Set::default();
        merge_group(&st, &[0, 1, 2, 3], 0, &mut out);
        assert!(out.n[0][1].abs() > 0.999, "{:?}", out.n[0]);
    }

    #[test]
    fn round_blobs_on_a_floor_get_the_floors_normal() {
        // Round splats (no shortest axis to speak of) scattered on a tilted plane: each normal is the plane's, from its
        // neighbours (pca_normals) — not the arbitrary axis of the blob.
        let t = 20f32.to_radians();
        let up = [0.0, t.cos(), t.sin()];
        let mut st = Set::default();
        let mut r = 12345u32;
        let mut rnd = || { r = r.wrapping_mul(1664525).wrapping_add(1013904223); (r >> 8) as f32 / (1u32 << 24) as f32 };
        for _ in 0..4000 {
            let (u, v) = (rnd() * 2.0 - 1.0, rnd() * 2.0 - 1.0);
            let p = [u, v * t.sin() * -1.0 + 0.0, v * t.cos()];
            let p = [p[0], -v * t.sin() + 0.002 * (rnd() - 0.5), v * t.cos()];
            st.p.push([p[0], p[1] * 1.0, p[2]]);
            st.cov.push(covariance([1.0, 0.0, 0.0, 0.0], [0.02, 0.019, 0.021])); st.a.push(0.9); st.c.push([0.5; 3]); st.n.push([1.0, 0.0, 0.0]);
        }
        // (the plane: points (u, −v sin t, v cos t) — its normal is (0, cos t, sin t))
        pca_normals(&mut st);
        let good = st.n.iter().filter(|n| (n[0] * up[0] + n[1] * up[1] + n[2] * up[2]).abs() > 0.98).count();
        assert!(good > 3800, "{good} of 4000 face the plane's normal");
    }

    #[test]
    fn a_small_capture_is_one_leaf() {
        let s = venue(1000, 0);
        let l = build(&s);
        assert_eq!((l.nodes.len(), l.leaf_node, l.leaf_splat, l.nodes[0].count), (1, 0, 0, 1000));
    }
}
