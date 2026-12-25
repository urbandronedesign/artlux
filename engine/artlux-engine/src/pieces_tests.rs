//! The tests of pieces.rs. Those that draw share ONE device and are run alone, because the pictures' mips keep a pipeline
//! per device (comp.rs tests say why): `cargo test --release -- --ignored pieces::` (add `--nocapture` for the times).
use super::*;
use std::sync::MutexGuard;

const ALL: [&str; 4] = ["red", "white", "black", "card"];
fn known(s: &str) -> bool { ALL.contains(&s) }
fn why(r: &Reading) -> HashMap<String, String> { r.why.iter().map(|(k, v)| (k.clone(), v.as_str().unwrap().to_string())).collect() }
fn ids(r: &Reading) -> Vec<&str> { r.pieces.iter().flatten().map(|p| p.id.as_str()).collect() }
fn one(p: Value) -> Reading { read(&json!({ "pieces": [{ "id": "back", "surfaceId": "red" }, p, { "id": "front", "surfaceId": "card" }] }), true, &known).unwrap() }

// -- reading (no card needed) --

#[test]
fn without_the_new_fields_nothing_is_read() {
    let show = json!({ "id": "s", "surfaceId": "red", "output": { "gamma": 1.2, "projMask": { "polys": [[[0.6, 0.6], [0.9, 0.6], [0.9, 0.9]]] } } });
    // ArtLux Show sends its mask, and its own window draws none: without the host's word it is not read.
    assert!(read(&show, false, &known).is_none());
    assert!(read(&show, true, &known).unwrap().mask.is_some());
    for p in [json!({ "output": {} }), json!({ "output": { "projMask": null }, "pieces": null }), json!({})] { assert!(read(&p, true, &known).is_none(), "{p}"); }
}

#[test]
fn defaults_and_an_empty_list() {
    let r = read(&json!({ "pieces": [{ "id": "a", "surfaceId": "red" }] }), true, &known).unwrap();
    let p = &r.pieces.as_ref().unwrap()[0];
    let d = Opts::from_json(&json!({}), 1.0, 4);
    assert!(p.plain() && r.why.is_empty());
    assert_eq!((p.pin, &p.bezier, p.soft, p.blend_gamma), (d.pin, &d.bezier, d.soft, d.blend_gamma));
    let r = read(&json!({ "pieces": [] }), true, &known).unwrap();
    assert_eq!(answer(7, "wall", &r), json!({ "type": "pieces", "rev": 7, "id": "wall", "drawn": [], "why": {} }));
}

#[test]
fn what_is_wrong_is_left_out_and_said() {
    let bad = |p: Value, word: &str| {
        let r = one(p.clone());
        assert_eq!(ids(&r), ["back", "front"], "{p}");
        let w = why(&r);
        assert!(w.len() == 1 && w["x"].contains(word), "{p}: {w:?}");
    };
    let with = |k: &str, v: Value| { let mut p = json!({ "id": "x", "surfaceId": "white" }); p[k] = v; p };
    bad(json!({ "id": "x", "surfaceId": "gone" }), "its surface is not in the document");
    bad(json!({ "id": "x" }), "its surface is not in the document");
    // JSON has no NaN: a host's comes as null.
    for (k, v) in [("cornerPin", json!({ "tl": [null, 0.1] })), ("cornerPin", json!({ "br": [1e300, 0.1] })), ("cornerPin", json!({ "br": "here" })), ("opacity", json!(null)),
                   ("softEdge", json!({ "left": null })), ("softEdge", json!({ "gamma": "2" })), ("crop", json!([0, 0, null, 1])), ("mask", json!({ "polys": [[[0, 0], [1, 0], [1, null]]] })),
                   ("warp", json!({ "points": (0..16).map(|i| if i == 3 { json!([null, 0]) } else { json!([0, 0]) }).collect::<Vec<_>>() }))] { bad(with(k, v), "not a number"); }
    bad(with("warp", json!({ "points": vec![json!([0, 0]); 15] })), "16 points");
    bad(with("warp", json!({})), "16 points");
    bad(with("crop", json!([0, 0, 0, 1])), "empty");
    bad(with("crop", json!([0.5, 0, 0.6, 1])), "outside");
    bad(with("crop", json!([-0.1, 0, 0.6, 1])), "outside");
    // Twice: the first one stays.
    let r = read(&json!({ "pieces": [{ "id": "x", "surfaceId": "red" }, { "id": "x", "surfaceId": "white" }] }), true, &known).unwrap();
    assert!(r.pieces.as_ref().unwrap().len() == 1 && r.pieces.as_ref().unwrap()[0].surface == "red" && why(&r)["x"].contains("same name"));
    // Corners crossed, or all on one spot, or no curve: as today, no word.
    for (k, v) in [("cornerPin", json!({ "tl": [1, 0], "tr": [0, 0], "br": [1, 1], "bl": [0, 1] })), ("cornerPin", json!({ "tl": [0.5, 0.5], "tr": [0.5, 0.5], "br": [0.5, 0.5], "bl": [0.5, 0.5] })),
                   ("warp", json!(null)), ("mask", json!(null)), ("crop", json!([0.4, 0, 0.6000000001, 1])), ("opacity", json!(3))] {
        let r = one(with(k, v)); assert!(ids(&r).len() == 3 && r.why.is_empty(), "{k}: {:?}", r.why);
    }
}

#[test]
fn more_than_sixteen_the_ones_in_front_stay() {
    let r = read(&json!({ "pieces": (0..19).map(|i| json!({ "id": format!("p{i}"), "surfaceId": "red" })).collect::<Vec<_>>() }), true, &known).unwrap();
    assert_eq!(ids(&r), (3..19).map(|i| format!("p{i}")).collect::<Vec<_>>());
    let mut w: Vec<String> = why(&r).into_keys().collect(); w.sort(); assert_eq!(w, ["p0", "p1", "p2"]);
}

#[test]
fn a_calibration_file_with_several_pieces_is_said() {
    let r = read(&json!({ "baked": { "key": "k" }, "pieces": [{ "id": "a", "surfaceId": "red" }] }), true, &known).unwrap();
    assert!(ids(&r) == ["a"] && why(&r)[""].contains("calibration file"));
}

#[test]
fn a_mask_too_large_is_not_used_and_the_piece_stays() {
    let tri = json!([[0, 0], [1, 0], [1, 1]]);
    for (m, word) in [(json!({ "polys": vec![tri.clone(); 33] }), "33 shapes"), (json!({ "polys": [vec![json!([0, 0]); 257]] }), "257 points")] {
        let r = one(json!({ "id": "x", "surfaceId": "white", "mask": m }));
        assert!(ids(&r).len() == 3 && r.pieces.as_ref().unwrap()[1].mask.is_none() && why(&r)["x"].contains(word));
        let r = read(&json!({ "output": { "projMask": m } }), true, &known).unwrap();
        assert!(r.pieces.is_none() && r.mask.is_none() && why(&r)["mask"].contains(word));
        assert_eq!(answer(1, "w", &r)["drawn"], json!([]));
    }
    assert!(one(json!({ "id": "x", "surfaceId": "white", "mask": { "polys": vec![tri; 32] } })).why.is_empty());
    // No shape that counts: no mask, also with `keep`.
    for m in [json!({ "polys": [], "keep": true }), json!({ "polys": [[[0, 0], [1, 1]]], "keep": true }), json!({ "keep": true })] {
        assert!(one(json!({ "id": "x", "surfaceId": "white", "mask": m })).pieces.unwrap()[1].plain());
    }
}

#[test]
fn a_mask_is_exact_even_odd_and_one_area() {
    let m = |polys: Vec<Vec<[f64; 2]>>, keep| coverage(&Mask { polys, keep }, 16, 8);
    // Half of column 4 and half of row 2.
    let v = m(vec![vec![[4.5 / 16.0, 2.5 / 8.0], [12.0 / 16.0, 2.5 / 8.0], [12.0 / 16.0, 6.0 / 8.0], [4.5 / 16.0, 6.0 / 8.0]]], true);
    assert_eq!((v[3 * 16 + 3], v[3 * 16 + 4], v[3 * 16 + 5], v[2 * 16 + 5], v[2 * 16 + 4], v[3 * 16 + 11], v[3 * 16 + 12], v[6 * 16 + 5]), (0, 128, 255, 128, 64, 255, 0, 0));
    // Two that touch, in the middle of a pixel: no seam. And one inside the other: still lit.
    let sq = |a: f64, b: f64| vec![[a, 0.0], [b, 0.0], [b, 1.0], [a, 1.0]];
    assert!(m(vec![sq(0.0, 0.47), sq(0.47, 1.0)], true).iter().all(|&x| x == 255));
    assert!(m(vec![sq(0.0, 1.0), sq(0.2, 0.7)], true).iter().all(|&x| x == 255));
    // One that crosses itself: a square run through twice is outside again.
    let twice = [sq(0.0, 1.0), sq(0.0, 1.0)].concat();
    assert!(m(vec![twice], true).iter().all(|&x| x == 0));
    // Dark inside is the other way round, byte by byte; and places far outside do no harm.
    let far = vec![vec![[-1e30, 0.1], [1e30, 0.3], [0.4, 1e30]], vec![[0.1, 0.2], [0.8, 0.1], [0.5, 0.9]]];
    for (a, b) in m(far.clone(), true).iter().zip(m(far, false)) { assert_eq!(a + b, 255); }
}

/// A picture whose corner was dragged far away is not masked finer than the projector can show.
#[test]
fn a_mask_is_no_larger_than_the_projector() {
    let sq = |a: f64, b: f64| [[a, a], [b, a], [b, b], [a, b]];
    assert_eq!(size_on(&sq(0.0, 1.0), None, 1920, 1080), (1920, 1088));
    assert_eq!(size_on(&sq(0.25, 0.75), None, 1920, 1080), (960, 576));
    assert_eq!(size_on(&sq(-20.0, 20.0), None, 1920, 1080), (1920, 1920));
    assert_eq!(size_on(&sq(-1e30, 1e30), None, 3840, 2160), (3840, 3840));
    assert_eq!(size_on(&sq(0.5, 0.5), None, 0, 0), (64, 64));
}

/// The one picture's mask: with a calibration file it is drawn, in a room in 3D it is not, and the author is told.
#[test]
fn a_mask_that_is_not_used_says_so() {
    let p = |k: &str| { let mut p = json!({ "surfaceId": "red", "output": { "projMask": { "polys": [shape()] } } }); if !k.is_empty() { p[k] = json!({}); } read(&p, true, &known).unwrap() };
    for k in ["", "baked"] { let r = p(k); assert!(r.mask.is_some() && r.why.is_empty(), "{k}"); }
    let r = p("calib");
    assert!(r.mask.is_none() && r.why["mask"].is_string());
}

// -- drawing --

fn card() -> Option<(&'static Gpu, MutexGuard<'static, ()>)> { crate::test_gpu().map(|(g, one)| (&**g, one)) }
const W: u32 = 320;
const H: u32 = 180;
fn paint(w: u32, h: u32, f: impl Fn(u32, u32) -> [u8; 3]) -> Arc<Picture> { Arc::new(Picture::opaque(w, h, (0..h).flat_map(|y| (0..w).map(move |x| (x, y))).flat_map(|(x, y)| { let [r, g, b] = f(x, y); [r, g, b, 255] }).collect())) }
fn a_card(w: u32, h: u32) -> Arc<Picture> { paint(w, h, move |x, y| if x % 40 == 0 || y % 30 == 0 { [255; 3] } else { [(x * 255 / w) as u8, (y * 255 / h) as u8, ((x * 7 + y * 13) % 256) as u8] }) }
fn pictures() -> Pictures {
    [("red", paint(8, 8, |_, _| [255, 0, 0])), ("white", paint(8, 8, |_, _| [255; 3])), ("black", paint(8, 8, |_, _| [0; 3])), ("card", a_card(W, H))]
        .into_iter().enumerate().map(|(i, (k, p))| (k.to_string(), (i as u64, p))).collect()
}
fn list(pieces: &Value) -> List { let r = read(&json!({ "pieces": pieces }), true, &known).unwrap(); assert!(r.why.is_empty(), "{:?}", r.why); r.pieces.unwrap().into_iter().map(|p| (p, 1.0)).collect() }
fn drawn(g: &Gpu, pieces: Value, output: Value) -> Vec<u8> { render(g, &mut Painter::default(), &list(&pieces), &pictures(), &Opts::from_json(&output, 1.0, 4), W, H).unwrap() }
/// The same case as today: one picture through `output`, with its mask if it has one.
fn today(g: &Gpu, surface: &str, output: Value) -> Vec<u8> {
    let (_, p) = &pictures()[surface];
    let (ct, o) = (projector::content_texture(g, p.w, p.h, &p.rgba), Opts::from_json(&output, 1.0, 4));
    match read(&json!({ "output": output }), true, &known).and_then(|r| r.mask) {
        None => projector::render(g, &ct, &o, W, H).unwrap(),
        Some(m) => { let v = Painter::default().mask(g, &m, &o, false, W, H); projector::raster(g, W, H, |t, f| projector::Warp::new(g).draw_masked(g, &ct, Some(&v), &o, t, f, W, H)).unwrap() }
    }
}
fn at(px: &[u8], x: f64, y: f64) -> [u8; 3] { let i = (((y * H as f64) as usize) * W as usize + (x * W as f64) as usize) * 4; [px[i], px[i + 1], px[i + 2]] }
fn near(a: [u8; 3], b: [u8; 3]) -> bool { a.iter().zip(b).all(|(a, b)| a.abs_diff(b) <= 1) }
fn most(a: &[u8], b: &[u8]) -> u8 { a.iter().zip(b).map(|(a, b)| a.abs_diff(*b)).max().unwrap() }
fn quad(x: f64, y: f64, w: f64, h: f64) -> Value { json!({ "tl": [x, y], "tr": [x + w, y], "br": [x + w, y + h], "bl": [x, y + h] }) }
fn skew() -> Value { json!({ "tl": [0.08, 0.12], "tr": [0.9, 0.04], "br": [0.96, 0.93], "bl": [0.03, 0.85] }) }
fn curve() -> Value { json!({ "points": (0..16).map(|i| { let (u, v) = ((i % 4) as f64 / 3.0, (i / 4) as f64 / 3.0); json!([0.1 + 0.8 * u + 0.05 * (v * 6.0).sin(), 0.1 + 0.8 * v + 0.06 * (u * 5.0).sin()]) }).collect::<Vec<_>>() }) }
fn shape() -> Value { json!([[0.1, 0.1], [0.9, 0.2], [0.7, 0.9], [0.2, 0.7]]) }

/// 2. One plain piece is the same case through `output`, byte for byte.
#[test]
#[ignore]
fn one_plain_piece_is_todays_picture() {
    let Some((g, _l)) = card() else { return };
    let soft = json!({ "left": 0.2, "right": 0.1, "top": 0, "bottom": 0.15, "gamma": 1.8 });
    let light = json!({ "gamma": 1.4, "colorGain": [1, 0.8, 0.6], "blackLift": [0.05, 0, 0.02] });
    for shape in [json!({}), json!({ "cornerPin": skew() }), json!({ "warp": curve() }), json!({ "cornerPin": skew(), "softEdge": soft }), json!({ "warp": curve(), "softEdge": soft })] {
        for light in [json!({}), light.clone()] {
            let (mut piece, mut output) = (shape.clone(), light.clone());
            piece["id"] = json!("a"); piece["surfaceId"] = json!("card");
            for (k, v) in shape.as_object().unwrap() { output[k] = v.clone(); }
            assert!(drawn(g, json!([piece]), light) == today(g, "card", output), "{shape}");
        }
    }
}

/// 3. Side by side: each alone, added. One over the other: the last wins, and the other way round the other one.
#[test]
#[ignore]
fn side_by_side_and_over_each_other() {
    let Some((g, _l)) = card() else { return };
    let (a, b) = (json!({ "id": "a", "surfaceId": "card", "cornerPin": quad(0.05, 0.1, 0.4, 0.7) }), json!({ "id": "b", "surfaceId": "card", "cornerPin": { "tl": [0.55, 0.2], "tr": [0.95, 0.25], "br": [0.9, 0.8], "bl": [0.6, 0.75] } }));
    let both = drawn(g, json!([a, b]), json!({}));
    let (x, y) = (drawn(g, json!([a]), json!({})), drawn(g, json!([b]), json!({})));
    let sum: Vec<u8> = x.iter().zip(&y).map(|(a, b)| a.saturating_add(*b)).collect();
    assert!(most(&both, &sum) <= 1, "{}", most(&both, &sum));
    let (r, w) = (json!({ "id": "r", "surfaceId": "red", "cornerPin": quad(0.1, 0.1, 0.5, 0.5) }), json!({ "id": "w", "surfaceId": "white", "cornerPin": quad(0.3, 0.3, 0.6, 0.6) }));
    let (p, q) = (drawn(g, json!([r, w]), json!({})), drawn(g, json!([w, r]), json!({})));
    for (px, over) in [(&p, [255, 255, 255]), (&q, [255, 0, 0])] {
        assert_eq!((at(px, 0.2, 0.2), at(px, 0.45, 0.45), at(px, 0.8, 0.8), at(px, 0.95, 0.05)), ([255, 0, 0], over, [255, 255, 255], [0, 0, 0]));
    }
}

/// 4. Half there: half of what is behind. A soft edge over another piece shows that one, with no dark seam.
#[test]
#[ignore]
fn opacity_and_soft_edges_show_what_is_behind() {
    let Some((g, _l)) = card() else { return };
    let px = drawn(g, json!([{ "id": "r", "surfaceId": "red", "cornerPin": quad(0.0, 0.0, 0.5, 1.0) }, { "id": "w", "surfaceId": "white", "opacity": 0.5 }]), json!({}));
    assert!(near(at(&px, 0.25, 0.5), [255, 128, 128]) && near(at(&px, 0.75, 0.5), [128; 3]), "{:?} {:?}", at(&px, 0.25, 0.5), at(&px, 0.75, 0.5));
    // Alone too, where a plain piece would take today's path.
    let px = drawn(g, json!([{ "id": "w", "surfaceId": "white", "opacity": 0.5 }]), json!({}));
    assert!(near(at(&px, 0.5, 0.5), [128; 3]), "{:?}", at(&px, 0.5, 0.5));
    let soft = json!({ "left": 0.3, "right": 0.3, "top": 0.2, "bottom": 0.2, "gamma": 2.2 });
    let px = drawn(g, json!([{ "id": "a", "surfaceId": "white" }, { "id": "b", "surfaceId": "white", "cornerPin": quad(0.2, 0.2, 0.6, 0.6), "softEdge": soft }]), json!({}));
    assert!(px.iter().all(|&v| v >= 254), "a dark seam: {}", px.iter().min().unwrap());
    let px = drawn(g, json!([{ "id": "a", "surfaceId": "red" }, { "id": "b", "surfaceId": "white", "cornerPin": quad(0.2, 0.2, 0.6, 0.6), "softEdge": soft }]), json!({}));
    assert!(px.chunks_exact(4).all(|p| p[0] >= 254 && p[1].abs_diff(p[2]) <= 1), "red shines through, at its full light");
    let across: Vec<u8> = (0..20).map(|i| at(&px, 0.2 + i as f64 * 0.009, 0.5)[1]).collect();
    assert!(across.windows(2).all(|w| w[1] >= w[0]) && across[0] < 80 && across[19] > 240, "{across:?}");
}

/// 5. The black is lifted once where two overlap, and not at all outside every shape.
#[test]
#[ignore]
fn black_is_lifted_once() {
    let Some((g, _l)) = card() else { return };
    let p = |id: &str, x: f64, o: f64| json!({ "id": id, "surfaceId": "black", "opacity": o, "cornerPin": quad(x, 0.2, 0.4, 0.5) });
    let light = json!({ "blackLift": [0.2, 0.1, 0], "colorGain": [0.5, 1, 1] });
    let px = drawn(g, json!([p("a", 0.1, 0.0), p("b", 0.3, 0.0)]), light.clone());
    for x in [0.2, 0.4, 0.6] { assert!(near(at(&px, x, 0.4), [51, 26, 0]), "{x}: {:?}", at(&px, x, 0.4)); }
    for (x, y) in [(0.05, 0.4), (0.8, 0.4), (0.4, 0.1), (0.4, 0.8)] { assert_eq!(at(&px, x, y), [0; 3]); }
    // Half there, twice: a quarter is left.
    let px = drawn(g, json!([p("a", 0.1, 0.5), p("b", 0.3, 0.5)]), light);
    assert!(near(at(&px, 0.2, 0.4), [26, 13, 0]) && near(at(&px, 0.4, 0.4), [13, 6, 0]), "{:?} {:?}", at(&px, 0.2, 0.4), at(&px, 0.4, 0.4));
}

/// 6. A mask and its opposite are together the whole picture; it goes with the bend; in a piece it is what it is in `output`.
#[test]
#[ignore]
fn masks_add_up_and_follow_the_picture() {
    let Some((g, _l)) = card() else { return };
    for (name, bend) in [("flat", json!({})), ("corners", json!({ "cornerPin": skew() })), ("curve", json!({ "warp": curve() }))] {
        let lay = |mask: Value| { let mut p = bend.clone(); p["id"] = json!("a"); p["surfaceId"] = json!("card"); if !mask.is_null() { p["mask"] = mask; } p };
        // Two pieces, so that all three are drawn the same way; the second lies outside.
        let out = json!({ "id": "far", "surfaceId": "red", "cornerPin": quad(3.0, 3.0, 1.0, 1.0) });
        let go = |m: Value| drawn(g, json!([lay(m), out]), json!({}));
        let (keep, cut, all) = (json!({ "polys": [shape()], "keep": true }), json!({ "polys": [shape()] }), go(Value::Null));
        let (a, b) = (go(keep.clone()), go(cut.clone()));
        let sum: Vec<u8> = a.chunks_exact(4).zip(b.chunks_exact(4)).flat_map(|(a, b)| [a[0].saturating_add(b[0]), a[1].saturating_add(b[1]), a[2].saturating_add(b[2]), 255]).collect();
        assert!(most(&sum, &all) <= 1, "{name}: {}", most(&sum, &all));
        // Where the shape's middle and a place beside it lie on the projector, by the mapping itself.
        let o = Opts::from_json(&bend, 1.0, 4);
        let on = |u: f64, v: f64| match &o.bezier {
            Some(n) => projector::tessellate(n, 100)[(v * 100.0) as usize * 101 + (u * 100.0) as usize],
            None => { let q = projector::corner_qs(&o.pin); let [tl, tr, br, bl] = o.pin; let w = [(1.0 - u) * (1.0 - v) / q[0], u * (1.0 - v) / q[1], u * v / q[2], (1.0 - u) * v / q[3]]; let s: f64 = w.iter().sum();
                std::array::from_fn(|i| (tl[i] * w[0] + tr[i] * w[1] + br[i] * w[2] + bl[i] * w[3]) / s) }
        };
        for (u, v, inside) in [(0.5, 0.5, true), (0.8, 0.3, true), (0.05, 0.5, false), (0.93, 0.8, false)] {
            let [x, y] = on(u, v);
            let (k, c) = (at(&a, x, y), at(&b, x, y));
            assert!(if inside { c == [0; 3] && k == at(&all, x, y) } else { k == [0; 3] && c == at(&all, x, y) }, "{name} {u} {v}: {k:?} {c:?}");
        }
        for m in [keep, cut] {
            let mut output = bend.clone(); output["projMask"] = m.clone();
            let (p, o) = (drawn(g, json!([lay(m)]), json!({})), today(g, "card", output));
            assert!(most(&p, &o) <= 1, "{name}: a piece and `output` differ by {}", most(&p, &o));
        }
    }
}

/// 6, with a calibration file: by the place in the picture. Its map here is the picture itself, read the other way round.
#[test]
#[ignore]
fn a_mask_with_a_calibration_file() {
    let Some((g, _l)) = card() else { return };
    let uv: Vec<f32> = (0..H).flat_map(|y| (0..W).flat_map(move |x| [1.0 - (x as f32 + 0.5) / W as f32, (y as f32 + 0.5) / H as f32, 1.0])).collect();
    let baked = projector::baked_upload(g, W, H, &uv, None);
    let (_, p) = &pictures()["card"];
    let (ct, o) = (projector::content_texture(g, p.w, p.h, &p.rgba), Opts::from_json(&json!({}), 1.0, 4));
    // The upper left quarter of the picture and nothing like it: a mask read upside down or mirrored lights another one.
    let corner = Arc::new(read_mask(&json!({ "polys": [[[0, 0], [0.5, 0], [0.5, 0.25], [0, 0.25]]], "keep": true })).ok().flatten().unwrap());
    let mask = Painter::default().mask(g, &corner, &o, true, W, H);
    let go = |m: Option<&wgpu::TextureView>| projector::raster(g, W, H, |t, f| projector::draw_baked_masked(g, &ct, m, &baked, &o, t, f, W, H)).unwrap();
    let (all, part) = (go(None), go(Some(&mask)));
    assert!(all == projector::render_baked(g, &ct, &baked, &o, W, H).unwrap());
    // Where that quarter lies on the projector is asked of the drawing itself: a picture that is white there only.
    let spot = paint(W, H, |x, y| if x < W / 2 && y < H / 4 { [255; 3] } else { [0; 3] });
    let where_ = projector::raster(g, W, H, |t, f| projector::draw_baked_masked(g, &projector::content_texture(g, W, H, &spot.rgba), None, &baked, &o, t, f, W, H)).unwrap();
    let (mut lit, mut dark) = (0, 0);
    for ((m, a), p) in where_.chunks_exact(4).zip(all.chunks_exact(4)).zip(part.chunks_exact(4)) {
        if m[0] == 255 && p[..3] == a[..3] { lit += 1; } else if m[0] == 0 && p[..3] == [0; 3] { dark += 1; }
    }
    let (total, edge) = ((W * H) as usize, ((W + H) * 4) as usize);
    assert!(lit > total / 8 - edge && lit + dark > total - edge, "{lit} lit and {dark} dark of {total}");
    // Mirrored across, as the map says, and the top of the picture at the top.
    assert!(at(&part, 0.9, 0.1) == at(&all, 0.9, 0.1) && at(&all, 0.9, 0.1) != [0; 3]);
    for (x, y) in [(0.1, 0.1), (0.9, 0.9), (0.1, 0.9), (0.9, 0.5)] { assert_eq!(at(&part, x, y), [0; 3], "{x} {y}"); }
}

/// 7. A piece without a picture covers nothing; when the picture comes, the next drawing has it.
#[test]
#[ignore]
fn a_picture_that_is_not_there_yet() {
    let Some((g, _l)) = card() else { return };
    let l = list(&json!([{ "id": "r", "surfaceId": "red" }, { "id": "w", "surfaceId": "white", "cornerPin": quad(0.3, 0.3, 0.4, 0.4) }]));
    let (mut p, all, o) = (Painter::default(), pictures(), Opts::from_json(&json!({}), 1.0, 4));
    let mut go = |pics: &Pictures| render(g, &mut p, &l, pics, &o, W, H).unwrap();
    let mut some = all.clone(); some.remove("white");
    let px = go(&some); assert!(px.chunks_exact(4).all(|p| p[..3] == [255, 0, 0]));
    let px = go(&all); assert_eq!((at(&px, 0.5, 0.5), at(&px, 0.1, 0.1)), ([255; 3], [255, 0, 0]));
    // A new picture on the same surface; then none any more; then none at all, and an empty list.
    let mut other = all.clone(); other.insert("white".into(), (99, paint(8, 8, |_, _| [0, 0, 255])));
    assert_eq!(at(&go(&other), 0.5, 0.5), [0, 0, 255]);
    assert_eq!(at(&go(&some), 0.5, 0.5), [255, 0, 0]);
    let dark = |px: Vec<u8>| px.chunks_exact(4).all(|p| p == [0, 0, 0, 255]);
    assert!(dark(go(&Pictures::new())) && dark(drawn(g, json!([]), json!({ "blackLift": [0.2, 0.2, 0.2] }))));
}

/// 9. One content over two projectors: the same in the part they share.
#[test]
#[ignore]
fn one_content_over_two_projectors() {
    let Some((g, _l)) = card() else { return };
    let mut pics = pictures(); pics.insert("card".into(), (50, a_card(500, 180)));
    let go = |crop: Value| render(g, &mut Painter::default(), &list(&json!([{ "id": "a", "surfaceId": "card", "crop": crop }])), &pics, &Opts::from_json(&json!({}), 1.0, 4), 300, 180).unwrap();
    let (a, b) = (go(json!([0, 0, 0.6, 1])), go(json!([0.4, 0, 0.6, 1])));
    let part = |px: &[u8], from: usize| (0..180usize).flat_map(|y| px[(y * 300 + from) * 4..(y * 300 + from + 100) * 4].to_vec()).collect::<Vec<u8>>();
    let (a, b) = (part(&a, 200), part(&b, 0));
    assert!(most(&a, &b) <= 1, "{}", most(&a, &b));
    let want: Vec<u8> = (0..180usize).flat_map(|y| pics["card"].1.rgba[(y * 500 + 200) * 4..(y * 500 + 300) * 4].to_vec()).collect();
    assert!(most(&a, &want) <= 1, "and it is that part of the content: {}", most(&a, &want));
}

/// The first drawing after an object came or went, at 3840 x 2160: until the card is done, and of it the presenter's own part.
#[test]
#[ignore]
fn the_frame_at_a_switch() {
    let Some((g, _l)) = card() else { return };
    let (w, h) = (3840u32, 2160u32);
    let t = g.device.create_texture(&wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::RENDER_ATTACHMENT, view_formats: &[] }).create_view(&Default::default());
    let (o, pics) = (Opts::from_json(&json!({}), 1.0, 4), pictures());
    let two = list(&json!([{ "id": "a", "surfaceId": "card", "cornerPin": quad(0.0, 0.0, 0.6, 0.6), "mask": { "polys": [shape()] } }, { "id": "b", "surfaceId": "white", "cornerPin": quad(0.4, 0.4, 0.6, 0.6) }]));
    let (one, none) = (two[1..].to_vec(), List::new());
    let mut p = Painter::default();
    let mut go = |l: &List| { let at = std::time::Instant::now(); p.draw(g, l, &pics, &o, &t, wgpu::TextureFormat::Rgba8Unorm, w, h); let cpu = at.elapsed(); g.device.poll(wgpu::PollType::wait_indefinitely()).unwrap(); (at.elapsed().as_secs_f64() * 1e3, cpu.as_secs_f64() * 1e3) };
    let mut say = |name: &str, l: &List| { let (a, c) = go(l); println!("{name}: {a:.2} ms ({c:.2} of it on the thread)"); };
    say("the very first, one object", &one);
    say("a second one comes, the first time", &two);
    for _ in 0..3 {
        say("two, again", &two); say("one of them goes", &one); say("it is back", &two); say("all go", &none); say("both are back", &two);
    }
}

/// 10. How long one drawing takes at 3840 x 2160, from the call to the card being done with it.
#[test]
#[ignore]
fn times_at_4k() {
    let Some((g, _l)) = card() else { return };
    let (w, h) = (3840u32, 2160u32);
    let t = g.device.create_texture(&wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::Rgba8Unorm, usage: wgpu::TextureUsages::RENDER_ATTACHMENT, view_formats: &[] }).create_view(&Default::default());
    let (f, o) = (wgpu::TextureFormat::Rgba8Unorm, Opts::from_json(&json!({}), 1.0, 4));
    let src = { let p = a_card(1920, 1080); projector::content_texture(g, 1920, 1080, &p.rgba) };
    let film = |n: u64| -> Arc<Picture> { let _ = n; Arc::new(Picture::gpu_frame(1920, 1080, src.clone(), [0, 0, 1920, 1080])) };
    let time = |name: &str, draw: &mut dyn FnMut(u64)| {
        let mut all: Vec<f64> = (0..120u64).map(|i| { let at = std::time::Instant::now(); draw(i); g.device.poll(wgpu::PollType::wait_indefinitely()).unwrap(); at.elapsed().as_secs_f64() * 1e3 }).skip(20).collect();
        all.sort_by(f64::total_cmp);
        println!("{name}: {:.2} ms in the middle, {:.2} ms at most of 100", all[50], all[99]);
    };
    let mut warp = projector::Warp::new(g);
    time("today, one picture", &mut |_| warp.draw(g, &src, &o, &t, f, w, h));
    let mut content = None;
    time("today, one picture that is new each time", &mut |_| { let c = projector::content_texture_from_into(g, &src, [0, 0, 1920, 1080], content.take()); warp.draw(g, &c, &o, &t, f, w, h); content = Some(c); });
    for n in [1usize, 4, 16] {
        // Each as large as the projector, over each other, masked and soft: the most a pixel can cost.
        let full: Value = (0..n).map(|i| json!({ "id": format!("p{i}"), "surfaceId": format!("s{i}"), "opacity": 0.9, "softEdge": { "left": 0.1, "gamma": 2.2 }, "mask": { "polys": [shape()], "keep": true } })).collect();
        // Beside each other, as objects stand.
        let side = (n as f64).sqrt();
        let grid: Value = (0..n).map(|i| { let (x, y) = (i % side as usize, i / side as usize); json!({ "id": format!("p{i}"), "surfaceId": format!("s{i}"), "cornerPin": quad(x as f64 / side, y as f64 / side, 0.96 / side, 0.96 / side) }) }).collect();
        for (what, v) in [("beside each other", grid), ("all as large as the projector, masked", full)] {
            let l: List = read(&json!({ "pieces": v }), true, &|_| true).unwrap().pieces.unwrap().into_iter().map(|p| (p, 1.0)).collect();
            let pics = |gen: u64| -> Pictures { (0..n).map(|i| (format!("s{i}"), (gen, film(gen)))).collect() };
            let (still, mut p) = (pics(0), Painter::default());
            time(&format!("{n} {what}"), &mut |_| { p.draw(g, &l, &still, &o, &t, f, w, h); });
            time(&format!("{n} {what}, a film on each"), &mut |i| { p.draw(g, &l, &pics(i + 1), &o, &t, f, w, h); });
        }
    }
    let big = Mask { polys: vec![(0..256).map(|i| { let a = i as f64 / 256.0 * std::f64::consts::TAU; [0.5 + 0.45 * a.cos(), 0.5 + 0.45 * a.sin()] }).collect()], keep: true };
    let at = std::time::Instant::now(); let v = coverage(&big, w, h); println!("a mask of 256 points at 3840 x 2160, made: {:.1} ms ({})", at.elapsed().as_secs_f64() * 1e3, v[v.len() / 2]);
}
