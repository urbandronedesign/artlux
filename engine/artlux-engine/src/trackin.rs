//! VP1 — CAMERA TRACKING INPUT (plans/virtual-production.md §2, §3, §5.4; plans/vp-kickoff-a6000.md §5).
//!
//! The engine binds the FreeD UDP sockets ITSELF. Rule 1 of the VP plan: the pose never crosses IPC on the show path —
//! two hops of JSON (main → renderer → engine) between the packet and the frame that uses it is latency VP cannot
//! afford. Main sends only CONFIGURATION (`{"type":"vp",…}`, below); the pose comes straight off the wire into a ring
//! buffer here, and the render samples it (`Tracker::pose`) at the moment it draws. Main gets a throttled copy (30 Hz
//! `vpPose`) for the UI and nothing else.
//!
//! Per bound port: ONE reader thread (std UdpSocket, 100 ms read timeout so a reconfigure can stop it). Each packet is
//! stamped on arrival with `Instant` (QPC on Windows) — FreeD carries no time of its own — mapped to ArtLux axes, run
//! through the optional one-euro filter, and pushed into its camera's 2 s ring. A camera is a port plus an optional
//! FreeD camera-id filter, so two Rovers may share one port.
//!
//! The tracker lives OUTSIDE the render thread (serve.rs owns it; the stdin thread configures it): tracking must report
//! even when nothing is rendering — the operator checks the numbers move before there is any show to tick.
//!
//! THE CONFIG (main → engine; a new message REPLACES the whole set, diffed by id + port so an unchanged camera keeps its
//! socket, its history and its counters — a delay slider being dragged must not drop the stream):
//!   {"type":"vp","cameras":[{"id":"cam1","port":40000,"cameraId":null|n,"axes":"mars"|"freed-zup"|"unreal"|"custom",
//!     "custom":{"pos":["x","z","-y"],"rot":[1,1,1]}, "delayMs":0,"predictMs":0,
//!     "filter":{"kind":"none"|"one-euro","minCutoff":1.0,"beta":0.0},
//!     "nodal":{"t":[x,y,z],"r":[x,y,z,w]}, "stage":{"t":[x,y,z],"r":[x,y,z,w],"scale":1},
//!     "fovDeg":50,"aspect":1.7778,"near":0.05,"far":250,"overscan":0,"fixed":false}]}
//!   Translations are in METRES (the scene's unit), quaternions xyzw, nodal in the TRACKER's frame (ArtLux axes).
//!   VP3-1 lens: `fovDeg` is the HORIZONTAL field of view (a cinema lens is specified by its sensor WIDTH — three's
//!   `fov` is vertical, `view_proj_gl` converts), `aspect` the sensor's width / height. Absent (a VP1 host): 50° and
//!   16:9, near 0.05, far 250 — three's defaults for a projector frustum, so the depth precision matches the browser's.
//!   VP3-3: `overscan` (0…1, default 0) widens tan(half fov) on both axes by (1 + overscan) inside `projection_gl`, so
//!   the VP world and the projection that carries it back agree. `fixed: true` (or no port / port 0): a "stage eye" —
//!   no socket; its pose is the rest pose (stage ∘ nodal) for ever. vpPose reports it ok:true, hz 0, `fixed: true`.
//!
//! THE RENDER'S SIDE (VP3-1): a projected source whose `proj` carries `"follow":"<camera id>"` (view3d.rs, calib3d.rs)
//! has its view-projection and eye REPLACED every frame by `view_proj_gl` — the tracked camera projects the picture.
//! They reach the tracker through `global()` (installed once by serve.rs): the 3D view's windows thread and every
//! projector presenter are their own threads, and a process-wide handle is the plumbing they already share with
//! nothing else to thread through.
//!
//! THE REPORT (engine → main, 30 Hz, nothing while no camera is configured):
//!   {"type":"vpPose","cams":[{"id":"cam1","ok":true,"ageMs":3.2,"hz":50.0,"bad":0,"pos":[x,y,z],"quat":[x,y,z,w],
//!     "zoom":n,"focus":n,"user":n,"raw":{"pan":..,"tilt":..,"roll":..,"x":..,"y":..,"z":..},
//!     "jit":{"posMm":σ,"angDeg":σ}}]}   ← UX1: the raw samples' noise over the last 1 s (Cam::jitter); absent below 3 samples
//!   Before a camera's first packet: ok false and ageMs / pos / quat / raw null. `err` is added when its port could not
//!   be bound (another program holds it — Mars's own dashboard tool, a second ArtLux…). `raw` is the newest packet as
//!   decoded (degrees, millimetres, FreeD's own frame), so VP0's axis survey can be read off the UI.
//!   VP4 §5.3: a top-level `"tc"` (ltc.rs `status_json`, null with no LTC input) and, per camera while LTC is locked,
//!   `"tc":"HH:MM:SS:FF"` — the timecode its newest sample was stamped with on arrival. With an LTC input and no
//!   camera the line still comes (`cams: []`), so the timecode display reads before any tracker is set up.
//!
//! ArtLux's world (checked against view3d.rs and the editor): three.js conventions — Y-UP, RIGHT-HANDED, METRES, and a
//! camera at identity looks along −Z with +X to its right.

use std::collections::{HashMap, HashSet, VecDeque};
use std::io::Write;
use std::net::UdpSocket;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

// ───────────────────────────────────────── FreeD D1 (scripts/lib/freed.cjs, exactly) ─────────────────────────────────

pub const LEN: usize = 29;
const ANGLE: f64 = 32768.0; // counts per degree
const POS: f64 = 64.0; // counts per millimetre

/// One D1 packet, in FreeD's own units and frame: degrees, millimetres, raw encoder counts.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Packet {
    pub camera: u8,
    pub pan: f64, pub tilt: f64, pub roll: f64,
    pub x: f64, pub y: f64, pub z: f64,
    pub zoom: u32, pub focus: u32, pub user: u16,
    /// False on a bad checksum — the packet is still returned (a logger must show bad packets), never USED.
    pub ok: bool,
}

fn s24(b: &[u8], o: usize) -> i32 {
    let v = ((b[o] as i32) << 16) | ((b[o + 1] as i32) << 8) | b[o + 2] as i32;
    if v & 0x80_0000 != 0 { v - 0x100_0000 } else { v }
}
fn u24(b: &[u8], o: usize) -> u32 { ((b[o] as u32) << 16) | ((b[o + 1] as u32) << 8) | b[o + 2] as u32 }

/// (0x40 − Σ bytes 0..27) mod 256.
pub fn checksum(b: &[u8]) -> u8 { b[..LEN - 1].iter().fold(0x40u8, |s, &x| s.wrapping_sub(x)) }

/// Decode one D1 packet from the start of `b`; None for anything that is not one.
pub fn decode(b: &[u8]) -> Option<Packet> {
    if b.len() < LEN || b[0] != 0xD1 { return None; }
    Some(Packet {
        camera: b[1],
        pan: s24(b, 2) as f64 / ANGLE, tilt: s24(b, 5) as f64 / ANGLE, roll: s24(b, 8) as f64 / ANGLE,
        x: s24(b, 11) as f64 / POS, y: s24(b, 14) as f64 / POS, z: s24(b, 17) as f64 / POS,
        zoom: u24(b, 20), focus: u24(b, 23),
        user: ((b[26] as u16) << 8) | b[27] as u16,
        ok: checksum(b) == b[28],
    })
}

// ───────────────────────────────────────── quaternions (xyzw; no math crate in the engine) ──────────────────────────

pub type Quat = [f64; 4];
pub const QI: Quat = [0., 0., 0., 1.];

pub fn qmul(a: Quat, b: Quat) -> Quat {
    [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ]
}
pub fn qnorm(q: Quat) -> Quat {
    let n = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt();
    if n < 1e-12 { QI } else { [q[0] / n, q[1] / n, q[2] / n, q[3] / n] }
}
/// Rotation of `deg` degrees about a unit axis (right-hand rule).
pub fn qaxis(axis: [f64; 3], deg: f64) -> Quat {
    let h = deg.to_radians() * 0.5;
    let s = h.sin();
    [axis[0] * s, axis[1] * s, axis[2] * s, h.cos()]
}
pub fn qrot(q: Quat, v: [f64; 3]) -> [f64; 3] {
    // v + 2w(u×v) + 2u×(u×v)
    let u = [q[0], q[1], q[2]];
    let c = |a: [f64; 3], b: [f64; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let t = c(u, v);
    let t = [2. * t[0], 2. * t[1], 2. * t[2]];
    let k = c(u, t);
    [v[0] + q[3] * t[0] + k[0], v[1] + q[3] * t[1] + k[1], v[2] + q[3] * t[2] + k[2]]
}
fn qdot(a: Quat, b: Quat) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] }
/// Slerp, shortest arc. `u` may exceed 1: the same arc continued — that IS constant-angular-velocity extrapolation.
pub fn slerp(a: Quat, b: Quat, u: f64) -> Quat {
    let mut b = b;
    let mut d = qdot(a, b);
    if d < 0. { b = [-b[0], -b[1], -b[2], -b[3]]; d = -d; }
    if d > 0.9995 {
        // Nearly the same rotation: sin θ → 0, nlerp is exact to well under the 0.01° the test holds.
        return qnorm([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u]);
    }
    let th = d.acos();
    let s = th.sin();
    let (ka, kb) = (((1. - u) * th).sin() / s, (u * th).sin() / s);
    qnorm([ka * a[0] + kb * b[0], ka * a[1] + kb * b[1], ka * a[2] + kb * b[2], ka * a[3] + kb * b[3]])
}

// ───────────────────────────────────────── THE axis table: FreeD → ArtLux ────────────────────────────────────────────

/// How a tracker's frame maps onto ArtLux's. ONE function (`to_artlux`) reads it; a new tracker adds a variant + a row
/// in the table test, never a second conversion function (plan §2.1).
#[derive(Clone, Debug, PartialEq)]
pub enum Axes {
    /// VIVE Mars. Assumed = FreedZup until VP0 (Monday, on the real hardware) measures what Mars actually puts on the
    /// wire — FreeD's spec has no axis convention and every vendor adds its own sign flips. Change THIS row then.
    Mars,
    /// FreeD as commonly read: Z up, X right, Y forward (away from the operator), millimetres.
    /// artlux.x = X, artlux.y = Z, artlux.z = −Y.
    FreedZup,
    /// Mars's "Unreal axis" option, best effort: Unreal's frame (X forward, Y right, Z up — left-handed) in the same
    /// FreeD fields. artlux.x = Y, artlux.y = Z, artlux.z = −X. Units are taken as FreeD's millimetres; if Mars writes
    /// Unreal centimetres into the mm field, VP0 sees a 10× scale and this row gets the factor. Unreal's yaw/pitch/roll
    /// signs (yaw right, pitch up, roll right-wing-down) match our pan/tilt/roll definitions, so rotation is shared.
    Unreal,
    /// Escape hatch: per ArtLux axis, which FreeD axis (and sign) feeds it; and a sign per pan / tilt / roll.
    Custom { pos: [(usize, f64); 3], rot: [f64; 3] },
}

impl Axes {
    fn parse(v: &serde_json::Value) -> Result<Axes, String> {
        match v["axes"].as_str().unwrap_or("mars") {
            "mars" => Ok(Axes::Mars),
            "freed-zup" => Ok(Axes::FreedZup),
            "unreal" => Ok(Axes::Unreal),
            "custom" => {
                let c = &v["custom"];
                let mut pos = [(0usize, 1f64), (2, 1.), (1, -1.)];
                if let Some(a) = c["pos"].as_array() {
                    if a.len() != 3 { return Err("custom.pos needs 3 entries".into()); }
                    for (i, e) in a.iter().enumerate() {
                        let s = e.as_str().unwrap_or("").trim().to_ascii_lowercase();
                        let (sign, name) = if let Some(r) = s.strip_prefix('-') { (-1., r) } else { (1., s.trim_start_matches('+')) };
                        let idx = match name { "x" => 0, "y" => 1, "z" => 2, _ => return Err(format!("custom.pos[{i}]: '{s}'")) };
                        pos[i] = (idx, sign);
                    }
                }
                let mut rot = [1., 1., 1.];
                if let Some(a) = c["rot"].as_array() {
                    for (i, e) in a.iter().take(3).enumerate() { rot[i] = if e.as_f64().unwrap_or(1.) < 0. { -1. } else { 1. }; }
                }
                Ok(Axes::Custom { pos, rot })
            }
            o => Err(format!("unknown axes '{o}'")),
        }
    }
}

/// A FreeD packet → the TRACKER's pose in ArtLux's world: position in metres, orientation as a quaternion.
///
/// Rotation definitions (all vendors are mapped ONTO these): pan = about the vertical, positive = turn RIGHT seen from
/// above; tilt = about the camera's right axis, positive = look UP; roll = about the view axis, positive = CLOCKWISE
/// seen from behind the camera. At pan = tilt = roll = 0 the camera looks along FreeD +Y = ArtLux −Z — three's
/// camera at identity, so the base rotation is the identity. Intrinsic order pan → tilt → roll (a pan/tilt head's own
/// order: the tilt axis rides on the pan).
///   pan  +p : about +Y by −p  (right-hand rule about +Y turns −Z toward −X; turning right is the other way)
///   tilt +t : about +X by +t  (turns −Z toward +Y)
///   roll +r : about −Z by +r  (= about +Z by −r; right-hand about the view axis is clockwise seen from behind)
pub fn to_artlux(p: &Packet, axes: &Axes) -> ([f64; 3], Quat) {
    let f = [p.x * 0.001, p.y * 0.001, p.z * 0.001];
    let (pos, s) = match axes {
        Axes::Mars | Axes::FreedZup => ([f[0], f[2], -f[1]], [1., 1., 1.]),
        Axes::Unreal => ([f[1], f[2], -f[0]], [1., 1., 1.]),
        Axes::Custom { pos, rot } => ([pos[0].1 * f[pos[0].0], pos[1].1 * f[pos[1].0], pos[2].1 * f[pos[2].0]], *rot),
    };
    let q = qmul(qmul(qaxis([0., 1., 0.], -s[0] * p.pan), qaxis([1., 0., 0.], s[1] * p.tilt)), qaxis([0., 0., 1.], -s[2] * p.roll));
    (pos, qnorm(q))
}

// ───────────────────────────────────────── config ───────────────────────────────────────────────────────────────────

/// A rigid transform with a uniform scale (the stage's; the nodal offset's is 1).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Xf { pub t: [f64; 3], pub r: Quat, pub s: f64 }
impl Default for Xf { fn default() -> Self { Xf { t: [0.; 3], r: QI, s: 1. } } }
impl Xf {
    fn parse(v: &serde_json::Value) -> Xf {
        let mut x = Xf::default();
        if let Some(a) = v["t"].as_array() { for i in 0..3 { x.t[i] = a.get(i).and_then(|e| e.as_f64()).unwrap_or(0.); } }
        if let Some(a) = v["r"].as_array() {
            if a.len() == 4 { x.r = qnorm([0, 1, 2, 3].map(|i| a[i].as_f64().unwrap_or(0.))); }
        }
        if let Some(s) = v["scale"].as_f64() { if s.is_finite() && s > 0. { x.s = s; } }
        x
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct CamCfg {
    pub id: String,
    /// 0 for a FIXED camera (VP3-3) — no socket, never matched by `ingest`.
    pub port: u16,
    /// VP3-3: a "stage eye" — `"fixed": true`, or no port / port 0. No socket is bound; its pose is the REST pose
    /// (stage ∘ nodal, the tracker at its own origin) for ever: the outer frustum's viewpoint, placed by the operator.
    pub fixed: bool,
    pub camera_id: Option<u8>,
    pub axes: Axes,
    pub delay_ms: f64,
    pub predict_ms: f64,
    /// One-euro (minCutoff Hz, beta); None = unfiltered.
    pub filter: Option<(f64, f64)>,
    pub nodal: Xf,
    pub stage: Xf,
    /// VP3-1: the lens as the host knows it — HORIZONTAL fov (degrees), sensor width / height, clip planes (metres).
    pub lens: Lens,
}

/// The camera's lens for the render: symmetric for now. VP2 (lens.rs) adds the principal point and the zoom/focus
/// encoder curves — `view_proj_gl` is the one place that will read them.
#[derive(Clone, Copy, Debug, PartialEq)]
/// VP3-3: `overscan` (≥ 0, ≤ 1; 0 = the lens exactly) widens the frustum — tan(half fov X) and tan(half fov Y) both
/// × (1 + overscan), the aspect kept. It lives IN the lens, so every consumer of `projection_gl` widens together: the
/// VP_CAMERA world (vpworld.rs) is rendered through the widened frustum AND projected back through the same one (a
/// followed `proj`), so the geometry on the wall stays put and only the covered area grows (plan §5.2: a tracking lag
/// then shows more of the inner picture, not the outer frustum's edge).
pub struct Lens { pub fov_deg: f64, pub aspect: f64, pub near: f64, pub far: f64, pub overscan: f64 }
impl Default for Lens { fn default() -> Self { Lens { fov_deg: 50., aspect: 16. / 9., near: 0.05, far: 250., overscan: 0. } } }
impl Lens {
    fn parse(v: &serde_json::Value) -> Lens {
        let d = Lens::default();
        // Every field guarded on its own: a nonsense value (0°, a negative aspect, far ≤ near) falls back rather than
        // building a matrix full of infinities that would blank the projection.
        let pos = |k: &str, def: f64| v[k].as_f64().filter(|x| x.is_finite() && *x > 0.).unwrap_or(def);
        let fov_deg = v["fovDeg"].as_f64().filter(|x| x.is_finite() && *x > 0.1 && *x < 179.).unwrap_or(d.fov_deg);
        let near = pos("near", d.near);
        let far = pos("far", d.far);
        let overscan = v["overscan"].as_f64().filter(|x| x.is_finite()).unwrap_or(0.).clamp(0., 1.);
        Lens { fov_deg, aspect: pos("aspect", d.aspect), near, far: if far > near { far } else { d.far.max(near * 2.) }, overscan }
    }

    /// three.js PerspectiveCamera.updateProjectionMatrix + Matrix4.makePerspective (GL clip, z in [−w, w]), column-major
    /// as Matrix4.toArray — zoom 1, no film offset, no view offset. THREE'S fov is VERTICAL: fovY from our horizontal.
    /// TODO(VP2): the off-axis principal point (lens.rs `Lens::off_axis`) shifts left/right/top/bottom here, exactly as
    /// three's filmOffset / setViewOffset do — the matrix's [8] and [9] stop being 0; nothing else changes.
    pub fn projection_gl(&self) -> [f64; 16] {
        let fov_y = 2. * ((self.fov_deg.to_radians() * 0.5).tan() / self.aspect).atan();
        let (n, f) = (self.near, self.far);
        let top = n * (fov_y * 0.5).tan() * (1. + self.overscan);   // VP3-3: both halves widen (width = aspect × height)
        let height = 2. * top;
        let width = self.aspect * height;
        let left = -0.5 * width;
        let (l, r, t, b) = (left, left + width, top, top - height);
        let mut m = [0f64; 16];
        m[0] = 2. * n / (r - l);
        m[5] = 2. * n / (t - b);
        m[8] = (r + l) / (r - l);
        m[9] = (t + b) / (t - b);
        m[10] = -(f + n) / (f - n);
        m[11] = -1.;
        m[14] = -2. * f * n / (f - n);
        m
    }
}

/// Column-major 4×4 product a × b (three's multiplyMatrices).
fn mul4(a: &[f64; 16], b: &[f64; 16]) -> [f64; 16] {
    let mut o = [0f64; 16];
    for c in 0..4 { for r in 0..4 { o[c * 4 + r] = (0..4).map(|k| a[k * 4 + r] * b[c * 4 + k]).sum(); } }
    o
}

/// The inverse of a camera's world matrix (three's matrixWorldInverse) from its position and rotation: Rᵀ and −Rᵀp.
/// Rigid, scale 1 — a camera has no scale, so the closed form is exact where a general inverse would add rounding.
fn view_matrix(pos: [f64; 3], q: Quat) -> [f64; 16] {
    let (x, y, z, w) = (q[0], q[1], q[2], q[3]);
    // three's Matrix4.compose rotation part (column-major R).
    let r = [
        1. - 2. * (y * y + z * z), 2. * (x * y + w * z), 2. * (x * z - w * y),
        2. * (x * y - w * z), 1. - 2. * (x * x + z * z), 2. * (y * z + w * x),
        2. * (x * z + w * y), 2. * (y * z - w * x), 1. - 2. * (x * x + y * y),
    ];
    // R[col c][row k] = r[c*3+k]; Rᵀ[col c][row k] = R[col k][row c] = r[k*3+c].
    let mut m = [0f64; 16];
    for c in 0..3 { for k in 0..3 { m[c * 4 + k] = r[k * 3 + c]; } }
    for k in 0..3 { m[12 + k] = -(0..3).map(|c| r[k * 3 + c] * pos[c]).sum::<f64>(); }
    m[15] = 1.;
    m
}

/// projection × view (three's `camera.projectionMatrix × camera.matrixWorldInverse`, what the host's captureViewProj
/// sends as `proj.view`) for a pose and a lens — f64 throughout, as three computes it, rounded to f32 once at the end.
pub fn view_proj_of(pose: &Pose, lens: &Lens) -> ([f32; 16], [f32; 3]) {
    let vp = mul4(&lens.projection_gl(), &view_matrix(pose.pos, pose.quat));
    (vp.map(|x| x as f32), pose.pos.map(|x| x as f32))
}

/// VP3-2: the same two matrices SEPARATELY, in f64 — view (three's matrixWorldInverse) and projection — and the eye.
/// A world rendered from the camera needs V on its own (model-view = V × world, its normal matrix, the lights' view-
/// space direction), and composes it in f64 as three's renderer does before the one rounding to f32.
pub fn view_and_proj_of(pose: &Pose, lens: &Lens) -> ([f64; 16], [f64; 16], [f64; 3]) {
    (view_matrix(pose.pos, pose.quat), lens.projection_gl(), pose.pos)
}

/// Column-major 4×4 product, public for the VP world (vpworld.rs composes V × world with it, f64).
pub fn mul4_pub(a: &[f64; 16], b: &[f64; 16]) -> [f64; 16] { mul4(a, b) }

static GLOBAL: OnceLock<Arc<Tracker>> = OnceLock::new();
/// serve.rs installs the process's tracker once; the render's threads read it through `global()`.
pub fn install(t: Arc<Tracker>) { let _ = GLOBAL.set(t); }
pub fn global() -> Option<&'static Arc<Tracker>> { GLOBAL.get() }

impl CamCfg {
    pub fn parse(v: &serde_json::Value) -> Result<CamCfg, String> {
        let id = v["id"].as_str().ok_or("camera without an id")?.to_string();
        // VP3-3: `fixed: true`, or a port that is absent / 0 — a stage eye, no socket. Any other port must be valid.
        let fixed = v["fixed"].as_bool() == Some(true) || v["port"].is_null() || v["port"].as_u64() == Some(0);
        let port = if fixed { 0 } else { v["port"].as_u64().filter(|p| (1..=65535).contains(p)).ok_or_else(|| format!("camera '{id}': bad port"))? as u16 };
        let f = &v["filter"];
        let filter = (f["kind"].as_str() == Some("one-euro"))
            .then(|| (f["minCutoff"].as_f64().unwrap_or(1.).max(1e-3), f["beta"].as_f64().unwrap_or(0.).max(0.)));
        Ok(CamCfg {
            camera_id: v["cameraId"].as_u64().map(|n| n as u8),
            axes: Axes::parse(v).map_err(|e| format!("camera '{id}': {e}"))?,
            delay_ms: v["delayMs"].as_f64().unwrap_or(0.),
            predict_ms: v["predictMs"].as_f64().unwrap_or(0.),
            filter,
            nodal: Xf { s: 1., ..Xf::parse(&v["nodal"]) },
            stage: Xf::parse(&v["stage"]),
            lens: Lens::parse(v),
            id,
            port,
            fixed,
        })
    }
}

// ───────────────────────────────────────── one-euro filter (Casiez, Roussel & Vogel, CHI 2012) ─────────────────────

/// Seven channels: position xyz + quaternion xyzw (filtered component-wise, renormalised after — for the small steps
/// between two tracking samples that is indistinguishable from filtering on the manifold, and far cheaper).
#[derive(Clone, Debug, Default)]
struct Euro { t: Option<f64>, x: [f64; 7], dx: [f64; 7] }

impl Euro {
    fn alpha(cutoff: f64, dt: f64) -> f64 { 1. / (1. + 1. / (2. * std::f64::consts::PI * cutoff * dt)) }
    fn step(&mut self, t: f64, v: [f64; 7], min_cutoff: f64, beta: f64) -> [f64; 7] {
        let Some(t0) = self.t else { self.t = Some(t); self.x = v; self.dx = [0.; 7]; return v; };
        // Two packets in the same QPC tick (a burst after a network stall): a tiny dt, not a division by zero.
        let dt = (t - t0).max(1e-4);
        self.t = Some(t);
        let ad = Self::alpha(1.0, dt); // the derivative's own cutoff: the paper's d_cutoff = 1 Hz
        for i in 0..7 {
            let d = (v[i] - self.x[i]) / dt;
            self.dx[i] += ad * (d - self.dx[i]);
            let a = Self::alpha(min_cutoff + beta * self.dx[i].abs(), dt);
            self.x[i] += a * (v[i] - self.x[i]);
        }
        self.x
    }
}

// ───────────────────────────────────────── per camera ───────────────────────────────────────────────────────────────

const RING_S: f64 = 2.0;
const RING_MAX: usize = 4096; // a 1 kHz flood still keeps a bounded 2 s
const EXTRAPOLATE_MAX_S: f64 = 0.1;
const STALE_S: f64 = 0.5;

#[derive(Clone, Copy, Debug)]
struct Sample {
    t: f64, pos: [f64; 3], quat: Quat,
    /// VP4 §5.3: the LTC timecode at the packet's ARRIVAL (ltc.rs `tc_at`, + how far into that frame) — None while no
    /// LTC input is locked. So a recorded take / OpenTrackIO out carries the house clock per sample, not per report.
    tc: Option<(crate::ltc::Tc, f64)>,
}

/// The pose `Tracker::pose` hands the render: the LENS ENTRANCE PUPIL in ArtLux world (metres, xyzw) at the moment
/// asked for (delay and prediction applied), plus the newest packet's raw lens counts.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pose { pub pos: [f64; 3], pub quat: Quat, pub zoom: u32, pub focus: u32, pub user: u16, pub age_ms: f64 }

struct Cam {
    cfg: CamCfg,
    ring: VecDeque<Sample>,
    last: Option<(f64, Packet)>,
    bad: u64,
    euro: Euro,
    /// VP4 §5.4 (autodelay.rs): the RAW orientation series — mapped to ArtLux axes, BEFORE the filter, delay or
    /// prediction — kept 2 s like the ring. Auto-delay correlates the tracker's own motion, not a smoothed copy of it
    /// (a one-euro filter's lag would be measured as part of the delay, and then corrected twice).
    raw: VecDeque<(f64, Quat)>,
    /// UX1 (plans/vp-ux.md §5.2): the RAW positions beside `raw` (same arrival times, same trim) — only for the
    /// report's jitter σ. Kept apart so `raw_since` (autodelay) keeps its shape.
    rawp: VecDeque<(f64, [f64; 3])>,
    /// The pose last HANDED TO A RENDER (`steady`) — returned again, bit for bit, while the camera has not really moved.
    held: Option<Pose>,
}

/// STILL-CAMERA HYSTERESIS (`Cam::steady`). Every render that follows a tracked camera — the Full look's presenter
/// (view3d, VP3-4), the Simple look (vpworld, VP3-2), a projection that follows it (view3d / calib3d / outputs,
/// VP3-1) — redraws when the pose's BITS change. A camera standing still never gives the same bits twice: the
/// interpolation/extrapolation between samples is not exact in floating point, and a real tracker has sensor noise.
/// So a still camera redrew every tick (found in VP3-4). The fix lives HERE, once, instead of a tolerance in each
/// consumer's change key: below these thresholds the held pose is returned unchanged, so every key is stable.
/// The thresholds are far below one pixel: 0.1 mm of travel, and 2e-5 rad of turn (≈ 0.03 px on a 1280 px, 50° lens).
/// A slow drift is not lost — it accumulates against the HELD pose until it crosses a threshold, then the new pose is
/// taken whole (a step of at most these amounts — invisible). Jitter larger than that is real, and is drawn.
const HOLD_POS_M: f64 = 1e-4;
const HOLD_ANGLE_RAD: f64 = 2e-5;

/// Whether `b` is within the hold thresholds of `a` (and the lens counts are equal — a focus pull is never held).
fn holds(a: &Pose, b: &Pose) -> bool {
    let d2 = (0..3).map(|i| (a.pos[i] - b.pos[i]).powi(2)).sum::<f64>();
    // The angle between two unit quaternions: 2·acos(|dot|); compared without the acos: |dot| ≥ cos(θ/2).
    d2 <= HOLD_POS_M * HOLD_POS_M && qdot(a.quat, b.quat).abs() >= (HOLD_ANGLE_RAD * 0.5).cos()
        && a.zoom == b.zoom && a.focus == b.focus
}

impl Cam {
    fn new(cfg: CamCfg) -> Cam { Cam { cfg, ring: VecDeque::new(), last: None, bad: 0, euro: Euro::default(), raw: VecDeque::new(), rawp: VecDeque::new(), held: None } }

    /// `live_pose` through the still-camera hysteresis (HOLD_*): what every RENDER reads. The vpPose report and
    /// autodelay read the live values — the operator sees the tracker as it is.
    fn steady(&mut self, now: f64) -> Option<Pose> {
        let p = self.live_pose(now)?;
        if let Some(h) = self.held { if holds(&h, &p) { return Some(Pose { age_ms: p.age_ms, user: p.user, ..h }); } }
        self.held = Some(p);
        Some(p)
    }

    /// UX1 (plans/vp-ux.md §5.2): JITTER — the tracker's sample noise over the last 1 s of RAW samples, as σ in mm
    /// and degrees. Not the spread around the mean: a camera dollying at constant speed has a huge spread and no noise.
    /// Each sample is compared with the midpoint of its two neighbours (a second difference, which a constant-velocity
    /// move cancels); for white noise of σ that residual has variance 1.5·σ², hence the √1.5. Cheap: ≤ ~60 samples at
    /// 50 Hz, once per report (30 Hz). None below 3 samples in the window.
    fn jitter(&self, now: f64) -> Option<(f64, f64)> {
        let from = now - 1.0;
        let p: Vec<[f64; 3]> = self.rawp.iter().filter(|s| s.0 > from).map(|s| s.1).collect();
        let q: Vec<Quat> = self.raw.iter().filter(|s| s.0 > from).map(|s| s.1).collect();
        if p.len() < 3 || q.len() < 3 { return None; }
        let mut sp = 0.;
        for w in p.windows(3) { sp += (0..3).map(|i| (w[1][i] - 0.5 * (w[0][i] + w[2][i])).powi(2)).sum::<f64>(); }
        let mut sa = 0.;
        for w in q.windows(3) {
            // The neighbours' midpoint on the sphere (hemisphere-aligned, normalised); the angle to it is 2·acos|dot|.
            let b = if qdot(w[0], w[2]) < 0. { w[2].map(|c| -c) } else { w[2] };
            let m = qnorm([w[0][0] + b[0], w[0][1] + b[1], w[0][2] + b[2], w[0][3] + b[3]]);
            let a = 2. * qdot(w[1], m).abs().min(1.).acos();
            sa += a * a;
        }
        let n = (p.len() - 2) as f64; let na = (q.len() - 2) as f64;
        Some(((sp / n / 1.5).sqrt() * 1000., (sa / na / 1.5).sqrt().to_degrees()))
    }

    fn push(&mut self, t: f64, p: Packet) {
        let (mut pos, mut q) = to_artlux(&p, &self.cfg.axes);
        self.raw.push_back((t, q));
        while self.raw.len() > RING_MAX || self.raw.front().is_some_and(|s| s.0 < t - RING_S) { self.raw.pop_front(); }
        self.rawp.push_back((t, pos));
        while self.rawp.len() > RING_MAX || self.rawp.front().is_some_and(|s| s.0 < t - RING_S) { self.rawp.pop_front(); }
        if let Some((mc, beta)) = self.cfg.filter {
            // Keep the quaternion in the previous one's hemisphere, or q and −q (the same rotation) average to garbage.
            if self.euro.t.is_some() && qdot(q, [self.euro.x[3], self.euro.x[4], self.euro.x[5], self.euro.x[6]]) < 0. { q = q.map(|c| -c); }
            let o = self.euro.step(t, [pos[0], pos[1], pos[2], q[0], q[1], q[2], q[3]], mc, beta);
            pos = [o[0], o[1], o[2]];
            q = qnorm([o[3], o[4], o[5], o[6]]);
        }
        self.ring.push_back(Sample { t, pos, quat: q, tc: None });
        while self.ring.len() > RING_MAX || self.ring.front().is_some_and(|s| s.t < t - RING_S) { self.ring.pop_front(); }
        self.last = Some((t, p));
    }

    /// The tracker's pose (its own frame, before nodal / stage) at time `at`: interpolated between the two samples
    /// around it, or carried on at the last two samples' velocity past the newest — clamped to 100 ms, because a stream
    /// that stopped must freeze, not fly off.
    fn sample(&self, at: f64) -> Option<([f64; 3], Quat)> {
        let n = self.ring.len();
        let last = *self.ring.back()?;
        if at >= last.t {
            if n < 2 { return Some((last.pos, last.quat)); }
            let prev = self.ring[n - 2];
            let span = last.t - prev.t;
            if span <= 1e-6 { return Some((last.pos, last.quat)); }
            let u = (at - last.t).min(EXTRAPOLATE_MAX_S) / span;
            let pos = [0, 1, 2].map(|i| last.pos[i] + (last.pos[i] - prev.pos[i]) * u);
            return Some((pos, slerp(prev.quat, last.quat, 1. + u)));
        }
        let first = self.ring[0];
        if at <= first.t { return Some((first.pos, first.quat)); }
        let i = self.ring.partition_point(|s| s.t <= at); // 1..n-1 here
        let (a, b) = (self.ring[i - 1], self.ring[i]);
        let u = if b.t > a.t { (at - a.t) / (b.t - a.t) } else { 1. };
        Some(([0, 1, 2].map(|k| a.pos[k] + (b.pos[k] - a.pos[k]) * u), slerp(a.quat, b.quat, u)))
    }

    /// world = stage ∘ tracker ∘ nodal — the entrance pupil in the venue, sampled at now − delay + predict.
    fn pose(&self, now: f64) -> Option<Pose> {
        let at = now + (self.cfg.predict_ms - self.cfg.delay_ms) * 0.001;
        let (tp, tq) = self.sample(at)?;
        let (lt, lp) = self.last?;
        Some(Pose { zoom: lp.zoom, focus: lp.focus, user: lp.user, age_ms: (now - lt) * 1000., ..self.place(tp, tq) })
    }

    /// VP3-2: no packet yet — the tracker at its own origin, unrotated, placed exactly as a real sample would be.
    fn rest_pose(&self) -> Pose { self.place([0.; 3], QI) }

    /// What the render draws from NOW: a fixed camera's rest pose always (VP3-3); a tracked one's sampled pose, None
    /// before its first packet.
    fn live_pose(&self, now: f64) -> Option<Pose> { if self.cfg.fixed { Some(Pose { age_ms: 0., ..self.rest_pose() }) } else { self.pose(now) } }

    /// A tracker-frame pose through nodal and stage (the raw lens fields zero — `pose` fills them from the packet).
    fn place(&self, tp: [f64; 3], tq: Quat) -> Pose {
        let (n, s) = (&self.cfg.nodal, &self.cfg.stage);
        let o = qrot(tq, n.t);
        let p = [tp[0] + o[0], tp[1] + o[1], tp[2] + o[2]];
        let q = qmul(tq, n.r);
        let w = qrot(s.r, p);
        Pose {
            pos: [s.t[0] + s.s * w[0], s.t[1] + s.s * w[1], s.t[2] + s.s * w[2]],
            quat: qnorm(qmul(s.r, q)),
            zoom: 0, focus: 0, user: 0, age_ms: f64::INFINITY,
        }
    }
}

// ───────────────────────────────────────── the tracker: sockets, readers, report ────────────────────────────────────

#[derive(Default)]
struct State { cams: Vec<Cam>, errors: HashMap<u16, String> }

struct Reader { stop: Arc<AtomicBool>, thread: std::thread::JoinHandle<()> }

pub struct Tracker {
    epoch: Instant,
    state: Arc<Mutex<State>>,
    readers: Mutex<HashMap<u16, Reader>>,
    reporting: AtomicBool,
}

impl Default for Tracker { fn default() -> Self { Self::new() } }

impl Tracker {
    pub fn new() -> Tracker {
        Tracker { epoch: Instant::now(), state: Arc::default(), readers: Mutex::default(), reporting: AtomicBool::new(false) }
    }

    fn now(&self) -> f64 { self.epoch.elapsed().as_secs_f64() }

    /// `{"type":"vp","cameras":[…]}` — replaces the whole set. Called from serve.rs's stdin thread: binds are instant
    /// and a stopped reader joins within its 100 ms read timeout, well inside main's ping watchdog.
    pub fn configure(self: &Arc<Self>, m: &serde_json::Value) {
        let mut cfgs = Vec::new();
        for c in m["cameras"].as_array().map(|a| a.as_slice()).unwrap_or(&[]) {
            match CamCfg::parse(c) {
                Ok(c) if cfgs.iter().any(|o: &CamCfg| o.id == c.id) => eprintln!("artlux-engine: vp: duplicate camera id '{}' ignored", c.id),
                Ok(c) => cfgs.push(c),
                Err(e) => eprintln!("artlux-engine: vp: {e}"),
            }
        }
        let wanted: HashSet<u16> = cfgs.iter().filter(|c| !c.fixed).map(|c| c.port).collect();
        {
            let mut st = self.state.lock().unwrap();
            let mut old: Vec<Cam> = std::mem::take(&mut st.cams);
            st.cams = cfgs.into_iter().map(|cfg| match old.iter().position(|o| o.cfg.id == cfg.id && o.cfg.port == cfg.port) {
                Some(i) => {
                    let mut c = old.swap_remove(i);
                    // History is in TRACKER axes after the filter: a change to either makes it a different signal.
                    if c.cfg.axes != cfg.axes || c.cfg.filter != cfg.filter || c.cfg.camera_id != cfg.camera_id {
                        c.ring.clear(); c.euro = Euro::default(); c.raw.clear(); c.rawp.clear();
                    }
                    c.cfg = cfg;
                    c
                }
                None => Cam::new(cfg),
            }).collect();
            st.errors.retain(|p, _| wanted.contains(p));
        }
        // Sockets: close the ones no camera wants (state unlocked — a reader takes that lock per packet), open new ones.
        let mut readers = self.readers.lock().unwrap();
        let gone: Vec<u16> = readers.keys().copied().filter(|p| !wanted.contains(p)).collect();
        for p in gone {
            if let Some(r) = readers.remove(&p) { r.stop.store(true, Ordering::SeqCst); let _ = r.thread.join(); }
        }
        for &p in &wanted {
            if readers.contains_key(&p) { continue; }
            match self.open(p) {
                Ok(r) => { readers.insert(p, r); self.state.lock().unwrap().errors.remove(&p); }
                Err(e) => {
                    eprintln!("artlux-engine: vp: port {p}: {e}");
                    self.state.lock().unwrap().errors.insert(p, format!("port {p}: {e}"));
                }
            }
        }
        drop(readers);
        self.ensure_reporting();
    }

    /// The 30 Hz report thread, started once — by the first `vp` config, or (VP4) the first `ltc` one: the timecode
    /// display must read with no camera configured.
    pub fn ensure_reporting(self: &Arc<Self>) {
        if !self.reporting.swap(true, Ordering::SeqCst) {
            let me = Arc::downgrade(self);
            let _ = std::thread::Builder::new().name("vp-report".into()).spawn(move || report_loop(me));
        }
    }

    fn open(&self, port: u16) -> std::io::Result<Reader> {
        // All interfaces: Mars sends unicast to the IP its dashboard is given, and which NIC that is is the venue's call.
        let sock = UdpSocket::bind(("0.0.0.0", port))?;
        sock.set_read_timeout(Some(Duration::from_millis(100)))?;
        let stop = Arc::new(AtomicBool::new(false));
        let (st, sp, epoch) = (self.state.clone(), stop.clone(), self.epoch);
        let thread = std::thread::Builder::new().name(format!("freed:{port}")).spawn(move || {
            let mut buf = [0u8; 2048];
            while !sp.load(Ordering::SeqCst) {
                match sock.recv_from(&mut buf) {
                    // Stamped BEFORE anything else: the arrival time is the only clock FreeD has.
                    Ok((n, _)) => {
                        let at = Instant::now();
                        let t = at.duration_since(epoch).as_secs_f64();
                        ingest(&st, port, &buf[..n], t);
                        // VP4: the timecode at the same arrival instant, onto the samples just pushed (one cheap lock).
                        if let Some(tc) = crate::ltc::tc_at(at) { stamp_tc(&st, port, t, tc); }
                        // UX6: a take records every sample here, at the packet's arrival (vptake.rs) — never from the report.
                        if crate::vptake::on() { record_take(&st, port, t); }
                    }
                    // Timeouts are the stop check's heartbeat; Windows also reports an ICMP "port unreachable" from an
                    // earlier send as ConnectionReset on a UDP recv — neither ends the reader.
                    Err(_) => {}
                }
            }
        })?;
        Ok(Reader { stop, thread })
    }

    /// The pose of camera `id` sampled NOW (delay / prediction applied) — what the render calls (VP3).
    pub fn pose(&self, id: &str) -> Option<Pose> {
        let now = self.now();
        let mut st = self.state.lock().unwrap();
        st.cams.iter_mut().find(|c| c.cfg.id == id)?.steady(now)
    }

    /// VP3-1: camera `id`'s view-projection (GL clip, column-major — `proj.view`'s convention) and eye, sampled NOW.
    /// None until its first packet (the caller keeps the host's matrix); after that always Some — a stream that stops
    /// freezes at its last pose (`Cam::sample` clamps the extrapolation), it never snaps the projection away.
    pub fn view_proj_gl(&self, id: &str) -> Option<([f32; 16], [f32; 3])> {
        let now = self.now();
        let mut st = self.state.lock().unwrap();
        let c = st.cams.iter_mut().find(|c| c.cfg.id == id)?;
        let p = c.steady(now)?;
        Some(view_proj_of(&p, &c.cfg.lens))
    }

    /// VP3-2: camera `id`'s view and projection apart (f64, GL clip, column-major) and its eye, sampled NOW — what a
    /// surface showing the virtual world renders from. Unlike `view_proj_gl`, a CONFIGURED camera that has never sent a
    /// packet still answers: its REST pose (the tracker at its own origin, unrotated, through nodal and stage — where
    /// the operator placed the rig), so the surface shows the world from the stage rather than black while the
    /// tracker boots. None only for a camera the `vp` message does not name (the caller then looks from the origin).
    pub fn view_and_proj(&self, id: &str) -> Option<([f64; 16], [f64; 16], [f64; 3])> {
        let now = self.now();
        let mut st = self.state.lock().unwrap();
        let c = st.cams.iter_mut().find(|c| c.cfg.id == id)?;
        let pose = c.steady(now).unwrap_or_else(|| c.rest_pose());
        Some(view_and_proj_of(&pose, &c.cfg.lens))
    }

    /// VP-K K3: the view and projection of the REAL camera's picture — the lens WITHOUT overscan (overscan widens only the
    /// render; the camera's own picture is the lens). Delay / prediction / hold as for the render.
    pub fn view_and_proj_plate(&self, id: &str) -> Option<([f64; 16], [f64; 16])> {
        let now = self.now();
        let mut st = self.state.lock().unwrap();
        let c = st.cams.iter_mut().find(|c| c.cfg.id == id)?;
        let pose = c.steady(now).unwrap_or_else(|| c.rest_pose());
        let lens = Lens { overscan: 0.0, ..c.cfg.lens };
        let (v, p, _) = view_and_proj_of(&pose, &lens);
        Some((v, p))
    }

    /// VP3-2: the same, rounded to f32 once (the contract's shape: view, projection, eye).
    pub fn view_and_proj_gl(&self, id: &str) -> Option<([f32; 16], [f32; 16], [f32; 3])> {
        self.view_and_proj(id).map(|(v, p, e)| (v.map(|x| x as f32), p.map(|x| x as f32), e.map(|x| x as f32)))
    }

    /// VP3-2: camera `id`'s lens as configured (the VP world's default picture aspect).
    pub fn lens(&self, id: &str) -> Option<Lens> {
        let st = self.state.lock().unwrap();
        st.cams.iter().find(|c| c.cfg.id == id).map(|c| c.cfg.lens)
    }

    /// VP4 §5.4: the tracker's clock (seconds since this Tracker was made) — what every sample is stamped with, so a
    /// video frame stamped with it lines up with them.
    pub fn now_s(&self) -> f64 { self.now() }

    /// VP4 §5.4 (autodelay.rs): camera `id`'s RAW orientation samples newer than `after` (tracker clock, ArtLux axes,
    /// before filter / delay / predict). The caller polls with its last time as a cursor — the ring keeps only 2 s.
    pub fn raw_since(&self, id: &str, after: f64) -> Vec<(f64, Quat)> {
        let st = self.state.lock().unwrap();
        st.cams.iter().find(|c| c.cfg.id == id).map_or_else(Vec::new, |c| c.raw.iter().filter(|s| s.0 > after).copied().collect())
    }

    /// One `vpPose` line, or None when no camera is configured.
    pub fn report(&self) -> Option<String> {
        let now = self.now();
        let st = self.state.lock().unwrap();
        let ltc = crate::ltc::on();
        // VP-K K1: an open camera input (plate.rs) keeps the report running too — its status rides on it (`plates`).
        if st.cams.is_empty() && !ltc && !crate::plate::on() && !crate::learn::on() { return None; }
        let cams: Vec<serde_json::Value> = st.cams.iter().map(|c| {
            let hz = c.ring.iter().rev().take_while(|s| s.t > now - 1.).count() as f64;
            let pose = c.pose(now);
            let age = c.last.map(|(t, _)| (now - t) * 1000.);
            let mut j = serde_json::json!({
                "id": c.cfg.id,
                "ok": age.is_some_and(|a| a <= STALE_S * 1000.),
                "ageMs": age,
                "hz": hz,
                "bad": c.bad,
                "pos": pose.map(|p| p.pos),
                "quat": pose.map(|p| p.quat),
                "zoom": c.last.map(|l| l.1.zoom),
                "focus": c.last.map(|l| l.1.focus),
                "user": c.last.map(|l| l.1.user),
                "raw": c.last.map(|(_, p)| serde_json::json!({ "pan": p.pan, "tilt": p.tilt, "roll": p.roll, "x": p.x, "y": p.y, "z": p.z })),
            });
            if c.cfg.fixed {
                // VP3-3: a stage eye is always "ok" (nothing to wait for), at its rest pose, with no rate.
                let p = c.live_pose(now);
                j["ok"] = true.into(); j["hz"] = 0.0.into(); j["fixed"] = true.into(); j["ageMs"] = 0.0.into();
                j["pos"] = serde_json::json!(p.map(|p| p.pos)); j["quat"] = serde_json::json!(p.map(|p| p.quat));
            } else if let Some(e) = st.errors.get(&c.cfg.port) { j["err"] = e.clone().into(); }
            // VP4: the newest sample's timecode (stamped at its arrival) — present only while LTC is locked.
            if let Some((tc, _)) = c.ring.back().and_then(|s| s.tc) { j["tc"] = tc.to_string().into(); }
            // UX1: the tracker's noise over the last second of RAW samples (before filter / delay / prediction).
            if !c.cfg.fixed { if let Some((pm, ad)) = c.jitter(now) { j["jit"] = serde_json::json!({ "posMm": pm, "angDeg": ad }); } }
            j
        }).collect();
        // UX6: a take in progress (vptake.rs) — its samples and length so far, for the REC display.
        Some(serde_json::json!({ "type": "vpPose", "cams": cams, "tc": if ltc { crate::ltc::status_json() } else { serde_json::Value::Null }, "take": crate::vptake::status_json(), "plates": crate::plate::status_json(), "learn": crate::learn::status_json(), "assist": crate::learn::assist_json(), "sdiOuts": sdi_outs() }).to_string())
    }
}

/// Every datagram → its packets → the cameras on that port that take them. A datagram may hold several D1 packets
/// back to back (some senders batch); each complete one is used.
fn ingest(st: &Mutex<State>, port: u16, b: &[u8], t: f64) {
    let mut st = st.lock().unwrap();
    for chunk in b.chunks_exact(LEN) {
        let Some(p) = decode(chunk) else { continue };
        for c in st.cams.iter_mut().filter(|c| c.cfg.port == port) {
            if !p.ok {
                // A bad checksum's camera byte is as untrusted as the rest: counted on every camera of the port.
                c.bad += 1;
            } else if c.cfg.camera_id.is_none_or(|id| id == p.camera) {
                c.push(t, p);
            }
        }
    }
}

/// UX6 (vptake.rs): the samples a datagram just pushed (time `t`, port `port`) to the take — the raw packet, the lens
/// pupil placed in the world WITHOUT filter / delay / prediction (what post wants: the measured camera), and the timecode
/// the packet arrived in. A fixed camera has no packets, so is never recorded.
fn record_take(st: &Mutex<State>, port: u16, t: f64) {
    let st = st.lock().unwrap();
    for c in st.cams.iter().filter(|c| c.cfg.port == port && !c.cfg.fixed) {
        let Some((lt, p)) = c.last else { continue };
        if lt != t { continue; }
        let (tp, tq) = to_artlux(&p, &c.cfg.axes);
        let w = c.place(tp, tq);
        let tc = c.ring.back().filter(|s| s.t == t).and_then(|s| s.tc);
        crate::vptake::sample(&c.cfg.id, t, &p, w.pos, w.quat, tc);
    }
}

/// VP4: stamp the samples a datagram just pushed (time `t`, port `port`) with the timecode at their arrival.
fn stamp_tc(st: &Mutex<State>, port: u16, t: f64, tc: (crate::ltc::Tc, f64)) {
    let mut st = st.lock().unwrap();
    for c in st.cams.iter_mut().filter(|c| c.cfg.port == port) {
        for s in c.ring.iter_mut().rev().take_while(|s| s.t == t) { s.tc = Some(tc); }
    }
}

/// 30 Hz to main, from its own thread: tracking reports whether or not anything renders. Ends with the tracker.
fn report_loop(t: std::sync::Weak<Tracker>) {
    let period = Duration::from_micros(33_333);
    let mut next = Instant::now();
    loop {
        let Some(tr) = t.upgrade() else { return };
        if let Some(line) = tr.report() {
            let mut o = std::io::stdout().lock();
            let _ = writeln!(o, "{line}").and_then(|_| o.flush());
        }
        drop(tr);
        next += period;
        let now = Instant::now();
        if next > now { std::thread::sleep(next - now); } else { next = now; }
    }
}

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(s: &str) -> Vec<u8> { (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect() }

    /// Packets from the reference encoder (scripts/lib/freed.cjs `encode`) and what its `decode` read back.
    #[test]
    fn decodes_the_js_fixtures() {
        // node -e "const f=require('./scripts/lib/freed.cjs'); console.log(f.encode({...}).toString('hex'))"
        let a = decode(&hex("d101064000fe60000040000134a0fe0bf00177000003e80007d012343c")).unwrap();
        assert_eq!(a, Packet { camera: 1, pan: 12.5, tilt: -3.25, roll: 0.5, x: 1234.5, y: -2000.25, z: 1500., zoom: 1000, focus: 2000, user: 4660, ok: true });
        let b = decode(&hex("d107a60ccd2c8000e98000f8300007d000000000ffffff0000000000d8")).unwrap();
        assert_eq!(b, Packet { camera: 7, pan: -179.89999389648438, tilt: 89., roll: -45., x: -8000., y: 8000., z: 0., zoom: 16777215, focus: 0, user: 0, ok: true });
        let c = decode(&hex("d1ff7ffeb88001480000217ffffa800000000001000001ffffffffff5c")).unwrap();
        assert_eq!(c, Packet { camera: 255, pan: 255.989990234375, tilt: -255.989990234375, roll: 0.001007080078125, x: 131071.90625, y: -131072., z: 0.015625, zoom: 1, focus: 16777215, user: 65535, ok: true });
        // A flipped byte: still decoded (a logger shows it), flagged.
        let mut bad = hex("d101064000fe60000040000134a0fe0bf00177000003e80007d012343c");
        bad[5] ^= 1;
        assert!(!decode(&bad).unwrap().ok);
        assert!(decode(&bad[..28]).is_none());
        assert!(decode(&[0xD2; 29]).is_none());
    }

    fn pk(pan: f64, tilt: f64, roll: f64, x: f64, y: f64, z: f64) -> Packet {
        Packet { camera: 1, pan, tilt, roll, x, y, z, zoom: 0, focus: 0, user: 0, ok: true }
    }
    fn close(a: [f64; 3], b: [f64; 3], eps: f64) -> bool { (0..3).all(|i| (a[i] - b[i]).abs() < eps) }

    /// THE axis table: one row per `Axes` value — a known packet → position (m) + where the camera looks + its up.
    #[test]
    fn axis_table() {
        let fwd = |q| qrot(q, [0., 0., -1.]);
        let up = |q| qrot(q, [0., 1., 0.]);
        let s = std::f64::consts::FRAC_1_SQRT_2;
        // (axes, packet, position, forward, up)
        let rows: Vec<(Axes, Packet, [f64; 3], [f64; 3], [f64; 3])> = vec![
            // FreeD Z-up: X right, Y forward, Z up. Identity looks along FreeD +Y = ArtLux −Z.
            (Axes::FreedZup, pk(0., 0., 0., 1000., 2000., 3000.), [1., 3., -2.], [0., 0., -1.], [0., 1., 0.]),
            (Axes::FreedZup, pk(90., 0., 0., 0., 0., 0.), [0., 0., 0.], [1., 0., 0.], [0., 1., 0.]),   // pan right → +X
            (Axes::FreedZup, pk(0., 45., 0., 0., 0., 0.), [0., 0., 0.], [0., s, -s], [0., s, s]),       // tilt up
            (Axes::FreedZup, pk(0., 0., 90., 0., 0., 0.), [0., 0., 0.], [0., 0., -1.], [1., 0., 0.]),   // roll clockwise: up → right
            (Axes::FreedZup, pk(90., 45., 0., 0., 0., 0.), [0., 0., 0.], [s, s, 0.], [-s, s, 0.]),      // tilt rides on pan
            // Mars = FreedZup until VP0 measures it.
            (Axes::Mars, pk(90., 0., 0., 1000., 2000., 3000.), [1., 3., -2.], [1., 0., 0.], [0., 1., 0.]),
            // Unreal: X forward, Y right, Z up.
            (Axes::Unreal, pk(0., 0., 0., 1000., 2000., 3000.), [2., 3., -1.], [0., 0., -1.], [0., 1., 0.]),
            (Axes::Unreal, pk(-90., 0., 0., 0., 0., 0.), [0., 0., 0.], [-1., 0., 0.], [0., 1., 0.]),
            // Custom: a tracker with Y up and Z toward the operator, pan sign flipped.
            (Axes::Custom { pos: [(0, 1.), (1, 1.), (2, 1.)], rot: [-1., 1., 1.] }, pk(90., 0., 0., 1000., 2000., 3000.), [1., 2., 3.], [-1., 0., 0.], [0., 1., 0.]),
        ];
        for (i, (axes, p, pos, f, u)) in rows.into_iter().enumerate() {
            let (gp, q) = to_artlux(&p, &axes);
            assert!(close(gp, pos, 1e-9), "row {i}: pos {gp:?} != {pos:?}");
            assert!(close(fwd(q), f, 1e-9), "row {i}: forward {:?} != {f:?}", fwd(q));
            assert!(close(up(q), u, 1e-9), "row {i}: up {:?} != {u:?}", up(q));
        }
    }

    fn cfg() -> CamCfg {
        CamCfg { id: "c".into(), port: 1, fixed: false, camera_id: None, axes: Axes::FreedZup, delay_ms: 0., predict_ms: 0., filter: None, nodal: Xf::default(), stage: Xf::default(), lens: Lens::default() }
    }

    #[test]
    fn composition_stage_and_nodal() {
        let mut c = cfg();
        // Nodal: the pupil 10 cm in front of the puck (tracker frame −Z). Stage: turned 90° about Y, moved, scaled 2.
        c.nodal = Xf { t: [0., 0., -0.1], r: QI, s: 1. };
        c.stage = Xf { t: [5., 0., 0.], r: qaxis([0., 1., 0.], 90.), s: 2. };
        let mut cam = Cam::new(c);
        cam.push(0., pk(90., 0., 0., 0., 0., 1000.)); // at 1 m height, panned right: looking +X
        let p = cam.pose(0.).unwrap();
        // tracker: (0,1,0), pupil 0.1 along +X → (0.1,1,0); stage rot 90° about Y: (0,1,-0.1); ×2 → (0,2,-0.2); +5x.
        assert!(close(p.pos, [5., 2., -0.2], 1e-9), "{:?}", p.pos);
        assert!(close(qrot(p.quat, [0., 0., -1.]), [0., 0., -1.], 1e-9));
    }

    #[test]
    fn interpolation_delay_and_extrapolation() {
        let mut c = cfg();
        c.delay_ms = 10.;
        let mut cam = Cam::new(c.clone());
        cam.push(0.00, pk(0., 0., 0., 0., 0., 0.));
        cam.push(0.02, pk(20., 0., 0., 20., 0., 0.));
        // now 0.02, delay 10 ms → halfway: x 10 mm, pan 10°.
        let p = cam.pose(0.02).unwrap();
        assert!(close(p.pos, [0.010, 0., 0.], 1e-12), "{:?}", p.pos);
        let (_, q) = to_artlux(&pk(10., 0., 0., 0., 0., 0.), &Axes::FreedZup);
        assert!(qdot(p.quat, q).abs() > 1. - 1e-12);
        // Prediction past the newest: constant velocity (1 mm/ms), clamped at 100 ms.
        cam.cfg.delay_ms = 0.;
        cam.cfg.predict_ms = 30.;
        assert!(close(cam.pose(0.02).unwrap().pos, [0.050, 0., 0.], 1e-12));
        cam.cfg.predict_ms = 500.;
        assert!(close(cam.pose(0.02).unwrap().pos, [0.120, 0., 0.], 1e-12));
    }

    /// VP3-1: `view_proj_of` IS three's `projectionMatrix × matrixWorldInverse` for a PerspectiveCamera whose fov is the
    /// vertical one our horizontal implies. Reference numbers from three itself (node_modules/three):
    ///   node -e "const T=require('three'); fovY=2*atan(tan(fovX/2)/aspect); c=new T.PerspectiveCamera(fovY°,aspect,n,f);
    ///   c.position.set(..); c.quaternion.set(..).normalize(); c.updateMatrixWorld(true);
    ///   new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).toArray()"
    #[test]
    fn view_proj_matches_three() {
        let pose = |pos: [f64; 3], quat: Quat| Pose { pos, quat, zoom: 0, focus: 0, user: 0, age_ms: 0. };
        let cases: [(Lens, Pose, [f64; 16]); 2] = [
            (Lens::default(), pose([0.; 3], QI),
                [2.144506921, 0., 0., 0., 0., 3.812456748, 0., 0., 0., 0., -1.00040008, -1., 0., 0., -0.100020004, 0.]),
            (Lens { fov_deg: 70., aspect: 1.5, near: 0.1, far: 100., overscan: 0. },
                pose([1.5, 2.2, -3.1], [0.10468478451804274, 0.3140543535541282, -0.05234239225902137, 0.9421630606623845]),
                [1.138605671, 0.3521460839, -0.5819847245, -0.5808219178, -0.04695281118, 2.083530996, 0.230597721, 0.2301369863,
                 -0.8608015383, 0.3521460839, -0.7823851249, -0.7808219178, -4.273097091, -4.020334457, -2.259931987, -2.055616438]),
        ];
        for (i, (lens, p, want)) in cases.iter().enumerate() {
            let (vp, eye) = view_proj_of(p, lens);
            for k in 0..16 { assert!((vp[k] as f64 - want[k]).abs() < 1e-5, "case {i} [{k}]: {} != {}", vp[k], want[k]); }
            assert_eq!(eye, p.pos.map(|x| x as f32));
        }
        // An old (VP1) message: the defaults; a nonsense one: the defaults too, never a matrix of infinities.
        assert_eq!(Lens::parse(&serde_json::json!({})), Lens::default());
        assert_eq!(Lens::parse(&serde_json::json!({"fovDeg":0,"aspect":-1,"near":1,"far":0.5})).fov_deg, 50.);
        assert!(Lens::parse(&serde_json::json!({"near":1,"far":0.5})).far > 1.);
    }

    /// VP3-3: overscan widens both tangents by (1 + o) — m[0] and m[5] divide by it, nothing else moves — and is clamped.
    #[test]
    fn overscan_widens_the_frustum() {
        let l0 = Lens { fov_deg: 60., aspect: 1.5, near: 0.1, far: 100., overscan: 0. };
        let l1 = Lens { overscan: 0.2, ..l0 };
        let (a, b) = (l0.projection_gl(), l1.projection_gl());
        assert!((a[0] / b[0] - 1.2).abs() < 1e-12 && (a[5] / b[5] - 1.2).abs() < 1e-12);
        for k in [8, 9, 10, 11, 14] { assert_eq!(a[k], b[k]); }
        assert_eq!(Lens::parse(&serde_json::json!({"overscan": 7})).overscan, 1.);
        assert_eq!(Lens::parse(&serde_json::json!({"overscan": -1})).overscan, 0.);
    }

    /// VP3-3: a fixed camera parses without a port, and draws from its rest pose (stage ∘ nodal) with no packet ever.
    #[test]
    fn fixed_camera_is_its_rest_pose() {
        for v in [serde_json::json!({"id":"eye","fixed":true,"port":40000,"stage":{"t":[1,2,3]}}), serde_json::json!({"id":"eye","stage":{"t":[1,2,3]}}),
                  serde_json::json!({"id":"eye","port":0,"stage":{"t":[1,2,3]}})] {
            let c = CamCfg::parse(&v).unwrap();
            assert!(c.fixed && c.port == 0);
            let cam = Cam::new(c);
            assert!(cam.pose(1.).is_none());
            assert_eq!(cam.live_pose(1.).unwrap().pos, [1., 2., 3.]);
        }
        assert!(!CamCfg::parse(&serde_json::json!({"id":"c","port":40000})).unwrap().fixed);
        assert!(CamCfg::parse(&serde_json::json!({"id":"c","port":70000})).is_err());
    }

    /// The still-camera hysteresis: a camera that does not really move hands every render the SAME bits (so no change
    /// key moves and nothing redraws), a real move goes through at once, and a slow drift is followed, not lost.
    #[test]
    fn a_still_camera_holds_its_pose_bit_for_bit() {
        let mut cam = Cam::new(cfg());
        cam.push(0.00, pk(10., 5., 0., 1000., 2000., 1500.));
        cam.push(0.02, pk(10., 5., 0., 1000., 2000., 1500.));
        let a = cam.steady(0.03).unwrap();
        // Sensor noise far under the thresholds (0.02 mm, 0.0003°), and extrapolation at another instant: held exactly.
        cam.push(0.04, pk(10.0003, 5., 0., 1000.02, 2000., 1500.));
        let b = cam.steady(0.047).unwrap();
        assert_eq!((a.pos, a.quat), (b.pos, b.quat), "a still camera must give the same bits");
        // A real move (1 mm): taken whole, at once.
        cam.push(0.06, pk(10., 5., 0., 1001., 2000., 1500.));
        cam.push(0.08, pk(10., 5., 0., 1001., 2000., 1500.));
        let c = cam.steady(0.08).unwrap();
        assert!((c.pos[0] - a.pos[0] - 0.001).abs() < 1e-9, "{:?} vs {:?}", c.pos, a.pos);
        // A slow drift of 0.03 mm a step: held for a few steps, then followed — never more than a threshold behind.
        let mut t = 0.1; let mut x = 1001.;
        for _ in 0..20 {
            x += 0.03; t += 0.02;
            cam.push(t, pk(10., 5., 0., x, 2000., 1500.)); cam.push(t + 0.001, pk(10., 5., 0., x, 2000., 1500.));
            let p = cam.steady(t + 0.001).unwrap();
            assert!((x * 0.001 - p.pos[0]).abs() <= HOLD_POS_M + 1e-9, "drift lost: {} vs {}", p.pos[0], x * 0.001);
        }
        // A turn over the angle threshold (0.01° ≫ 2e-5 rad) is taken.
        cam.push(t + 0.02, pk(10.01, 5., 0., x, 2000., 1500.)); cam.push(t + 0.021, pk(10.01, 5., 0., x, 2000., 1500.));
        let d = cam.steady(t + 0.021).unwrap();
        assert!(qdot(d.quat, a.quat).abs() < (HOLD_ANGLE_RAD * 0.5).cos());
    }

    #[test]
    fn one_euro_smooths_and_converges() {
        let mut c = cfg();
        c.filter = Some((1.0, 0.0));
        let mut cam = Cam::new(c);
        cam.push(0., pk(0., 0., 0., 0., 0., 0.));
        cam.push(0.02, pk(0., 0., 0., 100., 0., 0.)); // a 10 cm jump: heavily smoothed at 1 Hz
        let x = cam.ring.back().unwrap().pos[0];
        assert!(x > 0. && x < 0.02, "{x}");
        for i in 2..500 { cam.push(i as f64 * 0.02, pk(0., 0., 0., 100., 0., 0.)); }
        assert!((cam.ring.back().unwrap().pos[0] - 0.1).abs() < 1e-6);
    }

    /// UX1: jitter is NOISE, not motion — a constant-velocity dolly reads ~0, the same move with ±0.5 mm noise reads it.
    #[test]
    fn jitter_is_noise_not_motion() {
        let cfg = CamCfg::parse(&serde_json::json!({"id":"c","port":40000})).unwrap();
        let mut c = Cam::new(cfg);
        for i in 0..50 { let t = i as f64 * 0.02; c.rawp.push_back((t, [t, 0., 0.])); c.raw.push_back((t, [0., 0., 0., 1.])); }
        let (pm, ad) = c.jitter(0.99).unwrap();
        assert!(pm < 1e-6 && ad < 1e-6, "constant motion read as jitter: {pm} mm {ad}°");
        c.rawp.clear();
        for i in 0..50 { let t = i as f64 * 0.02; c.rawp.push_back((t, [t + if i % 2 == 0 { 0.0005 } else { -0.0005 }, 0., 0.])); }
        let (pm, _) = c.jitter(0.99).unwrap();
        assert!(pm > 0.3 && pm < 2.0, "±0.5 mm noise read as {pm} mm");
    }
}

/// VP-K K7-3: the SDI program outs' status lines (sdiout.rs; none off Windows).
fn sdi_outs() -> serde_json::Value {
    #[cfg(windows)]
    { crate::sdiout::status_json() }
    #[cfg(not(windows))]
    { serde_json::Value::Array(Vec::new()) }
}
