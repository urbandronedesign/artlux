//! VP-K K4-2 (plans/vp-keyer.md) — THE AI ASSIST'S PERSON MASK, IN THE ENGINE: ONNX Runtime with the DirectML execution
//! provider (owner's decision, 2026-12-05) running MODNet (Apache-2.0) on the plate itself — every frame, no IPC.
//!
//! `onnxruntime.dll` (+ `DirectML.dll`) and `models/modnet.onnx` sit beside the engine (scripts/fetch-onnxruntime.cjs
//! stages them, pinned and hash-checked; scripts/build-engine.cjs copies them; the package ships them). ONNX Runtime is
//! LOADED AT RUN TIME (`ort` load-dynamic): an engine without the files works exactly as before and says why in the
//! Key's status — the app's MediaPipe segmenter (vpAssist.ts) is then the mask source.
//!
//! THE PATH, per Key: the render thread shrinks each NEW plate frame to the net's size (768 × 448, ~16:9, multiples of 32
//! as MODNet needs) on the GPU and reads that back PIPELINED (copied this tick, mapped and taken the next: the render
//! thread never waits on the GPU for it); a WORKER thread runs the net on the newest frame only (a slow net drops frames,
//! it never queues them) and publishes the newest mask; the render thread uploads it as the keyer's `Assist`.
//! MODNet: input `input` [1, 3, H, W] RGB as (x / 255 − 0.5) / 0.5; output `output` [1, 1, H, W], 0..1.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender, TrySendError};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

pub const NET_W: u32 = 768;
pub const NET_H: u32 = 448;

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
pub struct Assist { tx: SyncSender<Job>, shared: Arc<Mutex<Shared>>, stop: Arc<AtomicBool>, pub w: u32, pub h: u32 }

impl Drop for Assist { fn drop(&mut self) { self.stop.store(true, Ordering::SeqCst); } }

impl Assist {
    /// Start the worker (loads the model on its own thread — a session takes a moment to build). Err when ONNX Runtime
    /// or the model is not here. The worker holds the device to wait for its own read-backs.
    pub fn start(sid: &str, gpu: Arc<crate::Gpu>) -> Result<Assist, String> { Self::start_sized(sid, gpu, NET_W, NET_H) }

    /// `start` at another net size (multiples of 32 — MODNet's input is dynamic): the measuring harness compares sizes.
    pub fn start_sized(sid: &str, gpu: Arc<crate::Gpu>, nw: u32, nh: u32) -> Result<Assist, String> {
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
            eprintln!("artlux-engine: assist {name}: MODNet on ONNX Runtime (DirectML), {nw}x{nh}");
            sh.lock().unwrap().ready = true;
            let mut input = vec![0f32; (3 * nw * nh) as usize];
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
                if rgba.len() < (nw * nh * 4) as usize { continue; }
                let t0 = Instant::now();
                let plane = (nw * nh) as usize;
                for i in 0..plane {
                    for c in 0..3 { input[c * plane + i] = (rgba[i * 4 + c] as f32 / 255.0 - 0.5) / 0.5; }
                }
                let out = (|| -> Result<Vec<u8>, String> {
                    let t = ort::value::Tensor::from_array(([1usize, 3, nh as usize, nw as usize], input.clone())).map_err(|e| e.to_string())?;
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
        Ok(Assist { tx, shared, stop, w: nw, h: nh })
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
pub struct Feeder { bufs: Vec<(wgpu::Buffer, Arc<AtomicBool>)>, reclaim: Vec<Job>, w: u32, h: u32 }

impl Feeder {
    pub fn new(gpu: &crate::Gpu) -> Feeder { Self::sized(gpu, NET_W, NET_H) }
    pub fn sized(gpu: &crate::Gpu, w: u32, h: u32) -> Feeder {
        let mk = || (gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some("assist readback"), size: (w * 4 * h) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false }), Arc::new(AtomicBool::new(true)));
        Feeder { bufs: vec![mk(), mk(), mk()], reclaim: Vec::new(), w, h }
    }

    /// Start the read-back of `small` (the plate shrunk to NET_W × NET_H, RGBA8) — the Job to hand the worker — when a
    /// buffer is free; and reclaim the frames the worker did not take.
    pub fn start(&mut self, gpu: &crate::Gpu, small: &wgpu::Texture, gen: u64) -> Option<Job> {
        let _ = gpu.device.poll(wgpu::PollType::Poll);
        self.reclaim.retain(|j| { if j.mapped.load(Ordering::SeqCst) { j.buf.unmap(); j.free.store(true, Ordering::SeqCst); false } else { true } });
        let (buf, free) = self.bufs.iter().find(|(_, f)| f.load(Ordering::SeqCst))?.clone();
        free.store(false, Ordering::SeqCst);
        let mut enc = gpu.device.create_command_encoder(&Default::default());
        enc.copy_texture_to_buffer(small.as_image_copy(), wgpu::TexelCopyBufferInfo { buffer: &buf, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(self.w * 4), rows_per_image: None } },
            wgpu::Extent3d { width: self.w, height: self.h, depth_or_array_layers: 1 });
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
    use crate::keyer::{GF_EPS, GF_TEXELS};

    /// MANUAL — A CLIP RETIMED to the camera's rate (no ffmpeg on the test box): `ARTLUX_KEY_CLIP=<mp4>`,
    /// `ARTLUX_RETIME_OUT=<mp4>`, optional `ARTLUX_RETIME_FPS` (default 25, the Pocket 4K's rate on set). Each output
    /// frame is the source frame nearest its time (60 → 25: every 2.4th — a real 25 fps camera also adds a 1/50 s
    /// blur, which this does not), re-encoded at 40 Mb/s by the engine's own writer.
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn retime_clip() {
        let (Ok(clip), Ok(out)) = (std::env::var("ARTLUX_KEY_CLIP"), std::env::var("ARTLUX_RETIME_OUT")) else { eprintln!("set ARTLUX_KEY_CLIP and ARTLUX_RETIME_OUT"); return };
        let fps: f64 = std::env::var("ARTLUX_RETIME_FPS").ok().and_then(|x| x.parse().ok()).unwrap_or(25.0);
        let gpu = crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }).unwrap();
        let mut rx = crate::mf::Mp4In::open_with(&clip, Some(&gpu)).unwrap();
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let times = rx.frame_times();
        let (t0, t1) = (times[0], *times.last().unwrap());
        let mut w: Option<crate::encode::Mp4Out> = None;
        let mut n = 0u64;
        loop {
            let t = t0 + (n as f64 * 1e6 / fps).round() as i64;
            if t > t1 { break; }
            let ts = *times.iter().min_by_key(|x| (**x - t).abs()).unwrap();
            let pic = rx.picture(&gpu, &conv, ts).unwrap();
            let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            let all = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
            let mut px = vec![0u8; (vw * vh * 4) as usize];
            for y in 0..vh { let s = (((vy + y) * pic.w + vx) * 4) as usize; px[(y * vw * 4) as usize..((y + 1) * vw * 4) as usize].copy_from_slice(&all[s..s + (vw * 4) as usize]); }
            w.get_or_insert_with(|| crate::encode::Mp4Out::create(&out, &crate::encode::Settings { w: vw, h: vh, fps, bitrate: 40_000_000, audio: false }).expect("an encoder")).frame(&px, false).unwrap();
            n += 1;
        }
        w.unwrap().finish().unwrap();
        eprintln!("{n} frames at {fps} fps → {out}");
    }

    /// MANUAL — THE MASK, MEASURED (the "perfect mask" work: every change gets a number, not an eyeball).
    /// `ARTLUX_ORT_DIR=<build/onnxruntime>` (on PATH), `ARTLUX_KEY_CLIP=<mp4>`, optional `ARTLUX_KEY_OUT=<dir>` (PNGs of the
    /// middle frame), `ARTLUX_KEY_EVERY=<n>` (every n-th frame, default 10); `-- --ignored --nocapture`.
    ///
    /// TRUTH from the clip AS SHOT (a clean, well-lit screen): the keyer's matte α_T, its separated foreground F and its
    /// screen estimate B — then a HARD plate REBUILT from them: F with the whole shirt (edge included — the edge's colour
    /// lives in F) recoloured a screen-like green, over B with a grey stand on it, 2.5 stops of falloff to the corners.
    /// So α_T is the right answer for the hard plate EXACTLY (the stand: 0). Caveat: α_T is our own keyer on a clean
    /// plate — very good there, not hand-made ground truth.
    /// Scores per keyer setting, over the sampled frames: mean |α − α_T| (×1000), fog (α > 0.02 where α_T = 0), holes
    /// (α < 0.98 where α_T = 1), the SHIRT's holes, the STAND left, the EDGE band's error (within 3 px of α_T's edge),
    /// and two over TIME — each sampled frame is keyed with the NEXT one too: FLICKER, the edge band's frame-to-frame change
    /// against the truth's, mean |Δα − Δα_T| (×1000) — on a MOVING outline that is the edge "boiling", not shimmer; and
    /// TOGGLE, the pixels anywhere in the frame the truth held still (|Δα_T| < 0.02) whose α jumped (> 0.1), per ten
    /// thousand — what the eye sees as flicker. (K4-4, 2026-12-05: a "steady matte" — last frame's α kept where the plate
    /// did not change — was measured and DROPPED: a green costume moving over the green screen barely changes the plate,
    /// so it read as still and trailed; edge error up, toggles not down.)
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn mask_quality() {
        let Ok(clip) = std::env::var("ARTLUX_KEY_CLIP") else { eprintln!("set ARTLUX_KEY_CLIP"); return };
        let every: usize = std::env::var("ARTLUX_KEY_EVERY").ok().and_then(|x| x.parse().ok()).unwrap_or(10).max(1);
        let out = std::env::var("ARTLUX_KEY_OUT").ok();
        let gpu = std::sync::Arc::new(crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }).unwrap());
        let mut rx = crate::mf::Mp4In::open_with(&clip, Some(&gpu)).unwrap();
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let times = rx.frame_times();
        // ARTLUX_NET=<w>x<h>: MODNet's input size (multiples of 32), default NET_W x NET_H (768x448).
        let (nw, nh) = std::env::var("ARTLUX_NET").ok().and_then(|v| { let (a, b) = v.split_once('x')?; Some((a.parse().ok()?, b.parse().ok()?)) }).unwrap_or((NET_W, NET_H));
        let a = Assist::start_sized("quality", gpu.clone(), nw, nh).expect("ONNX Runtime + MODNet");
        let mut feeder = Feeder::sized(&gpu, nw, nh);
        let mut net_ms = Vec::new();
        let cropper = crate::crop::Cropper::new(&gpu);
        let mut k = crate::keyer::Keyer::new(&gpu);
        let up = |w: u32, h: u32, px: &[u8], f: wgpu::TextureFormat| -> wgpu::Texture {
            use wgpu::util::DeviceExt;
            gpu.device.create_texture_with_data(&gpu.queue, &wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: f, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] }, wgpu::util::TextureDataOrder::LayerMajor, px)
        };
        // The settings measured (name, AI on). New ones are added here as the work goes on.
        // ARTLUX_KEY_SWEEP=1: the guided filter's radius (mask texels) × ε, all three refinements on.
        let sweep = std::env::var("ARTLUX_KEY_SWEEP").is_ok();
        let d = crate::keyer::Settings::default();
        let mut configs: Vec<(String, bool, u32, f32, f32)> = vec![("colour key only".into(), false, 0, 1.5, 3e-3), ("AI: sure core / outside".into(), true, 0, 1.5, 3e-3),
            ("AI: + refined fill".into(), true, 1, 1.5, 3e-3), ("AI: + hue gate, outside(q)".into(), true, 1 | 2 | 4, 1.5, 3e-3), ("AI: + outline gate (K4-3)".into(), true, 1 | 2 | 4 | 8, GF_TEXELS, GF_EPS), ("AI: default (+ learned hue)".into(), true, d.refine_bits, GF_TEXELS, GF_EPS)];
        if sweep { configs.truncate(1); for r in [1.5f32, 2.25, 3.0] { for e in [3e-3f32] { configs.push((format!("default r={r} eps={e:.0e}"), true, d.refine_bits, r, e)); } } }
        let mut acc: Vec<[f64; 8]> = vec![[0.0; 8]; configs.len()];
        let mut nframes = 0;
        // The previous frame's (α, α_T) per setting — the flicker's other half.
        let mut prev: Vec<Option<(Vec<f32>, Vec<f32>)>> = vec![None; configs.len()];
        for (n, ts) in times.iter().enumerate().filter(|(n, _)| n % every == every / 2 || n % every == every / 2 + 1) {
            let second = n % every == every / 2 + 1;
            let pic = rx.picture(&gpu, &conv, *ts).unwrap();
            let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            let all = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
            let (w, h) = (vw, vh);
            let mut orig = vec![0u8; (w * h * 4) as usize];
            for y in 0..h { let s = (((vy + y) * pic.w + vx) * 4) as usize; orig[(y * w * 4) as usize..((y + 1) * w * 4) as usize].copy_from_slice(&all[s..s + (w * 4) as usize]); }
            // TRUTH from the clean plate.
            let otex = up(w, h, &orig, wgpu::TextureFormat::Rgba8Unorm);
            let view = |k: &mut crate::keyer::Keyer, v: crate::keyer::View| crate::read_texture_rgba(&gpu, &k.key(&gpu, &otex, None, &crate::keyer::Settings { view: v, ..Default::default() }), w, h);
            let at: Vec<f32> = view(&mut k, crate::keyer::View::Matte).chunks_exact(4).map(|p| { let v = p[0] as f32 / 255.0; if v < 0.02 { 0.0 } else if v > 0.98 { 1.0 } else { v } }).collect();
            let fp = view(&mut k, crate::keyer::View::Despill);   // the foreground, premultiplied by α_T
            let bs = view(&mut k, crate::keyer::View::Screen);    // the screen behind
            // The HARD plate, rebuilt.
            let mut hard = vec![0u8; (w * h * 4) as usize];
            // ARTLUX_KEY_LEARN=1: the LEARNED screen (K3) handed in too — the hard plate's own background (screen, stand,
            // falloff) with nobody in it: what "Learn the screen" measures before the talent walks on. Coverage 1.
            let mut lscr = vec![255u8; (w * h * 4) as usize];
            let mut shirt = vec![false; (w * h) as usize];
            let stand_x = w as f32 * 0.88;
            for y in 0..h { for x in 0..w {
                let i = (y * w + x) as usize;
                let al = at[i];
                let mut f = [0f32; 3];
                if al > 0.0 { for c in 0..3 { f[c] = fp[i * 4 + c] as f32 / 255.0 / al; } }
                let l = 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
                let neutral = (f[0] - f[1]).abs() < 0.15 && (f[1] - f[2]).abs() < 0.15;
                if al > 0.0 && y > h * 55 / 100 && l > 0.25 && neutral { f = [0.30 * l, 0.95 * l, 0.32 * l]; shirt[i] = al >= 1.0; }
                let mut b = [bs[i * 4] as f32 / 255.0, bs[i * 4 + 1] as f32 / 255.0, bs[i * 4 + 2] as f32 / 255.0];
                if (x as f32 - stand_x).abs() < 4.0 && y > h / 4 { b = [0.38, 0.38, 0.40]; }
                let (u, v) = (x as f32 / w as f32 - 0.5, y as f32 / h as f32 - 0.5);
                let fall = 2f32.powf(-2.5 * (u * u + v * v) / 0.5).powf(1.0 / 2.2);
                for c in 0..3 { hard[i * 4 + c] = ((f[c] * al + b[c] * (1.0 - al)) * fall * 255.0).clamp(0.0, 255.0).round() as u8; }
                for c in 0..3 { lscr[i * 4 + c] = (b[c] * fall * 255.0).clamp(0.0, 255.0).round() as u8; }
                hard[i * 4 + 3] = 255;
            } }
            let stand: Vec<bool> = (0..(w * h) as usize).map(|i| { let (x, y) = (i as u32 % w, i as u32 / w); (x as f32 - stand_x).abs() < 4.0 && y > h / 4 && at[i] == 0.0 }).collect();
            // The edge band: within 3 px of a pixel where α_T jumps.
            let mut edge0 = vec![false; (w * h) as usize];
            for y in 0..h { for x in 0..w { let i = (y * w + x) as usize;
                if (x + 1 < w && (at[i] - at[i + 1]).abs() > 0.3) || (y + 1 < h && (at[i] - at[i + w as usize]).abs() > 0.3) || (at[i] > 0.0 && at[i] < 1.0) { edge0[i] = true; } } }
            let mut band = vec![false; (w * h) as usize];
            for y in 0..h as i32 { for x in 0..w as i32 { if edge0[(y as u32 * w + x as u32) as usize] { for dy in -3..=3 { for dx in -3..=3 {
                let (xx, yy) = (x + dx, y + dy); if xx >= 0 && yy >= 0 && xx < w as i32 && yy < h as i32 { band[(yy as u32 * w + xx as u32) as usize] = true; } } } } } }
            let htex = up(w, h, &hard, wgpu::TextureFormat::Rgba8Unorm);
            let learned = std::env::var("ARTLUX_KEY_LEARN").is_ok_and(|v| v != "0")
                .then(|| (up(w, h, &lscr, wgpu::TextureFormat::Rgba8Unorm), up(w, h, &vec![0u8; (w * h * 4) as usize].iter().enumerate().map(|(i, _)| if i % 4 == 3 { 255 } else { 0 }).collect::<Vec<u8>>(), wgpu::TextureFormat::Rgba8Unorm)));
            // MODNet on the hard plate (offline: this frame's own mask).
            let small = cropper.crop(&gpu, &htex, [0.0, 0.0, w as f64, h as f64], nw, nh);
            let gen = n as u64 + 1;
            let t0 = Instant::now();
            loop {
                if let Some(j) = feeder.start(&gpu, &small, gen) { if let Err(j) = a.offer(j) { feeder.give_back(j); } else { break; } }
                std::thread::sleep(std::time::Duration::from_millis(1));
                assert!(t0.elapsed().as_secs() < 20);
            }
            let m = loop { if let Some(e) = a.error() { panic!("{e}"); } if let Some(m) = a.latest().filter(|m| m.gen == gen) { break m; } std::thread::sleep(std::time::Duration::from_millis(1)); };
            if nframes > 2 && !second { net_ms.push(m.last_ms); }
            let mask = up(nw, nh, &m.data, wgpu::TextureFormat::R8Unorm);
            for (ci, (_, assist, bits, gr, ge)) in configs.iter().enumerate() {
                k.gf_texels = *gr; k.gf_eps = *ge;
                let s = crate::keyer::Settings { view: crate::keyer::View::Matte, assist: *assist, refine: *bits != 0, refine_bits: *bits, ..Default::default() };
                let lr = learned.as_ref().map(|(s, v)| crate::keyer::Learned { screen: s, var: v });
                let o = crate::read_texture_rgba(&gpu, &k.key_full(&gpu, &htex, None, lr, Some(crate::keyer::Assist { mask: &mask, margin: 4.5 }), &s), w, h);
                let al: Vec<f32> = o.chunks_exact(4).map(|p| p[0] as f32 / 255.0).collect();
                if second {
                    if let Some((pa, pt)) = prev[ci].take() {
                        let (mut s, mut c, mut s2, mut c2) = (0f64, 0f64, 0f64, 0f64);
                        for i in 0..al.len() {
                            if band[i] { s += (((al[i] - pa[i]) - (at[i] - pt[i])).abs()) as f64; c += 1.0; }
                            // TOGGLE, over the WHOLE frame: a pixel the truth held still (|Δα_T| < 0.02) that toggled in ours
                            // (|Δα| > 0.1) — what the eye sees as flicker; per ten thousand of the still pixels.
                            if (at[i] - pt[i]).abs() < 0.02 { c2 += 1.0; if (al[i] - pa[i]).abs() > 0.1 { s2 += 1.0; } }
                        }
                        acc[ci][6] += if c > 0.0 { s / c } else { 0.0 };
                        acc[ci][7] += if c2 > 0.0 { s2 / c2 } else { 0.0 };
                    }
                    continue;
                }
                prev[ci] = Some((al.clone(), at.clone()));
                let mean = |sel: &dyn Fn(usize) -> bool, f: &dyn Fn(usize) -> f32| { let mut s = 0.0; let mut c = 0.0; for i in 0..al.len() { if sel(i) { s += f(i) as f64; c += 1.0; } } if c > 0.0 { s / c } else { 0.0 } };
                acc[ci][0] += mean(&|_| true, &|i| (al[i] - at[i]).abs());
                acc[ci][1] += mean(&|i| at[i] == 0.0 && !stand[i], &|i| (al[i] > 0.02) as u8 as f32);
                acc[ci][2] += mean(&|i| at[i] == 1.0, &|i| (al[i] < 0.98) as u8 as f32);
                acc[ci][3] += mean(&|i| shirt[i], &|i| (al[i] < 0.98) as u8 as f32);
                acc[ci][4] += mean(&|i| stand[i], &|i| (al[i] > 0.02) as u8 as f32);
                acc[ci][5] += mean(&|i| band[i], &|i| (al[i] - at[i]).abs());
                if let (Some(dir), true) = (&out, nframes == 3) {
                    let d = std::path::Path::new(dir); std::fs::create_dir_all(d).unwrap();
                    image::save_buffer(d.join(format!("q-{ci}-matte.png")), &o, w, h, image::ExtendedColorType::Rgba8).unwrap();
                    if ci == 0 {
                        image::save_buffer(d.join("q-hard.png"), &hard, w, h, image::ExtendedColorType::Rgba8).unwrap();
                        let tp: Vec<u8> = at.iter().flat_map(|v| { let b = (v * 255.0) as u8; [b, b, b, 255] }).collect();
                        image::save_buffer(d.join("q-truth.png"), &tp, w, h, image::ExtendedColorType::Rgba8).unwrap();
                    }
                }
            }
            if !second { nframes += 1; }
        }
        let nf = nframes as f64;
        net_ms.sort_by(|a, b| a.total_cmp(b));
        eprintln!("{nframes} frames of {} — MODNet at {nw}x{nh}: median {:.1} ms a frame — vs the truth (lower is better):", std::path::Path::new(&clip).file_name().unwrap().to_string_lossy(), net_ms[net_ms.len() / 2]);
        eprintln!("  {:<28} {:>9} {:>7} {:>7} {:>8} {:>7} {:>9} {:>9} {:>9}", "setting", "|Δα|‰", "fog%", "holes%", "shirt%", "stand%", "edge|Δα|‰", "flicker‰", "toggle‱");
        for (ci, (name, _, _, _, _)) in configs.iter().enumerate() {
            let r = acc[ci];
            eprintln!("  {:<28} {:>9.2} {:>7.2} {:>7.2} {:>8.2} {:>7.1} {:>9.1} {:>9.1} {:>9.1}", name, r[0] / nf * 1000.0, r[1] / nf * 100.0, r[2] / nf * 100.0, r[3] / nf * 100.0, r[4] / nf * 100.0, r[5] / nf * 1000.0, r[6] / nf * 1000.0, r[7] / nf * 10000.0);
        }
    }

    /// MANUAL — THE AI ASSIST ON A REAL CLIP, AS VIDEO: every frame of `ARTLUX_KEY_CLIP`, made HARD for a colour key — the
    /// screen darkened 2.5 stops towards the corners, the person's WHITE SHIRT recoloured a screen-like GREEN, a grey
    /// LIGHT STAND standing on the screen — keyed without and with MODNet (ONNX Runtime + DirectML, run on that very frame:
    /// an offline render has no lag; live, the mask trails by about one frame), encoded by the engine's own MP4 writer:
    /// `<out>/ai-grid.mp4` (plate | key without AI / the AI's mask | key with AI) and `<out>/ai-keyed.mp4` (with AI).
    /// `ARTLUX_ORT_DIR=<build/onnxruntime>` (and it on PATH), `ARTLUX_KEY_CLIP`, `ARTLUX_KEY_OUT`; `-- --ignored --nocapture`.
    /// Options: `ARTLUX_KEY_AS_SHOT=1` keys the plate AS SHOT (no green shirt, no stand, no falloff — the ordinary case);
    /// `ARTLUX_KEY_BG=<mp4>` composites over that VIDEO (frame n of the plate over frame n of it, looped, scaled to the
    /// plate) instead of the test gradient.
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn ai_assist_on_a_clip_video() {
        let (Ok(clip), Ok(outdir)) = (std::env::var("ARTLUX_KEY_CLIP"), std::env::var("ARTLUX_KEY_OUT")) else { eprintln!("set ARTLUX_KEY_CLIP and ARTLUX_KEY_OUT"); return };
        let gpu = std::sync::Arc::new(crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }).unwrap());
        let mut rx = crate::mf::Mp4In::open_with(&clip, Some(&gpu)).unwrap();
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let times = rx.frame_times();
        let fps = if times.len() > 1 { (times.len() - 1) as f64 * 1e6 / (times[times.len() - 1] - times[0]).max(1) as f64 } else { 30.0 };
        let a = Assist::start("video", gpu.clone()).expect("ONNX Runtime + MODNet");
        let mut feeder = Feeder::new(&gpu);
        let cropper = crate::crop::Cropper::new(&gpu);
        let mut k = crate::keyer::Keyer::new(&gpu);
        let dir = std::path::Path::new(&outdir);
        std::fs::create_dir_all(dir).unwrap();
        let (mut grid, mut full): (Option<crate::encode::Mp4Out>, Option<crate::encode::Mp4Out>) = (None, None);
        let mut bg: Option<wgpu::Texture> = None;
        let up = |w: u32, h: u32, px: &[u8], f: wgpu::TextureFormat| -> wgpu::Texture {
            use wgpu::util::DeviceExt;
            gpu.device.create_texture_with_data(&gpu.queue, &wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2, format: f, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC, view_formats: &[] }, wgpu::util::TextureDataOrder::LayerMajor, px)
        };
        let mut net_ms = Vec::new();
        let as_shot = std::env::var("ARTLUX_KEY_AS_SHOT").is_ok_and(|v| v != "0");
        let mut bgv = std::env::var("ARTLUX_KEY_BG").ok().map(|p| { let r = crate::mf::Mp4In::open_with(&p, Some(&gpu)).unwrap(); let t = r.frame_times(); (r, t) });
        // K6, the FINISHING: `ARTLUX_KEY_WRAP=<0..1>` (+ `ARTLUX_KEY_WRAP_R=<px>`, default 12) and `ARTLUX_KEY_SHADOW=<0..1>`.
        let envf = |k: &str, d: f32| std::env::var(k).ok().and_then(|v| v.parse::<f32>().ok()).unwrap_or(d);
        let (wrap, wrap_r, shadow) = (envf("ARTLUX_KEY_WRAP", 0.0), envf("ARTLUX_KEY_WRAP_R", 12.0), envf("ARTLUX_KEY_SHADOW", 0.0));
        // The shadow needs a LEARNED screen (K3: the empty screen, measured). A locked-off clip has no empty frame, so
        // with `ARTLUX_KEY_LEARN=1` (as shot only) it is learned from the clip: every 5th frame, wherever the colour key
        // sees pure screen (α = 0), the BRIGHTEST sample per pixel (a passing shadow is darker, so it never wins). A pixel
        // the talent never uncovered stays unlearned (coverage 0 — no shadow there), as on set.
        let learned_tex = (as_shot && std::env::var("ARTLUX_KEY_LEARN").is_ok_and(|v| v != "0")).then(|| {
            let mut best: Option<(u32, u32, Vec<u8>, Vec<bool>)> = None;
            for ts in times.iter().step_by(5) {
                let pic = rx.picture(&gpu, &conv, *ts).unwrap();
                let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
                let all = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
                let mut px = vec![0u8; (vw * vh * 4) as usize];
                for y in 0..vh { let s = (((vy + y) * pic.w + vx) * 4) as usize; px[(y * vw * 4) as usize..((y + 1) * vw * 4) as usize].copy_from_slice(&all[s..s + (vw * 4) as usize]); }
                let t = up(vw, vh, &px, wgpu::TextureFormat::Rgba8Unorm);
                let m = crate::read_texture_rgba(&gpu, &k.key(&gpu, &t, None, &crate::keyer::Settings { view: crate::keyer::View::Matte, ..Default::default() }), vw, vh);
                let (_, _, scr, got) = best.get_or_insert_with(|| (vw, vh, vec![0u8; (vw * vh * 4) as usize], vec![false; (vw * vh) as usize]));
                for i in 0..(vw * vh) as usize {
                    if m[i * 4] == 0 && (!got[i] || px[i * 4 + 1] > scr[i * 4 + 1]) { scr[i * 4..i * 4 + 4].copy_from_slice(&px[i * 4..i * 4 + 4]); got[i] = true; }
                }
            }
            let (w, h, mut scr, got) = best.unwrap();
            let var: Vec<u8> = got.iter().flat_map(|g| [0u8, 0, 0, if *g { 255 } else { 0 }]).collect();
            // COVERAGE is the screen texture's α (keyer.rs: `cov = l.a`), as learn.rs renders it: 0 where nothing was
            // learned. (A first version set α = 1 everywhere — the unlearned pixels then read as a learned BLACK screen
            // and left a yellow-green rim on the shoulder, 2026-12-05. The app's learner clears to transparent.)
            for (i, g) in got.iter().enumerate() { scr[i * 4 + 3] = if *g { 255 } else { 0 }; }
            eprintln!("learned the screen from the clip: {:.1} % of the picture", got.iter().filter(|g| **g).count() as f64 * 100.0 / got.len() as f64);
            (up(w, h, &scr, wgpu::TextureFormat::Rgba8Unorm), up(w, h, &var, wgpu::TextureFormat::Rgba8Unorm))
        });
        for (n, ts) in times.iter().enumerate() {
            // The background VIDEO's frame n (looped), scaled to the plate's size.
            let bg_frame = |w: u32, h: u32, bgv: &mut Option<(crate::mf::Mp4In, Vec<i64>)>| -> Option<wgpu::Texture> {
                let (r, t) = bgv.as_mut()?;
                let p = r.picture(&gpu, &conv, t[n % t.len()]).unwrap();
                let src = p.tex.clone().unwrap_or_else(|| crate::projector::content_texture(&gpu, p.w, p.h, &p.rgba));
                let [x, y, bw, bh] = p.crop.unwrap_or([0, 0, p.w, p.h]);
                Some(cropper.crop(&gpu, &src, [x as f64, y as f64, bw as f64, bh as f64], w, h))
            };
            let pic = rx.picture(&gpu, &conv, *ts).unwrap();
            let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            let all = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
            let (w, h) = (vw, vh);
            let mut px = vec![0u8; (w * h * 4) as usize];
            for y in 0..h { for x in 0..w {
                let si = (((vy + y) * pic.w + vx + x) * 4) as usize; let di = ((y * w + x) * 4) as usize;
                let mut c = [all[si] as f32 / 255.0, all[si + 1] as f32 / 255.0, all[si + 2] as f32 / 255.0];
                if as_shot { for k in 0..3 { px[di + k] = all[si + k]; } px[di + 3] = 255; continue; }
                // The white shirt (bright, neutral, the lower half) → a screen-like green of the same brightness.
                let l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
                let neutral = (c[0] - c[1]).abs() < 0.12 && (c[1] - c[2]).abs() < 0.12;
                if y > h * 55 / 100 && l > 0.55 && neutral { c = [0.30 * l, 0.95 * l, 0.32 * l]; }
                // A light stand on the screen, right of the person.
                if (x as f32 - w as f32 * 0.88).abs() < 4.0 && y > h / 4 { c = [0.38, 0.38, 0.40]; }
                // Badly lit: 2.5 stops down towards the corners.
                let (u, v) = (x as f32 / w as f32 - 0.5, y as f32 / h as f32 - 0.5);
                let f = 2f32.powf(-2.5 * (u * u + v * v) / 0.5).powf(1.0 / 2.2);
                for k in 0..3 { px[di + k] = (c[k] * f * 255.0).clamp(0.0, 255.0) as u8; }
                px[di + 3] = 255;
            } }
            let vbg = bg_frame(w, h, &mut bgv);
            let bgt = if let Some(t) = vbg.as_ref() { t } else { bg.get_or_insert_with(|| up(w, h, &(0..h).flat_map(|y| (0..w).map(move |x| (x, y))).flat_map(|(x, y)| {
                let g = (x % 64 < 2 || y % 64 < 2) as u8 * 40;
                [((200.0 * (1.0 - y as f32 / h as f32)) as u8).saturating_add(g), 90 + g, ((60.0 + 150.0 * x as f32 / w as f32) as u8).saturating_add(g), 255]
            }).collect::<Vec<u8>>(), wgpu::TextureFormat::Rgba8Unorm)) };
            let plate = up(w, h, &px, wgpu::TextureFormat::Rgba8Unorm);
            // MODNet on THIS frame (offline: wait for its mask — live, the mask in use is about one frame older).
            let small = cropper.crop(&gpu, &plate, [0.0, 0.0, w as f64, h as f64], NET_W, NET_H);
            let gen = n as u64 + 1;
            let t0 = Instant::now();
            loop {
                if let Some(j) = feeder.start(&gpu, &small, gen) { if let Err(j) = a.offer(j) { feeder.give_back(j); } else { break; } }
                std::thread::sleep(std::time::Duration::from_millis(1));
                assert!(t0.elapsed().as_secs() < 20, "the worker took no frame");
            }
            let m = loop {
                if let Some(e) = a.error() { panic!("{e}"); }
                if let Some(m) = a.latest().filter(|m| m.gen == gen) { break m; }
                std::thread::sleep(std::time::Duration::from_millis(1));
                assert!(t0.elapsed().as_secs() < 20, "no mask");
            };
            if n > 3 { net_ms.push(m.last_ms); }
            let mask = up(NET_W, NET_H, &m.data, wgpu::TextureFormat::R8Unorm);
            let key = |k: &mut crate::keyer::Keyer, assist: bool, view: crate::keyer::View| crate::read_texture_rgba(&gpu,
                &k.key_full(&gpu, &plate, Some(bgt), learned_tex.as_ref().map(|(s, v)| crate::keyer::Learned { screen: s, var: v }), Some(crate::keyer::Assist { mask: &mask, margin: 4.5 }),
                    &crate::keyer::Settings { view, assist, wrap, wrap_radius: wrap_r, shadow, ..Default::default() }), w, h);
            let without = key(&mut k, false, crate::keyer::View::Comp);
            let aiview = key(&mut k, true, crate::keyer::View::Assist);
            let with = key(&mut k, true, crate::keyer::View::Comp);
            let (hw, hh) = (w / 2, h / 2);
            let mut g4 = vec![0u8; (w * h * 4) as usize];
            for (q, src) in [&px, &without, &aiview, &with].iter().enumerate() {
                let (ox, oy) = ((q as u32 % 2) * hw, (q as u32 / 2) * hh);
                for y in 0..hh { for x in 0..hw {
                    let di = (((oy + y) * w + ox + x) * 4) as usize;
                    for c in 0..3 { let s = |dx: u32, dy: u32| src[(((2 * y + dy) * w + 2 * x + dx) * 4) as usize + c] as u32; g4[di + c] = ((s(0, 0) + s(1, 0) + s(0, 1) + s(1, 1) + 2) / 4) as u8; }
                    g4[di + 3] = 255;
                } }
            }
            // The keyed film at a bitrate that keeps a busy background video readable (4 Mb/s smeared a city street).
            let mk = |name: &str, bitrate: u32| crate::encode::Mp4Out::create(&dir.join(name).to_string_lossy(), &crate::encode::Settings { w, h, fps, bitrate, audio: false }).expect("an encoder");
            grid.get_or_insert_with(|| mk("ai-grid.mp4", 8_000_000)).frame(&g4, false).unwrap();
            full.get_or_insert_with(|| mk("ai-keyed.mp4", 16_000_000)).frame(&with, false).unwrap();
            if n == times.len() / 2 { image::save_buffer(dir.join("ai-grid-mid.png"), &g4, w, h, image::ExtendedColorType::Rgba8).unwrap(); }
        }
        grid.unwrap().finish().unwrap();
        full.unwrap().finish().unwrap();
        net_ms.sort_by(|a, b| a.total_cmp(b));
        eprintln!("{} frames keyed with MODNet on ONNX Runtime + DirectML: median {:.1} ms a frame, p90 {:.1} ms → {}", times.len(), net_ms[net_ms.len() / 2], net_ms[net_ms.len() * 9 / 10], dir.display());
    }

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
