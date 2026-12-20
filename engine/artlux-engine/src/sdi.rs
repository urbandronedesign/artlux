//! VP-K K1 / VP5 (plans/vp-keyer.md, plans/virtual-production.md §8) — A DECKLINK SDI INPUT, read by the engine.
//!
//! The camera's SDI goes into a Blackmagic DeckLink; the engine captures it here as 10-bit 4:2:2 (v210 — the card's
//! native format, decoded by v210.rs) with its RP188 timecode, and hands the newest frame to plate.rs's slot.
//!
//! NO SDK AT BUILD TIME. The DeckLink API is COM, served at run time by the Desktop Video driver (DeckLinkAPI64.dll,
//! registered by its installer). Only the interfaces used here are declared below, from the DeckLink SDK 12.0 IDL (the
//! version OBS Studio builds its DeckLink plugin against — plugins/decklink/win/decklink-sdk/DeckLinkAPI.idl,
//! DeckLinkAPIDiscovery.idl, DeckLinkAPIModes.idl, DeckLinkAPITypes.idl): the same GUIDs and the same method order,
//! which IS the binary interface. Blackmagic keeps old interface IDs working in newer drivers (that is how OBS's 12.0
//! build runs on today's Desktop Video), so these stay valid when the driver is newer than 12.0. A machine with no
//! driver simply has no DeckLink: `CoCreateInstance` fails, the list is empty, the surface says so.
//!
//! THE ORDER OF METHODS BELOW MUST NOT CHANGE: a COM call is "the n-th function in the table". Every interface lists
//! EVERY method up to the last one used, in the IDL's order, even the ones never called.
//!
//! - FORMAT DETECTION: the input is enabled with `bmdVideoInputEnableFormatDetection`, and when the card reports a new
//!   signal (`VideoInputFormatChanged`) it is re-enabled in the detected mode — the SDK's own documented sequence
//!   (pause, enable, flush, start). Plug in a 1080p50 camera and it captures 1080p50; switch the camera to 25p and it
//!   follows.
//! - THE CALLBACK runs on the driver's thread: it copies the frame (5.5 MB at 1080p — the card's buffer is returned at
//!   once, so the driver never waits on us) and the RP188 timecode into the slot, and returns.
//! - STATUS (every 250 ms from the capture thread): signal locked, reference locked (genlock), mode, frames, frames
//!   that arrived with no signal.
//!
//! NOT TESTED ON A CARD YET (2026-12-05: the dev PC has none). The first run is the A6000's (plans/vp-kickoff-a6000.md
//! §5.1). Everything after the card — v210, the slot, the surface, the timecode — is tested with the pattern and files.

#![allow(non_snake_case, clippy::upper_case_acronyms)]

use std::ffi::c_void;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use windows::core::{implement, interface, Interface, IUnknown, IUnknown_Vtbl, BOOL, BSTR, GUID, HRESULT};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};

use crate::plate::{self, Slot};

// ───────────────────────────────────────── the SDK 12.0 interfaces ────────────────────────────────────────────────

const CLSID_CDECKLINK_ITERATOR: GUID = GUID::from_u128(0xBA6C6F44_6DA5_4DCE_94AA_EE2D1372A676);

#[interface("50FB36CD-3063-4B73-BDBB-958087F2D8BA")]
unsafe trait IDeckLinkIterator: IUnknown {
    unsafe fn Next(&self, deck: *mut Option<IDeckLink>) -> HRESULT;
}

#[interface("C418FBDD-0587-48ED-8FE5-640F0A14AF91")]
unsafe trait IDeckLink: IUnknown {
    unsafe fn GetModelName(&self, name: *mut BSTR) -> HRESULT;
    unsafe fn GetDisplayName(&self, name: *mut BSTR) -> HRESULT;
}

#[interface("C21CDB6E-F414-46E4-A636-80A566E0ED37")]
unsafe trait IDeckLinkInput: IUnknown {
    unsafe fn DoesSupportVideoMode(&self, connection: u32, mode: u32, pixel: u32, conversion: u32, flags: u32, actual: *mut u32, supported: *mut BOOL) -> HRESULT;
    unsafe fn GetDisplayMode(&self, mode: u32, out: *mut Option<IDeckLinkDisplayMode>) -> HRESULT;
    unsafe fn GetDisplayModeIterator(&self, it: *mut *mut c_void) -> HRESULT;
    unsafe fn SetScreenPreviewCallback(&self, cb: *mut c_void) -> HRESULT;
    unsafe fn EnableVideoInput(&self, mode: u32, pixel: u32, flags: u32) -> HRESULT;
    unsafe fn DisableVideoInput(&self) -> HRESULT;
    unsafe fn GetAvailableVideoFrameCount(&self, n: *mut u32) -> HRESULT;
    unsafe fn SetVideoInputFrameMemoryAllocator(&self, a: *mut c_void) -> HRESULT;
    unsafe fn EnableAudioInput(&self, rate: u32, kind: u32, channels: u32) -> HRESULT;
    unsafe fn DisableAudioInput(&self) -> HRESULT;
    unsafe fn GetAvailableAudioSampleFrameCount(&self, n: *mut u32) -> HRESULT;
    unsafe fn StartStreams(&self) -> HRESULT;
    unsafe fn StopStreams(&self) -> HRESULT;
    unsafe fn PauseStreams(&self) -> HRESULT;
    unsafe fn FlushStreams(&self) -> HRESULT;
    unsafe fn SetCallback(&self, cb: *mut c_void) -> HRESULT;
    unsafe fn GetHardwareReferenceClock(&self, scale: i64, time: *mut i64, in_frame: *mut i64, per_frame: *mut i64) -> HRESULT;
}

#[interface("C6FCE4C9-C4E4-4047-82FB-5D238232A902")]
unsafe trait IDeckLinkInputCallback: IUnknown {
    unsafe fn VideoInputFormatChanged(&self, events: u32, mode: *mut c_void, detected: u32) -> HRESULT;
    unsafe fn VideoInputFrameArrived(&self, frame: *mut c_void, audio: *mut c_void) -> HRESULT;
}

#[interface("3F716FE0-F023-4111-BE5D-EF4414C05B17")]
unsafe trait IDeckLinkVideoFrame: IUnknown {
    unsafe fn GetWidth(&self) -> i32;
    unsafe fn GetHeight(&self) -> i32;
    unsafe fn GetRowBytes(&self) -> i32;
    unsafe fn GetPixelFormat(&self) -> u32;
    unsafe fn GetFlags(&self) -> u32;
    unsafe fn GetBytes(&self, buffer: *mut *mut c_void) -> HRESULT;
    unsafe fn GetTimecode(&self, format: u32, tc: *mut Option<IDeckLinkTimecode>) -> HRESULT;
    unsafe fn GetAncillaryData(&self, anc: *mut *mut c_void) -> HRESULT;
}

#[interface("05CFE374-537C-4094-9A57-680525118F44")]
unsafe trait IDeckLinkVideoInputFrame: IDeckLinkVideoFrame {
    unsafe fn GetStreamTime(&self, time: *mut i64, duration: *mut i64, scale: i64) -> HRESULT;
    unsafe fn GetHardwareReferenceTimestamp(&self, scale: i64, time: *mut i64, duration: *mut i64) -> HRESULT;
}

#[interface("BC6CFBD3-8317-4325-AC1C-1216391E9340")]
unsafe trait IDeckLinkTimecode: IUnknown {
    unsafe fn GetBCD(&self) -> u32;
    unsafe fn GetComponents(&self, h: *mut u8, m: *mut u8, s: *mut u8, f: *mut u8) -> HRESULT;
    unsafe fn GetString(&self, tc: *mut BSTR) -> HRESULT;
    unsafe fn GetFlags(&self) -> u32;
    unsafe fn GetTimecodeUserBits(&self, bits: *mut u32) -> HRESULT;
}

#[interface("3EB2C1AB-0A3D-4523-A3AD-F40D7FB14E78")]
unsafe trait IDeckLinkDisplayMode: IUnknown {
    unsafe fn GetName(&self, name: *mut BSTR) -> HRESULT;
    unsafe fn GetDisplayMode(&self) -> u32;
    unsafe fn GetWidth(&self) -> i32;
    unsafe fn GetHeight(&self) -> i32;
    unsafe fn GetFrameRate(&self, duration: *mut i64, scale: *mut i64) -> HRESULT;
    unsafe fn GetFieldDominance(&self) -> u32;
    unsafe fn GetFlags(&self) -> u32;
}

#[interface("17D4BF8E-4911-473A-80A0-731CF6FF345B")]
unsafe trait IDeckLinkProfileAttributes: IUnknown {
    unsafe fn GetFlag(&self, id: u32, v: *mut BOOL) -> HRESULT;
    unsafe fn GetInt(&self, id: u32, v: *mut i64) -> HRESULT;
    unsafe fn GetFloat(&self, id: u32, v: *mut f64) -> HRESULT;
    unsafe fn GetString(&self, id: u32, v: *mut BSTR) -> HRESULT;
}

#[interface("5F558200-4028-49BC-BEAC-DB3FA4A96E46")]
unsafe trait IDeckLinkStatus: IUnknown {
    unsafe fn GetFlag(&self, id: u32, v: *mut BOOL) -> HRESULT;
    unsafe fn GetInt(&self, id: u32, v: *mut i64) -> HRESULT;
    unsafe fn GetFloat(&self, id: u32, v: *mut f64) -> HRESULT;
    unsafe fn GetString(&self, id: u32, v: *mut BSTR) -> HRESULT;
    unsafe fn GetBytes(&self, id: u32, buf: *mut c_void, size: *mut u32) -> HRESULT;
}

// ── VP-K K7-3: the OUTPUT half (DeckLinkAPI.idl, SDK 12.0) — every method up to the last one used, in the IDL's order.

#[interface("BE2D9020-461E-442F-84B7-E949CB953B9D")]
unsafe trait IDeckLinkOutput: IUnknown {
    unsafe fn DoesSupportVideoMode(&self, connection: u32, mode: u32, pixel: u32, conversion: u32, flags: u32, actual: *mut u32, supported: *mut BOOL) -> HRESULT;
    unsafe fn GetDisplayMode(&self, mode: u32, out: *mut Option<IDeckLinkDisplayMode>) -> HRESULT;
    unsafe fn GetDisplayModeIterator(&self, it: *mut *mut c_void) -> HRESULT;
    unsafe fn SetScreenPreviewCallback(&self, cb: *mut c_void) -> HRESULT;
    unsafe fn EnableVideoOutput(&self, mode: u32, flags: u32) -> HRESULT;
    unsafe fn DisableVideoOutput(&self) -> HRESULT;
    unsafe fn SetVideoOutputFrameMemoryAllocator(&self, a: *mut c_void) -> HRESULT;
    unsafe fn CreateVideoFrame(&self, w: i32, h: i32, row: i32, pixel: u32, flags: u32, out: *mut Option<IDeckLinkMutableVideoFrame>) -> HRESULT;
    unsafe fn CreateAncillaryData(&self, pixel: u32, out: *mut *mut c_void) -> HRESULT;
    unsafe fn DisplayVideoFrameSync(&self, frame: *mut c_void) -> HRESULT;
    unsafe fn ScheduleVideoFrame(&self, frame: *mut c_void, time: i64, duration: i64, scale: i64) -> HRESULT;
    unsafe fn SetScheduledFrameCompletionCallback(&self, cb: *mut c_void) -> HRESULT;
    unsafe fn GetBufferedVideoFrameCount(&self, n: *mut u32) -> HRESULT;
    unsafe fn EnableAudioOutput(&self, rate: u32, kind: u32, channels: u32, stream: u32) -> HRESULT;
    unsafe fn DisableAudioOutput(&self) -> HRESULT;
    unsafe fn WriteAudioSamplesSync(&self, buf: *mut c_void, n: u32, written: *mut u32) -> HRESULT;
    unsafe fn BeginAudioPreroll(&self) -> HRESULT;
    unsafe fn EndAudioPreroll(&self) -> HRESULT;
    unsafe fn ScheduleAudioSamples(&self, buf: *mut c_void, n: u32, time: i64, scale: i64, written: *mut u32) -> HRESULT;
    unsafe fn GetBufferedAudioSampleFrameCount(&self, n: *mut u32) -> HRESULT;
    unsafe fn FlushBufferedAudioSamples(&self) -> HRESULT;
    unsafe fn SetAudioCallback(&self, cb: *mut c_void) -> HRESULT;
    unsafe fn StartScheduledPlayback(&self, start: i64, scale: i64, speed: f64) -> HRESULT;
    unsafe fn StopScheduledPlayback(&self, at: i64, actual: *mut i64, scale: i64) -> HRESULT;
    unsafe fn IsScheduledPlaybackRunning(&self, active: *mut BOOL) -> HRESULT;
    unsafe fn GetScheduledStreamTime(&self, scale: i64, time: *mut i64, speed: *mut f64) -> HRESULT;
    unsafe fn GetReferenceStatus(&self, status: *mut u32) -> HRESULT;
}

#[interface("69E2639F-40DA-4E19-B6F2-20ACE815C390")]
unsafe trait IDeckLinkMutableVideoFrame: IDeckLinkVideoFrame {
    unsafe fn SetFlags(&self, flags: u32) -> HRESULT;
}

#[interface("89AFCAF5-65F8-421E-98F7-96FE5F5BFBA3")]
unsafe trait IDeckLinkKeyer: IUnknown {
    unsafe fn Enable(&self, external: BOOL) -> HRESULT;
    unsafe fn SetLevel(&self, level: u8) -> HRESULT;
    unsafe fn RampUp(&self, frames: u32) -> HRESULT;
    unsafe fn RampDown(&self, frames: u32) -> HRESULT;
    unsafe fn Disable(&self) -> HRESULT;
}

const FORMAT_8BIT_BGRA: u32 = 0x4247_5241;                 // bmdFormat8BitBGRA 'BGRA'
const REFERENCE_LOCKED: u32 = 1 << 1;                       // bmdReferenceLocked
const ATTR_SUPPORTS_EXTERNAL_KEYING: u32 = 0x6B65_7965;    // BMDDeckLinkSupportsExternalKeying 'keye'
const ATTR_VIDEO_OUTPUT_CONNECTIONS: u32 = 0x766F_636E;    // BMDDeckLinkVideoOutputConnections 'vocn'

// The enum values used (DeckLinkAPI.idl / DeckLinkAPIModes.idl / DeckLinkAPITypes.idl, SDK 12.0).
const FORMAT_10BIT_YUV: u32 = 0x7632_3130;                 // bmdFormat10BitYUV 'v210'
const INPUT_ENABLE_FORMAT_DETECTION: u32 = 1;               // bmdVideoInputEnableFormatDetection
const MODE_HD1080P25: u32 = 0x4870_3235;                   // bmdModeHD1080p25 'Hp25' — the start mode; detection corrects it
const MODE_UNKNOWN: u32 = 0x6975_6E6B;                     // bmdModeUnknown
const FRAME_HAS_NO_INPUT_SOURCE: u32 = 1 << 31;             // bmdFrameHasNoInputSource
const TIMECODE_RP188_ANY: u32 = 0x7270_3138;               // bmdTimecodeRP188Any 'rp18'
const TIMECODE_IS_DROP_FRAME: u32 = 1;                      // bmdTimecodeIsDropFrame
const ATTR_SUPPORTS_INPUT_FORMAT_DETECTION: u32 = 0x696E_6664; // BMDDeckLinkSupportsInputFormatDetection 'infd'
const ATTR_VIDEO_INPUT_CONNECTIONS: u32 = 0x7669_636E;     // BMDDeckLinkVideoInputConnections 'vicn'
const ATTR_PERSISTENT_ID: u32 = 0x7065_6964;               // BMDDeckLinkPersistentID 'peid'
const ATTR_HAS_REFERENCE_INPUT: u32 = 0x6872_696E;         // BMDDeckLinkHasReferenceInput 'hrin'
const STATUS_VIDEO_INPUT_SIGNAL_LOCKED: u32 = 0x7669_736C; // bmdDeckLinkStatusVideoInputSignalLocked 'visl'
const STATUS_REFERENCE_SIGNAL_LOCKED: u32 = 0x7265_666C;   // bmdDeckLinkStatusReferenceSignalLocked 'refl'
const STATUS_DETECTED_VIDEO_INPUT_MODE: u32 = 0x6476_696D; // bmdDeckLinkStatusDetectedVideoInputMode 'dvim'

/// A COM pointer handed between the capture thread and the driver's callback thread. The DeckLink objects are
/// free-threaded (the SDK's samples call the input from its own callback), so moving the reference is sound.
struct Shared<T>(T);
unsafe impl<T> Send for Shared<T> {}
unsafe impl<T> Sync for Shared<T> {}

fn bstr(f: impl FnOnce(*mut BSTR) -> HRESULT) -> Option<String> {
    let mut b = BSTR::new();
    f(&mut b).is_ok().then(|| b.to_string())
}

// ───────────────────────────────────────── the device list ────────────────────────────────────────────────────────

struct Deck { deck: IDeckLink, name: String, model: String, id: Option<i64>, input: bool, detect: bool, reference: bool, output: bool, keying: bool }

fn decks() -> Result<Vec<Deck>, String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let it: IDeckLinkIterator = CoCreateInstance(&CLSID_CDECKLINK_ITERATOR, None, CLSCTX_ALL)
            .map_err(|e| format!("no DeckLink driver (Blackmagic Desktop Video is not installed): {e}"))?;
        let mut out = Vec::new();
        loop {
            let mut d: Option<IDeckLink> = None;
            if it.Next(&mut d).is_err() { break; }
            let Some(deck) = d else { break };
            let name = bstr(|b| deck.GetDisplayName(b)).unwrap_or_else(|| "DeckLink".into());
            let model = bstr(|b| deck.GetModelName(b)).unwrap_or_default();
            let attrs: Option<IDeckLinkProfileAttributes> = deck.cast().ok();
            let int = |id: u32| attrs.as_ref().and_then(|a| { let mut v = 0i64; a.GetInt(id, &mut v).is_ok().then_some(v) });
            let flag = |id: u32| attrs.as_ref().is_some_and(|a| { let mut v = BOOL(0); a.GetFlag(id, &mut v).is_ok() && v.as_bool() });
            let input = deck.cast::<IDeckLinkInput>().is_ok() && int(ATTR_VIDEO_INPUT_CONNECTIONS).is_none_or(|c| c != 0);
            let output = deck.cast::<IDeckLinkOutput>().is_ok() && int(ATTR_VIDEO_OUTPUT_CONNECTIONS).is_none_or(|c| c != 0);
            out.push(Deck { name, model, id: int(ATTR_PERSISTENT_ID), input, detect: flag(ATTR_SUPPORTS_INPUT_FORMAT_DETECTION), reference: flag(ATTR_HAS_REFERENCE_INPUT),
                output, keying: flag(ATTR_SUPPORTS_EXTERNAL_KEYING), deck });
        }
        Ok(out)
    }
}

/// Every DeckLink that can capture, for the surface's Input list: `{name, model, id, detect, reference}`. `id` (the
/// persistent ID) is what a project stores — stable across reboots and slot order; the name is the fallback.
pub fn list() -> Value {
    match decks() {
        Ok(d) => json!({ "devices": d.iter().filter(|d| d.input).map(|d| json!({ "name": d.name, "model": d.model, "id": d.id.map(|i| i.to_string()), "detect": d.detect, "reference": d.reference })).collect::<Vec<_>>(),
            // K7-3: the cards that can PLAY OUT (an SDI program out), and which can key & fill (external keying).
            "outputs": d.iter().filter(|d| d.output).map(|d| json!({ "name": d.name, "model": d.model, "id": d.id.map(|i| i.to_string()), "keying": d.keying })).collect::<Vec<_>>() }),
        Err(e) => json!({ "devices": [], "outputs": [], "why": e }),
    }
}

// ───────────────────────────────────────── capture ────────────────────────────────────────────────────────────────

struct Fmt { w: u32, h: u32, fps: (u32, u32), mode: String }

#[implement(IDeckLinkInputCallback)]
struct Callback {
    slot: Arc<Slot>,
    input: Shared<IDeckLinkInput>,
    fmt: Arc<Mutex<Fmt>>,
    frames: Arc<AtomicU64>,
    nosignal: Arc<AtomicU64>,
    tc: Arc<Mutex<Option<String>>>,
}

fn mode_fmt(m: &IDeckLinkDisplayMode) -> Fmt {
    unsafe {
        let (mut dur, mut scale) = (0i64, 0i64);
        let _ = m.GetFrameRate(&mut dur, &mut scale);
        let name = bstr(|b| m.GetName(b)).unwrap_or_default();
        Fmt { w: m.GetWidth().max(0) as u32, h: m.GetHeight().max(0) as u32, fps: (scale.max(1) as u32, dur.max(1) as u32), mode: name }
    }
}

impl IDeckLinkInputCallback_Impl for Callback_Impl {
    unsafe fn VideoInputFormatChanged(&self, _events: u32, mode: *mut c_void, _detected: u32) -> HRESULT {
        // The SDK's documented re-lock: pause, re-enable in the detected mode (always as 10-bit YUV — the keyer's
        // input; the card converts an RGB signal), flush, start.
        let Some(m) = (unsafe { IDeckLinkDisplayMode::from_raw_borrowed(&mode) }) else { return HRESULT(0) };
        let f = mode_fmt(m);
        let inp = &self.input.0;
        unsafe {
            let _ = inp.PauseStreams();
            let _ = inp.EnableVideoInput(m.GetDisplayMode(), FORMAT_10BIT_YUV, INPUT_ENABLE_FORMAT_DETECTION);
            let _ = inp.FlushStreams();
            let _ = inp.StartStreams();
        }
        eprintln!("artlux-engine: decklink: signal is {} ({}x{} @ {:.3})", f.mode, f.w, f.h, f.fps.0 as f64 / f.fps.1 as f64);
        *self.fmt.lock().unwrap() = f;
        HRESULT(0)
    }

    unsafe fn VideoInputFrameArrived(&self, frame: *mut c_void, _audio: *mut c_void) -> HRESULT {
        let Some(fr) = (unsafe { IDeckLinkVideoInputFrame::from_raw_borrowed(&frame) }) else { return HRESULT(0) };
        unsafe {
            if fr.GetFlags() & FRAME_HAS_NO_INPUT_SOURCE != 0 { self.nosignal.fetch_add(1, Ordering::Relaxed); return HRESULT(0); }
            if fr.GetPixelFormat() != FORMAT_10BIT_YUV { return HRESULT(0); }
            let (w, h, row) = (fr.GetWidth().max(0) as u32, fr.GetHeight().max(0) as u32, fr.GetRowBytes().max(0) as usize);
            let mut p: *mut c_void = std::ptr::null_mut();
            if fr.GetBytes(&mut p).is_err() || p.is_null() || w == 0 || h == 0 { return HRESULT(0); }
            let st = crate::v210::stride(w);
            let src = std::slice::from_raw_parts(p as *const u8, row * h as usize);
            // The card's row is v210's stride; should a driver pad it differently, the rows are repacked.
            let data = if row == st { src.to_vec() } else { (0..h as usize).flat_map(|y| { let r = &src[y * row..y * row + row.min(st)]; let mut v = r.to_vec(); v.resize(st, 0); v }).collect() };
            // RP188 (any: LTC or VITC, whichever the camera embeds).
            let mut t: Option<IDeckLinkTimecode> = None;
            let tc = if fr.GetTimecode(TIMECODE_RP188_ANY, &mut t).is_ok() {
                t.and_then(|t| {
                    let (mut hh, mut mm, mut ss, mut ff) = (0u8, 0u8, 0u8, 0u8);
                    t.GetComponents(&mut hh, &mut mm, &mut ss, &mut ff).is_ok().then(|| format!("{hh:02}:{mm:02}:{ss:02}{}{ff:02}", if t.GetFlags() & TIMECODE_IS_DROP_FRAME != 0 { ';' } else { ':' }))
                })
            } else { None };
            *self.tc.lock().unwrap() = tc.clone();
            self.slot.put(w, h, data, tc);
            self.frames.fetch_add(1, Ordering::Relaxed);
        }
        HRESULT(0)
    }
}

/// Capture `device` (a persistent ID, or a display name; "" = the first DeckLink with an input) into `slot` until it
/// is stopped. Runs on plate.rs's input thread, which it keeps (polling the status) while the driver calls back.
pub fn capture(slot: &Arc<Slot>, key: &str, sid: &str, device: &str) -> Result<(), String> {
    let all = decks()?;
    let d = all.iter().filter(|d| d.input).find(|d| device.is_empty() || d.id.map(|i| i.to_string()).as_deref() == Some(device) || d.name == device)
        .ok_or_else(|| if all.is_empty() { "no DeckLink card found".to_string() } else { format!("DeckLink \"{device}\" not found (have: {})", all.iter().map(|d| d.name.clone()).collect::<Vec<_>>().join(", ")) })?;
    unsafe {
        let input: IDeckLinkInput = d.deck.cast().map_err(|e| format!("{}: no input interface: {e}", d.name))?;
        let status: Option<IDeckLinkStatus> = d.deck.cast().ok();
        // Start in the mode the card already detects, if it says; else 1080p25 — format detection moves it either way.
        let mut start = MODE_HD1080P25;
        if let Some(s) = &status { let mut m = 0i64; if s.GetInt(STATUS_DETECTED_VIDEO_INPUT_MODE, &mut m).is_ok() && m != 0 && m as u32 != MODE_UNKNOWN { start = m as u32; } }
        let mut fmt0 = Fmt { w: 1920, h: 1080, fps: (25, 1), mode: "1080p25".into() };
        let mut dm: Option<IDeckLinkDisplayMode> = None;
        if input.GetDisplayMode(start, &mut dm).is_ok() { if let Some(m) = &dm { fmt0 = mode_fmt(m); } }
        let fmt = Arc::new(Mutex::new(fmt0));
        let (frames, nosignal) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
        let tc: Arc<Mutex<Option<String>>> = Default::default();
        let cb: IDeckLinkInputCallback = Callback { slot: slot.clone(), input: Shared(input.clone()), fmt: fmt.clone(), frames: frames.clone(), nosignal: nosignal.clone(), tc: tc.clone() }.into();
        input.SetCallback(cb.as_raw()).ok().map_err(|e| format!("{}: SetCallback: {e}", d.name))?;
        let flags = if d.detect { INPUT_ENABLE_FORMAT_DETECTION } else { 0 };
        if let Err(e) = input.EnableVideoInput(start, FORMAT_10BIT_YUV, flags).ok() {
            let _ = input.SetCallback(std::ptr::null_mut());
            return Err(format!("{}: cannot capture 10-bit YUV in this mode: {e}", d.name));
        }
        input.StartStreams().ok().map_err(|e| format!("{}: StartStreams: {e}", d.name))?;
        eprintln!("artlux-engine: decklink: capturing from {} ({}){}", d.name, d.model, if d.detect { ", format detection on" } else { "" });
        while !slot.stop.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(250));
            let flag = |id: u32| status.as_ref().map(|s| { let mut v = BOOL(0); s.GetFlag(id, &mut v).is_ok() && v.as_bool() });
            let (locked, reference) = (flag(STATUS_VIDEO_INPUT_SIGNAL_LOCKED), if d.reference { flag(STATUS_REFERENCE_SIGNAL_LOCKED) } else { None });
            let f = fmt.lock().unwrap();
            let n = frames.load(Ordering::Relaxed);
            let mut line = plate::running(sid, "decklink", f.w, f.h, f.fps, &tc.lock().unwrap(), n, 0,
                json!({ "device": d.name, "model": d.model, "mode": f.mode, "signal": locked, "reference": reference, "noSignalFrames": nosignal.load(Ordering::Relaxed) }));
            if locked == Some(false) || n == 0 { line["state"] = "nosignal".into(); }
            drop(f);
            slot.publish(key, line);
        }
        let _ = input.StopStreams();
        let _ = input.DisableVideoInput();
        let _ = input.SetCallback(std::ptr::null_mut());
    }
    Ok(())
}

// ───────────────────────────────────────── K7-3: play out ────────────────────────────────────────────────────────

/// PLAY OUT on `device` (a persistent ID or a display name; "" = the first DeckLink that can output) in display `mode`
/// (a BMDDisplayMode FourCC, `w` × `h`) — every frame `out` is handed (BGRA, `w` × `h`, from sdiout.rs's ring), shown
/// with DisplayVideoFrameSync (the card shows it at its next frame boundary, locked to its reference). `key_fill`: the
/// card's EXTERNAL keyer on — fill on the first SDI, the frame's α as key on the second. Runs on sdiout's output thread
/// until it is stopped; `ready` is set once the card is open, so the render thread packs nothing for a card that is not.
pub fn play(out: &crate::sdiout::Feed, device: &str, mode: u32, w: u32, h: u32, key_fill: bool) -> Result<(), String> {
    let all = decks()?;
    let d = all.iter().filter(|d| d.output).find(|d| device.is_empty() || d.id.map(|i| i.to_string()).as_deref() == Some(device) || d.name == device)
        .ok_or_else(|| if all.is_empty() { "no DeckLink card found".to_string() } else { format!("DeckLink \"{device}\" cannot play out here (have: {})", all.iter().filter(|d| d.output).map(|d| d.name.clone()).collect::<Vec<_>>().join(", ")) })?;
    unsafe {
        let output: IDeckLinkOutput = d.deck.cast().map_err(|e| format!("{}: no output interface: {e}", d.name))?;
        output.EnableVideoOutput(mode, 0).ok().map_err(|e| format!("{}: cannot play out in this mode: {e}", d.name))?;
        let keyer: Option<IDeckLinkKeyer> = if key_fill {
            if !d.keying { let _ = output.DisableVideoOutput(); return Err(format!("{} cannot key & fill (no external keying on this model)", d.name)); }
            let k: IDeckLinkKeyer = d.deck.cast().map_err(|e| { let _ = output.DisableVideoOutput(); format!("{}: no keyer: {e}", d.name) })?;
            k.Enable(BOOL(1)).ok().map_err(|e| { let _ = output.DisableVideoOutput(); format!("{}: the keyer would not start: {e}", d.name) })?;
            let _ = k.SetLevel(255);
            Some(k)
        } else { None };
        // Two frames, used in turn: the card may still be scanning one out while the next is filled.
        let mut frames: Vec<IDeckLinkMutableVideoFrame> = Vec::new();
        for _ in 0..2 {
            let mut f: Option<IDeckLinkMutableVideoFrame> = None;
            output.CreateVideoFrame(w as i32, h as i32, (w * 4) as i32, FORMAT_8BIT_BGRA, 0, &mut f).ok().map_err(|e| format!("{}: CreateVideoFrame: {e}", d.name))?;
            frames.push(f.ok_or("CreateVideoFrame gave nothing")?);
        }
        eprintln!("artlux-engine: decklink: playing out on {} ({}){}", d.name, d.model, if key_fill { ", key & fill" } else { "" });
        out.opened(&d.name);
        let mut n = 0usize;
        let res = out.serve(&mut |bgra: &[u8]| -> Result<(), String> {
            let f = &frames[n % 2];
            n += 1;
            let mut p: *mut c_void = std::ptr::null_mut();
            f.GetBytes(&mut p).ok().map_err(|e| format!("GetBytes: {e}"))?;
            if p.is_null() { return Err("the card gave no frame memory".into()); }
            std::ptr::copy_nonoverlapping(bgra.as_ptr(), p as *mut u8, bgra.len().min((w * 4 * h) as usize));
            output.DisplayVideoFrameSync(f.as_raw()).ok().map_err(|e| format!("DisplayVideoFrameSync: {e}"))
        }, &mut || { let mut r = 0u32; output.GetReferenceStatus(&mut r).is_ok().then_some(r & REFERENCE_LOCKED != 0) });
        if let Some(k) = &keyer { let _ = k.Disable(); }
        let _ = output.DisableVideoOutput();
        res
    }
}
