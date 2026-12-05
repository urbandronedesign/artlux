//! VP-K K4-2 (plans/vp-keyer.md) — THE AI ASSIST'S PERSON MASK, IN THE ENGINE: ONNX Runtime with the DirectML execution
//! provider (owner's decision, 2026-12-05) running MODNet (Apache-2.0) on the plate itself — every frame, no IPC.
//!
//! `onnxruntime.dll` (+ `DirectML.dll`) and `models/modnet.onnx` sit beside the engine (scripts/fetch-onnxruntime.cjs
//! stages them, pinned and hash-checked; scripts/build-engine.cjs copies them; the package ships them). ONNX Runtime is
//! LOADED AT RUN TIME (`ort` load-dynamic): an engine without the files works exactly as before and says why in the
//! Key's status — the app's MediaPipe segmenter (vpAssist.ts) is then the mask source.
//!
//! THE PATH, per Key: the render thread shrinks each NEW plate frame to the net's size (512 × 288, 16:9, a multiple of 32
//! as MODNet needs) on the GPU and reads that back PIPELINED (copied this tick, mapped and taken the next: the render
//! thread never waits on the GPU for it); a WORKER thread runs the net on the newest frame only (a slow net drops frames,
//! it never queues them) and publishes the newest mask; the render thread uploads it as the keyer's `Assist`.
//! MODNet: input `input` [1, 3, H, W] RGB as (x / 255 − 0.5) / 0.5; output `output` [1, 1, H, W], 0..1.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender, TrySendError};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

pub const NET_W: u32 = 512;
pub const NET_H: u32 = 288;

/// The newest mask: NET_W × NET_H bytes (0–255), the plate generation it was made from, when it was ready, the net's time.
#[derive(Clone)]
pub struct Mask { pub data: Arc<Vec<u8>>, pub gen: u64, pub at: Instant, pub infer_ms: f32, pub last_ms: f32,
    /// When the plate frame it was made from was taken for the net (the shrink): `src_at.elapsed()` = how old the picture
    /// behind this mask is — the assist's real lag.
    pub src_at: Instant }

#[derive(Default)]
struct Shared { latest: Option<Mask>, err: Option<String>, ready: bool, runs: u64 }

/// ONNX Runtime, loaded once per process: Ok = loaded from this path, Err = why not (the status line says it).
static ORT: OnceLock<Result<String, String>> = OnceLock::new();

/// Where the runtime and the model are: beside the engine executable (ARTLUX_ORT_DIR overrides — tests).
fn base_dir() -> std::path::PathBuf {
    if let Ok(d) = std::env::var("ARTLUX_ORT_DIR") { return d.into(); }
    std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf())).unwrap_or_default()
}

/// Load onnxruntime.dll once. A missing file or a wrong version is an Err, never a crash.
pub fn runtime() -> Result<String, String> {
    ORT.get_or_init(|| {
        let dll = base_dir().join("onnxruntime.dll");
        if !dll.exists() { return Err(format!("no ONNX Runtime beside the engine ({}) — npm run fetch:onnxruntime", dll.display())); }
        match ort::init_from(&dll) {
            Ok(b) => { let _ = b.with_name("artlux-engine").commit(); Ok(dll.display().to_string()) }
            Err(e) => Err(format!("ONNX Runtime could not load: {e}")),
        }
    }).clone()
}

/// The model file, when present.
pub fn model_path() -> Option<std::path::PathBuf> { let p = base_dir().join("models").join("modnet.onnx"); p.exists().then_some(p) }

/// A plate frame on its way to the net: its read-back buffer (mapping — the WORKER waits for it, never the render thread),
/// the flags (mapped / free again), the plate generation, and when it was taken.
pub struct Job { buf: wgpu::Buffer, mapped: Arc<AtomicBool>, free: Arc<AtomicBool>, pub gen: u64, pub at: Instant }

/// One Key's in-engine assist: the worker's input slot and its output.
pub struct Assist { tx: SyncSender<Job>, shared: Arc<Mutex<Shared>>, stop: Arc<AtomicBool> }

impl Drop for Assist { fn drop(&mut self) { self.stop.store(true, Ordering::SeqCst); } }

impl Assist {
    /// Start the worker (loads the model on its own thread — a session takes a moment to build). Err when ONNX Runtime
    /// or the model is not here. The worker holds the device to wait for its own read-backs.
    pub fn start(sid: &str, gpu: Arc<crate::Gpu>) -> Result<Assist, String> {
        runtime()?;
        let model = model_path().ok_or_else(|| format!("no AI model beside the engine ({}) — npm run fetch:onnxruntime", base_dir().join("models").join("modnet.onnx").display()))?;
        let (tx, rx) = sync_channel::<Job>(1);
        let shared: Arc<Mutex<Shared>> = Default::default();
        let stop = Arc::new(AtomicBool::new(false));
        let (sh, st, name) = (shared.clone(), stop.clone(), sid.to_string());
        std::thread::Builder::new().name(format!("assist:{sid}")).spawn(move || {
            let built = (|| -> Result<ort::session::Session, String> {
                let b = ort::session::Session::builder().map_err(|e| e.to_string())?;
                let b = b.with_execution_providers([ort::ep::DirectML::default().build()]).map_err(|e| e.to_string())?;
                // DirectML wants no memory pattern and no parallel execution (Microsoft's DirectML EP notes).
                let b = b.with_memory_pattern(false).map_err(|e| e.to_string())?;
                let mut b = b.with_parallel_execution(false).map_err(|e| e.to_string())?;
                b.commit_from_file(&model).map_err(|e| e.to_string())
            })();
            let mut session = match built {
                Ok(s) => s,
                Err(e) => { eprintln!("artlux-engine: assist {name}: {e}"); sh.lock().unwrap().err = Some(format!("the AI model could not start: {e}")); return; }
            };
            eprintln!("artlux-engine: assist {name}: MODNet on ONNX Runtime (DirectML), {NET_W}x{NET_H}");
            sh.lock().unwrap().ready = true;
            let mut input = vec![0f32; (3 * NET_W * NET_H) as usize];
            while !st.load(Ordering::SeqCst) {
                let Ok(job) = rx.recv_timeout(std::time::Duration::from_millis(200)) else { continue };
                // The read-back lands: wait for it HERE (the render thread submitted it and went on).
                let t_wait = Instant::now();
                while !job.mapped.load(Ordering::SeqCst) && t_wait.elapsed() < std::time::Duration::from_millis(500) {
                    let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: Some(std::time::Duration::from_millis(5)) });
                }
                if !job.mapped.load(Ordering::SeqCst) { job.free.store(true, Ordering::SeqCst); continue; }
                let rgba = job.buf.slice(..).get_mapped_range().map(|v| v.to_vec()).unwrap_or_default();
                job.buf.unmap();
                job.free.store(true, Ordering::SeqCst);
                if rgba.len() < (NET_W * NET_H * 4) as usize { continue; }
                let t0 = Instant::now();
                let plane = (NET_W * NET_H) as usize;
                for i in 0..plane {
                    for c in 0..3 { input[c * plane + i] = (rgba[i * 4 + c] as f32 / 255.0 - 0.5) / 0.5; }
                }
                let out = (|| -> Result<Vec<u8>, String> {
                    let t = ort::value::Tensor::from_array(([1usize, 3, NET_H as usize, NET_W as usize], input.clone())).map_err(|e| e.to_string())?;
                    let o = session.run(ort::inputs![t]).map_err(|e| e.to_string())?;
                    let (_, m) = o[0].try_extract_tensor::<f32>().map_err(|e| e.to_string())?;
                    Ok(m.iter().map(|v| (v.clamp(0.0, 1.0) * 255.0).round() as u8).collect())
                })();
                match out {
                    Ok(data) if data.len() == plane => {
                        let ms = t0.elapsed().as_secs_f32() * 1e3;
                        let mut s = sh.lock().unwrap();
                        // The smoothed time starts from the SECOND run (the first includes the GPU's warm-up: seconds).
                        let prev = if s.runs < 2 { ms } else { s.latest.as_ref().map_or(ms, |m| m.infer_ms) };
                        s.latest = Some(Mask { data: Arc::new(data), gen: job.gen, at: Instant::now(), infer_ms: prev * 0.9 + ms * 0.1, last_ms: ms, src_at: job.at });
                        s.runs += 1;
                    }
                    Ok(d) => { sh.lock().unwrap().err = Some(format!("the AI model gave {} values, expected {plane}", d.len())); }
                    Err(e) => { eprintln!("artlux-engine: assist {name}: {e}"); sh.lock().unwrap().err = Some(format!("the AI model failed: {e}")); }
                }
            }
        }).map_err(|e| e.to_string())?;
        Ok(Assist { tx, shared, stop })
    }

    /// Hand the worker a frame. Busy (it is still on the last one): Err(job) — the caller reclaims the buffer.
    pub fn offer(&self, job: Job) -> Result<(), Job> {
        match self.tx.try_send(job) { Ok(()) => Ok(()), Err(TrySendError::Full(j)) | Err(TrySendError::Disconnected(j)) => Err(j) }
    }
    pub fn latest(&self) -> Option<Mask> { self.shared.lock().unwrap().latest.clone() }
    pub fn error(&self) -> Option<String> { self.shared.lock().unwrap().err.clone() }
    pub fn ready(&self) -> bool { self.shared.lock().unwrap().ready }
    pub fn runs(&self) -> u64 { self.shared.lock().unwrap().runs }
}

/// The render thread's half: shrink a plate to the net's size on the GPU and start its read-back into a FREE buffer —
/// the worker waits for the map and frees it. Three buffers: one the worker reads, one in flight, one spare. A frame
/// the worker could not take (busy) is reclaimed here once its map lands.
pub struct Feeder { bufs: Vec<(wgpu::Buffer, Arc<AtomicBool>)>, reclaim: Vec<Job> }

impl Feeder {
    pub fn new(gpu: &crate::Gpu) -> Feeder {
        let mk = || (gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some("assist readback"), size: (NET_W * 4 * NET_H) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false }), Arc::new(AtomicBool::new(true)));
        Feeder { bufs: vec![mk(), mk(), mk()], reclaim: Vec::new() }
    }

    /// Start the read-back of `small` (the plate shrunk to NET_W × NET_H, RGBA8) — the Job to hand the worker — when a
    /// buffer is free; and reclaim the frames the worker did not take.
    pub fn start(&mut self, gpu: &crate::Gpu, small: &wgpu::Texture, gen: u64) -> Option<Job> {
        let _ = gpu.device.poll(wgpu::PollType::Poll);
        self.reclaim.retain(|j| { if j.mapped.load(Ordering::SeqCst) { j.buf.unmap(); j.free.store(true, Ordering::SeqCst); false } else { true } });
        let (buf, free) = self.bufs.iter().find(|(_, f)| f.load(Ordering::SeqCst))?.clone();
        free.store(false, Ordering::SeqCst);
        let mut enc = gpu.device.create_command_encoder(&Default::default());
        enc.copy_texture_to_buffer(small.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &buf, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(NET_W * 4), rows_per_image: None } },
            wgpu::Extent3d { width: NET_W, height: NET_H, depth_or_array_layers: 1 });
        gpu.queue.submit([enc.finish()]);
        let mapped = Arc::new(AtomicBool::new(false));
        let m2 = mapped.clone();
        buf.slice(..).map_async(wgpu::MapMode::Read, move |r| { if r.is_ok() { m2.store(true, Ordering::SeqCst); } });
        Some(Job { buf, mapped, free, gen, at: Instant::now() })
    }

    /// The worker was busy: keep the frame to reclaim its buffer when its map lands.
    pub fn give_back(&mut self, j: Job) { self.reclaim.push(j); }
}

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    /// MANUAL (needs build/onnxruntime staged: `npm run fetch:onnxruntime`): MODNet through ONNX Runtime + DirectML on a
    /// frame of a real clip — `ARTLUX_ORT_DIR=<build/onnxruntime> ARTLUX_KEY_CLIP=<mp4> ARTLUX_KEY_OUT=<dir> cargo test
    /// --release -p artlux-engine --lib assist::tests::modnet_on_a_clip -- --ignored --nocapture`. Writes the mask as a
    /// PNG, prints the net's time, and checks the person (the frame's middle) reads as a person and the corners do not.
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn modnet_on_a_clip() {
        let (Ok(clip), Ok(outdir)) = (std::env::var("ARTLUX_KEY_CLIP"), std::env::var("ARTLUX_KEY_OUT")) else { eprintln!("set ARTLUX_KEY_CLIP and ARTLUX_KEY_OUT"); return };
        let gpu = crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }).unwrap();
        let mut rx = crate::mf::Mp4In::open_with(&clip, Some(&gpu)).unwrap();
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let t = rx.frame_times()[60.min(rx.frame_times().len() - 1)];
        let pic = rx.picture(&gpu, &conv, t).unwrap();
        let src = pic.tex.clone().unwrap_or_else(|| crate::projector::content_texture(&gpu, pic.w, pic.h, &pic.rgba));
        let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
        let small = crate::crop::Cropper::new(&gpu).crop(&gpu, &src, [vx as f64, vy as f64, vw as f64, vh as f64], NET_W, NET_H);
        let rgba = crate::read_texture_rgba(&gpu, &small, NET_W, NET_H);
        let gpu = std::sync::Arc::new(gpu);
        let a = Assist::start("test", gpu.clone()).expect("ONNX Runtime + MODNet");
        let mut feeder = Feeder::new(&gpu);
        let t0 = Instant::now();
        let mut m: Option<Mask> = None;
        let mut times = Vec::new();
        let (mut last_gen, mut g) = (0, 0u64);
        while t0.elapsed().as_secs() < 60 && times.len() < 40 {
            g += 1;
            if let Some(j) = feeder.start(&gpu, &small, g) { if let Err(j) = a.offer(j) { feeder.give_back(j); } }
            std::thread::sleep(std::time::Duration::from_millis(2));
            if let Some(e) = a.error() { panic!("{e}"); }
            if let Some(x) = a.latest() { if x.gen != last_gen { last_gen = x.gen; if a.runs() > 3 { times.push(x.last_ms); } m = Some(x); } }
        }
        let m = m.expect("a mask");
        times.sort_by(|a, b| a.total_cmp(b));
        eprintln!("MODNet on ONNX Runtime + DirectML: median {:.1} ms a frame, p90 {:.1} ms ({} timed runs after warm-up; first run included warm-up)", times[times.len() / 2], times[times.len() * 9 / 10], times.len());
        let px: Vec<u8> = m.data.iter().flat_map(|v| [*v, *v, *v, 255]).collect();
        std::fs::create_dir_all(&outdir).unwrap();
        image::save_buffer(std::path::Path::new(&outdir).join("modnet-mask.png"), &px, NET_W, NET_H, image::ExtendedColorType::Rgba8).unwrap();
        image::save_buffer(std::path::Path::new(&outdir).join("modnet-input.png"), &rgba, NET_W, NET_H, image::ExtendedColorType::Rgba8).unwrap();
        let at = |u: f32, v: f32| m.data[((v * NET_H as f32) as u32 * NET_W + (u * NET_W as f32) as u32) as usize];
        assert!(at(0.55, 0.75) > 200, "the person (his shirt) reads as a person: {}", at(0.55, 0.75));
        assert!(at(0.05, 0.1) < 30 && at(0.95, 0.1) < 30, "the screen's corners do not: {} {}", at(0.05, 0.1), at(0.95, 0.1));
    }
}
