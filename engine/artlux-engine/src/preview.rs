//! THE EDITOR'S PREVIEW OF THE ENGINE'S FILMS (plans/engine-optimisation-and-deferred-3d.md "What is NOT in this plan":
//! the editor's own 4K HAP preview decode — ~300 % of a core in a HAP Q scene of the H4K soak).
//!
//! While the engine draws the show, the editor still decoded every HAP film itself, at full size, only to show it on
//! its Stage: the main process read and unpacked each frame, copied it across IPC to the renderer (~8 MB a 4K HAP Q
//! frame), and the renderer uploaded it. The engine already has that frame on the GPU. So the engine hands the editor
//! a PREVIEW of it — the frame shrunk to at most `max` pixels on its longer side, into a texture main can import —
//! and the editor stops decoding that film while previews keep coming (plugins/hap enginePreview.ts).
//!
//! Main decides WHEN (engineHost.ts `previewWanted`): only while nothing the APP draws could show the preview — the
//! engine owns the wire (or the output is off) and every projector output — because the editor's picture of a film
//! also feeds the app's own LEDs and the projector windows it keeps, and those must stay full size.
//!
//! The protocol (newline-delimited JSON, as every message):
//!   main → engine   {"type":"previewOn","pid":P,"max":M}   previews for main's process P; {"type":"previewOff"}
//!   engine → main   {"type":"previewSlots","rid":R,"path":…,"w":W,"h":H,"handles":["0x…",…]}   a RING for a film:
//!                   PREVIEW_SLOTS shareable BGRA textures, their handles duplicated INTO main's process
//!   engine → main   {"type":"preview","rid":R,"slot":I,"idx":N}   slot I holds frame N of the film, its GPU work done
//!   main → engine   {"type":"previewFree","rid":R,"slot":I}   the editor no longer shows slot I — reuse it
//!   engine → main   {"type":"previewGone","rid":R}            the ring is dropped (the film left, previews off)
//!   main → engine   {"type":"previewForget","rid":R}          main will import none of its handles again
//! A slot is drawn into only while FREE, and main frees a slot only once the editor has REPLACED the frame it showed
//! from it — so the engine never writes into a picture on screen (with three slots: one shown, one in flight, one to
//! draw). The handles main holds are closed by the ENGINE (DuplicateHandle with DUPLICATE_CLOSE_SOURCE — Node cannot
//! close a handle), and only after main's `previewForget`: closing on `previewGone` could close a handle main is
//! still about to import from an earlier `preview`, and a reused handle value would import another object.
use crate::compose::Picture;
use crate::Gpu;
use std::collections::HashMap;
use std::io::Write;

/// Slots per film: one the editor shows, one on its way, one to draw into.
pub const PREVIEW_SLOTS: usize = 3;

struct Ring {
    path: String,
    w: u32,
    h: u32,
    slots: Vec<crate::share::Slot>,
    /// The slot handles' values in MAIN's process (closed there by `forget`).
    remote: Vec<u64>,
    free: Vec<bool>,
    next: usize,
    /// The frame last drawn into the ring (its index; u64::MAX none).
    drawn: u64,
    /// Dropped: waiting for main's `previewForget` before its handles are closed.
    gone: bool,
    /// The process `remote` lives in (kept per ring: a `previewOff` forgets the pid before main answers).
    pid: u32,
}

pub struct Previews {
    pid: Option<u32>,
    max: u32,
    rings: HashMap<u64, Ring>,
    next_rid: u64,
    pipe: Option<(wgpu::RenderPipeline, wgpu::BindGroupLayout, wgpu::Sampler)>,
    /// Films a ring could not be made for (a shared texture refused) — not tried again until previews restart.
    failed: std::collections::HashSet<String>,
    shown: u64,
}

impl Default for Previews {
    fn default() -> Self { Previews { pid: None, max: 1024, rings: HashMap::new(), next_rid: 1, pipe: None, failed: Default::default(), shown: 0 } }
}

fn say(line: serde_json::Value) {
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
}

/// Close a handle that lives in process `pid` (a duplicate we made there).
fn close_remote(pid: u32, value: u64) {
    use windows::Win32::Foundation::{CloseHandle, DuplicateHandle, DUPLICATE_CLOSE_SOURCE, HANDLE};
    use windows::Win32::System::Threading::{OpenProcess, PROCESS_DUP_HANDLE};
    unsafe {
        if let Ok(p) = OpenProcess(PROCESS_DUP_HANDLE, false, pid) {
            let _ = DuplicateHandle(p, HANDLE(value as usize as *mut _), HANDLE::default(), std::ptr::null_mut(), 0, false, DUPLICATE_CLOSE_SOURCE);
            let _ = CloseHandle(p);
        }
    }
}

/// The frame shrunk into a slot: each output pixel the average of n × n bilinear taps over its footprint (a 4K frame
/// into a 1024 preview is ~3.75 source pixels a side — one tap would alias), the picture's premultiplied colour
/// divided back to straight alpha (what a VideoFrame is drawn as).
const BLIT_WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
// crop: the visible rect in uv (x, y, w, h); k: taps a side, 1 / taps, 0, 0.
struct P { crop: vec4<f32>, k: vec4<f32> };
@group(0) @binding(2) var<uniform> p: P;
struct O { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs(@builtin(vertex_index) i: u32) -> O {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  var o: O;
  o.pos = vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  o.uv = vec2<f32>(x, y);
  return o;
}
@fragment fn fs(i: O) -> @location(0) vec4<f32> {
  let px = fwidth(i.uv);   // one output pixel, in the output's uv
  let n = i32(p.k.x);
  var acc = vec4<f32>(0.0);
  for (var y = 0; y < n; y = y + 1) {
    for (var x = 0; x < n; x = x + 1) {
      let o = (vec2<f32>(f32(x), f32(y)) + 0.5) * p.k.y - 0.5;
      let uv = p.crop.xy + (i.uv + o * px) * p.crop.zw;
      acc = acc + textureSampleLevel(src, smp, uv, 0.0);
    }
  }
  let c = acc / f32(n * n);
  return vec4<f32>(select(vec3<f32>(0.0), c.rgb / c.a, c.a > 0.0), c.a);
}
"#;

impl Previews {
    /// `previewOn` / `previewOff` / `previewFree` / `previewForget`.
    pub fn message(&mut self, m: &serde_json::Value) {
        match m["type"].as_str() {
            Some("previewOn") => {
                let pid = m["pid"].as_u64().map(|p| p as u32);
                if pid != self.pid { self.drop_all(); }
                self.pid = pid;
                self.max = m["max"].as_u64().unwrap_or(1024).clamp(64, 4096) as u32;
                self.failed.clear();
            }
            Some("previewOff") => { self.drop_all(); self.pid = None; }
            Some("previewFree") => {
                if let (Some(r), Some(i)) = (m["rid"].as_u64().and_then(|r| self.rings.get_mut(&r)), m["slot"].as_u64()) {
                    if let Some(f) = r.free.get_mut(i as usize) { *f = true; }
                }
            }
            Some("previewForget") => {
                if let Some(rid) = m["rid"].as_u64() {
                    if self.rings.get(&rid).is_some_and(|r| r.gone) { self.forget(rid); }
                }
            }
            _ => {}
        }
    }

    /// Previews asked for (main has said where to send them).
    pub fn on(&self) -> bool { self.pid.is_some() }

    fn forget(&mut self, rid: u64) {
        if let Some(r) = self.rings.remove(&rid) {
            for v in &r.remote { close_remote(r.pid, *v); }
            drop(r);   // our own handles close with the slots
        }
    }

    /// Every live ring announced gone (main answers each with `previewForget`).
    fn drop_all(&mut self) {
        let live: Vec<u64> = self.rings.iter().filter(|(_, r)| !r.gone).map(|(k, _)| *k).collect();
        for rid in live { self.gone(rid); }
    }
    fn gone(&mut self, rid: u64) {
        if let Some(r) = self.rings.get_mut(&rid) {
            r.gone = true;
            say(serde_json::json!({ "type": "previewGone", "rid": rid }));
        }
    }

    /// This tick's films: (path, frame index, picture) — each film once. A new frame of a film is shrunk into a free slot
    /// of its ring and announced once the GPU has finished it; a film no longer drawn drops its ring.
    pub fn publish(&mut self, gpu: &Gpu, films: &[(String, u64, &Picture)]) {
        // Completed work announces itself (on_submitted_work_done) from inside a poll.
        let _ = gpu.device.poll(wgpu::PollType::Poll);
        let Some(pid) = self.pid else { return };
        let stale: Vec<u64> = self.rings.iter().filter(|(_, r)| !r.gone && !films.iter().any(|f| f.0 == r.path)).map(|(k, _)| *k).collect();
        for rid in stale { self.gone(rid); }
        for (path, idx, pic) in films {
            let Some(tex) = pic.tex.as_ref() else { continue };
            if self.failed.contains(path) { continue; }
            let [cx, cy, cw, ch] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            if cw == 0 || ch == 0 { continue; }
            let s = (self.max as f32 / cw.max(ch) as f32).min(1.0);
            let (w, h) = (((cw as f32 * s).round() as u32).max(1), ((ch as f32 * s).round() as u32).max(1));
            // The film's ring, made (or remade at a new size) here.
            let rid = match self.rings.iter().find(|(_, r)| !r.gone && &r.path == path).map(|(k, r)| (*k, r.w == w && r.h == h)) {
                Some((rid, true)) => rid,
                found => {
                    if let Some((old, _)) = found { self.gone(old); }
                    match make_ring(gpu, pid, w, h) {
                        Ok((slots, remote)) => {
                            let rid = self.next_rid;
                            self.next_rid += 1;
                            say(serde_json::json!({ "type": "previewSlots", "rid": rid, "path": path, "w": w, "h": h,
                                "handles": remote.iter().map(|v| format!("{v:#x}")).collect::<Vec<_>>() }));
                            eprintln!("artlux-engine: preview: {path} → the editor at {w}×{h} (from {cw}×{ch})");
                            self.rings.insert(rid, Ring { path: path.clone(), w, h, slots, remote, free: vec![true; PREVIEW_SLOTS], next: 0, drawn: u64::MAX, gone: false, pid });
                            rid
                        }
                        Err(e) => {
                            eprintln!("artlux-engine: preview: no shared texture for {path} ({e}) — the editor decodes it itself");
                            self.failed.insert(path.clone());
                            continue;
                        }
                    }
                }
            };
            let r = self.rings.get_mut(&rid).expect("made above");
            if r.drawn == *idx { continue; }
            let Some(i) = (0..PREVIEW_SLOTS).map(|k| (r.next + k) % PREVIEW_SLOTS).find(|&i| r.free[i]) else { continue };
            // The pipeline, once.
            if self.pipe.is_none() {
                let d = &gpu.device;
                let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("preview"), source: wgpu::ShaderSource::Wgsl(BLIT_WGSL.into()) });
                let layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: Some("preview"), entries: &[
                    wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: true }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }, count: None },
                    wgpu::BindGroupLayoutEntry { binding: 1, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering), count: None },
                    wgpu::BindGroupLayoutEntry { binding: 2, visibility: wgpu::ShaderStages::FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None },
                ] });
                let pl = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout)], immediate_size: 0 });
                let pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor { label: Some("preview"), layout: Some(&pl),
                    vertex: wgpu::VertexState { module: &m, entry_point: Some("vs"), compilation_options: Default::default(), buffers: &[] },
                    fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs"), compilation_options: Default::default(), targets: &[Some(wgpu::TextureFormat::Bgra8Unorm.into())] }),
                    primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None });
                let samp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear,
                    address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
                self.pipe = Some((pipe, layout, samp));
            }
            let (pipe, layout, samp) = self.pipe.as_ref().expect("made above");
            let (tw, th) = (tex.width() as f32, tex.height() as f32);
            let taps = ((cw as f32 / w as f32).max(ch as f32 / h as f32).ceil() as u32).clamp(1, 4);
            let u: [f32; 8] = [cx as f32 / tw, cy as f32 / th, cw as f32 / tw, ch as f32 / th, taps as f32, 1.0 / taps as f32, 0.0, 0.0];
            let ub = wgpu::util::DeviceExt::create_buffer_init(&gpu.device, &wgpu::util::BufferInitDescriptor { label: Some("preview"),
                contents: &u.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>(), usage: wgpu::BufferUsages::UNIFORM });
            let view = tex.create_view(&Default::default());
            let bind = gpu.device.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout, entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&view) },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(samp) },
                wgpu::BindGroupEntry { binding: 2, resource: ub.as_entire_binding() },
            ] });
            let mut enc = gpu.device.create_command_encoder(&Default::default());
            {
                let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("preview"),
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &r.slots[i].view, depth_slice: None, resolve_target: None,
                        ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } })],
                    ..Default::default() });
                pass.set_pipeline(pipe);
                pass.set_bind_group(0, &bind, &[]);
                pass.draw(0..3, 0..1);
            }
            gpu.queue.submit([enc.finish()]);
            r.free[i] = false;
            r.next = (i + 1) % PREVIEW_SLOTS;
            r.drawn = *idx;
            self.shown += 1;
            // Announced only once the GPU has FINISHED it: the editor may read the texture the moment it hears.
            let (idx, slot) = (*idx, i);
            gpu.queue.on_submitted_work_done(move || say(serde_json::json!({ "type": "preview", "rid": rid, "slot": slot, "idx": idx })));
        }
    }
}

fn make_ring(gpu: &Gpu, pid: u32, w: u32, h: u32) -> Result<(Vec<crate::share::Slot>, Vec<u64>), String> {
    let mut slots = Vec::new();
    let mut remote = Vec::new();
    for _ in 0..PREVIEW_SLOTS {
        let s = crate::share::create_slot_as(gpu, w, h, windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM, wgpu::TextureFormat::Bgra8Unorm, wgpu::TextureUsages::RENDER_ATTACHMENT)?;
        match crate::share::duplicate_into(s.local, pid) {
            Ok(v) => remote.push(v),
            Err(e) => {
                for v in &remote { close_remote(pid, *v); }
                return Err(e);
            }
        }
        slots.push(s);
    }
    Ok((slots, remote))
}
