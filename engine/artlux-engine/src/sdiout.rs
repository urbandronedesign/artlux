//! VP-K K7-3 — SDI PROGRAM OUT (plans/vp-keyer.md K7, plans/virtual-production.md §8 VP5's output half): a surface's
//! picture played out on a DeckLink's SDI — the green-screen Stage's composite to the monitor / the vision mixer, or its
//! KEY & FILL (the foreground premultiplied on one SDI, its matte on the other, from the card's own external keyer) for a
//! mixer that keys it over its own picture.
//!
//! CONFIGURED with the VP message (`{"type":"vp", …, "sdiOuts":[{id, surface, device, mode, keyFill}]}` — the plugin's
//! Stages say which); `mode` is a display mode name ("1080p50", …) or "auto": the mode of the key's own plate when it
//! has one (a genlocked studio runs ONE format), else 1080p at the plate's rate.
//!
//! NEVER ON THE SHOW'S CLOCK, and NOTHING DONE FOR A CARD THAT IS NOT THERE. Each output has its own thread (sdi.rs
//! `play`): it opens the card, and only once it is open (`ready`) does the render thread do anything for it — per new
//! picture of the surface, one PACK pass (the picture scaled to the mode's size, in the card's BGRA byte order, opaque —
//! or the key's premultiplied foreground with its α, for key & fill) and one read-back into a ring of RING slots,
//! never waited for; a picture that finds the ring full is DROPPED and counted. The output thread waits for the map,
//! copies the rows into the card's frame and shows it (DisplayVideoFrameSync: at the card's next frame boundary, locked
//! to its reference). A card that is missing, refuses the mode, or cannot key says why in the status line (`sdiOuts`
//! in the VP report) and is retried every few seconds — the show goes on without it.
//!
//! NOT TESTED ON A CARD YET (2026-12-05: the dev PC has none — plans/vp-kickoff-a6000.md B13 is the first run). The
//! mode table, the pack pass (scaling, byte order, α) and the missing-card path are tested here and on the wire.

use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const RING: usize = 3;
const RETRY: Duration = Duration::from_secs(5);

/// A display mode: its name, the DeckLink BMDDisplayMode FourCC (DeckLinkAPIModes.idl, SDK 12.0), size and rate.
pub struct Mode { pub name: &'static str, pub fourcc: u32, pub w: u32, pub h: u32, pub fps: f64, pub interlaced: bool }
pub const MODES: &[Mode] = &[
    Mode { name: "1080p23.98", fourcc: 0x3233_7073, w: 1920, h: 1080, fps: 24000.0 / 1001.0, interlaced: false },
    Mode { name: "1080p24", fourcc: 0x3234_7073, w: 1920, h: 1080, fps: 24.0, interlaced: false },
    Mode { name: "1080p25", fourcc: 0x4870_3235, w: 1920, h: 1080, fps: 25.0, interlaced: false },
    Mode { name: "1080p29.97", fourcc: 0x4870_3239, w: 1920, h: 1080, fps: 30000.0 / 1001.0, interlaced: false },
    Mode { name: "1080p30", fourcc: 0x4870_3330, w: 1920, h: 1080, fps: 30.0, interlaced: false },
    Mode { name: "1080p50", fourcc: 0x4870_3530, w: 1920, h: 1080, fps: 50.0, interlaced: false },
    Mode { name: "1080p59.94", fourcc: 0x4870_3539, w: 1920, h: 1080, fps: 60000.0 / 1001.0, interlaced: false },
    Mode { name: "1080p60", fourcc: 0x4870_3630, w: 1920, h: 1080, fps: 60.0, interlaced: false },
    Mode { name: "1080i50", fourcc: 0x4869_3530, w: 1920, h: 1080, fps: 25.0, interlaced: true },
    Mode { name: "1080i59.94", fourcc: 0x4869_3539, w: 1920, h: 1080, fps: 30000.0 / 1001.0, interlaced: true },
    Mode { name: "720p50", fourcc: 0x6870_3530, w: 1280, h: 720, fps: 50.0, interlaced: false },
    Mode { name: "720p59.94", fourcc: 0x6870_3539, w: 1280, h: 720, fps: 60000.0 / 1001.0, interlaced: false },
    Mode { name: "720p60", fourcc: 0x6870_3630, w: 1280, h: 720, fps: 60.0, interlaced: false },
    Mode { name: "2160p25", fourcc: 0x346B_3235, w: 3840, h: 2160, fps: 25.0, interlaced: false },
    Mode { name: "2160p50", fourcc: 0x346B_3530, w: 3840, h: 2160, fps: 50.0, interlaced: false },
];

/// A mode by name.
pub fn mode(name: &str) -> Option<&'static Mode> { MODES.iter().find(|m| m.name == name) }

/// "auto": the progressive mode nearest a picture's size and rate (a 1080 plate at 50 → 1080p50; 720 at 59.94 →
/// 720p59.94; an unknown rate → 25).
pub fn mode_for(w: u32, h: u32, fps: f64) -> &'static Mode {
    let height = if h >= 2000 { 2160 } else if h >= 1000 || w >= 1900 { 1080 } else { 720 };
    let fps = if fps.is_finite() && fps > 1.0 { fps } else { 25.0 };
    MODES.iter().filter(|m| m.h == height && !m.interlaced).min_by(|a, b| (a.fps - fps).abs().total_cmp(&(b.fps - fps).abs())).unwrap()
}

/// One configured output.
#[derive(Clone, Debug, PartialEq)]
pub struct Spec { pub id: String, pub surface: String, pub device: String, pub mode: String, pub key_fill: bool }

static CONFIG: Mutex<Vec<Spec>> = Mutex::new(Vec::new());
static STATUS: Mutex<BTreeMap<String, Value>> = Mutex::new(BTreeMap::new());

/// The VP message's `sdiOuts` (serve.rs, with the cameras).
pub fn configure(v: &Value) {
    let list: Vec<Spec> = v["sdiOuts"].as_array().into_iter().flatten().filter_map(|o| Some(Spec {
        id: o["id"].as_str()?.to_string(), surface: o["surface"].as_str()?.to_string(),
        device: o["device"].as_str().unwrap_or_default().to_string(), mode: o["mode"].as_str().unwrap_or("auto").to_string(),
        key_fill: o["keyFill"].as_bool().unwrap_or(false),
    })).collect();
    let ids: Vec<String> = list.iter().map(|s| s.id.clone()).collect();
    STATUS.lock().unwrap().retain(|k, _| ids.contains(k));
    *CONFIG.lock().unwrap() = list;
}
pub fn specs() -> Vec<Spec> { CONFIG.lock().unwrap().clone() }
/// Any output configured (the VP report runs while one is).
pub fn on() -> bool { !CONFIG.lock().unwrap().is_empty() }
/// Every output's status line, for the VP report.
pub fn status_json() -> Value { Value::Array(STATUS.lock().unwrap().values().cloned().collect()) }
fn set_status(id: &str, v: Value) { STATUS.lock().unwrap().insert(id.to_string(), v); }

// ───────────────────────────────────────── the feed: render thread → output thread ─────────────────────────────────

/// What an output thread shares with the render thread.
pub struct Feed {
    id: String, surface: String, mode: &'static Mode, key_fill: bool,
    gpu: Arc<crate::Gpu>, row: u32,
    slots: Vec<(wgpu::Buffer, Arc<AtomicU32>, Arc<AtomicBool>)>,
    rx: Mutex<Receiver<usize>>,
    pub stop: AtomicBool,
    pub ready: AtomicBool,
    shown: AtomicU64, dropped: AtomicU64,
    device: Mutex<String>,
}

impl Feed {
    /// The card is open (sdi.rs play): from now on the render thread packs for it.
    pub fn opened(&self, device: &str) {
        *self.device.lock().unwrap() = device.to_string();
        self.ready.store(true, Ordering::Release);
        self.publish("ok", None, None);
    }
    fn publish(&self, state: &str, why: Option<&str>, reference: Option<bool>) {
        set_status(&self.id, json!({ "id": self.id, "surface": self.surface, "state": state, "why": why, "device": *self.device.lock().unwrap(),
            "mode": self.mode.name, "keyFill": self.key_fill, "frames": self.shown.load(Ordering::Relaxed), "dropped": self.dropped.load(Ordering::Relaxed), "reference": reference }));
    }
    /// The output thread's loop (sdi.rs play): each packed picture → `show` (its BGRA rows, padding stripped), until
    /// stopped. `reference`: the card's reference lock, for the status line every 250 ms.
    pub fn serve(&self, show: &mut dyn FnMut(&[u8]) -> Result<(), String>, reference: &mut dyn FnMut() -> Option<bool>) -> Result<(), String> {
        let (w, h) = (self.mode.w, self.mode.h);
        let mut bgra = vec![0u8; (w * 4 * h) as usize];
        let mut at = Instant::now();
        while !self.stop.load(Ordering::Acquire) {
            if at.elapsed() >= Duration::from_millis(250) { at = Instant::now(); self.publish("ok", None, reference()); }
            let Ok(i) = self.rx.lock().unwrap().recv_timeout(Duration::from_millis(100)) else { continue };
            let (buf, mapped, free) = &self.slots[i];
            let t0 = Instant::now();
            while mapped.load(Ordering::Acquire) == 0 && t0.elapsed() < Duration::from_secs(1) {
                let _ = self.gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: Some(Duration::from_millis(5)) });
            }
            if mapped.load(Ordering::Acquire) == 0 { free.store(true, Ordering::Release); continue; }
            let ok = match buf.slice(..).get_mapped_range() {
                Ok(v) => { for y in 0..h as usize { bgra[y * (w * 4) as usize..(y + 1) * (w * 4) as usize].copy_from_slice(&v[y * self.row as usize..y * self.row as usize + (w * 4) as usize]); } true }
                Err(_) => false,
            };
            buf.unmap();
            free.store(true, Ordering::Release);
            if ok { show(&bgra)?; self.shown.fetch_add(1, Ordering::Relaxed); }
        }
        Ok(())
    }
}

/// The pack pass: the source sampled to the mode's size, written in the card's BGRA byte order — opaque (program), or
/// the premultiplied foreground with its α (key & fill: the fill premultiplied, the key = α).
const PACK: &str = r#"
struct P { keyfill: u32, _a: u32, _b: u32, _c: u32 };
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var dst: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var<uniform> p: P;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let d = textureDimensions(dst);
    if (id.x >= d.x || id.y >= d.y) { return; }
    let c = textureSampleLevel(src, smp, (vec2<f32>(id.xy) + 0.5) / vec2<f32>(d), 0.0);
    let a = select(1.0, clamp(c.a, 0.0, 1.0), p.keyfill == 1u);
    let rgb = clamp(c.rgb, vec3<f32>(0.0), vec3<f32>(1.0));
    textureStore(dst, vec2<u32>(id.xy), vec4<f32>(rgb.b, rgb.g, rgb.r, a));   // stored as R,G,B,A bytes = B,G,R,A on the card
}
"#;

struct Out {
    spec: Spec, mode: &'static Mode,
    feed: Arc<Feed>, tx: SyncSender<usize>,
    thread: Option<std::thread::JoinHandle<()>>,
    target: wgpu::Texture, last_gen: u64,
}

/// The render thread's side: one Out per configured output.
#[derive(Default)]
pub struct Outs { outs: HashMap<String, Out>, failed: HashMap<String, (Spec, &'static str, Instant)>, pack: Option<(wgpu::ComputePipeline, wgpu::Sampler, wgpu::Buffer, wgpu::Buffer)> }

/// What the render thread knows of an output's source this tick: the texture to play out (the surface's picture, or a
/// key's premultiplied matte for key & fill), its change generation, and the size + rate "auto" follows.
pub struct Source { pub tex: wgpu::Texture, pub gen: u64, pub w: u32, pub h: u32, pub fps: f64 }

impl Outs {
    /// Once per tick, after the pictures: open / close outputs to match the configuration, and pack each new picture of
    /// an OPEN output into its ring. `source(spec)` = that output's source now (None: nothing to play yet).
    pub fn tick(&mut self, gpu: &Arc<crate::Gpu>, source: &mut dyn FnMut(&Spec) -> Option<Source>) {
        let specs = specs();
        // Gone or changed: stop (the thread closes the card).
        let keep: Vec<String> = specs.iter().map(|s| s.id.clone()).collect();
        let stale: Vec<String> = self.outs.iter().filter(|(id, o)| !keep.contains(id) || !specs.iter().any(|s| s == &o.spec) || o.thread.as_ref().is_some_and(|t| t.is_finished())).map(|(id, _)| id.clone()).collect();
        for id in stale { if let Some(o) = self.outs.remove(&id) { stop(o); } }
        self.failed.retain(|id, (s, _, _)| specs.iter().any(|x| &x.id == id && x == s));
        for s in &specs {
            let Some(src) = source(s) else { continue };
            let want = if s.mode == "auto" { mode_for(src.w, src.h, src.fps) } else { match mode(&s.mode) { Some(m) => m, None => { set_status(&s.id, json!({ "id": s.id, "surface": s.surface, "state": "error", "why": format!("no display mode \"{}\"", s.mode) })); continue; } } };
            if self.outs.get(&s.id).is_some_and(|o| o.mode.fourcc != want.fourcc) { if let Some(o) = self.outs.remove(&s.id) { stop(o); } }
            if !self.outs.contains_key(&s.id) {
                // A card that failed is retried every RETRY, not every tick.
                if self.failed.get(&s.id).is_some_and(|(_, m, at)| *m == want.name && at.elapsed() < RETRY) { continue; }
                self.outs.insert(s.id.clone(), open(gpu, s, want));
                self.failed.insert(s.id.clone(), (s.clone(), want.name, Instant::now()));
            }
            let o = self.outs.get_mut(&s.id).unwrap();
            if !o.feed.ready.load(Ordering::Acquire) || src.gen == o.last_gen { continue; }
            o.last_gen = src.gen;
            self.failed.remove(&s.id);
            let pack = self.pack.get_or_insert_with(|| {
                let d = &gpu.device;
                let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("sdi pack"), source: wgpu::ShaderSource::Wgsl(PACK.into()) });
                let pl = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("sdi pack"), layout: None, module: &m, entry_point: Some("main"), compilation_options: Default::default(), cache: None });
                let smp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, ..Default::default() });
                let u = |v: u32| { use wgpu::util::DeviceExt; d.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: &[v.to_le_bytes(), [0; 4], [0; 4], [0; 4]].concat(), usage: wgpu::BufferUsages::UNIFORM }) };
                (pl, smp, u(0), u(1))
            });
            let Some(i) = o.feed.slots.iter().position(|(_, _, f)| f.load(Ordering::Acquire)) else { o.feed.dropped.fetch_add(1, Ordering::Relaxed); continue };
            pack_into(gpu, pack, &src.tex, &o.target, o.spec.key_fill, &o.feed.slots[i], o.feed.row);
            if o.tx.try_send(i).is_err() { o.feed.slots[i].2.store(true, Ordering::Release); o.feed.dropped.fetch_add(1, Ordering::Relaxed); }
        }
    }
}

/// Pack `src` into `target` (the mode's size) and start the read-back into `slot` — never waited for here.
fn pack_into(gpu: &crate::Gpu, pack: &(wgpu::ComputePipeline, wgpu::Sampler, wgpu::Buffer, wgpu::Buffer), src: &wgpu::Texture, target: &wgpu::Texture, key_fill: bool, slot: &(wgpu::Buffer, Arc<AtomicU32>, Arc<AtomicBool>), row: u32) {
    let d = &gpu.device;
    let (w, h) = (target.width(), target.height());
    slot.2.store(false, Ordering::Release);
    slot.1.store(0, Ordering::Release);
    let (sv, tv) = (src.create_view(&Default::default()), target.create_view(&Default::default()));
    let bg = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("sdi pack"), layout: &pack.0.get_bind_group_layout(0), entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&sv) },
        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&pack.1) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&tv) },
        wgpu::BindGroupEntry { binding: 3, resource: if key_fill { pack.3.as_entire_binding() } else { pack.2.as_entire_binding() } },
    ] });
    let mut enc = d.create_command_encoder(&Default::default());
    { let mut cp = enc.begin_compute_pass(&Default::default()); cp.set_pipeline(&pack.0); cp.set_bind_group(0, &bg, &[]); cp.dispatch_workgroups(w.div_ceil(8), h.div_ceil(8), 1); }
    enc.copy_texture_to_buffer(target.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &slot.0, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: None } },
        wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
    gpu.queue.submit([enc.finish()]);
    let m = slot.1.clone();
    slot.0.slice(..).map_async(wgpu::MapMode::Read, move |r| { if r.is_ok() { m.store(1, Ordering::Release); } });
}

fn open(gpu: &Arc<crate::Gpu>, s: &Spec, m: &'static Mode) -> Out {
    let d = &gpu.device;
    let row = (m.w * 4).div_ceil(256) * 256;
    let slots = (0..RING).map(|_| (d.create_buffer(&wgpu::BufferDescriptor { label: Some("sdi out"), size: (row * m.h) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false }),
        Arc::new(AtomicU32::new(0)), Arc::new(AtomicBool::new(true)))).collect();
    let (tx, rx) = sync_channel::<usize>(RING);
    let feed = Arc::new(Feed { id: s.id.clone(), surface: s.surface.clone(), mode: m, key_fill: s.key_fill, gpu: gpu.clone(), row, slots, rx: Mutex::new(rx),
        stop: AtomicBool::new(false), ready: AtomicBool::new(false), shown: AtomicU64::new(0), dropped: AtomicU64::new(0), device: Mutex::new(s.device.clone()) });
    feed.publish("opening", None, None);
    let target = d.create_texture(&wgpu::TextureDescriptor { label: Some("sdi out"), size: wgpu::Extent3d { width: m.w, height: m.h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
        dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
    let (f, dev) = (feed.clone(), s.device.clone());
    let thread = std::thread::Builder::new().name(format!("sdi-out:{}", s.id)).spawn(move || {
        let _ = unsafe { windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_MULTITHREADED) };
        if let Err(e) = crate::sdi::play(&f, &dev, f.mode.fourcc, f.mode.w, f.mode.h, f.key_fill) {
            eprintln!("artlux-engine: sdi out {}: {e}", f.id);
            f.ready.store(false, Ordering::Release);
            f.publish("error", Some(&e), None);
        }
    }).ok();
    Out { spec: s.clone(), mode: m, feed, tx, thread, target, last_gen: 0 }
}

fn stop(o: Out) {
    o.feed.stop.store(true, Ordering::Release);
    if let Some(t) = o.thread { let _ = t.join(); }
}

impl Drop for Outs { fn drop(&mut self) { for (_, o) in self.outs.drain() { stop(o); } } }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auto_follows_the_plate_and_names_are_the_cards() {
        assert_eq!(mode_for(1920, 1080, 50.0).name, "1080p50");
        assert_eq!(mode_for(1920, 1080, 25.0).name, "1080p25");
        assert_eq!(mode_for(1920, 1080, 59.94).name, "1080p59.94");
        assert_eq!(mode_for(1920, 1080, 0.0).name, "1080p25", "an unknown rate → 25");
        assert_eq!(mode_for(1280, 720, 60.0).name, "720p60");
        assert_eq!(mode_for(3840, 2160, 50.0).name, "2160p50");
        // The FourCCs spell their names (DeckLinkAPIModes.idl): 'Hp50', 'hp59', '4k25', '23ps'.
        let cc = |n: &str| { let f = mode(n).unwrap().fourcc; String::from_utf8(f.to_be_bytes().to_vec()).unwrap() };
        assert_eq!((cc("1080p50"), cc("720p59.94"), cc("2160p25"), cc("1080p23.98"), cc("1080i50")), ("Hp50".into(), "hp59".into(), "4k25".into(), "23ps".into(), "Hi50".into()));
        assert!(mode("1080p51").is_none());
    }

    /// The pack pass, read back here (the output thread's half without a card): a 64 × 36 picture, left half red, right
    /// half half-transparent blue, packed to 1280 × 720 — scaled, in BGRA byte order, opaque for program, its α for key &
    /// fill, and the 256-byte row padding where the ring expects it.
    #[test]
    fn the_pack_pass_scales_swaps_to_bgra_and_keeps_alpha_for_key_and_fill() {
        let Ok(g) = crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }) else { return };
        let gpu = Arc::new(g);
        let (sw, sh) = (64u32, 36u32);
        let px: Vec<u8> = (0..sw * sh).flat_map(|i| if i % sw < sw / 2 { [255u8, 0, 0, 255] } else { [0, 0, 128, 128] }).collect();
        use wgpu::util::DeviceExt;
        let src = gpu.device.create_texture_with_data(&gpu.queue, &wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: sw, height: sh, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] }, wgpu::util::TextureDataOrder::LayerMajor, &px);
        let m = mode("720p50").unwrap();
        let s = Spec { id: "o".into(), surface: "s".into(), device: String::new(), mode: "720p50".into(), key_fill: false };
        let mut outs = Outs::default();
        // The real `open` would start a thread looking for a card; here only its buffers and the pack are exercised.
        let out = { let mut o = open(&gpu, &Spec { device: "(test: no card)".into(), ..s.clone() }, m); o.feed.stop.store(true, Ordering::Release); if let Some(t) = o.thread.take() { let _ = t.join(); } o };
        let d = &gpu.device;
        let mk = || { let sh = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: None, source: wgpu::ShaderSource::Wgsl(PACK.into()) });
            let pl = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: None, layout: None, module: &sh, entry_point: Some("main"), compilation_options: Default::default(), cache: None });
            let smp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, ..Default::default() });
            let u = |v: u32| d.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: &[v.to_le_bytes(), [0; 4], [0; 4], [0; 4]].concat(), usage: wgpu::BufferUsages::UNIFORM });
            (pl, smp, u(0), u(1)) };
        outs.pack = Some(mk());
        let read = |key_fill: bool| -> Vec<u8> {
            let slot = &out.feed.slots[0];
            pack_into(&gpu, outs.pack.as_ref().unwrap(), &src, &out.target, key_fill, slot, out.feed.row);
            let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: Some(Duration::from_secs(5)) });
            assert_eq!(slot.1.load(Ordering::Acquire), 1, "mapped");
            let v = slot.0.slice(..).get_mapped_range().unwrap().to_vec();
            slot.0.unmap();
            v
        };
        let at = |b: &[u8], x: u32, y: u32| { let i = (y * out.feed.row + x * 4) as usize; [b[i], b[i + 1], b[i + 2], b[i + 3]] };
        let prog = read(false);
        let kf = read(true);
        eprintln!("program: left {:?} right {:?}; key & fill: left {:?} right {:?}; row {} bytes", at(&prog, 100, 360), at(&prog, 1180, 360), at(&kf, 100, 360), at(&kf, 1180, 360), out.feed.row);
        assert_eq!(out.feed.row, 1280 * 4, "720p rows are already 256-aligned");
        assert_eq!(at(&prog, 100, 360), [0, 0, 255, 255], "red, as B,G,R,A bytes, opaque");
        assert_eq!(at(&prog, 1180, 360), [128, 0, 0, 255], "blue: B first; program is opaque whatever the picture's α");
        assert_eq!(at(&kf, 1180, 360), [128, 0, 0, 128], "key & fill keeps the α — the key");
        assert_eq!(at(&kf, 100, 360), [0, 0, 255, 255]);
        drop(out);
    }
}
