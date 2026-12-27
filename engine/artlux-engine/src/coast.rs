//! COASTING — the engine keeps drawing while the APP's frame loop pauses (2026-12-21, owner: "do 3").
//!
//! The engine is ticked by the editor's frame loop (requestAnimationFrame → main → `tick`). Anything that holds the
//! editor's page or Chromium's GPU process for a few frames held the WIRE with it: the first visit to a 3D view with a
//! 1 M-splat scan paused the editor ~0.6 s in pieces (three's material build, the scan's arrays, Chromium compiling
//! shaders and uploading buffers — measured, the vp-truck replay), and every LED and projector stalled for exactly as
//! long. The engine already draws at its OWN clock (transport.rs: lanes, lights, composites); what it lacked was a tick.
//!
//! So when no tick has come for two of its intervals, the render thread draws the LAST REAL tick again with its TIMES
//! advanced — each at the rate it moved between the last two real ticks (a film's surface clock, the playhead, a clip's
//! time; a paused one moves at 0). What the app alone knows and cannot be predicted (live light values, rasters, blobs)
//! holds at its last value, as the app's own canvas would. A jump between the last two ticks (a seek) is not a rate: it
//! holds. Never during a bake (the bake owns the clock), never past COAST_MAX (an app that stopped for that long is not
//! pausing — main's own checks decide what happens then).
//!
//! A host whose own pages show the same moment beside the wall (runtime.rs `films_wait`) gets the FILMS held instead: it
//! names a film's time with each image, and that time stands while its page does. Played on here, the wall was an image
//! ahead of the page, and the next tick sent the decoder back for it: wall and lights stood 20–46 ms for each pause.

use serde_json::Value;
use std::time::{Duration, Instant};

/// The longest the engine draws on its own after the last real tick.
pub const COAST_MAX: Duration = Duration::from_secs(5);

/// How long to wait for a tick before drawing one ourselves: two of the app's tick intervals, at least 34 ms (two 60 Hz
/// frames — the ordinary jitter of a 60 Hz loop never coasts), at most 100 ms.
pub fn wait_for(tick_dt: f64) -> Duration { Duration::from_secs_f64((2.0 * tick_dt).clamp(0.034, 0.1)) }

/// The time fields of a tick, with their unit per second (a rate faster than 4× real time is a jump, not a rate).
const TOP: [(&str, f64); 3] = [("t", 1.0), ("ph", 1.0), ("fm", 1000.0)];
const MAPS: [(&str, f64); 4] = [("mp4", 1e6), ("hapc", 1e6), ("times", 1.0), ("clk", 1e6)];

fn rate(last: f64, prev: Option<f64>, dt: f64, unit: f64) -> f64 {
    let Some(p) = prev else { return 0.0 };
    if dt <= 1e-4 { return 0.0; }
    let r = (last - p) / dt;
    if r.abs() > 4.0 * unit { 0.0 } else { r }
}

fn advanced(last: &Value, prev: Option<&Value>, dt: f64, el: f64, unit: f64) -> Option<Value> {
    let l = last.as_f64()?;
    let v = l + rate(l, prev.and_then(Value::as_f64), dt, unit) * el;
    // Integers stay integers (µs clocks, read with as_i64).
    Some(if last.is_i64() || last.is_u64() { Value::from(v.round() as i64) } else { Value::from(v) })
}

/// The tick to draw `now`: `last` (the last real tick, received at `last_at`) with every time advanced by the time since,
/// at the rate it moved from `prev` (the real tick before it). Marked `coast: true`. `films_wait`: no film goes past the
/// moment that `last` names.
pub fn tick(prev: Option<(Instant, &Value)>, last: (Instant, &Value), now: Instant, films_wait: bool) -> Value {
    let (last_at, lv) = last;
    let el = now.saturating_duration_since(last_at).as_secs_f64();
    let pv = prev.map(|(_, v)| v);
    // THE RATE'S TIME BASE: the app's OWN frame clock (`fm`, the time it drew each frame), not when the ticks ARRIVED.
    // Ticks cross main and stdin and arrive bunched — two frames 16 ms apart landed 8 ms apart — so a value's move
    // over the arrival gap read as twice its speed: a 200 ms pause coasted a film 400 ms ahead, and the app's next tick
    // stepped it back ~10 frames through a decoder seek (a 100 ms freeze; owner, switching on the Rendered look,
    // 2026-12-21). Over `fm` a playing film is exactly 1x, however the ticks travelled. Arrival only when a tick has none.
    let dt = match (pv.and_then(|p| p["fm"].as_f64()), lv["fm"].as_f64()) {
        (Some(a), Some(b)) if b - a > 0.1 => (b - a) / 1000.0,
        _ => prev.map_or(0.0, |(at, _)| last_at.saturating_duration_since(at).as_secs_f64()),
    };
    let mut out = lv.clone();
    let Some(o) = out.as_object_mut() else { return out };
    for (k, unit) in TOP {
        if let Some(x) = advanced(&lv[k], pv.map(|p| &p[k]), dt, el, unit) { o.insert(k.into(), x); }
    }
    for (k, unit) in MAPS {
        if films_wait { break; }
        let Some(m) = lv[k].as_object() else { continue };
        let mut nm = serde_json::Map::new();
        for (sid, x) in m { nm.insert(sid.clone(), advanced(x, pv.map(|p| &p[k][sid]), dt, el, unit).unwrap_or_else(|| x.clone())); }
        o.insert(k.into(), Value::Object(nm));
    }
    // The transport's anchor is set by REAL ticks only (it runs on from it by itself); a twin camera's fingerprint is the
    // app's picture of THIS frame — neither is the engine's to repeat.
    o.remove("tp");
    o.remove("camfp");
    o.insert("coast".into(), Value::Bool(true));
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn times_advance_at_their_own_rate_and_a_paused_one_holds() {
        let t0 = Instant::now();
        let prev = json!({"t": 10.0, "ph": 5.0, "fm": 1000.0, "mp4": {"a": 2_000_000, "b": 7_000_000}, "times": {"c": 1.0}, "tp": {"x": 1}, "lights": {"k": [1, 2]}});
        let last = json!({"t": 10.1, "ph": 5.1, "fm": 1100.0, "mp4": {"a": 2_100_000, "b": 7_000_000}, "times": {"c": 1.05}, "tp": {"x": 1}, "lights": {"k": [1, 2]}});
        let at1 = t0 + Duration::from_millis(100);
        let v = tick(Some((t0, &prev)), (at1, &last), at1 + Duration::from_millis(200), false);
        assert!((v["t"].as_f64().unwrap() - 10.3).abs() < 1e-9);
        assert!((v["ph"].as_f64().unwrap() - 5.3).abs() < 1e-9);
        assert_eq!(v["mp4"]["a"].as_i64(), Some(2_300_000));
        assert_eq!(v["mp4"]["b"].as_i64(), Some(7_000_000), "a paused film holds");
        assert!((v["times"]["c"].as_f64().unwrap() - 1.15).abs() < 1e-9, "a clip at half speed");
        assert!(v.get("tp").is_none());
        assert_eq!(v["lights"], last["lights"], "what cannot be predicted holds");
        assert_eq!(v["coast"], json!(true));
    }

    #[test]
    fn the_rate_is_over_the_apps_frame_clock_not_the_arrival() {
        // Two frames drawn 16.7 ms apart (fm) that ARRIVED 8 ms apart: the playhead moved 16.7 ms — 1x, not 2x.
        let t0 = Instant::now();
        let prev = json!({"fm": 1000.0, "ph": 5.0, "times": {"c": 2.0}});
        let last = json!({"fm": 1016.7, "ph": 5.0167, "times": {"c": 2.0167}});
        let at1 = t0 + Duration::from_millis(8);
        let v = tick(Some((t0, &prev)), (at1, &last), at1 + Duration::from_millis(200), false);
        assert!((v["ph"].as_f64().unwrap() - 5.2167).abs() < 1e-3, "ph {}", v["ph"]);
        assert!((v["times"]["c"].as_f64().unwrap() - 2.2167).abs() < 1e-3);
        assert!((v["fm"].as_f64().unwrap() - 1216.7).abs() < 1e-3);
    }

    #[test]
    fn films_wait_for_the_host_that_asks_it() {
        let t0 = Instant::now();
        let prev = json!({"t": 10.0, "fm": 1000.0, "mp4": {"a": 2_000_000}, "hapc": {"b": 1_000}, "times": {"a": 2.0}});
        let last = json!({"t": 10.1, "fm": 1100.0, "mp4": {"a": 2_100_000}, "hapc": {"b": 101_000}, "times": {"a": 2.1}});
        let at1 = t0 + Duration::from_millis(100);
        let v = tick(Some((t0, &prev)), (at1, &last), at1 + Duration::from_millis(200), true);
        for k in ["mp4", "hapc", "times"] { assert_eq!(v[k], last[k], "{k}"); }
        assert!((v["t"].as_f64().unwrap() - 10.3).abs() < 1e-9, "the rest goes on");
    }

    #[test]
    fn a_jump_is_not_a_rate() {
        let t0 = Instant::now();
        let prev = json!({"ph": 5.0, "mp4": {"a": 0}});
        let last = json!({"ph": 65.0, "mp4": {"a": 60_000_000}});   // a seek of a minute between two frames
        let at1 = t0 + Duration::from_millis(16);
        let v = tick(Some((t0, &prev)), (at1, &last), at1 + Duration::from_millis(100), false);
        assert_eq!(v["ph"].as_f64(), Some(65.0));
        assert_eq!(v["mp4"]["a"].as_i64(), Some(60_000_000));
    }

    #[test]
    fn no_previous_tick_holds_everything() {
        let t0 = Instant::now();
        let last = json!({"t": 1.0, "mp4": {"a": 5}});
        let v = tick(None, (t0, &last), t0 + Duration::from_millis(500), false);
        assert_eq!(v["t"].as_f64(), Some(1.0));
        assert_eq!(v["mp4"]["a"].as_i64(), Some(5));
    }

    #[test]
    fn the_wait_is_two_intervals_within_bounds() {
        assert_eq!(wait_for(1.0 / 60.0), Duration::from_secs_f64(0.034));
        assert_eq!(wait_for(1.0 / 30.0), Duration::from_secs_f64(2.0 / 30.0));
        assert_eq!(wait_for(1.0), Duration::from_secs_f64(0.1));
    }
}
