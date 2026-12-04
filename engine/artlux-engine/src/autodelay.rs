//! VP4 §5.4 — AUTOMATIC TRACKING-DELAY ESTIMATION (plans/virtual-production.md §5.2, §5.4).
//!
//! Tracking and video reach the engine with different latencies; a camera's `delayMs` (trackin.rs) holds the tracker
//! back until they agree. Nudging that slider by eye is slow and subjective, so: the operator pans the real camera
//! sharply a few times; the engine records the TRACKER's angular speed (raw samples, before filter / delay / predict)
//! and the CAMERA FEED's global image speed (a surface showing that camera, read back small); the lag at the peak of
//! their cross-correlation is the delay — video later than tracking by d ms ⇒ `delayMs = d`.
//!
//! WHY SPEED MAGNITUDES, not signed axes: the image moves left when the camera pans right, a rolled or upside-down
//! camera swaps the axes, and a tracker's axes are a per-rig mapping. |ω| and |v| need none of that: they are both large
//! exactly when the camera whips, whatever the direction. The pans give the signal its shape; the correlation only
//! needs the TIMING of the bumps, not their sign or scale.
//!
//! THE IMAGE MOTION METHOD: PHASE CORRELATION on a 160×90 luma frame zero-padded to 256×128 (a radix-2 FFT written
//! here — no dependency). Chosen over a coarse-to-fine SAD block search because:
//!   * it is ROBUST TO BRIGHTNESS by construction: the cross-power spectrum is normalised to unit magnitude, so a gain
//!     (auto-exposure ramping during a whip pan, an LED wall's content changing) cancels, and the mean (offset) is
//!     removed before the transform;
//!   * it is ONE global estimate from the whole frame, with no block size or search range to tune — a ±128 / ±64 px
//!     shift is found as cheaply as a 1 px one (a whip pan moves the picture tens of pixels a frame);
//!   * the peak is sharp, so a 3-point parabolic fit per axis gives sub-pixel shifts (the tests ask for ±0.5 px).
//! A Hann window keeps the frame edges (which do not move with the content) from correlating with themselves.
//!
//! THE CONTRACT (main → engine → main; serve.rs hands it to the render thread):
//!   {"type":"vpMeasureDelay","camera":"<id>","surface":"<surfaceId>","seconds":8}   start (a second one restarts;
//!                                                                                   "cancel":true stops, unanswered)
//!   {"type":"vpDelay","camera":"<id>","ok":b,"delayMs":n|null,"confidence":0..1,"peakCorr":n,"why":"…",
//!    "frames":n,"samples":n}                                                         the answer, once
//! The render thread only reads the surface back (bakescale.rs `Scaler`, 160×90, once per NEW frame of that surface —
//! a camera at 30 fps ticked at 60 is read 30 times a second) and collects the tracker's raw samples; every FFT and the
//! correlation run on a thread of their own after the window closes.
//!
//! TEST HOOK (the harness only, scripts/test-autodelay.cjs): `ARTLUX_VP_TEST_FEED=1` makes the MEASURED surface's
//! picture a procedural texture translated by the tracker's own yaw / pitch from `ARTLUX_VP_TEST_FEED_DELAY_MS` ago —
//! a camera feed whose latency is known exactly, without a camera. Never set in the app.

use crate::trackin::Quat;

/// The analysed frame: small enough to read back every tick, big enough to see a pan.
pub const W: usize = 160;
pub const H: usize = 90;
const PW: usize = 256;
const PH: usize = 128;

// ───────────────────────────────────────── FFT (radix-2, in place) ──────────────────────────────────────────────────

#[derive(Clone, Copy, Default, Debug)]
struct C { re: f64, im: f64 }
impl C {
    fn mul(self, o: C) -> C { C { re: self.re * o.re - self.im * o.im, im: self.re * o.im + self.im * o.re } }
    fn conj(self) -> C { C { re: self.re, im: -self.im } }
}

/// In-place iterative Cooley–Tukey; `n` a power of two; `inv` gives the unscaled inverse.
fn fft(a: &mut [C], inv: bool) {
    let n = a.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 { j ^= bit; bit >>= 1; }
        j |= bit;
        if i < j { a.swap(i, j); }
    }
    let mut len = 2;
    while len <= n {
        let ang = 2.0 * std::f64::consts::PI / len as f64 * if inv { 1.0 } else { -1.0 };
        let wl = C { re: ang.cos(), im: ang.sin() };
        for s in (0..n).step_by(len) {
            let mut w = C { re: 1.0, im: 0.0 };
            for k in 0..len / 2 {
                let u = a[s + k];
                let v = a[s + k + len / 2].mul(w);
                a[s + k] = C { re: u.re + v.re, im: u.im + v.im };
                a[s + k + len / 2] = C { re: u.re - v.re, im: u.im - v.im };
                w = w.mul(wl);
            }
        }
        len <<= 1;
    }
}

/// 2D FFT of a PW × PH row-major grid: rows, then columns.
fn fft2(a: &mut [C], inv: bool) {
    for r in a.chunks_exact_mut(PW) { fft(r, inv); }
    let mut col = vec![C::default(); PH];
    for x in 0..PW {
        for y in 0..PH { col[y] = a[y * PW + x]; }
        fft(&mut col, inv);
        for y in 0..PH { a[y * PW + x] = col[y]; }
    }
}

/// A frame, mean removed and Hann-windowed, centred in the padded grid.
fn prepare(f: &[f32], w: usize, h: usize) -> Vec<C> {
    let n = (w * h) as f64;
    let mean = f.iter().map(|&v| v as f64).sum::<f64>() / n;
    let (ox, oy) = ((PW - w) / 2, (PH - h) / 2);
    let mut a = vec![C::default(); PW * PH];
    for y in 0..h {
        let wy = 0.5 - 0.5 * (2.0 * std::f64::consts::PI * (y as f64 + 0.5) / h as f64).cos();
        for x in 0..w {
            let wx = 0.5 - 0.5 * (2.0 * std::f64::consts::PI * (x as f64 + 0.5) / w as f64).cos();
            a[(y + oy) * PW + ox + x].re = (f[y * w + x] as f64 - mean) * wx * wy;
        }
    }
    a
}

/// THE IMAGE TRANSLATION between two luma frames (w × h ≤ 256 × 128, row-major): `cur(x, y) ≈ prev(x − dx, y − dy)`
/// — the content moved by (+dx, +dy) pixels. Phase correlation (header), sub-pixel by a parabola through the peak and
/// its neighbours on each axis. (0, 0) for a featureless pair.
pub fn global_motion(prev: &[f32], cur: &[f32], w: usize, h: usize) -> (f32, f32) { global_motion_q(prev, cur, w, h).0 }

/// The same, with the peak's height (0..1: 1 = a pure translation; a featureless or unrelated pair is near 0).
pub fn global_motion_q(prev: &[f32], cur: &[f32], w: usize, h: usize) -> ((f32, f32), f32) {
    assert!(w <= PW && h <= PH && prev.len() >= w * h && cur.len() >= w * h);
    let mut a = prepare(prev, w, h);
    let mut b = prepare(cur, w, h);
    fft2(&mut a, false);
    fft2(&mut b, false);
    // conj(F_prev) · F_cur, normalised: cur = prev shifted by d ⇒ e^{−i2πk·d/N} ⇒ the inverse is a delta at +d.
    let mut r: Vec<C> = a.iter().zip(&b).map(|(p, c)| {
        let x = p.conj().mul(*c);
        let m = (x.re * x.re + x.im * x.im).sqrt();
        if m > 1e-12 { C { re: x.re / m, im: x.im / m } } else { C::default() }
    }).collect();
    fft2(&mut r, true);
    let n = (PW * PH) as f64;
    let at = |x: isize, y: isize| r[(y.rem_euclid(PH as isize) as usize) * PW + x.rem_euclid(PW as isize) as usize].re / n;
    let (mut bx, mut by, mut bv) = (0isize, 0isize, f64::MIN);
    for y in 0..PH as isize { for x in 0..PW as isize { let v = at(x, y); if v > bv { bv = v; bx = x; by = y; } } }
    if bv <= 0.0 { return ((0.0, 0.0), 0.0); }
    let para = |m: f64, c: f64, p: f64| { let d = m - 2.0 * c + p; if d.abs() > 1e-12 { (0.5 * (m - p) / d).clamp(-0.5, 0.5) } else { 0.0 } };
    let fx = para(at(bx - 1, by), bv, at(bx + 1, by));
    let fy = para(at(bx, by - 1), bv, at(bx, by + 1));
    let wrap = |v: isize, n: usize| if v > n as isize / 2 { v - n as isize } else { v };
    (((wrap(bx, PW) as f64 + fx) as f32, (wrap(by, PH) as f64 + fy) as f32), bv as f32)
}

// ───────────────────────────────────────── the delay ────────────────────────────────────────────────────────────────

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Estimate {
    /// Video later than tracking by this much — the camera's `delayMs`.
    pub delay_ms: f64,
    /// 0..1: the peak's height × how far it stands above the next-best lag. The UI: ≥ 0.3 good, ≥ 0.15 fair, below poor
    /// (a clean synthetic pan reads ~0.5 — sharp pans have bumps that resemble each other, so it rarely nears 1).
    pub confidence: f64,
    /// The normalised cross-correlation at the peak (Pearson r, −1..1).
    pub peak_corr: f64,
}

/// Too little motion to measure: the tracker's angular speed must vary by this much (deg/s, std dev)…
const MIN_TRACK_STD: f64 = 5.0;
/// …and the picture's speed by this much (px/s on the 160-px frame).
const MIN_VIDEO_STD: f64 = 2.0;
/// The overlap the two series need, seconds.
const MIN_SPAN_S: f64 = 2.0;

/// (t, v) samples → a 1 kHz grid over [t0, t0 + n ms), linear between samples, clamped at the ends.
fn resample(s: &[(f64, f64)], t0: f64, n: usize) -> Vec<f64> {
    let mut out = Vec::with_capacity(n);
    let mut i = 0;
    for k in 0..n {
        let t = t0 + k as f64 * 0.001;
        while i + 1 < s.len() && s[i + 1].0 <= t { i += 1; }
        let v = if i + 1 >= s.len() || t <= s[i].0 { s[i].1 } else {
            let (a, b) = (s[i], s[i + 1]);
            if b.0 > a.0 { a.1 + (b.1 - a.1) * (t - a.0) / (b.0 - a.0) } else { b.1 }
        };
        out.push(v);
    }
    out
}

fn std_dev(v: &[f64]) -> (f64, f64) {
    let m = v.iter().sum::<f64>() / v.len().max(1) as f64;
    (m, (v.iter().map(|x| (x - m) * (x - m)).sum::<f64>() / v.len().max(1) as f64).sqrt())
}

/// THE DELAY between a tracker's angular-speed series and the video's image-speed series (both `(t seconds, speed)`,
/// sorted, on ONE clock): both resampled to 1 kHz, z-scored, cross-correlated over ±`max_lag_ms`; the integer peak is
/// refined by a parabola through it and its neighbours. None when there was too little motion (or too little overlap,
/// or the peak sits on the edge of the window) — `estimate_delay_why` says which.
pub fn estimate_delay(tracker: &[(f64, f64)], video: &[(f64, f64)], max_lag_ms: f64) -> Option<Estimate> {
    estimate_delay_why(tracker, video, max_lag_ms).ok()
}

pub fn estimate_delay_why(tracker: &[(f64, f64)], video: &[(f64, f64)], max_lag_ms: f64) -> Result<Estimate, String> {
    if tracker.len() < 8 { return Err("no tracking — is the camera's tracker sending?".into()); }
    if video.len() < 8 { return Err("no new frames on the camera-feed surface — is it showing a live camera?".into()); }
    let t0 = tracker[0].0.max(video[0].0);
    let t1 = tracker[tracker.len() - 1].0.min(video[video.len() - 1].0);
    if t1 - t0 < MIN_SPAN_S { return Err("the tracking and the video overlap too little — measure for longer".into()); }
    let n = ((t1 - t0) * 1000.0) as usize;
    let a = resample(tracker, t0, n);
    let b = resample(video, t0, n);
    let (ma, sa) = std_dev(&a);
    let (mb, sb) = std_dev(&b);
    if sa < MIN_TRACK_STD { return Err("the tracker barely moved — pan the camera sharply left and right a few times".into()); }
    if sb < MIN_VIDEO_STD { return Err("the picture barely moved — pan more sharply, or point the camera at something with detail".into()); }
    let a: Vec<f64> = a.iter().map(|x| (x - ma) / sa).collect();
    let b: Vec<f64> = b.iter().map(|x| (x - mb) / sb).collect();
    let m = (max_lag_ms.round() as isize).clamp(1, n as isize / 3);
    // c(L) = mean_i a[i]·b[i + L]: b(t) = a(t − d) peaks at L = d (video late ⇒ positive).
    let corr: Vec<f64> = (-m..=m).map(|l| {
        let (lo, hi) = (0isize.max(-l), (n as isize).min(n as isize - l));
        let mut s = 0.0;
        for i in lo..hi { s += a[i as usize] * b[(i + l) as usize]; }
        s / (hi - lo).max(1) as f64
    }).collect();
    let (pi, &pv) = corr.iter().enumerate().max_by(|x, y| x.1.total_cmp(y.1)).unwrap();
    if pi == 0 || pi == corr.len() - 1 {
        return Err(format!("the best match is at the edge of ±{} ms — the delay is longer than that, or the feed is not this camera", m));
    }
    let (l, r) = (corr[pi - 1], corr[pi + 1]);
    let d = l - 2.0 * pv + r;
    let frac = if d.abs() > 1e-12 { (0.5 * (l - r) / d).clamp(-0.5, 0.5) } else { 0.0 };
    let delay_ms = (pi as isize - m) as f64 + frac;
    // The SECOND peak: the best lag outside the main lobe (where c falls below half the peak on either side).
    let half = pv * 0.5;
    let (mut lo, mut hi) = (pi, pi);
    while lo > 0 && corr[lo] > half { lo -= 1; }
    while hi < corr.len() - 1 && corr[hi] > half { hi += 1; }
    let second = corr.iter().enumerate().filter(|(i, _)| *i < lo || *i > hi).map(|(_, v)| *v).fold(0.0f64, f64::max);
    let confidence = (pv.clamp(0.0, 1.0) * (1.0 - (second / pv.max(1e-9)).clamp(0.0, 1.0))).clamp(0.0, 1.0);
    Ok(Estimate { delay_ms, confidence, peak_corr: pv })
}

// ───────────────────────────────────────── the series from samples ──────────────────────────────────────────────────

/// Raw tracker orientations → angular speed (deg/s) at each pair's midpoint. Pairs closer than 4 ms (a batched
/// datagram, a burst after a stall) are merged with the next sample, so arrival jitter does not become speed spikes.
pub fn angular_speed(raw: &[(f64, Quat)]) -> Vec<(f64, f64)> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < raw.len() {
        let mut j = i + 1;
        while j < raw.len() && raw[j].0 - raw[i].0 < 0.004 { j += 1; }
        if j >= raw.len() { break; }
        let (a, b) = (raw[i].1, raw[j].1);
        let dot = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]).abs().min(1.0);
        let deg = 2.0 * dot.acos().to_degrees();
        let dt = raw[j].0 - raw[i].0;
        // A gap (the stream stalled) is not a speed: leave it out, the resampler bridges it.
        if dt < 0.25 { out.push((0.5 * (raw[i].0 + raw[j].0), deg / dt)); }
        i = j;
    }
    out
}

/// Luma frames (t, W × H) → image speed (px/s) at each consecutive pair's midpoint.
pub fn image_speed(frames: &[(f64, Vec<f32>)]) -> Vec<(f64, f64)> {
    frames.windows(2).filter_map(|p| {
        let dt = p[1].0 - p[0].0;
        if !(0.002..0.25).contains(&dt) { return None; }
        let (dx, dy) = global_motion(&p[0].1, &p[1].1, W, H);
        Some((0.5 * (p[0].0 + p[1].0), ((dx * dx + dy * dy) as f64).sqrt() / dt))
    }).collect()
}

/// Yaw / pitch (degrees) of an ArtLux orientation (Y up, the camera looking down −Z at rest) — the test feed's shift.
pub fn yaw_pitch(q: Quat) -> (f64, f64) {
    let f = crate::trackin::qrot(q, [0.0, 0.0, -1.0]);
    ((-f[0]).atan2(-f[2]).to_degrees(), f[1].clamp(-1.0, 1.0).asin().to_degrees())
}

/// Smooth value noise (3 octaves) — a texture with detail at every scale the phase correlation looks at. Shared by the
/// tests and the test feed.
pub fn noise(x: f64, y: f64) -> f64 {
    fn hash(i: i64, j: i64) -> f64 {
        let mut h = (i as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (j as u64).wrapping_mul(0xC2B2_AE3D_27D4_EB4F);
        h ^= h >> 31; h = h.wrapping_mul(0xBF58_476D_1CE4_E5B9); h ^= h >> 29;
        (h >> 11) as f64 / (1u64 << 53) as f64
    }
    fn one(x: f64, y: f64) -> f64 {
        let (i, j) = (x.floor(), y.floor());
        let (fx, fy) = (x - i, y - j);
        let (sx, sy) = (fx * fx * (3.0 - 2.0 * fx), fy * fy * (3.0 - 2.0 * fy));
        let (i, j) = (i as i64, j as i64);
        let a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * sx;
        let b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * sx;
        a + (b - a) * sy
    }
    0.5 * one(x / 9.0, y / 9.0) + 0.3 * one(x / 4.0 + 17.0, y / 4.0 + 5.0) + 0.2 * one(x / 2.0 + 41.0, y / 2.0 + 23.0)
}

// ───────────────────────────────────────── a measurement in flight (runtime.rs drives it) ───────────────────────────

/// What one `vpMeasureDelay` collects: the surface's new frames, small, and the tracker's raw samples, both stamped on
/// the tracker's clock.
pub struct Session {
    pub camera: String,
    pub surface: String,
    pub until: f64,
    pub frames: Vec<(f64, Vec<f32>)>,
    pub raw: Vec<(f64, Quat)>,
    /// The raw cursor (the tracker keeps only 2 s — polled every tick).
    pub cursor: f64,
    /// The surface's last generation read — a frame is read again only when it CHANGED.
    pub last_gen: Option<u64>,
    /// The test hook's latency, ms (None in the app).
    pub test_feed_ms: Option<f64>,
    pub scaler: Option<crate::bakescale::Scaler>,
}

impl Session {
    pub fn new(camera: String, surface: String, now: f64, seconds: f64) -> Session {
        let test_feed_ms = (std::env::var("ARTLUX_VP_TEST_FEED").ok().as_deref() == Some("1"))
            .then(|| std::env::var("ARTLUX_VP_TEST_FEED_DELAY_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0.0));
        Session { camera, surface, until: now + seconds.clamp(2.0, 30.0), frames: Vec::new(), raw: Vec::new(), cursor: f64::MIN, last_gen: None, test_feed_ms, scaler: None }
    }

    /// The raw orientation at `t`, interpolated (yaw / pitch, degrees) — the test feed's input.
    pub fn yaw_pitch_at(&self, t: f64) -> Option<(f64, f64)> {
        let i = self.raw.partition_point(|s| s.0 <= t);
        if i == 0 { return self.raw.first().map(|s| yaw_pitch(s.1)); }
        if i >= self.raw.len() { return self.raw.last().map(|s| yaw_pitch(s.1)); }
        let (a, b) = (self.raw[i - 1], self.raw[i]);
        let u = if b.0 > a.0 { (t - a.0) / (b.0 - a.0) } else { 1.0 };
        let q = crate::trackin::slerp(a.1, b.1, u);
        Some(yaw_pitch(q))
    }

    /// The test feed's picture (straight RGBA, 2W × 2H): the noise texture moved by 4 px per degree of yaw / pitch.
    pub fn test_picture(&self, t: f64) -> (u32, u32, Vec<u8>) {
        let (yaw, pitch) = self.yaw_pitch_at(t).unwrap_or((0.0, 0.0));
        let (w, h) = (W * 2, H * 2);
        let (sx, sy) = (-yaw * 4.0, pitch * 4.0);
        let mut rgba = vec![255u8; w * h * 4];
        for y in 0..h { for x in 0..w {
            let v = (noise(x as f64 - sx, y as f64 - sy) * 255.0).clamp(0.0, 255.0) as u8;
            let o = (y * w + x) * 4;
            rgba[o] = v; rgba[o + 1] = v; rgba[o + 2] = v;
        } }
        (w as u32, h as u32, rgba)
    }

    /// The window closed: analyse on a thread of its own, then the one answer line.
    pub fn finish(self, out: impl FnOnce(String) + Send + 'static) {
        let Session { camera, surface, frames, raw, .. } = self;
        let _ = std::thread::Builder::new().name("vp-autodelay".into()).spawn(move || {
            let ts = angular_speed(&raw);
            let vs = image_speed(&frames);
            let r = estimate_delay_why(&ts, &vs, 300.0);
            let mut j = match &r {
                Ok(e) => serde_json::json!({ "ok": true, "delayMs": (e.delay_ms * 10.0).round() / 10.0, "confidence": e.confidence, "peakCorr": e.peak_corr, "why": "" }),
                Err(w) => serde_json::json!({ "ok": false, "delayMs": null, "confidence": 0, "peakCorr": 0, "why": w }),
            };
            j["type"] = "vpDelay".into(); j["camera"] = camera.clone().into(); j["surface"] = surface.into();
            j["frames"] = frames.len().into(); j["samples"] = raw.len().into();
            match &r {
                Ok(e) => eprintln!("artlux-engine: vp: auto-delay {camera}: {:.1} ms (confidence {:.2}, r {:.2}; {} frames, {} samples)", e.delay_ms, e.confidence, e.peak_corr, frames.len(), raw.len()),
                Err(w) => eprintln!("artlux-engine: vp: auto-delay {camera}: none — {w}"),
            }
            out(j.to_string());
        });
    }
}

/// Straight RGBA (w × h) → the analysed luma frame (Rec. 709 weights; already W × H from the scaler).
pub fn luma(rgba: &[u8]) -> Vec<f32> {
    rgba.chunks_exact(4).map(|p| (0.2126 * p[0] as f32 + 0.7152 * p[1] as f32 + 0.0722 * p[2] as f32) / 255.0).collect()
}

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(sx: f64, sy: f64, gain: f64, off: f64) -> Vec<f32> {
        let mut f = vec![0f32; W * H];
        for y in 0..H { for x in 0..W { f[y * W + x] = (noise(x as f64 - sx, y as f64 - sy) * gain + off) as f32; } }
        f
    }

    #[test]
    fn global_motion_recovers_a_shift() {
        for &(dx, dy) in &[(0.0, 0.0), (3.0, -2.0), (7.4, 1.6), (-12.3, 4.7), (25.5, -9.25), (-0.4, 0.3)] {
            let a = frame(0.0, 0.0, 1.0, 0.0);
            // Brightness changes too (auto-exposure during the pan): gain 0.6, offset +0.2.
            let b = frame(dx, dy, 0.6, 0.2);
            let (mx, my) = global_motion(&a, &b, W, H);
            assert!((mx as f64 - dx).abs() <= 0.5 && (my as f64 - dy).abs() <= 0.5, "shift ({dx}, {dy}) measured ({mx}, {my})");
        }
        // Featureless: no motion claimed.
        let flat = vec![0.5f32; W * H];
        let ((mx, my), _) = global_motion_q(&flat, &flat, W, H);
        assert_eq!((mx, my), (0.0, 0.0));
    }

    /// A pan of sharp, eased moves at irregular times — what an operator's "a few sharp pans" looks like.
    fn pan(t: f64) -> f64 {
        const MOVES: [(f64, f64, f64); 9] = [(0.4, 30.0, 0.25), (1.3, -45.0, 0.3), (2.0, 20.0, 0.18), (3.1, -10.0, 0.4),
            (3.9, 35.0, 0.22), (4.6, -40.0, 0.35), (5.7, 15.0, 0.2), (6.3, 25.0, 0.3), (7.2, -30.0, 0.25)];
        MOVES.iter().map(|&(s, a, d)| { let u = ((t - s) / d).clamp(0.0, 1.0); a * (0.5 - 0.5 * (std::f64::consts::PI * u).cos()) }).sum()
    }

    fn rng(seed: &mut u64) -> f64 { *seed ^= *seed << 13; *seed ^= *seed >> 7; *seed ^= *seed << 17; (*seed >> 11) as f64 / (1u64 << 53) as f64 - 0.5 }

    #[test]
    fn estimate_delay_recovers_a_lag() {
        for &lag in &[83.0, 0.0, 17.3, 140.0] {
            let mut seed = 0x1234_5678u64;
            // Tracker at 50 Hz with ±2 ms arrival jitter; the video at 30 fps, lagging by `lag`, with noise on both.
            let speed = |t: f64| (pan(t + 0.0005) - pan(t - 0.0005)).abs() / 0.001;
            let tr: Vec<(f64, f64)> = (0..400).map(|i| { let t = i as f64 / 50.0 + rng(&mut seed) * 0.004; (t, speed(t) + rng(&mut seed) * 6.0) }).collect();
            let vid: Vec<(f64, f64)> = (0..240).map(|i| { let t = i as f64 / 30.0; (t, 3.2 * speed(t - lag * 0.001) + rng(&mut seed) * 12.0) }).collect();
            let e = estimate_delay(&tr, &vid, 300.0).expect("an estimate");
            assert!((e.delay_ms - lag).abs() <= 2.0, "lag {lag} measured {e:?}");
            assert!(e.confidence > 0.3, "{e:?}");
        }
    }

    #[test]
    fn no_motion_no_estimate() {
        let mut seed = 7u64;
        let tr: Vec<(f64, f64)> = (0..400).map(|i| (i as f64 / 50.0, 1.0 + rng(&mut seed))).collect();
        let vid: Vec<(f64, f64)> = (0..240).map(|i| (i as f64 / 30.0, 1.0 + rng(&mut seed))).collect();
        assert!(estimate_delay(&tr, &vid, 300.0).is_none());
        assert!(estimate_delay_why(&tr, &vid, 300.0).unwrap_err().contains("pan"));
    }

    #[test]
    fn angular_speed_of_a_steady_turn() {
        // 90 deg/s about Y, 100 Hz.
        let raw: Vec<(f64, Quat)> = (0..100).map(|i| { let t = i as f64 * 0.01; (t, crate::trackin::qaxis([0.0, 1.0, 0.0], 90.0 * t)) }).collect();
        let s = angular_speed(&raw);
        assert!(s.iter().all(|&(_, v)| (v - 90.0).abs() < 0.5), "{:?}", &s[..3]);
        let (y, p) = yaw_pitch(crate::trackin::qaxis([0.0, 1.0, 0.0], 30.0));
        assert!((y - 30.0).abs() < 1e-6 && p.abs() < 1e-6, "{y} {p}");
    }
}
