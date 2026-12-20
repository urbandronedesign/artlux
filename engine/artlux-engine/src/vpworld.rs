//! VP3-2 — A SURFACE WHOSE PICTURE IS THE VIRTUAL WORLD SEEN FROM A TRACKED CAMERA (plans/virtual-production.md §6.1b).
//!
//! The host sends the surface's content as `{"type":"VP_CAMERA","vpCameraId":id,"world":View}` where `world` is a
//! calib3d venue (calib3d.rs `View::parse` — the same JSON a calibrated output's `calib` is) built in WORLD space:
//! every mesh's `mv` IS its `world` (an identity view), `nm` is the normal matrix of `world`, `lights.dir` is a world
//! direction, `proj` a placeholder, no `post`, not `warped`. The host cannot do better: the camera moves at the
//! tracker's rate, on this side of the IPC hop. So every tick, from the engine's own tracker (trackin.rs):
//!   proj = the camera's projection (three's PerspectiveCamera from the `vp` lens);
//!   mv   = V × world, in f64 then f32 once — three's modelViewMatrix, computed as its renderer does;
//!   nm   = the normal matrix of that mv (three's getNormalMatrix: the inverse-transpose of its 3 × 3);
//!   lights.dir rotated into view space by V (WebGLLights: transformDirection(viewMatrix));
//!   a transparent mesh's sort `z` = its world origin through P × V (three uses the bounding-sphere centre; the host
//!   does not send one, and for the screens / props of a world the origin sorts the same).
//! Then calib3d's Renderer (unlit / own materials, three's MeshBasic + MeshStandard-under-two-lights look) draws it
//! offscreen — the FIRST CUT §6.1b names; the full view3d look (RT, splats, HDRI) is VP3-4.
//!
//! ORIENTATION: calib3d draws BOTTOM-UP (GL's order, the projector raster's), and every picture the runtime holds is
//! top-down — so one flip pass copies the render into a fresh texture that becomes the surface's picture
//! (`Picture::gpu_frame`, as a shader's): the LED sampler, the projector outputs and the 3D view all read it there.
//! A fresh texture per drawn frame because a projector presenter (another thread) may still hold the last one.
//!
//! COST: a still camera with a still world redraws nothing (`key` — the matrices' bits, the world's generation, the
//! pictures it shows); a GLB still loading draws black (the shared async load, scenegpu.rs — never blocks a tick).

use crate::calib3d::{Renderer, View};
use crate::compose::Picture;
use crate::Gpu;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Arc;

/// One VP_CAMERA surface's renderer and its parsed world.
pub struct VpWorld {
    cam: String,
    /// The world as sent (its world matrices also kept in f64, by model then mesh — the View rounds to f32 on parse).
    base: View,
    worlds: Vec<Vec<[f64; 16]>>,
    /// The JSON it was parsed from (a new document with the same world keeps the renderer and its loaded GLBs).
    src: Value,
    r: Renderer,
    /// The bottom-up render target (w, h, texture) and the flip pass.
    target: Option<(u32, u32, wgpu::Texture)>,
    flip: wgpu::RenderPipeline,
    /// What the last picture was drawn from, and that picture (re-handed while nothing moved).
    key: u64,
    last: Option<wgpu::Texture>,
    said: bool,
}

/// The flip: a fullscreen triangle reading the bottom-up render row-mirrored (textureLoad, exact texels).
const FLIP: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  return vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
}
@fragment fn fs(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
  let h = i32(textureDimensions(src).y);
  return textureLoad(src, vec2<i32>(i32(p.x), h - 1 - i32(p.y)), 0);
}
"#;

fn f64s16(v: &Value) -> Option<[f64; 16]> {
    let a = v.as_array()?;
    if a.len() != 16 { return None; }
    let mut m = [0f64; 16];
    for (i, x) in a.iter().enumerate() { m[i] = x.as_f64()?; }
    Some(m)
}

/// three's Matrix3.getNormalMatrix(m4): inverse of the upper 3 × 3, transposed — column-major out. A singular matrix
/// (a zero scale) gives zeros, as three's getInverse does.
fn normal_matrix(m: &[f64; 16]) -> [f32; 9] {
    // a[c][r] = m[c*4 + r]
    let a = |c: usize, r: usize| m[c * 4 + r];
    let (n11, n21, n31) = (a(0, 0), a(0, 1), a(0, 2));
    let (n12, n22, n32) = (a(1, 0), a(1, 1), a(1, 2));
    let (n13, n23, n33) = (a(2, 0), a(2, 1), a(2, 2));
    let t11 = n33 * n22 - n32 * n23;
    let t12 = n32 * n13 - n33 * n12;
    let t13 = n23 * n12 - n22 * n13;
    let det = n11 * t11 + n21 * t12 + n31 * t13;
    if det == 0.0 { return [0.0; 9]; }
    let di = 1.0 / det;
    // three's Matrix3.invert (column-major te[]):
    let inv = [
        t11 * di, (n31 * n23 - n33 * n21) * di, (n32 * n21 - n31 * n22) * di,
        t12 * di, (n33 * n11 - n31 * n13) * di, (n31 * n12 - n32 * n11) * di,
        t13 * di, (n21 * n13 - n23 * n11) * di, (n22 * n11 - n21 * n12) * di,
    ];
    // …then transpose.
    let mut o = [0f32; 9];
    for c in 0..3 { for r in 0..3 { o[c * 3 + r] = inv[r * 3 + c] as f32; } }
    o
}

/// three's identity camera at the origin looking down −Z, under the default lens — a world shown from a camera the
/// `vp` message does not name (yet): the surface still shows SOMETHING rather than black.
fn fallback() -> ([f64; 16], [f64; 16]) {
    let mut v = [0f64; 16];
    v[0] = 1.0; v[5] = 1.0; v[10] = 1.0; v[15] = 1.0;
    (v, crate::trackin::Lens::default().projection_gl())
}

impl VpWorld {
    /// Parsed from the content's `world` — None (the verdict's refusal) when it is missing or not a venue.
    pub fn parse(world: &Value) -> Option<(View, Vec<Vec<[f64; 16]>>)> {
        let view = View::parse(world)?;
        let mut worlds = Vec::with_capacity(view.models.len());
        for m in world["models"].as_array()? {
            match m["kind"].as_str()? {
                "plane" => worlds.push(vec![f64s16(&m["world"])?]),
                _ => worlds.push(m["meshes"].as_array()?.iter().map(|x| f64s16(&x["world"])).collect::<Option<Vec<_>>>()?),
            }
        }
        if worlds.len() != view.models.len() || worlds.iter().zip(&view.models).any(|(w, m)| w.len() != m.meshes.len()) { return None; }
        Some((view, worlds))
    }

    pub fn new(gpu: &Gpu, sid: &str, cam: &str, world: &Value) -> Option<Self> {
        let (base, worlds) = Self::parse(world)?;
        let d = &gpu.device;
        let module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("vpworld flip"), source: wgpu::ShaderSource::Wgsl(FLIP.into()) });
        let flip = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("vpworld flip"), layout: None,
            vertex: wgpu::VertexState { module: &module, entry_point: Some("vs"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs"), compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState { format: wgpu::TextureFormat::Rgba8Unorm, blend: None, write_mask: wgpu::ColorWrites::ALL })] }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        });
        Some(VpWorld { cam: cam.to_string(), base, worlds, src: world.clone(), r: Renderer::new(gpu, &format!("vp:{sid}")), target: None, flip, key: 0, last: None, said: false })
    }

    /// Still the world and camera this renderer was made for?
    pub fn fits(&self, cam: &str, world: &Value) -> bool { self.cam == cam && &self.src == world }

    /// The tracked camera it draws from.
    pub fn camera(&self) -> &str { &self.cam }

    /// UX6 (Shoot mode's world switch): the same camera, ANOTHER world — re-parse it in place, KEEPING the renderer (its
    /// loaded files, textures and pipelines), so a switch costs a document, never a parse. A world preset's parked models
    /// are in the document already (`hidden`, loaded, not drawn — calib3d Model), so switching to one draws at once.
    /// False: not a world this can draw (the caller replaces the renderer, which reports why).
    pub fn rebase(&mut self, world: &Value) -> bool {
        let Some((base, worlds)) = Self::parse(world) else { return false };
        self.base = base;
        self.worlds = worlds;
        self.src = world.clone();
        self.key = 0;   // draw the new world on this tick, whatever the camera did
        true
    }

    /// The surfaces the world's meshes wear (their pictures are handed to `render`).
    pub fn surfaces(&self) -> Vec<String> { self.base.surfaces() }

    /// The world from the camera NOW, w × h, top-down — None while nothing changed since the last picture and the
    /// caller still `has` it (a new document drops a changed source's picture; then it is drawn whatever the key).
    pub fn render(&mut self, gpu: &Gpu, pictures: &HashMap<String, (u64, Arc<Picture>)>, w: u32, h: u32, has: bool) -> Option<wgpu::Texture> {
        let tr = crate::trackin::global();
        let (v, p) = match tr.and_then(|t| t.view_and_proj(&self.cam)) {
            Some((v, p, _)) => (v, p),
            None => fallback(),
        };
        if !self.said {
            self.said = true;
            eprintln!("artlux-engine: VP world drawn from tracked camera {} ({w}x{h}{})", self.cam, if tr.and_then(|t| t.lens(&self.cam)).is_some() { "" } else { ", camera not configured yet: from the origin" });
        }
        // The change key: the matrices, the size, the pictures it shows — and a GLB still loading always redraws.
        use std::hash::{Hash, Hasher};
        let mut hs = std::collections::hash_map::DefaultHasher::new();
        (v.map(f64::to_bits), p.map(f64::to_bits), w, h).hash(&mut hs);
        let mut gens: Vec<(&String, u64)> = pictures.iter().map(|(k, (g, _))| (k, *g)).collect();
        gens.sort();
        gens.hash(&mut hs);
        let key = hs.finish();
        if has && key == self.key && self.last.is_some() && !self.r.loading() { return None; }
        self.key = key;

        // The world as the camera sees it: proj, every mesh's model-view, normal matrix, sort depth, the lights.
        let mut view = self.base.clone();
        view.proj = p.map(|x| x as f32);
        let pv = crate::trackin::mul4_pub(&p, &v);
        for (m, ws) in view.models.iter_mut().zip(&self.worlds) {
            for (xf, wm) in m.meshes.iter_mut().zip(ws) {
                let mv = crate::trackin::mul4_pub(&v, wm);
                xf.mv = mv.map(|x| x as f32);
                if let Some(o) = &mut xf.own {
                    o.nm = normal_matrix(&mv);
                    let c = [wm[12], wm[13], wm[14]];
                    let cl = [0, 1, 2, 3].map(|r| pv[r] * c[0] + pv[4 + r] * c[1] + pv[8 + r] * c[2] + pv[12 + r]);
                    o.z = if cl[3] != 0.0 { (cl[2] / cl[3]) as f32 } else { 0.0 };
                }
            }
        }
        if let Some(l) = &mut view.lights {
            let d = l.dir.map(|x| x as f64);
            let r = [0, 1, 2].map(|k| v[k] * d[0] + v[4 + k] * d[1] + v[8 + k] * d[2]);
            let n = (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]).sqrt();
            if n > 0.0 { l.dir = r.map(|x| (x / n) as f32); }
        }

        let d = &gpu.device;
        if self.target.as_ref().map(|t| (t.0, t.1)) != Some((w, h)) {
            let t = d.create_texture(&wgpu::TextureDescriptor { label: Some("vpworld render"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
            self.target = Some((w, h, t));
        }
        let tv = self.target.as_ref().unwrap().2.create_view(&Default::default());
        self.r.draw(gpu, &view, pictures, &tv, w, h, 1.0);
        let out = d.create_texture(&wgpu::TextureDescriptor { label: Some("vpworld picture"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
        let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.flip.get_bind_group_layout(0),
            entries: &[wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&tv) }] });
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let ov = out.create_view(&Default::default());
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("vpworld flip"), color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: &ov, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })], ..Default::default() });
            pass.set_pipeline(&self.flip);
            pass.set_bind_group(0, &bind, &[]);
            pass.draw(0..3, 0..1);
        }
        gpu.queue.submit([enc.finish()]);
        self.last = Some(out.clone());
        Some(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn normal_matrix_of_a_rotation_is_itself_and_of_a_scale_its_inverse() {
        // 90° about Y (column-major), translated: the normal matrix is the rotation.
        let m = [0., 0., -1., 0., 0., 1., 0., 0., 1., 0., 0., 0., 5., 6., 7., 1.];
        let n = normal_matrix(&m);
        assert_eq!(n, [0., 0., -1., 0., 1., 0., 1., 0., 0.]);
        let s = [2., 0., 0., 0., 0., 4., 0., 0., 0., 0., 0.5, 0., 0., 0., 0., 1.];
        assert_eq!(normal_matrix(&s), [0.5, 0., 0., 0., 0.25, 0., 0., 0., 2.]);
    }
    #[test]
    fn a_world_without_models_or_with_a_bad_matrix_is_refused() {
        assert!(VpWorld::parse(&serde_json::json!({})).is_none());
        let id = [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];
        let ok = serde_json::json!({ "proj": id, "models": [{ "id": "p", "kind": "plane", "w": 1, "h": 1, "mv": id, "world": id, "src": { "surface": "s" } }] });
        assert!(VpWorld::parse(&ok).is_some());
        let bad = serde_json::json!({ "proj": id, "models": [{ "id": "p", "kind": "plane", "w": 1, "h": 1, "mv": id, "world": [1, 2], "src": { "surface": "s" } }] });
        assert!(VpWorld::parse(&bad).is_none());
    }
}
