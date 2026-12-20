//! VP — SMPTE LTC DECODER (plans/virtual-production.md §5.3): timecode read off an audio input, so every recorded
//! tracking sample and the transport can carry the same clock the camera and the sound recordist use.
//!
//! LTC (SMPTE 12M) is an 80-bit word per video frame, BIPHASE-MARK coded: the level flips at EVERY bit boundary,
//! and flips once more mid-bit for a 1. So the signal carries its own clock, and the code is insensitive to polarity
//! (only the *presence* of transitions matters — an inverted XLR pin swaps nothing) and to playback direction (a bit
//! cell is time-symmetric). Each word ends in the sync word, bits 64–79 transmitted as 0011111111111101; played
//! backwards the decoder sees 1011111111111100 FIRST and then the rest of the word in reverse order.
//!
//! The decoder is written from the spec, in the shape libltc made standard, not from its code:
//!   1. EDGES: an adaptive slicer — the signal's own peak/trough tracked with a slow decay, the midpoint as the
//!      threshold (which absorbs any DC offset), ±10 % of the peak-to-peak as HYSTERESIS (so noise riding on a flat
//!      level never makes an edge; not more, because the trackers' peaks INCLUDE the noise — at 0.1 amplitude under
//!      −30 dBFS noise a ±20 % band reached the signal's own level and edges waited for a lucky noise sample), and the edge time interpolated between the two samples that straddle it.
//!   2. BITS: the interval between edges is either a whole bit (a 0) or a half bit (half of a 1, which come in pairs),
//!      told apart against an ADAPTIVE bit-period estimate (< ¾ period = half). The estimate follows every decoded bit
//!      with a quarter-step low-pass, which is what lets it ride vari-speed; it is clamped to the 24–30 fps ±10 %
//!      band (with margin) and RE-SEEDED mid-band when no sync word has been seen for three words — from that seed
//!      the ¾ threshold separates halves and wholes across the whole band, so a jump in rate recovers.
//!   3. WORDS: an 80-bit window; a frame is emitted when the forward sync word ends it or the reversed one starts it,
//!      AND its BCD fields are in range (random bits matching 16 sync bits and every BCD range by chance are rare
//!      enough that noise produces nothing in the tests).
//!
//! Std only, so `rustc --test` checks it standalone. Where the samples come from (the JUCE device, a WASAPI reader,
//! a file) is the caller's business; mono f32 at any rate is all this needs.

use std::collections::VecDeque;

/// One decoded LTC word.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LtcFrame {
    pub hours: u8,
    pub minutes: u8,
    pub seconds: u8,
    pub frames: u8,
    /// Bit 10. Drop-frame counting (29.97: frames 0 and 1 skipped each minute but every tenth).
    pub drop_frame: bool,
    /// Bit 11. Colour-frame lock flag.
    pub color_frame: bool,
    /// The eight binary groups, UB1 in bits 0–3 … UB8 in bits 28–31 (each group LSB-first as transmitted).
    pub user_bits: u32,
    /// The four rate-dependent flag bits, raw: bit 27 → 0x1, bit 43 → 0x2, bit 58 → 0x4, bit 59 → 0x8. Which one is
    /// the polarity-correction bit depends on the rate (27 at 24/30, 59 at 25 — see `polarity_correction`), and the
    /// rate is not in the word, so they are handed over undigested.
    pub flags: u8,
    /// The word holds an even number of ones — what a correctly set polarity-correction bit guarantees. Informational:
    /// this decoder reads transitions, so a word with a wrong parity bit still decodes; a false here is a sender quirk.
    pub parity_even: bool,
    /// Index, in the whole stream pushed so far, of the sample where this word's first RECEIVED bit begins (bit 0 when
    /// forward, bit 79 when reverse). Within a sample or two of the true edge (slicer hysteresis, interpolation).
    pub sample_offset: u64,
    /// Decoded from LTC played backwards (shuttle / reverse playback).
    pub reverse: bool,
}

impl LtcFrame {
    /// The polarity-correction (biphase phase-correction) bit, given the rate family: bit 59 at 25 fps, bit 27 at
    /// 24 / 29.97 / 30.
    pub fn polarity_correction(&self, fps25: bool) -> bool {
        if fps25 { self.flags & 0x8 != 0 } else { self.flags & 0x1 != 0 }
    }
}

/// "HH:MM:SS:FF", or "HH:MM:SS;FF" for drop-frame (the convention every timecode display uses).
pub fn timecode_string(f: &LtcFrame) -> String {
    format!("{:02}:{:02}:{:02}{}{:02}", f.hours, f.minutes, f.seconds, if f.drop_frame { ';' } else { ':' }, f.frames)
}

/// The sync word as transmitted (bits 64 → 79), and as received when played backwards (79 → 64).
const SYNC_FWD: [bool; 16] = [false, false, true, true, true, true, true, true, true, true, true, true, true, true, false, true];
const SYNC_REV: [bool; 16] = [true, false, true, true, true, true, true, true, true, true, true, true, true, true, false, false];

/// Bit-rate band, bits per second. LTC is 80 bits × 24..30 fps = 1920..2400; ±10 % vari-speed makes it 1728..2640;
/// the clamp leaves margin either side. SEED sits where the ¾-period threshold falls between the longest half bit
/// (24 fps −10 %) and the shortest whole bit (30 fps +10 %), so a decoder re-seeded there locks to any rate in band.
const MIN_BPS: f64 = 1500.0;
const MAX_BPS: f64 = 3000.0;
const SEED_BPS: f64 = 2200.0;
/// Below this peak-to-peak the input is treated as silence: no edges, so a muted line decodes nothing rather than
/// slicing the noise floor. −46 dBFS p-p; the quietest LTC the spec cares about (0.05 amplitude) is 0.1.
const SILENCE_PP: f32 = 0.005;

pub struct LtcDecoder {
    sr: f64,
    /// Index of the next sample `push` will see — the stream clock all offsets are in.
    pos: u64,
    primed: bool,
    prev: f32,
    /// The pre-filter: a moving average over `box_len` samples (~3 at 44.1/48 kHz). LTC's energy sits below ~5 kHz
    /// and its edges are specified 25–50 µs slow anyway, so the box costs no timing — it delays every edge by the same
    /// (len − 1)/2 samples, which is subtracted — and it takes the white noise down by √len before the slicer sees it.
    box_buf: [f32; 8],
    box_len: usize,
    box_at: usize,
    box_sum: f32,
    hi: f32,
    lo: f32,
    /// Per-sample decay of the peak trackers toward each other: a 20 ms time constant — dozens of bits, so the trackers
    /// sag only ~2 % across the longest flat stretch (one whole bit) yet follow a fader within a few frames.
    decay: f32,
    high: bool,
    last_edge: Option<f64>,
    /// The bit period estimate, samples.
    period: f64,
    /// Start time of an unpaired half bit (the edge before it), awaiting its second half.
    half: Option<f64>,
    /// The last ≤ 80 bits in RECEIVED order, each with the stream time its cell began.
    bits: VecDeque<(bool, f64)>,
    since_sync: u32,
}

impl LtcDecoder {
    pub fn new(sample_rate: u32) -> Self {
        let sr = sample_rate.max(1) as f64;
        LtcDecoder {
            sr,
            pos: 0,
            primed: false,
            prev: 0.0,
            box_buf: [0.0; 8],
            box_len: ((sr / 16000.0).round() as usize).clamp(1, 8),
            box_at: 0,
            box_sum: 0.0,
            hi: 0.0,
            lo: 0.0,
            decay: (1.0 / (sr * 0.020)) as f32,
            high: false,
            last_edge: None,
            period: sr / SEED_BPS,
            half: None,
            bits: VecDeque::with_capacity(81),
            since_sync: 0,
        }
    }

    /// The rate the decoder is currently locked to, frames per second (bit rate / 80). Meaningful once frames decode;
    /// it moves with vari-speed, which is what a chase mode needs to slew the transport.
    pub fn fps_estimate(&self) -> f64 {
        self.sr / (self.period * 80.0)
    }

    /// Feed the next samples of the stream (any chunk size — the state carries across calls, so a stream split
    /// anywhere decodes identically). Returns the words completed inside this chunk, in stream order.
    pub fn push(&mut self, samples: &[f32]) -> Vec<LtcFrame> {
        let mut out = Vec::new();
        let delay = (self.box_len as f64 - 1.0) * 0.5;
        for &raw in samples {
            let n = self.pos as f64 - delay;
            self.pos += 1;
            let raw = if raw.is_finite() { raw } else { 0.0 };
            if !self.primed {
                // Fill the box with the first sample so the average starts at the signal, not at a step from zero.
                self.box_buf = [raw; 8];
                self.box_sum = raw * self.box_len as f32;
            }
            self.box_sum += raw - self.box_buf[self.box_at];
            self.box_buf[self.box_at] = raw;
            self.box_at = (self.box_at + 1) % self.box_len;
            let x = self.box_sum / self.box_len as f32;
            if !self.primed {
                self.primed = true;
                self.prev = x;
                self.hi = x;
                self.lo = x;
                continue;
            }
            // Peak / trough trackers: jump to a new extreme, otherwise sag toward each other.
            let span = self.hi - self.lo;
            self.hi = if x > self.hi { x } else { self.hi - span * self.decay };
            self.lo = if x < self.lo { x } else { self.lo + span * self.decay };
            let pp = self.hi - self.lo;
            if pp >= SILENCE_PP {
                let mid = 0.5 * (self.hi + self.lo);
                let h = 0.1 * pp;
                let thr = if self.high { mid - h } else { mid + h };
                let crossed = if self.high { x < thr } else { x > thr };
                if crossed {
                    self.high = !self.high;
                    // Interpolated crossing between the previous sample (n − 1) and this one. Rising edges are timed at
                    // +h and falling at −h, so on symmetric edges both are late by the same amount and the INTERVALS —
                    // all the bit logic reads — are unbiased.
                    let d = x - self.prev;
                    let frac = if d.abs() > 1e-12 { ((thr - self.prev) / d).clamp(0.0, 1.0) as f64 } else { 1.0 };
                    self.edge(n - 1.0 + frac, &mut out);
                }
            }
            self.prev = x;
        }
        out
    }

    fn edge(&mut self, t: f64, out: &mut Vec<LtcFrame>) {
        let Some(le) = self.last_edge.replace(t) else { return };
        let iv = t - le;
        if iv > 2.0 * self.sr / MIN_BPS {
            // A dropout (cable pulled, transport stopped): no word spans it, so whatever was assembling is gone.
            self.half = None;
            self.bits.clear();
            return;
        }
        if iv < 0.75 * self.period {
            match self.half.take() {
                None => self.half = Some(le),
                Some(start) => {
                    self.adapt(t - start);
                    self.bit(true, start, out);
                }
            }
        } else {
            // A whole bit with a half still pending means the halves were paired out of phase (we joined mid-1, or a
            // glitch). Drop the orphan: the word in progress is lost, but the next 0 re-phases the pairing — and the
            // sync word opens with two 0s, so it is always read in phase.
            self.half = None;
            self.adapt(iv);
            self.bit(false, le, out);
        }
    }

    fn adapt(&mut self, measured: f64) {
        self.period += (measured - self.period) * 0.25;
        self.period = self.period.clamp(self.sr / MAX_BPS, self.sr / MIN_BPS);
    }

    fn bit(&mut self, b: bool, start: f64, out: &mut Vec<LtcFrame>) {
        self.bits.push_back((b, start));
        if self.bits.len() > 80 {
            self.bits.pop_front();
        }
        self.since_sync += 1;
        if self.since_sync > 240 {
            // Three words without a sync: we are locked to the wrong rate (or there is no LTC). Re-seed mid-band.
            self.period = self.sr / SEED_BPS;
            self.since_sync = 0;
        }
        if self.bits.len() < 80 {
            return;
        }
        let fwd = self.bits.iter().skip(64).zip(SYNC_FWD.iter()).all(|(a, &s)| a.0 == s);
        let rev = !fwd && self.bits.iter().take(16).zip(SYNC_REV.iter()).all(|(a, &s)| a.0 == s);
        if !fwd && !rev {
            return;
        }
        let mut w = [false; 80];
        for (i, (b, _)) in self.bits.iter().enumerate() {
            // Reverse: the first bit received is bit 79, the last is bit 0.
            w[if fwd { i } else { 79 - i }] = *b;
        }
        // The word starts one bit period before its SECOND bit, not at the edge recorded for its first: that edge is
        // the one most likely to be wrong — on the first word after lock-in it can be a noise crossing, or the first of a
        // pair of halves that was paired out of phase — while the edge ending bit 0 is the boundary a sync-checked word
        // vouches for.
        let start = (self.bits[1].1 - self.period).max(0.0).round() as u64;
        if let Some(f) = parse(&w, start, rev) {
            out.push(f);
            self.since_sync = 0;
            self.bits.clear();
        }
    }
}

/// An LSB-first field of `len` bits at `at`.
fn field(w: &[bool; 80], at: usize, len: usize) -> u8 {
    (0..len).fold(0u8, |v, i| v | ((w[at + i] as u8) << i))
}

/// The word's fields, or None when a BCD digit is out of range (a sync-word false positive in noise).
fn parse(w: &[bool; 80], sample_offset: u64, reverse: bool) -> Option<LtcFrame> {
    let (fu, ft) = (field(w, 0, 4), field(w, 8, 2));
    let (su, st) = (field(w, 16, 4), field(w, 24, 3));
    let (mu, mt) = (field(w, 32, 4), field(w, 40, 3));
    let (hu, ht) = (field(w, 48, 4), field(w, 56, 2));
    if fu > 9 || su > 9 || mu > 9 || hu > 9 {
        return None;
    }
    let (frames, seconds, minutes, hours) = (ft * 10 + fu, st * 10 + su, mt * 10 + mu, ht * 10 + hu);
    if frames > 29 || seconds > 59 || minutes > 59 || hours > 23 {
        return None;
    }
    let mut user_bits = 0u32;
    for (g, at) in [4usize, 12, 20, 28, 36, 44, 52, 60].iter().enumerate() {
        user_bits |= (field(w, *at, 4) as u32) << (4 * g);
    }
    let flags = (w[27] as u8) | (w[43] as u8) << 1 | (w[58] as u8) << 2 | (w[59] as u8) << 3;
    Some(LtcFrame {
        hours,
        minutes,
        seconds,
        frames,
        drop_frame: w[10],
        color_frame: w[11],
        user_bits,
        flags,
        parity_even: w.iter().filter(|&&b| b).count() % 2 == 0,
        sample_offset,
        reverse,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Clone, Copy, Debug, PartialEq)]
    struct Tc {
        h: u8,
        m: u8,
        s: u8,
        f: u8,
    }

    /// The next frame of a count at `fps` (nominal 24/25/30), drop-frame skipping frames 0 and 1 at each minute but
    /// every tenth.
    fn next(t: Tc, fps: u8, df: bool) -> Tc {
        let mut t = t;
        t.f += 1;
        if t.f >= fps {
            t.f = 0;
            t.s += 1;
            if t.s >= 60 {
                t.s = 0;
                t.m += 1;
                if t.m >= 60 {
                    t.m = 0;
                    t.h = (t.h + 1) % 24;
                }
                if df && t.m % 10 != 0 {
                    t.f = 2;
                }
            }
        }
        t
    }

    /// The 80 bits of a word, polarity bit set (27, or 59 at 25 fps) so the word holds an even number of ones.
    fn word(t: Tc, df: bool, ub: u32, fps25: bool) -> [bool; 80] {
        let mut w = [false; 80];
        let mut put = |at: usize, len: usize, v: u32| {
            for i in 0..len {
                w[at + i] = (v >> i) & 1 == 1;
            }
        };
        put(0, 4, (t.f % 10) as u32);
        put(8, 2, (t.f / 10) as u32);
        put(16, 4, (t.s % 10) as u32);
        put(24, 3, (t.s / 10) as u32);
        put(32, 4, (t.m % 10) as u32);
        put(40, 3, (t.m / 10) as u32);
        put(48, 4, (t.h % 10) as u32);
        put(56, 2, (t.h / 10) as u32);
        for (g, at) in [4usize, 12, 20, 28, 36, 44, 52, 60].iter().enumerate() {
            put(*at, 4, (ub >> (4 * g)) & 0xF);
        }
        w[10] = df;
        w[64..80].copy_from_slice(&SYNC_FWD);
        let ones = w.iter().filter(|&&b| b).count();
        w[if fps25 { 59 } else { 27 }] = ones % 2 == 1;
        w
    }

    /// Biphase-mark render: per word its own bit period (samples), so a test can change speed mid-stream. Each output
    /// sample is the BOX-FILTERED level over its interval — an edge mid-sample gives an intermediate value, like a
    /// real converter's band-limited edge. Returns the samples and each word's start time (samples).
    fn render(words: &[[bool; 80]], periods: &[f64]) -> (Vec<f32>, Vec<f64>) {
        let mut edges = Vec::new();
        let mut starts = Vec::new();
        let mut t = 10.0;
        for (w, &p) in words.iter().zip(periods) {
            starts.push(t);
            for &b in w.iter() {
                edges.push(t);
                if b {
                    edges.push(t + p * 0.5);
                }
                t += p;
            }
        }
        edges.push(t); // the boundary that closes the last bit
        let n = (t + 2.0 * periods[periods.len() - 1]).ceil() as usize;
        let mut out = vec![0f32; n];
        let (mut level, mut ei) = (-1.0f64, 0usize);
        for (i, o) in out.iter_mut().enumerate() {
            let (a, b) = (i as f64, i as f64 + 1.0);
            let (mut acc, mut cur) = (0.0, a);
            while ei < edges.len() && edges[ei] < b {
                let e = edges[ei].max(a);
                acc += level * (e - cur);
                cur = e;
                level = -level;
                ei += 1;
            }
            acc += level * (b - cur);
            *o = acc as f32;
        }
        (out, starts)
    }

    struct Gen {
        tcs: Vec<Tc>,
        samples: Vec<f32>,
        starts: Vec<f64>,
    }

    fn gen(sr: f64, fps: f64, df: bool, start: Tc, count: usize, ub: impl Fn(usize) -> u32, speed: impl Fn(usize) -> f64) -> Gen {
        let nominal = fps.round() as u8;
        let mut tcs = vec![start];
        for _ in 1..count {
            tcs.push(next(*tcs.last().unwrap(), nominal, df));
        }
        let words: Vec<_> = tcs.iter().enumerate().map(|(i, &t)| word(t, df, ub(i), nominal == 25)).collect();
        let periods: Vec<_> = (0..count).map(|i| sr / (fps * 80.0 * speed(i))).collect();
        let (samples, starts) = render(&words, &periods);
        Gen { tcs, samples, starts }
    }

    fn decode(sr: u32, s: &[f32]) -> Vec<LtcFrame> {
        LtcDecoder::new(sr).push(s)
    }

    /// The decoded words are a contiguous run of the generated ones, missing at most the first two (lock-in), with
    /// the right sample offsets.
    fn check(g: &Gen, d: &[LtcFrame], reverse: bool) {
        assert!(d.len() + 2 >= g.tcs.len(), "decoded {} of {}", d.len(), g.tcs.len());
        let tc = |f: &LtcFrame| Tc { h: f.hours, m: f.minutes, s: f.seconds, f: f.frames };
        let order: Vec<usize> = if reverse { (0..g.tcs.len()).rev().collect() } else { (0..g.tcs.len()).collect() };
        let k0 = order.iter().position(|&i| g.tcs[i] == tc(&d[0])).expect("first decoded word not in the stream");
        for (j, f) in d.iter().enumerate() {
            let i = order[k0 + j];
            assert_eq!(tc(f), g.tcs[i], "word {j}");
            assert_eq!(f.reverse, reverse);
            assert!(f.parity_even);
            if !reverse {
                assert!((f.sample_offset as f64 - g.starts[i]).abs() <= 2.0, "offset {} vs {}", f.sample_offset, g.starts[i]);
            }
        }
    }

    const T0: Tc = Tc { h: 10, m: 59, s: 58, f: 0 };

    #[test]
    fn forward_rates_and_sample_rates() {
        for &(sr, fps) in &[(48000u32, 25.0), (48000, 24.0), (48000, 30.0), (44100, 25.0), (44100, 24.0), (44100, 30.0), (96000, 25.0)] {
            let g = gen(sr as f64, fps, false, T0, 60, |_| 0, |_| 1.0);
            let d = decode(sr, &g.samples);
            check(&g, &d, false);
            assert!(!d[0].drop_frame);
            let mut dec = LtcDecoder::new(sr);
            dec.push(&g.samples);
            assert!((dec.fps_estimate() - fps).abs() < 0.1, "{sr} {fps}: {}", dec.fps_estimate());
        }
    }

    #[test]
    fn drop_frame_2997() {
        let start = Tc { h: 0, m: 0, s: 59, f: 15 };
        for &sr in &[48000u32, 44100] {
            let g = gen(sr as f64, 30000.0 / 1001.0, true, start, 40, |_| 0, |_| 1.0);
            let d = decode(sr, &g.samples);
            check(&g, &d, false);
            assert!(d.iter().all(|f| f.drop_frame));
            let s: Vec<String> = d.iter().map(timecode_string).collect();
            let i = s.iter().position(|x| x == "00:00:59;29").unwrap();
            assert_eq!(s[i + 1], "00:01:00;02"); // ;00 and ;01 dropped
        }
        // …but not at a tenth minute.
        let g = gen(48000.0, 30000.0 / 1001.0, true, Tc { h: 0, m: 9, s: 59, f: 28 }, 6, |_| 0, |_| 1.0);
        let s: Vec<String> = decode(48000, &g.samples).iter().map(timecode_string).collect();
        assert!(s.contains(&"00:10:00;00".to_string()), "{s:?}");
    }

    #[test]
    fn user_bits_round_trip() {
        let ub = |i: usize| 0x1234_5678u32.wrapping_mul(i as u32 + 1) ^ 0xA5C3_0F96;
        let g = gen(48000.0, 25.0, false, T0, 30, ub, |_| 1.0);
        let d = decode(48000, &g.samples);
        check(&g, &d, false);
        for f in &d {
            let i = g.tcs.iter().position(|t| t.f == f.frames && t.s == f.seconds && t.m == f.minutes).unwrap();
            assert_eq!(f.user_bits, ub(i));
        }
    }

    #[test]
    fn inverted_polarity() {
        let g = gen(48000.0, 25.0, false, T0, 40, |_| 7, |_| 1.0);
        let inv: Vec<f32> = g.samples.iter().map(|x| -x).collect();
        check(&g, &decode(48000, &inv), false);
    }

    #[test]
    fn quiet_noisy_offset() {
        // Amplitude 0.1 (−20 dBFS), white noise at −30 dBFS rms (uniform, from an LCG), and a +0.3 DC offset.
        let g = gen(44100.0, 30.0, false, T0, 60, |_| 0, |_| 1.0);
        let mut seed = 0x1234_5678u32;
        let a = 10f32.powf(-30.0 / 20.0) * 3f32.sqrt();
        let s: Vec<f32> = g
            .samples
            .iter()
            .map(|x| {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                let u = (seed >> 8) as f32 / (1u32 << 24) as f32 * 2.0 - 1.0;
                0.3 + 0.1 * x + a * u
            })
            .collect();
        check(&g, &decode(44100, &s), false);
        // And the quietest the brief asks for, 0.05, clean.
        let s: Vec<f32> = g.samples.iter().map(|x| 0.05 * x).collect();
        check(&g, &decode(44100, &s), false);
    }

    #[test]
    fn speed_change() {
        // 25 fps, then a 5 % step up half way; and a slow ±10 % vari-speed sweep at 24 fps.
        let g = gen(48000.0, 25.0, false, T0, 80, |_| 0, |i| if i < 40 { 1.0 } else { 1.05 });
        check(&g, &decode(48000, &g.samples), false);
        let g = gen(48000.0, 24.0, false, T0, 120, |_| 0, |i| 1.0 + 0.1 * (i as f64 / 120.0 * std::f64::consts::TAU).sin());
        check(&g, &decode(48000, &g.samples), false);
        let g = gen(48000.0, 30.0, false, T0, 60, |_| 0, |i| if i < 30 { 0.9 } else { 1.1 });
        check(&g, &decode(48000, &g.samples), false);
    }

    #[test]
    fn chunked_push_is_identical() {
        let g = gen(48000.0, 25.0, false, T0, 40, |i| i as u32, |_| 1.0);
        let whole = decode(48000, &g.samples);
        let mut dec = LtcDecoder::new(48000);
        let mut parts = Vec::new();
        let sizes = [1usize, 7, 13, 101, 997, 3, 4096];
        let (mut at, mut k) = (0, 0);
        while at < g.samples.len() {
            let n = sizes[k % sizes.len()].min(g.samples.len() - at);
            parts.extend(dec.push(&g.samples[at..at + n]));
            at += n;
            k += 1;
        }
        assert_eq!(parts, whole);
        assert!(whole.len() >= 38);
    }

    #[test]
    fn reverse_playback() {
        let g = gen(48000.0, 25.0, false, T0, 40, |i| 0xF0F0_0000 | i as u32, |_| 1.0);
        let mut rev = g.samples.clone();
        rev.reverse();
        let d = decode(48000, &rev);
        check(&g, &d, true);
        // User bits survive the reversal too (the whole word is re-ordered, not just the timecode).
        for f in &d {
            assert_eq!(f.user_bits & 0xFFFF_0000, 0xF0F0_0000);
        }
    }

    #[test]
    fn silence_and_noise_decode_nothing() {
        assert!(decode(48000, &vec![0.0; 48000]).is_empty());
        let mut seed = 99u32;
        let n: Vec<f32> = (0..96000)
            .map(|_| {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                (seed >> 8) as f32 / (1u32 << 24) as f32 - 0.5
            })
            .collect();
        assert!(decode(48000, &n).is_empty());
    }

    #[test]
    fn strings_and_flags() {
        let f = LtcFrame { hours: 1, minutes: 2, seconds: 3, frames: 4, drop_frame: false, color_frame: false, user_bits: 0, flags: 0x8, parity_even: true, sample_offset: 0, reverse: false };
        assert_eq!(timecode_string(&f), "01:02:03:04");
        assert_eq!(timecode_string(&LtcFrame { drop_frame: true, ..f }), "01:02:03;04");
        assert!(f.polarity_correction(true) && !f.polarity_correction(false));
    }
}
