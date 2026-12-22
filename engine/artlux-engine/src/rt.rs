//! R1-2 (plans/engine-r-pathtracing-dlss.md) — THE 3D VIEW'S SCENE FOR RAYS: acceleration structures.
//!
//! A BLAS (bottom level) per piece of geometry — each venue file's primitives, in their own space, built once when the
//! file is uploaded (`scenegpu` gives their buffers BLAS_INPUT on a ray-tracing device), and the unit quad every flat
//! screen and Rendered's stage floor are drawn from. A TLAS (top level) of their PLACEMENTS — each a BLAS and its world
//! matrix — refilled from the frame's placements and rebuilt every frame the view draws (hundreds of instances: a
//! fraction of a millisecond), the heads' housings (R1-3: the unit cube and barrel) among them. Each placement carries a
//! MASK: `CASTS` for what throws a shadow — every solid thing: a mesh, a screen, projected content, a housing, the floor;
//! not glass (the owner, 2026-11-29: the beams went through the screens) — and `SEEN` for everything.
//! Shaders read it through `acceleration_structure`
//! (binding 16 of the lights group) with inline ray queries (DXR 1.1) — only on a device that offers them (Gpu::has_rt).
//!
//! R4-3 — WHAT A RAY HIT. A ray query returns an instance, a triangle and its barycentrics — not the surface. So every
//! BLAS's vertices and indices are also COPIED (GPU to GPU, when its BLAS is built) into two POOLS, one storage buffer
//! each, and every TLAS instance gets a RECORD (its custom index is its slot): where its geometry starts in the pools,
//! and its material as the bounce sees it — the average colour (the base colour × its texture's mean, linear) and
//! whether it is lit or a picture. The bounce rebuilds the hit's normal from the three vertices. A pool grows by
//! doubling (the old contents copied on the GPU, `gen` bumped so the lighting pass rebinds); past the device's binding
//! limit a geometry gets no pool (NO_POOL) and its hits face the ray. Space is not reclaimed when a file is dropped.
use std::collections::HashMap;

/// The most placements the TLAS holds (64 B each on the GPU, plus the build's scratch).
pub const MAX_INSTANCES: u32 = 1 << 16;
/// Every vertex the 3D view draws is 8 floats (position, normal, uv): positions first.
const STRIDE: u64 = 32;
/// Instance masks: throws shadows (shadow rays look for this bit only), and is seen (every other ray).
pub const CASTS: u8 = 1;
pub const SEEN: u8 = 2;
/// T3 (plans/engine-t-transmission.md): real glass (KHR_materials_transmission) — a shadow ray passes it, TINTED by each
/// crossing (the record's ext.y: rgba8 — 0 for everything else); its BLAS is non-opaque so every crossing comes back.
pub const TINTS: u8 = 4;

/// A geometry waiting for its BLAS build (the next `build`).
struct Pending { blas: wgpu::Blas, size: wgpu::BlasTriangleGeometrySizeDescriptor, vb: wgpu::Buffer, ib: wgpu::Buffer }
/// R4-3: a geometry's place in the pools (in vertices and in indices), or NO_POOL.
pub const NO_POOL: u32 = u32::MAX;
/// R4-3: an instance record — offsets (vertex, index, kind, 0) as u32, then the average colour (rgb, 0) as f32. P2: then
/// its MATERIAL (u32: its index in view3d's material table + 1, 0 for none — the record's colour alone) and 3 spare.
pub const INST_BYTES: u64 = 48;
/// R4-3: the material kinds a record carries — LIT reflects the lights by its colour. R4-3b: PICTURE (a screen, a mesh
/// wearing content by its UVs) EMITS its picture at the hit's UV — the emission atlas layer is the record's 4th offset,
/// 0 for none (then its colour alone); PICTURE_MEAN (projected content: its UVs are not the projection) emits its
/// picture's average; DARK (an unlit mesh with no content — a baked venue) neither reflects nor emits.
pub const LIT: u32 = 0;
pub const PICTURE: u32 = 1;
pub const PICTURE_MEAN: u32 = 2;
pub const DARK: u32 = 3;
/// R4-3b: a flat SCREEN whose light the lighting pass samples directly (view3d's emitter list, next-event estimation) —
/// a bounce ray that hits it brings nothing back, or its light would be counted twice.
pub const SCREEN: u32 = 4;
/// G6: a record's material id (ext.x) for a SCAN's stand-in — not a material row: the hit's colour and normal are its
/// vertex's (splat.rs shadow_proxy), its look the record's alb (house, albedo scale, relit 1 / captured 0, packed rough).
/// view3d's GROUND_REC is u32::MAX; this the one below.
pub const SCAN_REC: u32 = u32::MAX - 1;
/// R1-3b: a LIT record's alpha mask in its 4th offset — the mask atlas layer + 1 (low 16 bits, 0 = none) and the cutoff
/// × 255 (high bits): the shader keeps a candidate hit where the mask's alpha reaches the cutoff.
/// KC5: a talent card's crop for its record's ext.w — (left, kept width, top, kept height) as four bytes (the shader's
/// unpack4x8unorm): a hit's uv u, v → (l + u·cw, t + v·ch) on its picture. 0 never occurs (a kept width is ≥ 0.05).
pub fn card_crop(xf: &[f32; 6]) -> u32 {
    let b = |x: f32| (x.clamp(0.0, 1.0) * 255.0).round() as u32;
    b(xf[2]) | b(xf[0]) << 8 | b(xf[5]) << 16 | b(xf[4]) << 24
}
pub fn mask_code(layer: u32, cutoff: f32) -> u32 { (layer + 1) & 0xffff | (((cutoff.clamp(0.0, 1.0) * 255.0).round() as u32) << 16) }
/// R2-3: a material's roughness and metalness packed into one float of the record (alb.w) — 1 + metal·255·256 +
/// rough·255, exact in f32; 0 means none given (the shader's default: rough 1, metal 0).
pub fn pack_rm(rough: f32, metal: f32) -> f32 {
    1.0 + (metal.clamp(0.0, 1.0) * 255.0).round() * 256.0 + (rough.clamp(0.0, 1.0) * 255.0).round()
}
/// R4-3: a GPU copy for the next build — source, its offset, destination, its offset, bytes.
struct Copy { src: wgpu::Buffer, src_at: u64, dst: wgpu::Buffer, dst_at: u64, size: u64 }

pub struct RtScene {
    pub tlas: wgpu::Tlas,
    /// Per geometry — (venue file, primitive), or ("@quad" / "@cube" / "@barrel", 0) for the 3D view's own meshes: its BLAS
    /// and (R4-3) its place in the pools.
    prims: HashMap<(String, usize), (wgpu::Blas, u32, u32)>,
    pending: Vec<Pending>,
    /// This frame's placements: a BLAS, its world matrix (column-major, the 3D view's), its mask and (R4-3) its record.
    /// KC5: the last pair is ext.z / ext.w — a talent card's matte (mask_code of its layer) and its crop (card_crop).
    list: Vec<(wgpu::Blas, [f32; 16], u8, [u32; 4], [f32; 4], u32, u32, [u32; 2])>,
    /// How many TLAS slots the last build filled (the rest are cleared).
    used: usize,
    /// R4-3: the pools (vertices: 8 floats each; indices: u32), their capacity and fill in bytes, the device's binding limit.
    pub pool_v: wgpu::Buffer,
    pub pool_i: wgpu::Buffer,
    cap: [u64; 2],
    fill: [u64; 2],
    max_bind: u64,
    /// The GPU copies for the next build, IN ORDER: an append queued before a pool grew lands in the old pool, which the
    /// grow's own copy (queued after it) then carries into the new one.
    copies: Vec<Copy>,
    /// R4-3: the instance records, a slot each.
    pub inst_buf: wgpu::Buffer,
    /// R4-3: bumped when a pool is replaced — the bind groups that name the pools are made again.
    pub gen: u64,
}

fn pool(d: &wgpu::Device, label: &str, size: u64) -> wgpu::Buffer {
    d.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::COPY_SRC, mapped_at_creation: false })
}

/// R1-3b: `masked` — an alpha-masked material (leaves): NOT opaque, so every candidate hit comes back to the shader, which
/// keeps it only where the material's texture is solid (rt_alpha_ok); everything else stays OPAQUE (no candidates at all).
/// T3: real glass is non-opaque too (a shadow ray multiplies in each crossing) — and a candidate reported ONCE (a crossing
/// counted twice would tint twice).
fn size_of(vb: &wgpu::Buffer, n_idx: u32, masked: bool) -> wgpu::BlasTriangleGeometrySizeDescriptor {
    wgpu::BlasTriangleGeometrySizeDescriptor {
        vertex_format: wgpu::VertexFormat::Float32x3,
        vertex_count: (vb.size() / STRIDE) as u32,
        index_format: Some(wgpu::IndexFormat::Uint32),
        index_count: Some(n_idx),
        flags: if masked { wgpu::AccelerationStructureGeometryFlags::NO_DUPLICATE_ANY_HIT_INVOCATION } else { wgpu::AccelerationStructureGeometryFlags::OPAQUE },
    }
}

fn make_blas(d: &wgpu::Device, label: &str, size: &wgpu::BlasTriangleGeometrySizeDescriptor) -> wgpu::Blas {
    d.create_blas(&wgpu::CreateBlasDescriptor { label: Some(label), flags: wgpu::AccelerationStructureFlags::PREFER_FAST_TRACE,
        update_mode: wgpu::AccelerationStructureUpdateMode::Build },
        wgpu::BlasGeometrySizeDescriptors::Triangles { descriptors: vec![size.clone()] })
}

/// The 3D view's column-major 4×4 → a TLAS instance's 3×4 row-major affine.
fn affine(m: &[f32; 16]) -> [f32; 12] {
    [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]]
}

impl RtScene {
    pub fn new(d: &wgpu::Device) -> RtScene {
        let tlas = d.create_tlas(&wgpu::CreateTlasDescriptor { label: Some("view3d tlas"), max_instances: MAX_INSTANCES,
            flags: wgpu::AccelerationStructureFlags::PREFER_FAST_TRACE, update_mode: wgpu::AccelerationStructureUpdateMode::Build });
        let max_bind = (d.limits().max_storage_buffer_binding_size as u64).min(d.limits().max_buffer_size);
        let cap = [(16u64 << 20).min(max_bind), (8u64 << 20).min(max_bind)];
        RtScene { tlas, prims: HashMap::new(), pending: Vec::new(), list: Vec::new(), used: 0,
            pool_v: pool(d, "rt vertex pool", cap[0]), pool_i: pool(d, "rt index pool", cap[1]), cap, fill: [0, 0], max_bind, copies: Vec::new(),
            inst_buf: d.create_buffer(&wgpu::BufferDescriptor { label: Some("rt instances"), size: MAX_INSTANCES as u64 * INST_BYTES, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false }),
            gen: 0 }
    }

    /// R4-3: room for `bytes` more in pool `k` (0 vertices, 1 indices) — the offset in bytes, or None past the limit.
    fn reserve(&mut self, d: &wgpu::Device, k: usize, bytes: u64) -> Option<u64> {
        let need = self.fill[k] + bytes;
        if need > self.max_bind { return None; }
        if need > self.cap[k] {
            let cap = (self.cap[k] * 2).max(need).min(self.max_bind);
            let label = if k == 0 { "rt vertex pool" } else { "rt index pool" };
            let new = pool(d, label, cap);
            let old = if k == 0 { std::mem::replace(&mut self.pool_v, new.clone()) } else { std::mem::replace(&mut self.pool_i, new.clone()) };
            if self.fill[k] > 0 { self.copies.push(Copy { src: old, src_at: 0, dst: new, dst_at: 0, size: self.fill[k] }); }
            self.cap[k] = cap;
            self.gen += 1;
            eprintln!("artlux-engine: 3D view {label} grown to {} MiB", cap >> 20);
        }
        let at = self.fill[k];
        self.fill[k] = need;
        Some(at)
    }

    /// A new frame's placements.
    pub fn begin(&mut self) { self.list.clear(); }

    /// A geometry placed at `world` with `mask` — a venue primitive (file, index) or one of the 3D view's own meshes
    /// ("@quad" for screens and the floor, "@cube" / "@barrel" for housings). Its BLAS is made, and queued for building,
    /// the first time it is seen — and (R4-3) its vertices and indices queued for the pools. `kind` (LIT / PICTURE / …),
    /// `albedo` (linear rgb: the average colour, or a picture's tint) and `layer` (R4-3b: its picture's emission atlas
    /// layer + 1, 0 for none) are what the bounce sees where a ray hits this placement.
    #[allow(clippy::too_many_arguments)]
    /// R1-3b: for a LIT placement `layer` may carry its ALPHA MASK — mask_code(atlas layer, cutoff); `masked` builds its BLAS
    /// non-opaque (a geometry is masked or not once and for all: the key is the file's primitive).
    /// P2: `mat` — a LIT placement's material (its maps sampled at the hit), view3d's table index + 1; 0 for none.
    pub fn geom(&mut self, d: &wgpu::Device, file: &str, index: usize, vb: &wgpu::Buffer, ib: &wgpu::Buffer, n_idx: u32, world: &[f32; 16], mask: u8, kind: u32, albedo: [f32; 3], layer: u32, rm: f32, masked: bool, mat: u32) {
        self.geom_ext(d, file, index, vb, ib, n_idx, world, mask, kind, albedo, layer, rm, masked, mat, [0, 0]);
    }
    /// KC5: `geom` with the record's ext.z / ext.w — a TALENT CARD: a PICTURE record (its picture in the emission atlas,
    /// `layer`) whose hits keep only where its live matte (`ext[0]`, a mask_code into the alpha-mask atlas) is solid, the
    /// picture sampled through its crop (`ext[1]`, card_crop).
    pub fn geom_ext(&mut self, d: &wgpu::Device, file: &str, index: usize, vb: &wgpu::Buffer, ib: &wgpu::Buffer, n_idx: u32, world: &[f32; 16], mask: u8, kind: u32, albedo: [f32; 3], layer: u32, rm: f32, masked: bool, mat: u32, ext: [u32; 2]) {
        if n_idx < 3 { return; }
        let key = (file.to_string(), index);
        let (blas, vo, io) = match self.prims.get(&key) {
            Some(b) => b.clone(),
            None => {
                let size = size_of(vb, n_idx, masked);
                let b = make_blas(d, file, &size);
                self.pending.push(Pending { blas: b.clone(), size, vb: vb.clone(), ib: ib.clone() });
                let ibytes = n_idx as u64 * 4;
                let (vo, io) = match (self.reserve(d, 0, vb.size()), self.reserve(d, 1, ibytes)) {
                    (Some(v), Some(i)) => {
                        self.copies.push(Copy { src: vb.clone(), src_at: 0, dst: self.pool_v.clone(), dst_at: v, size: vb.size() });
                        self.copies.push(Copy { src: ib.clone(), src_at: 0, dst: self.pool_i.clone(), dst_at: i, size: ibytes });
                        ((v / STRIDE) as u32, (i / 4) as u32)
                    }
                    _ => { eprintln!("artlux-engine: 3D view {file} #{index} is past the bounce's pools — its hits face the ray"); (NO_POOL, NO_POOL) }
                };
                self.prims.insert(key, (b.clone(), vo, io));
                (b, vo, io)
            }
        };
        self.list.push((blas, *world, mask, [vo, io, kind, layer], [albedo[0], albedo[1], albedo[2], rm], mat, 0, ext));
    }

    /// G5-1: a SHADOW STAND-IN (a scan's: splat.rs shadow_proxy) placed at `world`, its BLAS made and built the first time
    /// `key` is seen. G6: SEEN too — reflections, the bounce, glass and photo mode hit it — so its vertices go into the
    /// pools as a mesh's do, and its record is a LIT one marked SCAN_REC with the scan's `look` (house, albedo scale,
    /// relit 1 / captured 0, roughness). Past the pools' limit it stays a caster only (DARK): a hit with no vertices
    /// would have no colour to show.
    pub fn proxy(&mut self, d: &wgpu::Device, key: &str, vb: &wgpu::Buffer, ib: &wgpu::Buffer, n_idx: u32, world: &[f32; 16], look: [f32; 4]) {
        if n_idx < 3 { return; }
        let k = (key.to_string(), 0usize);
        let (blas, vo, io) = match self.prims.get(&k) {
            Some(b) => b.clone(),
            None => {
                let size = size_of(vb, n_idx, false);
                let b = make_blas(d, key, &size);
                self.pending.push(Pending { blas: b.clone(), size, vb: vb.clone(), ib: ib.clone() });
                let ibytes = n_idx as u64 * 4;
                let (vo, io) = match (self.reserve(d, 0, vb.size()), self.reserve(d, 1, ibytes)) {
                    (Some(v), Some(i)) => {
                        self.copies.push(Copy { src: vb.clone(), src_at: 0, dst: self.pool_v.clone(), dst_at: v, size: vb.size() });
                        self.copies.push(Copy { src: ib.clone(), src_at: 0, dst: self.pool_i.clone(), dst_at: i, size: ibytes });
                        ((v / STRIDE) as u32, (i / 4) as u32)
                    }
                    _ => { eprintln!("artlux-engine: 3D view {key} is past the bounce's pools — it casts shadows but rays do not see it"); (NO_POOL, NO_POOL) }
                };
                self.prims.insert(k, (b.clone(), vo, io));
                (b, vo, io)
            }
        };
        if vo == NO_POOL || !crate::splat::rays_on() { self.list.push((blas, *world, CASTS, [NO_POOL, NO_POOL, DARK, 0], [0.0; 4], 0, 0, [0, 0])); return; }
        self.list.push((blas, *world, CASTS | SEEN, [vo, io, LIT, 0], [look[0], look[1], look[2], pack_rm(look[3], 0.0)], SCAN_REC, 0, [0, 0]));
    }

    /// T3: the last placement's shadow tint per crossing (rgba8, alpha 255 — never 0, which means "not glass").
    pub fn tint(&mut self, rgba8: u32) { if let Some(e) = self.list.last_mut() { e.6 = rgba8; } }

    /// A venue file is gone: its BLASes go with it.
    pub fn forget_file(&mut self, file: &str) { self.prims.retain(|k, _| k.0 != file); }

    /// Build what is new and the TLAS of this frame's placements (before any pass reads it), and (R4-3) fill the pools
    /// and write the instance records.
    pub fn build(&mut self, queue: &wgpu::Queue, enc: &mut wgpu::CommandEncoder) {
        for c in self.copies.drain(..) { enc.copy_buffer_to_buffer(&c.src, c.src_at, &c.dst, c.dst_at, c.size); }
        let n = self.list.len().min(MAX_INSTANCES as usize);
        let mut rec: Vec<u8> = Vec::with_capacity(n * INST_BYTES as usize);
        for (i, (blas, m, mask, off, alb, mat, tint, ext)) in self.list.iter().take(n).enumerate() {
            self.tlas[i] = Some(wgpu::TlasInstance::new(blas, affine(m), i as u32 & 0xFF_FFFF, *mask));
            for v in off { rec.extend_from_slice(&v.to_le_bytes()); }
            for v in alb { rec.extend_from_slice(&v.to_le_bytes()); }
            for v in [*mat, *tint, ext[0], ext[1]] { rec.extend_from_slice(&v.to_le_bytes()); }
        }
        if !rec.is_empty() { queue.write_buffer(&self.inst_buf, 0, &rec); }
        for i in n..self.used { self.tlas[i] = None; }
        self.used = n;
        let entries: Vec<wgpu::BlasBuildEntry> = self.pending.iter().map(|p| wgpu::BlasBuildEntry { blas: &p.blas,
            geometry: wgpu::BlasGeometries::TriangleGeometries(vec![wgpu::BlasTriangleGeometry { size: &p.size, vertex_buffer: &p.vb, first_vertex: 0,
                vertex_stride: STRIDE, index_buffer: Some(&p.ib), first_index: Some(0), transform_buffer: None, transform_buffer_offset: None }]) }).collect();
        enc.build_acceleration_structures(entries.iter(), std::iter::once(&self.tlas));
        drop(entries);
        self.pending.clear();
    }

    pub fn instances(&self) -> usize { self.used }
}

#[cfg(test)]
mod tests {
    /// R2-3: the record's packed material decodes as the shader's rec_rm does (exact in f32; 0 stays "none").
    #[test]
    fn packed_material_round_trips() {
        let dec = |w: f32| { let v = w - 1.0; let m = (v / 256.0).floor(); ((v - m * 256.0) / 255.0, m / 255.0) };
        for &(r, m) in &[(0.0f32, 0.0f32), (1.0, 0.0), (0.8, 0.0), (0.1, 1.0), (0.5, 0.5), (1.0, 1.0)] {
            let (rr, mm) = dec(super::pack_rm(r, m));
            assert!((rr - r).abs() < 0.5 / 255.0 + 1e-6 && (mm - m).abs() < 0.5 / 255.0 + 1e-6, "{r} {m} → {rr} {mm}");
        }
        assert!(super::pack_rm(0.0, 0.0) >= 1.0, "a packed material is never the 'none' 0");
    }
}
