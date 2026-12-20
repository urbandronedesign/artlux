//! VP-UX UX6 — RECORD TAKE: every tracking sample of the recorded cameras, with its timecode, to a file, for post
//! (match-move, a VFX hand-off) — plans/vp-ux.md §5.3, plans/virtual-production.md §3 ("takes, file export").
//!
//! RECORDED WHERE THE SAMPLES ARE. The UI only ever sees a 30 Hz throttled copy of the pose; a take must hold every
//! packet the tracker sent (Mars: one per video frame) at the instant it ARRIVED, so it is written from the FreeD reader
//! thread itself (trackin.rs `record_take`, right after the packet is ingested and stamped with LTC) — never from the
//! report. The reader only formats a line and hands it to a channel; one writer thread owns the file (a BufWriter, so a
//! slow disk never stalls a socket read). Stopping closes the channel, the writer flushes, and the answer carries the
//! take's summary.
//!
//! THE FILE (`.vptake.jsonl`, JSON lines — plain, diffable, appendable, readable while partial):
//!   line 1   {"type":"artluxVpTake","version":1,"started":<unix ms>,"ltc":{…ltc.rs status, or null},"meta":{…host}}
//!   samples  {"cam":id,"t":s,"tc":"hh:mm:ss:ff"|null,"tcf":0..1,"raw":{pan,tilt,roll,x,y,z,zoom,focus,user},
//!             "pos":[x,y,z],"quat":[x,y,z,w]}
//!            `t` = seconds since the take started (the engine's arrival clock); `tc`/`tcf` = the LTC frame the packet
//!            arrived in and how far into it (null without a locked LTC input); `raw` = the FreeD packet as sent
//!            (degrees, millimetres, encoder counts); `pos`/`quat` = the lens entrance pupil in ArtLux world (metres,
//!            Y-up, −Z forward) — stage ∘ tracker ∘ nodal, with NO filter, delay or prediction (post wants the measured
//!            camera, not the one the wall was drawn from).
//!   last     {"type":"end","samples":n,"secs":s}   (absent if the engine stopped mid-take — every line before it stands)
//! The host's `meta` (the cameras' settings at the start: lens, sensor, stage, nodal, axes, delay) makes a take readable
//! without the project.

use crate::trackin::Packet;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::Mutex;

#[derive(Default, Clone)]
struct CamSum { n: u64, tc_in: Option<String>, tc_out: Option<String> }

struct Rec {
    tx: Sender<String>,
    writer: std::thread::JoinHandle<std::io::Result<()>>,
    path: String,
    /// The cameras recorded ([] = every tracked camera).
    cams: Vec<String>,
    /// The tracker clock at the first sample (seconds) — `t` is relative to it.
    t0: Option<f64>,
    last_t: f64,
    sums: BTreeMap<String, CamSum>,
}

static ON: AtomicBool = AtomicBool::new(false);
static REC: Mutex<Option<Rec>> = Mutex::new(None);

/// Cheap check for the reader thread: is a take running at all?
pub fn on() -> bool { ON.load(Ordering::Acquire) }

/// One sample of camera `id` (the reader thread, after ingest). `t` = the tracker's arrival clock.
pub fn sample(id: &str, t: f64, p: &Packet, pos: [f64; 3], quat: [f64; 4], tc: Option<(crate::ltc::Tc, f64)>) {
    let mut g = REC.lock().unwrap();
    let Some(r) = g.as_mut() else { return };
    if !r.cams.is_empty() && !r.cams.iter().any(|c| c == id) { return; }
    let t0 = *r.t0.get_or_insert(t);
    let rt = t - t0;
    r.last_t = r.last_t.max(rt);
    let tcs = tc.map(|(c, _)| c.to_string());
    let s = r.sums.entry(id.to_string()).or_default();
    s.n += 1;
    if s.tc_in.is_none() { s.tc_in = tcs.clone(); }
    if tcs.is_some() { s.tc_out = tcs.clone(); }
    let r6 = |x: f64| (x * 1e6).round() / 1e6;
    let line = json!({
        "cam": id, "t": r6(rt), "tc": tcs, "tcf": tc.map(|(_, f)| r6(f)),
        "raw": { "pan": p.pan, "tilt": p.tilt, "roll": p.roll, "x": p.x, "y": p.y, "z": p.z, "zoom": p.zoom, "focus": p.focus, "user": p.user },
        "pos": pos.map(r6), "quat": quat.map(|x| (x * 1e9).round() / 1e9),
    });
    let _ = r.tx.send(line.to_string());
}

fn summary(r: &Rec) -> Value {
    let samples: u64 = r.sums.values().map(|s| s.n).sum();
    json!({
        "path": r.path, "samples": samples, "secs": (r.last_t * 1000.).round() / 1000.,
        "cams": r.sums.iter().map(|(k, s)| (k.clone(), json!({ "samples": s.n, "tcIn": s.tc_in, "tcOut": s.tc_out }))).collect::<serde_json::Map<_, _>>(),
    })
}

/// The live state for the pose report (`take` in vpPose): null while not recording.
pub fn status_json() -> Value {
    let g = REC.lock().unwrap();
    match g.as_ref() { Some(r) => summary(r), None => Value::Null }
}

/// `{"type":"vpTake","op":"start","path":…,"cams":[…],"meta":{…}}` / `{"type":"vpTake","op":"stop"}` → the one answer
/// line, `{"type":"vpTake","op":…,"ok":…,(why | summary)}`.
pub fn message(v: &Value) -> String {
    let op = v["op"].as_str().unwrap_or("");
    let answer = match op {
        "start" => start(v),
        "stop" => stop(),
        _ => Err(format!("unknown take op \"{op}\"")),
    };
    let mut out = match answer { Ok(s) => { let mut o = s; o["ok"] = json!(true); o } Err(why) => json!({ "ok": false, "why": why }) };
    out["type"] = json!("vpTake");
    out["op"] = json!(op);
    out.to_string()
}

fn start(v: &Value) -> Result<Value, String> {
    let mut g = REC.lock().unwrap();
    if let Some(r) = g.as_ref() { return Err(format!("a take is already recording ({})", r.path)); }
    let path = v["path"].as_str().filter(|p| !p.is_empty()).ok_or("no file to record into")?.to_string();
    if let Some(dir) = std::path::Path::new(&path).parent() { std::fs::create_dir_all(dir).map_err(|e| format!("cannot make {}: {e}", dir.display()))?; }
    let file = std::fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(|e| format!("cannot create {path}: {e}"))?;
    let cams: Vec<String> = v["cams"].as_array().into_iter().flatten().filter_map(|c| c.as_str().map(str::to_string)).collect();
    let started = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
    let header = json!({ "type": "artluxVpTake", "version": 1, "started": started, "cams": cams,
        "ltc": crate::ltc::status_json(), "meta": v["meta"].clone() }).to_string();
    let (tx, rx) = channel::<String>();
    let writer = std::thread::Builder::new().name("vp-take".into()).spawn(move || -> std::io::Result<()> {
        let mut w = std::io::BufWriter::with_capacity(1 << 16, file);
        writeln!(w, "{header}")?;
        // Until the sender is dropped (stop): every line, in the reader's order.
        for line in rx { writeln!(w, "{line}")?; }
        w.flush()
    }).map_err(|e| format!("no writer thread: {e}"))?;
    *g = Some(Rec { tx, writer, path: path.clone(), cams, t0: None, last_t: 0., sums: BTreeMap::new() });
    // VP-K K7-2: a green-screen Stage's take also records its key's plate + matte beside the file (vprec.rs).
    #[cfg(windows)]
    if let Some(s) = v["record"]["surface"].as_str().filter(|s| !s.is_empty()) { crate::vprec::arm(s, &path); }
    ON.store(true, Ordering::Release);
    eprintln!("artlux-engine: VP take recording to {path}");
    Ok(json!({ "path": path }))
}

fn stop() -> Result<Value, String> {
    let r = { let mut g = REC.lock().unwrap(); ON.store(false, Ordering::Release); g.take() };
    let Some(r) = r else { return Err("no take is recording".into()) };
    #[allow(unused_mut)]
    let mut sum = summary(&r);
    #[cfg(windows)]
    { let p = crate::vprec::finish(); if !p.is_null() { sum["plate"] = p; } }
    let Rec { tx, writer, path, .. } = r;
    // The end line goes through the same channel, after every sample already queued; then the channel closes.
    let _ = tx.send(json!({ "type": "end", "samples": sum["samples"], "secs": sum["secs"] }).to_string());
    drop(tx);
    match writer.join() {
        Ok(Ok(())) => { eprintln!("artlux-engine: VP take saved: {path} ({} samples, {} s)", sum["samples"], sum["secs"]); Ok(sum) }
        Ok(Err(e)) => Err(format!("writing {path} failed: {e}")),
        Err(_) => Err(format!("the writer of {path} crashed")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_take_writes_header_samples_and_end_and_refuses_a_second_start() {
        let dir = std::env::temp_dir().join(format!("artlux-vptake-{}", std::process::id()));
        let path = dir.join("t.vptake.jsonl");
        let _ = std::fs::remove_file(&path);
        let a: Value = serde_json::from_str(&message(&json!({ "op": "start", "path": path.to_string_lossy(), "cams": ["c1"], "meta": { "k": 1 } }))).unwrap();
        assert_eq!(a["ok"], true, "{a}");
        let b: Value = serde_json::from_str(&message(&json!({ "op": "start", "path": path.to_string_lossy() }))).unwrap();
        assert_eq!(b["ok"], false);
        let p = Packet { camera: 1, pan: 10., tilt: -2., roll: 0.5, x: 1000., y: 0., z: 1500., zoom: 7, focus: 9, user: 0, ok: true };
        sample("c1", 100.0, &p, [1., 1.5, 0.], [0., 0., 0., 1.], None);
        sample("other", 100.01, &p, [0.; 3], [0., 0., 0., 1.], None);   // not a recorded camera
        sample("c1", 100.02, &p, [1., 1.5, 0.], [0., 0., 0., 1.], None);
        let s: Value = serde_json::from_str(&message(&json!({ "op": "stop" }))).unwrap();
        assert_eq!(s["ok"], true, "{s}");
        assert_eq!(s["samples"], 2);
        assert!((s["secs"].as_f64().unwrap() - 0.02).abs() < 1e-9);
        let text = std::fs::read_to_string(&path).unwrap();
        let lines: Vec<Value> = text.lines().map(|l| serde_json::from_str(l).unwrap()).collect();
        assert_eq!(lines.len(), 4);
        assert_eq!(lines[0]["type"], "artluxVpTake");
        assert_eq!(lines[0]["meta"]["k"], 1);
        assert_eq!(lines[1]["t"], 0.0);
        assert_eq!(lines[2]["raw"]["pan"], 10.0);
        assert_eq!(lines[3]["type"], "end");
        let n: Value = serde_json::from_str(&message(&json!({ "op": "stop" }))).unwrap();
        assert_eq!(n["ok"], false);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
