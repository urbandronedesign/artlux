//! THE EDITOR'S PREVIEW OF THE ENGINE'S FILMS (plans/engine-optimisation-and-deferred-3d.md "What is NOT in this plan":
//! the editor's own 4K HAP preview decode — ~300 % of a core in a HAP Q scene of the H4K soak; MP4 too, on the owner's
//! ask: its WebCodecs decode is on the GPU, but a second decoder per film is a second session on the video engine).
//!
//! While the engine draws the show, the editor still decoded every film itself, at full size, only to show it on its
//! Stage. The engine already has that frame on the GPU. So the engine hands the editor a PREVIEW of it — the frame
//! shrunk to at most `max` pixels on its longer side, into a texture main can import — and the editor stops decoding
//! that film while previews keep coming (the SDK's createEnginePreviews, used by plugins/hap and plugins/mp4).
//!
//! Main decides WHEN (engineHost.ts `previewBlocker`): only while nothing the APP draws could show the preview — the
//! engine owns the wire (or the output is off) and every projector output — because the editor's picture of a film
//! also feeds the app's own LEDs and the projector windows it keeps, and those must stay full size.
//!
//! THE TEXTURE MAIN IMPORTS IS SPOUT'S KIND — A D3D11 TEXTURE WITH A KEYED MUTEX. The first version shared the engine's
//! own D3D12 textures (share.rs slots: NT handle, no mutex) in a ring of three, freed once the editor had replaced the
//! frame. It imported and showed fine — and Chromium's GPU process died 1–3 times in every run within seconds
//! (exit_code=34, measured over six runs; never with the previews off); more slots and a later free changed nothing.
//! Chromium (Dawn) synchronises an imported texture on its keyed mutex, key 0 — the Spout addon's protocol
//! (native/spout-receiver/src/share.rs), an hour clean in the venue soak. So: the frame is drawn on D3D12 into one of two
//! shared intermediates, and once that GPU work is DONE a D3D11 device on the engine's adapter (spout.rs
//! `d3d11_on_engine_adapter`) takes the film's keyed mutex, copies it in, flushes, releases — then announces it.
//!
//! The protocol (newline-delimited JSON, as every message):
//!   main → engine   {"type":"previewOn","pid":P,"max":M}   previews for main's process P; {"type":"previewOff"}
//!   engine → main   {"type":"previewSlots","rid":R,"path":…,"kind":"hap"|"mp4","w":W,"h":H,"handles":["0x…"]}   a film's
//!                   keyed-mutex texture, its handle duplicated INTO main's process
//!   engine → main   {"type":"preview","rid":R,"slot":0,"idx":N}   it holds frame N (a HAP frame's index, an MP4 frame's
//!                   absolute time in µs — runtime.rs `gens` >> 2), copied and released
//!   engine → main   {"type":"previewGone","rid":R}            the film is dropped (it left, previews off)
//!   main → engine   {"type":"previewForget","rid":R}          main will import its handle no more
//! The handle main holds is closed by the ENGINE (DuplicateHandle with DUPLICATE_CLOSE_SOURCE — Node cannot close a
//! handle), and only after main's `previewForget`: closing on `previewGone` could close a handle main is still about to
//! import from an earlier `preview`, and a reused handle value would import another object.
//!
//! WATCHED SURFACES (plans/vp-ux.md §5.1 — the VP Camera View): the same door for a SURFACE's picture the editor cannot
//! draw itself (a Virtual camera surface: the engine renders it, the app never does). Unlike a film preview it REPLACES
//! nothing in the app, so it is not gated on who owns the wire: main asks for exactly the surfaces a mounted Camera View
//! shows, and nothing is sent once it unmounts.
//!   main → engine   {"type":"previewWatch","pid":P,"max":M,"surfaces":["sid",…]}   ([] = none)
//!   engine → main   previewSlots / preview / previewGone as above, with `"kind":"surface"` and `path` = the surface id;
//!                   `idx` is the picture's generation. A watched picture is shrunk at most every WATCH_GAP_MS (20 Hz).
use crate::compose::Picture;
use crate::Gpu;
use std::collections::HashMap;
use std::io::Write;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use windows::core::Interface;
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::Graphics::Direct3D11::*;
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::{IDXGIKeyedMutex, IDXGIResource1};

/// The D3D12 intermediates a film's frames are drawn into, in turn — one copied while the next is drawn.
const MIDS: usize = 2;
/// The keyed mutex's key (Dawn's, with no fence handle — the Spout addon's MUTEX_KEY).
const MUTEX_KEY: u64 = 0;
/// How long the render thread waits for the editor to let go of the texture before trying again next tick.
const ACQUIRE_MS: u32 = 4;
const DXGI_SHARED_RESOURCE_READ: u32 = 0x8000_0000;
const DXGI_SHARED_RESOURCE_WRITE: u32 = 0x0000_0001;
/// No frame waiting in an intermediate.
const NONE: u64 = u64::MAX;
/// A watched surface's preview is shrunk at most this often (20 Hz — the Camera View blits at ≤ 20 Hz anyway).
const WATCH_GAP_MS: u128 = 50;
/// The codec name of a watched surface's ring.
pub const SURFACE: &str = "surface";

struct Ring {
    path: String,
    /// The codec ("hap" / "mp4"): which of the editor's players takes the frames.
    kind: &'static str,
    w: u32,
    h: u32,
    /// The D3D12 intermediates (the engine draws them) and the same textures opened on the D3D11 device.
    mids: Vec<crate::share::Slot>,
    mids11: Vec<ID3D11Texture2D>,
    /// Per intermediate: the frame drawn into it whose GPU work is DONE (set by on_submitted_work_done), NONE if none.
    done: Vec<Arc<AtomicU64>>,
    /// Per intermediate: the frame drawn into it, still on the GPU or not yet copied (NONE: free to draw).
    pending: Vec<u64>,
    next: usize,
    /// The keyed-mutex texture main imports, our handle to it, and that handle's value in MAIN's process.
    dest: ID3D11Texture2D,
    dest_local: HANDLE,
    remote: u64,
    /// The frame last drawn (its index / time; NONE none).
    drawn: u64,
    /// Dropped: waiting for main's `previewForget` before its handle is closed.
    gone: bool,
    pid: u32,
    /// When the last frame was drawn (a watched surface is throttled to WATCH_GAP_MS).
    drawn_at: Option<std::time::Instant>,
}
impl Drop for Ring {
    fn drop(&mut self) { unsafe { let _ = CloseHandle(self.dest_local); } }
}

pub struct Previews {
    pid: Option<u32>,
    max: u32,
    rings: HashMap<u64, Ring>,
    next_rid: u64,
    pipe: Option<(wgpu::RenderPipeline, wgpu::BindGroupLayout, wgpu::Sampler)>,
    d3d11: Option<(ID3D11Device, ID3D11DeviceContext)>,
    /// Films a ring could not be made for (a shared texture refused) — not tried again until previews restart.
    failed: std::collections::HashSet<String>,
    /// Watched surfaces (`previewWatch`): main's pid, the preview size, the surface ids.
    watch_pid: Option<u32>,
    watch_max: u32,
    watch: Vec<String>,
    /// KC1: watched surfaces whose picture is TRANSPARENT (a Key with no world behind, premultiplied): their preview keeps
    /// its alpha (straight, as a film's), so the editor's 3D view can cut it out; every other watched surface is opaque.
    alpha: std::collections::HashSet<String>,
}

impl Default for Previews {
    fn default() -> Self { Previews { pid: None, max: 1024, rings: HashMap::new(), next_rid: 1, pipe: None, d3d11: None, failed: Default::default(), watch_pid: None, watch_max: 960, watch: Vec::new(), alpha: Default::default() } }
}

fn say(line: serde_json::Value) {
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
}

/// Close a handle that lives in process `pid` (a duplicate we made there).
fn close_remote(pid: u32, value: u64) {
    use windows::Win32::Foundation::{DuplicateHandle, DUPLICATE_CLOSE_SOURCE};
    use windows::Win32::System::Threading::{OpenProcess, PROCESS_DUP_HANDLE};
    unsafe {
        if let Ok(p) = OpenProcess(PROCESS_DUP_HANDLE, false, pid) {
            let _ = DuplicateHandle(p, HANDLE(value as usize as *mut _), HANDLE::default(), std::ptr::null_mut(), 0, false, DUPLICATE_CLOSE_SOURCE);
            let _ = CloseHandle(p);
        }
    }
}

/// The frame shrunk into an intermediate: each output pixel the average of n × n bilinear taps over its footprint (a 4K
/// frame into a 1024 preview is ~3.75 source pixels a side — one tap would alias), the picture's premultiplied colour
/// divided back to straight alpha (what a VideoFrame is drawn as).
const BLIT_WGSL: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
// crop: the visible rect in uv (x, y, w, h); k: taps a side, 1 / taps, opaque (a watched surface: 1), 0.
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
  // A watched SURFACE is shown as the screen shows it — over black, opaque. (A Virtual camera's render leaves alpha 0:
  // divided back to straight alpha, the whole picture was transparent and the Camera View drew nothing.) KC1: a
  // transparent Key keeps its alpha (k.z 0), divided back to straight like a film's.
  if (p.k.z > 0.5) { return vec4<f32>(c.rgb, 1.0); }
  return vec4<f32>(select(vec3<f32>(0.0), c.rgb / c.a, c.a > 0.0), c.a);
}
"#;

impl Previews {
    /// `previewOn` / `previewOff` / `previewForget`.
    pub fn message(&mut self, m: &serde_json::Value) {
        match m["type"].as_str() {
            Some("previewOn") => {
                let pid = m["pid"].as_u64().map(|p| p as u32);
                if pid != self.pid { self.drop_all(); }
                self.pid = pid;
                self.max = m["max"].as_u64().unwrap_or(1024).clamp(64, 4096) as u32;
                self.failed.clear();
            }
            // Films only: a watched surface is not the app's to decode, so the wire's owner does not gate it.
            Some("previewOff") => { self.drop_films(); self.pid = None; }
            Some("previewWatch") => {
                self.watch_pid = m["pid"].as_u64().map(|p| p as u32);
                self.watch_max = m["max"].as_u64().unwrap_or(960).clamp(64, 4096) as u32;
                self.watch = m["surfaces"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect();
                if self.watch_pid.is_none() { self.watch.clear(); }
                let drop: Vec<u64> = self.rings.iter().filter(|(_, r)| !r.gone && r.kind == SURFACE && !self.watch.contains(&r.path)).map(|(k, _)| *k).collect();
                for rid in drop { self.gone(rid); }
                let w = self.watch.clone();
                self.failed.retain(|p| !w.contains(p));
            }
            Some("previewForget") => {
                if let Some(rid) = m["rid"].as_u64() {
                    if self.rings.get(&rid).is_some_and(|r| r.gone) {
                        if let Some(r) = self.rings.remove(&rid) { close_remote(r.pid, r.remote); }
                    }
                }
            }
            _ => {}
        }
    }

    /// Previews asked for (main has said where to send them) — films, watched surfaces, or both.
    pub fn on(&self) -> bool { self.pid.is_some() || self.watching() }
    /// Film previews asked for (the app has stopped needing its own decode).
    pub fn films_on(&self) -> bool { self.pid.is_some() }
    /// A Camera View is open on at least one surface: the engine must draw its sources even if it owns nothing.
    pub fn watching(&self) -> bool { self.watch_pid.is_some() && !self.watch.is_empty() }
    /// KC1: the surfaces whose picture carries alpha this tick (runtime: the transparent Keys).
    pub fn set_alpha(&mut self, ids: std::collections::HashSet<String>) { self.alpha = ids; }
    /// The surfaces watched (their pictures go to the editor, throttled).
    pub fn watched(&self) -> &[String] { &self.watch }

    fn drop_films(&mut self) {
        let live: Vec<u64> = self.rings.iter().filter(|(_, r)| !r.gone && r.kind != SURFACE).map(|(k, _)| *k).collect();
        for rid in live { self.gone(rid); }
    }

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

    /// This tick's films: (path, codec, frame, picture) — each film once. A new frame is shrunk into a free intermediate;
    /// an intermediate whose GPU work is done is copied into the film's keyed-mutex texture and announced; a film no
    /// longer drawn drops its texture.
    pub fn publish(&mut self, gpu: &Gpu, films: &[(String, &'static str, u64, &Picture)]) {
        // Finished draws flag themselves (on_submitted_work_done) from inside a poll.
        let _ = gpu.device.poll(wgpu::PollType::Poll);
        let Some(pid) = self.pid.or(self.watch_pid) else { return };
        let stale: Vec<u64> = self.rings.iter().filter(|(_, r)| !r.gone && !films.iter().any(|f| f.0 == r.path)).map(|(k, _)| *k).collect();
        for rid in stale { self.gone(rid); }
        // 1. Copy what the GPU finished (the newest per film) into its keyed-mutex texture, and announce it.
        if let Some((_, ctx)) = self.d3d11.as_ref() {
            for (rid, r) in self.rings.iter_mut().filter(|(_, r)| !r.gone) {
                let ready = (0..MIDS).filter(|&i| r.pending[i] != NONE && r.done[i].load(Ordering::Acquire) == r.pending[i]).max_by_key(|&i| r.pending[i]);
                let Some(i) = ready else { continue };
                let Ok(mutex) = r.dest.cast::<IDXGIKeyedMutex>() else { continue };
                // The editor (Dawn) holds the key while it reads: skip this tick, never block the render thread.
                if unsafe { mutex.AcquireSync(MUTEX_KEY, ACQUIRE_MS) }.is_err() { continue; }
                unsafe {
                    ctx.CopyResource(&r.dest, &r.mids11[i]);
                    // Submitted before the key goes back: the mutex orders only work handed to the GPU.
                    ctx.Flush();
                    let _ = mutex.ReleaseSync(MUTEX_KEY);
                }
                let idx = r.pending[i];
                // Every finished intermediate at or before this frame is free again (an older one is superseded).
                for k in 0..MIDS { if r.pending[k] != NONE && r.done[k].load(Ordering::Acquire) == r.pending[k] && r.pending[k] <= idx { r.pending[k] = NONE; } }
                say(serde_json::json!({ "type": "preview", "rid": rid, "slot": 0, "idx": idx }));
            }
        }
        // 2. Draw each film's new frame into a free intermediate.
        for (path, kind, idx, pic) in films {
            let Some(tex) = pic.tex.as_ref() else { continue };
            if self.failed.contains(path) { continue; }
            let [cx, cy, cw, ch] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            if cw == 0 || ch == 0 { continue; }
            let max = if *kind == SURFACE { self.watch_max } else { self.max };
            let s = (max as f32 / cw.max(ch) as f32).min(1.0);
            let (w, h) = (((cw as f32 * s).round() as u32).max(1), ((ch as f32 * s).round() as u32).max(1));
            let rid = match self.rings.iter().find(|(_, r)| !r.gone && &r.path == path).map(|(k, r)| (*k, r.w == w && r.h == h && r.kind == *kind)) {
                Some((rid, true)) => rid,
                found => {
                    if let Some((old, _)) = found { self.gone(old); }
                    if self.d3d11.is_none() {
                        match crate::spout::d3d11_on_engine_adapter(gpu) {
                            Ok(d) => self.d3d11 = Some(d),
                            Err(e) => { eprintln!("artlux-engine: preview: no D3D11 device ({e}) — the editor decodes its films itself"); self.failed.insert(path.clone()); continue; }
                        }
                    }
                    let dev = &self.d3d11.as_ref().expect("made above").0;
                    match make_ring(gpu, dev, pid, w, h) {
                        Ok((mids, mids11, dest, dest_local, remote)) => {
                            let rid = self.next_rid;
                            self.next_rid += 1;
                            say(serde_json::json!({ "type": "previewSlots", "rid": rid, "path": path, "kind": kind, "w": w, "h": h, "handles": [format!("{remote:#x}")] }));
                            eprintln!("artlux-engine: preview: {path} → the editor at {w}×{h} (from {cw}×{ch})");
                            self.rings.insert(rid, Ring { path: path.clone(), kind, w, h, mids, mids11, done: (0..MIDS).map(|_| Arc::new(AtomicU64::new(NONE))).collect(),
                                pending: vec![NONE; MIDS], next: 0, dest, dest_local, remote, drawn: NONE, gone: false, pid, drawn_at: None });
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
            if r.kind == SURFACE && r.drawn_at.is_some_and(|t| t.elapsed().as_millis() < WATCH_GAP_MS) { continue; }
            let Some(i) = (0..MIDS).map(|k| (r.next + k) % MIDS).find(|&i| r.pending[i] == NONE) else { continue };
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
            let u: [f32; 8] = [cx as f32 / tw, cy as f32 / th, cw as f32 / tw, ch as f32 / th, taps as f32, 1.0 / taps as f32, if *kind == SURFACE && !self.alpha.contains(path) { 1.0 } else { 0.0 }, 0.0];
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
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &r.mids[i].view, depth_slice: None, resolve_target: None,
                        ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Store } })],
                    ..Default::default() });
                pass.set_pipeline(pipe);
                pass.set_bind_group(0, &bind, &[]);
                pass.draw(0..3, 0..1);
            }
            gpu.queue.submit([enc.finish()]);
            r.pending[i] = *idx;
            r.next = (i + 1) % MIDS;
            r.drawn = *idx;
            r.drawn_at = Some(std::time::Instant::now());
            // Copied (step 1, a later tick) only once the GPU has FINISHED drawing it.
            let (flag, at) = (r.done[i].clone(), *idx);
            gpu.queue.on_submitted_work_done(move || flag.store(at, Ordering::Release));
        }
    }
}

type RingParts = (Vec<crate::share::Slot>, Vec<ID3D11Texture2D>, ID3D11Texture2D, HANDLE, u64);

/// A film's textures: MIDS D3D12 intermediates (also opened on D3D11) and the keyed-mutex D3D11 texture main imports.
fn make_ring(gpu: &Gpu, dev: &ID3D11Device, pid: u32, w: u32, h: u32) -> Result<RingParts, String> {
    let d1: ID3D11Device1 = dev.cast().map_err(|e| e.to_string())?;
    let mut mids = Vec::new();
    let mut mids11 = Vec::new();
    for _ in 0..MIDS {
        let s = crate::share::create_slot_as(gpu, w, h, DXGI_FORMAT_B8G8R8A8_UNORM, wgpu::TextureFormat::Bgra8Unorm, wgpu::TextureUsages::RENDER_ATTACHMENT)?;
        let t: ID3D11Texture2D = unsafe { d1.OpenSharedResource1(s.local) }.map_err(|e| format!("D3D11 OpenSharedResource1: {e}"))?;
        mids.push(s);
        mids11.push(t);
    }
    // The Spout addon's texture (native/spout-receiver/src/share.rs make_dest): an NT handle and a keyed mutex beside it.
    let desc = D3D11_TEXTURE2D_DESC {
        Width: w, Height: h, MipLevels: 1, ArraySize: 1, Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 }, Usage: D3D11_USAGE_DEFAULT,
        BindFlags: (D3D11_BIND_SHADER_RESOURCE.0 | D3D11_BIND_RENDER_TARGET.0) as u32, CPUAccessFlags: 0,
        MiscFlags: (D3D11_RESOURCE_MISC_SHARED_NTHANDLE.0 | D3D11_RESOURCE_MISC_SHARED_KEYEDMUTEX.0) as u32,
    };
    let mut dest: Option<ID3D11Texture2D> = None;
    unsafe { dev.CreateTexture2D(&desc, None, Some(&mut dest)) }.map_err(|e| format!("D3D11 keyed texture: {e}"))?;
    let dest = dest.ok_or("no keyed texture")?;
    let res: IDXGIResource1 = dest.cast().map_err(|e| e.to_string())?;
    let local = unsafe { res.CreateSharedHandle(None, DXGI_SHARED_RESOURCE_READ | DXGI_SHARED_RESOURCE_WRITE, None) }.map_err(|e| format!("CreateSharedHandle: {e}"))?;
    match crate::share::duplicate_into(local, pid) {
        Ok(remote) => Ok((mids, mids11, dest, local, remote)),
        Err(e) => { unsafe { let _ = CloseHandle(local); } Err(e) }
    }
}
