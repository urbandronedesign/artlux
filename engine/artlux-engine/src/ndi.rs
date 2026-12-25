//! Item 2b — NDI AT RUNTIME, received by the engine itself, the way the app's NDI plugin receives it
//! (native/ndi/src/lib.rs): the same crate (grafton-ndi 1.0.0), the same options (RGBX_RGBA, highest
//! bandwidth), the same capture call — and the SAME nearest-neighbour downscale and opaque alpha, copied
//! verbatim below (`fit` / `downscale_rgba`; native/ndi ships as a prebuilt addon, so it is not rebuilt to
//! share them — verify:invariants holds the two copies equal).
//!
//! Receiving runs on its OWN thread per source: connecting is a 2-second discovery, and capturing waits for
//! frames — neither may stall the render thread. The render thread takes the latest frame and scales it to
//! the size the app's own NDI canvas has (the host sends it), so a picture larger than the app's receive cap
//! lands at exactly the app's size, by the app's arithmetic.
//!
//! Built only with the `ndi` feature (it links the NDI 6 SDK); without it there is no `NdiIn`, and the
//! runtime refuses an NDI show so the app keeps it.

use grafton_ndi::{Finder, FinderOptions, Receiver, ReceiverBandwidth, ReceiverColorFormat, ReceiverOptions, NDI};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering};

/// Is the NDI runtime here? It is DELAY-LOADED (build.rs): loaded now, BY FULL PATH, from the same places the
/// app's NDI plugin puts on its PATH (plugins/ndi ndiManager) — so the delay-load finds the module already in
/// the process. Without it, any NDI call would crash the engine; the runtime asks this first and refuses an
/// NDI show instead, so the app keeps it. Asked once.
pub fn runtime() -> Result<(), String> {
    static R: std::sync::OnceLock<Result<(), String>> = std::sync::OnceLock::new();
    R.get_or_init(|| {
        // TEST HOOK: a machine without NDI, on one that has it.
        if std::env::var_os("ARTLUX_ENGINE_TEST_NO_NDI").is_some() { return Err("the NDI runtime is not installed on this machine".to_string()); }
        #[cfg(windows)]
        {
            use windows::core::HSTRING;
            use windows::Win32::System::LibraryLoader::LoadLibraryW;
            const DLL: &str = "Processing.NDI.Lib.x64.dll";
            let mut dirs: Vec<std::path::PathBuf> = Vec::new();
            for v in ["NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5"] {
                if let Some(d) = std::env::var_os(v) { dirs.push(d.into()); }
            }
            dirs.push(std::path::PathBuf::from("C:\\Program Files\\NDI\\NDI 6 Runtime\\v6"));
            if let Some(d) = std::env::var_os("NDI_SDK_DIR") { dirs.push(std::path::Path::new(&d).join("Bin").join("x64")); }
            for d in &dirs {
                let f = d.join(DLL);
                if f.exists() && unsafe { LoadLibraryW(&HSTRING::from(f.as_os_str())) }.is_ok() { return Ok(()); }
            }
            // Last: whatever the PATH holds.
            if unsafe { LoadLibraryW(&HSTRING::from(DLL)) }.is_ok() { return Ok(()); }
            Err("the NDI runtime is not installed on this machine".to_string())
        }
        #[cfg(not(windows))]
        { Ok(()) }
    }).clone()
}
use std::sync::{Arc, Mutex};
use std::time::Duration;

/// The frames received and not yet shown, oldest first, ALREADY at the size the render thread asked for:
/// (width, height, RGBA, seq). At most QUEUE.
type Latest = Arc<Mutex<std::collections::VecDeque<(u32, u32, Vec<u8>, u64)>>>;

// ⚠ A QUEUE, NOT "THE LATEST" (2026-12-20, test:live-video). A source and the engine's tick are two clocks at the same
// rate; when a frame lands within a few ms of a tick, its own jitter decides which tick takes it — one tick finds none
// (a repeat), the next finds two and kept only the newer (a skip). Measured on a 1080p60 NDI source: the frames came
// every 16.7 ms (p99 19.5), the engine ticked every 16.7 ms (tick p99 3 ms), and still 13 % of them never reached the
// wire, in bursts while the two clocks drifted through each other. Each tick now shows the OLDEST frame it has not
// shown — a frame synchroniser's one frame of slack (≈16 ms more latency) — and the queue keeps at most QUEUE, so a
// source faster than the tick still loses its oldest frames rather than lagging behind.
const QUEUE: usize = 2;

// THE SCALING RUNS ON THE RECEIVER THREAD (2026-12-20). It ran in `frame()`, on the RENDER thread, under the lock the
// receiver also takes — after the receiver had already copied the whole NDI buffer out: cheap at the old 720p cap, a few
// ms a frame at full HD (the cap since 2026-12-20). Now the receiver scales straight out of NDI's own buffer (one pass,
// no copy first) to the size the render thread last asked for (`want`), and the render thread TAKES the result — no
// copy, no scaling, a lock held for a pointer swap. (The dropped frames at full HD were the clocks, not this — QUEUE.)
// ARTLUX_ENGINE_STATS=1 reports this thread as `stats ndi`: capture, the gap between frames, and the scaling.
pub struct NdiIn { latest: Latest, want: Arc<Mutex<Option<(u32, u32)>>>, seq: Arc<AtomicU64>, stop: Arc<AtomicBool>, state: Arc<AtomicU8>, pub name: String }

/// `NdiIn::state`, for a host that asks (feeds.rs); nothing else reads it.
const HERE: u8 = 0;
const LOST: u8 = 1;
const NO_RUNTIME: u8 = 2;
/// So long without a frame AND without a connection: the sender is gone. One that is connected and silent only stands still.
const GONE: Duration = Duration::from_secs(2);

impl Drop for NdiIn { fn drop(&mut self) { self.stop.store(true, Ordering::SeqCst); } }

impl NdiIn {
    /// Start receiving `name` ('' = the first source found, as the app does).
    pub fn new(name: &str) -> Self { Self::start(name, false) }
    /// `watched`: a sender that is gone is noticed (`lost`), and looked for again by its name.
    pub fn watched(name: &str) -> Self { Self::start(name, true) }
    fn start(name: &str, watched: bool) -> Self {
        let latest: Latest = Arc::new(Mutex::new(std::collections::VecDeque::new()));
        let want: Arc<Mutex<Option<(u32, u32)>>> = Arc::new(Mutex::new(None));
        let seqs = Arc::new(AtomicU64::new(0));
        let stop = Arc::new(AtomicBool::new(false));
        let state = Arc::new(AtomicU8::new(HERE));
        let (l, wn, sq, st, n, how) = (latest.clone(), want.clone(), seqs.clone(), stop.clone(), name.to_string(), state.clone());
        let _ = std::thread::Builder::new().name(format!("ndi:{name}")).spawn(move || {
            if runtime().is_err() { how.store(NO_RUNTIME, Ordering::Release); return; }   // never touch a delay-loaded DLL that is not there
            let mut seq = 0u64;
            while !st.load(Ordering::SeqCst) {
                // native/ndi recv_connect, as is.
                let Ok(ndi) = NDI::new() else { std::thread::sleep(Duration::from_secs(1)); continue };
                let Ok(finder) = Finder::new(&ndi, &FinderOptions::builder().show_local_sources(true).build()) else { std::thread::sleep(Duration::from_secs(1)); continue };
                let Ok(sources) = finder.find_sources(Duration::from_millis(2000)) else { continue };
                let source = if n.is_empty() { sources.into_iter().next() } else { sources.into_iter().find(|s| s.name == n) };
                let Some(source) = source else { continue };
                let opts = ReceiverOptions::builder(source).color(ReceiverColorFormat::RGBX_RGBA).bandwidth(ReceiverBandwidth::Highest).build();
                let Ok(rx) = Receiver::new(&ndi, &opts) else { std::thread::sleep(Duration::from_secs(1)); continue };
                let mut last_at: Option<std::time::Instant> = None;
                let mut heard = std::time::Instant::now();
                while !st.load(Ordering::SeqCst) {
                    // native/ndi recv_frame's capture, as is; a miss just tries again.
                    let t0 = std::time::Instant::now();
                    let Ok(video) = rx.video().capture(Duration::from_millis(5)) else {
                        if watched && heard.elapsed() > GONE && !rx.is_connected() { how.store(LOST, Ordering::Release); break; }
                        continue
                    };
                    heard = std::time::Instant::now();
                    // ARTLUX_ENGINE_STATS: how long a capture took, the gap between frames, and the scaling below.
                    if crate::prof::on() {
                        crate::prof::add("ndi.capture", t0.elapsed());
                        let now = std::time::Instant::now();
                        if let Some(l) = last_at { crate::prof::add("ndi.gap", now - l); }
                        last_at = Some(now);
                    }
                    let (sw, sh) = (video.width() as u32, video.height() as u32);
                    if sw == 0 || sh == 0 { continue; }
                    seq += 1;
                    // The app's canvas size when the host has sent it, else the app's own cap — as `frame` used to.
                    let (ow, oh) = (*wn.lock().unwrap()).unwrap_or_else(|| fit(sw, sh, 1920, 1080));
                    let rgba = crate::prof::time("ndi.scale", || downscale_rgba(video.data(), sw, sh, ow, oh));
                    crate::prof::report("ndi");
                    { let mut q = l.lock().unwrap(); q.push_back((ow, oh, rgba, seq)); while q.len() > QUEUE { q.pop_front(); } }
                    sq.store(seq, Ordering::Release);
                    how.store(HERE, Ordering::Release);
                }
            }
        });
        NdiIn { latest, want, seq: seqs, stop, state, name: name.to_string() }
    }

    /// Its sender is gone, and nothing came since.
    pub fn lost(&self) -> bool { self.state.load(Ordering::Acquire) == LOST }
    /// This machine has no NDI. (Asked of the thread: loading the library would hold the drawing.)
    pub fn no_runtime(&self) -> bool { self.state.load(Ordering::Acquire) == NO_RUNTIME }

    /// A receiver without a network, for the tests: `(it, a way to give it a frame of one colour, its state)`.
    #[cfg(test)]
    pub fn by_hand(name: &str) -> (Self, impl Fn([u8; 3]), Arc<AtomicU8>) {
        let (latest, state): (Latest, _) = (Default::default(), Arc::new(AtomicU8::new(HERE)));
        let (l, s) = (latest.clone(), state.clone());
        let give = move |c: [u8; 3]| { let mut q = l.lock().unwrap(); q.push_back((64, 4, [c[0], c[1], c[2], 255].repeat(256), 1)); s.store(HERE, Ordering::Release); };
        (NdiIn { latest, want: Default::default(), seq: Default::default(), stop: Default::default(), state: state.clone(), name: name.to_string() }, give, state)
    }

    /// The latest frame's sequence number (None before the first) — asked BEFORE `frame`, so an unchanged frame is
    /// never scaled again (O1-6: it was downscaled on every tick, under the receiver's lock, then thrown away).
    pub fn seq(&self) -> Option<u64> { match self.seq.load(Ordering::Acquire) { 0 => None, s => Some(s) } }

    /// Is a frame waiting that this tick has not shown? (The render thread asks before `frame`.)
    pub fn pending(&self) -> bool { !self.latest.lock().unwrap().is_empty() }

    /// The latest frame scaled to `size` (the app's NDI canvas) — RGBA, opaque — and its sequence number,
    /// or None before the first frame.
    /// The OLDEST frame not yet shown, taken, not copied (see QUEUE); the caller keeps its picture when there is none.
    /// Frames scaled for a size the caller no longer wants are dropped; the next one comes at the new size.
    pub fn frame(&self, size: Option<(u32, u32)>) -> Option<(u32, u32, Vec<u8>, u64)> {
        if let Some(z) = size { *self.want.lock().unwrap() = Some(z); }
        let mut q = self.latest.lock().unwrap();
        while let Some(f) = q.pop_front() {
            if size.is_none_or(|z| z == (f.0, f.1)) { return Some(f); }
        }
        None
    }
}

// ── VERBATIM from native/ndi/src/lib.rs (verify:invariants compares them) ─────────────────────────────
fn fit(sw: u32, sh: u32, max_w: u32, max_h: u32) -> (u32, u32) {
    if sw <= max_w && sh <= max_h {
        return (sw, sh);
    }
    let rw = max_w as f64 / sw as f64;
    let rh = max_h as f64 / sh as f64;
    let r = rw.min(rh);
    (((sw as f64 * r) as u32).max(1), ((sh as f64 * r) as u32).max(1))
}

fn downscale_rgba(src: &[u8], sw: u32, sh: u32, ow: u32, oh: u32) -> Vec<u8> {
    let mut out = vec![0u8; (ow * oh * 4) as usize];
    // Same picture as the per-pixel form it replaced (2026-12-20), without its two 64-bit divisions per pixel:
    // the source column of each output column once, a straight copy when nothing is scaled. At full HD the
    // per-pixel form was most of a 60 fps frame's budget, on the thread that also receives.
    if ow == sw && oh == sh && src.len() >= out.len() {
        let n = out.len();
        out.copy_from_slice(&src[..n]);
        for px in out.chunks_exact_mut(4) {
            px[3] = 255;
        }
        return out;
    }
    let cols: Vec<usize> = (0..ow).map(|x| (x as u64 * sw as u64 / ow as u64) as usize * 4).collect();
    for y in 0..oh {
        let sy = (y as u64 * sh as u64 / oh as u64) as usize;
        let row = sy * sw as usize * 4;
        let drow = y as usize * ow as usize * 4;
        for (x, &sx) in cols.iter().enumerate() {
            let si = row + sx;
            let di = drow + x * 4;
            if si + 3 < src.len() {
                out[di..di + 4].copy_from_slice(&src[si..si + 4]);
                out[di + 3] = 255;
            }
        }
    }
    out
}

/// E6f — AN NDI SEND, by the engine, of one projector output it shows: the app's per-output sender
/// (native/ndi send_create / send_frame), as is — the same crate, `clock_video(true)`, RGBA, 60/1 — fed from the
/// engine's own window raster instead of the app's covered window. Its OWN thread: a clocked send waits for the
/// frame slot, which must never stall a presenter. One frame in flight; a newer one replaces a waiting one.
/// While the engine sends, the app's sender of the same name stands down (plugins/ndi, `nativeEngine`).
pub struct NdiSend { tx: std::sync::mpsc::SyncSender<(u32, u32, Vec<u8>)>, stop: Arc<AtomicBool> }

impl Drop for NdiSend { fn drop(&mut self) { self.stop.store(true, Ordering::SeqCst); } }

impl NdiSend {
    pub fn new(name: &str) -> Self {
        let (tx, rx) = std::sync::mpsc::sync_channel::<(u32, u32, Vec<u8>)>(1);
        let stop = Arc::new(AtomicBool::new(false));
        let (st, n) = (stop.clone(), name.to_string());
        let _ = std::thread::Builder::new().name(format!("ndi-send:{name}")).spawn(move || {
            if runtime().is_err() { return; }
            use grafton_ndi::{PixelFormat, Sender, SenderOptions, VideoFrame};
            let Ok(ndi) = NDI::new() else { eprintln!("artlux-engine: NDI send '{n}': no NDI"); return };
            // The NAME IS STILL THE APP'S for a moment: this starts as the window opens, and the app's sender of the
            // same name stands down only once main hears the engine owns the outputs — NDI refuses a second sender of a
            // name meanwhile (measured: the first start was refused, every time). So it is retried until free.
            let t0 = std::time::Instant::now();
            let sender = loop {
                if st.load(Ordering::SeqCst) { return; }
                match Sender::new(&ndi, &SenderOptions::builder(n.as_str()).clock_video(true).build()) {
                    Ok(s) => break s,
                    Err(e) => {
                        if t0.elapsed() > Duration::from_secs(10) { eprintln!("artlux-engine: NDI send '{n}': still refused after 10 s ({e}) — retrying"); }
                        std::thread::sleep(Duration::from_millis(250));
                    }
                }
            };
            eprintln!("artlux-engine: NDI send '{n}' up ({} ms)", t0.elapsed().as_millis());
            while !st.load(Ordering::SeqCst) {
                let Ok((w, h, px)) = rx.recv_timeout(Duration::from_millis(200)) else { continue };
                let Ok(mut frame) = VideoFrame::builder().resolution(w as i32, h as i32).pixel_format(PixelFormat::RGBA).frame_rate(60, 1).build() else { continue };
                let dst = frame.data_mut();
                let k = dst.len().min(px.len());
                dst[..k].copy_from_slice(&px[..k]);
                sender.send_video(&frame);
            }
        });
        NdiSend { tx, stop }
    }
    /// Hand over a frame (top row first, RGBA). Dropped if the previous one has not been sent yet.
    pub fn send(&self, w: u32, h: u32, px: Vec<u8>) { let _ = self.tx.try_send((w, h, px)); }
}

#[cfg(test)]
mod downscale_tests {
    // The per-pixel form downscale_rgba replaced (2026-12-20): the fast one must give the same bytes, every size.
    fn reference(src: &[u8], sw: u32, sh: u32, ow: u32, oh: u32) -> Vec<u8> {
        let mut out = vec![0u8; (ow * oh * 4) as usize];
        for y in 0..oh {
            let sy = (y as u64 * sh as u64 / oh as u64) as u32;
            for x in 0..ow {
                let sx = (x as u64 * sw as u64 / ow as u64) as u32;
                let si = ((sy * sw + sx) * 4) as usize;
                let di = ((y * ow + x) * 4) as usize;
                if si + 3 < src.len() { out[di..di + 4].copy_from_slice(&src[si..si + 4]); out[di + 3] = 255; }
            }
        }
        out
    }
    #[test]
    fn same_bytes_as_the_per_pixel_form() {
        for &(sw, sh) in &[(1920u32, 1080u32), (3840, 2160), (1281, 719), (64, 36)] {
            let src: Vec<u8> = (0..sw * sh * 4).map(|i| (i.wrapping_mul(2654435761) >> 13) as u8).collect();
            for &(ow, oh) in &[(sw, sh), super::fit(sw, sh, 1920, 1080), super::fit(sw, sh, 1280, 720), (17, 9)] {
                assert_eq!(super::downscale_rgba(&src, sw, sh, ow, oh), reference(&src, sw, sh, ow, oh), "{sw}x{sh} -> {ow}x{oh}");
            }
            // A short buffer (a torn frame): the bounds check, both ways.
            let short = &src[..src.len() / 2];
            assert_eq!(super::downscale_rgba(short, sw, sh, sw, sh), reference(short, sw, sh, sw, sh));
        }
    }
}
