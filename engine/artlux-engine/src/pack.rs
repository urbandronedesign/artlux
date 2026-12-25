//! E1b — UNIVERSE PACKING in the engine: the canonical LED buffer + the patch → DMX universes per
//! destination. A PORT of src/renderer/engine/packUniverses.ts, held to it BYTE FOR BYTE by
//! scripts/test-pack-parity.cjs — every rule below is the TypeScript's, including its JavaScript
//! truthiness (`||` treats "" as absent, `??` only null), because the two must agree on every rig until
//! the browser engine is deleted (plan §8 risk 2).
//!
//! A LIGHT fixture's channels are not computed here: the host evaluates its precedence stack and sends
//! the bytes (`light_channels`), the engine only places them — "the host evaluates, the engine draws"
//! (§4, E1–E2). Which fixtures ARE lights is the host's call too (services/fixtureKind.ts owns it).

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Defaults {
    pub protocol: String,
    pub ip: String,
    pub broadcast: bool,
}

// ⚠ THE ROUTING FIELDS ARE `Value`, NOT TYPED. Project files in the wild hold what the app tolerated,
// not what its types say — a generated rig on this PC stores a controller's `protocol` as the NUMBER 0,
// and JavaScript's `||` quietly treats that as absent. The engine must send the same bytes as today for
// any file a venue has, so these fields are taken raw and read with JavaScript's rules (see `Js`).
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Controller {
    pub id: String,
    #[serde(default)] pub protocol: Value,
    #[serde(default)] pub ip: Value,
    #[serde(default)] pub broadcast: Value,
    #[serde(default)] pub port: Value,
    #[serde(default)] pub priority: Value,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct OutputOverride {
    #[serde(default)] pub protocol: Value,
    #[serde(default)] pub ip: Value,
    #[serde(default)] pub broadcast: Value,
    #[serde(default)] pub port: Value,
    #[serde(default)] pub priority: Value,
    #[serde(default)] pub sparse: Value,
}

/// JavaScript's reading of a JSON value: truthiness, `??`'s "nullish", and template-string text.
trait Js {
    fn truthy(&self) -> bool;
    fn nullish(&self) -> bool;
    fn text(&self) -> String;
}
impl Js for Value {
    fn truthy(&self) -> bool {
        match self {
            Value::Null => false,
            Value::Bool(b) => *b,
            Value::Number(n) => n.as_f64().is_some_and(|x| x != 0.0 && !x.is_nan()),
            Value::String(s) => !s.is_empty(),
            _ => true,
        }
    }
    fn nullish(&self) -> bool { self.is_null() }
    fn text(&self) -> String {
        match self {
            Value::String(s) => s.clone(),
            Value::Null => "null".into(),
            Value::Bool(b) => b.to_string(),
            Value::Number(n) => match n.as_f64() {
                Some(x) if x.fract() == 0.0 && x.abs() < 1e21 => format!("{}", x as i64),
                Some(x) => format!("{x}"),
                None => n.to_string(),
            },
            other => other.to_string(),
        }
    }
}
/// `a || b`: the first truthy, else the LAST operand as it is (JavaScript returns it, falsy or not).
fn or<'a>(a: &'a Value, b: &'a Value) -> &'a Value { if a.truthy() { a } else { b } }
/// `a ?? b`.
fn coalesce<'a>(a: &'a Value, b: &'a Value) -> &'a Value { if a.nullish() { b } else { a } }

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Fixture {
    pub id: String,
    pub universe: i64,
    pub start_address: i64,
    pub led_count: i64,
    #[serde(default)]
    pub channels_per_pixel: Value,
    /// A string enum; anything else (a stale generator wrote the number 0) reads as RGB here — where the
    /// TypeScript packer THROWS and loses the frame. The parity harness reports such cases, excluded.
    #[serde(default)]
    pub color_order: Value,
    pub controller_id: Option<String>,
    pub output: Option<OutputOverride>,
    /// A light (the host decided): its channels are `light_channels`, written in order.
    #[serde(default)]
    pub light: bool,
    #[serde(default)]
    pub light_channels: Vec<u8>,
    /// How far this LIGHT's bytes are covered by the picture sampled at its LEDs, 0..1 — the tick's `over` (runtime.rs
    /// header), never the document's. 0 = the light's bytes as they came.
    #[serde(skip)]
    pub over: f64,
    /// The fourth byte of its LEDs is the picture's transparency (layout.rs `Fixture::alpha`).
    #[serde(skip)]
    pub alpha: bool,
}

/// A light whose LEDs also sample a picture (ArtLux Interactive's strips): colours made by hand must reach the wire to the
/// byte, pictures go through the gamma table, and a cross-fade needs both on one light. So the hand's bytes stay the light's,
/// and the picture is laid over them HERE, after the table. `px`: this fixture's LEDs in the canonical buffer (RGBW).
/// `alpha`: W is how much picture there is at that LED, and the colour carries it (premultiplied). Beside the picture the
/// light keeps its own bytes; the colour is freed of it before the table, or a half-seen picture would be darkened twice.
fn lay_over(vals: &mut [u8], px: &[u8], order: [usize; 3], lut: &[u8; 256], over: f64, alpha: bool) {
    let over = over.min(1.0);
    for (i, v) in vals.iter_mut().enumerate() {
        let Some(&p) = px.get(i / 3 * 4 + order[i % 3]) else { break };   // no picture for this LED: its own byte
        let seen = if alpha { px.get(i / 3 * 4 + 3).copied().unwrap_or(255) } else { 255 };
        if seen == 0 { continue; }
        let (p, a) = if seen == 255 { (p, over) } else { ((p as u32 * 255 + seen as u32 / 2).div_euclid(seen as u32).min(255) as u8, over * seen as f64 / 255.0) };
        *v = (*v as f64 * (1.0 - a) + lut[p as usize] as f64 * a + 0.5).floor() as u8;
    }
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Destination {
    pub key: String,
    pub ip: Value,
    pub protocol: Value,
    pub broadcast: Value,
    pub sparse: Value,
    pub priority: Value,
    /// Universe → its 512 channels. BTreeMap: ordered, as the parity harness canonicalises both sides.
    pub universes: BTreeMap<i64, Vec<u8>>,
    /// Universes in the order they were first written — `for…in` over the TS object needs it (wire.rs).
    #[serde(skip)]
    pub inserted: Vec<i64>,
}

/// `Math.round(Math.pow(i / 255, g) * 255)`, with JavaScript's rounding (half up) and its `gamma && gamma > 0`.
pub fn gamma_lut(gamma: f64) -> [u8; 256] {
    let g = if gamma > 0.0 { gamma } else { 1.0 };
    let mut lut = [0u8; 256];
    for (i, v) in lut.iter_mut().enumerate() {
        *v = ((i as f64 / 255.0).powf(g) * 255.0 + 0.5).floor() as u8;
    }
    lut
}

fn color_order(o: Option<&str>) -> [usize; 3] {
    match o.unwrap_or("RGB") {
        "RBG" => [0, 2, 1],
        "GRB" => [1, 0, 2],
        "GBR" => [1, 2, 0],
        "BRG" => [2, 0, 1],
        "BGR" => [2, 1, 0],
        _ => [0, 1, 2],
    }
}

/// O4-2 — THE PACKING PLAN, made once per document (plans/engine-optimisation-and-deferred-3d.md). Everything `pack`
/// decides from the PATCH alone — each fixture's destination (resolveDest / destKey: JavaScript's `||` / `??` over the
/// output override, the controller and the defaults), the destinations in the order they are first met, and their
/// `sparse` — none of which moves from one tick to the next. It used to be re-decided for every fixture on every tick
/// (strings formatted, JSON values cloned), and every DMX byte then paid a map lookup and an insert: measured at
/// 50 000 RGBW LEDs, 3.3 ms a tick for packing alone.
pub struct PackPlan {
    /// Every destination, in first-met order, with no universes yet.
    dests: Vec<Destination>,
    /// Per fixture (in order): its destination's index.
    fix: Vec<usize>,
}

impl PackPlan {
    pub fn new(fixtures: &[Fixture], controllers: &[Controller], def: &Defaults) -> PackPlan {
        let ctrls: BTreeMap<&str, &Controller> = controllers.iter().map(|c| (c.id.as_str(), c)).collect();
        let mut index: BTreeMap<String, usize> = BTreeMap::new();
        let mut dests: Vec<Destination> = Vec::new();
        let mut fix = Vec::with_capacity(fixtures.len());
        let none = Value::Null;
        let def_proto = Value::String(def.protocol.clone());
        let def_ip = Value::String(def.ip.clone());
        let def_bc = Value::Bool(def.broadcast);
        for f in fixtures {
            let ctrl = f.controller_id.as_deref().and_then(|id| ctrls.get(id).copied());
            let (o_proto, o_ip, o_bc, o_port, o_prio, o_sparse) = match f.output.as_ref() {
                Some(o) => (&o.protocol, &o.ip, &o.broadcast, &o.port, &o.priority, &o.sparse),
                None => (&none, &none, &none, &none, &none, &none),
            };
            let (c_proto, c_ip, c_bc, c_port, c_prio) = match ctrl {
                Some(c) => (&c.protocol, &c.ip, &c.broadcast, &c.port, &c.priority),
                None => (&none, &none, &none, &none, &none),
            };
            // resolveDest — `f.output?.x || ctrl?.x || def.x` for protocol and ip, `??` for broadcast.
            let protocol = or(or(o_proto, c_proto), &def_proto).clone();
            let wire_ip = or(or(o_ip, c_ip), &def_ip).clone();
            let broadcast = coalesce(coalesce(o_bc, c_bc), &def_bc).clone();
            let port = or(o_port, c_port).clone();   // `f.output?.port || ctrl?.port` — may stay falsy
            let enttec = protocol.as_str() == Some("enttec");
            // For a USB widget the COM path IS the address: `wire.port ?? ''`.
            let ip = if enttec { if port.nullish() { Value::String(String::new()) } else { port.clone() } } else { wire_ip.clone() };
            let priority = coalesce(o_prio, c_prio).clone();
            let sparse = coalesce(o_sparse, &Value::Bool(false)).clone();
            // destKey
            let key = if enttec {
                format!("enttec|{}", if port.nullish() { String::new() } else { port.text() })
            } else {
                format!("{}|{}|{}", protocol.text(), wire_ip.text(), if broadcast.truthy() { 1 } else { 0 })
            };
            let k = *index.entry(key.clone()).or_insert_with(|| {
                dests.push(Destination { key, ip, protocol, broadcast, sparse: Value::Bool(false), priority, universes: BTreeMap::new(), inserted: Vec::new() });
                dests.len() - 1
            });
            // `dest.sparse || sparse` — JavaScript keeps the VALUE, not a bool.
            if !dests[k].sparse.truthy() { dests[k].sparse = sparse; }
            fix.push(k);
        }
        PackPlan { dests, fix }
    }

    /// The universes for this frame: `pack`'s bytes, with the patch decided once. `fixtures` must be the ones the
    /// plan was made from (a light's `light_channels` are read now — they change by the tick).
    pub fn pack(&self, raw: &[u8], fixtures: &[Fixture], lut: &[u8; 256]) -> Vec<Destination> {
        let mut dests: Vec<Destination> = self.dests.clone();
        let mut offset: i64 = 0;
        let mut vals: Vec<u8> = Vec::new();
        for (f, &k) in fixtures.iter().zip(&self.fix) {
            let dest = &mut dests[k];
            vals.clear();
            if f.light {
                vals.extend_from_slice(&f.light_channels);
                if f.over > 0.0 {
                    let (from, to) = (offset.max(0) as usize * 4, (offset + f.led_count).max(0) as usize * 4);
                    lay_over(&mut vals, raw.get(from..to.min(raw.len())).unwrap_or(&[]), color_order(f.color_order.as_str()), lut, f.over, f.alpha);
                }
                write_run(dest, f.universe, f.start_address - 1, &vals);
                offset += f.led_count;
                continue;
            }
            let o = color_order(f.color_order.as_str());
            // `(f.channelsPerPixel ?? 4) === 4` — strictly the NUMBER 4 writes the white channel.
            let four = f.channels_per_pixel.nullish() || f.channels_per_pixel.as_f64() == Some(4.0);
            for _ in 0..f.led_count.max(0) {
                let idx = offset * 4;
                if idx + 3 >= raw.len() as i64 { break; }
                let idx = idx as usize;
                let px = [raw[idx], raw[idx + 1], raw[idx + 2]];
                vals.push(lut[px[o[0]] as usize]);
                vals.push(lut[px[o[1]] as usize]);
                vals.push(lut[px[o[2]] as usize]);
                if four { vals.push(lut[raw[idx + 3] as usize]); }
                offset += 1;
            }
            write_run(dest, f.universe, f.start_address - 1, &vals);
        }
        dests
    }
}

/// packUniverses' writeCh over a whole fixture's values: past channel 512 it spills into the next universe, a universe
/// exists (and is `inserted`) the moment a value is written to it — even at a channel that is not stored — and a
/// channel outside 0..512 is not stored. The map is touched once per universe the run enters, not once per byte.
fn write_run(dest: &mut Destination, mut universe: i64, mut channel: i64, vals: &[u8]) {
    let mut i = 0;
    while i < vals.len() {
        if channel >= 512 { universe += 1; channel = 0; }
        if !dest.universes.contains_key(&universe) { dest.inserted.push(universe); }
        let arr = dest.universes.entry(universe).or_insert_with(|| vec![0u8; 512]);
        if channel < 0 {
            // (start address 0 or below: the TS writes nothing until the channel reaches 0)
            i += 1; channel += 1;
            continue;
        }
        let n = ((512 - channel) as usize).min(vals.len() - i);
        arr[channel as usize..channel as usize + n].copy_from_slice(&vals[i..i + n]);
        i += n; channel += n as i64;
    }
}

/// The universes for one frame — `PackPlan::new` then `PackPlan::pack` (the runtime keeps the plan per document).
pub fn pack(raw: &[u8], fixtures: &[Fixture], controllers: &[Controller], def: &Defaults, lut: &[u8; 256]) -> Vec<Destination> {
    PackPlan::new(fixtures, controllers, def).pack(raw, fixtures, lut)
}

// ── The parity harness's entry: a batch of cases in, their destinations (and LUTs) out ──────────────

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Case {
    pub name: String,
    pub defaults: Defaults,
    pub gamma: f64,
    pub controllers: Vec<Controller>,
    pub fixtures: Vec<Fixture>,
    pub raw: Vec<u8>,
    /// The Art-Net port setting the frame is encoded with (E1c).
    #[serde(default = "default_port")]
    pub port: u16,
}
fn default_port() -> u16 { 6454 }

#[derive(Deserialize)]
pub struct Batch {
    pub cases: Vec<Case>,
    #[serde(default)]
    pub gammas: Vec<f64>,
}

#[derive(Serialize)]
pub struct CaseOut {
    pub name: String,
    pub destinations: Vec<Destination>,
    /// wire.rs's frame for those destinations, base64.
    pub frame: String,
}

#[derive(Serialize)]
pub struct BatchOut {
    pub cases: Vec<CaseOut>,
    pub luts: Vec<Vec<u8>>,
}

pub fn run_batch(b: &Batch) -> BatchOut {
    let cases = b.cases.iter().map(|c| {
        let lut = gamma_lut(c.gamma);
        let destinations = pack(&c.raw, &c.fixtures, &c.controllers, &c.defaults, &lut);
        use base64::Engine as _;
        let frame = base64::engine::general_purpose::STANDARD.encode(crate::wire::encode_frame(&destinations, c.port));
        CaseOut { name: c.name.clone(), destinations, frame }
    }).collect();
    BatchOut { cases, luts: b.gammas.iter().map(|&g| gamma_lut(g).to_vec()).collect() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Two lights of two LEDs behind a pixel fixture of one: the offsets, the order, the table and the mix.
    #[test]
    fn a_picture_is_laid_over_a_lights_own_bytes() {
        let mut f: Vec<Fixture> = serde_json::from_value(json!([
            { "id": "p", "universe": 0, "startAddress": 1, "ledCount": 1, "channelsPerPixel": 3 },
            { "id": "a", "universe": 1, "startAddress": 1, "ledCount": 2, "channelsPerPixel": 3, "light": true, "lightChannels": [1, 2, 3, 200, 100, 50] },
            { "id": "b", "universe": 2, "startAddress": 1, "ledCount": 2, "colorOrder": "GRB", "light": true, "lightChannels": [10, 20, 30, 40, 50, 60] },
        ])).unwrap();
        let def = Defaults { protocol: "artnet".into(), ip: "127.0.0.1".into(), broadcast: false };
        let lut = gamma_lut(2.2);
        let raw: Vec<u8> = vec![9, 9, 9, 9, 128, 64, 255, 0, 0, 30, 90, 7, 200, 100, 0, 0, 255, 1, 2, 3];
        let go = |f: &[Fixture], raw: &[u8]| { let d = pack(raw, f, &[], &def, &lut); [1, 2].map(|u| d[0].universes[&u][..8].to_vec()) };
        let own = [vec![1, 2, 3, 200, 100, 50, 0, 0], vec![10, 20, 30, 40, 50, 60, 0, 0]];
        assert_eq!(go(&f, &raw), own, "no `over`: its own bytes");
        f[1].over = 1.0; f[2].over = 1.0;
        let l = |i: usize| lut[i];
        assert_eq!(go(&f, &raw), [vec![l(128), l(64), l(255), l(0), l(30), l(90), 0, 0], vec![l(100), l(200), l(0), l(1), l(255), l(2), 0, 0]], "1: the table's bytes, in the light's order");
        f[1].over = 0.25; f[2].over = 0.0;
        let mix = |own: u8, p: u8| (own as f64 * 0.75 + l(p as usize) as f64 * 0.25 + 0.5).floor() as u8;
        assert_eq!(go(&f, &raw), [vec![mix(1, 128), mix(2, 64), mix(3, 255), mix(200, 0), mix(100, 30), mix(50, 90), 0, 0], own[1].clone()]);
        f[1].over = 1.0; f[2].over = 1.0;
        assert_eq!(go(&f, &raw[..8]), [vec![l(128), l(64), l(255), 200, 100, 50, 0, 0], own[1].clone()], "a buffer that is too short: its own bytes");
        assert_eq!(go(&f, &[]), own);
    }
}
