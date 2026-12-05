//! VP-K K1 (plans/vp-keyer.md) — THE CAMERA'S PICTURE IN THE ENGINE: a live 10-bit 4:2:2 input (v210), from
//!   - a DeckLink SDI input (sdi.rs — the studio path),
//!   - a RECORDED PLATE (a file played as if it were live, at its own rate, looping): the K0 footage, so the keyer can be
//!     built and judged without the studio. A `.v210plate` (this file's raw format, below) is read directly; any other
//!     file (ProRes, DNxHR…) is decoded by an `ffmpeg` child process into the same v210 frames (ffmpeg must be on PATH
//!     or named by ARTLUX_FFMPEG — a development tool, never shipped),
//!   - a TEST PATTERN generated here (bars, a ramp, a moving box, a running timecode), so the whole path is testable on
//!     any machine.
//!
//! Every input runs on its OWN thread and only ever replaces the LATEST frame (the render thread takes the newest, as
//! with cameras and NDI: a slow tick drops frames, it never queues them). Each frame carries its TIMECODE: RP188 from
//! the SDI, the file's start timecode + its frame number, the pattern's own count.
//!
//! STATUS: every open input publishes a line here (state, format, rate, timecode, frames, drops); trackin.rs's 30 Hz
//! `vpPose` report carries them to the app (`plates`), as it carries the LTC status.
//!
//! `.v210plate`: a JSON header line, `{"type":"artluxPlate","version":1,"w":…,"h":…,"fps":[num,den],"tc":"hh:mm:ss:ff"}`,
//! padded with spaces to 4096 bytes (the last byte a newline), then frames of `v210::stride(w) × h` bytes, back to back.

use std::collections::BTreeMap;
use std::io::{Read, Seek, SeekFrom};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::v210::{self, Ycc};

/// Where the picture comes from (the surface content's `sdi`, parsed). Compared whole: a change reopens the input.
#[derive(Clone, Debug, PartialEq)]
pub enum Spec {
    Pattern { w: u32, h: u32, fps: (u32, u32) },
    File { path: String, looping: bool },
    DeckLink { device: String },
}

impl Spec {
    /// From a surface content's `sdi` object: `{input:"pattern"|"file"|"decklink", path, loop, device, w, h, fps}`.
    pub fn from_json(c: &Value) -> Spec {
        match c["input"].as_str().unwrap_or("pattern") {
            "file" => Spec::File { path: c["path"].as_str().unwrap_or_default().to_string(), looping: c["loop"].as_bool().unwrap_or(true) },
            "decklink" => Spec::DeckLink { device: c["device"].as_str().unwrap_or_default().to_string() },
            _ => Spec::Pattern {
                w: c["w"].as_u64().unwrap_or(1920).clamp(48, 4096) as u32,
                h: c["h"].as_u64().unwrap_or(1080).clamp(2, 2160) as u32,
                fps: (c["fps"].as_u64().unwrap_or(50).clamp(1, 120) as u32, 1),
            },
        }
    }
    fn key(&self) -> String {
        match self { Spec::Pattern { .. } => "pattern".into(), Spec::File { path, .. } => format!("file:{path}"), Spec::DeckLink { device } => format!("decklink:{device}") }
    }
}

/// One frame of v210 and what came with it.
#[derive(Clone)]
pub struct Frame {
    pub seq: u64,
    pub w: u32,
    pub h: u32,
    pub data: Arc<Vec<u8>>,
    /// The timecode of this frame ("hh:mm:ss:ff", `;` before the frames when drop-frame), when the source has one.
    pub tc: Option<String>,
}

/// What an input thread shares with the render thread and the status line.
#[derive(Default)]
pub struct Slot {
    pub latest: Mutex<Option<Frame>>,
    pub stop: AtomicBool,
}

impl Slot {
    /// Hand over a new frame (the input thread). The sequence number counts every frame handed over.
    pub fn put(&self, w: u32, h: u32, data: Vec<u8>, tc: Option<String>) -> u64 {
        let mut l = self.latest.lock().unwrap();
        let seq = l.as_ref().map_or(1, |f| f.seq + 1);
        *l = Some(Frame { seq, w, h, data: Arc::new(data), tc });
        seq
    }
    /// Publish this input's status line — never after it was closed (checked under the status lock, which the close
    /// also takes: a thread finishing its last frame cannot put back a line the close just removed).
    pub fn publish(&self, key: &str, v: Value) {
        let mut st = STATUS.lock().unwrap();
        if !self.stop.load(Ordering::SeqCst) { st.insert(key.to_string(), v); }
    }
}

/// An open input: dropping it stops its thread (never joined — a stuck read must not hold a document change).
pub struct PlateIn { pub spec: Spec, slot: Arc<Slot>, key: String }

impl Drop for PlateIn {
    fn drop(&mut self) { self.slot.stop.store(true, Ordering::SeqCst); forget(&self.key); }
}

impl PlateIn {
    /// Open `spec` for surface `sid` on its own thread. An input that cannot run says why in its status line, and the
    /// surface stays black — a show never fails to load because a capture card is unplugged.
    pub fn open(sid: &str, spec: &Spec) -> PlateIn {
        let slot: Arc<Slot> = Default::default();
        let key = format!("{sid}|{}", spec.key());
        set(&key, json!({ "surface": sid, "input": spec.key(), "state": "starting" }));
        let (s, k, sp, id) = (slot.clone(), key.clone(), spec.clone(), sid.to_string());
        let _ = std::thread::Builder::new().name(format!("plate:{sid}")).spawn(move || {
            let r = match &sp {
                Spec::Pattern { w, h, fps } => pattern(&s, &k, &id, *w, *h, *fps),
                Spec::File { path, looping } => file(&s, &k, &id, path, *looping),
                Spec::DeckLink { device } => decklink(&s, &k, &id, device),
            };
            if let Err(e) = r {
                eprintln!("artlux-engine: plate {id}: {e}");
                s.publish(&k, json!({ "surface": id, "input": sp.key(), "state": "error", "err": e }));
            }
        });
        PlateIn { spec: spec.clone(), slot, key }
    }

    /// The newest frame, if any (cheap: the bytes are shared).
    pub fn latest(&self) -> Option<Frame> { self.slot.latest.lock().unwrap().clone() }
}

// ───────────────────────────────────────── status ─────────────────────────────────────────────────────────────────

static STATUS: Mutex<BTreeMap<String, Value>> = Mutex::new(BTreeMap::new());

pub fn set(key: &str, v: Value) { STATUS.lock().unwrap().insert(key.to_string(), v); }
fn forget(key: &str) { STATUS.lock().unwrap().remove(key); }
/// Any input open (the tracker's report runs while one is, even with no tracked camera).
pub fn on() -> bool { !STATUS.lock().unwrap().is_empty() }
/// Every open input's line, for the report — each with its `id` ("<surface>|<input key>": the app matches an editor's
/// input by the part after the bar, the key spelled as Spec::key spells it).
pub fn status_json() -> Value {
    Value::Array(STATUS.lock().unwrap().iter().map(|(k, v)| { let mut v = v.clone(); v["id"] = k.clone().into(); v }).collect())
}

/// VP-K K7-2: the frame rate an input of surface `sid` reports (its running line), if it is delivering.
pub fn fps_of(sid: &str) -> Option<f64> {
    let pre = format!("{sid}|");
    STATUS.lock().unwrap().iter().find(|(k, _)| k.starts_with(&pre)).and_then(|(_, v)| v["fps"].as_f64())
}

/// The running line of an input that is delivering: its format, rate, timecode, frames and drops.
pub fn running(sid: &str, input: &str, w: u32, h: u32, fps: (u32, u32), tc: &Option<String>, frames: u64, dropped: u64, extra: Value) -> Value {
    let mut j = json!({ "surface": sid, "input": input, "state": "ok", "w": w, "h": h, "fps": fps.0 as f64 / fps.1.max(1) as f64,
        "format": "10-bit 4:2:2", "tc": tc, "frames": frames, "dropped": dropped });
    if let (Some(o), Value::Object(e)) = (j.as_object_mut(), extra) { o.extend(e); }
    j
}

/// `{"type":"plateDevices"}` → one `plateDevices` line, from its own thread (enumerating DeckLinks and asking ffmpeg for
/// its version take a moment): the DeckLinks that can capture, and whether camera files (ProRes…) can be played.
pub fn list_devices_async() {
    let _ = std::thread::Builder::new().name("plate-list".into()).spawn(|| {
        use std::io::Write;
        #[cfg(windows)]
        let deck = crate::sdi::list();
        #[cfg(not(windows))]
        let deck = json!({ "devices": [], "why": "DeckLink input is Windows only in this build" });
        let ffmpeg = std::process::Command::new(ffmpeg_exe("ffmpeg")).arg("-version").stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null())
            .status().is_ok_and(|s| s.success());
        let line = json!({ "type": "plateDevices", "decklink": deck["devices"], "decklinkOut": deck["outputs"], "decklinkWhy": deck["why"], "ffmpeg": ffmpeg });
        let mut o = std::io::stdout().lock();
        let _ = writeln!(o, "{line}").and_then(|_| o.flush());
    });
}

// ───────────────────────────────────────── timecode ───────────────────────────────────────────────────────────────

/// The timecode counting base of a frame rate: 24 / 25 / 30 — a higher rate is divided by the smallest whole number
/// that brings it to 30 or under (50p counts 25 per second, two frames to each timecode frame; 100p four; 120p four at
/// 30) — what SDI's RP188 and LTC do above 30 fps.
pub fn tc_base(fps: (u32, u32)) -> u32 {
    let r = fps.0 as f64 / fps.1.max(1) as f64;
    let k = (r / 30.5).ceil().max(1.0);
    (r / k).round().clamp(1.0, 30.0) as u32
}
/// "hh:mm:ss:ff" → frames since midnight at `base` (non-drop).
pub fn tc_frames(tc: &str, base: u32) -> Option<u64> {
    let p: Vec<u64> = tc.split([':', ';', '.']).map(|x| x.parse().ok()).collect::<Option<Vec<_>>>()?;
    if p.len() != 4 { return None; }
    Some(((p[0] * 60 + p[1]) * 60 + p[2]) * base as u64 + p[3])
}
/// Frames since midnight at `base` → "hh:mm:ss:ff" (wrapping at 24 h).
pub fn tc_string(n: u64, base: u32) -> String {
    let b = base.max(1) as u64;
    let n = n % (24 * 3600 * b);
    format!("{:02}:{:02}:{:02}:{:02}", n / (3600 * b), (n / (60 * b)) % 60, (n / b) % 60, n % b)
}
/// The timecode of frame `i` of a source that starts at `start` and runs at `fps`.
pub fn tc_at(start: u64, i: u64, fps: (u32, u32)) -> String {
    let b = tc_base(fps);
    let per = ((fps.0 as f64 / fps.1.max(1) as f64) / b as f64).round().max(1.0) as u64;   // 2 at 50p / 60p
    tc_string(start + i / per, b)
}

// ───────────────────────────────────────── pacing ─────────────────────────────────────────────────────────────────

/// Sleep until frame `i`'s time (from `t0`, at `fps`); a source that fell behind by more than a frame re-anchors
/// instead of rushing frames out (and counts the skipped frames as dropped).
fn pace(t0: &mut Instant, i: &mut u64, fps: (u32, u32), dropped: &mut u64) {
    let period = Duration::from_secs_f64(fps.1.max(1) as f64 / fps.0.max(1) as f64);
    let due = *t0 + period * (*i as u32);
    let now = Instant::now();
    if due > now { std::thread::sleep(due - now); }
    else if now - due > period * 2 { let behind = ((now - due).as_secs_f64() / period.as_secs_f64()) as u64; *dropped += behind; *t0 = now; *i = 0; }
}

// ───────────────────────────────────────── the test pattern ───────────────────────────────────────────────────────

/// The pattern's bars: 100 % white, yellow, cyan, green, magenta, red, blue, black.
pub const BARS: [[f32; 3]; 8] = [[1.0, 1.0, 1.0], [1.0, 1.0, 0.0], [0.0, 1.0, 1.0], [0.0, 1.0, 0.0], [1.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 0.0, 0.0]];

/// The test pattern: 100 % bars over the top two thirds, a grey ramp below, and a 96 px box moving back and forth
/// across the bars (rows h/3 ± 48): an edge every frame to see, colours a test can check, frame `n` of it.
pub struct Pattern { w: u32, h: u32, base: Vec<u8>, box_rows: Vec<u8>, bw: u32, bh: u32 }

impl Pattern {
    pub fn new(w: u32, h: u32) -> Pattern {
        let px: Vec<Ycc> = (0..h).flat_map(|y| (0..w).map(move |x| (x, y))).map(|(x, y)| {
            if y < h * 2 / 3 { v210::ycc_of(BARS[((x * 8) / w).min(7) as usize]) } else { let g = x as f32 / (w - 1).max(1) as f32; v210::ycc_of([g, g, g]) }
        }).collect();
        // The box: 75 % magenta-ish, aligned to the 6-pixel groups so it is written straight into the words.
        let (bw, bh) = (96u32.min(w / 6 * 6), 96u32.min(h));
        Pattern { w, h, base: v210::pack(w, h, &px), box_rows: v210::pack(bw, bh, &vec![v210::ycc_of([0.75, 0.10, 0.60]); (bw * bh) as usize]), bw, bh }
    }
    pub fn frame(&self, n: u64) -> Vec<u8> {
        let (w, h, bw, bh) = (self.w, self.h, self.bw, self.bh);
        let (st, bst, bytes) = (v210::stride(w), v210::stride(bw), (bw as usize / 6) * 16);
        let mut f = self.base.clone();
        let travel = ((w - bw) / 6).max(1) as u64;   // positions, in 6-pixel groups
        let m = n % (2 * travel);
        let gx = if m < travel { m } else { 2 * travel - 1 - m } as usize;   // back and forth
        let y0 = (h / 3).saturating_sub(bh / 2) as usize;
        for r in 0..bh as usize {
            let at = (y0 + r) * st + gx * 16;
            f[at..at + bytes].copy_from_slice(&self.box_rows[r * bst..r * bst + bytes]);
        }
        f
    }
}

fn pattern(s: &Slot, key: &str, sid: &str, w: u32, h: u32, fps: (u32, u32)) -> Result<(), String> {
    let p = Pattern::new(w, h);
    let start = tc_frames("10:00:00:00", tc_base(fps)).unwrap();
    let (mut t0, mut i, mut n, mut dropped) = (Instant::now(), 0u64, 0u64, 0u64);
    while !s.stop.load(Ordering::SeqCst) {
        pace(&mut t0, &mut i, fps, &mut dropped);
        let tc = Some(tc_at(start, n, fps));
        s.put(w, h, p.frame(n), tc.clone());
        n += 1; i += 1;
        { s.publish(key, running(sid, "pattern", w, h, fps, &tc, n, dropped, json!({}))); }
    }
    Ok(())
}

// ───────────────────────────────────────── a recorded plate ───────────────────────────────────────────────────────

/// The header of a `.v210plate`.
#[derive(Debug, PartialEq)]
pub struct PlateHeader { pub w: u32, pub h: u32, pub fps: (u32, u32), pub tc: String }

pub const HEADER_BYTES: usize = 4096;

pub fn write_header(h: &PlateHeader) -> Vec<u8> {
    let mut s = json!({ "type": "artluxPlate", "version": 1, "w": h.w, "h": h.h, "fps": [h.fps.0, h.fps.1], "tc": h.tc }).to_string().into_bytes();
    s.resize(HEADER_BYTES - 1, b' ');
    s.push(b'\n');
    s
}

pub fn read_header(b: &[u8]) -> Result<PlateHeader, String> {
    let line = b.split(|c| *c == b'\n').next().ok_or("empty file")?;
    let v: Value = serde_json::from_slice(line.trim_ascii_end()).map_err(|e| format!("not a .v210plate header: {e}"))?;
    if v["type"] != "artluxPlate" { return Err("not a .v210plate (no artluxPlate header)".into()); }
    let n = |k: &str| v[k].as_u64().map(|x| x as u32).ok_or(format!("header has no {k}"));
    let fps = (v["fps"][0].as_u64().unwrap_or(25) as u32, v["fps"][1].as_u64().unwrap_or(1).max(1) as u32);
    Ok(PlateHeader { w: n("w")?, h: n("h")?, fps, tc: v["tc"].as_str().unwrap_or("00:00:00:00").to_string() })
}

fn file(s: &Slot, key: &str, sid: &str, path: &str, looping: bool) -> Result<(), String> {
    if path.is_empty() { return Err("no plate file chosen".into()); }
    if path.to_ascii_lowercase().ends_with(".v210plate") { raw_file(s, key, sid, path, looping) } else { ffmpeg_file(s, key, sid, path, looping) }
}

fn raw_file(s: &Slot, key: &str, sid: &str, path: &str, looping: bool) -> Result<(), String> {
    let mut f = std::fs::File::open(path).map_err(|e| format!("{path}: {e}"))?;
    let mut head = vec![0u8; HEADER_BYTES];
    f.read_exact(&mut head).map_err(|e| format!("{path}: {e}"))?;
    let hd = read_header(&head)?;
    let size = v210::stride(hd.w) * hd.h as usize;
    let total = (f.metadata().map(|m| m.len()).unwrap_or(0) as usize).saturating_sub(HEADER_BYTES) / size.max(1);
    if total == 0 { return Err(format!("{path}: no complete frame after the header")); }
    let start = tc_frames(&hd.tc, tc_base(hd.fps)).unwrap_or(0);
    let (mut t0, mut i, mut n, mut dropped, mut k) = (Instant::now(), 0u64, 0u64, 0u64, 0usize);
    while !s.stop.load(Ordering::SeqCst) {
        if k == total {
            if !looping { s.publish(key, json!({ "surface": sid, "input": "file", "state": "ended", "frames": n })); std::thread::sleep(Duration::from_millis(100)); continue; }
            k = 0;
        }
        f.seek(SeekFrom::Start((HEADER_BYTES + k * size) as u64)).map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; size];
        f.read_exact(&mut buf).map_err(|e| format!("{path}: frame {k}: {e}"))?;
        pace(&mut t0, &mut i, hd.fps, &mut dropped);
        // The FILE's timecode: its start + this frame's place in it (a loop starts again at the start).
        let tc = Some(tc_at(start, k as u64, hd.fps));
        s.put(hd.w, hd.h, buf, tc.clone());
        n += 1; i += 1; k += 1;
        { s.publish(key, running(sid, "file", hd.w, hd.h, hd.fps, &tc, n, dropped, json!({ "frameOf": [k, total] }))); }
    }
    Ok(())
}

/// The ffmpeg to use: ARTLUX_FFMPEG, else `ffmpeg` on PATH.
fn ffmpeg_exe(name: &str) -> String {
    let base = std::env::var("ARTLUX_FFMPEG").ok().filter(|p| !p.is_empty());
    match (base, name) {
        (Some(p), "ffmpeg") => p,
        (Some(p), other) => std::path::Path::new(&p).with_file_name(format!("{other}{}", if cfg!(windows) { ".exe" } else { "" })).to_string_lossy().into_owned(),
        (None, n) => n.to_string(),
    }
}

/// A camera file (ProRes, DNxHR, …) decoded by ffmpeg into v210 on a pipe: its size, rate and start timecode from
/// ffprobe; paced here (the pipe's back-pressure holds ffmpeg to our rate); looping by restarting it.
fn ffmpeg_file(s: &Slot, key: &str, sid: &str, path: &str, looping: bool) -> Result<(), String> {
    use std::process::{Command, Stdio};
    let probe = Command::new(ffmpeg_exe("ffprobe"))
        .args(["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate:stream_tags=timecode:format_tags=timecode", "-of", "json", path])
        .stdin(Stdio::null()).output().map_err(|e| format!("this file needs ffmpeg (ffprobe: {e}) — install it, or set ARTLUX_FFMPEG"))?;
    if !probe.status.success() { return Err(format!("ffprobe could not read {path}: {}", String::from_utf8_lossy(&probe.stderr).trim())); }
    let v: Value = serde_json::from_slice(&probe.stdout).map_err(|e| format!("ffprobe: {e}"))?;
    let st = &v["streams"][0];
    let (w, h) = (st["width"].as_u64().ok_or("ffprobe: no video stream")? as u32, st["height"].as_u64().ok_or("ffprobe: no size")? as u32);
    let fps = st["r_frame_rate"].as_str().and_then(|r| { let (a, b) = r.split_once('/')?; Some((a.parse().ok()?, b.parse().ok()?)) }).unwrap_or((25, 1));
    let tc0 = st["tags"]["timecode"].as_str().or(v["format"]["tags"]["timecode"].as_str()).unwrap_or("00:00:00:00").to_string();
    let start = tc_frames(&tc0, tc_base(fps)).unwrap_or(0);
    let size = v210::stride(w) * h as usize;
    let (mut t0, mut i, mut n, mut dropped) = (Instant::now(), 0u64, 0u64, 0u64);
    loop {
        let mut child = Command::new(ffmpeg_exe("ffmpeg"))
            .args(["-v", "error", "-nostdin", "-i", path, "-map", "0:v:0", "-c:v", "v210", "-f", "rawvideo", "-"])
            .stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| format!("this file needs ffmpeg ({e}) — install it, or set ARTLUX_FFMPEG"))?;
        let mut out = child.stdout.take().unwrap();
        let mut k = 0u64;
        loop {
            if s.stop.load(Ordering::SeqCst) { let _ = child.kill(); return Ok(()); }
            let mut buf = vec![0u8; size];
            if out.read_exact(&mut buf).is_err() { break; }
            pace(&mut t0, &mut i, fps, &mut dropped);
            let tc = Some(tc_at(start, k, fps));
            s.put(w, h, buf, tc.clone());
            n += 1; i += 1; k += 1;
            { s.publish(key, running(sid, "file", w, h, fps, &tc, n, dropped, json!({ "decoder": "ffmpeg" }))); }
        }
        let _ = child.kill();
        let _ = child.wait();
        if k == 0 { return Err(format!("ffmpeg produced no frame from {path}")); }
        if !looping {
            s.publish(key, json!({ "surface": sid, "input": "file", "state": "ended", "frames": n }));
            while !s.stop.load(Ordering::SeqCst) { std::thread::sleep(Duration::from_millis(100)); }
            return Ok(());
        }
    }
}

// ───────────────────────────────────────── DeckLink ───────────────────────────────────────────────────────────────

#[cfg(windows)]
fn decklink(s: &Arc<Slot>, key: &str, sid: &str, device: &str) -> Result<(), String> { crate::sdi::capture(s, key, sid, device) }
#[cfg(not(windows))]
fn decklink(_: &Arc<Slot>, _: &str, _: &str, _: &str) -> Result<(), String> { Err("DeckLink input is Windows only in this build".into()) }

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timecode_counts_at_the_base_rate() {
        assert_eq!(tc_base((25, 1)), 25);
        assert_eq!(tc_base((50, 1)), 25);
        assert_eq!(tc_base((60000, 1001)), 30);
        assert_eq!(tc_base((24000, 1001)), 24);
        assert_eq!(tc_base((100, 1)), 25);
        assert_eq!(tc_base((120, 1)), 30);
        assert_eq!(tc_base((30000, 1001)), 30);
        let s = tc_frames("10:00:00:00", 25).unwrap();
        assert_eq!(tc_at(s, 0, (50, 1)), "10:00:00:00");
        assert_eq!(tc_at(s, 1, (50, 1)), "10:00:00:00", "two 50p frames per timecode frame");
        assert_eq!(tc_at(s, 2, (50, 1)), "10:00:00:01");
        assert_eq!(tc_at(s, 50, (50, 1)), "10:00:01:00");
        assert_eq!(tc_at(s, 25, (25, 1)), "10:00:01:00");
        assert_eq!(tc_string(24 * 3600 * 25, 25), "00:00:00:00", "wraps at midnight");
    }

    #[test]
    fn the_pattern_is_bars_a_ramp_and_a_box() {
        let (w, h) = (480u32, 270u32);
        let p = Pattern::new(w, h);
        for n in [0u64, 7, 200] {
            let f = p.frame(n);
            assert_eq!(f.len(), v210::stride(w) * h as usize);
            let rgb = v210::decode_rgba8(&f, w, h);
            let at = |x: u32, y: u32| { let i = ((y * w + x) * 4) as usize; [rgb[i], rgb[i + 1], rgb[i + 2]] };
            for (i, c) in BARS.iter().enumerate() {
                let got = at(i as u32 * 60 + 30, 162);   // a bar's centre, below the box
                let want = c.map(|v| (v * 255.0) as u8);
                for k in 0..3 { assert!((got[k] as i32 - want[k] as i32).abs() <= 1, "frame {n} bar {i}: {got:?} vs {want:?}"); }
            }
        }
    }

    #[test]
    fn the_gpu_decodes_the_pattern() {
        let Ok(gpu) = crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }) else { return };
        let (w, h) = (480u32, 270u32);
        let f = Pattern::new(w, h).frame(3);
        let want = v210::decode_rgba8(&f, w, h);
        let tex = v210::GpuV210::new(&gpu).decode(&gpu, &f, w, h).unwrap();
        let got = crate::read_texture_rgba(&gpu, &tex, w, h);
        let bad = (0..want.len()).filter(|&i| (got[i] as i32 - want[i] as i32).abs() > 1).count();
        let first = (0..want.len()).find(|&i| (got[i] as i32 - want[i] as i32).abs() > 1);
        assert_eq!(bad, 0, "first bad byte {first:?} (pixel {:?})", first.map(|i| ((i / 4) as u32 % w, (i / 4) as u32 / w)));
    }

    #[test]
    fn plate_header_round_trips() {
        let h = PlateHeader { w: 1920, h: 1080, fps: (50, 1), tc: "10:00:01:12".into() };
        let b = write_header(&h);
        assert_eq!(b.len(), HEADER_BYTES);
        assert_eq!(read_header(&b).unwrap(), h);
        assert!(read_header(b"{\"type\":\"other\"}\n").is_err());
    }

    #[test]
    fn a_raw_plate_plays_with_its_timecode() {
        let dir = std::env::temp_dir().join(format!("artlux-plate-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("t.v210plate");
        let (w, h) = (48u32, 4u32);
        let mut bytes = write_header(&PlateHeader { w, h, fps: (50, 1), tc: "01:00:00:00".into() });
        for k in 0..3 { bytes.extend(v210::pack(w, h, &vec![v210::ycc_of([k as f32 / 2.0; 3]); (w * h) as usize])); }
        std::fs::write(&path, &bytes).unwrap();
        let p = PlateIn::open("s1", &Spec::File { path: path.to_string_lossy().into(), looping: true });
        let t = Instant::now();
        let mut seen = std::collections::BTreeSet::new();
        while t.elapsed() < Duration::from_secs(2) && seen.len() < 3 {
            if let Some(f) = p.latest() { seen.insert(f.tc.clone().unwrap()); assert_eq!((f.w, f.h, f.data.len()), (w, h, v210::stride(w) * h as usize)); }
            std::thread::sleep(Duration::from_millis(3));
        }
        // 50p counts 25 a second: frames 0,1 → :00, frame 2 → :01. The loop starts again at the file's start.
        assert!(seen.contains("01:00:00:00") && seen.contains("01:00:00:01"), "{seen:?}");
        assert!(status_json().as_array().unwrap().iter().any(|l| l["surface"] == "s1" && (l["state"] == "ok" || l["state"] == "starting")));
        drop(p);
        assert!(!status_json().as_array().unwrap().iter().any(|l| l["surface"] == "s1"), "a closed input leaves the status");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
