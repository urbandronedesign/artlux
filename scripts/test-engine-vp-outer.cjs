#!/usr/bin/env node
// VP3-3 — THE OUTER FRUSTUM UNDER THE INNER, with feather and overscan, in the engine alone (plans/virtual-production.md
// §6.1 steps 1–3, §5.2 for why overscan exists).
//
//   node scripts/test-engine-vp-outer.cjs [--engine <artlux-engine.exe>]
//
// Drives `artlux-engine --serve` as main does (stdio JSON) and feeds it FreeD on loopback. A 2 × 1.2 m plane at the
// origin wears an INNER source — surface A, solid RED — projected from tracked camera cam1 (FreeD: 2 m in front, fov
// 30°, `proj.follow`, soft 0.3), and an UNDER — surface B, solid BLUE. In BOTH of the engine's projected paths:
//   O. a calibrated projector OUTPUT (calib3d.rs), read back from its hold file;
//   V. the 3D VIEW (view3d.rs), a one-quad GLB, read back by `view3dSave`.
// Both watched from (0, 0, 3). Along the middle row:
//   1. under with NO proj (the mesh's own UVs): red inside cam1's footprint, blue outside it to the plane's edges;
//      the red/blue crossing at ndc 1 − soft/2 of the footprint (the edge ramp's midpoint), the 10–90 % blend band as
//      wide as the ramp predicts (calib3d: exactly — its sRGB is three's; the 3D view: loosely);
//   2. overscan 0.2 on cam1: the footprint (and so the crossing) grows by 1.2× — the predicted pixels;
//   3. the under PROJECTED from a FIXED camera (a stage eye: no port, rest pose = its stage, 5 m back, fov 20°): blue only
//      inside the eye's own footprint (±0.88 m), black beyond — and vpPose says the eye is fixed, ok, hz 0.
// Windows only. Opens two small windows briefly; spawns its own engine and kills only that pid.

const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', 'artlux-engine.exe');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }
const THREE = require(path.join(ROOT, 'node_modules', 'three'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));
const freed = require('./lib/freed.cjs');
const WORK = path.join(os.tmpdir(), 'artlux-engine-vp-outer');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// ── the assets ─────────────────────────────────────────────────────────────────────────────────────────────────────
const solid = (name, rgb) => {
  const f = path.join(WORK, `${name}.png`);
  const png = new PNG({ width: 64, height: 64 });
  for (let i = 0; i < 64 * 64; i++) png.data.set([...rgb, 255], i * 4);
  fs.writeFileSync(f, PNG.sync.write(png));
  return f;
};
const imgA = solid('red', [255, 0, 0]), imgB = solid('blue', [0, 0, 255]);
const PW = 2, PH = 1.2;
const glb = path.join(WORK, 'quad.glb');
{
  const pos = [-PW / 2, -PH / 2, 0, PW / 2, -PH / 2, 0, PW / 2, PH / 2, 0, -PW / 2, PH / 2, 0];
  const nrm = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1];
  const uv = [0, 1, 1, 1, 1, 0, 0, 0];
  const idx = [0, 1, 2, 0, 2, 3];
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
  const bin = Buffer.concat([f32(pos), f32(nrm), f32(uv), Buffer.from(new Uint16Array([...idx, 0, 0]).buffer)]);
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Screen' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 }] }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 48 }, { buffer: 0, byteOffset: 96, byteLength: 32 }, { buffer: 0, byteOffset: 128, byteLength: 12 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-PW / 2, -PH / 2, 0], max: [PW / 2, PH / 2, 0] },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  fs.writeFileSync(glb, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
}

// ── the cameras ────────────────────────────────────────────────────────────────────────────────────────────────────
const VIEW_FOV = 50, VIEW_Z = 3;
const watch = new THREE.PerspectiveCamera(VIEW_FOV, 1, 0.1, 100);
watch.position.set(0, 0, VIEW_Z); watch.updateMatrixWorld(true); watch.updateProjectionMatrix();
const ID = new THREE.Matrix4().toArray();
// A deliberately WRONG host placeholder (off to the side): what the engine draws must come from its tracker.
const placeholder = (() => {
  const c = new THREE.PerspectiveCamera(30, 1, 0.05, 250);
  c.position.set(-0.7, 0.3, 2); c.updateMatrixWorld(true); c.updateProjectionMatrix();
  return { view: new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).toArray(), eye: [-0.7, 0.3, 2] };
})();
const SOFT = 0.3, CAM_FOV = 30, CAM_D = 2, EYE_FOV = 20, EYE_D = 5;
const inner = { surface: 'sA', proj: { ...placeholder, soft: SOFT, cull: false, occlude: true, bias: 0.02, follow: 'cam1' } };
const underUV = { surface: 'sB' };
const underEye = { surface: 'sB', proj: { ...placeholder, soft: 0, cull: false, occlude: false, bias: 0.02, follow: 'eye' } };
const colOf = (x, W, a) => (W / 2) * (1 + x / (VIEW_Z * Math.tan(VIEW_FOV * Math.PI / 360) * a));
const pxPerM = (W, a) => (W / 2) / (VIEW_Z * Math.tan(VIEW_FOV * Math.PI / 360) * a);
const half = (fov, d, over = 0) => d * Math.tan(fov * Math.PI / 360) * (1 + over);
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };

// The middle row: per column r, b. Right side only (x > centre) — the picture is symmetric, the left mirrors it.
function row(px, w, h) {
  const y = Math.floor(h / 2), out = [];
  for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; out.push([px[i], px[i + 2]]); }
  return out;
}
function analyse(px, w, h, a) {
  const r = row(px, w, h), c0 = Math.floor(w / 2);
  const wt = (x) => { const [R, B] = r[x]; const lr = lin(R), lb = lin(B); return lr + lb < 1e-3 ? null : lr / (lr + lb); };
  // The red→blue crossing (the inner's w = ½) on each side, sub-pixel.
  const cross = (dir) => {
    for (let x = c0; x > 0 && x < w - 1; x += dir) {
      const p = wt(x), q = wt(x + dir);
      if (p != null && q != null && p >= 0.5 && q < 0.5) return x + dir * (p - 0.5) / (p - q);
    }
    return null;
  };
  // The 10–90 % band on the right.
  let lo = null, hi = null;
  for (let x = c0; x < w; x++) { const p = wt(x); if (p == null) continue; if (hi == null && p < 0.9) hi = x; if (lo == null && p < 0.1) { lo = x; break; } }
  // Where blue ends (the under's own edge, or the plane's): the first column right of the crossing with b < 60.
  const R = cross(1);
  let blueEnd = null;
  if (R != null) for (let x = Math.ceil(R) + 2; x < w; x++) if (r[x][1] < 60 && r[x][0] < 60) { blueEnd = x; break; }
  return { w, h, a, right: R, left: cross(-1), band: lo != null && hi != null ? lo - hi : null, blueEnd, mid: r[c0] };
}
function readHold(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString('latin1', 0, 8) !== 'ALPROJ01') return null;
    const seq = Number(b.readBigUInt64LE(8)), slot = b.readUInt32LE(16), w = b.readUInt32LE(20), h = b.readUInt32LE(24), len = b.readUInt32LE(28);
    return { seq, w, h, px: b.subarray(64 + slot * len, 64 + slot * len + len) };
  } catch { return null; }
}

(async () => {
  const HOLD = path.join(WORK, 'hold');
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_ENGINE_HOLD: HOLD, ARTLUX_NVWARP_PRETEND: '1' } });
  const lines = []; let buf = '', err = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { err += d; });
  const send = (o) => eng.stdin.write(JSON.stringify(o) + '\n');
  const waitFor = async (pred, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = lines.find(pred); if (l) return l; await sleep(20); } return null; };
  const quit = () => { try { send({ quit: true }); } catch { /* gone */ } setTimeout(() => { try { eng.kill(); } catch { /* gone */ } }, 1500); };
  try {
    const hello = await waitFor((l) => l.type === 'hello');
    ok(!!hello, `the engine said hello (${hello?.adapter})`);
    if (!hello) throw new Error('no engine');

    const sock = dgram.createSocket('udp4');
    const port = await new Promise((r) => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const p = s.address().port; s.close(); r(p); }); });
    const cams = (over) => send({ type: 'vp', cameras: [
      { id: 'cam1', port, axes: 'freed-zup', fovDeg: CAM_FOV, aspect: 1, near: 0.05, far: 250, overscan: over },
      // The stage eye: no port. Its rest pose is its stage placement — 5 m back, looking down −Z at the plane.
      { id: 'eye', fixed: true, axes: 'freed-zup', fovDeg: EYE_FOV, aspect: 1, near: 0.05, far: 250, stage: { t: [0, 0, EYE_D], r: [0, 0, 0, 1] } },
    ] });
    cams(0);

    const surfaces = [
      { id: 'sA', name: 'A', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: imgA } },
      { id: 'sB', name: 'B', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 1, content: { type: 'IMAGE', url: imgB } },
    ];
    let rev = 1;
    const scene = (under) => {
      const src = { ...inner, under };
      const venue = { proj: watch.projectionMatrix.toArray(), models: [{ id: 'pl', kind: 'plane', w: PW, h: PH,
        mv: new THREE.Matrix4().multiplyMatrices(watch.matrixWorldInverse, new THREE.Matrix4()).toArray(), world: ID, src }] };
      send({ type: 'doc', doc: { rev: ++rev, fixtures: [], surfaces, controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: 2.2, port: 6493,
        outputEnabled: false, sources: { sA: { kind: 'image', path: imgA }, sB: { kind: 'image', path: imgB } }, lights: [],
        projectors: [{ id: 'o1', name: 'VP outer', title: 'VP outer', surfaceId: 'sA', window: { x: 60, y: 60, width: 400, height: 400 }, output: {}, calib: venue }] } });
      send({ type: 'scene3d', models: [{ id: 'g', kind: 'glb', path: glb, matrix: ID, content: { src: [src], mesh: [0] } }], beams: { rendered: false, cones: false, haze: 0 } });
    };
    scene(underUV);
    send({ type: 'view3d', open: true, camera: { position: [0, 0, VIEW_Z], target: [0, 0, 0], fov: VIEW_FOV } });
    let ticking = true;
    (async () => { let k = 0; while (ticking) { send({ type: 'tick', rev, t: k++ / 30, brightness: 1 }); if (k % 30 === 0) send({ ping: k }); await sleep(33); } })();
    // cam1: FreeD Z-up y = −2000 mm → ArtLux (0, 0, 2), looking at the plane.
    (async () => { while (ticking) { sock.send(freed.encode({ camera: 1, pan: 0, tilt: 0, roll: 0, zoom: 0, focus: 0, user: 0, x: 0, y: -CAM_D * 1000, z: 0 }), port, '127.0.0.1'); await sleep(20); } })();

    let saveId = 0;
    const shoot3d = async () => {
      const id = ++saveId, file = path.join(WORK, `view-${id}.png`);
      send({ type: 'view3dSave', id, path: file });
      const r = await waitFor((l) => l.type === 'view3dSaved' && l.id === id, 15000);
      if (!r?.ok || !fs.existsSync(file)) return { err: r?.error || 'no answer' };
      const p = PNG.sync.read(fs.readFileSync(file));
      return analyse(p.data, p.width, p.height, p.width / p.height);
    };
    const holdFile = `${HOLD}.proj-o1`;
    const shootOut = async () => {
      const s0 = readHold(holdFile)?.seq ?? -1;
      const t0 = Date.now();
      let h = null;
      while (Date.now() - t0 < 1500) { h = readHold(holdFile); if (h && h.seq > s0) break; await sleep(100); }
      if (!h) return { err: 'no hold picture' };
      return analyse(h.px, h.w, h.h, 1);
    };
    const near = (got, want, tol) => got != null && Math.abs(got - want) <= tol;
    // The ramp's 10–90 % band in NDC: 1 − smoothstep goes 0.9 → 0.1 over t ∈ [0.1958, 0.8042] of the soft width.
    const BAND = 0.6084 * SOFT;
    const check = async (what, hw, eyeEdge) => {
      const o = await shootOut(), v = await shoot3d();
      for (const [tag, s, tolX, tolBand] of [['output', o, 2.5, 2.5], ['3D view', v, 4, null]]) {
        if (s.err) { ok(false, `${tag}: ${what} — ${s.err}`); continue; }
        const want = colOf((1 - SOFT / 2) * hw, s.w, s.a), wantL = colOf(-(1 - SOFT / 2) * hw, s.w, s.a);
        ok(s.mid[0] > 200 && s.mid[1] < 30, `${tag}: ${what} — the centre is the inner (red): rgb ${s.mid[0]},·,${s.mid[1]}`);
        ok(near(s.right, want, tolX) && near(s.left, wantL, tolX),
          `${tag}: ${what} — the inner/under crossing at ${s.left?.toFixed(1)} / ${s.right?.toFixed(1)} (predicted ${wantL.toFixed(1)} / ${want.toFixed(1)} of ${s.w})`);
        const band = BAND * hw * pxPerM(s.w, s.a);
        ok(tolBand != null ? near(s.band, band, tolBand) : (s.band != null && s.band >= band * 0.5 && s.band <= band * 1.6),
          `${tag}: ${what} — the feather's 10–90 % band ${s.band} px (the edge ramp predicts ${band.toFixed(1)})`);
        const end = colOf(eyeEdge, s.w, s.a);
        ok(near(s.blueEnd, end, tolX + 1), `${tag}: ${what} — the under ends at column ${s.blueEnd} (x = ${eyeEdge.toFixed(3)} m → ${end.toFixed(1)})`);
      }
    };

    await waitFor((l) => l.type === 'projOwns' && l.open > 0, 10000).then((l) => ok(!!l, `the output window opened (${l ? JSON.stringify(l.owned) : 'no projOwns'})`));
    for (let k = 0; k < 20; k++) { const v = await shoot3d(); if (v.right != null) break; await sleep(500); }
    await sleep(600);
    const h0 = half(CAM_FOV, CAM_D);
    await check('under on its own UVs', h0, PW / 2);
    cams(0.2);
    await sleep(800);
    const h1 = half(CAM_FOV, CAM_D, 0.2);
    await check('overscan 0.2 — the footprint × 1.2', h1, PW / 2);
    scene(underEye);
    await sleep(1200);
    const he = half(EYE_FOV, EYE_D);
    await check('under projected from a FIXED stage eye', h1, he);
    const pose = [...lines].reverse().find((l) => l.type === 'vpPose');
    const eye = pose?.cams?.find((c) => c.id === 'eye');
    ok(eye && eye.fixed === true && eye.ok === true && eye.hz === 0 && Math.abs(eye.pos?.[2] - EYE_D) < 1e-9,
      `vpPose: the stage eye is fixed, ok, hz 0, at its stage (${JSON.stringify(eye && { fixed: eye.fixed, ok: eye.ok, hz: eye.hz, pos: eye.pos })})`);
    ok(!/vp: port 0/.test(err), 'no socket was bound for the fixed camera');
    ticking = false;
    sock.close();
  } catch (e) {
    ok(false, String(e));
  } finally {
    quit();
    await sleep(1800);
    if (fails) console.log(`\n--- engine stderr (tail) ---\n${err.split('\n').slice(-40).join('\n')}`);
    console.log(fails ? `\n${fails} FAILED` : '\nall ok');
    process.exit(fails ? 1 : 0);
  }
})();
