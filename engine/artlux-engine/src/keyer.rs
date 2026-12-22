//! VP-K K2 (plans/vp-keyer.md §2, §5) — THE BASELINE GREEN-SCREEN KEYER, on the GPU, for an UNEVENLY LIT screen.
//!
//! A key built on ONE green colour fails on a badly lit screen: the dark corners are a darker, greyer green than the
//! colour it compares with, so it either leaves them as fog or — pulled harder — eats into hair, skin and dark costume.
//! This keyer compares every pixel with the LOCAL screen colour instead — what the screen looks like THERE with nobody
//! in front of it (Nuke's IBK idea):
//!
//!   1. THE SCREEN COLOUR, automatic: the mean of the greenest pixels (the green dominance d = g − max(r, b) within half
//!      of the frame's maximum) — two GPU reductions, no read-back. Or a colour the operator picks.
//!   2. WHERE THE SCREEN SURELY IS: a pixel whose green dominance RELATIVE TO ITS OWN BRIGHTNESS (d / g) is close to the
//!      screen colour's — a dark corner (0.05, 0.20, 0.07) is as "green" as the lit centre (0.10, 0.65, 0.20) by that
//!      measure, though half as bright. Eroded 3×3, so a mixed edge pixel never seeds the screen estimate.
//!   3. THE LOCAL SCREEN COLOUR everywhere: a PUSH–PULL fill of those pixels' colours (a mip pyramid of colour × weight,
//!      then filled back up from the coarsest level) — the screen's own colour where it is visible, and behind the actor
//!      the colour of the screen around them. A few hundred microseconds; no hand-made clean plate. Done twice: a first,
//!      coarse estimate throws out the GLINTS — the screen mirrored in something dark (a glossy shoe, black cloth) is as
//!      purely green as a dark corner, but ABRUPTLY darker than the screen around it (REJECT) — then the estimate itself.
//!   4. THE MATTE: the colour difference against that local colour, IBK-style: α = 1 − l / l_screen with l = g − ½(r + b)
//!      (LINEAR in an edge pixel's mix, so the edge's α is the mix — g − max(r, b) is not, and leaves a line), then the operator's
//!      one STRENGTH control (black + white clip together: harder keys cut noise in the screen and fill thin foreground).
//!   5. UNMIX + SPILL: an edge pixel is α · foreground + (1 − α) · the screen behind it, and that screen colour is known
//!      (step 3), so its share is SUBTRACTED — the green rim of an edge goes, instead of being greyed. Green left on the
//!      foreground itself (bounce) is removed and replaced by grey of the same luminance — K5 replaces it with the
//!      world's light instead (light wrap).
//!      A half-transparent spot enclosed by solid foreground is such a glint, not a hole: made solid (FILL).
//!   6. EDGE: shrink / grow (a min / max filter of the matte) and soften (a blur), each separable.
//!   7. OUT: the composite (the keyed plate over the background, premultiplied) or one of the judging views — the matte,
//!      the plate, the screen estimate (a screen that is dark or patchy is SEEN), the despilled foreground.
//!
//! Plain WGSL compute over Rgba16Float intermediates; every texture is reused while the size holds. The input is the
//! plate surface's picture (8-bit RGBA today — the v210 decode's output, or any surface; the 10-bit float path is K3's).
//! `the_local_screen_beats_one_colour` measures what this buys on a synthetic, badly lit screen with a known matte.

use serde_json::Value;

/// What the keyer draws.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum View { Comp, Matte, Plate, Screen, Despill, Assist }

/// The operator's settings (a Key surface's `content.key`).
#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    pub view: View,
    /// 0..1: how hard it keys (black + white clip together). 0.5 = the default.
    pub strength: f32,
    /// Compare with the LOCAL screen colour (the push–pull fill) — off = one colour for the whole frame (the classic key).
    pub local: bool,
    /// A picked screen colour (R'G'B' 0..1); None = automatic.
    pub screen: Option<[f32; 3]>,
    /// Pixels: > 0 shrinks the matte (min filter), < 0 grows it.
    pub shrink: f32,
    /// Pixels of blur on the matte's edge.
    pub soften: f32,
    /// 0..1: how much green spill is removed.
    pub spill: f32,
    /// K4 — AI ASSIST: use the person mask handed in with the plate (`key_learned`'s `assist`), when there is one.
    pub assist: bool,
    /// K4-3 — REFINE the AI's edge: a guided filter fits the coarse mask to the plate's own edges, and where a pixel looks
    /// like screen that refined edge decides (a green costume's outline). Off = the K4-1 fusion (sure core / outside only).
    pub refine: bool,
    /// Which refinements (bit 1 the refined fill, 2 outside by the refined edge, 4 the hue gate) — the measuring harness
    /// compares them; the default is the measured best.
    pub refine_bits: u32,
    /// K5 — THE GARBAGE MATTE: what happens OUTSIDE the green screen, the screens' models seen through the tracked lens
    /// (the Key's Learn camera + screens): nothing (Off), never keyed (Keep — the plate as shot), or replaced by the
    /// world (World — set extension; a person the AI sees there is kept).
    pub garbage: Garbage,
    /// Pixels the screen's footprint is grown by (< 0 shrinks) — room for the tracking and lens error.
    pub garbage_grow: f32,
    /// Pixels of blur on the footprint's edge.
    pub garbage_soft: f32,
    /// K6 — LIGHT WRAP, 0..1: the world's light around the actor bleeds onto the actor's edge (as real light would), so
    /// the actor sits IN the world instead of on it. 0 = off (the default).
    pub wrap: f32,
    /// Pixels the wrap reaches in from the edge.
    pub wrap_radius: f32,
    /// K6 — SHADOW, 0..1: the actor's shadow on the screen (a darker patch of the screen's OWN colour) carried onto the
    /// world. 0 = removed with the screen (the default), 1 = as deep as on the floor. Needs a LEARNED screen (K3): only
    /// the empty screen, measured, says what is shadow; where nothing was learned there is none.
    pub shadow: f32,
    /// KC1 (plans/keyed-cutout.md) — TRANSPARENT: no world behind; the composite is the keyed foreground, PREMULTIPLIED,
    /// with alpha = the matte — a picture a 3D screen set to *Cut out* stands in the scene. The finishing (wrap, shadow)
    /// needs a world behind and is off. The judging views are unchanged (opaque).
    pub transparent: bool,
}

/// K5 — outside the green screen (see `Settings::garbage`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Garbage { Off, Keep, World }

impl Default for Settings {
    fn default() -> Self { Settings { view: View::Comp, strength: 0.5, local: true, screen: None, shrink: 0.0, soften: 0.0, spill: 1.0, assist: false, refine: true, refine_bits: 1 | 2 | 4 | 8 | 16, garbage: Garbage::Off, garbage_grow: 8.0, garbage_soft: 4.0, wrap: 0.0, wrap_radius: 12.0, shadow: 0.0, transparent: false } }
}

impl Settings {
    pub fn from_json(k: &Value) -> Settings {
        let d = Settings::default();
        let f = |n: &str, dv: f32, lo: f32, hi: f32| k[n].as_f64().map(|x| (x as f32).clamp(lo, hi)).filter(|x| x.is_finite()).unwrap_or(dv);
        Settings {
            view: match k["view"].as_str() { Some("matte") => View::Matte, Some("plate") => View::Plate, Some("screen") => View::Screen, Some("despill") => View::Despill, Some("assist") => View::Assist, _ => View::Comp },
            strength: f("strength", d.strength, 0.0, 1.0),
            local: k["local"].as_bool().unwrap_or(true),
            screen: k["screen"].as_array().filter(|a| a.len() == 3).map(|a| std::array::from_fn(|i| a[i].as_f64().unwrap_or(0.0).clamp(0.0, 1.0) as f32)),
            shrink: f("shrink", 0.0, -8.0, 8.0),
            soften: f("soften", 0.0, 0.0, 16.0),
            spill: f("spill", d.spill, 0.0, 1.0),
            assist: k["assist"].as_bool().unwrap_or(false),
            refine: k["refine"].as_bool().unwrap_or(true),
            refine_bits: d.refine_bits,
            garbage: match k["garbage"].as_str() { Some("keep") => Garbage::Keep, Some("world") => Garbage::World, _ => Garbage::Off },
            garbage_grow: f("garbageGrow", d.garbage_grow, -32.0, 32.0),
            garbage_soft: f("garbageSoft", d.garbage_soft, 0.0, 32.0),
            wrap: f("wrap", d.wrap, 0.0, 1.0),
            wrap_radius: f("wrapRadius", d.wrap_radius, 1.0, 64.0),
            shadow: f("shadow", d.shadow, 0.0, 1.0),
            transparent: k["transparent"].as_bool().unwrap_or(false),
        }
    }
}

// ───────────────────────────────────────── the shaders ────────────────────────────────────────────────────────────

/// Shared by every pass: the uniform block and the screen colour from the statistics buffer.
const COMMON: &str = r#"
struct P {
    w: u32, h: u32, view: u32, local: u32,
    fixed: vec4<f32>,          // xyz = a picked screen colour, w = 1 when picked
    strength: f32, spill: f32, radius: f32, mode: u32,   // radius / mode: the morph pass's (0 min, 1 max, 2 blur; dir in bit 4)
    learned: u32, assist: u32, amargin: f32, refine: u32,   // K3: a learned screen is bound; K4: a person mask, its margin (mask texels), its edge refined (guided filter)
    garbage: u32, wrap: f32, wrap_r: f32, shadow: f32,      // K5: 0 off, 1 keep outside the screen, 2 the world outside (a person the AI sees kept); K6: light wrap (amount, px), shadow kept
    transparent: u32, _t0: u32, _t1: u32, _t2: u32,          // KC1: the composite is the premultiplied foreground, alpha = the matte
};
// K3: n2 / l* / k* = the DRIFT match's sums — the live picture and the learned screen over pixels that are both screen.
struct Stats { maxd: atomic<u32>, cnt: atomic<u32>, sr: atomic<u32>, sg: atomic<u32>, sb: atomic<u32>,
    n2: atomic<u32>, lr: atomic<u32>, lg: atomic<u32>, lb: atomic<u32>, kr: atomic<u32>, kg: atomic<u32>, kb: atomic<u32> };
fn dom(c: vec3<f32>) -> f32 { return c.g - max(c.r, c.b); }
// The MATTE's colour difference is LINEAR in the mix (IBK's red / blue weights 0.5): for an edge pixel m = α·fg +
// (1 − α)·screen, lin(m) = α·lin(fg) + (1 − α)·lin(screen), so 1 − lin(m) / lin(screen) is α for any foreground with
// lin(fg) ≈ 0. `dom` (g − max(r, b)) is not: as skin (red-led) mixes into the screen the max switches from red to green,
// and a half-and-half pixel reads ~85 % solid — the yellow-green line that unmixing then leaves on the edge.
fn lin(c: vec3<f32>) -> f32 { return c.g - 0.5 * (c.r + c.b); }
"#;

const STAT1: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let d = dom(textureLoad(plate, vec2<u32>(id.xy), 0).rgb);
    if (d > 0.0) { atomicMax(&st.maxd, u32(clamp(d, 0.0, 1.0) * 65535.0)); }
}
"#;

const STAT2: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb;
    let m = f32(atomicLoad(&st.maxd)) / 65535.0;
    if (dom(c) >= 0.5 * m && dom(c) > 0.04) {
        atomicAdd(&st.cnt, 1u);
        atomicAdd(&st.sr, u32(c.r * 255.0)); atomicAdd(&st.sg, u32(c.g * 255.0)); atomicAdd(&st.sb, u32(c.b * 255.0));
    }
}
"#;

/// K3 — THE DRIFT MATCH: where the learned screen is well covered and the live pixel is screen, sum both — the ratio is
/// the light's change since the screen was learned (a dimmer, a cloud on a window, the camera's iris), per channel.
const STAT3: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@group(0) @binding(3) var learned: texture_2d<f32>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let l = textureLoad(learned, vec2<u32>(id.xy), 0);
    if (l.a < 0.5) { return; }
    let c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb;
    if (dom(c) / max(c.g, 1e-3) < 0.5 || c.g < 0.03) { return; }
    atomicAdd(&st.n2, 1u);
    atomicAdd(&st.lr, u32(c.r * 255.0)); atomicAdd(&st.lg, u32(c.g * 255.0)); atomicAdd(&st.lb, u32(c.b * 255.0));
    atomicAdd(&st.kr, u32(clamp(l.r, 0.0, 1.0) * 255.0)); atomicAdd(&st.kg, u32(clamp(l.g, 0.0, 1.0) * 255.0)); atomicAdd(&st.kb, u32(clamp(l.b, 0.0, 1.0) * 255.0));
}
"#;

/// The screen colour: picked, else the statistics' mean, else a generic chroma green.
const SCREEN: &str = r#"
fn screen0() -> vec3<f32> {
    if (p.fixed.w > 0.5) { return p.fixed.xyz; }
    let n = atomicLoad(&st.cnt);
    if (n == 0u) { return vec3<f32>(0.1, 0.6, 0.2); }
    return vec3<f32>(f32(atomicLoad(&st.sr)), f32(atomicLoad(&st.sg)), f32(atomicLoad(&st.sb))) / (255.0 * f32(n));
}
"#;

/// Where the screen surely is (eroded 3×3) → the push pyramid's level 0: (colour × weight, weight).
const CONF: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@group(0) @binding(3) var push0: texture_storage_2d<rgba16float, write>;
fn conf(c: vec3<f32>, rel: f32) -> f32 {
    // Green dominance relative to the pixel's own brightness, against the screen colour's: lighting-independent.
    let r = dom(c) / max(c.g, 1e-3);
    return smoothstep(0.55, 0.85, r / max(rel, 1e-3)) * step(0.03, c.g);
}
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let s0 = screen0();
    let rel = dom(s0) / max(s0.g, 1e-3);
    var w = 1.0;
    for (var dy = -1; dy <= 1; dy = dy + 1) {
        for (var dx = -1; dx <= 1; dx = dx + 1) {
            let q = clamp(vec2<i32>(id.xy) + vec2<i32>(dx, dy), vec2<i32>(0), vec2<i32>(i32(p.w) - 1, i32(p.h) - 1));
            w = min(w, conf(textureLoad(plate, q, 0).rgb, rel));
        }
    }
    let c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb;
    textureStore(push0, vec2<u32>(id.xy), vec4<f32>(c * w, w));
}
"#;

/// GLINTS, 1 — the confidence again, against the FIRST estimate of the screen around (`refc`: the pull at a level whose
/// texel is ~1/16 of the frame's height). Studio light falls off gradually; a pixel as purely green as the screen but
/// ABRUPTLY darker than the screen around it is the screen mirrored in something dark (a glossy shoe, a car), not a badly
/// lit bit of it. Such a pixel no longer seeds the estimate. In encoded values (the plate's gamma): a cast shadow of half
/// the light is ~0.73 of its surroundings — kept as screen; a glint in black leather 0.1–0.6.
const REJECT: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@group(0) @binding(3) var push0: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var refc: texture_2d<f32>;
@group(0) @binding(5) var smp: sampler;
fn conf(c: vec3<f32>, rel: f32, g0: f32) -> f32 {
    let r = dom(c) / max(c.g, 1e-3);
    return smoothstep(0.55, 0.85, r / max(rel, 1e-3)) * step(0.03, c.g) * smoothstep(0.58, 0.68, c.g / max(g0, 1e-3));
}
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let s0 = screen0();
    let rel = dom(s0) / max(s0.g, 1e-3);
    let g0 = textureSampleLevel(refc, smp, (vec2<f32>(id.xy) + 0.5) / vec2<f32>(f32(p.w), f32(p.h)), 0.0).g;
    var w = 1.0;
    for (var dy = -1; dy <= 1; dy = dy + 1) {
        for (var dx = -1; dx <= 1; dx = dx + 1) {
            let q = clamp(vec2<i32>(id.xy) + vec2<i32>(dx, dy), vec2<i32>(0), vec2<i32>(i32(p.w) - 1, i32(p.h) - 1));
            w = min(w, conf(textureLoad(plate, q, 0).rgb, rel, g0));
        }
    }
    let c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb;
    textureStore(push0, vec2<u32>(id.xy), vec4<f32>(c * w, w));
}
"#;

/// GLINTS, 2 — a half-transparent spot ENCLOSED by solid foreground is a reflection ON it, not a hole in it: made solid.
/// Enclosed = in each of 8 directions solid matte (α ≥ 0.9) comes within ~1/54 of the frame's height, before any clear
/// pixel (α < 0.2) — so an outline, a gap between fingers or strands of hair, motion blur and a shadow on the floor (each
/// open to the screen on some side) are left as keyed. The colour stays the unmixed one: the glint's green is already out.
const FILL: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    var k = textureLoad(src, vec2<u32>(id.xy), 0);
    if (k.a >= 0.2 && k.a < 0.995) {
        let far = max(8, i32(p.h) / 54);
        var shut = true;
        for (var n = 0; n < 8 && shut; n = n + 1) {
            let a = f32(n) * 0.7853982;
            let v = vec2<f32>(cos(a), sin(a));
            var hit = false;
            for (var r = 1; r <= far; r = r + 1) {
                let q = vec2<i32>(id.xy) + vec2<i32>(round(v * f32(r)));
                if (q.x < 0 || q.y < 0 || q.x >= i32(p.w) || q.y >= i32(p.h)) { break; }
                let m = textureLoad(src, q, 0).a;
                if (m < 0.2) { break; }
                if (m >= 0.9) { hit = true; break; }
            }
            shut = hit;
        }
        if (shut) { k = vec4<f32>(k.rgb / k.a, 1.0); }
    }
    textureStore(dst, vec2<u32>(id.xy), k);
}
"#;

/// One level of the push pyramid: the mean of the 2×2 below (clamped at an odd edge).
const DOWN: &str = r#"
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let dd = textureDimensions(dst); let sd = textureDimensions(src);
    if (id.x >= dd.x || id.y >= dd.y) { return; }
    var acc = vec4<f32>(0.0);
    for (var k = 0u; k < 4u; k = k + 1u) {
        let q = min(id.xy * 2u + vec2<u32>(k & 1u, k >> 1u), sd - vec2<u32>(1u));
        acc = acc + textureLoad(src, q, 0);
    }
    textureStore(dst, id.xy, acc * 0.25);
}
"#;

/// One level of the pull: this level's own screen colour where it has weight, the coarser fill where it has not.
const UP: &str = r#"
@group(0) @binding(0) var fine: texture_2d<f32>;
@group(0) @binding(1) var coarse: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let dd = textureDimensions(dst);
    if (id.x >= dd.x || id.y >= dd.y) { return; }
    let f = textureLoad(fine, id.xy, 0);
    let up = textureSampleLevel(coarse, smp, (vec2<f32>(id.xy) + 0.5) / vec2<f32>(dd), 0.0).rgb;
    let own = f.rgb / max(f.a, 1e-5);
    textureStore(dst, id.xy, vec4<f32>(mix(up, own, clamp(f.a * 4.0, 0.0, 1.0)), 1.0));
}
"#;

/// The coarsest level of the pull: its own colour, or the screen colour where nothing was seen at all.
const TOP: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var fine: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let dd = textureDimensions(dst);
    if (id.x >= dd.x || id.y >= dd.y) { return; }
    let f = textureLoad(fine, id.xy, 0);
    let c = select(screen0(), f.rgb / max(f.a, 1e-5), f.a > 1e-4);
    textureStore(dst, id.xy, vec4<f32>(c, 1.0));
}
"#;

/// The matte against the screen colour behind each pixel, the strength, and the despill → (despilled colour, α).
const MATTE: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: Stats;
@group(0) @binding(3) var screen: texture_2d<f32>;
@group(0) @binding(4) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(5) var learned: texture_2d<f32>;
@group(0) @binding(6) var lvar: texture_2d<f32>;
@group(0) @binding(7) var scr: texture_storage_2d<rgba16float, write>;
@group(0) @binding(8) var amask: texture_2d<f32>;
@group(0) @binding(9) var asmp: sampler;
@group(0) @binding(10) var gab: texture_2d<f32>;   // K4-3: the guided filter's (mean a, mean b)
@group(0) @binding(11) var gmat: texture_2d<f32>;  // K5: the screen's footprint (α: 1 = the screen is there), grown + softened
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb;
    var b = screen0();
    if (p.local == 1u) { b = textureLoad(screen, vec2<u32>(id.xy), 0).rgb; }
    // K3 — THE LEARNED SCREEN where it was learned (coverage), the estimate above where it was not; through the drift
    // match's gain. Its measured noise (the variance) sets this pixel's black clip below.
    var cov = 0.0; var sig = 0.0;
    if (p.learned == 1u) {
        let l = textureLoad(learned, vec2<u32>(id.xy), 0);
        cov = l.a;
        var gain = vec3<f32>(1.0);
        if (atomicLoad(&st.n2) > 64u) {
            let live = vec3<f32>(f32(atomicLoad(&st.lr)), f32(atomicLoad(&st.lg)), f32(atomicLoad(&st.lb)));
            let lrn = vec3<f32>(f32(atomicLoad(&st.kr)), f32(atomicLoad(&st.kg)), f32(atomicLoad(&st.kb)));
            gain = clamp(live / max(lrn, vec3<f32>(1.0)), vec3<f32>(0.5), vec3<f32>(2.0));
        }
        b = mix(b, l.rgb * gain, cov);
        let v = textureLoad(lvar, vec2<u32>(id.xy), 0).rgb * gain * gain;
        sig = sqrt(max(v.g + 0.25 * (v.r + v.b), 0.0));
    }
    // K6 — THE SHADOW: how much darker than the screen behind it this pixel is — but only where it has the screen's OWN
    // chromaticity (a shadow darkens the green, it does not change it: a grey stand, a wall, skin are not shadows), and
    // a ratio within the noise of 1 (≥ 0.95) is no shadow at all. Kept in the screen texture's α for the OUT pass.
    // Only against the LEARNED screen (× its coverage): the local estimate learns a broad shadow AS screen (measured:
    // a 45 % shadow read as none), the learned one is the empty screen, measured before anyone stood there.
    let cy = dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
    let by = dot(b, vec3<f32>(0.2126, 0.7152, 0.0722));
    var sh = 1.0;
    if (by > 0.02) {
        let ratio = clamp(cy / by, 0.0, 1.0);
        let hd = length(c / max(c.r + c.g + c.b, 1e-3) - b / max(b.r + b.g + b.b, 1e-3));
        sh = mix(1.0, mix(ratio, 1.0, smoothstep(0.85, 0.95, ratio)), smoothstep(0.06, 0.03, hd) * step(0.01, lin(b)) * cov);
    }
    textureStore(scr, vec2<u32>(id.xy), vec4<f32>(b, sh));
    let db = lin(b);
    // IBK colour difference: how much of THIS screen's green difference the pixel still has (linear: see `lin`).
    var raw = 1.0;
    if (db > 0.01) { raw = 1.0 - clamp(lin(c) / db, 0.0, 1.0); }
    // Strength: the black clip rises (screen noise → 0) and the white clip falls (thin foreground → solid) together.
    var lo = 0.02 + 0.22 * p.strength;
    // K3: where the screen was learned, the black clip is the screen's OWN noise there (3 σ of its colour difference,
    // measured) — tighter than the strength's guess on a clean screen, wider in a noisy dark corner — never below half
    // the strength's.
    if (p.learned == 1u && db > 0.01) { lo = mix(lo, max(clamp(3.0 * sig / db, 0.005, 0.35), 0.5 * lo), cov); }
    let hi = 1.0 - 0.30 * p.strength;
    let a = clamp((raw - lo) / max(hi - lo, 1e-3), 0.0, 1.0);
    // UNMIX: an edge pixel is α · foreground + (1 − α) · the screen behind it — and that screen colour is KNOWN here
    // (the local estimate), so its share is subtracted: what is left is the foreground, premultiplied. This is what
    // removes the green rim on an edge — a despill alone only greys it.
    // Unmixed with the RAW α (the measured mix), not the clipped one: the white clip makes an edge pixel more solid than
    // it is, and subtracting too little screen leaves a yellow-green line. The straight colour recovered here is then
    // given the CLIPPED α (premultiplied by it) — the operator's strength shapes the matte, never the colour.
    let ar = clamp(raw, 0.0, 1.0);
    var f = max(c - (1.0 - ar) * b, vec3<f32>(0.0)) / max(ar, 0.02);
    // Spill on the foreground itself (green bounce on skin, a shirt): green above max(r, b), removed and given back as
    // grey of the same luminance (Rec.709 green weight).
    let s = max(0.0, f.g - max(f.r, f.b)) * p.spill;
    f = clamp(f + vec3<f32>(0.7152 * s, -s + 0.7152 * s, 0.7152 * s), vec3<f32>(0.0), vec3<f32>(1.0));
    var a2 = a;
    var person = 0.0;   // K5: how sure the AI is of a person HERE (the refitted edge when refining) — for the world outside
    // K4 — AI ASSIST: a person mask (coarse, low-resolution, a few frames late) decides only where it is SURE, judged
    // over a neighbourhood as wide as its lag (`amargin` mask texels): the minimum around a pixel sure of a person
    // = the CORE (the matte cannot fall below it: no holes in a green shirt, a dark jacket, a shadowed face); the
    // maximum around it sure of none = the OUTSIDE (the matte goes to 0: no fog, no stand, no light in the screen).
    // Between the two the colour key alone draws the edge — the AI never draws hair. A core pixel the key thought was
    // screen keeps its OWN colour (a green shirt stays green: it is the costume, not spill).
    if (p.assist == 1u) {
        let d = vec2<f32>(textureDimensions(amask, 0));
        let uv = (vec2<f32>(id.xy) + 0.5) / vec2<f32>(f32(p.w), f32(p.h));
        let o = p.amargin / d;
        var mn = 1.0; var mx = 0.0;
        for (var j = -1; j <= 1; j = j + 1) {
            for (var i = -1; i <= 1; i = i + 1) {
                let m = textureSampleLevel(amask, asmp, uv + vec2<f32>(f32(i), f32(j)) * o, 0.0).r;
                mn = min(mn, m); mx = max(mx, m);
            }
        }
        let core = smoothstep(0.80, 0.95, mn);
        let outside = smoothstep(0.20, 0.05, mx);
        person = textureSampleLevel(amask, asmp, uv, 0.0).r;
        var fill = core;
        // K4-3 — THE REFINED EDGE: the guided filter's q = mean_a · I + mean_b — the coarse mask refitted, locally, to the
        // plate's own brightness I, so its 0.5 contour lands ON the picture's edge — made hard around 0.5 (it says WHERE
        // the edge is; the colour key says how soft). It fills like the core, so a screen-coloured costume keeps its
        // outline; where the colour key sees foreground, the colour key's α stands.
        var out2 = outside;
        if ((p.refine & 1u) != 0u) {
            let ab = textureLoad(gab, vec2<u32>(id.xy), 0).rg;
            let lum = dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
            let q = clamp(ab.x * lum + ab.y, 0.0, 1.0);
            person = q;
            var qf = smoothstep(0.35, 0.65, q);
            // bit 4 — HUE GATE: a pixel whose CHROMATICITY is the SCREEN's is screen, whatever the AI says (a green costume
            // has the screen's green DIFFERENCE, rarely its exact hue): the refined fill stands down there. Against the
            // frame's screen colour (screen0), NOT the local estimate — that one learns a green costume AS screen.
            // bit 8 — A STRICTER GATE AT THE OUTLINE: where the raw mask is NOT sure of a person all around (mn low: the
            // outline), a pixel must be clearly off the screen's hue (≥ 0.08–0.16) for the fill to override the colour key —
            // a hair or edge pixel half screen, half person, is the colour key's to soften; a costume edge far from the
            // screen's hue still gets its outline. Measured (assist::tests::mask_quality, two clips): without it the fill
            // fogged the outline (edge |Δα| 59.5 → 78‰ on one clip); with it both clips beat the colour key alone.
            let cc = c / max(c.r + c.g + c.b, 1e-3);
            let s0 = screen0();
            let d = length(cc - s0 / max(s0.r + s0.g + s0.b, 1e-3));
            if ((p.refine & 4u) != 0u) { qf = qf * smoothstep(0.015, 0.045, d); }
            if ((p.refine & 8u) != 0u) { qf = qf * max(smoothstep(0.25, 0.55, mn), smoothstep(0.08, 0.16, d)); }
            // bit 16 — AT THE OUTLINE, THE LEARNED SCREEN: a pixel with the hue of the EMPTY screen measured right here
            // is screen. screen0 is the frame's mean; a screen lit unevenly (brighter, warmer at the top) differs from it
            // by more than bit 8's 0.08–0.16, so the refined fill claimed plain screen just outside dark hair — kept at its
            // own colour, a one-pixel GREEN LINE around the hair on an as-shot plate (2026-12-05). ONLY against the learned
            // screen (× coverage): the LOCAL estimate learns a screen-green costume AS screen, and gated by it the green
            // shirt's outline fell to the colour key (measured: edge 62 → 226‰, shirt holes 0.1 → 3 %, even at a
            // 0.004–0.012 threshold) — the empty screen, measured before anyone stood there, holds no costume.
            if ((p.refine & 16u) != 0u && p.learned == 1u) {
                let dl = length(cc - b / max(b.r + b.g + b.b, 1e-3));
                qf = qf * mix(1.0, max(smoothstep(0.25, 0.55, mn), smoothstep(0.015, 0.045, dl)), cov);
            }
            fill = max(core, qf);
            // bit 2 — OUTSIDE BY THE REFINED EDGE: no person by the refitted mask (q < 0.1) clears too, a stand near an arm
            // included — but only where the raw mask is not sure of a person around (mn < 0.5: never inside the body).
            if ((p.refine & 2u) != 0u) { out2 = max(outside, smoothstep(0.12, 0.04, q) * step(mn, 0.5)); }
        }
        a2 = max(a, fill) * (1.0 - out2);
        // The colour where the AI raised the matte past the colour key. In the CORE (sure all around: inside the body) the
        // plate's own colour — a green costume is the costume, not spill. On the OUTLINE (the refined fill beyond the
        // core) a pixel is often half screen — a strand of hair over the green — and its own colour, made solid, was a
        // one-pixel GREEN LINE around dark hair on an as-shot plate (seen 2026-12-05, 1080p25 over a street; the colour key
        // alone had none). There: the plate with its green limited to max(r, b) (the classic despill, by `spill`) — a
        // hair/screen mix reads as dark hair, a skin/screen mix as skin. Only as far as the colour key sees FOREGROUND in
        // the pixel (raw α): a hair/screen mix is partly foreground to it, a screen-green COSTUME's edge is almost pure
        // "screen" (raw ≈ 0) — limiting its green turned the green shirt's outline into a dark grey band.
        let ce = clamp(c, vec3<f32>(0.0), vec3<f32>(1.0));
        let lim = mix(ce, vec3<f32>(ce.r, min(ce.g, max(ce.r, ce.b)), ce.b), clamp(p.spill, 0.0, 1.0) * smoothstep(0.08, 0.30, ar));
        let own = mix(lim, ce, clamp(core / max(fill, 1e-3), 0.0, 1.0));
        let forced = fill * (1.0 - ar);
        f = mix(f, own, forced);
    }
    // K5 — THE GARBAGE MATTE: g = 1 on the screen (its models through the tracked lens, grown and softened), 0 off it.
    // Off the screen the colour key has nothing to compare with (a wall, the ceiling, a lamp is not "foreground"):
    // KEEP leaves the plate as shot there (α 1, its own colour); WORLD replaces it by the world, except a PERSON the AI
    // is sure of (an arm or a head past the screen's edge) — the plate's colour, the AI's edge.
    if (p.garbage != 0u) {
        let g = textureLoad(gmat, vec2<u32>(id.xy), 0).a;
        var oa = 1.0;
        if (p.garbage == 2u) { oa = select(0.0, smoothstep(0.3, 0.7, person), p.assist == 1u); }
        f = mix(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), f, g);
        a2 = mix(oa, a2, g);
        textureStore(scr, vec2<u32>(id.xy), vec4<f32>(b, mix(1.0, sh, g)));   // no shadow off the screen
    }
    textureStore(dst, vec2<u32>(id.xy), vec4<f32>(f * a2, a2));
}
"#;

/// The matte's edge: a separable min / max / box blur of α (mode 0 / 1 / 2; bit 4 = vertical), colour carried.
const MORPH: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let me = textureLoad(src, vec2<u32>(id.xy), 0);
    let vertical = (p.mode & 16u) != 0u;
    let mode = p.mode & 15u;
    let r = i32(ceil(p.radius));
    var a = me.a; var sum = 0.0; var n = 0.0;
    for (var k = -r; k <= r; k = k + 1) {
        var q = vec2<i32>(id.xy);
        if (vertical) { q.y = q.y + k; } else { q.x = q.x + k; }
        q = clamp(q, vec2<i32>(0), vec2<i32>(i32(p.w) - 1, i32(p.h) - 1));
        let v = textureLoad(src, q, 0).a;
        if (mode == 0u) { a = min(a, v); } else if (mode == 1u) { a = max(a, v); } else { sum = sum + v; n = n + 1.0; }
    }
    if (mode == 2u) { a = sum / max(n, 1.0); }
    // The colour is PREMULTIPLIED: it follows the matte (a pixel the edge moved off loses its colour; one it moved onto
    // gets the straight colour it had, times the new α — zero where it had none: a grow cannot invent colour).
    let straight = me.rgb / max(me.a, 1e-4);
    textureStore(dst, vec2<u32>(id.xy), vec4<f32>(select(vec3<f32>(0.0), straight * a, me.a > 1e-4), a));
}
"#;

/// K4-3 — THE GUIDED FILTER (He, Sun & Tang): the coarse AI mask p refitted to the plate's brightness I. Prep: (I, p, I·p, I²)
/// per pixel; box-averaged; then a = cov(I, p) / (var I + ε), b = mean p − a · mean I; a and b box-averaged again; the
/// MATTE pass forms q = mean a · I + mean b.
const GF_PREP: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var amask: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let i = dot(textureLoad(plate, vec2<u32>(id.xy), 0).rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
    let m = textureSampleLevel(amask, smp, (vec2<f32>(id.xy) + 0.5) / vec2<f32>(f32(p.w), f32(p.h)), 0.0).r;
    textureStore(dst, vec2<u32>(id.xy), vec4<f32>(i, m, i * m, i * i));
}
"#;
/// A separable box mean of all four channels (radius `p.radius`, vertical when bit 4 of `p.mode`).
const BOX4: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let r = i32(p.radius);
    var acc = vec4<f32>(0.0);
    for (var k = -r; k <= r; k = k + 1) {
        var q = vec2<i32>(id.xy);
        if ((p.mode & 16u) != 0u) { q.y = q.y + k; } else { q.x = q.x + k; }
        q = clamp(q, vec2<i32>(0), vec2<i32>(i32(p.w) - 1, i32(p.h) - 1));
        acc = acc + textureLoad(src, q, 0);
    }
    textureStore(dst, vec2<u32>(id.xy), acc / f32(2 * r + 1));
}
"#;
const GF_AB: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let m = textureLoad(src, vec2<u32>(id.xy), 0);   // means of I, p, I·p, I²
    let a = (m.z - m.x * m.y) / (m.w - m.x * m.x + p.radius);   // p.radius carries ε here
    textureStore(dst, vec2<u32>(id.xy), vec4<f32>(a, m.y - a * m.x, 0.0, 0.0));
}
"#;

/// The picture out (8-bit, opaque): the composite or a judging view.
const OUT: &str = r#"
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var key: texture_2d<f32>;
@group(0) @binding(3) var screen: texture_2d<f32>;
@group(0) @binding(4) var bg: texture_2d<f32>;
@group(0) @binding(5) var smp: sampler;
@group(0) @binding(6) var dst: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(7) var amask: texture_2d<f32>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= p.w || id.y >= p.h) { return; }
    let k = textureLoad(key, vec2<u32>(id.xy), 0);
    var c = vec3<f32>(0.0);
    var a = 1.0;
    switch (p.view) {
        case 1u: { c = vec3<f32>(k.a); }                                         // matte
        case 2u: { c = textureLoad(plate, vec2<u32>(id.xy), 0).rgb; }           // plate
        case 3u: { c = textureLoad(screen, vec2<u32>(id.xy), 0).rgb; }          // the screen it compared with (learned + estimate)
        case 4u: { c = k.rgb; }                                                 // the foreground (unmixed, despilled) over black
        case 5u: { c = vec3<f32>(textureSampleLevel(amask, smp, (vec2<f32>(id.xy) + 0.5) / vec2<f32>(f32(p.w), f32(p.h)), 0.0).r); }   // K4: the AI's person mask
        default: {                                                              // the composite
            if (p.transparent != 0u) {                                          // KC1: no world — the foreground, premultiplied, α = the matte
                c = k.rgb; a = k.a;
                break;
            }
            let res = vec2<f32>(f32(p.w), f32(p.h));
            let uv = (vec2<f32>(id.xy) + 0.5) / res;
            var b = textureSampleLevel(bg, smp, uv, 0.0).rgb;
            // K6 — SHADOW: the world under a transparent pixel darkened by the screen's shadow there (never under the
            // actor: a partly covered edge pixel's ratio is part actor, so it fades out by α 0.1).
            if (p.shadow > 0.0) {
                let sh = textureLoad(screen, vec2<u32>(id.xy), 0).a;
                b = b * mix(1.0, sh, p.shadow * (1.0 - smoothstep(0.0, 0.1, k.a)));
            }
            var fg = k.rgb;
            // K6 — LIGHT WRAP: the world's light from around the actor (two rings of taps, `wrap_r` px and half that)
            // where the matte around is transparent, added to the actor's edge — weighted by how much of the
            // neighbourhood is world (1 − mean α) and by the pixel's own α (the wrap is ON the actor).
            if (p.wrap > 0.0 && k.a > 0.0) {
                var wb = vec3<f32>(0.0); var wa = 0.0;
                for (var i = 0; i < 16; i = i + 1) {
                    let ang = f32(i) * 0.3926991 + select(0.0, 0.19635, i >= 8);
                    let rr = select(p.wrap_r, 0.5 * p.wrap_r, i >= 8);
                    let o = vec2<f32>(cos(ang), sin(ang)) * rr;
                    let q = clamp(vec2<i32>(vec2<f32>(id.xy) + o), vec2<i32>(0), vec2<i32>(i32(p.w) - 1, i32(p.h) - 1));
                    let ta = textureLoad(key, q, 0).a;
                    wb = wb + textureSampleLevel(bg, smp, (vec2<f32>(q) + 0.5) / res, 0.0).rgb * (1.0 - ta);
                    wa = wa + (1.0 - ta);
                }
                if (wa > 0.0) { fg = fg + p.wrap * (wb / wa) * (wa / 16.0) * k.a; }
            }
            c = fg + b * (1.0 - k.a);                                          // premultiplied foreground over the world
        }
    }
    // Premultiplied: the colour never exceeds α (an 8-bit rounding, or a despilled edge brighter than its coverage).
    let ac = clamp(a, 0.0, 1.0);
    textureStore(dst, vec2<u32>(id.xy), vec4<f32>(min(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(ac)), ac));
}
"#;

// ───────────────────────────────────────── the runner ─────────────────────────────────────────────────────────────

struct Sized { w: u32, h: u32, levels: u32, push: wgpu::Texture, pull: wgpu::Texture, key: wgpu::Texture, tmp: wgpu::Texture, scr: wgpu::Texture, g1: wgpu::Texture, g2: wgpu::Texture, gm: [wgpu::Texture; 2] }

/// K4: the AI's PERSON MASK for this plate — a probability 0..1 per texel, any size (the net's own, typically 256 × 144),
/// sampled bilinear over the plate — and how many mask texels its lag may be off by (the neighbourhood it is judged over).
pub struct Assist<'a> { pub mask: &'a wgpu::Texture, pub margin: f32 }

/// K3: the learned screen as seen from the camera this frame (learn.rs `Learner::render`): colour + coverage, variance —
/// both the plate's size.
pub struct Learned<'a> { pub screen: &'a wgpu::Texture, pub var: &'a wgpu::Texture }

/// The guided filter's defaults (assist::tests::mask_quality sweeps, 2026-12-05): its radius in MASK texels (1.5 at
/// 512 across ≈ 4 px of a 1280 picture; the box radius scales to the picture) and ε (larger = a smoother refit).
pub const GF_TEXELS: f32 = 2.25;
pub const GF_EPS: f32 = 3e-3;

pub struct Keyer {
    stat1: wgpu::ComputePipeline, stat2: wgpu::ComputePipeline, stat3: wgpu::ComputePipeline, zero16: wgpu::Texture, learned: bool, assist: bool, amargin: f32, refine: u32,
    gf_prep: wgpu::ComputePipeline, box4: wgpu::ComputePipeline, gf_ab: wgpu::ComputePipeline,
    /// K4-3: the guided filter's radius (in MASK texels — the mask's own blur) and ε (how strictly it follows the plate's
    /// edges: smaller = closer). Measured by assist::tests::mask_quality.
    pub gf_texels: f32, pub gf_eps: f32, conf: wgpu::ComputePipeline, reject: wgpu::ComputePipeline, fill: wgpu::ComputePipeline, down: wgpu::ComputePipeline,
    top: wgpu::ComputePipeline, up: wgpu::ComputePipeline, matte: wgpu::ComputePipeline, morph: wgpu::ComputePipeline, out: wgpu::ComputePipeline,
    uni: wgpu::Buffer, stats: wgpu::Buffer, smp: wgpu::Sampler, black: wgpu::Texture, sized: Option<Sized>,
    /// K5: the green screen's footprint in the plate this frame (its models through the tracked lens; α 1 = screen),
    /// plate-sized — set by the runtime before `key_full`; None = no garbage matte, whatever the setting.
    pub footprint: Option<wgpu::Texture>, garbage: u32,
}

fn pipeline(d: &wgpu::Device, label: &str, src: String) -> wgpu::ComputePipeline {
    let m = d.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some(label), source: wgpu::ShaderSource::Wgsl(src.into()) });
    d.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: Some(label), layout: None, module: &m, entry_point: Some("main"), compilation_options: Default::default(), cache: None })
}

fn tex(d: &wgpu::Device, label: &str, w: u32, h: u32, levels: u32, format: wgpu::TextureFormat) -> wgpu::Texture {
    d.create_texture(&wgpu::TextureDescriptor {
        label: Some(label), size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: levels, sample_count: 1,
        dimension: wgpu::TextureDimension::D2, format,
        usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_SRC | wgpu::TextureUsages::COPY_DST, view_formats: &[],
    })
}
fn mip(t: &wgpu::Texture, l: u32) -> wgpu::TextureView { t.create_view(&wgpu::TextureViewDescriptor { base_mip_level: l, mip_level_count: Some(1), ..Default::default() }) }

impl Keyer {
    pub fn new(gpu: &crate::Gpu) -> Keyer {
        let d = &gpu.device;
        // The passes that read the statistics carry screen0() (SCREEN); the others only the common block.
        let stat1 = pipeline(d, "key stat1", format!("{COMMON}{STAT1}"));
        let stat2 = pipeline(d, "key stat2", format!("{COMMON}{STAT2}"));
        let conf = pipeline(d, "key conf", format!("{COMMON}{CONF}{SCREEN}"));
        let reject = pipeline(d, "key reject", format!("{COMMON}{REJECT}{SCREEN}"));
        let fill = pipeline(d, "key fill", format!("{COMMON}{FILL}"));
        let down = pipeline(d, "key down", DOWN.to_string());
        let top = pipeline(d, "key top", format!("{COMMON}{TOP}{SCREEN}"));
        let up = pipeline(d, "key up", UP.to_string());
        let matte = pipeline(d, "key matte", format!("{COMMON}{MATTE}{SCREEN}"));
        let morph = pipeline(d, "key morph", format!("{COMMON}{MORPH}"));
        let out = pipeline(d, "key out", format!("{COMMON}{OUT}"));
        let stat3 = pipeline(d, "key stat3", format!("{COMMON}{STAT3}"));
        let zero16 = tex(d, "key zero", 1, 1, 1, wgpu::TextureFormat::Rgba16Float);
        let gf_prep = pipeline(d, "key gf prep", format!("{COMMON}{GF_PREP}"));
        let box4 = pipeline(d, "key box4", format!("{COMMON}{BOX4}"));
        let gf_ab = pipeline(d, "key gf ab", format!("{COMMON}{GF_AB}"));
        let uni = d.create_buffer(&wgpu::BufferDescriptor { label: Some("key params"), size: 96, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let stats = d.create_buffer(&wgpu::BufferDescriptor { label: Some("key stats"), size: 64, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::COPY_SRC, mapped_at_creation: false });
        let smp = d.create_sampler(&wgpu::SamplerDescriptor { mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge, ..Default::default() });
        let black = tex(d, "key black", 1, 1, 1, wgpu::TextureFormat::Rgba8Unorm);
        gpu.queue.write_texture(black.as_image_copy(), &[0, 0, 0, 255], wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(4), rows_per_image: None }, wgpu::Extent3d { width: 1, height: 1, depth_or_array_layers: 1 });
        Keyer { stat1, stat2, stat3, zero16, learned: false, assist: false, amargin: 2.0, refine: 0, gf_prep, box4, gf_ab, gf_texels: GF_TEXELS, gf_eps: GF_EPS, conf, reject, fill, down, top, up, matte, morph, out, uni, stats, smp, black, sized: None, footprint: None, garbage: 0 }
    }

    /// VP-K K7-2: the last key's matte (premultiplied RGBA16F, α = the matte), plate-sized — what a take records.
    pub fn matte(&self) -> Option<&wgpu::Texture> { self.sized.as_ref().map(|z| &z.key) }

    fn params(&self, gpu: &crate::Gpu, w: u32, h: u32, s: &Settings, radius: f32, mode: u32) {
        let mut b = [0u8; 96];
        let put = |b: &mut [u8; 96], at: usize, v: [u8; 4]| b[at..at + 4].copy_from_slice(&v);
        put(&mut b, 0, w.to_le_bytes()); put(&mut b, 4, h.to_le_bytes());
        put(&mut b, 8, (match s.view { View::Comp => 0u32, View::Matte => 1, View::Plate => 2, View::Screen => 3, View::Despill => 4, View::Assist => 5 }).to_le_bytes());
        put(&mut b, 12, (s.local as u32).to_le_bytes());
        let f = s.screen.unwrap_or([0.0; 3]);
        for i in 0..3 { put(&mut b, 16 + 4 * i, f[i].to_le_bytes()); }
        put(&mut b, 28, (if s.screen.is_some() { 1.0f32 } else { 0.0 }).to_le_bytes());
        put(&mut b, 32, s.strength.to_le_bytes()); put(&mut b, 36, s.spill.to_le_bytes());
        put(&mut b, 40, radius.to_le_bytes()); put(&mut b, 44, mode.to_le_bytes());
        put(&mut b, 48, (self.learned as u32).to_le_bytes());
        put(&mut b, 52, (self.assist as u32).to_le_bytes());
        put(&mut b, 56, self.amargin.to_le_bytes());
        put(&mut b, 60, self.refine.to_le_bytes());
        put(&mut b, 64, self.garbage.to_le_bytes());
        put(&mut b, 68, s.wrap.to_le_bytes()); put(&mut b, 72, s.wrap_radius.to_le_bytes()); put(&mut b, 76, s.shadow.to_le_bytes());
        put(&mut b, 80, (s.transparent as u32).to_le_bytes());
        gpu.queue.write_buffer(&self.uni, 0, &b);
    }

    /// Key `plate` (w × h, any filterable float-readable format) over `bg` (any size; None = black). Returns the out
    /// picture, RGBA8, w × h.
    pub fn key(&mut self, gpu: &crate::Gpu, plate: &wgpu::Texture, bg: Option<&wgpu::Texture>, s: &Settings) -> wgpu::Texture {
        self.key_full(gpu, plate, bg, None, None, s)
    }

    /// `key` with the learned screen (K3) — no AI mask.
    pub fn key_learned(&mut self, gpu: &crate::Gpu, plate: &wgpu::Texture, bg: Option<&wgpu::Texture>, learned: Option<Learned<'_>>, s: &Settings) -> wgpu::Texture {
        self.key_full(gpu, plate, bg, learned, None, s)
    }

    /// `key`, with the LEARNED SCREEN (K3) where there is one: compared against where it was learned, its noise setting
    /// the black clip, its drift matched; the estimate fills in where nothing was learned.
    /// Everything: the learned screen (K3) and the AI's person mask (K4, used when `s.assist`).
    pub fn key_full(&mut self, gpu: &crate::Gpu, plate: &wgpu::Texture, bg: Option<&wgpu::Texture>, learned: Option<Learned<'_>>, assist: Option<Assist<'_>>, s: &Settings) -> wgpu::Texture {
        let d = &gpu.device;
        self.learned = learned.is_some();
        self.assist = s.assist && assist.is_some();
        self.refine = if self.assist && s.refine { s.refine_bits } else { 0 };
        self.garbage = match (s.garbage, &self.footprint) {
            (Garbage::Keep, Some(f)) if f.width() == plate.width() && f.height() == plate.height() => 1,
            (Garbage::World, Some(f)) if f.width() == plate.width() && f.height() == plate.height() => 2,
            _ => 0,
        };
        if let Some(a) = &assist { self.amargin = a.margin.max(0.0); }
        let amv = match &assist { Some(a) => a.mask.create_view(&Default::default()), None => self.zero16.create_view(&Default::default()) };
        let (w, h) = (plate.width(), plate.height());
        if self.sized.as_ref().is_none_or(|z| z.w != w || z.h != h) {
            let levels = 32 - w.max(h).max(1).leading_zeros();
            let f = wgpu::TextureFormat::Rgba16Float;
            self.sized = Some(Sized { w, h, levels, push: tex(d, "key push", w, h, levels, f), pull: tex(d, "key pull", w, h, levels, f), key: tex(d, "key", w, h, 1, f), tmp: tex(d, "key tmp", w, h, 1, f), scr: tex(d, "key scr", w, h, 1, f), g1: tex(d, "key gf a", w, h, 1, f), g2: tex(d, "key gf b", w, h, 1, f), gm: [tex(d, "key garbage 0", w, h, 1, f), tex(d, "key garbage 1", w, h, 1, f)] });
        }
        let z = self.sized.as_ref().unwrap();
        let out = tex(d, "key out", w, h, 1, wgpu::TextureFormat::Rgba8Unorm);
        let pv = plate.create_view(&Default::default());
        let bgv = bg.unwrap_or(&self.black).create_view(&Default::default());
        let groups = (w.div_ceil(8), h.div_ceil(8));
        gpu.queue.write_buffer(&self.stats, 0, &[0u8; 64]);
        self.params(gpu, w, h, s, 0.0, 0);
        let bind = |p: &wgpu::ComputePipeline, entries: &[wgpu::BindingResource]| d.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None, layout: &p.get_bind_group_layout(0),
            entries: &entries.iter().enumerate().map(|(i, r)| wgpu::BindGroupEntry { binding: i as u32, resource: r.clone() }).collect::<Vec<_>>(),
        });
        let run = |enc: &mut wgpu::CommandEncoder, p: &wgpu::ComputePipeline, bg: &wgpu::BindGroup, g: (u32, u32)| {
            let mut cp = enc.begin_compute_pass(&Default::default());
            cp.set_pipeline(p); cp.set_bind_group(0, bg, &[]); cp.dispatch_workgroups(g.0, g.1, 1);
        };
        let u = self.uni.as_entire_binding();
        let stb = self.stats.as_entire_binding();
        // K4-3: the guided filter (radius ≈ 3 mask texels in plate pixels: the mask's own blur), when refining — each box
        // step its own submit (its radius / direction ride in the uniform block, as the morph's).
        let (g1v, g2v) = (z.g1.create_view(&Default::default()), z.g2.create_view(&Default::default()));
        if self.refine != 0 {
            let r = (self.gf_texels * w as f32 / assist.as_ref().map_or(512.0, |a| a.mask.width() as f32)).round().clamp(1.0, 24.0);
            let step = |this: &Self, p: &wgpu::ComputePipeline, src: &wgpu::TextureView, dst: &wgpu::TextureView, radius: f32, mode: u32, extra: Option<&wgpu::TextureView>| {
                this.params(gpu, w, h, s, radius, mode);
                let mut enc = d.create_command_encoder(&Default::default());
                let bg = match extra {
                    Some(m) => bind(p, &[u.clone(), wgpu::BindingResource::TextureView(src), wgpu::BindingResource::TextureView(m), wgpu::BindingResource::Sampler(&this.smp), wgpu::BindingResource::TextureView(dst)]),
                    None => bind(p, &[u.clone(), wgpu::BindingResource::TextureView(src), wgpu::BindingResource::TextureView(dst)]),
                };
                run(&mut enc, p, &bg, groups);
                gpu.queue.submit([enc.finish()]);
            };
            step(self, &self.gf_prep, &pv, &g1v, 0.0, 0, Some(&amv));
            step(self, &self.box4, &g1v, &g2v, r, 0, None);
            step(self, &self.box4, &g2v, &g1v, r, 16, None);
            step(self, &self.gf_ab, &g1v, &g2v, self.gf_eps, 0, None);
            step(self, &self.box4, &g2v, &g1v, r, 0, None);
            step(self, &self.box4, &g1v, &g2v, r, 16, None);   // (mean a, mean b) in g2
            self.params(gpu, w, h, s, 0.0, 0);
        }
        // K5: the footprint grown / shrunk then softened (the morph pass on its α), ping-ponged through gm[0] / gm[1].
        let mut gmv = z.tmp.create_view(&Default::default());   // (unread when off)
        if self.garbage != 0 {
            let fp = self.footprint.as_ref().unwrap().create_view(&Default::default());
            let mut steps: Vec<(f32, u32)> = Vec::new();
            if s.garbage_grow.abs() >= 0.5 { let m = if s.garbage_grow > 0.0 { 1 } else { 0 }; steps.push((s.garbage_grow.abs(), m)); steps.push((s.garbage_grow.abs(), m | 16)); }
            if s.garbage_soft >= 0.5 { steps.push((s.garbage_soft, 2)); steps.push((s.garbage_soft, 2 | 16)); }
            if steps.is_empty() { steps.push((0.0, 2)); }   // a copy (a zero-radius blur)
            let views = [z.gm[0].create_view(&Default::default()), z.gm[1].create_view(&Default::default())];
            for (i, (r, m)) in steps.iter().enumerate() {
                self.params(gpu, w, h, s, *r, *m);
                let src = if i == 0 { &fp } else { &views[(i - 1) % 2] };
                let mut enc = d.create_command_encoder(&Default::default());
                run(&mut enc, &self.morph, &bind(&self.morph, &[u.clone(), wgpu::BindingResource::TextureView(src), wgpu::BindingResource::TextureView(&views[i % 2])]), groups);
                gpu.queue.submit([enc.finish()]);
            }
            gmv = views[(steps.len() - 1) % 2].clone();
            self.params(gpu, w, h, s, 0.0, 0);
        }
        let mut enc = d.create_command_encoder(&Default::default());
        // 1. the screen colour (two reductions — only needed when not picked).
        if s.screen.is_none() {
            run(&mut enc, &self.stat1, &bind(&self.stat1, &[u.clone(), wgpu::BindingResource::TextureView(&pv), stb.clone()]), groups);
            run(&mut enc, &self.stat2, &bind(&self.stat2, &[u.clone(), wgpu::BindingResource::TextureView(&pv), stb.clone()]), groups);
        }
        // 2–3. the local screen colour: confidence → push pyramid → pull (only when local).
        let pull0 = mip(&z.pull, 0);
        if s.local {
            let p0 = mip(&z.push, 0);
            run(&mut enc, &self.conf, &bind(&self.conf, &[u.clone(), wgpu::BindingResource::TextureView(&pv), stb.clone(), wgpu::BindingResource::TextureView(&p0)]), groups);
            let dims = |l: u32| ((w >> l).max(1), (h >> l).max(1));
            let last = z.levels - 1;
            // The pyramid from push level 0: down to the coarsest, then pulled back up to `to`.
            let fill_to = |enc: &mut wgpu::CommandEncoder, to: u32| {
                for l in 1..z.levels {
                    let (a, b) = (mip(&z.push, l - 1), mip(&z.push, l));
                    let (lw, lh) = dims(l);
                    run(enc, &self.down, &bind(&self.down, &[wgpu::BindingResource::TextureView(&a), wgpu::BindingResource::TextureView(&b)]), (lw.div_ceil(8), lh.div_ceil(8)));
                }
                let (lw, lh) = dims(last);
                let (pf, pt) = (mip(&z.push, last), mip(&z.pull, last));
                run(enc, &self.top, &bind(&self.top, &[u.clone(), wgpu::BindingResource::TextureView(&pf), stb.clone(), wgpu::BindingResource::TextureView(&pt)]), (lw.div_ceil(8), lh.div_ceil(8)));
                for l in (to..last).rev() {
                    let (fine, coarse, dst) = (mip(&z.push, l), mip(&z.pull, l + 1), mip(&z.pull, l));
                    let (lw, lh) = dims(l);
                    run(enc, &self.up, &bind(&self.up, &[wgpu::BindingResource::TextureView(&fine), wgpu::BindingResource::TextureView(&coarse), wgpu::BindingResource::Sampler(&self.smp), wgpu::BindingResource::TextureView(&dst)]), (lw.div_ceil(8), lh.div_ceil(8)));
                }
            };
            // The first estimate, coarse only (texels of ~1/16 of the height); then the GLINTS out of the seeds (REJECT),
            // and the estimate itself.
            let coarse = (h / 16).max(1).ilog2().min(last);
            fill_to(&mut enc, coarse);
            run(&mut enc, &self.reject, &bind(&self.reject, &[u.clone(), wgpu::BindingResource::TextureView(&pv), stb.clone(), wgpu::BindingResource::TextureView(&p0),
                wgpu::BindingResource::TextureView(&mip(&z.pull, coarse)), wgpu::BindingResource::Sampler(&self.smp)]), groups);
            fill_to(&mut enc, 0);
        }
        // 3b (K3). the drift match, from the learned screen.
        let (lv, vv) = match &learned { Some(l) => (l.screen.create_view(&Default::default()), l.var.create_view(&Default::default())), None => (self.zero16.create_view(&Default::default()), self.zero16.create_view(&Default::default())) };
        if learned.is_some() {
            run(&mut enc, &self.stat3, &bind(&self.stat3, &[u.clone(), wgpu::BindingResource::TextureView(&pv), stb.clone(), wgpu::BindingResource::TextureView(&lv)]), groups);
        }
        // 4–5. the matte + despill.
        let kv = z.key.create_view(&Default::default());
        let sv = z.scr.create_view(&Default::default());
        run(&mut enc, &self.matte, &bind(&self.matte, &[u.clone(), wgpu::BindingResource::TextureView(&pv), stb.clone(), wgpu::BindingResource::TextureView(&pull0), wgpu::BindingResource::TextureView(&kv),
            wgpu::BindingResource::TextureView(&lv), wgpu::BindingResource::TextureView(&vv), wgpu::BindingResource::TextureView(&sv),
            wgpu::BindingResource::TextureView(&amv), wgpu::BindingResource::Sampler(&self.smp), wgpu::BindingResource::TextureView(&g2v), wgpu::BindingResource::TextureView(&gmv)]), groups);
        // 5b. the glints enclosed by solid foreground, made solid (FILL) — through `tmp`, back into `key`.
        {
            let tv = z.tmp.create_view(&Default::default());
            run(&mut enc, &self.fill, &bind(&self.fill, &[u.clone(), wgpu::BindingResource::TextureView(&kv), wgpu::BindingResource::TextureView(&tv)]), groups);
            enc.copy_texture_to_texture(z.tmp.as_image_copy(), z.key.as_image_copy(), wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
        }
        gpu.queue.submit([enc.finish()]);
        // 6. the edge: each step its own submit (the morph's radius / mode ride in the uniform block).
        let tv = z.tmp.create_view(&Default::default());
        let mut steps: Vec<(f32, u32)> = Vec::new();
        if s.shrink.abs() >= 0.5 { let m = if s.shrink > 0.0 { 0 } else { 1 }; steps.push((s.shrink.abs(), m)); steps.push((s.shrink.abs(), m | 16)); }
        if s.soften >= 0.5 { steps.push((s.soften, 2)); steps.push((s.soften, 2 | 16)); }
        for (i, (r, m)) in steps.iter().enumerate() {
            self.params(gpu, w, h, s, *r, *m);
            let (src, dst) = if i % 2 == 0 { (&kv, &tv) } else { (&tv, &kv) };
            let mut enc = d.create_command_encoder(&Default::default());
            run(&mut enc, &self.morph, &bind(&self.morph, &[u.clone(), wgpu::BindingResource::TextureView(src), wgpu::BindingResource::TextureView(dst)]), groups);
            gpu.queue.submit([enc.finish()]);
        }
        // (an even number of steps always ends back in `key`)
        // 7. out.
        self.params(gpu, w, h, s, 0.0, 0);
        let ov = out.create_view(&Default::default());
        let screen_v = sv;   // the screen the matte compared with (the estimate, the learned screen, or both)
        let mut enc = d.create_command_encoder(&Default::default());
        run(&mut enc, &self.out, &bind(&self.out, &[u.clone(), wgpu::BindingResource::TextureView(&pv), wgpu::BindingResource::TextureView(&kv), wgpu::BindingResource::TextureView(&screen_v),
            wgpu::BindingResource::TextureView(&bgv), wgpu::BindingResource::Sampler(&self.smp), wgpu::BindingResource::TextureView(&ov),
            wgpu::BindingResource::TextureView(&amv)]), groups);
        gpu.queue.submit([enc.finish()]);
        out
    }

    /// The screen colour the last key used (a read-back — for tests and the status line, never per frame).
    pub fn screen_colour(&self, gpu: &crate::Gpu) -> Option<[f32; 3]> {
        let rb = gpu.device.create_buffer(&wgpu::BufferDescriptor { label: Some("key stats rb"), size: 32, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false });
        let mut enc = gpu.device.create_command_encoder(&Default::default());
        enc.copy_buffer_to_buffer(&self.stats, 0, &rb, 0, 32);
        gpu.queue.submit([enc.finish()]);
        let s = rb.slice(..);
        s.map_async(wgpu::MapMode::Read, |_| {});
        let _ = gpu.device.poll(wgpu::PollType::Wait { submission_index: None, timeout: None });
        let Ok(range) = s.get_mapped_range() else { return None };
        let v: Vec<u32> = range.chunks_exact(4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        (v[1] > 0).then(|| [v[2] as f32 / (255.0 * v[1] as f32), v[3] as f32 / (255.0 * v[1] as f32), v[4] as f32 / (255.0 * v[1] as f32)])
    }
}

// ───────────────────────────────────────── tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn gpu() -> Option<crate::Gpu> { crate::Gpu::open(crate::AdapterPolicy { allow_software: true, force_software: false }).ok() }

    fn upload(gpu: &crate::Gpu, w: u32, h: u32, rgba: &[u8]) -> wgpu::Texture {
        let t = tex(&gpu.device, "test plate", w, h, 1, wgpu::TextureFormat::Rgba8Unorm);
        gpu.queue.write_texture(t.as_image_copy(), rgba, wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w * 4), rows_per_image: None }, wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 });
        t
    }

    /// A BADLY LIT green screen with a KNOWN matte: a screen falling from a lit centre to 2.5 stops darker in the
    /// corners (and greyer — a dim screen loses saturation in camera), camera noise, and in front of it a soft-edged
    /// grey-skinned disc with a dark "jacket" below and thin "hair" strands above. Returns (rgba, true alpha).
    fn badly_lit(w: u32, h: u32) -> (Vec<u8>, Vec<f32>) {
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        let mut alpha = vec![0f32; (w * h) as usize];
        for y in 0..h {
            for x in 0..w {
                let (u, v) = (x as f32 / w as f32 - 0.5, y as f32 / h as f32 - 0.5);
                let r2 = (u * u + v * v) / 0.5;                    // 0 centre … 1 corner
                let light = 2f32.powf(-2.5 * r2);                  // 2.5 stops down in the corners
                let grey = 0.35 * r2;                              // and less saturated
                let mut scr = [0.10, 0.62, 0.20].map(|c: f32| (c * (1.0 - grey) + 0.30 * grey) * light);
                let s = (x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663)).wrapping_mul(1103515245).wrapping_add(12345);
                let n = (((s >> 16) & 0xff) as f32 / 255.0 - 0.5) * 0.02;
                for c in scr.iter_mut() { *c += n; }
                // The foreground: a disc (soft edge 3 px), a jacket below it, hair strands above.
                let (cx, cy, rad) = (w as f32 * 0.5, h as f32 * 0.42, h as f32 * 0.18);
                let dist = ((x as f32 - cx).powi(2) + (y as f32 - cy).powi(2)).sqrt();
                let mut a = ((rad - dist) / 3.0 + 0.5).clamp(0.0, 1.0);
                let mut fg = [0.72, 0.55, 0.48];                   // skin
                if y as f32 > cy + rad * 0.6 && (x as f32 - cx).abs() < rad * 1.6 { a = 1.0; fg = [0.08, 0.08, 0.10]; }   // a dark jacket
                let in_hair = y as f32 > cy - rad * 1.45 && (y as f32) < cy - rad * 0.9 && (x as f32 - cx).abs() < rad * 0.8 && (x % 9) < 2;
                if in_hair && a < 1.0 { a = 0.6; fg = [0.25, 0.18, 0.12]; }
                let i = (y * w + x) as usize;
                alpha[i] = a;
                for k in 0..3 { rgba[i * 4 + k] = ((fg[k] * a + scr[k] * (1.0 - a)).clamp(0.0, 1.0) * 255.0).round() as u8; }
                rgba[i * 4 + 3] = 255;
            }
        }
        (rgba, alpha)
    }

    fn matte(gpu: &crate::Gpu, k: &mut Keyer, plate: &wgpu::Texture, s: &Settings) -> Vec<f32> {
        let out = k.key(gpu, plate, None, &Settings { view: View::Matte, ..s.clone() });
        crate::read_texture_rgba(gpu, &out, plate.width(), plate.height()).chunks_exact(4).map(|p| p[0] as f32 / 255.0).collect()
    }

    /// KC1: TRANSPARENT — the composite with no world is the foreground PREMULTIPLIED, its alpha the very matte the Matte
    /// view shows: the screen clear (α 0), the actor solid (α 1), no colour brighter than its coverage (a green or bright
    /// fringe on a cutout's edge), and the same picture as before with transparent off (α 1 everywhere).
    #[test]
    fn transparent_is_the_premultiplied_foreground_with_the_matte() {
        let Some(gpu) = gpu() else { eprintln!("no GPU: skipped"); return };
        let (w, h) = (480u32, 270u32);
        let (rgba, truth) = badly_lit(w, h);
        let plate = upload(&gpu, w, h, &rgba);
        let mut k = Keyer::new(&gpu);
        let m = matte(&gpu, &mut k, &plate, &Settings::default());
        let t = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, None, &Settings { transparent: true, ..Default::default() }), w, h);
        let o = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, None, &Settings::default()), w, h);
        let n = (w * h) as usize;
        let alpha_vs_matte = (0..n).map(|i| (t[i * 4 + 3] as f32 / 255.0 - m[i]).abs()).fold(0f32, f32::max);
        let over = (0..n).filter(|&i| (0..3).any(|c| t[i * 4 + c] > t[i * 4 + 3])).count();
        let screen_clear = (0..n).filter(|&i| truth[i] == 0.0).filter(|&i| t[i * 4 + 3] <= 5).count() as f32 / truth.iter().filter(|a| **a == 0.0).count() as f32;
        let actor_solid = (0..n).filter(|&i| truth[i] == 1.0).filter(|&i| t[i * 4 + 3] >= 250).count() as f32 / truth.iter().filter(|a| **a == 1.0).count() as f32;
        let opaque_before = (0..n).all(|i| o[i * 4 + 3] == 255);
        let same_colour = (0..n).map(|i| (0..3).map(|c| (t[i * 4 + c] as i32 - o[i * 4 + c] as i32).abs()).max().unwrap()).max().unwrap();
        eprintln!("transparent: max |α − matte| {alpha_vs_matte:.4}, colour > α {over} px, screen clear {:.1} %, actor solid {:.1} %, max colour Δ vs over-black {same_colour}", screen_clear * 100.0, actor_solid * 100.0);
        assert!(alpha_vs_matte <= 1.5 / 255.0, "alpha is not the matte");
        assert_eq!(over, 0, "a colour brighter than its coverage (not premultiplied)");
        assert!(screen_clear > 0.97 && actor_solid > 0.97, "the cutout is not clean");
        assert!(opaque_before, "transparent off must stay opaque");
        // Over black, premultiplied foreground + 0 — the same colours (8-bit rounding of the clamp aside).
        assert!(same_colour <= 1, "the colours differ from the composite over black");
    }

    /// GLINTS: a glossy black SHOE (leather, a car) mirrors the screen — dark green patches whose green is as pure as the
    /// screen's. Taken for a badly lit bit of screen they seeded the local estimate, and the shoe round them, compared with
    /// that dark green, was keyed away (a full-body clip, 2026-12-22: the shoes gone with the default settings). On an EVEN
    /// and on a BADLY LIT screen (2.5 stops down in the corners): the shoe stays, the screen stays clear, and a cast SHADOW
    /// (a hard-edged one, half the light) is still screen.
    #[test]
    fn a_glossy_black_shoe_is_not_a_dark_bit_of_screen() {
        let Some(gpu) = gpu() else { eprintln!("no GPU: skipped"); return };
        let (w, h) = (960u32, 540u32);
        for (name, stops) in [("even", 0.0f32), ("badly lit", 2.5)] {
            // Encoded (gamma 2.2) values, as a camera's picture: 0 screen, 1 shoe, 2 shadow, 3 an edge (not judged).
            let (mut px, mut what) = (vec![255u8; (w * h * 4) as usize], vec![0u8; (w * h) as usize]);
            for y in 0..h { for x in 0..w {
                let i = (y * w + x) as usize;
                let (u, v) = (x as f32 / w as f32 - 0.5, y as f32 / h as f32 - 0.5);
                let light = 2f32.powf(-stops * (u * u + v * v) / 0.5);
                let scr = [0.07f32, 0.29, 0.05];   // linear: the clip's (74, 146, 60)
                // Two shoes near the bottom (an ellipse of 46 × 26 px each), under a leg; the shadow beside them.
                let d = |cx: f32, cy: f32, rx: f32, ry: f32| ((x as f32 - cx) / rx).powi(2) + ((y as f32 - cy) / ry).powi(2);
                let e = d(430.0, 470.0, 46.0, 26.0).min(d(530.0, 470.0, 46.0, 26.0));
                let leg = y > 120 && y < 455 && ((x as f32 - 430.0).abs() < 22.0 || (x as f32 - 530.0).abs() < 22.0);
                let mut c = scr.map(|k| k * light);
                if d(700.0, 480.0, 90.0, 22.0) < 1.0 { c = c.map(|k| k * 0.5); what[i] = 2; }
                if d(700.0, 480.0, 90.0, 22.0) > 0.8 && d(700.0, 480.0, 90.0, 22.0) < 1.2 { what[i] = 3; }
                if e < 1.0 || leg {
                    // Black leather: 0.4 % diffuse, and it mirrors up to 14 % of the screen in two broad glints.
                    let g = [(415.0, 474.0), (446.0, 462.0), (515.0, 474.0), (546.0, 462.0)].iter().map(|&(gx, gy)| (-d(gx, gy, 11.0, 8.0)).exp()).fold(0f32, f32::max);
                    c = [0, 1, 2].map(|k| (0.004 + if leg { 0.0 } else { 0.14 * g * scr[k] }) * light);
                    what[i] = 1;
                }
                if (e - 1.0).abs() < 0.12 { what[i] = 3; }
                let s = (x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663)).wrapping_mul(1103515245).wrapping_add(12345);
                let n = (((s >> 16) & 0xff) as f32 / 255.0 - 0.5) * 0.012;
                for k in 0..3 { px[i * 4 + k] = ((c[k].powf(1.0 / 2.2) + n).clamp(0.0, 1.0) * 255.0).round() as u8; }
            } }
            let plate = upload(&gpu, w, h, &px);
            let mut k = Keyer::new(&gpu);
            let m = matte(&gpu, &mut k, &plate, &Settings::default());
            let of = |t: u8| (0..m.len()).filter(|&i| what[i] == t).map(|i| m[i]).collect::<Vec<f32>>();
            let (shoe, screen, shadow) = (of(1), of(0), of(2));
            let lost = shoe.iter().filter(|a| **a < 0.5).count() as f32 / shoe.len() as f32;
            let low = shoe.iter().copied().fold(1f32, f32::min);
            let fog = screen.iter().filter(|a| **a > 0.02).count() as f32 / screen.len() as f32;
            let grey = shadow.iter().filter(|a| **a > 0.05).count() as f32 / shadow.len() as f32;
            eprintln!("{name}: shoe lost {:.2} % (lowest α {low:.2}), screen fog {:.3} %, shadow kept {:.2} %", lost * 100.0, fog * 100.0, grey * 100.0);
            assert!(lost < 0.001, "{name}: the shoe is keyed away ({:.2} % of it)", lost * 100.0);
            assert!(fog < 0.005, "{name}: the screen is not clear ({:.3} %)", fog * 100.0);
            assert!(grey < 0.02, "{name}: a cast shadow is no longer screen ({:.2} % of it)", grey * 100.0);
        }
    }

    #[test]
    fn the_local_screen_beats_one_colour() {
        let Some(gpu) = gpu() else { eprintln!("no GPU: skipped"); return };
        let (w, h) = (480u32, 270u32);
        let (rgba, truth) = badly_lit(w, h);
        let plate = upload(&gpu, w, h, &rgba);
        let mut k = Keyer::new(&gpu);
        let score = |m: &[f32]| {
            let fog = (0..m.len()).filter(|&i| truth[i] == 0.0 && m[i] > 0.02).count() as f32 / truth.iter().filter(|a| **a == 0.0).count() as f32;
            let holes = (0..m.len()).filter(|&i| truth[i] == 1.0 && m[i] < 0.98).count() as f32 / truth.iter().filter(|a| **a == 1.0).count() as f32;
            let err = (0..m.len()).map(|i| (m[i] - truth[i]).abs()).sum::<f32>() / m.len() as f32;
            (fog, holes, err)
        };
        let global = score(&matte(&gpu, &mut k, &plate, &Settings { local: false, ..Default::default() }));
        let local = score(&matte(&gpu, &mut k, &plate, &Settings::default()));
        eprintln!("one colour: fog {:.1} %, holes {:.1} %, mean |α error| {:.4}", global.0 * 100.0, global.1 * 100.0, global.2);
        eprintln!("local:      fog {:.1} %, holes {:.1} %, mean |α error| {:.4}", local.0 * 100.0, local.1 * 100.0, local.2);
        assert!(global.0 > 0.05, "the badly lit screen must defeat the one-colour key, or the test proves nothing (fog {:.3})", global.0);
        assert!(local.0 < 0.005, "the local screen colour keys the dark corners (fog {:.4} of the screen above α 0.02)", local.0);
        assert!(local.1 < 0.01, "and leaves the foreground solid (holes {:.4})", local.1);
        assert!(local.2 < global.2 * 0.5, "the matte error halves at least ({} vs {})", local.2, global.2);
        // The automatic screen colour is a lit green.
        let sc = k.screen_colour(&gpu).unwrap();
        assert!(sc[1] > 0.3 && sc[1] > 2.5 * sc[0] && sc[1] > 2.5 * sc[2], "auto screen colour: a clear green, the mean of the lit-to-mid screen — {sc:?}");
    }

    /// MANUAL (owner's footage or a downloaded clip): `ARTLUX_KEY_CLIP=<mp4> ARTLUX_KEY_OUT=<dir> cargo test --release
    /// -p artlux-engine --lib keyer::tests::key_a_real_clip -- --ignored --nocapture`. Decodes one frame (ARTLUX_KEY_T
    /// seconds in, default 2) with the engine's own MP4 decoder, keys it as shot AND darkened 2.5 stops towards the
    /// corners (a badly lit screen, made from a good one), with one colour and with the local screen colour, and writes
    /// PNGs (plate, matte, composite over a test background, the screen estimate) to look at; prints the keyer's time.
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn key_a_real_clip() {
        let (Ok(clip), Ok(outdir)) = (std::env::var("ARTLUX_KEY_CLIP"), std::env::var("ARTLUX_KEY_OUT")) else { eprintln!("set ARTLUX_KEY_CLIP and ARTLUX_KEY_OUT"); return };
        let gpu = gpu().expect("a GPU");
        let t_us = (std::env::var("ARTLUX_KEY_T").ok().and_then(|x| x.parse::<f64>().ok()).unwrap_or(2.0) * 1e6) as i64;
        let mut rx = crate::mf::Mp4In::open_with(&clip, Some(&gpu)).expect("open the clip");
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let pic = rx.picture(&gpu, &conv, t_us).expect("a frame");
        let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
        let full = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
        let mut rgba = vec![0u8; (vw * vh * 4) as usize];
        for y in 0..vh { let a = (((vy + y) * pic.w + vx) * 4) as usize; rgba[(y * vw * 4) as usize..((y + 1) * vw * 4) as usize].copy_from_slice(&full[a..a + (vw * 4) as usize]); }
        let (w, h) = (vw, vh);
        // A badly lit copy: 2.5 stops down in the corners, in linear light (the picture is Rec.709-ish gamma 2.2 here).
        let dark: Vec<u8> = rgba.chunks_exact(4).enumerate().flat_map(|(i, p)| {
            let (x, y) = ((i as u32 % w) as f32 / w as f32 - 0.5, (i as u32 / w) as f32 / h as f32 - 0.5);
            let k = 2f32.powf(-2.5 * (x * x + y * y) / 0.5).powf(1.0 / 2.2);
            [(p[0] as f32 * k) as u8, (p[1] as f32 * k) as u8, (p[2] as f32 * k) as u8, 255]
        }).collect();
        // The background: a warm-to-cool gradient with a grid, so the edge is easy to judge.
        let bgpx: Vec<u8> = (0..h).flat_map(|y| (0..w).map(move |x| (x, y))).flat_map(|(x, y)| {
            let g = (x % 64 < 2 || y % 64 < 2) as u8 * 40;
            [((200.0 * (1.0 - y as f32 / h as f32)) as u8).saturating_add(g), 90 + g, ((60.0 + 150.0 * x as f32 / w as f32) as u8).saturating_add(g), 255]
        }).collect();
        let bg = upload(&gpu, w, h, &bgpx);
        let mut k = Keyer::new(&gpu);
        // ARTLUX_KEY_SET='{"strength":0.2}': the Key's own settings (content.key's names), to compare them on one frame.
        let base = Settings::from_json(&std::env::var("ARTLUX_KEY_SET").ok().and_then(|j| serde_json::from_str(&j).ok()).unwrap_or(serde_json::Value::Null));
        // ARTLUX_KEY_ZOOM="x,y,size": every picture also saved as a 4× crop of that square (edges are judged up close).
        let zoom: Option<[u32; 3]> = std::env::var("ARTLUX_KEY_ZOOM").ok().and_then(|z| { let v: Vec<u32> = z.split(',').filter_map(|x| x.trim().parse().ok()).collect(); (v.len() == 3).then(|| [v[0], v[1], v[2]]) });
        let save = |name: &str, px: &[u8]| {
            let p = std::path::Path::new(&outdir).join(name);
            image::save_buffer(&p, px, w, h, image::ExtendedColorType::Rgba8).unwrap();
            eprintln!("wrote {}", p.display());
            if let Some([zx, zy, zs]) = zoom {
                let k = 4u32;
                let z: Vec<u8> = (0..zs * k).flat_map(|y| (0..zs * k).map(move |x| (x, y))).flat_map(|(x, y)| {
                    let i = (((zy + y / k).min(h - 1) * w + (zx + x / k).min(w - 1)) * 4) as usize; [px[i], px[i + 1], px[i + 2], 255]
                }).collect();
                image::save_buffer(p.with_file_name(format!("zoom-{name}")), &z, zs * k, zs * k, image::ExtendedColorType::Rgba8).unwrap();
            }
        };
        std::fs::create_dir_all(&outdir).unwrap();
        for (tag, px) in [("shot", &rgba), ("dark", &dark)] {
            let plate = upload(&gpu, w, h, px);
            save(&format!("{tag}-plate.png"), px);
            for (mode, local) in [("one", false), ("local", true)] {
                for (vname, view) in [("matte", View::Matte), ("comp", View::Comp)] {
                    let out = k.key(&gpu, &plate, Some(&bg), &Settings { view, local, ..base.clone() });
                    save(&format!("{tag}-{mode}-{vname}.png"), &crate::read_texture_rgba(&gpu, &out, w, h));
                }
            }
            let out = k.key(&gpu, &plate, Some(&bg), &Settings { view: View::Screen, ..Default::default() });
            save(&format!("{tag}-screen.png"), &crate::read_texture_rgba(&gpu, &out, w, h));
            eprintln!("{tag}: auto screen colour {:?}", k.screen_colour(&gpu));
        }
        // Time: 60 keys of the dark plate, each waited for (an upper bound — submit + wait included).
        let plate = upload(&gpu, w, h, &dark);
        let _ = k.key(&gpu, &plate, Some(&bg), &Settings::default());
        let t0 = std::time::Instant::now();
        for _ in 0..60 { let o = k.key(&gpu, &plate, Some(&bg), &Settings { shrink: 1.0, soften: 1.0, ..Default::default() }); let _ = crate::read_texture_rgba(&gpu, &o, 1, 1); }
        eprintln!("{w}x{h}: {:.2} ms per key (shrink + soften on, waited, incl. a 1-px read-back)", t0.elapsed().as_secs_f64() * 1e3 / 60.0);
    }

    /// MANUAL — the clip KEYED, as videos to watch: `ARTLUX_KEY_CLIP=<mp4> ARTLUX_KEY_OUT=<dir> cargo test --release -p
    /// artlux-engine --lib keyer::tests::key_a_real_clip_video -- --ignored --nocapture`. Every frame of the clip, made
    /// BADLY LIT (2.5 stops darker towards the corners, as `key_a_real_clip`), keyed, and encoded by the engine's own MP4
    /// writer (encode.rs) into `<dir>/keyed-grid.mp4` — a 2×2: the plate | one colour for the frame (the classic key) /
    /// the local key's matte | the local key's composite — and `<dir>/keyed.mp4`, the composite at full size.
    #[test]
    #[ignore]
    #[cfg(windows)]
    fn key_a_real_clip_video() {
        let (Ok(clip), Ok(outdir)) = (std::env::var("ARTLUX_KEY_CLIP"), std::env::var("ARTLUX_KEY_OUT")) else { eprintln!("set ARTLUX_KEY_CLIP and ARTLUX_KEY_OUT"); return };
        let gpu = gpu().expect("a GPU");
        let mut rx = crate::mf::Mp4In::open_with(&clip, Some(&gpu)).expect("open the clip");
        let times = rx.frame_times();
        let fps = if times.len() > 1 { (times.len() - 1) as f64 * 1e6 / (times[times.len() - 1] - times[0]).max(1) as f64 } else { 30.0 };
        let conv = crate::yuv::GpuConvert::new(&gpu);
        let mut k = Keyer::new(&gpu);
        std::fs::create_dir_all(&outdir).unwrap();
        let dir = std::path::Path::new(&outdir);
        let (mut grid, mut full): (Option<crate::encode::Mp4Out>, Option<crate::encode::Mp4Out>) = (None, None);
        let mut bg: Option<wgpu::Texture> = None;
        let t0 = std::time::Instant::now();
        let mut key_ms = 0.0;
        for (n, ts) in times.iter().enumerate() {
            let pic = rx.picture(&gpu, &conv, *ts).expect("a frame");
            let [vx, vy, vw, vh] = pic.crop.unwrap_or([0, 0, pic.w, pic.h]);
            let all = match &pic.tex { Some(t) => crate::read_texture_rgba(&gpu, t, pic.w, pic.h), None => pic.rgba.to_vec() };
            let (w, h) = (vw, vh);
            // Badly lit: 2.5 stops down towards the corners (gamma ≈ 2.2 picture).
            let mut px = vec![0u8; (w * h * 4) as usize];
            for y in 0..h { for x in 0..w {
                let (u, v) = (x as f32 / w as f32 - 0.5, y as f32 / h as f32 - 0.5);
                let f = 2f32.powf(-2.5 * (u * u + v * v) / 0.5).powf(1.0 / 2.2);
                let si = (((vy + y) * pic.w + vx + x) * 4) as usize; let di = ((y * w + x) * 4) as usize;
                for c in 0..3 { px[di + c] = (all[si + c] as f32 * f) as u8; }
                px[di + 3] = 255;
            } }
            let bgt = bg.get_or_insert_with(|| upload(&gpu, w, h, &(0..h).flat_map(|y| (0..w).map(move |x| (x, y))).flat_map(|(x, y)| {
                let g = (x % 64 < 2 || y % 64 < 2) as u8 * 40;
                [((200.0 * (1.0 - y as f32 / h as f32)) as u8).saturating_add(g), 90 + g, ((60.0 + 150.0 * x as f32 / w as f32) as u8).saturating_add(g), 255]
            }).collect::<Vec<u8>>()));
            let plate = upload(&gpu, w, h, &px);
            let tk = std::time::Instant::now();
            let one = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, Some(bgt), &Settings { local: false, ..Default::default() }), w, h);
            let matte = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, Some(bgt), &Settings { view: View::Matte, ..Default::default() }), w, h);
            let comp = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, Some(bgt), &Settings::default()), w, h);
            key_ms += tk.elapsed().as_secs_f64() * 1e3;
            // The 2×2 at the plate's size: each tile a 2×2 box-average of its picture.
            let (hw, hh) = (w / 2, h / 2);
            let mut g4 = vec![0u8; (w * h * 4) as usize];
            for (q, src) in [&px, &one, &matte, &comp].iter().enumerate() {
                let (ox, oy) = ((q as u32 % 2) * hw, (q as u32 / 2) * hh);
                for y in 0..hh { for x in 0..hw {
                    let di = (((oy + y) * w + ox + x) * 4) as usize;
                    for c in 0..3 {
                        let s = |dx: u32, dy: u32| src[(((2 * y + dy) * w + 2 * x + dx) * 4) as usize + c] as u32;
                        g4[di + c] = ((s(0, 0) + s(1, 0) + s(0, 1) + s(1, 1) + 2) / 4) as u8;
                    }
                    g4[di + 3] = 255;
                } }
            }
            let mk = |name: &str| crate::encode::Mp4Out::create(&dir.join(name).to_string_lossy(), &crate::encode::Settings { w, h, fps, bitrate: 4_000_000, audio: false }).expect("an encoder");
            grid.get_or_insert_with(|| mk("keyed-grid.mp4")).frame(&g4, false).unwrap();
            full.get_or_insert_with(|| mk("keyed.mp4")).frame(&comp, false).unwrap();
            if n == times.len() / 2 { image::save_buffer(dir.join("keyed-grid-mid.png"), &g4, w, h, image::ExtendedColorType::Rgba8).unwrap(); }
        }
        grid.unwrap().finish().unwrap();
        full.unwrap().finish().unwrap();
        eprintln!("{} frames at {fps:.2} fps in {:.1} s (3 keys + read-backs a frame: {:.2} ms) → {}", times.len(), t0.elapsed().as_secs_f64(), key_ms / times.len() as f64, dir.display());
    }

    /// K4 — AI ASSIST on what a colour key cannot decide: an actor in a GREEN SHIRT (close to the screen's own green) and
    /// a grey LIGHT STAND on the screen, away from the actor. The person mask is what a real-time net gives: coarse
    /// (256 × 144 — MediaPipe's landscape selfie segmenter), soft, and LATE (shifted 4 mask texels ≈ 7.5 px, an actor
    /// moving while the net runs). Inside the person by more than the lag + margin the AI fills a green costume; within
    /// that band of its outline the colour key still decides — the honest limit, reported.
    #[test]
    fn the_ai_mask_fills_the_green_shirt_and_removes_the_stand() {
        let Some(gpu) = gpu() else { return };
        let (w, h) = (480u32, 270u32);
        let (cx, cy, rad) = (w as f32 * 0.45, h as f32 * 0.45, h as f32 * 0.16);
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        let (mut person, mut shirt, mut stand) = (vec![0f32; (w * h) as usize], vec![false; (w * h) as usize], vec![false; (w * h) as usize]);
        for y in 0..h { for x in 0..w {
            let i = (y * w + x) as usize;
            let scr = [0.10, 0.62, 0.20];
            // The head (skin) and, below it, a body in a GREEN shirt: (0.16, 0.52, 0.26) — what a colour key reads as screen.
            let head = ((rad - ((x as f32 - cx).powi(2) + (y as f32 - cy).powi(2)).sqrt()) / 2.0 + 0.5).clamp(0.0, 1.0);
            let body = if (y as f32) > cy + rad * 0.8 && (x as f32 - cx).abs() < rad * 1.5 { 1.0 } else { 0.0 };
            let (mut a, mut fg): (f32, [f32; 3]) = (head, [0.72, 0.55, 0.48]);
            if body > 0.0 { a = 1.0; fg = [0.16, 0.52, 0.26]; shirt[i] = true; }
            person[i] = a;
            // The light stand: a 6-px grey pole at x = 85 %, not a person.
            if (x as f32 - w as f32 * 0.85).abs() < 3.0 && y > h / 5 { a = 1.0; fg = [0.35, 0.35, 0.36]; stand[i] = true; }
            for k in 0..3 { rgba[i * 4 + k] = ((fg[k] * a + scr[k] * (1.0 - a)) * 255.0).round() as u8; }
            rgba[i * 4 + 3] = 255;
        } }
        // The net's mask: the PERSON (not the stand) at 64 × 36, box-averaged, shifted 2 texels right (it is late).
        let (mw, mh) = (256u32, 144u32);
        let mask: Vec<u8> = (0..mh).flat_map(|my| (0..mw).map(move |mx| (mx, my))).flat_map(|(mx, my)| {
            let sx = (mx as i32 - 4).max(0) as u32;
            let (x0, x1, y0, y1) = (sx * w / mw, (sx + 1) * w / mw, my * h / mh, (my + 1) * h / mh);
            let mut acc = 0.0; let mut n = 0.0;
            for y in y0..y1 { for x in x0..x1 { acc += person[(y * w + x) as usize]; n += 1.0; } }
            let v = (acc / n * 255.0).round() as u8; [v, v, v, 255]
        }).collect();
        let plate = upload(&gpu, w, h, &rgba);
        let mtex = upload(&gpu, mw, mh, &mask);
        let mut k = Keyer::new(&gpu);
        let run = |k: &mut Keyer, assist: bool, view: View| -> Vec<u8> {
            let s = Settings { view, assist, ..Default::default() };
            let o = k.key_full(&gpu, &plate, None, None, Some(Assist { mask: &mtex, margin: 5.0 }), &s);
            crate::read_texture_rgba(&gpu, &o, w, h)
        };
        let frac = |m: &[u8], set: &[bool], pred: &dyn Fn(u8) -> bool| { let ids: Vec<usize> = (0..set.len()).filter(|&i| set[i]).collect(); ids.iter().filter(|&&i| pred(m[i * 4])).count() as f32 / ids.len() as f32 };
        let off = run(&mut k, false, View::Matte);
        let on = run(&mut k, true, View::Matte);
        // Inside the shirt by more than lag + margin (9 mask texels ≈ 17 px) — and the band within it of the outline.
        let band = 9.0 * w as f32 / mw as f32 + 2.0;
        let shirt_inner: Vec<bool> = (0..shirt.len()).map(|i| shirt[i] && { let (x, y) = (i as u32 % w, i as u32 / w); (x as f32 - cx).abs() < rad * 1.5 - band && (y as f32) > cy + rad * 0.8 + band }).collect();
        let shirt_edge: Vec<bool> = (0..shirt.len()).map(|i| shirt[i] && !shirt_inner[i]).collect();
        let screen: Vec<bool> = (0..person.len()).map(|i| person[i] == 0.0 && !stand[i] && { let x = i as u32 % w; (x as f32 - cx).abs() > rad * 2.2 && (x as f32 - w as f32 * 0.85).abs() > 12.0 }).collect();
        let (h0, h1) = (frac(&off, &shirt_inner, &|v| v < 250), frac(&on, &shirt_inner, &|v| v < 250));
        let (s0, s1) = (frac(&off, &stand, &|v| v > 5), frac(&on, &stand, &|v| v > 5));
        let fog = frac(&on, &screen, &|v| v > 5);
        eprintln!("green shirt, within {band:.0} px of its outline: holes {:.0} % → {:.0} % (the colour key's call there)", frac(&off, &shirt_edge, &|v| v < 250) * 100.0, frac(&on, &shirt_edge, &|v| v < 250) * 100.0);
        eprintln!("green shirt holes: {:.0} % → {:.1} % with the AI mask; light stand kept: {:.0} % → {:.1} %; fog {:.2} %", h0 * 100.0, h1 * 100.0, s0 * 100.0, s1 * 100.0, fog * 100.0);
        assert!(h0 > 0.5, "the colour key alone takes the green shirt for screen (or the test proves nothing): {h0}");
        assert!(h1 < 0.02, "the AI core fills it: {h1}");
        assert!(s0 > 0.9 && s1 < 0.02, "the stand: kept by the colour key ({s0}), removed by the AI's outside ({s1})");
        assert!(fog < 0.002, "and no fog: {fog}");
        // The shirt keeps its OWN green (the costume is not spill): the foreground view there is green-led.
        let fgv = run(&mut k, true, View::Despill);
        let i = (((cy + rad * 1.5) as u32) * w + cx as u32) as usize;
        assert!(fgv[i * 4 + 1] as f32 > 1.6 * fgv[i * 4] as f32 && fgv[i * 4 + 1] > 110, "the green shirt stays green: {:?}", &fgv[i * 4..i * 4 + 3]);
    }

    /// K5 — THE GARBAGE MATTE. A plate whose green screen covers only the LEFT 60 % of the frame; right of it the studio:
    /// a grey wall with a bright lamp (what a colour key keeps as "foreground"), and an ARM — a person — reaching past the
    /// screen's edge. The footprint (the screens through the tracked lens, here drawn directly) covers the left 60 %.
    /// Off: the wall and lamp stay in the key. KEEP: off the screen is the plate as shot (α 1). WORLD: off the screen is
    /// the world (α 0) — but the arm the AI sees is kept. On the screen, every mode keys exactly as Off.
    #[test]
    fn the_garbage_matte_keeps_or_replaces_what_is_off_the_screen() {
        let Some(gpu) = gpu() else { return };
        let (w, h) = (480u32, 270u32);
        let edge = (w as f32 * 0.6) as u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        let mut arm = vec![false; (w * h) as usize];
        let mut fp = vec![0u8; (w * h * 4) as usize];
        for y in 0..h { for x in 0..w {
            let i = (y * w + x) as usize;
            let mut c = if x < edge { [0.10f32, 0.62, 0.20] } else { [0.45, 0.45, 0.47] };   // the screen | the wall
            if x >= edge && (x as f32 - w as f32 * 0.85).powi(2) + (y as f32 - h as f32 * 0.2).powi(2) < 400.0 { c = [0.95, 0.92, 0.80]; }   // the lamp
            // The arm: skin, a horizontal bar from the screen's middle out past its edge.
            if (y as f32 - h as f32 * 0.6).abs() < 12.0 && x as f32 > w as f32 * 0.4 && (x as f32) < w as f32 * 0.75 { c = [0.72, 0.55, 0.48]; arm[i] = true; }
            for k in 0..3 { rgba[i * 4 + k] = (c[k] * 255.0).round() as u8; }
            rgba[i * 4 + 3] = 255;
            fp[i * 4 + 3] = if x < edge { 255 } else { 0 };
        } }
        // The AI's mask: the arm, at the net's resolution (here the plate's, blurred by nothing — the fusion is the point).
        let mask: Vec<u8> = arm.iter().flat_map(|&a| { let v = if a { 255 } else { 0 }; [v, v, v, 255] }).collect();
        let plate = upload(&gpu, w, h, &rgba);
        let mtex = upload(&gpu, w, h, &mask);
        let ftex = upload(&gpu, w, h, &fp);
        let mut k = Keyer::new(&gpu);
        let mut run = |g: Garbage, assist: bool| -> Vec<u8> {
            k.footprint = Some(ftex.clone());
            let s = Settings { view: View::Matte, garbage: g, assist, refine: false, ..Default::default() };
            let o = k.key_full(&gpu, &plate, None, None, assist.then_some(Assist { mask: &mtex, margin: 1.0 }), &s);
            crate::read_texture_rgba(&gpu, &o, w, h)
        };
        let at = |m: &[u8], x: f32, y: f32| m[(((y * h as f32) as u32 * w + (x * w as f32) as u32) * 4) as usize];
        let (off, keep, world, world_ai) = (run(Garbage::Off, false), run(Garbage::Keep, false), run(Garbage::World, false), run(Garbage::World, true));
        let (wall, lamp, screen, arm_out, arm_in) = ((0.95, 0.9), (0.85, 0.2), (0.2, 0.3), (0.7, 0.6), (0.5, 0.6));
        eprintln!("α (0–255) wall / lamp / screen / arm off the screen / arm on it — off {:?}, keep {:?}, world {:?}, world+AI {:?}",
            [at(&off, wall.0, wall.1), at(&off, lamp.0, lamp.1), at(&off, screen.0, screen.1), at(&off, arm_out.0, arm_out.1), at(&off, arm_in.0, arm_in.1)],
            [at(&keep, wall.0, wall.1), at(&keep, lamp.0, lamp.1), at(&keep, screen.0, screen.1), at(&keep, arm_out.0, arm_out.1), at(&keep, arm_in.0, arm_in.1)],
            [at(&world, wall.0, wall.1), at(&world, lamp.0, lamp.1), at(&world, screen.0, screen.1), at(&world, arm_out.0, arm_out.1), at(&world, arm_in.0, arm_in.1)],
            [at(&world_ai, wall.0, wall.1), at(&world_ai, lamp.0, lamp.1), at(&world_ai, screen.0, screen.1), at(&world_ai, arm_out.0, arm_out.1), at(&world_ai, arm_in.0, arm_in.1)]);
        assert!(at(&off, wall.0, wall.1) > 250 && at(&off, lamp.0, lamp.1) > 250, "without it the studio stays in the key (or the test proves nothing)");
        for (name, m) in [("off", &off), ("keep", &keep), ("world", &world), ("world+AI", &world_ai)] {
            assert!(at(m, screen.0, screen.1) < 5, "{name}: the screen is keyed");
            assert!(at(m, arm_in.0, arm_in.1) > 250, "{name}: the arm over the screen is kept");
        }
        assert!(at(&keep, wall.0, wall.1) > 250 && at(&keep, arm_out.0, arm_out.1) > 250, "keep: off the screen is the plate");
        assert!(at(&world, wall.0, wall.1) < 5 && at(&world, lamp.0, lamp.1) < 5 && at(&world, arm_out.0, arm_out.1) < 5, "world, no AI: off the screen is all world");
        assert!(at(&world_ai, wall.0, wall.1) < 5 && at(&world_ai, lamp.0, lamp.1) < 5, "world + AI: the wall and lamp are replaced");
        assert!(at(&world_ai, arm_out.0, arm_out.1) > 250, "world + AI: the arm past the screen's edge is kept");
        // The edge is grown by 8 px and softened by 4: a pixel 4 px past the footprint is still keyed as screen would be
        // (the wall there reads as foreground → α 1 in either case); 20 px past it is the world's.
        let px = |x: u32, y: f32| world[(((y * h as f32) as u32 * w + x) * 4) as usize];
        assert!(px(edge + 20, 0.3) < 5, "20 px off the screen: the world");
        assert!(px(edge.saturating_sub(10), 0.3) < 5, "10 px inside the screen: keyed");
    }

    /// K6 — THE FINISHING (with a learned screen — the shadow needs one). A dark-suited actor (a block) on a green screen, the screen's floor half in his SHADOW (the
    /// same green at 45 %), a grey stand on the screen, and a bright RED world behind. SHADOW 1: the world under the
    /// shadow darkens to about 45 %, under the plain screen it is untouched — and the grey stand (keyed out by the AI's
    /// "outside") casts NO shadow (it is not the screen's colour). LIGHT WRAP 1: the actor's edge turns red (the world's
    /// light), his middle does not. Both 0 (the defaults): the composite is exactly the K2 one.
    #[test]
    fn light_wrap_and_shadow_finish_the_composite() {
        let Some(gpu) = gpu() else { return };
        let (w, h) = (320u32, 180u32);
        let scr = [0.10f32, 0.62, 0.20];
        let (ax0, ax1, ay0, ay1) = (130u32, 190u32, 30u32, 150u32);   // the actor
        let shadow_px = |x: u32, y: u32| y >= 120 && x >= 190 && x < 280;   // the shadow on the floor, to his right
        let stand_px = |x: u32, y: u32| (x as i32 - 60).abs() < 4 && y > 30;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        let mut mask = vec![0u8; (w * h * 4) as usize];
        for y in 0..h { for x in 0..w {
            let i = (y * w + x) as usize;
            let actor = x >= ax0 && x < ax1 && y >= ay0 && y < ay1;
            let c = if actor { [0.12f32, 0.11, 0.13] } else if stand_px(x, y) { [0.40, 0.40, 0.42] } else if shadow_px(x, y) { scr.map(|v| v * 0.45) } else { scr };
            for k in 0..3 { rgba[i * 4 + k] = (c[k] * 255.0).round() as u8; }
            rgba[i * 4 + 3] = 255;
            let m = if actor { 255 } else { 0 }; mask[i * 4] = m; mask[i * 4 + 1] = m; mask[i * 4 + 2] = m; mask[i * 4 + 3] = 255;
        } }
        let red: Vec<u8> = (0..w * h).flat_map(|_| [230u8, 40, 30, 255]).collect();
        let (plate, bgt, mtex) = (upload(&gpu, w, h, &rgba), upload(&gpu, w, h, &red), upload(&gpu, w, h, &mask));
        let mut k = Keyer::new(&gpu);
        // The LEARNED screen (K3): the empty screen, measured — everywhere the plain green, fully covered, a little noise.
        let lscr: Vec<u8> = (0..w * h).flat_map(|_| [(scr[0] * 255.0) as u8, (scr[1] * 255.0) as u8, (scr[2] * 255.0) as u8, 255]).collect();
        let lvar: Vec<u8> = (0..w * h).flat_map(|_| [0u8, 0, 0, 255]).collect();
        let (lt, vt) = (upload(&gpu, w, h, &lscr), upload(&gpu, w, h, &lvar));
        let mut comp = |wrap: f32, shadow: f32, learned: bool| -> Vec<u8> {
            let s = Settings { wrap, shadow, assist: true, refine: false, ..Default::default() };
            let o = k.key_full(&gpu, &plate, Some(&bgt), learned.then_some(Learned { screen: &lt, var: &vt }), Some(Assist { mask: &mtex, margin: 1.0 }), &s);
            crate::read_texture_rgba(&gpu, &o, w, h)
        };
        let (base, shd, wrp, unlearned) = (comp(0.0, 0.0, true), comp(0.0, 1.0, true), comp(1.0, 0.0, true), comp(0.0, 1.0, false));
        let px = |m: &[u8], x: u32, y: u32| { let i = ((y * w + x) * 4) as usize; [m[i], m[i + 1], m[i + 2]] };
        let (in_shadow, plain, on_stand, beside_stand) = ((235, 160), (235, 60), (60, 90), (75, 90));
        let (edge, middle) = ((ax0 + 1, 90), (160, 90));
        eprintln!("shadow 1: world in the shadow {:?} (base {:?}), plain screen {:?}, where the stand was {:?} beside it {:?}",
            px(&shd, in_shadow.0, in_shadow.1), px(&base, in_shadow.0, in_shadow.1), px(&shd, plain.0, plain.1), px(&shd, on_stand.0, on_stand.1), px(&shd, beside_stand.0, beside_stand.1));
        eprintln!("wrap 1: the actor's edge {:?} (base {:?}), his middle {:?} (base {:?})", px(&wrp, edge.0, edge.1), px(&base, edge.0, edge.1), px(&wrp, middle.0, middle.1), px(&base, middle.0, middle.1));
        let r = |m: &[u8], p: (u32, u32)| px(m, p.0, p.1)[0] as f32;
        assert!(r(&base, in_shadow) > 220.0 && r(&base, plain) > 220.0, "without the shadow the world is untouched");
        let ratio = r(&shd, in_shadow) / r(&base, in_shadow);
        assert!((ratio - 0.45).abs() < 0.08, "the shadow's depth carried over: {ratio}");
        assert!(r(&shd, plain) > 220.0, "the plain screen casts no shadow");
        assert!(r(&shd, on_stand) > 215.0, "the grey stand (keyed out by the AI) casts no shadow: {:?}", px(&shd, on_stand.0, on_stand.1));
        assert!(r(&unlearned, in_shadow) > 220.0, "nothing learned: no shadow (the estimate cannot tell one)");
        assert!(r(&wrp, edge) > r(&base, edge) + 40.0, "the wrap reddens the actor's edge");
        assert!((r(&wrp, middle) - r(&base, middle)).abs() < 3.0, "but not his middle");
    }

    /// MANUAL: the K2 gate (≤ 1.5 ms at 1080p): `cargo test --release -p artlux-engine --lib keyer::tests::time_at_1080p
    /// -- --ignored --nocapture`. GPU time from timestamp queries would be tighter; this is the wall time of 100 keys
    /// submitted back to back and waited for once at the end (what a render tick pays), default settings + shrink + soften.
    #[test]
    #[ignore]
    fn time_at_1080p() {
        let Some(gpu) = gpu() else { return };
        let (w, h) = (1920u32, 1080u32);
        let (rgba, _) = badly_lit(w, h);
        let plate = upload(&gpu, w, h, &rgba);
        let mut k = Keyer::new(&gpu);
        let s = Settings { shrink: 1.0, soften: 1.5, ..Default::default() };
        let _ = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, None, &s), 1, 1);
        let t0 = std::time::Instant::now();
        let mut last = None;
        for _ in 0..100 { last = Some(k.key(&gpu, &plate, None, &s)); }
        let _ = crate::read_texture_rgba(&gpu, last.as_ref().unwrap(), 1, 1);
        eprintln!("1080p: {:.2} ms per key ({})", t0.elapsed().as_secs_f64() * 1e3 / 100.0, gpu.info.name);
        // K6: the finishing on — light wrap (16 taps of the world + the matte) and the shadow, over a 1080p world.
        let bgt = upload(&gpu, w, h, &rgba);
        let s6 = Settings { wrap: 0.5, shadow: 1.0, ..s.clone() };
        let _ = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, Some(&bgt), &s6), 1, 1);
        let t0 = std::time::Instant::now();
        for _ in 0..100 { last = Some(k.key(&gpu, &plate, Some(&bgt), &s6)); }
        let _ = crate::read_texture_rgba(&gpu, last.as_ref().unwrap(), 1, 1);
        eprintln!("1080p with light wrap + shadow: {:.2} ms per key", t0.elapsed().as_secs_f64() * 1e3 / 100.0);
    }

    #[test]
    fn unmix_and_despill_give_back_a_neutral_grey_and_views_draw() {
        let Some(gpu) = gpu() else { return };
        // A green-tinted grey (spill) on its own: the despilled colour has no excess green and the same luminance.
        let (w, h) = (16u32, 16u32);
        let px: Vec<u8> = (0..w * h).flat_map(|_| [120u8, 160, 120, 255]).collect();
        let plate = upload(&gpu, w, h, &px);
        let mut k = Keyer::new(&gpu);
        // A green-tinted grey: the keyer reads it as part foreground, part screen (IBK: its green excess IS a mix with the
        // screen), unmixes it and removes what is left — the foreground comes back a NEUTRAL grey (r = g = b), brighter
        // than the plate's 120 because the mix is divided out (120 / α).
        let s = Settings { screen: Some([0.0, 1.0, 0.0]), strength: 1.0, view: View::Despill, ..Default::default() };
        let out = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, None, &s), w, h);
        let (r, g, b) = (out[0] as f32, out[1] as f32, out[2] as f32);
        assert!((g - r).abs() <= 1.0 && (g - b).abs() <= 1.0 && r > 120.0, "a neutral grey after unmix + despill: {r} {g} {b}");
        // Plate view = the plate; shrink / soften run (an even number of steps ends in the key texture).
        let pv = crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, None, &Settings { view: View::Plate, shrink: 2.0, soften: 3.0, ..s.clone() }), w, h);
        assert_eq!(&pv[0..3], &[120, 160, 120]);
    }

    #[test]
    fn shrink_and_soften_move_the_edge() {
        let Some(gpu) = gpu() else { return };
        // A hard grey square on pure green: shrink 3 moves the edge in by 3 px; soften makes a ramp.
        let (w, h) = (64u32, 64u32);
        let px: Vec<u8> = (0..h).flat_map(|y| (0..w).map(move |x| (x, y))).flat_map(|(x, y)| if (16..48).contains(&x) && (16..48).contains(&y) { [128u8, 128, 128, 255] } else { [25u8, 160, 50, 255] }).collect();
        let plate = upload(&gpu, w, h, &px);
        let mut k = Keyer::new(&gpu);
        let mut m = |s: Settings| -> Vec<u8> { crate::read_texture_rgba(&gpu, &k.key(&gpu, &plate, None, &Settings { view: View::Matte, ..s }), w, h).chunks_exact(4).map(|p| p[0]).collect() };
        let row = |m: &[u8]| (0..w as usize).map(|x| m[32 * w as usize + x]).collect::<Vec<_>>();
        let base = row(&m(Settings::default()));
        assert_eq!((base[15], base[16], base[47], base[48]), (0, 255, 255, 0), "{base:?}");
        let shr = row(&m(Settings { shrink: 3.0, ..Default::default() }));
        assert_eq!((shr[18], shr[19], shr[44], shr[45]), (0, 255, 255, 0), "{shr:?}");
        let grow = row(&m(Settings { shrink: -2.0, ..Default::default() }));
        assert_eq!((grow[13], grow[14]), (0, 255), "{grow:?}");
        let soft = row(&m(Settings { soften: 4.0, ..Default::default() }));
        assert!(soft[16] > 60 && soft[16] < 200 && soft[24] == 255 && soft[8] == 0, "a ramp across the edge: {soft:?}");
    }
}
