//! O3-4 — THE MP4 DECODER OFF THE RENDER THREAD (plans/engine-optimisation-and-deferred-3d.md O3-4).
//!
//! Measured before (2026-11-26/27): the render thread ran each film's decoder itself — `mp4.find` (decode forward to the
//! clock) + `mp4` (the D3D11 copy into the shared NV12 slot, its spin, the conversion and its wait) ≈ 2 ms a film per
//! new frame, nearly all waiting — and at every LOOP of a film the seek back to its first key frame and the decode up to
//! it, 40–60 ms, froze every output and the whole wire (the spikes E6j's pre-roll left).
//!
//! Now a worker thread per film owns the decoder (`mf::Mp4In`, moved whole — its COM objects are in the multithreaded
//! apartment, as preroll.rs moves one) and its own converter, and keeps the NEXT frames ready as pictures — the frames
//! the clock will reach, in presentation order, ACROSS the loop (the wrap's seek happens here, a few frames early). The
//! render thread works out which frame is on screen at its clock from the file's own timetable (`frame_times` — the
//! same rule as `Mp4In::frame_at`: the frame at it within 2 µs, else the last before it, else the first) and takes that
//! picture. Only a frame the worker has not got — a scrub, a jump, the first frame — is asked for and WAITED for, as
//! before: the frame shown is always the frame the clock names, never a late one.
//!
//! THE ONE EXCEPTION IS A FILM OPENED AT LAUNCH (`patient`, 2026-11-28). The app's film clock has run ~2 s by the time
//! the engine's first tick asks, so the first frame is mid-film and the decoder must decode from the key frame up to it:
//! measured 214.7 ms for frame 53 of a 4K film (H4K soak), then 38.7 ms more for frame 58 — every output and the whole
//! wire frozen for a quarter of a second, once per launch. A patient worker is not waited on until it has delivered
//! the frame the clock names once: until then the surface is black (nothing has been shown there yet — the app's own
//! start is black too) and the clock's frame is asked for without waiting. A cut, a scrub, a pre-rolled film: waited
//! on as before, so a cut stays frame-exact.

use crate::compose::Picture;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

const EPS_US: i64 = 2;
/// How far ahead (film time) the worker keeps pictures ready: past a loop's seek (40–60 ms measured on 4K files).
const LEAD_US: i64 = 120_000;
const LEAD_MIN: usize = 2;
const LEAD_MAX: usize = 6;
/// A frame asked for and not delivered in this long is an error (the decoder is stuck), not a frozen engine.
const MISS_TIMEOUT: Duration = Duration::from_secs(5);
/// THE LONGEST A CUT MAY HOLD EVERY OUTPUT for its film's exact frame. A pre-rolled cut lands in a few ms (measured
/// ≤ 65 ms, 2026-12-18), so the cut stays frame-exact; past this the film turns PATIENT, like one opened at launch —
/// its surface draws from the first frame the worker delivers and EVERY OTHER output carries on. Waiting the whole
/// MISS_TIMEOUT used to freeze the whole show for as long as a deep seek took: test:video-states measured 1.5–3.7 s
/// entering a scene with 5360x1080 films (frame 898 of 1053, decoded from its key frame), past the 3.5 s watchdog, so
/// main killed and restarted the engine on 2 of 3 visits.
const CUT_WAIT: Duration = Duration::from_millis(100);

struct Moved(crate::mf::Mp4In);
// SAFETY: as preroll.rs — the decoder's COM objects are in the multithreaded apartment (mf.rs opens with
// COINIT_MULTITHREADED), and the value is moved whole to the worker, which alone uses it from then on.
unsafe impl Send for Moved {}
impl Moved { fn into_inner(self) -> crate::mf::Mp4In { self.0 } }   // takes the WHOLE wrapper into the thread (a field
// use would capture the bare, non-Send decoder — edition 2021's disjoint captures)

#[derive(Default)]
struct St {
    /// Ready pictures, by index in `pts`.
    pics: Vec<(usize, Picture)>,
    /// The frame the render thread is showing (index in `pts`) — None until it first asks: a decoder handed over
    /// positioned (a pre-roll, E6j) must not be sent back to frame 0 by reading ahead from a guess.
    now: Option<usize>,
    /// A frame the render thread asked for and is waiting on: its clock (local µs).
    want: Option<i64>,
    err: Option<String>,
    /// Why the first picture asked for could not be made. Kept apart from `err`, which a patient film clears with each new
    /// ask before anybody reads it: a film of damaged samples was asked for again for ever, and nothing said.
    fault: Option<String>,
    /// When a PATIENT film began waiting for its first frame (a cut past CUT_WAIT): a decoder that has still delivered
    /// nothing MISS_TIMEOUT later is stuck, and says so, as a waited one does.
    patient_since: Option<Instant>,
    /// When the worker last delivered a picture (asked or ahead). A patient film is STUCK only when this is
    /// MISS_TIMEOUT old too — a decoder that keeps delivering frames the moving clock has already left is working.
    delivered_at: Option<Instant>,
    /// The host is told of what breaks, once (runtime.rs `film_broke`): no line a frame here.
    quiet: bool,
    /// THE LOOP REGION'S WRAP, as frame indices: (the last frame before the region's end, the frame at its start). The
    /// frame after the first is the second — the worker reads ahead ACROSS the wrap as it does across the file's own
    /// end (runtime.rs sets it from the transport's region, evaluate_clock `mp4wrap`).
    wrap: Option<(usize, usize)>,
}

/// The frame after `i` in the order the clock will show them: the loop region's wrap, else the next in the file
/// (wrapping at its end).
fn succ(i: usize, n: usize, wrap: Option<(usize, usize)>) -> usize {
    match wrap { Some((e, st)) if i == e => st, _ => (i + 1) % n.max(1) }
}
/// How many frames ahead of `now` the clock shows `x` — walked along `succ`, so a region's wrap counts as one step. Past
/// `limit` steps: None.
fn ahead_of(now: usize, x: usize, n: usize, wrap: Option<(usize, usize)>, limit: usize) -> Option<usize> {
    let mut i = now;
    for k in 0..=limit { if i == x { return Some(k); } i = succ(i, n, wrap); }
    None
}

pub struct Mp4Worker {
    pub path: String,
    pub software_why: Option<String>,
    first: i64,
    /// The edit list's shift (µs): the runtime adds it to the app's time before asking (mf::Mp4In::shift_us).
    shift: i64,
    colour: crate::mf::Colour,
    pts: Arc<Vec<i64>>,
    sh: Arc<(Mutex<St>, Condvar)>,
    stop: Arc<AtomicBool>,
    /// Opened at launch and not caught up yet: `picture` answers None instead of waiting (module note).
    patient: AtomicBool,
    began: Instant,
}

impl Drop for Mp4Worker {
    // The worker finishes the frame it is on and drops the decoder on its own thread — never a join here (the render
    // thread must not wait for a decode to close a film).
    fn drop(&mut self) { self.stop.store(true, Ordering::SeqCst); self.sh.1.notify_all(); }
}

fn pic_clone(p: &Picture) -> Picture { Picture { w: p.w, h: p.h, rgba: p.rgba.clone(), mips: p.mips, crop: p.crop, tex: p.tex.clone() } }

/// The index of the frame on screen at `local` (µs) — `Mp4In::frame_at`'s rule over the file's sorted presentation times.
pub fn index_at(pts: &[i64], local: i64) -> usize {
    let n = pts.partition_point(|&t| t <= local + EPS_US);
    n.saturating_sub(1)
}

impl Mp4Worker {
    pub fn start(gpu: Arc<crate::Gpu>, rx: crate::mf::Mp4In, sid: &str, patient: bool) -> Mp4Worker {
        let pts = Arc::new(rx.frame_times());
        let (first, shift, colour, software_why, path) = (rx.first_ts(), rx.shift_us(), rx.colour(), rx.software_why.clone(), rx.path.clone());
        let sh: Arc<(Mutex<St>, Condvar)> = Arc::new((Mutex::new(St::default()), Condvar::new()));
        let stop = Arc::new(AtomicBool::new(false));
        let n = pts.len();
        // Frames ahead: enough to cover LEAD_US at the file's own frame rate.
        let lead = if n > 1 { let fd = ((pts[n - 1] - pts[0]) / (n as i64 - 1)).max(1); ((LEAD_US + fd - 1) / fd) as usize } else { 1 }.clamp(LEAD_MIN, LEAD_MAX).min(n.saturating_sub(1)).max(if n > 1 { 1 } else { 0 });
        let (sh2, st2, pts2, moved, name) = (sh.clone(), stop.clone(), pts.clone(), Moved(rx), format!("mp4 {sid}"));
        let _ = std::thread::Builder::new().name(name.clone()).spawn(move || {
            let mut rx = moved.into_inner();
            let conv = crate::yuv::GpuConvert::new(&gpu);
            let mut last_decoded: Option<usize> = None;
            let mut reported = Instant::now();
            let (lock, cv) = &*sh2;
            while !st2.load(Ordering::SeqCst) {
                if reported.elapsed() > Duration::from_secs(5) { crate::prof::report(&name); reported = Instant::now(); }
                let (want, now, wrap) = { let mut s = lock.lock().unwrap_or_else(|e| e.into_inner()); (s.want.take(), s.now, s.wrap) };
                // A frame the render thread waits for: first, whatever was ahead.
                if let Some(local) = want {
                    let i = index_at(&pts2, local);
                    let r = crate::prof::time("mp4.asked", || rx.picture(&gpu, &conv, local));
                    let mut s = lock.lock().unwrap_or_else(|e| e.into_inner());
                    match r { Ok(p) => { s.pics.retain(|(k, _)| *k != i); s.pics.push((i, p)); last_decoded = Some(i); s.delivered_at = Some(Instant::now()); } Err(e) => { if s.delivered_at.is_none() { s.fault.get_or_insert_with(|| e.clone()); } s.err = Some(e) } }
                    cv.notify_all();
                    continue;
                }
                // AHEAD: the next frame after the last made, while it is within `lead` frames of what is shown.
                let Some(now) = now else {
                    let s = lock.lock().unwrap_or_else(|e| e.into_inner());
                    let _ = cv.wait_timeout_while(s, Duration::from_millis(100), |s| s.want.is_none() && s.now.is_none() && !st2.load(Ordering::SeqCst));
                    continue;
                };
                // Ahead in the order the clock will show the frames: across the loop region's wrap (`succ`).
                let dist = |a: usize, b: usize| ahead_of(a, b, n, wrap, lead + 1).unwrap_or(usize::MAX);
                let base = last_decoded.filter(|&d| dist(now, d) <= lead).unwrap_or(now);
                let next = succ(base, n, wrap);
                if n > 1 && dist(now, next) <= lead && dist(now, next) > 0 {
                    let have = lock.lock().unwrap_or_else(|e| e.into_inner()).pics.iter().any(|(k, _)| *k == next);
                    if !have {
                        // Exactly that frame's time: frame_at answers the frame AT it (a wrap to frame 0 is a seek, here).
                        let r = crate::prof::time("mp4.ahead", || rx.picture(&gpu, &conv, pts2[next]));
                        let mut s = lock.lock().unwrap_or_else(|e| e.into_inner());
                        match r {
                            Ok(p) => { s.delivered_at = Some(Instant::now()); if s.now.is_some_and(|m| ahead_of(m, next, n, s.wrap, lead).is_some()) { s.pics.retain(|(k, _)| *k != next); s.pics.push((next, p)); } }
                            Err(e) => if !s.quiet { eprintln!("artlux-engine: mp4: ahead of the clock in {}: {e}", rx.path); }
                        }
                        cv.notify_all();
                    }
                    last_decoded = Some(next);
                    continue;
                }
                // Nothing to do: wait for the render thread to move (or ask, or stop).
                let s = lock.lock().unwrap_or_else(|e| e.into_inner());
                let _ = cv.wait_timeout_while(s, Duration::from_millis(100), |s| s.want.is_none() && s.now == Some(now) && s.wrap == wrap && !st2.load(Ordering::SeqCst));
            }
            crate::filmgate::close(rx);   // one after the other, however many films leave together
        });
        Mp4Worker { path, software_why, first, shift, colour, pts, sh, stop, patient: AtomicBool::new(patient), began: Instant::now() }
    }

    pub fn first_ts(&self) -> i64 { self.first }
    pub fn hush(&self) { self.sh.0.lock().unwrap_or_else(|e| e.into_inner()).quiet = true; }
    /// Why this film never gave a picture. None while it may still, and once it gave one.
    pub fn fault(&self) -> Option<String> { let s = self.sh.0.lock().unwrap_or_else(|e| e.into_inner()); if s.delivered_at.is_some() { None } else { s.fault.clone() } }
    /// How long this film has been open without a single picture. Zero once it gave one.
    pub fn silent_for(&self) -> Duration {
        if self.sh.0.lock().unwrap_or_else(|e| e.into_inner()).delivered_at.is_some() { Duration::ZERO } else { self.began.elapsed() }
    }
    pub fn shift_us(&self) -> i64 { self.shift }
    pub fn colour(&self) -> crate::mf::Colour { self.colour.clone() }
    /// The presentation time of the frame on screen at `local` — what the runtime keys the picture's generation on.
    pub fn shown(&self, local: i64) -> i64 { self.pts.get(index_at(&self.pts, local)).copied().unwrap_or(local) }

    /// The loop region's wrap in this film's own time (µs): the time shown last before the region's end, and the time
    /// it jumps back to. None: no region wraps inside this film (it plays on, or wraps at its own end).
    pub fn set_wrap(&self, wrap: Option<(i64, i64)>) {
        let w = wrap.map(|(end, start)| (index_at(&self.pts, end), index_at(&self.pts, start))).filter(|(e, st)| succ(*e, self.pts.len(), None) != *st);
        let (lock, cv) = &*self.sh;
        let mut s = lock.lock().unwrap_or_else(|e| e.into_inner());
        if s.wrap != w { s.wrap = w; cv.notify_all(); }
    }

    /// The picture on screen at `local`: the worker's, ready — or asked for and waited on (a frame it does not have).
    /// None only from a PATIENT worker that has not delivered the clock's frame yet: draw nothing there (module note).
    pub fn picture(&self, local: i64) -> Result<Option<Picture>, String> {
        let i = index_at(&self.pts, local);
        let n = self.pts.len().max(1);
        let (lock, cv) = &*self.sh;
        let mut s = lock.lock().unwrap_or_else(|e| e.into_inner());
        let was = s.now;
        if s.now != Some(i) {
            s.now = Some(i);
            // What is behind the shown frame is never shown again (before a loop brings it round, when it is made anew) —
            // "behind" in the clock's order: the region's start is AHEAD of its end.
            let wrap = s.wrap;
            s.pics.retain(|(k, _)| ahead_of(i, *k, n, wrap, LEAD_MAX).is_some());
            cv.notify_all();
        }
        if let Some(pic) = s.pics.iter().find(|(k, _)| *k == i).map(|(_, p)| pic_clone(p)) {
            crate::prof::add("mp4.ready", Duration::ZERO);
            if self.patient.swap(false, Ordering::SeqCst) { s.patient_since = None; eprintln!("artlux-engine: mp4: first frame of {} ready ({i}/{n}) — drawn from here on", self.path); }
            return Ok(Some(pic));
        }
        // PATIENT: ask for it (once — a decode already asked for is still running) and do not wait. Each ask lands
        // nearer the clock (the decoder is past the key frame after the first), so it catches up in a few ticks.
        if self.patient.load(Ordering::SeqCst) {
            crate::prof::add("mp4.patient", Duration::ZERO);
            if s.want.is_none() { s.want = Some(local); s.err = None; cv.notify_all(); }
            if let Some(e) = s.err.take() { return Err(e); }
            // STUCK: nothing delivered for MISS_TIMEOUT since the film turned patient. Not "this frame not yet": stepping
            // the paused playhead round the end of a 5.7K film asked for a new frame every 350 ms, the 5 s ran out while
            // the decoder worked, and every frame failed until main restarted the engine (the owner's truck scan,
            // 2026-12-20 — with a decoder that crawled from frame 0, mf.rs key_ahead).
            if let Some(t) = s.patient_since {
                let quiet = s.delivered_at.filter(|d| *d > t).map_or(t.elapsed(), |d| d.elapsed());
                if quiet > MISS_TIMEOUT { return Err(format!("{}: the decoder delivered nothing for {} s (asked for {local} µs)", self.path, MISS_TIMEOUT.as_secs())); }
            }
            return Ok(None);
        }
        let at = Instant::now();
        let held: Vec<usize> = s.pics.iter().map(|(k, _)| *k).collect();
        s.want = Some(local);
        s.err = None;
        cv.notify_all();
        loop {
            if let Some((_, p)) = s.pics.iter().find(|(k, _)| *k == i) {
                crate::prof::add("mp4.miss", at.elapsed());
                // A long wait names itself: which frame, what was shown before, what the worker had ready.
                if at.elapsed() > Duration::from_millis(15) {
                    eprintln!("artlux-engine: mp4: waited {:.1} ms for frame {i}/{n} of {} (shown before {was:?}, ready {held:?})", at.elapsed().as_secs_f64() * 1e3, self.path);
                }
                return Ok(Some(pic_clone(p)));
            }
            if let Some(e) = s.err.take() { return Err(e); }
            if self.stop.load(Ordering::SeqCst) { return Err("the decoder stopped".into()); }
            let left = CUT_WAIT.saturating_sub(at.elapsed());
            if left.is_zero() {
                // Not ready in CUT_WAIT: stop holding the show. The frame stays asked for (`want`), the worker keeps
                // decoding toward it, and this surface is drawn from the first frame it delivers (the patient branch).
                self.patient.store(true, Ordering::SeqCst);
                s.patient_since = Some(at);
                crate::prof::add("mp4.cutwait", at.elapsed());
                eprintln!("artlux-engine: mp4: frame {i}/{n} of {} not ready in {} ms at the cut — the other outputs carry on, this surface draws from its first ready frame (shown before {was:?}, ready {held:?})", self.path, CUT_WAIT.as_millis());
                return Ok(None);
            }
            s = cv.wait_timeout(s, left).unwrap_or_else(|e| e.into_inner()).0;
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn ahead_walks_across_the_region_wrap() {
        use super::{ahead_of, succ};
        // 2327 frames, a region 0–14.2 s at 29.97 fps: its last frame 425, back to 0.
        let w = Some((425usize, 0usize));
        assert_eq!(succ(425, 2327, w), 0, "after the region's last frame: its first");
        assert_eq!(succ(424, 2327, w), 425);
        assert_eq!(succ(2326, 2327, None), 0, "no region: the file's own wrap");
        assert_eq!(ahead_of(423, 0, 2327, w, 4), Some(3), "frame 0 is 3 frames ahead of 423 — read ahead, kept");
        assert_eq!(ahead_of(423, 1, 2327, w, 4), Some(4));
        assert_eq!(ahead_of(423, 426, 2327, w, 6), None, "426 is never shown from 423: the region wraps first");
        assert_eq!(ahead_of(10, 9, 2327, w, 6), None, "behind: not kept");
    }

    #[test]
    fn index_at_is_frame_ats_rule() {
        let pts = [83_333i64, 125_000, 166_667, 208_333];
        assert_eq!(super::index_at(&pts, 0), 0, "before the first frame: the first");
        assert_eq!(super::index_at(&pts, 83_331), 0, "within 2 µs of a frame: that frame");
        assert_eq!(super::index_at(&pts, 125_001), 1);
        assert_eq!(super::index_at(&pts, 166_665), 2, "2 µs before a frame counts as it");
        assert_eq!(super::index_at(&pts, 166_664), 1, "3 µs before: the one before");
        assert_eq!(super::index_at(&pts, 9_000_000), 3, "past the end: the last");
    }
}
