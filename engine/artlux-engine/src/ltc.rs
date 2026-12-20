//! VP4 — LTC TIMECODE IN (plans/virtual-production.md §5.3): the house clock read off an audio input, so every tracking
//! sample carries the same timecode the camera and the sound recordist stamp their media with.
//!
//! WHERE THE SAMPLES COME FROM, AND WHY NOT JUCE. The engine's sound (audio.rs) is the app's JUCE engine loaded as a C
//! library — an OUTPUT path: its C API opens no input, and growing one means rebuilding JUCE's ABI for one mono
//! channel. So the input is read here with WASAPI SHARED-MODE capture through the `windows` crate the engine already
//! links (no new crate; three more of its feature flags). Shared mode never takes the device from anyone — a sound
//! desk recording the same input keeps it — and its mix format is what Windows already converts to (f32 nearly always).
//!
//! THREADING. One reader thread, never the render thread, never the stdin thread (a device open can take seconds on
//! WASAPI). It polls the capture client every 5 ms, feeds tc.rs, and publishes the newest decoded word under a mutex
//! that `tc_at` takes for a few loads — a FreeD reader stamping a packet never waits on audio.
//!
//! THE CLOCK. A word's time is the instant its FIRST BIT began (SMPTE: the word starts with its frame). tc.rs gives the
//! sample index of that bit; the capture client gives the QPC time of each packet's first sample (`pu64QPCPosition`,
//! 100 ns), and `Instant` on Windows IS QPC — so the bit's instant is the packet's minus the samples between. That
//! cancels the capture buffer's latency (the word is decoded ~a frame after it began, and is stamped where it began).
//! `tc_at(t)` extrapolates from that word at the decoder's measured rate (it rides vari-speed) — a frame count plus the
//! fraction of a frame, which is what a sample arriving between two words needs.
//!
//! LOCKED = two consecutive words in a row (the second exactly one frame after the first, either direction), and the
//! newest less than ~3 frames old. One word alone is not a lock: a BCD-valid sync-word match in noise is rare, two
//! consecutive ones are not a thing. Silence for 3 frames (cable pulled, generator stopped) unlocks — a sample is
//! then stamped with nothing rather than with a timecode extrapolated off into the void.
//!
//! THE CONTRACT (serve.rs routes it; the stdin thread never blocks on it):
//!   main → engine {"type":"ltc","device":"<capture endpoint's friendly name, empty = off>","channel":0}
//!   main → engine {"type":"ltcDevices"}  → engine → main {"type":"ltcDevices","list":[{"name":"…","channels":n}…]}
//!   in every vpPose line: "tc": null (off) | {"locked":b,"tc":"HH:MM:SS:FF"|null,"fps":25,"df":b,"device":"…",
//!                                             "err":"…"?,"userBits":n?}
//!
//! TEST HOOK: `ARTLUX_LTC_FILE=<wav>` — any configured device reads this WAV (PCM16 or float32, any rate / channels)
//! in REAL TIME instead, looped. The instant of each 10 ms chunk is its scheduled time, so the clock is the same shape
//! as a device's (scripts/test-ltc.cjs).

use crate::tc::{LtcDecoder, LtcFrame};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// A timecode value (no time attached) — what a tracking sample is stamped with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Tc { pub hours: u8, pub minutes: u8, pub seconds: u8, pub frames: u8, pub drop_frame: bool }

impl std::fmt::Display for Tc {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:02}:{:02}:{:02}{}{:02}", self.hours, self.minutes, self.seconds, if self.drop_frame { ';' } else { ':' }, self.frames)
    }
}

/// The counting base: 24 / 25 / 30, drop-frame only at 30 (29.97).
#[derive(Clone, Copy, Debug, PartialEq)]
struct Base { fps: u32, df: bool }

impl Base {
    fn of(measured: f64, df: bool) -> Base {
        if df { return Base { fps: 30, df: true }; }
        // The word does not carry its rate; the measured bit rate does (±10 % vari-speed still rounds right).
        Base { fps: if measured < 24.5 { 24 } else if measured < 27.5 { 25 } else { 30 }, df: false }
    }
    fn day(&self) -> i64 { if self.df { 2_589_408 } else { 86_400 * self.fps as i64 } }
    /// Frames since midnight. Drop-frame: frames 0 and 1 of every minute but each tenth do not exist.
    fn count(&self, t: &Tc) -> i64 {
        let (h, m, s, f) = (t.hours as i64, t.minutes as i64, t.seconds as i64, t.frames as i64);
        let n = (h * 3600 + m * 60 + s) * self.fps as i64 + f;
        if self.df { let tm = h * 60 + m; n - 2 * (tm - tm / 10) } else { n }
    }
    fn tc(&self, n: i64) -> Tc {
        let mut n = n.rem_euclid(self.day());
        if self.df {
            // The standard inverse: put the dropped labels back, then count at 30.
            let (d, m) = (n / 17_982, n % 17_982);
            n += 18 * d + if m >= 2 { 2 * ((m - 2) / 1_798) } else { 0 };
        }
        let fps = self.fps as i64;
        Tc {
            frames: (n % fps) as u8,
            seconds: ((n / fps) % 60) as u8,
            minutes: ((n / (fps * 60)) % 60) as u8,
            hours: ((n / (fps * 3600)) % 24) as u8,
            drop_frame: self.df,
        }
    }
    /// What a display says the rate is.
    fn label(&self) -> f64 { if self.df { 29.97 } else { self.fps as f64 } }
}

fn tc_of(f: &LtcFrame) -> Tc { Tc { hours: f.hours, minutes: f.minutes, seconds: f.seconds, frames: f.frames, drop_frame: f.drop_frame } }

/// The newest decoded word and where it sits in time.
#[derive(Clone, Copy)]
struct Last {
    frame: LtcFrame,
    /// The instant its first bit began.
    start: Instant,
    /// When it was decoded (the staleness clock).
    seen: Instant,
    fps: f64,
    /// Consecutive words in a row ending with this one.
    run: u32,
}

#[derive(Default)]
struct Shared { last: Option<Last>, err: Option<String> }

struct Reader { stop: Arc<AtomicBool>, thread: std::thread::JoinHandle<()> }

#[derive(Default)]
struct Ltc { shared: Arc<Mutex<Shared>>, reader: Mutex<Option<Reader>>, cfg: Mutex<Option<(String, u32)>> }

fn ltc() -> &'static Ltc {
    static L: OnceLock<Ltc> = OnceLock::new();
    L.get_or_init(Ltc::default)
}

/// Is an input configured (vpPose then carries `tc`, and reports even with no camera).
pub fn on() -> bool { ltc().cfg.lock().unwrap().is_some() }

/// `{"type":"ltc","device":"…","channel":n}` — (re)opens the reader; empty device = off. From the stdin thread: the
/// old reader stops within its 5 ms poll (a file reader within its 10 ms chunk); the new one opens on its own thread.
pub fn configure(m: &serde_json::Value) {
    let device = m["device"].as_str().unwrap_or("").trim().to_string();
    let channel = m["channel"].as_u64().unwrap_or(0).min(63) as u32;
    let want = if device.is_empty() { None } else { Some((device, channel)) };
    let l = ltc();
    if *l.cfg.lock().unwrap() == want { return; }   // a re-send (engine hello, a project re-save) keeps the lock
    let mut reader = l.reader.lock().unwrap();
    if let Some(r) = reader.take() { r.stop.store(true, Ordering::SeqCst); let _ = r.thread.join(); }
    *l.shared.lock().unwrap() = Shared::default();
    *l.cfg.lock().unwrap() = want.clone();
    let Some((device, channel)) = want else { return };
    let stop = Arc::new(AtomicBool::new(false));
    let (sp, sh) = (stop.clone(), l.shared.clone());
    match std::thread::Builder::new().name("ltc".into()).spawn(move || run(&device, channel, &sp, &sh)) {
        Ok(thread) => *reader = Some(Reader { stop, thread }),
        Err(e) => l.shared.lock().unwrap().err = Some(format!("no LTC thread: {e}")),
    }
}

/// The timecode at instant `at`, and how far into that frame (0..1) — None unless LOCKED. Cheap: one mutex, no I/O.
pub fn tc_at(at: Instant) -> Option<(Tc, f64)> {
    let last = ltc().shared.lock().unwrap().last?;
    locked_at(&last, Instant::now())?;
    let base = Base::of(last.fps, last.frame.drop_frame);
    let dt = if at >= last.start { at.duration_since(last.start).as_secs_f64() } else { -last.start.duration_since(at).as_secs_f64() };
    let x = dt * last.fps;
    let (whole, frac) = (x.floor(), x - x.floor());
    let dir = if last.frame.reverse { -1 } else { 1 };
    Some((base.tc(base.count(&tc_of(&last.frame)) + dir * whole as i64), frac))
}

fn locked_at(l: &Last, now: Instant) -> Option<()> {
    // ~3 frames, plus the reader's poll and the decode lag (a word is complete one frame after it began).
    let fresh = now.saturating_duration_since(l.seen).as_secs_f64() < 3.0 / l.fps.max(1.0) + 0.05;
    (l.run >= 2 && fresh).then_some(())
}

/// vpPose's top-level `tc` — null when no input is configured.
pub fn status_json() -> serde_json::Value {
    let Some((device, channel)) = ltc().cfg.lock().unwrap().clone() else { return serde_json::Value::Null };
    let (last, err) = { let s = ltc().shared.lock().unwrap(); (s.last, s.err.clone()) };
    let now = Instant::now();
    let locked = last.is_some_and(|l| locked_at(&l, now).is_some());
    let mut j = serde_json::json!({
        "locked": locked,
        "tc": if locked { tc_at(now).map(|(t, _)| t.to_string()) } else { None },
        "fps": last.map(|l| Base::of(l.fps, l.frame.drop_frame).label()),
        "df": last.is_some_and(|l| l.frame.drop_frame),
        "device": device, "channel": channel,
    });
    if let Some(l) = last.filter(|_| locked) { j["userBits"] = l.frame.user_bits.into(); j["reverse"] = l.frame.reverse.into(); }
    if let Some(e) = err { j["err"] = e.into(); }
    j
}

// ───────────────────────────────────────── the reader ───────────────────────────────────────────────────────────────

/// The decoder plus the map from its sample index back to time.
struct Feed { dec: LtcDecoder, sr: f64, pushed: u64 }

impl Feed {
    fn new(sr: u32) -> Feed { Feed { dec: LtcDecoder::new(sr), sr: sr as f64, pushed: 0 } }

    /// `mono` began at instant `t0`. Every word completed inside it is placed in time and published.
    fn push(&mut self, mono: &[f32], t0: Instant, sh: &Mutex<Shared>) {
        let base = self.pushed;
        self.pushed += mono.len() as u64;
        let words = self.dec.push(mono);
        if words.is_empty() { return; }
        let fps = self.dec.fps_estimate();
        let now = Instant::now();
        let mut s = sh.lock().unwrap();
        for w in words {
            let ds = (w.sample_offset as f64 - base as f64) / self.sr;   // ≤ 0 mostly: the word began chunks ago
            let start = if ds >= 0. { t0 + Duration::from_secs_f64(ds) } else { t0.checked_sub(Duration::from_secs_f64(-ds)).unwrap_or(t0) };
            let run = match s.last {
                Some(p) => {
                    let b = Base::of(fps, w.drop_frame);
                    let step = if w.reverse { -1 } else { 1 };
                    if (b.count(&tc_of(&p.frame)) + step).rem_euclid(b.day()) == b.count(&tc_of(&w)) { p.run.saturating_add(1) } else { 1 }
                }
                None => 1,
            };
            s.last = Some(Last { frame: w, start, seen: now, fps, run });
            s.err = None;
        }
    }
}

fn run(device: &str, channel: u32, stop: &AtomicBool, sh: &Mutex<Shared>) {
    if let Ok(p) = std::env::var("ARTLUX_LTC_FILE") {
        if let Err(e) = run_file(&p, channel, stop, sh) { eprintln!("artlux-engine: ltc: {e}"); sh.lock().unwrap().err = Some(e); }
        return;
    }
    // A device that is unplugged, renamed or busy is retried every 2 s: the operator plugs the cable in mid-setup.
    while !stop.load(Ordering::SeqCst) {
        match capture(device, channel, stop, sh) {
            Ok(()) => return,
            Err(e) => {
                let mut s = sh.lock().unwrap();
                if s.err.as_deref() != Some(e.as_str()) { eprintln!("artlux-engine: ltc: {e}"); }
                s.err = Some(e);
                s.last = None;
            }
        }
        for _ in 0..40 { if stop.load(Ordering::SeqCst) { return; } std::thread::sleep(Duration::from_millis(50)); }
    }
}

/// The test hook's WAV, read whole and played in real time, looped.
fn run_file(path: &str, channel: u32, stop: &AtomicBool, sh: &Mutex<Shared>) -> Result<(), String> {
    let (sr, mono) = read_wav(&std::fs::read(path).map_err(|e| format!("{path}: {e}"))?, channel)?;
    eprintln!("artlux-engine: ltc: reading {path} ({sr} Hz, {:.1} s, looped) instead of a device", mono.len() as f64 / sr as f64);
    let mut feed = Feed::new(sr);
    let chunk = (sr / 100).max(1) as usize;
    let begin = Instant::now();
    let mut at = 0usize;
    while !stop.load(Ordering::SeqCst) {
        let t0 = begin + Duration::from_secs_f64(feed.pushed as f64 / sr as f64);
        let end = t0 + Duration::from_secs_f64(chunk as f64 / sr as f64);
        // Delivered when its last sample has "arrived", as a capture packet is.
        let now = Instant::now();
        if end > now { std::thread::sleep(end - now); }
        let mut buf = Vec::with_capacity(chunk);
        while buf.len() < chunk { let n = (chunk - buf.len()).min(mono.len() - at); buf.extend_from_slice(&mono[at..at + n]); at = (at + n) % mono.len(); }
        feed.push(&buf, t0, sh);
    }
    Ok(())
}

/// RIFF WAVE, PCM 16 / 24 / 32-bit or IEEE float 32 (WAVE_FORMAT_EXTENSIBLE read through its sub-format's tag).
fn read_wav(b: &[u8], channel: u32) -> Result<(u32, Vec<f32>), String> {
    if b.len() < 12 || &b[0..4] != b"RIFF" || &b[8..12] != b"WAVE" { return Err("not a WAV file".into()); }
    let u16le = |o: usize| u16::from_le_bytes([b[o], b[o + 1]]);
    let u32le = |o: usize| u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]);
    let (mut fmt, mut data) = (None, None);
    let mut o = 12;
    while o + 8 <= b.len() {
        let (id, len) = (&b[o..o + 4], u32le(o + 4) as usize);
        let body = o + 8..(o + 8 + len).min(b.len());
        if id == b"fmt " { fmt = Some(body.clone()); } else if id == b"data" { data = Some(body.clone()); }
        o += 8 + len + (len & 1);
    }
    let (f, d) = (fmt.ok_or("WAV: no fmt chunk")?, data.ok_or("WAV: no data chunk")?);
    let mut tag = u16le(f.start);
    let (chans, sr, bits) = (u16le(f.start + 2) as usize, u32le(f.start + 4), u16le(f.start + 14) as usize);
    if tag == 0xFFFE && f.len() >= 26 { tag = u16le(f.start + 24); }
    if chans == 0 || bits % 8 != 0 || bits == 0 { return Err("WAV: bad format".into()); }
    let ch = (channel as usize).min(chans - 1);
    let (bps, frame) = (bits / 8, bits / 8 * chans);
    let pcm = &b[d];
    let mono = pcm.chunks_exact(frame).map(|fr| {
        let s = &fr[ch * bps..ch * bps + bps];
        match (tag, bits) {
            (3, 32) => f32::from_le_bytes([s[0], s[1], s[2], s[3]]),
            (1, 16) => i16::from_le_bytes([s[0], s[1]]) as f32 / 32768.0,
            (1, 24) => (i32::from_le_bytes([0, s[0], s[1], s[2]]) >> 8) as f32 / 8_388_608.0,
            (1, 32) => i32::from_le_bytes([s[0], s[1], s[2], s[3]]) as f32 / 2_147_483_648.0,
            _ => 0.0,
        }
    }).collect::<Vec<_>>();
    if !matches!((tag, bits), (3, 32) | (1, 16) | (1, 24) | (1, 32)) { return Err(format!("WAV: format {tag} / {bits}-bit not read")); }
    if mono.is_empty() { return Err("WAV: no samples".into()); }
    Ok((sr, mono))
}

// ───────────────────────────────────────── WASAPI (Windows) ─────────────────────────────────────────────────────────

/// `{"type":"ltcDevices"}`: the capture endpoints, answered from a thread of its own (an endpoint's activation can
/// take a while; the stdin thread answers pings).
pub fn list_devices_async() {
    let _ = std::thread::Builder::new().name("ltc-list".into()).spawn(|| {
        use std::io::Write;
        let list = devices().unwrap_or_else(|e| { eprintln!("artlux-engine: ltc: listing inputs: {e}"); Vec::new() });
        let line = serde_json::json!({ "type": "ltcDevices", "list": list.into_iter().map(|(n, c)| serde_json::json!({ "name": n, "channels": c })).collect::<Vec<_>>() });
        let mut o = std::io::stdout().lock();
        let _ = writeln!(o, "{line}").and_then(|_| o.flush());
    });
}

#[cfg(not(windows))]
fn devices() -> Result<Vec<(String, u32)>, String> { Ok(Vec::new()) }

#[cfg(not(windows))]
fn capture(_device: &str, _channel: u32, _stop: &AtomicBool, _sh: &Mutex<Shared>) -> Result<(), String> {
    Err("LTC input needs Windows (WASAPI) in this engine".into())
}

#[cfg(windows)]
mod wasapi {
    use windows::core::{GUID, PWSTR};
    use windows::Win32::Foundation::PROPERTYKEY;
    use windows::Win32::Media::Audio::*;
    use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
    use windows::Win32::System::Com::*;

    /// PKEY_Device_FriendlyName (functiondiscoverykeys_devpkey.h) — spelt out rather than pulling the whole
    /// FunctionDiscovery feature into the build for one constant.
    const FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0), pid: 14 };
    /// KSDATAFORMAT_SUBTYPE_IEEE_FLOAT, likewise.
    pub const SUBTYPE_FLOAT: GUID = GUID::from_u128(0x00000003_0000_0010_8000_00aa00389b71);

    pub struct Com;
    impl Com {
        pub fn init() -> Com { unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); } Com }
    }
    impl Drop for Com { fn drop(&mut self) { unsafe { CoUninitialize() } } }

    pub fn endpoints() -> windows::core::Result<Vec<(String, IMMDevice)>> {
        unsafe {
            let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let col = en.EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE)?;
            let mut v = Vec::new();
            for i in 0..col.GetCount()? {
                let d = col.Item(i)?;
                let name = d.OpenPropertyStore(STGM_READ).and_then(|ps| ps.GetValue(&FRIENDLY_NAME)).and_then(|pv| {
                    let p: PWSTR = PropVariantToStringAlloc(&pv)?;
                    let s = p.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(p.0 as _));
                    Ok(s)
                }).unwrap_or_else(|_| format!("input {i}"));
                v.push((name, d));
            }
            Ok(v)
        }
    }

    /// The shared-mode mix format: (rate, channels, sample kind).
    pub fn mix(c: &IAudioClient) -> windows::core::Result<(u32, u32, u16, bool, *mut WAVEFORMATEX)> {
        unsafe {
            let p = c.GetMixFormat()?;
            let f = *p;
            let mut float = f.wFormatTag as u32 == 3;
            if f.wFormatTag == 0xFFFE {
                let x = *(p as *const WAVEFORMATEXTENSIBLE);
                let sub = x.SubFormat;
                float = sub == SUBTYPE_FLOAT;
            }
            Ok((f.nSamplesPerSec, f.nChannels as u32, f.wBitsPerSample, float, p))
        }
    }
}

#[cfg(windows)]
fn devices() -> Result<Vec<(String, u32)>, String> {
    use windows::Win32::Media::Audio::IAudioClient;
    use windows::Win32::System::Com::{CoTaskMemFree, CLSCTX_ALL};
    let _com = wasapi::Com::init();
    let eps = wasapi::endpoints().map_err(|e| e.to_string())?;
    Ok(eps.into_iter().map(|(n, d)| {
        let ch = unsafe { d.Activate::<IAudioClient>(CLSCTX_ALL, None) }.ok()
            .and_then(|c| wasapi::mix(&c).ok().map(|(_, ch, _, _, p)| { unsafe { CoTaskMemFree(Some(p as _)) }; ch }))
            .unwrap_or(2);
        (n, ch)
    }).collect())
}

#[cfg(windows)]
fn capture(device: &str, channel: u32, stop: &AtomicBool, sh: &Mutex<Shared>) -> Result<(), String> {
    use windows::Win32::Media::Audio::*;
    use windows::Win32::System::Com::{CoTaskMemFree, CLSCTX_ALL};
    use windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};
    let _com = wasapi::Com::init();
    let e = |x: windows::core::Error| format!("{device}: {x}");
    let eps = wasapi::endpoints().map_err(|x| x.to_string())?;
    let Some((_, dev)) = eps.into_iter().find(|(n, _)| n == device) else { return Err(format!("input '{device}' not found (unplugged?)")) };
    unsafe {
        let client: IAudioClient = dev.Activate(CLSCTX_ALL, None).map_err(e)?;
        let (sr, chans, bits, float, fmt) = wasapi::mix(&client).map_err(e)?;
        // 100 ms of buffer: the poll is 5 ms, so this is slack for a stalled thread, not latency (the QPC stamp below
        // places every packet where it was captured, however late it is read).
        let r = client.Initialize(AUDCLNT_SHAREMODE_SHARED, 0, 1_000_000, 0, fmt, None);
        CoTaskMemFree(Some(fmt as _));
        r.map_err(e)?;
        let cap: IAudioCaptureClient = client.GetService().map_err(e)?;
        let ch = channel.min(chans.saturating_sub(1)) as usize;
        if !(float && bits == 32) && !(!float && (bits == 16 || bits == 32)) { return Err(format!("{device}: mix format {bits}-bit not read")); }
        client.Start().map_err(e)?;
        eprintln!("artlux-engine: ltc: reading '{device}' channel {} ({sr} Hz, {chans} ch)", ch + 1);
        let mut freq = 0i64;
        let _ = QueryPerformanceFrequency(&mut freq);
        let mut feed = Feed::new(sr);
        let mut mono = Vec::new();
        let mut out = Ok(());
        'run: while !stop.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(5));
            loop {
                let n = match cap.GetNextPacketSize() { Ok(n) => n, Err(x) => { out = Err(e(x)); break 'run; } };
                if n == 0 { break; }
                let (mut data, mut frames, mut flags, mut qpc) = (std::ptr::null_mut(), 0u32, 0u32, 0u64);
                if let Err(x) = cap.GetBuffer(&mut data, &mut frames, &mut flags, None, Some(&mut qpc)) { out = Err(e(x)); break 'run; }
                // Where the packet's first sample was captured, on Instant's own clock (QPC): now − (QPC now − its QPC).
                let mut now_qpc = 0i64;
                let _ = QueryPerformanceCounter(&mut now_qpc);
                let now = Instant::now();
                let now_hns = (now_qpc as f64 / freq.max(1) as f64) * 1e7;
                let age = ((now_hns - qpc as f64) * 1e-7).clamp(0.0, 1.0);
                let t0 = now.checked_sub(Duration::from_secs_f64(age)).unwrap_or(now);
                mono.clear();
                if flags & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32) != 0 || data.is_null() {
                    mono.resize(frames as usize, 0.0);
                } else {
                    let step = chans as usize;
                    for i in 0..frames as usize {
                        let k = i * step + ch;
                        mono.push(if float { *(data as *const f32).add(k) } else if bits == 16 { *(data as *const i16).add(k) as f32 / 32768.0 } else { *(data as *const i32).add(k) as f32 / 2_147_483_648.0 });
                    }
                }
                let _ = cap.ReleaseBuffer(frames);
                feed.push(&mono, t0, sh);
            }
        }
        let _ = client.Stop();
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_round_trip() {
        for b in [Base { fps: 25, df: false }, Base { fps: 24, df: false }, Base { fps: 30, df: false }, Base { fps: 30, df: true }] {
            for n in (0..b.day()).step_by(997).chain([0, 1, 1799, 1800, 17_981, 17_982, b.day() - 1]) {
                assert_eq!(b.count(&b.tc(n)), n, "{b:?} {n}");
            }
        }
        let df = Base { fps: 30, df: true };
        assert_eq!(df.tc(df.count(&Tc { hours: 0, minutes: 0, seconds: 59, frames: 29, drop_frame: true }) + 1).to_string(), "00:01:00;02");
        assert_eq!(df.tc(df.count(&Tc { hours: 0, minutes: 9, seconds: 59, frames: 29, drop_frame: true }) + 1).to_string(), "00:10:00;00");
        let b = Base { fps: 25, df: false };
        assert_eq!(b.tc(b.count(&Tc { hours: 23, minutes: 59, seconds: 59, frames: 24, drop_frame: false }) + 1).to_string(), "00:00:00:00");
    }

    #[test]
    fn wav_reader() {
        // 2 ch PCM16, channel 1 carries the ramp.
        let samples: Vec<i16> = (0..8).flat_map(|i| [0i16, (i * 4096) as i16]).collect();
        let mut b = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
        b.extend(16u32.to_le_bytes());
        b.extend(1u16.to_le_bytes()); b.extend(2u16.to_le_bytes()); b.extend(48000u32.to_le_bytes());
        b.extend((48000u32 * 4).to_le_bytes()); b.extend(4u16.to_le_bytes()); b.extend(16u16.to_le_bytes());
        b.extend(b"data"); b.extend(((samples.len() * 2) as u32).to_le_bytes());
        for s in &samples { b.extend(s.to_le_bytes()); }
        let (sr, m) = read_wav(&b, 1).unwrap();
        assert_eq!(sr, 48000);
        assert_eq!(m.len(), 8);
        assert!((m[1] - 0.125).abs() < 1e-6);
    }
}
