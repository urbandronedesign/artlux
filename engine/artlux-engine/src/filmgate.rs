//! HOW MANY FILM DECODERS ARE OPENED AND CLOSED AT ONCE, and never on the render thread (2026-12-24).
//!
//! A decoder owns a D3D11 device. Making one or letting it go takes tens of milliseconds, and the driver does them one
//! after the other: strips that changed film every moment let decoders go on the render thread (an opener's answer nobody
//! took, dropped with its channel) and every output and the whole wire stood still for 0.7 to 1.3 s.
//!
//! So whatever holds a decoder is let go through `close`: one thread, one after the other (another only when one is stuck). And a host that names many films
//! at once (`filmReady`, runtime.rs header) has them opened at most OPENS at a time, in `turn`s.

use std::collections::{HashMap, VecDeque};
use std::sync::{Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

pub const OPENS: usize = 2;
/// With this many still waiting to be closed no further one is opened: each holds video memory.
const CLOSING_MAX: usize = 6;
/// A film not asked for in this long is wanted no more (each tick asks for those it draws).
const WANTED: Duration = Duration::from_millis(250);

/// An open or a close that takes longer than this is stuck in the driver, as far as anybody can tell: it is said, and no
/// other film waits for it any longer.
pub const STUCK: Duration = Duration::from_secs(30);
const LATE: Duration = Duration::from_secs(5);
/// Closing threads: one, and another only beside one that is stuck.
const CLOSERS: usize = 3;

type Job = Box<dyn FnOnce() + Send>;
/// A close under way: its thread's number, since when, and whether its lateness was said.
struct Run { id: u64, since: Instant, said: bool }
struct Gate { opening: Vec<(u64, Instant)>, waiting: VecDeque<Job>, running: Vec<Run>, closers: usize, next: u64 }
static GATE: Mutex<Gate> = Mutex::new(Gate { opening: Vec::new(), waiting: VecDeque::new(), running: Vec::new(), closers: 0, next: 0 });
static MORE: Condvar = Condvar::new();
fn gate() -> MutexGuard<'static, Gate> { GATE.lock().unwrap_or_else(|e| e.into_inner()) }

impl Gate {
    fn stuck(&self, now: Instant) -> usize { self.running.iter().filter(|r| now.saturating_duration_since(r.since) >= STUCK).count() }
    /// How many films may be opened now, beside those that are being opened. What is stuck counts no more: with one that
    /// never returned, no film at all was opened again until the engine was.
    fn free(&self, now: Instant) -> usize {
        let stuck = self.stuck(now);
        if stuck < CLOSERS && self.waiting.len() + self.running.len() - stuck >= CLOSING_MAX { return 0; }
        OPENS.saturating_sub(self.opening.iter().filter(|(_, at)| now.saturating_duration_since(*at) < STUCK).count())
    }
    /// Another closing thread wanted: none, or all of them stuck.
    fn short(&self, now: Instant) -> bool { !self.waiting.is_empty() && self.closers < CLOSERS && self.closers <= self.stuck(now) }
}

struct Any<T>(T);
// SAFETY: for `close` only: the value is moved whole to the closing thread and dropped there, nothing else reads it. Its
// COM objects are in the multithreaded apartment (preroll.rs module note), which that thread joins.
unsafe impl<T> Send for Any<T> {}
impl<T> Any<T> { fn done(self) { drop(self.0); } }   // the WHOLE wrapper into the closure (mp4worker.rs `Moved`)

/// Let `v` go on the closing thread. Never waits.
pub fn close<T: 'static>(v: T) {
    let v = Any(v);
    gate().waiting.push_back(Box::new(move || v.done()));
    MORE.notify_one();
    watch();
}

/// Is a close late? Said once; and one that is stuck gets another thread beside it. Asked with every close, and in every
/// tick by a host that opens films all day (runtime.rs).
pub fn watch() {
    let now = Instant::now();
    let mut g = gate();
    let left = g.waiting.len();
    for r in g.running.iter_mut().filter(|r| !r.said && now.saturating_duration_since(r.since) >= LATE) {
        r.said = true;
        eprintln!("artlux-engine: mp4: closing a film takes more than {} s ({left} more wait to be closed)", LATE.as_secs());
    }
    if g.short(now) {
        g.closers += 1;
        if std::thread::Builder::new().name("film close".into()).spawn(closer).is_err() { g.closers -= 1; }   // the next one asks again
    }
}

fn closer() {
    #[cfg(windows)]
    unsafe { let _ = windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_MULTITHREADED); }
    /// Off the list however the close ended.
    struct Done(u64);
    impl Drop for Done { fn drop(&mut self) { gate().running.retain(|r| r.id != self.0); } }
    loop {
        let (job, done, at) = {
            let mut g = gate();
            loop {
                // It was stuck, and another has its place.
                if g.closers > 1 && g.running.len() + 1 < g.closers { g.closers -= 1; return; }
                let at = Instant::now();
                if let Some(job) = g.waiting.pop_front() { g.next += 1; let id = g.next; g.running.push(Run { id, since: at, said: false }); break (job, Done(id), at); }
                g = MORE.wait(g).unwrap_or_else(|e| e.into_inner());
            }
        };
        // A close that panics (it is the driver's code, and wgpu's) must not take the thread, and all later closes, with it.
        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(job)).is_err() { eprintln!("artlux-engine: mp4: closing a film failed (the next ones go on)"); }
        drop(done);
        if at.elapsed() > Duration::from_millis(250) { eprintln!("artlux-engine: mp4: closing a film took {:.0} ms (off the render thread)", at.elapsed().as_secs_f64() * 1e3); }
    }
}

/// One open under way, from before its thread starts until that thread has answered.
pub struct Opening(u64);
impl Opening { pub fn start() -> Opening { let mut g = gate(); g.next += 1; let id = g.next; g.opening.push((id, Instant::now())); Opening(id) } }
impl Drop for Opening { fn drop(&mut self) { gate().opening.retain(|o| o.0 != self.0); } }

/// Is this error about the FILE itself: the same again, however often it is tried? Any other one (no memory, no device, a
/// file somebody else holds, silence) may be gone in a moment; one that is not known counts as such, since a try too many
/// costs one open.
pub fn about_the_file(e: &str) -> bool {
    // The machine's trouble also comes through the decoder's calls: no memory, too little of a resource, a lost device.
    if ["(os error", "0x8007000E", "0x80070008", "0x800705AA", "0x887A"].iter().any(|k| e.contains(k)) { return false; }
    ["NAL unit", "moov", "mvhd", "fragmented MP4", "no video track", "no mdhd", "no minf", "no stbl", "stsd", "video (the engine decodes", "sample entry", "avcC", "hvcC", "stts", "stsz", "stsc",
        "chunk offsets", "sample table", "failed to fill whole buffer", "refuses this stream", "gives no NV12", ": decode: ", "takes no input and gives no output", "no frame at", "colour space"].iter().any(|k| e.contains(k))
}
/// When to try again a film that could not be opened: soon, then rarely (each try is an open like any other).
pub fn again_in(tries: u32) -> Duration { Duration::from_secs([5, 30, 180][tries.min(2) as usize]) }
/// …and one that broke while it played: its place in time moves on, past what is damaged.
pub fn reopen_in(tries: u32) -> Duration { Duration::from_secs([1, 5, 30, 180][tries.min(3) as usize]) }

/// Who waits to open a film, by source key: its place in the line, and when it last asked.
#[derive(Default)]
pub struct Line { waiting: HashMap<String, (u64, Instant)>, next: u64 }

impl Line {
    /// May `key` open its film now? The place belongs to the KEY, not to the file: a strip whose film changes while it waits
    /// keeps its place and opens the newest one, and the films in between are never opened. First come, first served, so
    /// nobody waits for ever; a key that stopped asking holds nobody up.
    pub fn turn(&mut self, key: &str) -> bool {
        let now = Instant::now();
        let free = gate().free(now);
        self.turn_at(key, free, now)
    }
    fn turn_at(&mut self, key: &str, free: usize, now: Instant) -> bool {
        self.waiting.retain(|k, (_, at)| k == key || now.saturating_duration_since(*at) < WANTED);
        let next = &mut self.next;
        let place = { let e = self.waiting.entry(key.to_string()).or_insert_with(|| { *next += 1; (*next, now) }); e.1 = now; e.0 };
        let go = self.waiting.values().filter(|(p, _)| *p < place).count() < free;
        if go { self.waiting.remove(key); }
        go
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_at_a_time_first_come_first_served() {
        let (mut l, t) = (Line::default(), Instant::now());
        for k in ["a", "b", "c"] { assert!(!l.turn_at(k, 0, t)); }
        assert!(!l.turn_at("c", 2, t), "a and b came first");
        assert!(l.turn_at("b", 2, t));
        assert!(!l.turn_at("c", 1, t), "a still waits before it");
        assert!(l.turn_at("a", 1, t));
        assert!(l.turn_at("c", 1, t));
    }

    #[test]
    fn a_key_that_stopped_asking_holds_nobody_up() {
        let (mut l, t) = (Line::default(), Instant::now());
        assert!(!l.turn_at("gone", 0, t));
        assert!(!l.turn_at("b", 1, t + Duration::from_millis(100)));
        assert!(l.turn_at("b", 1, t + Duration::from_millis(300)));
    }

    #[test]
    fn a_strip_that_changes_film_all_the_time_gets_its_turn() {
        // One slot, free every tenth tick. "s" asks in every tick (its film changes: `turn` never hears of it), new keys keep coming.
        let (mut l, t) = (Line::default(), Instant::now());
        let mut got = 0;
        for n in 0..100u32 {
            let now = t + Duration::from_millis(16) * n;
            let free = usize::from(n % 10 == 9);
            let mine = l.turn_at("s", free, now); got += usize::from(mine);
            let free = if mine { 0 } else { free };
            let k = format!("n{}", n / 5); let _ = l.turn_at(&k, free, now);
        }
        assert!(got >= 3, "{got}");
    }

    #[test]
    fn what_is_closed_goes_on_the_other_thread() {
        struct D(std::sync::mpsc::Sender<std::thread::ThreadId>);
        impl Drop for D { fn drop(&mut self) { let _ = self.0.send(std::thread::current().id()); } }
        let (tx, rx) = std::sync::mpsc::channel();
        close(D(tx));
        assert_ne!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), std::thread::current().id());
    }

    #[test]
    fn a_close_that_panics_or_hangs_stops_nothing() {
        struct Bad; impl Drop for Bad { fn drop(&mut self) { panic!("a close that fails, on purpose"); } }
        struct D(std::sync::mpsc::Sender<()>); impl Drop for D { fn drop(&mut self) { let _ = self.0.send(()); } }
        let (tx, rx) = std::sync::mpsc::channel();
        close(Bad); close(D(tx));
        rx.recv_timeout(Duration::from_secs(5)).expect("the thread lives");
        // By the clock alone: what is under way for too long holds nobody up, and gets a thread beside it.
        let t = Instant::now();
        let later = t + STUCK;
        let run = |id| Run { id, since: t, said: false };
        let some = |n: usize| (0..n).map(|_| Box::new(|| {}) as Job).collect::<VecDeque<_>>();
        let mut g = Gate { opening: vec![(1, t), (2, t)], waiting: some(5), running: vec![run(3)], closers: 1, next: 3 };
        assert_eq!((g.free(t), g.short(t)), (0, false), "six to be closed: each holds video memory");
        assert_eq!((g.free(later), g.short(later)), (2, true), "the close is stuck, and so are the two opens");
        g.waiting = some(6);
        assert_eq!(g.free(later), 0, "the second thread closes these first");
        (g.running, g.closers) = (vec![run(3), run(4), run(5)], 3);
        assert_eq!((g.free(later), g.short(later)), (2, false), "all threads stuck: the films are still opened");
    }

    #[test]
    fn what_is_tried_again() {
        for e in ["f.mp4: no moov box", "f.mp4: the decoder refuses this stream: bad (0xC00D36B4)", "f.mp4: decode: Unspecified error (0x80004005)", "failed to fill whole buffer", "an MP4 in colour space bt2020/?/?/None (the engine draws BT.709 limited range only)"] { assert!(about_the_file(e), "{e}"); }
        for e in ["f.mp4: decode: Not enough memory (0x8007000E)", "f.mp4: the graphics device did not copy a frame in 2 s", "f.mp4: the graphics device is lost: x (0x887A0005)", "D3D11CreateDevice (video): x", "the decoder gave no picture in 10 s",
            "f.mp4: The process cannot access the file because it is being used by another process. (os error 32)", "something new"] { assert!(!about_the_file(e), "{e}"); }
        assert_eq!([again_in(0), again_in(1), again_in(2), again_in(99)].map(|d| d.as_secs()), [5, 30, 180, 180]);
    }
}
