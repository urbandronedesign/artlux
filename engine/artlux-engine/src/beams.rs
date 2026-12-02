//! E4b — THE BEAMS in the engine's 3D view (plans/native-engine.md E4; the editor's Simulator3D/Beams.tsx,
//! line for line where it matters).
//!
//! The editor draws two things per lit head, and so does this:
//!   - THE VOLUME: an additive cone of haze from the lens — faint, gone by three-quarters of 8 m (Shaded), or the
//!     Rendered look's solid shaft to the floor. Fill-rate bound (Beams.tsx measured why; the cost was overdraw,
//!     never draw calls) — so the brightest are drawn first until their estimated SCREEN COVERAGE spends a budget
//!     of BEAM_SCREENS screens (D4b, plans/engine-d4-beams-views.md: it replaced a cap of 48 heads; a cone off
//!     screen costs nothing and is not drawn, a narrow beam far away costs a sliver).
//!   - THE DIAGRAM: the illumination boundary where the cone meets the floor (an ellipse on a tilted beam, each
//!     rim ray intersected on its own), and for the heads being AIMED (the editor's selection) the optical axis
//!     and eight edge rays. Lines, so every lit head gets one.
//!
//! The split: the HOST sends each light's FIXED half once (engineView.tsx: lens apex, base rotation, pan / tilt
//! mid-points, lens half-angle — what Beams.tsx computes from the fixture and its rig metrics); the ENGINE
//! resolves the moving half every tick (lightpack.rs `Head::resolve`, the port of fixtureSignal.resolveFixture,
//! held to it by `test:light-pack-parity`). This module turns the two into instance and line data — pure, no GPU.

use crate::lightpack::Beam;
use crate::view3d::{BeamLook, LightFix};
use std::collections::HashMap;

/// Beams.tsx BEAM_LENGTH / BEAM_SCREENS / RING / RAYS / MAX_THROW / FLARE / RENDERED_THROW.
const BEAM_LENGTH: f32 = 8.0;
/// D4b — the volumes' FILL-RATE budget, in screens: the brightest lit heads are drawn until the screen area their
/// cones cover (both shells — the volume is double-sided) adds up to this many whole views. The brightest is always
/// drawn. Owner 2026-11-29: a budget by coverage, logged when it bites, in place of the 48-head cap.
pub const BEAM_SCREENS: f32 = 64.0;
/// The budget in force: BEAM_SCREENS, or ARTLUX_VIEW3D_BEAM_SCREENS when measuring (0 = no budget — every lit head).
pub fn beam_screens() -> f32 {
    static V: std::sync::OnceLock<f32> = std::sync::OnceLock::new();
    *V.get_or_init(|| std::env::var("ARTLUX_VIEW3D_BEAM_SCREENS").ok().and_then(|v| v.parse::<f32>().ok()).map(|v| if v <= 0.0 { f32::INFINITY } else { v }).unwrap_or(BEAM_SCREENS))
}
const RING: usize = 32;
const RAYS: usize = 8;
const MAX_THROW: f32 = 25.0;
const FLARE: f32 = 2.0;
const RENDERED_THROW: f32 = 30.0;

/// Per drawn cone: its matrix (column-major, 16) and its tint (rgb × intensity, then 0) — 20 floats.
pub const CONE_FLOATS: usize = 20;
/// Per line vertex: x y z r g b a — the overlay line layout.
pub const LINE_FLOATS: usize = 7;

/// `capped`: lit heads in view whose volume the budget left out this frame (0 = every one drawn).
/// `screens`: what the drawn volumes cost, in screens (coverage); logged with the count.
pub struct Frame { pub cones: Vec<f32>, pub lines: Vec<f32>, pub capped: usize, pub screens: f32 }

/// D4b — what a cone's volume COSTS to draw, in screens: the area its shell's triangles rasterise (both shells — the
/// volume is double-sided, every triangle is drawn whichever way it faces), apex `p`, turned by `aim`, opening to
/// `radius` at `len` down −Z, through `vp` (column-major). Each fan triangle is clipped in CLIP space against the
/// four sides and the eye (w > 0) — so a cone reaching past the camera costs what it really covers, not a guess —
/// then its area summed over the screen's (NDC 4). A cone seen from the side costs about twice its silhouette.
pub fn coverage(vp: &[f32; 16], p: [f32; 3], aim: [f32; 4], radius: f32, len: f32) -> f32 {
    const N: usize = 12;
    let clip = |w: [f32; 3]| -> [f32; 3] {
        let c = |r: usize| vp[r] * w[0] + vp[4 + r] * w[1] + vp[8 + r] * w[2] + vp[12 + r];
        [c(0), c(1), c(3)]
    };
    let apex = clip(p);
    let ring: Vec<[f32; 3]> = (0..N).map(|i| {
        let a = i as f32 / N as f32 * std::f32::consts::TAU;
        let d = qrot(aim, [a.cos() * radius, a.sin() * radius, -len]);
        clip([p[0] + d[0], p[1] + d[1], p[2] + d[2]])
    }).collect();
    // The inside of each clip plane, as a signed distance in clip space (x, y, w): the four sides, and w ≥ ε.
    let planes: [fn([f32; 3]) -> f32; 5] = [|v| v[2] - v[0], |v| v[2] + v[0], |v| v[2] - v[1], |v| v[2] + v[1], |v| v[2] - 1e-4];
    let mut total = 0.0f32;
    let mut poly: Vec<[f32; 3]> = Vec::with_capacity(12);
    let mut out: Vec<[f32; 3]> = Vec::with_capacity(12);
    for i in 0..N {
        poly.clear();
        poly.extend_from_slice(&[apex, ring[i], ring[(i + 1) % N]]);
        for d in planes {
            out.clear();
            for k in 0..poly.len() {
                let (a, b) = (poly[k], poly[(k + 1) % poly.len()]);
                let (da, db) = (d(a), d(b));
                if da >= 0.0 { out.push(a); }
                if (da >= 0.0) != (db >= 0.0) {
                    let t = da / (da - db);
                    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
                }
            }
            std::mem::swap(&mut poly, &mut out);
            if poly.len() < 3 { break; }
        }
        if poly.len() < 3 { continue; }
        let mut area = 0.0;
        for k in 0..poly.len() {
            let (a, b) = (poly[k], poly[(k + 1) % poly.len()]);
            area += (a[0] / a[2]) * (b[1] / b[2]) - (b[0] / b[2]) * (a[1] / a[2]);
        }
        total += area.abs() / 2.0;
    }
    total / 4.0
}

type Q = [f32; 4];
pub(crate) fn qmul(a: Q, b: Q) -> Q {
    [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
     a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
     a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
     a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
}
pub(crate) fn qaxis(axis: [f32; 3], rad: f32) -> Q { let s = (rad / 2.0).sin(); [axis[0] * s, axis[1] * s, axis[2] * s, (rad / 2.0).cos()] }
pub(crate) fn qrot(q: Q, v: [f32; 3]) -> [f32; 3] {
    // v + 2w(q×v) + 2 q×(q×v)
    let u = [q[0], q[1], q[2]];
    let c = |a: [f32; 3], b: [f32; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let t = c(u, v).map(|x| 2.0 * x);
    let ct = c(u, t);
    [v[0] + q[3] * t[0] + ct[0], v[1] + q[3] * t[1] + ct[1], v[2] + q[3] * t[2] + ct[2]]
}
/// three's Matrix4.compose(position, quaternion, scale).
pub(crate) fn compose(p: [f32; 3], q: Q, s: [f32; 3]) -> [f32; 16] {
    let (x, y, z, w) = (q[0], q[1], q[2], q[3]);
    let (x2, y2, z2) = (x + x, y + y, z + z);
    let (xx, xy, xz) = (x * x2, x * y2, x * z2);
    let (yy, yz, zz) = (y * y2, y * z2, z * z2);
    let (wx, wy, wz) = (w * x2, w * y2, w * z2);
    [(1.0 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0.0,
     (xy - wz) * s[1], (1.0 - (xx + zz)) * s[1], (yz + wx) * s[1], 0.0,
     (xz + wy) * s[2], (yz - wx) * s[2], (1.0 - (xx + yy)) * s[2], 0.0,
     p[0], p[1], p[2], 1.0]
}
fn normalize(v: [f32; 3]) -> [f32; 3] { let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt(); if l > 0.0 { v.map(|x| x / l) } else { v } }

/// Beams.tsx useFrame, for one frame of resolved states, seen through `vp` (the view-projection — the budget is spent
/// on what THIS view covers; `None` draws every lit head, as a test with no camera wants).
pub fn build(lights: &[LightFix], states: &HashMap<String, Beam>, look: &BeamLook, vp: Option<&[f32; 16]>) -> Frame {
    let deg = std::f32::consts::PI / 180.0;
    fn lit<'a>(l: &'a LightFix, states: &'a HashMap<String, Beam>) -> Option<(&'a crate::view3d::BeamFix, &'a Beam)> {
        let b = l.beam.as_ref()?;
        let st = states.get(&l.id)?;
        (!st.blackout && st.intensity > 0.001).then_some((b, st))
    }
    // The fill-rate budget (D4b): the brightest volumes first (a stable sort, as Array.prototype.sort is), each spending
    // the screen its two shells cover, until BEAM_SCREENS are spent. Off screen costs nothing and is not drawn.
    // (Each head's intensity looked up ONCE, not twice per comparison — O1-7.)
    let mut order: Vec<(usize, f64)> = (0..lights.len()).filter_map(|i| lit(&lights[i], states).map(|(_, st)| (i, st.intensity))).collect();
    order.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    let mut drawn = std::collections::HashSet::new();
    let (mut spent, mut capped, mut full, budget) = (0.0f32, 0usize, false, beam_screens());
    for (i, _) in order {
        let Some(vp) = vp else { drawn.insert(i); continue };
        let (b, st) = lit(&lights[i], states).expect("ordered from the lit heads");
        let (aim, half) = aim_of(b, st);
        let len = volume_len(look, b.apex, qrot(aim, [0.0, 0.0, -1.0]));
        let cover = coverage(vp, b.apex, aim, len * (half * deg).tan(), len);
        if cover <= 0.0 { continue; }
        // Once one does not fit, none dimmer is drawn (a strict brightest-first run): letting a smaller, dimmer cone
        // slip into the space left would make beams pop in and out as the camera moves.
        if full || (spent > 0.0 && spent + cover > budget) { full = true; capped += 1; continue; }
        spent += cover;
        drawn.insert(i);
    }

    let mut cones = Vec::new();
    let mut lines = Vec::new();
    let mut put = |a: [f32; 3], b: [f32; 3], c: [f32; 3]| {
        lines.extend_from_slice(&[a[0], a[1], a[2], c[0], c[1], c[2], 0.9, b[0], b[1], b[2], c[0], c[1], c[2], 0.9]);
    };
    for (i, l) in lights.iter().enumerate() {
        let Some((b, st)) = lit(l, states) else { continue };
        let (aim, half) = aim_of(b, st);
        let p = b.apex;
        let tan_h = (half * deg).tan();
        let reach = |dir: [f32; 3], limit: f32| -> f32 {
            if dir[1] < -1e-4 && p[1] > 0.0 { let t = p[1] / -dir[1]; if t > 0.0 { return t.min(limit); } }
            limit
        };
        let axis = qrot(aim, [0.0, 0.0, -1.0]);

        if look.cones {
            let sel = look.selected.contains(&l.id);
            let k = if sel { 1.0 } else { 0.42 };
            let (r, g, bl) = (st.r as f32, st.g as f32, st.b as f32);
            let peak = r.max(g).max(bl).max(0.001);
            let c = [r / peak * k, g / peak * k, bl / peak * k];
            let axis_t = if reach(axis, MAX_THROW) < MAX_THROW { reach(axis, MAX_THROW) } else { BEAM_LENGTH.min(MAX_THROW) };
            let hit = [p[0] + axis[0] * axis_t, p[1] + axis[1] * axis_t, p[2] + axis[2] * axis_t];
            if sel { put(p, hit, c.map(|x| x * 0.55)); }
            let mut ring = [[0f32; 3]; RING];
            for (r_i, pt) in ring.iter_mut().enumerate() {
                let a2 = r_i as f32 / RING as f32 * std::f32::consts::TAU;
                let dir = qrot(aim, normalize([a2.cos() * tan_h, a2.sin() * tan_h, -1.0]));
                let t = reach(dir, axis_t * FLARE);
                *pt = [p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t];
            }
            for r_i in 0..RING { put(ring[r_i], ring[(r_i + 1) % RING], c); }
            if sel {
                let step = RING as f32 / RAYS as f32;
                for r_i in 0..RAYS { put(p, ring[(r_i as f32 * step).round() as usize % RING], c.map(|x| x * 0.7)); }
            }
        }

        if !drawn.contains(&i) { continue; }
        let len = volume_len(look, p, axis);
        let radius = len * tan_h;
        cones.extend_from_slice(&compose(p, aim, [radius, radius, len]));
        let k = st.intensity as f32;
        cones.extend_from_slice(&[st.r as f32 * k, st.g as f32 * k, st.b as f32 * k, 0.0]);
    }
    Frame { cones, lines, capped, screens: spent }
}

/// A head's aim (its base rotation, panned then tilted) and its beam's half-angle (profileRig.halfAngle: a live zoom
/// channel overrides the fixed lens).
fn aim_of(b: &crate::view3d::BeamFix, st: &Beam) -> ([f32; 4], f32) {
    let deg = std::f32::consts::PI / 180.0;
    let qp = qaxis([0.0, 1.0, 0.0], (st.pan as f32 - b.pan_mid) * deg);
    let qt = qaxis([1.0, 0.0, 0.0], (st.tilt as f32 - b.tilt_mid) * deg);
    let half = match st.zoom { Some(z) if z > 0.0 => (z as f32 / 2.0).max(0.5), _ => b.lens_half };
    (qmul(qmul(b.q, qp), qt), half)
}
/// The volume's length: Rendered runs to the floor along the axis (or RENDERED_THROW), Shaded is BEAM_LENGTH.
fn volume_len(look: &BeamLook, p: [f32; 3], axis: [f32; 3]) -> f32 {
    if look.rendered { if axis[1] < -1e-4 && p[1] > 0.0 { (p[1] / -axis[1]).min(RENDERED_THROW) } else { RENDERED_THROW } } else { BEAM_LENGTH }
}

/// E4b — THE HEADS AS REAL LIGHTS (the editor's MoverLights.tsx): the MAX_SPOTS brightest lit heads, each a three.js
/// SpotLight at its lens, aimed down its beam, angle = the beam's half-angle (capped short of 90°), penumbra 0.4,
/// distance 30 m, decay 1.2, its colour, intensity = dimmer × gain × 14 (gain: the scene's light level, ×6 and at
/// least 1 in Rendered — Simulator3D's lightGain). Packed for the mesh shader: per spot position + range, direction
/// + decay, colour × intensity, cos(outer) + cos(inner); then the count.
pub const MAX_SPOTS: usize = 8;
/// Q1: the half-angle (degrees) whose cone keeps three's intensity — a 40° wash; narrower heads are brighter by the
/// ratio of solid angles, wider ones dimmer.
pub const REF_HALF: f32 = 20.0;
fn flux_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("ARTLUX_VIEW3D_FLUX").map_or(true, |v| v != "0"))
}
/// D2a (plans/engine-d2-many-lights.md): the ENGINE's light budget — how many lit heads light the room, a constant of
/// its own, separate from the editor's MAX_SPOTS (which stays the count with SHADOW MAPS until D3's atlas). D2a-3
/// (owner, 2026-11-28: every head a light; the first MAX_SPOTS, the brightest, shadowed, the rest not, until D3):
/// 1 024 × 112 B (SPOT_FLOATS) in a storage buffer; the clusters keep the per-pixel cost to the spots that reach it.
pub const MAX_LIGHTS: usize = 1024;
/// D5b: 24 — the first 16 as before, then the head's GOBO (its cone-space right axis + its layer, −1 none) and OPTICS
/// (the gobo's angle in radians, the iris's open fraction, the softness as a mip level, the prism's facets).
/// 28: then `ext` — x: how far IN FRONT of the light's point (along its axis) the head's own barrel ends, its lens face
/// (0 with no body: an LED segment, a head the editor sent no body for). The traced shadow ray stops there (spot_shadow),
/// so a head's own barrel never shadows its light: the light's point is the head's PIVOT, inside the barrel, and a deep
/// head (a MAC Viper's barrel reaches 0.33 m) caught every ray in its own lens face under the old fixed 0.3 m stop.
pub const SPOT_FLOATS: usize = 28;
/// D3a-3: also which light each spot is — its index in `lights`, spot by spot (shadow tiles follow a head, not a rank).
/// D5b: `gobo_layer` finds a gobo's layer in the 3D view's array (by `Beam::gobo_id`); `t` (seconds) turns a spinning
/// gobo (`gobo_spin`, turns a second) from its angle.
pub fn spots(lights: &[LightFix], states: &HashMap<String, Beam>, gain: f32, gobo_layer: &dyn Fn(u64) -> Option<u32>, t: f64) -> (Vec<f32>, usize, Vec<usize>) {
    let deg = std::f32::consts::PI / 180.0;
    let mut lit: Vec<(&crate::view3d::BeamFix, &Beam, usize, Option<&crate::view3d::BodyFix>)> = lights.iter().enumerate().filter_map(|(i, l)| {
        let b = l.beam.as_ref()?;
        let st = states.get(&l.id)?;
        (!st.blackout && st.intensity > 0.01).then_some((b, st, i, l.body.as_ref()))
    }).collect();
    lit.sort_by(|a, b| b.1.intensity.partial_cmp(&a.1.intensity).unwrap_or(std::cmp::Ordering::Equal));
    lit.truncate(MAX_LIGHTS);
    let mut out = vec![0f32; MAX_LIGHTS * SPOT_FLOATS];
    if gain <= 0.0 { return (out, 0, Vec::new()); }
    for (k, (b, st, _, body)) in lit.iter().enumerate() {
        let aim = qmul(qmul(b.q, qaxis([0.0, 1.0, 0.0], (st.pan as f32 - b.pan_mid) * deg)), qaxis([1.0, 0.0, 0.0], (st.tilt as f32 - b.tilt_mid) * deg));
        let dir = qrot(aim, [0.0, 0.0, -1.0]);
        let half = match st.zoom { Some(z) if z > 0.0 => (z as f32 / 2.0).max(0.5), _ => b.lens_half };
        // Q1 (plans/engine-q-quality.md): the light is half at the BEAM angle and gone at the FIELD angle (the profile's
        // ratio) — the smoothstep's middle on the beam angle — where three's penumbra 0.4 put the half at 0.8 × the beam
        // angle (a pool a fifth too small, with a wide soft rim). The cone's apex sits behind the lens by the lens's
        // radius over the field's tangent: the beam leaves the lens's whole disc.
        let field = (half * b.field_ratio * deg).min(std::f32::consts::FRAC_PI_2 - 0.02);
        let inner = (2.0 * half * deg - field).max(0.0);
        let back = b.lens_r / field.tan().max(1e-3);
        // Q1 — THE SAME LUMENS, WHATEVER THE ANGLE: a head spreads its light over its cone, so a narrow beam is far more
        // intense than a wash (three gives every SpotLight the same intensity whatever its angle — a 3° beam put out a
        // 177th of a 40° wash's light, and traced per pixel (Q2) its shaft came out a third as bright as the grid's
        // smeared one). Intensity × the reference cone's solid angle over this one's — the reference a 40° wash, so a
        // wash lights as it always did; a 20° spot ×4, a 3° beam ×177. ARTLUX_VIEW3D_FLUX=0: three's flat intensity.
        let flux = if flux_on() { ((1.0 - (REF_HALF * deg).cos()) / (1.0 - (half * deg).cos()).max(1e-7)).clamp(0.05, 600.0) } else { 1.0 };
        let i = st.intensity as f32 * gain * 14.0 * flux;
        let o = k * SPOT_FLOATS;
        out[o..o + 16].copy_from_slice(&[b.apex[0], b.apex[1], b.apex[2], 30.0, dir[0], dir[1], dir[2], 1.2,
            st.r as f32 * i, st.g as f32 * i, st.b as f32 * i, back, field.cos(), inner.cos(), 0.0, 0.0]);
        // D5b — the gobo, seen down the head: its right axis turns with the head (pan / tilt); the image turns by the
        // gobo's angle and its spin; the iris clips it; a frost softens it; a prism repeats it.
        let right = qrot(aim, [1.0, 0.0, 0.0]);
        let layer = st.gobo_id.and_then(gobo_layer).map_or(-1.0, |l| l as f32);
        let turn = (st.gobo_angle.unwrap_or(0.0).to_radians() + st.gobo_spin.unwrap_or(0.0) * std::f64::consts::TAU * t) as f32;
        // Softness: a frost's diffusion as a coarser mip. (Focus is resolved but not drawn: how sharp a gobo lands depends
        // on the throw, which the library does not give — a guessed defocus would blur gobos that are sharp on the real head.)
        let soft = 5.0 * st.frost.unwrap_or(0.0) as f32;
        out[o + 16..o + 24].copy_from_slice(&[right[0], right[1], right[2], layer, turn, st.iris.unwrap_or(1.0) as f32, soft, st.prism.unwrap_or(0.0) as f32]);
        out[o + 24] = body.map_or(0.0, |bd| lens_face(bd, b.q, b.apex, dir));
    }
    let n = lit.len();
    (out, n, lit.iter().map(|l| l.2).collect())
}

/// D6a (plans/engine-d6-led-lights.md) — LED FIXTURES AS LIGHTS: a fixture cut into segments of about LED_SEG metres
/// (at most LED_SEG_MAX a fixture, by pixel count), each one omni light at its pixels' centre, coloured by their average
/// and as bright as their sum; at most LED_LIGHTS a frame, the brightest kept.
pub const LED_SEG: f32 = 0.5;
pub const LED_SEG_MAX: usize = 8;
pub const LED_LIGHTS: usize = 256;
/// One full-white pixel's intensity (the spots' units): a metre of 60-pixel tape a metre from a white wall lights it
/// about mid-grey (radiance 0.5 = 60 · k / π).
pub const LED_PIXEL: f32 = 0.026;
/// The light a segment still gives at the edge of its range (where `range` cuts it off: the clusters' reach).
const LED_FLOOR: f32 = 0.002;

/// How far in front of `apex` (along the beam's unit axis `dir`) the head's barrel ends — MoverBodies' barrel, centred on
/// the head's pivot (the base rotation `q` × head_y up the fixture's local Y from its root; pan and tilt turn about axes
/// through it, so it does not move), its length body.head[2] along the beam. The apex is the pivot for a procedural rig and
/// a GDTF's own lens point otherwise — so measured, not assumed: never negative.
pub(crate) fn lens_face(body: &crate::view3d::BodyFix, q: [f32; 4], apex: [f32; 3], dir: [f32; 3]) -> f32 {
    let up = qrot(q, [0.0, body.head_y, 0.0]);
    let c = [body.root[0] + up[0] - apex[0], body.root[1] + up[1] - apex[1], body.root[2] + up[2] - apex[2]];
    (c[0] * dir[0] + c[1] * dir[1] + c[2] * dir[2] + body.head[2] * 0.5).max(0.0)
}

/// The LED lights of a frame, packed as spots (SPOT_FLOATS each, brightest first): `leds` the fixtures' pixel
/// positions, `color(fixture, pixel)` a pixel's colour (display-encoded bytes), `gain` the scene's LED light strength.
/// A segment is a LINE light: its cone the whole sphere (cos −2 / −1.5), no shadow slot, no gobo; dir its axis and cone.w
/// its half length (view3d's line_light — so a tape lights the floor as a strip, not a row of bulbs).
pub fn led_lights(leds: &[crate::view3d::LedFix], color: &dyn Fn(usize, usize) -> [u8; 3], gain: f32, budget: usize) -> Vec<[f32; SPOT_FLOATS]> {
    if gain <= 0.0 || budget == 0 { return Vec::new(); }
    let lin = |b: u8| (b as f32 / 255.0).powf(2.2);
    let mut out: Vec<(f32, [f32; SPOT_FLOATS])> = Vec::new();
    for (fi, f) in leds.iter().enumerate() {
        let n = f.pos.len() / 3;
        if n == 0 { continue; }
        let p = |i: usize| [f.pos[i * 3], f.pos[i * 3 + 1], f.pos[i * 3 + 2]];
        let len: f32 = (1..n).map(|i| { let (a, b) = (p(i - 1), p(i)); ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt() }).sum();
        let segs = ((len / LED_SEG).ceil() as usize).clamp(1, LED_SEG_MAX).min(n);
        for s in 0..segs {
            let (i0, i1) = (s * n / segs, (s + 1) * n / segs);
            let (mut c, mut rgb) = ([0f32; 3], [0f32; 3]);
            for i in i0..i1 {
                let q = p(i);
                let px = color(fi, i);
                for k in 0..3 { c[k] += q[k]; rgb[k] += lin(px[k]); }
            }
            let m = (i1 - i0) as f32;
            // Its size: half the distance from its first pixel to its last (a light of that radius, not a point).
            let (a, b) = (p(i0), p(i1 - 1));
            let span = ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt();
            // The segment runs to half a pixel pitch beyond its end pixels: its lines meet the next segment's.
            let pitch = if m > 1.0 { span / (m - 1.0) } else { 0.0 };
            let half = ((span + pitch) / 2.0).max(0.05);
            let axis = if span > 1e-4 { [(b[0] - a[0]) / span, (b[1] - a[1]) / span, (b[2] - a[2]) / span] } else { [1.0, 0.0, 0.0] };
            let rgb = rgb.map(|x| x * LED_PIXEL * gain);
            let power = rgb[0] + rgb[1] + rgb[2];
            if power < 1e-4 { continue; }
            let range = (power / 3.0 / LED_FLOOR).sqrt().clamp(0.5, 15.0);
            let mut o = [0f32; SPOT_FLOATS];
            o[..16].copy_from_slice(&[c[0] / m, c[1] / m, c[2] / m, range, axis[0], axis[1], axis[2], 2.0,
                rgb[0], rgb[1], rgb[2], 0.0, -2.0, -1.5, 0.0, half]);
            o[16..24].copy_from_slice(&[1.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0, 0.0]);
            out.push((power, o));
        }
    }
    out.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    out.truncate(budget.min(LED_LIGHTS));
    out.into_iter().map(|x| x.1).collect()
}

/// three's ConeGeometry(1, 1, 28, 1, true), apex moved to the origin and the base sent to −Z (Beams.tsx
/// UNIT_CONE): position + normal per vertex, triangles. Open-ended — a capped cone shows a bright disc in mid-air.
pub fn unit_cone() -> (Vec<f32>, Vec<u32>) {
    const SEG: usize = 28;
    let mut v = Vec::new();
    let mut idx = Vec::new();
    let s = std::f32::consts::FRAC_1_SQRT_2;
    for i in 0..=SEG {
        let a = i as f32 / SEG as f32 * std::f32::consts::TAU;
        let (c, sn) = (a.cos(), a.sin());
        let n = [c * s, sn * s, s];   // outward on r = −z
        v.extend_from_slice(&[0.0, 0.0, 0.0, n[0], n[1], n[2]]);   // apex (one per segment, as three's)
        v.extend_from_slice(&[c, sn, -1.0, n[0], n[1], n[2]]);      // base rim
    }
    for i in 0..SEG as u32 { let (a, b, c) = (i * 2, i * 2 + 1, i * 2 + 3); idx.extend_from_slice(&[a, b, c]); }
    (v, idx)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn light(id: &str, apex: [f32; 3]) -> LightFix {
        LightFix { id: id.into(), pos: apex, beam: Some(crate::view3d::BeamFix { apex, q: [0.0, 0.0, 0.0, 1.0], pan_mid: 0.0, tilt_mid: 0.0, lens_half: 10.0, field_ratio: 1.25, lens_r: 0.0 }), body: None }
    }
    #[test]
    fn led_fixtures_become_segment_lights() {
        use crate::view3d::LedFix;
        // A 2 m bar of 40 pixels → 4 segments; a 10 m run of 200 → 8 (the cap); a single pixel → 1; a dark bar → none.
        let bar = |id: &str, n: usize, len: f32, y: f32| LedFix { id: id.into(), pos: (0..n).flat_map(|i| [i as f32 * len / (n - 1).max(1) as f32, y, 0.0]).collect() };
        let leds = vec![bar("a", 40, 2.0, 1.0), bar("b", 200, 10.0, 2.0), bar("c", 1, 0.0, 3.0), bar("d", 20, 1.0, 4.0)];
        let col = |f: usize, _i: usize| if f == 3 { [0, 0, 0] } else { [255, 0, 0] };
        let l = led_lights(&leds, &col, 1.0, 1000);
        assert_eq!(l.len(), 4 + 8 + 1);
        // Red only, an omni cone, no shadow slot, no gobo; the 25-pixel segments of b are the brightest, first.
        for s in &l { assert!(s[8] > 0.0 && s[9] == 0.0 && s[10] == 0.0); assert_eq!((s[12], s[13], s[14], s[19]), (-2.0, -1.5, 0.0, -1.0)); }
        assert!((l[0][8] - 25.0 * LED_PIXEL).abs() < 1e-5, "{}", l[0][8]);
        // The first segment of a sits at the centre of its first 10 pixels.
        let a0 = l.iter().find(|s| s[1] == 1.0 && s[0] < 0.5).unwrap();
        assert!((a0[0] - 4.5 * 2.0 / 39.0).abs() < 1e-4, "{}", a0[0]);
        // The budget keeps the brightest; the strength scales; 0 is none.
        assert_eq!(led_lights(&leds, &col, 1.0, 3).len(), 3);
        assert!((led_lights(&leds, &col, 2.0, 1)[0][8] - 50.0 * LED_PIXEL).abs() < 1e-5);
        assert!(led_lights(&leds, &col, 0.0, 100).is_empty());
    }
    #[test]
    fn a_head_aimed_down_lands_its_ring_on_the_floor() {
        // Base rotation identity aims −Z; tilt −90° about X turns −Z to −Y (straight down).
        let l = light("a", [0.0, 5.0, 0.0]);
        let st = Beam { intensity: 1.0, r: 1.0, g: 0.0, b: 0.0, pan: 0.0, tilt: -90.0, zoom: None, blackout: false, ..Default::default() };
        let f = build(&[l], &HashMap::from([("a".to_string(), st)]), &BeamLook::default(), None);
        assert_eq!(f.cones.len(), CONE_FLOATS);
        // 32 ring segments, two vertices each.
        assert_eq!(f.lines.len(), RING * 2 * LINE_FLOATS);
        for v in f.lines.chunks_exact(LINE_FLOATS) { assert!(v[1].abs() < 1e-3, "ring point off the floor: {v:?}"); }
        // The ring's radius is 5 · tan 10°.
        let r = (f.lines[0].powi(2) + f.lines[2].powi(2)).sqrt();
        assert!((r - 5.0 * (10f32).to_radians().tan()).abs() < 1e-3, "{r}");
    }
    #[test]
    fn a_dark_head_draws_nothing_and_the_budget_keeps_the_brightest() {
        let mut lights = Vec::new();
        let mut st = HashMap::new();
        for i in 0..60 {
            let id = format!("h{i}");
            lights.push(light(&id, [i as f32, 5.0, 0.0]));
            st.insert(id, Beam { intensity: i as f64 / 60.0, r: 1.0, g: 1.0, b: 1.0, pan: 0.0, tilt: 0.0, zoom: None, blackout: i == 59, ..Default::default() });
        }
        // No view: every lit head (h59 is blacked out, h0 is at 0 — 58 lit).
        let f = build(&lights, &st, &BeamLook { cones: false, ..Default::default() }, None);
        assert_eq!(f.cones.len() / CONE_FLOATS, 58);
        assert_eq!(f.capped, 0);
        assert!(f.lines.is_empty());
        // D4b — through a view where every cone fills the screen exactly once (an identity view-projection: NDC = world
        // x / y; 100 heads at the origin, 60° half-angle — a disc far past the screen, its fan tiling it once): each costs
        // 1 screen, so the 64 brightest are drawn (BEAM_SCREENS) and the other 36 counted.
        let mut lights = Vec::new();
        let mut st = HashMap::new();
        for i in 0..100 {
            let id = format!("w{i}");
            let mut l = light(&id, [0.0, 0.0, 0.0]);
            l.beam.as_mut().unwrap().lens_half = 60.0;
            lights.push(l);
            st.insert(id, Beam { intensity: (i + 1) as f64 / 100.0, r: 1.0, g: 1.0, b: 1.0, pan: 0.0, tilt: 0.0, zoom: None, blackout: false, ..Default::default() });
        }
        let f = build(&lights, &st, &BeamLook { cones: false, ..Default::default() }, Some(&IDENTITY));
        let n = f.cones.len() / CONE_FLOATS;
        assert_eq!(n, BEAM_SCREENS as usize);
        assert!((f.screens - BEAM_SCREENS).abs() < 1e-2, "{}", f.screens);
        assert_eq!(f.capped, 100 - n);
        let min_tint = f.cones.chunks_exact(CONE_FLOATS).map(|c| c[16]).fold(f32::MAX, f32::min);
        assert!((min_tint - (101 - n) as f32 / 100.0).abs() < 1e-6, "{min_tint}");
    }
    const IDENTITY: [f32; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    #[test]
    fn coverage_is_the_cone_s_share_of_the_screen() {
        let id = [0.0, 0.0, 0.0, 1.0];
        // Apex at the centre, a unit disc at its base: the 12-gon's area (3) over the screen's (4).
        assert!((coverage(&IDENTITY, [0.0, 0.0, 0.0], id, 1.0, 1.0) - 0.75).abs() < 1e-4);
        // Wholly off screen: nothing.
        assert_eq!(coverage(&IDENTITY, [5.0, 5.0, 0.0], id, 1.0, 1.0), 0.0);
        // Half on: the disc centred on the right edge — half the 12-gon.
        assert!((coverage(&IDENTITY, [1.0, 0.0, 0.0], id, 0.5, 1.0) - 0.75 * 0.25 / 2.0).abs() < 1e-4);
        // Larger than the screen: the whole screen, never more.
        assert!((coverage(&IDENTITY, [0.0, 0.0, 0.0], id, 10.0, 1.0) - 1.0).abs() < 1e-4);
        // Wholly behind the eye (w < 0 everywhere): nothing is drawn.
        let mut behind = IDENTITY; behind[15] = -1.0;
        assert_eq!(coverage(&behind, [0.0, 0.0, 0.0], id, 1.0, 1.0), 0.0);
        // Half behind: w = −z here, the apex at z = +0.5 (behind), the base at z = −0.5 (in front) — only what is in
        // front of the eye counts, and it is finite.
        let persp = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, -1.0, 0.0, 0.0, 0.0, 0.0];
        let c = coverage(&persp, [0.0, 0.0, 0.5], id, 0.2, 1.0);
        assert!(c > 0.0 && c <= 1.0 + 1e-4, "{c}");
    }
}

#[cfg(test)]
mod spot_tests {
    use super::*;
    #[test]
    fn every_lit_head_becomes_a_light_brightest_first() {
        let mut lights = Vec::new();
        let mut st = HashMap::new();
        for i in 0..10 {
            let id = format!("h{i}");
            lights.push(LightFix { id: id.clone(), pos: [i as f32, 5.0, 0.0], beam: Some(crate::view3d::BeamFix { apex: [i as f32, 5.0, 0.0], q: [0.0, 0.0, 0.0, 1.0], pan_mid: 0.0, tilt_mid: 0.0, lens_half: 10.0, field_ratio: 1.25, lens_r: 0.0 }), body: None });
            st.insert(id, Beam { intensity: (i + 1) as f64 / 10.0, r: 1.0, g: 0.5, b: 0.0, pan: 0.0, tilt: -90.0, zoom: None, blackout: false, ..Default::default() });
        }
        let (v, n, _) = spots(&lights, &st, 6.0, &|_| None, 0.0);
        // D2a-3: all ten, not the editor's 8 — the first MAX_SPOTS of them are the ones with shadow maps.
        assert_eq!(n, 10);
        // The brightest first: h9 at full, intensity = 1 × 6 × 14, its colour, aimed straight down.
        assert_eq!(&v[0..4], &[9.0, 5.0, 0.0, 30.0]);
        assert!((v[5] + 1.0).abs() < 1e-5 && (v[7] - 1.2).abs() < 1e-6);
        // Q1: × the flux ratio — a 10° half-angle against the 40° wash: (1 − cos 20°) / (1 − cos 10°) ≈ 3.97.
        let fx = (1.0 - REF_HALF.to_radians().cos()) / (1.0 - 10f32.to_radians().cos());
        assert!((v[8] - 84.0 * fx).abs() < 1e-2 && (v[9] - 42.0 * fx).abs() < 1e-2 && v[10] == 0.0, "{} {}", v[8], fx);
        // Q1: a 10° half-angle at ratio 1.25 — gone at 12.5°, the smoothstep's middle on 10° (inner 7.5°); no lens, no offset.
        assert!((v[12] - 12.5f32.to_radians().cos()).abs() < 1e-6 && (v[13] - 7.5f32.to_radians().cos()).abs() < 1e-6 && v[11] == 0.0);
        // No gain: no lights.
        assert_eq!(spots(&lights, &st, 0.0, &|_| None, 0.0).1, 0);
    }
    #[test]
    fn past_the_budget_the_brightest_are_kept() {
        let mut lights = Vec::new();
        let mut st = HashMap::new();
        let total = MAX_LIGHTS + 5;
        for i in 0..total {
            let id = format!("h{i}");
            lights.push(LightFix { id: id.clone(), pos: [0.0, 5.0, 0.0], beam: Some(crate::view3d::BeamFix { apex: [i as f32, 5.0, 0.0], q: [0.0, 0.0, 0.0, 1.0], pan_mid: 0.0, tilt_mid: 0.0, lens_half: 10.0, field_ratio: 1.25, lens_r: 0.0 }), body: None });
            st.insert(id, Beam { intensity: 0.5 + i as f64 / (2 * total) as f64, r: 1.0, g: 1.0, b: 1.0, pan: 0.0, tilt: -90.0, zoom: None, blackout: false, ..Default::default() });
        }
        let (v, n, _) = spots(&lights, &st, 1.0, &|_| None, 0.0);
        assert_eq!(n, MAX_LIGHTS);
        assert_eq!(v.len(), MAX_LIGHTS * SPOT_FLOATS);
        // Brightest first (the last head), the dimmest kept is head 5 — heads 0..4 fall outside the budget.
        assert_eq!(v[0], (total - 1) as f32);
        assert_eq!(v[(MAX_LIGHTS - 1) * SPOT_FLOATS], 5.0);
    }

    /// The lens face: a barrel 0.65 m long centred on the pivot, the apex AT the pivot — the face 0.325 m out along the
    /// beam whichever way it points; an apex already at the face (a GDTF lens) — 0; no body — 0 (ext.x).
    #[test]
    fn lens_face_is_the_barrel_front() {
        let body = crate::view3d::BodyFix { root: [1.0, 2.0, 3.0], base: [0.4, 0.15, 0.3], yoke: [0.4, 0.3, 0.1], head: [0.14, 0.14, 0.65], yoke_y: 0.2, head_y: 0.3 };
        let q = [0.0, 0.0, 0.0, 1.0];
        let pivot = [1.0, 2.3, 3.0];
        for dir in [[0.0, -1.0, 0.0], [0.0, 0.0, -1.0], [0.6, -0.8, 0.0]] {
            assert!((lens_face(&body, q, pivot, dir) - 0.325).abs() < 1e-5, "{dir:?}");
        }
        assert!(lens_face(&body, q, [1.0, 2.3 - 0.325, 3.0], [0.0, -1.0, 0.0]).abs() < 1e-5);
        let mut lights = vec![LightFix { id: "h".into(), pos: pivot, beam: Some(crate::view3d::BeamFix { apex: pivot, q, pan_mid: 0.0, tilt_mid: 0.0, lens_half: 10.0, field_ratio: 1.25, lens_r: 0.05 }), body: Some(body) }];
        let mut st = HashMap::new();
        st.insert("h".to_string(), Beam { intensity: 1.0, r: 1.0, g: 1.0, b: 1.0, pan: 0.0, tilt: -90.0, zoom: None, blackout: false, ..Default::default() });
        let (v, n, _) = spots(&lights, &st, 1.0, &|_| None, 0.0);
        assert_eq!(n, 1);
        assert!((v[24] - 0.325).abs() < 1e-4, "ext.x {}", v[24]);
        lights[0].body = None;
        assert_eq!(spots(&lights, &st, 1.0, &|_| None, 0.0).0[24], 0.0);
    }
}
