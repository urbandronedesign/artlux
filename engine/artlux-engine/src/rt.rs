//! R1-2 (plans/engine-r-pathtracing-dlss.md) — THE 3D VIEW'S SCENE FOR RAYS: acceleration structures.
//!
//! A BLAS (bottom level) per piece of geometry — each venue file's primitives, in their own space, built once when the
//! file is uploaded (`scenegpu` gives their buffers BLAS_INPUT on a ray-tracing device), and the unit quad every flat
//! screen and Rendered's stage floor are drawn from. A TLAS (top level) of their PLACEMENTS — each a BLAS and its world
//! matrix — refilled from the frame's placements and rebuilt every frame the view draws (hundreds of instances: a
//! fraction of a millisecond), the heads' housings (R1-3: the unit cube and barrel) among them. Each placement carries a
//! MASK: `CASTS` for what throws a shadow (a mesh in its own material, a housing, the floor — the shadow atlas's casters:
//! not a picture, projected content or glass, as the editor's MeshBasic screens cast none), `SEEN` for everything.
//! Shaders read it through `acceleration_structure`
//! (binding 16 of the lights group) with inline ray queries (DXR 1.1) — only on a device that offers them (Gpu::has_rt).
use std::collections::HashMap;

/// The most placements the TLAS holds (64 B each on the GPU, plus the build's scratch).
pub const MAX_INSTANCES: u32 = 1 << 16;
/// Every vertex the 3D view draws is 8 floats (position, normal, uv): positions first.
const STRIDE: u64 = 32;
/// Instance masks: throws shadows (shadow rays look for this bit only), and is seen (every other ray).
pub const CASTS: u8 = 1;
pub const SEEN: u8 = 2;

/// A geometry waiting for its BLAS build (the next `build`).
struct Pending { blas: wgpu::Blas, size: wgpu::BlasTriangleGeometrySizeDescriptor, vb: wgpu::Buffer, ib: wgpu::Buffer }

pub struct RtScene {
    pub tlas: wgpu::Tlas,
    /// Per geometry — (venue file, primitive), or ("@quad" / "@cube" / "@barrel", 0) for the 3D view's own meshes: its BLAS.
    prims: HashMap<(String, usize), wgpu::Blas>,
    pending: Vec<Pending>,
    /// This frame's placements: a BLAS, its world matrix (column-major, the 3D view's) and its mask.
    list: Vec<(wgpu::Blas, [f32; 16], u8)>,
    /// How many TLAS slots the last build filled (the rest are cleared).
    used: usize,
}

fn size_of(vb: &wgpu::Buffer, n_idx: u32) -> wgpu::BlasTriangleGeometrySizeDescriptor {
    wgpu::BlasTriangleGeometrySizeDescriptor {
        vertex_format: wgpu::VertexFormat::Float32x3,
        vertex_count: (vb.size() / STRIDE) as u32,
        index_format: Some(wgpu::IndexFormat::Uint32),
        index_count: Some(n_idx),
        // Opaque: a hit is a hit — no any-hit pass (alpha-masked leaves are a later refinement).
        flags: wgpu::AccelerationStructureGeometryFlags::OPAQUE,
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
        RtScene { tlas, prims: HashMap::new(), pending: Vec::new(), list: Vec::new(), used: 0 }
    }

    /// A new frame's placements.
    pub fn begin(&mut self) { self.list.clear(); }

    /// A geometry placed at `world` with `mask` — a venue primitive (file, index) or one of the 3D view's own meshes
    /// ("@quad" for screens and the floor, "@cube" / "@barrel" for housings). Its BLAS is made, and queued for building,
    /// the first time it is seen.
    pub fn geom(&mut self, d: &wgpu::Device, file: &str, index: usize, vb: &wgpu::Buffer, ib: &wgpu::Buffer, n_idx: u32, world: &[f32; 16], mask: u8) {
        if n_idx < 3 { return; }
        let key = (file.to_string(), index);
        let blas = match self.prims.get(&key) {
            Some(b) => b.clone(),
            None => {
                let size = size_of(vb, n_idx);
                let b = make_blas(d, file, &size);
                self.pending.push(Pending { blas: b.clone(), size, vb: vb.clone(), ib: ib.clone() });
                self.prims.insert(key, b.clone());
                b
            }
        };
        self.list.push((blas, *world, mask));
    }

    /// A venue file is gone: its BLASes go with it.
    pub fn forget_file(&mut self, file: &str) { self.prims.retain(|k, _| k.0 != file); }

    /// Build what is new and the TLAS of this frame's placements (before any pass reads it).
    pub fn build(&mut self, enc: &mut wgpu::CommandEncoder) {
        let n = self.list.len().min(MAX_INSTANCES as usize);
        for (i, (blas, m, mask)) in self.list.iter().take(n).enumerate() {
            self.tlas[i] = Some(wgpu::TlasInstance::new(blas, affine(m), i as u32 & 0xFF_FFFF, *mask));
        }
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
