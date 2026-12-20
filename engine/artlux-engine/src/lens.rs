//! VP — THE LENS MODEL (plans/virtual-production.md §4.1): what a real cine lens does to the picture, as a function of
//! where its zoom and focus rings sit, so the inner frustum the engine renders matches the plate the camera films.
//!
//! The model is OpenTrackIO's (and OpenCV's): a focal length in mm, a principal point, Brown–Conrady distortion
//! (k1 k2 k3 radial, p1 p2 tangential) and an entrance-pupil offset — all SAMPLED on a (zoom, focus) grid and
//! interpolated between the samples. A prime is a one-row grid (focus only); a fixed-focus prime is one sample.
//!
//! Pure std on purpose: no serde, no glam. The HOST (TypeScript) converts every source the plan lists — OpenTrackIO
//! JSON, Unreal `.ulens`, Mo-Sys/Stype CSVs, our own ChArUco solve — into this one shape before it reaches the
//! engine, so the parsers live where JSON is free and this file stays testable with a bare `rustc --test`.
//!
//! Conventions, fixed here once:
//!   - zoom / focus in a sample are NORMALISED 0..1 (the raw encoder range is the profile's, `normalise` maps it).
//!   - the principal point (cx, cy) is in normalised IMAGE coordinates: origin top-left, +y DOWN, 0.5 = centre —
//!     OpenCV's cx/width, cy/height, which is what every solver hands back.
//!   - distortion acts on the pinhole's normalised coordinates (x = X/Z, y = Y/Z, +y down as OpenCV), not on pixels.

/// One calibrated stop of the lens. `zoom` / `focus` are where on the 0..1 encoder range it was measured.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct LensSample {
    pub zoom: f64,
    pub focus: f64,
    /// Effective focal length, mm (OpenCV's fx × pixel pitch — the pinhole's, not the barrel's engraving).
    pub focal_mm: f64,
    /// Principal point, normalised image coordinates (0.5, 0.5 = optical axis through the sensor centre).
    pub cx: f64,
    pub cy: f64,
    /// Brown–Conrady radial k1 k2 k3.
    pub k: [f64; 3],
    /// Brown–Conrady tangential p1 p2.
    pub p: [f64; 2],
    /// Entrance pupil along the optical axis, mm forward of the tracked point (the "nodal" offset that moves with zoom).
    pub entrance_pupil_mm: f64,
    /// The distance this focus stop is sharp at, metres. `f64::INFINITY` is a valid value (the infinity mark).
    pub focus_distance_m: f64,
}

impl LensSample {
    /// A distortion-free lens of `focal_mm`, centred, at infinity — what an empty profile falls back to.
    pub fn ideal(focal_mm: f64) -> Self {
        LensSample { zoom: 0.0, focus: 0.0, focal_mm, cx: 0.5, cy: 0.5, k: [0.0; 3], p: [0.0; 2], entrance_pupil_mm: 0.0, focus_distance_m: f64::INFINITY }
    }

    /// Brown–Conrady forward model (OpenCV's `projectPoints` order): ideal pinhole point → where the lens puts it.
    pub fn distort(&self, x: f64, y: f64) -> (f64, f64) {
        let [k1, k2, k3] = self.k;
        let [p1, p2] = self.p;
        let r2 = x * x + y * y;
        let radial = 1.0 + r2 * (k1 + r2 * (k2 + r2 * k3));
        (x * radial + 2.0 * p1 * x * y + p2 * (r2 + 2.0 * x * x), y * radial + p1 * (r2 + 2.0 * y * y) + 2.0 * p2 * x * y)
    }

    /// The inverse of `distort`: where the ideal pinhole point was, given where the lens put it. No closed form exists,
    /// so this is NEWTON's method on the 2×2 Jacobian, not OpenCV's fixed-point iteration: the fixed point converges
    /// linearly and visibly drifts at the corners of a wide zoom with strong barrel (k1 ≈ −0.3) inside ten steps;
    /// Newton is quadratic and lands at 1e-12 in three or four. ≤ 10 iterations, stops when the step is under 1e-9.
    /// Returns the best estimate even if it did not converge (a point outside the lens's monotonic range has no
    /// inverse; the caller sees a plausible point rather than a NaN that would poison a whole LUT).
    pub fn undistort(&self, xd: f64, yd: f64) -> (f64, f64) {
        let [k1, k2, k3] = self.k;
        let [p1, p2] = self.p;
        let (mut x, mut y) = (xd, yd);
        for _ in 0..10 {
            let (fx, fy) = self.distort(x, y);
            let (ex, ey) = (fx - xd, fy - yd);
            if ex == 0.0 && ey == 0.0 {
                break;
            }
            let r2 = x * x + y * y;
            let radial = 1.0 + r2 * (k1 + r2 * (k2 + r2 * k3));
            // d(radial)/d(r2), then the chain rule through r2 = x² + y².
            let dr = k1 + r2 * (2.0 * k2 + 3.0 * k3 * r2);
            let j00 = radial + 2.0 * x * x * dr + 2.0 * p1 * y + 6.0 * p2 * x;
            let j01 = 2.0 * x * y * dr + 2.0 * p1 * x + 2.0 * p2 * y;
            let j10 = 2.0 * x * y * dr + 2.0 * p1 * x + 2.0 * p2 * y;
            let j11 = radial + 2.0 * y * y * dr + 6.0 * p1 * y + 2.0 * p2 * x;
            let det = j00 * j11 - j01 * j10;
            if det.abs() < 1e-15 {
                break; // a fold in the mapping: no better step exists
            }
            let sx = (j11 * ex - j01 * ey) / det;
            let sy = (-j10 * ex + j00 * ey) / det;
            x -= sx;
            y -= sy;
            // The tolerance is on the STEP — the error in the undistorted point, the quantity the caller uses — not on
            // the residual in distorted space, which understates it by the lens's local magnification (< 1 at the
            // corners of barrel). A Newton step that small leaves an error quadratically smaller still.
            if sx.abs() < 1e-9 && sy.abs() < 1e-9 {
                break;
            }
        }
        (x, y)
    }
}

/// A calibrated lens: samples on an IRREGULAR (zoom, focus) grid plus the raw encoder ranges they were normalised
/// against. Irregular because real calibration is: an operator steps the zoom to a handful of marks and, at each,
/// solves as many focus distances as the scene allowed — the rows need not share focus values or counts.
#[derive(Clone, Debug, Default)]
pub struct LensProfile {
    pub samples: Vec<LensSample>,
    /// Raw encoder value at normalised 0 and 1 (FreeD's 24-bit counts, say). Either order: a ring whose count FALLS
    /// toward tele is just a range given high-to-low.
    pub zoom_raw: (f64, f64),
    pub focus_raw: (f64, f64),
}

/// Two zoom values closer than this are the same ROW. Samples come from solves typed into JSON, so 0.25 and
/// 0.2500000001 must not become two rows with a zero-width cell between them.
const ROW_EPS: f64 = 1e-9;

impl LensProfile {
    /// Raw encoder readings → normalised (z, f), each clamped to 0..1 (an encoder overshooting its calibrated end stop
    /// must not extrapolate the lens).
    pub fn normalise(&self, raw_zoom: f64, raw_focus: f64) -> (f64, f64) {
        (norm(raw_zoom, self.zoom_raw), norm(raw_focus, self.focus_raw))
    }

    /// The lens at normalised (z, f): bilinear over the irregular grid. Within each of the two zoom rows bracketing z,
    /// interpolate along focus (each row with its own focus stops); then between the two rows along zoom. Outside the
    /// grid it CLAMPS to the edge — a lens is never extrapolated past what was measured.
    /// Degenerate grids fall out of the same code: one row (a prime) never interpolates zoom, a row of one sample (a
    /// zoom with one focus stop, or one column overall) never interpolates focus, one sample is returned as is.
    pub fn at(&self, z: f64, f: f64) -> LensSample {
        if self.samples.is_empty() {
            // An empty profile is the host's bug, not a reason to panic the render: a 35 mm ideal lens is a sane frame.
            return LensSample::ideal(35.0);
        }
        // The distinct zoom rows, sorted. Profiles are tens of samples; rebuilding this per call (once per tracked
        // camera per frame) is cheaper than keeping a cache coherent with a pub Vec the host may edit.
        let mut zs: Vec<f64> = self.samples.iter().map(|s| s.zoom).filter(|v| v.is_finite()).collect();
        zs.sort_by(|a, b| a.partial_cmp(b).unwrap());
        zs.dedup_by(|a, b| (*a - *b).abs() <= ROW_EPS);
        if zs.is_empty() {
            return LensSample::ideal(35.0);
        }
        let z = if z.is_finite() { z.clamp(zs[0], zs[zs.len() - 1]) } else { zs[0] };
        let f = if f.is_finite() { f } else { 0.0 };
        // First row whose zoom is ≥ z; the bracket is (i-1, i), or one row exactly.
        let i = zs.iter().position(|&r| r >= z - ROW_EPS).unwrap_or(zs.len() - 1);
        if i == 0 || (zs[i] - z).abs() <= ROW_EPS {
            let mut s = self.row_at(zs[i], f);
            s.zoom = z;
            return s;
        }
        let (z0, z1) = (zs[i - 1], zs[i]);
        let t = (z - z0) / (z1 - z0);
        let mut s = mix(&self.row_at(z0, f), &self.row_at(z1, f), t);
        s.zoom = z;
        s
    }

    /// One zoom row, interpolated along focus (clamped to the row's own focus extent).
    fn row_at(&self, zoom: f64, f: f64) -> LensSample {
        let mut row: Vec<&LensSample> = self.samples.iter().filter(|s| (s.zoom - zoom).abs() <= ROW_EPS).collect();
        row.sort_by(|a, b| a.focus.partial_cmp(&b.focus).unwrap_or(std::cmp::Ordering::Equal));
        let f = f.clamp(row[0].focus, row[row.len() - 1].focus);
        let j = row.iter().position(|s| s.focus >= f).unwrap_or(row.len() - 1);
        if j == 0 || row[j].focus == f {
            let mut s = *row[j];
            s.focus = f;
            return s;
        }
        let (a, b) = (row[j - 1], row[j]);
        let mut s = mix(a, b, (f - a.focus) / (b.focus - a.focus));
        s.focus = f;
        s
    }
}

fn norm(raw: f64, (lo, hi): (f64, f64)) -> f64 {
    if !raw.is_finite() || hi == lo {
        return 0.0;
    }
    ((raw - lo) / (hi - lo)).clamp(0.0, 1.0)
}

/// Interpolate two samples at t ∈ 0..1, each quantity in the space where it is closest to LINEAR across a cell:
///   - FOCAL LENGTH in LOG space (geometric). The choice matters at the wide end: between an 18 mm and an 80 mm stop,
///     linear f says 49 mm, linear 1/f (i.e. linear tan(FOV/2) — "interpolate the field of view") says 29 mm, log says
///     38 mm. Log is the one that does not take sides: log f and log(1/f) = log tan-scale differ only by sign, so it
///     interpolates focal length and image scale identically, and zoom groups are built so the ring turns through
///     roughly equal zoom RATIOS (a log-focal encoder). Exact at the nodes either way; the grid's density bounds the
///     error in between, and log is the guess that needs the fewest stops to stay sub-pixel.
///   - FOCUS DISTANCE in DIOPTRES (1/m): focus rings are cut so equal turns are roughly equal dioptre steps, and it
///     makes infinity an ordinary endpoint (0 D) instead of a NaN.
///   - principal point, k, p, entrance pupil: LINEARLY — they are small, smooth corrections whose solves are noisier
///     than any curvature a non-linear space could model.
fn mix(a: &LensSample, b: &LensSample, t: f64) -> LensSample {
    let l = |x: f64, y: f64| x + (y - x) * t;
    let focal = if a.focal_mm > 0.0 && b.focal_mm > 0.0 { (a.focal_mm.ln() + (b.focal_mm.ln() - a.focal_mm.ln()) * t).exp() } else { l(a.focal_mm, b.focal_mm) };
    let dio = |d: f64| if d.is_infinite() || d <= 0.0 { 0.0 } else { 1.0 / d };
    let dd = l(dio(a.focus_distance_m), dio(b.focus_distance_m));
    LensSample {
        zoom: l(a.zoom, b.zoom),
        focus: l(a.focus, b.focus),
        focal_mm: focal,
        cx: l(a.cx, b.cx),
        cy: l(a.cy, b.cy),
        k: [l(a.k[0], b.k[0]), l(a.k[1], b.k[1]), l(a.k[2], b.k[2])],
        p: [l(a.p[0], b.p[0]), l(a.p[1], b.p[1])],
        entrance_pupil_mm: l(a.entrance_pupil_mm, b.entrance_pupil_mm),
        focus_distance_m: if dd <= 0.0 { f64::INFINITY } else { 1.0 / dd },
    }
}

/// Vertical field of view, degrees, of the PINHOLE (undistorted) image — the symmetric figure a DP quotes. With an
/// off-centre principal point the two half-angles differ; `projection` honours that, this does not.
pub fn fov_y_deg(s: &LensSample, sensor_h_mm: f64) -> f64 {
    2.0 * (sensor_h_mm / (2.0 * s.focal_mm)).atan().to_degrees()
}

/// Horizontal field of view, degrees (see `fov_y_deg`).
pub fn fov_x_deg(s: &LensSample, sensor_w_mm: f64) -> f64 {
    2.0 * (sensor_w_mm / (2.0 * s.focal_mm)).atan().to_degrees()
}

/// The ASYMMETRIC (off-axis) perspective matrix of this lens's pinhole on a sensor of `sensor_w_mm × sensor_h_mm`.
///
/// Convention (the engine's, wgpu's): RIGHT-HANDED view space — camera at the origin looking down −Z, +Y up, +X right;
/// clip space with depth 0..1 (near → 0, far → 1), NDC +Y up; COLUMN-MAJOR, `m[col][row]`, so `m[3]` is the
/// translation column and the matrix uploads to WGSL `mat4x4<f32>` as is. Square pixels are assumed (fx/fy follow
/// from one focal length and the sensor's own aspect).
///
/// The principal point shifts the frustum, it does not rotate it: a point on the optical axis (0, 0, −d) lands at
/// NDC (2cx − 1, 1 − 2cy) — right of centre for cx > 0.5, and BELOW centre for cy > 0.5 because cy is measured
/// downward like an image row. Distortion is NOT in here: the engine renders the pinhole with overscan and bends it
/// in a post pass (plan §4.3).
pub fn projection(s: &LensSample, sensor_w_mm: f64, sensor_h_mm: f64, near: f64, far: f64) -> [[f64; 4]; 4] {
    let sx = 2.0 * s.focal_mm / sensor_w_mm;
    let sy = 2.0 * s.focal_mm / sensor_h_mm;
    // With w_clip = −z: x_ndc = sx·X/(−z) + (2cx − 1)  ⇒  x_clip = sx·X + (1 − 2cx)·z; likewise for y with the sign
    // flipped because image rows run down and NDC runs up.
    let ox = 1.0 - 2.0 * s.cx;
    let oy = 2.0 * s.cy - 1.0;
    let a = far / (near - far);
    let b = near * far / (near - far);
    [[sx, 0.0, 0.0, 0.0], [0.0, sy, 0.0, 0.0], [ox, oy, a, -1.0], [0.0, 0.0, b, 0.0]]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(zoom: f64, focus: f64, focal_mm: f64) -> LensSample {
        LensSample { zoom, focus, focal_mm, cx: 0.5 + zoom * 0.01, cy: 0.5 - focus * 0.01, k: [-0.1 * (1.0 - zoom), 0.02, 0.0], p: [0.0, 0.0], entrance_pupil_mm: 100.0 * zoom + 10.0 * focus, focus_distance_m: 1.0 / (0.01 + focus) }
    }

    /// An irregular zoom: 3 rows with 2, 3 and 1 focus stops.
    fn zoom_lens() -> LensProfile {
        LensProfile {
            samples: vec![s(0.5, 0.0, 35.0), s(0.0, 1.0, 18.5), s(0.0, 0.0, 18.0), s(0.5, 0.5, 35.5), s(0.5, 1.0, 36.0), s(1.0, 0.3, 80.0)],
            zoom_raw: (0.0, 65535.0),
            focus_raw: (65535.0, 0.0),
        }
    }

    fn close(a: f64, b: f64, tol: f64) -> bool {
        (a - b).abs() <= tol
    }

    #[test]
    fn exact_at_every_node() {
        let p = zoom_lens();
        for n in &p.samples {
            let r = p.at(n.zoom, n.focus);
            assert!(close(r.focal_mm, n.focal_mm, 1e-12), "{n:?} → {r:?}");
            assert!(close(r.cx, n.cx, 1e-12) && close(r.cy, n.cy, 1e-12) && close(r.k[0], n.k[0], 1e-12));
            assert!(close(r.entrance_pupil_mm, n.entrance_pupil_mm, 1e-12));
            assert!(close(r.focus_distance_m, n.focus_distance_m, 1e-9));
        }
    }

    #[test]
    fn midpoints() {
        let p = zoom_lens();
        // Along focus in the wide row: focal geometric, pupil linear.
        let r = p.at(0.0, 0.5);
        assert!(close(r.focal_mm, (18.0f64 * 18.5).sqrt(), 1e-12));
        assert!(close(r.entrance_pupil_mm, 5.0, 1e-12));
        // Between rows 0.0 and 0.5 at focus 0: geometric 18 ↔ 35.
        let r = p.at(0.25, 0.0);
        assert!(close(r.focal_mm, (18.0f64 * 35.0).sqrt(), 1e-12));
        assert!(close(r.entrance_pupil_mm, 25.0, 1e-12));
        // A cell whose two rows have different focus stops: row 0.5 at f=0.75 → between 35.5 and 36; row 1.0 is one
        // sample (80) whatever the focus.
        let r = p.at(0.75, 0.75);
        let row05 = (35.5f64.ln() * 0.5 + 36.0f64.ln() * 0.5).exp();
        assert!(close(r.focal_mm, (row05.ln() * 0.5 + 80.0f64.ln() * 0.5).exp(), 1e-12));
        // Focus distance mixes in dioptres: 1/(0.01) m and 1/(1.01) m → midpoint 0.51 D.
        let r = p.at(0.0, 0.5);
        assert!(close(r.focus_distance_m, 1.0 / 0.51, 1e-9));
    }

    #[test]
    fn clamps_outside_the_grid() {
        let p = zoom_lens();
        assert_eq!(p.at(-3.0, -1.0).focal_mm, 18.0);
        assert_eq!(p.at(7.0, 9.0).focal_mm, 80.0);
        assert_eq!(p.at(f64::NAN, 0.0).focal_mm, 18.0);
        assert_eq!(p.normalise(-10.0, 70000.0), (0.0, 0.0));
        assert_eq!(p.normalise(65535.0, 0.0), (1.0, 1.0)); // focus range given high→low
        assert!(close(p.normalise(16383.75, 49151.25).0, 0.25, 1e-12));
    }

    #[test]
    fn single_sample_and_single_row() {
        let one = LensProfile { samples: vec![s(0.0, 0.0, 50.0)], zoom_raw: (0.0, 1.0), focus_raw: (0.0, 1.0) };
        assert_eq!(one.at(0.7, 0.2).focal_mm, 50.0);
        // A prime: one zoom row, focus breathing 50 → 51.
        let prime = LensProfile { samples: vec![s(0.0, 1.0, 51.0), s(0.0, 0.0, 50.0)], zoom_raw: (0.0, 1.0), focus_raw: (0.0, 1.0) };
        assert!(close(prime.at(0.9, 0.5).focal_mm, (50.0f64 * 51.0).sqrt(), 1e-12));
        assert_eq!(prime.at(0.9, 2.0).focal_mm, 51.0);
        // One column: a zoom solved at one focus stop per row.
        let col = LensProfile { samples: vec![s(1.0, 0.4, 100.0), s(0.0, 0.4, 25.0)], zoom_raw: (0.0, 1.0), focus_raw: (0.0, 1.0) };
        assert!(close(col.at(0.5, 0.9).focal_mm, 50.0, 1e-12));
        // Empty: the ideal fallback, no panic.
        assert_eq!(LensProfile::default().at(0.5, 0.5).focal_mm, 35.0);
    }

    #[test]
    fn fov_super35_35mm() {
        // Super35 open gate 24.89 × 18.66 behind a 35 mm: 2·atan(12.445/35), 2·atan(9.33/35).
        let l = LensSample::ideal(35.0);
        assert!(close(fov_x_deg(&l, 24.89), 39.1471, 1e-3), "{}", fov_x_deg(&l, 24.89));
        assert!(close(fov_y_deg(&l, 18.66), 29.8536, 1e-3), "{}", fov_y_deg(&l, 18.66));
    }

    fn apply(m: &[[f64; 4]; 4], p: [f64; 3]) -> [f64; 3] {
        let v = [p[0], p[1], p[2], 1.0];
        let mut c = [0.0; 4];
        for col in 0..4 {
            for row in 0..4 {
                c[row] += m[col][row] * v[col];
            }
        }
        [c[0] / c[3], c[1] / c[3], c[2] / c[3]]
    }

    #[test]
    fn projection_maps_points() {
        let mut l = LensSample::ideal(35.0);
        let (w, h, n, f) = (24.89, 18.66, 0.1, 100.0);
        // Centred: a point at the right edge of the field (X/(-z) = w/2f) lands at NDC x = 1; depth near → 0, far → 1.
        let m = projection(&l, w, h, n, f);
        let ndc = apply(&m, [5.0 * (w / 2.0) / 35.0, 5.0 * (h / 2.0) / 35.0, -5.0]);
        assert!(close(ndc[0], 1.0, 1e-12) && close(ndc[1], 1.0, 1e-12));
        assert!(close(apply(&m, [0.0, 0.0, -n])[2], 0.0, 1e-12) && close(apply(&m, [0.0, 0.0, -f])[2], 1.0, 1e-12));
        // Off-centre principal point: cx 0.55 (right), cy 0.45 (up — image rows run down). The axis lands at
        // (0.1, 0.1); and the pixel at image (u, v) = (0.8, 0.3) is the ray ((u−cx)·w/f, −(v−cy)·h/f, −1).
        l.cx = 0.55;
        l.cy = 0.45;
        let m = projection(&l, w, h, n, f);
        let a = apply(&m, [0.0, 0.0, -3.0]);
        assert!(close(a[0], 0.1, 1e-12) && close(a[1], 0.1, 1e-12));
        let (u, v, d) = (0.8, 0.3, 7.0);
        let p = [(u - l.cx) * w / 35.0 * d, -(v - l.cy) * h / 35.0 * d, -d];
        let q = apply(&m, p);
        assert!(close(q[0], 2.0 * u - 1.0, 1e-12) && close(q[1], 1.0 - 2.0 * v, 1e-12), "{q:?}");
    }

    #[test]
    fn distortion_round_trip() {
        let mut l = LensSample::ideal(18.0);
        l.k = [-0.28, 0.09, -0.012];
        l.p = [0.0012, -0.0007];
        let mut worst: f64 = 0.0;
        for i in 0..=40 {
            for j in 0..=30 {
                let (x, y) = (-0.7 + 1.4 * i as f64 / 40.0, -0.5 + 1.0 * j as f64 / 30.0);
                let (xd, yd) = l.distort(x, y);
                let (xu, yu) = l.undistort(xd, yd);
                worst = worst.max((xu - x).abs()).max((yu - y).abs());
            }
        }
        assert!(worst < 1e-9, "worst {worst}");
        // No distortion: identity both ways.
        let i = LensSample::ideal(35.0);
        assert_eq!(i.distort(0.3, -0.2), (0.3, -0.2));
        assert_eq!(i.undistort(0.3, -0.2), (0.3, -0.2));
    }
}
