//! E1f-1 — THE ENGINE RUNS THE LED OUTPUT AT RUNTIME, from the document the host sends it.
//!
//! "The host evaluates, the engine draws": the app keeps evaluating the show (scenes, the timeline, the
//! state machine, overrides) into the EFFECTIVE surfaces and fixtures of the moment, and decides, per
//! surface, which SOURCE the engine is to draw (src/renderer/engine/nativeLink.ts — it knows bakes, codecs,
//! slices; the engine does not guess). The engine composes its own atlas from those sources, samples, packs
//! and sends — every step already proven against the app (E1b–E1d).
//!
//! OWNERSHIP IS ALL OR NOTHING, per document. There is one wire: the engine sends only when it can draw
//! EVERY sampled surface (and places every light's bytes, which the host evaluates — E1f-2); otherwise it says why and stays silent, and the app keeps the
//! wire (main mutes the app's frames only while the engine owns it — src/main/engineHost.ts). Losing
//! ownership empties the send thread, so its keep-alive cannot repeat a stale frame over the app's.
//!
//! Messages (JSON lines, main → engine; see serve.rs for the transport):
//!   {"type":"output","broadcast":b,"fps":n,"keepAlive":b,"sync":b}        the output engine's settings
//!   {"type":"doc","doc":{rev, fixtures, surfaces, controllers, defaults, gamma, port, outputEnabled,
//!                        sources: {surfaceId: {kind: image|effect|hap|none|unsupported, path?, why?}}}}
//!   {"type":"tick","rev":r,"t":showTime,"brightness":b,"hap":{surfaceId: frameIndex},
//!    "ldmx":{fixtureId: {key: value}},   the channel lanes' values, laid over the document's fixtures
//!    "lights":{fixtureId: [byte, …]}}   one frame; `doc.lights` lists the fixtures the host says are lights
//! engine → main: {"type":"owns","rev":r,"owns":bool,"why":"…"} once per document.
//!
//! What ArtLux Interactive adds (ArtLux Show sends none of it, and absent = exactly as before):
//!   tick  "compPlace": {surfaceId: {layerKey: [a,b,c,d,e,f]}}   beside `comp` (the alphas): where a layer of a `comp`
//!         source stands THIS tick (comp.rs `Place`: x' = a·x + c·y + e, y' = b·x + d·y + f, from the canvas's centre, y
//!         down, in pixels of the comp's w × h). In the tick, so a layer moves at the tick's rate with no new document.
//!         Each tick is whole: a layer that is not named stands still, filling the canvas. Not for a `single` comp, which
//!         has no canvas to move on. A host that will use it sends `{}` from its first tick: the shader is compiled at
//!         the first composite drawn with it (17 to 23 ms measured, on the drawing thread), so before anything moves. With it a
//!         picture more than twice the canvas is read from a smaller copy at rest too, as when it moves.
//!   doc   "filmReady": true   asks for   engine → main: {"type":"filmReady","key":sourceKey,"path":"…"}   when an MP4 of
//!         `sources` has its FIRST picture (they open beside the drawing), before the `sent` of the tick that shows it. Once
//!         per source and file, again if the source leaves the document and comes back. HAP and images need none: they
//!         are drawn in the first tick that names them. (Not said for the `clip:` source of a cut ahead: no picture on screen.) For such a document a film of a `comp` that LEDs sample is opened
//!         beside the drawing too, as one that only a projector shows. At most two are opened at a time (filmgate.rs), so
//!         with many asked for at once the last ones come later; a source whose film changes while it waits keeps its place.
//!         engine → main: {"type":"filmFailed","key":sourceKey,"path":"…","text":"why"}   when that film cannot be opened,
//!         or gives no first picture (a decoder error, or 10 s of nothing). Once per source and file, as `filmReady`. It is
//!         not drawn, the frame does not fail and the wire stays owned. It is tried again, without another word, when the
//!         file is another one, and, unless the error is about the file itself (damaged, not a film, a kind the engine does
//!         not play), after 5 s, 30 s, then every 3 min: `filmReady` may therefore come AFTER `filmFailed`, and takes it back.
//!         One that breaks after its first picture keeps the last one, and is opened again after 1 s, 5 s, 30 s, then every
//!         3 min: nothing is said to the host, one line to stderr.
//!         A LIVE FEED (`spout`, `ndi`) may then also be a layer of a `comp`, on LEDs too (Show: refused). It costs its own layer
//!         and nothing else: one that is not there, or stops, is an empty layer, what lies below it is seen, no frame fails and
//!         the wire stays owned. engine → main: {"type":"feed","key":sourceKey,"name":"…","there":bool,"text":"why not"}   once
//!         when it has a picture, once when it has had none for 3 s (at once for an error), again at each change. It comes back
//!         by itself. One source = one receiver, however many composites draw it; it is let go when the document names it no
//!         more. `hello` says `live` in `can`. (feeds.rs)
//!         A PICTURE PAINTED BY A HIDDEN PAGE OF THE HOST is a layer in the same way: {"kind":"scene","name":K}. Its images come
//!         as {"type":"scene","n":N,"pid":hostPid,"handle":"0x…","of":[{"key":K,"x","y","w","h"}…]}: a D3D11 texture (BGRA8 or RGBA8, colours already
//!         multiplied by their transparency, sRGB, first row on top) by the NT handle it has in the host's process. The host
//!         keeps it as it is until {"type":"sceneFree","n":N,"why"?}, which answers each one, copied or not (`why`). `of`: the
//!         pictures in it, in pixels; one that is not whole inside, or not named, keeps the image it had. All that one tick shows
//!         are of the same image. The last image stands until the next, or until {"type":"scene","key":K,"gone":true}: then the layer is empty, as
//!         before the first. A page that has nothing new sends nothing, so the engine cannot know that one has stopped: the
//!         host says so. Order with the document is free. `hello` says `scene` in `can`. (scenes.rs)
//!   doc   "windowsAsAsked": true   a windowed output that is MAXIMISED leaves that state when the document places it, and
//!         takes the place and size asked for; and full screen also finds a display whose origin and size are each within
//!         2 pixels of the ones asked for (a host that knows displays in points rounds them on a scaled display).
//!   tick  "over": {fixtureId: 0..1}   a LIGHT that also has a surfaceId, a ledCount, a colorOrder…: the picture sampled at
//!         its LEDs, through the document's gamma table, laid over its own `lights` bytes (3 a LED; pack.rs `lay_over`). 0 or
//!         absent = the bytes as they came. With `filmReady` the picture's transparency counts too, light by light: beside a
//!         moved picture the light keeps its own bytes (three channels only; pack.rs). Bytes and picture are always of ONE tick, so while the
//!         picture moves these lights are a tick late (O3-2), as every LED is. Those with a surfaceId only, and only while the
//!         tick has an `over` object: a host with such lights sends it in every tick, `{}` when nothing is covered.
//!   doc   projectors[].pieces: [{"id","surfaceId","cornerPin":{tl,tr,br,bl},"warp":{"points":[16]}|null,"softEdge":{…,"gamma"},
//!         "opacity":0..1,"mask":MASK,"crop":[x,y,w,h]} …]   SEVERAL OBJECTS lit by one projector, back to front, 16 at most
//!         (pieces.rs draws them and says how). Only id and surfaceId are needed. `output` then gives the machine's part
//!         (gamma, colorGain, blackLift), once for all; the projector's own surfaceId, its corners, curve, soft edge and mask
//!         are not read, and [] is black. MASK = {"polys":[[[x,y]…]…],"keep":b}, places 0..1 of the picture before it is bent:
//!         dark inside the shapes, or with `keep` lit only there. A piece without a picture lets what is behind it be seen, also
//!         when its surface is a `comp` of which no layer has a picture yet; a colour right under an `add` layer is the
//!         ground of that layer's picture, and counts only with it. A picture's own transparency does not: it is black there.
//!         A change of `pieces`, or to them, never opens the window again; back from them only another surface or
//!         calibration file than it was opened with does.
//!         projectors[].output.projMask: MASK   the mask of the ONE picture of a projector without `pieces`. Drawn only for a
//!         document with `windowsAsAsked`: ArtLux Show has the field in the same place for its NVIDIA scanout path and SENDS
//!         it, while its own projector window draws none (nativeLink.ts projectorEntry); its picture must stay as it is.
//!         engine → main: {"type":"pieces","rev":r,"id":outputId,"drawn":[id…],"why":{id:"…"}}   after each document, for each
//!         projector with one of the two: the pieces that are valid (their picture may still come), and why another is left
//!         out or drawn without its mask ("mask": the one picture's; "": the projector's calibration file is not used).
//!   {"type":"outputFront","id":outputId}   a WINDOWED output above the other windows, without taking the keyboard
//!         (but Windows may give it the keyboard when it was minimised while maximised: only a real restore brings that back).
//!
//! VP3-2: a surface whose `content` is {"type":"VP_CAMERA","vpCameraId":id,"world":{…}} (or whose source is
//! {kind:"vpCamera", vpCameraId, world}) shows the virtual world seen from that tracked camera, drawn here every tick
//! from the engine's own tracker (vpworld.rs has the contract: `world` is a calib3d venue in WORLD space — every `mv` =
//! its `world`, `nm` of `world`, `lights.dir` a world direction, `proj` a placeholder). Optional `w`/`h` (on the source
//! or the content) size the picture; absent, 1280 wide at the lens's aspect. Refused only for a missing / unreadable
//! world or no tracker; a camera with no packet yet is drawn from its rest pose (stage ∘ nodal).
//! VP3-3: the camera's `overscan` widens that render (trackin.rs `Lens::projection_gl`, the one lens function), and a
//! `fixed` camera (a stage eye, no socket) renders from its rest pose for ever — the OUTER frustum's picture, which a
//! projected source's `under` (view3d.rs / calib3d.rs `Src::under`) lays where the inner projection does not reach.

use crate::compose::{self, Picture, TexCache};
use crate::effects::{Params, Rng, SurfaceEffect};
use crate::{layout, pack, wire, Gpu};
use artlux_output_engine::core::OutputEngine;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Arc;

/// E3a: a timeline surface composited by the engine (comp.rs) — its canvas size (0 for a single LAYER surface,
/// which is its track's picture itself), and its tracks back-most first: (hidden source key, opacity, blend,
/// E3c: the clip's timing — the engine evaluates its alpha and clip-local time from the playhead).
#[derive(PartialEq, Clone)]
struct CompSpec { w: u32, h: u32, single: bool, layers: Vec<(String, f32, String, Option<crate::eval::ClipTime>, crate::eval::Track)> }

#[derive(PartialEq)]
enum Source { Key(KeySpec), Plate(crate::plate::Spec), Slice(String, [f64; 4]), Image(String), Effect(Params), Hap(String), Spout(String), Ndi(String), Scene(String), Mp4(String, i64), Camera(CamSpec), Shader(crate::shader::Spec), Raster, Blobs(u32, u32), Comp(CompSpec), VpCamera(VpSpec), None }

/// VP-K K2: a surface whose picture is ANOTHER surface's picture KEYED (keyer.rs) over a third's — the camera feed over
/// the virtual world: `plate` and `background` are surface ids ('' = none: black behind).
#[derive(PartialEq, Clone, Debug)]
struct KeySpec { plate: String, background: String, settings: crate::keyer::Settings, learn: LearnSpec }

/// VP-K K4-2: one Key's in-engine AI assist (assist.rs).
#[cfg(windows)]
enum EngineAssist {
    Running { worker: crate::assist::Assist, feeder: crate::assist::Feeder, fed: u64, mask: Option<(wgpu::Texture, u64, std::time::Instant)> },
    Failed(String),
}

/// VP-K K3: LEARN THE SCREEN for a Key — the tracked camera the plate comes from, the green screen's meshes (a venue
/// document of those models, as a VP_CAMERA's world: `content.key.screens`), learning on / off, a clear counter (bumped
/// = forget), and the file the learned screen is kept in ('' = not kept).
#[derive(PartialEq, Clone, Debug, Default)]
struct LearnSpec { camera: String, screens: Value, on: bool, clear: u64, file: String, uid: String }

/// VP-K K3: a Key's learned screen — the meshes' geometry cache (a calib3d renderer, used only for its buffers), the
/// parsed document, the learner, and what it last did.
struct LearnRt {
    geo: crate::calib3d::Renderer,
    view: Option<crate::calib3d::View>,
    src: Value,
    learner: Option<crate::learn::Learner>,
    clear: u64,
    last_gen: u64,
    was_on: bool,
    file: String,
    tried_load: bool,
    cov_at: std::time::Instant,
    coverage: f32,
    msg: String,
}

/// VP3-2: a surface whose picture IS the virtual world seen from a tracked camera (vpworld.rs) — the camera's id, the
/// world (a calib3d venue in WORLD space, as sent: compared whole, so an unchanged world keeps its renderer and its
/// loaded files across documents) and the picture's size (0 × 0: 1280 wide at the camera's lens aspect).
/// VP3-4: `full` — the content's `look: 'full'`: the picture is the 3D view's full renderer (view3d.rs, offscreen) drawing
/// `world3d` (the scene3d message's JSON, the virtual world's models + the scene's lights and look) from the camera;
/// absent or 'simple', the VP3-2 path above, unchanged.
/// UX6: `stops` — the content's `vpExposure`, Shoot mode's inner / outer exposure (vpgrade.rs); 0 = the picture as drawn.
#[derive(PartialEq, Clone, Debug)]
struct VpSpec { cam: String, world: Value, w: u32, h: u32, full: bool, world3d: Value, stops: f32 }

/// VP3-4: one VP_CAMERA surface drawn with the FULL look — its offscreen presenter thread (view3d::present_to) and what
/// the runtime feeds it each tick. The thread is stopped when this is dropped (never joined: a tick never waits on it).
struct VpFull {
    sink: Arc<crate::view3d::Offscreen>,
    shared: Arc<std::sync::Mutex<crate::view3d::Shared>>,
    stop: Arc<std::sync::atomic::AtomicBool>,
    /// The world3d the scene was parsed from (a new document with the same world sends nothing), and its version.
    src: Value,
    ver: u64,
    /// The surface pictures already handed to it, by generation (publish_view's rule), and the last frame taken back.
    published: HashMap<String, u64>,
    taken: u64,
}
impl VpFull {
    fn new(gpu: &Arc<Gpu>, sid: &str, cam: &str, w: u32, h: u32) -> Option<VpFull> {
        let sink = Arc::new(crate::view3d::Offscreen { cam: cam.to_string(), size: (w, h), tick: Default::default(), out: Default::default() });
        let shared: Arc<std::sync::Mutex<crate::view3d::Shared>> = Default::default();
        let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let (g, sk, sh, st) = (gpu.clone(), sink.clone(), shared.clone(), stop.clone());
        std::thread::Builder::new().name(format!("present:vpfull:{sid}")).spawn(move || crate::view3d::present_to(g, crate::view3d::Target::Offscreen(sk), st, sh)).ok()?;
        Some(VpFull { sink, shared, stop, src: Value::Null, ver: 0, published: HashMap::new(), taken: 0 })
    }
    fn fits(&self, cam: &str, w: u32, h: u32) -> bool { self.sink.cam == cam && self.sink.size == (w, h) }
}
impl Drop for VpFull { fn drop(&mut self) { self.stop.store(true, std::sync::atomic::Ordering::SeqCst); } }

/// VP3-2/4: the picture's size — the content's, or 1280 wide at the camera's lens aspect.
fn vp_size(vp: &VpSpec) -> (u32, u32) {
    if vp.w >= 2 && vp.h >= 2 { return (vp.w, vp.h); }
    let a = crate::trackin::global().and_then(|t| t.lens(&vp.cam)).map_or(16.0 / 9.0, |l| l.aspect).clamp(0.1, 10.0);
    (1280, ((1280.0 / a).round() as u32).clamp(2, 4096))
}

/// Item 2d step 5: a camera surface as the host describes it — the app's track label (which camera), the
/// colour space of the app's own VideoFrames (what the engine's picture is held to — cam::picture), and
/// whether the app sees another camera with the SAME label (then the picture decides — cam::resolve).
#[derive(PartialEq, Clone, Debug)]
struct CamSpec { label: String, app: crate::yuv::Space, twins: bool }

/// A film: what `held` keeps on screen across a change of file (a film for a film).
fn is_film(s: Option<&Source>) -> bool { matches!(s, Some(Source::Mp4(..) | Source::Hap(_))) }
/// How long an outgoing film's picture may stand in for an incoming one that has not delivered: the same 5 s a film
/// gets before it is called broken (mp4worker MISS_TIMEOUT), and the app's contentSource HOLD_MAX_MS.
const HOLD_MAX: std::time::Duration = std::time::Duration::from_secs(5);

struct Doc {
    rev: u64,
    lfix: Vec<layout::Fixture>,
    surfaces: Vec<layout::Surface>,
    pfix: Vec<pack::Fixture>,
    lut: [u8; 256],
    port: u16,
    sources: HashMap<String, Source>,
    opacity: HashMap<String, f32>,
    /// E3d: the AUTHORED opacities (the document's); `opacity` is these with the engine's lanes laid over.
    base_opacity: HashMap<String, f32>,
    owns: bool,
    /// E1f-2: the fixtures the HOST says are lights (indices into pfix).
    lights: Vec<usize>,
    /// O4-2: the patch's routing, decided once for this document (pack.rs PackPlan).
    pack_plan: pack::PackPlan,
}

pub struct Runtime {
    /// The editor's previews of the films drawn here (preview.rs): the editor stops decoding a film it is sent.
    #[cfg(windows)] pub previews: crate::preview::Previews,
    gpu: Arc<Gpu>,
    out: Option<OutputEngine>,
    /// E6h: the last frame on the wire, kept where main reads it after a death (hold.rs).
    hold: Option<crate::hold::Hold>,
    /// E6i: the shared-memory sections main writes rasters into, by name (Windows).
    #[cfg(windows)]
    shm_maps: HashMap<String, artlux_output_engine::shm::Map>,
    broadcast: bool,
    out_cfg: (f64, bool, bool),
    doc: Option<Doc>,
    pictures: HashMap<String, Picture>,
    /// A surface whose film was replaced by another film, still showing the OUTGOING picture until the incoming film
    /// delivers its first (a new generation retires it), at most HOLD_MAX. See the document-change note in `load`.
    held: HashMap<String, std::time::Instant>,
    gens: HashMap<String, u64>,
    images: HashMap<String, Arc<Picture>>,
    effects: HashMap<String, SurfaceEffect>,
    /// E2: one shader runner per SHADER surface (its program and its feedback history — shader.rs).
    shaders: HashMap<String, crate::shader::Runner>,
    /// VP3-2: one world renderer per VP_CAMERA surface (vpworld.rs), kept while its camera and world hold.
    vp_worlds: HashMap<String, crate::vpworld::VpWorld>,
    /// 2026-12-21: Virtual cameras' Simple-look renderers being BUILT off the render thread (its pipelines: 80–90 ms, an
    /// 80 ms tick every LED and projector missed when a Virtual cam was added), by surface: the camera and world it is for,
    /// and the builder's answer (None in it: the world was refused — kept, so it is not built again every tick).
    vp_building: HashMap<String, (String, Value, Option<std::sync::mpsc::Receiver<Option<crate::vpworld::VpWorld>>>)>,
    /// VP3-4: one offscreen full-look presenter per VP_CAMERA surface asking for `look: 'full'`.
    vp_full: HashMap<String, VpFull>,
    /// UX6: each VP_CAMERA surface's newest UNGRADED picture and the stops it was last graded at (vpgrade.rs) — so an
    /// exposure change regrades a still camera's picture without redrawing the world.
    vp_raw: HashMap<String, (u32, u32, wgpu::Texture, f32)>,
    vp_grade: crate::vpgrade::Grade,
    sources_summary: String,
    /// E2: a shader surface on an engine projector, drawn AGAIN at that output's size by its own runner
    /// (`<sid>@proj`, its own feedback history) — as the app's projector window runs its own copy.
    proj_pictures: HashMap<String, Picture>,
    /// E2: the pictures the APP draws and ships on change (`raster` sources — text first): surface id (or
    /// `<id>@proj`, the copy at a projector display's size) → (the host's sequence, the picture).
    rasters: HashMap<String, (u64, Arc<Picture>)>,
    /// E2: the tracking-blob renderer (blobs.rs), made on first use.
    blobs: Option<crate::blobs::Blobs>,
    /// E3a: the timeline compositor (comp.rs), made on first use, and each still picture's upload by key.
    compositor: Option<crate::comp::Compositor>,
    comp_tex: HashMap<String, (u64, wgpu::Texture)>,
    rng: Rng,
    cache: TexCache,
    gen: u64,
    path_gens: HashMap<String, u64>,
    pub frames: u64,
    // ── E1f-3: projector outputs (outputs.rs) ──
    outputs: Option<(winit::event_loop::EventLoopProxy<crate::outputs::Cmd>, Arc<std::sync::Mutex<crate::outputs::Shared>>)>,
    /// The outputs of the current document the engine is to drive: (output id, surface id, the output's JSON).
    projectors: Vec<(String, String, Value)>,
    proj_published: HashMap<String, u64>,
    /// Surfaces whose picture is still published and that no output shows, since when (`publish_to`).
    proj_gone: HashMap<String, std::time::Instant>,
    proj_opts: HashMap<String, f64>,
    /// Several objects on one projector, and masks (pieces.rs), by output id, and each list's light as last published.
    /// `pieces_new`: a document came since; the published ones are then replaced whole, with the first tick.
    proj_pieces: HashMap<String, Vec<crate::pieces::Piece>>,
    proj_masks: HashMap<String, Arc<crate::pieces::Mask>>,
    proj_lights: HashMap<String, Vec<f64>>,
    pieces_new: bool,
    /// E6f: the surfaces calibrated outputs' venues show (published as `venue:<sid>`), what was published, and a version.
    calib_surfaces: Vec<String>,
    venue_published: HashMap<String, u64>,
    calib_ver: u64,
    opts_ver: u64,
    /// E1f "2a": one Spout receiver per surface, kept while its source is that sender (spout.rs SpoutIn).
    #[cfg(windows)]
    spouts: HashMap<String, (String, crate::spout::SpoutIn)>,
    /// Item 2b: one NDI receiver (its own thread) per surface, and the last frame number drawn.
    #[cfg(feature = "ndi")]
    ndis: HashMap<String, (crate::ndi::NdiIn, u64)>,
    /// VP-K K1: one live 10-bit input per VP_SDI surface (plate.rs — DeckLink, a recorded plate or the test pattern),
    /// the last frame drawn, and the v210 decoder they share (v210.rs).
    plates: HashMap<String, (crate::plate::PlateIn, u64)>,
    /// VP-K K7-2: the timecode of each plate's newest decoded frame (a take records it with the frame).
    plate_tc: HashMap<String, Option<String>>,
    v210: Option<crate::v210::GpuV210>,
    /// VP-K K2: one keyer per Key surface (its pyramids are sized to its plate), and what it last keyed (the plate's and
    /// the background's generations + the settings) — a still plate over a still world is not keyed again.
    keyers: HashMap<String, (crate::keyer::Keyer, String)>,
    /// VP-K K7-3: each key's plate surface (an SDI out on "auto" follows the plate's format), and the SDI program outs.
    key_plates: HashMap<String, String>,
    #[cfg(windows)] sdi_outs: crate::sdiout::Outs,
    /// VP-K K3: one learned screen per Key surface that names a camera and screens.
    learns: HashMap<String, LearnRt>,
    /// VP-K K4: the latest AI person mask per Key surface (the app's segmenter): its texture, when it arrived, and how
    /// many arrived (for the rate in the status line).
    key_masks: HashMap<String, (wgpu::Texture, std::time::Instant, u64)>,
    /// VP-K K4-2: the in-engine assist per Key (ONNX Runtime + DirectML, assist.rs): the worker, its read-back feeder,
    /// the last plate generation fed, the mask uploaded (texture, the plate generation it came from) — or why it cannot run.
    #[cfg(windows)]
    assists: HashMap<String, EngineAssist>,
    /// Item 2c-4: one MP4 decoder per surface (mf.rs — on the GPU where the decoder takes the device), and
    /// the GPU conversion they share (yuv.rs).
    #[cfg(windows)]
    /// O3-4: each film's decoder runs on its own thread (mp4worker.rs), keeping the next frames ready.
    mp4s: HashMap<String, (String, crate::mp4worker::Mp4Worker)>,
    /// E6j: films of the scene the show is about to enter, opened and positioned ahead (preroll.rs), by `preroll::key`.
    #[cfg(windows)]
    prerolls: HashMap<String, crate::preroll::Preroll>,
    /// 2026-12-21: films being OPENED off the render thread (Media Foundation's open is ~60 ms — measured as an 80 ms
    /// tick that every LED and projector missed), by surface: the path and the opener's answer. See `film_ready`.
    #[cfg(windows)]
    mp4_opening: HashMap<String, (String, std::sync::mpsc::Receiver<Result<crate::preroll::Moved, String>>, std::time::Instant)>,
    /// …and since when a surface has waited for a pre-roll that has not settled (it is never waited for on this thread).
    #[cfg(windows)]
    preroll_wait: HashMap<String, std::time::Instant>,
    /// H4K: one HAP reader per source key (hapimport::HapIn — parsed once, open, reading ahead).
    haps: HashMap<String, crate::hapimport::HapIn>,
    /// O5-3: the last HAP picture made from each FILE, by `preroll::key(path)` — (frame index, picture). Two surfaces
    /// (or a surface and a timeline clip) playing the same file at the same frame share one read, one un-Snappy, one
    /// upload and one pass (C4d: each decoded it on its own — two 4K HAP Q surfaces of one film, twice the work).
    hap_pics: HashMap<String, (usize, Picture)>,
    /// When the first document arrived. A film opened within LAUNCH of it, and not pre-rolled, is the launch's: its
    /// first frame is not waited for (mp4worker.rs `patient`). A window, not "the first document": the app's first
    /// documents can name a surface's film only in the second or third (measured: Projector B `raster` in document 1,
    /// `mp4` a moment later), and a cut that early is rare — at worst that surface is black a few frames, not the show.
    launch_at: Option<std::time::Instant>,
    conv: Option<crate::yuv::GpuConvert>,
    /// Item 2d step 5: one SHARED camera reader per surface (camshared.rs — the app keeps the camera), the
    /// label it was resolved from, and the last frame drawn.
    #[cfg(windows)]
    cams: HashMap<String, (String, crate::camshared::SharedIn, u64)>,
    /// Twin cameras (one model twice) resolved BY PICTURE: (surface, label) → link. Kept across documents.
    resolved: HashMap<(String, String), String>,
    /// Twin cameras waiting for the app's fingerprint (it comes with the ticks): surface → label.
    pending_cams: HashMap<String, String>,
    /// The last document, to answer it AGAIN once a pending camera is resolved (`redo`).
    pub last_doc: Option<Value>,
    pub redo: bool,
    /// VP1: the tracked cameras (trackin.rs) — owned by serve.rs and configured from its stdin thread, so tracking
    /// reports whether or not this thread draws; the render samples `pose(id)` from here (VP3).
    pub tracker: Option<Arc<crate::trackin::Tracker>>,
    /// VP4 §5.4: a tracking-delay measurement in flight (autodelay.rs) — `vpMeasureDelay` starts it, the ticks feed it.
    autodelay: Option<crate::autodelay::Session>,
    // ── E4a: the engine's 3D view (view3d.rs) ──
    /// What the view's presenter reads, and whether a view is open (set by the windows thread too: closing
    /// the window from its title bar clears it).
    view: Option<(Arc<std::sync::Mutex<crate::view3d::Shared>>, Arc<std::sync::atomic::AtomicBool>)>,
    view_scene_ver: u64,
    view_published: HashMap<String, u64>,
    view_colors_gen: u64,
    view_last_summary: String,
    /// E3c: values the engine evaluated that differed from the app's (logged), and the document last announced.
    clock_diffs: u64,
    /// E3: the engine's own transport clock, run from the app's anchors and checked every frame (transport.rs).
    transport: crate::transport::Transport,
    /// E3h: the clock lanes and lights are DRAWN at this tick — the engine's own (playhead, show time), or the
    /// app's when the engine has no clock to read or it strays (see `draw_clock`). Stats: (own, the app's, light
    /// ticks whose drawn bytes moved on from the app's frame).
    draw_at: Option<(f64, f64)>,
    draw_stats: (u64, u64, u64),
    /// The largest single byte the engine's clock moved from the app's frame (a sanity bound on the drift).
    draw_max_step: u8,
    /// E3i: composite tracks drawn at the engine's own clock / held at the app's playhead across a clip boundary.
    comp_draw: (u64, u64),
    /// E3j: each video file's frame table, read once (the engine CHOOSES a video track's frame from its clip time).
    vids: HashMap<String, Option<crate::eval::VidTable>>,
    /// E3j: video-track frames at the app's instant — the engine's choice equal to the frame the app showed, or not
    /// (the app shows what its decoder has READY, so a frame it has not decoded yet is a different one).
    frame_agree: (u64, u64),
    clock_ticks: u64,
    /// E3k: this tick, a track drawn from the clip it cuts to: layer key → that clip's source key.
    comp_sub: HashMap<String, String>,
    /// E3k: tracks drawn from the next clip across a cut; decoders handed from a next clip to its track; next
    /// clips the engine could not draw (logged once each).
    next_drawn: u64,
    handovers: u64,
    clip_bad: std::collections::HashSet<String>,
    /// The file each picture key was last given (E3k: a track's key outlives its clip).
    src_paths: HashMap<String, String>,
    /// E3k: hidden MP4 sources whose colour space the ENGINE judges (the app had no decoded frame to judge).
    judge: std::collections::HashSet<String>,
    clock_rev: u64,
    /// E3d: the automation lanes the engine evaluates, this tick's effect overrides (surface → speed,
    /// intensity), and the check's counters.
    lanes: Vec<LaneRt>,
    auto_fx: HashMap<String, (Option<f64>, Option<f64>)>,
    auto_diffs: u64,
    auto_ticks: u64,
    /// E3e: the light show as the engine evaluates it, and the check's counters.
    show: crate::light::Show,
    light_diffs: u64,
    light_ticks: u64,
    /// E3f: the lights' profiles (None: an older host sent none) and each light fixture as the document has it
    /// (profileId, profileMode, dmx — automation already folded in); the byte check's counters.
    rig: Option<crate::lightpack::Rig>,
    light_fix: HashMap<String, Value>,
    byte_diffs: u64,
    byte_ticks: u64,
    /// E3f: this tick's bytes for each light as the ENGINE solved them — the ones placed on the wire.
    light_solved: HashMap<String, Vec<u8>>,
    /// E4b: what every light is doing this tick (lightpack Head::resolve), for the 3D view's beams — resolved only
    /// while a view is open, from the same stack its bytes were packed with.
    light_beams: HashMap<String, crate::lightpack::Beam>,
    /// E6f: the slice cutter, and what each slice was last cut from (source generation, rectangle, size).
    cropper: Option<crate::crop::Cropper>,
    slice_keys: HashMap<String, String>,
    /// O2-1: what the LED pass last drew from (document, brightness, every surface's picture generation / presence /
    /// opacity) and the canonical buffer it produced — an unchanged key re-sends that buffer without touching the GPU.
    led_key: u64,
    led_raw: Vec<u8>,
    /// O3-2: the LED pass submitted this tick, its read-back in flight (with the document it was drawn for), and the
    /// document `led_raw` was drawn for.
    led_pending: Option<(u64, crate::PendingRead)>,
    /// The document revision, and of each light a picture may cover (`over`): its index, its bytes and its `over` in the last
    /// tick — which is the tick the sampled buffer shows while a newer pass is in flight.
    led_own: (u64, Vec<(usize, Vec<u8>, f64)>),
    /// O4-1: the LED pass's plan, for the document it was made for (None inside: that document has no LEDs).
    led_plan: Option<(u64, Option<compose::LedPlan>)>,
    /// O4-3: a HAP file's verdict (can the engine read and decode it?), by path, while its size and mtime hold — the
    /// verdict read and decoded frame 0 of EVERY HAP source on EVERY document (4–7 ms a 4K file; a scene fade sends a
    /// document a frame: measured 14 a second at 16–20 ms each on the 4K heavy show).
    hap_checked: HashMap<String, (Option<(u64, Option<std::time::SystemTime>)>, Result<(), String>)>,
    led_raw_rev: u64,
    /// O3-5: the time between ticks (a running average) and when the last one came — the HAP read-ahead's horizon.
    tick_at: Option<std::time::Instant>,
    tick_dt: f64,
    /// O2-2: per timeline surface, what its composite was last made from — unchanged, the picture and its generation stay.
    comp_keys: HashMap<String, u64>,
    /// This tick's copies of the GPU pictures that composites draw, by source key: one film on a screen and eight strips was
    /// copied, and its mips built, nine times. Emptied after the last composite, so nothing is held between ticks.
    comp_copies: HashMap<String, wgpu::Texture>,
    /// `filmReady`: the host asked to be told of each film's first picture; and what it was told, source key → file.
    say_films: bool,
    films_said: HashMap<String, String>,
    /// …and `filmFailed`: source key → the file given up.
    films_failed: HashMap<String, GivenUp>,
    /// …and those that broke after their first picture, which stays (`film_broke`).
    films_broken: HashMap<String, Broken>,
    /// …and the live feeds (feeds.rs).
    feeds: crate::feeds::Feeds,
    /// Pictures painted by hidden pages of the host (scenes.rs), and which one each layer shows.
    #[cfg(windows)]
    pub scenes: Arc<crate::scenes::Scenes>,
    #[cfg(windows)]
    scenes_seen: HashMap<String, u64>,
    /// Pictures of files and their textures that no source shows now, the longest gone first (`let_go`).
    idle_images: Vec<String>,
    idle_tex: Vec<String>,
    #[cfg(windows)]
    film_line: crate::filmgate::Line,
    /// E6a: the bake in flight — one surface drawn at the app's stepped clock and encoded here (encode.rs).
    #[cfg(windows)]
    bake: Option<Bake>,
}

/// E6a: one bake — the file being written and what each frame cost (drawing, reading back, encoding).
#[cfg(windows)]
struct Bake { out: crate::encode::Mp4Writer, scaler: crate::bakescale::Scaler, surface: String, w: u32, h: u32, draw_ms: f64, read_ms: f64, enc_ms: f64, started: std::time::Instant, blank: u64 }

#[derive(Clone, Copy, PartialEq)]
enum AutoLeaf { Opacity, Speed, Intensity }

/// The launch window (`Runtime::launch_at`): films opened this soon after the first document are not waited for.
const LAUNCH: std::time::Duration = std::time::Duration::from_secs(5);

/// E3d: one automation lane as the engine samples it (timeline.ts LaneRT).
struct LaneRt { path: String, sid: String, leaf: AutoLeaf, keys: Vec<crate::eval::Key>, log: bool, eps: f64, show: bool }

impl Runtime {
    pub fn new(gpu: Arc<Gpu>) -> Self {
        Runtime { #[cfg(windows)] previews: Default::default(), gpu, out: None, hold: crate::hold::Hold::open(), #[cfg(windows)] shm_maps: HashMap::new(), broadcast: false, out_cfg: (44.0, true, false), doc: None, pictures: HashMap::new(), held: HashMap::new(), gens: HashMap::new(),
            images: HashMap::new(), effects: HashMap::new(), shaders: HashMap::new(), vp_worlds: HashMap::new(), vp_building: HashMap::new(), vp_full: HashMap::new(), vp_raw: HashMap::new(), vp_grade: Default::default(), sources_summary: String::new(), proj_pictures: HashMap::new(), rasters: HashMap::new(), blobs: None, compositor: None, comp_tex: HashMap::new(), rng: Rng::new(0x5eed), cache: TexCache::default(), gen: 0, path_gens: HashMap::new(), frames: 0,
            outputs: None, projectors: Vec::new(), proj_published: HashMap::new(), proj_gone: HashMap::new(), proj_opts: HashMap::new(), proj_pieces: HashMap::new(), proj_masks: HashMap::new(), proj_lights: HashMap::new(), pieces_new: false, calib_surfaces: Vec::new(), venue_published: HashMap::new(), calib_ver: 0, opts_ver: 0,
            #[cfg(windows)] spouts: HashMap::new(),
            #[cfg(feature = "ndi")] ndis: HashMap::new(),
            plates: HashMap::new(), plate_tc: HashMap::new(), v210: None, keyers: HashMap::new(), key_plates: HashMap::new(), #[cfg(windows)] sdi_outs: Default::default(), learns: HashMap::new(), key_masks: HashMap::new(), #[cfg(windows)] assists: HashMap::new(),
            #[cfg(windows)] mp4s: HashMap::new(), #[cfg(windows)] prerolls: HashMap::new(), #[cfg(windows)] mp4_opening: HashMap::new(), #[cfg(windows)] preroll_wait: HashMap::new(), haps: HashMap::new(), hap_pics: HashMap::new(), launch_at: None, conv: None,
            #[cfg(windows)] cams: HashMap::new(), resolved: HashMap::new(), pending_cams: HashMap::new(), last_doc: None, redo: false, tracker: None,
            view: None, view_scene_ver: 0, view_published: HashMap::new(), view_colors_gen: 0, view_last_summary: String::new(), clock_diffs: 0, transport: Default::default(), draw_at: None, draw_stats: (0, 0, 0), draw_max_step: 0, comp_draw: (0, 0), vids: HashMap::new(), frame_agree: (0, 0), clock_ticks: 0, comp_sub: HashMap::new(), next_drawn: 0, handovers: 0, clip_bad: Default::default(), src_paths: HashMap::new(), judge: Default::default(), clock_rev: 0, lanes: Vec::new(), auto_fx: HashMap::new(), auto_diffs: 0, auto_ticks: 0, show: Default::default(), light_diffs: 0, light_ticks: 0, rig: None, light_fix: HashMap::new(), byte_diffs: 0, byte_ticks: 0, light_solved: HashMap::new(), light_beams: HashMap::new(), cropper: None, slice_keys: HashMap::new(), led_key: 0, led_raw: Vec::new(), led_pending: None, led_plan: None, hap_checked: HashMap::new(), led_raw_rev: u64::MAX, tick_at: None, tick_dt: 1.0 / 60.0, comp_keys: HashMap::new(), comp_copies: HashMap::new(), led_own: (0, Vec::new()), say_films: false, films_said: HashMap::new(), films_failed: HashMap::new(), films_broken: HashMap::new(), feeds: Default::default(), #[cfg(windows)] scenes: Default::default(), #[cfg(windows)] scenes_seen: HashMap::new(), idle_images: Vec::new(), idle_tex: Vec::new(), #[cfg(windows)] film_line: Default::default(),
            autodelay: None,
            #[cfg(windows)] bake: None }
    }

    /// VP4 §5.4: `{"type":"vpMeasureDelay","camera","surface","seconds"}` — start (or restart) a measurement; with
    /// `"cancel":true`, drop the one in flight unanswered. Refused at once (one `vpDelay` with `why`) when there is no
    /// tracker or the request names no camera / surface.
    pub fn vp_measure_delay(&mut self, m: &Value) {
        if m["cancel"].as_bool() == Some(true) { self.autodelay = None; return; }
        let camera = m["camera"].as_str().unwrap_or_default().to_string();
        let surface = m["surface"].as_str().unwrap_or_default().to_string();
        use std::io::Write;
        let refuse = |why: &str| {
            let line = serde_json::json!({ "type": "vpDelay", "camera": camera, "surface": surface, "ok": false, "delayMs": null, "confidence": 0, "peakCorr": 0, "why": why, "frames": 0, "samples": 0 });
            let mut o = std::io::stdout().lock();
            let _ = writeln!(o, "{line}").and_then(|_| o.flush());
        };
        let Some(tr) = self.tracker.clone() else { return refuse("no camera tracking in this engine") };
        if camera.is_empty() { return refuse("no camera chosen"); }
        if surface.is_empty() { return refuse("no camera-feed surface chosen"); }
        let s = crate::autodelay::Session::new(camera, surface, tr.now_s(), m["seconds"].as_f64().unwrap_or(8.0));
        if let Some(ms) = s.test_feed_ms { eprintln!("artlux-engine: vp: TEST FEED — surface '{}' shows a noise texture following the tracker {ms} ms late", s.surface); }
        self.autodelay = Some(s);
    }

    /// VP4 §5.4: one tick of a measurement — the tracker's new raw samples, and the feed surface's picture read back at
    /// 160×90 when it is a NEW frame (its generation moved). Called right after the pictures are drawn; when the window
    /// closes the session leaves for its own thread (autodelay.rs `finish`).
    fn autodelay_step(&mut self) {
        use std::io::Write;
        let Some(tr) = self.tracker.clone() else { self.autodelay = None; return };
        let Some(s) = self.autodelay.as_mut() else { return };
        let now = tr.now_s();
        let fresh = tr.raw_since(&s.camera, s.cursor);
        if let Some(l) = fresh.last() { s.cursor = l.0; }
        s.raw.extend(fresh);
        if let Some(lag) = s.test_feed_ms {
            // TEST HOOK (autodelay.rs header): the surface's picture IS the tracker's own motion, `lag` ms late.
            let (w, h, rgba) = s.test_picture(now - lag * 0.001);
            self.pictures.insert(s.surface.clone(), Picture::canvas(w, h, rgba));
            self.gen += 1; self.gens.insert(s.surface.clone(), self.gen << 2 | 2);
        }
        let gen = self.gens.get(&s.surface).copied();
        if let (Some(pic), Some(g)) = (self.pictures.get(&s.surface), gen) {
            if s.last_gen != Some(g) {
                s.last_gen = Some(g);
                let sc = s.scaler.get_or_insert_with(|| crate::bakescale::Scaler::new(&self.gpu, crate::autodelay::W as u32, crate::autodelay::H as u32));
                match crate::prof::time("autodelay", || sc.frame(&self.gpu, pic, g)) {
                    Ok(rgba) => s.frames.push((now, crate::autodelay::luma(&rgba))),
                    Err(e) => eprintln!("artlux-engine: vp: auto-delay read: {e}"),
                }
            }
        }
        if now >= s.until {
            let s = self.autodelay.take().unwrap();
            s.finish(|line| { let mut o = std::io::stdout().lock(); let _ = writeln!(o, "{line}").and_then(|_| o.flush()); });
        }
    }

    /// E4a: the 3D view's shared state and its open flag (serve.rs makes them; the windows thread shares them).
    pub fn set_view(&mut self, shared: Arc<std::sync::Mutex<crate::view3d::Shared>>, open: Arc<std::sync::atomic::AtomicBool>) {
        self.view = Some((shared, open));
    }
    fn view_open(&self) -> bool { self.view.as_ref().is_some_and(|(_, o)| o.load(std::sync::atomic::Ordering::SeqCst)) }

    /// E4a: `{"type":"scene3d", models, leds, lights}` — what the 3D view draws, from the editor's own scene.
    /// E3a: one timeline surface — compositeLayers in the engine. A single LAYER surface is its track's picture,
    /// with the clip alpha baked in when it is under 0.999 (timeline.layerDrawable); a stack or the program is
    /// every track drawn over a transparent canvas of the app's size.
    fn composite(&mut self, sid: &str, spec: &CompSpec, v: &Value) {
        // O2-2 — NOTHING CHANGED, NOTHING DRAWN. A composite is a pure function of its tracks' pictures (by generation),
        // their alphas, opacities and blends and its size; it used to be re-copied, re-mipped and re-composited every
        // tick, and its generation bumped — so every output and the 3D view re-copied it too, a paused or still
        // timeline costing the same as a playing one. Same key: the picture and its generation stay as they are.
        let key = {
            use std::hash::{Hash, Hasher};
            let mut h = std::collections::hash_map::DefaultHasher::new();
            (spec.w, spec.h, spec.single, v["compPlace"].is_object()).hash(&mut h);
            for (layer, opacity, blend, _, _) in &spec.layers {
                let alpha = v["comp"][sid][layer].as_f64().unwrap_or(1.0) as f32;
                let k = self.comp_sub.get(layer).cloned().unwrap_or_else(|| layer.clone());
                (&k, self.gens.get(&k), self.pictures.contains_key(&k), alpha.to_bits(), opacity.to_bits(), blend).hash(&mut h);
                crate::comp::place_from(&v["compPlace"][sid][layer]).map(|p| p.map(f64::to_bits)).hash(&mut h);
            }
            h.finish()
        };
        if self.comp_keys.get(sid) == Some(&key) && self.pictures.contains_key(sid) { return; }
        self.comp_keys.insert(sid.to_string(), key);
        if self.compositor.is_none() { self.compositor = Some(crate::comp::Compositor::new(&self.gpu)); }
        if v["compPlace"].is_object() { self.compositor.as_ref().unwrap().placed_pipe(&self.gpu.device); }
        // Each track's picture as a texture: a GPU picture copied from its visible rect, a CPU one uploaded
        // once per generation.
        let mut texs: Vec<(wgpu::Texture, f32, f32, String, u32, u32, Option<crate::comp::Place>)> = Vec::new();
        for (layer, opacity, blend, _, _) in &spec.layers {
            let alpha = v["comp"][sid][layer].as_f64().unwrap_or(1.0) as f32;
            // E3k: across a cut the engine's clock reached first, the track's picture is the NEXT clip's.
            let key = self.comp_sub.get(layer).cloned().unwrap_or_else(|| layer.clone());
            let key = &key;
            let Some(p) = self.pictures.get(key) else { continue };   // not ready this frame: skipped, as the app does
            let gen = self.gens.get(key).copied().unwrap_or(0);
            let tex = match &p.tex {
                Some(t) => self.comp_copies.entry(key.clone()).or_insert_with(|| crate::projector::content_texture_from(&self.gpu, t, p.crop.unwrap_or([0, 0, p.w, p.h]))).clone(),
                None => {
                    if self.comp_tex.get(key).map(|e| e.0) != Some(gen) {
                        self.comp_tex.insert(key.clone(), (gen, crate::projector::content_texture(&self.gpu, p.w, p.h, &p.rgba)));
                    }
                    self.comp_tex[key].1.clone()
                }
            };
            let (pw, ph) = p.shown();
            let place = crate::comp::place_from(&v["compPlace"][sid][layer])
                .or_else(|| (!spec.single && v["compPlace"].is_object() && crate::comp::too_large(&tex, spec.w, spec.h)).then_some(crate::comp::AT_REST));
            texs.push((tex, alpha, *opacity, blend.clone(), pw, ph, place));
        }
        if spec.single {
            match texs.first() {
                None => { self.pictures.remove(sid); }
                Some((tex, alpha, _, _, pw, ph, _)) => {
                    let (pw, ph) = (*pw, *ph);
                    let t = if *alpha >= 0.999 { tex.clone() } else {
                        self.compositor.as_ref().unwrap().render(&self.gpu, pw, ph, &[crate::comp::Layer { tex, alpha: *alpha, opacity: 1.0, blend: "normal", place: None }])
                    };
                    self.pictures.insert(sid.to_string(), Picture::gpu_frame(pw, ph, t, [0, 0, pw, ph]));
                    self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 2);
                }
            }
            return;
        }
        if spec.w == 0 || spec.h == 0 { self.pictures.remove(sid); return; }
        let layers: Vec<crate::comp::Layer> = texs.iter().map(|(t, a, o, b, _, _, p)| crate::comp::Layer { tex: t, alpha: *a, opacity: *o, blend: b.as_str(), place: *p }).collect();
        let t = self.compositor.as_ref().unwrap().render(&self.gpu, spec.w, spec.h, &layers);
        self.pictures.insert(sid.to_string(), Picture::gpu_frame(spec.w, spec.h, t, [0, 0, spec.w, spec.h]));
        self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 2);
    }

    /// E6f — a SLICE: the rectangle `r` (0..1 of the source's shown picture) of surface `of`'s picture, at the app's size
    /// round(w·r.w) × round(h·r.h), sampled as the app's canvas does (crop.rs). Re-cut only when the source's picture,
    /// the rectangle or the size changed; no source picture = nothing (black, as the app shows).
    /// A surface's picture as a texture of exactly its VISIBLE size (a decoded frame's coded padding cut off; a CPU
    /// picture uploaded once per generation) — what the keyer reads.
    fn visible_texture(&mut self, of: &str) -> Option<(wgpu::Texture, u64)> {
        let p = self.pictures.get(of)?;
        let gen = self.gens.get(of).copied().unwrap_or(0);
        let [vx, vy, vw, vh] = p.crop.unwrap_or([0, 0, p.w, p.h]);
        let src = match &p.tex {
            Some(t) => t.clone(),
            None => {
                if self.comp_tex.get(of).map(|e| e.0) != Some(gen) {
                    self.comp_tex.insert(of.to_string(), (gen, crate::projector::content_texture(&self.gpu, p.w, p.h, &p.rgba)));
                }
                self.comp_tex[of].1.clone()
            }
        };
        if [vx, vy, vw, vh] == [0, 0, src.width(), src.height()] { return Some((src, gen)); }
        if self.cropper.is_none() { self.cropper = Some(crate::crop::Cropper::new(&self.gpu)); }
        Some((self.cropper.as_ref().unwrap().crop(&self.gpu, &src, [vx as f64, vy as f64, vw as f64, vh as f64], vw, vh), gen))
    }

    /// VP-K K4: `{"type":"keyMask","surface","w","h","data": base64 of w·h bytes}` — a person probability per texel (0–255),
    /// from the app's segmenter, the plate's picture as it saw it. Kept as an R8 texture until the next one.
    pub fn key_mask(&mut self, v: &Value) {
        use base64::Engine as _;
        let (Some(sid), Some(w), Some(h), Some(data)) = (v["surface"].as_str(), v["w"].as_u64(), v["h"].as_u64(), v["data"].as_str()) else { return };
        let (w, h) = (w as u32, h as u32);
        let Ok(px) = base64::engine::general_purpose::STANDARD.decode(data) else { return };
        if w == 0 || h == 0 || w > 1024 || h > 1024 || px.len() != (w * h) as usize { return; }
        let n = self.key_masks.get(sid).map_or(0, |m| m.2) + 1;
        let t = self.gpu.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("key mask"), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::R8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[],
        });
        self.gpu.queue.write_texture(t.as_image_copy(), &px, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w), rows_per_image: None }, wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
        self.key_masks.insert(sid.to_string(), (t, std::time::Instant::now(), n));
    }

    /// VP-K K4: the Key's person mask this tick — (texture + a change key, the margin in mask texels) — and its status line.
    /// The engine's own worker first (its lag is a frame or two: a 4.5-texel margin at 768 across, ~11 px of a 1920 picture); without ONNX Runtime or
    /// the model here, the app's masks (`keyMask`, its lag is several frames: 6 texels at 256 across).
    fn assist_mask(&mut self, sid: &str, plate: &wgpu::Texture, pg: u64) -> (Option<(wgpu::Texture, u64)>, f32) {
        let fresh = |at: std::time::Instant| at.elapsed() < std::time::Duration::from_millis(400);
        #[cfg(windows)]
        {
            if !self.assists.contains_key(sid) {
                let st = match crate::assist::Assist::start(sid, self.gpu.clone()) {
                    Ok(worker) => EngineAssist::Running { worker, feeder: crate::assist::Feeder::new(&self.gpu), fed: 0, mask: None },
                    Err(e) => { eprintln!("artlux-engine: key {sid}: in-engine AI assist off — {e}"); EngineAssist::Failed(e) }
                };
                self.assists.insert(sid.to_string(), st);
            }
            let gpu = self.gpu.clone();
            if self.cropper.is_none() { self.cropper = Some(crate::crop::Cropper::new(&gpu)); }
            let cropper = self.cropper.as_ref().unwrap();
            if let Some(EngineAssist::Running { worker, feeder, fed, mask }) = self.assists.get_mut(sid) {
                if let Some(e) = worker.error() {
                    crate::learn::set_assist(sid, Some(serde_json::json!({ "source": "engine", "err": e })));
                } else {
                    // A NEW plate frame: shrunk to the net's size, its read-back started and handed STRAIGHT to the worker
                    // (which waits for the map — the render thread does not); a busy worker's frame is reclaimed later.
                    if *fed != pg {
                        *fed = pg;
                        let small = cropper.crop(&gpu, plate, [0.0, 0.0, plate.width() as f64, plate.height() as f64], crate::assist::NET_W, crate::assist::NET_H);
                        if let Some(j) = feeder.start(&gpu, &small, pg) { if let Err(j) = worker.offer(j) { feeder.give_back(j); } }
                    }
                    if let Some(m) = worker.latest() {
                        if mask.as_ref().is_none_or(|x| x.1 != m.gen) {
                            let t = gpu.device.create_texture(&wgpu::TextureDescriptor {
                                label: Some("assist mask"), size: wgpu::Extent3d { width: crate::assist::NET_W, height: crate::assist::NET_H, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1,
                                dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::R8Unorm, usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST, view_formats: &[],
                            });
                            gpu.queue.write_texture(t.as_image_copy(), &m.data, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(crate::assist::NET_W), rows_per_image: None }, wgpu::Extent3d { width: crate::assist::NET_W, height: crate::assist::NET_H, depth_or_array_layers: 1 });
                            *mask = Some((t, m.gen, m.at));
                        }
                        crate::learn::set_assist(sid, Some(serde_json::json!({ "source": "engine", "ageMs": (m.at.elapsed().as_secs_f64() * 1e3).round(), "masks": worker.runs(),
                            "inferMs": (m.infer_ms * 10.0).round() / 10.0, "lagMs": (m.src_at.elapsed().as_secs_f64() * 1e3).round() })));
                    } else {
                        crate::learn::set_assist(sid, Some(serde_json::json!({ "source": "engine", "state": if worker.ready() { "running" } else { "loading" }, "masks": 0 })));
                    }
                    return (mask.as_ref().filter(|m| fresh(m.2)).map(|m| (m.0.clone(), m.1)), 4.5);
                }
            }
        }
        // The app's masks (vpAssist.ts → keyMask): the fallback.
        let why = {
            #[cfg(windows)]
            { match self.assists.get(sid) { Some(EngineAssist::Failed(e)) => Some(e.clone()), Some(EngineAssist::Running { worker, .. }) => worker.error(), None => None } }
            #[cfg(not(windows))]
            { Some("the in-engine AI is Windows only".to_string()) }
        };
        let m = self.key_masks.get(sid);
        crate::learn::set_assist(sid, Some(serde_json::json!({ "source": "app", "ageMs": m.map(|m| (m.1.elapsed().as_secs_f64() * 1e3).round()), "masks": m.map_or(0, |m| m.2), "engineWhy": why })));
        (m.filter(|m| fresh(m.1)).map(|m| (m.0.clone(), m.2)), 6.0)
    }

    /// VP-K K3: learn the Key's screen from this plate frame (when learning) and render what is learned from the
    /// camera's pose — (screen, variance, a change key: the pose and the frames learned). None: no camera / screens /
    /// tracker, the meshes still loading, or nothing learned yet. Status line every second (learn.rs status).
    /// …and K5: the screens' FOOTPRINT from the same pose (the variance target's α: 1 where a screen model covers the
    /// pixel), returned whenever the camera and the screens are there — learned or not (`frames == 0` → no learned
    /// screen, still a footprint).
    fn learned_screen(&mut self, sid: &str, ls: &LearnSpec, plate: &wgpu::Texture, pg: u64) -> Option<(Option<(wgpu::Texture, wgpu::Texture)>, wgpu::Texture, String)> {
        if ls.camera.is_empty() || !ls.screens.is_object() { if self.learns.remove(sid).is_some() { crate::learn::forget(sid); } return None; }
        let gpu = self.gpu.clone();
        let st = self.learns.entry(sid.to_string()).or_insert_with(|| LearnRt {
            geo: crate::calib3d::Renderer::new(&gpu, &format!("learn:{sid}")), view: None, src: Value::Null, learner: None, clear: ls.clear, last_gen: 0,
            was_on: false, file: String::new(), tried_load: false, cov_at: std::time::Instant::now(), coverage: 0.0, msg: String::new(),
        });
        if st.src != ls.screens {
            st.view = crate::calib3d::View::parse(&ls.screens);
            st.src = ls.screens.clone();
            st.learner = None; st.tried_load = false;   // other screens: other texels
            if st.view.is_none() { st.msg = "the screens could not be read".into(); }
        }
        if st.file != ls.file { st.file = ls.file.clone(); st.tried_load = false; }
        let view = st.view.as_ref()?;
        let Some(bufs) = st.geo.mesh_buffers(&gpu, view) else { crate::learn::set_status(sid, serde_json::json!({ "surface": sid, "uid": ls.uid, "state": "loading" })); return None };
        if bufs.is_empty() { crate::learn::set_status(sid, serde_json::json!({ "surface": sid, "uid": ls.uid, "state": "error", "err": "no screen mesh" })); return None; }
        let meshes: Vec<crate::learn::Mesh> = bufs.into_iter().enumerate().map(|(i, (vb, ib, n, world))| crate::learn::Mesh { vb, ib, n, world, layer: i as u32 }).collect();
        let layers = meshes.len() as u32;
        if st.learner.as_ref().is_none_or(|l| l.layers != layers) { st.learner = Some(crate::learn::Learner::new(&gpu, 512, layers)); st.tried_load = false; }
        let learner = st.learner.as_mut().unwrap();
        // A saved learned screen is read once (the project's assets/vp-screens), unless it was learned for other screens.
        if !st.tried_load {
            st.tried_load = true;
            if !st.file.is_empty() && std::path::Path::new(&st.file).exists() {
                match learner.load(&gpu, &st.file) { Ok(()) => eprintln!("artlux-engine: key {sid}: learned screen read from {}", st.file), Err(e) => { st.msg = e.clone(); eprintln!("artlux-engine: key {sid}: {e}"); } }
            }
        }
        if ls.clear != st.clear { learner.clear(&gpu); st.clear = ls.clear; st.msg.clear(); }
        let (v, p) = crate::trackin::global().and_then(|t| t.view_and_proj_plate(&ls.camera))?;
        let vp = crate::trackin::mul4_pub(&p, &v);
        let cam = crate::learn::Cam { vp: vp.map(|x| x as f32), view: v.map(|x| x as f32) };
        if ls.on && pg != st.last_gen { learner.learn(&gpu, &meshes, &cam, plate); st.last_gen = pg; }
        // Learning switched off: what was learned is kept in the project's file.
        if st.was_on && !ls.on && !st.file.is_empty() {
            match learner.save(&gpu, &st.file) { Ok(()) => eprintln!("artlux-engine: key {sid}: learned screen saved to {}", st.file), Err(e) => { st.msg = e.clone(); eprintln!("artlux-engine: key {sid}: {e}"); } }
        }
        st.was_on = ls.on;
        let (scr, var) = learner.render(&gpu, &meshes, &cam, plate.width(), plate.height());
        let key = format!("{:?}|{}", cam.vp.map(|x| x.to_bits()), learner.frames);
        if learner.frames == 0 {
            crate::learn::set_status(sid, serde_json::json!({ "surface": sid, "uid": ls.uid, "state": "empty", "learning": ls.on, "frames": 0, "msg": st.msg }));
            return Some((None, var, key));
        }
        if st.cov_at.elapsed() >= std::time::Duration::from_secs(1) {
            st.cov_at = std::time::Instant::now();
            st.coverage = learner.coverage(&gpu, &scr, &var);
        }
        crate::learn::set_status(sid, serde_json::json!({ "surface": sid, "uid": ls.uid, "state": "ok", "learning": ls.on, "frames": learner.frames, "coverage": st.coverage, "msg": st.msg }));
        Some((Some((scr, var.clone())), var, key))
    }

    /// VP-K K2: key `spec.plate`'s picture over `spec.background`'s (keyer.rs). Nothing to key yet (no plate picture):
    /// nothing drawn. The same plate frame over the same world with the same settings is not keyed again.
    fn keyed(&mut self, sid: &str, spec: &KeySpec) {
        let Some((plate, pg)) = self.visible_texture(&spec.plate) else { self.pictures.remove(sid); return };
        let bg = if spec.background.is_empty() { None } else { self.visible_texture(&spec.background) };
        let (w, h) = (plate.width(), plate.height());
        // K3: the learned screen, seen from the camera's pose for this frame (and learned from this frame, when learning).
        let learned = self.learned_screen(sid, &spec.learn, &plate, pg);
        // K4: the AI's person mask, while FRESH (a mask older than 0.4 s describes an actor who has moved — the key goes
        // on without it rather than fill the wrong place). Its plate generation / arrival count is in the change key.
        // K4-2: the ENGINE's own (ONNX Runtime + DirectML, every plate frame, no IPC) when it runs here; else the app's.
        let (mask, margin) = if spec.settings.assist { self.assist_mask(sid, &plate, pg) } else { crate::learn::set_assist(sid, None); (None, 6.0) };
        let sig = format!("{pg}|{:?}|{:?}|{}|{:?}", bg.as_ref().map(|b| b.1), spec, learned.as_ref().map_or(String::new(), |l| l.2.clone()), mask.as_ref().map(|m| m.1));
        if self.keyers.get(sid).is_some_and(|(_, s)| *s == sig) && self.pictures.contains_key(sid) { return; }
        let (k, s) = self.keyers.entry(sid.to_string()).or_insert_with(|| (crate::keyer::Keyer::new(&self.gpu), String::new()));
        let lrn = learned.as_ref().and_then(|l| l.0.as_ref()).map(|l| crate::keyer::Learned { screen: &l.0, var: &l.1 });
        // K5: the screens' footprint for the garbage matte (whether or not anything was learned).
        k.footprint = learned.as_ref().map(|l| l.1.clone());
        // The margin: 6 mask texels — at the segmenter's 256 px across a 1920 picture, ~45 px of actor movement between
        // the frame the net saw and this one (its lag at ~20 Hz). Inside that band of the outline the colour key decides.
        let ast = mask.as_ref().map(|m| crate::keyer::Assist { mask: &m.0, margin });
        let tex = crate::prof::time("key", || k.key_full(&self.gpu, &plate, bg.as_ref().map(|b| &b.0), lrn, ast, &spec.settings));
        // K7-2: a take of this key records its plate + matte (vprec.rs: a pack pass and two read-backs, never waited on).
        #[cfg(windows)]
        if crate::vprec::wants(sid) {
            if let Some(m) = k.matte() {
                let tc = self.plate_tc.get(&spec.plate).cloned().flatten();
                crate::vprec::frame(&self.gpu, &plate, m, tc.as_deref(), crate::plate::fps_of(&spec.plate).unwrap_or(0.0));
            }
        }
        *s = sig;
        self.pictures.insert(sid.to_string(), Picture::gpu_frame(w, h, tex, [0, 0, w, h]));
        self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 2);
    }

    fn slice(&mut self, sid: &str, of: &str, r: [f64; 4]) {
        let Some(p) = self.pictures.get(of) else { self.pictures.remove(sid); return };
        let gen = self.gens.get(of).copied().unwrap_or(0);
        let [vx, vy, vw, vh] = p.crop.unwrap_or([0, 0, p.w, p.h]);
        let (dw, dh) = (((vw as f64 * r[2]).round() as u32).max(1), ((vh as f64 * r[3]).round() as u32).max(1));
        let key = format!("{gen}|{r:?}|{vw}x{vh}");
        if self.slice_keys.get(sid) == Some(&key) && self.pictures.contains_key(sid) { return; }
        let src = match &p.tex {
            Some(t) => t.clone(),
            None => {
                // A CPU picture is uploaded once per generation (stills: once), level 0 only.
                if self.comp_tex.get(of).map(|e| e.0) != Some(gen) {
                    self.comp_tex.insert(of.to_string(), (gen, crate::projector::content_texture(&self.gpu, p.w, p.h, &p.rgba)));
                }
                self.comp_tex[of].1.clone()
            }
        };
        if self.cropper.is_none() { self.cropper = Some(crate::crop::Cropper::new(&self.gpu)); }
        let rect = [vx as f64 + r[0] * vw as f64, vy as f64 + r[1] * vh as f64, r[2] * vw as f64, r[3] * vh as f64];
        let tex = self.cropper.as_ref().unwrap().crop(&self.gpu, &src, rect, dw, dh);
        self.pictures.insert(sid.to_string(), Picture::gpu_frame(dw, dh, tex, [0, 0, dw, dh]));
        self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 2);
        self.slice_keys.insert(sid.to_string(), key);
    }

    /// E2: `{"type":"raster","surface","gen","w","h","path"}` — a picture the app drew (main wrote its straight-
    /// alpha RGBA, row 0 at the top). Read now: main deletes the file once the next one is announced.
    pub fn raster(&mut self, v: &Value) {
        let Some(sid) = v["surface"].as_str() else { return };
        let (w, h, g) = (v["w"].as_u64().unwrap_or(0) as u32, v["h"].as_u64().unwrap_or(0) as u32, v["gen"].as_u64().unwrap_or(0));
        // E6i: through SHARED MEMORY (Windows, artlux_output_engine::shm) — the section main named, the slot and the
        // sequence it wrote; a picture overwritten before it was copied is dropped (the next one is already coming).
        let read: std::io::Result<Vec<u8>> = match (v["shm"].as_str(), v["path"].as_str()) {
            (Some(name), _) => self.shm_read(name, v),
            (None, Some(path)) => std::fs::read(path),
            _ => return,
        };
        match read {
            Ok(px) if px.len() == (w as usize) * (h as usize) * 4 && w > 0 => {
                // A CANVAS picture (premultiplied here, no mips) — as the app's compositor draws a bitmap.
                let pic = Arc::new(Picture::canvas(w, h, px));
                // E6f: a windowed output's BADGE (`badge:<surface>`) — the presenters composite it (outputs.rs).
                if sid.starts_with("badge:") { if let Some((_, sh)) = &self.outputs { sh.lock().unwrap().badges.insert(sid.to_string(), (g, pic)); } return; }
                // E6i step 4: a venue map the APP decoded (venueLink, a JPEG…) — straight to the presenters' pictures.
                if sid.starts_with("vmap:") { if let Some((_, sh)) = &self.outputs { sh.lock().unwrap().pictures.insert(sid.to_string(), (g, pic)); } return; }
                self.rasters.insert(sid.to_string(), (g, pic));
            }
            Ok(px) => eprintln!("artlux-engine: raster {sid}: {} bytes for {w}x{h}", px.len()),
            Err(e) => eprintln!("artlux-engine: raster {sid}: {e}"),
        }
    }

    #[cfg(windows)]
    fn shm_read(&mut self, name: &str, v: &Value) -> std::io::Result<Vec<u8>> {
        use artlux_output_engine::shm;
        let (cap, slot, seq) = (v["cap"].as_u64().unwrap_or(0) as usize, v["slot"].as_u64().unwrap_or(0) as usize, v["seq"].as_u64().unwrap_or(0));
        let len = (v["w"].as_u64().unwrap_or(0) * v["h"].as_u64().unwrap_or(0) * 4) as usize;
        if !self.shm_maps.contains_key(name) {
            let m = shm::Map::open(name, shm::section_len(cap)).ok_or_else(|| std::io::Error::other(format!("shared memory {name} cannot be opened")))?;
            // One section per surface: a new name for this surface (a larger picture) replaces its old one.
            let prefix = name.rsplit_once('-').map(|x| format!("{}-", x.0)).unwrap_or_default();
            self.shm_maps.retain(|k, _| !k.starts_with(&prefix));
            self.shm_maps.insert(name.to_string(), m);
        }
        shm::read(&self.shm_maps[name], cap, slot, seq, len).ok_or_else(|| std::io::Error::other("overwritten before it was read"))
    }
    #[cfg(not(windows))]
    fn shm_read(&mut self, _name: &str, _v: &Value) -> std::io::Result<Vec<u8>> { Err(std::io::Error::other("shared memory is Windows-only")) }

    pub fn scene3d(&mut self, v: &Value) {
        let Some((shared, _)) = &self.view else { return };
        self.view_scene_ver += 1;
        let sc = crate::view3d::Scene::parse(v);
        let leds: usize = sc.leds.iter().map(|f| f.pos.len() / 3).sum();
        let summary = format!("{} models, {} pixel fixtures ({} LEDs), {} lights", sc.models.len(), sc.leds.len(), leds, sc.lights.len());
        if summary != self.view_last_summary { eprintln!("artlux-engine: 3D view scene: {summary}"); self.view_last_summary = summary; }
        shared.lock().unwrap().scene = Some((self.view_scene_ver, Arc::new(sc)));
    }
    /// R2-2: `{"type":"view3dSave","id":n,"path":p}` — save the 3D window's next frame as a PNG at `p` (the host chose it);
    /// answered `{"type":"view3dSaved","id":n,"ok":…}` by the window's thread, or here at once when it is not open.
    pub fn view3d_save(&mut self, v: &Value) {
        let id = v["id"].as_u64().unwrap_or(0);
        let path = v["path"].as_str().unwrap_or("").to_string();
        let refuse = |e: &str| { use std::io::Write; let mut o = std::io::stdout().lock();
            let _ = writeln!(o, "{}", serde_json::json!({ "type": "view3dSaved", "id": id, "ok": false, "error": e })).and_then(|_| o.flush()); };
        if path.is_empty() { refuse("no file to save to"); return; }
        if !self.view_open() { refuse("the engine's 3D window is not open"); return; }
        if let Some((shared, _)) = &self.view { shared.lock().unwrap().save = Some((id, path)); }
    }
    /// E4a: `{"type":"view3d","open":b,"camera":{position,target,fov}}` — open (where the editor looks
    /// from) or close the 3D view window.
    pub fn view3d(&mut self, v: &Value) {
        let Some((shared, open)) = &self.view else { eprintln!("artlux-engine: no window system — no 3D view"); return };
        let want = v["open"].as_bool().unwrap_or(false);
        if want && v["camera"].is_null() { eprintln!("artlux-engine: 3D view: opened with no camera"); }
        if want {
            let c = &v["camera"];
            let p = |k: &str| -> Option<[f32; 3]> { let a = c[k].as_array()?; Some([a.first()?.as_f64()? as f32, a.get(1)?.as_f64()? as f32, a.get(2)?.as_f64()? as f32]) };
            if let (Some(eye), Some(t)) = (p("position"), p("target")) {
                let mut s = shared.lock().unwrap();
                s.cam = crate::view3d::Cam::from_pose(eye, t, c["fov"].as_f64().unwrap_or(50.0) as f32);
                eprintln!("artlux-engine: 3D view camera: eye {eye:?} target {t:?} fov {}", c["fov"]);
                s.cam_set += 1;
            }
            // E4b: where it was last (main's prefs), applied by the windows thread when it creates the window.
            shared.lock().unwrap().place = crate::view3d::Place::from_json(&v["place"]);
            // Everything is republished to a fresh view.
            self.view_published.clear();
            self.view_colors_gen = 0;
        }
        open.store(want, std::sync::atomic::Ordering::SeqCst);
        eprintln!("artlux-engine: 3D view {} (asked by the host)", if want { "open" } else { "close" });
        match &self.outputs {
            Some((proxy, _)) => { if let Err(e) = proxy.send_event(crate::outputs::Cmd::View3d(want)) { eprintln!("artlux-engine: 3D view: the windows thread is gone ({e})"); } }
            None => eprintln!("artlux-engine: 3D view: no windows thread"),
        }
    }

    /// E4a: the live state the 3D view draws — every surface's picture (the screens show them) and the
    /// composed LED buffer with each pixel fixture's offset in it (the packer's walk, pack.rs).
    fn publish_view(&mut self, doc: &Doc, raw: &[u8], fresh: bool) {
        let Some((shared, _)) = &self.view else { return };
        let mut sh = shared.lock().unwrap();
        for (sid, p) in &self.pictures {
            let Some(&g) = self.gens.get(sid) else { continue };
            if self.view_published.get(sid) != Some(&g) {
                sh.pictures.insert(sid.clone(), (g, Arc::new(Picture { w: p.w, h: p.h, rgba: p.rgba.clone(), mips: p.mips, crop: p.crop, tex: p.tex.clone() })));
                self.view_published.insert(sid.clone(), g);
            }
        }
        sh.pictures.retain(|sid, _| self.pictures.contains_key(sid));
        self.view_published.retain(|sid, _| self.pictures.contains_key(sid));
        // O2-5: the colours only when the LED buffer was REDRAWN (O2-1) — a new generation every tick made the 3D view
        // redraw every tick; the beams only when they differ.
        if fresh || sh.colors.is_none() {
            let mut bases = HashMap::new();
            let mut off = 0usize;
            for f in &doc.pfix { bases.insert(f.id.clone(), off); off += f.led_count.max(0) as usize; }
            if self.view_colors_gen == 0 {
                let lit = raw.chunks_exact(4).filter(|p| p[0] > 0 || p[1] > 0 || p[2] > 0).count();
                eprintln!("artlux-engine: 3D view colours: {} LEDs, {} lit (doc owns the wire: {})", raw.len() / 4, lit, doc.owns);
            }
            self.view_colors_gen += 1;
            sh.colors = Some((self.view_colors_gen, Arc::new(raw.to_vec()), Arc::new(bases)));
        }
        if *sh.beams != self.light_beams { sh.beams = Arc::new(self.light_beams.clone()); sh.beams_gen += 1; }
    }

    /// E1f-3: the windows thread the projector outputs live on (serve.rs starts it).
    pub fn set_outputs(&mut self, proxy: winit::event_loop::EventLoopProxy<crate::outputs::Cmd>, shared: Arc<std::sync::Mutex<crate::outputs::Shared>>) {
        self.outputs = Some((proxy, shared));
    }

    /// E6f: can this engine send NDI?
    fn ndi_ready() -> Result<(), String> {
        #[cfg(feature = "ndi")] { crate::ndi::runtime() }
        #[cfg(not(feature = "ndi"))] { Err("this engine was built without NDI".to_string()) }
    }

    /// E1f-3: the document's projector outputs. ALL OR NOTHING, like the wire: when any enabled output is
    /// one the engine cannot draw (the host says why: calibrated, hardware-warped, an NDI send this engine cannot make, a source
    /// the engine lacks...) it opens NONE and the app keeps every output. Err(why) when it will not drive
    /// them; Ok(n) when it asked the windows thread for n outputs (whose report answers main).
    pub fn projectors(&mut self, d: &Value) -> Result<usize, String> {
        let all = d["projectors"].as_array().cloned().unwrap_or_default();
        self.read_pieces(d, &all);
        // E6i step 2 — OWNED PER OUTPUT. An output the engine cannot show (its `why`, or an NDI send without NDI here)
        // stays the app's, ALONE: the others are still the engine's. It used to be all-or-nothing — one calibration
        // session open put every output of the show back in the app's windows.
        let name = |p: &Value| p["name"].as_str().unwrap_or(p["id"].as_str().unwrap_or("?")).to_string();
        let mut refused: Vec<(String, String)> = Vec::new();
        let list: Vec<Value> = all.into_iter().filter(|p| {
            let w = p["why"].as_str().map(str::to_string)
                // E6f: an NDI SEND needs NDI here — built with it, and its runtime on this machine (else the app sends it).
                .or_else(|| if p["ndi"].is_object() { Self::ndi_ready().err().map(|w| format!("an NDI send — {w}")) } else { None });
            match w { Some(w) => { refused.push((p["id"].as_str().unwrap_or_default().to_string(), format!("output '{}': {w}", name(p)))); false } None => true }
        }).collect();
        let why = if self.outputs.is_none() { Some("the engine has no window system here".to_string()) }
            else if list.is_empty() && refused.is_empty() { Some("no projector output is enabled".to_string()) }
            // Every output refused: the answer is the refusals themselves (no window opens to report them).
            else if list.is_empty() { Some(refused.iter().map(|r| r.1.clone()).collect::<Vec<_>>().join("; ")) }
            else { None };
        let specs: Vec<crate::outputs::Spec> = if why.is_some() { Vec::new() } else { list.iter().map(|p| crate::outputs::Spec {
            id: p["id"].as_str().unwrap_or_default().to_string(),
            surface_id: p["surfaceId"].as_str().unwrap_or_default().to_string(),
            display: crate::windows::DisplayMatch {
                bounds: (|| Some((p["bounds"]["x"].as_i64()? as i32, p["bounds"]["y"].as_i64()? as i32, p["bounds"]["width"].as_u64()? as u32, p["bounds"]["height"].as_u64()? as u32)))(),
                index: None,
            },
            opts: crate::projector::Opts::from_json(&p["output"], 1.0, 4),
            // E6f: a windowed output's content rect (main's, from the app's window), physical pixels.
            window: (|| Some((p["window"]["x"].as_i64()? as i32, p["window"]["y"].as_i64()? as i32, p["window"]["width"].as_u64()? as u32, p["window"]["height"].as_u64()? as u32)))(),
            as_asked: d["windowsAsAsked"].as_bool().unwrap_or(false),
            title: p["title"].as_str().or(p["name"].as_str()).unwrap_or_default().to_string(),
            badge: p["badge"].as_str().map(str::to_string),
            pieces: p["pieces"].is_array(),
            ndi: p["ndi"]["name"].as_str().map(|n| crate::outputs::NdiOut { name: n.to_string(), max: (p["ndi"]["maxW"].as_u64().unwrap_or(1280) as u32, p["ndi"]["maxH"].as_u64().unwrap_or(720) as u32) }),
            baked: p["baked"].as_object().and_then(|b| Some(crate::outputs::BakedFiles {
                key: b.get("key")?.as_str()?.to_string(),
                w: b.get("w")?.as_u64()? as u32, h: b.get("h")?.as_u64()? as u32,
                uv: b.get("uv")?.as_str()?.to_string(),
                alpha: b.get("alpha").and_then(|a| Some((a["w"].as_u64()? as u32, a["h"].as_u64()? as u32, a["file"].as_str()?.to_string()))),
            })),
        }).collect() };
        self.projectors = if why.is_some() { Vec::new() } else {
            list.iter().flat_map(|p| {
                // E2: the display's CSS size rides with the output settings (main's `css`) — a shader on this
                // output is drawn at it, as the app's projector window draws it.
                let mut out = p["output"].clone();
                if let Some(o) = out.as_object_mut() { o.insert("css".into(), p["css"].clone()); }
                let id = p["id"].as_str().unwrap_or_default().to_string();
                // One entry per surface it shows: its pieces' (none: still an output, of a black window), or its own.
                let mut shows: Vec<String> = match self.proj_pieces.get(&id) { Some(l) => l.iter().map(|x| x.surface.clone()).collect(), None => vec![p["surfaceId"].as_str().unwrap_or_default().to_string()] };
                shows.sort(); shows.dedup();
                if shows.is_empty() { shows.push(String::new()); }
                shows.into_iter().map(move |s| (id.clone(), s, out.clone()))
            }).collect()
        };
        self.proj_opts.clear();
        self.proj_lights.clear();
        self.pieces_new = true;
        // E6f: each calibrated output's VENUE (render-from-projector — calib3d.rs), and the surfaces it shows, whose
        // pictures publish_projectors adds as `venue:<sid>`. A venue the engine cannot read is a refusal.
        self.calib_surfaces.clear();
        if let Some((_, shared)) = &self.outputs {
            let mut sh = shared.lock().unwrap();
            sh.calib.clear();
            if self.projectors.is_empty() { sh.pieces.clear(); sh.masks.clear(); }
            // Reported with the windows that opened (outputs.rs App::set), as the outputs the app keeps.
            sh.refused = if why.is_none() { refused.clone() } else { Vec::new() };
            if why.is_none() {
                for p in &list {
                    if p["calib"].is_null() || p["pieces"].is_array() { continue; }
                    match crate::calib3d::View::parse(&p["calib"]) {
                        Some(v) => {
                            let id = p["id"].as_str().unwrap_or_default().to_string();
                            for sid in v.surfaces() { if !self.calib_surfaces.contains(&sid) { self.calib_surfaces.push(sid); } }
                            eprintln!("artlux-engine: output '{id}': render-from-projector, {} venue model(s), surfaces {:?}", v.models.len(), v.surfaces());
                            self.calib_ver += 1;
                            sh.calib.insert(id, (self.calib_ver, Arc::new(v)));
                        }
                        None => eprintln!("artlux-engine: output '{}': an unreadable venue", p["id"].as_str().unwrap_or("?")),
                    }
                }
            }
            sh.pictures.retain(|k, _| !k.starts_with("venue:"));
            self.venue_published.clear();
        }
        if let Some((proxy, _)) = &self.outputs { let _ = proxy.send_event(crate::outputs::Cmd::Set(specs.clone())); }
        match why { Some(w) => Err(w), None => Ok(specs.len()) }
    }

    /// The `pieces` and masks of the document's projectors (pieces.rs), and the answer for each: also for one that no window
    /// can be opened for, because the host waits for it.
    fn read_pieces(&mut self, d: &Value, all: &[Value]) {
        self.proj_pieces.clear();
        self.proj_masks.clear();
        let known: std::collections::HashSet<&str> = d["surfaces"].as_array().into_iter().flatten().filter_map(|s| s["id"].as_str()).collect();
        for p in all {
            let Some(r) = crate::pieces::read(p, d["windowsAsAsked"].as_bool().unwrap_or(false), &|s| known.contains(s)) else { continue };
            let id = p["id"].as_str().unwrap_or_default().to_string();
            say(&crate::pieces::answer(d["rev"].as_u64().unwrap_or(0), &id, &r));
            if let Some(m) = r.mask { self.proj_masks.insert(id.clone(), m); }
            if let Some(l) = r.pieces { self.proj_pieces.insert(id, l); }
        }
    }

    /// E1f-3: publish the projected surfaces' pictures and each output's settings for this tick.
    /// The editor's previews (preview.rs): every HAP or MP4 film drawn this tick — a surface's or a timeline clip's — once
    /// per file, at the frame drawn (the `gens` key >> 2: a HAP frame's index, an MP4 frame's absolute time in µs).
    #[cfg(windows)]
    fn publish_previews(&mut self, doc: &Doc) {
        // KC1: a transparent Key's preview keeps its alpha (the editor cuts it out in 3D).
        self.previews.set_alpha(doc.sources.iter().filter_map(|(k, s)| match s { Source::Key(c) if c.settings.transparent => Some(k.clone()), _ => None }).collect());
        let mut films: Vec<(String, &'static str, u64, &Picture)> = Vec::new();
        // VP-UX §5.1: the surfaces a Camera View watches (a Virtual camera's picture), whoever owns the wire.
        for sid in self.previews.watched() {
            if let (Some(pic), Some(&g)) = (self.pictures.get(sid), self.gens.get(sid)) { films.push((sid.clone(), crate::preview::SURFACE, g, pic)); }
        }
        let films_on = self.previews.films_on();
        for (sid, src) in doc.sources.iter().filter(|_| films_on) {
            let (p, kind) = match src { Source::Hap(p) => (p, "hap"), Source::Mp4(p, _) => (p, "mp4"), _ => continue };
            if films.iter().any(|f| &f.0 == p) { continue; }
            if let (Some(pic), Some(g)) = (self.pictures.get(sid), self.gens.get(sid)) { films.push((p.clone(), kind, g >> 2, pic)); }
        }
        self.previews.publish(&self.gpu, &films);
    }

    fn publish_projectors(&mut self, doc: &Doc, v: &Value) {
        let Some(shared) = self.outputs.as_ref().map(|o| o.1.clone()) else { return };
        let changed = self.publish_to(&mut shared.lock().unwrap(), doc, v);
        if changed { crate::outputs::notify_published(); }
    }

    /// Has a surface nothing to show, though it has a picture? A composite is drawn, transparent, also when no layer of it is
    /// there (a film that opens, or that failed). A colour right under an `add` layer is only the black that layer's picture
    /// stands on (a host lays it for pictures with holes, and for moved ones): without that picture it is nothing either.
    fn nothing_there(&self, doc: &Doc, sid: &str) -> bool {
        let Some(Source::Comp(spec)) = doc.sources.get(sid) else { return false };
        let there = |l: &String| self.pictures.contains_key(self.comp_sub.get(l).unwrap_or(l));
        !spec.layers.iter().enumerate().any(|(i, (l, _, blend, _, _))| there(l)
            && !(blend == "normal" && matches!(doc.sources.get(l), Some(Source::Shader(_))) && spec.layers.get(i + 1).is_some_and(|(n, _, b, _, _)| b == "add" && !there(n))))
    }

    /// Did anything a window shows change?
    fn publish_to(&mut self, sh: &mut crate::outputs::Shared, doc: &Doc, v: &Value) -> bool {
        // Pictures of surfaces no output shows now: each held its texture for as long as the engine ran. Not at once: the
        // window of the document before may draw once more before it is told of this one.
        let shown = &self.projectors;
        let listed = |k: &str| k.starts_with("venue:") || k.starts_with("vmap:") || shown.iter().any(|p| p.1 == k);
        if !self.proj_gone.is_empty() || self.proj_published.keys().any(|k| !listed(k)) {
            let (now, gone) = (std::time::Instant::now(), &mut self.proj_gone);
            gone.retain(|k, _| !listed(k));
            sh.pictures.retain(|k, _| listed(k) || now.duration_since(*gone.entry(k.clone()).or_insert(now)) < std::time::Duration::from_secs(5));
            self.proj_published.retain(|k, _| sh.pictures.contains_key(k));
            gone.retain(|k, _| sh.pictures.contains_key(k));
        }
        if self.projectors.is_empty() { return false; }
        let pb = v["proj"]["brightness"].as_f64().unwrap_or(1.0);
        let booting = v["proj"]["booting"].as_bool().unwrap_or(false);
        // O2-7: did anything a window shows change? Then the presenters are woken (they wait on it, not on a timer).
        let mut changed = sh.booting != booting;
        sh.booting = booting;
        if std::mem::take(&mut self.pieces_new) { sh.pieces.clear(); sh.masks = self.proj_masks.clone(); }
        let empty: std::collections::HashSet<String> = self.proj_pieces.values().flatten().filter(|p| self.nothing_there(doc, &p.surface)).map(|p| p.surface.clone()).collect();
        if sh.empty != empty { sh.empty = empty; changed = true; }
        // E6f: the surfaces a calibrated output's venue shows — the MAIN-SIZE picture (the app streams the projector
        // window `createImageBitmap(getDrawable(surface))`, never the display-size raster), as `venue:<sid>`.
        for sid in &self.calib_surfaces {
            if let (Some(&g), Some(p)) = (self.gens.get(sid), self.pictures.get(sid)) {
                if self.venue_published.get(sid) != Some(&g) {
                    sh.pictures.insert(format!("venue:{sid}"), (g, Arc::new(Picture { w: p.w, h: p.h, rgba: p.rgba.clone(), mips: p.mips, crop: p.crop, tex: p.tex.clone() })));
                    self.venue_published.insert(sid.clone(), g);
                    changed = true;
                }
            }
        }
        for (id, sid, out) in &self.projectors {
            if let (Some(&g), Some(p)) = (self.gens.get(sid), self.proj_pictures.get(sid).or_else(|| self.pictures.get(sid))) {
                if self.proj_published.get(sid) != Some(&g) {
                    sh.pictures.insert(sid.clone(), (g, Arc::new(Picture { w: p.w, h: p.h, rgba: p.rgba.clone(), mips: p.mips, crop: p.crop, tex: p.tex.clone() })));
                    self.proj_published.insert(sid.clone(), g);
                    changed = true;
                }
            } else if !self.pictures.contains_key(sid) {
                changed |= sh.pictures.remove(sid).is_some(); self.proj_published.remove(sid);
            }
            // Several pieces: the projector's brightness is the machine's; each piece has its surface's own opacity as its
            // light. Published with the settings and under their version, so the two never come apart.
            if let Some(list) = self.proj_pieces.get(id) {
                let mut lights: Vec<f64> = list.iter().map(|p| doc.opacity.get(&p.surface).copied().unwrap_or(1.0) as f64).collect();
                lights.push(pb);
                if self.proj_lights.get(id) != Some(&lights) {
                    self.opts_ver += 1;
                    sh.opts.insert(id.clone(), (self.opts_ver, crate::projector::Opts::from_json(out, pb, 4)));
                    sh.pieces.insert(id.clone(), Arc::new(list.iter().cloned().zip(lights.iter().copied()).collect()));
                    self.proj_lights.insert(id.clone(), lights);
                    changed = true;
                }
                continue;
            }
            // The app draws a projector at projectorBrightness x the surface's own opacity (ProjectorApp).
            let b = pb * doc.opacity.get(sid).copied().unwrap_or(1.0) as f64;
            if self.proj_opts.get(id) != Some(&b) {
                self.proj_opts.insert(id.clone(), b);
                self.opts_ver += 1;
                sh.opts.insert(id.clone(), (self.opts_ver, crate::projector::Opts::from_json(out, b, 4)));
                changed = true;
            }
        }
        changed
    }

    pub fn output(&mut self, v: &Value) {
        let broadcast = v["broadcast"].as_bool().unwrap_or(false);
        self.out_cfg = (v["fps"].as_f64().unwrap_or(44.0), v["keepAlive"].as_bool().unwrap_or(true), v["sync"].as_bool().unwrap_or(false));
        // The core binds its socket for broadcast (or not) when it starts: a change means a new one.
        if self.out.is_some() && broadcast != self.broadcast { if let Some(o) = self.out.take() { o.close(); } }
        self.broadcast = broadcast;
        if let Some(o) = &self.out { o.configure(self.out_cfg.0, self.out_cfg.1, self.out_cfg.2); }
    }

    fn send(&mut self, frame: &[u8]) {
        if self.out.is_none() {
            let o = OutputEngine::start(self.broadcast);
            o.configure(self.out_cfg.0, self.out_cfg.1, self.out_cfg.2);
            self.out = Some(o);
        }
        if let Some(o) = &self.out { o.push_frame(frame); }
        if let Some(h) = &mut self.hold { h.record(frame); }
    }

    /// A new document. Returns (rev, owns, why) — the answer main is waiting for.
    pub fn doc(&mut self, d: &Value) -> (u64, bool, String) {
        let rev = d["rev"].as_u64().unwrap_or(0);
        let was_owning = self.doc.as_ref().is_some_and(|x| x.owns);
        let verdict = self.load(d);
        let (owns, why) = match &verdict { Ok(()) => (true, String::new()), Err(w) => (false, w.clone()) };
        if let Some(doc) = &mut self.doc { doc.owns = owns; }
        if was_owning && !owns {
            // Hand the wire back CLEANLY: an empty frame, so the send thread's keep-alive has nothing to
            // repeat over the app's frames.
            self.send(&0u32.to_le_bytes());
        }
        (rev, owns, why)
    }

    fn load(&mut self, d: &Value) -> Result<(), String> {
        self.launch_at.get_or_insert_with(std::time::Instant::now);
        let rev = d["rev"].as_u64().unwrap_or(0);
        let parse = |k: &str| d[k].clone();
        let lfix: Vec<layout::Fixture> = serde_json::from_value(parse("fixtures")).map_err(|e| format!("fixtures: {e}"))?;
        let surfaces: Vec<layout::Surface> = serde_json::from_value(parse("surfaces")).map_err(|e| format!("surfaces: {e}"))?;
        let pfix: Vec<pack::Fixture> = serde_json::from_value(parse("fixtures")).map_err(|e| format!("fixtures: {e}"))?;
        let controllers: Vec<pack::Controller> = serde_json::from_value(parse("controllers")).unwrap_or_default();
        let defaults: pack::Defaults = serde_json::from_value(parse("defaults")).map_err(|e| format!("defaults: {e}"))?;
        let mut sources = HashMap::new();
        let mut opacity = HashMap::new();
        for s in d["surfaces"].as_array().into_iter().flatten() {
            let id = s["id"].as_str().unwrap_or_default().to_string();
            if let Some(o) = s["content"]["opacity"].as_f64() { opacity.insert(id.clone(), o as f32); }
            let src = &d["sources"][&id];
            // VP3-2: the CONTENT says it (`VP_CAMERA`), whatever kind the host's source table gives — the world is drawn
            // here or nowhere (the browser path has no tracker), so the engine never defers it to an `unsupported`.
            let c = &s["content"];
            let vp = (c["type"] == "VP_CAMERA" || src["kind"] == "vpCamera").then(|| VpSpec {
                cam: c["vpCameraId"].as_str().or(src["vpCameraId"].as_str()).unwrap_or_default().to_string(),
                world: if c["world"].is_object() { c["world"].clone() } else { src["world"].clone() },
                w: src["w"].as_u64().or(c["w"].as_u64()).unwrap_or(0).min(4096) as u32,
                h: src["h"].as_u64().or(c["h"].as_u64()).unwrap_or(0).min(4096) as u32,
                full: c["look"].as_str().or(src["look"].as_str()) == Some("full"),
                world3d: if c["world3d"].is_object() { c["world3d"].clone() } else { src["world3d"].clone() },
                stops: c["vpExposure"].as_f64().filter(|x| x.is_finite()).unwrap_or(0.0).clamp(-8.0, 8.0) as f32,
            });
            // VP-K K1: the camera's picture (a DeckLink, a recorded plate, the test pattern) — the CONTENT says it, as for
            // VP_CAMERA: only the engine can read a DeckLink, so this surface is never the app's to draw.
            let plate = (c["type"] == "VP_SDI").then(|| crate::plate::Spec::from_json(&c["sdi"]));
            // VP-K K2: a Key — another surface keyed over a third, drawn here from their pictures.
            let key = (c["type"] == "VP_KEY").then(|| KeySpec {
                plate: c["key"]["plate"].as_str().unwrap_or_default().to_string(),
                background: c["key"]["background"].as_str().unwrap_or_default().to_string(),
                settings: crate::keyer::Settings::from_json(&c["key"]),
                learn: LearnSpec {
                    camera: c["key"]["camera"].as_str().unwrap_or_default().to_string(),
                    screens: if c["key"]["screens"].is_object() { c["key"]["screens"].clone() } else { Value::Null },
                    on: c["key"]["learn"].as_bool().unwrap_or(false),
                    clear: c["key"]["clear"].as_u64().unwrap_or(0),
                    file: c["key"]["learnFile"].as_str().unwrap_or_default().to_string(),
                    uid: c["key"]["uid"].as_str().unwrap_or_default().to_string(),
                },
            });
            let source = if let Some(k) = key { Source::Key(k) } else if let Some(p) = plate { Source::Plate(p) } else if let Some(vp) = vp { Source::VpCamera(vp) } else { match src["kind"].as_str().unwrap_or("none") {
                "image" => Source::Image(src["path"].as_str().unwrap_or_default().to_string()),
                "effect" => Source::Effect(Params::from_json(&s["content"])),
                "hap" => Source::Hap(src["path"].as_str().unwrap_or_default().to_string()),
                "spout" => Source::Spout(src["name"].as_str().unwrap_or_default().to_string()),
                "ndi" => Source::Ndi(src["name"].as_str().unwrap_or_default().to_string()),
                "mp4" => Source::Mp4(src["path"].as_str().unwrap_or_default().to_string(), src["durUs"].as_f64().unwrap_or(0.0).round() as i64),
                "camera" => Source::Camera(CamSpec {
                    label: src["label"].as_str().unwrap_or_default().to_string(),
                    app: crate::yuv::Space { bt709: src["bt709"].as_bool().unwrap_or(false), full_range: src["fullRange"].as_bool().unwrap_or(false) },
                    twins: src["twins"].as_bool().unwrap_or(false),
                }),
                "shader" => Source::Shader(crate::shader::Spec::from_json(src)),
                "raster" => Source::Raster,
                "comp" => Source::Comp(CompSpec {
                    w: src["w"].as_u64().unwrap_or(0) as u32, h: src["h"].as_u64().unwrap_or(0) as u32, single: src["single"].as_bool().unwrap_or(false),
                    layers: src["layers"].as_array().into_iter().flatten().map(|l| (l["key"].as_str().unwrap_or_default().to_string(), l["opacity"].as_f64().unwrap_or(1.0) as f32, l["blend"].as_str().unwrap_or("normal").to_string(), crate::eval::ClipTime::from_json(&l["clip"]), crate::eval::Track::from_json(l))).collect(),
                }),
                "blobs" => Source::Blobs(src["w"].as_u64().unwrap_or(1920).clamp(2, 4096) as u32, src["h"].as_u64().unwrap_or(1024).clamp(2, 4096) as u32),
                // E6f: a rectangle of ANOTHER surface's picture (x, y, w, h of it, 0..1) — drawn after every other source.
                "slice" => Source::Slice(src["of"].as_str().unwrap_or_default().to_string(), [src["rect"]["x"].as_f64().unwrap_or(0.0), src["rect"]["y"].as_f64().unwrap_or(0.0), src["rect"]["w"].as_f64().unwrap_or(1.0), src["rect"]["h"].as_f64().unwrap_or(1.0)]),
                "none" => Source::None,
                _ => Source::None,
            } };
            sources.insert(id, source);
        }
        // E3a: a composite's tracks — hidden sources `layer:<id>`, sampled by no fixture, drawn only to be
        // composited. Same kinds as a surface's; an effect clip carries its own content.
        for (key, src) in d["sources"].as_object().into_iter().flatten() {
            if !key.starts_with("layer:") && !key.starts_with("clip:") { continue; }   // E3k: a next clip is `clip:<id>`
            let source = match src["kind"].as_str().unwrap_or("none") {
                "image" => Source::Image(src["path"].as_str().unwrap_or_default().to_string()),
                "effect" => Source::Effect(Params::from_json(&src["content"])),
                "shader" => Source::Shader(crate::shader::Spec::from_json(src)),
                "raster" => Source::Raster,
                // E3b: a track's video clip — the same sources as a surface's, keyed by the track.
                "hap" => Source::Hap(src["path"].as_str().unwrap_or_default().to_string()),
                "mp4" => Source::Mp4(src["path"].as_str().unwrap_or_default().to_string(), src["durUs"].as_f64().unwrap_or(0.0).round() as i64),
                "spout" if d["filmReady"].as_bool() == Some(true) => Source::Spout(src["name"].as_str().unwrap_or_default().to_string()),
                "ndi" if d["filmReady"].as_bool() == Some(true) => Source::Ndi(src["name"].as_str().unwrap_or_default().to_string()),
                "scene" if d["filmReady"].as_bool() == Some(true) => Source::Scene(src["name"].as_str().unwrap_or_default().to_string()),
                _ => Source::None,
            };
            // E3k: an MP4 the app has decoded no frame of — the engine judges its colour space itself.
            if src["judge"] == "engine" { self.judge.insert(key.clone()); } else { self.judge.remove(key); }
            sources.insert(key.clone(), source);
        }
        // What each surface's source resolved to, once per change (diagnostic: which kinds the engine was given).
        let kinds: Vec<String> = d["surfaces"].as_array().into_iter().flatten().map(|s| { let id = s["id"].as_str().unwrap_or_default(); let k = &d["sources"][id]; format!("{}={}{}", s["name"].as_str().unwrap_or(id), k["kind"].as_str().unwrap_or("?"), k["why"].as_str().map(|w| format!(" ({w})")).unwrap_or_default()) }).collect();
        let summary = kinds.join(", ");
        if summary != self.sources_summary { eprintln!("artlux-engine: sources: {summary}"); self.sources_summary = summary; }
        let pack_plan = pack::PackPlan::new(&pfix, &controllers, &defaults);
        let mut doc = Doc { rev, lfix, surfaces, pfix, lut: pack::gamma_lut(d["gamma"].as_f64().unwrap_or(1.0)),
            port: d["port"].as_u64().unwrap_or(6454) as u16, sources, base_opacity: opacity.clone(), opacity, owns: false, lights: Vec::new(), pack_plan };
        self.load_lanes(&d["lanes"]);
        let show = crate::light::Show::from_json(&d["lighting"]);
        if !show.is_empty() && self.show.is_empty() { eprintln!("artlux-engine: lighting: the light show is evaluated by the engine and checked against the app's"); }
        self.show = show;
        let light_ids: Vec<&str> = d["lights"].as_array().into_iter().flatten().filter_map(|v| v.as_str()).collect();
        doc.lights = doc.pfix.iter().enumerate().filter(|(_, f)| light_ids.contains(&f.id.as_str())).map(|(i, _)| i).collect();
        for &i in &doc.lights { doc.pfix[i].light = true; }
        if d["filmReady"].as_bool() == Some(true) {
            for &i in &doc.lights { let a = doc.lfix[i].surface_id.is_string() && layout::has_rgb(&doc.lfix[i]); doc.lfix[i].alpha = a; doc.pfix[i].alpha = a; }
        }
        // E3f: the lights' profiles, and the light fixtures themselves, for the byte solve.
        let had_rig = self.rig.is_some();
        self.rig = d.get("profiles").filter(|p| p.is_object()).map(crate::lightpack::Rig::from_json);
        if self.rig.is_some() && !had_rig && !light_ids.is_empty() { eprintln!("artlux-engine: light bytes: every light's DMX is solved by the engine and checked against the app's"); }
        self.light_fix = d["fixtures"].as_array().into_iter().flatten().filter(|f| f["id"].as_str().is_some_and(|id| light_ids.contains(&id))).map(|f| (f["id"].as_str().unwrap_or_default().to_string(), f.clone())).collect();
        // A surface whose SOURCE changed (another file, another kind) starts from nothing: its picture and
        // generation belong to the old source.
        //
        // EXCEPT A FILM REPLACED BY A FILM: it keeps the outgoing picture until the incoming film delivers one
        // (`held`). A scene recall swaps every surface's file at the START of its fade, and the new film takes
        // 0.1–1.5 s to give a frame — every universe it fed went BLACK for that long, on every entry
        // (test:video-states, 2026-12-18). Only the GENERATION goes: it is a frame number the new file can
        // share, and dropping it is what makes the next tick ask the new film for its picture. The app holds
        // the same way (contentSource `held`), so the two still agree on the wire.
        if let Some(old) = &self.doc {
            for (k, src) in &doc.sources {
                // A shader whose SIZE alone changed (a surface being dragged) keeps its picture and history.
                let same_shader = matches!((old.sources.get(k), src), (Some(Source::Shader(a)), Source::Shader(b)) if a.source == b.source && a.inputs == b.inputs && a.last_frame == b.last_frame);
                if old.sources.get(k) != Some(src) && !same_shader && !matches!((old.sources.get(k), src), (Some(Source::Effect(_)), Source::Effect(_))) {
                    if is_film(old.sources.get(k)) && is_film(Some(src)) && self.pictures.contains_key(k) { self.held.insert(k.clone(), std::time::Instant::now()); }
                    else { self.pictures.remove(k); self.held.remove(k); }
                    self.gens.remove(k);
                }
            }
        }
        self.say_films = d["filmReady"].as_bool().unwrap_or(false);
        if self.say_films {
            // Beside the drawing, as they came: a Spout receiver owns a D3D11 device.
            #[cfg(windows)]
            for k in self.spouts.iter().filter(|(k, (n, _))| !matches!(doc.sources.get(*k), Some(Source::Spout(m)) if m == n)).map(|(k, _)| k.clone()).collect::<Vec<_>>() {
                if let Some(s) = self.spouts.remove(&k) { crate::filmgate::close(s); }
            }
            self.feeds.keep(|k, n| matches!(doc.sources.get(k), Some(Source::Spout(m) | Source::Ndi(m)) if m == n));
        }
        #[cfg(windows)]
        self.spouts.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Spout(_))));
        #[cfg(feature = "ndi")]
        self.ndis.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Ndi(_))));
        // VP-K K1: an input whose surface is gone, or now asks for another input, is closed (its thread stops).
        self.plates.retain(|k, (p, _)| matches!(doc.sources.get(k), Some(Source::Plate(s)) if *s == p.spec));
        self.keyers.retain(|k, _| { let keep = matches!(doc.sources.get(k), Some(Source::Key(_))); if !keep { crate::learn::set_assist(k, None); } keep });
        self.key_masks.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Key(s)) if s.settings.assist));
        #[cfg(windows)]
        self.assists.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Key(s)) if s.settings.assist));
        self.learns.retain(|k, _| { let keep = matches!(doc.sources.get(k), Some(Source::Key(s)) if !s.learn.camera.is_empty()); if !keep { crate::learn::forget(k); } keep });
        // E3k: THE DECODER THAT DECODED A NEXT CLIP AHEAD IS HANDED TO ITS TRACK. When the app crosses the cut its
        // document names that clip's file under the track (`layer:<id>`), and the `clip:<id>` key is gone; without
        // this the retain below would close the warm decoder and the track would open a cold one at the cut.
        #[cfg(windows)]
        {
            let wanted: Vec<(String, String)> = doc.sources.iter().filter_map(|(k, s)| match s {
                Source::Mp4(p, _) if self.mp4s.get(k).is_none_or(|(q, _)| q != p) => Some((k.clone(), p.clone())),
                _ => None,
            }).collect();
            for (k, p) in wanted {
                // A next clip still OPENING at its cut goes to the surface too (film_ready), not opened a second time.
                if !self.mp4s.iter().any(|(f, (q, _))| f.starts_with("clip:") && *q == p && !doc.sources.contains_key(f.as_str())) {
                    if let Some(f) = self.mp4_opening.iter().find(|(f, (q, _, _))| f.starts_with("clip:") && *q == p && !doc.sources.contains_key(f.as_str())).map(|(f, _)| f.clone()) {
                        let o = self.mp4_opening.remove(&f).unwrap();
                        if let Some(old) = self.mp4_opening.insert(k.clone(), o) { crate::filmgate::close(old); }
                        continue;
                    }
                }
                let from = self.mp4s.iter().find(|(f, (q, _))| f.starts_with("clip:") && *q == p && !doc.sources.contains_key(*f)).map(|(f, _)| f.clone());
                if let Some(from) = from {
                    let e = self.mp4s.remove(&from).unwrap();
                    self.mp4s.insert(k.clone(), e);
                    // …with the frame it decoded: the picture and its generation are that file's.
                    if let Some(pic) = self.pictures.remove(&from) { self.pictures.insert(k.clone(), pic); }
                    if let Some(g) = self.gens.remove(&from) { self.gens.insert(k.clone(), g); }
                    self.handovers += 1;
                    if self.handovers <= 20 { eprintln!("artlux-engine: clock: {from}'s decoder handed to {k} at the cut ({} so far)", self.handovers); }
                }
            }
        }
        // A key whose FILE changed (a track cutting to another clip) must not keep the old file's frame: its
        // generation is a frame number, which the new file can share.
        for (k, s) in &doc.sources {
            let p = match s { Source::Hap(p) | Source::Mp4(p, _) | Source::Image(p) => p, _ => continue };
            #[cfg(windows)]
            let handed = self.mp4s.get(k).is_some_and(|(q, _)| q == p);   // a decoder handed over at the cut brought its frame
            #[cfg(not(windows))]
            let handed = false;
            // (A film replaced by a film keeps its picture — `held`, above — and loses only the generation.)
            if self.src_paths.get(k).is_some_and(|q| q != p) && !handed { self.gens.remove(k); if !self.held.contains_key(k) { self.pictures.remove(k); } }
            self.src_paths.insert(k.clone(), p.clone());
        }
        self.src_paths.retain(|k, _| doc.sources.contains_key(k));
        self.clip_bad.retain(|k| doc.sources.contains_key(k));
        self.haps.retain(|k, h| matches!(doc.sources.get(k), Some(Source::Hap(q)) if q == &h.path));
        self.hap_pics.retain(|k, _| doc.sources.values().any(|s| matches!(s, Source::Hap(q) if &crate::preroll::key(q) == k)));
        #[cfg(windows)]
        self.mp4s.retain(|k, (p, _)| matches!(doc.sources.get(k), Some(Source::Mp4(q, _)) if q == p));
        self.films_said.retain(|k, p| matches!(doc.sources.get(k), Some(Source::Mp4(q, _)) if q == p));
        if !self.say_films { self.films_failed.clear(); }
        self.films_failed.retain(|k, f| matches!(doc.sources.get(k), Some(Source::Mp4(q, _)) if *q == f.path));
        self.films_broken.retain(|k, f| self.say_films && matches!(doc.sources.get(k), Some(Source::Mp4(q, _)) if *q == f.path));
        #[cfg(windows)]
        { // One nobody wants any more may have its decoder in the channel already: never dropped here (filmgate.rs).
          let gone: Vec<String> = self.mp4_opening.iter().filter(|(k, (p, _, _))| !matches!(doc.sources.get(*k), Some(Source::Mp4(q, _)) if q == p)).map(|(k, _)| k.clone()).collect();
          for k in gone { if let Some(o) = self.mp4_opening.remove(&k) { crate::filmgate::close(o); } }
          self.preroll_wait.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Mp4(..)))); }
        #[cfg(windows)]
        self.cams.retain(|k, (l, _, _)| matches!(doc.sources.get(k), Some(Source::Camera(c)) if &c.label == l));
        self.pending_cams.retain(|k, l| matches!(doc.sources.get(k), Some(Source::Camera(c)) if &c.label == l));
        // Keep the effects' state (Fire's heat) across documents for surfaces that are still effects.
        self.effects.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Effect(_))));
        // UX6: kept while its CAMERA holds — a new world is re-based in place at the tick (vpworld.rs `rebase`), so its
        // loaded files survive a world switch.
        self.vp_worlds.retain(|k, r| matches!(doc.sources.get(k), Some(Source::VpCamera(v)) if !v.full && r.camera() == v.cam));
        self.vp_building.retain(|k, (c, w, _)| matches!(doc.sources.get(k), Some(Source::VpCamera(v)) if !v.full && &v.cam == c && &v.world == w));
        self.vp_full.retain(|k, r| matches!(doc.sources.get(k), Some(Source::VpCamera(v)) if v.full && { let (w, h) = vp_size(v); r.fits(&v.cam, w, h) }));
        self.vp_raw.retain(|k, _| matches!(doc.sources.get(k), Some(Source::VpCamera(_))));
        self.shaders.retain(|k, r| matches!(doc.sources.get(k.trim_end_matches("@proj")), Some(Source::Shader(s)) if r.fits(s)));
        self.proj_pictures.retain(|k, _| matches!(doc.sources.get(k), Some(Source::Shader(_) | Source::Raster)));
        self.rasters.retain(|k, _| matches!(doc.sources.get(k.trim_end_matches("@proj")), Some(Source::Raster)) || !doc.sources.contains_key(k.trim_end_matches("@proj")));
        let ids: Vec<String> = doc.sources.keys().cloned().collect();
        self.cache.retain(&|k| ids.iter().any(|i| i == k));
        self.pictures.retain(|k, _| ids.iter().any(|i| i == k));
        self.held.retain(|k, _| self.pictures.contains_key(k));
        // A document's image may be loaded by the verdict; one that nobody shows any more is let go here, never a source's own.
        // Only for a host that asks (`filmReady`): it runs all day through ever new pictures, 4K ones at 33 MB of memory and
        // 44 MB of the GPU's. ArtLux Show keeps all it has shown: its cues come back without a wait.
        if self.say_films {
            let shown: std::collections::HashSet<&str> = doc.sources.values().filter_map(|s| match s { Source::Image(p) => Some(p.as_str()), _ => None }).collect();
            for p in let_go(&mut self.idle_images, self.images.keys(), |p| shown.contains(p)) { self.images.remove(&p); }
            for k in let_go(&mut self.idle_tex, self.comp_tex.keys(), |k| doc.sources.contains_key(k)) { self.comp_tex.remove(&k); }
        }
        let verdict = self.verdict(d, &mut doc);
        #[cfg(windows)]
        self.prerolls_for(&d["preroll"]);   // AFTER the verdict: it adopts first (the switching document names the NEXT films)
        self.doc = Some(doc);
        verdict
    }

    /// Within the launch window (`launch_at`): a film opened now is not waited for until its first frame is ready.
    /// coast.rs: may the render thread draw ticks of its own while the app's pause? Not during a bake (it owns the clock),
    /// not before a document.
    pub fn can_coast(&self) -> bool { self.bake.is_none() && self.doc.is_some() }
    /// coast.rs: films stand while the host's page does. A host that follows each film by name (`filmReady`) says their
    /// times itself with every image; the other one has a clock that runs on, and its films run on with it.
    pub fn films_wait(&self) -> bool { self.say_films }

    /// `outputFront`: after the document that opened the output, in the order the host sent them.
    pub fn output_front(&self, m: &Value) {
        if let (Some((proxy, _)), Some(id)) = (&self.outputs, m["id"].as_str()) { let _ = proxy.send_event(crate::outputs::Cmd::Front(id.to_string())); }
    }

    fn launching(&self) -> bool { self.launch_at.is_none_or(|t| t.elapsed() < LAUNCH) }

    /// E6j: the document's `preroll` list — a worker per film not open or pre-rolled yet; a pre-roll no longer listed is
    /// dropped once its predicted cut is 15 s past (or at once, if it had no predicted time).
    #[cfg(windows)]
    fn prerolls_for(&mut self, list: &Value) {
        let want: Vec<(String, String, Option<i64>)> = list.as_array().into_iter().flatten()
            .filter_map(|e| e["path"].as_str().map(|p| (crate::preroll::key(p), p.to_string(), e["at"].as_i64()))).collect();
        let open: std::collections::HashSet<String> = self.mp4s.values().map(|(p, _)| crate::preroll::key(p)).collect();
        let clk = crate::preroll::CLOCK.load(std::sync::atomic::Ordering::Relaxed);
        self.prerolls.retain(|k, p| want.iter().any(|w| &w.0 == k) || p.at.is_some_and(|a| clk != i64::MIN && clk < a + 15_000_000));
        for (k, path, at) in want {
            if open.contains(&k) || self.prerolls.contains_key(&k) { continue; }
            self.prerolls.insert(k, crate::preroll::Preroll::start(self.gpu.clone(), path, at));
        }
    }

    /// E6j: a pre-rolled decoder for `path`, if one was made — waiting up to 2 s for a worker still opening it.
    #[cfg(windows)]
    fn adopt_preroll(&mut self, path: &str, sid: &str) -> Option<crate::mf::Mp4In> {
        let pr = self.prerolls.remove(&crate::preroll::key(path))?;
        let at = std::time::Instant::now();
        let rx = pr.take(std::time::Duration::from_secs(2));
        eprintln!("artlux-engine: preroll: '{sid}' {} {path}{}", if rx.is_some() { "adopted" } else { "could not adopt" }, if rx.is_some() { format!(" (waited {:.1} ms)", at.elapsed().as_secs_f64() * 1e3) } else { String::new() });
        rx
    }

    /// 2026-12-21: a decoder for `path` on surface `sid`, WITHOUT BLOCKING the render thread — the settled pre-roll of
    /// this film (adopted: `true`), else the answer of a thread opening it (started on the first call). None: not yet —
    /// ask again next tick. A pre-roll that has not settled is waited for across ticks (2 s, adopt_preroll's limit) and
    /// then dropped for an open of its own. (Measured: Media Foundation's open, ~60 ms, was the longest tick of a show's
    /// start; adopt_preroll's wait could hold every output for up to 2 s.)
    #[cfg(windows)]
    fn film_ready(&mut self, sid: &str, path: &str, ahead: bool) -> Option<(Result<crate::mf::Mp4In, String>, bool)> {
        if !ahead {
            let k = crate::preroll::key(path);
            if let Some(settled) = self.prerolls.get(&k).map(|p| p.settled()) {
                let since = *self.preroll_wait.entry(sid.to_string()).or_insert_with(std::time::Instant::now);
                if !settled && since.elapsed() < std::time::Duration::from_secs(2) { return None; }
                let pr = self.prerolls.remove(&k).unwrap();
                self.preroll_wait.remove(sid);
                let rx = if settled { pr.take(std::time::Duration::ZERO) } else { None };
                eprintln!("artlux-engine: preroll: '{sid}' {} {path}{}", if rx.is_some() { "adopted" } else { "could not adopt" }, if rx.is_some() { format!(" (waited {:.1} ms)", since.elapsed().as_secs_f64() * 1e3) } else { String::new() });
                if let Some(rx) = rx { return Some((Ok(rx), true)); }
            }
        }
        if let Some((p, _, at)) = self.mp4_opening.get(sid) {
            // An open that never returns: given up for now, as a decoder that never gives a picture is.
            if p == path && self.say_films && at.elapsed() > crate::filmgate::STUCK {
                if let Some(o) = self.mp4_opening.remove(sid) { crate::filmgate::close(o); }
                return Some((Err(format!("it was not open after {} s", crate::filmgate::STUCK.as_secs())), false));
            }
        }
        if let Some((p, rx, _)) = self.mp4_opening.get(sid) {
            if p == path {
                return match rx.try_recv() {
                    Ok(r) => { self.mp4_opening.remove(sid); Some((r.map(|m| m.0), false)) }
                    Err(std::sync::mpsc::TryRecvError::Empty) => None,
                    Err(std::sync::mpsc::TryRecvError::Disconnected) => { self.mp4_opening.remove(sid); Some((Err("its opener stopped".into()), false)) }
                };
            }
        }
        // A host that asks for `filmReady` names as many as it likes, each beside the drawing: they take turns.
        if self.say_films && !self.film_line.turn(sid) { return None; }
        let one = crate::filmgate::Opening::start();
        let (tx, rx) = std::sync::mpsc::channel();
        let (gpu, p) = (self.gpu.clone(), path.to_string());
        let spawned = std::thread::Builder::new().name(format!("mp4open:{sid}")).spawn(move || {
            let at = std::time::Instant::now();
            let r = crate::mf::Mp4In::open_with(&p, Some(&gpu)).map(crate::preroll::Moved);
            if at.elapsed() > std::time::Duration::from_millis(250) { eprintln!("artlux-engine: mp4: opening {p} took {:.0} ms (off the render thread)", at.elapsed().as_secs_f64() * 1e3); }
            if let Err(unwanted) = tx.send(r) { crate::filmgate::close(unwanted.0); }
            drop(one);
        });
        if spawned.is_err() { return Some((crate::prof::time("open.mp4", || crate::mf::Mp4In::open_with(path, Some(&self.gpu))), false)); }
        if let Some(old) = self.mp4_opening.insert(sid.to_string(), (path.to_string(), rx, std::time::Instant::now())) { crate::filmgate::close(old); }
        None
    }

    /// A live source for a host that asks to be told (runtime header, feeds.rs): its picture of now, or an empty layer.
    fn live(&mut self, sid: &str, name: &str, ndi: bool) {
        let now = std::time::Instant::now();
        let got = if ndi { self.live_ndi(sid, name) } else { self.live_spout(sid, name, now) };
        match got {
            Ok(true) => self.feeds.there(sid, name),
            Ok(false) => { self.pictures.remove(sid); self.gens.remove(sid); self.feeds.absent(sid, name, "", now); }
            Err(why) => { self.pictures.remove(sid); self.gens.remove(sid); self.feeds.absent(sid, name, &why, now); }
        }
    }

    #[cfg(windows)]
    fn live_spout(&mut self, sid: &str, name: &str, now: std::time::Instant) -> Result<bool, String> {
        if self.feeds.waits(sid, now) { return Ok(false); }
        if self.spouts.get(sid).is_none_or(|(n, _)| n != name) {
            let Some(rx) = self.feeds.spout(sid, name) else { return Ok(false) };
            if let Some(old) = self.spouts.insert(sid.to_string(), (name.to_string(), rx?)) { crate::filmgate::close(old); }
        }
        let Some((_, rx)) = self.spouts.get_mut(sid) else { return Ok(false) };
        match rx.frame(&self.gpu) {
            Ok(Some(pic)) => { self.pictures.insert(sid.to_string(), pic); self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 3); Ok(true) }
            Ok(None) => {
                // It was there: a new receiver is made. Making one takes names of the dead off Spout's list (its constructor
                // does), so that a sender that died finds its name free when it starts again.
                if self.pictures.contains_key(sid) { if let Some(s) = self.spouts.remove(sid) { crate::filmgate::close(s); } }
                self.feeds.rest(sid, name, now);
                Ok(false)
            }
            Err(e) => { if let Some(s) = self.spouts.remove(sid) { crate::filmgate::close(s); } Err(e) }
        }
    }
    #[cfg(not(windows))]
    fn live_spout(&mut self, _sid: &str, _name: &str, _now: std::time::Instant) -> Result<bool, String> { Err("Spout is only on Windows".into()) }

    #[cfg(feature = "ndi")]
    fn live_ndi(&mut self, sid: &str, name: &str) -> Result<bool, String> {
        if self.ndis.get(sid).is_none_or(|(n, _)| n.name != name) { self.ndis.insert(sid.to_string(), (crate::ndi::NdiIn::watched(name), 0)); }
        let (rx, last) = self.ndis.get_mut(sid).unwrap();
        if rx.no_runtime() { return Err("the NDI runtime is not installed on this machine".into()); }
        // Between two frames of a sender the last one stands; when it is gone, nothing does.
        if rx.lost() { return Ok(false); }
        if let Some((w, h, rgba, seq)) = rx.frame(None) {
            *last = seq;
            self.pictures.insert(sid.to_string(), Picture::opaque(w, h, rgba));
            self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 2);
        }
        Ok(self.pictures.contains_key(sid))
    }
    #[cfg(not(feature = "ndi"))]
    fn live_ndi(&mut self, _sid: &str, _name: &str) -> Result<bool, String> { Err("this engine was built without NDI".into()) }

    /// `filmFailed`: said once, and that film tried again later, or when its file is another one (runtime header).
    #[cfg(windows)]
    fn film_failed(&mut self, sid: &str, path: &str, text: &str) {
        let text = text.strip_prefix(path).map_or(text, |t| t.trim_start_matches([':', ' ']));   // the event names it already
        let (now, stamp) = (std::time::Instant::now(), file_stamp(path));
        let before = self.films_failed.get(sid).filter(|f| f.path == path && f.stamp == stamp).map(|f| f.tries);
        let tries = before.map_or(0, |n| n + 1);
        let again = (!crate::filmgate::about_the_file(text)).then(|| now + crate::filmgate::again_in(tries));
        self.mp4s.remove(sid); self.pictures.remove(sid); self.held.remove(sid); self.gens.remove(sid);
        self.films_failed.insert(sid.to_string(), GivenUp { path: path.to_string(), stamp, looked: now, tries, again });
        if before.is_some() { return; }
        eprintln!("artlux-engine: mp4: '{sid}' {path} given up{}: {text}", if again.is_some() { " for now, tried again later" } else { "" });
        say(&serde_json::json!({ "type": "filmFailed", "key": sid, "path": path, "text": text }));
    }

    /// A film that breaks after its first picture (a host with `filmReady`): that picture stays, and it is opened again after
    /// a while, longer each time. At once, as for ArtLux Show, a damaged film was opened in every tick, with a line each.
    #[cfg(windows)]
    fn film_broke(&mut self, sid: &str, path: &str, text: &str) {
        let now = std::time::Instant::now();
        self.mp4s.remove(sid);
        let b = self.films_broken.entry(sid.to_string()).or_insert_with(|| {
            eprintln!("artlux-engine: mp4: '{sid}' {text} — its last picture stays, and it is opened again after a while ({path})");
            Broken { path: path.to_string(), tries: 0, until: now }
        });
        // It played on for a while since (longer than an open may hang): another place, not the same trouble again.
        if now.saturating_duration_since(b.until) > 2 * crate::filmgate::STUCK { b.tries = 0; }
        b.until = now + crate::filmgate::reopen_in(b.tries);
        b.tries += 1;
    }

    /// O4-3: `read_frame(p, 0)`'s verdict, decided once per file version (size + mtime) — the same error text.
    fn hap_check(&mut self, p: &str) -> Result<(), String> {
        let key = std::fs::metadata(p).ok().map(|m| (m.len(), m.modified().ok()));
        if let Some((k, r)) = self.hap_checked.get(p) { if *k == key { return r.clone(); } }
        let r = crate::hapimport::read_frame(p, 0).map(|_| ());
        self.hap_checked.insert(p.to_string(), (key, r.clone()));
        r
    }

    /// Can the engine draw EVERYTHING this document samples? The host's per-surface answer, plus the
    /// fixtures (a light's channels are the host's precedence stack — not sent yet, E1f-2).
    fn verdict(&mut self, d: &Value, doc: &mut Doc) -> Result<(), String> {
        if !d["outputEnabled"].as_bool().unwrap_or(false) { return Err("output is off".into()); }
        // E1f-2: lights are DRIVEN — their bytes come in each tick. Which fixtures are lights is the host's
        // call (services/fixtureKind.ts), sent as `lights`; the engine never infers it from a profileId.
        let mut sampled: Vec<String> = layout::surface_order(&doc.lfix, &doc.surfaces);
        // E6f: a slice draws its SOURCE surface — which must pass the same verdict, fixture or not.
        for sid in sampled.clone() {
            if let Some(of) = d["sources"][&sid]["of"].as_str().filter(|_| d["sources"][&sid]["kind"] == "slice") {
                if !sampled.iter().any(|x| x == of) { sampled.push(of.to_string()); }
            }
        }
        for sid in &sampled {
            let src = &d["sources"][sid];
            // VP3-2: a world the engine cannot read, or no tracker in this process, is the only refusal — a camera
            // with no pose yet is drawn from its rest pose (vpworld.rs), never a reason to give the wire back.
            // VP-K K1: a camera input is always the engine's (only it can read a DeckLink). An input that cannot run — no
            // card, no signal, no file — draws black and says why in its status line; it never hands the show back.
            if let Some(Source::Plate(_) | Source::Key(_)) = doc.sources.get(sid) { continue; }
            if let Some(Source::VpCamera(vp)) = doc.sources.get(sid) {
                if crate::trackin::global().is_none() { return Err(format!("surface '{}': virtual camera: no camera tracking in this engine", name_of(d, sid))); }
                if vp.cam.is_empty() { return Err(format!("surface '{}': virtual camera: no camera chosen", name_of(d, sid))); }
                // VP3-4: the full look draws `world3d` (view3d Scene::parse reads any object; files that fail to load
                // just draw less, as in the 3D window).
                if vp.full {
                    if !vp.world3d.is_object() { return Err(format!("surface '{}': virtual camera: the full look was asked for with no world3d", name_of(d, sid))); }
                    continue;
                }
                if !vp.world.is_object() { return Err(format!("surface '{}': virtual camera: no world sent", name_of(d, sid))); }
                if crate::vpworld::VpWorld::parse(&vp.world).is_none() { return Err(format!("surface '{}': virtual camera: its world is not one the engine can draw", name_of(d, sid))); }
                continue;
            }
            match src["kind"].as_str() {
                Some("image") | Some("effect") | Some("hap") | Some("spout") | Some("none") | Some("raster") | Some("blobs") | Some("slice") => {}
                // E3a: every track of the composite must be a kind the engine draws; stills are loaded here.
                Some("comp") => {
                    for l in src["layers"].as_array().into_iter().flatten() {
                        let key = l["key"].as_str().unwrap_or_default();
                        let ks = &d["sources"][key];
                        match ks["kind"].as_str() {
                            Some("image") => {
                                let p = ks["path"].as_str().unwrap_or_default().to_string();
                                if !self.images.contains_key(&p) {
                                    let pic = compose::load_image(std::path::Path::new(&p)).map_err(|e| format!("surface '{}': timeline clip: {e}", name_of(d, sid)))?;
                                    self.images.insert(p, Arc::new(pic));
                                }
                            }
                            Some("effect") | Some("raster") | Some("none") => {}
                            // E3b: a track's video — HAP read once to prove the file, an MP4 decoder opened per
                            // TRACK (as per surface), so a file the engine cannot read leaves the show to the app.
                            Some("hap") => {
                                let p = ks["path"].as_str().unwrap_or_default();
                                self.hap_check(p).map_err(|e| format!("surface '{}': timeline HAP clip: {e}", name_of(d, sid)))?;
                            }
                            Some("mp4") => {
                                #[cfg(windows)]
                                {
                                    let Some(Source::Mp4(p, _)) = doc.sources.get(key) else { unreachable!() };
                                    // Not for a host that asked for `filmReady`: it waits for the film, so nothing has to be known
                                    // now, and an open here would hold every output (~60 ms) and one bad file the whole wire.
                                    if !self.say_films && self.mp4s.get(key).is_none_or(|(q, _)| q != p) {
                                        let rx = crate::prof::time("open.mp4", || crate::mf::Mp4In::open_with(p, Some(&self.gpu))).map_err(|e| format!("surface '{}': timeline MP4 clip: {e}", name_of(d, sid)))?;
                                        if let Some(why) = &rx.software_why { eprintln!("artlux-engine: timeline track {key}: MP4 decoded in software ({why})"); }
                                        self.mp4s.insert(key.to_string(), (p.clone(), crate::mp4worker::Mp4Worker::start(self.gpu.clone(), rx, key, self.launching())));
                                    }
                                }
                                #[cfg(not(windows))]
                                return Err(format!("surface '{}': the engine decodes MP4 on Windows only so far", name_of(d, sid)));
                            }
                            Some("shader") => {
                                let Some(Source::Shader(spec)) = doc.sources.get(key) else { unreachable!() };
                                if self.shaders.get(key).is_none_or(|r| !r.fits(spec)) {
                                    let r = crate::shader::Runner::new(&self.gpu, spec).map_err(|e| format!("surface '{}': timeline shader clip: {}", name_of(d, sid), e.lines().next().unwrap_or("")))?;
                                    self.shaders.insert(key.to_string(), r);
                                }
                            }
                            // A feed that is not there is an empty layer (feeds.rs), never a reason to give up the wire.
                            Some("spout" | "ndi" | "scene") if self.say_films => {}
                            k => return Err(format!("surface '{}': a timeline clip the engine does not draw ({})", name_of(d, sid), k.unwrap_or("?"))),
                        }
                    }
                }
                // E2: compiled HERE, so a text naga cannot take leaves the show to the app, with naga's log.
                Some("shader") => {
                    let Some(Source::Shader(spec)) = doc.sources.get(sid) else { unreachable!() };
                    if self.shaders.get(sid).is_none_or(|r| !r.fits(spec)) {
                        let r = crate::shader::Runner::new(&self.gpu, spec).map_err(|e| format!("surface '{}': shader: {}", name_of(d, sid), e.lines().next().unwrap_or("")))?;
                        self.shaders.insert(sid.clone(), r);
                    }
                }
                Some("camera") => {
                    #[cfg(windows)]
                    { let Some(Source::Camera(c)) = doc.sources.get(sid) else { unreachable!() }; let c = c.clone(); self.ensure_camera(sid, &c).map_err(|e| format!("surface '{}': {e}", name_of(d, sid)))?; }
                    #[cfg(not(windows))]
                    return Err(format!("surface '{}': the engine reads cameras on Windows only so far", name_of(d, sid)));
                }
                // Item 2b: only an engine BUILT with NDI (the `ndi` feature links the SDK) can take it.
                Some("ndi") if cfg!(feature = "ndi") => {
                    // The runtime is delay-loaded: no NDI install here = the app keeps the show, with this reason.
                    #[cfg(feature = "ndi")]
                    crate::ndi::runtime().map_err(|e| format!("surface '{}': {e}", name_of(d, sid)))?;
                }
                Some("ndi") => return Err(format!("surface '{}': this engine build has no NDI (built without the NDI SDK)", name_of(d, sid))),
                // Item 2c-4: the decoder is opened HERE, so a file the engine cannot read (fragmented MP4, a
                // codec this machine lacks) leaves the show to the app with that reason.
                Some("mp4") => {
                    #[cfg(windows)]
                    {
                        let Some(Source::Mp4(p, _)) = doc.sources.get(sid) else { unreachable!() };
                        if self.mp4s.get(sid).is_none_or(|(q, _)| q != p) {
                            let (rx, patient) = match self.adopt_preroll(p, sid) {
                                Some(rx) => (rx, false),   // positioned already: its frame is a short wait
                                None => (crate::prof::time("open.mp4", || crate::mf::Mp4In::open_with(p, Some(&self.gpu))).map_err(|e| format!("surface '{}': MP4 {e}", name_of(d, sid)))?, self.launching()),
                            };
                            if let Some(why) = &rx.software_why { eprintln!("artlux-engine: surface '{}': MP4 decoded in software ({why})", name_of(d, sid)); }
                            self.mp4s.insert(sid.clone(), (p.clone(), crate::mp4worker::Mp4Worker::start(self.gpu.clone(), rx, sid, patient)));
                        }
                    }
                    #[cfg(not(windows))]
                    return Err(format!("surface '{}': the engine decodes MP4 on Windows only so far", name_of(d, sid)));
                }
                _ => return Err(format!("surface '{}': {}", name_of(d, sid), src["why"].as_str().unwrap_or("not a source the engine draws"))),
            }
            if let Some(Source::Image(p)) = doc.sources.get(sid) {
                if !self.images.contains_key(p) {
                    let pic = compose::load_image(std::path::Path::new(p)).map_err(|e| format!("surface '{}': {e}", name_of(d, sid)))?;
                    self.images.insert(p.clone(), Arc::new(pic));
                }
            }
            if let Some(Source::Hap(p)) = doc.sources.get(sid) {
                self.hap_check(p).map_err(|e| format!("surface '{}': HAP {e}", name_of(d, sid)))?;
            }
        }
        Ok(())
    }

    /// One frame at show time `t`. Nothing is sent unless the engine owns the wire for document `rev`.
    pub fn tick(&mut self, v: &Value) -> Result<(), String> {
        // E3o: the audio clock's rate, read each tick (two atomics in the audio library — no waiting on its thread).
        // The device callback's own STAMP (sample index + the wall time it ran): exact pairs, not a buffer-coarse count.
        match crate::audio::audio_stamp() {
            Some((n, wall, rate)) => self.transport.audio.feed(wall, n as f64 / rate),
            None => if self.transport.audio.measured() > 0.0 { self.transport.audio.clear(); },
        }
        if let Some(c) = v["clk"]["mp4"].as_i64() { crate::preroll::CLOCK.store(c, std::sync::atomic::Ordering::Relaxed); }   // E6j
        let now = std::time::Instant::now();
        if let Some(t) = self.tick_at { self.tick_dt = self.tick_dt * 0.9 + (now - t).as_secs_f64().min(0.2) * 0.1; }
        self.tick_at = Some(now);
        #[cfg(windows)]
        if self.say_films { crate::filmgate::watch(); }
        self.transport.tick(v);   // E3: the engine's own clock, before anything needs a document
        self.transport.publish(); // E3p: …and the audio thread holds the sound to it
        self.draw_at = self.draw_clock(v);
        // VP4 §5.4: a measurement whose surface stopped being drawn (no document, a stale revision) still ends, answered.
        if let (Some(s), Some(tr)) = (&self.autodelay, &self.tracker) { if tr.now_s() > s.until + 1.0 { self.autodelay_step(); } }
        let Some(mut doc) = self.doc.take() else { return Ok(()) };
        let eval_at = std::time::Instant::now();
        self.evaluate_lanes(&mut doc, v);
        self.light_solved.clear();
        self.light_beams.clear();
        if v["rev"].as_u64() == Some(doc.rev) { self.evaluate_lighting(v); }   // the app's overlays are THIS document's
        let ev = self.evaluate_clock(&doc, v);
        crate::prof::add("eval", eval_at.elapsed());
        let r = self.tick_with(&mut doc, ev.as_ref().unwrap_or(v));
        self.doc = Some(doc);
        r
    }

    /// E3h — WHAT THE ENGINE DRAWS AT: its OWN clock (transport.rs, read as this tick is handled), no longer the
    /// app's frame time. The lanes and the light show carry all their data in the document, so they are
    /// evaluated there; the CHECKS stay at the app's instant (`ph` / `t`), where the app's values are true. The
    /// app's numbers are used instead when the engine has no clock (no anchor yet, a bake) or when its clock is
    /// more than STRAY from the app's frame — an event the app has not drawn yet, or a loop wrap between the two —
    /// so a drawn value is never further from the app's than a frame's trip through main.
    /// NOT the composite: the document carries each track's ACTIVE clip at the app's playhead, and the app
    /// decodes the video frames, so a track drawn at a later time would cross a clip boundary the document does
    /// not describe yet.
    fn draw_clock(&mut self, v: &Value) -> Option<(f64, f64)> {
        const STRAY: f64 = 0.25;
        let (ph, st) = (v["ph"].as_f64()?, v["t"].as_f64()?);
        match self.transport.own() {
            Some((p, s)) if (p - ph).abs() < STRAY && (s - st).abs() < STRAY => { self.draw_stats.0 += 1; Some((p, s)) }
            _ => { self.draw_stats.1 += 1; Some((ph, st)) }
        }
    }

    /// E3d: the document's automation lanes — the ones the engine evaluates (nativeLink.engineLane: a surface's
    /// opacity, an effect's speed and intensity).
    fn load_lanes(&mut self, l: &Value) {
        let mut next = Vec::new();
        for x in l["lanes"].as_array().into_iter().flatten() {
            let path = x["path"].as_str().unwrap_or_default().to_string();
            let parts: Vec<&str> = path.split('.').collect();
            let leaf = match (parts.first(), parts.get(2), parts.get(3), parts.len()) {
                (Some(&"surfaces"), Some(&"content"), Some(&"opacity"), 4) => AutoLeaf::Opacity,
                (Some(&"surfaces"), Some(&"content"), Some(&"speed"), 4) => AutoLeaf::Speed,
                (Some(&"surfaces"), Some(&"content"), Some(&"intensity"), 4) => AutoLeaf::Intensity,
                _ => continue,
            };
            let keys: Vec<crate::eval::Key> = x["kfs"].as_array().into_iter().flatten().filter_map(crate::eval::Key::from_json).collect();
            if keys.is_empty() { continue; }
            next.push(LaneRt { sid: parts[1].to_string(), path, leaf, keys, log: x["log"].as_bool().unwrap_or(false), eps: x["eps"].as_f64().unwrap_or(0.0), show: x["clock"].as_str() == Some("show") });
        }
        if next.len() != self.lanes.len() || next.iter().zip(&self.lanes).any(|(a, b)| a.path != b.path) {
            eprintln!("artlux-engine: automation: {} lane(s) evaluated by the engine{}", next.len(), if next.is_empty() { String::new() } else { format!(" ({})", next.iter().map(|l| l.path.as_str()).collect::<Vec<_>>().join(", ")) });
        }
        self.lanes = next;
    }

    /// E3d — THE ENGINE SAMPLES ITS AUTOMATION LANES (plans/native-engine.md §4), as timeline.ts
    /// sampleAutomation does: each lane at its clock (the show time or the playhead), laid over the document's
    /// authored values. EXACTLY — the app pushes a value only once it moved by the lane's epsilon (half a UI
    /// step: a guard for the audio lock), so a slow ramp advances there every few frames, in a phase set by when
    /// sampling began; no second copy can follow that phase, and none should. By construction the app's held
    /// value is within epsilon of the exact sample — and that is what is CHECKED (`auto`, the app's value this
    /// frame): further apart logs `automation: differs`.
    fn evaluate_lanes(&mut self, doc: &mut Doc, v: &Value) {
        self.auto_fx.clear();
        if self.lanes.is_empty() {
            if doc.opacity != doc.base_opacity { doc.opacity = doc.base_opacity.clone(); }
            return;
        }
        let (Some(ph), Some(st)) = (v["ph"].as_f64(), v["t"].as_f64()) else { return };
        let (dph, dst) = self.draw_at.unwrap_or((ph, st));
        let mut opacity = doc.base_opacity.clone();
        for l in &self.lanes {
            let at_app = crate::eval::sample_lane(&l.keys, if l.show { st } else { ph }, l.log);
            if let Some(app) = v["auto"][&l.path].as_f64() {
                if !((app - at_app).abs() < l.eps + 1e-9) {
                    self.auto_diffs += 1;
                    if self.auto_diffs <= 20 { eprintln!("artlux-engine: automation: differs — {} at playhead {ph} / show {st}: app {app}, engine {at_app} (eps {})", l.path, l.eps); }
                }
            }
            // E3h: the value DRAWN is the lane at the engine's own clock.
            let val = if (dph, dst) == (ph, st) { at_app } else { crate::eval::sample_lane(&l.keys, if l.show { dst } else { dph }, l.log) };
            match l.leaf {
                AutoLeaf::Opacity => { opacity.insert(l.sid.clone(), val as f32); }
                AutoLeaf::Speed => { self.auto_fx.entry(l.sid.clone()).or_default().0 = Some(val); }
                AutoLeaf::Intensity => { self.auto_fx.entry(l.sid.clone()).or_default().1 = Some(val); }
            }
        }
        doc.opacity = opacity;
        self.auto_ticks += 1;
        if self.auto_ticks % 120 == 1 { eprintln!("artlux-engine: automation: {} tick(s) sampled, {} difference(s) from the app so far (document {})", self.auto_ticks, self.auto_diffs, doc.rev); }
    }

    /// E3e — THE ENGINE EVALUATES THE LIGHT SHOW (plans/native-engine.md §4): every active lighting clip's roles
    /// on its group's fixtures and every colour lane's colour (light.rs, the port of the app's two players), at
    /// the playhead — and CHECKS them against what the app's players published this frame (`lroles`, `lcolors`):
    /// the same fixtures, the same roles, every value within 1e-9, or `lighting: differs` is logged. The light
    /// bytes on the wire are still the app's (its packer solves roles and colours into DMX); this is the parity
    /// harness on the show before that moves.
    fn evaluate_lighting(&mut self, v: &Value) {
        let ours = match (self.show.on && !self.show.is_empty(), v["ph"].as_f64()) {
            (true, Some(ph)) => { let (r, c) = (self.show.roles(ph), self.show.colors(ph)); self.check_show(ph, &r, &c, v); Some((r, c)) }
            _ => None,
        };
        self.check_bytes(v, ours.as_ref(), true);
        // E3h: the bytes PLACED are the show at the engine's own clock — solved again when it has moved on from
        // the app's frame (the check above stays at the app's instant, where the app's bytes are true).
        if let (Some(_), Some(ph), Some((dph, _))) = (ours.as_ref(), v["ph"].as_f64(), self.draw_at) {
            if dph != ph {
                let checked = self.light_solved.clone();
                let drawn = (self.show.roles(dph), self.show.colors(dph));
                self.check_bytes(v, Some(&drawn), false);
                if self.light_solved != checked {
                    self.draw_stats.2 += 1;
                    for (id, b) in &self.light_solved {
                        if let Some(c) = checked.get(id) { for (x, y) in b.iter().zip(c) { self.draw_max_step = self.draw_max_step.max(x.abs_diff(*y)); } }
                    }
                }
            }
        }
        let (own, app, moved) = self.draw_stats;
        if (own + app) % 600 == 1 && own + app > 1 {
            eprintln!("artlux-engine: clock: lanes and lights drawn at the engine's own clock on {own} tick(s), at the app's frame on {app}; {moved} light tick(s) placed bytes the clock had moved on from the app's frame (largest step {} of 255)", self.draw_max_step);
        }
    }

    /// E3e: the engine's light show against the app's players' (`lroles`, `lcolors`).
    fn check_show(&mut self, ph: f64, roles: &crate::light::Roles, colors: &crate::light::Colors, v: &Value) {
        let n = |x: &Value| x.as_f64().unwrap_or(f64::NAN);   // the app's NaN arrives as null
        let close = |a: f64, b: f64| (a - b).abs() <= 1e-9 || (a.is_nan() && b.is_nan());
        let mut why: Vec<String> = Vec::new();
        let app_roles = v["lroles"].as_object().cloned().unwrap_or_default();
        for (f, m) in roles {
            for (r, x) in m {
                let a = &app_roles.get(f).map(|o| o[r].clone()).unwrap_or(Value::Null);
                if a.is_null() && !x.is_nan() { why.push(format!("{f}.{r}: app none, engine {x}")); } else if !close(n(a), *x) { why.push(format!("{f}.{r}: app {a}, engine {x}")); }
            }
        }
        for (f, o) in &app_roles {
            for r in o.as_object().into_iter().flatten().map(|(k, _)| k) {
                if !roles.get(f).is_some_and(|m| m.contains_key(r)) { why.push(format!("{f}.{r}: app {}, engine none", o[r])); }
            }
        }
        let app_colors = v["lcolors"].as_object().cloned().unwrap_or_default();
        for (f, c) in colors {
            let ok = match (app_colors.get(f), c) {
                (Some(a), crate::light::Color::Rgb(x)) => a["kind"] == "rgb" && (0..3).all(|i| close(n(&a["rgb"][i]), x[i])),
                (Some(a), crate::light::Color::Cct(t)) => a["kind"] == "cct" && close(n(&a["t"]), *t),
                (None, _) => false,
            };
            if !ok { why.push(format!("{f} colour: app {}, engine {}", app_colors.get(f).cloned().unwrap_or(Value::Null), c.to_json())); }
        }
        for f in app_colors.keys() { if !colors.contains_key(f) { why.push(format!("{f} colour: app {}, engine none", app_colors[f])); } }
        self.light_ticks += 1;
        if !why.is_empty() {
            self.light_diffs += 1;
            if self.light_diffs <= 20 { eprintln!("artlux-engine: lighting: differs at playhead {ph} — {}", why.iter().take(4).cloned().collect::<Vec<_>>().join("; ")); }
        }
        if self.light_ticks % 120 == 1 {
            let nr: usize = roles.values().map(|m| m.len()).sum();
            eprintln!("artlux-engine: lighting: {} tick(s) evaluated ({} role value(s), {} colour(s) this tick), {} tick(s) differing from the app so far", self.light_ticks, nr, colors.len(), self.light_diffs);
        }
    }

    /// E3f — THE ENGINE SOLVES EVERY LIGHT'S DMX (plans/native-engine.md §4): through the fixture's profile
    /// (lightpack.rs, the port of profilePack / colorEngine and frameEngine's precedence stack), from the
    /// document's fixture (its authored values, automation folded in) and this frame's layers over it — the
    /// light show's roles and colours as the ENGINE evaluated them (the app's `lroles` / `lcolors` when the
    /// engine does not evaluate the show), and the inputs that are events rather than time: the fired pose cue
    /// (`lcue`), the faders under a hand (`llive`), the channels an automation lane owns (`lown`). CHECKED byte
    /// for byte against what the app packed (`lights`): `light bytes: differs`. The ENGINE's bytes are the ones
    /// placed on the wire (`light_solved`); the app's stand in for a light the engine was not given.
    /// `check` false: solve and place only (E3h — the bytes at the engine's own clock, no comparison).
    fn check_bytes(&mut self, v: &Value, ours: Option<&(crate::light::Roles, crate::light::Colors)>, check: bool) {
        let Some(rig) = self.rig.as_mut() else { return };
        let empty = serde_json::Map::new();
        let app = v["lights"].as_object().unwrap_or(&empty);
        // VP3-4: a full-look VP world lights with the heads too — resolved as for an open 3D view.
        let view_open = self.view.as_ref().is_some_and(|(_, o)| o.load(std::sync::atomic::Ordering::Relaxed)) || !self.vp_full.is_empty();
        // (The wire's rule is unchanged: nothing is solved when the app sent no light bytes. O4-6 below still gives the
        // 3D view every head.)
        if app.is_empty() && !view_open { return; }
        let map = |x: &Value| -> HashMap<String, f64> { x.as_object().into_iter().flatten().map(|(k, y)| (k.clone(), y.as_f64().unwrap_or(f64::NAN))).collect() };
        let maps = |x: &Value| -> HashMap<String, HashMap<String, f64>> { x.as_object().into_iter().flatten().map(|(k, y)| (k.clone(), map(y))).collect() };
        let (app_roles, app_colors);
        let (roles, colors) = match ours {
            Some((r, c)) => (r, c),
            None => {
                app_roles = maps(&v["lroles"]);
                app_colors = v["lcolors"].as_object().into_iter().flatten().filter_map(|(k, c)| Some((k.clone(), crate::light::Color::from_json(c)?))).collect::<crate::light::Colors>();
                (&app_roles, &app_colors)
            }
        };
        let (cue, live) = (maps(&v["lcue"]), maps(&v["llive"]));
        // The channel lanes' values this tick (`ldmx`): the document is not re-sent for them (nativeLink.notInDoc).
        let ldmx = &v["ldmx"];
        let owned: HashMap<String, std::collections::HashSet<String>> = v["lown"].as_object().into_iter().flatten().map(|(k, a)| (k.clone(), a.as_array().into_iter().flatten().filter_map(|x| x.as_str().map(str::to_string)).collect())).collect();
        let mut why: Vec<String> = Vec::new();
        let mut nbytes = 0usize;
        for (id, bytes) in app {
            let want: Vec<u64> = bytes.as_array().into_iter().flatten().map(|b| b.as_u64().unwrap_or(0)).collect();
            let got: Vec<u8> = match self.light_fix.get(id) {
                Some(f) => match rig.head(f) {
                    Some(head) => head.pack(&crate::lightpack::lay_lanes(&f["dmx"], &ldmx[id.as_str()]), &crate::lightpack::Over { owned: owned.get(id), color: colors.get(id), cue: cue.get(id), roles: roles.get(id), live: live.get(id) }),
                    None => Vec::new(),
                },
                None => { why.push(format!("{id}: not a light in the document")); continue; }
            };
            if view_open {
                if let (Some(f), Some(head)) = (self.light_fix.get(id), rig.head(&self.light_fix[id])) {
                    let o = crate::lightpack::Over { owned: owned.get(id), color: colors.get(id), cue: cue.get(id), roles: roles.get(id), live: live.get(id) };
                    self.light_beams.insert(id.clone(), head.resolve(&crate::lightpack::lay_lanes(&f["dmx"], &ldmx[id.as_str()]), &o));
                }
            }
            nbytes += got.len();
            let differs = got.len() != want.len() || got.iter().zip(&want).any(|(a, b)| *a as u64 != *b);
            self.light_solved.insert(id.clone(), got.clone());
            if differs {
                let at = got.iter().zip(&want).position(|(a, b)| *a as u64 != *b).unwrap_or(got.len().min(want.len()));
                why.push(format!("{id} (channel {}): app {:?}, engine {:?}", at + 1, want, got));
            }
        }
        // O4-6 — EVERY HEAD IN THE 3D VIEW. Beams were resolved only for the heads in the app's light-byte message, so a
        // head the app did not send this tick (or a tick with none) stayed dark in the engine's view — which a renderer
        // lighting the venue with every head (plans/engine-optimisation-and-deferred-3d.md §4) cannot have. Each head
        // not resolved above is resolved from the same roles, colours, cue and live values; the wire is not touched.
        if view_open {
            for (id, f) in &self.light_fix {
                if self.light_beams.contains_key(id) { continue; }
                if let Some(head) = rig.head(f) {
                    let o = crate::lightpack::Over { owned: owned.get(id), color: colors.get(id), cue: cue.get(id), roles: roles.get(id), live: live.get(id) };
                    self.light_beams.insert(id.clone(), head.resolve(&crate::lightpack::lay_lanes(&f["dmx"], &ldmx[id.as_str()]), &o));
                }
            }
        }
        if !check || app.is_empty() { return; }
        self.byte_ticks += 1;
        if !why.is_empty() {
            self.byte_diffs += 1;
            if self.byte_diffs <= 20 { eprintln!("artlux-engine: light bytes: differs at playhead {} — {}", v["ph"], why.iter().take(3).cloned().collect::<Vec<_>>().join("; ")); }
        }
        if self.byte_ticks % 120 == 1 {
            eprintln!("artlux-engine: light bytes: {} tick(s) solved ({} light(s), {} byte(s) this tick), {} tick(s) differing from the app so far", self.byte_ticks, app.len(), nbytes, self.byte_diffs);
        }
    }

    /// E3c — THE ENGINE EVALUATES THE TIMELINE'S TIME (plans/native-engine.md §4). From the playhead (`ph`) and
    /// each track's clip timing in the document, every composited track's clip alpha (content opacity × fades)
    /// and clip-local time — eval.rs, the port of the app's own formulas (`test:eval-parity`). The app still
    /// sends its values while both exist: each one is CHECKED against the engine's, and a difference is logged
    /// (`clock: differs`), which is the parity harness running on the show itself. The engine's values are the
    /// ones drawn. None when the tick carries no playhead (an older host) — the app's values are then used.
    fn evaluate_clock(&mut self, doc: &Doc, v: &Value) -> Option<Value> {
        self.comp_sub.clear();
        let ph = v["ph"].as_f64()?;
        let mut w = v.clone();
        let mut n = 0usize;
        for (sid, src) in &doc.sources {
            let Source::Comp(spec) = src else { continue };
            for (key, _, _, clip, track) in &spec.layers {
                let Some(c) = clip else { continue };
                let (a, t) = (crate::eval::clip_alpha(c, ph), crate::eval::clip_time(c, ph));
                for (what, app, ours) in [("alpha", v["comp"][sid][key].as_f64(), a), ("time", v["times"][key].as_f64(), t)] {
                    if let Some(app) = app {
                        if (app - ours).abs() > 1e-9 {
                            self.clock_diffs += 1;
                            if self.clock_diffs <= 20 { eprintln!("artlux-engine: clock: differs — {key} {what} at playhead {ph}: app {app}, engine {ours}"); }
                        }
                    }
                }
                // E3i: the engine CHOOSES the clip too (activeClip): at the app's playhead it must be the one the
                // document describes.
                let ours_id = crate::eval::active_clip(&track.spans, ph);
                if v["rev"].as_u64() == Some(doc.rev) && track.id.is_some() && !track.spans.is_empty() && ours_id != track.id.as_deref() {
                    self.clock_diffs += 1;
                    if self.clock_diffs <= 20 { eprintln!("artlux-engine: clock: differs — {key} clip at playhead {ph}: app {:?}, engine {ours_id:?}", track.id); }
                }
                // E3i: DRAWN at the engine's own clock while the clip under it is still the one the document
                // describes; across a boundary the app has not reached yet (the document holds the outgoing clip's
                // picture and timing) the track is drawn at the app's playhead, for that tick.
                let t_app = t;
                let mut across = false;
                let (a, t) = match self.draw_at {
                    Some((dph, _)) if dph != ph => {
                        let under = crate::eval::active_clip(&track.spans, dph);
                        if track.id.is_some() && under == track.id.as_deref() {
                            self.comp_draw.0 += 1;
                            (crate::eval::clip_alpha(c, dph), crate::eval::clip_time(c, dph))
                        } else if let Some((nk, nc, _)) = track.next.as_ref().filter(|(nk, _, nid)| under == Some(nid.as_str()) && self.pictures.contains_key(nk) && !self.clip_bad.contains(nk)) {
                            // E3k: the engine's clock is past the cut and the next clip is decoded: draw IT.
                            self.next_drawn += 1;
                            across = true;
                            self.comp_sub.insert(key.clone(), nk.clone());
                            (crate::eval::clip_alpha(nc, dph), crate::eval::clip_time(nc, dph))
                        } else { self.comp_draw.1 += 1; (a, t) }
                    }
                    _ => (a, t),
                };
                w["comp"][sid][key] = a.into();
                w["times"][key] = t.into();
                // E3k: the next clip — its time (drawn across the cut, else its first frame, decoded AHEAD).
                if let Some((nk, nc, _)) = &track.next {
                    let nt = if across { t } else { crate::eval::clip_time(nc, nc.start) };
                    w["times"][nk] = nt.into();
                    if let Some(table) = self.vid_table(doc.sources.get(nk)) { w[if table.is_hap() { "hap" } else { "mp4" }][nk] = table.frame(nt).into(); }
                }
                // E3j: a VIDEO track's frame, chosen by the engine from the clip time as the app's codec does
                // (eval.rs VidTable::frame) — checked at the app's instant against the frame the app showed, and
                // drawn at the clip time above (the engine's clock). Before, the frame was the app's.
                if let Some(table) = self.vid_table(doc.sources.get(key)).filter(|_| !across) {
                    let (want, ours) = (table.frame(t_app), table.frame(t));
                    let app = if table.is_hap() { v["hap"][key].as_i64() } else { v["mp4"][key].as_i64() };
                    if let Some(app) = app {
                        if app == want { self.frame_agree.0 += 1; } else {
                            self.frame_agree.1 += 1;
                            if self.frame_agree.1 <= 12 { eprintln!("artlux-engine: clock: frame — {key} at clip time {t_app:.4}: the clip time names {want}, the app showed {app}"); }
                        }
                    }
                    w[if table.is_hap() { "hap" } else { "mp4" }][key] = ours.into();
                    // THE LOOP REGION'S WRAP, for the film's decoder to read ahead across (mp4worker `wrap`): the frame
                    // shown last before the region's end and the frame at its start, both in this clip. Without it the
                    // decoder read ahead in FILE order and the region's start was a seek WAITED for at every wrap — the
                    // owner's truck scan, a 0–14.2 s region on a 5760x2880 HEVC film: ~19 ms every 14 s, a dropped frame
                    // in every 60 fps view (2026-12-20).
                    // A HAP track the same (`hapwrap`, frame indices): its reader reads ahead to the region's start.
                    let wrap = self.transport.anchor.as_ref().filter(|an| an.lp && an.b > an.a).and_then(|an| {
                        let end = an.b - 1e-4;
                        let here = |p: f64| crate::eval::active_clip(&track.spans, p) == track.id.as_deref();
                        (track.id.is_some() && here(an.a) && here(end)).then(|| serde_json::json!([table.frame(crate::eval::clip_time(c, end)), table.frame(crate::eval::clip_time(c, an.a))]))
                    });
                    if let Some(x) = wrap { w[if table.is_hap() { "hapwrap" } else { "mp4wrap" }][key] = x; }
                }
                n += 1;
            }
        }
        if n > 0 { self.clock_ticks += 1; }
        if self.next_drawn > 0 && n > 0 && self.clock_ticks % 300 == 0 {
            eprintln!("artlux-engine: clock: the next clip drawn across a cut {} time(s); {} decoder(s) handed over", self.next_drawn, self.handovers);
        }
        if n > 0 && (self.clock_rev != doc.rev || self.clock_ticks % 300 == 0) {
            self.clock_rev = doc.rev;
            eprintln!("artlux-engine: clock: {n} track(s) evaluated from the playhead (document {}; {} difference(s) from the app so far; drawn at the engine's own clock {} time(s), held at the app's playhead across a clip boundary {} time(s); video frames chosen by the engine: {} the app's, {} not the app's)", doc.rev, self.clock_diffs, self.comp_draw.0, self.comp_draw.1, self.frame_agree.0, self.frame_agree.1);
        }
        Some(w)
    }

    /// E3j: a video source's frame table, read once per file (None: not a video, or unreadable — the app's frame
    /// is then drawn, as before).
    fn vid_table(&mut self, src: Option<&Source>) -> Option<crate::eval::VidTable> {
        let (path, hap, dur) = match src? { Source::Hap(p) => (p.clone(), true, 0), Source::Mp4(p, d) => (p.clone(), false, *d), _ => return None };
        self.vids.entry(path.clone()).or_insert_with(|| {
            let t = if hap {
                crate::hapimport::mov::parse(&path).ok().map(|m| crate::eval::VidTable::Hap { fps: m.fps, frames: m.frames.len() })
            } else {
                crate::mp4demux::open(&path).ok().map(|(tr, _)| {
                    // The APP's times (the edit list's shift off — mp4demux module note): this table picks frames as the app does.
                    let mut ts: Vec<i64> = tr.samples.iter().map(|s| tr.app_ts_us(s)).collect();
                    ts.sort_unstable();
                    crate::eval::VidTable::Mp4 { ts, dur_us: dur as f64 }
                })
            };
            if t.is_none() { eprintln!("artlux-engine: clock: {path} has no frame table — its frames stay the app's"); }
            t
        }).clone()
    }

    fn tick_with(&mut self, doc: &mut Doc, v: &Value) -> Result<(), String> {
        // The pictures are needed by the wire AND by the projectors, each owned on its own (E1f-3).
        // E4a: an open 3D view needs the pictures and the LED colours too, owned wire or not.
        let viewing = self.view_open();
        // VP4 §5.4: a delay measurement needs its feed surface drawn, owned wire or not.
        // VP-UX §5.1: a Camera View in the editor needs its Virtual camera surface drawn, owned wire or not.
        #[cfg(windows)] let watching = self.previews.watching();
        #[cfg(not(windows))] let watching = false;
        if (!doc.owns && self.projectors.is_empty() && !viewing && self.autodelay.is_none() && !watching) || v["rev"].as_u64() != Some(doc.rev) {
            // Nothing drawn: no film to preview — the editor decodes its own (preview.rs drops the rings). A watched
            // surface keeps its ring over a document change (rev mismatch): it is redrawn next tick.
            #[cfg(windows)] if self.previews.on() && !watching { self.previews.publish(&self.gpu, &[]); }
            return Ok(());
        }
        let brightness = v["brightness"].as_f64().unwrap_or(1.0) as f32;
        crate::prof::time("sources", || self.draw_sources(doc, v))?;
        if self.autodelay.is_some() { self.autodelay_step(); }
        #[cfg(windows)] if self.previews.on() { crate::prof::time("preview", || self.publish_previews(doc)); }
        crate::prof::time("publish", || self.publish_projectors(doc, v));
        if !doc.owns && !viewing { return Ok(()); }
        self.place_and_send(doc, v, brightness, viewing)
    }

    /// Every source's picture for this tick (`pictures`), the timeline composites last — what the wire, the
    /// projectors, the 3D view and (E6a) a bake all read.
    fn draw_sources(&mut self, doc: &mut Doc, v: &Value) -> Result<(), String> {
        let t = v["t"].as_f64().unwrap_or(0.0);
        #[cfg(windows)]
        if self.say_films { self.scenes.latch(&self.gpu); }
        for (sid, src) in &doc.sources {
            // Each source's share of `sources`, by kind (stats).
            let _span = crate::prof::span(match src {
                Source::Key(_) => "src.key", Source::Plate(_) => "src.plate", Source::Slice(..) => "src.slice", Source::Image(_) => "src.image",
                Source::Effect(_) => "src.effect", Source::Hap(_) => "src.hap", Source::Spout(_) => "src.spout", Source::Ndi(_) => "src.ndi", Source::Scene(_) => "src.scene",
                Source::Mp4(..) => "src.mp4", Source::Camera(_) => "src.camera", Source::Shader(_) => "src.shader", Source::Raster => "src.raster",
                Source::Blobs(..) => "src.blobs", Source::Comp(_) => "src.comp", Source::VpCamera(_) => "src.vp", Source::None => "src.none",
            });
            match src {
                Source::Image(p) => {
                    // A still: one generation PER FILE, stable across documents (a timeline animating an
                    // opacity sends a new document every frame) — so its mips are built once, not per frame.
                    let next = self.path_gens.len() as u64;
                    let g = *self.path_gens.entry(p.clone()).or_insert(next) << 2;
                    if self.gens.get(sid) != Some(&g) || !self.pictures.contains_key(sid) {
                        // Loaded on first use: the LED verdict loads only the stills fixtures SAMPLE, and a
                        // surface shown only by a projector (E1f-3) is drawn too.
                        if !self.images.contains_key(p) {
                            let pic = compose::load_image(std::path::Path::new(p)).map_err(|e| format!("surface {sid}: {e}"))?;
                            self.images.insert(p.clone(), Arc::new(pic));
                        }
                        let pic = self.images[p].clone();
                        self.pictures.insert(sid.clone(), Picture { w: pic.w, h: pic.h, rgba: pic.rgba.clone(), mips: pic.mips, crop: pic.crop, tex: pic.tex.clone() });
                        self.gens.insert(sid.clone(), g);
                    }
                }
                Source::Effect(params) => {
                    // E3d: an automated speed / intensity, as the engine sampled it this tick.
                    let mut params = *params;
                    if let Some((s, i)) = self.auto_fx.get(sid) { if let Some(s) = s { params.speed = *s; } if let Some(i) = i { params.intensity = *i; } }
                    let params = &params;
                    let e = self.effects.entry(sid.clone()).or_default();
                    // A timeline clip's effect runs at its CLIP-LOCAL time (the tick's `times`), as the app's does.
                    let rgba = e.render(*params, v["times"][sid].as_f64().unwrap_or(t), &mut self.rng).to_vec();
                    self.pictures.insert(sid.clone(), Picture::canvas(crate::effects::FW as u32, crate::effects::FH as u32, rgba));
                    self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 2);
                }
                Source::Hap(p) => {
                    if self.clip_bad.contains(sid) && self.pictures.contains_key(sid) { continue; }
                    if self.haps.get(sid).is_none_or(|h| &h.path != p) {
                        match crate::prof::time("open.hap", || crate::hapimport::HapIn::open(p)) {
                            Ok(h) => { self.haps.insert(sid.clone(), h); }
                            Err(e) if sid.starts_with("clip:") => { eprintln!("artlux-engine: clock: {sid} not drawn ahead: {e}"); self.clip_bad.insert(sid.clone()); continue; }
                            Err(e) => return Err(e),
                        }
                    }
                    let h = self.haps.get_mut(sid).expect("opened above");
                    // H4K: THE SURFACE CLOCK where the host sends one (`hapc`, µs — hapCodec.surfaceClockUs): the frame is
                    // the app's own rule for it (hapPlayer.tick, HapIn::index_at), so the engine is not held to the
                    // frames the APP managed to decode (measured: 4K HAP Q held to 9–12 a second). Else — a track's
                    // clip, an older host — the frame the app is showing (its index).
                    let idx = match v["hapc"][sid].as_f64() {
                        Some(us) => h.index_at(us / 1e6),
                        None => v["hap"][sid].as_u64().unwrap_or(0) as usize,
                    };
                    let key = ((idx as u64) << 2) | 1;
                    if self.gens.get(sid) != Some(&key) || !self.pictures.contains_key(sid) {
                        if self.clip_bad.contains(sid) { continue; }
                        // O5-3: the same file at the same frame was made already (another surface, a clip) — share it.
                        let fk = crate::preroll::key(p);
                        if let Some((_, pic)) = self.hap_pics.get(&fk).filter(|(i, _)| *i == idx) {
                            let pic = Picture { w: pic.w, h: pic.h, rgba: pic.rgba.clone(), mips: pic.mips, crop: pic.crop, tex: pic.tex.clone() };
                            self.pictures.insert(sid.clone(), pic); self.gens.insert(sid.clone(), key);
                            crate::prof::add("hap.shared", std::time::Duration::ZERO);
                            continue;
                        }
                        let (w, hh) = (h.w, h.h);
                        let hapwrap = v["hapwrap"][sid].as_array().and_then(|a| Some((a.first()?.as_u64()? as usize, a.get(1)?.as_u64()? as usize)));
                        // O3-5: read ahead where the clock will be at the NEXT tick (a 60 fps film on a 30 Hz tick skips a
                        // frame each tick — reading i + 1 was always the wrong one), or the next frame, whichever is later.
                        let next = match v["hapc"][sid].as_f64() {
                            Some(us) => { let ahead = h.index_at(us / 1e6 + self.tick_dt.max(1.0 / h.fps.max(1.0))); if ahead == idx { (idx + 1) % h.n } else { ahead } }
                            // A track: the next frame — or, on the loop region's last, the region's first (evaluate_clock
                            // `hapwrap`), so the wrap's frame is read ahead too. Without it every wrap of the truck scan's
                            // 0–14.2 s region as 5.7K HAP Q read its first frame on the render thread (hap.read ~12 ms).
                            None => match hapwrap {
                                Some((end, start)) if idx == end => start % h.n,
                                _ => (idx + 1) % h.n,
                            },
                        };
                        let read = crate::prof::time("hap.read", || h.frame_ahead_in(idx, next, hapwrap));
                        let pic = read.and_then(|(fmt, blocks)| crate::prof::time("hap.pic", || compose::hap_picture(&self.gpu, fmt, w, hh, &blocks)).map_err(|e| e.to_string()));
                        match pic {
                            Ok(pic) => {
                                self.hap_pics.insert(fk, (idx, Picture { w: pic.w, h: pic.h, rgba: pic.rgba.clone(), mips: pic.mips, crop: pic.crop, tex: pic.tex.clone() }));
                                self.pictures.insert(sid.clone(), pic); self.gens.insert(sid.clone(), key);
                            }
                            // E3k: a next clip the engine cannot draw holds its track; it never fails the tick.
                            Err(e) if sid.starts_with("clip:") => { eprintln!("artlux-engine: clock: {sid} not drawn ahead: {e}"); self.clip_bad.insert(sid.clone()); }
                            Err(e) => return Err(e),
                        }
                    }
                }
                Source::Spout(name) | Source::Ndi(name) if self.say_films => self.live(sid, name, matches!(src, Source::Ndi(_))),
                Source::Scene(name) => {
                    // Its picture of now, or an empty layer. Whether that is a fault is the host's to say: the page is its own.
                    #[cfg(windows)]
                    match self.scenes.picture(&self.gpu, name, if self.pictures.contains_key(sid) { self.scenes_seen.get(sid).copied().unwrap_or(0) } else { 0 }) {
                        Ok(None) => {}
                        Ok(Some((pic, seq))) => {
                            self.pictures.insert(sid.clone(), pic); self.scenes_seen.insert(sid.clone(), seq);
                            self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 3);
                        }
                        Err(()) => { self.pictures.remove(sid); self.gens.remove(sid); }
                    }
                    #[cfg(not(windows))]
                    let _ = name;
                }
                Source::Spout(name) => {
                    // A live source: a new picture every frame (Spout has no reliable frame counter — see
                    // native/spout-receiver), so every frame is a new generation.
                    #[cfg(windows)]
                    {
                        if self.spouts.get(sid).is_none_or(|(n, _)| n != name) {
                            self.spouts.insert(sid.clone(), (name.clone(), crate::spout::SpoutIn::new(name)?));
                        }
                        match self.spouts.get_mut(sid).unwrap().1.frame(&self.gpu)? {
                            Some(pic) => { self.pictures.insert(sid.clone(), pic); self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 3); }
                            None => { self.pictures.remove(sid); }   // no sender (yet): black, as the app shows
                        }
                    }
                    #[cfg(not(windows))]
                    { let _ = name; self.pictures.remove(sid); }
                }
                Source::Plate(spec) => {
                    // VP-K K1: a live input — the NEWEST frame its thread has, decoded on the GPU when it is a new one
                    // (v210.rs, edge-aware chroma). No frame yet (a DeckLink with no signal, a file still opening): black.
                    if !self.plates.contains_key(sid) {
                        self.plates.insert(sid.clone(), (crate::plate::PlateIn::open(sid, spec), 0));
                        // Its status rides on the tracker's 30 Hz report — started here too, for a project with no camera.
                        if let Some(t) = crate::trackin::global() { t.ensure_reporting(); }
                    }
                    let (rx, last) = self.plates.get_mut(sid).unwrap();
                    if let Some(f) = rx.latest() {
                        if f.seq != *last || !self.pictures.contains_key(sid) {
                            *last = f.seq;
                            let dec = self.v210.get_or_insert_with(|| crate::v210::GpuV210::new(&self.gpu));
                            match dec.decode(&self.gpu, &f.data, f.w, f.h) {
                                Ok(tex) => {
                                    self.plate_tc.insert(sid.clone(), f.tc.clone());
                                    self.pictures.insert(sid.clone(), Picture::gpu_frame(f.w, f.h, tex, [0, 0, f.w, f.h]));
                                    self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 2);
                                }
                                Err(e) => eprintln!("artlux-engine: surface {sid}: {e}"),
                            }
                        }
                    }
                }
                Source::Ndi(name) => {
                    #[cfg(feature = "ndi")]
                    {
                        if self.ndis.get(sid).is_none_or(|(n, _)| &n.name != name) {
                            self.ndis.insert(sid.clone(), (crate::ndi::NdiIn::new(name), 0));
                        }
                        // The size of the app's own NDI canvas (the host sends it): scaled by the app's arithmetic.
                        let size = v["ndi"][sid].as_array().and_then(|a| Some((a.first()?.as_u64()? as u32, a.get(1)?.as_u64()? as u32)));
                        let (rx, last) = self.ndis.get_mut(sid).unwrap();
                        // O1-6: the sequence first — an unchanged frame is not scaled (or premultiplied) again.
                        let stale = self.gens.get(sid).is_none() || !self.pictures.contains_key(sid);
                        // A frame waiting (the receiver's queue — ndi.rs QUEUE: one per tick, oldest first).
                        if rx.pending() || stale {
                            if let Some((w, h, rgba, seq)) = rx.frame(size) {
                                *last = seq;
                                // OPAQUE (downscale_rgba sets alpha 255), so premultiplying is the identity — and it was a pass over
                                // every pixel on this thread, per frame (2 M at full HD). Same bytes, drawn the same way.
                                self.pictures.insert(sid.clone(), Picture::opaque(w, h, rgba));
                                self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 2);
                            }
                        }
                        // No frame yet: the app's canvas shows nothing either — black.
                    }
                    #[cfg(not(feature = "ndi"))]
                    { let _ = name; self.pictures.remove(sid); }
                }
                Source::Mp4(_path, dur_us) => {
                    // THE SURFACE'S TIME, sent by the host: its playback CLOCK (E6i — mp4Codec.surfaceClockUs; the app
                    // need not decode the film for us), or, from a codec without one, the VideoFrame.timestamp the app
                    // drew. Either way the frame shown is the decoder's latest at or before it (frame_at) — the app's own
                    // rule — and the picture is re-made only when THAT frame changes (a clock moving within one frame
                    // costs nothing). A looping surface runs in ABSOLUTE time (each loop adds the file's duration —
                    // mp4Decoder tsOfAbs), folded back into the file here.
                    #[cfg(windows)]
                    if let Some(f) = self.films_failed.get_mut(sid).filter(|f| &f.path == _path) {
                        // Given up: left alone until its time comes, or until the file itself is another one (looked at once a second).
                        let now = std::time::Instant::now();
                        if f.again.is_none_or(|t| now < t) {
                            if now.duration_since(f.looked) < std::time::Duration::from_secs(1) { continue; }
                            f.looked = now;
                            if file_stamp(_path) == f.stamp { continue; }
                            self.films_failed.remove(sid);
                        }
                    }
                    #[cfg(windows)]
                    if self.films_broken.get(sid).is_some_and(|b| &b.path == _path && std::time::Instant::now() < b.until) { continue; }
                    #[cfg(windows)]
                    if let Some(abs) = v["mp4"][sid].as_i64() {
                        let mut local = if *dur_us > 0 { abs - abs.div_euclid(*dur_us) * dur_us } else { abs };
                        // A FILE WHOSE FIRST FRAME IS SHOWN LATE (first presentation time > 0, e.g. 83 333 µs) and whose
                        // last frames run past the loop: the app's decoder runs in ABSOLUTE time, so in the gap before
                        // the first frame of loop k it shows the TAIL of loop k − 1 (mp4Decoder tsOfAbs) — the engine
                        // held the first frame there instead (measured 2026-11-26: tos_night, 2 of 127 frames never
                        // shown per loop, 23.6 new pictures a second for a 24 fps film). Asked for the previous loop's
                        // time instead; the first loop has none (the app shows its first frame, as frame_at does).
                        if let Some((_, rx)) = self.mp4s.get(sid).filter(|(q, _)| q == _path) {
                            if *dur_us > 0 && abs >= *dur_us && local < rx.first_ts() - rx.shift_us() { local += *dur_us; }
                        }
                        let find_at = std::time::Instant::now();
                        // O3-4: the frame on screen, from the file's timetable — the decoder is the worker's.
                        // `local` is the APP's time; the worker runs on the file's stored times — the edit list's shift added.
                        let shown = self.mp4s.get(sid).filter(|(q, _)| q == _path).map(|(_, rx)| rx.shown(local + rx.shift_us()) - rx.shift_us());
                        // A SLOW FIND names itself: the film, the time asked, how long — the scene-switch stall's evidence.
                        let took = find_at.elapsed();
                        if took > std::time::Duration::from_millis(50) { eprintln!("artlux-engine: mp4: '{sid}' took {:.0} ms to reach {} µs of {} (abs {abs}, loop {})", took.as_secs_f64() * 1e3, local, _path, if *dur_us > 0 { abs.div_euclid(*dur_us) } else { 0 }); }
                        let key = (((abs - local + shown.unwrap_or(local)).max(0) as u64) << 2) | 1;
                        if self.gens.get(sid) != Some(&key) || !self.pictures.contains_key(sid) {
                            // The verdict opens the decoders of the surfaces the LEDS sample; a surface only a
                            // PROJECTOR shows is opened on first use (as stills are loaded on first use above).
                            let ahead = sid.starts_with("clip:");
                            if ahead && self.clip_bad.contains(sid) { continue; }
                            if self.mp4s.get(sid).is_none_or(|(q, _)| q != _path) {
                                // NEVER OPENED ON THIS THREAD (2026-12-21): film_ready answers once a pre-roll has settled or a
                                // thread of its own has opened the file; until then this surface keeps what it shows (a film
                                // replaced by another: the outgoing picture, `held`) and every other output carries on.
                                let Some((opened, adopted)) = self.film_ready(sid, _path, ahead) else { continue };
                                // A next clip is drawn AHEAD of its cut, and a pre-roll is positioned: both waited on, as before.
                                // A film opened on demand is PATIENT — drawn from its first ready frame, the render thread never
                                // waiting for its first decode (up to CUT_WAIT) as it did when the open itself blocked.
                                let patient = !ahead && !adopted;
                                // Never silent (the launch-wait invariant): a film opened on demand AFTER launch is a cut that
                                // was not pre-rolled — this one surface catches up while the others carry on.
                                if patient && !self.launching() { eprintln!("artlux-engine: mp4: '{sid}' {_path} opened on demand mid-show (no pre-roll) — this surface shows it from its first ready frame; the other outputs did not wait"); }
                                match opened {
                                    Ok(rx) => {
                                        // E3k: a next clip's colour space is judged HERE — the app has decoded no frame
                                        // of it yet. The engine draws BT.709 limited range (unspecified counts as it).
                                        let c = rx.colour();
                                        let ok = matches!(c.matrix, "bt709" | "?") && matches!(c.primaries, "bt709" | "?") && c.full_range != Some(true) && matches!(c.transfer, "bt709" | "iec61966-2-1" | "?");
                                        if ahead && !ok {
                                            eprintln!("artlux-engine: clock: {sid} not drawn ahead: colour {}/{}/{}/{:?} (the engine draws BT.709 limited only)", c.matrix, c.primaries, c.transfer, c.full_range);
                                            self.clip_bad.insert(sid.clone());
                                            crate::filmgate::close(rx);
                                            continue;
                                        }
                                        if !ok && self.judge.contains(sid) {
                                            crate::filmgate::close(rx);
                                            let why = format!("an MP4 in colour space {}/{}/{}/{:?} (the engine draws BT.709 limited range only)", c.matrix, c.primaries, c.transfer, c.full_range);
                                            if self.say_films { self.film_failed(sid, _path, &why); continue; }
                                            return Err(format!("track {sid}: {why}"));
                                        }
                                        let w = crate::mp4worker::Mp4Worker::start(self.gpu.clone(), rx, sid, patient);
                                        if self.say_films { w.hush(); }
                                        self.mp4s.insert(sid.clone(), (_path.clone(), w));
                                    }
                                    Err(e) if ahead => { eprintln!("artlux-engine: clock: {sid} not drawn ahead: MP4 {e}"); self.clip_bad.insert(sid.clone()); continue; }
                                    Err(e) if self.say_films => { if self.films_said.get(sid) == Some(_path) { self.film_broke(sid, _path, &e); } else { self.film_failed(sid, _path, &e); } continue; }
                                    Err(e) => return Err(format!("surface {sid}: MP4 {e}")),
                                }
                            }
                            if let Some((_, rx)) = self.mp4s.get(sid) {
                                // The loop region's wrap (evaluate_clock), folded into the file as the clock's time is.
                                let fold = |x: i64| if *dur_us > 0 { x - x.div_euclid(*dur_us) * dur_us } else { x };
                                let sh = rx.shift_us();
                                rx.set_wrap(v["mp4wrap"][sid].as_array().and_then(|a| Some((fold(a.first()?.as_i64()?) + sh, fold(a.get(1)?.as_i64()?) + sh))));
                                // O3-4: the worker's picture of that frame — ready, or asked for and waited on.
                                let silent = rx.silent_for();
                                let first = self.say_films && !ahead && self.films_said.get(sid) != Some(_path);
                                if let Some(e) = rx.fault().filter(|_| first) { self.film_failed(sid, _path, &e); continue; }
                                match crate::prof::time("mp4", || rx.picture(local + rx.shift_us())) {
                                    Ok(Some(pic)) => {
                                        self.pictures.insert(sid.clone(), pic); self.gens.insert(sid.clone(), key);
                                        // The host keeps the old picture under a film until it is there, and could only guess when.
                                        if first {
                                            self.films_said.insert(sid.clone(), _path.clone());
                                            self.films_failed.remove(sid);
                                            say(&serde_json::json!({ "type": "filmReady", "key": sid, "path": _path }));
                                        }
                                    }
                                    Ok(None) if first && silent > std::time::Duration::from_secs(10) => self.film_failed(sid, _path, "the decoder gave no picture in 10 s"),
                                    Ok(None) => {}   // a launch film still decoding to the clock: nothing there yet (black)
                                    Err(e) if ahead => { eprintln!("artlux-engine: clock: {sid} not drawn ahead: {e}"); self.clip_bad.insert(sid.clone()); }
                                    Err(e) if first => self.film_failed(sid, _path, &e),
                                    Err(e) if self.say_films => self.film_broke(sid, _path, &e),
                                    // ONE FILM'S DECODER FAILED: that film is reopened next tick and its last picture stays.
                                    // Failing the frame, as before, failed EVERY frame — every output and the whole wire
                                    // dark until main's watchdog restarted the engine 3 s later (2026-12-20).
                                    Err(e) => { eprintln!("artlux-engine: mp4: surface {sid}: {e} — reopening it, its last picture held"); self.mp4s.remove(sid); }
                                }
                            }
                        }
                    }
                    #[cfg(not(windows))]
                    { let _ = dur_us; self.pictures.remove(sid); }
                }
                Source::Camera(c) => {
                    // A live source: the NEWEST frame the shared reader has (as the app draws its newest), drawn
                    // when it is a new one. A surface only a projector shows is opened here on first use.
                    #[cfg(windows)]
                    {
                        if !self.cams.contains_key(sid) {
                            if let Some(fp) = v["camfp"][sid].as_array() { self.try_resolve(sid, c, fp); }
                            if self.ensure_camera(sid, c).is_err() { self.pictures.remove(sid); continue; }
                        }
                        let (_, rx, last) = self.cams.get_mut(sid).unwrap();
                        if let Some((seq, g)) = rx.latest() {
                            if seq != *last || !self.pictures.contains_key(sid) {
                                *last = seq;
                                let conv = self.conv.get_or_insert_with(|| crate::yuv::GpuConvert::new(&self.gpu));
                                let pic = crate::cam::picture(&self.gpu, conv, g.as_ref().unwrap(), c.app).map_err(|e| format!("surface {sid}: camera {e}"))?;
                                drop(g);
                                self.pictures.insert(sid.clone(), pic);
                                self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 2);
                            }
                        }
                        // No frame yet: nothing drawn (black), as the app before its first frame.
                    }
                    #[cfg(not(windows))]
                    { let _ = c; self.pictures.remove(sid); }
                }
                // Held (the app's guard froze it): the last frame stays, as the app's does.
                Source::Shader(spec) if spec.hold && self.pictures.contains_key(sid) => {}
                // A plain colour is one of these: drawn in every tick, each made its composites and the lights new as well.
                // (On a projector directly it has a second picture, at that size: drawn as ever.)
                Source::Shader(spec) if self.pictures.contains_key(sid) && self.shaders.get(sid).is_some_and(|r| r.stands(spec, &v["shader"][sid])) && !self.projectors.iter().any(|(_, s, _)| s == sid) => {}
                Source::Shader(spec) => {
                    // Compiled on first use too: a surface shown only by a projector or the 3D view is drawn
                    // without the LED verdict having seen it. A text that will not compile draws nothing.
                    if self.shaders.get(sid).is_none_or(|r| !r.fits(spec)) {
                        match crate::shader::Runner::new(&self.gpu, spec) {
                            Ok(r) => { self.shaders.insert(sid.clone(), r); }
                            Err(e) => { eprintln!("artlux-engine: surface {sid}: shader: {}", e.lines().next().unwrap_or("")); self.pictures.remove(sid); continue; }
                        }
                    }
                    if !self.pictures.contains_key(sid) { eprintln!("artlux-engine: surface {sid}: shader drawn by the engine ({}x{}, {} inputs{})", spec.w, spec.h, spec.inputs.len(), if spec.last_frame { ", feedback" } else { "" }); }
                    let st = v["times"][sid].as_f64().unwrap_or(t);   // a timeline clip: its clip-local time
                    let tex = self.shaders.get_mut(sid).unwrap().render(&self.gpu, spec.w, spec.h, st, &v["shader"][sid]);
                    self.pictures.insert(sid.clone(), Picture::gpu_frame(spec.w, spec.h, tex, [0, 0, spec.w, spec.h]));
                    // On an engine projector: drawn again at that output's own size (the largest, if several).
                    let css = self.projectors.iter().filter(|(_, s, _)| s == sid).filter_map(|(_, _, o)| Some((o["css"][0].as_f64()?, o["css"][1].as_f64()?))).max_by(|a, b| (a.0 * a.1).total_cmp(&(b.0 * b.1)));
                    match css {
                        Some((cw, ch)) => {
                            let (pw, ph) = crate::shader::size_for(cw * ch, spec.w as f64 / spec.h.max(1) as f64);
                            let key = format!("{sid}@proj");
                            if !self.shaders.contains_key(&key) {
                                if let Ok(r) = crate::shader::Runner::new(&self.gpu, spec) { self.shaders.insert(key.clone(), r); }
                            }
                            if let Some(r) = self.shaders.get_mut(&key) {
                                let tex = r.render(&self.gpu, pw, ph, st, &v["shader"][sid]);
                                self.proj_pictures.insert(sid.clone(), Picture::gpu_frame(pw, ph, tex, [0, 0, pw, ph]));
                            }
                        }
                        None => { self.proj_pictures.remove(sid); }
                    }
                    self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 2);
                }
                // E2: the app's own raster, as it last shipped it (black until the first arrives — it is sent
                // before the document that names it, so that is never on the wire).
                Source::Raster => {
                    match self.rasters.get(sid) {
                        Some((g, pic)) => {
                            let key = (*g << 2) | 1;
                            if self.gens.get(sid) != Some(&key) || !self.pictures.contains_key(sid) {
                                self.pictures.insert(sid.clone(), Picture { w: pic.w, h: pic.h, rgba: pic.rgba.clone(), mips: pic.mips, crop: pic.crop, tex: pic.tex.clone() });
                                self.gens.insert(sid.clone(), key);
                            }
                        }
                        None => { self.pictures.remove(sid); }
                    }
                    match self.rasters.get(&format!("{sid}@proj")) {
                        Some((_, pic)) => { self.proj_pictures.insert(sid.clone(), Picture { w: pic.w, h: pic.h, rgba: pic.rgba.clone(), mips: pic.mips, crop: pic.crop, tex: pic.tex.clone() }); }
                        None => { self.proj_pictures.remove(sid); }
                    }
                }
                // E2: tracking blobs, drawn from what the app drew this frame (blobs.rs). No instances this
                // tick (the app has not drawn the surface yet): transparent, as the app's canvas starts.
                Source::Blobs(w, h) => {
                    if self.blobs.is_none() { self.blobs = Some(crate::blobs::Blobs::new(&self.gpu)); }
                    let f = |k: &str| -> Vec<f32> { v["blobs"][sid][k].as_array().into_iter().flatten().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect() };
                    let tex = self.blobs.as_ref().unwrap().render(&self.gpu, *w, *h, &f("b"), &f("t"));
                    self.pictures.insert(sid.clone(), Picture::gpu_frame(*w, *h, tex, [0, 0, *w, *h]));
                    self.gen += 1; self.gens.insert(sid.clone(), self.gen << 2 | 2);
                }
                // VP3-2: the world from the tracked camera, every tick (the camera moves at the tracker's rate, not the
                // document's) — redrawn only when the pose, the size or a picture it shows changed (vpworld.rs key).
                Source::VpCamera(vp) if vp.full => {
                    // VP3-4: the FULL look — an offscreen view3d presenter on its own thread, fed here, asked for one frame
                    // per tick; its newest FINISHED frame becomes the picture (a frame not ready by this tick: the last
                    // picture stays — a tick never waits on the GPU or the presenter).
                    let (w, h) = vp_size(vp);
                    if !self.vp_full.contains_key(sid) {
                        match crate::prof::time("vpfull.new", || VpFull::new(&self.gpu, sid, &vp.cam, w, h)) {
                            Some(r) => { self.vp_full.insert(sid.clone(), r); }
                            None => { eprintln!("artlux-engine: VP world (full look): no presenter thread for surface {sid}"); self.pictures.remove(sid); continue; }
                        }
                    }
                    let r = self.vp_full.get_mut(sid).unwrap();
                    {
                        let mut sh = crate::prof::time("vpfull.lock", || r.shared.lock().unwrap());
                        if r.src != vp.world3d {
                            r.src = vp.world3d.clone();
                            r.ver += 1;
                            sh.scene = Some((r.ver, Arc::new(crate::prof::time("vpfull.parse", || crate::view3d::Scene::parse(&vp.world3d).for_camera()))));
                        }
                        // The pictures its screens wear (never its own: last tick's picture of another surface at worst).
                        for (k, p) in &self.pictures {
                            if k == sid { continue; }
                            let Some(&g) = self.gens.get(k) else { continue };
                            if r.published.get(k) != Some(&g) {
                                sh.pictures.insert(k.clone(), (g, Arc::new(Picture { w: p.w, h: p.h, rgba: p.rgba.clone(), mips: p.mips, crop: p.crop, tex: p.tex.clone() })));
                                r.published.insert(k.clone(), g);
                            }
                        }
                        sh.pictures.retain(|k, _| self.pictures.contains_key(k) && k != sid);
                        r.published.retain(|k, _| self.pictures.contains_key(k) && k != sid);
                        // The lights in the world: this tick's resolved heads (check_bytes resolves them while one is open).
                        if *sh.beams != self.light_beams { sh.beams = Arc::new(self.light_beams.clone()); sh.beams_gen += 1; }
                    }
                    r.sink.tick.fetch_add(1, std::sync::atomic::Ordering::Release);
                    let done = crate::prof::time("vpfull.out", || r.sink.out.lock().unwrap().clone());
                    let fresh = done.filter(|(g, _)| *g != r.taken).map(|(g, tex)| { r.taken = g; tex });
                    crate::prof::time("vp.out", || self.vp_out(sid, w, h, fresh, vp.stops));
                }
                Source::VpCamera(vp) => {
                    let kept = match self.vp_worlds.get_mut(sid) {
                        Some(r) if r.fits(&vp.cam, &vp.world) => true,
                        Some(r) if r.camera() == vp.cam => r.rebase(&vp.world),   // UX6: a world switch keeps the renderer
                        _ => false,
                    };
                    if !kept {
                        // BUILT OFF THIS THREAD (2026-12-21): until the renderer is ready the surface keeps what it shows
                        // (nothing, for a new one) and every other output carries on.
                        let same = |c: &String, w: &Value| c == &vp.cam && w == &vp.world;
                        match self.vp_building.get_mut(sid) {
                            Some((c, w, Some(rx))) if same(c, w) => match rx.try_recv() {
                                Ok(Some(r)) => { self.vp_building.remove(sid); self.vp_worlds.insert(sid.clone(), r); }
                                Ok(None) | Err(std::sync::mpsc::TryRecvError::Disconnected) => {
                                    // The world was refused (the verdict reported why, for the LEDs) — remembered, not rebuilt.
                                    self.vp_building.insert(sid.clone(), (vp.cam.clone(), vp.world.clone(), None));
                                    self.pictures.remove(sid); continue;
                                }
                                Err(std::sync::mpsc::TryRecvError::Empty) => continue,
                            },
                            Some((c, w, None)) if same(c, w) => { self.pictures.remove(sid); continue; }
                            _ => {
                                let (tx, rx) = std::sync::mpsc::channel();
                                let (gpu, s2, cam, world) = (self.gpu.clone(), sid.clone(), vp.cam.clone(), vp.world.clone());
                                let spawned = std::thread::Builder::new().name(format!("vpworld:{sid}")).spawn(move || {
                                    let _ = tx.send(crate::vpworld::VpWorld::new(&gpu, &s2, &cam, &world));
                                });
                                if spawned.is_err() { self.pictures.remove(sid); continue; }
                                self.vp_building.insert(sid.clone(), (vp.cam.clone(), vp.world.clone(), Some(rx)));
                                continue;
                            }
                        }
                    }
                    let (w, h) = vp_size(vp);
                    let r = self.vp_worlds.get_mut(sid).unwrap();
                    // The pictures the world's meshes wear (never its own — last tick's picture of another surface at worst).
                    let mut pics: HashMap<String, (u64, Arc<Picture>)> = HashMap::new();
                    for k in r.surfaces() {
                        if &k == sid { continue; }
                        if let (Some(&g), Some(p)) = (self.gens.get(&k), self.pictures.get(&k)) {
                            pics.insert(k, (g, Arc::new(Picture { w: p.w, h: p.h, rgba: p.rgba.clone(), mips: p.mips, crop: p.crop, tex: p.tex.clone() })));
                        }
                    }
                    let has = self.pictures.get(sid).is_some_and(|p| p.w == w && p.h == h);
                    let fresh = crate::prof::time("vpworld", || r.render(&self.gpu, &pics, w, h, has));
                    crate::prof::time("vp.out", || self.vp_out(sid, w, h, fresh, vp.stops));
                }
                Source::Comp(_) => {}   // composited below, once its tracks are drawn
                Source::Slice(..) => {}  // E6f: cut below, once every other picture is drawn
                Source::Key(_) => {}     // VP-K K2: keyed below, from the pictures drawn above
                Source::None => { self.pictures.remove(sid); }
            }
        }
        // E3a: the timeline composites, from the tracks' pictures drawn above (comp.rs).
        let comps: Vec<(String, CompSpec)> = doc.sources.iter().filter_map(|(k, s)| if let Source::Comp(c) = s { Some((k.clone(), c.clone())) } else { None }).collect();
        for (sid, spec) in comps { crate::prof::time("comp", || self.composite(&sid, &spec, v)); }
        self.comp_copies.clear();
        // VP-K K2: the keys, from the pictures drawn above (the feed, the world) — before the slices, so a slice of a key works.
        let keys: Vec<(String, KeySpec)> = doc.sources.iter().filter_map(|(k, s)| if let Source::Key(c) = s { Some((k.clone(), c.clone())) } else { None }).collect();
        for (sid, spec) in keys { self.key_plates.insert(sid.clone(), spec.plate.clone()); crate::prof::time("keyed", || self.keyed(&sid, &spec)); }
        // VP-K K7-3: the SDI program outs — each OPEN card gets this tick's new picture of its surface (sdiout.rs: a pack
        // pass and a read-back, never waited for). Key & fill plays a key's premultiplied foreground + its matte.
        #[cfg(windows)]
        if crate::sdiout::on() {
            let mut outs = std::mem::take(&mut self.sdi_outs);
            let gpu = self.gpu.clone();
            outs.tick(&gpu, &mut |s: &crate::sdiout::Spec| {
                let plate = self.key_plates.get(&s.surface).cloned();
                let (pw, ph, fps) = match plate.as_deref().and_then(|p| self.pictures.get(p).map(|pic| (pic.w, pic.h, crate::plate::fps_of(p).unwrap_or(0.0)))) { Some(x) => x, None => (1920, 1080, 0.0) };
                let gen = self.gens.get(&s.surface).copied().unwrap_or(0);
                let tex = if s.key_fill { self.keyers.get(&s.surface).and_then(|(k, _)| k.matte().cloned())? } else { self.visible_texture(&s.surface)?.0 };
                Some(crate::sdiout::Source { tex, gen, w: pw, h: ph, fps })
            });
            self.sdi_outs = outs;
        }
        // E6f: the slices, from the pictures drawn above (a slice of a composite included; slices do not nest).
        let slices: Vec<(String, String, [f64; 4])> = doc.sources.iter().filter_map(|(k, s)| if let Source::Slice(of, r) = s { Some((k.clone(), of.clone(), *r)) } else { None }).collect();
        for (sid, of, r) in slices { crate::prof::time("sliced", || self.slice(&sid, &of, r)); }
        // Twin cameras waiting for the app's picture: resolve with the fingerprint this tick carries, then the
        // document is answered AGAIN (serve.rs) — the engine may own it now.
        #[cfg(windows)]
        {
            let waiting: Vec<(String, String)> = self.pending_cams.iter().map(|(k, l)| (k.clone(), l.clone())).collect();
            for (sid, _) in waiting {
                let Some(Source::Camera(c)) = doc.sources.get(&sid) else { continue }; let c = c.clone();
                if let Some(fp) = v["camfp"][&sid].as_array() { if self.try_resolve(&sid, &c, fp) { self.pending_cams.remove(&sid); self.redo = true; } }
            }
        }
        Ok(())
    }

    /// UX6: publish a VP_CAMERA surface's picture through its exposure (vpgrade.rs). `fresh` = a newly drawn picture, or
    /// None (nothing moved) — then only an exposure change since the last grade re-publishes, from the kept raw picture.
    fn vp_out(&mut self, sid: &str, w: u32, h: u32, fresh: Option<wgpu::Texture>, stops: f32) {
        let raw = match fresh {
            Some(t) => t,
            None => match self.vp_raw.get(sid) {
                Some((rw, rh, t, at)) if *at != stops && *rw == w && *rh == h => t.clone(),
                _ => return,
            },
        };
        let tex = if stops.abs() < 1e-4 { raw.clone() } else { self.vp_grade.apply(&self.gpu, &raw, w, h, stops) };
        self.vp_raw.insert(sid.to_string(), (w, h, raw, stops));
        self.pictures.insert(sid.to_string(), Picture::gpu_frame(w, h, tex, [0, 0, w, h]));
        self.gen += 1; self.gens.insert(sid.to_string(), self.gen << 2 | 2);
    }

    fn place_and_send(&mut self, doc: &mut Doc, v: &Value, brightness: f32, viewing: bool) -> Result<(), String> {
        // E3f: each light's channels as the ENGINE solved them this tick (lightpack.rs, checked against the
        // app's). E1f-2's fallback: the host's, as ITS precedence stack wrote them — for a tick the engine did not
        // solve (a document it does not have yet, an older host with no profiles). None at all = a light nobody
        // could describe, which writes nothing, exactly as packUniverses does.
        for &i in &doc.lights {
            let id = doc.pfix[i].id.clone();
            if let Some(b) = self.light_solved.get(&id) { doc.pfix[i].light_channels = b.clone(); continue; }
            doc.pfix[i].light_channels = v["lights"][&id].as_array()
                .map(|a| a.iter().map(|x| x.as_u64().unwrap_or(0).min(255) as u8).collect()).unwrap_or_default();
        }
        // (A light with no surface has no picture: its bytes stay, whatever `over` says.)
        for &i in &doc.lights { doc.pfix[i].over = if doc.lfix[i].surface_id.is_string() { v["over"][&doc.pfix[i].id].as_f64().unwrap_or(0.0) } else { 0.0 }; }
        // The lights a picture can cover: what they are THIS tick, and what they were in the one before (`led_own`).
        let own: Vec<(usize, Vec<u8>, f64)> = if !v["over"].is_object() { Vec::new() } else {
            doc.lights.iter().filter(|&&i| doc.lfix[i].surface_id.is_string()).map(|&i| (i, doc.pfix[i].light_channels.clone(), doc.pfix[i].over)).collect()
        };
        let own_before = std::mem::replace(&mut self.led_own, (doc.rev, own));
        // A held picture is retired by the incoming film's first frame (it set a generation), or by HOLD_MAX — after which
        // the surface shows what it really has: nothing, as before holding existed.
        {
            let (gens, pictures) = (&self.gens, &mut self.pictures);
            self.held.retain(|k, at| {
                if gens.contains_key(k) { return false; }
                if at.elapsed() > HOLD_MAX { pictures.remove(k); return false; }
                true
            });
        }
        // O2-1 — NOTHING CHANGED, NOTHING SAMPLED. The canonical buffer is a pure function of the document (fixtures,
        // surfaces), the brightness and each surface's picture (by generation) and opacity; a still show re-drew the
        // atlas, re-sampled and read back every LED every tick. Same key: the last buffer is packed and sent again (the
        // lights' bytes are packed fresh every tick — they are not in this buffer).
        let key = {
            use std::hash::{Hash, Hasher};
            let mut h = std::collections::hash_map::DefaultHasher::new();
            (doc.rev, brightness.to_bits()).hash(&mut h);
            for s in &doc.surfaces { (&s.id, self.gens.get(&s.id), self.pictures.contains_key(&s.id), doc.opacity.get(&s.id).map(|o| o.to_bits())).hash(&mut h); }
            h.finish()
        };
        // O3-2 — THE LED READ-BACK IS PIPELINED (owner, 2026-11-26: "yes" to one tick of LED latency). This tick's pass
        // is SUBMITTED and its read-back left in flight; the one submitted LAST tick — normally long finished — is
        // collected and sent. The render thread no longer waits for the GPU to sample, copy and map the LEDs of the
        // frame it just drew. Two exceptions wait for the pass just submitted, as before: the very first frame (nothing
        // older to send) and a NEW DOCUMENT (an older buffer is laid out for the old fixtures — packed against the new
        // ones it would put every LED at the wrong offset). An unchanged key (O2-1) submits nothing.
        let mut prev = self.led_pending.take();
        if key != self.led_key {
            let fd = compose::FrameDoc { fixtures: &doc.lfix, surfaces: &doc.surfaces, pictures: &self.pictures, opacity: &doc.opacity, brightness };
            if self.led_plan.as_ref().map(|p| p.0) != Some(doc.rev) {
                self.led_plan = Some((doc.rev, crate::prof::time("leds.plan", || compose::LedPlan::new(&self.gpu, &fd))));
            }
            let plan = self.led_plan.as_ref().and_then(|p| p.1.as_ref());
            match crate::prof::time("leds", || plan.map(|pl| compose::frame_submit_with(&self.gpu, &fd, Some((&mut self.cache, &self.gens)), pl)).transpose()) {
                Ok(Some(p)) => self.led_pending = Some((doc.rev, p)),
                Ok(None) => { self.led_raw = Vec::new(); self.led_raw_rev = doc.rev; prev = None; }   // no LEDs (an older pass in flight is stale)
                Err(e) => { self.led_key = 0; return Err(e.to_string()); }
            }
            self.led_key = key;
        }
        // ARTLUX_ENGINE_LED_SYNC=1: the pass just submitted is collected in THIS tick (no LED latency) — the fallback,
        // and the A/B for what the pipelining costs or saves on a given show.
        static SYNC: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
        if *SYNC.get_or_init(|| std::env::var("ARTLUX_ENGINE_LED_SYNC").is_ok_and(|v| v == "1")) && prev.is_none() { prev = self.led_pending.take(); }
        let gpu = self.gpu.clone();
        let collect = |p: crate::PendingRead| -> Result<Vec<u8>, String> {
            let at = std::time::Instant::now();
            let r = p.wait(&gpu).map_err(|e| e.to_string());
            crate::prof::add("leds.wait", at.elapsed());
            r
        };
        let mut fresh = false;
        if let Some((rev, p)) = prev {
            match collect(p) { Ok(b) => { self.led_raw = b; self.led_raw_rev = rev; fresh = true; } Err(e) => { self.led_key = 0; return Err(e); } }
        }
        if self.led_raw_rev != doc.rev {
            if let Some((rev, p)) = self.led_pending.take() {
                match collect(p) { Ok(b) => { self.led_raw = b; self.led_raw_rev = rev; fresh = true; } Err(e) => { self.led_key = 0; return Err(e); } }
            }
        }
        if self.led_raw_rev != doc.rev { return Ok(()); }   // nothing drawn for this document yet (a failed pass): send nothing
        let raw = std::mem::take(&mut self.led_raw);
        if viewing { crate::prof::time("view", || self.publish_view(doc, &raw, fresh)); }
        if !doc.owns { self.led_raw = raw; return Ok(()); }
        // A pass still in flight = the buffer shows the tick BEFORE this one (O3-2). A cut from a hand's colour to a film
        // would else lay this tick's "all film" over the last tick's picture, in which the film was still silent: one black
        // frame on the lamps. So those lights take the bytes and the `over` of the tick their picture is of. Every other
        // light, and all of them for a host that sends no `over`, goes out at once as ever.
        if self.led_pending.is_some() && own_before.0 == doc.rev {
            // (`get_mut`: a host may send another document under the same `rev`.)
            for (i, bytes, over) in own_before.1 { if let Some(f) = doc.pfix.get_mut(i) { f.light_channels = bytes; f.over = over; } }
        }
        let frame = crate::prof::time("pack", || {
            let dests = doc.pack_plan.pack(&raw, &doc.pfix, &doc.lut);   // O4-2: the routing decided at load
            wire::encode_frame(&dests, doc.port)
        });
        self.led_raw = raw;   // kept for the next tick's O2-1 key
        crate::prof::time("send", || self.send(&frame));
        self.frames += 1;
        Ok(())
    }

    /// The SENDER's own counters (packets/s, frames/s incl. keep-alive, universes in the last frame) — the same
    /// numbers the app's output engine reports, from the same core. Reported with each `sent`, so while the
    /// engine owns the wire the operator's LIVE / pps readout is the wire's truth and not the muted app's zeros.
    pub fn wire_stats(&self) -> (u32, u32, u32) {
        self.out.as_ref().map(|o| { let s = o.stats(); (s.pps, s.fps, s.universes) }).unwrap_or((0, 0, 0))
    }

    pub fn close(&mut self) {
        if let Some(o) = self.out.take() { o.close(); }
        if let Some((proxy, _)) = &self.outputs { let _ = proxy.send_event(crate::outputs::Cmd::Quit); }
    }
}

// ── E6a: A BAKE DRAWN BY THE ENGINE ──────────────────────────────────────────────────────────────────────────
// The app keeps the bake's ORCHESTRATION (plugins/bake bakeRunner.ts): it steps its clock frame by frame, runs the
// show's evaluation at each step (the state machine, scenes, automation) and settles its own decoders, so the
// document and the tick it sends describe exactly that frame. The engine draws the surface from them — the same
// sources the wire and the projectors read, at the app's STEPPED clock (never its own: a bake's clock does not
// run) — scales it to the file's size and encodes it (encode.rs). The picture never crosses a process; one frame
// is one request, answered when it is in the encoder, so nothing is coalesced and nothing dropped.
#[cfg(windows)]
impl Runtime {
    /// `{"type":"bakeBegin", surface, path, w, h, fps, bitrate, audio}` → the encoder's name.
    pub fn bake_begin(&mut self, m: &Value) -> Result<Value, String> {
        if self.bake.is_some() { return Err("a bake is already in flight in the engine".into()); }
        let doc = self.doc.as_ref().ok_or("the engine has no document yet")?;
        let sid = m["surface"].as_str().ok_or("no surface named")?.to_string();
        match doc.sources.get(&sid) {
            None => return Err(format!("the engine's document has no surface {sid}")),
            Some(Source::None) => return Err("the engine does not draw this surface's content".into()),
            Some(Source::Spout(_) | Source::Ndi(_) | Source::Scene(_) | Source::Camera(_) | Source::Blobs(..) | Source::VpCamera(_) | Source::Plate(_) | Source::Key(_)) => return Err("a live source — it shows whatever arrives, and stepping a clock does not move it".into()),
            _ => {}
        }
        let s = crate::encode::Settings {
            w: m["w"].as_u64().unwrap_or(0) as u32, h: m["h"].as_u64().unwrap_or(0) as u32,
            fps: m["fps"].as_f64().unwrap_or(0.0), bitrate: m["bitrate"].as_u64().unwrap_or(8_000_000) as u32,
            audio: m["audio"].as_bool().unwrap_or(false),
        };
        let path = m["path"].as_str().ok_or("no file named")?;
        let out = crate::encode::Mp4Writer::create(path, &s)?;   // E6b: encoded on its own thread
        let encoder = out.encoder().to_string();
        eprintln!("artlux-engine: bake: surface {sid} → {path} ({}x{} @ {} fps, {encoder}{})", s.w, s.h, s.fps, if s.audio { ", AAC" } else { "" });
        self.bake = Some(Bake { out, scaler: crate::bakescale::Scaler::new(&self.gpu, s.w, s.h), surface: sid, w: s.w, h: s.h, draw_ms: 0.0, read_ms: 0.0, enc_ms: 0.0, started: std::time::Instant::now(), blank: 0 });
        Ok(serde_json::json!({ "encoder": encoder }))
    }

    /// `{"type":"bakeFrame", tick, pcm?}` — `tick` is exactly the live tick for this frame (nativeLink.frame), `pcm`
    /// this frame's sound (interleaved stereo f32, base64), written before the picture as the app's bake does.
    pub fn bake_frame(&mut self, m: &Value) -> Result<Value, String> {
        let Some(mut doc) = self.doc.take() else { return Err("the engine has no document".into()) };
        let r = self.bake_frame_with(&mut doc, m);
        self.doc = Some(doc);
        r
    }

    fn bake_frame_with(&mut self, doc: &mut Doc, m: &Value) -> Result<Value, String> {
        use base64::Engine as _;
        if self.bake.is_none() { return Err("no bake in flight".into()); }
        let v = &m["tick"];
        if v["rev"].as_u64() != Some(doc.rev) { return Err(format!("a frame of document {} — the engine has document {}", v["rev"], doc.rev)); }
        let (Some(ph), Some(st)) = (v["ph"].as_f64(), v["t"].as_f64()) else { return Err("a frame with no time".into()) };
        // The surface must still be one the engine draws: a document that changed under the bake (the surface's
        // content swapped, a binding made live) would otherwise record black frames that look like a finished file.
        match doc.sources.get(&self.bake.as_ref().unwrap().surface) {
            None | Some(Source::None) => return Err("the engine no longer draws this surface — its content changed under the bake".into()),
            _ => {}
        }
        let t0 = std::time::Instant::now();
        // AT THE APP'S STEPPED CLOCK: the lanes, the clips and the video frames all from (ph, t) as sent.
        self.draw_at = Some((ph, st));
        self.evaluate_lanes(doc, v);
        let ev = self.evaluate_clock(doc, v);
        self.draw_sources(doc, ev.as_ref().unwrap_or(v))?;
        let t1 = std::time::Instant::now();
        let b = self.bake.as_mut().unwrap();
        let (w, h) = (b.w, b.h);
        let mut nv12 = false;
        let px = match self.pictures.get(&b.surface) {
            // The picture at the file's size (bakescale.rs): the CONTENT only, filling the frame — the warp, blend
            // and calibration stay live and apply to the file later (docs/BAKE.md).
            // E6c: NV12 straight from the GPU where the width allows (a multiple of 4), else RGBA for the CPU.
            Some(p) if b.scaler.gpu_nv12() => { let f = b.scaler.frame_nv12(&self.gpu, p, self.gens.get(&b.surface).copied().unwrap_or(0))?; nv12 = true; f }
            Some(p) => b.scaler.frame(&self.gpu, p, self.gens.get(&b.surface).copied().unwrap_or(0))?,
            None => { b.blank += 1; vec![0u8; (w * h * 4) as usize] }   // drew nothing this frame: black, as the app's canvas
        };
        let t2 = std::time::Instant::now();
        if let Some(s) = m["pcm"].as_str() {
            let raw = base64::engine::general_purpose::STANDARD.decode(s).map_err(|e| format!("sound: {e}"))?;
            let pcm: Vec<f32> = raw.chunks_exact(4).map(|q| f32::from_le_bytes([q[0], q[1], q[2], q[3]])).collect();
            b.out.audio(pcm)?;
        }
        // The pictures are premultiplied (and opaque where a video is): the colour video is the surface over black.
        if nv12 { b.out.frame_nv12(px)?; } else { b.out.frame(px)?; }   // queued to the encoder thread; the next frame is drawn meanwhile
        let t3 = std::time::Instant::now();
        b.draw_ms += (t1 - t0).as_secs_f64() * 1000.0;
        b.read_ms += (t2 - t1).as_secs_f64() * 1000.0;
        b.enc_ms += (t3 - t2).as_secs_f64() * 1000.0;
        Ok(serde_json::json!({ "frame": b.out.frames() }))
    }

    /// `{"type":"bakeEnd"}` → the file is closed; what it holds and what it cost.
    pub fn bake_end(&mut self) -> Result<Value, String> {
        let b = self.bake.take().ok_or("no bake in flight")?;
        let (frames, audio, encoder, path) = (b.out.frames(), b.out.audio_samples(), b.out.encoder().to_string(), b.out.path.clone());
        let f0 = std::time::Instant::now();
        let enc_total = b.out.finish()?;
        let n = frames.max(1) as f64;
        let secs = b.started.elapsed().as_secs_f64();
        eprintln!("artlux-engine: bake: {frames} frame(s){} written to {path} in {secs:.1} s ({encoder}); per frame: draw {:.2} ms, read back {:.2} ms, handed to the encoder {:.2} ms (encoding {:.2} ms on its own thread); queue drained and file closed in {:.0} ms{}",
            if audio > 0 { format!(" + {audio} sample(s) of sound") } else { String::new() },
            b.draw_ms / n, b.read_ms / n, b.enc_ms / n, enc_total / n, f0.elapsed().as_secs_f64() * 1000.0,
            if b.blank > 0 { format!("; {} frame(s) the surface drew nothing (black)", b.blank) } else { String::new() });
        Ok(serde_json::json!({ "frames": frames, "audioSamples": audio, "encoder": encoder, "path": path, "blank": b.blank,
            "drawMs": b.draw_ms / n, "readMs": b.read_ms / n, "handMs": b.enc_ms / n, "encodeMs": enc_total / n, "seconds": secs }))
    }

    /// `{"type":"bakeCancel"}`: the encoder is dropped unfinished and the half file deleted — a file that plays for
    /// most of its length and then stops reads as a finished one.
    pub fn bake_cancel(&mut self) -> Result<Value, String> {
        if let Some(b) = self.bake.take() {
            let path = b.out.path.clone();
            drop(b);
            let _ = std::fs::remove_file(&path);
            eprintln!("artlux-engine: bake: cancelled, {path} removed");
        }
        Ok(Value::Null)
    }
}

#[cfg(not(windows))]
impl Runtime {
    pub fn bake_begin(&mut self, _m: &Value) -> Result<Value, String> { Err("the engine encodes a bake with Media Foundation — Windows only so far".into()) }
    pub fn bake_frame(&mut self, _m: &Value) -> Result<Value, String> { Err("no bake in flight".into()) }
    pub fn bake_end(&mut self) -> Result<Value, String> { Err("no bake in flight".into()) }
    pub fn bake_cancel(&mut self) -> Result<Value, String> { Ok(Value::Null) }
}

#[cfg(windows)]
impl Runtime {
    /// The surface's camera, read SHARED: resolved by label (one camera of that name and vid:pid), or — twins —
    /// by the picture resolution already made (`resolved`). Refused, with the reason, when the engine cannot
    /// draw it as the app does: not a camera Media Foundation lists, twins not identified yet, or a holder
    /// streaming MJPEG (the engine's own MJPEG decode is not measured against Chromium's yet — step 3).
    fn ensure_camera(&mut self, sid: &str, c: &CamSpec) -> Result<(), String> {
        if self.cams.get(sid).is_some_and(|(l, _, _)| l == &c.label) { return Self::mjpeg_check(&self.cams[sid].1); }
        let link = match self.resolved.get(&(sid.to_string(), c.label.clone())) {
            Some(l) => l.clone(),
            None => match crate::cam::resolve(&c.label, None, c.app) {
                Ok((l, _)) => l,
                Err(e) if c.twins || e.contains("picture is needed") => {
                    self.pending_cams.insert(sid.to_string(), c.label.clone());
                    return Err(format!("identifying which \"{}\" by its picture ({e})", c.label));
                }
                Err(e) => return Err(e),
            },
        };
        let rx = crate::camshared::SharedIn::open(&link).map_err(|e| format!("camera \"{}\": {e}", c.label))?;
        Self::mjpeg_check(&rx)?;
        self.cams.insert(sid.to_string(), (c.label.clone(), rx, 0));
        Ok(())
    }

    fn mjpeg_check(rx: &crate::camshared::SharedIn) -> Result<(), String> {
        if rx.controller.starts_with("MJPG") { Err(format!("the app's camera streams MJPEG ({}) — the engine's MJPEG decode is not yet measured against the app's", rx.controller)) } else { Ok(()) }
    }

    /// Twins: resolve by the app's fingerprint `fp`. True once resolved (kept for this surface and label).
    fn try_resolve(&mut self, sid: &str, c: &CamSpec, fp: &[Value]) -> bool {
        let fp: Vec<u8> = fp.iter().map(|x| x.as_u64().unwrap_or(0).min(255) as u8).collect();
        match crate::cam::resolve(&c.label, Some(&fp), c.app) {
            Ok((link, why)) => { eprintln!("artlux-engine: camera \"{}\" for surface {sid}: {why}", c.label); self.resolved.insert((sid.to_string(), c.label.clone()), link); true }
            Err(e) => { eprintln!("artlux-engine: camera \"{}\" for surface {sid}: {e}", c.label); false }
        }
    }
}

type FileStamp = Option<(u64, Option<std::time::SystemTime>)>;
/// A film given up: the file as it was, how often it was tried since it was said, and when it is tried again (never, when
/// the error is about the file itself).
struct GivenUp { path: String, stamp: FileStamp, looked: std::time::Instant, tries: u32, again: Option<std::time::Instant> }
/// A film that broke after its first picture, and until when it is left alone.
struct Broken { path: String, tries: u32, until: std::time::Instant }
fn file_stamp(p: &str) -> FileStamp { std::fs::metadata(p).ok().map(|m| (m.len(), m.modified().ok())) }

/// How many pictures nobody shows are kept, so that going back to the last few loads nothing.
const IDLE_KEPT: usize = 4;
/// What to forget of `all`: those not `used`, but for the IDLE_KEPT that left last. `idle` remembers who left when.
fn let_go<'a>(idle: &mut Vec<String>, all: impl Iterator<Item = &'a String>, used: impl Fn(&str) -> bool) -> Vec<String> {
    let new: Vec<String> = all.filter(|k| !used(k) && !idle.contains(k)).cloned().collect();
    idle.retain(|k| !used(k));
    idle.extend(new);
    let n = idle.len().saturating_sub(IDLE_KEPT);
    idle.drain(..n).collect()
}

/// One line to the host, at once.
pub(crate) fn say(line: &Value) {
    use std::io::Write;
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
}

fn name_of(d: &Value, sid: &str) -> String {
    d["surfaces"].as_array().into_iter().flatten().find(|s| s["id"] == sid).and_then(|s| s["name"].as_str()).unwrap_or(sid).to_string()
}

#[cfg(test)]
mod place_tests {
    use super::*;
    use serde_json::json;

    /// A runtime that draws (as with a projector open) and sends nothing. Its card is shared, one test at a time (`test_gpu`).
    /// ONE test here may run with those of other files: the pictures' mips keep a pipeline per device (comp.rs tests say why).
    fn runtime() -> Option<(Runtime, std::sync::MutexGuard<'static, ()>)> {
        let (g, one) = crate::test_gpu()?;
        let mut rt = Runtime::new(g.clone());
        rt.projectors = vec![("p".into(), "screen:a".into(), json!({}))];
        Some((rt, one))
    }
    fn colour(rgb: [f32; 3], w: u32, h: u32) -> Value { json!({ "kind": "shader", "source": format!("vec4 shaderColor(vec2 uv) {{ return vec4({:.3}, {:.3}, {:.3} * uv.x, 1.0); }}", rgb[0], rgb[1], rgb[2]), "inputs": [], "lastFrame": false, "w": w, "h": h }) }
    fn doc(rev: u64, w: u32, h: u32, n: usize) -> Value {
        let mut sources = json!({ "screen:a": { "kind": "comp", "single": false, "w": w, "h": h, "layers": (0..n).map(|i| json!({ "key": format!("layer:{i}"), "opacity": 1, "blend": "normal" })).collect::<Vec<_>>() } });
        for i in 0..n { sources[format!("layer:{i}")] = colour([1.0 / (i + 1) as f32, 0.5, 1.0], w, h); }
        json!({ "rev": rev, "fixtures": [], "controllers": [], "surfaces": [{ "id": "screen:a", "name": "a", "x": 0, "y": 0, "width": 1, "height": 1, "content": { "type": "LAYER" } }], "defaults": { "protocol": "artnet", "ip": "127.0.0.1", "broadcast": false }, "gamma": 1, "port": 6999, "outputEnabled": false, "sources": sources })
    }
    fn shown(rt: &Runtime, w: u32, h: u32) -> Vec<u8> { crate::read_texture_rgba(&rt.gpu, rt.pictures["screen:a"].tex.as_ref().unwrap(), w, h) }

    /// The messages themselves: a place in the tick moves the layer with no new document, and its absence is rest.
    #[test]
    fn a_layer_moves_with_the_tick() {
        let Some((mut rt, _one)) = runtime() else { return };
        let (w, h) = (160u32, 90u32);
        rt.doc(&doc(1, w, h, 2));
        let mut go = |place: Value| { let mut t = json!({ "type": "tick", "rev": 1, "t": 0, "comp": { "screen:a": { "layer:0": 1, "layer:1": 1 } } }); if !place.is_null() { t["compPlace"] = place; } rt.tick(&t).unwrap(); (shown(&rt, w, h), rt.gens["screen:a"]) };
        let rest = go(Value::Null).0;
        let moved = go(json!({ "screen:a": { "layer:1": [1, 0, 0, 1, 80, 0] } })).0;
        for y in 0..h as usize { for x in 0..w as usize {
            let i = (y * w as usize + x) * 4;
            if x < 80 { assert_eq!(moved[i], 255, "layer 0 is seen where layer 1 left"); } else { assert_eq!(moved[i..i + 4], rest[i - 320..i - 316]); }
        } }
        for same in [json!({}), json!({ "screen:a": { "layer:1": [1, 0, 0, 1, 0, 0] } }), json!({ "screen:a": { "layer:1": [1, 0, null, 1, 5, 0] } }), json!({ "screen:b": { "layer:1": [1, 0, 0, 1, 9, 0] } })] { assert!(go(same.clone()).0 == rest, "{same}"); }
    }

    /// A cut from a colour made by hand to a film: every frame sent is the one or the other, never the film's silence.
    /// Then a still picture, whose buffer is of every tick: nothing is late.
    /// (Alone in its process, as the test above says: `cargo test --release -- --ignored a_strip_cuts`.)
    #[test]
    #[ignore]
    fn a_strip_cuts_from_its_colour_to_a_film() {
        let Some((mut rt, _one)) = runtime() else { return };
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut d = doc(1, 64, 4, 1);
        d["outputEnabled"] = json!(true); d["port"] = json!(sock.local_addr().unwrap().port()); d["filmReady"] = json!(true);
        d["fixtures"] = json!([
            { "id": "s", "surfaceId": "screen:a", "x": 0, "y": 0.5, "width": 1, "height": 0.01, "rotation": 0, "ledCount": 4, "channelsPerPixel": 3, "universe": 0, "startAddress": 1 },
            { "id": "l", "x": 0, "y": 0, "width": 0, "height": 0, "rotation": 0, "ledCount": 1, "universe": 1, "startAddress": 1 }]);
        d["lights"] = json!(["s", "l"]);
        d["sources"]["layer:0"] = json!({ "kind": "shader", "source": "vec4 shaderColor(vec2 uv) { return vec4(1.0, 0.4, 0.2, 1.0); }", "inputs": [], "lastFrame": false, "w": 64, "h": 4 });
        let (owns, why) = { let r = rt.doc(&d); (r.1, r.2) };
        assert!(owns, "{why}");
        let film = [255u8, 102, 51].repeat(4);
        let tick = |rt: &mut Runtime, up: bool| {
            let n = if up { 1 } else { 0 };
            rt.tick(&json!({ "type": "tick", "rev": 1, "t": 0, "brightness": 1, "comp": { "screen:a": { "layer:0": n } }, "over": if up { json!({ "s": 1 }) } else { json!({}) }, "lights": { "s": vec![200; 12], "l": [n] } })).unwrap();
            let d = rt.doc.as_ref().unwrap();
            let u = &d.pack_plan.pack(&rt.led_raw, &d.pfix, &d.lut)[0].universes;
            (u[&0][..12].to_vec(), u[&1][0])
        };
        let (hand, mut seen) = (vec![200u8; 12], Vec::new());
        for up in [false, false, true, true, true, false, false, true, false, true, true] {
            let (strip, lamp) = tick(&mut rt, up);
            assert!(strip == hand || strip == film, "neither the colour nor the film: {strip:?}");
            assert_eq!(lamp, up as u8, "a light with no surface is never late");
            seen.push(strip == film);
        }
        assert_eq!(seen, [false, false, false, true, true, true, false, false, true, false, true], "one tick late, and no more");

        let still = std::env::temp_dir().join(format!("artlux-strip-{}.png", std::process::id()));
        image::save_buffer(&still, &[255u8, 102, 51].repeat(64 * 4), 64, 4, image::ColorType::Rgb8).unwrap();
        d["rev"] = json!(2); d["sources"]["layer:0"] = json!({ "kind": "image", "path": still });
        assert!(rt.doc(&d).1);
        for over in [0.0, 0.0, 0.0, 0.5, 1.0, 0.5, 0.0] {
            rt.tick(&json!({ "type": "tick", "rev": 2, "t": 0, "brightness": 1, "comp": { "screen:a": { "layer:0": 1 } }, "over": { "s": over }, "lights": { "s": vec![200; 12], "l": [0] } })).unwrap();
            let d = rt.doc.as_ref().unwrap();
            let want = [255.0, 102.0, 51.0].map(|c: f64| (200.0 * (1.0 - over) + c * over + 0.5).floor() as u8);
            assert_eq!(d.pack_plan.pack(&rt.led_raw, &d.pfix, &d.lut)[0].universes[&0][..3], want, "{over}");
        }
        let _ = std::fs::remove_file(still);
    }

    /// A strip of four lamps over a comp of `layers` (key, source), for a host that asks for `filmReady`.
    fn strip(rev: u64, port: u16, layers: &[(&str, Value)]) -> Value {
        let mut d = doc(rev, 64, 4, 0);
        d["outputEnabled"] = json!(true); d["port"] = json!(port); d["filmReady"] = json!(true);
        d["fixtures"] = json!([{ "id": "s", "surfaceId": "screen:a", "x": 0, "y": 0.5, "width": 1, "height": 0.01, "rotation": 0, "ledCount": 4, "channelsPerPixel": 3, "universe": 0, "startAddress": 1 }]);
        d["lights"] = json!(["s"]);
        d["sources"]["screen:a"]["layers"] = layers.iter().map(|(k, _)| json!({ "key": k, "opacity": 1, "blend": "normal" })).collect();
        for (k, s) in layers { d["sources"][*k] = s.clone(); }
        d
    }
    fn lamps(rt: &Runtime) -> Vec<u8> { let d = rt.doc.as_ref().unwrap(); d.pack_plan.pack(&rt.led_raw, &d.pfix, &d.lut)[0].universes[&0][..12].to_vec() }
    fn good() -> Value { json!({ "kind": "shader", "source": "vec4 shaderColor(vec2 uv) { return vec4(1.0, 0.4, 0.2, 1.0); }", "inputs": [], "lastFrame": false, "w": 64, "h": 4 }) }

    /// A live feed over a good layer, on LEDs: seen while it is there; when it stops, or never came, the layer below is seen and
    /// the wire stays owned. A host that does not ask gets the answer it always got.
    #[test]
    #[ignore]
    fn a_live_feed_is_one_layer_and_nothing_else() {
        let Some((mut rt, _one)) = runtime() else { return };
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let name = format!("artlux-test-{}", std::process::id());
        let mut d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good()), ("layer:n", json!({ "kind": "ndi", "name": "nobody" })), ("layer:s", json!({ "kind": "spout", "name": name }))]);
        // Before the document, so that no real receiver is made: nothing goes on the network.
        #[cfg(feature = "ndi")]
        let (give, state) = { let (rx, give, state) = crate::ndi::NdiIn::by_hand("nobody"); rt.ndis.insert("layer:n".into(), (rx, 0)); (give, state) };
        let r = rt.doc(&d); assert!(r.1, "{}", r.2);
        let go = |rt: &mut Runtime, n: usize| for _ in 0..n { rt.tick(&json!({ "type": "tick", "rev": 1, "t": 0, "brightness": 1, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } })).unwrap(); std::thread::sleep(std::time::Duration::from_millis(5)); };
        let below = [255u8, 102, 51].repeat(4);
        go(&mut rt, 4); assert_eq!(lamps(&rt), below, "neither is there");
        #[cfg(feature = "ndi")]
        {
            give([10, 200, 30]); go(&mut rt, 4); assert_eq!(lamps(&rt), [10u8, 200, 30].repeat(4));
            assert_eq!(rt.feeds.said("layer:n"), Some(""));
            go(&mut rt, 20); assert_eq!(lamps(&rt), [10u8, 200, 30].repeat(4), "between two frames the last one stands");
            state.store(1, std::sync::atomic::Ordering::Release); go(&mut rt, 4); assert_eq!(lamps(&rt), below, "its sender is gone");
            give([40, 50, 60]); go(&mut rt, 4); assert_eq!(lamps(&rt), [40u8, 50, 60].repeat(4), "back by itself");
            state.store(2, std::sync::atomic::Ordering::Release); go(&mut rt, 4); assert_eq!(lamps(&rt), below);
            assert!(rt.feeds.said("layer:n").unwrap().contains("NDI runtime is not installed"));
        }
        #[cfg(windows)]
        for round in 0..2u8 {
            let c = [20 + round, 90, 160];
            let mut tx = spout2::dx::Sender::new(&name).unwrap(); tx.set_format(87);
            let px = [c[2], c[1], c[0], 0].repeat(64 * 36);   // its transparency is not read
            let from = std::time::Instant::now();
            while lamps(&rt) != c.repeat(4) { assert!(from.elapsed().as_secs() < 5, "round {round}: {:?}", lamps(&rt)); tx.send_image(&px, 64, 36).unwrap(); go(&mut rt, 1); }
            assert_eq!((rt.feeds.said("layer:s"), rt.spouts.len()), (Some(""), 1));
            drop(tx); go(&mut rt, 4); assert_eq!(lamps(&rt), below, "round {round}: its sender is gone");
        }
        assert!(rt.doc.as_ref().unwrap().owns || rt.doc(&d).1);
        d["rev"] = json!(2); d.as_object_mut().unwrap().remove("filmReady");
        let r = rt.doc(&d); assert!(!r.1 && r.2.contains("a timeline clip the engine does not draw"), "{}", r.2);
    }

    /// An image with two pictures, given by its handle: each is a layer by its place in it, transparent as it came. One that is not
    /// whole inside keeps what it had, a handle that is none is answered, and `gone` empties the layer. The wire stays owned.
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn a_picture_of_a_page_is_one_layer_and_nothing_else() {
        let Some((mut rt, _one)) = runtime() else { return };
        let (tx, rx) = std::sync::mpsc::channel();
        { let (g, s) = (rt.gpu.clone(), rt.scenes.clone()); std::thread::spawn(move || crate::scenes::serve(g, s, rx)); }
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good()), ("layer:p", json!({ "kind": "scene", "name": "0/a" })), ("layer:q", json!({ "kind": "scene", "name": "0/b" }))]);
        let r = rt.doc(&d); assert!(r.1, "{}", r.2);
        // Left half: opaque. Right half: half transparent, its colours multiplied already.
        let page = crate::share::create_slot_as(&rt.gpu, 128, 32, windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM, wgpu::TextureFormat::Bgra8Unorm, wgpu::TextureUsages::COPY_DST | wgpu::TextureUsages::COPY_SRC | wgpu::TextureUsages::RENDER_ATTACHMENT).unwrap();
        let px: Vec<u8> = (0..32).flat_map(|_| (0..128).flat_map(|x| if x < 64 { [160u8, 90, 20, 255] } else { [0, 100, 0, 128] })).collect();
        rt.gpu.queue.write_texture(page.texture.as_image_copy(), &px, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(512), rows_per_image: Some(32) }, wgpu::Extent3d { width: 128, height: 32, depth_or_array_layers: 1 });
        crate::submit(&rt.gpu, []); crate::wait_own(&rt.gpu).unwrap();
        let handle = format!("0x{:x}", page.local.0 as usize);
        let send = |n: u64, handle: &str, of: Value| tx.send(json!({ "type": "scene", "n": n, "pid": std::process::id(), "handle": handle, "of": of })).unwrap();
        let mut now = |rt: &mut Runtime| { std::thread::sleep(std::time::Duration::from_millis(400)); for _ in 0..3 { rt.tick(&json!({ "type": "tick", "rev": 1, "t": 0, "brightness": 1, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } })).unwrap(); } lamps(rt) };
        let below = [255u8, 102, 51].repeat(4); assert_eq!(now(&mut rt), below, "neither is there");
        send(1, &handle, json!([{ "key": "0/a", "x": 0, "y": 0, "w": 64, "h": 32 }])); assert_eq!(now(&mut rt), [20u8, 90, 160].repeat(4));
        send(2, &handle, json!([{ "key": "0/b", "x": 64, "y": 0, "w": 64, "h": 32 }, { "key": "0/a", "x": 100, "y": 0, "w": 64, "h": 32 }]));
        let half = now(&mut rt); for c in half.chunks(3) { assert!(c[0].abs_diff(10) < 2 && c[1].abs_diff(145) < 2 && c[2].abs_diff(80) < 2, "{half:?}"); }
        send(3, "0xdead0", json!([{ "key": "0/a", "x": 0, "y": 0, "w": 64, "h": 32 }])); send(4, "?", Value::Null); assert_eq!(now(&mut rt), half);
        tx.send(json!({ "type": "scene", "key": "0/b", "gone": true })).unwrap(); assert_eq!(now(&mut rt), [20u8, 90, 160].repeat(4));
        // Another size of the same picture.
        send(5, &handle, json!([{ "key": "0/a", "x": 0, "y": 0, "w": 32, "h": 16 }])); assert_eq!(now(&mut rt), [20u8, 90, 160].repeat(4));
        tx.send(json!({ "type": "scene", "key": "0/a", "gone": true })).unwrap(); assert_eq!(now(&mut rt), below);
        // For ArtLux Show nothing has changed.
        d["rev"] = json!(2); d.as_object_mut().unwrap().remove("filmReady");
        let r = rt.doc(&d); assert!(!r.1 && r.2.contains("a timeline clip the engine does not draw"), "{}", r.2);
    }

    /// A missing and a damaged film beside a good layer: every tick is good, each is given up once; and the missing one is
    /// tried again when its file is there. (These three alone in their process, as above.)
    #[test]
    #[ignore]
    fn a_film_that_cannot_be_opened_stops_nothing() {
        let Some((mut rt, _one)) = runtime() else { return };
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let tmp = |n: &str| std::env::temp_dir().join(format!("artlux-{n}-{}.mp4", std::process::id())).to_string_lossy().to_string();
        let (late, junk, hollow) = (tmp("late"), tmp("junk"), tmp("hollow"));
        // Its index is whole, its samples are not: it opens, and no picture can be decoded.
        let mut b = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../testdata/still-avc-1280x720.mp4")).unwrap();
        let mdat = b.windows(4).position(|w| w == b"mdat").unwrap();
        let n = u32::from_be_bytes(b[mdat - 4..mdat].try_into().unwrap()) as usize - 8;
        b[mdat + 4..mdat + 4 + n].fill(0x5a); std::fs::write(&hollow, b).unwrap();
        let _ = std::fs::remove_file(&late); std::fs::write(&junk, vec![7u8; 5000]).unwrap();
        let film = |p: &str| json!({ "kind": "mp4", "path": p, "durUs": 0 });
        let d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good()), ("layer:m", film(&late)), ("layer:d", film(&junk)), ("layer:h", film(&hollow))]);
        let r = rt.doc(&d); assert!(r.1, "{}", r.2);
        let go = |rt: &mut Runtime, i: i64| { rt.tick(&json!({ "type": "tick", "rev": 1, "t": 0, "brightness": 1, "mp4": { "layer:m": 0, "layer:d": i * 16667, "layer:h": i * 16667 }, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } })).unwrap(); std::thread::sleep(std::time::Duration::from_millis(16)); };
        for i in 0..60 { go(&mut rt, i); if i > 2 { assert_eq!(lamps(&rt), [255u8, 102, 51].repeat(4), "tick {i}"); } }
        assert_eq!(rt.frames, 60);
        let given: Vec<_> = { let mut v: Vec<_> = rt.films_failed.keys().cloned().collect(); v.sort(); v };
        assert_eq!(given, ["layer:d", "layer:h", "layer:m"]);
        let later: Vec<_> = given.iter().map(|k| rt.films_failed[k].again.is_some()).collect();
        assert_eq!(later, [false, false, true], "damaged is damaged; one that is not there may come");
        assert!(rt.mp4_opening.is_empty(), "not opened again and again");
        std::fs::copy(concat!(env!("CARGO_MANIFEST_DIR"), "/../testdata/still-avc-1280x720.mp4"), &late).unwrap();
        for i in 0..200 { go(&mut rt, i); if rt.films_said.contains_key("layer:m") { break; } }
        assert!(rt.films_said.contains_key("layer:m"), "the file is there now");
        assert!(rt.films_failed.contains_key("layer:d") && !rt.films_failed.contains_key("layer:m"));
        let _ = std::fs::remove_file(junk); drop(rt); let _ = std::fs::remove_file(hollow); std::thread::sleep(std::time::Duration::from_millis(300)); let _ = std::fs::remove_file(late);
    }

    fn copy_of(film: &str, name: &str) -> String {
        let to = std::env::temp_dir().join(format!("artlux-{name}-{}.mp4", std::process::id()));
        std::fs::copy(format!("{}/../testdata/{film}", env!("CARGO_MANIFEST_DIR")), &to).unwrap(); to.to_string_lossy().to_string()
    }
    fn film(p: &str) -> Value { json!({ "kind": "mp4", "path": p, "durUs": 0 }) }

    /// A piece whose film is not there yet, or never comes, covers nothing: from the document to the pixels. Then it is there.
    #[test]
    #[ignore]
    fn a_piece_covers_nothing_until_its_film_is_there() {
        let Some((mut rt, _one)) = runtime() else { return };
        let (late, w, h) = (std::env::temp_dir().join(format!("artlux-later-{}.mp4", std::process::id())).to_string_lossy().to_string(), 64u32, 36u32);
        let _ = std::fs::remove_file(&late);
        let black = json!({ "kind": "shader", "source": "vec4 shaderColor(vec2 uv) { return vec4(0.0, 0.0, 0.0, 1.0); }", "inputs": [], "lastFrame": false, "w": 1, "h": 1 });
        let comp = |layers: Value| json!({ "kind": "comp", "single": false, "w": w, "h": h, "layers": layers });
        let l = |k: &str, blend: &str| json!({ "key": k, "opacity": 1, "blend": blend });
        // Beside each other over the red one: a film alone, a film on its black, a picture with that film over it, and a black object.
        let mut d = json!({ "rev": 1, "filmReady": true, "windowsAsAsked": true, "fixtures": [], "controllers": [], "defaults": { "protocol": "artnet", "ip": "127.0.0.1", "broadcast": false }, "gamma": 1, "port": 6999, "outputEnabled": false,
            "sources": { "layer:red": colour([1.0, 0.0, 0.0], w, h), "layer:green": colour([0.0, 1.0, 0.0], w, h), "layer:black": black, "layer:f": film(&late),
                "s:back": comp(json!([l("layer:red", "normal")])), "s:film": comp(json!([l("layer:f", "normal")])), "s:based": comp(json!([l("layer:black", "normal"), l("layer:f", "add")])),
                "s:over": comp(json!([l("layer:green", "normal"), l("layer:f", "normal")])), "s:black": comp(json!([l("layer:black", "normal")])) } });
        let names = ["s:back", "s:film", "s:based", "s:over", "s:black"];
        d["surfaces"] = names.iter().map(|s| json!({ "id": s, "name": s, "x": 0, "y": 0, "width": 1, "height": 1, "content": { "type": "LAYER" } })).collect();
        let pieces: Value = names.iter().enumerate().map(|(i, s)| { let mut p = json!({ "id": s, "surfaceId": s }); if i > 0 { let x = (i - 1) as f64 / 4.0; p["cornerPin"] = json!({ "tl": [x, 0.25], "tr": [x + 0.25, 0.25], "br": [x + 0.25, 0.75], "bl": [x, 0.75] }); } p }).collect();
        d["projectors"] = json!([{ "id": "p", "surfaceId": "s:back", "output": {}, "pieces": pieces }]);
        rt.doc(&d);
        let _ = rt.projectors(&d);   // no window here: read, and not opened
        rt.projectors = names.iter().map(|s| ("p".to_string(), s.to_string(), json!({}))).collect();
        rt.pieces_new = true;
        let (mut sh, mut painter) = (crate::outputs::Shared::default(), crate::pieces::Painter::default());
        let mut look = |rt: &mut Runtime| -> [[u8; 3]; 4] {
            let t = json!({ "type": "tick", "rev": 1, "t": 0, "mp4": { "layer:f": 0 }, "comp": {}, "proj": { "brightness": 1 } });
            rt.tick(&t).unwrap();
            let doc = rt.doc.take().unwrap(); rt.publish_to(&mut sh, &doc, &t); rt.doc = Some(doc);
            let (list, pics) = sh.pieces_of("p").unwrap();
            let px = crate::pieces::render(&rt.gpu, &mut painter, &list, &pics, &sh.opts["p"].1, 128, 72).unwrap();
            assert_eq!(px[..3], [255, 0, 0], "the one behind them all");
            std::array::from_fn(|i| { let at = (36 * 128 + 16 + i * 32) * 4; px[at..at + 3].try_into().unwrap() })
        };
        let (red, green, dark) = ([255u8, 0, 0], [0u8, 255, 0], [0u8; 3]);
        for i in 0..60 { assert_eq!(look(&mut rt), [red, red, green, dark], "tick {i}"); std::thread::sleep(std::time::Duration::from_millis(16)); }
        assert!(rt.films_failed.contains_key("layer:f"), "it failed meanwhile, and that changed nothing");
        std::fs::copy(concat!(env!("CARGO_MANIFEST_DIR"), "/../testdata/still-avc-1280x720.mp4"), &late).unwrap();
        for _ in 0..300 { look(&mut rt); if rt.films_said.contains_key("layer:f") { break; } std::thread::sleep(std::time::Duration::from_millis(16)); }
        let [a, b, c, k] = look(&mut rt);
        assert!(a != red && a == b && a == c && k == dark, "{a:?} {b:?} {c:?} {k:?}");
        // As ONE picture of a projector the composite is there as ever, empty or not.
        assert!(sh.pictures.contains_key("s:film") && sh.empty.is_empty());
        drop(rt); std::thread::sleep(std::time::Duration::from_millis(300)); let _ = std::fs::remove_file(late);
    }

    /// Another program holds the file: told once, tried again by itself, and there. And a film that is drawn ahead of its cut
    /// is not said to be ready.
    #[test]
    #[ignore]
    fn a_film_that_another_program_holds_comes_later() {
        use std::os::windows::fs::OpenOptionsExt;
        let Some((mut rt, _one)) = runtime() else { return };
        let (held, ahead) = (copy_of("still-avc-1280x720.mp4", "held"), copy_of("still-avc-1280x720.mp4", "ahead"));
        let lock = std::fs::OpenOptions::new().read(true).share_mode(0).open(&held).unwrap();
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good()), ("layer:f", film(&held))]);
        d["sources"]["clip:n"] = film(&ahead);
        assert!(rt.doc(&d).1);
        let go = |rt: &mut Runtime| { rt.tick(&json!({ "type": "tick", "rev": 1, "t": 0, "brightness": 1, "mp4": { "layer:f": 0, "clip:n": 0 }, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } })).unwrap(); std::thread::sleep(std::time::Duration::from_millis(16)); };
        for _ in 0..60 { go(&mut rt); }
        let f = &rt.films_failed["layer:f"]; assert!(f.again.is_some() && f.tries == 0);
        drop(lock);
        let at = std::time::Instant::now();
        while !rt.films_said.contains_key("layer:f") { go(&mut rt); assert!(at.elapsed().as_secs() < 9, "not tried again"); }
        assert!(at.elapsed().as_secs() >= 3, "not in every tick: {:?}", at.elapsed());
        assert!(rt.films_failed.is_empty() && rt.pictures.contains_key("clip:n") && !rt.films_said.contains_key("clip:n"));
        drop(rt); std::thread::sleep(std::time::Duration::from_millis(300)); for f in [held, ahead] { let _ = std::fs::remove_file(f); }
    }

    /// A plain colour that the host calls `still` is drawn once, and its composite with it, until the colour or the size is another
    /// one. A shader without that word is drawn in every tick, as ArtLux Show has it: nobody guesses what it depends on.
    #[test]
    fn a_still_colour_is_drawn_once() {
        let Some((mut rt, _one)) = runtime() else { return };
        let fill = |still: Option<bool>, w: u32| { let mut s = json!({ "kind": "shader", "source": "vec4 shaderColor(vec2 uv) { return vec4(ixColour.rgb, 1.0); }", "inputs": [{ "name": "ixColour", "glsl": "vec4" }], "lastFrame": false, "w": w, "h": 1 }); if let Some(b) = still { s["still"] = json!(b); } s };
        let of = |rev: u64, s: Value| { let mut d = doc(rev, 4, 4, 1); d["filmReady"] = json!(true); d["sources"]["layer:0"] = s; d };
        let mut t = 0.0;
        let mut go = |rt: &mut Runtime, rev: u64, c: [f64; 3]| { t += 0.016; rt.tick(&json!({ "type": "tick", "rev": rev, "t": t, "comp": { "screen:a": { "layer:0": 1 } }, "shader": { "layer:0": { "in": [[c[0], c[1], c[2], 1]] } } })).unwrap(); (rt.gens["layer:0"], rt.gens["screen:a"], shown(rt, 4, 4)[..4].to_vec()) };
        let (red, blue) = ([1.0, 0.0, 0.0], [0.0, 0.0, 1.0]);
        rt.doc(&of(1, fill(Some(true), 1)));
        let first = go(&mut rt, 1, red); assert_eq!(first.2, [255, 0, 0, 255]);
        for _ in 0..5 { assert_eq!(go(&mut rt, 1, red), first); }
        let other = go(&mut rt, 1, blue); assert!(other.0 != first.0 && other.1 != first.1); assert_eq!(other.2, [0, 0, 255, 255]);
        assert_eq!(go(&mut rt, 1, blue), other);
        assert_eq!(go(&mut rt, 1, red).2, first.2, "and back");
        // The same picture in the next document stands too; another size does not.
        let last = go(&mut rt, 1, red); rt.doc(&of(2, fill(Some(true), 1))); assert_eq!(go(&mut rt, 2, red).0, last.0);
        rt.doc(&of(3, fill(Some(true), 2))); let wide = go(&mut rt, 3, red); assert!(wide.0 != last.0); assert_eq!(rt.pictures["layer:0"].w, 2);
        for (rev, s) in [(4, None), (5, Some(false))] { rt.doc(&of(rev, fill(s, 1))); let a = go(&mut rt, rev, red); let b = go(&mut rt, rev, red); assert!(b.0 != a.0 && b.1 != a.1, "drawn again without that word"); }
        // With a memory of its last picture it is never still, whatever the host says.
        let mut s = fill(Some(true), 1); s["lastFrame"] = json!(true); rt.doc(&of(6, s)); let a = go(&mut rt, 6, red); assert!(go(&mut rt, 6, red).0 != a.0);
    }

    /// The page stands for a moment: the film stands at the image that was asked for last, and then goes on. Played on by the
    /// engine it was ahead of the page, and the next tick sent the decoder back.
    #[test]
    #[ignore]
    fn a_film_is_never_ahead_of_the_page() {
        let Some((mut rt, _one)) = runtime() else { return };
        let path = copy_of("loop-avc-640x360.mp4", "waits");
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good()), ("layer:f", film(&path))]);
        assert!(rt.doc(&d).1);
        let page = |us: i64| json!({ "type": "tick", "rev": 1, "t": us as f64 / 1e6, "fm": us as f64 / 1e3, "brightness": 1, "mp4": { "layer:f": us }, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } });
        for _ in 0..200 { rt.tick(&page(0)).unwrap(); if rt.films_said.contains_key("layer:f") { break; } std::thread::sleep(std::time::Duration::from_millis(16)); }
        assert!(rt.films_said.contains_key("layer:f"));
        let (mut seen, mut coasted) = (Vec::new(), 0);
        let mut go = |rt: &mut Runtime, asked: i64, t: &Value| { rt.tick(t).unwrap(); seen.push((asked, (rt.gens["layer:f"] >> 2) as i64)); std::thread::sleep(std::time::Duration::from_millis(16)); };
        // Its images are a quarter of a second apart: the page stops just before a new one, and comes back still before it.
        for next in [250_000i64, 500_000, 750_000, 1_000_000] {
            for us in (next - 120_000..=next - 20_000).step_by(16_667) { go(&mut rt, us, &page(us)); }
            let (a, b, at) = (page(next - 36_667), page(next - 20_000), std::time::Instant::now());
            for ms in (35..90).step_by(17) { let t = crate::coast::tick(Some((at, &a)), (at, &b), at + std::time::Duration::from_millis(ms), rt.films_wait()); go(&mut rt, next - 20_000, &t); coasted += 1; }
            go(&mut rt, next - 5_000, &page(next - 5_000));
            go(&mut rt, next + 5_000, &page(next + 5_000));
        }
        assert!(coasted > 8);
        for (asked, shown) in &seen { assert!(*shown <= asked + 2, "shown {shown}, asked for {asked}"); }
        for w in seen.windows(2) { assert!(w[1].1 >= w[0].1, "back from {} to {}", w[0].1, w[1].1); }
        assert_eq!(seen.last().unwrap().1, 1_000_000, "it went on");
        drop(rt); std::thread::sleep(std::time::Duration::from_millis(300)); let _ = std::fs::remove_file(path);
    }

    /// A film that breaks while it plays: its last picture stays, and it is opened a few times, not in every tick.
    #[test]
    #[ignore]
    fn a_film_that_breaks_keeps_its_picture() {
        let Some((mut rt, _one)) = runtime() else { return };
        let path = copy_of("loop-avc-640x360.mp4", "breaks");
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good()), ("layer:f", film(&path))]);
        d["sources"]["layer:f"]["durUs"] = json!(2_000_000);
        assert!(rt.doc(&d).1);
        let mut n = 0i64;
        let mut go = |rt: &mut Runtime| { n += 1; rt.tick(&json!({ "type": "tick", "rev": 1, "t": 0, "brightness": 1, "mp4": { "layer:f": n * 16_667 }, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } })).unwrap(); std::thread::sleep(std::time::Duration::from_millis(16)); };
        for _ in 0..200 { go(&mut rt); if rt.films_said.contains_key("layer:f") { break; } }
        assert!(rt.films_said.contains_key("layer:f"));
        // Its samples are gone from now on (the file can still be opened by name, and is no film any more).
        std::fs::OpenOptions::new().write(true).open(&path).unwrap().set_len(40).unwrap();
        for _ in 0..350 { go(&mut rt); assert!(rt.pictures.contains_key("layer:f"), "its last picture"); }
        let b = &rt.films_broken["layer:f"];
        assert!((2..=3).contains(&b.tries), "in some 5 s: at once, after 1 s and after 5 s, but {}", b.tries);
        assert!(!rt.films_failed.contains_key("layer:f"));
        drop(rt); std::thread::sleep(std::time::Duration::from_millis(300)); let _ = std::fs::remove_file(path);
    }

    /// The picture of a surface that no output shows any more is let go, after a while; one that comes back is published again.
    #[test]
    #[ignore]
    fn pictures_no_output_shows_are_let_go() {
        let Some((mut rt, _one)) = runtime() else { return };
        let mut d = doc(1, 16, 16, 1);
        d["sources"]["screen:b"] = d["sources"]["screen:a"].clone();
        let mut b = d["surfaces"][0].clone(); b["id"] = json!("screen:b"); d["surfaces"].as_array_mut().unwrap().push(b);
        rt.doc(&d);
        let mut sh = crate::outputs::Shared::default();
        for k in ["venue:x", "vmap:x"] { sh.pictures.insert(k.into(), (1, Arc::new(Picture::opaque(1, 1, vec![0; 4])))); }
        let t = json!({ "type": "tick", "rev": 1, "t": 0, "proj": { "brightness": 1 } });
        let mut go = |rt: &mut Runtime, shows: &str| { rt.projectors[0].1 = shows.into(); rt.tick(&t).unwrap(); let doc = rt.doc.take().unwrap(); rt.publish_to(&mut sh, &doc, &t); rt.doc = Some(doc);
            let mut k: Vec<_> = sh.pictures.keys().cloned().collect(); k.sort(); assert!(rt.proj_published.len() + 2 == k.len()); k.join(" ") };
        assert_eq!(go(&mut rt, "screen:a"), "screen:a venue:x vmap:x");
        assert_eq!(go(&mut rt, "screen:b"), "screen:a screen:b venue:x vmap:x", "not at once");
        for t in rt.proj_gone.values_mut() { *t -= std::time::Duration::from_secs(6); }
        assert_eq!(go(&mut rt, "screen:b"), "screen:b venue:x vmap:x");
        assert_eq!(go(&mut rt, "screen:a"), "screen:a screen:b venue:x vmap:x", "back, though nothing in it changed");
    }

    /// Ever new pictures: only those shown and the last few stay, and going back to one of them loads nothing. A host that
    /// does not ask (ArtLux Show) keeps them all, as ever.
    #[test]
    #[ignore]
    fn pictures_nobody_shows_are_let_go() {
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let dir = std::env::temp_dir().join(format!("artlux-img-{}", std::process::id())); std::fs::create_dir_all(&dir).unwrap();
        let Some((first, _one)) = runtime() else { return };
        for asks in [false, true] {
            let mut rt = Runtime::new(first.gpu.clone());   // one device (above)
            rt.projectors = first.projectors.clone();
            let mut show = |rt: &mut Runtime, rev: u64, n: u64| {
                let (f, k) = (dir.join(format!("{n}.png")), format!("layer:i{n}"));
                if !f.exists() { image::save_buffer(&f, &vec![(n * 4) as u8; 64 * 4 * 3], 64, 4, image::ColorType::Rgb8).unwrap(); }
                let mut d = strip(rev, sock.local_addr().unwrap().port(), &[(&k, json!({ "kind": "image", "path": f }))]);
                if !asks { d.as_object_mut().unwrap().remove("filmReady"); }
                assert!(rt.doc(&d).1);
                rt.tick(&json!({ "type": "tick", "rev": rev, "t": 0, "brightness": 1, "over": { "s": 1 }, "lights": { "s": vec![9; 12] } })).unwrap();
                assert_eq!(lamps(rt), vec![(n * 4) as u8; 12], "picture {n}");
            };
            for n in 1..=60 { show(&mut rt, n, n); }
            if !asks { assert_eq!((rt.images.len(), rt.comp_tex.len()), (60, 60)); continue; }
            assert!(rt.images.len() <= IDLE_KEPT + 2 && rt.comp_tex.len() <= IDLE_KEPT + 2, "{} {}", rt.images.len(), rt.comp_tex.len());
            std::fs::remove_file(dir.join("59.png")).unwrap(); std::fs::remove_file(dir.join("60.png")).unwrap();
            std::fs::write(dir.join("59.png"), b"no picture").unwrap(); std::fs::write(dir.join("60.png"), b"no picture").unwrap();
            for (rev, n) in [(61, 59), (62, 60), (63, 59)] { show(&mut rt, rev, n); }   // from memory: the files are gone
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    /// A picture moved half off the canvas: beside it the lamps keep their own bytes, under it nothing changed.
    #[test]
    #[ignore]
    fn beside_a_moved_picture_the_lamps_keep_their_colour() {
        let Some((mut rt, _one)) = runtime() else { return };
        let sock = std::net::UdpSocket::bind("127.0.0.1:0").unwrap();
        let mut d = strip(1, sock.local_addr().unwrap().port(), &[("layer:g", good())]);
        assert!(rt.doc(&d).1);
        let mut go = |rt: &mut Runtime, rev: u64, x: f64, alpha: f64, over: f64| { for _ in 0..3 { rt.tick(&json!({ "type": "tick", "rev": rev, "t": 0, "brightness": 1, "comp": { "screen:a": { "layer:g": alpha } }, "compPlace": { "screen:a": { "layer:g": [1, 0, 0, 1, x, 0] } }, "over": { "s": over }, "lights": { "s": vec![200; 12] } })).unwrap(); } lamps(rt) };
        let (film, own) = ([255u8, 102, 51].repeat(2), vec![200u8; 6]);
        assert_eq!(go(&mut rt, 1, 0.0, 1.0, 1.0), [255u8, 102, 51].repeat(4));
        assert_eq!(go(&mut rt, 1, 32.0, 1.0, 1.0), [own.clone(), film.clone()].concat());
        assert_eq!(go(&mut rt, 1, 500.0, 1.0, 1.0), vec![200u8; 12], "nothing of it on the canvas");
        // Half seen, or half over: the same mix, within the 8 bits.
        for (a, o) in [(0.5, 1.0), (1.0, 0.5)] { for (got, want) in go(&mut rt, 1, 0.0, a, o).iter().zip([228i32, 151, 126].repeat(4)) { assert!((*got as i32 - want).abs() <= 1, "{got} {want}"); } }
        // A host without `filmReady`: black beside it, as every light's picture before.
        d["rev"] = json!(2); d.as_object_mut().unwrap().remove("filmReady");
        assert!(rt.doc(&d).1);
        assert_eq!(go(&mut rt, 2, 32.0, 1.0, 1.0), [vec![0u8; 6], film].concat());
    }

    #[test]
    fn the_last_few_that_left_are_kept() {
        let (mut idle, all) = (Vec::new(), |n: std::ops::Range<u32>| n.map(|i| i.to_string()).collect::<Vec<_>>());
        assert!(let_go(&mut idle, all(0..5).iter(), |k| k == "4").is_empty());
        assert_eq!(let_go(&mut idle, all(0..6).iter(), |k| k == "5").len(), 1);
        assert!(idle.contains(&"4".into()) && !idle.contains(&"5".into()));
        assert!(let_go(&mut idle, all(2..6).iter(), |k| k == "4").is_empty());
        assert!(!idle.contains(&"4".into()), "shown again: no longer idle");
    }

    /// `cargo test --release -- --ignored eight_layers --nocapture`: a 4K tick, eight layers, at rest and placed.
    #[test]
    #[ignore]
    fn eight_layers_in_4k_timing() {
        let Some((mut rt, _one)) = runtime() else { return };
        let (w, h) = (3840u32, 2160u32);
        rt.doc(&doc(1, w, h, 8));
        let mut run = |name: &str, place: &dyn Fn(f64, usize) -> Option<[f64; 6]>| {
            let mut ms = Vec::new();
            for f in 0..240 {
                let mut t = json!({ "type": "tick", "rev": 1, "t": f as f64 / 60.0, "comp": { "screen:a": {} } });
                for i in 0..8 { if let Some(p) = place(f as f64, i) { t["compPlace"]["screen:a"][format!("layer:{i}")] = json!(p); } }
                let at = std::time::Instant::now();
                rt.tick(&t).unwrap();
                let cpu = at.elapsed().as_secs_f64() * 1e3;
                rt.gpu.wait().unwrap();
                if f >= 60 { ms.push((at.elapsed().as_secs_f64() * 1e3, cpu)); }
            }
            ms.sort_by(|a, b| a.0.total_cmp(&b.0));
            println!("{name:<28} tick + GPU: median {:.2} ms, p99 {:.2} ms (the tick alone, at the median: {:.2} ms)", ms[ms.len() / 2].0, ms[ms.len() * 99 / 100].0, ms[ms.len() / 2].1);
        };
        let turn = |f: f64, i: usize, s: f64| { let (n, c) = (f * 0.01 + i as f64).sin_cos(); Some([c * s, n * s, -n * s, c * s, 200.0 * (i as f64 - 3.5), 0.0]) };
        for _ in 0..3 {
            run("at rest (as before)", &|_, _| None);
            run("turned, full size", &|f, i| turn(f, i, 1.0));
            run("turned, 0.5", &|f, i| turn(f, i, 0.5));
            run("turned, 0.2", &|f, i| turn(f, i, 0.2));
            run("turned, 1.5", &|f, i| turn(f, i, 1.5));
        }
    }
}
