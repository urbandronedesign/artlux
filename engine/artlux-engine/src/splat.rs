//! G0 (plans/engine-g-gaussian-splats.md) — GAUSSIAN SPLATS: the reader, the GPU projection, the GPU sort, the draw.
//!
//! A splat scene is millions of small 3D Gaussians (position, rotation, scale, opacity, colour), drawn as screen-space
//! ellipses blended in depth order. Three things make that cost what it costs, and this module holds all three:
//!   1. PROJECT (compute, one thread per splat): the 3D covariance R·S·Sᵀ·Rᵀ (made once on the CPU) seen through the
//!      camera — EWA: Σ₂ = J·W·Σ·Wᵀ·Jᵀ, J the perspective's Jacobian at the splat — and its two eigen-axes at 3σ give the
//!      quad. Each splat writes a depth KEY (culled = all ones, so it sorts last) and its own index as the VALUE, and the
//!      visible ones are counted straight into the draw's indirect arguments.
//!   2. SORT (compute): a stable LSD radix sort of the keys, 4 bits a pass — count (a 16-bin histogram per 1 024-key
//!      block), scan (those counts, bin-major, exclusive: two levels), scatter (each key's rank among its block's
//!      same-digit keys from a workgroup scan, so the order of equal keys is kept). 32-bit float keys take 8 passes;
//!      `KeyBits::Sixteen` quantises the LOG of the depth to 16 bits over 0.05–5 000 (a 0.018 % step) and takes 4. Every splat is sorted, culled
//!      or not (they sort last): the cost is the splat count's, which G3's LOD cut bounds — never the screen's.
//!   3. DRAW: one instanced quad per visible splat, FAR TO NEAR (the keys are inverted depth), the Gaussian evaluated per
//!      fragment, premultiplied over what is there. No depth write.
//!
//! G0 is the spike that measures it (`--splat-bench`, main.rs): what G2 puts into the 3D view, and the numbers that set
//! G3's splat budget. The readers G0 began with (3DGS `.ply`, `.splat`) are kept here as the PLY-space primitives;
//! G1's splatio.rs reads every format (and turns it into ArtLux axes) and writes the `.alsplat` cache.

/// The zeroth spherical-harmonic band's constant: a 3DGS `.ply`'s colour is 0.5 + SH_C0 · f_dc.
const SH_C0: f32 = 0.282_094_8;

/// A splat scene on the CPU. Colours are display (sRGB) values 0–1 — what the capture was trained against.
#[derive(Default, Clone)]
pub struct Splats {
    pub pos: Vec<[f32; 3]>,
    /// Unit quaternions, (w, x, y, z).
    pub rot: Vec<[f32; 4]>,
    /// Linear standard deviations along the splat's own axes (metres, in the file's units).
    pub scale: Vec<[f32; 3]>,
    pub opacity: Vec<f32>,
    pub color: Vec<[f32; 3]>,
    /// G1: the view-dependent colour — bands 1..=`sh_degree` (0–3), [splat][coefficient][rgb], the 3DGS basis.
    pub sh: Vec<f32>,
    pub sh_degree: u8,
}

impl Splats {
    pub fn len(&self) -> usize { self.pos.len() }
    pub fn is_empty(&self) -> bool { self.pos.is_empty() }
    fn with_capacity(n: usize) -> Splats {
        Splats { pos: Vec::with_capacity(n), rot: Vec::with_capacity(n), scale: Vec::with_capacity(n), opacity: Vec::with_capacity(n), color: Vec::with_capacity(n), ..Default::default() }
    }
    /// Scaled by `k` about the origin, then moved by `at`.
    pub fn place(&mut self, at: [f32; 3], k: f32) {
        for p in &mut self.pos { for i in 0..3 { p[i] = p[i] * k + at[i]; } }
        for sc in &mut self.scale { for v in sc.iter_mut() { *v *= k; } }
    }
    /// Turned 180° about X: a capture in COLMAP / OpenCV axes (Y down, Z forward) made Y-up.
    pub fn flip_x180(&mut self) {
        for p in &mut self.pos { p[1] = -p[1]; p[2] = -p[2]; }
        // q' = (0, 1, 0, 0) ⊗ q
        for q in &mut self.rot { let [w, x, y, z] = *q; *q = [-x, w, -z, y]; }
    }
}

fn norm_q(q: [f32; 4]) -> [f32; 4] {
    let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt();
    if l < 1e-12 { [1.0, 0.0, 0.0, 0.0] } else { q.map(|v| v / l) }
}

/// The file at `path`, any format splatio.rs reads, in ArtLux axes (G1: was G0's .ply / .splat as they are).
pub fn read(path: &str) -> Result<Splats, String> { crate::splatio::read_any(path).map(|(s, _)| s) }

/// The GPU form of the file at `path`: a `.alsplat` cache's own section as it is, any other file read and packed.
pub fn read_packed(path: &str) -> Result<Vec<u8>, String> {
    if path.to_ascii_lowercase().ends_with(".alsplat") {
        let (meta, body) = crate::splatio::read_cache(std::path::Path::new(path))?;
        // G3-1: the full-detail level (the tree's leaves).
        let at = crate::splatio::leaf_splat(&meta) * SPLAT_BYTES as usize;
        return crate::splatio::section(&meta, &body, "gpu").and_then(|g| g.get(at..)).map(<[u8]>::to_vec).ok_or(format!("{path}: no gpu section"));
    }
    Ok(pack(&read(path)?))
}

/// G2-4: a scene's VIEW-DEPENDENT colour as the projection reads it — per splat `words` u32s holding bands 1..=degree in
/// the cache's own u8 form ((x · 128) + 128, [coefficient][rgb]), padded to whole words. `words` 0: none (a `.splat`, a
/// degree-0 capture), and the buffer bound is a stub.
#[derive(Default, Clone)]
pub struct ShGpu { pub degree: u32, pub words: u32, pub bytes: Vec<u8> }
impl ShGpu {
    /// From the cache's section: `n` splats of `sh_dim(degree) · 3` bytes each.
    pub fn from_u8(degree: u8, n: usize, sh: &[u8]) -> ShGpu {
        let dim = crate::splatio::sh_dim(degree) * 3;
        if dim == 0 || n == 0 || sh.len() < n * dim { return ShGpu::default(); }
        let words = dim.div_ceil(4);
        let mut bytes = vec![128u8; n * words * 4];
        for (i, c) in sh.chunks_exact(dim).take(n).enumerate() { bytes[i * words * 4..][..dim].copy_from_slice(c); }
        ShGpu { degree: degree as u32, words: words as u32, bytes }
    }
    /// From a read capture (quantised as the cache does).
    pub fn of(s: &Splats) -> ShGpu {
        let q: Vec<u8> = s.sh.iter().map(|&x| (x * 128.0 + 128.0).round().clamp(0.0, 255.0) as u8).collect();
        ShGpu::from_u8(s.sh_degree, s.len(), &q)
    }
}

/// G2-4: the GPU form of the file at `path` AND its view-dependent colour (`read_packed`'s, plus the cache's `sh`).
pub fn read_packed_sh(path: &str) -> Result<(Vec<u8>, ShGpu), String> {
    if path.to_ascii_lowercase().ends_with(".alsplat") {
        let (meta, body) = crate::splatio::read_cache(std::path::Path::new(path))?;
        // G3-1: the full-detail level — the tree's leaves, from `leafSplat` in both sections (G3-2 draws the whole tree).
        let leaf = crate::splatio::leaf_splat(&meta);
        let gpu = crate::splatio::section(&meta, &body, "gpu").and_then(|g| g.get(leaf * SPLAT_BYTES as usize..)).map(<[u8]>::to_vec).ok_or(format!("{path}: no gpu section"))?;
        let n = gpu.len() / SPLAT_BYTES as usize;
        let deg = meta["shDegree"].as_u64().unwrap_or(0) as u8;
        let shd = crate::splatio::sh_dim(deg) * 3;
        let sh = crate::splatio::section(&meta, &body, "sh").and_then(|b| b.get(leaf * shd..)).map_or_else(ShGpu::default, |b| ShGpu::from_u8(deg, n, b));
        return Ok((gpu, sh));
    }
    let s = read(path)?;
    Ok((pack(&s), ShGpu::of(&s)))
}

/// G3-2: a capture as the 3D view keeps it — every node of its LOD tree packed (SPLAT_BYTES each, root first; a capture
/// without a tree is one leaf), their SH, the tree, and where the leaves (the capture's own splats) start.
#[derive(Default, Clone)]
pub struct SplatData { pub packed: Vec<u8>, pub sh: ShGpu, pub nodes: Vec<crate::splatlod::Node>, pub leaf: usize, pub albedo_k: f32 }
impl SplatData {
    /// A flat scene (no tree): one leaf node holding all of it.
    pub fn flat(packed: Vec<u8>, sh: ShGpu) -> SplatData {
        let n = (packed.len() / SPLAT_BYTES as usize) as u32;
        let node = crate::splatlod::Node { start: 0, count: n, children: Vec::new(), lo: [0.0; 3], hi: [0.0; 3], size: 0.0 };
        // (G4-1: the albedo scale from the packed colours — RGBA8 at byte 40, A = opacity.)
        let albedo_k = albedo_k(packed.chunks_exact(SPLAT_BYTES as usize).map(|c| ([c[40] as f32 / 255.0, c[41] as f32 / 255.0, c[42] as f32 / 255.0], c[43] as f32 / 255.0)));
        SplatData { packed, sh, nodes: vec![node], leaf: 0, albedo_k }
    }
    /// The capture's own splats (the leaves) — what picking and the centre read.
    pub fn leaves(&self) -> &[u8] { &self.packed[(self.leaf * SPLAT_BYTES as usize).min(self.packed.len())..] }
    pub fn total(&self) -> usize { self.packed.len() / SPLAT_BYTES as usize }
}

/// G3-2: the file at `path` with its whole tree (a cache); any other file (or a cache from before G3-1) flat.
pub fn read_tree(path: &str) -> Result<SplatData, String> {
    if path.to_ascii_lowercase().ends_with(".alsplat") {
        let (meta, body) = crate::splatio::read_cache(std::path::Path::new(path))?;
        let gpu = crate::splatio::section(&meta, &body, "gpu").map(<[u8]>::to_vec).ok_or(format!("{path}: no gpu section"))?;
        let n = gpu.len() / SPLAT_BYTES as usize;
        let deg = meta["shDegree"].as_u64().unwrap_or(0) as u8;
        let sh = crate::splatio::section(&meta, &body, "sh").map_or_else(ShGpu::default, |b| ShGpu::from_u8(deg, n, b));
        return Ok(match crate::splatlod::nodes_of(&meta["lod"]) {
            Some(nodes) if !nodes.is_empty() => SplatData { packed: gpu, sh, nodes, leaf: crate::splatio::leaf_splat(&meta), albedo_k: meta["albedoK"].as_f64().unwrap_or(1.0) as f32 },
            _ => SplatData::flat(gpu, sh),
        });
    }
    let s = read(path)?;
    Ok(SplatData::flat(pack(&s), ShGpu::of(&s)))
}

/// G3-3: WHERE A SCAN'S SPLATS COME FROM. A cache with a tree of page-sized nodes is STREAMED (`File`: only its header
/// and node table are read at open; its nodes are read when a cut asks for them); anything else — a capture file, a
/// cache from before G3-1, the env var's scene, the bench — is read whole (`Mem`), as before.
pub enum SplatSrc { Mem(SplatData), File(SplatFile) }
/// A streamed cache: its body's sections, the SH bytes a splat (sh_dim · 3), the tree. G9-1: on disk, or at a URL
/// (`url`: read by HTTP ranges through splatnet.rs's disk cache) — the pager cannot tell them apart.
pub struct SplatFile { pub path: std::path::PathBuf, gpu_at: u64, sh_at: u64, pub shd: usize, pub deg: u8, pub nodes: Vec<crate::splatlod::Node>, pub leaf_node: u32, pub albedo_k: f32,
    url: Option<crate::splatnet::UrlReader>,
    /// G9-1: the ROOT node, read while the scan opens (the load thread) — the first frame's coarse venue is uploaded
    /// from it, so the render thread never waits on a disk or a network for it.
    root: std::sync::Mutex<Option<(Vec<u8>, Vec<u8>)>> }
/// Where a streamed cache's nodes are read from: its file, or its URL (each loader thread has its own).
pub enum NodeReader { File(std::fs::File), Url(crate::splatnet::UrlReader) }
impl SplatFile {
    /// The cache's header and tree only — None when it has no tree of page-sized nodes (then it is read whole).
    pub fn open(path: &str) -> Result<Option<SplatFile>, String> {
        use std::io::Read;
        // G9-1: the head from the URL (or, offline, from what this machine fetched before), else from the file.
        let (url, head) = if crate::splatnet::is_url(path) {
            let (u, h) = crate::splatnet::UrlReader::open(path)?;
            (Some(u), h)
        } else {
            let mut f = std::fs::File::open(path).map_err(|e| format!("{path}: {e}"))?;
            let mut head = [0u8; 12];
            f.read_exact(&mut head).map_err(|e| format!("{path}: {e}"))?;
            if &head[..8] != crate::splatio::CACHE_MAGIC { return Err(format!("{path}: not an ArtLux splat cache")); }
            let jl = u32::from_le_bytes(head[8..12].try_into().unwrap()) as usize;
            let mut js = vec![0u8; jl];
            f.read_exact(&mut js).map_err(|e| format!("{path}: {e}"))?;
            (None, [head.to_vec(), js].concat())
        };
        let jl = u32::from_le_bytes(head[8..12].try_into().unwrap()) as usize;
        let meta: serde_json::Value = serde_json::from_slice(&head[12..12 + jl.min(head.len() - 12)]).map_err(|e| format!("alsplat json: {e}"))?;
        let Some(nodes) = crate::splatlod::nodes_of(&meta["lod"]) else { return if url.is_some() { Err(format!("{path}: a hosted scan must be an ArtLux cache with its LOD tree")) } else { Ok(None) } };
        if nodes.len() < 2 || nodes.iter().any(|n| n.count as usize > crate::splatlod::PAGE) { return if url.is_some() { Err(format!("{path}: a hosted scan must be an ArtLux cache with its LOD tree")) } else { Ok(None) }; }
        let at = |k: &str| meta["sections"][k][0].as_u64();
        let (Some(g), Some(h)) = (at("gpu"), at("sh")) else { return Ok(None) };
        let deg = meta["shDegree"].as_u64().unwrap_or(0) as u8;
        let body = 12 + jl as u64;
        let f = SplatFile { path: path.into(), gpu_at: body + g, sh_at: body + h, shd: crate::splatio::sh_dim(deg) * 3, deg, leaf_node: meta["lod"]["leafNode"].as_u64().unwrap_or(0) as u32, nodes, albedo_k: meta["albedoK"].as_f64().unwrap_or(1.0) as f32,
            url, root: std::sync::Mutex::new(None) };
        // The root now, on this (the load) thread: one page.
        let root = f.reader().and_then(|mut r| f.read_node(&mut r, 0)).map_err(|e| format!("{path}: {e}"))?;
        *f.root.lock().unwrap() = Some(root);
        Ok(Some(f))
    }
    /// The same cache for another thread (its tree; a URL's own connection; no root).
    pub fn dup(&self) -> SplatFile {
        SplatFile { path: self.path.clone(), gpu_at: self.gpu_at, sh_at: self.sh_at, shd: self.shd, deg: self.deg, nodes: self.nodes.clone(), leaf_node: self.leaf_node, albedo_k: self.albedo_k,
            url: self.url.as_ref().map(|u| u.again()), root: std::sync::Mutex::new(None) }
    }
    /// The root's node, read at open — once (the first frame takes it).
    pub fn take_root(&self) -> Option<(Vec<u8>, Vec<u8>)> { self.root.lock().ok()?.take() }
    /// A reader of its nodes: the file, or a connection to its URL.
    pub fn reader(&self) -> std::io::Result<NodeReader> {
        match &self.url { Some(u) => Ok(NodeReader::Url(u.again())), None => std::fs::File::open(&self.path).map(NodeReader::File) }
    }
    /// Node `i`'s splats (GPU form) and its SH (the cache's u8, `shd` a splat), read through `r`.
    pub fn read_node(&self, r: &mut NodeReader, i: u32) -> std::io::Result<(Vec<u8>, Vec<u8>)> {
        use std::io::{Read, Seek, SeekFrom};
        let n = &self.nodes[i as usize];
        let (g_at, g_len) = (self.gpu_at + n.start as u64 * SPLAT_BYTES, n.count as u64 * SPLAT_BYTES);
        let (h_at, h_len) = (self.sh_at + n.start as u64 * self.shd as u64, n.count as u64 * self.shd as u64);
        match r {
            NodeReader::Url(u) => u.node(i, g_at, g_len, h_at, h_len),
            NodeReader::File(f) => {
                let mut g = vec![0u8; g_len as usize];
                f.seek(SeekFrom::Start(g_at))?;
                f.read_exact(&mut g)?;
                let mut h = vec![0u8; h_len as usize];
                if h_len > 0 { f.seek(SeekFrom::Start(h_at))?; f.read_exact(&mut h)?; }
                Ok((g, h))
            }
        }
    }
    /// The centre of the capture (the root's bounds: every splat centre).
    pub fn centre(&self) -> [f32; 3] { let r = &self.nodes[0]; [0, 1, 2].map(|k| 0.5 * (r.lo[k] + r.hi[k])) }
}
impl SplatSrc {
    /// A capture or cache at `path`: streamed when it can be, read whole otherwise.
    pub fn load(path: &str) -> Result<SplatSrc, String> {
        // (Without the cut — ARTLUX_VIEW3D_SPLAT_LOD=0 — the leaves are drawn whole: a stream would hold its root only.)
        // G9-1: a URL is always streamed (it is never read whole: the venue would download before its first frame).
        if crate::splatnet::is_url(path) { return SplatFile::open(path)?.map(SplatSrc::File).ok_or_else(|| format!("{path}: not a streamable scan")); }
        if path.to_ascii_lowercase().ends_with(".alsplat") && stream_on() && lod_on() { if let Some(f) = SplatFile::open(path)? { return Ok(SplatSrc::File(f)); } }
        read_tree(path).map(SplatSrc::Mem)
    }
    pub fn nodes(&self) -> &[crate::splatlod::Node] { match self { SplatSrc::Mem(d) => &d.nodes, SplatSrc::File(f) => &f.nodes } }
    pub fn total(&self) -> usize { match self { SplatSrc::Mem(d) => d.total(), SplatSrc::File(f) => f.nodes.iter().map(|n| n.count as usize).sum() } }
    pub fn sh_degree(&self) -> u32 { match self { SplatSrc::Mem(d) => d.sh.degree, SplatSrc::File(f) => if f.shd > 0 { f.deg as u32 } else { 0 } } }
    pub fn centre(&self) -> [f32; 3] { match self { SplatSrc::Mem(d) => packed_centre(d.leaves()), SplatSrc::File(f) => f.centre() } }
    /// G4-1: the capture's albedo scale (albedo_k).
    pub fn albedo_k(&self) -> f32 { match self { SplatSrc::Mem(d) => d.albedo_k, SplatSrc::File(f) => f.albedo_k } }
}
/// `ARTLUX_VIEW3D_SPLAT_STREAM=0`: a cache is read whole (G3-2's way) — the before / after.
fn stream_on() -> bool { !std::env::var("ARTLUX_VIEW3D_SPLAT_STREAM").is_ok_and(|v| v == "0") }
/// The GPU memory streamed scans' page pools may take by default (MB; G3-4: Rendering ▸ Scans, `ARTLUX_VIEW3D_SPLAT_MEMORY`).
pub const DEFAULT_MEMORY_MB: u64 = 2048;

/// G3-3: a streamed scan's PAGE POOL bookkeeping — which page holds which node, the LRU, the loader thread's ends.
struct Pager {
    page_of: Vec<i32>,
    free: Vec<u32>,
    last: Vec<u64>,
    inflight: Vec<bool>,
    n_inflight: usize,
    frame: u64,
    wants: Vec<(f32, u32)>,
    kids: Vec<Vec<u32>>,
    req: std::sync::mpsc::Sender<u32>,
    done: std::sync::mpsc::Receiver<(u32, std::io::Result<(Vec<u8>, Vec<u8>)>)>,
    pages: u32,
    /// Splats uploaded and nodes evicted (the stats).
    uploaded: u64,
    evicted: u64,
}
/// Pages written per frame at most (≈ 0.8 MB each with SH 3: a 25 MB upload — no frame hitches on a burst).
const UPLOADS_PER_FRAME: usize = 32;
/// Reads in flight at most (the loader is one thread; more would only queue stale asks).
const MAX_INFLIGHT: usize = 48;
/// Frames a freshly loaded page is kept before it may be evicted (~1 s at 60 Hz) — `upload_page`.
const GRACE: u64 = 60;

fn sh_words_of(shd: usize) -> usize { shd.div_ceil(4) }
/// G3-3: node `i`'s splats `g` and SH `h` (u8, `shd` a splat) into a page of the pool (a free one, or the least recently
/// used one no cut needs — `Pager::evict`). False when no page could be had.
#[allow(clippy::too_many_arguments)]
fn upload_page(q: &wgpu::Queue, splats: &wgpu::Buffer, shbuf: &wgpu::Buffer, words: usize, shd: usize, pg: &mut Pager, i: u32, g: &[u8], h: &[u8]) -> bool {
    let Some(p) = pg.free.pop().or_else(|| pg.evict()) else { return false };
    let page = crate::splatlod::PAGE as u64;
    q.write_buffer(splats, p as u64 * page * SPLAT_BYTES, g);
    if words > 0 {
        let n = g.len() / SPLAT_BYTES as usize;
        let mut w = vec![128u8; n * words * 4];
        for (k, c) in h.chunks_exact(shd).take(n).enumerate() { w[k * words * 4..][..shd].copy_from_slice(c); }
        q.write_buffer(shbuf, p as u64 * page * words as u64 * 4, &w);
    }
    pg.page_of[i as usize] = p as i32;
    // A page just loaded is KEPT a while (GRACE frames) — a node refines only once ALL its children are in, and without
    // this the first children to land were evicted for their siblings, and the set never completed (measured: a 400 MB
    // pool on the 8.6M atelier evicted 900 pages a second and its cut held 1.2M of 3.2M).
    pg.last[i as usize] = pg.frame + GRACE;
    pg.uploaded += (g.len() / SPLAT_BYTES as usize) as u64;
    true
}
impl Pager {
    /// The least recently used page whose node no cut used last frame or this one, that is not the root, and none of
    /// whose children is loaded (a cut reaches a node only through its loaded ancestors — evict from the fringe in).
    fn evict(&mut self) -> Option<u32> { self.victim().map(|i| { let p = self.page_of[i] as u32; self.page_of[i] = -1; self.evicted += 1; p }) }
    fn evictable(&self) -> usize {
        (1..self.page_of.len()).filter(|&i| self.page_of[i] >= 0 && self.last[i] + 1 < self.frame && !self.kids[i].iter().any(|&c| self.page_of[c as usize] >= 0)).count()
    }
    fn victim(&self) -> Option<usize> {
        let mut best: Option<usize> = None;
        for i in 1..self.page_of.len() {
            if self.page_of[i] < 0 || self.last[i] + 1 >= self.frame { continue; }
            if self.kids[i].iter().any(|&c| self.page_of[c as usize] >= 0) { continue; }
            if best.is_none_or(|b| self.last[i] < self.last[b]) { best = Some(i); }
        }
        best
    }
}

/// G3-4: `--splat-synth <N> <out.splat>` — the synthetic venue (`synth`) of N splats written as a `.splat` capture: the
/// 30M-splat proof's capture, imported like any other (no licence, any size).
pub fn synth_cli(args: &[String]) -> std::process::ExitCode {
    use std::io::Write;
    let (Some(n), Some(out)) = (args.first().and_then(|v| v.parse::<usize>().ok()), args.get(1)) else { eprintln!("usage: --splat-synth <N> <out.splat>"); return std::process::ExitCode::from(2); };
    let s = synth(n);
    let Ok(f) = std::fs::File::create(out) else { eprintln!("{out}: cannot write"); return std::process::ExitCode::from(1); };
    let mut w = std::io::BufWriter::with_capacity(1 << 22, f);
    for i in 0..s.len() {
        let mut b = [0u8; 32];
        for (k, v) in s.pos[i].iter().chain(s.scale[i].iter()).enumerate() { b[k * 4..k * 4 + 4].copy_from_slice(&v.to_le_bytes()); }
        for k in 0..3 { b[24 + k] = (s.color[i][k] * 255.0).round().clamp(0.0, 255.0) as u8; }
        b[27] = (s.opacity[i] * 255.0).round().clamp(0.0, 255.0) as u8;
        for k in 0..4 { b[28 + k] = (s.rot[i][k] * 128.0 + 128.0).round().clamp(0.0, 255.0) as u8; }
        if w.write_all(&b).is_err() { return std::process::ExitCode::from(1); }
    }
    if w.flush().is_err() { return std::process::ExitCode::from(1); }
    println!("{} splats → {out}", s.len());
    std::process::ExitCode::SUCCESS
}

/// G3-1: a cache's splats at tree depth `level`/// G3-1: a cache's splats at tree depth `level` (splatlod::level; None = the leaves, the capture itself) with their SH.
pub fn cache_level(path: &str, level: Option<usize>) -> Result<(Vec<u8>, ShGpu), String> {
    let Some(k) = level else { return read_packed_sh(path) };
    let (meta, body) = crate::splatio::read_cache(std::path::Path::new(path))?;
    let nodes = crate::splatlod::nodes_of(&meta["lod"]).ok_or(format!("{path}: no LOD tree"))?;
    let (gpu, shs) = (crate::splatio::section(&meta, &body, "gpu").ok_or("no gpu section")?, crate::splatio::section(&meta, &body, "sh").unwrap_or(&[]));
    let deg = meta["shDegree"].as_u64().unwrap_or(0) as u8;
    let shd = crate::splatio::sh_dim(deg) * 3;
    let (mut p, mut q) = (Vec::new(), Vec::new());
    for i in crate::splatlod::level(&nodes, k) {
        let n = &nodes[i as usize];
        let (a, b) = (n.start as usize, (n.start + n.count) as usize);
        p.extend_from_slice(&gpu[a * SPLAT_BYTES as usize..b * SPLAT_BYTES as usize]);
        if shd > 0 { q.extend_from_slice(shs.get(a * shd..b * shd).unwrap_or(&[])); }
    }
    let n = p.len() / SPLAT_BYTES as usize;
    Ok((p, ShGpu::from_u8(deg, n, &q)))
}

/// antimatter15's `.splat`: per splat position f32×3, scale f32×3 (linear), RGBA u8 (A = opacity), rotation u8×4
/// ((q·128)+128, w x y z).
pub fn read_splat(b: &[u8]) -> Result<Splats, String> {
    if b.len() % 32 != 0 { return Err(format!("a .splat file is whole 32-byte splats ({} bytes)", b.len())); }
    let n = b.len() / 32;
    let f = |o: usize| f32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]);
    let mut s = Splats::with_capacity(n);
    for i in 0..n {
        let o = i * 32;
        s.pos.push([f(o), f(o + 4), f(o + 8)]);
        s.scale.push([f(o + 12), f(o + 16), f(o + 20)]);
        s.color.push([b[o + 24] as f32 / 255.0, b[o + 25] as f32 / 255.0, b[o + 26] as f32 / 255.0]);
        s.opacity.push(b[o + 27] as f32 / 255.0);
        s.rot.push(norm_q([0, 1, 2, 3].map(|k| (b[o + 28 + k] as f32 - 128.0) / 128.0)));
    }
    Ok(s)
}

/// A binary little-endian `.ply` with the 3DGS trainer's vertex properties: x y z, f_dc_0..2 (or red green blue),
/// opacity (a logit), scale_0..2 (logs), rot_0..3 (w x y z). Other properties (normals, f_rest_*) are skipped.
pub fn read_ply(b: &[u8]) -> Result<Splats, String> {
    const END: &[u8] = b"end_header";
    let he = b.windows(END.len()).position(|w| w == END).ok_or("not a ply (no end_header)")?;
    let mut body = he + END.len();
    while body < b.len() && b[body] != b'\n' { body += 1; }
    body += 1;
    let header = std::str::from_utf8(&b[..he]).map_err(|_| "ply header is not text")?;
    let size = |t: &str| -> Option<usize> { Some(match t { "char" | "uchar" | "int8" | "uint8" => 1, "short" | "ushort" | "int16" | "uint16" => 2,
        "int" | "uint" | "float" | "int32" | "uint32" | "float32" => 4, "double" | "float64" => 8, _ => return None }) };
    // (name, count, [(property, type)])
    let mut elems: Vec<(String, usize, Vec<(String, String)>)> = Vec::new();
    let mut binary_le = false;
    for line in header.lines() {
        let w: Vec<&str> = line.split_whitespace().collect();
        match w.as_slice() {
            ["format", "binary_little_endian", ..] => binary_le = true,
            ["format", f, ..] => return Err(format!("ply format {f} (G0 reads binary_little_endian)")),
            ["element", name, n] => elems.push((name.to_string(), n.parse().map_err(|_| "bad element count")?, Vec::new())),
            ["property", "list", ..] => match elems.last() {
                Some((name, ..)) => return Err(format!("ply element '{name}' has a list property")),
                None => return Err("ply property before any element".into()),
            },
            ["property", t, name] => elems.last_mut().ok_or("ply property before any element")?.2.push((name.to_string(), t.to_string())),
            _ => {}
        }
    }
    if !binary_le { return Err("ply without a format line".into()); }
    let mut off = body;
    let mut vert = None;
    for (name, n, props) in &elems {
        let stride: usize = props.iter().map(|(_, t)| size(t).ok_or(format!("ply type {t}"))).sum::<Result<usize, String>>()?;
        if name == "vertex" { vert = Some((off, *n, stride, props)); break; }
        off += n * stride;
    }
    let (start, n, stride, props) = vert.ok_or("ply without a vertex element")?;
    if props.iter().any(|(p, _)| p == "packed_position") { return Err("a compressed ply (SuperSplat) — G1 reads it".into()); }
    if start + n * stride > b.len() { return Err("ply shorter than its header says".into()); }
    let field = |want: &str| -> Option<(usize, &str)> {
        let mut o = 0;
        for (p, t) in props.iter() { if p == want { return Some((o, t.as_str())); } o += size(t).unwrap_or(0); }
        None
    };
    let rd = |at: usize, t: &str| -> f32 {
        let s = &b[at..];
        match t {
            "float" | "float32" => f32::from_le_bytes([s[0], s[1], s[2], s[3]]),
            "double" | "float64" => f64::from_le_bytes([s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]]) as f32,
            "uchar" | "uint8" => s[0] as f32, "char" | "int8" => s[0] as i8 as f32,
            "ushort" | "uint16" => u16::from_le_bytes([s[0], s[1]]) as f32, "short" | "int16" => i16::from_le_bytes([s[0], s[1]]) as f32,
            "uint" | "uint32" => u32::from_le_bytes([s[0], s[1], s[2], s[3]]) as f32, _ => i32::from_le_bytes([s[0], s[1], s[2], s[3]]) as f32,
        }
    };
    let need = |k: &str| field(k).ok_or(format!("ply vertex has no '{k}'"));
    let (px, py, pz) = (need("x")?, need("y")?, need("z")?);
    // A splat file; a plain coloured point cloud (red green blue, no Gaussians) is not one.
    let (s0, s1, s2) = (need("scale_0")?, need("scale_1")?, need("scale_2")?);
    let (r0, r1, r2, r3) = (need("rot_0")?, need("rot_1")?, need("rot_2")?, need("rot_3")?);
    let op = need("opacity")?;
    let dc = match (field("f_dc_0"), field("f_dc_1"), field("f_dc_2")) {
        (Some(a), Some(b), Some(c)) => Some([a, b, c]),
        _ => None,
    };
    let rgb = [field("red"), field("green"), field("blue")];
    if dc.is_none() && rgb.iter().any(|c| c.is_none()) { return Err("ply vertex has neither f_dc_0..2 nor red green blue".into()); }
    let mut s = Splats::with_capacity(n);
    for i in 0..n {
        let v = start + i * stride;
        let g = |(o, t): (usize, &str)| rd(v + o, t);
        s.pos.push([g(px), g(py), g(pz)]);
        s.scale.push([g(s0).exp(), g(s1).exp(), g(s2).exp()]);
        s.rot.push(norm_q([g(r0), g(r1), g(r2), g(r3)]));
        s.opacity.push(1.0 / (1.0 + (-g(op)).exp()));
        s.color.push(match dc {
            Some(d) => d.map(|c| (0.5 + SH_C0 * g(c)).clamp(0.0, 1.0)),
            None => rgb.map(|c| (g(c.unwrap()) / 255.0).clamp(0.0, 1.0)),
        });
    }
    Ok(s)
}

/// A synthetic VENUE of `n` splats — floor, three walls, eight columns, 2 % floaters — laid out as a trained capture
/// is (thin splats on surfaces, blobs in the air), for measuring without a licensed capture. Y-up, metres.
pub fn synth(n: usize) -> Splats {
    let mut rng = 0x9E37_79B9_7F4A_7C15u64;
    let mut rnd = move || { rng ^= rng << 13; rng ^= rng >> 7; rng ^= rng << 17; (rng >> 40) as f32 / (1u64 << 24) as f32 };
    let mut s = Splats::with_capacity(n);
    let h = std::f32::consts::FRAC_1_SQRT_2;
    // (area, share) per surface; the floor 40 × 30, walls 10 high, columns r 0.5 × 8 high.
    let surfaces: [(f32, f32); 5] = [(1200.0, 0.45), (400.0, 0.18), (300.0, 0.12), (300.0, 0.12), (8.0 * std::f32::consts::TAU * 0.5 * 8.0, 0.11)];
    let checker = |a: f32, b: f32, base: [f32; 3]| { let c = ((a.floor() + b.floor()) as i64).rem_euclid(2) == 0; base.map(|v| if c { v } else { v * 0.55 }) };
    let push = |s: &mut Splats, p: [f32; 3], q: [f32; 4], sc: [f32; 3], o: f32, c: [f32; 3]| { s.pos.push(p); s.rot.push(q); s.scale.push(sc); s.opacity.push(o); s.color.push(c); };
    let mut made = 0usize;
    for (k, &(area, share)) in surfaces.iter().enumerate() {
        let m = (n as f32 * share) as usize;
        let sp = (area / m.max(1) as f32).sqrt();
        let sc = [sp * 0.7, sp * 0.7, sp * 0.06];
        for _ in 0..m {
            let (u, v) = (rnd(), rnd());
            match k {
                0 => { let p = [u * 40.0 - 20.0, 0.0, v * 30.0 - 15.0]; push(&mut s, p, [h, -h, 0.0, 0.0], sc, 0.95, checker(p[0], p[2], [0.35, 0.33, 0.30])); }
                1 => { let p = [u * 40.0 - 20.0, v * 10.0, -15.0]; push(&mut s, p, [1.0, 0.0, 0.0, 0.0], sc, 0.95, checker(p[0], p[1], [0.55, 0.20, 0.18])); }
                2 => { let p = [-20.0, v * 10.0, u * 30.0 - 15.0]; push(&mut s, p, [h, 0.0, h, 0.0], sc, 0.95, checker(p[2], p[1], [0.20, 0.30, 0.55])); }
                3 => { let p = [20.0, v * 10.0, u * 30.0 - 15.0]; push(&mut s, p, [h, 0.0, -h, 0.0], sc, 0.95, checker(p[2], p[1], [0.25, 0.50, 0.25])); }
                _ => {
                    let col = (rnd() * 8.0) as usize % 8;
                    let (cx, cz) = (-14.0 + 4.0 * col as f32, -6.0);
                    let phi = u * std::f32::consts::TAU;
                    let p = [cx + 0.5 * phi.sin(), v * 8.0, cz + 0.5 * phi.cos()];
                    push(&mut s, p, [(phi * 0.5).cos(), 0.0, (phi * 0.5).sin(), 0.0], sc, 0.95, checker(phi * 2.0, p[1] * 2.0, [0.80, 0.78, 0.70]));
                }
            }
            made += 1;
        }
    }
    while made < n {
        let p = [rnd() * 40.0 - 20.0, rnd() * 10.0, rnd() * 30.0 - 15.0];
        let r = 0.02 + 0.06 * rnd();
        let q = norm_q([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
        push(&mut s, p, q, [r, r * (0.3 + rnd()), r * 0.5], 0.1 + 0.3 * rnd(), [0.6 + 0.3 * rnd(), 0.6, 0.55]);
        made += 1;
    }
    s
}

/// The 3D covariance Σ = R·S·Sᵀ·Rᵀ, upper triangle (xx, xy, xz, yy, yz, zz).
pub fn covariance(q: [f32; 4], s: [f32; 3]) -> [f32; 6] {
    let [w, x, y, z] = q;
    let r = [
        [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - w * z), 2.0 * (x * z + w * y)],
        [2.0 * (x * y + w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - w * x)],
        [2.0 * (x * z - w * y), 2.0 * (y * z + w * x), 1.0 - 2.0 * (x * x + y * y)],
    ];
    let m = |i: usize, j: usize| r[i][j] * s[j];
    let c = |i: usize, j: usize| (0..3).map(|k| m(i, k) * m(j, k)).sum::<f32>();
    [c(0, 0), c(0, 1), c(0, 2), c(1, 1), c(1, 2), c(2, 2)]
}

/// Bytes per GPU splat: position + opacity, the covariance's six, the colour (RGBA8, sRGB, A = opacity), a pad.
pub const SPLAT_BYTES: u64 = 48;
/// Bytes per projected splat (the draw's input).
const PROJ_BYTES: u64 = 48;

/// The GPU form of `s` (SPLAT_BYTES each).
pub fn pack(s: &Splats) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len() * SPLAT_BYTES as usize);
    for i in 0..s.len() {
        let c = covariance(s.rot[i], s.scale[i]);
        let p = s.pos[i];
        let rgba = u32::from_le_bytes([0, 1, 2].map(|k| (s.color[i][k] * 255.0).round().clamp(0.0, 255.0) as u8).into_iter()
            .chain([(s.opacity[i] * 255.0).round().clamp(0.0, 255.0) as u8]).collect::<Vec<u8>>().try_into().unwrap());
        for v in [p[0], p[1], p[2], s.opacity[i], c[0], c[1], c[2], c[3], c[4], c[5]] { out.extend_from_slice(&v.to_le_bytes()); }
        out.extend_from_slice(&rgba.to_le_bytes());
        out.extend_from_slice(&oct_normal(splat_normal(s.rot[i], s.scale[i])).to_le_bytes());
    }
    out
}

/// G4-1: a splat's NORMAL — its shortest axis (a trained venue's splats are mostly thin discs lying on the surface), in
/// its own coordinates; its sign is free (the projection turns it toward the eye).
pub fn splat_normal(q: [f32; 4], s: [f32; 3]) -> [f32; 3] {
    let r = crate::splatio::qmat(q);
    let k = if s[0] <= s[1] && s[0] <= s[2] { 0 } else if s[1] <= s[2] { 1 } else { 2 };
    [r[0][k], r[1][k], r[2][k]]
}
/// G4-1: the smallest eigenvector of a covariance (a MERGED splat has no rotation) — Jacobi sweeps on the 3×3.
pub fn cov_normal(c: &[f32; 6]) -> [f32; 3] { cov_eigen(c).0 }
/// The smallest eigenvector and the eigenvalues, ascending.
pub fn cov_eigen(c: &[f32; 6]) -> ([f32; 3], [f32; 3]) { let (v, l) = cov_axes(c); (v[0], l) }
/// G5-1: all three principal axes (unit vectors) with their variances, ascending.
pub fn cov_axes(c: &[f32; 6]) -> ([[f32; 3]; 3], [f32; 3]) {
    let mut a = [[c[0] as f64, c[1] as f64, c[2] as f64], [c[1] as f64, c[3] as f64, c[4] as f64], [c[2] as f64, c[4] as f64, c[5] as f64]];
    let mut v = [[1.0f64, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    for _ in 0..12 {
        for (p, q) in [(0usize, 1usize), (0, 2), (1, 2)] {
            if a[p][q].abs() < 1e-30 { continue; }
            let th = (a[q][q] - a[p][p]) / (2.0 * a[p][q]);
            let t = th.signum() / (th.abs() + (th * th + 1.0).sqrt());
            let t = if th == 0.0 { 1.0 } else { t };
            let (cs, sn) = (1.0 / (t * t + 1.0).sqrt(), t / (t * t + 1.0).sqrt());
            for k in 0..3 { let (x, y) = (a[k][p], a[k][q]); a[k][p] = cs * x - sn * y; a[k][q] = sn * x + cs * y; }
            for k in 0..3 { let (x, y) = (a[p][k], a[q][k]); a[p][k] = cs * x - sn * y; a[q][k] = sn * x + cs * y; }
            for k in 0..3 { let (x, y) = (v[k][p], v[k][q]); v[k][p] = cs * x - sn * y; v[k][q] = sn * x + cs * y; }
        }
    }
    let mut ev = [(a[0][0], 0usize), (a[1][1], 1), (a[2][2], 2)];
    ev.sort_by(|x, y| x.0.total_cmp(&y.0));
    (ev.map(|e| [v[0][e.1] as f32, v[1][e.1] as f32, v[2][e.1] as f32]), ev.map(|e| e.0 as f32))
}

/// G5-1 — A SCAN'S SHADOW STAND-IN: the splats a shadow ray meets. The capture's own splats (its tree's leaves; built once
/// per scan, its matrix placed in the ray-traced scene each frame), the SOLID ones only (opacity ≥ ½; past `limit`, the
/// largest), each an OCTAHEDRON along its covariance's axes out to where the splat is still half opaque
/// (α · e^(−½ r²) = ½: r = √(2 ln 2α) σ; the diamond enclosing that ellipse) — the threshold at which the 3D view already treats a scan as solid (its depth
/// consolidation). Opaque triangles: no per-splat transparency in the ray tracer (the any-hit would run per crossing).
/// Vertices as the 3D view's (8 floats: position, normal, uv), indices u32; None when no splat is solid.
/// G6: what a ray that HITS it sees — every vertex of a splat's octahedron carries the splat's NORMAL (the one the relit
/// view lights it by: so the bounce's interpolation gives it exactly) and its BASE COLOUR in uv.x, packed by `scan_rgb`.
pub fn shadow_proxy(src: &SplatSrc, limit: usize) -> Option<(Vec<u8>, Vec<u8>, u32, usize)> {
    // The capture's OWN splats (the leaves) — thin, lying on its surfaces. (A coarse level's merged splats were tried:
    // mostly semi-transparent blobs, the few solid ones thick — the owner's truck shadowed its own lit door in patches.)
    let nodes = src.nodes();
    let leaves: Vec<u32> = (0..nodes.len() as u32).filter(|&i| nodes[i as usize].children.is_empty()).collect();
    let mut packed: Vec<u8> = Vec::new();
    match src {
        SplatSrc::Mem(d) => for &i in &leaves { let n = &nodes[i as usize]; packed.extend_from_slice(&d.packed[n.start as usize * SPLAT_BYTES as usize..(n.start + n.count) as usize * SPLAT_BYTES as usize]); },
        SplatSrc::File(f) => {
            let mut fh = f.reader().ok()?;
            for &i in &leaves { if let Ok((g, _)) = f.read_node(&mut fh, i) { packed.extend_from_slice(&g); } }
        }
    }
    let fl = |c: &[u8], k: usize| f32::from_le_bytes(c[k * 4..k * 4 + 4].try_into().unwrap());
    // The solid ones; past `limit`, the LARGEST (what a splat shades is its area: the covariance's second invariant).
    let mut solid: Vec<(f32, usize)> = packed.chunks_exact(SPLAT_BYTES as usize).enumerate().filter(|(_, c)| fl(c, 3) >= 0.5).map(|(k, c)| {
        let [xx, xy, xz, yy, yz, zz] = [4, 5, 6, 7, 8, 9].map(|j| fl(c, j));
        (xx * yy - xy * xy + xx * zz - xz * xz + yy * zz - yz * yz, k)
    }).collect();
    if solid.len() > limit { solid.select_nth_unstable_by(limit, |a, b| b.0.total_cmp(&a.0)); solid.truncate(limit); }
    let (mut vb, mut ib) = (Vec::new(), Vec::new());
    let mut n = 0u32;
    for &(_, k) in &solid {
        let c = &packed[k * SPLAT_BYTES as usize..(k + 1) * SPLAT_BYTES as usize];
        let a = fl(c, 3);
        let r = (2.0 * (2.0 * a).ln()).max(0.0).sqrt();
        if r < 0.05 { continue; }
        let p = [fl(c, 0), fl(c, 1), fl(c, 2)];
        let nm = oct_decode(u32::from_le_bytes(c[44..48].try_into().unwrap()));
        let rgb = scan_rgb([c[40], c[41], c[42]]);
        let (axes, var) = cov_axes(&[fl(c, 4), fl(c, 5), fl(c, 6), fl(c, 7), fl(c, 8), fl(c, 9)]);
        for (k, ax) in axes.iter().enumerate() {
            // × √2: the octahedron's section is a DIAMOND — built on the ellipse's axes it covers 64 % of it, and shadow
            // rays slipped between neighbouring splats (the test's table top let a third of the wash through); with
            // √2 it encloses the ellipse.
            // (Not the THIN axis — var is ascending: it stays at the half-opacity extent, so a stand-in sticks out of its
            // surface as little as it can: a coarse level's merged splats are thick, and shadowed their own surface.)
            let h = if k == 0 { 1.0 } else { std::f32::consts::SQRT_2 } * r * var[k].max(0.0).sqrt();
            for sg in [1.0f32, -1.0] {
                for v in [p[0] + sg * h * ax[0], p[1] + sg * h * ax[1], p[2] + sg * h * ax[2], nm[0], nm[1], nm[2], rgb, 0.0] { vb.extend_from_slice(&v.to_le_bytes()); }
            }
        }
        // Vertices: 0 +a, 1 −a, 2 +b, 3 −b, 4 +c, 5 −c — the octahedron's eight faces.
        let b = n * 6;
        for t in [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]] { for k in t { ib.extend_from_slice(&(b + k).to_le_bytes()); } }
        n += 1;
    }
    if n == 0 { return None; }
    Some((vb, ib, n * 24, n as usize))
}
/// G6: a splat's base colour (sRGB bytes) as ONE float for a stand-in vertex's uv.x — 0x3F in the top byte keeps it a
/// normal number in [0.5, 1) whatever the colour (no NaN or denormal pattern to be lost on the way through the pools);
/// the shader's `scan_col` takes the low 24 bits back.
pub fn scan_rgb(c: [u8; 3]) -> f32 { f32::from_bits(0x3F00_0000 | c[0] as u32 | (c[1] as u32) << 8 | (c[2] as u32) << 16) }
/// G5-1: the splats a scan's shadow stand-in is made of at most (`ARTLUX_VIEW3D_SPLAT_SHADOW_N`).
pub fn shadow_splats() -> usize { std::env::var("ARTLUX_VIEW3D_SPLAT_SHADOW_N").ok().and_then(|v| v.parse().ok()).unwrap_or(1_000_000) }
/// G6: `ARTLUX_VIEW3D_SPLAT_RAYS=0` — a scan's stand-in casts shadows but rays do not see it (G5's, the before / after).
pub fn rays_on() -> bool { !std::env::var("ARTLUX_VIEW3D_SPLAT_RAYS").is_ok_and(|v| v == "0") }
/// G5-1: `ARTLUX_VIEW3D_SPLAT_SHADOWS=0` — scans cast no shadows (the before / after).
pub fn shadows_on() -> bool { !std::env::var("ARTLUX_VIEW3D_SPLAT_SHADOWS").is_ok_and(|v| v == "0") }
/// G4-1: a unit vector in 32 bits — octahedral, 16 bits a coordinate (≈ 0.005° steps), in the GPU form's last word.
pub fn oct_normal(n: [f32; 3]) -> u32 {
    let l = n[0].abs() + n[1].abs() + n[2].abs();
    if !(l > 1e-20) { return oct_normal([0.0, 0.0, 1.0]); }
    let (mut x, mut y) = (n[0] / l, n[1] / l);
    if n[2] < 0.0 { let (ox, oy) = (x, y); x = (1.0 - oy.abs()) * ox.signum(); y = (1.0 - ox.abs()) * oy.signum(); }
    let q = |v: f32| ((v.clamp(-1.0, 1.0) * 0.5 + 0.5) * 65535.0).round() as u32;
    q(x) | (q(y) << 16)
}
/// The inverse of `oct_normal` (the shader's `oct_dec`).
pub fn oct_decode(w: u32) -> [f32; 3] {
    let (x, y) = ((w & 0xffff) as f32 / 65535.0 * 2.0 - 1.0, (w >> 16) as f32 / 65535.0 * 2.0 - 1.0);
    let z = 1.0 - x.abs() - y.abs();
    let t = (-z).max(0.0);
    let n = [x + if x >= 0.0 { -t } else { t }, y + if y >= 0.0 { -t } else { t }, z];
    let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
    n.map(|v| v / l)
}
/// G4-1: the ALBEDO SCALE `k` of a capture (albedo ≈ linear base colour / k): the 90th percentile of its opaque splats'
/// linear luminance read as a white-ish surface of albedo 0.8 — "the capture was shot in roughly even light" (§4.3).
pub fn albedo_k(colours: impl Iterator<Item = ([f32; 3], f32)>) -> f32 {
    let lin = |c: f32| if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) };
    let mut l: Vec<f32> = colours.filter(|(_, a)| *a > 0.5).map(|(c, _)| 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])).collect();
    if l.is_empty() { return 1.0; }
    let i = ((l.len() - 1) as f32 * 0.9) as usize;
    let v = *l.select_nth_unstable_by(i, |a, b| a.total_cmp(b)).1;
    (v / 0.8).clamp(0.05, 1.25)
}

const IDENT16: [f32; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

/// The centre of a packed scene's bounds (the 3D view orders models far first by it).
pub fn packed_centre(p: &[u8]) -> [f32; 3] {
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    for c in p.chunks_exact(SPLAT_BYTES as usize) { for k in 0..3 { let v = f32::from_le_bytes([c[k * 4], c[k * 4 + 1], c[k * 4 + 2], c[k * 4 + 3]]); lo[k] = lo[k].min(v); hi[k] = hi[k].max(v); } }
    if lo[0] > hi[0] { return [0.0; 3]; }
    [0, 1, 2].map(|k| 0.5 * (lo[k] + hi[k]))
}

/// How many bits of depth the sort orders by.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum KeyBits {
    /// The view depth's own float bits (8 passes).
    ThirtyTwo,
    /// The log of the depth over 0.05–5 000 in 16 bits — a 0.018 % step (4 passes).
    Sixteen,
}
impl KeyBits { fn passes(self) -> u32 { match self { KeyBits::ThirtyTwo => 8, KeyBits::Sixteen => 4 } } }

const PROJECT_WGSL: &str = r#"
struct Splat { p: vec4<f32>, c0: vec4<f32>, c1: vec2<f32>, col: u32, pad: u32 };
struct Proj { ndc: vec4<f32>, ax: vec4<f32>, col: u32, p0: u32, p1: u32, p2: u32 };
// (eye: G2-4 — the camera in the MODEL's own coordinates; shi: the SH degree (0 = none), u32 words a splat, on.)
// (look: G4-1 — house, the albedo's scale (exposure ÷ the capture's albedo_k), relit 1 / captured 0, roughness.)
struct U { view: mat4x4<f32>, proj: mat4x4<f32>, model: mat4x4<f32>, vp: vec4<f32>, misc: vec4<u32>, cmin: vec4<f32>, cmax: vec4<f32>, eye: vec4<f32>, shi: vec4<u32>, look: vec4<f32> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> splats: array<Splat>;
@group(0) @binding(2) var<storage, read_write> proj: array<Proj>;
@group(0) @binding(3) var<storage, read_write> keys: array<u32>;
@group(0) @binding(4) var<storage, read_write> vals: array<u32>;
@group(0) @binding(5) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(6) var<storage, read> shc: array<u32>;
// G3-2: the CUT — this camera's nodes as segments (x: the first splat in the tree's buffer, y: where the segment starts
// among this frame's splats), `shi.w` of them; splat i of the frame is found by a binary search on y.
@group(0) @binding(7) var<storage, read> segs: array<vec2<u32>>;
// G4-1: a splat's normal — the cache's octahedral 16 + 16 bits (splat.rs oct_normal) — and a world normal packed for the
// draw (2 × snorm16).
fn oct_dec(w: u32) -> vec3<f32> {
  let e = vec2<f32>(f32(w & 0xffffu), f32(w >> 16u)) / 65535.0 * 2.0 - 1.0;
  var n = vec3<f32>(e, 1.0 - abs(e.x) - abs(e.y));
  let t = max(-n.z, 0.0);
  n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0);
  return normalize(n);
}
fn oct_enc(n: vec3<f32>) -> vec2<f32> {
  let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
  if (n.z < 0.0) { return (1.0 - abs(p.yx)) * select(vec2<f32>(-1.0), vec2<f32>(1.0), p >= vec2<f32>(0.0)); }
  return p;
}
fn splat_of(i: u32) -> u32 {
  var lo = 0u; var hi = max(u.shi.w, 1u);
  while (hi - lo > 1u) { let m = (lo + hi) / 2u; if (segs[m].y <= i) { lo = m; } else { hi = m; } }
  return segs[lo].x + (i - segs[lo].y);
}

// G2-4: VIEW-DEPENDENT COLOUR — the capture's SH bands 1..3 (the cache's u8: (x · 128) + 128, [coefficient][rgb], a
// splat's padded to whole words), evaluated toward the eye in the 3DGS basis (splatio.rs sh_basis: its constants and
// signs, and the direction the trainer used: from the camera TO the splat). Without it a glossy floor or a car's paint
// keeps one colour from every side — the highlight the capture saw is painted on.
fn shv(b: u32, k: u32) -> f32 { return f32((shc[b + (k >> 2u)] >> ((k & 3u) * 8u)) & 0xffu) / 128.0 - 1.0; }
fn sh3(b: u32, j: u32) -> vec3<f32> { let k = j * 3u; return vec3<f32>(shv(b, k), shv(b, k + 1u), shv(b, k + 2u)); }
fn sh_colour(i: u32, pos: vec3<f32>) -> vec3<f32> {
  let d = normalize(pos - u.eye.xyz);
  let x = d.x; let y = d.y; let z = d.z;
  let b = i * u.shi.y;
  var c = 0.48860251 * (-y * sh3(b, 0u) + z * sh3(b, 1u) - x * sh3(b, 2u));
  if (u.shi.x >= 2u) {
    let xx = x * x; let yy = y * y; let zz = z * z;
    c += 1.09254843 * x * y * sh3(b, 3u) - 1.09254843 * y * z * sh3(b, 4u) + 0.31539157 * (2.0 * zz - xx - yy) * sh3(b, 5u)
       - 1.09254843 * x * z * sh3(b, 6u) + 0.54627422 * (xx - yy) * sh3(b, 7u);
    if (u.shi.x >= 3u) {
      c += -0.59004359 * y * (3.0 * xx - yy) * sh3(b, 8u) + 2.89061144 * x * y * z * sh3(b, 9u) - 0.45704580 * y * (4.0 * zz - xx - yy) * sh3(b, 10u)
         + 0.37317633 * z * (2.0 * zz - 3.0 * xx - 3.0 * yy) * sh3(b, 11u) - 0.45704580 * x * (4.0 * zz - xx - yy) * sh3(b, 12u)
         + 1.44530572 * z * (xx - yy) * sh3(b, 13u) - 0.59004359 * x * (xx - 3.0 * yy) * sh3(b, 14u);
    }
  }
  return c;
}

@compute @workgroup_size(256)
fn cs_project(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>) {
  let i = gid.x + gid.y * nwg.x * 256u;
  if (i == 0u) { atomicStore(&args[0], 4u); }
  // G3-2: every slot of the sort is written (culled past this cut's count: the sort runs over its whole capacity).
  if (i >= arrayLength(&keys)) { return; }
  vals[i] = i;
  keys[i] = 0xffffffffu;
  if (i >= u.misc.x) { return; }
  let gi = splat_of(i);
  let s = splats[gi];
  if (s.p.w < 1.0 / 255.0) { return; }
  // G1-3: the model's CROP box (its own coordinates; w = 1 when on) — floaters and sky outside it are culled here, so
  // they cost no sort and no fill.
  if (u.cmax.w > 0.5 && (any(s.p.xyz < u.cmin.xyz) || any(s.p.xyz > u.cmax.xyz))) { return; }
  // G1-2: the model's matrix first (its gizmo: position, rotation, scale) — the centre through all of it, the covariance
  // through its upper 3×3 (A Σ Aᵀ), so a scaled or turned model's splats scale and turn with it.
  let t = (u.view * u.model * vec4<f32>(s.p.xyz, 1.0)).xyz;
  let z = -t.z;
  if (z < 0.05) { return; }
  let clip = u.proj * vec4<f32>(t, 1.0);
  let ndc = clip.xyz / clip.w;
  let off = abs(ndc.x) > 1.3 || abs(ndc.y) > 1.3 || ndc.z > 1.0 || ndc.z < 0.0;
  // G2-3: an orthographic camera keeps its OFF-SCREEN splats in the order (an empty quad, keyed by depth like the rest):
  // its order then depends on its direction alone — not on a pan or a zoom — and a flat pane sorts once, not per frame.
  let ortho = u.proj[2][3] == 0.0;
  if (off && !ortho) { return; }
  // EWA: the perspective's Jacobian at the splat (its x / z clamped a little past the view, as the reference does,
  // so a splat at the edge does not explode).
  let fx = u.vp.z; let fy = u.vp.w;
  let lx = 1.3 * 0.5 * u.vp.x / fx; let ly = 1.3 * 0.5 * u.vp.y / fy;
  let tx = clamp(t.x / z, -lx, lx) * z; let ty = clamp(t.y / z, -ly, ly) * z;
  var j0 = vec3<f32>(fx / z, 0.0, fx * tx / (z * z));
  var j1 = vec3<f32>(0.0, fy / z, fy * ty / (z * z));
  // G2-3: an ORTHOGRAPHIC camera (the four views' Top / Front / Right — clip w is 1, proj[2][3] = 0) maps a world metre
  // to the same pixels at every depth: its Jacobian is the scale alone.
  if (ortho) { j0 = vec3<f32>(fx, 0.0, 0.0); j1 = vec3<f32>(0.0, fy, 0.0); }
  let w = mat3x3<f32>(u.view[0].xyz, u.view[1].xyz, u.view[2].xyz);
  let sg = mat3x3<f32>(vec3<f32>(s.c0.x, s.c0.y, s.c0.z), vec3<f32>(s.c0.y, s.c0.w, s.c1.x), vec3<f32>(s.c0.z, s.c1.x, s.c1.y));
  let am = mat3x3<f32>(u.model[0].xyz, u.model[1].xyz, u.model[2].xyz);
  let v = w * (am * sg * transpose(am)) * transpose(w);
  // + 0.3 px² — the reference rasteriser's low-pass, so no splat is thinner than a pixel.
  let a = dot(j0, v * j0) + 0.3; let b = dot(j0, v * j1); let d = dot(j1, v * j1) + 0.3;
  let mid = 0.5 * (a + d); let r = length(vec2<f32>(0.5 * (a - d), b));
  let l1 = mid + r; let l2 = max(mid - r, 0.1);
  var v1 = vec2<f32>(1.0, 0.0);
  if (abs(b) > 1e-12) { v1 = normalize(vec2<f32>(b, l1 - a)); } else if (d > a) { v1 = vec2<f32>(0.0, 1.0); }
  // G2-1: the quad spans where the splat still SHOWS — α·e^(−½ k²) = 1/255, so k = √(2 ln(255 α)) σ (3σ at most) — not a
  // flat 3σ: a faint splat's quad shrinks (α 0.1: 2.3σ, 40 % less fill). Fill is what a real capture costs (G0).
  // (misc.w = 1: the flat 3σ, for the bench's before / after.)
  let k = select(clamp(sqrt(2.0 * log(255.0 * s.p.w)), 0.0, 3.0), 3.0, u.misc.w == 1u);
  if (k < 0.05) { return; }
  let r1 = select(min(k * sqrt(l1), 2048.0), 0.0, off); let r2 = select(min(k * sqrt(l2), 2048.0), 0.0, off);
  // (p0: the view depth — G2-2's coverage-weighted depth — less cmin.w (G2-3): a flat pane's eye stands 1 km back, and
  // the layer's half floats hold 1 000 m to ±0.5 m; the depth about its target keeps millimetres.)
  // G2-4: the base colour (0.5 + SH_C0 · DC, as the cache packed it) plus the bands toward this eye, clamped as the
  // trainer's rasteriser clamps — only for a splat on screen (an off-screen one in a kept order draws nothing).
  var col = s.col;
  if (u.shi.x > 0u && u.shi.z == 1u && !off) {
    let k4 = unpack4x8unorm(s.col);
    col = pack4x8unorm(vec4<f32>(clamp(k4.rgb + sh_colour(gi, s.p.xyz), vec3<f32>(0.0), vec3<f32>(1.0)), k4.a));
  }
  // G4-1: the normal — the splat's shortest axis, turned to face the eye (its sign is free), into the world through the
  // model's 3×3 — and its BASE colour (no view-dependent shine: the albedo is estimated from it), for a relit scan.
  let nm = oct_dec(s.pad);
  let nw = normalize(am * select(-nm, nm, dot(nm, u.eye.xyz - s.p.xyz) >= 0.0));
  proj[i] = Proj(vec4<f32>(ndc, k), vec4<f32>(v1 * r1, vec2<f32>(-v1.y, v1.x) * r2), col, bitcast<u32>(z - u.cmin.w), pack2x16snorm(oct_enc(nw)), s.col);
  // FAR first: the key falls as the depth grows (culled = all ones, last).
  // 16 bits: LOG depth over 0.05–5 000 — a constant relative step (0.018 %: 0.9 mm at 5 m), where linear steps over a
  // fixed range flipped near splats' order (G0: 1.5 % of a capture's pixels moved by > 8 levels).
  if (u.misc.y == 1u) { keys[i] = 0xfffeu - u32(clamp(log2(z / 0.05) / 16.6096, 0.0, 1.0) * 65533.0); }
  else { keys[i] = 0xfffffffeu - bitcast<u32>(z); }
  atomicAdd(&args[1], 1u);
}
"#;

const SORT_WGSL: &str = r#"
struct SU { n: u32, shift: u32, nblocks: u32, m: u32 };
@group(0) @binding(0) var<uniform> su: SU;
@group(0) @binding(1) var<storage, read> kin: array<u32>;
@group(0) @binding(2) var<storage, read> vin: array<u32>;
@group(0) @binding(3) var<storage, read_write> kout: array<u32>;
@group(0) @binding(4) var<storage, read_write> vout: array<u32>;
@group(0) @binding(5) var<storage, read_write> counts: array<u32>;
@group(0) @binding(6) var<storage, read_write> sums: array<u32>;

const PER: u32 = 8u;        // keys per thread, contiguous (the scatter's ranks follow the keys' order)
const BLOCK: u32 = 1024u;   // keys per workgroup (128 threads)
var<workgroup> hist: array<atomic<u32>, 16>;
var<workgroup> loc: array<u32, 2048>;   // [digit][thread]
var<workgroup> part: array<u32, 128>;

// Exclusive scan of one value per thread across the workgroup; the total is part[127] afterwards.
fn wg_scan(t: u32, v: u32) -> u32 {
  part[t] = v;
  workgroupBarrier();
  for (var o = 1u; o < 128u; o = o << 1u) {
    var x = 0u;
    if (t >= o) { x = part[t - o]; }
    workgroupBarrier();
    part[t] = part[t] + x;
    workgroupBarrier();
  }
  return part[t] - v;
}

@compute @workgroup_size(128)
fn cs_count(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_index) t: u32) {
  if (t < 16u) { atomicStore(&hist[t], 0u); }
  workgroupBarrier();
  let base = wid.x * BLOCK + t * PER;
  for (var j = 0u; j < PER; j++) {
    let i = base + j;
    if (i < su.n) { atomicAdd(&hist[(kin[i] >> su.shift) & 15u], 1u); }
  }
  workgroupBarrier();
  if (t < 16u) { counts[t * su.nblocks + wid.x] = atomicLoad(&hist[t]); }
}

@compute @workgroup_size(128)
fn cs_scan_local(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_index) t: u32) {
  let base = wid.x * BLOCK + t * PER;
  var v: array<u32, 8>;
  var s = 0u;
  for (var j = 0u; j < PER; j++) {
    let i = base + j;
    var x = 0u;
    if (i < su.m) { x = counts[i]; }
    v[j] = x; s += x;
  }
  var p = wg_scan(t, s);
  for (var j = 0u; j < PER; j++) {
    let i = base + j;
    if (i < su.m) { counts[i] = p; }
    p += v[j];
  }
  if (t == 127u) { sums[wid.x] = part[127]; }
}

@compute @workgroup_size(128)
fn cs_scan_sums(@builtin(local_invocation_index) t: u32) {
  let n = (su.m + BLOCK - 1u) / BLOCK;
  let k = (n + 127u) / 128u;
  var s = 0u;
  for (var j = 0u; j < k; j++) { let i = t * k + j; if (i < n) { s += sums[i]; } }
  var p = wg_scan(t, s);
  for (var j = 0u; j < k; j++) { let i = t * k + j; if (i < n) { let x = sums[i]; sums[i] = p; p += x; } }
}

@compute @workgroup_size(128)
fn cs_scatter(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_index) t: u32) {
  let blk = wid.x;
  let base = blk * BLOCK + t * PER;
  var c: array<u32, 16>;
  var dg: array<u32, 8>;
  for (var j = 0u; j < PER; j++) {
    let i = base + j;
    var d = 16u;
    if (i < su.n) { d = (kin[i] >> su.shift) & 15u; c[d] += 1u; }
    dg[j] = d;
  }
  for (var b = 0u; b < 16u; b++) { loc[b * 128u + t] = c[b]; }
  workgroupBarrier();
  // Bin-major exclusive scan of loc: [d][t] then holds the block's keys of a smaller digit + digit d's in threads < t.
  var s = 0u;
  for (var k = 0u; k < 16u; k++) { s += loc[t * 16u + k]; }
  var p = wg_scan(t, s);
  for (var k = 0u; k < 16u; k++) { let x = loc[t * 16u + k]; loc[t * 16u + k] = p; p += x; }
  workgroupBarrier();
  var seen: array<u32, 16>;
  for (var j = 0u; j < PER; j++) {
    let d = dg[j];
    if (d < 16u) {
      let i = base + j;
      let rank = loc[d * 128u + t] - loc[d * 128u] + seen[d];
      seen[d] += 1u;
      let ci = d * su.nblocks + blk;
      let dst = counts[ci] + sums[ci / BLOCK] + rank;
      kout[dst] = kin[i];
      vout[dst] = vin[i];
    }
  }
}
"#;

const DRAW_WGSL: &str = r#"
struct Proj { ndc: vec4<f32>, ax: vec4<f32>, col: u32, p0: u32, p1: u32, p2: u32 };
struct U { view: mat4x4<f32>, proj: mat4x4<f32>, model: mat4x4<f32>, vp: vec4<f32>, misc: vec4<u32>, cmin: vec4<f32>, cmax: vec4<f32>, eye: vec4<f32>, shi: vec4<u32>, look: vec4<f32> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> proj: array<Proj>;
@group(0) @binding(2) var<storage, read> order: array<u32>;
struct VO { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32>, @location(1) col: vec4<f32>, @location(2) k: f32, @location(3) @interpolate(flat) z: f32,
  @location(4) @interpolate(flat) n: vec3<f32>, @location(5) @interpolate(flat) base: vec3<f32> };
fn oct_dec2(e: vec2<f32>) -> vec3<f32> {
  var n = vec3<f32>(e, 1.0 - abs(e.x) - abs(e.y));
  let t = max(-n.z, 0.0);
  n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0);
  return normalize(n);
}
fn lin(c: vec3<f32>) -> vec3<f32> {
  return select(pow((c + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045));
}
@vertex
fn vs_splat(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let p = proj[order[ii]];
  let c = vec2<f32>(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0;
  let off = (c.x * p.ax.xy + c.y * p.ax.zw) * 2.0 / u.vp.xy;
  var o: VO;
  o.pos = vec4<f32>(p.ndc.xy + off, p.ndc.z, 1.0);
  o.uv = c;
  o.k = p.ndc.w;
  o.z = bitcast<f32>(p.p0);
  let k = unpack4x8unorm(p.col);
  // G2-1: misc.z = 1 — DISPLAY space: the capture's own sRGB values, blended as its trainer blended them (the splat
  // layer, linearised once when it is laid over the frame); 0 — linear light straight into the HDR target (G0).
  o.col = vec4<f32>(select(lin(k.rgb), k.rgb, u.misc.z == 1u), k.a);
  // G4-1: a RELIT scan keeps `house` of its captured light — scaled in linear light (the layer is display-space values,
  // linearised when it is laid over: × house^(1/2.2) here is ≈ × house there) — and carries its normal and base colour.
  if (u.look.z > 0.5) { o.col = vec4<f32>(o.col.rgb * pow(u.look.x, 1.0 / 2.2), o.col.a); }
  o.n = oct_dec2(unpack2x16snorm(p.p1));
  o.base = unpack4x8unorm(p.p2).rgb;
  return o;
}
fn shade(i: VO) -> vec4<f32> {
  // The quad spans kσ (G2-1): exp(-½ (k r)²).
  let r2 = dot(i.uv, i.uv);
  if (r2 > 1.0) { discard; }
  let a = i.col.a * exp(-0.5 * i.k * i.k * r2);
  if (a < 1.0 / 255.0) { discard; }
  return vec4<f32>(i.col.rgb * a, a);
}
@fragment
fn fs_splat(i: VO) -> @location(0) vec4<f32> { return shade(i); }
// G2-2: and the view depth, premultiplied the same way into a second target — blended "over" back to front, it sums
// z·αᵢ·Tᵢ: each splat's depth weighted by what it shows, so ÷ coverage is the depth the pixel's colour came from.
struct FO2 { @location(0) c: vec4<f32>, @location(1) z: vec4<f32> };
@fragment
fn fs_splat_d(i: VO) -> FO2 {
  let c = shade(i);
  return FO2(c, vec4<f32>(i.z * c.a, c.a, 0.0, 0.0));
}
// G4-1: and, for the Rendered look's lighting, two more targets blended the same way — the ALBEDO (linear: the base
// colour ÷ the capture's albedo scale × the model's exposure, at most 1) and the NORMAL, each premultiplied, so a pixel's
// albedo and normal are those of what it shows. A scan as captured writes nothing there (alpha 0: the blend keeps them).
// (G4-2: no coverage-weighted depth here — a relit frame's surfaces sit at the picked depth; four targets, not five:
// the splat pass is fill-bound, and the fifth cost 2 ms at 4K on the atelier.)
struct FO4 { @location(0) c: vec4<f32>, @location(1) alb: vec4<f32>, @location(2) nrm: vec4<f32>, @location(3) zmin: vec4<f32> };
@fragment
fn fs_splat_r(i: VO) -> FO4 {
  let c = shade(i);
  let r = select(0.0, c.a, u.look.z > 0.5);
  // (Each target's ALPHA is the coverage — it weights that target's own "over" blend: anything else there blends the
  // normals wrongly. The depth target is (Σ z w, Σ w) and the picked one (depth, roughness), two half floats each: five
  // targets fit the 32 bytes a sample WebGPU allows (an RGBA8 target counts 8) only so.)
  // (8-bit targets — RELIT_FORMAT: the normal as n · ½ + ½, premultiplied; decoded with the albedo target's coverage.)
  // (G4-2: the depth target's free blue channel carries the model's ROUGHNESS, premultiplied by the relit coverage.)
  // (G4-2: the PICKED depth — a MIN-blended target: the nearest splat that is substantial here (≥ 30 % opaque at this
  // pixel). A relit pixel is lit at it, not at the coverage-weighted depth: at a near edge over the room behind, that
  // average is a point in MID-AIR between them — nearer the heads, it lit up as a bright rim round every edge.)
  return FO4(c, vec4<f32>(min(lin(i.base) * u.look.y, vec3<f32>(1.0)) * r, r), vec4<f32>((i.n * 0.5 + 0.5) * r, r), vec4<f32>(select(vec2<f32>(65504.0), vec2<f32>(i.z, u.look.w), r >= 0.3), 0.0, 0.0));
}
"#;

// G2-1 — THE SPLAT LAYER laid over the frame. Splats blend with each other in DISPLAY space (sRGB values, premultiplied —
// how every trainer composited them while it fitted their colours and opacities; blended in linear light instead, a
// capture comes out washed out: the truck's tyres grey, its paint pale — 13 levels off on average, G2-1's bench). The layer
// is linearised ONCE per pixel here — its colour un-premultiplied, made linear, re-premultiplied — and laid "over" the
// lit meshes, so only the scan's edge against a mesh blends in linear light.
const LAYER_WGSL: &str = r#"
@group(0) @binding(0) var layer: texture_2d<f32>;
@group(0) @binding(1) var zacc: texture_2d<f32>;
// The panes of the frame (G2-3: one, or the four views): each one's rect (x, y, w, h in the target's pixels), its
// projection's depth terms (column-major [10], [14], [11], [15]: NDC depth = (p22 · −z + p32) / (p23 · −z + p33) — a
// perspective's or an orthographic's) and the depth offset its splats were written less of (cmin.w in PROJECT_WGSL).
struct Panes { n: vec4<u32>, r: array<vec4<f32>, 4>, p: array<vec4<f32>, 4>, o: array<vec4<f32>, 4> };
@group(0) @binding(2) var<uniform> pz: Panes;
// G4-1: a relit scan's albedo and normal (fs_splat_r), premultiplied.
@group(0) @binding(3) var alb: texture_2d<f32>;
@group(0) @binding(4) var nrm: texture_2d<f32>;
// G4-2: the relit FRINGE (FRINGE_WGSL) — the light of a relit scan's soft edges and wisps, premultiplied, added over.
@group(0) @binding(5) var fringe: texture_2d<f32>;
// G4-2: the picked depth (fs_splat_r's 5th target): the nearest substantial splat at the pixel.
@group(0) @binding(6) var zmin: texture_2d<f32>;
// Where the consolidation hands the pixel to the LIGHTING: the scan covers half of it, most of that relit.
fn relit_at(px: vec2<i32>, a: f32) -> bool { return a >= 0.5 && textureLoad(alb, px, 0).a > 0.5 * a; }
// A relit scan's roughness (G4-2: its model's, from Shine — the depth target's blue channel) is written as 2 + it in
// GB1.w (the SCAN marker the AO skips; the lighting reads it back — view3d.rs gb_rough).
// The pixel's blended normal (stored n · ½ + ½ premultiplied: Σ (n/2 + 1/2) w = Σ n w / 2 + coverage / 2).
fn scan_normal(px: vec2<i32>) -> vec3<f32> { let c = textureLoad(alb, px, 0).a; return 2.0 * textureLoad(nrm, px, 0).xyz - vec3<f32>(c); }
// The NDC depth of the scan's coverage-weighted depth at a pixel, through the projection of the pane it lies in.
fn ndc_at(fc: vec2<f32>, za: vec4<f32>, near: f32) -> f32 {
  var k = 0u;
  for (var i = 1u; i < pz.n.x; i++) { let r = pz.r[i]; if (all(fc >= r.xy) && all(fc < r.xy + r.zw)) { k = i; } }
  let z = max((za.r / max(za.g, 1e-6) + pz.o[k].x) * near, 0.05);
  let p = pz.p[k];
  return clamp((p.x * -z + p.y) / (p.z * -z + p.w), 0.0, 1.0);
}
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);
}
fn lin(c: vec3<f32>) -> vec3<f32> {
  return select(pow((c + 0.055) / 1.055, vec3<f32>(2.4)), c / 12.92, c <= vec3<f32>(0.04045));
}
@fragment fn fs_layer(@builtin(position) fc: vec4<f32>) -> @location(0) vec4<f32> {
  let l = textureLoad(layer, vec2<i32>(fc.xy), 0);
  if (l.a < 1.0 / 1024.0) { discard; }
  // G4-1: a pixel the consolidation gave to the lighting is lit already (its captured × house is its emission there).
  if (relit_at(vec2<i32>(fc.xy), l.a)) { discard; }
  let a = min(l.a, 1.0);
  return vec4<f32>(lin(max(l.rgb / l.a, vec3<f32>(0.0))) * a + textureLoad(fringe, vec2<i32>(fc.xy), 0).rgb, a);
}
// G2-2 — DEPTH CONSOLIDATION: where the scan covers at least half a pixel, its depth (coverage-weighted, so the surface
// the colour came from — a floater in front weighs what it shows) becomes the frame's: the haze then marches to the scan,
// not past it to the sky; the LEDs, lines and glass drawn after are hidden behind a scanned wall; the motion vectors
// (DLSS) move the scan with the camera. GB1 gets the SCAN marker (no normal, w = 2): the screen-space AO leaves it alone
// (a capture's light already holds its own occlusion — darkening it again doubled every corner).
struct CO { @builtin(frag_depth) d: f32, @location(0) n: vec4<f32> };
// G4-1 — A RELIT SCAN IS A SURFACE: where it covers half the pixel, mostly relit, GB1 gets its normal (w = 2 + roughness:
// the scan marker), and `fs_consolidate_relit` writes the rest of a surface — its albedo into GB0 (metalness 0), its
// captured colour × house into GB2 as EMISSION with house / 2 as GB2's alpha (the occlusion term: the room fill lights a
// scan × (1 − house) — the capture already holds its room's light, and at house 1 the fill would light it twice), and GB3
// zero (no transmission). The lighting pass then lights it as any surface: albedo × every head, gobo, projector, screen,
// the HDRI, traced shadows, + the emission. As captured: GB1 = the marker alone (no normal; w 3 = roughness 1) and
// GB0 / GB2 / GB3 untouched (the second pass discards) — the layer is laid over the frame there, as G2.
@fragment fn fs_consolidate(@builtin(position) fc: vec4<f32>) -> CO {
  let px = vec2<i32>(fc.xy);
  let a = textureLoad(layer, px, 0).a;
  if (a < 0.5) { discard; }
  var o: CO;
  // (pz.n.w = 1: a RELIT frame — the splat pass wrote the picked depth, not the coverage-weighted one: every pixel's
  // depth is its nearest substantial splat's; a pixel with none is not made solid.)
  if (pz.n.w == 1u) {
    let zp = textureLoad(zmin, px, 0).r;
    if (zp >= 60000.0) { discard; }
    o.d = ndc_at(fc.xy, vec4<f32>(zp, 1.0, 0.0, 0.0), 1.0);
  } else {
    o.d = ndc_at(fc.xy, textureLoad(zacc, px, 0), 1.0);
  }
  o.n = vec4<f32>(0.0, 0.0, 0.0, 3.0);
  if (relit_at(px, a)) {
    // A relit surface sits at its PICKED depth (the lighting places it there) — where one splat was substantial.
    let zp = textureLoad(zmin, px, 0).r;
    if (zp < 60000.0) { o.d = ndc_at(fc.xy, vec4<f32>(zp, 1.0, 0.0, 0.0), 1.0); }
    let nr = scan_normal(px);
    // G4-2: the roughness its models were given (Shine on the card), coverage-weighted.
    // (The nearest substantial splat's roughness — its model's Shine — from the picked target's green.)
    let zr = textureLoad(zmin, px, 0).g;
    let rough = select(0.8, clamp(zr, 0.05, 1.0), zr < 60000.0);
    o.n = vec4<f32>(select(vec3<f32>(0.0, 1.0, 0.0), normalize(nr), dot(nr, nr) > 1e-12), 2.0 + rough);
  }
  return o;
}
struct CR { @location(0) g0: vec4<f32>, @location(1) g2: vec4<f32>, @location(2) g3: vec4<f32> };
@fragment fn fs_consolidate_relit(@builtin(position) fc: vec4<f32>) -> CR {
  let px = vec2<i32>(fc.xy);
  let l = textureLoad(layer, px, 0);
  if (!relit_at(px, l.a)) { discard; }
  let al = textureLoad(alb, px, 0);
  // (House: the frame's relit scans' — one value, set_house; per pixel it took a target the 32-byte limit has no room for.)
  let house = clamp(bitcast<f32>(pz.n.z), 0.0, 1.0);
  // (pz.n.y = 1, ARTLUX_VIEW3D_SPLAT_NORMALS=1: the normal shown as colour, unlit — the debug view of what the lighting gets.)
  if (pz.n.y == 1u) {
    let nr = normalize(scan_normal(px) + vec3<f32>(1e-9));
    return CR(vec4<f32>(0.0), vec4<f32>(lin(nr * 0.5 + 0.5), 0.0), vec4<f32>(0.0));
  }
  return CR(vec4<f32>(al.rgb / al.a, 0.0), vec4<f32>(lin(max(l.rgb / l.a, vec3<f32>(0.0))), 0.5 * house), vec4<f32>(0.0));
}
// G2-3 — THE FORWARD (MSAA) FRAME: Shaded and the four views. The layer is laid over the 4× frame with the scan's depth
// as the fragment's, tested per SAMPLE — a mesh in front keeps its anti-aliased edge (the layer was drawn against the
// farthest sample, so at an edge it holds the scan; the samples the mesh covers refuse it). The depth is pulled 0.2 %
// nearer: the layer's half-float depth must not lose the scan to the surface it was drawn against.
@fragment fn fs_layer_z(@builtin(position) fc: vec4<f32>) -> CO {
  let px = vec2<i32>(fc.xy);
  let l = textureLoad(layer, px, 0);
  if (l.a < 1.0 / 1024.0) { discard; }
  let a = min(l.a, 1.0);
  let za = textureLoad(zacc, px, 0);
  var o: CO;
  o.d = ndc_at(fc.xy, za, 0.998);
  o.n = vec4<f32>(lin(max(l.rgb / l.a, vec3<f32>(0.0))) * a, a);
  return o;
}
// And its depth into the 4× frame's where it covers half a pixel (as fs_consolidate), so what is drawn after — glass, LEDs,
// lines — is hidden behind it. The colour target is the frame's, not written.
@fragment fn fs_consolidate_z(@builtin(position) fc: vec4<f32>) -> CO {
  let px = vec2<i32>(fc.xy);
  if (textureLoad(layer, px, 0).a < 0.5) { discard; }
  var o: CO;
  o.d = ndc_at(fc.xy, textureLoad(zacc, px, 0), 1.0);
  o.n = vec4<f32>(0.0);
  return o;
}
"#;

// G4-2 — THE RELIT FRINGE: a pixel a relit scan covers less than half of (its soft edges, thin wisps) is not a surface
// the lighting saw. It takes the light of the nearest pixel that is (a ring at a time, out to FRINGE_R pixels): that
// pixel's IRRADIANCE — its lit colour less its emission (captured × house), ÷ its albedo — times this pixel's own albedo,
// × the relit coverage here. Without it a blacked-out scan's edges stayed at captured × house: dark outlines round
// everything the rig lit.
const FRINGE_WGSL: &str = r#"
@group(0) @binding(0) var layer: texture_2d<f32>;
@group(0) @binding(1) var alb: texture_2d<f32>;
@group(0) @binding(2) var lit: texture_2d<f32>;
@group(0) @binding(3) var gb0: texture_2d<f32>;
@group(0) @binding(4) var gb2: texture_2d<f32>;
@group(0) @binding(5) var zacc: texture_2d<f32>;
const FRINGE_R: i32 = 4;
const DEBUG_FRINGE: bool = false;
fn relit_at(px: vec2<i32>, a: f32) -> bool { return a >= 0.5 && textureLoad(alb, px, 0).a > 0.5 * a; }
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fs_fringe(@builtin(position) fc: vec4<f32>) -> @location(0) vec4<f32> {
  let px = vec2<i32>(fc.xy);
  let al = textureLoad(alb, px, 0);
  if (al.a < 1.0 / 255.0 || relit_at(px, textureLoad(layer, px, 0).a)) { discard; }
  let hi = vec2<i32>(textureDimensions(layer)) - 1;
  var e = vec3<f32>(0.0);
  var n = 0.0;
  for (var r = 1; r <= FRINGE_R && n == 0.0; r++) {
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        if (max(abs(dx), abs(dy)) != r) { continue; }
        let q = clamp(px + vec2<i32>(dx, dy), vec2<i32>(0), hi);
        if (!relit_at(q, textureLoad(layer, q, 0).a)) { continue; }
        let a0 = max(textureLoad(gb0, q, 0).rgb, vec3<f32>(0.02));
        e += max(textureLoad(lit, q, 0).rgb - textureLoad(gb2, q, 0).rgb, vec3<f32>(0.0)) / a0;
        n += 1.0;
      }
    }
  }
  if (n == 0.0) { discard; }
  if (DEBUG_FRINGE) { return vec4<f32>(al.rgb / al.a, 0.0) * 2.0 + vec4<f32>(0.0, al.a * 4.0, 0.0, 0.0); }
  return vec4<f32>((al.rgb / al.a) * (e / n) * al.a, 0.0);
}
"#;

// G2-3: the 4× frame's depth to one sample a pixel — the FARTHEST of its samples, so the splats drawn against it reach
// every pixel a mesh does not cover whole (the over's per-sample test cuts them at the edge).
const RESOLVE_WGSL: &str = r#"
@group(0) @binding(0) var msd: texture_depth_multisampled_2d;
@vertex fn vs_full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fs_resolve(@builtin(position) fc: vec4<f32>) -> @builtin(frag_depth) f32 {
  let px = vec2<i32>(fc.xy);
  var z = 0.0;
  for (var s = 0; s < i32(textureNumSamples(msd)); s++) { z = max(z, textureLoad(msd, px, s)); }
  return z;
}
"#;

/// G2-1: the display-space splat layer (its target, sized to the frame) and the pass that lays it over the HDR frame.
pub struct SplatLayer { tex: Option<(wgpu::Texture, wgpu::TextureView, wgpu::BindGroup, u32, u32, wgpu::Texture, wgpu::TextureView)>, layout: wgpu::BindGroupLayout, pipe: wgpu::RenderPipeline,
    /// G2-2: the depth consolidation (into the G-buffer's depth + GB1) and its panes' uniform (G2-3: the four views).
    cons: Option<wgpu::RenderPipeline>, cons_r: Option<wgpu::RenderPipeline>, pz: wgpu::Buffer,
    /// G4-1: a relit scan's albedo and normal targets (made with the layer's, same size).
    rel: Option<(wgpu::Texture, wgpu::TextureView, wgpu::Texture, wgpu::TextureView)>,
    /// G4-2: the relit fringe's target, its pipeline and its bind group layout (FRINGE_WGSL).
    fr: Option<(wgpu::Texture, wgpu::TextureView)>, fr_pipe: wgpu::RenderPipeline, fr_layout: wgpu::BindGroupLayout,
    /// G4-2: the picked depth target (ZMIN_FORMAT, min-blended).
    zm: Option<(wgpu::Texture, wgpu::TextureView)>,
    /// G2-3: the forward (MSAA) frame's — see `with_msaa`.
    ms: Option<LayerMs> }
/// G2-3: the over and the consolidation into a 4× frame, and the depth resolve the splats are drawn against.
struct LayerMs { over: wgpu::RenderPipeline, cons: wgpu::RenderPipeline, resolve: wgpu::RenderPipeline, rlayout: wgpu::BindGroupLayout,
    depth: Option<(wgpu::TextureView, u32, u32)> }
/// The panes `SplatLayer::set_panes` takes at most (the four views).
pub const LAYER_PANES: usize = 4;
impl SplatLayer {
    /// `hdr`: the frame's format; `depth`: the depth attachment of the pass it is laid over in (not tested, not written).
    /// `gb1`: the G-buffer's normal target format — with `depth`, the consolidation pass writes the scan's depth there.
    pub fn new(d: &wgpu::Device, hdr: wgpu::TextureFormat, depth: Option<wgpu::TextureFormat>, gb1: Option<wgpu::TextureFormat>) -> SplatLayer {
        let tx = |binding| wgpu::BindGroupLayoutEntry { binding, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None };
        let layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("splat layer"), entries: &[tx(0), tx(1),
            wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
            tx(3), tx(4), tx(5), tx(6)] });
        let pz = d.create_buffer(&wgpu::BufferDescriptor { label: Some("splat layer panes"), size: 16 + 3 * 16 * LAYER_PANES as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat layer"), source: wgpu::ShaderSource::Wgsl(LAYER_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout)], immediate_size: 0 });
        let over = wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha, operation: wgpu::BlendOperation::Add };
        let pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("splat layer over"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs_layer"), compilation_options: Default::default(), targets: &[Some(wgpu::ColorTargetState {
                format: hdr, write_mask: wgpu::ColorWrites::ALL, blend: Some(wgpu::BlendState { color: over, alpha: over }) })] }),
            primitive: Default::default(),
            depth_stencil: depth.map(|format| wgpu::DepthStencilState { format, depth_write_enabled: Some(false), depth_compare: Some(wgpu::CompareFunction::Always), stencil: Default::default(), bias: Default::default() }),
            multisample: Default::default(), multiview_mask: None, cache: None,
        });
        let cons = depth.zip(gb1).map(|(df, gf)| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("splat depth consolidation"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs_consolidate"), compilation_options: Default::default(), targets: &[Some(wgpu::ColorTargetState {
                format: gf, write_mask: wgpu::ColorWrites::ALL, blend: None })] }),
            primitive: Default::default(),
            depth_stencil: Some(wgpu::DepthStencilState { format: df, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
            multisample: Default::default(), multiview_mask: None, cache: None,
        }));
        // G4-1: and a relit scan's GB0 / GB2 / GB3 (a pass of its own: no depth; captured pixels discarded, kept).
        let cons_r = gb1.map(|gf| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("splat relit consolidation"), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs_consolidate_relit"), compilation_options: Default::default(),
                targets: &[0, 1, 2].map(|_| Some(wgpu::ColorTargetState { format: gf, write_mask: wgpu::ColorWrites::ALL, blend: None })) }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        }));
        let fr_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("splat fringe"), entries: &[tx(0), tx(1), tx(2), tx(3), tx(4), tx(5)] });
        let fm = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat fringe"), source: wgpu::ShaderSource::Wgsl(FRINGE_WGSL.into()) });
        let fpl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&fr_layout)], immediate_size: 0 });
        let fr_pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("splat fringe"), layout: Some(&fpl),
            vertex: wgpu::VertexState { module: &fm, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &fm, entry_point: Some("fs_fringe"), compilation_options: Default::default(), targets: &[Some(LAYER_FORMAT.into())] }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        });
        SplatLayer { tex: None, layout, pipe, cons, cons_r, pz, rel: None, fr: None, fr_pipe, fr_layout, zm: None, ms: None }
    }
    /// G2-3: and into a forward frame of `samples` (its HDR colour, its depth): the over tested per sample (`over_ms`), the
    /// consolidation (`consolidate_ms`) and the resolve of its depth the splats are drawn against (`resolve_depth`).
    pub fn with_msaa(mut self, d: &wgpu::Device, hdr: wgpu::TextureFormat, depth: wgpu::TextureFormat, samples: u32) -> SplatLayer {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat layer"), source: wgpu::ShaderSource::Wgsl(LAYER_WGSL.into()) });
        let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&self.layout)], immediate_size: 0 });
        let over = wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha, operation: wgpu::BlendOperation::Add };
        let ms = wgpu::MultisampleState { count: samples, mask: !0, alpha_to_coverage_enabled: false };
        let mk = |label, entry, blend: Option<wgpu::BlendState>, write_mask, depth_write| d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(label), layout: Some(&pl),
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some(entry), compilation_options: Default::default(), targets: &[Some(wgpu::ColorTargetState { format: hdr, write_mask, blend })] }),
            primitive: Default::default(),
            depth_stencil: Some(wgpu::DepthStencilState { format: depth, depth_write_enabled: Some(depth_write), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
            multisample: ms, multiview_mask: None, cache: None,
        });
        let over_p = mk("splat layer over (msaa)", "fs_layer_z", Some(wgpu::BlendState { color: over, alpha: over }), wgpu::ColorWrites::ALL, false);
        let cons_p = mk("splat depth consolidation (msaa)", "fs_consolidate_z", None, wgpu::ColorWrites::empty(), true);
        let rlayout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("splat depth resolve"), entries: &[wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT,
            ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Depth, view_dimension: wgpu::TextureViewDimension::D2, multisampled: true }, count: None }] });
        let rm = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat depth resolve"), source: wgpu::ShaderSource::Wgsl(RESOLVE_WGSL.into()) });
        let rpl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&rlayout)], immediate_size: 0 });
        let resolve = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("splat depth resolve"), layout: Some(&rpl),
            vertex: wgpu::VertexState { module: &rm, entry_point: Some("vs_full"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &rm, entry_point: Some("fs_resolve"), compilation_options: Default::default(), targets: &[] }),
            primitive: Default::default(),
            depth_stencil: Some(wgpu::DepthStencilState { format: depth, depth_write_enabled: Some(true), depth_compare: Some(wgpu::CompareFunction::Always), stencil: Default::default(), bias: Default::default() }),
            multisample: Default::default(), multiview_mask: None, cache: None,
        });
        self.ms = Some(LayerMs { over: over_p, cons: cons_p, resolve, rlayout, depth: None });
        self
    }
    /// G2-2: this frame's projection (column-major, depth 0–1) — the consolidation turns view depth into its NDC depth.
    pub fn set_proj(&self, q: &wgpu::Queue, proj: &[f32; 16]) { self.set_panes(q, &[((0, 0, u32::MAX, u32::MAX), *proj, 0.0)]); }
    /// G2-3: the frame's panes — each one's rect in the target's pixels, its projection and the depth offset its splats were
    /// drawn with (`SplatGpu::set_camera_slot`'s `zoff`); a pixel takes the last pane that holds it, the first otherwise.
    pub fn set_panes(&self, q: &wgpu::Queue, panes: &[((u32, u32, u32, u32), [f32; 16], f32)]) {
        let n = panes.len().clamp(1, LAYER_PANES);
        let mut b: Vec<u8> = Vec::with_capacity(16 + 3 * 16 * LAYER_PANES);
        let ndbg = std::env::var("ARTLUX_VIEW3D_SPLAT_NORMALS").is_ok_and(|v| v == "1") as u32;
        for v in [n as u32, ndbg, 0, 0] { b.extend_from_slice(&v.to_le_bytes()); }
        let f = |b: &mut Vec<u8>, v: [f32; 4]| for x in v { b.extend_from_slice(&x.to_le_bytes()); };
        for k in 0..LAYER_PANES { let r = panes.get(k).map_or((0, 0, 0, 0), |p| p.0); f(&mut b, [r.0 as f32, r.1 as f32, r.2 as f32, r.3 as f32]); }
        for k in 0..LAYER_PANES { let p = panes.get(k).map_or([0.0; 16], |p| p.1); f(&mut b, [p[10], p[14], p[11], p[15]]); }
        for k in 0..LAYER_PANES { f(&mut b, [panes.get(k).map_or(0.0, |p| p.2), 0.0, 0.0, 0.0]); }
        q.write_buffer(&self.pz, 0, &b);
    }
    /// G2-3: the 4× frame's depth (`msd`, w × h) to one sample a pixel — the farthest — returned for the splats' pass.
    pub fn resolve_depth(&mut self, d: &wgpu::Device, enc: &mut wgpu::CommandEncoder, msd: &wgpu::TextureView, format: wgpu::TextureFormat, w: u32, h: u32) -> Option<&wgpu::TextureView> {
        let ms = self.ms.as_mut()?;
        if !ms.depth.as_ref().is_some_and(|t| t.1 == w && t.2 == h) {
            let t = d.create_texture(&wgpu::TextureDescriptor { label: Some("splat resolved depth"), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format, usage: wgpu::TextureUsages::RENDER_ATTACHMENT, view_formats: &[] });
            ms.depth = Some((t.create_view(&Default::default()), w, h));
        }
        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat depth resolve"), layout: &ms.rlayout, entries: &[wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(msd) }] });
        let view = &ms.depth.as_ref().expect("made above").0;
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("splat depth resolve"), color_attachments: &[],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }), stencil_ops: None }),
                ..Default::default() });
            pass.set_pipeline(&ms.resolve);
            pass.set_bind_group(0, &bind, &[]);
            pass.draw(0..3, 0..1);
        }
        Some(view)
    }
    /// G2-3: lay the layer over a 4× frame (a pass on its MSAA colour + depth, both loaded), tested per sample.
    pub fn over_ms(&self, pass: &mut wgpu::RenderPass<'_>) {
        let (Some(t), Some(ms)) = (&self.tex, &self.ms) else { return };
        pass.set_pipeline(&ms.over);
        pass.set_bind_group(0, &t.2, &[]);
        pass.draw(0..3, 0..1);
    }
    /// G2-3: and the scan's depth into it where it covers half a pixel.
    pub fn consolidate_ms(&self, pass: &mut wgpu::RenderPass<'_>) {
        let (Some(t), Some(ms)) = (&self.tex, &self.ms) else { return };
        pass.set_pipeline(&ms.cons);
        pass.set_bind_group(0, &t.2, &[]);
        pass.draw(0..3, 0..1);
    }
    /// G2-2: write the scan's depth into the frame's (a pass whose colour target is GB1 and depth the G-buffer's, both loaded).
    pub fn consolidate(&self, pass: &mut wgpu::RenderPass<'_>) {
        let (Some(t), Some(c)) = (&self.tex, &self.cons) else { return };
        pass.set_pipeline(c);
        pass.set_bind_group(0, &t.2, &[]);
        pass.draw(0..3, 0..1);
    }
    /// The layer's targets at `w` x `h` (made again when the size changes) — splats are drawn into them, cleared to 0: the
    /// colour (display space, premultiplied) and (G2-2) the depth weighted the same way.
    pub fn target(&mut self, d: &wgpu::Device, w: u32, h: u32) -> (&wgpu::TextureView, &wgpu::TextureView) {
        if !self.tex.as_ref().is_some_and(|t| t.3 == w && t.4 == h) {
            let mk = |label| d.create_texture(&wgpu::TextureDescriptor { label: Some(label), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: LAYER_FORMAT, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
            let ztex = d.create_texture(&wgpu::TextureDescriptor { label: Some("splat layer depth"), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: ZACC_FORMAT, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
            let tex = mk("splat layer");
            let (view, zview) = (tex.create_view(&Default::default()), ztex.create_view(&Default::default()));
            let mk8 = |label| d.create_texture(&wgpu::TextureDescriptor { label: Some(label), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: RELIT_FORMAT, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
            let (atex, ntex) = (mk8("splat layer albedo"), mk8("splat layer normal"));
            let (aview, nview) = (atex.create_view(&Default::default()), ntex.create_view(&Default::default()));
            let ftex = mk("splat fringe");
            let fview = ftex.create_view(&Default::default());
            let zmtex = d.create_texture(&wgpu::TextureDescriptor { label: Some("splat picked depth"), size: wgpu::Extent3d { width: w.max(1), height: h.max(1), depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: ZMIN_FORMAT, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
            let zmview = zmtex.create_view(&Default::default());
            let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat layer"), layout: &self.layout, entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&view) }, wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&zview) },
                wgpu::BindGroupEntry { binding: 2, resource: self.pz.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(&aview) }, wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::TextureView(&nview) },
                wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::TextureView(&fview) },
                wgpu::BindGroupEntry { binding: 6, resource: wgpu::BindingResource::TextureView(&zmview) }] });
            self.rel = Some((atex, aview, ntex, nview));
            self.fr = Some((ftex, fview));
            self.zm = Some((zmtex, zmview));
            self.tex = Some((tex, view, bind, w, h, ztex, zview));
        }
        let t = self.tex.as_ref().unwrap();
        (&t.1, &t.6)
    }
    /// G4-2: the relit FRINGE, after the lighting — `lit` the lighting's output, `gb0` / `gb2` the G-buffer's albedo and
    /// emission. Cleared every frame (a frame with nothing relit adds nothing over).
    pub fn fringe(&self, d: &wgpu::Device, enc: &mut wgpu::CommandEncoder, lit: &wgpu::TextureView, gb0: &wgpu::TextureView, gb2: &wgpu::TextureView) {
        let (Some(t), Some(r), Some(f)) = (&self.tex, &self.rel, &self.fr) else { return };
        fn tv(b: u32, v: &wgpu::TextureView) -> wgpu::BindGroupEntry<'_> { wgpu::BindGroupEntry { binding: b, resource: wgpu::BindingResource::TextureView(v) } }
        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat fringe"), layout: &self.fr_layout, entries: &[tv(0, &t.1), tv(1, &r.1), tv(2, lit), tv(3, gb0), tv(4, gb2), tv(5, &t.6)] });
        let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("splat fringe"),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &f.1, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } })],
            ..Default::default() });
        pass.set_pipeline(&self.fr_pipe);
        pass.set_bind_group(0, &bind, &[]);
        pass.draw(0..3, 0..1);
    }
    /// G4-1: a relit scan's surface into the G-buffer (a pass whose colour targets are GB0, GB2, GB3, loaded; no depth).
    pub fn consolidate_relit(&self, pass: &mut wgpu::RenderPass<'_>) {
        let (Some(t), Some(c)) = (&self.tex, &self.cons_r) else { return };
        pass.set_pipeline(c);
        pass.set_bind_group(0, &t.2, &[]);
        pass.draw(0..3, 0..1);
    }
    /// G4-2: the frame's relit scans' HOUSE (their largest) — the consolidation's emission and room-fill share.
    pub fn set_house(&self, q: &wgpu::Queue, house: f32) { q.write_buffer(&self.pz, 8, &house.to_le_bytes()); }
    /// G4-2: whether this frame's splat pass was the RELIT one (the picked depth, no coverage-weighted depth target).
    pub fn set_relit_frame(&self, q: &wgpu::Queue, on: bool) { q.write_buffer(&self.pz, 12, &(on as u32).to_le_bytes()); }
    /// G4-1: the relit scan's albedo and normal targets (after `target`) — the deferred splat pass draws into all four.
    pub fn relit_targets(&self) -> Option<(&wgpu::TextureView, &wgpu::TextureView, &wgpu::TextureView)> { self.rel.as_ref().zip(self.zm.as_ref()).map(|(r, z)| (&r.1, &r.3, &z.1)) }
    /// Lay the layer over the frame (in a pass on the HDR target).
    pub fn over(&self, pass: &mut wgpu::RenderPass<'_>) {
        let Some(t) = &self.tex else { return };
        pass.set_pipeline(&self.pipe);
        pass.set_bind_group(0, &t.2, &[]);
        pass.draw(0..3, 0..1);
    }
}
/// G4-1: a relit scan's albedo and normal targets — 8 bits a channel: the splat pass is FILL-bound, and two more
/// half-float targets cost 3.5 ms at 4K on the 8.6M atelier (as captured too); 8-bit ones half that.
pub const RELIT_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
/// G4-2: the picked depth and its splat's roughness (view metres, 0–1; cleared to 65 504 — none).
pub const ZMIN_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rg16Float;
/// G2-2 / G4-2: the coverage-weighted depth — (Σ z w, Σ w), two half floats.
pub const ZACC_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rg16Float;
/// The splat layer's format (the splats' draw pipeline targets it).
pub const LAYER_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;

/// What one frame of splats costs to prepare: the per-view state (projected splats, keys, the sort's scratch).
pub struct SplatGpu {
    /// The sort's capacity: the most splats one cut may hold (min(tree, budget)) — proj / keys / vals are this long.
    pub n: u32,
    /// G3-2: the splats in the whole tree, and the capture's own (its leaves).
    pub total: u32,
    pub leaves: u32,
    /// G3-2: the LOD tree; the budget (splats) this model's cut may use — set per frame by the caller, at most `n`; the
    /// cut's pixel threshold; `lod` false: always the leaves (ARTLUX_VIEW3D_SPLAT_LOD=0, the before / after).
    nodes: Vec<crate::splatlod::Node>,
    pub budget: std::cell::Cell<usize>,
    /// G4-1: the model's look this frame — [house, the albedo's scale (exposure ÷ albedo_k), relit 1 / captured 0, roughness].
    pub look: std::cell::Cell<[f32; 4]>,
    tau: f32,
    pub lod: bool,
    /// G3-2: each camera slot's cut — its segments staged (copied in by `use_camera`, as the camera is), its splat count,
    /// segment count and node list (a flat pane's kept order is keyed by it).
    segbuf: wgpu::Buffer,
    segstage: wgpu::Buffer,
    seg_stride: u64,
    slot_cut: std::cell::RefCell<Vec<(u32, u32, Vec<u32>)>>,
    /// G3-3: a streamed scan's page pool (None: read whole) and the two pooled buffers it writes pages into.
    pager: Option<std::cell::RefCell<Pager>>,
    splat_buf: wgpu::Buffer,
    sh_buf: wgpu::Buffer,
    /// G2-1: blend in DISPLAY space (sRGB values, as the capture's trainer did) — the caller's target is then a splat layer
    /// laid over the frame by `LAYER_WGSL`; false: linear light straight into the HDR target (G0's way, the bench's default).
    pub display: std::cell::Cell<bool>,
    keybits: KeyBits,
    /// G2-4: the SH bands this scene has (0 = none) and the u32 words a splat's take.
    sh_degree: u32,
    sh_words: u32,
    ubuf: wgpu::Buffer,
    /// G2-3: one camera per pane of the four views, copied into `ubuf` in the encoder before each pane's projection — a
    /// queue write would land before ALL of the frame's commands, so every pane would project with the last one's.
    ustage: wgpu::Buffer,
    /// G2-3: each flat pane's KEPT order (an orthographic pane's depends on its direction, the model's matrix and its crop
    /// only — `prepare_slot`): its sorted indices and their draw bind group, made the first time the pane draws.
    kept: std::cell::RefCell<Vec<Option<(wgpu::Buffer, wgpu::BindGroup, Vec<f32>)>>>,
    proj_buf: wgpu::Buffer,
    sort_u: wgpu::Buffer,
    args: wgpu::Buffer,
    keys_a: wgpu::Buffer,
    vals_a: wgpu::Buffer,
    keys_b: wgpu::Buffer,
    vals_b: wgpu::Buffer,
    nblocks: u32,
    proj_pipe: wgpu::ComputePipeline,
    proj_bind: wgpu::BindGroup,
    sort_pipes: [wgpu::ComputePipeline; 4],
    sort_binds: [wgpu::BindGroup; 2],
    draw_layout: wgpu::BindGroupLayout,
    draw_bind: wgpu::BindGroup,
    draw_module: wgpu::ShaderModule,
    draw_pl: wgpu::PipelineLayout,
}

const SORT_U_STRIDE: u64 = 256;
/// One camera's uniform (PROJECT_WGSL's U: three matrices, vp, misc, the crop, G2-4's eye + SH) and its slot's stride.
const CAM_BYTES: u64 = 304;
const CAM_STRIDE: u64 = 512;

/// G2-4: the eye of `view` in the coordinates of `model` (both column-major) — model⁻¹ · view⁻¹ · origin. The view is
/// rigid (its inverse is Rᵀ(−t)); the model any affine (its 3×3 inverted by cofactors).
fn model_eye(view: &[f32; 16], model: &[f32; 16]) -> [f32; 3] {
    let t = [view[12], view[13], view[14]];
    let w = [0, 1, 2].map(|i| -(view[i * 4] * t[0] + view[i * 4 + 1] * t[1] + view[i * 4 + 2] * t[2]));
    let m = |r: usize, c: usize| model[c * 4 + r] as f64;
    let p = [w[0] as f64 - m(0, 3), w[1] as f64 - m(1, 3), w[2] as f64 - m(2, 3)];
    let det = m(0, 0) * (m(1, 1) * m(2, 2) - m(1, 2) * m(2, 1)) - m(0, 1) * (m(1, 0) * m(2, 2) - m(1, 2) * m(2, 0)) + m(0, 2) * (m(1, 0) * m(2, 1) - m(1, 1) * m(2, 0));
    if det.abs() < 1e-20 { return w; }
    let inv = [
        [m(1, 1) * m(2, 2) - m(1, 2) * m(2, 1), m(0, 2) * m(2, 1) - m(0, 1) * m(2, 2), m(0, 1) * m(1, 2) - m(0, 2) * m(1, 1)],
        [m(1, 2) * m(2, 0) - m(1, 0) * m(2, 2), m(0, 0) * m(2, 2) - m(0, 2) * m(2, 0), m(0, 2) * m(1, 0) - m(0, 0) * m(1, 2)],
        [m(1, 0) * m(2, 1) - m(1, 1) * m(2, 0), m(0, 1) * m(2, 0) - m(0, 0) * m(2, 1), m(0, 0) * m(1, 1) - m(0, 1) * m(1, 0)]];
    [0, 1, 2].map(|r| ((inv[r][0] * p[0] + inv[r][1] * p[1] + inv[r][2] * p[2]) / det) as f32)
}
/// G3-2: `ARTLUX_VIEW3D_SPLAT_LOD=0` — no cut, the leaves always (the before / after; the test's proof that the cut is
/// what changed). `_BUDGET`: the most splats drawn per view (all scans together); `_TAU`: the pixels a merged voxel may
/// look before the cut refines it.
fn lod_on() -> bool { !std::env::var("ARTLUX_VIEW3D_SPLAT_LOD").is_ok_and(|v| v == "0") }
/// G3-4: the budget — the env variable when set (tests, benches), else the project's setting.
pub fn budget_or(setting: usize) -> usize { std::env::var("ARTLUX_VIEW3D_SPLAT_BUDGET").ok().and_then(|v| v.parse().ok()).unwrap_or(setting).max(crate::splatlod::PAGE) }
/// G3-4: the pools' memory in bytes — the env variable (MB) when set, else the project's setting (MB).
pub fn memory_or(setting_mb: u64) -> u64 { std::env::var("ARTLUX_VIEW3D_SPLAT_MEMORY").ok().and_then(|v| v.parse::<u64>().ok()).unwrap_or(setting_mb).max(64) << 20 }
pub fn budget_env() -> usize { std::env::var("ARTLUX_VIEW3D_SPLAT_BUDGET").ok().and_then(|v| v.parse().ok()).unwrap_or(DEFAULT_BUDGET).max(crate::splatlod::PAGE) }
fn tau_env() -> f32 { std::env::var("ARTLUX_VIEW3D_SPLAT_TAU").ok().and_then(|v| v.parse().ok()).unwrap_or(1.0) }
/// The default splat budget (G3-4 makes it a Rendering setting).
pub const DEFAULT_BUDGET: usize = 4_000_000;
/// `ARTLUX_VIEW3D_SPLAT_SH=0`: the base colour only (the before / after, and the test's proof that it measures SH).
fn sh_on() -> bool { !std::env::var("ARTLUX_VIEW3D_SPLAT_SH").is_ok_and(|v| v == "0") }

fn storage(binding: u32, read_only: bool, vis: wgpu::ShaderStages) -> wgpu::BindGroupLayoutEntry {
    wgpu::BindGroupLayoutEntry { binding, visibility: vis, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only }, has_dynamic_offset: false, min_binding_size: None }, count: None }
}

impl SplatGpu {
    /// The largest scene one buffer binding holds on this device.
    pub fn max_splats(d: &wgpu::Device) -> u64 { d.limits().max_storage_buffer_binding_size as u64 / SPLAT_BYTES.max(PROJ_BYTES) }

    /// A scene read whole (the bench, a capture file): every node uploaded (`new_src` with `SplatSrc::Mem`).
    pub fn new(d: &wgpu::Device, q: &wgpu::Queue, data: &SplatData, keybits: KeyBits, budget: usize) -> SplatGpu { Self::build(d, q, Err(data), keybits, budget, 0) }
    /// G3-3: a scan from its source — a streamed cache gets a PAGE POOL of at most `memory` bytes (its root uploaded now,
    /// the rest as cuts ask), anything else is uploaded whole. `budget`: the most splats a cut may hold (G3-2).
    pub fn new_src(d: &wgpu::Device, q: &wgpu::Queue, src: &SplatSrc, keybits: KeyBits, budget: usize, memory: u64) -> SplatGpu {
        match src { SplatSrc::Mem(data) => Self::build(d, q, Err(data), keybits, budget, 0), SplatSrc::File(f) => Self::build(d, q, Ok(f), keybits, budget, memory) }
    }
    fn build(d: &wgpu::Device, q: &wgpu::Queue, src: Result<&SplatFile, &SplatData>, keybits: KeyBits, budget: usize, memory: u64) -> SplatGpu {
        let page = crate::splatlod::PAGE as u64;
        let nodes: &[crate::splatlod::Node] = match src { Ok(f) => &f.nodes, Err(dt) => &dt.nodes };
        let total: u32 = nodes.iter().map(|n| n.count).sum::<u32>().max(match src { Err(dt) => dt.total() as u32, Ok(_) => 0 });
        let leaves: u32 = nodes.iter().filter(|n| n.children.is_empty()).map(|n| n.count).sum();
        let lod = nodes.len() > 1 && lod_on();
        let mk = |label: &'static str, size: u64, usage: wgpu::BufferUsages| d.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size: size.max(16), usage, mapped_at_creation: false });
        let st = wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::COPY_SRC;
        // The splats and their SH: the whole tree (read whole), or the pool's pages (streamed — G3-3).
        let (splats, shbuf, sh_deg, sh_words, pager, cap_pool);
        match src {
            Err(data) => {
                let sh = &data.sh;
                splats = mk("splats", total as u64 * SPLAT_BYTES, st);
                q.write_buffer(&splats, 0, &data.packed);
                // G2-4: the SH (a stub when the scene has none — the binding is always there).
                let sh_ok = sh.words > 0 && sh.bytes.len() as u64 >= total as u64 * sh.words as u64 * 4;
                shbuf = mk("splat sh", if sh_ok { sh.bytes.len() as u64 } else { 16 }, st);
                if sh_ok { q.write_buffer(&shbuf, 0, &sh.bytes); }
                (sh_deg, sh_words) = if sh_ok { (sh.degree.min(3), sh.words) } else { (0, 0) };
                pager = None;
                cap_pool = usize::MAX;
            }
            Ok(f) => {
                let words = f.shd.div_ceil(4) as u64;
                // The pool: what `memory` holds, never more than the tree, nor than one binding (G0: 1 GiB here).
                let bind = d.limits().max_storage_buffer_binding_size as u64;
                let per_page = page * (SPLAT_BYTES + words * 4);
                let mut pages = (memory / per_page).min(nodes.len() as u64).min(bind / (page * SPLAT_BYTES));
                if words > 0 { pages = pages.min(bind / (page * words * 4)); }
                let pages = pages.max(nodes.len().min(8) as u64) as u32;
                splats = mk("splat pool", pages as u64 * page * SPLAT_BYTES, st);
                shbuf = mk("splat sh pool", if words > 0 { pages as u64 * page * words * 4 } else { 16 }, st);
                (sh_deg, sh_words) = if words > 0 { (f.deg.min(3) as u32, words as u32) } else { (0, 0) };
                // The loader: one thread, its own file handle, node by node as asked.
                let (req, rx) = std::sync::mpsc::channel::<u32>();
                let (tx, done) = std::sync::mpsc::channel();
                let ff = f.dup();
                let _ = std::thread::Builder::new().name("splat pages".into()).spawn(move || {
                    let Ok(mut fh) = ff.reader() else { return };
                    while let Ok(i) = rx.recv() { if tx.send((i, ff.read_node(&mut fh, i))).is_err() { return; } }
                });
                let mut pg = Pager { page_of: vec![-1; nodes.len()], free: (0..pages).rev().collect(), last: vec![0; nodes.len()], inflight: vec![false; nodes.len()], n_inflight: 0,
                    frame: 1, wants: Vec::new(), kids: nodes.iter().map(|n| n.children.clone()).collect(), req, done, pages, uploaded: 0, evicted: 0 };
                // COARSE FIRST: the root now (one page) — the scan's first frame is the whole venue, merged.
                // (G9-1: read at open, on the load thread — a URL's root must not hold this frame.)
                let root = f.take_root().or_else(|| f.reader().and_then(|mut fh| f.read_node(&mut fh, 0)).ok());
                if let Some((g, h)) = root { upload_page(q, &splats, &shbuf, sh_words_of(f.shd), f.shd, &mut pg, 0, &g, &h); }
                // (A pool that holds the whole tree turns nothing over: no cap.)
                cap_pool = if pages as usize >= nodes.len() { usize::MAX } else { (pages as usize).saturating_sub(2) * page as usize * 3 / 4 };
                pager = Some(std::cell::RefCell::new(pg));
            }
        }
        // Without the cut the leaves are drawn whole: the capacity is theirs. A pool caps the cut at ¾ of its pages (the
        // rest turns over as the camera moves — a cut that needed every page would re-read the disk each frame).
        let n = if lod { (total as usize).min(budget.max(crate::splatlod::PAGE)).min(cap_pool.max(crate::splatlod::PAGE)) as u32 } else { leaves };
        // G3-2: the cut's segments, at most one per node.
        let seg_stride = (nodes.len().max(1) as u64 * 8).next_multiple_of(256);
        let segbuf = mk("splat cut", seg_stride, wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST);
        let segstage = mk("splat cuts", seg_stride * LAYER_PANES as u64, wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST);
        let proj = mk("splat proj", n as u64 * PROJ_BYTES, st);
        let (keys_a, vals_a, keys_b, vals_b) = (mk("splat keys a", n as u64 * 4, st), mk("splat vals a", n as u64 * 4, st), mk("splat keys b", n as u64 * 4, st), mk("splat vals b", n as u64 * 4, st));
        let nblocks = n.div_ceil(1024).max(1);
        let m = 16 * nblocks;
        let counts = mk("splat sort counts", m as u64 * 4, st);
        let sums = mk("splat sort sums", m.div_ceil(1024) as u64 * 4, st);
        let args = mk("splat draw args", 16, st | wgpu::BufferUsages::INDIRECT);
        let ubuf = mk("splat cam", CAM_STRIDE, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);
        let ustage = mk("splat cams", CAM_STRIDE * LAYER_PANES as u64, wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST);
        let sort_u = mk("splat sort pass", SORT_U_STRIDE * 8, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);
        let passes = keybits.passes();
        let mut su = vec![0u8; (SORT_U_STRIDE * 8) as usize];
        for p in 0..passes as usize {
            for (k, v) in [n, 4 * p as u32, nblocks, m].into_iter().enumerate() { su[p * SORT_U_STRIDE as usize + k * 4..][..4].copy_from_slice(&v.to_le_bytes()); }
        }
        q.write_buffer(&sort_u, 0, &su);

        let cs = wgpu::ShaderStages::COMPUTE;
        let uni = |binding: u32, dynamic: bool, vis: wgpu::ShaderStages| wgpu::BindGroupLayoutEntry { binding, visibility: vis, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: dynamic, min_binding_size: None }, count: None };
        let proj_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("splat project"), entries: &[
            uni(0, false, cs), storage(1, true, cs), storage(2, false, cs), storage(3, false, cs), storage(4, false, cs), storage(5, false, cs), storage(6, true, cs), storage(7, true, cs)] });
        let proj_module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat project"), source: wgpu::ShaderSource::Wgsl(PROJECT_WGSL.into()) });
        let proj_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&proj_layout)], immediate_size: 0 });
        let proj_pipe = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("splat project"), layout: Some(&proj_pl), module: &proj_module, entry_point: Some("cs_project"), compilation_options: Default::default(), cache: None });
        let proj_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat project"), layout: &proj_layout, entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: ubuf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 1, resource: splats.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 2, resource: proj.as_entire_binding() }, wgpu::BindGroupEntry { binding: 3, resource: keys_a.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 4, resource: vals_a.as_entire_binding() }, wgpu::BindGroupEntry { binding: 5, resource: args.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 6, resource: shbuf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 7, resource: segbuf.as_entire_binding() }] });

        let sort_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("splat sort"), entries: &[
            uni(0, true, cs), storage(1, true, cs), storage(2, true, cs), storage(3, false, cs), storage(4, false, cs), storage(5, false, cs), storage(6, false, cs)] });
        let sort_module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat sort"), source: wgpu::ShaderSource::Wgsl(SORT_WGSL.into()) });
        let sort_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&sort_layout)], immediate_size: 0 });
        let sort_pipes = ["cs_count", "cs_scan_local", "cs_scan_sums", "cs_scatter"].map(|e| d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some(e), layout: Some(&sort_pl), module: &sort_module, entry_point: Some(e), compilation_options: Default::default(), cache: None }));
        let ub = wgpu::BindingResource::Buffer(wgpu::BufferBinding { buffer: &sort_u, offset: 0, size: std::num::NonZeroU64::new(16) });
        let sort_bind = |ki: &wgpu::Buffer, vi: &wgpu::Buffer, ko: &wgpu::Buffer, vo: &wgpu::Buffer| d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat sort"), layout: &sort_layout, entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: ub.clone() }, wgpu::BindGroupEntry { binding: 1, resource: ki.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 2, resource: vi.as_entire_binding() }, wgpu::BindGroupEntry { binding: 3, resource: ko.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 4, resource: vo.as_entire_binding() }, wgpu::BindGroupEntry { binding: 5, resource: counts.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 6, resource: sums.as_entire_binding() }] });
        let sort_binds = [sort_bind(&keys_a, &vals_a, &keys_b, &vals_b), sort_bind(&keys_b, &vals_b, &keys_a, &vals_a)];

        let vf = wgpu::ShaderStages::VERTEX | wgpu::ShaderStages::FRAGMENT;
        let draw_layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("splat draw"), entries: &[
            uni(0, false, vf), storage(1, true, wgpu::ShaderStages::VERTEX), storage(2, true, wgpu::ShaderStages::VERTEX)] });
        let draw_module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("splat draw"), source: wgpu::ShaderSource::Wgsl(DRAW_WGSL.into()) });
        let draw_pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&draw_layout)], immediate_size: 0 });
        // After an even number of passes the sorted indices are back in A.
        let draw_bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat draw"), layout: &draw_layout, entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: ubuf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 1, resource: proj.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 2, resource: vals_a.as_entire_binding() }] });
        let first: Vec<u32> = if pager.is_some() { vec![0] } else { (0..nodes.len() as u32).filter(|&i| nodes[i as usize].children.is_empty()).collect() };
        let sg = SplatGpu { n, total, leaves, nodes: nodes.to_vec(), pager, splat_buf: splats, sh_buf: shbuf, budget: std::cell::Cell::new(n as usize), look: std::cell::Cell::new([1.0, 1.0, 0.0, 0.8]), tau: tau_env(), lod, segbuf, segstage, seg_stride,
            slot_cut: std::cell::RefCell::new(vec![(0, 0, Vec::new()); LAYER_PANES]), display: std::cell::Cell::new(false), keybits, sh_degree: sh_deg, sh_words, ubuf, ustage, kept: std::cell::RefCell::new((0..LAYER_PANES).map(|_| None).collect()), proj_buf: proj, sort_u, args, keys_a, vals_a, keys_b, vals_b, nblocks, proj_pipe, proj_bind, sort_pipes, sort_binds, draw_layout, draw_bind, draw_module, draw_pl };
        // Until a camera cuts it: the leaves, whole (the bench) — streamed, the root (all there is yet).
        sg.write_cut(q, None, &first);
        sg
    }

    /// A draw pipeline for a target format (premultiplied over, no depth write; `depth` tests against the meshes').
    /// `with_depth` (G2-2): a second target (LAYER_FORMAT) gets the coverage-weighted view depth (SplatLayer).
    /// `relit` (G4-1, with `with_depth`): two more LAYER_FORMAT targets, the albedo and the normal (fs_splat_r).
    pub fn draw_pipeline(&self, d: &wgpu::Device, format: wgpu::TextureFormat, depth: Option<wgpu::TextureFormat>, with_depth: bool) -> wgpu::RenderPipeline { self.draw_pipeline_r(d, format, depth, with_depth, false) }
    pub fn draw_pipeline_r(&self, d: &wgpu::Device, format: wgpu::TextureFormat, depth: Option<wgpu::TextureFormat>, with_depth: bool, relit: bool) -> wgpu::RenderPipeline {
        let _ = &self.draw_layout;
        let over = wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha, operation: wgpu::BlendOperation::Add };
        let target = |format| Some(wgpu::ColorTargetState { format, write_mask: wgpu::ColorWrites::ALL, blend: Some(wgpu::BlendState { color: over, alpha: over }) });
        let min = wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Min };
        let zmin = Some(wgpu::ColorTargetState { format: ZMIN_FORMAT, write_mask: wgpu::ColorWrites::RED | wgpu::ColorWrites::GREEN, blend: Some(wgpu::BlendState { color: min, alpha: min }) });
        let targets = match (with_depth, relit) { (true, true) => vec![target(format), target(RELIT_FORMAT), target(RELIT_FORMAT), zmin], (true, false) => vec![target(format), target(ZACC_FORMAT)], _ => vec![target(format)] };
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("splats"), layout: Some(&self.draw_pl),
            vertex: wgpu::VertexState { module: &self.draw_module, entry_point: Some("vs_splat"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module: &self.draw_module, entry_point: Some(match (with_depth, relit) { (true, true) => "fs_splat_r", (true, false) => "fs_splat_d", _ => "fs_splat" }), compilation_options: Default::default(), targets: &targets }),
            primitive: wgpu::PrimitiveState { topology: wgpu::PrimitiveTopology::TriangleStrip, ..Default::default() },
            depth_stencil: depth.map(|format| wgpu::DepthStencilState { format, depth_write_enabled: Some(false), depth_compare: Some(wgpu::CompareFunction::LessEqual), stencil: Default::default(), bias: Default::default() }),
            multisample: Default::default(), multiview_mask: None, cache: None,
        })
    }

    /// This frame's camera: `view` and `proj` column-major (proj: depth 0–1), the model's matrix, the target `w` × `h`.
    pub fn set_camera(&self, q: &wgpu::Queue, view: &[f32; 16], proj: &[f32; 16], model: &[f32; 16], crop: Option<([f32; 3], [f32; 3])>, w: u32, h: u32) {
        self.cut_for(q, None, view, proj, model, crop, w, h);
        q.write_buffer(&self.ubuf, 0, &self.camera_bytes(view, proj, model, crop, w, h, 0.0, 0));
    }
    /// G3-2: this camera's cut (splatlod::cut) written to slot `slot` (None: straight to the bound table, for `set_camera`).
    #[allow(clippy::too_many_arguments)]
    fn cut_for(&self, q: &wgpu::Queue, slot: Option<usize>, view: &[f32; 16], proj: &[f32; 16], model: &[f32; 16], crop: Option<([f32; 3], [f32; 3])>, w: u32, h: u32) {
        if !self.lod { return; }
        let v = crate::splatlod::CutView { view, proj, model, crop, w, h, eye: model_eye(view, model) };
        let budget = self.budget.get().min(self.n as usize);
        let cut = match &self.pager {
            None => crate::splatlod::cut(&self.nodes, &v, budget, self.tau),
            Some(pg) => {
                // G3-3: over what is loaded; what it would refine into is asked for, and what it used is kept.
                let mut pg = pg.borrow_mut();
                let (mut wants, mut touched) = (Vec::new(), Vec::new());
                let c = { let po = &pg.page_of; crate::splatlod::cut_resident(&self.nodes, &v, budget, self.tau, |i| po[i as usize] >= 0, &mut wants, &mut touched) };
                let f = pg.frame;
                for &i in c.iter().chain(&touched) { pg.last[i as usize] = f; }
                pg.wants.extend(wants);
                c
            }
        };
        self.write_cut(q, slot, &cut);
    }
    /// The nodes `cut` as segments (by start; runs of nodes stored back to back are one segment) into slot `slot`.
    fn write_cut(&self, q: &wgpu::Queue, slot: Option<usize>, cut: &[u32]) {
        let mut ns: Vec<u32> = cut.to_vec();
        ns.sort_unstable_by_key(|&i| self.nodes[i as usize].start);
        let mut segs: Vec<[u32; 2]> = Vec::with_capacity(ns.len());
        let mut count = 0u32;
        // G3-3: a streamed node's splats are where its PAGE is (the cut holds resident nodes only).
        let pg = self.pager.as_ref().map(|p| p.borrow());
        let start = |i: u32| match &pg { Some(p) => p.page_of[i as usize].max(0) as u32 * crate::splatlod::PAGE as u32, None => self.nodes[i as usize].start };
        let ns: Vec<u32> = match &pg { Some(p) => { let mut v: Vec<u32> = ns.into_iter().filter(|&i| p.page_of[i as usize] >= 0).collect(); v.sort_unstable_by_key(|&i| p.page_of[i as usize]); v } None => ns };
        for &i in &ns {
            let nd = &self.nodes[i as usize];
            if nd.count == 0 { continue; }
            let st0 = start(i);
            match segs.last() { Some(&[st, off]) if st + (count - off) == st0 => {}, _ => segs.push([st0, count]) }
            count += nd.count;
        }
        drop(pg);
        let count = count.min(self.n);
        let bytes: Vec<u8> = segs.iter().flat_map(|s| s.iter().flat_map(|v| v.to_le_bytes())).collect();
        let k = slot.unwrap_or(0).min(LAYER_PANES - 1);
        match slot { Some(k) => { if !bytes.is_empty() { q.write_buffer(&self.segstage, self.seg_stride * k as u64, &bytes); } }, None => { if !bytes.is_empty() { q.write_buffer(&self.segbuf, 0, &bytes); } } }
        self.slot_cut.borrow_mut()[k] = (count, segs.len() as u32, ns);
    }
    /// G3-2: the splats slot `slot`'s cut holds (what the projection walks) — the stats' `splat.cut`.
    pub fn cut_count(&self, slot: usize) -> u32 { self.slot_cut.borrow()[slot.min(LAYER_PANES - 1)].0 }

    /// G3-3: once a frame, BEFORE its cameras — the pages the loader has read go up (UPLOADS_PER_FRAME at most), and the
    /// last frame's cuts' wants (biggest-looking first) are asked for (MAX_INFLIGHT reads at most). A read scene: nothing.
    pub fn stream(&self, q: &wgpu::Queue) {
        let Some(pg) = &self.pager else { return };
        let mut pg = pg.borrow_mut();
        pg.frame += 1;
        let shd = (self.sh_words as usize * 4).min(crate::splatio::sh_dim(self.sh_degree as u8) * 3);
        for _ in 0..UPLOADS_PER_FRAME {
            let Ok((i, r)) = pg.done.try_recv() else { break };
            pg.inflight[i as usize] = false;
            pg.n_inflight -= 1;
            let Ok((g, h)) = r else { continue };
            if pg.page_of[i as usize] >= 0 { continue; }
            if !upload_page(q, &self.splat_buf, &self.sh_buf, self.sh_words as usize, shd, &mut pg, i, &g, &h) { break; }
        }
        let mut wants = std::mem::take(&mut pg.wants);
        wants.sort_by(|a, b| b.0.total_cmp(&a.0));
        // Never ask for more than there are pages to put them in (free, or evictable now) — a read with nowhere to go
        // would be read again next frame, and again.
        let room = pg.free.len() + pg.evictable() - pg.n_inflight.min(pg.free.len() + pg.evictable());
        let mut asked = 0;
        for (_, i) in wants {
            if pg.n_inflight >= MAX_INFLIGHT || asked >= room { break; }
            if pg.page_of[i as usize] >= 0 || pg.inflight[i as usize] { continue; }
            if pg.req.send(i).is_err() { break; }
            pg.inflight[i as usize] = true;
            pg.n_inflight += 1;
            asked += 1;
        }
    }
    /// G3-3: the pool's state — (pages in use, pages, reads in flight, splats uploaded, pages evicted); None: read whole.
    pub fn pool(&self) -> Option<(u32, u32, usize, u64, u64)> {
        self.pager.as_ref().map(|p| { let p = p.borrow(); (p.pages - p.free.len() as u32, p.pages, p.n_inflight, p.uploaded, p.evicted) })
    }
    /// G2-3: pane `slot`'s camera (as `set_camera`), made current in the encoder by `use_camera(slot)`. `zoff`: subtracted
    /// from the view depth the layer keeps (a flat pane's eye is STANDOFF back) — `SplatLayer::set_panes` adds it back.
    pub fn set_camera_slot(&self, q: &wgpu::Queue, slot: usize, view: &[f32; 16], proj: &[f32; 16], model: &[f32; 16], crop: Option<([f32; 3], [f32; 3])>, w: u32, h: u32, zoff: f32) {
        let k = slot.min(LAYER_PANES - 1);
        self.cut_for(q, Some(k), view, proj, model, crop, w, h);
        q.write_buffer(&self.ustage, CAM_STRIDE * k as u64, &self.camera_bytes(view, proj, model, crop, w, h, zoff, k));
    }
    pub fn use_camera(&self, enc: &mut wgpu::CommandEncoder, slot: usize) {
        let k = slot.min(LAYER_PANES - 1);
        enc.copy_buffer_to_buffer(&self.ustage, CAM_STRIDE * k as u64, &self.ubuf, 0, CAM_BYTES);
        // G3-2: and its cut (a slot without a camera's cut yet holds the leaves the constructor wrote to slot 0's table).
        if self.lod { enc.copy_buffer_to_buffer(&self.segstage, self.seg_stride * k as u64, &self.segbuf, 0, self.seg_stride); }
    }
    #[allow(clippy::too_many_arguments)]
    fn camera_bytes(&self, view: &[f32; 16], proj: &[f32; 16], model: &[f32; 16], crop: Option<([f32; 3], [f32; 3])>, w: u32, h: u32, zoff: f32, slot: usize) -> Vec<u8> {
        let (count, nseg) = { let c = self.slot_cut.borrow(); let k = if self.lod { slot } else { 0 }; (c[k].0, c[k].1) };
        let mut b = Vec::with_capacity(CAM_BYTES as usize);
        for v in view.iter().chain(proj.iter()).chain(model.iter()) { b.extend_from_slice(&v.to_le_bytes()); }
        for v in [w as f32, h as f32, proj[0] * w as f32 * 0.5, proj[5] * h as f32 * 0.5] { b.extend_from_slice(&v.to_le_bytes()); }
        for v in [count, (self.keybits == KeyBits::Sixteen) as u32, self.display.get() as u32, std::env::var("ARTLUX_SPLAT_FLAT3").is_ok_and(|v| v == "1") as u32] { b.extend_from_slice(&v.to_le_bytes()); }
        let (lo, hi, on) = crop.map_or(([0.0; 3], [0.0; 3], 0.0), |(a, c)| (a, c, 1.0));
        for v in [lo[0], lo[1], lo[2], zoff, hi[0], hi[1], hi[2], on] { b.extend_from_slice(&f32::to_le_bytes(v)); }
        let e = model_eye(view, model);
        for v in [e[0], e[1], e[2], 0.0] { b.extend_from_slice(&f32::to_le_bytes(v)); }
        for v in [self.sh_degree, self.sh_words, sh_on() as u32, nseg] { b.extend_from_slice(&v.to_le_bytes()); }
        for v in self.look.get() { b.extend_from_slice(&v.to_le_bytes()); }
        b.resize(CAM_BYTES as usize, 0);
        b
    }

    /// Project (compute) — after `set_camera`.
    pub fn project(&self, enc: &mut wgpu::CommandEncoder) {
        enc.clear_buffer(&self.args, 0, None);
        let wg = self.n.div_ceil(256).max(1);
        let mut p = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("splat project"), timestamp_writes: None });
        p.set_pipeline(&self.proj_pipe);
        p.set_bind_group(0, &self.proj_bind, &[]);
        p.dispatch_workgroups(wg.min(65535), wg.div_ceil(65535), 1);
    }

    /// Sort (compute): the indices in A, far to near.
    pub fn sort(&self, enc: &mut wgpu::CommandEncoder) {
        let mut p = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("splat sort"), timestamp_writes: None });
        let scan_groups = (16 * self.nblocks).div_ceil(1024);
        for pass in 0..self.keybits.passes() {
            let bind = &self.sort_binds[(pass % 2) as usize];
            let off = [pass * SORT_U_STRIDE as u32];
            for (k, groups) in [(0usize, self.nblocks), (1, scan_groups), (2, 1), (3, self.nblocks)] {
                p.set_pipeline(&self.sort_pipes[k]);
                p.set_bind_group(0, bind, &off);
                p.dispatch_workgroups(groups, 1, 1);
            }
        }
    }

    /// Draw (in a render pass whose pipeline came from `draw_pipeline`).
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>, pipe: &wgpu::RenderPipeline) {
        pass.set_pipeline(pipe);
        pass.set_bind_group(0, &self.draw_bind, &[]);
        pass.draw_indirect(&self.args, 0);
    }

    /// G2-3: pane `slot` (`set_camera_slot`) projected, and sorted — or, for a flat pane (`keep`: what its order depends on,
    /// e.g. its view's rotation, the model's matrix, its crop), sorted only when that changed: an orthographic pane's
    /// order holds through any pan or zoom (PROJECT_WGSL keeps its off-screen splats in it), so the four views sort the
    /// Perspective pane each frame and the flat three once. Draw it with `draw_slot` (same `slot`, same `keep`ness).
    pub fn prepare_slot(&self, d: &wgpu::Device, enc: &mut wgpu::CommandEncoder, slot: usize, keep: Option<&[f32]>) {
        self.use_camera(enc, slot);
        self.project(enc);
        let Some(fp) = keep else { self.sort(enc); return };
        let mut kept = self.kept.borrow_mut();
        let e = kept[slot.min(LAYER_PANES - 1)].get_or_insert_with(|| {
            let buf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("splat kept order"), size: (self.n as u64 * 4).max(16), usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("splat draw (kept)"), layout: &self.draw_layout, entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: self.ubuf.as_entire_binding() }, wgpu::BindGroupEntry { binding: 1, resource: self.proj_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: buf.as_entire_binding() }] });
            (buf, bind, Vec::new())
        });
        // G3-2: the order holds for one CUT too — a zoom that changes the cut re-sorts.
        let fp: Vec<f32> = fp.iter().copied().chain(self.slot_cut.borrow()[slot.min(LAYER_PANES - 1)].2.iter().map(|&i| i as f32)).collect();
        if e.2 != fp {
            self.sort(enc);
            enc.copy_buffer_to_buffer(&self.vals_a, 0, &e.0, 0, self.n as u64 * 4);
            e.2 = fp;
        }
    }
    /// G2-3: draw pane `slot` as `prepare_slot` left it.
    pub fn draw_slot(&self, pass: &mut wgpu::RenderPass<'_>, pipe: &wgpu::RenderPipeline, slot: usize, kept: bool) {
        let k = self.kept.borrow();
        let bind = k[slot.min(LAYER_PANES - 1)].as_ref().filter(|_| kept).map_or(&self.draw_bind, |e| &e.1);
        pass.set_pipeline(pipe);
        pass.set_bind_group(0, bind, &[]);
        pass.draw_indirect(&self.args, 0);
    }
}

/// G0's way into the 3D view: `ARTLUX_VIEW3D_SPLAT=<file>` (a `.ply` / `.splat`), `ARTLUX_VIEW3D_SPLAT_FLIP=1` (COLMAP
/// axes → Y-up), `ARTLUX_VIEW3D_SPLAT_AT=x,y,z[,scale]` — read and packed on its own thread (a million splats ≈ 0.4 s),
/// the presenter takes the bytes when they land. G1/G2 replace it with a project model.
pub fn env_load() -> Option<std::sync::mpsc::Receiver<Result<(Vec<u8>, ShGpu), String>>> {
    let path = std::env::var("ARTLUX_VIEW3D_SPLAT").ok().filter(|p| !p.is_empty())?;
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = std::thread::Builder::new().name("splat load".into()).spawn(move || {
        // A cache goes up as it is; any other file is read (in ArtLux axes since G1), optionally turned and placed.
        let r = if path.to_ascii_lowercase().ends_with(".alsplat") { read_packed_sh(&path) } else { read(&path).map(|mut s| {
            // (G2-4: the half turn through `transform`, which turns the SH with the splats — flip_x180 does not.)
            if std::env::var("ARTLUX_VIEW3D_SPLAT_FLIP").is_ok_and(|v| v == "1") { s.transform([0.0, 1.0, 0.0, 0.0], 1.0, [0.0; 3]); }
            let at: Vec<f32> = std::env::var("ARTLUX_VIEW3D_SPLAT_AT").unwrap_or_default().split(',').filter_map(|v| v.trim().parse().ok()).collect();
            if at.len() >= 3 { s.place([at[0], at[1], at[2]], at.get(3).copied().unwrap_or(1.0)); }
            (pack(&s), ShGpu::of(&s))
        }) };
        let _ = tx.send(r);
    });
    Some(rx)
}

/// The sort's key width from `ARTLUX_VIEW3D_SPLAT_KEYS` (16 or 32, the default).
pub fn keybits_env() -> KeyBits { if std::env::var("ARTLUX_VIEW3D_SPLAT_KEYS").is_ok_and(|v| v == "16") { KeyBits::Sixteen } else { KeyBits::ThirtyTwo } }

// ── the bench (G0) ──────────────────────────────────────────────────────────────────────────────────────────────────

pub fn look_at(eye: [f32; 3], at: [f32; 3]) -> [f32; 16] {
    let sub = |a: [f32; 3], b: [f32; 3]| [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    let nrm = |a: [f32; 3]| { let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt().max(1e-9); a.map(|v| v / l) };
    let cross = |a: [f32; 3], b: [f32; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let dot = |a: [f32; 3], b: [f32; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let f = nrm(sub(at, eye));
    let s = nrm(cross(f, [0.0, 1.0, 0.0]));
    let u = cross(s, f);
    [s[0], u[0], -f[0], 0.0, s[1], u[1], -f[1], 0.0, s[2], u[2], -f[2], 0.0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1.0]
}

pub fn perspective(fov_y: f32, aspect: f32, near: f32, far: f32) -> [f32; 16] {
    let f = 1.0 / (fov_y * 0.5).tan();
    [f / aspect, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, 0.0, 0.0, far / (near - far), -1.0, 0.0, 0.0, near * far / (near - far), 0.0]
}

fn pct(v: &mut [f64], p: f64) -> f64 { if v.is_empty() { return f64::NAN; } v.sort_by(|a, b| a.total_cmp(b)); v[((v.len() - 1) as f64 * p).round() as usize] }

/// `--splat-bench <file.ply|file.splat|synth:N> [--size WxH] [--frames N] [--keybits 32|16] [--flip] [--orbit r,h]
/// [--png out.png] [--display]`: the scene orbited headless, each stage timed by the GPU's own clock; the first frame's sort is
/// checked (keys in order, the indices a permutation, the visible count = the keys not culled).
pub fn bench_cli(args: &[String]) -> std::process::ExitCode {
    use std::process::ExitCode;
    let opt = |k: &str| args.iter().position(|a| a == k).and_then(|i| args.get(i + 1)).cloned();
    let Some(src) = args.first().filter(|a| !a.starts_with("--")).cloned() else { eprintln!("usage: --splat-bench <file|synth:N> [--size WxH] [--frames N] [--keybits 32|16] [--flip] [--orbit r,h] [--png out.png]"); return ExitCode::from(2); };
    let (w, h) = opt("--size").and_then(|s| s.split_once('x').and_then(|(a, b)| Some((a.parse().ok()?, b.parse().ok()?)))).unwrap_or((1920u32, 1080u32));
    let frames: usize = opt("--frames").and_then(|s| s.parse().ok()).unwrap_or(200);
    let keybits = if opt("--keybits").as_deref() == Some("16") { KeyBits::Sixteen } else { KeyBits::ThirtyTwo };
    // The GPU's timestamps inside encoders are asked for only when measuring (lib.rs).
    std::env::set_var("ARTLUX_ENGINE_STATS", "1");
    let t0 = std::time::Instant::now();
    // G3-1: a CACHE is drawn as it is — `--level k` its tree cut at depth k (splatlod::level), the leaves without it.
    let mut cached: Option<(Vec<u8>, ShGpu)> = None;
    // G3-2: `--lod` draws a cache's whole tree through the CUT (`--budget N`, `--tau px`), the camera's own each frame.
    let lod = args.iter().any(|a| a == "--lod");
    let mut tree: Option<SplatData> = None;
    let mut s = if let Some(n) = src.strip_prefix("synth:") { synth(n.parse().unwrap_or(1_000_000)) } else if src.to_ascii_lowercase().ends_with(".alsplat") {
        match cache_level(&src, opt("--level").and_then(|v| v.parse().ok())) {
            // (The orbit is centred on the LEAVES' positions whatever level is drawn, so levels compare frame for frame.)
            Ok((p, sh)) => { let leaves = read_packed(&src).unwrap_or_default(); let pos = leaves.chunks_exact(SPLAT_BYTES as usize).map(|c| [0, 1, 2].map(|k| f32::from_le_bytes(c[k * 4..k * 4 + 4].try_into().unwrap()))).collect(); cached = Some((p, sh)); Splats { pos, ..Default::default() } }
            Err(e) => { eprintln!("{e}"); return ExitCode::from(2); }
        }
    } else {
        match read(&src) { Ok(s) => s, Err(e) => { eprintln!("{e}"); return ExitCode::from(2); } }
    };
    if args.iter().any(|a| a == "--flip") { s.transform([0.0, 1.0, 0.0, 0.0], 1.0, [0.0; 3]); }   // (turns the SH too — G2-4)
    let read_ms = t0.elapsed().as_secs_f64() * 1e3;
    let gpu = match crate::Gpu::open(crate::AdapterPolicy { allow_software: false, force_software: false }) { Ok(g) => g, Err(e) => { eprintln!("artlux-engine: {e}"); return ExitCode::from(2); } };
    let d = &gpu.device;
    if s.len() as u64 > SplatGpu::max_splats(d) { eprintln!("{} splats > {} (this device's largest storage binding)", s.len(), SplatGpu::max_splats(d)); return ExitCode::from(2); }
    let timed = d.features().contains(crate::gputime::FEATURES);
    // The orbit: round the synthetic venue from inside it; round a capture's robust centre (medians) at its median radius.
    let med = |k: usize| { let mut v: Vec<f32> = s.pos.iter().map(|p| p[k]).collect(); let m = v.len() / 2; *v.select_nth_unstable_by(m, |a, b| a.total_cmp(b)).1 };
    let (centre, mut radius, mut height) = if src.starts_with("synth:") { ([0.0, 2.0, 0.0], 10.0, 1.7) } else {
        let c = [med(0), med(1), med(2)];
        let mut ds: Vec<f32> = s.pos.iter().map(|p| ((p[0] - c[0]).powi(2) + (p[2] - c[2]).powi(2)).sqrt()).collect();
        let m = ds.len() / 2;
        (c, *ds.select_nth_unstable_by(m, |a, b| a.total_cmp(b)).1, c[1] + 0.5)
    };
    if let Some((r, hh)) = opt("--orbit").and_then(|o| o.split_once(',').and_then(|(a, b)| Some((a.parse().ok()?, b.parse().ok()?)))) { radius = r; height = hh; }
    let t1 = std::time::Instant::now();
    if lod && src.to_ascii_lowercase().ends_with(".alsplat") { tree = read_tree(&src).ok(); }
    let mut data = tree.unwrap_or_else(|| { let (packed, sh) = cached.unwrap_or_else(|| (pack(&s), ShGpu::of(&s))); SplatData::flat(packed, sh) });
    // G2-4: the capture's SH too (--no-sh: the base colour only — the cost of the bands, before / after).
    if args.iter().any(|a| a == "--no-sh") { data.sh = ShGpu::default(); }
    let budget = opt("--budget").and_then(|v| v.parse().ok()).unwrap_or_else(budget_env);
    if let Some(t) = opt("--tau") { std::env::set_var("ARTLUX_VIEW3D_SPLAT_TAU", t); }
    let sg = SplatGpu::new(d, &gpu.queue, &data, keybits, budget);
    let tree_total = data.total();
    drop(data);
    let upload_ms = t1.elapsed().as_secs_f64() * 1e3;
    let fmt = wgpu::TextureFormat::Rgba16Float;
    let target = d.create_texture(&wgpu::TextureDescriptor { label: Some("splat bench"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
        dimension: wgpu::TextureDimension::D2, format: fmt, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
    let tview = target.create_view(&Default::default());
    let pipe = sg.draw_pipeline(d, fmt, None, false);
    // G2-1: --display blends in display space (the PNG then holds the sRGB values as drawn).
    let display = args.iter().any(|a| a == "--display");
    sg.display.set(display);
    let qs = timed.then(|| d.create_query_set(&wgpu::QuerySetDescriptor { label: Some("splat time"), ty: wgpu::QueryType::Timestamp, count: 4 }));
    let resolve = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: 32, usage: wgpu::BufferUsages::QUERY_RESOLVE | wgpu::BufferUsages::COPY_SRC, mapped_at_creation: false });
    let read = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: 32, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let args_read = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: 16, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    let period = gpu.queue.get_timestamp_period() as f64;
    let proj = perspective(50f32.to_radians(), w as f32 / h as f32, 0.05, 500.0);
    let cam = |k: usize| { let a = k as f32 / frames.max(1) as f32 * std::f32::consts::TAU; look_at([centre[0] + radius * a.cos(), height, centre[2] + radius * a.sin()], [centre[0], centre[1].min(height), centre[2]]) };
    let (mut tp, mut ts, mut td, mut tt, mut vis) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
    let mut cut_n: Vec<f64> = Vec::new();
    let mut sort_ok = None;
    for k in 0..frames + 10 {
        sg.set_camera(&gpu.queue, &cam(k), &proj, &IDENT16, None, w, h);
        let mut enc = d.create_command_encoder(&Default::default());
        if let Some(q) = &qs { enc.write_timestamp(q, 0); }
        sg.project(&mut enc);
        if let Some(q) = &qs { enc.write_timestamp(q, 1); }
        sg.sort(&mut enc);
        if let Some(q) = &qs { enc.write_timestamp(q, 2); }
        {
            let mut p = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("splat bench"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &tview, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })],
                ..Default::default() });
            sg.draw(&mut p, &pipe);
        }
        if let Some(q) = &qs { enc.write_timestamp(q, 3); enc.resolve_query_set(q, 0..4, &resolve, 0); enc.copy_buffer_to_buffer(&resolve, 0, &read, 0, 32); }
        enc.copy_buffer_to_buffer(&sg.args, 0, &args_read, 0, 16);
        gpu.queue.submit([enc.finish()]);
        let a = gpu.read_buffer(&args_read, 16).unwrap_or_default();
        let visible = if a.len() >= 8 { u32::from_le_bytes([a[4], a[5], a[6], a[7]]) } else { 0 };
        if k == 0 { sort_ok = Some(check_sort(&gpu, &sg, visible)); }
        if timed {
            let r = gpu.read_buffer(&read, 32).unwrap_or_default();
            if k >= 10 && r.len() == 32 {
                let t: Vec<u64> = r.chunks_exact(8).map(|c| u64::from_le_bytes(c.try_into().unwrap())).collect();
                let ms = |a: u64, b: u64| b.saturating_sub(a) as f64 * period / 1e6;
                tp.push(ms(t[0], t[1])); ts.push(ms(t[1], t[2])); td.push(ms(t[2], t[3])); tt.push(ms(t[0], t[3]));
            }
        }
        if k >= 10 { vis.push(visible as f64); cut_n.push(sg.cut_count(0) as f64); }
    }
    let vis_avg = vis.iter().sum::<f64>() / vis.len().max(1) as f64;
    if sg.lod { println!("LOD: {} splats in the tree, {} leaves, budget {}, cut avg {:.0}", tree_total, sg.leaves, sg.n, cut_n.iter().sum::<f64>() / cut_n.len().max(1) as f64); }
    println!("splats {} ({}) read {:.0} ms, pack+upload {:.0} ms, {} × {}, keys {:?}, adapter {}", sg.n, src, read_ms, upload_ms, w, h, keybits, gpu.info.name);
    println!("visible avg {:.0} ({:.0} %)", vis_avg, 100.0 * vis_avg / sg.n.max(1) as f64);
    match &sort_ok { Some(Ok(m)) => println!("sort check OK ({m})"), Some(Err(e)) => println!("sort check FAILED: {e}"), None => {} }
    if timed {
        for (name, v) in [("project", &mut tp), ("sort", &mut ts), ("draw", &mut td), ("total", &mut tt)] {
            let (p50, p95) = (pct(v, 0.5), pct(v, 0.95));
            println!("  gpu.{name:<8} p50 {p50:7.3} ms   p95 {p95:7.3} ms");
        }
    } else { println!("  (no GPU timestamps on this adapter)"); }
    if let Some(png) = opt("--png") {
        let srgb = if display { wgpu::TextureFormat::Rgba8Unorm } else { wgpu::TextureFormat::Rgba8UnormSrgb };
        let tex = d.create_texture(&wgpu::TextureDescriptor { label: Some("splat png"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: srgb, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
        let view = tex.create_view(&Default::default());
        let pipe8 = sg.draw_pipeline(d, srgb, None, false);
        sg.set_camera(&gpu.queue, &cam(frames / 8), &proj, &IDENT16, None, w, h);
        let mut enc = d.create_command_encoder(&Default::default());
        sg.project(&mut enc);
        sg.sort(&mut enc);
        {
            let mut p = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("splat png"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &view, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color { r: 0.0, g: 0.0, b: 0.0, a: 1.0 }), store: wgpu::StoreOp::Store } })],
                ..Default::default() });
            sg.draw(&mut p, &pipe8);
        }
        gpu.queue.submit([enc.finish()]);
        let px = crate::read_texture_rgba(&gpu, &tex, w, h);
        match image::save_buffer(&png, &px, w, h, image::ExtendedColorType::Rgba8) { Ok(()) => println!("wrote {png}"), Err(e) => eprintln!("{png}: {e}") }
    }
    if matches!(sort_ok, Some(Err(_))) { ExitCode::from(1) } else { ExitCode::SUCCESS }
}

/// The first frame's sort, read back: keys non-decreasing, the indices a permutation, `visible` keys not culled.
fn check_sort(gpu: &crate::Gpu, sg: &SplatGpu, visible: u32) -> Result<String, String> {
    let d = &gpu.device;
    let n = sg.n as u64;
    let rb = |src: &wgpu::Buffer| -> Vec<u32> {
        let b = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: n * 4, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let mut enc = d.create_command_encoder(&Default::default());
        enc.copy_buffer_to_buffer(src, 0, &b, 0, n * 4);
        gpu.queue.submit([enc.finish()]);
        gpu.read_buffer(&b, (n * 4) as usize).unwrap_or_default().chunks_exact(4).map(|c| u32::from_le_bytes(c.try_into().unwrap())).collect()
    };
    let (keys, vals) = (rb(&sg.keys_a), rb(&sg.vals_a));
    let _ = (&sg.keys_b, &sg.vals_b, &sg.sort_u);
    if keys.len() as u64 != n || vals.len() as u64 != n { return Err("readback short".into()); }
    let mask = if sg.keybits == KeyBits::Sixteen { 0xffff } else { u32::MAX };
    if let Some(i) = (1..keys.len()).find(|&i| keys[i - 1] & mask > keys[i] & mask) { return Err(format!("keys out of order at {i}: {:#x} > {:#x}", keys[i - 1] & mask, keys[i] & mask)); }
    let mut seen = vec![false; n as usize];
    for &v in &vals { if v as u64 >= n || std::mem::replace(&mut seen[v as usize], true) { return Err(format!("indices not a permutation ({v})")); } }
    let kept = keys.iter().filter(|&&k| k & mask != mask).count();
    if kept != visible as usize { return Err(format!("{kept} keys kept, {visible} counted visible")); }
    // Stable: equal keys keep their index order (the projection wrote index i at i).
    if let Some(i) = (1..keys.len()).find(|&i| keys[i - 1] & mask == keys[i] & mask && vals[i - 1] > vals[i]) { return Err(format!("not stable at {i}")); }
    Ok(format!("{n} keys in order, a stable permutation, {visible} visible"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// G2-4: the eye the SH is evaluated toward is the camera in the MODEL's coordinates — through a model moved, turned
    /// 90° about Y and scaled 2×, the eye at (4, 1, 3) is where model⁻¹ puts it.
    #[test]
    fn sh_eye_in_model_space() {
        let view = look_at([4.0, 1.0, 3.0], [0.0, 1.0, 0.0]);
        // model = T(1, 0, 0) · R_y(90°) · S(2): columns (0, 0, -2), (0, 2, 0), (2, 0, 0), translation (1, 0, 0).
        let model = [0.0, 0.0, -2.0, 0.0, 0.0, 2.0, 0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0];
        let e = model_eye(&view, &model);
        // world (4, 1, 3) − (1, 0, 0) = (3, 1, 3); R_y(−90°): (x, z) → (−z, x) → (−3, 1, 3); ÷ 2.
        for (g, w) in e.iter().zip([-1.5f32, 0.5, 1.5]) { assert!((g - w).abs() < 1e-4, "{e:?}"); }
        let id = model_eye(&view, &IDENT16);
        for (g, w) in id.iter().zip([4.0f32, 1.0, 3.0]) { assert!((g - w).abs() < 1e-4, "{id:?}"); }
    }

    /// G2-4: the SH as the GPU reads it — each splat's bytes at a whole-word stride (degree 1: 9 bytes → 3 words), the
    /// padding neutral (128 = 0), and a capture's floats quantised as the cache does.
    #[test]
    fn sh_gpu_layout() {
        let src: Vec<u8> = (0..18u8).collect();
        let g = ShGpu::from_u8(1, 2, &src);
        assert_eq!((g.degree, g.words, g.bytes.len()), (1, 3, 24));
        assert_eq!(&g.bytes[..9], &src[..9]);
        assert_eq!(&g.bytes[9..12], &[128, 128, 128]);
        assert_eq!(&g.bytes[12..21], &src[9..18]);
        assert_eq!(ShGpu::from_u8(0, 2, &[]).words, 0);
        assert_eq!(ShGpu::from_u8(1, 2, &src[..10]).words, 0, "a short section is no SH, not a misread one");
        let s = Splats { pos: vec![[0.0; 3]], rot: vec![[1.0, 0.0, 0.0, 0.0]], scale: vec![[1.0; 3]], opacity: vec![1.0], color: vec![[0.5; 3]],
            sh: vec![0.5, -0.5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.99], sh_degree: 1 };
        let q = ShGpu::of(&s);
        assert_eq!(&q.bytes[..3], &[192, 64, 128]);
        assert_eq!(q.bytes[8], 255);
    }

    #[test]
    fn splat_file_round_trip() {
        let mut b = Vec::new();
        for v in [1.0f32, 2.0, 3.0, 0.1, 0.2, 0.3] { b.extend_from_slice(&v.to_le_bytes()); }
        b.extend_from_slice(&[255, 128, 0, 51, 128 + 127, 128, 128, 128]);
        let s = read_splat(&b).unwrap();
        assert_eq!(s.len(), 1);
        assert_eq!(s.pos[0], [1.0, 2.0, 3.0]);
        assert_eq!(s.scale[0], [0.1, 0.2, 0.3]);
        assert!((s.opacity[0] - 0.2).abs() < 1e-6);
        assert!((s.rot[0][0] - 1.0).abs() < 1e-6 && s.rot[0][1].abs() < 1e-6);
        assert!(read_splat(&b[..31]).is_err());
    }

    #[test]
    fn ply_reads_the_trainer_properties() {
        let props = ["x", "y", "z", "nx", "ny", "nz", "f_dc_0", "f_dc_1", "f_dc_2", "opacity", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"];
        let mut h = String::from("ply\nformat binary_little_endian 1.0\nelement vertex 2\n");
        for p in props { h += &format!("property float {p}\n"); }
        h += "end_header\n";
        let mut b = h.into_bytes();
        for k in 0..2 {
            let vals = [k as f32, 1.0, 2.0, 0.0, 0.0, 0.0, 0.0, 0.0, (0.5 / SH_C0), 0.0, 0.0, (0.5f32).ln(), (2.0f32).ln(), 2.0, 0.0, 0.0, 0.0];
            for v in vals { b.extend_from_slice(&v.to_le_bytes()); }
        }
        let s = read_ply(&b).unwrap();
        assert_eq!(s.len(), 2);
        assert_eq!(s.pos[1], [1.0, 1.0, 2.0]);
        assert!((s.opacity[0] - 0.5).abs() < 1e-6, "sigmoid(0) = 0.5");
        assert!((s.scale[0][1] - 0.5).abs() < 1e-5 && (s.scale[0][2] - 2.0).abs() < 1e-5, "scales are logs");
        assert!((s.color[0][0] - 0.5).abs() < 1e-6 && (s.color[0][2] - 1.0).abs() < 1e-6, "0.5 + C0·dc, clamped");
        assert_eq!(s.rot[0], [1.0, 0.0, 0.0, 0.0], "normalised");
        // An ASCII ply and a missing property are refused, not misread.
        assert!(read_ply(b"ply\nformat ascii 1.0\nelement vertex 0\nend_header\n").is_err());
        assert!(read_ply(b"ply\nformat binary_little_endian 1.0\nelement vertex 0\nproperty float x\nend_header\n").is_err());
    }

    #[test]
    fn covariance_is_rotated_scale_squared() {
        // No rotation: diag(s²).
        let c = covariance([1.0, 0.0, 0.0, 0.0], [1.0, 2.0, 3.0]);
        assert_eq!(c, [1.0, 0.0, 0.0, 4.0, 0.0, 9.0]);
        // 90° about Z swaps x and y.
        let h = std::f32::consts::FRAC_1_SQRT_2;
        let c = covariance([h, 0.0, 0.0, h], [1.0, 2.0, 3.0]);
        assert!((c[0] - 4.0).abs() < 1e-5 && (c[3] - 1.0).abs() < 1e-5 && c[1].abs() < 1e-5);
    }

    #[test]
    fn flip_turns_colmap_axes_y_up() {
        let mut s = Splats { pos: vec![[1.0, 2.0, 3.0]], rot: vec![[1.0, 0.0, 0.0, 0.0]], scale: vec![[1.0, 2.0, 3.0]], opacity: vec![1.0], color: vec![[1.0; 3]], ..Default::default() };
        s.flip_x180();
        assert_eq!(s.pos[0], [1.0, -2.0, -3.0]);
        // The covariance of an axis-aligned splat is unchanged by a half turn.
        let c = covariance(s.rot[0], s.scale[0]);
        assert!((c[0] - 1.0).abs() < 1e-5 && (c[3] - 4.0).abs() < 1e-5 && (c[5] - 9.0).abs() < 1e-5);
    }

    #[test]
    fn synth_makes_exactly_n() {
        for n in [1000, 12345] { assert_eq!(synth(n).len(), n); }
        assert_eq!(pack(&synth(10)).len() as u64, 10 * SPLAT_BYTES);
    }
}
