// Native NDI receive + send for ArtLux (napi-rs). Loaded in the MAIN process (the
// sandboxed renderer can't require a .node). Receive mirrors the Spout receiver: poll a
// frame, downscale to a capped RGBA buffer, hand it to JS for IPC. Send publishes a named
// NDI source per projector output, fed raw RGBA bytes from the renderer over IPC.
//
// The real implementation (feature `ndi`) links the NDI 6 SDK via the grafton-ndi crate.
// Without the feature it compiles to no-op stubs so SDK-less machines (this dev sandbox,
// CI without the SDK) still build — exactly like spout-receiver on non-Windows.

#[macro_use]
extern crate napi_derive;

use napi::bindgen_prelude::Buffer;

#[napi(object)]
pub struct NdiFrame {
    pub width: u32,
    pub height: u32,
    pub data: Buffer, // RGBA, width×height (downscaled)
    // The source's true resolution (data is downscaled to width×height) so the renderer
    // can size the stage to the real aspect ratio.
    pub src_width: u32,
    pub src_height: u32,
}

// ---------------- Real implementation (NDI 6 SDK via grafton-ndi) ----------------
#[cfg(feature = "ndi")]
mod imp {
    use super::NdiFrame;
    use grafton_ndi::{
        Finder, FinderOptions, PixelFormat, Receiver, ReceiverBandwidth, ReceiverColorFormat,
        ReceiverOptions, Sender, SenderOptions, VideoFrame, NDI,
    };
    use napi::bindgen_prelude::Buffer;
    use std::collections::HashMap;
    use std::sync::Mutex;
    use std::time::Duration;

    // Cap received frames so the napi Buffer + IPC stay light (NDI is often 1080p+).
    // Full HD everywhere since 2026-12-20 (the owner: NDI at a minimum of 1920x1080; it was 720p outside broadcast).
    // Still runtime-settable: main sets it at start, which also lifts an older prebuilt addon (macOS) to 1080p.
    static CAP: Mutex<(u32, u32)> = Mutex::new((1920, 1080));

    // napi calls + the poll run on the single JS thread, so the NDI handles never cross
    // threads (same justification as spout-receiver's `unsafe impl Send`).
    struct Recv {
        _ndi: NDI,
        rx: Receiver,
    }
    unsafe impl Send for Recv {}
    // ONE RECEIVER PER STREAM, keyed by an id the caller chooses (the plugin uses the stream name).
    // This used to be a single `Option<Recv>`, so the whole app could watch ONE NDI stream: two timeline
    // layers (or two surfaces) asking for different senders fought, and the most recent one won. The
    // legacy recvConnect/recvDisconnect/recvFrame exports below still drive the receiver under id "".
    static RECVS: Mutex<Option<HashMap<String, Recv>>> = Mutex::new(None);
    const LEGACY_ID: &str = "";

    // ONE LONG-LIVED FINDER for every connect. Each connect used to open a fresh Finder and block the
    // main process for 2 s while it rediscovered the network — tolerable for one receiver, not for
    // several retrying at once. A finder that stays up keeps its source list current, so a connect is
    // normally a lookup; when the name is not there yet we wait briefly and let the caller retry.
    static FINDER: Mutex<Option<Finder>> = Mutex::new(None);

    struct Send1 {
        _ndi: NDI,
        tx: Sender,
    }
    unsafe impl Send for Send1 {}
    static SENDERS: Mutex<Option<HashMap<String, Send1>>> = Mutex::new(None);

    pub fn set_recv_cap(w: u32, h: u32) {
        if w > 0 && h > 0 {
            *CAP.lock().unwrap() = (w, h);
        }
    }

    pub fn runtime_available() -> bool {
        NDI::new().is_ok()
    }

    pub fn cpu_supported() -> bool {
        NDI::is_supported_cpu()
    }

    pub fn list_sources() -> Vec<String> {
        let Ok(ndi) = NDI::new() else { return Vec::new() };
        let Ok(finder) = Finder::new(&ndi, &FinderOptions::builder().show_local_sources(true).build())
        else {
            return Vec::new();
        };
        match finder.find_sources(Duration::from_millis(1000)) {
            Ok(srcs) => srcs.iter().map(|s| s.name.clone()).collect(),
            Err(_) => Vec::new(),
        }
    }

    fn find_source(name: &str) -> napi::Result<grafton_ndi::Source> {
        let mut g = FINDER.lock().unwrap();
        let fresh = g.is_none();
        if fresh {
            let ndi = NDI::new().map_err(reason("ndi init"))?;
            let f = Finder::new(&ndi, &FinderOptions::builder().show_local_sources(true).build())
                .map_err(reason("ndi find"))?;
            *g = Some(f);
        }
        let finder = g.as_ref().unwrap();
        let pick = |srcs: Vec<grafton_ndi::Source>| {
            if name.is_empty() {
                srcs.into_iter().next()
            } else {
                srcs.into_iter().find(|s| s.name == name)
            }
        };
        if let Some(s) = pick(finder.current_sources().map_err(reason("ndi sources"))?) {
            return Ok(s);
        }
        // A brand-new finder has heard nothing yet: give mDNS a moment. After that, keep the wait short —
        // this runs on the main process, and the caller retries every 2 s anyway.
        let wait = if fresh { 1500 } else { 300 };
        let _ = finder.wait_for_sources(Duration::from_millis(wait));
        pick(finder.current_sources().map_err(reason("ndi sources"))?)
            .ok_or_else(|| napi::Error::from_reason("ndi source not found"))
    }

    pub fn recv_open(id: String, name: String) -> napi::Result<()> {
        let source = find_source(&name)?;
        let ndi = NDI::new().map_err(reason("ndi init"))?;
        let opts = ReceiverOptions::builder(source)
            .color(ReceiverColorFormat::RGBX_RGBA)
            .bandwidth(ReceiverBandwidth::Highest)
            .build();
        let rx = Receiver::new(&ndi, &opts).map_err(reason("ndi recv"))?;
        RECVS
            .lock()
            .unwrap()
            .get_or_insert_with(HashMap::new)
            .insert(id, Recv { _ndi: ndi, rx });
        Ok(())
    }

    pub fn recv_close(id: String) {
        if let Some(map) = RECVS.lock().unwrap().as_mut() {
            map.remove(&id);
        }
    }

    pub fn recv_frame_of(id: String) -> Option<NdiFrame> {
        let g = RECVS.lock().unwrap();
        let st = g.as_ref()?.get(&id)?;
        // ZERO-WAIT, DRAINED. With one receiver a 5 ms blocking capture per 16 ms poll was affordable;
        // with N it is N×5 ms of a stalled main process. Take whatever is queued without waiting and keep
        // only the newest, so a source faster than the poll never builds latency.
        let mut last = None;
        while let Ok(Some(f)) = st.rx.video().try_capture_ref(Duration::from_millis(0)) {
            last = Some(f);
        }
        let video = last?;
        let sw = video.width() as u32;
        let sh = video.height() as u32;
        if sw == 0 || sh == 0 {
            return None;
        }
        let (max_w, max_h) = *CAP.lock().unwrap();
        let (ow, oh) = fit(sw, sh, max_w, max_h);
        let out = downscale_rgba(video.data(), sw, sh, ow, oh);
        Some(NdiFrame {
            width: ow,
            height: oh,
            data: out.into(),
            src_width: sw,
            src_height: sh,
        })
    }

    // Legacy single-receiver API — the receiver under id "".
    pub fn recv_connect(name: String) -> napi::Result<()> {
        recv_open(LEGACY_ID.to_string(), name)
    }

    pub fn recv_disconnect() {
        recv_close(LEGACY_ID.to_string())
    }

    pub fn recv_frame() -> Option<NdiFrame> {
        recv_frame_of(LEGACY_ID.to_string())
    }

    pub fn send_create(id: String, name: String) -> napi::Result<()> {
        let ndi = NDI::new().map_err(reason("ndi init"))?;
        let opts = SenderOptions::builder(name.as_str()).clock_video(true).build();
        let tx = Sender::new(&ndi, &opts).map_err(reason("ndi send"))?;
        SENDERS
            .lock()
            .unwrap()
            .get_or_insert_with(HashMap::new)
            .insert(id, Send1 { _ndi: ndi, tx });
        Ok(())
    }

    pub fn send_frame(id: String, width: u32, height: u32, data: Buffer) -> napi::Result<()> {
        let mut g = SENDERS.lock().unwrap();
        let Some(map) = g.as_mut() else { return Ok(()) };
        let Some(s) = map.get_mut(&id) else { return Ok(()) };
        // Renderer reads pixels as RGBA (gl.readPixels).
        let mut frame = VideoFrame::builder()
            .resolution(width as i32, height as i32)
            .pixel_format(PixelFormat::RGBA)
            .frame_rate(60, 1)
            .build()
            .map_err(reason("ndi frame"))?;
        let dst = frame.data_mut();
        let n = dst.len().min(data.len());
        dst[..n].copy_from_slice(&data[..n]);
        s.tx.send_video(&frame);
        Ok(())
    }

    pub fn send_destroy(id: String) {
        if let Some(map) = SENDERS.lock().unwrap().as_mut() {
            map.remove(&id);
        }
    }

    fn reason(ctx: &'static str) -> impl Fn(grafton_ndi::Error) -> napi::Error {
        move |e| napi::Error::from_reason(format!("{ctx}: {e}"))
    }

    // Largest w×h that fits within (max_w, max_h) preserving aspect (never upscales).
    fn fit(sw: u32, sh: u32, max_w: u32, max_h: u32) -> (u32, u32) {
        if sw <= max_w && sh <= max_h {
            return (sw, sh);
        }
        let rw = max_w as f64 / sw as f64;
        let rh = max_h as f64 / sh as f64;
        let r = rw.min(rh);
        (((sw as f64 * r) as u32).max(1), ((sh as f64 * r) as u32).max(1))
    }

    // Nearest-neighbour downscale of a tightly-packed RGBA image (stride = sw*4) to ow×oh.
    fn downscale_rgba(src: &[u8], sw: u32, sh: u32, ow: u32, oh: u32) -> Vec<u8> {
        let mut out = vec![0u8; (ow * oh * 4) as usize];
        // Same picture as the per-pixel form it replaced (2026-12-20), without its two 64-bit divisions per pixel:
        // the source column of each output column once, a straight copy when nothing is scaled. At full HD the
        // per-pixel form was most of a 60 fps frame's budget, on the thread that also receives.
        if ow == sw && oh == sh && src.len() >= out.len() {
            let n = out.len();
            out.copy_from_slice(&src[..n]);
            for px in out.chunks_exact_mut(4) {
                px[3] = 255;
            }
            return out;
        }
        let cols: Vec<usize> = (0..ow).map(|x| (x as u64 * sw as u64 / ow as u64) as usize * 4).collect();
        for y in 0..oh {
            let sy = (y as u64 * sh as u64 / oh as u64) as usize;
            let row = sy * sw as usize * 4;
            let drow = y as usize * ow as usize * 4;
            for (x, &sx) in cols.iter().enumerate() {
                let si = row + sx;
                let di = drow + x * 4;
                if si + 3 < src.len() {
                    out[di..di + 4].copy_from_slice(&src[si..si + 4]);
                    out[di + 3] = 255;
                }
            }
        }
        out
    }
}

// ---------------- Stubs (no NDI SDK at build) ----------------
#[cfg(not(feature = "ndi"))]
mod imp {
    use super::NdiFrame;
    use napi::bindgen_prelude::Buffer;

    pub fn set_recv_cap(_w: u32, _h: u32) {}
    pub fn runtime_available() -> bool {
        false
    }
    pub fn cpu_supported() -> bool {
        false
    }
    pub fn list_sources() -> Vec<String> {
        Vec::new()
    }
    pub fn recv_connect(_name: String) -> napi::Result<()> {
        Ok(())
    }
    pub fn recv_disconnect() {}
    pub fn recv_frame() -> Option<NdiFrame> {
        None
    }
    pub fn recv_open(_id: String, _name: String) -> napi::Result<()> {
        Ok(())
    }
    pub fn recv_close(_id: String) {}
    pub fn recv_frame_of(_id: String) -> Option<NdiFrame> {
        None
    }
    pub fn send_create(_id: String, _name: String) -> napi::Result<()> {
        Ok(())
    }
    pub fn send_frame(_id: String, _width: u32, _height: u32, _data: Buffer) -> napi::Result<()> {
        Ok(())
    }
    pub fn send_destroy(_id: String) {}
}

// ---------------- napi exports ----------------
#[napi]
pub fn set_recv_cap(w: u32, h: u32) {
    imp::set_recv_cap(w, h)
}
#[napi]
pub fn runtime_available() -> bool {
    imp::runtime_available()
}
#[napi]
pub fn cpu_supported() -> bool {
    imp::cpu_supported()
}
#[napi]
pub fn list_sources() -> Vec<String> {
    imp::list_sources()
}
#[napi]
pub fn recv_connect(name: String) -> napi::Result<()> {
    imp::recv_connect(name)
}
#[napi]
pub fn recv_disconnect() {
    imp::recv_disconnect()
}
#[napi]
pub fn recv_frame() -> Option<NdiFrame> {
    imp::recv_frame()
}
#[napi]
pub fn recv_open(id: String, name: String) -> napi::Result<()> {
    imp::recv_open(id, name)
}
#[napi]
pub fn recv_close(id: String) {
    imp::recv_close(id)
}
#[napi]
pub fn recv_frame_of(id: String) -> Option<NdiFrame> {
    imp::recv_frame_of(id)
}
#[napi]
pub fn send_create(id: String, name: String) -> napi::Result<()> {
    imp::send_create(id, name)
}
#[napi]
pub fn send_frame(id: String, width: u32, height: u32, data: Buffer) -> napi::Result<()> {
    imp::send_frame(id, width, height, data)
}
#[napi]
pub fn send_destroy(id: String) {
    imp::send_destroy(id)
}
