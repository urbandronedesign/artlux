//! A PICTURE DRAWN BY A HIDDEN PAGE OF THE HOST, without a copy through the processor (runtime.rs header, `scene`).
//!
//! Electron paints a page into a D3D11 texture and names it by an NT handle that is good in ITS process only, and it has few of
//! them: one that is kept stops the page. So the texture is copied HERE at once, on a thread of its own with a D3D11 device of its
//! own, into textures of the engine, and given back (`sceneFree`) when the copy is done. The drawing takes the newest one when it
//! comes to it; a slow frame never holds the page, and a slow page never holds a frame.
//! One image may hold several pictures, each in a rectangle of its own (`of`): a page then draws all it has once, and what is shown
//! together is of one moment: `latch` takes the newest image for the whole of a tick.
//! The engine takes the handle over itself (DuplicateHandle out of the host's process): Node can not give one away.

use crate::share::{create_slot_as, Slot};
use crate::Gpu;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use windows::core::Interface;
use windows::Win32::Foundation::{CloseHandle, DuplicateHandle, DUPLICATE_SAME_ACCESS, HANDLE};
use windows::Win32::Graphics::Direct3D11::*;
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_FORMAT_R8G8B8A8_UNORM};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcess, PROCESS_DUP_HANDLE};

/// The newest, the one that this tick reads, and one to copy into.
const SLOTS: usize = 3;
const MAX: u32 = 8192;

struct Ring { w: u32, h: u32, slots: Vec<Slot>, newest: usize, seq: u64, /** Of this tick: which, and its `seq`. */ latched: Option<(usize, u64)> }
// SAFETY: a Slot is a wgpu texture and an NT handle that is only closed; neither belongs to a thread.
unsafe impl Send for Ring {}

#[derive(Default)]
pub struct Scenes { rings: Mutex<HashMap<String, Ring>>, count: AtomicU64, /** The drawing's last read of a latched picture. */ read: Mutex<Option<wgpu::SubmissionIndex>> }

struct Own(HANDLE);
impl Drop for Own { fn drop(&mut self) { unsafe { let _ = CloseHandle(self.0); } } }

struct Copier {
    gpu: Arc<Gpu>, all: Arc<Scenes>,
    d11: ID3D11Device1, ctx: ID3D11DeviceContext, done: ID3D11Query,
    /// The host's process, kept open: its number could be another program's later.
    host: Option<(u32, Own)>,
    /// The engine's textures as this device sees them, with the size and format of the ring they belong to.
    into: HashMap<String, (u32, u32, i32, Vec<ID3D11Texture2D>)>,
}

impl Copier {
    fn new(gpu: Arc<Gpu>, all: Arc<Scenes>) -> Result<Copier, String> {
        let (d11, ctx) = crate::spout::d3d11_on_engine_adapter(&gpu)?;
        let mut q = None;
        unsafe { d11.CreateQuery(&D3D11_QUERY_DESC { Query: D3D11_QUERY_EVENT, MiscFlags: 0 }, Some(&mut q)) }.map_err(|e| e.to_string())?;
        Ok(Copier { gpu, all, d11: d11.cast().map_err(|e| e.to_string())?, ctx, done: q.ok_or("no query")?, host: None, into: HashMap::new() })
    }

    fn take(&mut self, m: &Value) -> Result<(), String> {
        let pid = m["pid"].as_u64().unwrap_or(0) as u32;
        let theirs = m["handle"].as_str().and_then(|s| u64::from_str_radix(s.trim_start_matches("0x"), 16).ok()).filter(|h| *h != 0).ok_or("no handle named")?;
        if self.host.as_ref().is_none_or(|(p, _)| *p != pid) {
            self.host = Some((pid, Own(unsafe { OpenProcess(PROCESS_DUP_HANDLE, false, pid) }.map_err(|e| format!("the host's process: {e}"))?)));
        }
        let mine = unsafe {
            let mut out = HANDLE::default();
            DuplicateHandle(self.host.as_ref().unwrap().1.0, HANDLE(theirs as *mut core::ffi::c_void), GetCurrentProcess(), &mut out, 0, false, DUPLICATE_SAME_ACCESS).map_err(|e| format!("its handle: {e}"))?;
            Own(out)
        };
        let src: ID3D11Texture2D = unsafe { self.d11.OpenSharedResource1(mine.0) }.map_err(|e| format!("its picture does not open on the engine's graphics card: {e}"))?;
        let mut d = D3D11_TEXTURE2D_DESC::default();
        unsafe { src.GetDesc(&mut d) };
        let format = match d.Format {
            DXGI_FORMAT_B8G8R8A8_UNORM => wgpu::TextureFormat::Bgra8Unorm,
            DXGI_FORMAT_R8G8B8A8_UNORM => wgpu::TextureFormat::Rgba8Unorm,
            f => return Err(format!("its picture has a format the engine does not draw ({})", f.0)),
        };
        if d.Width == 0 || d.Height == 0 || d.Width > MAX || d.Height > MAX { return Err(format!("its picture is {} x {}", d.Width, d.Height)); }
        let (mut fresh, mut copied): (Vec<(String, Ring)>, Vec<(String, usize)>) = (Vec::new(), Vec::new());
        for p in m["of"].as_array().into_iter().flatten() {
            let (key, n) = (p["key"].as_str().unwrap_or_default(), |k: &str| p[k].as_u64().unwrap_or(0).min(1 << 20) as u32);
            let (x, y, w, h) = (n("x"), n("y"), n("w"), n("h"));
            // The window follows its page a little later: what is not in this image yet keeps its last picture.
            if w == 0 || h == 0 || w > MAX || h > MAX || x + w > d.Width || y + h > d.Height || copied.iter().any(|(k, _)| k == key) { continue; }
            // Another size: a new ring. The old picture stays the one that is shown until the first new one is whole.
            let mut to = 0;
            if self.into.get(key).is_some_and(|i| (i.0, i.1, i.2) == (w, h, d.Format.0)) {
                let rings = self.all.rings.lock().unwrap_or_else(|e| e.into_inner());
                let r = rings.get(key).ok_or("its textures are gone")?;
                to = (0..SLOTS).find(|i| *i != r.newest && Some(*i) != r.latched.map(|l| l.0)).unwrap_or(0);
            } else {
                let slots = (0..SLOTS).map(|_| create_slot_as(&self.gpu, w, h, d.Format, format, wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC)).collect::<Result<Vec<_>, _>>()?;
                let seen = slots.iter().map(|s| unsafe { self.d11.OpenSharedResource1(s.local) }.map_err(|e| format!("the engine's own texture: {e}"))).collect::<Result<Vec<ID3D11Texture2D>, _>>()?;
                self.into.insert(key.to_string(), (w, h, d.Format.0, seen));
                fresh.push((key.to_string(), Ring { w, h, slots, newest: 0, seq: 0, latched: None }));
            }
            let part = D3D11_BOX { left: x, top: y, front: 0, right: x + w, bottom: y + h, back: 1 };
            unsafe { self.ctx.CopySubresourceRegion(&self.into[key].3[to], 0, 0, 0, 0, &src, 0, Some(&part)); }
            copied.push((key.to_string(), to));
        }
        unsafe { self.ctx.End(&self.done); self.ctx.Flush(); }
        // The drawing reads them on another device, and the page paints into its own again: both only when this is done.
        if let Err(e) = crate::mf::wait_copied(&self.ctx, &self.done) { for (k, _) in &fresh { self.into.remove(k); } return Err(e); }
        let seq = self.all.count.fetch_add(1, Ordering::Relaxed) + 1;
        let mut rings = self.all.rings.lock().unwrap_or_else(|e| e.into_inner());
        for (k, r) in fresh { rings.insert(k, r); }
        for (k, to) in copied { if let Some(r) = rings.get_mut(&k) { r.newest = to; r.seq = seq; } }
        Ok(())
    }

    fn forget(&mut self, key: &str) {
        self.into.remove(key);
        self.all.rings.lock().unwrap_or_else(|e| e.into_inner()).remove(key);
    }
}

fn free(n: u64, why: Option<&str>) {
    let mut m = serde_json::json!({ "type": "sceneFree", "n": n });
    if let Some(w) = why { m["why"] = w.into(); }
    crate::runtime::say(&m);
}

/// The thread that copies. Every `scene` with a number is answered, whatever becomes of it: the host waits for it to let the
/// page paint again.
pub fn serve(gpu: Arc<Gpu>, all: Arc<Scenes>, rx: mpsc::Receiver<Value>) {
    let mut copier: Option<Copier> = None;
    for m in rx {
        if m["gone"].as_bool() == Some(true) { if let Some(c) = &mut copier { c.forget(m["key"].as_str().unwrap_or_default()); } continue; }
        let n = m["n"].as_u64().unwrap_or(0);
        let r = (|| {
            if copier.is_none() { copier = Some(Copier::new(gpu.clone(), all.clone())?); }
            copier.as_mut().unwrap().take(&m)
        })();
        // The driver took the device away: a new one with the next picture. What was copied stays to be seen.
        if r.is_err() && copier.as_ref().is_some_and(|c| unsafe { c.d11.GetDeviceRemovedReason() }.is_err()) { copier = None; }
        free(n, r.as_ref().err().map(|e| e.as_str()));
    }
}

impl Scenes {
    /// Once in each tick, before any of them is asked for.
    pub fn latch(&self, gpu: &Gpu) {
        // The slots that the last tick read are given up here: that read must be over. It is, nearly always.
        if let Some(i) = self.read.lock().unwrap_or_else(|e| e.into_inner()).take() { let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: Some(i), timeout: None }); }
        for r in self.rings.lock().unwrap_or_else(|e| e.into_inner()).values_mut() { r.latched = Some((r.newest, r.seq)); }
    }

    /// The picture of `key` in this tick, if it is another one than `seen`: Ok(None) = the same as before, Err = there is none.
    pub fn picture(&self, gpu: &Gpu, key: &str, seen: u64) -> Result<Option<(crate::compose::Picture, u64)>, ()> {
        let (from, w, h, seq) = {
            let mut rings = self.rings.lock().unwrap_or_else(|e| e.into_inner());
            let r = rings.get_mut(key).ok_or(())?;
            // One that came since `latch`, with a new size, must not be a hole for one tick.
            let (i, seq) = *r.latched.get_or_insert((r.newest, r.seq));
            if seq == seen { return Ok(None); }
            (r.slots[i].texture.clone(), r.w, r.h, seq)
        };
        // As Spout's (spout.rs `frame`): into a texture of this picture alone. Its colours are already multiplied by its
        // transparency, as the page's compositor leaves them.
        let tex = crate::compose::hap_texture(gpu, &from, w, h, 0, false).0;
        *self.read.lock().unwrap_or_else(|e| e.into_inner()) = crate::last_own();
        Ok(Some((crate::compose::Picture::gpu_frame(w, h, tex, [0, 0, w, h]), seq)))
    }
}
