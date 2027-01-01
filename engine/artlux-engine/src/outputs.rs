//! E1f-3 — THE PROJECTOR OUTPUTS AT RUNTIME: the engine's own windows, fed by the live document.
//!
//! In `--serve`, a WINDOWS THREAD runs a winit event loop (with_any_thread: the stdin reader keeps the main
//! thread, as in E1a) and keeps one borderless, fullscreen, TOPMOST window per projector output the engine
//! owns, on the display it names (windows.rs match_display: exact physical bounds — the host converts —
//! and an output whose display is missing is NOT opened anywhere else). Each window has its own PRESENTER
//! thread (E0b's shape: FIFO on its own display, visible from creation, never joined from the window
//! thread): it redraws the raster through projector.rs — byte-identical to the app's ProjectorGL (E1e-1) —
//! whenever its surface's picture or its settings change, and flips it onto the swapchain every vblank.
//!
//! The pictures come from the render thread (runtime.rs), which already composes every surface's source
//! for the LEDs: it publishes the projected surfaces' pictures here with a generation, so a still is
//! uploaded (and mipped) once and an effect or a HAP frame each time it moves.
//!
//! TOPMOST is the fallback, not decoration: the app keeps its own projector windows open UNDER these
//! (told they are covered, so they stop drawing). The engine dying takes its windows with it and the
//! app's are already on the display — main uncovers them and they draw on their next frame.

use crate::compose::Picture;
use crate::projector::{self, Opts};
use crate::windows::{match_display, DisplayMatch};
use crate::Gpu;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use winit::application::ApplicationHandler;
use winit::dpi::PhysicalSize;
use winit::event::WindowEvent;
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop, EventLoopProxy};
use winit::monitor::MonitorHandle;
use winit::window::{Fullscreen, Window, WindowId, WindowLevel};

/// One output, as the document describes it.
#[derive(Clone)]
pub struct Spec {
    pub id: String,
    pub surface_id: String,
    pub display: DisplayMatch,
    pub opts: Opts,
    /// Item 3: the output's imported calibration map (the files main wrote), drawn instead of the warp.
    pub baked: Option<BakedFiles>,
    /// E6f: a WINDOWED output — an ordinary decorated window the operator moves and resizes, opened where the
    /// app's (hidden) window is: its CONTENT rect in physical pixels (x, y, w, h). None = fullscreen on `display`.
    pub window: Option<(i32, i32, u32, u32)>,
    /// The document's `windowsAsAsked` (runtime.rs header): full screen also on a display whose bounds the host has rounded
    /// (`windows::pick_display`), and a maximised window takes the place it is given.
    pub as_asked: bool,
    /// The output's name — a windowed output's title, as the app titles its window.
    pub title: String,
    /// E6f: a windowed output's badge — the raster key (`badge:<surface>`) of the app's own bitmap, drawn at
    /// BADGE_AT × the window's scale with BADGE_OPACITY, as the app's window draws it (components/brand/badge.ts).
    pub badge: Option<String>,
    /// E6f: an NDI SEND of this output — its source name and the app's capture cap (ProjectorApp captureNdi: the
    /// window's pixels, fitted within it). Sent every ≥ 33 ms, as the app's window sends.
    pub ndi: Option<NdiOut>,
    /// The document gives it `pieces` (pieces.rs): its surface and its calibration file are then not read, so another
    /// one of either is no reason to open the window again.
    pub pieces: bool,
}

#[derive(Clone, PartialEq)]
pub struct NdiOut { pub name: String, pub max: (u32, u32) }

/// E6f: the app's capture size (ProjectorGL.captureRGBA): the window's size, or fitted within the cap — aspect kept,
/// each side `max(1, round(side × r))`, never upscaled.
pub fn ndi_fit(cw: u32, ch: u32, (mw, mh): (u32, u32)) -> (u32, u32) {
    if cw <= mw && ch <= mh { return (cw, ch); }
    let r = (mw as f64 / cw as f64).min(mh as f64 / ch as f64);
    (((cw as f64 * r).round() as u32).max(1), ((ch as f64 * r).round() as u32).max(1))
}

/// E6f: where and how the app draws a windowed output's badge (components/brand/badge.ts BADGE, CSS pixels).
const BADGE_AT: (f64, f64) = (14.0, 12.0);
// 0.85 as CHROMIUM APPLIES IT: a layer's opacity is quantised to 8 bits (round(0.85 × 255) = 217) — measured: at
// exactly 0.85 every one of 674 differing badge pixels was the app's value minus 1 (238 × 0.85 = 202.3 → 202, the
// app 203 = 238 × 217/255 = 202.5).
const BADGE_OPACITY: f32 = 217.0 / 255.0;
const BADGE_WGSL: &str = r#"
@group(0) @binding(0) var t: texture_2d<f32>;
struct U { off: vec2<f32>, op: f32, pad: f32 };
@group(0) @binding(1) var<uniform> u: U;
@vertex
fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
    let x = f32((i << 1u) & 2u);
    let y = f32(i & 2u);
    return vec4<f32>(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
}
@fragment
fn fs(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
    // 1:1 texel copy (the bitmap is at the window's scale), premultiplied, times the layer's opacity — drawn on the
    // SWAPCHAIN, top-down, after the flip: window chrome over the output, never IN it (the app's NDI capture reads
    // its GL canvas, under the DOM badge — measured: a badge in the raster put 2 659 pixels into the NDI frame).
    return textureLoad(t, vec2<i32>(p.xy - u.off), 0) * u.op;
}
"#;

/// A baked map as files: `uv` (f32 u, v, spare per projector pixel, NaN = no content) and an optional 8-bit
/// rig blend. `key` changes when the map does (the window is then reopened with the new one).
#[derive(Clone, PartialEq)]
pub struct BakedFiles { pub key: String, pub w: u32, pub h: u32, pub uv: String, pub alpha: Option<(u32, u32, String)> }

/// What the presenters read, shared with the render thread.
#[derive(Default)]
pub struct Shared {
    /// surface id → (generation, picture)
    pub pictures: HashMap<String, (u64, Arc<Picture>)>,
    /// output id → (settings version, settings) — brightness × opacity included, per tick.
    pub opts: HashMap<String, (u64, Opts)>,
    /// The app's cold-start hold: while the show boots every output shows BLACK, as the app's do.
    pub booting: bool,
    /// E6f: raster key → (generation, picture) of each windowed output's badge.
    pub badges: HashMap<String, (u64, Arc<Picture>)>,
    /// E6f: output id → (version, venue) of each calibrated output in RENDER mode (calib3d.rs) — drawn instead of
    /// its surface. The surfaces the venue shows are published in `pictures` as `venue:<surface id>`.
    pub calib: HashMap<String, (u64, Arc<crate::calib3d::View>)>,
    /// E6i step 2: output id → why, for each output of the document the engine does NOT show (the app keeps it) —
    /// reported beside the windows that opened.
    pub refused: Vec<(String, String)>,
    /// Output id → its pieces (pieces.rs), drawn instead of its surface; the version is that of its `opts`. Their
    /// pictures are in `pictures` as any surface's.
    pub pieces: HashMap<String, Arc<crate::pieces::List>>,
    /// Output id → the mask of its one picture (`output.projMask`, only for a host that asks: runtime.rs header).
    pub masks: HashMap<String, Arc<crate::pieces::Mask>>,
    /// Of the surfaces the pieces show, those of which not one layer has a picture yet (or any more): the composite is there,
    /// and empty. As ONE picture on a projector it is black, as ever; as a piece it is none (pieces.rs).
    pub empty: std::collections::HashSet<String>,
}

impl Shared {
    /// The pieces of an output, and the pictures there are for them.
    pub fn pieces_of(&self, id: &str) -> Option<(Arc<crate::pieces::List>, crate::pieces::Pictures)> {
        let l = self.pieces.get(id)?;
        let there = |s: &String| self.pictures.get(s).filter(|_| !self.empty.contains(s)).cloned();
        Some((l.clone(), l.iter().filter_map(|(p, _)| Some((p.surface.clone(), there(&p.surface)?))).collect()))
    }
}

/// E4a: `View3d(true)` opens the engine's 3D view window (view3d.rs), `false` closes it.
/// `Front(id)`: that windowed output above the other windows.
pub enum Cmd { Set(Vec<Spec>), View3d(bool), Front(String), Quit }

/// E4a: the open 3D view — an ordinary window (decorated, movable to any screen, resizable), its presenter,
/// and the mouse state that drives its camera.
struct View {
    window: Arc<Window>, stop: Arc<AtomicBool>, thread: Option<std::thread::JoinHandle<()>>,
    cursor: Option<(f64, f64)>, orbit: bool, pan: bool,
    /// E4b: where the left button went down and how far the cursor has travelled since — a press that ends
    /// within CLICK_PX of where it started is a CLICK (a pick), anything further was an orbit.
    press: Option<(f64, f64)>, travel: f64,
    /// Shift or Ctrl held: a click ADDS to (or takes from) the editor's selection.
    additive: bool,
    /// E4b: the place last reported, its un-maximised rect, and when it last changed — reported to main
    /// PLACE_SETTLE after the last move / resize (a drag is hundreds of events; main writes a prefs file).
    reported: Option<crate::view3d::Place>, normal: Option<(i32, i32, u32, u32)>, moved_at: Option<std::time::Instant>,
    /// When it was opened (hidden): the backstop shows it VIEW_SHOW_BACKSTOP later if its first frame has not.
    opened_at: std::time::Instant,
    /// D4d-2: the pane a press went down in (four views) — an orbit / pan / click belongs to it until release; and Ctrl
    /// and Alt held (Ctrl+Alt+Q flips the editor's layout).
    pane: crate::view3d::PaneView, ctrl: bool, alt: bool,
    /// E4b: a gizmo drag — the handle, the gizmo as grabbed, where along the axis the press was, the offset last
    /// sent and when (moves are sent at most every MOVE_EVERY).
    grab: Option<Grab>,
    /// G1-3d: an editor-owned drag handle held (its id, the pane it was grabbed in, when a move was last sent).
    handle: Option<(String, crate::view3d::PaneView, std::time::Instant)>,
}
const MOVE_EVERY: Duration = Duration::from_millis(16);
/// The 3D view is shown by its first presented frame; if that has not come this long after opening, it is shown anyway.
const VIEW_SHOW_BACKSTOP: Duration = Duration::from_millis(2000);
/// A held gizmo handle: which, the gizmo as grabbed, the reading at the press and the last one (a rotate's angle
/// unwrapped across ±π), the gesture last sent and when.
struct Grab { axis: usize, g: crate::gizmo::Gizmo, r0: f32, r_prev: f32, unwrapped: f32, last: crate::gizmo::Gesture, sent: std::time::Instant,
    /// D4d-2: the pane the handle was grabbed in — the drag reads its rays through that pane's camera to the end.
    pane: crate::view3d::PaneView }
const PLACE_SETTLE: Duration = Duration::from_millis(500);
const CLICK_PX: f64 = 4.0;

struct Out {
    spec: Spec, window: Arc<Window>, stop: Arc<AtomicBool>, thread: Option<std::thread::JoinHandle<()>>,
    /// E6f, windowed: the content rect last reported to main, and when the window last moved or resized.
    reported: Option<(i32, i32, u32, u32)>, moved_at: Option<std::time::Instant>,
    /// The fingers on it (touch.rs), only when the host asked for them.
    glass: crate::touch::Glass,
}

struct App {
    gpu: Arc<Gpu>,
    shared: Arc<Mutex<Shared>>,
    outs: HashMap<String, Out>,
    closing: Vec<Out>,
    /// Called with the ids actually open, and the reason for each one that is not.
    report: Box<dyn Fn(Vec<String>, Vec<(String, String)>) + Send>,
    // ── E4a ──
    view: Option<View>,
    view_shared: Arc<Mutex<crate::view3d::Shared>>,
    view_open: Arc<AtomicBool>,
    /// Tells main what the operator did in the window: `{"type":"view3d","open":false}` (closed from its title
    /// bar) or `{"type":"view3dPick",…}` (a click — E4b). Main relays both to the editor.
    view_event: Box<dyn Fn(String) + Send>,
    /// Presenters of closed views, reaped like the outputs'.
    view_closing: Vec<View>,
    /// The 3D view reopened after its render thread died: how many times in a row, and when last (`revive_view`).
    view_deaths: (u32, std::time::Instant),
    /// The same for the outputs, by id (`revive_outputs`); from OUT_DEATHS on, the output is left to the app.
    out_deaths: HashMap<String, (u32, std::time::Instant)>,
    /// The outputs as last asked for, to open one again.
    specs: Vec<Spec>,
}
/// So many deaths of an output's presenter, each within a minute of the one before, and the app gets the output back.
const OUT_DEATHS: u32 = 3;

impl App {
    fn set(&mut self, el: &ActiveEventLoop, specs: Vec<Spec>) {
        let monitors: Vec<MonitorHandle> = el.available_monitors().collect();
        let keep: Vec<String> = specs.iter().map(|s| s.id.clone()).collect();
        self.specs = specs.clone();
        // An output the document no longer has starts afresh when it comes back: switching it off and on is the way to
        // have the engine try again.
        self.out_deaths.retain(|id, _| keep.contains(id));
        for id in self.outs.keys().cloned().collect::<Vec<_>>() {
            let moved = specs.iter().find(|s| s.id == id).is_some_and(|s| {
                let o = &self.outs[&id].spec;
                // E6f: a windowed output is NOT reopened when its rect changes — it is moved (below).
                s.window.is_some() != o.window.is_some() || (s.window.is_none() && (s.display.bounds != o.display.bounds || s.display.index != o.display.index))
                    || (!s.pieces && (s.surface_id != o.surface_id || s.baked != o.baked)) || s.ndi != o.ndi
            });
            if !keep.contains(&id) || moved { self.close(&id); }
        }
        // E6f: a windowed output main PLACED (its layout of windowed outputs) where the operator's window is not.
        // The rect it sends back after the engine's own report is that report — no move, no loop.
        for spec in &specs {
            let (Some(r), Some(o)) = (spec.window, self.outs.get_mut(&spec.id)) else { continue };
            if o.reported != Some(r) && Self::content_rect(&o.window) != Some(r) {
                Self::place_content(&o.window, r, spec.as_asked);
                o.reported = Some(r);
                eprintln!("artlux-engine: output '{}' windowed, {}x{} at ({}, {}) — placed by the host", spec.id, r.2, r.3, r.0, r.1);
            }
            o.spec.title = spec.title.clone();
            o.window.set_title(&spec.title);
        }
        let mut refused = self.shared.lock().unwrap().refused.clone();
        for spec in specs {
            if self.outs.contains_key(&spec.id) { continue; }
            if let Some((n, _)) = self.out_deaths.get(&spec.id).filter(|d| d.0 >= OUT_DEATHS) {
                refused.push((spec.id.clone(), format!("its presenter died {n} times in a row (the reason is in the log)")));
                continue;
            }
            let (attrs, place) = if let Some((x, y, w, h)) = spec.window {
                // E6f: WINDOWED — decorated, movable, resizable, NOT topmost (the app's windowed output is an ordinary
                // window too), shown without taking focus (the app's showInactive), on the taskbar like the app's.
                // Placed by its CONTENT rect: created there, then shifted by the frame once the frame is known.
                if !monitors.iter().any(|m| { let (p, s) = (m.position(), m.size()); x < p.x + s.width as i32 && x + w as i32 > p.x && y < p.y + s.height as i32 && y + h as i32 > p.y }) {
                    refused.push((spec.id.clone(), format!("its window ({w}x{h} at {x}, {y}) is on no display")));
                    continue;
                }
                (Window::default_attributes().with_title(spec.title.clone()).with_visible(true).with_active(false)
                    .with_position(winit::dpi::PhysicalPosition::new(x, y)).with_inner_size(PhysicalSize::new(w, h)),
                 format!("windowed, {w}x{h} at ({x}, {y})"))
            } else {
                let i = match match_display(&monitors, &spec.display, spec.as_asked) { Ok(i) => i, Err(e) => { refused.push((spec.id.clone(), e)); continue; } };
                let m = &monitors[i];
                (Window::default_attributes()
                    .with_title(format!("ArtLux output — {}", spec.id))
                    .with_visible(true)
                    .with_decorations(false)
                    .with_fullscreen(Some(Fullscreen::Borderless(Some(m.clone())))),
                 format!("on {}", m.name().unwrap_or_else(|| format!("display {i}"))))
            };
            let window = match el.create_window(attrs) { Ok(w) => Arc::new(w), Err(e) => { refused.push((spec.id.clone(), format!("window: {e}"))); continue; } };
            if let Some(r) = spec.window { Self::place_content(&window, r, spec.as_asked); }
            let surface = match self.gpu.instance.create_surface(window.clone()) { Ok(s) => s, Err(e) => { refused.push((spec.id.clone(), format!("surface: {e}"))); continue; } };
            let stop = Arc::new(AtomicBool::new(false));
            let (gpu, w2, st, sh, sp) = (self.gpu.clone(), window.clone(), stop.clone(), self.shared.clone(), spec.clone());
            let thread = std::thread::Builder::new().name(format!("present:{}", spec.id))
                .spawn(move || present(gpu, w2, surface, st, sh, sp)).ok();
            eprintln!("artlux-engine: output '{}' {place}", spec.id);
            if crate::touch::asked() { crate::touch::quiet(&window); }
            let reported = spec.window;
            self.outs.insert(spec.id.clone(), Out { spec, window, stop, thread, reported, moved_at: None, glass: Default::default() });
        }
        (self.report)(self.outs.keys().cloned().collect(), refused);
    }

    fn open_view(&mut self, el: &ActiveEventLoop) {
        if self.view.is_some() { if let Some(v) = &self.view { v.window.focus_window(); } return; }
        let mut attrs = Window::default_attributes()
            .with_title("ArtLux — 3D view (engine)")
            .with_inner_size(winit::dpi::LogicalSize::new(1280.0, 760.0))
            // HIDDEN until its first frame is presented (view3d.rs `present` shows it), with a backstop in about_to_wait:
            // shown at once, Windows painted the client white until that frame — a capture in that gap was a white
            // window (seen once in D3). CLAUDE.md's rule for a window that must appear: reveal on the real signal AND a timer.
            .with_visible(false);
        // E4b: where the operator had it, if that screen is still here (view3d.rs Place).
        let place = self.view_shared.lock().unwrap().place;
        let monitors: Vec<(i32, i32, u32, u32)> = el.available_monitors().map(|m| (m.position().x, m.position().y, m.size().width, m.size().height)).collect();
        match place {
            Some(p) if p.on_screen(&monitors) => {
                attrs = attrs.with_position(winit::dpi::PhysicalPosition::new(p.x, p.y)).with_inner_size(PhysicalSize::new(p.w, p.h)).with_maximized(p.max);
                eprintln!("artlux-engine: 3D view placed where it was: {}", p.to_json());
            }
            Some(p) => eprintln!("artlux-engine: 3D view: its saved place {} is on no screen now — opened at the default", p.to_json()),
            None => {}
        }
        let window = match el.create_window(attrs) { Ok(w) => Arc::new(w), Err(e) => { eprintln!("artlux-engine: 3D view window: {e}"); return; } };
        let surface = match self.gpu.instance.create_surface(window.clone()) { Ok(s) => s, Err(e) => { eprintln!("artlux-engine: 3D view surface: {e}"); return; } };
        let stop = Arc::new(AtomicBool::new(false));
        let (gpu, w2, st, sh) = (self.gpu.clone(), window.clone(), stop.clone(), self.view_shared.clone());
        let thread = std::thread::Builder::new().name("present:view3d".into()).spawn(move || crate::view3d::present(gpu, w2, surface, st, sh)).ok();
        eprintln!("artlux-engine: 3D view open");
        self.view_open.store(true, Ordering::SeqCst);
        let reported = place.filter(|p| p.on_screen(&monitors));
        self.view = Some(View { window, stop, thread, cursor: None, orbit: false, pan: false, press: None, travel: 0.0, additive: false,
            reported, normal: reported.map(|p| (p.x, p.y, p.w, p.h)), moved_at: None, grab: None, handle: None, opened_at: std::time::Instant::now(),
            pane: crate::view3d::PaneView::Persp, ctrl: false, alt: false });
    }
    /// E4b: the window's place now — its un-maximised rect while maximised.
    fn place_now(v: &mut View) -> Option<crate::view3d::Place> {
        let max = v.window.is_maximized();
        if !max && !v.window.is_minimized().unwrap_or(false) {
            let (p, s) = (v.window.outer_position().ok()?, v.window.inner_size());
            v.normal = Some((p.x, p.y, s.width, s.height));
        }
        let (x, y, w, h) = v.normal?;
        Some(crate::view3d::Place { x, y, w, h, max })
    }
    /// Report the place if it changed (`force`: now, else once it has settled).
    fn report_place(&mut self, force: bool) {
        let Some(v) = self.view.as_mut() else { return };
        let Some(at) = v.moved_at else { return };
        if !force && at.elapsed() < PLACE_SETTLE { return; }
        v.moved_at = None;
        let Some(p) = Self::place_now(v) else { return };
        if v.reported == Some(p) { return; }
        v.reported = Some(p);
        eprintln!("artlux-engine: 3D view place: {}", p.to_json());
        (self.view_event)(format!(r#"{{"type":"view3dPlace","place":{}}}"#, p.to_json()));
    }
    fn close_view(&mut self) {
        self.report_place(true);
        if self.view.is_some() { eprintln!("artlux-engine: 3D view closed"); }
        if let Some(v) = self.view.take() { v.window.set_visible(false); v.stop.store(true, Ordering::SeqCst); self.view_closing.push(v); }
        self.view_open.store(false, Ordering::SeqCst);
    }

    /// E6f: a window's CONTENT rect on the screen, physical pixels.
    fn content_rect(w: &Window) -> Option<(i32, i32, u32, u32)> {
        let (p, s) = (w.inner_position().ok()?, w.inner_size());
        Some((p.x, p.y, s.width, s.height))
    }
    /// E6f: put a window's CONTENT at `r` — winit places the OUTER frame, so shift by the frame's own offset.
    fn place_content(w: &Window, (x, y, cw, ch): (i32, i32, u32, u32), as_asked: bool) {
        // A MAXIMISED window is left first. Sized as it was, it kept the state; `set_outer_position` then ended it, and
        // Windows gave it back the size it had BEFORE it was maximised, instead of the one asked for.
        // Only for a host that asks: ArtLux Show's windows stay as they were.
        if as_asked && w.is_maximized() { w.set_maximized(false); }
        let _ = w.request_inner_size(PhysicalSize::new(cw, ch));
        if let (Ok(o), Ok(i)) = (w.outer_position(), w.inner_position()) {
            w.set_outer_position(winit::dpi::PhysicalPosition::new(x - (i.x - o.x), y - (i.y - o.y)));
        }
    }
    /// Bring a windowed output to the front WITHOUT taking the keyboard: somebody types in the app while its window comes up.
    /// Windows does not let a background program raise its window (it flashes the taskbar), except into the topmost ones; so
    /// it goes there and leaves again at once, which leaves it above all ordinary windows. A fullscreen output is topmost
    /// already. Not through winit's `set_window_level`: it also shows the window again, which ends a maximised state.
    fn front(&self, id: &str) {
        let Some(o) = self.outs.get(id).filter(|o| o.spec.window.is_some()) else { eprintln!("artlux-engine: output '{id}' is no open window — nothing to bring to the front"); return };
        #[cfg(windows)]
        {
            use windows::Win32::{Foundation::HWND, UI::WindowsAndMessaging::*};
            use winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
            let Ok(RawWindowHandle::Win32(h)) = o.window.window_handle().map(|h| h.as_raw()) else { return };
            let h = HWND(h.hwnd.get() as *mut core::ffi::c_void);
            // SAFETY: our own live window, on the thread that made it.
            unsafe {
                if IsIconic(h).as_bool() {
                    // Minimised while maximised: only SW_RESTORE gives that back (and Windows may then activate it).
                    let mut p = WINDOWPLACEMENT { length: std::mem::size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
                    let was_max = GetWindowPlacement(h, &mut p).is_ok() && p.flags.contains(WPF_RESTORETOMAXIMIZED);
                    let _ = ShowWindow(h, if was_max { SW_RESTORE } else { SW_SHOWNOACTIVATE });
                }
                for z in [HWND_TOPMOST, HWND_NOTOPMOST] { let _ = SetWindowPos(h, Some(z), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }
            }
        }
        #[cfg(not(windows))]
        o.window.focus_window();
        eprintln!("artlux-engine: output '{id}' brought to the front");
    }
    /// E6f: tell main where each windowed output now is, once a move / resize has settled (`force`: now) — main
    /// puts the app's hidden window there, so the fallback reappears where the operator left this one, at its size.
    fn report_outputs(&mut self, force: bool) {
        for (id, o) in self.outs.iter_mut() {
            let Some(at) = o.moved_at else { continue };
            if !force && at.elapsed() < PLACE_SETTLE { continue; }
            o.moved_at = None;
            if o.window.is_minimized().unwrap_or(false) { continue; }
            let Some(r) = Self::content_rect(&o.window) else { continue };
            if o.reported == Some(r) { continue; }
            o.reported = Some(r);
            eprintln!("artlux-engine: output '{id}' windowed, {}x{} at ({}, {})", r.2, r.3, r.0, r.1);
            (self.view_event)(format!(r#"{{"type":"outputPlace","id":{},"x":{},"y":{},"w":{},"h":{}}}"#, serde_json::to_string(id).unwrap_or_default(), r.0, r.1, r.2, r.3));
        }
    }

    /// The 3D view whose render thread DIED (a panic, whatever its cause) is a window that stays white or frozen while the
    /// editor has handed its own 3D view over to it. Opened again, where it was; a third death within a minute and it is
    /// closed instead, main told, so the editor draws again.
    fn revive_view(&mut self, el: &ActiveEventLoop) {
        let Some(v) = self.view.as_mut() else { return };
        if v.stop.load(Ordering::SeqCst) || !v.thread.as_ref().is_some_and(|t| t.is_finished()) { return; }
        let place = Self::place_now(v);
        // Dead with the shared state locked: usable again (every field is replaced whole, or redrawn from).
        if self.view_shared.is_poisoned() { self.view_shared.clear_poison(); }
        let n = if self.view_deaths.1.elapsed() > Duration::from_secs(60) { 1 } else { self.view_deaths.0 + 1 };
        self.view_deaths = (n, std::time::Instant::now());
        self.close_view();
        if n >= 3 {
            eprintln!("artlux-engine: 3D view: its render thread died {n} times in a minute — closed (the reason is above)");
            (self.view_event)(r#"{"type":"view3d","open":false}"#.to_string());
            return;
        }
        eprintln!("artlux-engine: 3D view: its render thread died — opening it again ({n})");
        if place.is_some() { self.view_shared.lock().unwrap().place = place; }
        self.open_view(el);
    }

    /// An OUTPUT whose presenter thread died (a panic, whatever its cause): its window stayed on the wall with the last
    /// picture, for good, and the engine went on saying that it shows it. Opened again, as `revive_view` does for the 3D
    /// view; one that keeps dying is closed and REFUSED, so the app's own window shows it.
    fn revive_outputs(&mut self, el: &ActiveEventLoop) {
        let dead: Vec<String> = self.outs.iter().filter(|(_, o)| !o.stop.load(Ordering::SeqCst) && o.thread.as_ref().is_none_or(|t| t.is_finished())).map(|(id, _)| id.clone()).collect();
        if dead.is_empty() { return; }
        let mut specs = self.specs.clone();
        for id in &dead {
            let n = self.out_deaths.get(id).filter(|d| d.1.elapsed() <= Duration::from_secs(60)).map_or(1, |d| d.0 + 1);
            self.out_deaths.insert(id.clone(), (n, std::time::Instant::now()));
            eprintln!("artlux-engine: output '{id}': its presenter died ({n}) — {} (the reason is above)", if n >= OUT_DEATHS { "left to the app" } else { "opened again" });
            // A windowed one where the operator has it NOW, not where the document last said.
            if let (Some(s), Some(o)) = (specs.iter_mut().find(|s| &s.id == id && s.window.is_some()), self.outs.get(id)) {
                if !o.window.is_minimized().unwrap_or(false) { s.window = Self::content_rect(&o.window).or(s.window); }
            }
            self.close(id);
        }
        self.set(el, specs);
    }

    // Never join from the window thread (windows.rs close()): hide, stop, reap later.
    fn close(&mut self, id: &str) {
        if let Some(o) = self.outs.remove(id) { o.window.set_visible(false); o.stop.store(true, Ordering::SeqCst); self.closing.push(o); }
    }
    fn reap(&mut self) {
        self.closing.retain_mut(|o| {
            if o.thread.as_ref().is_none_or(|t| t.is_finished()) { if let Some(t) = o.thread.take() { let _ = t.join(); } false } else { true }
        });
        self.view_closing.retain_mut(|o| {
            if o.thread.as_ref().is_none_or(|t| t.is_finished()) { if let Some(t) = o.thread.take() { let _ = t.join(); } false } else { true }
        });
    }
}

impl ApplicationHandler<Cmd> for App {
    fn resumed(&mut self, _el: &ActiveEventLoop) {}
    fn user_event(&mut self, el: &ActiveEventLoop, cmd: Cmd) {
        match cmd {
            Cmd::Set(specs) => self.set(el, specs),
            Cmd::View3d(true) => self.open_view(el),
            Cmd::View3d(false) => self.close_view(),
            Cmd::Front(id) => self.front(&id),
            Cmd::Quit => { for id in self.outs.keys().cloned().collect::<Vec<_>>() { self.close(&id); } self.close_view(); el.exit(); }
        }
    }
    fn window_event(&mut self, _el: &ActiveEventLoop, id: WindowId, e: WindowEvent) {
        if crate::touch::asked() {
            if let Some((oid, o)) = self.outs.iter_mut().find(|(_, o)| o.window.id() == id) {
                let s = o.window.inner_size();
                if let Some(rest) = o.glass.hear(&e, (s.width, s.height), std::time::Instant::now()) { (self.view_event)(crate::touch::line(oid, &rest)); }
            }
        }
        // An OUTPUT is not closed from the wall: the host decides what is open (an Alt-F4 on a projector
        // would otherwise silently hand the display back to nobody). The 3D VIEW is the operator's own
        // window: its title bar closes it, and its mouse drives its camera.
        // E6f: a WINDOWED output is the operator's window too — closed from its title bar it is closed in the app
        // (main closes the app's window as if the operator had), and its moves are reported.
        if let Some(oid) = self.outs.iter().find(|(_, o)| o.window.id() == id && o.spec.window.is_some()).map(|(k, _)| k.clone()) {
            match e {
                WindowEvent::CloseRequested => {
                    eprintln!("artlux-engine: output '{oid}' closed from its title bar");
                    self.close(&oid);
                    (self.view_event)(format!(r#"{{"type":"outputClosed","id":{}}}"#, serde_json::to_string(&oid).unwrap_or_default()));
                }
                WindowEvent::Moved(_) | WindowEvent::Resized(_) => { if let Some(o) = self.outs.get_mut(&oid) { o.moved_at = Some(std::time::Instant::now()); } }
                _ => {}
            }
            return;
        }
        let Some(v) = self.view.as_mut().filter(|v| v.window.id() == id) else { return };
        use winit::event::{ElementState, MouseButton, MouseScrollDelta};
        match e {
            WindowEvent::CloseRequested => { self.close_view(); (self.view_event)(r#"{"type":"view3d","open":false}"#.to_string()); }
            WindowEvent::ModifiersChanged(m) => { v.additive = m.state().shift_key() || m.state().control_key(); v.ctrl = m.state().control_key(); v.alt = m.state().alt_key(); }
            // D4d-2: Ctrl+Alt+Q — the editor's four-view shortcut, pressed in this window, flips the EDITOR's layout (one state:
            // this window follows it back).
            WindowEvent::KeyboardInput { event, .. } => {
                use winit::keyboard::{KeyCode, PhysicalKey};
                let q = event.physical_key == PhysicalKey::Code(KeyCode::KeyQ) || event.logical_key.to_text().is_some_and(|t| t.eq_ignore_ascii_case("q"));
                if event.state == ElementState::Pressed && !event.repeat && v.ctrl && v.alt && q {
                    eprintln!("artlux-engine: 3D view: Ctrl+Alt+Q — the editor's layout flipped");
                    (self.view_event)(r#"{"type":"view3dLayout","toggle":true}"#.to_string());
                }
            }
            WindowEvent::Moved(_) | WindowEvent::Resized(_) => { v.moved_at = Some(std::time::Instant::now()); }
            WindowEvent::MouseInput { state, button, .. } => {
                let down = state == ElementState::Pressed;
                // D4d-2: the panes as the window has them now (one, or the four), at its own pixels.
                let size = v.window.inner_size();
                let sf = v.window.scale_factor() as f32;
                let (quad, flats, cam0) = { let s = self.view_shared.lock().unwrap(); (s.scene.as_ref().is_some_and(|(_, sc)| sc.quad), s.flats, s.cam) };
                let panes = crate::view3d::input_panes(&cam0, &flats, quad, size.width, size.height, sf);
                // A press belongs to the pane it went down in (MultiView: and that pane becomes the ACTIVE one).
                if down {
                    if let Some((cx, cy)) = v.cursor {
                        v.pane = panes[crate::view3d::pane_under(&panes, quad, cx as f32, cy as f32, size.width, size.height)].view;
                        if quad { self.view_shared.lock().unwrap().active = v.pane; }
                    }
                }
                let pane = panes.iter().find(|p| p.view == v.pane).unwrap_or(&panes[0]);
                // Left orbits in Perspective only — over a flat pane it only selects (MultiView holds the orbit off there).
                match button { MouseButton::Left => v.orbit = down && v.pane == crate::view3d::PaneView::Persp, MouseButton::Right | MouseButton::Middle => v.pan = down, _ => {} }
                // E4b: a press on a gizmo handle grabs it — no orbit, no pick.
                if button == MouseButton::Left && down {
                    if let Some((cx, cy)) = v.cursor {
                        let mut s = self.view_shared.lock().unwrap();
                        let g = s.scene.as_ref().and_then(|(_, sc)| sc.gizmo);
                        if let (Some(g), Some(axis)) = (g, s.hover_axis) {
                            let (o, d) = pane.ray(&s.cam, cx as f32, cy as f32);
                            if let Some(r0) = crate::gizmo::reading(&g, axis, o, d) {
                                // Whose drawing the drag moves: the selected venue model's (a model gizmo), else the fixtures'.
                                let ids = s.scene.as_ref().map(|(_, sc)| if g.model { sc.selected_model.iter().cloned().collect() } else { sc.look.selected.clone() }).unwrap_or_default();
                                s.drag = Some(crate::gizmo::Drag { ids, at: g.at, q: g.q, g: crate::gizmo::Gesture::NONE, axis, ended_at_scene: None });
                                drop(s);
                                v.grab = Some(Grab { axis, g, r0, r_prev: r0, unwrapped: r0, last: crate::gizmo::Gesture::NONE, sent: std::time::Instant::now(), pane: v.pane });
                                v.orbit = false;
                                v.press = None;
                                eprintln!("artlux-engine: 3D view gizmo: grabbed the {} {} handle{}", ["X", "Y", "Z"][axis], match g.mode { crate::gizmo::Mode::Move => "move", crate::gizmo::Mode::Rotate => "rotate", crate::gizmo::Mode::Scale => "scale" },
                                    if quad { format!(" in the {} pane", pane.view.title()) } else { String::new() });
                                (self.view_event)(format!(r#"{{"type":"view3dGizmo","phase":"start",{}}}"#, crate::gizmo::Gesture::NONE.to_json()));
                                return;
                            }
                        }
                    }
                }
                // G1-3d: a press on an editor-owned handle (a crop box face) grabs it — no orbit, no pick; its release ends it.
                if button == MouseButton::Left && down && v.grab.is_none() {
                    if let Some((cx, cy)) = v.cursor {
                        let s = self.view_shared.lock().unwrap();
                        let (o, d) = pane.ray(&s.cam, cx as f32, cy as f32);
                        let hit = s.scene.as_ref().and_then(|(_, sc)| crate::view3d::pick_handle(sc, o, d));
                        if std::env::var("ARTLUX_VIEW3D_HANDLE_TRACE").is_ok() { eprintln!("artlux-engine: 3D view handle press at {cx:.0},{cy:.0}: {} handle(s), hit {hit:?}", s.scene.as_ref().map_or(0, |(_, sc)| sc.handles.len())); }
                        drop(s);
                        if let Some(id) = hit {
                            v.orbit = false;
                            v.press = None;
                            (self.view_event)(format!(r#"{{"type":"view3dHandle","phase":"start","id":{},"o":[{},{},{}],"d":[{},{},{}]}}"#, serde_json::to_string(&id).unwrap_or_default(), o[0], o[1], o[2], d[0], d[1], d[2]));
                            eprintln!("artlux-engine: 3D view handle: grabbed {id}");
                            v.handle = Some((id, v.pane, std::time::Instant::now()));
                            return;
                        }
                    }
                }
                if button == MouseButton::Left && !down {
                    if let Some((id, _, _)) = v.handle.take() {
                        (self.view_event)(format!(r#"{{"type":"view3dHandle","phase":"end","id":{}}}"#, serde_json::to_string(&id).unwrap_or_default()));
                        return;
                    }
                    if let Some(gr) = v.grab.take() {
                        let last = gr.last;
                        let mut s = self.view_shared.lock().unwrap();
                        let ver = s.scene.as_ref().map(|(ver, _)| *ver);
                        if let Some(dg) = s.drag.as_mut() { dg.g = last; dg.ended_at_scene = ver; }
                        drop(s);
                        let turned = 2.0 * last.rot[3].clamp(-1.0, 1.0).acos().to_degrees();
                        eprintln!("artlux-engine: 3D view gizmo: released at [{:.4}, {:.4}, {:.4}] turned {:.2} deg scaled [{:.3}, {:.3}, {:.3}]",
                            last.delta[0], last.delta[1], last.delta[2], turned, last.scale[0], last.scale[1], last.scale[2]);
                        (self.view_event)(format!(r#"{{"type":"view3dGizmo","phase":"end",{}}}"#, last.to_json()));
                        return;
                    }
                }
                if button == MouseButton::Left {
                    if down { v.press = v.cursor; v.travel = 0.0; }
                    else if let (Some((x, y)), true) = (v.press.take(), v.travel <= CLICK_PX) {
                        // A click: the fixture under it, through the camera of the pane it was made in, as it is now. None =
                        // empty space, which clears the editor's selection — what a click on nothing does in the editor's view.
                        let s = self.view_shared.lock().unwrap();
                        let picked = s.scene.as_ref().and_then(|(_, sc)| {
                            let (o, d) = pane.ray(&s.cam, x as f32, y as f32);
                            crate::view3d::pick_any(sc, &s.meshes, o, d, pane.px)
                        });
                        // G1-3c: and WHERE it landed (a mesh, a screen or a scan's splats) — the Scan card's tools pick
                        // here as in the editor's view; a scan under the click (nothing else picked) selects the scan.
                        let point = s.scene.as_ref().and_then(|(_, sc)| {
                            let (o, d) = pane.ray(&s.cam, x as f32, y as f32);
                            crate::view3d::pick_point(sc, &s.meshes, &s.splats, o, d)
                        });
                        drop(s);
                        let picked = match (&picked, &point) { (None, Some((id, _, true))) => Some(crate::view3d::Picked::Model(id.clone())), _ => picked };
                        let point_js = point.as_ref().map_or("null".to_string(), |(id, w, scan)| format!(r#"{{"model":{},"world":[{},{},{}],"scan":{}}}"#,
                            serde_json::to_string(id).unwrap_or_else(|_| "null".into()), w[0], w[1], w[2], scan));
                        let js = |x: &str| serde_json::to_string(x).unwrap_or_else(|_| "null".into());
                        let (id, model, what) = match &picked {
                            Some(crate::view3d::Picked::Fixture(f)) => (js(f), "null".to_string(), f.clone()),
                            Some(crate::view3d::Picked::Model(m)) => ("null".to_string(), js(m), format!("model {m}")),
                            None => ("null".to_string(), "null".to_string(), "(nothing)".to_string()),
                        };
                        eprintln!("artlux-engine: 3D view pick: {what}{}{}", if v.additive { " (add)" } else { "" }, if quad { format!(" in the {} pane", pane.view.title()) } else { String::new() });
                        (self.view_event)(format!(r#"{{"type":"view3dPick","id":{id},"model":{model},"add":{},"point":{point_js}}}"#, v.additive));
                    }
                }
            }
            WindowEvent::CursorMoved { position, .. } => {
                if let Some((x, y)) = v.cursor {
                    let (dx, dy) = ((position.x - x) as f32, (position.y - y) as f32);
                    if v.press.is_some() { v.travel += ((dx * dx + dy * dy) as f64).sqrt(); }
                    let size = v.window.inner_size();
                    let sf = v.window.scale_factor() as f32;
                    let mut s = self.view_shared.lock().unwrap();
                    let quad = s.scene.as_ref().is_some_and(|(_, sc)| sc.quad);
                    let panes = crate::view3d::input_panes(&s.cam, &s.flats, quad, size.width, size.height, sf);
                    // E4b: a gizmo drag — the pull along the held axis, read off the cursor's ray each move (D4d-2: through
                    // the pane it was grabbed in).
                    // G1-3d: a held editor handle — its rays go back to the editor (at most every MOVE_EVERY).
                    if let Some((id, hp, sent)) = v.handle.as_mut() {
                        if sent.elapsed() >= MOVE_EVERY {
                            let pane = panes.iter().find(|p| p.view == *hp).unwrap_or(&panes[0]);
                            let (o, d) = pane.ray(&s.cam, position.x as f32, position.y as f32);
                            *sent = std::time::Instant::now();
                            (self.view_event)(format!(r#"{{"type":"view3dHandle","phase":"move","id":{},"o":[{},{},{}],"d":[{},{},{}]}}"#, serde_json::to_string(id).unwrap_or_default(), o[0], o[1], o[2], d[0], d[1], d[2]));
                        }
                        drop(s);
                        v.cursor = Some((position.x, position.y));
                        return;
                    }
                    if let Some(gr) = v.grab.as_mut() {
                        let pane = panes.iter().find(|p| p.view == gr.pane).unwrap_or(&panes[0]);
                        let (o, d) = pane.ray(&s.cam, position.x as f32, position.y as f32);
                        if let Some(r) = crate::gizmo::reading(&gr.g, gr.axis, o, d) {
                            // A rotate's angle is unwrapped: a drag past half a turn keeps counting.
                            let r = if gr.g.mode == crate::gizmo::Mode::Rotate {
                                let mut step = r - gr.r_prev;
                                if step > std::f32::consts::PI { step -= std::f32::consts::TAU; } else if step < -std::f32::consts::PI { step += std::f32::consts::TAU; }
                                gr.r_prev = r;
                                gr.unwrapped += step;
                                gr.unwrapped
                            } else { r };
                            let ge = crate::gizmo::gesture(&gr.g, gr.axis, gr.r0, r);
                            if let Some(dg) = s.drag.as_mut() { dg.g = ge; }
                            drop(s);
                            if ge != gr.last && gr.sent.elapsed() >= MOVE_EVERY {
                                gr.last = ge; gr.sent = std::time::Instant::now();
                                (self.view_event)(format!(r#"{{"type":"view3dGizmo","phase":"move",{}}}"#, ge.to_json()));
                            } else if ge != gr.last {
                                gr.last = ge;   // the release sends the final gesture whatever the throttle held back
                            }
                        }
                        v.cursor = Some((position.x, position.y));
                        return;
                    }
                    // Hover: which handle a press would grab — in the pane under the cursor, through its camera, in its pixels.
                    if !v.orbit && !v.pan {
                        let k = crate::view3d::pane_under(&panes, quad, position.x as f32, position.y as f32, size.width, size.height);
                        let p = &panes[k];
                        let hot = s.scene.as_ref().and_then(|(_, sc)| sc.gizmo).and_then(|g| {
                            crate::gizmo::hit(&g, &p.vp, p.eye, p.px, p.rect.2 as f32, p.rect.3 as f32, position.x as f32 - p.rect.0 as f32, position.y as f32 - p.rect.1 as f32)
                        });
                        s.hover_axis = hot;
                    }
                    if v.orbit { s.cam.orbit(dx, dy); }
                    if v.pan {
                        // Perspective pans its orbit camera (by its pane's height); a flat pane slides its own target.
                        let p = panes.iter().find(|p| p.view == v.pane).unwrap_or(&panes[0]);
                        match v.pane.flat() {
                            None => { let h = p.rect.3 as f32; s.cam.pan(dx, dy, h); }
                            Some(i) => { let mut f = s.flats[i]; crate::view3d::flat_pan(&mut f, p, sf, dx, dy); s.flats[i] = f; }
                        }
                    }
                }
                v.cursor = Some((position.x, position.y));
            }
            WindowEvent::CursorLeft { .. } => { v.cursor = None; }
            WindowEvent::MouseWheel { delta, .. } => {
                let n = match delta { MouseScrollDelta::LineDelta(_, y) => y, MouseScrollDelta::PixelDelta(p) => (p.y / 60.0) as f32 };
                // D4d-2: the pane under the cursor — Perspective dollies its orbit camera, a flat pane zooms about the cursor.
                let size = v.window.inner_size();
                let sf = v.window.scale_factor() as f32;
                let mut s = self.view_shared.lock().unwrap();
                let quad = s.scene.as_ref().is_some_and(|(_, sc)| sc.quad);
                let panes = crate::view3d::input_panes(&s.cam, &s.flats, quad, size.width, size.height, sf);
                let (cx, cy) = v.cursor.map_or((size.width as f32 / 2.0, size.height as f32 / 2.0), |(x, y)| (x as f32, y as f32));
                let p = &panes[crate::view3d::pane_under(&panes, quad, cx, cy, size.width, size.height)];
                match p.view.flat() {
                    None => s.cam.zoom(n),
                    Some(i) => { let mut f = s.flats[i]; crate::view3d::flat_zoom(&mut f, p, sf, cx, cy, n); s.flats[i] = f; }
                }
            }
            _ => {}
        }
    }
    fn about_to_wait(&mut self, el: &ActiveEventLoop) {
        // The backstop: a 3D view whose first frame never came (a stalled GPU, a lost device) still appears; until then
        // the loop wakes for it.
        let backstop = self.view.as_ref().filter(|v| v.window.is_visible() == Some(false)).and_then(|v| {
            if v.opened_at.elapsed() >= VIEW_SHOW_BACKSTOP { v.window.set_visible(true); eprintln!("artlux-engine: 3D view shown by the backstop (no frame yet)"); None }
            else { Some(v.opened_at + VIEW_SHOW_BACKSTOP) }
        });
        self.reap();
        self.revive_view(el);
        self.revive_outputs(el);
        self.report_place(false);
        self.report_outputs(false);
        let now = std::time::Instant::now();
        for (oid, o) in self.outs.iter_mut() { if let Some(rest) = o.glass.due(now) { (self.view_event)(crate::touch::line(oid, &rest)); } }
        let settle = self.view.as_ref().and_then(|v| v.moved_at).into_iter().chain(self.outs.values().filter_map(|o| o.moved_at)).min().map(|t| t + PLACE_SETTLE)
            .into_iter().chain(backstop).chain(self.outs.values().filter_map(|o| o.glass.next()))
            // While a window is open, a look twice a second at whether its thread still lives (revive_view, revive_outputs).
            .chain((self.view.is_some() || !self.outs.is_empty()).then(|| std::time::Instant::now() + Duration::from_millis(500))).min();
        // A closing 3D VIEW polls too, not only a closing output: its window is hidden at once but freed (with its
        // surface) only by `reap`, once its render thread has finished — which is usually AFTER this first pass. With
        // `Wait` here the hidden window then outlived its close until some unrelated event woke the loop (found
        // testing v0.39.0-rc.2: still there 8 s after Close, test:engine-view-place "closed").
        el.set_control_flow(if !self.closing.is_empty() || !self.view_closing.is_empty() { ControlFlow::WaitUntil(std::time::Instant::now() + Duration::from_millis(5)) }
            else if let Some(t) = settle { ControlFlow::WaitUntil(t) } else { ControlFlow::Wait });
    }
}

/// What the render thread hands the windows thread once it is ready: the outputs' shared state and report,
/// and (E4a) the 3D view's shared state, its open flag and the "closed from its title bar" callback.
type Go = (Arc<Mutex<Shared>>, Box<dyn Fn(Vec<String>, Vec<(String, String)>) + Send>,
           Arc<Mutex<crate::view3d::Shared>>, Arc<AtomicBool>, Box<dyn Fn(String) + Send>);

/// The windows thread OPENS THE GPU. Measured: a device opened on another thread (the stdin thread) made
/// surfaces that were valid when created and "Invalid surface" when the presenter configured them — the
/// presenter panicked and took the engine with it. Opened here, on the event loop's thread with its
/// display handle — exactly as E0b / E1e-2 do (windows.rs), which present fine — they work.
pub struct Pending {
    pub gpu: Arc<Gpu>,
    proxy: Option<EventLoopProxy<Cmd>>,
    go: std::sync::mpsc::Sender<Go>,
}

/// Start the windows thread and open the GPU on it. Err(None): no window system (open the GPU without
/// windows); Err(Some(e)): the GPU itself refused (no usable adapter — the engine exits 2).
pub fn prepare(policy: crate::AdapterPolicy) -> Result<Pending, Option<crate::EngineError>> {
    let (tx, rx) = std::sync::mpsc::channel::<Result<(EventLoopProxy<Cmd>, Arc<Gpu>), Option<crate::EngineError>>>();
    let (go_tx, go_rx) = std::sync::mpsc::channel::<Go>();
    std::thread::Builder::new().name("windows".into()).spawn(move || {
        let mut b = EventLoop::<Cmd>::with_user_event();
        #[cfg(windows)]
        { use winit::platform::windows::EventLoopBuilderExtWindows; b.with_any_thread(true); }
        let el = match b.build() { Ok(e) => e, Err(e) => { eprintln!("artlux-engine: no window event loop: {e}"); let _ = tx.send(Err(None)); return; } };
        let display: crate::Display = Box::new(el.owned_display_handle());
        let gpu = match Gpu::open_with(policy, Some(display)) { Ok(g) => Arc::new(g), Err(e) => { let _ = tx.send(Err(Some(e))); return; } };
        let _ = tx.send(Ok((el.create_proxy(), gpu.clone())));
        let Ok((shared, report, view_shared, view_open, view_event)) = go_rx.recv() else { return };
        let mut app = App { gpu, shared, outs: HashMap::new(), closing: Vec::new(), report,
            view: None, view_shared, view_open, view_event, view_closing: Vec::new(), view_deaths: (0, std::time::Instant::now()),
            out_deaths: HashMap::new(), specs: Vec::new() };
        let _ = el.run_app(&mut app);
    }).map_err(|_| None)?;
    let (proxy, gpu) = rx.recv().map_err(|_| None)??;
    Ok(Pending { gpu, proxy: Some(proxy), go: go_tx })
}

impl Pending {
    /// Start the outputs; returns the proxy the render thread sends `Cmd`s through.
    pub fn attach(mut self, shared: Arc<Mutex<Shared>>, report: Box<dyn Fn(Vec<String>, Vec<(String, String)>) + Send>,
                  view: Arc<Mutex<crate::view3d::Shared>>, view_open: Arc<AtomicBool>, view_event: Box<dyn Fn(String) + Send>) -> Option<EventLoopProxy<Cmd>> {
        self.go.send((shared, report, view, view_open, view_event)).ok()?;
        self.proxy.take()
    }
}

/// One output's presenter: redraw the raster when the picture or the settings move, flip it every vblank.
/// O2-7 — PRESENTERS WAKE ON A PUBLISH, NOT ON A TIMER. An idle presenter slept 2 ms and looked again (500 wake-ups a
/// second per window, each taking the shared lock the render thread publishes under). The render thread now bumps
/// this counter when it publishes something a window shows, and an idle presenter waits on it — at most WAKE_AT_LEAST,
/// so a resize, a lost window or the heartbeat is still seen within a frame.
static PUBLISHED: (std::sync::Mutex<u64>, std::sync::Condvar) = (std::sync::Mutex::new(0), std::sync::Condvar::new());
const WAKE_AT_LEAST: Duration = Duration::from_millis(16);
fn frame_latency() -> u32 {
    static L: std::sync::OnceLock<u32> = std::sync::OnceLock::new();
    *L.get_or_init(|| std::env::var("ARTLUX_ENGINE_FRAME_LATENCY").ok().and_then(|v| v.parse().ok()).filter(|v| (1..=3).contains(v)).unwrap_or(1))
}
pub fn notify_published() {
    let mut g = PUBLISHED.0.lock().unwrap_or_else(|e| e.into_inner());
    *g += 1;
    PUBLISHED.1.notify_all();
}
fn wait_published(seen: &mut u64) {
    let g = PUBLISHED.0.lock().unwrap_or_else(|e| e.into_inner());
    let (g, _) = PUBLISHED.1.wait_timeout_while(g, WAKE_AT_LEAST, |v| *v == *seen).unwrap_or_else(|e| e.into_inner());
    *seen = *g;
}

/// TEST HOOK (scripts/test-engine-recover.cjs): ARTLUX_OUTPUT_CRASH_TEST=<output id>:<s>[:always] — that output's presenter
/// dies so many seconds in, once, or each time it is opened.
fn crash_test(id: &str) -> Option<std::time::Instant> {
    static DONE: AtomicBool = AtomicBool::new(false);
    let v = std::env::var("ARTLUX_OUTPUT_CRASH_TEST").ok()?;
    let mut p = v.split(':');
    if p.next() != Some(id) { return None; }
    let s: f64 = p.next()?.parse().ok()?;
    if p.next() != Some("always") && DONE.swap(true, Ordering::SeqCst) { return None; }
    Some(std::time::Instant::now() + Duration::from_secs_f64(s))
}

/// DIAGNOSIS (ARTLUX_ENGINE_STATS=1): each presenter's current step and finished loops; a watchdog reports a presenter
/// whose loop has not come round for 2 s, and the step it is in.
static PHASES: std::sync::OnceLock<Mutex<Vec<(String, Arc<std::sync::atomic::AtomicU32>, Arc<std::sync::atomic::AtomicU64>)>>> = std::sync::OnceLock::new();
fn phase_watch() {
    std::thread::spawn(|| {
        let mut last: HashMap<String, (u64, std::time::Instant)> = HashMap::new();
        loop {
            std::thread::sleep(Duration::from_millis(500));
            for (id, ph, n) in PHASES.get_or_init(Default::default).lock().unwrap().iter() {
                let k = n.load(Ordering::Relaxed);
                let e = last.entry(id.clone()).or_insert((k, std::time::Instant::now()));
                if e.0 != k { *e = (k, std::time::Instant::now()); }
                else if e.1.elapsed() >= Duration::from_secs(2) {
                    eprintln!("artlux-engine: STUCK output '{id}' for {:.1} s in step {}", e.1.elapsed().as_secs_f64(), ph.load(Ordering::Relaxed));
                    e.1 = std::time::Instant::now();
                }
            }
        }
    });
}

fn present(gpu: Arc<Gpu>, window: Arc<Window>, surface: wgpu::Surface<'static>, stop: Arc<AtomicBool>, shared: Arc<Mutex<Shared>>, spec: Spec) {
    let d = &gpu.device;
    let caps = surface.get_capabilities(&gpu.adapter);
    // NON-sRGB, like the app's canvas (E1e-2): the shader's output is the signal, stored as is.
    let format = caps.formats.iter().copied().find(|f| !f.is_srgb()).unwrap_or(caps.formats[0]);
    // ⚠ A WINDOWED OUTPUT THAT SENDS NDI DRAWS AT THE NDI SIZE, NOT THE WINDOW'S (2026-12-20, the owner: "send NDI in
    // 1920x1080"). The NDI frame is a capture of this output's raster, never upscaled (ndi_fit) — and the raster was the
    // window's size, so a windowed output on a one-screen machine sent whatever its window happened to be (1264x680,
    // measured). The window is an operator's monitor of the output; the NDI stream is the deliverable. So such an output
    // draws at the NDI cap (1920x1080), and its window shows that picture scaled (FLIP_SCALED_WGSL). Fullscreen outputs
    // draw at their display's size as before, and a windowed output without NDI at its window's.
    let fixed: Option<PhysicalSize<u32>> = match (&spec.window, &spec.ndi) { (Some(_), Some(n)) => Some(PhysicalSize::new(n.max.0, n.max.1)), _ => None };
    let flip_src = if fixed.is_some() { crate::windows::FLIP_SCALED_WGSL } else { crate::windows::FLIP_WGSL };
    let module = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("flip"), source: wgpu::ShaderSource::Wgsl(flip_src.into()) });
    let pipe = d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("flip"), layout: None,
        vertex: wgpu::VertexState { module: &module, entry_point: Some("vs"), buffers: &[], compilation_options: Default::default() },
        fragment: Some(wgpu::FragmentState { module: &module, entry_point: Some("fs"), targets: &[Some(format.into())], compilation_options: Default::default() }),
        primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
    });
    let mut configured: Option<(PhysicalSize<u32>, PhysicalSize<u32>)> = None;   // (window, raster)
    let mut configure_fails = 0u32;
    let mut raster: Option<(wgpu::Texture, wgpu::BindGroup)> = None;
    let mut content: Option<(u64, wgpu::Texture)> = None;
    // Item 3: the calibration map, uploaded ONCE (a map is ~10 MB; the app also uploads it once).
    let baked: Option<projector::Baked> = spec.baked.as_ref().and_then(|b| {
        let raw = std::fs::read(&b.uv).map_err(|e| eprintln!("artlux-engine: output '{}': map {}: {e}", spec.id, b.uv)).ok()?;
        let uv: Vec<f32> = raw.chunks_exact(4).map(|q| f32::from_le_bytes([q[0], q[1], q[2], q[3]])).collect();
        if uv.len() < (b.w * b.h * 3) as usize { eprintln!("artlux-engine: output '{}': the map is short", spec.id); return None; }
        let alpha = b.alpha.as_ref().and_then(|(aw, ah, f)| std::fs::read(f).ok().map(|d| (*aw, *ah, d)));
        Some(projector::baked_upload(&gpu, b.w, b.h, &uv, alpha.as_ref().map(|(aw, ah, d)| (*aw, *ah, d.as_slice()))))
    });
    let mut drawn: Option<(u64, u64, bool, PhysicalSize<u32>)> = None;   // (picture gen, opts version, booting, size)
    // E6f: the badge pass (a windowed output only) and the badge as last uploaded.
    let badge_pipe = spec.badge.as_ref().map(|_| {
        let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("badge"), source: wgpu::ShaderSource::Wgsl(BADGE_WGSL.into()) });
        d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("badge"), layout: None,
            vertex: wgpu::VertexState { module: &m, entry_point: Some("vs"), buffers: &[], compilation_options: Default::default() },
            fragment: Some(wgpu::FragmentState { module: &m, entry_point: Some("fs"), targets: &[Some(wgpu::ColorTargetState {
                format, blend: Some(wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })],
                compilation_options: Default::default() }),
            primitive: Default::default(), depth_stencil: None, multisample: Default::default(), multiview_mask: None, cache: None,
        })
    });
    let mut badge_tex: Option<(u64, wgpu::BindGroup, u32, u32)> = None;
    // E6f: the venue renderer of a calibrated output in render mode, made the first time it is one.
    let mut calib_r: Option<crate::calib3d::Renderer> = None;
    // E6f: with a RESIDUAL WARP, the venue is drawn into its own canvas, which the warp stage then bends (path B).
    let mut calib_canvas: Option<(u32, u32, wgpu::Texture, wgpu::TextureView)> = None;
    let mut calib_content: Option<projector::CanvasContent> = None;
    let mut calib_warp: Option<projector::Warp> = None;
    // E6f: this output's NDI send — the app's capture of its window (a LINEAR blit, flipped to top-first: crop.rs
    // samples bilinearly at each pixel's centre from level 0, upside down), every ≥ 33 ms.
    #[cfg(feature = "ndi")]
    let ndi_send = spec.ndi.as_ref().map(|n| (crate::ndi::NdiSend::new(&n.name), n.max, crate::crop::Cropper::new(&gpu)));
    let mut ndi_at = std::time::Instant::now() - Duration::from_secs(1);
    // E6h: this output's last picture, for main to show across an engine death (hold.rs ProjHold) — the raster turned
    // top-first by the same exact same-size crop the NDI capture uses, every PROJ_EVERY.
    let mut proj_hold = crate::hold::ProjHold::open(&spec.id).map(|h| (h, crate::crop::Cropper::new(&gpu)));
    let mut proj_hold_at = std::time::Instant::now() - crate::hold::PROJ_EVERY;
    // MEASUREMENT (ARTLUX_ENGINE_STATS=1): what this window puts on the wall — presents, and NEW pictures (a content
    // generation it had not shown) — per second, every 5 s. The engine's side of ProjectorApp's __artluxProjStats.
    let stats = std::env::var("ARTLUX_ENGINE_STATS").is_ok_and(|v| v == "1");
    let (mut st_at, mut st_presents, mut st_new) = (std::time::Instant::now(), 0u32, 0u32);
    let (ph, loops) = (Arc::new(std::sync::atomic::AtomicU32::new(0)), Arc::new(std::sync::atomic::AtomicU64::new(0)));
    if stats {
        let mut reg = PHASES.get_or_init(Default::default).lock().unwrap();
        if reg.is_empty() { phase_watch(); }
        reg.retain(|r| r.0 != spec.id);
        reg.push((spec.id.clone(), ph.clone(), loops.clone()));
    }
    let step = |k: u32| ph.store(k, Ordering::Relaxed);
    let prof_label = format!("output '{}'", spec.id);
    let mut plain_warp: Option<projector::Warp> = None;
    let mut calib_drawn: Option<u64> = None;   // O2-3: the calibrated venue's change key, as last drawn
    // Several pieces, or a mask (pieces.rs): what they keep, and the change key as last drawn.
    let mut painter = crate::pieces::Painter::default();
    let mut pieces_drawn: Option<u64> = None;
    // VP3-1: each tracked camera's last matrix, for a venue source that follows one (calib3d View::followed).
    let mut follow_last: HashMap<String, ([f32; 16], [f32; 3])> = HashMap::new();
    let mut pub_seen = 0u64;                     // O2-7: the last publish this presenter woke for
    // O2-6: the hold and the NDI capture read the raster back only when something was DRAWN since they last did.
    let (mut hold_dirty, mut ndi_dirty) = (true, true);
    #[cfg(feature = "ndi")]
    let mut ndi_last: Option<(u32, u32, Vec<u8>)> = None;
    // O3-3: the NDI capture and the hold's read IN FLIGHT — started on one pass, collected on a later one.
    #[cfg(feature = "ndi")]
    let mut ndi_pending: Option<crate::crop::CropRead> = None;
    let mut hold_pending: Option<crate::crop::CropRead> = None;
    // E6i — PRESENT ON CHANGE. The window was presented at the display's rate whatever the picture's (measured: 60 a
    // second for a 25 fps film, four windows). A pass that drew nothing new now presents nothing — the compositor keeps
    // the last frame — except every HEARTBEAT, so a window the compositor lost (a display change) is never left empty.
    // A calibrated venue is drawn, and presented, on a change too (O2-3: its version, its pictures, its settings).
    const HEARTBEAT: Duration = Duration::from_millis(250);
    let mut last_present = std::time::Instant::now() - HEARTBEAT;
    // A change drawn but not yet presented (the swapchain said occluded / timed out) stays owed until it is.
    let mut owed = false;
    let crash_at = crash_test(&spec.id);
    while !stop.load(Ordering::SeqCst) {
        if crash_at.is_some_and(|t| std::time::Instant::now() >= t) { panic!("the output's crash test"); }
        loops.fetch_add(1, Ordering::Relaxed);
        let mut dirty = false;
        step(1);
        if stats && st_at.elapsed() >= Duration::from_secs(5) {
            let s = st_at.elapsed().as_secs_f64();
            eprintln!("artlux-engine: stats output '{}': {:.1} presents/s, {:.1} new pictures/s", spec.id, st_presents as f64 / s, st_new as f64 / s);
            st_at = std::time::Instant::now(); st_presents = 0; st_new = 0;
        }
        let wsize = window.inner_size();
        if wsize.width == 0 || wsize.height == 0 { std::thread::sleep(Duration::from_millis(50)); continue; }
        // The RASTER's size — what is drawn, captured for NDI and held: the window's, or the NDI size (`fixed`).
        let size = fixed.unwrap_or(wsize);
        step(2);
        if configured != Some((wsize, size)) {
            // ⚠ A RECONFIGURE CAN FAIL UNDER LOAD, AND MUST NOT KILL THE OUTPUT. wgpu waits for the WHOLE device to go idle
            // before resizing a swapchain, with a timeout; with four windowed outputs, four video decoders and the render
            // thread all submitting, it timed out ("Failed to wait for GPU to come idle before reconfiguring the Surface")
            // — and an uncaptured wgpu error PANICS the thread: the window froze on its last frame, or black, for good
            // (found 2026-11-26: four MP4s on four windowed outputs, the host re-laying them out — one or two of four
            // frozen in every run). Captured now, and simply tried again on the next pass.
            let scope = d.push_error_scope(wgpu::ErrorFilter::Validation);
            surface.configure(d, &wgpu::SurfaceConfiguration {
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT, format, width: wsize.width, height: wsize.height,
                // O3-6 / D5: how many frames may queue ahead of the display. 1 (owner decision D5, 2026-11-27): a frame
                // less latency on every projector than wgpu's default 2, measured first with no missed frame at either
                // load (four MP4 windows; the 4K heavy hour). ARTLUX_ENGINE_FRAME_LATENCY=2|3 brings the queue back.
                present_mode: wgpu::PresentMode::Fifo, desired_maximum_frame_latency: frame_latency(), alpha_mode: caps.alpha_modes[0],
                view_formats: vec![], color_space: wgpu::SurfaceColorSpace::Auto,
            });
            if let Some(e) = pollster::block_on(scope.pop()) {
                configure_fails += 1;
                if configure_fails == 1 || configure_fails % 100 == 0 {
                    eprintln!("artlux-engine: output '{}': swapchain {}x{} not configured yet ({configure_fails}×) — retrying: {}", spec.id, wsize.width, wsize.height, e.to_string().lines().last().unwrap_or("").trim());
                }
                std::thread::sleep(Duration::from_millis(50));
                continue;
            }
            if configure_fails > 0 { eprintln!("artlux-engine: output '{}': swapchain {}x{} configured after {configure_fails} retr{}", spec.id, wsize.width, wsize.height, if configure_fails == 1 { "y" } else { "ies" }); configure_fails = 0; }
            let tex = d.create_texture(&wgpu::TextureDescriptor {
                label: Some("projector raster"), size: wgpu::Extent3d { width: size.width, height: size.height, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm,
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
            let view = tex.create_view(&Default::default());
            let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pipe.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&view) }] });
            raster = Some((tex, bind));
            configured = Some((wsize, size));
            drawn = None;
            calib_drawn = None;   // O2-3: a new raster is empty — the venue is drawn into it again
            pieces_drawn = None;
            dirty = true;
            // TOPMOST only AFTER the swapchain exists. Created always-on-top AND borderless-fullscreen, the
            // window's surface could not be configured at all ("Invalid surface", measured; without the
            // level it presents). Raised now, it sits above the app's covered window on this display.
            // E6f: not a WINDOWED output — that one is an ordinary window, like the app's.
            if spec.window.is_none() { window.set_window_level(WindowLevel::AlwaysOnTop); }
        }
        step(3);
        // What to show now: the surface's picture and this output's settings, as last published.
        let (pic, opts, booting, badge, calib, pieces, mask) = {
            let s = shared.lock().unwrap();
            // E6f: in render mode, the venue and the pictures of the surfaces it shows.
            let calib = s.calib.get(&spec.id).map(|(cv, v)| {
                let mut pics: HashMap<String, (u64, Arc<Picture>)> = v.surfaces().into_iter()
                    .filter_map(|sid| s.pictures.get(&format!("venue:{sid}")).cloned().map(|p| (sid, p))).collect();
                // E6i step 4: the venue maps the app decoded (`vmap:…`), under their own keys.
                for k in v.maps() { if let Some(p) = s.pictures.get(&k) { pics.insert(k, p.clone()); } }
                (v.clone(), pics, *cv)
            });
            let pieces = s.pieces_of(&spec.id);
            (s.pictures.get(&spec.surface_id).cloned(), s.opts.get(&spec.id).cloned(), s.booting, spec.badge.as_ref().and_then(|k| s.badges.get(k).cloned()), calib, pieces, s.masks.get(&spec.id).cloned())
        };
        step(4);
        // Opened for pieces, and the render thread has not published them yet: black, not the surface they stand for.
        let booting = booting || (spec.pieces && opts.is_none());
        let (ov, o) = opts.unwrap_or((0, spec.opts.clone()));
        let gen = pic.as_ref().map_or(0, |p| p.0);
        let draw_at = std::time::Instant::now();
        // E6f: RENDER-FROM-PROJECTOR — the venue from the solved projector, every frame (its pictures move; the
        // draw is the app's per-frame scene render), into the same bottom-up raster the flip pass presents.
        if let (Some((view, pics, cver)), false, Some((tex, _))) = (&calib, booting, &raster) {
            // O2-3 — A CALIBRATED VENUE IS DRAWN ON A CHANGE, as a plain output is: the venue (its version), every
            // picture it wears (by generation), the output's settings and size. It was drawn AND presented at the
            // display's rate whatever moved — a still on a 4K venue at 60 a second, 8× MSAA each time. A file still
            // loading keeps it drawing every pass until it lands (the load itself is not a key).
            let r = calib_r.get_or_insert_with(|| crate::calib3d::Renderer::new(&gpu, &spec.id));
            // VP3-1: a source that follows a tracked camera projects from its pose of THIS pass, and a move is a change
            // (its hash joins the key). A still camera hashes the same: no redraw. The presenter wakes at least every
            // WAKE_AT_LEAST (16 ms) without a publish, so a camera moving over a still picture is seen within a frame.
            let followed = view.followed(&mut follow_last, &spec.id);
            let view: &crate::calib3d::View = followed.as_ref().map_or(&**view, |f| &f.0);
            let ck = {
                use std::hash::{Hash, Hasher};
                let mut h = std::collections::hash_map::DefaultHasher::new();
                (*cver, ov, size.width, size.height, followed.as_ref().map(|f| f.1)).hash(&mut h);
                pics.iter().map(|(sid, (g, _))| { let mut e = std::collections::hash_map::DefaultHasher::new(); (sid, g).hash(&mut e); e.finish() }).fold(0u64, |a, x| a ^ x).hash(&mut h);
                h.finish()
            };
            if calib_drawn != Some(ck) || r.loading() {
            calib_drawn = Some(ck);
            dirty = true;
            let target = tex.create_view(&Default::default());
            if view.warped {
                // PATH B (ProjectorApp): the scene's canvas — undimmed, its element hidden — is the SOURCE of the
                // ordinary warp stage, uploaded as any canvas (CanvasContent) and drawn with the output's corner pin /
                // Bézier ONLY: every photometric stage identity (no feather, gamma 1, unit gain, no lift — the post pass
                // already applied the blend look), brightness × opacity in the warp, aa 1.
                let (w, h) = (size.width, size.height);
                if calib_canvas.as_ref().map(|c| (c.0, c.1)) != Some((w, h)) {
                    let t = d.create_texture(&wgpu::TextureDescriptor {
                        label: Some("calib3d canvas"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                        dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm,
                        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[] });
                    let v = t.create_view(&Default::default());
                    calib_canvas = Some((w, h, t, v));
                }
                let cv = &calib_canvas.as_ref().unwrap().3;
                r.draw(&gpu, view, pics, cv, w, h, 1.0);
                let ct = calib_content.get_or_insert_with(|| projector::CanvasContent::new(&gpu)).upload(&gpu, cv, w, h);
                let po = projector::Opts { soft: [0.0; 4], blend_gamma: 2.2, gamma: 1.0, color_gain: [1.0; 3], black_lift: [0.0; 3], aa: 1, ..o.clone() };
                calib_warp.get_or_insert_with(|| projector::Warp::new(&gpu)).draw(&gpu, ct, &po, &target, wgpu::TextureFormat::Rgba8Unorm, w, h);
            } else {
                r.draw(&gpu, view, pics, &target, size.width, size.height, o.brightness);
            }
            }
            drawn = None;
            if pieces_drawn.take().is_some() { painter = Default::default(); }
        } else if let (Some((list, pics)), false, Some((tex, _))) = (&pieces, booting, &raster) {
            // Drawn on a change, as one picture is: the list or its settings (`ov`), any picture it shows, or the size.
            let key = {
                use std::hash::{Hash, Hasher};
                let mut h = std::collections::hash_map::DefaultHasher::new();
                (ov, size.width, size.height).hash(&mut h);
                for (p, _) in list.iter() { pics.get(&p.surface).map(|x| x.0).hash(&mut h); }
                h.finish()
            };
            if pieces_drawn != Some(key) {
                // What the one picture kept is let go, and the other way round below: at 4K each is hundreds of megabytes.
                if pieces_drawn.is_none() { (plain_warp, content) = (None, None); }
                pieces_drawn = Some(key);
                dirty = true;
                st_new += painter.draw(&gpu, list, pics, &o, &tex.create_view(&Default::default()), wgpu::TextureFormat::Rgba8Unorm, size.width, size.height);
            }
            painter.rest();
            (drawn, calib_drawn) = (None, None);
        } else if drawn != Some((gen, ov, booting, size)) {
            if pieces_drawn.take().is_some() { painter = Default::default(); }
            dirty = true;
            if let Some((tex, _)) = &raster {
                let target = tex.create_view(&Default::default());
                match (&pic, booting) {
                    (Some((g, p)), false) => {
                        if content.as_ref().map(|c| c.0) != Some(*g) {
                            st_new += 1;
                            // Item 2c-4: a picture already on the GPU (an MP4 frame — the render thread and these
                            // presenters share ONE device, serve.rs) is copied there, its visible rect only.
                            // O1-3: into this output's own content texture when the size is the same.
                            let reuse = content.take().map(|c| c.1);
                            content = Some((*g, match &p.tex {
                                Some(t) => projector::content_texture_from_into(&gpu, t, p.crop.unwrap_or([0, 0, p.w, p.h]), reuse),
                                None => projector::content_texture_into(&gpu, p.w, p.h, &p.rgba, reuse),
                            }));
                        }
                        if let Some((_, ct)) = &content {
                            if let Some(m) = &mask {
                                let m = painter.mask(&gpu, m, &o, baked.is_some(), size.width, size.height);
                                match &baked {
                                    Some(b) => projector::draw_baked_masked(&gpu, ct, Some(&m), b, &o, &target, wgpu::TextureFormat::Rgba8Unorm, size.width, size.height),
                                    None => plain_warp.get_or_insert_with(|| projector::Warp::new(&gpu)).draw_masked(&gpu, ct, Some(&m), &o, &target, wgpu::TextureFormat::Rgba8Unorm, size.width, size.height),
                                }
                            } else { match &baked {
                                Some(b) => projector::draw_baked(&gpu, ct, b, &o, &target, wgpu::TextureFormat::Rgba8Unorm, size.width, size.height),
                                // O1-2: this output's own Warp — its MSAA target and buffers kept between draws.
                                None => plain_warp.get_or_insert_with(|| projector::Warp::new(&gpu)).draw(&gpu, ct, &o, &target, wgpu::TextureFormat::Rgba8Unorm, size.width, size.height),
                            } }
                        }
                    }
                    // Booting, or no picture: BLACK — the app's output draws black there too.
                    _ => {
                        let mut enc = d.create_command_encoder(&Default::default());
                        enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("black"), color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                            view: &target, depth_slice: None, resolve_target: None,
                            ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })], ..Default::default() });
                        gpu.queue.submit([enc.finish()]);
                    }
                }
            }
            drawn = Some((gen, ov, booting, size));
        }
        if dirty { crate::prof::add(if calib.is_some() { "draw.venue" } else { "draw" }, draw_at.elapsed()); }
        #[cfg(feature = "ndi")]
        if let (Some((send, max, cut)), Some((rt, _))) = (&ndi_send, &raster) {
            ndi_dirty |= dirty;
            // O3-3: a capture started on an earlier pass, collected when the GPU has it — the presenter never waits.
            if let Some(r) = ndi_pending.as_ref().and_then(|p| p.try_take(&gpu)) {
                let (w, h) = { let p = ndi_pending.take().unwrap(); (p.w, p.h) };
                match r {
                    Ok(px) => { ndi_last = Some((w, h, px.clone())); send.send(w, h, px) }
                    Err(e) => eprintln!("artlux-engine: output '{}': NDI capture: {e}", spec.id),
                }
            }
            if ndi_at.elapsed() >= Duration::from_millis(33) && ndi_pending.is_none() {
                ndi_at = std::time::Instant::now();
                let (w, h) = ndi_fit(size.width, size.height, *max);
                // O2-6: a stream keeps its rate, but an unchanged raster is not read back again.
                match &ndi_last {
                    Some((lw, lh, px)) if !ndi_dirty && (*lw, *lh) == (w, h) => send.send(w, h, px.clone()),
                    _ => {
                        let shot = cut.crop(&gpu, rt, [0.0, size.height as f64, size.width as f64, -(size.height as f64)], w, h);
                        ndi_pending = Some(crate::crop::Cropper::start_read(&gpu, &shot));
                        ndi_dirty = false;
                    }
                }
            }
        }
        #[cfg(not(feature = "ndi"))]
        let _ = (&mut ndi_at, &mut ndi_dirty);
        step(6);
        hold_dirty |= dirty;
        if let (Some((hold, cut)), Some((rt, _)), false) = (&mut proj_hold, &raster, booting) {
            // O2-6: recorded when something was drawn since the last record — a still output re-read and re-hashed its
            // whole raster (33 MB at 4K) twice a second for a file that could not have changed.
            if proj_hold_at.elapsed() >= crate::hold::PROJ_EVERY && hold_dirty && hold_pending.is_none() {
                hold_dirty = false;
                proj_hold_at = std::time::Instant::now();
                let shot = cut.crop(&gpu, rt, [0.0, size.height as f64, size.width as f64, -(size.height as f64)], size.width, size.height);
                hold_pending = Some(crate::crop::Cropper::start_read(&gpu, &shot));   // O3-3: collected below, later
            }
            if let Some(r) = hold_pending.as_ref().and_then(|p| p.try_take(&gpu)) {
                let (w, h) = { let p = hold_pending.take().unwrap(); (p.w, p.h) };
                if let Ok(px) = r { hold.record(w, h, &px); }
            }
        }
        owed |= dirty;
        crate::prof::report(&prof_label);
        if !owed && last_present.elapsed() < HEARTBEAT { wait_published(&mut pub_seen); continue; }
        step(7);
        let present_at = std::time::Instant::now();
        let tex = match surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            wgpu::CurrentSurfaceTexture::Timeout | wgpu::CurrentSurfaceTexture::Occluded => { std::thread::sleep(Duration::from_millis(8)); continue; }
            _ => { configured = None; continue; }
        };
        let view = tex.texture.create_view(&Default::default());
        // E6f: the badge's texture and bindings, (re)made when its bitmap changes.
        if let (Some(bp), Some((bg, b))) = (&badge_pipe, &badge) {
            if badge_tex.as_ref().map(|t| t.0) != Some(*bg) {
                use wgpu::util::DeviceExt;
                let bt = d.create_texture_with_data(&gpu.queue, &wgpu::TextureDescriptor {
                    label: Some("badge"), size: wgpu::Extent3d { width: b.w, height: b.h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                    dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING, view_formats: &[],
                }, wgpu::util::TextureDataOrder::LayerMajor, &b.rgba);
                let scale = window.scale_factor();
                let (bx, by) = ((BADGE_AT.0 * scale).round() as u32, (BADGE_AT.1 * scale).round() as u32);
                let u: [f32; 4] = [bx as f32, by as f32, BADGE_OPACITY, 0.0];
                let ubuf = d.create_buffer(&wgpu::BufferDescriptor { label: Some("badge"), size: 16, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
                gpu.queue.write_buffer(&ubuf, 0, &u.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>());
                let bview = bt.create_view(&Default::default());
                let bind = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &bp.get_bind_group_layout(0), entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&bview) },
                    wgpu::BindGroupEntry { binding: 1, resource: ubuf.as_entire_binding() },
                ] });
                badge_tex = Some((*bg, bind, bx, by));
            }
        }
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor { label: Some("flip"), color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: &view, depth_slice: None, resolve_target: None, ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store } })], ..Default::default() });
            pass.set_pipeline(&pipe); pass.set_bind_group(0, raster.as_ref().map(|r| &r.1), &[]); pass.draw(0..3, 0..1);
            // E6f: the windowed output's badge, OVER the flipped output (the app's DOM order).
            if let (Some(bp), Some((_, bind, bx, by)), Some((_, b))) = (&badge_pipe, &badge_tex, &badge) {
                let (bw, bh) = (b.w.min(wsize.width.saturating_sub(*bx)), b.h.min(wsize.height.saturating_sub(*by)));
                if bw > 0 && bh > 0 {
                    pass.set_pipeline(bp); pass.set_bind_group(0, bind, &[]);
                    pass.set_viewport(*bx as f32, *by as f32, bw as f32, bh as f32, 0.0, 1.0);
                    pass.set_scissor_rect(*bx, *by, bw, bh);
                    pass.draw(0..3, 0..1);
                }
            }
        }
        step(9);
        gpu.queue.submit([enc.finish()]);
        step(10);
        window.pre_present_notify();
        step(11);
        gpu.queue.present(tex);
        crate::prof::add("present", present_at.elapsed());   // acquire (the vblank wait) → flip → present
        last_present = std::time::Instant::now();
        owed = false;
        st_presents += 1;
    }
}
