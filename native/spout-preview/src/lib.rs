// Small pictures of Spout senders, for the windows of ArtLux Interactive. Loaded in a process of its own
// (src/interactive/main/feeds.worker.ts), never in main.
//
// WHY NOT native/spout-receiver? That one hands out a GPU texture, and Electron takes such a texture only in the
// MAIN process: a fault of a graphics driver there would end the app and the visit. It also knows one sender at a time.
// Here the pictures are small, so they may cross as pixels: the graphics card makes them small (its mipmaps), and only
// the small one is read back, one call later, so nothing ever waits for the card. The real outputs do not use this:
// the engine opens the texture of the sender itself.
#[macro_use]
extern crate napi_derive;
use napi::bindgen_prelude::Buffer;

#[napi(object)]
pub struct Small {
    pub width: u32,
    pub height: u32,
    /// RGBA, opaque: as in the engine, the alpha of a sender counts for nothing, because many leave it at 0.
    pub data: Buffer,
    pub src_width: u32,
    pub src_height: u32,
}

#[cfg(windows)]
mod imp {
    use super::Small;
    use spout2::dx::{Receiver, Sender};
    use std::cell::RefCell;
    use std::collections::HashMap;
    use std::mem::ManuallyDrop;
    use windows::core::Interface;
    use windows::Win32::Foundation::{HANDLE, HMODULE};
    use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_UNKNOWN, D3D_FEATURE_LEVEL_11_0};
    use windows::Win32::Graphics::Direct3D11::*;
    use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT, DXGI_SAMPLE_DESC};
    use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1};

    struct Card { dev: ID3D11Device, ctx: ID3D11DeviceContext }
    struct Open {
        card: usize, handle: isize, w: u32, h: u32, fmt: u32, max: u32,
        src: ID3D11Texture2D, small: ID3D11Texture2D, view: ID3D11ShaderResourceView, back: ID3D11Texture2D,
        level: u32, lw: u32, lh: u32, /* A picture is on its way back. */ asked: bool,
    }
    #[derive(Default)]
    struct All { names: Option<Receiver>, cards: Vec<Card>, open: HashMap<String, Open>, /* Ours, that others see. */ sent: HashMap<String, Sender> }
    // All calls come from the one JS thread of its process.
    // Never given back at the end of the thread: Windows has then already ended the threads of the graphics driver, and the process falls (exit code 122, or a fault with a sender).
    // Windows takes it all with the process. Our names: who sends calls `unsend` before it ends (feeds.worker.ts does).
    thread_local!(static ALL: RefCell<ManuallyDrop<All>> = RefCell::default());

    fn cards() -> Vec<Card> {
        let Ok(f) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else { return Vec::new() };
        (0..).map_while(|i| unsafe { f.EnumAdapters1(i) }.ok()).filter_map(|a| {
            let (mut dev, mut ctx) = (None, None);
            unsafe { D3D11CreateDevice(&a, D3D_DRIVER_TYPE_UNKNOWN, HMODULE::default(), D3D11_CREATE_DEVICE_BGRA_SUPPORT, Some(&[D3D_FEATURE_LEVEL_11_0]), D3D11_SDK_VERSION, Some(&mut dev), None, Some(&mut ctx)) }.ok()?;
            Some(Card { dev: dev?, ctx: ctx? })
        }).collect()
    }
    unsafe fn source(dev: &ID3D11Device, handle: isize) -> Option<ID3D11Texture2D> {
        let h = HANDLE(handle as *mut _);
        let mut t = None;
        // The old kind of handle first: it is what nearly all senders give.
        if unsafe { dev.OpenSharedResource::<ID3D11Texture2D>(h, &mut t) }.is_ok() { if let Some(t) = t { return Some(t); } }
        unsafe { dev.cast::<ID3D11Device1>().ok()?.OpenSharedResource1(h) }.ok()
    }
    impl Open {
        fn new(cards: &[Card], handle: isize, w: u32, h: u32, fmt: u32, max: u32) -> Result<Open, String> {
            // A shared texture opens only on the card of its sender.
            let (card, src) = cards.iter().enumerate().find_map(|(i, c)| unsafe { source(&c.dev, handle) }.map(|t| (i, t))).ok_or("its picture cannot be opened")?;
            let level = (0..32).find(|l| (w >> l).max(1) <= max.max(1)).unwrap_or(0).min(31 - w.max(h).leading_zeros());
            let (lw, lh) = ((w >> level).max(1), (h >> level).max(1));
            let make = |w, h, levels, usage, bind: i32, cpu: i32, misc: i32| -> Result<ID3D11Texture2D, String> {
                let d = D3D11_TEXTURE2D_DESC { Width: w, Height: h, MipLevels: levels, ArraySize: 1, Format: DXGI_FORMAT(fmt as i32), SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 }, Usage: usage, BindFlags: bind as u32, CPUAccessFlags: cpu as u32, MiscFlags: misc as u32 };
                let mut t = None;
                unsafe { cards[card].dev.CreateTexture2D(&d, None, Some(&mut t)) }.map_err(|e| e.message().to_string())?;
                t.ok_or_else(|| "no memory on the graphics card".into())
            };
            let small = make(w, h, level + 1, D3D11_USAGE_DEFAULT, D3D11_BIND_SHADER_RESOURCE.0 | D3D11_BIND_RENDER_TARGET.0, 0, D3D11_RESOURCE_MISC_GENERATE_MIPS.0)?;
            let back = make(lw, lh, 1, D3D11_USAGE_STAGING, 0, D3D11_CPU_ACCESS_READ.0, 0)?;
            let mut view = None;
            unsafe { cards[card].dev.CreateShaderResourceView(&small, None, Some(&mut view)) }.map_err(|e| e.message().to_string())?;
            Ok(Open { card, handle, w, h, fmt, max, src, small, view: view.ok_or("no view")?, back, level, lw, lh, asked: false })
        }
        /// The picture that was asked for at the last call, if the card has it, and then the next one is asked for.
        fn turn(&mut self, c: &Card) -> Result<Option<Small>, String> {
            let mut out = None;
            unsafe {
                if self.asked {
                    let mut m = D3D11_MAPPED_SUBRESOURCE::default();
                    match c.ctx.Map(&self.back, 0, D3D11_MAP_READ, D3D11_MAP_FLAG_DO_NOT_WAIT.0 as u32, Some(&mut m)) {
                        Err(e) if e.code() == windows::Win32::Graphics::Dxgi::DXGI_ERROR_WAS_STILL_DRAWING => return Ok(None),
                        Err(e) => return Err(e.message().to_string()),
                        Ok(()) => {
                            let (w, h) = (self.lw as usize, self.lh as usize);
                            let mut v = Vec::with_capacity(w * h * 4);
                            for y in 0..h {
                                let row = std::slice::from_raw_parts((m.pData as *const u8).add(y * m.RowPitch as usize), w * 4);
                                if self.fmt == 87 { v.extend(row.chunks_exact(4).flat_map(|p| [p[2], p[1], p[0], 255])); } else { v.extend(row.chunks_exact(4).flat_map(|p| [p[0], p[1], p[2], 255])); }
                            }
                            c.ctx.Unmap(&self.back, 0);
                            out = Some(Small { width: self.lw, height: self.lh, data: v.into(), src_width: self.w, src_height: self.h });
                        }
                    }
                }
                c.ctx.CopySubresourceRegion(&self.small, 0, 0, 0, 0, &self.src, 0, None);
                if self.level > 0 { c.ctx.GenerateMips(&self.view); }
                c.ctx.CopySubresourceRegion(&self.back, 0, 0, 0, 0, &self.small, self.level, None);
                c.ctx.Flush();
                self.asked = true;
            }
            Ok(out)
        }
    }

    impl All {
        fn names(&mut self) -> Option<&Receiver> { if self.names.is_none() { self.names = Receiver::new(None).ok(); } self.names.as_ref() }
        fn frame(&mut self, name: &str, max: u32) -> Result<Option<Small>, String> {
            // Its share handle changes when it starts again or takes another size.
            let Some(i) = self.names().and_then(|r| r.sender_info(name).ok()).filter(|i| !i.share_handle.is_null() && i.width > 0 && i.height > 0) else { self.open.remove(name); return Ok(None) };
            if i.format != 87 && i.format != 28 { return Err(format!("it sends in a format that ArtLux does not take ({})", i.format)); }
            let handle = i.share_handle as isize;
            if self.open.get(name).is_none_or(|o| (o.handle, o.w, o.h, o.fmt, o.max) != (handle, i.width, i.height, i.format, max)) {
                self.open.remove(name);
                if self.cards.is_empty() { self.cards = cards(); }
                let o = Open::new(&self.cards, handle, i.width, i.height, i.format, max)?;
                self.open.insert(name.into(), o);
            }
            let o = self.open.get_mut(name).unwrap();
            let r = o.turn(&self.cards[o.card]);
            // The card was lost, or the sender left in this moment: all is opened again at the next call.
            if r.is_err() { self.open.clear(); self.cards.clear(); }
            r
        }
    }
    impl All {
        fn send(&mut self, name: &str, px: &[u8], w: u32, h: u32) -> Result<String, String> {
            if !self.sent.contains_key(name) {
                // Asking for the list takes the names of the dead out of it. A process of ours that fell would else leave its name taken, and the next one would be `name_1`, that nobody looks for.
                if let Some(r) = self.names() { r.sender_list(); }
                let mut s = Sender::new(name).map_err(|e| e.to_string())?;
                // RGBA, as the pixels come: nobody has to turn them.
                s.set_format(28);
                self.sent.insert(name.into(), s);
            }
            let s = self.sent.get_mut(name).unwrap();
            // The card was lost: at the next picture it begins anew.
            if let Err(e) = s.send_image(px, w, h) { self.sent.remove(name); return Err(e.to_string()); }
            Ok(s.name())
        }
    }
    pub fn send(name: &str, px: &[u8], w: u32, h: u32) -> Result<String, String> { ALL.with_borrow_mut(|a| a.send(name, px, w, h)) }
    pub fn unsend(name: &str) { ALL.with_borrow_mut(|a| { a.sent.remove(name); }) }
    pub fn senders() -> Vec<String> { ALL.with_borrow_mut(|a| a.names().map(|r| r.sender_list()).unwrap_or_default()) }
    pub fn frame(name: &str, max: u32) -> Result<Option<Small>, String> { ALL.with_borrow_mut(|a| a.frame(name, max)) }
    pub fn close(name: &str) { ALL.with_borrow_mut(|a| { a.open.remove(name); if a.open.is_empty() { a.cards.clear(); } }) }
}
#[cfg(not(windows))]
mod imp {
    use super::Small;
    pub fn senders() -> Vec<String> { Vec::new() }
    pub fn frame(_: &str, _: u32) -> Result<Option<Small>, String> { Ok(None) }
    pub fn close(_: &str) {}
    pub fn send(_: &str, _: &[u8], _: u32, _: u32) -> Result<String, String> { Err("Spout exists only on Windows".into()) }
    pub fn unsend(_: &str) {}
}

/// Who sends now.
#[napi]
pub fn senders() -> Vec<String> { imp::senders() }
/// The newest picture of a sender, at most `max` wide. None: nobody sends, or the first one is still on its way. It fails with a reason in words.
#[napi]
pub fn frame(name: String, max: u32) -> napi::Result<Option<Small>> { imp::frame(&name, max).map_err(napi::Error::from_reason) }
#[napi]
pub fn close(name: String) { imp::close(&name) }
/// A picture for other programs, by this name: RGBA, the first row on top. The sender begins with its first picture, and gives the name that others see: `name_1` when another program has it already.
#[napi]
pub fn send(name: String, data: Buffer, width: u32, height: u32) -> napi::Result<String> { imp::send(&name, &data, width, height).map_err(napi::Error::from_reason) }
/// It is gone from the lists of the others.
#[napi]
pub fn unsend(name: String) { imp::unsend(&name) }
