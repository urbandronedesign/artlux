//! Item 2c-2 — a small MP4 demuxer: the video track's samples, as the app's mp4box hands them to WebCodecs.
//!
//! WHY NOT the platform's own demux (Media Foundation's source reader): it names frames by its own clock,
//! and on these files that clock is not the app's — measured on WebCodecs-encoded H.264 (ctts present): the
//! reader labelled frames 0 and 1 both 0 µs and frame 2 33 333 µs, the right pictures under the wrong times;
//! and it handed back the encoder's padding rows blanked, where the app's decoder keeps them (yuv.rs reads
//! them). The app demuxes with mp4box and gives every sample its composition time; the engine does the
//! same, and feeds the decoder itself (mf.rs).
//!
//! A sample's time is the app's EXACTLY: `(cts / timescale) × 1e6`, coerced to an integer as an
//! EncodedVideoChunk's `long long` timestamp is (truncation) — the VideoFrame.timestamp the host sends.
//! THE EDIT LIST'S SHIFT (2026-12-20). The app's mp4Decoder takes the media_time of the track's first non-empty edit off
//! every sample's time (editShift); without it, on either side, B-frame H.264 drew every frame a frame or two late, held
//! its first frame ~100 ms at every loop and never showed its last two (test:video-loop, frame numbers off the wire).
//! HERE the samples keep their STORED times (`cts`, `ts_us`) — the decoder, its worker and the pre-roll all run on them,
//! as before: fed shifted (negative) times, Media Foundation stamped a frame 0 and a pre-rolled 5360x1080 film froze for
//! a whole scene (test:video-states). The shift is applied where the APP's time meets the file: `app_ts_us` is the
//! app's time of a sample (the engine's frame table, eval.rs), and `shift_us` is added to an app time before it asks the
//! decoder (runtime.rs, preroll.rs).
//!
//! Plain Rust on purpose — the macOS / Linux decoders will take the same samples.
//! Fragmented MP4 (moof) is not handled: refused, the app keeps that surface.

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Codec { Avc, Hevc }

pub struct Sample { pub offset: u64, pub size: u32, pub cts: i64, pub dur: u32, pub key: bool }

pub struct Track {
    pub codec: Codec,
    pub width: u32,
    pub height: u32,
    pub timescale: u32,
    /// The parameter sets (SPS / PPS, + VPS for HEVC) from avcC / hvcC, without start codes.
    pub params: Vec<Vec<u8>>,
    /// Bytes of each NAL's length prefix in a sample (avcC / hvcC lengthSizeMinusOne + 1).
    pub nal_len: usize,
    /// DECODE order, as stored.
    pub samples: Vec<Sample>,
    /// The edit list's shift (ticks): the app's time of a sample is its `cts` minus this (`app_ts_us`).
    pub shift: i64,
}

impl Track {
    /// The app's timestamp of a sample (µs, truncated like an EncodedVideoChunk's).
    pub fn ts_us(&self, s: &Sample) -> i64 { ((s.cts as f64 / self.timescale as f64) * 1e6) as i64 }
    pub fn dur_us(&self, s: &Sample) -> i64 { ((s.dur as f64 / self.timescale as f64) * 1e6) as i64 }
    /// The APP's time of a sample (µs): its stored time with the edit list's shift taken off, exactly as mp4Decoder
    /// computes it (`((cts − shift) / timescale) × 1e6`, truncated) — the frame table's times (eval.rs VidTable).
    pub fn app_ts_us(&self, s: &Sample) -> i64 { (((s.cts - self.shift) as f64 / self.timescale as f64) * 1e6) as i64 }
    /// The shift in µs — added to an app time to ask the decoder, which runs on stored times.
    pub fn shift_us(&self) -> i64 { ((self.shift as f64 / self.timescale as f64) * 1e6) as i64 }

    /// A sample as Annex B (start codes), with the parameter sets in front of a key frame — what a Media
    /// Foundation H.264 / H.265 decoder takes.
    pub fn annex_b(&self, s: &Sample, data: &[u8]) -> Result<Vec<u8>, String> {
        let mut out = Vec::with_capacity(data.len() + 64);
        if s.key { for p in &self.params { out.extend_from_slice(&[0, 0, 0, 1]); out.extend_from_slice(p); } }
        let mut i = 0;
        while i + self.nal_len <= data.len() {
            let mut n = 0usize;
            for b in &data[i..i + self.nal_len] { n = n << 8 | *b as usize; }
            i += self.nal_len;
            if i + n > data.len() { return Err("a NAL unit runs past its sample".into()); }
            out.extend_from_slice(&[0, 0, 0, 1]);
            out.extend_from_slice(&data[i..i + n]);
            i += n;
        }
        Ok(out)
    }
}

/// How many rows of `row` bytes a table says it has (its count is the u32 at 4, the rows begin at 8) — CHECKED against the
/// table itself. A list collected by an unchecked count reserves for all of it first: 2³² rows were 68 GB, and a failed
/// reservation ends the process, whatever catches panics (found by the CI runner, 2027-01-02).
fn rows(b: &[u8], row: usize, what: &str) -> Result<usize, String> {
    let n = b.get(4..8).map(be).unwrap_or(0) as usize;
    if n > b.len().saturating_sub(8) / row { return Err(format!("damaged file: its {what} table is shorter than it says")); }
    Ok(n)
}

fn be(b: &[u8]) -> u64 { b.iter().fold(0u64, |a, &x| a << 8 | x as u64) }

/// The boxes in `b`: (type, body).
fn boxes(b: &[u8]) -> Vec<([u8; 4], &[u8])> {
    let mut out = Vec::new();
    let mut i = 0usize;
    while i + 8 <= b.len() {
        let mut size = be(&b[i..i + 4]) as usize;
        let ty: [u8; 4] = b[i + 4..i + 8].try_into().unwrap();
        let mut head = 8;
        if size == 1 { if i + 16 > b.len() { break; } size = be(&b[i + 8..i + 16]) as usize; head = 16; }
        if size == 0 { size = b.len() - i; }
        if size < head || size > b.len() - i { break; }
        out.push((ty, &b[i + head..i + size]));
        i += size;
    }
    out
}
fn child<'a>(b: &'a [u8], ty: &[u8; 4]) -> Option<&'a [u8]> { boxes(b).into_iter().find(|(t, _)| t == ty).map(|(_, c)| c) }

/// The top-level boxes of the file, by seeking (an mdat can be gigabytes): (type, offset of body, body size).
fn top(f: &mut File) -> Result<Vec<([u8; 4], u64, u64)>, String> {
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let mut out = Vec::new();
    let mut at = 0u64;
    while at + 8 <= len {
        let mut h = [0u8; 16];
        f.seek(SeekFrom::Start(at)).map_err(|e| e.to_string())?;
        f.read_exact(&mut h[..8]).map_err(|e| e.to_string())?;
        let mut size = be(&h[..4]);
        let ty: [u8; 4] = h[4..8].try_into().unwrap();
        let mut head = 8;
        if size == 1 { f.read_exact(&mut h[8..16]).map_err(|e| e.to_string())?; size = be(&h[8..16]); head = 16; }
        if size == 0 { size = len - at; }
        // Past the end of the file: a file cut short (its mdat), or a damaged size — nothing after it can be found, and a
        // moov read by it would reserve whatever it says.
        if size < head || size > len - at { if &ty == b"moov" { return Err("damaged file: its moov runs past its end".into()); } out.push((ty, at + head, (len - at).saturating_sub(head))); break; }
        out.push((ty, at + head, size - head));
        at += size;
    }
    Ok(out)
}

/// E6j pre-roll: the MOVIE's duration (mvhd), µs — what the app's mp4Decoder calls `durationSec` (mp4box
/// `mp4.duration / mp4.timescale`), ×1e6 and rounded as the runtime rounds the host's `durUs`. A pre-rolled decoder folds
/// the clock with it, so it must be the app's number exactly (the track's own duration may differ by a frame — over the
/// loops of a long show that would put the decoder elsewhere, and adopting it would seek after all).
pub fn movie_duration_us(path: &str) -> Result<i64, String> {
    let mut f = File::open(path).map_err(|e| format!("{path}: {e}"))?;
    let tops = top(&mut f)?;
    let &(_, off, size) = tops.iter().find(|(t, _, _)| t == b"moov").ok_or("no moov box")?;
    let mut moov = vec![0u8; size as usize];
    f.seek(SeekFrom::Start(off)).map_err(|e| e.to_string())?;
    f.read_exact(&mut moov).map_err(|e| e.to_string())?;
    let mvhd = child(&moov, b"mvhd").ok_or("no mvhd")?;
    let (scale, dur) = if mvhd.first() == Some(&1) {
        if mvhd.len() < 32 { return Err("a short mvhd".into()); }
        (be(&mvhd[20..24]) as f64, be(&mvhd[24..32]) as f64)
    } else {
        if mvhd.len() < 20 { return Err("a short mvhd".into()); }
        (be(&mvhd[12..16]) as f64, be(&mvhd[16..20]) as f64)
    };
    if scale <= 0.0 { return Err("mvhd timescale 0".into()); }
    Ok((dur / scale * 1e6).round() as i64)
}

pub fn open(path: &str) -> Result<(Track, File), String> {
    let mut f = File::open(path).map_err(|e| format!("{path}: {e}"))?;
    let tops = top(&mut f)?;
    if tops.iter().any(|(t, _, _)| t == b"moof") { return Err("a fragmented MP4 (the engine reads plain MP4 only)".into()); }
    let &(_, off, size) = tops.iter().find(|(t, _, _)| t == b"moov").ok_or("no moov box")?;
    let mut moov = vec![0u8; size as usize];
    f.seek(SeekFrom::Start(off)).map_err(|e| e.to_string())?;
    f.read_exact(&mut moov).map_err(|e| e.to_string())?;
    for (t, trak) in boxes(&moov) {
        if &t != b"trak" { continue; }
        let Some(mdia) = child(trak, b"mdia") else { continue };
        let Some(hdlr) = child(mdia, b"hdlr") else { continue };
        if hdlr.len() < 12 || &hdlr[8..12] != b"vide" { continue; }
        let len = f.metadata().map_err(|e| e.to_string())?.len();
        // A DAMAGED TABLE IS AN ERROR, NEVER THE END OF THE ENGINE. The parser takes its positions from the file, and one
        // past the end of a table panics — on the render thread that ends the process, and main hands the new one the
        // same document. (The sizes it would RESERVE by are checked where they are read: those no catch can help.)
        return std::panic::catch_unwind(|| parse_track(mdia, edit_shift(trak), len))
            .unwrap_or_else(|_| Err("damaged file: its tables do not fit together".into())).map(|t| (t, f));
    }
    Err("no video track".into())
}

/// The media_time of a track's first non-empty edit (elst; −1 = an empty edit, a start delay — not applied), in the
/// track's ticks; 0 without an edit list. See the module note.
fn edit_shift(trak: &[u8]) -> i64 {
    let Some(elst) = child(trak, b"edts").and_then(|e| child(e, b"elst")) else { return 0 };
    if elst.len() < 8 { return 0; }
    let v1 = elst[0] == 1;
    let (n, size) = (be(&elst[4..8]) as usize, if v1 { 20 } else { 12 });
    for e in 0..n {
        let at = 8 + e * size;
        if elst.len() < at + size { break; }
        let mt = if v1 { i64::from_be_bytes(elst[at + 8..at + 16].try_into().unwrap()) } else { be(&elst[at + 4..at + 8]) as u32 as i32 as i64 };
        if mt >= 0 { return mt; }
    }
    0
}

fn parse_track(mdia: &[u8], shift: i64, file_len: u64) -> Result<Track, String> {
    let mdhd = child(mdia, b"mdhd").ok_or("no mdhd")?;
    let timescale = if mdhd[0] == 1 { be(&mdhd[20..24]) } else { be(&mdhd[12..16]) } as u32;
    let stbl = child(child(mdia, b"minf").ok_or("no minf")?, b"stbl").ok_or("no stbl")?;
    // stsd: one visual sample entry.
    let stsd = child(stbl, b"stsd").ok_or("no stsd")?;
    let entries = boxes(&stsd[8..]);
    let (ety, entry) = entries.first().ok_or("an empty stsd")?;
    let codec = match ety { b"avc1" | b"avc3" => Codec::Avc, b"hvc1" | b"hev1" => Codec::Hevc,
        other => return Err(format!("a {} video (the engine decodes H.264 / H.265)", String::from_utf8_lossy(other))) };
    if entry.len() < 78 { return Err("a short sample entry".into()); }
    let (width, height) = (be(&entry[24..26]) as u32, be(&entry[26..28]) as u32);
    let inner = &entry[78..];
    let (params, nal_len) = match codec {
        Codec::Avc => {
            let c = child(inner, b"avcC").ok_or("no avcC")?;
            let nal_len = (c[4] & 3) as usize + 1;
            let mut params = Vec::new();
            let mut i = 6;
            for _ in 0..(c[5] & 0x1f) { let n = be(&c[i..i + 2]) as usize; params.push(c[i + 2..i + 2 + n].to_vec()); i += 2 + n; }
            let pps = c[i]; i += 1;
            for _ in 0..pps { let n = be(&c[i..i + 2]) as usize; params.push(c[i + 2..i + 2 + n].to_vec()); i += 2 + n; }
            (params, nal_len)
        }
        Codec::Hevc => {
            let c = child(inner, b"hvcC").ok_or("no hvcC")?;
            let nal_len = (c[21] & 3) as usize + 1;
            let mut params = Vec::new();
            let mut i = 23;
            for _ in 0..c[22] {
                let n_nalus = be(&c[i + 1..i + 3]); i += 3;
                for _ in 0..n_nalus { let n = be(&c[i..i + 2]) as usize; params.push(c[i + 2..i + 2 + n].to_vec()); i += 2 + n; }
            }
            (params, nal_len)
        }
    };
    // Timing: stts (decode deltas) + ctts (composition offsets; version 1 is signed).
    let stts = child(stbl, b"stts").ok_or("no stts")?;
    // No more samples than the size table lists (or, all of one size, than the file can hold).
    let stsz = child(stbl, b"stsz").ok_or("no stsz")?;
    let fixed = be(&stsz[4..8]) as u32;
    let room = if fixed != 0 { file_len / fixed as u64 } else { (stsz.len() as u64).saturating_sub(12) / 4 };
    let mut dts: Vec<(i64, u32)> = Vec::new();
    let mut t = 0i64;
    for e in 0..be(&stts[4..8]) as usize {
        let (n, d) = (be(&stts[8 + e * 8..12 + e * 8]), be(&stts[12 + e * 8..16 + e * 8]) as u32);
        if dts.len() as u64 + n > room { return Err(format!("damaged file: it times more samples than the {room} it has")); }
        for _ in 0..n { dts.push((t, d)); t += d as i64; }
    }
    let count = dts.len();
    let mut ctts = vec![0i64; count];
    if let Some(c) = child(stbl, b"ctts") {
        let v1 = c[0] == 1;
        let mut k = 0;
        for e in 0..be(&c[4..8]) as usize {
            let n = be(&c[8 + e * 8..12 + e * 8]);
            let raw = be(&c[12 + e * 8..16 + e * 8]) as u32;
            // SIGNED IN BOTH VERSIONS. Version 0 is unsigned on paper, but encoders write negative offsets into it
            // (a B-frame presented before it decodes, no edit list) and mp4box — the app's parser — reads them as
            // the small negatives they are. Read as unsigned they put two frames of every three ~4 × 10⁹ ticks in
            // the future: measured on a 1080p25 H.264 film (E3j), where the engine's frame table held every third
            // frame only.
            let _ = v1;
            let off = raw as i32 as i64;
            for _ in 0..n { if k >= count { break; } ctts[k] = off; k += 1; }
        }
    }
    // Sync samples (absent: every sample is one).
    let mut key = vec![child(stbl, b"stss").is_none(); count];
    if let Some(s) = child(stbl, b"stss") { for e in 0..be(&s[4..8]) as usize { let n = be(&s[8 + e * 4..12 + e * 4]) as usize; if n >= 1 && n <= count { key[n - 1] = true; } } }
    // Sizes.
    let sizes: Vec<u32> = (0..count).map(|k| if fixed != 0 { fixed } else { be(&stsz[12 + k * 4..16 + k * 4]) as u32 }).collect();
    // Each is reserved whole when it is read (mf.rs).
    if sizes.iter().any(|&s| s as u64 > file_len) { return Err("damaged file: a frame larger than the file".into()); }
    // Offsets: chunks (stco / co64) × samples per chunk (stsc).
    let chunks: Vec<u64> = if let Some(c) = child(stbl, b"stco") { (0..rows(c, 4, "chunk")?).map(|k| be(&c[8 + k * 4..12 + k * 4])).collect() }
        else if let Some(c) = child(stbl, b"co64") { (0..rows(c, 8, "chunk")?).map(|k| be(&c[8 + k * 8..16 + k * 8])).collect() }
        else { return Err("no chunk offsets".into()) };
    let stsc = child(stbl, b"stsc").ok_or("no stsc")?;
    let runs: Vec<(usize, usize)> = (0..rows(stsc, 12, "samples per chunk")?).map(|e| (be(&stsc[8 + e * 12..12 + e * 12]) as usize, be(&stsc[12 + e * 12..16 + e * 12]) as usize)).collect();
    let mut samples = Vec::with_capacity(count);
    let mut k = 0usize;
    for (ci, &base) in chunks.iter().enumerate() {
        let chunk_no = ci + 1;
        let per = runs.iter().rev().find(|(first, _)| *first <= chunk_no).map(|r| r.1).unwrap_or(0);
        let mut at = base;
        for _ in 0..per {
            if k >= count { break; }
            samples.push(Sample { offset: at, size: sizes[k], cts: dts[k].0 + ctts[k], dur: dts[k].1, key: key[k] });
            at += sizes[k] as u64;
            k += 1;
        }
    }
    if samples.len() != count { return Err(format!("the sample table is inconsistent ({} of {count} samples placed)", samples.len())); }
    Ok(Track { codec, width, height, timescale, params, nal_len, samples, shift })
}

#[cfg(test)]
mod edit_list_tests {
    /// A trak's content holding only an edts/elst with these (segment_duration, media_time) entries.
    fn trak(v1: bool, entries: &[(u64, i64)]) -> Vec<u8> {
        let mut elst = vec![if v1 { 1 } else { 0 }, 0, 0, 0];
        elst.extend_from_slice(&(entries.len() as u32).to_be_bytes());
        for &(d, m) in entries {
            if v1 { elst.extend_from_slice(&d.to_be_bytes()); elst.extend_from_slice(&m.to_be_bytes()); }
            else { elst.extend_from_slice(&(d as u32).to_be_bytes()); elst.extend_from_slice(&(m as i32).to_be_bytes()); }
            elst.extend_from_slice(&[0, 1, 0, 0]);
        }
        let bx = |ty: &[u8; 4], body: &[u8]| { let mut b = ((body.len() + 8) as u32).to_be_bytes().to_vec(); b.extend_from_slice(ty); b.extend_from_slice(body); b };
        bx(b"edts", &bx(b"elst", &elst))
    }

    #[test]
    fn a_damaged_mp4_is_an_error_not_a_panic() {
        let n = crate::hapimport::damage("loop-avc-640x360.mp4", "mp4", |p| { let _ = super::open(p); let _ = super::movie_duration_us(p); });
        assert!(n > 1000, "{n} files");
    }

    #[test]
    fn the_first_non_empty_edit_shifts_the_samples() {
        assert_eq!(super::edit_shift(&trak(false, &[(4000, 1024)])), 1024, "ffmpeg x264: two B-frame delays at 15360");
        assert_eq!(super::edit_shift(&trak(true, &[(4000, 2002)])), 2002, "version 1 (64-bit) entries");
        assert_eq!(super::edit_shift(&trak(false, &[(500, -1), (4000, 1024)])), 1024, "an empty edit (a delay) is passed over");
        assert_eq!(super::edit_shift(&[]), 0, "no edit list: no shift");
    }
}
