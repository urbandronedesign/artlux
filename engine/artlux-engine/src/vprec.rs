//! VP-K K7-2 — THE PLATE AND THE MATTE, RECORDED WITH A TAKE (plans/vp-keyer.md, K7). A green-screen Stage's take keeps
//! what the key worked from and what it made, for post: `<take>.plate.mp4` (the camera's picture as the key saw it),
//! `<take>.matte.mp4` (the key's α as grey — white = kept) and `<take>.frames.jsonl` (one line per recorded frame: its
//! index, its time since the take started, the plate's own timecode and the LTC at that moment — how post lines a frame
//! up with the tracking samples of the `.vptake.jsonl` beside it).
//!
//! A REFERENCE, NOT THE MASTER. H.264 4:2:0 8-bit (the engine's own encoder, encode.rs — NVENC where there is one): the
//! camera's own 10-bit recording stays the master for the final key; these say exactly what the live key was, frame by
//! frame, and give post a matte to start from.
//!
//! NEVER ON THE SHOW'S CLOCK. The render thread, per NEW plate frame of the recorded key, runs one small pass (plate →
//! RGBA8, key α → grey) and starts two read-backs into a ring of RING slots; a WORKER thread waits for the maps (it polls
//! the device itself, as the AI assist's worker does), copies the rows out, and hands them to two Mp4Writers (each its
//! own encoder thread). A frame that finds every slot busy is DROPPED and counted — the take says how many — rather
//! than hold the render back. The MP4s are timed by index at the plate's rate; the index file carries the real times.
//!
//! Armed by vptake.rs when a take starts with `record.surface` (the host names the Stage's key), finished when it
//! stops — the summary goes into the take's answer (`plate`).

use serde_json::{json, Value};
use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::Instant;

const RING: usize = 4;
const BITRATE: u32 = 24_000_000;

struct Target { surface: String, base: String, t0: Instant }
static TARGET: Mutex<Option<Target>> = Mutex::new(None);
static ARMED: AtomicBool = AtomicBool::new(false);
static REC: Mutex<Option<Rec>> = Mutex::new(None);

struct Slot { plate: wgpu::Buffer, matte: wgpu::Buffer, mapped: Arc<AtomicU64>, free: Arc<AtomicBool> }
struct Job { slot: usize, t: f64, tc: Option<String>, ltc: Option<String> }

struct Rec {
    w: u32, h: u32, row: u32,
    pack: wgpu::ComputePipeline,
    plate_tex: wgpu::Texture, matte_tex: wgpu::Texture,
    slots: Vec<Slot>,
    tx: Option<SyncSender<Job>>,
    worker: Option<std::thread::JoinHandle<Result<(u64, String), String>>>,
    frames: u64, dropped: u64,
    paths: (String, String, String),
}

/// The pack pass: the plate (any float format) → RGBA8, opaque; the key's α (premultiplied RGBA16F) → grey.
const PACK: &str = r#"
@group(0) @binding(0) var plate: texture_2d<f32>;
@group(0) @binding(1) var key: texture_2d<f32>;
@group(0) @binding(2) var po: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var mo: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let d = textureDimensions(po);
    if (id.x >= d.x || id.y >= d.y) { return; }
    let c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb;
    let a = clamp(textureLoad(key, vec2<u32>(id.xy), 0).a, 0.0, 1.0);
    textureStore(po, vec2<u32>(id.xy), vec4<f32>(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0));
    textureStore(mo, vec2<u32>(id.xy), vec4<f32>(a, a, a, 1.0));
}
"#;

/// Arm the recorder for a take (vptake.rs start): the key surface to record and the take file's path (the MP4s and the
/// index go beside it, named after it).
pub fn arm(surface: &str, take_path: &str) {
    let base = take_path.strip_suffix(".vptake.jsonl").unwrap_or(take_path).to_string();
    *TARGET.lock().unwrap() = Some(Target { surface: surface.to_string(), base, t0: Instant::now() });
    ARMED.store(true, Ordering::Release);
}

/// Is this key surface being recorded? (The render thread, per key, per new frame — a relaxed load when nothing is.)
pub fn wants(sid: &str) -> bool {
    ARMED.load(Ordering::Acquire) && TARGET.lock().unwrap().as_ref().is_some_and(|t| t.surface == sid)
}

/// One new frame of the recorded key (the render thread): `plate` as keyed, `key` the keyer's matte texture (α), the
/// plate's own timecode, its rate. Never waits on the GPU; a frame with no free slot is dropped and counted.
pub fn frame(gpu: &Arc<crate::Gpu>, plate: &wgpu::Texture, key: &wgpu::Texture, tc: Option<&str>, fps: f64) {
    let (base, t) = match TARGET.lock().unwrap().as_ref() { Some(t) => (t.base.clone(), t.t0.elapsed().as_secs_f64()), None => return };
    let (w, h) = (plate.width(), plate.height());
    let mut g = REC.lock().unwrap();
    if g.is_none() {
        match Rec::start(gpu, w, h, fps, &base) {
            Ok(r) => { eprintln!("artlux-engine: take: recording the plate + matte, {w}×{h} at {fps:.2} fps → {base}.plate.mp4 / .matte.mp4"); *g = Some(r); }
            Err(e) => { eprintln!("artlux-engine: take: the plate + matte cannot be recorded: {e}"); ARMED.store(false, Ordering::Release); return; }
        }
    }
    let r = g.as_mut().unwrap();
    if r.w != w || r.h != h { r.dropped += 1; return; }   // the plate changed size mid-take: not this file's frame
    let Some(i) = r.slots.iter().position(|s| s.free.load(Ordering::Acquire)) else { r.dropped += 1; return };
    let s = &r.slots[i];
    s.free.store(false, Ordering::Release);
    s.mapped.store(0, Ordering::Release);
    let d = &gpu.device;
    let (pv, kv) = (plate.create_view(&Default::default()), key.create_view(&Default::default()));
    let (ov, mv) = (r.plate_tex.create_view(&Default::default()), r.matte_tex.create_view(&Default::default()));
    let bg = d.create_bind_group(&wgpu::BindGroupDescriptor { label: Some("take pack"), layout: &r.pack.get_bind_group_layout(0), entries: &[
        wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&pv) },
        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&kv) },
        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&ov) },
        wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(&mv) },
    ] });
    let mut enc = d.create_command_encoder(&Default::default());
    { let mut cp = enc.begin_compute_pass(&Default::default()); cp.set_pipeline(&r.pack); cp.set_bind_group(0, &bg, &[]); cp.dispatch_workgroups(w.div_ceil(8), h.div_ceil(8), 1); }
    let layout = wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(r.row), rows_per_image: None };
    let ext = wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 };
    enc.copy_texture_to_buffer(r.plate_tex.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &s.plate, layout }, ext);
    enc.copy_texture_to_buffer(r.matte_tex.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &s.matte, layout }, ext);
    gpu.queue.submit([enc.finish()]);
    for b in [&s.plate, &s.matte] {
        let m = s.mapped.clone();
        b.slice(..).map_async(wgpu::MapMode::Read, move |res| { if res.is_ok() { m.fetch_add(1, Ordering::AcqRel); } });
    }
    let ltc = crate::ltc::status_json()["tc"].as_str().map(str::to_string);
    r.frames += 1;
    if let Some(tx) = &r.tx { if tx.send(Job { slot: i, t, tc: tc.map(str::to_string), ltc }).is_err() { r.dropped += 1; } }
}

/// The take stops (vptake.rs): every queued frame encoded, the files closed. The summary for the take's answer, or
/// Null when nothing was armed.
pub fn finish() -> Value {
    ARMED.store(false, Ordering::Release);
    let Some(t) = TARGET.lock().unwrap().take() else { return Value::Null };
    let Some(mut r) = REC.lock().unwrap().take() else {
        return json!({ "surface": t.surface, "frames": 0, "why": "no frame of the key arrived while recording (no picture on its plate?)" });
    };
    drop(r.tx.take());
    let res = r.worker.take().map(|w| w.join().map_err(|_| "the recorder thread crashed".to_string()).and_then(|x| x)).unwrap_or(Err("no recorder".into()));
    match res {
        Ok((written, encoder)) => {
            eprintln!("artlux-engine: take: plate + matte saved ({written} frames, {} dropped, {encoder})", r.dropped);
            json!({ "surface": t.surface, "plate": r.paths.0, "matte": r.paths.1, "frames": r.paths.2, "count": written, "dropped": r.dropped, "w": r.w, "h": r.h, "encoder": encoder })
        }
        Err(e) => json!({ "surface": t.surface, "why": e, "dropped": r.dropped }),
    }
}

impl Rec {
    fn start(gpu: &Arc<crate::Gpu>, w: u32, h: u32, fps: f64, base: &str) -> Result<Rec, String> {
        let d = &gpu.device;
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("take pack"), source: wgpu::ShaderSource::Wgsl(PACK.into()) });
        let pack = d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some("take pack"), layout: None, module: &m, entry_point: Some("main"), compilation_options: Default::default(), cache: None });
        let tex = |label: &str| d.create_texture(&wgpu::TextureDescriptor { label: Some(label), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] });
        let row = (w * 4).div_ceil(256) * 256;   // copy rows are 256-byte aligned; the worker strips the padding
        let buf = |label: &str| d.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size: (row * h) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false });
        let slots: Vec<Slot> = (0..RING).map(|_| Slot { plate: buf("take plate"), matte: buf("take matte"), mapped: Arc::new(AtomicU64::new(0)), free: Arc::new(AtomicBool::new(true)) }).collect();
        let paths = (format!("{base}.plate.mp4"), format!("{base}.matte.mp4"), format!("{base}.frames.jsonl"));
        let fps = if fps.is_finite() && fps > 1.0 { fps } else { 30.0 };
        let st = crate::encode::Settings { w, h, fps, bitrate: BITRATE, audio: false };
        let plate_w = crate::encode::Mp4Writer::create(&paths.0, &st)?;
        let matte_w = crate::encode::Mp4Writer::create(&paths.1, &st)?;
        let index = std::fs::File::create(&paths.2).map_err(|e| format!("cannot create {}: {e}", paths.2))?;
        let (tx, rx) = sync_channel::<Job>(RING);
        let wslots: Vec<(wgpu::Buffer, wgpu::Buffer, Arc<AtomicU64>, Arc<AtomicBool>)> = slots.iter().map(|s| (s.plate.clone(), s.matte.clone(), s.mapped.clone(), s.free.clone())).collect();
        let g = gpu.clone();
        let worker = std::thread::Builder::new().name("vp-take-plate".into())
            .spawn(move || work(g, rx, wslots, w, h, row, plate_w, matte_w, index)).map_err(|e| format!("no recorder thread: {e}"))?;
        Ok(Rec { w, h, row, pack, plate_tex: tex("take plate rgba8"), matte_tex: tex("take matte rgba8"), slots, tx: Some(tx), worker: Some(worker), frames: 0, dropped: 0, paths })
    }
}

#[allow(clippy::too_many_arguments)]
fn work(gpu: Arc<crate::Gpu>, rx: Receiver<Job>, slots: Vec<(wgpu::Buffer, wgpu::Buffer, Arc<AtomicU64>, Arc<AtomicBool>)>, w: u32, h: u32, row: u32,
        mut plate: crate::encode::Mp4Writer, mut matte: crate::encode::Mp4Writer, index: std::fs::File) -> Result<(u64, String), String> {
    let mut idx = std::io::BufWriter::new(index);
    let mut written = 0u64;
    let strip = |b: &wgpu::Buffer| -> Vec<u8> {
        let Ok(v) = b.slice(..).get_mapped_range() else { return Vec::new() };
        let mut out = Vec::with_capacity((w * 4 * h) as usize);
        for y in 0..h as usize { out.extend_from_slice(&v[y * row as usize..y * row as usize + (w * 4) as usize]); }
        out
    };
    for job in rx {
        let (pb, mb, mapped, free) = &slots[job.slot];
        let t0 = Instant::now();
        while mapped.load(Ordering::Acquire) < 2 && t0.elapsed() < std::time::Duration::from_secs(2) {
            let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: Some(std::time::Duration::from_millis(5)) });
        }
        if mapped.load(Ordering::Acquire) < 2 { free.store(true, Ordering::Release); continue; }   // never mapped: not written anywhere
        let (p, m) = (strip(pb), strip(mb));
        pb.unmap(); mb.unmap();
        free.store(true, Ordering::Release);
        if p.is_empty() || m.is_empty() { continue; }
        plate.frame(p)?;
        matte.frame(m)?;
        // The index line: this frame's number IN THE MP4s, its time since the take started, the plate's own timecode and
        // the LTC at the moment it was keyed.
        writeln!(idx, "{}", json!({ "n": written, "t": (job.t * 1e6).round() / 1e6, "tc": job.tc, "ltc": job.ltc })).map_err(|e| e.to_string())?;
        written += 1;
    }
    idx.flush().map_err(|e| e.to_string())?;
    let encoder = plate.encoder().to_string();
    plate.finish()?;
    matte.finish()?;
    Ok((written, encoder))
}

/// Tests: does the recorder have a free slot (or none started yet)? — a software adapter's test waits on it.
#[cfg(test)]
fn slot_free() -> bool { REC.lock().unwrap().as_ref().is_none_or(|r| r.slots.iter().any(|s| s.free.load(Ordering::Acquire))) }

#[cfg(test)]
mod tests {
    use super::*;

    /// K7-2 — the plate + matte, recorded and READ BACK: a green screen (left half) next to a grey wall (right), keyed;
    /// 30 frames recorded with a timecode; then the files decoded by the engine's own MP4 reader: the plate MP4 is the
    /// plate (green left, grey right), the matte MP4 is the key's α (black on the screen, white on the wall), the index
    /// has one line per frame with its timecode, and nothing was dropped at this pace.
    #[test]
    fn a_take_records_the_plate_and_the_matte_and_they_read_back() {
        let Ok(g) = crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }) else { return };
        let gpu = Arc::new(g);
        // CI's hosted runner has no GPU: WARP + the software H.264 encoder take longer than 15 ms a frame, and the
        // recorder drops a frame rather than wait (by design). There the test waits for a free slot before each frame —
        // it still proves 30 frames recorded and read back; the pace claim (none dropped at 15 ms) is hardware's.
        let software = crate::is_software(&gpu.info);
        let (w, h) = (320u32, 180u32);
        let px: Vec<u8> = (0..w * h).flat_map(|i| if i % w < w / 2 { [26u8, 158, 51, 255] } else { [115, 115, 120, 255] }).collect();
        use wgpu::util::DeviceExt;
        let plate = gpu.device.create_texture_with_data(&gpu.queue, &wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] }, wgpu::util::TextureDataOrder::LayerMajor, &px);
        let mut k = crate::keyer::Keyer::new(&gpu);
        let dir = std::env::temp_dir().join(format!("artlux-vprec-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let take = dir.join("T1.vptake.jsonl").to_string_lossy().to_string();
        arm("sK", &take);
        assert!(wants("sK") && !wants("other"));
        for i in 0..30u64 {
            if software {
                let until = std::time::Instant::now() + std::time::Duration::from_secs(10);
                while !slot_free() && std::time::Instant::now() < until { let _ = gpu.device.poll(wgpu::PollType::Poll); std::thread::sleep(std::time::Duration::from_millis(5)); }
            }
            let _ = k.key(&gpu, &plate, None, &crate::keyer::Settings::default());
            frame(&gpu, &plate, k.matte().unwrap(), Some(&crate::plate::tc_at(36000 * 25, i, (25, 1))), 25.0);
            std::thread::sleep(std::time::Duration::from_millis(15));
        }
        let sum = finish();
        eprintln!("{sum}");
        assert!(!wants("sK"), "disarmed after the take");
        assert_eq!(sum["count"], 30, "every frame recorded: {sum}");
        assert_eq!(sum["dropped"], 0, "none dropped at 15 ms a frame: {sum}");
        let idx: Vec<Value> = std::fs::read_to_string(sum["frames"].as_str().unwrap()).unwrap().lines().map(|l| serde_json::from_str(l).unwrap()).collect();
        assert_eq!(idx.len(), 30);
        assert_eq!(idx[0]["tc"], "10:00:00:00");
        assert_eq!(idx[29]["tc"], "10:00:01:04");
        assert!(idx.windows(2).all(|p| p[1]["t"].as_f64() > p[0]["t"].as_f64() && p[1]["n"].as_u64() == Some(p[0]["n"].as_u64().unwrap() + 1)), "numbered and in time order");
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let read = |path: &str| -> (usize, Vec<u8>) {
            let mut rx = crate::mf::Mp4In::open_with(path, Some(&gpu)).unwrap();
            let times = rx.frame_times();
            let pic = rx.picture(&gpu, &conv, times[times.len() / 2]).unwrap();
            let all = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
            let [vx, vy, vw, _] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            assert_eq!(vw, w);
            let at = |x: u32, y: u32| { let i = (((vy + y) * pic.w + vx + x) * 4) as usize; all[i..i + 3].to_vec() };
            let mut out = at(w / 4, h / 2); out.extend(at(3 * w / 4, h / 2));
            (times.len(), out)
        };
        let (np, p) = read(sum["plate"].as_str().unwrap());
        let (nm, m) = read(sum["matte"].as_str().unwrap());
        eprintln!("plate {np} frames: screen {:?} wall {:?}; matte {nm} frames: screen {:?} wall {:?}", &p[..3], &p[3..], &m[..3], &m[3..]);
        assert!(np == 30 && nm == 30, "30 frames in each file");
        assert!(p[1] > 120 && p[0] < 60 && (p[3] as i32 - 115).abs() < 12 && (p[5] as i32 - 120).abs() < 12, "the plate: green screen left, grey wall right");
        assert!(m[0] < 20 && m[1] < 20 && m[3] > 235 && m[4] > 235, "the matte: black on the screen, white on the wall");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
