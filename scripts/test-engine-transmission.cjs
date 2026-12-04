#!/usr/bin/env node
// T — REAL REFRACTIVE GLASS (plans/engine-t-transmission.md): glTF KHR_materials_transmission + _ior + _volume, traced
// in the engine window on a ray-tracing GPU. An UNLIT board behind the glass — its left half red, its right half blue —
// seen from the front:
//   none:  the board alone — left red, right blue (the reference);
//   ball:  a glass sphere (ior 1.5, a volume) in front of it — a ball lens: the board behind it is seen REVERSED (its left
//          half blue, its right half red), the ray bent in at the near side and out at the REAL far side;
//   pane:  a thin-walled pane (no volume) — the board straight through, unbent (left red, right blue);
//   rough: the same pane frosted (roughness 0.5) — the red | blue edge seen through it blurred;
//   tint:  a white board behind two amber blocks (attenuation 0.3 m), one 0.1 m deep, one 0.8 m — Beer's law over the
//          REAL distance inside: the deep one far more amber.
//   shadow (T3; needs --assets: the P3 sky HDRI, its sun turned to +X): an opaque block and an amber glass block on the
//          floor, seen from above — the glass's shadow lighter than the opaque one's, darker than the open floor, and
//          AMBER (tinted light through, not a hole and not a solid shadow).
//   ss-ball / ss-pane / ss-tint (T5): ARTLUX_VIEW3D_RT=0 — a GPU that does not trace: three's screen-space transmission
//          (the ball shows the board behind it — shifted, not reversed —, the pane passes it, the deep block more amber);
//   haze / ss-haze (T6): a pane in haze, traced and without rays — the board through it as hazy as beside it, and the pool
//          two hung heads throw on the floor behind it as with no pane (nopane / ss-nopane).
//   deep / ss-deep: hung MAC Vipers (a barrel deeper than 0.3 m from the pivot) aimed down — the same pool traced as not.
//   shaded (T5): the Shaded look — real glass see-through, unbent (the board straight behind the ball).
//   photo (T4): the ball with Refine when still — the path tracer refracts through it: the board reversed again.
//
//   node scripts/test-engine-transmission.cjs --packaged <ArtLux.exe> [--assets <dir>] [--only a,b]

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const pk = process.argv.indexOf('--packaged');
const EXE = pk > 0 ? path.resolve(process.argv[pk + 1]) : null;
if (!EXE) { console.error('usage: node scripts/test-engine-transmission.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9416';
const WORK = path.join(os.tmpdir(), 'artlux-engine-transmission');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A mesh (positions, normals, indices) with one material, as an embedded glTF. */
function meshGltf(file, { pos, nrm, idx }, material, used = []) {
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint32Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  const n = pos.length / 3;
  const mn = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k))), mx = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, extensionsUsed: used, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: path.basename(file) }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [material],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: mn, max: mx },
      { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' }, { bufferView: 2, componentType: 5125, count: idx.length, type: 'SCALAR' }],
  }));
}
function box([sx, sy, sz]) {
  const pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const s = [sx, sy, sz];
  for (const [n, u, w] of faces) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push((0.5 * n[k] + 0.5 * a * u[k] + 0.5 * b * w[k]) * s[k]); nrm.push(...n); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { pos, nrm, idx };
}
function sphere(r, seg = 96, rings = 48) {
  const pos = [], nrm = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const th = Math.PI * j / rings;
    for (let i = 0; i <= seg; i++) {
      const ph = 2 * Math.PI * i / seg;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      nrm.push(...n); pos.push(...n.map((x) => x * r));
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);   // outward (counter-clockwise seen from outside)
  }
  return { pos, nrm, idx };
}
const unlit = (rgb) => [{ pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } }, ['KHR_materials_unlit']];
/** Real glass: transmission 1, ior 1.5; `thick` > 0 a volume (with an attenuation `att` {c, d}), 0 thin-walled. */
function glass(rough, thick, att) {
  const ext = { KHR_materials_transmission: { transmissionFactor: 1 }, KHR_materials_ior: { ior: 1.5 } };
  if (thick > 0) ext.KHR_materials_volume = { thicknessFactor: thick, ...(att ? { attenuationColor: att.c, attenuationDistance: att.d } : {}) };
  return [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: rough }, extensions: ext }, Object.keys(ext)];
}

/** The engine window, captured from the screen (CLIENT area, physical pixels). */
function capture(out) {
  const ps = path.join(WORK, 'capture.ps1');
  fs.writeFileSync(ps, `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref P p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public struct R { public int L, T, Rt, B; } public struct P { public int X, Y; } }
"@
[W]::SetProcessDPIAware() | Out-Null
$h = [W]::FindWindow([NullString]::Value, "ArtLux $([char]0x2014) 3D view (engine)")
if ($h -eq [IntPtr]::Zero) { Write-Output "NOWINDOW"; exit 0 }
[W]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 300
$r = New-Object W+R; [W]::GetClientRect($h, [ref]$r) | Out-Null
$p = New-Object W+P; [W]::ClientToScreen($h, [ref]$p) | Out-Null
$bmp = New-Object System.Drawing.Bitmap $r.Rt, $r.B
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($p.X, $p.Y, 0, 0, $bmp.Size)
$bmp.Save("${out.split(String.fromCharCode(92)).join('/')}", [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "OK $($r.Rt) $($r.B)"
`);
  return execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}"`).toString().trim();
}

/** view3d.rs Cam: a world point → client pixels. */
function toClient(eye, target, fov, p, w, h) {
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = norm(sub(target, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), v = sub(p, eye);
  const z = dot(v, f), t = Math.tan((fov * Math.PI / 180) / 2);
  return [((dot(v, r) / z / t / (w / h)) + 1) / 2 * w, (1 - dot(v, u) / z / t) / 2 * h];
}
const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };
const read = (f) => PNG.sync.read(fs.readFileSync(f));
function patch(img, eye, target, fov, p, r = 6) {
  const [cx, cy] = toClient(eye, target, fov, p, img.width, img.height).map(Math.round);
  const s = [0, 0, 0]; let n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
    const k = (y * img.width + x) * 4;
    for (let c = 0; c < 3; c++) s[c] += img.data[k + c];
    n++;
  }
  return s.map((v) => v / Math.max(n, 1));
}
function diff(a, b) { let s = 0; const n = Math.min(a.data.length, b.data.length); for (let k = 0; k < n; k++) if ((k & 3) !== 3) s += Math.abs(a.data[k] - b.data[k]); return s / (n * 0.75); }
const fmt = (c) => c.map((x) => x.toFixed(0)).join('/');

const ai = process.argv.indexOf('--assets');
const ASSETS = ai > 0 ? path.resolve(process.argv[ai + 1]) : null;
const A_SKY = ASSETS && path.join(ASSETS, 'kloofendal_48d_partly_cloudy_puresky_2k.hdr');
/** The sky's sun azimuth (degrees, three's equirect convention) — the panorama's brightest pixel (test-engine-sun's). */
async function sunAz(file) {
  const THREE = await import('three');
  const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
  const b = fs.readFileSync(file);
  const l = new HDRLoader(); l.setDataType(THREE.FloatType);
  const r = l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  let best = -1, bi = 0;
  for (let i = 0; i < r.width * r.height; i++) { const L = 0.2126 * r.data[i * 4] + 0.7152 * r.data[i * 4 + 1] + 0.0722 * r.data[i * 4 + 2]; if (L > best) { best = L; bi = i; } }
  return ((bi % r.width + 0.5) / r.width - 0.5) * 360;
}
let SUN_AZ = 0;
const CAM = { eye: [0, 1, 3], target: [0, 1, 0] };
const TOP = { eye: [0.3, 7.5, 2.5], target: [0, 0, 0] };
const FOV = 50;
const at = ([x, y, z]) => ({ x, y, z });
const R0 = { x: 0, y: 0, z: 0 };
// The board 2 m behind the glass: red on the left (x < 0), blue on the right.
function boardModels(white) {
  const out = [];
  if (white) {
    const f = path.join(WORK, 'board-white.gltf'); const [m, u] = unlit([0.9, 0.9, 0.9]); meshGltf(f, box([3, 1.6, 0.05]), m, u);
    out.push({ id: 'bw', name: 'Board', kind: 'mesh', path: f, position: at([0, 1, -2]), rotation: R0, scale: 1, visible: true });
  } else {
    const fr = path.join(WORK, 'board-red.gltf'); const [mr, ur] = unlit([0.8, 0.05, 0.05]); meshGltf(fr, box([1.5, 1.6, 0.05]), mr, ur);
    const fb = path.join(WORK, 'board-blue.gltf'); const [mb, ub] = unlit([0.05, 0.1, 0.8]); meshGltf(fb, box([1.5, 1.6, 0.05]), mb, ub);
    out.push({ id: 'br', name: 'Red', kind: 'mesh', path: fr, position: at([-0.75, 1, -2]), rotation: R0, scale: 1, visible: true },
      { id: 'bb', name: 'Blue', kind: 'mesh', path: fb, position: at([0.75, 1, -2]), rotation: R0, scale: 1, visible: true });
  }
  return out;
}
// T6: haze glows only where a beam lights it — two MAC 250s (the D0 bench's head), open white, hung BETWEEN the pane and
// the board (z −1), one on each sight line (through the pane, beside it), so the haze the old copy missed is bright.
// HUNG (mount ceiling — a real rig's head, yoke down) and aimed straight down (tilt 0.83 hung). T6 first stood them
// upright 2.6 m up, aimed down THROUGH THEIR OWN BASE: traced, the base rightly stopped every ray (no pool), and that
// read as a lighting bug. `deep`: a head whose barrel reaches past 0.3 m from its pivot (a MAC Viper's 0.33 m).
const HEADS = { 'martin/mac-250-beam': ['16bt', 13, { 'shutter-strobe': 35 / 255, dimmer: 1 }], 'martin/mac-viper-performance': ['bas', 32, { 'strobe-shutter': 35 / 255, 'dimmer-fade': 1 }] };
const hungHeads = (profileId) => [-0.48, -1.12].map((x, i) => ({ id: `fx_${i}`, name: `Head ${i + 1}`, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1 + HEADS[profileId][1] * i, ledCount: 1,
  reverse: false, colorData: [], profileId, profileMode: HEADS[profileId][0], controllerId: 'ctl_dmx', mount: 'ceiling',
  dmx: { ...HEADS[profileId][2], pan: 0.5, tilt: 0.83 }, position3D: { x, y: 2.6, z: -1 } }));
const VARIANTS = {
  none: { models: () => boardModels(false), pts: { left: [-0.25, 1, 0.43], right: [0.25, 1, 0.43] } },
  ball: { models: () => { const f = path.join(WORK, 'ball.gltf'); const [m, u] = glass(0, 1); meshGltf(f, sphere(0.5), m, u);
    return [...boardModels(false), { id: 'ball', name: 'Ball', kind: 'mesh', path: f, position: at([0, 1, 0]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.43], right: [0.25, 1, 0.43] } },
  // T5: WITHOUT RAYS (ARTLUX_VIEW3D_RT=0 — what a GPU that does not trace draws): three's screen-space transmission.
  'ss-ball': { extra: { ARTLUX_VIEW3D_RT: '0' }, models: () => { const f = path.join(WORK, 'ball.gltf'); const [m, u] = glass(0, 1); meshGltf(f, sphere(0.5), m, u);
    return [...boardModels(false), { id: 'ball', name: 'Ball', kind: 'mesh', path: f, position: at([0, 1, 0]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.43], right: [0.25, 1, 0.43] } },
  'ss-pane': { extra: { ARTLUX_VIEW3D_RT: '0' }, models: () => { const f = path.join(WORK, 'pane.gltf'); const [m, u] = glass(0, 0); meshGltf(f, box([1.2, 1.0, 0.01]), m, u);
    return [...boardModels(false), { id: 'pane', name: 'Pane', kind: 'mesh', path: f, position: at([0, 1, 0.4]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.4], right: [0.25, 1, 0.4] } },
  'ss-tint': { extra: { ARTLUX_VIEW3D_RT: '0' }, models: () => {
    const att = { c: [0.9, 0.55, 0.1], d: 0.3 };
    const fa = path.join(WORK, 'amber-thin.gltf'); const [ma, ua] = glass(0, 0.1, att); meshGltf(fa, box([0.5, 0.5, 0.1]), ma, ua);
    const fb = path.join(WORK, 'amber-deep.gltf'); const [mb, ub] = glass(0, 0.8, att); meshGltf(fb, box([0.5, 0.5, 0.8]), mb, ub);
    return [...boardModels(true), { id: 'ta', name: 'Thin', kind: 'mesh', path: fa, position: at([-0.6, 1, 0]), rotation: R0, scale: 1, visible: true },
      { id: 'tb', name: 'Deep', kind: 'mesh', path: fb, position: at([0.6, 1, 0]), rotation: R0, scale: 1, visible: true }]; },
    pts: { thin: [-0.6, 1, 0.05], deep: [0.6, 1, 0.4], board: [0, 1.6, -2] } },
  // T6: WHAT IS BEHIND GLASS, AS IF IT WERE NOT THERE — a big clear pane in haze, two heads between it and the board
  // throwing a pool on the floor behind it: the board (through it and beside it) and the pool (through it, and in the
  // same scene with no pane) must match. Without rays the glass once read a copy of the frame taken before the haze (the
  // haze stopped at the glass: a dark window through it) and was drawn before the AO (which read the glass's depth with
  // the floor's normal: the pool through a clear pane at 0.4 × itself). Traced too, for reference.
  // DEEP HEADS (after T6): hung MAC Vipers aimed down, traced and without rays, no glass — the pool must be the same. The
  // light's point is the head's pivot, inside its barrel, and the traced shadow ray stopped a fixed 0.3 m short of it: a
  // Viper's barrel reaches 0.33 m, so its own lens face caught the rays (pool 65 against 221). It stops at the face now.
  ...Object.fromEntries([['deep', {}], ['ss-deep', { ARTLUX_VIEW3D_RT: '0' }]].map(([k, extra]) =>
    [k, { haze: 1, heads: 'martin/mac-viper-performance', extra, models: () => boardModels(false), pts: { pool: [-0.8, 0, -1] } }])),
  ...Object.fromEntries([['haze', {}], ['ss-haze', { ARTLUX_VIEW3D_RT: '0' }]].flatMap(([k, extra]) => [
    [k, { haze: 1, extra, models: () => { const f = path.join(WORK, 'pane-big.gltf'); const [m, u] = glass(0, 0); meshGltf(f, box([2.0, 1.2, 0.01]), m, u);
      return [...boardModels(false), { id: 'pane', name: 'Pane', kind: 'mesh', path: f, position: at([0, 0.8, 0.4]), rotation: R0, scale: 1, visible: true }]; },
      pts: { through: [-0.6, 1, -2], beside: [-1.4, 1, -2], pool: [-0.8, 0, -1], dark: [0.6, 0, -1.5] } }],
    [k.replace('haze', 'nopane'), { haze: 1, extra, models: () => boardModels(false), pts: { through: [-0.6, 1, -2], beside: [-1.4, 1, -2], pool: [-0.8, 0, -1], dark: [0.6, 0, -1.5] } }]])),
  // T5: the SHADED look (one forward pass on any GPU): real glass see-through, unbent — the board straight behind it.
  shaded: { shaded: true, models: () => { const f = path.join(WORK, 'ball.gltf'); const [m, u] = glass(0, 1); meshGltf(f, sphere(0.5), m, u);
    return [...boardModels(false), { id: 'ball', name: 'Ball', kind: 'mesh', path: f, position: at([0, 1, 0]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.43], right: [0.25, 1, 0.43] } },
  // T4: the same ball in PHOTO mode (Refine when still): the path tracer refracts through it too.
  photo: { photo: true, models: () => { const f = path.join(WORK, 'ball.gltf'); const [m, u] = glass(0, 1); meshGltf(f, sphere(0.5), m, u);
    return [...boardModels(false), { id: 'ball', name: 'Ball', kind: 'mesh', path: f, position: at([0, 1, 0]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.43], right: [0.25, 1, 0.43] } },
  pane: { models: () => { const f = path.join(WORK, 'pane.gltf'); const [m, u] = glass(0, 0); meshGltf(f, box([1.2, 1.0, 0.01]), m, u);
    return [...boardModels(false), { id: 'pane', name: 'Pane', kind: 'mesh', path: f, position: at([0, 1, 0.4]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.4], right: [0.25, 1, 0.4], el: [-0.03, 1, 0.4], er: [0.03, 1, 0.4] } },
  rough: { models: () => { const f = path.join(WORK, 'pane-rough.gltf'); const [m, u] = glass(0.5, 0); meshGltf(f, box([1.2, 1.0, 0.01]), m, u);
    return [...boardModels(false), { id: 'pane', name: 'Pane', kind: 'mesh', path: f, position: at([0, 1, 0.4]), rotation: R0, scale: 1, visible: true }]; },
    pts: { left: [-0.25, 1, 0.4], right: [0.25, 1, 0.4], el: [-0.03, 1, 0.4], er: [0.03, 1, 0.4] } },
  tint: { models: () => {
    const att = { c: [0.9, 0.55, 0.1], d: 0.3 };
    const fa = path.join(WORK, 'amber-thin.gltf'); const [ma, ua] = glass(0, 0.1, att); meshGltf(fa, box([0.5, 0.5, 0.1]), ma, ua);
    const fb = path.join(WORK, 'amber-deep.gltf'); const [mb, ub] = glass(0, 0.8, att); meshGltf(fb, box([0.5, 0.5, 0.8]), mb, ub);
    return [...boardModels(true), { id: 'ta', name: 'Thin', kind: 'mesh', path: fa, position: at([-0.6, 1, 0]), rotation: R0, scale: 1, visible: true },
      { id: 'tb', name: 'Deep', kind: 'mesh', path: fb, position: at([0.6, 1, 0]), rotation: R0, scale: 1, visible: true }]; },
    pts: { thin: [-0.6, 1, 0.05], deep: [0.6, 1, 0.4], board: [0, 1.6, -2] } },
  // T3: the sun at +X, 48° up — each 1 m block's shadow on the floor past it on −X.
  shadow: { needs: 'assets', cam: TOP, env: () => ({ path: A_SKY, intensity: 1, rotation: SUN_AZ }),
    models: () => {
      const fo = path.join(WORK, 'block-opaque.gltf'); meshGltf(fo, box([1, 1, 1]), { pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0, roughnessFactor: 1 } });
      const fg = path.join(WORK, 'block-amber.gltf'); const [mg, ug] = glass(0, 1, { c: [0.9, 0.55, 0.1], d: 0.6 }); meshGltf(fg, box([1, 1, 1]), mg, ug);
      return [{ id: 'bo', name: 'Opaque', kind: 'mesh', path: fo, position: at([0, 0.5, -1.2]), rotation: R0, scale: 1, visible: true },
        { id: 'bg', name: 'Amber', kind: 'mesh', path: fg, position: at([0, 0.5, 1.2]), rotation: R0, scale: 1, visible: true }];
    },
    pts: { opaque: [-0.95, 0, -1.2], amber: [-0.95, 0, 1.2], open: [2.0, 0, 0] } },
};

async function run(tag) {
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const v = VARIANTS[tag];
  const models = v.models();
  const file = path.join(WORK, `tm-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: v.haze !== undefined ? hungHeads(v.heads ?? 'martin/mac-250-beam') : [], controllers: v.haze !== undefined ? [{ id: 'ctl_dmx', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }] : [],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models, lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: v.haze ?? 0, glowStrength: 0, render: { bloomStrength: 0 },
      refineStill: !!v.photo, ...(v.env ? { environmentMap: v.env() } : {}) },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' }, v.extra ?? {});
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${file}`], { env, stdio: ['ignore', log, log] });
  let browser = null, out = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button'))) break; await sleep(1000); }
    await sleep(4000);
    await page.evaluate(() => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === '3D')?.click(); });
    await sleep(5000);
    // The look is SET, not toggled: it outlives a run in the shared profile, so a blind click after the Shaded run turned
    // Rendered OFF for every run after it (aria-pressed says which it is).
    if (!await page.evaluate((want) => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); if (b && (b.getAttribute('aria-pressed') === 'true') !== want) b.click(); return !!b; }, !v.shaded)) note(false, `${tag}: the editor's look button`);
    await sleep(1500);
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, `${tag}: opened the engine window`);
    await sleep(4000);
    const C = v.cam ?? CAM;
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), C.eye, C.target, FOV);
    await cam();
    for (let i = 0; i < 60 && (fs.readFileSync(logf, 'utf8').match(/3D view loaded /g) || []).length < new Set(models.map((m) => m.path)).size; i++) await sleep(500);
    // The HDRI: its atlas, then (P5) its sun lifted out as a light — the engine's lines say so.
    if (v.env) for (let i = 0; i < 160 && !/bright part is lit as lights/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(1000); await cam();
    await sleep(v.photo ? 16000 : 6000);
    // The camera once more before the capture: a run once kept the editor's own view (the command raced the window).
    if (!v.photo) { await cam(); await sleep(1500); }
    const f = path.join(WORK, `tm-${tag}.png`);
    let img = null;
    for (let i = 0; i < 10; i++) {
      const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture: ${c}`);
      const now = read(f);
      if (img && diff(img, now) < 1.0) { img = now; break; }
      img = now;
      await sleep(2000);
    }
    out = {};
    for (const [k, p] of Object.entries(v.pts)) out[k] = patch(img, C.eye, C.target, FOV, p, k.startsWith('e') ? 2 : 6);
    console.log(`   ${tag}: ${Object.entries(out).map(([k, c]) => `${k} ${fmt(c)}`).join(', ')}`);
  } catch (e) {
    note(false, `${tag}: the run`, e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(1500);
  return out;
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const oi = process.argv.indexOf('--only');
  const only = oi > 0 ? process.argv[oi + 1].split(',') : null;
  if (A_SKY && fs.existsSync(A_SKY)) SUN_AZ = await sunAz(A_SKY);
  const r = {};
  for (const tag of Object.keys(VARIANTS)) {
    if (only && !only.includes(tag)) continue;
    if (VARIANTS[tag].needs === 'assets' && !(A_SKY && fs.existsSync(A_SKY))) { console.log(`   ${tag}: skipped (needs --assets with the sky HDRI)`); continue; }
    r[tag] = await run(tag);
  }
  const have = (...t) => t.every((k) => r[k]);
  const rb = (c) => c[0] - c[2];   // red minus blue: > 0 red, < 0 blue
  if (have('none')) note(rb(r.none.left) > 40 && rb(r.none.right) < -40, 'the board alone: red on the left, blue on the right', `left ${fmt(r.none.left)}, right ${fmt(r.none.right)}`);
  if (have('ball')) note(rb(r.ball.left) < -20 && rb(r.ball.right) > 20, 'a glass ball is a lens: the board behind it seen REVERSED (refracted in, and out at its real far side)', `left ${fmt(r.ball.left)}, right ${fmt(r.ball.right)}`);
  if (have('photo')) note(rb(r.photo.left) < -20 && rb(r.photo.right) > 20, 'photo mode (Refine when still) refracts through the ball too (T4)', `left ${fmt(r.photo.left)}, right ${fmt(r.photo.right)}`);
  if (have('pane')) note(rb(r.pane.left) > 30 && rb(r.pane.right) < -30, 'a thin-walled pane: the board straight through, unbent', `left ${fmt(r.pane.left)}, right ${fmt(r.pane.right)}`);
  if (have('pane', 'rough')) {
    const sharp = rb(r.pane.el) - rb(r.pane.er), soft = rb(r.rough.el) - rb(r.rough.er);
    note(sharp > 60 && soft < sharp * 0.6, 'frosted glass blurs what is seen through it', `red − blue across the edge: clear ${sharp.toFixed(0)}, frosted ${soft.toFixed(0)}`);
  }
  if (have('tint')) {
    const ratio = (c) => c[2] / Math.max(c[0], 1);
    note(ratio(r.tint.thin) < 0.95 && ratio(r.tint.deep) < ratio(r.tint.thin) * 0.6, 'amber glass: Beer’s law over the real distance inside (the deep block far more amber)',
      `blue / red: thin ${ratio(r.tint.thin).toFixed(2)} (${fmt(r.tint.thin)}), deep ${ratio(r.tint.deep).toFixed(2)} (${fmt(r.tint.deep)}), the board ${fmt(r.tint.board)}`);
  }
  // T5 — without rays (ARTLUX_VIEW3D_RT=0): three's screen-space transmission.
  if (have('ss-pane')) note(rb(r['ss-pane'].left) > 30 && rb(r['ss-pane'].right) < -30, 'without rays, a thin pane: the board straight through (screen-space)', `left ${fmt(r['ss-pane'].left)}, right ${fmt(r['ss-pane'].right)}`);
  // Screen-space bends by the refracted ray × the thickness HINT, sampled where it lands on screen — a shift, not the lens a
  // traced ball is: what it must do is show the frame behind the glass (before T5: the grey room, 52/52/52).
  if (have('ss-ball')) note(rb(r['ss-ball'].left) > 20 && rb(r['ss-ball'].right) < -20, 'without rays, the ball shows the board behind it (screen-space, not the room)', `left ${fmt(r['ss-ball'].left)}, right ${fmt(r['ss-ball'].right)}`);
  if (have('ss-tint')) {
    const ratio = (c) => c[2] / Math.max(c[0], 1);
    note(ratio(r['ss-tint'].deep) < ratio(r['ss-tint'].thin) * 0.6, 'without rays, amber glass deepens with its thickness (the spec’s hint)', `blue / red: thin ${ratio(r['ss-tint'].thin).toFixed(2)} (${fmt(r['ss-tint'].thin)}), deep ${ratio(r['ss-tint'].deep).toFixed(2)} (${fmt(r['ss-tint'].deep)})`);
  }
  for (const k of ['haze', 'ss-haze']) if (have(k)) {
    const L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const pre = k === 'haze' ? '' : 'without rays, ';
    const { through, beside, pool } = r[k];
    note(Math.abs(L(through) - L(beside)) < Math.max(12, 0.15 * L(beside)), `${pre}the board through a pane in haze as beside it (no window cut through the haze)`, `through ${fmt(through)}, beside ${fmt(beside)}`);
    const bare = r[k.replace('haze', 'nopane')];
    if (bare) note(L(bare.pool) > 60, `${pre}the hung heads throw a pool on the floor (no pane)`, fmt(bare.pool));
    // The dark stage floor away from the pool: its room reflection is nearly all it shows, and traced glass once dropped
    // it (g_env_spec, the glass pixel's own, reached the floor seen through it — 2 against 11).
    if (bare) note(Math.abs(L(r[k].dark) - L(bare.dark)) < Math.max(3, 0.2 * L(bare.dark)), `${pre}the dark floor through a clear pane as with no pane (its room reflection kept)`, `through ${fmt(r[k].dark)}, no pane ${fmt(bare.dark)}`);
    if (bare) note(Math.abs(L(pool) - L(bare.pool)) < 0.12 * L(bare.pool), `${pre}a lit floor through a clear pane as with no pane (not darkened by the AO or cut from the haze)`, `through ${fmt(pool)}, no pane ${fmt(bare.pool)}`);
  }
  if (have('deep') && have('ss-deep')) {
    const L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const [t, f] = [r.deep.pool, r['ss-deep'].pool];
    note(L(f) > 60 && Math.abs(L(t) - L(f)) < 0.12 * L(f), 'a deep head (a MAC Viper, hung, aimed down) lights its pool traced as without rays — its own barrel does not shadow it', `traced ${fmt(t)}, without rays ${fmt(f)}`);
  }
  if (have('shaded')) note(rb(r.shaded.left) > 20 && rb(r.shaded.right) < -20, 'the Shaded look: real glass see-through (the board straight behind it, not a solid or empty shell)', `left ${fmt(r.shaded.left)}, right ${fmt(r.shaded.right)}`);
  if (have('shadow')) {
    const L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const { opaque, amber, open } = r.shadow;
    note(L(opaque) < L(open) * 0.5, 'the opaque block casts the sun’s shadow', `floor ${L(opaque).toFixed(1)} against open ${L(open).toFixed(1)}`);
    note(L(amber) > L(opaque) + 5 && L(amber) < L(open) * 0.9, 'amber glass passes the sun, dimmed (T3: neither a hole nor a solid shadow)', `floor behind it ${L(amber).toFixed(1)}, opaque ${L(opaque).toFixed(1)}, open ${L(open).toFixed(1)}`);
    const warm = (c) => (c[0] - c[2]) / Math.max(L(c), 1);
    note(warm(amber) > warm(open) + 0.15, '… and TINTED: the light through it is amber', `(red − blue) / brightness: behind the glass ${warm(amber).toFixed(2)} (${fmt(amber)}), open floor ${warm(open).toFixed(2)} (${fmt(open)})`);
  }
  if (!Object.keys(r).length || !Object.values(r).every(Boolean)) note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine transmission: ${failures.length} FAILED` : 'engine transmission: all passed');
  process.exit(failures.length ? 1 : 0);
})();
