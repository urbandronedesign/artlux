#!/usr/bin/env node
// G0 — GAUSSIAN SPLATS IN THE ENGINE'S 3D VIEW (plans/engine-g-gaussian-splats.md). A small splat scene — a RED WALL of
// flat splats 2 m back, an opaque BLUE box (a mesh) in front of part of it, a GREEN patch of splats in front of the box —
// loaded through G0's way in (ARTLUX_VIEW3D_SPLAT, a .splat file), seen in the Rendered look:
//   splats:   the wall is drawn (red where nothing is in front of it);
//             the box HIDES the wall behind it (blue — the splats are depth-tested against the meshes);
//             the green patch shows OVER the box (splats in front of a mesh are not hidden by it);
//             the wall's splats are sorted far to near (the green patch is in front of the wall where both are seen).
//   none:     the same project without the variable — no splats: where the wall was is the background.
//   shL/shR:  (G2-4) a .ply scan with SH degree 1 — its wall red seen from the left, blue from the right (purple
//             without SH: SPLAT_TEST_NO_SH=1 makes the right-hand check FAIL — the proof it measures the bands).
//   lodfull/lodcoarse: (G3-2) the scan through the LOD cut — near at the default budget every leaf; at a one-node
//             budget the merged root (fewer splats, read from the engine's stats), the wall still red where it was.
//
//   node scripts/test-engine-splats.cjs --packaged <ArtLux.exe>

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const pk = process.argv.indexOf('--packaged');
const EXE = pk > 0 ? path.resolve(process.argv[pk + 1]) : null;
if (!EXE) { console.error('usage: node scripts/test-engine-splats.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9417';
const WORK = path.join(os.tmpdir(), 'artlux-engine-splats');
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
const unlit = (rgb) => [{ pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } }, ['KHR_materials_unlit']];
/** The engine window, captured (CLIENT area, physical pixels). G1-3c: THIS RUN's window — found by its process (the
 *  artlux-engine.exe under the app this run started), and read with PrintWindow (the window's own pixels, whatever is
 *  over it): an operator's ArtLux open beside the test has a 3D window under the same title, and a title search or a
 *  screen copy measured THAT one. */
let RUN_PID = 0;
function capture(out) {
  const ps = path.join(WORK, 'capture.ps1');
  fs.writeFileSync(ps, `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public class W { public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public struct R { public int L, T, Rt, B; } }
"@
[W]::SetProcessDPIAware() | Out-Null
function Kids($id) { Get-CimInstance Win32_Process -Filter "ParentProcessId = $id" | ForEach-Object { $_; Kids $_.ProcessId } }
$eng = Kids ${RUN_PID} | Where-Object { $_.Name -eq 'artlux-engine.exe' } | Select-Object -First 1
if (-not $eng) { Write-Output "NOWINDOW"; exit 0 }
$epid = [uint32]$eng.ProcessId; $script:h = [IntPtr]::Zero
[W]::EnumWindows({ param($hw, $l) $p = 0; [W]::GetWindowThreadProcessId($hw, [ref]$p) | Out-Null; if ($p -eq $epid -and [W]::IsWindowVisible($hw)) { $sb = New-Object Text.StringBuilder 256; [W]::GetWindowText($hw, $sb, 256) | Out-Null; if ($sb.ToString() -match '3D view') { $script:h = $hw; return $false } }; return $true }, [IntPtr]::Zero) | Out-Null
if ($script:h -eq [IntPtr]::Zero) { Write-Output "NOWINDOW"; exit 0 }
$r = New-Object W+R; [W]::GetClientRect($script:h, [ref]$r) | Out-Null
$bmp = New-Object System.Drawing.Bitmap $r.Rt, $r.B
$g = [System.Drawing.Graphics]::FromImage($bmp); $dc = $g.GetHdc()
[W]::PrintWindow($script:h, $dc, 3) | Out-Null; $g.ReleaseHdc($dc)
$bmp.Save("${out.split(String.fromCharCode(92)).join('/')}", [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "OK $($r.Rt) $($r.B)"
`);
  return execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}"`).toString().trim();
}

/** G1-3c: a click POSTED to this run's engine window (no real cursor moves): the artlux-engine.exe whose parent is
 *  `appPid`, its visible 3D-view window, a move + press + release at client (x, y). */
/** The script that finds THIS run's engine 3D window (by process) and raises it (an inactive one holds posted input). */
function engineWinPs(appPid) {
  return `
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public class W3 { public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }
"@
[W3]::SetProcessDPIAware() | Out-Null
function Kids($id) { Get-CimInstance Win32_Process -Filter "ParentProcessId = $id" | ForEach-Object { $_; Kids $_.ProcessId } }
$eng = Kids ${appPid} | Where-Object { $_.Name -eq 'artlux-engine.exe' } | Select-Object -First 1
if (-not $eng) { Write-Output "NOENGINE"; exit 0 }
$epid = [uint32]$eng.ProcessId; $script:h = [IntPtr]::Zero
[W3]::EnumWindows({ param($hw, $l) $p = 0; [W3]::GetWindowThreadProcessId($hw, [ref]$p) | Out-Null; if ($p -eq $epid -and [W3]::IsWindowVisible($hw)) { $sb = New-Object Text.StringBuilder 256; [W3]::GetWindowText($hw, $sb, 256) | Out-Null; if ($sb.ToString() -match '3D view') { $script:h = $hw; return $false } }; return $true }, [IntPtr]::Zero) | Out-Null
if ($script:h -eq [IntPtr]::Zero) { Write-Output "NOWINDOW"; exit 0 }
if ($env:SPLAT_TEST_DEBUG) { [W3]::EnumWindows({ param($hw, $l) $p = 0; [W3]::GetWindowThreadProcessId($hw, [ref]$p) | Out-Null; if ($p -eq $epid) { $sb = New-Object Text.StringBuilder 256; [W3]::GetWindowText($hw, $sb, 256) | Out-Null; Write-Output ("  win " + $hw + " vis " + [W3]::IsWindowVisible($hw) + " '" + $sb.ToString() + "'") }; return $true }, [IntPtr]::Zero) | Out-Null; Write-Output ("  chose " + $script:h) }
# The window ACTIVE first: an inactive engine window holds posted clicks until it is activated (a real click activates
# it on its own — seen while the old capture, which raised the window, was what made this pass).
[W3]::SetForegroundWindow($script:h) | Out-Null; Start-Sleep -Milliseconds 200
`;
}
function engineClick(appPid, x, y) {
  const ps = path.join(WORK, 'click.ps1');
  fs.writeFileSync(ps, engineWinPs(appPid) + `$lp = [IntPtr](((${Math.round(y)}) -shl 16) -bor ((${Math.round(x)}) -band 0xffff))
[W3]::PostMessage($script:h, 0x0200, [IntPtr]0, $lp) | Out-Null; Start-Sleep -Milliseconds 80
[W3]::PostMessage($script:h, 0x0201, [IntPtr]1, $lp) | Out-Null; Start-Sleep -Milliseconds 80
[W3]::PostMessage($script:h, 0x0202, [IntPtr]0, $lp) | Out-Null
Write-Output "OK"
`);
  return execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}"`).toString().trim();
}

/** G1-3d: a DRAG posted to this run's engine window: press at (x0, y0), moves to (x1, y1), release. */
function engineDrag(appPid, x0, y0, x1, y1) {
  const ps = path.join(WORK, 'drag.ps1');
  const steps = 8;
  const moves = Array.from({ length: steps }, (_, i) => { const t = (i + 1) / steps; return [Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t)]; });
  fs.writeFileSync(ps, engineWinPs(appPid) + `
function Get-LParam($x, $y) { return [IntPtr]((($y) -shl 16) -bor (($x) -band 0xffff)) }
[W3]::PostMessage($script:h, 0x0200, [IntPtr]0, (Get-LParam ${Math.round(x0)} ${Math.round(y0)})) | Out-Null; Start-Sleep -Milliseconds 120
[W3]::PostMessage($script:h, 0x0201, [IntPtr]1, (Get-LParam ${Math.round(x0)} ${Math.round(y0)})) | Out-Null; Start-Sleep -Milliseconds 120
${moves.map(([x, y]) => `[W3]::PostMessage($script:h, 0x0200, [IntPtr]1, (Get-LParam ${x} ${y})) | Out-Null; Start-Sleep -Milliseconds 60`).join('\n')}
Start-Sleep -Milliseconds 200
[W3]::PostMessage($script:h, 0x0202, [IntPtr]0, (Get-LParam ${Math.round(x1)} ${Math.round(y1)})) | Out-Null
Write-Output "OK"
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
/** G7: a colour's blob in a view (rect = [x, y, w, h] in the image): its centroid from the view's centre and its area,
 *  both in units of the view's HEIGHT (so a wider or narrower view of the same camera reads the same). */
function redBlob(im, rect, hit) {
  const [rx, ry, rw, rh] = rect.map(Math.round);
  let n = 0, sx = 0, sy = 0;
  const X0 = Math.max(0, rx), X1 = Math.min(im.width, rx + rw), Y0 = Math.max(0, ry), Y1 = Math.min(im.height, ry + rh);
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    const k = (y * im.width + x) * 4; if (hit(k)) { n++; sx += x; sy += y; }
  }
  if (!n) return { cx: NaN, cy: NaN, area: 0, rbL: NaN, rbR: NaN };
  // G7-2: and red − blue on each side of the blob's centre (the SH wall turns its halves opposite ways).
  const mx = sx / n; let l = 0, ln = 0, r = 0, rn = 0;
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    const k = (y * im.width + x) * 4; if (!hit(k)) continue;
    const d = im.data[k] - im.data[k + 2]; if (x < mx) { l += d; ln++; } else { r += d; rn++; }
  }
  return { cx: (mx - rx - rw / 2) / rh, cy: (sy / n - ry - rh / 2) / rh, area: n / (rh * rh), rbL: l / Math.max(1, ln), rbR: r / Math.max(1, rn) };
}
/** The test wall's pixels: the red wall, or (the SH wall) anything clearly red-or-blue over green — purple, red or blue. */
function wallHit(im, v) {
  const d = im.data;
  return v.shScan ? (k) => d[k] + d[k + 2] > 150 && d[k + 1] < 0.45 * Math.max(d[k], d[k + 2]) && d[k + 2] > 40 && d[k] > 40
    : (k) => d[k] > 120 && d[k] > 2 * d[k + 1] && d[k] > 2 * d[k + 2];
}
// G9-1: A SCAN HOSTED FOR STREAMING — this run's own web server on NET_PORT, serving WORK's built caches with byte ranges,
// optionally THROTTLED (net.rate bytes a second) or DOWN (net.up false: every request is cut). It counts what it served.
const NET_PORT = 9418;
const net = { rate: 0, up: true, served: 0, requests: 0, whole: false };
const netServer = http.createServer((req, res) => {
  if (!net.up) { req.socket.destroy(); return; }
  const f = path.join(WORK, decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, ''));
  if (!f.startsWith(WORK) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  const size = fs.statSync(f).size;
  const m = /^bytes=(\d+)-(\d+)?$/.exec(req.headers.range || '');
  const whole = !m || net.whole;
  const a = whole ? 0 : +m[1], b = whole ? size - 1 : Math.min(m[2] ? +m[2] : size - 1, size - 1);
  net.requests++; net.served += b - a + 1;
  res.writeHead(whole ? 200 : 206, whole ? { 'Content-Length': size } : { 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes' });
  const body = fs.readFileSync(f).subarray(a, b + 1);
  if (!net.rate) { res.end(body); return; }
  // Throttled: a tenth of a second's worth at a time (at most 16 KB), every tenth of a second.
  let at = 0; const step = Math.max(256, Math.min(16384, Math.floor(net.rate / 10)));
  const tick = () => { if (at >= body.length) { res.end(); return; } res.write(body.subarray(at, at + step)); at += step; setTimeout(tick, (1000 * step) / net.rate); };
  tick();
});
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
/** A quarter of a four-views capture (col, row: 0 or 1), split as the engine splits it (pane_rect). */
function quarter(im, col, row) {
  const w0 = Math.floor(im.width / 2), h0 = Math.floor(im.height / 2);
  const x0 = col ? w0 : 0, y0 = row ? h0 : 0, w = col ? im.width - w0 : w0, h = row ? im.height - h0 : h0;
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) im.data.copy(data, y * w * 4, ((y0 + y) * im.width + x0) * 4, ((y0 + y) * im.width + x0 + w) * 4);
  return { width: w, height: h, data };
}
const redShare = (im) => { let red = 0; for (let k = 0; k < im.data.length; k += 4) if (im.data[k] > 120 && im.data[k] > 2 * im.data[k + 1] && im.data[k] > 2 * im.data[k + 2]) red++; return red / (im.width * im.height); };
function diff(a, b) { let s = 0; const n = Math.min(a.data.length, b.data.length); for (let k = 0; k < n; k++) if ((k & 3) !== 3) s += Math.abs(a.data[k] - b.data[k]); return s / (n * 0.75); }
const fmt = (c) => c.map((x) => x.toFixed(0)).join('/');


const CAM = { eye: [0, 1, 3], target: [0, 1, 0] };
const FOV = 50;
const at = ([x, y, z]) => ({ x, y, z });
const R0 = { x: 0, y: 0, z: 0 };

/** antimatter15's .splat: position f32×3, scale f32×3, RGBA u8, rotation u8×4 ((q·128)+128, w x y z). */
function writeSplat(file, splats) {
  const b = Buffer.alloc(splats.length * 32);
  splats.forEach(({ p, s, c, a }, i) => {
    const o = i * 32;
    // A .splat is in PLY space (G1: read turned 180° about Z, as SuperSplat shows it) — written as (−x, −y, z) so it
    // lands at p in ArtLux. The identity rotation stays one (a half turn about Z keeps a Z-thin splat Z-thin).
    [-p[0], -p[1], p[2]].forEach((v, k) => b.writeFloatLE(v, o + 4 * k)); s.forEach((v, k) => b.writeFloatLE(v, o + 12 + 4 * k));
    c.forEach((v, k) => b.writeUInt8(Math.round(v * 255), o + 24 + k)); b.writeUInt8(Math.round(a * 255), o + 27);
    [255, 128, 128, 128].forEach((v, k) => b.writeUInt8(v, o + 28 + k));   // identity: the thin axis is Z (facing the camera)
  });
  fs.writeFileSync(file, b);
}
/** A flat patch of splats (thin along Z) over x0..x1 × y0..y1 at z, every `step` metres. */
const patchOf = (x0, x1, y0, y1, z, step, c) => {
  const out = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) for (let y = y0; y <= y1 + 1e-6; y += step) out.push({ p: [x, y, z], s: [step * 0.7, step * 0.7, step * 0.05], c, a: 0.95 });
  return out;
};
/** A flat patch on the FLOOR: identity rotation, thin along Y by its SCALE (a half turn about Z — the PLY-space write —
 *  keeps a Y-thin splat Y-thin). */
const patchOfFloor = (x0, x1, z0, z1, y, step, c) => {
  const out = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) for (let z = z0; z <= z1 + 1e-6; z += step) out.push({ p: [x, y, z], s: [step * 0.7, step * 0.05, step * 0.7], c, a: 0.95 });
  return out;
};
const SPLATS = path.join(WORK, 'scene.splat');
/** G2-4: a 3DGS trainer's .ply with SH degree 1 — the wall's colour depends on where it is seen from. Written in PLY
 *  space (x, y negated: the reader turns it 180° about Z), so its SH turn too: the band-1 basis term −c1·x flips sign
 *  with x, so a PLY coefficient a is −a in ArtLux. `shx` is the ArtLux coefficient of −c1·x per channel. */
const SH_C0 = 0.28209479;
function writePlySh(file, splats) {
  const props = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', ...Array.from({ length: 9 }, (_, i) => `f_rest_${i}`), 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];
  const head = ['ply', 'format binary_little_endian 1.0', `element vertex ${splats.length}`, ...props.map((p) => `property float ${p}`), 'end_header', ''].join('\n');
  const b = Buffer.alloc(splats.length * props.length * 4);
  splats.forEach(({ p, s, c, a, shx }, i) => {
    // f_rest is channel-major: red's three band-1 coefficients (−c1·y, c1·z, −c1·x), then green's, then blue's.
    const rest = [0, 0, -shx[0], 0, 0, -shx[1], 0, 0, -shx[2]];
    const v = [-p[0], -p[1], p[2], ...c.map((x) => (x - 0.5) / SH_C0), ...rest, Math.log(a / (1 - a)), ...s.map(Math.log), 1, 0, 0, 0];
    v.forEach((x, k) => b.writeFloatLE(x, (i * props.length + k) * 4));
  });
  fs.writeFileSync(file, Buffer.concat([Buffer.from(head, 'latin1'), b]));
}
const SPLATS_SH = path.join(WORK, 'scene-sh.ply');
// G3-4: a BIG scan (~400k splats: a dense 6 × 3 m red wall and a floor) — big enough for a budget to bite.
const SPLATS_BIG = path.join(WORK, 'scene-big.splat');
// G4-2: a SPARSE floor (small splats 8 cm apart: gaps between them, their soft edges under half a pixel's cover) — a
// thin part of a real capture, where most of a lit pool is FRINGE.
const SPLATS_SPARSE = path.join(WORK, 'scene-sparse.splat');
// G5-1: a scanned floor and a small scanned TABLE TOP lying flat 0.8 m over it — for the scan's own shadow.
const SPLATS_TABLE = path.join(WORK, 'scene-table.splat');
const VARIANTS = {
  splats: { splat: true, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], greenWall: [-0.6, 1.0, -1.5] } },
  none: { splat: false, pts: { wall: [-1.0, 1.4, -2] } },
  // G1-2: the same capture as a PROJECT MODEL (kind 'splat') — main builds its cache, the editor shows its points, the
  // engine draws it through the model's matrix. `moved`: the model raised 0.6 m — the wall's foot moves with it.
  model: { splat: false, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], greenWall: [-0.6, 1.0, -1.5], foot: [-1.0, 0.4, -2], above: [-1.0, 2.2, -2] } },
  // G7: the editor's OWN splats (splatDraw.ts — not the point preview) and the engine frame the same capture at the
  // same place: the engine's window is given the EDITOR'S camera, and the red wall's centroid (in units of the view's
  // height, from its centre — the two views' aspects differ) and its size must agree. Measured 2026-12-03: centroid equal
  // to 3 decimals, area 0.165 vs 0.166; the point preview in its place read 0.153 (92 % — a dotted wall), so the
  // area band is 5 %, and the splat count says outright which the editor drew.
  framed: { splat: false, scan: { position: at([0, 0, 0]) }, editorCam: true, pts: { wall: [-1.0, 1.4, -2] } },
  // G7-2: the SH wall (red seen from its left, blue from its right) framed the same way: the editor's own splats turn
  // its two halves the way the engine does — the right half (seen from the left of it) redder, the left half bluer.
  framedSH: { splat: false, shScan: true, scan: { position: at([0, 0, 0]) }, editorCam: true, boxPt: [0.5, 1.0, -0.95], pts: { wall: [-0.5, 1.4, -2] } },
  moved: { splat: false, scan: { position: at([0, 0.6, 0]) }, pts: { foot: [-1.0, 0.4, -2], above: [-1.0, 2.2, -2] } },
  // G1-3: CROPPED in the project to the scan's left half (its own coordinates) — the wall's right half is gone in the
  // engine window, its left half stays.
  crop: { splat: false, scan: { position: at([0, 0, 0]), crop: { on: true, min: [-2, -1, -3], max: [0, 3, 1] } }, pts: { left: [-1.0, 1.4, -2], right: [1.2, 1.5, -2] } },
  // G1-3: TILTED 20° about X in the project, then levelled by the Scan card's "Level to floor" (the button itself, on
  // the scan's preview) — the wall stands again as in `model`.
  level: { splat: false, scan: { position: at([0, 0, 0]), rotation: { x: 20, y: 0, z: 0 } }, level: true, pts: { wall: [-1.0, 1.4, -2], foot: [-1.0, 0.4, -2], above: [-1.0, 2.2, -2] } },
  // G1-3c: TILTED 20°, then "Pick floor (3 points)" answered by three clicks IN THE ENGINE'S WINDOW (the owner could not
  // pick in the detached view): posted to this run's own engine window (found by its process — an operator's ArtLux
  // may have one open under the same title), at the floor points projected through the window's camera.
  // G1-3d: the crop box's +X face HANDLE dragged in the ENGINE window from x 2 to x 0 (press, moves, release posted to
  // this run's window): the wall's right half is cut away live and on release, its left half stays.
  cropdrag: { splat: false, scan: { position: at([0, 0, 0]), crop: { on: true, min: [-2, -1, -3], max: [2, 3, 1] } }, select: true, cropDrag: { from: [2, 1, -1], to: [0, 1, -1] },
    pts: { left: [-1.0, 1.4, -2], right: [1.2, 1.5, -2] } },
  // G2-2: the scan's DEPTH is the frame's — an LED tape BEHIND the splat wall (drawn forward, after the splats) is hidden
  // by it; a tape in FRONT of the wall still shows. (Before G2-2 the wall wrote no depth: the hidden tape showed through.)
  leds: { splat: false, scan: { position: at([0, 0, 0]) }, leds: [['behind', [-0.9, 1.6, -2.5]], ['front', [0.9, 1.6, -1.6]]],
    pts: { eBehind: [-0.9, 1.6, -2.5], eFront: [0.9, 1.6, -1.6] } },
  // G2-3: the SHADED look (the forward 4x MSAA frame) draws the scan too, solid as in Rendered: the wall, the box over
  // it, the green patches over both, and the LED tapes - behind the wall hidden, in front shown.
  shaded: { splat: false, shaded: true, scan: { position: at([0, 0, 0]) }, leds: [['behind', [-0.9, 1.6, -2.5]], ['front', [0.9, 1.6, -1.6]]],
    pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], greenWall: [-0.6, 1.0, -1.5], eBehind: [-0.9, 1.6, -2.5], eFront: [0.9, 1.6, -1.6] } },
  // G2-3: the FOUR VIEWS - the Perspective quarter (top right) shows it as the one view does, and the flat Front pane
  // (bottom left, orthographic, looking along -Z at the wall's face) shows the red wall.
  quad: { splat: false, shaded: true, quad: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5] } },
  // G2-4: VIEW-DEPENDENT COLOUR — a wall whose SH makes it red seen from the left and blue seen from the right (its base
  // colour is a purple: without SH both sides read the same). Two cameras, the same scan.
  shL: { splat: false, shScan: true, cam: { eye: [-3, 1.2, 1], target: [0, 1.2, -1.5] }, boxPt: [0.5, 1.0, -0.95], scan: { position: at([0, 0, 0]) }, pts: { wall: [-0.5, 1.4, -2] } },
  shR: { splat: false, shScan: true, cam: { eye: [3, 1.2, 1], target: [0, 1.2, -1.5] }, boxPt: [0.5, 1.0, -0.95], scan: { position: at([0, 0, 0]) }, pts: { wall: [0.5, 1.4, -2] } },
  // G3-2: the scan (~36k splats: a tree of 16k-splat nodes) through the CUT — `lodfull` at the default budget draws every
  // leaf (the camera is near: every merged voxel looks bigger than a pixel); `lodcoarse` at a budget of ONE node draws
  // the merged root — fewer splats than the leaves, and the wall still a red wall (the merge keeps its coverage).
  lodfull: { splat: false, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_ENGINE_STATS: '1' }, stats: true, pts: { wall: [-1.0, 1.4, -2], above: [-1.0, 2.2, -2] } },
  lodcoarse: { splat: false, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_ENGINE_STATS: '1', ARTLUX_VIEW3D_SPLAT_BUDGET: '16384' }, stats: true, pts: { wall: [-1.0, 1.4, -2], above: [-1.0, 2.2, -2] } },
  // G3-4: the project's Rendering ▸ Scans ▸ Splat budget reaches the engine — the big scan at the default budget (its cut
  // well past 250k) and at the setting's least, 0.25 M (its cut held under it, the wall still drawn).
  lodbig: { splat: false, big: true, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_ENGINE_STATS: '1' }, stats: true, pts: { wall: [-1.0, 1.4, -2] } },
  // G9-1: the scan OPENED FROM A URL (its cache hosted on this run's server): drawn in the engine window and the editor
  // as from its file. `urlbig`: the big scan through a 4 MB/s link — its first frame comes before it has downloaded
  // (coarse first) and the frames keep their pace while the nodes arrive. `urloff`: the server DOWN — the scan opens from
  // what this machine fetched in `url` (run after it: one profile).
  url: { splat: false, urlScan: 'scene.alsplat', scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], above: [-1.0, 2.2, -2] } },
  // (urloff BEFORE urlbig: urlbig empties the shared download cache to make its engine cross the link — after it,
  // nothing of `url`'s would be left to open offline.)
  urloff: { splat: false, urlScan: 'scene.alsplat', netDown: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  urlbig: { splat: false, urlScan: 'scene-big.alsplat', netRate: 4e6, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_ENGINE_STATS: '1' }, stats: true, pts: { wall: [-1.0, 1.4, -2] } },
  // G9-2: a PlayCanvas STREAMED SOG (lod-meta.json over chunk folders — the engine's --splat-write-lodsog of the test
  // scan: level 0 in two chunks, level 1 every 8th splat). `lodsog`: the folder on disk, drawn as the scan. `lodsogurl`:
  // the folder on this run's server at 1 KB/s a connection (its finest level ~25 s: the engine window opens on the coarse one) — main builds the COARSE level first (the venue at once), then the
  // finest, and the engine ends on the full scan. `lodsogoff`: the server down — it opens from the mirror (after url).
  lodsog: { splat: false, scanPath: path.join(WORK, 'lodsog', 'lod-meta.json'), lodsogEditor: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], above: [-1.0, 2.2, -2] } },
  lodsogurl: { splat: false, urlScan: 'lodsog/lod-meta.json', netRate: 1000, lodsog: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  lodsogoff: { splat: false, urlScan: 'lodsog/lod-meta.json', netDown: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  // G9-3: the test scan as a Spark .RAD (the engine's --splat-write-rad: a tree over it in Spark's layout, chunks of 4 096
  // so chunk 0 is a coarse cut) and as a 3D TILES tileset (--splat-write-tiles: a coarse root, two halves — one SPZ, one
  // through an external tileset — and the site PLACED ON THE GLOBE, an ENU frame at Nantes, which reading must undo).
  // Each on disk, hosted (netFrac: a link at a fortieth of the files' size a second — the full scan takes ~40 s, after the engine window has opened, its coarse
  // look a fraction), and with the server down. The same checks as the Streamed SOG's.
  rad: { splat: false, scanPath: path.join(WORK, 'rad', 'scene.rad'), lodsogEditor: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], above: [-1.0, 2.2, -2] } },
  radurl: { splat: false, urlScan: 'rad/scene.rad', netFrac: 40, lodsog: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  radoff: { splat: false, urlScan: 'rad/scene.rad', netDown: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  tiles: { splat: false, scanPath: path.join(WORK, 'tiles', 'tileset.json'), lodsogEditor: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], green: [0.4, 1.0, -0.5], above: [-1.0, 2.2, -2] } },
  tilesurl: { splat: false, urlScan: 'tiles/tileset.json', netFrac: 40, lodsog: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  tilesoff: { splat: false, urlScan: 'tiles/tileset.json', netDown: true, scan: { position: at([0, 0, 0]) }, pts: { wall: [-1.0, 1.4, -2], box: [0.8, 1.15, -0.95], above: [-1.0, 2.2, -2] } },
  lodsetting: { splat: false, big: true, scan: { position: at([0, 0, 0]) }, render: { splatBudget: 0.25 }, env: { ARTLUX_ENGINE_STATS: '1' }, stats: true, pts: { wall: [-1.0, 1.4, -2] } },
  // G4-1: the scan RELIT — at house 0 with the Room fill at 0 (a true blackout) a wash 1.5 m over the floor lights a pool
  // there; the floor away from it and the wall are dark. `relit1`: house 1 — the wall as captured. With
  // SPLAT_TEST_NO_RELIT=1 (ARTLUX_VIEW3D_SPLAT_RELIT=0, every scan as captured) the blackout checks FAIL.
  relit0: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0.9, 1.5, -0.5], pts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] } },
  // G6: the same with the bounce off (ARTLUX_VIEW3D_BOUNCE=0) — the BLACKOUT is direct light's; with the bounce on, rays
  // see the scan and the pool's light bounces onto its wall (relit0's wall is lit by it — that is G6's colour bleed).
  relit0nb: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0.9, 1.5, -0.5], env: { ARTLUX_VIEW3D_BOUNCE: '0' }, pts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] } },
  // G7-2b: the RELIT scan in the EDITOR's Rendered look, framed from the editor's camera: its wash lights a pool on the
  // scanned floor there as in the engine, the floor away from it and the wall stay dark (house 0, the room fill off).
  // `framedRelit1`: house 1 — the editor shows the capture again (the wall as captured).
  framedRelit: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0.9, 1.5, -0.5], editorCam: true, edPts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] }, pts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] } },
  framedRelit1: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1 }, par: [0.9, 1.5, -0.5], editorCam: true, edPts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] }, pts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] } },
  relit1: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1 }, par: [0.9, 1.5, -0.5], pts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] } },
  // G4-2: the wash's pool on the SPARSE floor at house 0 — with the fringe lit (`fringe`) and without (`fringeoff`,
  // ARTLUX_VIEW3D_SPLAT_FRINGE=0): pixels at the splats' soft edges are brighter with it, none darker.
  fringe: { splat: false, sparse: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 1.5, -1], dimmer: 0.25, cam: { eye: [0, 2.2, 0.2], target: [0, 0, -1] }, noCamCheck: true, pts: { pool: [0, 0, -1] }, patchR: 24 },
  fringeoff: { splat: false, sparse: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 1.5, -1], dimmer: 0.25, cam: { eye: [0, 2.2, 0.2], target: [0, 0, -1] }, noCamCheck: true, env: { ARTLUX_VIEW3D_SPLAT_FRINGE: '0' }, pts: { pool: [0, 0, -1] }, patchR: 24 },
  // G4-2: SHINE — the same scanned floor at house 1, matte (shine 0: roughness 0.9) and polished (shine 1: 0.2 — it
  // takes the room's reflections; the scan itself is not in the traced scene until G6, so not the red wall yet).
  shine0: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1, shine: 0 }, pts: { floor: [-1.0, 0, -1.75] } },
  shine1: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1, shine: 1 }, pts: { floor: [-1.0, 0, -1.75] } },
  // G5-1: THE SCAN CASTS — a wash over the scanned table top: the scanned floor under it in its shadow, the floor beside
  // it lit, the table top itself lit (no self-shadowing); `shadowoff` (ARTLUX_VIEW3D_SPLAT_SHADOWS=0): no shadow.
  shadow: { splat: false, table: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, pts: { under: [0, 0, -1], beside: [-0.55, 0, -1], top: [0, 0.8, -1] } },
  shadowoff: { splat: false, table: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_SPLAT_SHADOWS: '0' }, pts: { under: [0, 0, -1], beside: [-0.55, 0, -1], top: [0, 0.8, -1] } },
  // G5-2: A SCAN CUTS A BEAM — haze, the wash's beam drawn: the air under the scanned table top is in its shadow (the
  // haze's shadow rays / the atlas see the stand-in), the air above it lit; with the scan's shadows off, both lit.
  // The view looks past the floor patch into black (no environment), so the samples are the haze alone.
  beamcut: { splat: false, table: true, haze: 0.15, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_BEAMS: '1' }, pts: { under: [0, 0.4, -1], beside: [-0.45, 0.4, -1], above: [0, 1.6, -1] } },
  beamcutoff: { splat: false, table: true, haze: 0.15, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_BEAMS: '1', ARTLUX_VIEW3D_SPLAT_SHADOWS: '0' }, pts: { under: [0, 0.4, -1], beside: [-0.45, 0.4, -1], above: [0, 1.6, -1] } },
  beamcutraster: { splat: false, table: true, haze: 0.15, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_BEAMS: '1', ARTLUX_VIEW3D_RT: '0' }, pts: { under: [0, 0.4, -1], beside: [-0.45, 0.4, -1], above: [0, 1.6, -1] } },
  beamcutrasteroff: { splat: false, table: true, haze: 0.15, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_BEAMS: '1', ARTLUX_VIEW3D_RT: '0', ARTLUX_VIEW3D_SPLAT_SHADOWS: '0' }, pts: { under: [0, 0.4, -1], beside: [-0.45, 0.4, -1], above: [0, 1.6, -1] } },
  // G6: RAYS SEE A SCAN — a mirror slab on the scanned floor shows the scan's wall (the stand-in hit, its splats'
  // colours); `mirroroff` (ARTLUX_VIEW3D_SPLAT_RAYS=0, G5's casters only): the mirror shows no wall.
  mirror: { splat: false, mirror: true, scan: { position: at([0, 0, 0]) }, pts: { inmirror: [-1, 0.02, -0.5], wall: [-1.0, 1.4, -2], floor: [0.6, 0, -0.5] } },
  // G6: photo mode (R2's paths) over the same — the scan and its reflection converge (no black, no fireflies left).
  mirrorphoto: { splat: false, mirror: true, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_VIEW3D_PHOTO: '1' }, pts: { inmirror: [-1, 0.02, -0.5], wall: [-1.0, 1.4, -2], floor: [0.6, 0, -0.5] } },
  mirrorphotooff: { splat: false, mirror: true, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_VIEW3D_PHOTO: '1', ARTLUX_VIEW3D_SPLAT_RAYS: '0' }, pts: { inmirror: [-1, 0.02, -0.5], wall: [-1.0, 1.4, -2], floor: [0.6, 0, -0.5] } },
  // G6: the scan RELIT at house 1 — what the mirror shows is the relit hit (albedo lit + the capture × house): still the wall.
  mirrorrelit: { splat: false, mirror: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1 }, pts: { inmirror: [-1, 0.02, -0.5], wall: [-1.0, 1.4, -2], floor: [0.6, 0, -0.5] } },
  // G6: a POLISHED scan reflecting itself — relit at house 1, Shine 1: its floor just below its wall shows the wall (rays
  // from the scan's own pixels hit its stand-in); `selfrefloff` (ARTLUX_VIEW3D_SPLAT_RAYS=0) shows nothing of it.
  selfrefl: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1, shine: 1 }, pts: { nearwall: [-1, 0, -1.7], away: [-1, 0, -0.2] } },
  selfrefloff: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 1, shine: 1 }, env: { ARTLUX_VIEW3D_SPLAT_RAYS: '0' }, pts: { nearwall: [-1, 0, -1.7], away: [-1, 0, -0.2] } },
  mirroroff: { splat: false, mirror: true, scan: { position: at([0, 0, 0]) }, env: { ARTLUX_VIEW3D_SPLAT_RAYS: '0' }, pts: { inmirror: [-1, 0.02, -0.5], wall: [-1.0, 1.4, -2], floor: [0.6, 0, -0.5] } },
  // G5-2: the same without ray tracing (ARTLUX_VIEW3D_RT=0) — the stand-in drawn into the spot's shadow atlas.
  shadowraster: { splat: false, table: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_RT: '0' }, pts: { under: [0, 0, -1], beside: [-0.55, 0, -1], top: [0, 0.8, -1] } },
  shadowrasteroff: { splat: false, table: true, scan: { position: at([0, 0, 0]) }, look: { look: 'relit', house: 0 }, render: { envIntensity: 0 }, par: [0, 2.5, -1], dimmer: 0.4, env: { ARTLUX_VIEW3D_RT: '0', ARTLUX_VIEW3D_SPLAT_SHADOWS: '0' }, pts: { under: [0, 0, -1], beside: [-0.55, 0, -1], top: [0, 0.8, -1] } },
  captured: { splat: false, scan: { position: at([0, 0, 0]) }, look: { look: 'captured' }, par: [0.9, 1.5, -0.5], pts: { wall: [-1.0, 1.4, -2], pool: [0.9, 0, -0.5], away: [-1.0, 0, -0.5] } },
  // G4-1, for LOOKING (only with SPLAT_TEST_TRUCK=<a real capture>): that capture relit at house 0.15 by two washes, its
  // frame kept (sp-truck.png in the work folder) — no checks.
  ...(process.env.SPLAT_TEST_TRUCK ? { truck: { splat: false, scanPath: process.env.SPLAT_TEST_TRUCK, scan: process.env.SPLAT_TEST_POSE ? JSON.parse(process.env.SPLAT_TEST_POSE) : { position: at([0, 0, 0]) }, look: { look: 'relit', house: +(process.env.SPLAT_TEST_HOUSE ?? 0.15) },
    env: { ...(process.env.SPLAT_TEST_FRINGE_OFF ? { ARTLUX_VIEW3D_SPLAT_FRINGE: '0' } : {}), ...(process.env.SPLAT_TEST_ENV ? JSON.parse(process.env.SPLAT_TEST_ENV) : {}) }, pars: process.env.SPLAT_TEST_PARS ? JSON.parse(process.env.SPLAT_TEST_PARS) : [[-1, 3, 1], [2.5, 3, -1.5]], dimmer: +(process.env.SPLAT_TEST_DIMMER ?? 1), cam: process.env.SPLAT_TEST_CAM ? JSON.parse(process.env.SPLAT_TEST_CAM) : { eye: [5, 1.2, 7], target: [0, -0.4, 0] }, noCamCheck: true, pts: {} } } : {}),
  pickfloor: { splat: false, scan: { position: at([0, 0, 0]), rotation: { x: 20, y: 0, z: 0 } }, pickFloor: [[-0.8, 0, -0.4], [0.9, 0, -0.6], [0.1, 0, -1.6]], pts: { wall: [-1.0, 1.4, -2], foot: [-1.0, 0.4, -2], above: [-1.0, 2.2, -2] } },
};
for (const v of Object.values(VARIANTS)) v.models = () => {
  const f = path.join(WORK, 'box-blue.gltf'); const [m, u] = unlit([0.05, 0.1, 0.8]); meshGltf(f, box([0.6, 0.6, 0.1]), m, u);
  // G6: a MIRROR slab (metal, near-smooth) lying on the scanned floor in front of the scan's wall.
  const fm = path.join(WORK, 'mirror.gltf');
  if (v.mirror) meshGltf(fm, box([1.6, 0.02, 1.2]), { pbrMetallicRoughness: { baseColorFactor: [0.95, 0.95, 0.95, 1], metallicFactor: 1, roughnessFactor: 0.02 } });
  return [{ id: 'box', name: 'Box', kind: 'mesh', path: f, position: at([0.6, 1, -1]), rotation: R0, scale: 1, visible: true },
    ...(v.mirror ? [{ id: 'mirror', name: 'Mirror', kind: 'mesh', path: fm, position: at([-1, 0.01, -0.5]), rotation: R0, scale: 1, visible: true }] : []),
    ...(v.scan ? [{ id: 'scan', name: 'Scan', kind: 'splat', path: v.scanPath ?? (v.urlScan ? `http://127.0.0.1:${NET_PORT}/${v.urlScan}` : v.shScan ? SPLATS_SH : v.big ? SPLATS_BIG : v.sparse ? SPLATS_SPARSE : v.table ? SPLATS_TABLE : SPLATS), origin: 'file', position: v.scan.position, rotation: v.scan.rotation ?? R0, scale: 1, visible: true,
      ...(v.scan.crop || v.look ? { splat: { ...(v.scan.crop ? { crop: v.scan.crop } : {}), ...(v.look ?? {}) } } : {}) }] : [])];
};

async function run(tag) {
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const v = VARIANTS[tag];
  const models = v.models();
  const file = path.join(WORK, `sp-${tag}.artlux`);
  // G2-2: WHITE LED tapes (a white picture on a surface, sampled), 0.6 m long, centred on each point.
  let leds = { surfaces: [], fixtures: [], controllers: [] };
  if (v.leds) {
    const pic = new PNG({ width: 8, height: 8 }); pic.data.fill(255);
    const picture = path.join(WORK, 'white.png'); fs.writeFileSync(picture, PNG.sync.write(pic));
    leds = { surfaces: [{ id: 'sW', name: 'White', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: picture, opacity: 1 } }],
      controllers: [{ id: 'ctl', name: 'Pixels', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0 }],
      fixtures: v.leds.map(([id, [x, y, z]], i) => ({ id, name: id, surfaceId: 'sW', x: 0.1 + 0.4 * i, y: 0.4, width: 0.3, height: 0.2, rotation: 0, ledCount: 60,
        universe: i, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3, controllerId: 'ctl',
        layout3D: { type: 'line', ledSpacing: 0.6 / 59, matrixRows: 8, matrixCols: 8, serpentine: true, arcRadius: 1, arcAngle: 90 },
        position3D: { x, y, z }, rotation3D: { pitch: 0, yaw: 0, roll: 0 } })) };
  }
  // G4-1: a WASH (a flat par, as test-engine-bounce's) straight down from `v.par`, full white.
  for (const [n, par] of (v.pars ?? (v.par ? [v.par] : [])).entries()) {
    leds = { ...leds, fixtures: [...leds.fixtures, { id: `fx_w${n}`, name: `Wash ${n + 1}`, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 9, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: v.dimmer ?? 1, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: at(par.slice(0, 3)), rotation3D: { pitch: par[3] ?? -90, yaw: par[4] ?? 0, roll: 0 }, controllerId: 'ctlL', startAddress: 1 + 6 * n }],
      controllers: n ? leds.controllers : [...leds.controllers, { id: 'ctlL', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 9, drives: 'light' }] };
  }
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', ...leds,
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models, lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: v.haze ?? 0, glowStrength: 0, render: { bloomStrength: 0, ...(v.render ?? {}) },
      refineStill: false },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  // (SPLAT_TEST_NO_DEPTH=1: the scan writes no depth — the leds variant's hidden tape must then FAIL: the check's own proof.)
  Object.assign(env, { ...(process.env.SPLAT_TEST_DEBUG ? { ARTLUX_VIEW3D_HANDLE_TRACE: '1' } : {}), ...(process.env.SPLAT_TEST_NO_DEPTH ? { ARTLUX_VIEW3D_SPLAT_DEPTH: '0' } : {}), ...(process.env.SPLAT_TEST_NO_SH ? { ARTLUX_VIEW3D_SPLAT_SH: '0' } : {}), ...(process.env.SPLAT_TEST_NO_RELIT ? { ARTLUX_VIEW3D_SPLAT_RELIT: '0' } : {}), ...(process.env.SPLAT_TEST_NORMALS ? { ARTLUX_VIEW3D_SPLAT_NORMALS: '1' } : {}), ...(process.env.SPLAT_TEST_HARD ? { ARTLUX_VIEW3D_SOFT: '0' } : {}), ...(process.env.SPLAT_TEST_NO_SHADOWS ? { ARTLUX_VIEW3D_SPLAT_SHADOWS: '0' } : {}), ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' }, v.splat ? { ARTLUX_VIEW3D_SPLAT: SPLATS } : {}, v.env ?? {});
  // `--packaged` may name Electron itself (node_modules/electron/dist/electron.exe): the app is then run from this tree's
  // build (out/, the engine from engine/target/release) — a test that leaves an installed ArtLux Dev alone while it runs.
  const asElectron = /electron\.exe$/i.test(EXE);
  const child = spawn(EXE, [...(asElectron ? ['.'] : []), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${file}`], { env, stdio: ['ignore', log, log], ...(asElectron ? { cwd: ROOT } : {}) });
  RUN_PID = child.pid;
  let browser = null, out = null, edCam = null, edRed = null, edPts = null;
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
    // (And the layout: one view unless the variant asks for four - it outlives a run too.)
    if (!v.quad) await page.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /^Back to one view/.test(x.getAttribute('title') || ''))?.click(); });
    await sleep(1500);
    // THE EDITOR'S OWN 3D VIEW SHOWS THE SCAN TOO (its preview): the owner looked there and saw nothing — WebGPU drew
    // the first preview's points one pixel wide. The scan is a red wall: the editor's frame must hold a patch of it.
    // BEFORE the engine's window opens: the editor then pauses its own view (dimmed, "The 3D view is in its own window").
    // (Not for a scan that is not the red wall: the sparse grey floor, a real capture.)
    if (v.scan && !v.sparse && !v.table && !v.scanPath && !v.netRate && !v.netFrac) {
      await sleep(3000);   // the cache is made and its preview built (main, then the editor)
      const ed = path.join(WORK, `sp-${tag}-editor.png`);
      await page.screenshot({ path: ed });
      const im = read(ed);
      let red = 0;
      // (The SH scan's preview is its base colour, a purple: red and blue both well over green.)
      const hit = v.shScan ? (k) => im.data[k] > 90 && im.data[k + 2] > 90 && Math.min(im.data[k], im.data[k + 2]) > 2 * im.data[k + 1]
        : (k) => im.data[k] > 120 && im.data[k] > 2 * im.data[k + 1] && im.data[k] > 2 * im.data[k + 2];
      for (let k = 0; k < im.data.length; k += 4) if (hit(k)) red++;
      const share = red / (im.width * im.height);
      // (Not for a RELIT scan at house 0 with the room light off — the blackout: since G7-2b the editor's Rendered view
      // relights a scan too, so its wall is dark there by design and only the par's pool is lit; the engine's checks
      // below measure that look.)
      const blackout = v.look?.look === 'relit' && v.look?.house === 0 && v.render?.envIntensity === 0;
      if (!blackout) note(share > 0.002, `${tag}: the editor's 3D view shows the scan`, `${(share * 100).toFixed(2)} % of the editor's frame is the scan's red`);
      if (v.editorCam) {
        // G7: its splats are drawn (not only the preview), and where — the view's canvas, its camera, the red's centroid.
        const st = await page.evaluate(() => {
          const cs = [...document.querySelectorAll('canvas')].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0).sort((a, b) => b.width * b.height - a.width * a.height);
          const r = cs[0]; const v3 = window.__artluxView3d?.();
          return { rect: r ? [r.left, r.top, r.width, r.height] : null, cam: v3, splats: window.__artluxSplats ?? {}, sort: window.__artluxSplatSort ?? null };
        });
        const drawn = Object.values(st.splats)[0] ?? 0;
        note(drawn > 10000, `${tag}: the editor DRAWS the scan's splats (G7 — not its point preview)`, `${drawn} splats`);
        // …SORTED far to near: drawn in file order the owner's truck looked as if seen from below (2026-12-03 — the sort
        // never ran, and this wall's file order happens to be right, so no pixel here could tell).
        const so = st.sort;
        note(!!so && so.sorts > 0 && so.firstZ < so.midZ && so.midZ <= so.lastZ, `${tag}: the editor's splats are SORTED far to near for its camera`, so ? `${so.sorts} sorts, view z first ${so.firstZ.toFixed(2)} mid ${so.midZ.toFixed(2)} last ${so.lastZ.toFixed(2)}` : 'never sorted');
        if (st.rect && st.cam?.fov) {
          edCam = { eye: st.cam.position, target: st.cam.target ?? st.cam.position.map((x, i) => x + st.cam.dir[i]), fov: st.cam.fov };
          edRed = redBlob(im, st.rect, wallHit(im, v));
          // G7-2b: colours at named points of the EDITOR's frame (its canvas, its camera).
          if (v.edPts) {
            const [rx, ry, rw, rh] = st.rect;
            edPts = {};
            for (const [k, p] of Object.entries(v.edPts)) {
              const [cx, cy] = toClient(edCam.eye, edCam.target, edCam.fov, p, rw, rh);
              const c = [0, 0, 0]; let m = 0;
              for (let y = Math.round(ry + cy) - 5; y <= Math.round(ry + cy) + 5; y++) for (let x = Math.round(rx + cx) - 5; x <= Math.round(rx + cx) + 5; x++) {
                if (x < 0 || y < 0 || x >= im.width || y >= im.height) continue; const q = (y * im.width + x) * 4; for (let j = 0; j < 3; j++) c[j] += im.data[q + j]; m++;
              }
              edPts[k] = c.map((x) => Math.round(x / Math.max(1, m)));
            }
          }
        }
      }
      if (v.level) {
        // Select the scan in OBJECTS, then the Scan card's button.
        await page.evaluate(() => { [...document.querySelectorAll('[role="button"]')].find((x) => (x.textContent || '').trim() === 'Scan')?.click(); });
        await sleep(800);
        const pressed = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'Level to floor'); b?.click(); return !!b; });
        await sleep(800);
        const said = await page.evaluate(() => [...document.querySelectorAll('div')].map((d) => d.textContent || '').find((t) => /^Levelled on a flat part/.test(t)) ?? '');
        note(pressed && !!said, `${tag}: the Scan card levelled the scan`, said || 'no answer from the card');
      }
    }
    if (v.netRate && !v.lodsog) {
      // The editor fetches its own cut first (under its 1M budget: the whole test scan) into the cache the engine
      // shares. Wait for it, then EMPTY that cache and the counters: what the engine shows next came over the link.
      for (let i = 0; i < 120 && !Object.keys(await page.evaluate(() => window.__artluxSplats ?? {})).length; i++) await sleep(250);
      fs.rmSync(path.join(PROFILE, 'splat-net'), { recursive: true, force: true });
      net.served = 0; net.requests = 0;
    }
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, `${tag}: opened the engine window`);
    const opened = Date.now();
    await sleep(4000);
    const C = (v.editorCam && edCam) || v.cam || CAM;
    const fov = C.fov ?? FOV;
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), C.eye, C.target, fov);
    await cam();
    for (let i = 0; i < 60 && (fs.readFileSync(logf, 'utf8').match(/3D view loaded /g) || []).length < new Set(models.filter((m) => m.kind !== 'splat').map((m) => m.path)).size; i++) await sleep(500);
    // The HDRI: its atlas, then (P5) its sun lifted out as a light — the engine's lines say so.
    // G0: the splats read, packed and handed to the presenter — the engine's line says so.
    let firstMs = -1;
    if (v.splat || v.scan) for (let i = 0; i < 240; i++) { if (/view3d splats — \d+ drawn/.test(fs.readFileSync(logf, 'utf8'))) { firstMs = Date.now() - opened; break; } await sleep(v.netRate ? 100 : 500); }
    if (v.scan) note(/view3d splats — \d+ drawn \(scan\)/.test(fs.readFileSync(logf, 'utf8')), `${tag}: the engine drew the project's splat model`);
    await sleep(1000); await cam();
    await sleep(6000);
    // The camera once more before the capture: a run once kept the editor's own view (the command raced the window).
    await cam(); await sleep(1500);
    if (v.quad) {
      const t = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Four views/.test(x.getAttribute('title') || '')); b?.click(); return !!b; });
      note(t, `${tag}: the editor flipped to four views`);
      await sleep(3000); await cam(); await sleep(2000);
    }
    if (v.cropDrag) {
      // Select the scan (its crop handles show in both views), then drag the +X handle in the engine window.
      await page.evaluate(() => { [...document.querySelectorAll('[role="button"]')].find((x) => (x.textContent || '').trim() === 'Scan')?.click(); });
      await sleep(1500); await cam(); await sleep(1200);
      const shot = path.join(WORK, `sp-${tag}-before.png`); capture(shot);
      const im = read(shot);
      const [x0, y0] = toClient(CAM.eye, CAM.target, FOV, v.cropDrag.from, im.width, im.height);
      const [x1, y1] = toClient(CAM.eye, CAM.target, FOV, v.cropDrag.to, im.width, im.height);
      const r = engineDrag(child.pid, x0, y0, x1, y1);
      if (!/OK$/.test(r)) note(false, `${tag}: dragged in the engine window`, r);
      await sleep(1500);
      const maxX = await page.evaluate(() => [...document.querySelectorAll('input')].map((i) => i.value));
      note(/3D view handle: grabbed scan:crop:0:1/.test(fs.readFileSync(logf, 'utf8')), `${tag}: the engine window grabbed the crop box's +X handle`);
      const box = await page.evaluate(() => [...document.querySelectorAll('input')].map((i) => i.value).join(' '));
      if (process.env.SPLAT_TEST_DEBUG) console.log('   inputs after drag:', box, maxX.length);
      await sleep(1000); await cam(); await sleep(1500);
    }
    if (v.pickFloor) {
      // Select the scan, press the card's button, then click the three floor points IN THE ENGINE WINDOW. The scan is
      // turned (rotation x 20°): each floor point goes through that turn to where the window shows it.
      await page.evaluate(() => { [...document.querySelectorAll('[role="button"]')].find((x) => (x.textContent || '').trim() === 'Scan')?.click(); });
      await sleep(800);
      await page.evaluate(() => { [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'Pick floor (3 points)')?.click(); });
      await sleep(600);
      const turn = (p) => { const a = 20 * Math.PI / 180; return [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)]; };
      const shot = path.join(WORK, `sp-${tag}-before.png`); capture(shot);
      const im = read(shot);
      const C0 = CAM;
      for (const p of v.pickFloor) {
        const [x, y] = toClient(C0.eye, C0.target, FOV, turn(p), im.width, im.height);
        const r = engineClick(child.pid, x, y);
        if (process.env.SPLAT_TEST_DEBUG) console.log(`   click ${Math.round(x)},${Math.round(y)}:
${r}`);
        if (!/OK$/.test(r)) note(false, `${tag}: clicked the engine window`, r);
        await sleep(900);
      }
      const after = await page.evaluate(() => [...document.querySelectorAll('div')].map((d) => d.textContent || '').find((t) => /^Levelled on the three points/.test(t)) ?? '');
      note(!!after, `${tag}: three clicks in the engine window levelled the scan`, after || 'the card never levelled');
      await sleep(1500); await cam(); await sleep(1500);
    }
    const f = path.join(WORK, `sp-${tag}.png`);
    let img = null;
    // THE CAMERA, CHECKED: the blue box (a mesh, in every variant) must be where this camera puts it. A stable picture
    // alone did not prove it: the editor's own view is stable too, and a run that lost the camera command (it raced the
    // window) was measured in it. Until the box is there the camera is sent again. (It once read the stage floor's
    // horizon — with a scan in the scene there is no stage floor: G1-3c leaves it out.)
    const horizon = (im) => { const [bx, by] = toClient(C.eye, C.target, fov, v.boxPt ?? [0.8, 1.15, -0.95], im.width, im.height); const k = (Math.round(by) * im.width + Math.round(bx)) * 4;
      const [r, g, b] = [im.data[k], im.data[k + 1], im.data[k + 2]]; return b > 120 && b > r + 40 && b > g + 20 ? im.height / 2 : -1; };
    for (let i = 0; i < 12; i++) {
      const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture: ${c}`);
      const full = read(f);
      // (Four views: the Perspective pane, top right, is the one the camera and the points are checked in.)
      const now = v.quad ? quarter(full, 1, 0) : full;
      if (v.quad) out = { frontRed: redShare(quarter(full, 0, 1)) };
      const level = v.noCamCheck || Math.abs(horizon(now) - now.height / 2) <= 12;
      if (!level) { await cam(); img = null; await sleep(2000); continue; }
      if (img && diff(img, now) < 1.0) { img = now; break; }
      img = now;
      await sleep(2000);
    }
    if (!img || Math.abs(horizon(img) - img.height / 2) > 12) note(false, `${tag}: the engine window took the test's camera`, `horizon at ${img ? horizon(img) : '?'}`);
    out = { ...(out ?? {}) };
    // G3-2: the cut's size from the engine's stats ("splat.cutK … p50 <thousands>") and the tree from its load line.
    if (v.stats) {
      // (The cut is read once it has settled: streamed, the first frames draw the root while the leaves are read.)
      await sleep(6000);
      for (let i = 0; i < 30 && !/splat\.cutK \d+× p50 [\d.]+/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
      const L = fs.readFileSync(logf, 'utf8');
      const ck = [...L.matchAll(/splat\.cutK \d+× p50 ([\d.]+)/g)].pop();
      const tr = L.match(/LOD tree, (\d+) nodes, (\d+) splats over (\d+) leaves/);
      out.cut = ck ? Math.round(parseFloat(ck[1]) * 1000) : -1;
      out.tree = tr ? { nodes: +tr[1], total: +tr[2], leaves: +tr[3] } : null;
      // G3-3: the cache was STREAMED — a page pool, the root uploaded at open, the rest as the cut asked.
      out.streamed = /LOD tree, \d+ nodes, \d+ splats over \d+ leaves, streamed/.test(L) && /streamed: a pool of \d+ pages/.test(L);
    }
    // G6: photo mode reached its sample count (the engine's "N samples in" line).
    out.photoDone = /3D view photo: \d+ samples in/.test(fs.readFileSync(logf, 'utf8'));
    // G9-1: a streamed URL's first frame (from the window opening) and the worst frame p99 of the stats lines meanwhile.
    // G9-2: main's builds of a Streamed SOG, in order (their splat counts), and the caches the engine loaded (leaves).
    if (v.lodsog) {
      // (The finest level downloads at 2 MB/s after the coarse: wait for the engine to load the full scan.)
      for (let i = 0; i < 120 && ![...fs.readFileSync(logf, 'utf8').matchAll(/view3d splats — (\d+) drawn \(scan\)/g)].some((m) => +m[1] > 30000); i++) await sleep(500);
      await sleep(3000); await cam(); await sleep(2000);
      const L = fs.readFileSync(logf, 'utf8');
      out.builds = [...L.matchAll(/\[splats\] (?:lod-meta\.json|scene\.rad|tileset\.json): (\d+) splats/g)].map((m) => +m[1]);
      // (What the engine DREW — a coarse cache under one page has no tree, so no "LOD tree" line: it is read whole.)
      out.loads = [...L.matchAll(/view3d splats — (\d+) drawn \(scan\)/g)].map((m) => +m[1]);
      const fr = path.join(WORK, `sp-${tag}-full.png`); capture(fr);
      img = read(fr);
    }
    if (v.netRate && !v.lodsog) {
      out.firstMs = firstMs;
      const L = fs.readFileSync(logf, 'utf8');
      // The engine's own times: its header + root read (the load thread, over the link) and asked → first frame.
      out.readMs = +((L.match(/view3d splats — read in (\d+) ms/) || [])[1] ?? -1);
      out.upMs = +((L.match(/view3d splats — scan: up in (\d+) ms/) || [])[1] ?? -1);
      // (The first stats line holds the window's own start — a ~0.5 s frame from a local file too: measured, lodbig.)
      const ps = [...L.matchAll(/ · frame \d+× p50 [\d.]+ p99 ([\d.]+)/g)].map((m) => +m[1]).slice(1);
      out.frameP99 = ps.length ? Math.max(...ps) : -1;
      out.servedAtEnd = net.served;
    }
    if (v.editorCam) { if (process.env.SPLAT_TEST_DEBUG) console.log("   framed:", JSON.stringify({ edCam, edRed })); out.edRed = edRed; out.edPts = edPts; out.enRed = redBlob(img, [0, 0, img.width, img.height], wallHit(img, v)); }
    for (const [k, p] of Object.entries(v.pts)) out[k] = patch(img, C.eye, C.target, fov, p, v.patchR ?? (k.startsWith('e') ? 2 : 6));
    console.log(`   ${tag}: ${Object.entries(out).filter(([k]) => Array.isArray(out[k]) || (typeof out[k] === 'number' && k === 'photoDone')).map(([k, c]) => `${k} ${Array.isArray(c) ? fmt(c) : (c * 100).toFixed(2) + ' %'}`).join(', ')}`);
  } catch (e) {
    note(false, `${tag}: the run`, e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    if (process.env.SPLAT_TEST_KEEP) console.log(`   KEPT app pid ${child.pid}`); else try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(1500);
  return out;
}

// A neutral colour (the scan's grey floor) is GREY, not the first channel of a three-way tie.
const dom = (c) => { const m = Math.max(...c); if (m < 40) return 'dark'; if (m - Math.min(...c) < 25) return 'grey'; return ['red', 'green', 'blue'][c.indexOf(m)]; };
(async () => {
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });
  // G1-3: and a grey FLOOR of splats at y 0 (x −1.5…1.5, z −2…0) for "Level to floor" to find — flat, under everything
  // (as dense as a real scan's floor: the scan's largest plane — a floor sparser than its wall once lost to the wall)
  // the checks sample (the camera looks level from 1 m: nothing sampled is seen through it).
  writeSplat(SPLATS, [...patchOfFloor(-1.5, 1.5, -2, 0, 0, 0.016, [0.35, 0.35, 0.35]),
    ...patchOf(-1.5, 1.5, 0.2, 1.8, -2, 0.02, [0.8, 0.1, 0.1]), ...patchOf(0.3, 0.5, 0.8, 1.2, -0.5, 0.02, [0.1, 0.8, 0.1]),
    ...patchOf(-0.8, -0.4, 0.8, 1.2, -1.5, 0.02, [0.1, 0.8, 0.1])]);
  // G2-4: the SH wall — base purple (0.5, 0.1, 0.5); red gains and blue loses as the eye moves left of the splat (the
  // direction camera → splat has +x), and the reverse from the right.
  writePlySh(SPLATS_SH, patchOf(-1.5, 1.5, 0.2, 1.8, -2, 0.02, [0.5, 0.1, 0.5]).map((x) => ({ ...x, shx: [-0.9, 0, 0.9] })));
  writeSplat(SPLATS_SPARSE, patchOfFloor(-1.5, 1.5, -2.5, 0, 0, 0.08, [0.6, 0.6, 0.6]).map((x) => ({ ...x, s: [0.01, 0.0005, 0.01], a: 0.9 })));
  writeSplat(SPLATS_TABLE, [...patchOfFloor(-1.5, 1.5, -2.5, 0.5, 0, 0.016, [0.6, 0.6, 0.6]), ...patchOfFloor(-0.15, 0.15, -1.15, -0.85, 0.8, 0.012, [0.6, 0.6, 0.6])]);
  writeSplat(SPLATS_BIG, [...patchOfFloor(-3, 3, -2, 0, 0, 0.01, [0.35, 0.35, 0.35]), ...patchOf(-3, 3, 0, 3, -2, 0.008, [0.8, 0.1, 0.1])]);
  const only = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1].split(',') : Object.keys(VARIANTS); })();
  const r = {};
  // G9-1: the hosted caches — the engine's own --splat-build of the test scans — and the server.
  // G9-2: the test scan as a Streamed SOG folder (served, or read from disk).
  if (only.some((t) => VARIANTS[t]?.urlScan || VARIANTS[t]?.lodsogEditor)) {
    const eng = path.join(ROOT, 'engine', 'target', 'release', 'artlux-engine.exe');
    execSync(`"${eng}" --splat-write-lodsog "${SPLATS}" "${path.join(WORK, 'lodsog')}"`, { stdio: 'ignore' });
    // G9-3: the .rad (a tree, chunks of 4 096) and the tileset (SPZ, external, on the globe).
    fs.mkdirSync(path.join(WORK, 'rad'), { recursive: true });
    execSync(`"${eng}" --splat-write-rad "${SPLATS}" "${path.join(WORK, 'rad', 'scene.rad')}" --tree --chunk 4096`, { stdio: 'ignore' });
    execSync(`"${eng}" --splat-write-tiles "${SPLATS}" "${path.join(WORK, 'tiles')}" --spz --geo`, { stdio: 'ignore' });
  }
  if (only.some((t) => VARIANTS[t]?.urlScan)) {
    const eng = path.join(ROOT, 'engine', 'target', 'release', 'artlux-engine.exe');
    for (const [src, out] of [[SPLATS, 'scene.alsplat'], [SPLATS_BIG, 'scene-big.alsplat']]) execSync(`"${eng}" --splat-build "${src}" "${path.join(WORK, out)}"`, { stdio: 'ignore' });
    await new Promise((res) => netServer.listen(NET_PORT, '127.0.0.1', res));
  }
  for (const tag of only) {
    const v = VARIANTS[tag];
    // (netFrac: the link's rate from what it serves — the hosted folder's bytes over netFrac seconds.)
    const folderBytes = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? folderBytes(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
    net.rate = v?.netFrac ? Math.round(folderBytes(path.dirname(path.join(WORK, v.urlScan))) / v.netFrac) : (v?.netRate ?? 0); net.up = !v?.netDown; net.served = 0; net.requests = 0;
    r[tag] = await run(tag);
    if (v?.urlScan) r[tag] = { ...(r[tag] ?? {}), served: net.served, requests: net.requests, size: fs.statSync(path.join(WORK, v.urlScan)).size };
  }
  netServer.close();
  const s = r.splats, n = r.none;
  if (s) {
    note(dom(s.wall) === 'red', 'the splat wall is drawn', fmt(s.wall));
    note(dom(s.box) === 'blue', 'a mesh in front hides the splats behind it', fmt(s.box));
    note(dom(s.green) === 'green', 'splats in front of a mesh show over it', fmt(s.green));
    note(dom(s.greenWall) === 'green', 'nearer splats over farther ones (sorted far to near)', fmt(s.greenWall));
  }
  if (n) note(dom(n.wall) !== 'red', 'without ARTLUX_VIEW3D_SPLAT nothing is drawn', fmt(n.wall));
  const cr = r.crop, lv = r.level;
  if (cr) note(dom(cr.left) === 'red' && dom(cr.right) !== 'red', 'a project crop box culls the scan outside it (in the engine)', `left ${fmt(cr.left)}, right ${fmt(cr.right)}`);
  if (lv) note(dom(lv.wall) === 'red' && dom(lv.foot) === 'red' && dom(lv.above) !== 'red', 'a tilted scan, levelled by the card, stands as it was scanned', `wall ${fmt(lv.wall)}, foot ${fmt(lv.foot)}, above ${fmt(lv.above)}`);
  const cd = r.cropdrag;
  if (cd) note(dom(cd.left) === 'red' && dom(cd.right) !== 'red', 'the crop box +X handle dragged in the ENGINE window cut the scan there', `left ${fmt(cd.left)}, right ${fmt(cd.right)}`);
  const ld = r.leds;
  if (ld) {
    note(dom(ld.eBehind) === 'red' && ld.eBehind[1] < 110, 'an LED tape BEHIND the splat wall is hidden by it (the scan writes depth)', fmt(ld.eBehind));
    note(ld.eFront[1] > 140, 'an LED tape in FRONT of the wall still shows (white over the red: its green channel up)', fmt(ld.eFront));
  }
  const sh = r.shaded;
  if (sh) {
    note(dom(sh.wall) === 'red' && dom(sh.box) === 'blue' && dom(sh.green) === 'green' && dom(sh.greenWall) === 'green',
      'SHADED draws the scan (wall, the box over it, green over both)', `${fmt(sh.wall)} ${fmt(sh.box)} ${fmt(sh.green)} ${fmt(sh.greenWall)}`);
    note(dom(sh.eBehind) === 'red' && sh.eBehind[1] < 110 && sh.eFront[1] > 140, 'SHADED: the tape behind the wall is hidden, the one in front shows', `behind ${fmt(sh.eBehind)}, front ${fmt(sh.eFront)}`);
  }
  const qd = r.quad;
  if (qd) {
    note(dom(qd.wall) === 'red' && dom(qd.box) === 'blue' && dom(qd.green) === 'green', 'FOUR VIEWS: the Perspective pane draws the scan', `${fmt(qd.wall)} ${fmt(qd.box)} ${fmt(qd.green)}`);
    note(qd.frontRed > 0.02, 'FOUR VIEWS: the flat Front pane (orthographic) draws the scan', `${(qd.frontRed * 100).toFixed(2)} % of it is the wall's red`);
  }
  const sl = r.shL, sr = r.shR;
  if (sl && sr) {
    note(dom(sl.wall) === 'red' && sl.wall[0] > sl.wall[2] + 40, 'VIEW-DEPENDENT COLOUR: seen from the left the SH wall is red', fmt(sl.wall));
    note(dom(sr.wall) === 'blue' && sr.wall[2] > sr.wall[0] + 40, 'VIEW-DEPENDENT COLOUR: seen from the right the same wall is blue', fmt(sr.wall));
  }
  const lf = r.lodfull, lc = r.lodcoarse;
  if (lf) {
    note(!!lf.tree && lf.tree.nodes > 1, 'the scan’s cache carries a LOD tree', lf.tree ? `${lf.tree.nodes} nodes, ${lf.tree.total} splats over ${lf.tree.leaves} leaves` : 'no tree in the log');
    note(lf.streamed, 'the scan is STREAMED from its cache (a page pool, the root first)', lf.streamed ? 'pool + root in the log' : 'read whole');
    note(!!lf.tree && Math.abs(lf.cut - lf.tree.leaves) <= 2, 'near, at the default budget, the cut is every leaf (streamed in after the root)', `cut ${lf.cut}`);
    note(dom(lf.wall) === 'red' && dom(lf.above) !== 'red', 'the wall drawn through the cut', `wall ${fmt(lf.wall)}, above ${fmt(lf.above)}`);
  }
  if (lc) {
    note(lc.cut > 0 && lc.cut <= 16384 && !!lc.tree && lc.cut < lc.tree.leaves, 'at a one-node budget the cut is the merged root, fewer than the leaves', `cut ${lc.cut}${lc.tree ? ` of ${lc.tree.leaves}` : ''}`);
    note(dom(lc.wall) === 'red' && dom(lc.above) !== 'red', 'merged, the wall is still a red wall where it was', `wall ${fmt(lc.wall)}, above ${fmt(lc.above)}`);
  }
  const r0 = r.relit0, r1 = r.relit1, cp = r.captured;
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  if (cp) note(dom(cp.wall) === 'red' && Math.abs(lum(cp.pool) - lum(cp.away)) < 25, 'AS CAPTURED the rig does not light the scan (the pool reads as the floor away from it)', `wall ${fmt(cp.wall)}, pool ${fmt(cp.pool)}, away ${fmt(cp.away)}`);
  if (r0) {
    note(lum(r0.pool) > lum(r0.away) + 60, 'RELIT at house 0 the wash lights a pool on the scanned floor', `pool ${fmt(r0.pool)}, away ${fmt(r0.away)}`);
    // (G6: with the bounce off — rays now see the scan, so the pool's light bounces onto its wall: relit0nb.)
    const rb = r.relit0nb ?? r0;
    note(Math.max(...rb.away) < 60 && Math.max(...rb.wall) < 70, 'RELIT at house 0 the scan away from the light is dark (blackout, direct light)', `wall ${fmt(rb.wall)}, away ${fmt(rb.away)}${r.relit0nb ? ' (bounce off)' : ''}`);
    if (r.relit0nb) note(r0.wall[0] > rb.wall[0] + 15, 'THE BOUNCE SEES A SCAN: the lit pool on the scanned floor lights the scanned wall', `wall ${fmt(r0.wall)} with the bounce, ${fmt(rb.wall)} without`);
  }
  if (r1 && cp) note(dom(r1.wall) === 'red' && Math.abs(lum(r1.wall) - lum(cp.wall)) < 20 && lum(r1.pool) > lum(r1.away) + 30, 'RELIT at house 1 the wall is as captured, the pool lit on top', `wall ${fmt(r1.wall)} vs ${fmt(cp.wall)}, pool ${fmt(r1.pool)}, away ${fmt(r1.away)}`);
  const sd = r.shadow, so = r.shadowoff;
  if (sd && so) {
    note(lum(sd.under) < 0.5 * lum(sd.beside) && lum(so.under) > 0.8 * lum(so.beside), 'THE SCAN CASTS: the scanned table top shadows the scanned floor under it (not with its shadows off)', `under ${fmt(sd.under)} / beside ${fmt(sd.beside)}; off: under ${fmt(so.under)} / beside ${fmt(so.beside)}`);
    note(Math.abs(lum(sd.beside) - lum(so.beside)) < 15 && Math.abs(lum(sd.top) - lum(so.top)) < 25, 'no self-shadowing: the lit floor and the table top read the same with the scan’s shadows on', `beside ${fmt(sd.beside)} vs ${fmt(so.beside)}, top ${fmt(sd.top)} vs ${fmt(so.top)}`);
  }
  // G5-2: without ray tracing — the stand-in in the spot's shadow map casts the same shadow, and the scan still does
  // not shadow itself (its pixels look the map up SCAN_PUSH toward the light).
  const sra = r.shadowraster, sro = r.shadowrasteroff;
  if (sra && sro) {
    note(lum(sra.under) < 0.5 * lum(sra.beside) && lum(sro.under) > 0.8 * lum(sro.beside), 'WITHOUT RAYS THE SCAN CASTS: its stand-in in the shadow atlas shadows the floor under the table (not with its shadows off)', `under ${fmt(sra.under)} / beside ${fmt(sra.beside)}; off: under ${fmt(sro.under)} / beside ${fmt(sro.beside)}`);
    note(Math.abs(lum(sra.beside) - lum(sro.beside)) < 15 && Math.abs(lum(sra.top) - lum(sro.top)) < 25, 'without rays, no self-shadowing: the lit floor and the table top read the same with the scan’s shadows on', `beside ${fmt(sra.beside)} vs ${fmt(sro.beside)}, top ${fmt(sra.top)} vs ${fmt(sro.top)}`);
  }
  // G6: RAYS SEE A SCAN — the mirror shows the scanned wall's red (near the wall's own), and nothing of it with the
  // stand-in a caster only; the real-time scan itself is not changed by it.
  if (r.mirror && r.mirroroff) {
    const [mi, mo, wl] = [r.mirror.inmirror, r.mirroroff.inmirror, r.mirror.wall];
    note(mi[0] > 1.6 * mi[1] && Math.abs(mi[0] - wl[0]) < 40 && mo[0] < 1.2 * mo[1], 'RAYS SEE A SCAN: a mirror on the scanned floor reflects the scanned wall (not with the scan a caster only)', `in the mirror ${fmt(mi)} (the wall ${fmt(wl)}); off ${fmt(mo)}`);
    note(Math.abs(lum(r.mirror.floor) - lum(r.mirroroff.floor)) < 6, 'the real-time scan itself is unchanged by rays seeing it (its captured floor)', `floor ${fmt(r.mirror.floor)} vs ${fmt(r.mirroroff.floor)} off`);
  }
  if (r.mirrorrelit) {
    const [mi, wl] = [r.mirrorrelit.inmirror, r.mirrorrelit.wall];
    note(mi[0] > 1.6 * mi[1] && Math.abs(mi[0] - wl[0]) < 40, 'a RELIT scan in the mirror: the wall as the relit view shows it', `in the mirror ${fmt(mi)} (the wall ${fmt(wl)})`);
  }
  // The scan's OCCLUSION (1 − house) at a ray's hit too: the mirror shows the wall no brighter than the wall — at
  // occlusion 1 the room fill lit the capture's light a second time there (210/94/82 against the wall's 201/78/64).
  if (r.mirror) {
    const [mi, wl] = [r.mirror.inmirror, r.mirror.wall];
    note(mi.every((v, i) => v <= wl[i] + 4), 'a scan seen in a mirror is no brighter than the scan (its capture already holds the room light)', `in the mirror ${fmt(mi)}, the wall ${fmt(wl)}`);
  }
  // PHOTO MODE shows a scan as real time does — the paths scale what reaches a vertex indirectly by its occlusion, as
  // fs_light does (G6's open finding: the wall 210/94/80 against 201/78/64, the floor 145/135/139 against 105).
  if (r.mirror && r.mirrorphoto) {
    const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 4);
    note(same(r.mirrorphoto.wall, r.mirror.wall) && same(r.mirrorphoto.floor, r.mirror.floor), 'PHOTO MODE shows a relit scan as real time does (the room is not added to light its capture already holds)', `photo wall ${fmt(r.mirrorphoto.wall)} floor ${fmt(r.mirrorphoto.floor)}; real time ${fmt(r.mirror.wall)} / ${fmt(r.mirror.floor)}`);
  }
  if (r.mirrorphoto) {
    const [mi, wl] = [r.mirrorphoto.inmirror, r.mirrorphoto.wall];
    note(r.mirrorphoto.photoDone && mi[0] > 1.6 * mi[1] && Math.abs(mi[0] - wl[0]) < 40, 'PHOTO MODE with a scan: its paths converge and the mirror reflects the scanned wall', `${r.mirrorphoto.photoDone ? 'converged' : 'NOT converged'}; in the mirror ${fmt(mi)} (the wall ${fmt(wl)})`);
  }
  // G5-2: A SCAN CUTS A BEAM — the air under the table darker with the scan's shadows on, the air beside it not; the
  // cut is a 0.3 m column inside a ~2 m beam seen through all of it, so it is a few levels, not black (measured 12 of 182).
  for (const [on, off, how] of [[r.beamcut, r.beamcutoff, 'traced'], [r.beamcutraster, r.beamcutrasteroff, 'without rays']]) {
    if (!on || !off) continue;
    note(lum(off.under) - lum(on.under) >= 6 && Math.abs(lum(on.beside) - lum(off.beside)) <= 3, `A SCAN CUTS A BEAM (${how}): the haze under the scanned table top is in its shadow, the air beside it is not`, `under ${fmt(on.under)} vs ${fmt(off.under)} off, beside ${fmt(on.beside)} vs ${fmt(off.beside)} off`);
  }
  if (r.beamcut && r.beamcutraster) note(Math.abs(lum(r.beamcut.under) - lum(r.beamcutraster.under)) <= 6, 'the beam is cut alike traced and through the shadow atlas', `under ${fmt(r.beamcut.under)} traced, ${fmt(r.beamcutraster.under)} atlas`);
  const s0 = r.shine0, s1 = r.shine1;
  if (s0 && s1) note(Math.abs(lum(s1.floor) - lum(s0.floor)) >= 4, 'SHINE reaches the lighting: the polished scanned floor is lit differently from the matte one', `floor ${fmt(s1.floor)} polished, ${fmt(s0.floor)} matte`);
  const fr = r.fringe, fo = r.fringeoff;
  if (fr && fo) {
    // The whole frames compared (the renders are deterministic: the same run twice differs by 0): the fringe only ADDS
    // light, at the splats' soft edges.
    const a = read(path.join(WORK, 'sp-fringe.png')), b = read(path.join(WORK, 'sp-fringeoff.png'));
    let up = 0, down = 0;
    for (let k = 0; k < a.data.length; k += 4) { const d = (a.data[k] + a.data[k + 1] + a.data[k + 2]) - (b.data[k] + b.data[k + 1] + b.data[k + 2]); if (d > 12) up++; else if (d < -12) down++; }
    const n = a.width * a.height;
    note(up / n > 0.005 && down / n < 0.0005, 'a relit scan’s SOFT EDGES take the light too (the fringe): pixels brighter with it, none darker', `${(100 * up / n).toFixed(2)} % brighter, ${(100 * down / n).toFixed(3)} % darker`);
  }
  const lb = r.lodbig, ls = r.lodsetting;
  if (lb) note(lb.cut > 250000 && dom(lb.wall) === 'red', 'the big scan at the default budget: its cut past 250k, the wall drawn', `cut ${lb.cut}${lb.tree ? ` of ${lb.tree.leaves}` : ''}, wall ${fmt(lb.wall)}`);
  if (ls) note(ls.cut > 0 && ls.cut <= 250000 && dom(ls.wall) === 'red', 'the PROJECT’s Splat budget (0.25 M) holds the cut under 250k, the wall still drawn', `cut ${ls.cut}, wall ${fmt(ls.wall)}`);
  const pf = r.pickfloor;
  if (pf) note(dom(pf.wall) === 'red' && dom(pf.foot) === 'red' && dom(pf.above) !== 'red', 'a tilted scan, its floor picked in the ENGINE window, stands as scanned', `wall ${fmt(pf.wall)}, foot ${fmt(pf.foot)}, above ${fmt(pf.above)}`);
  const mo = r.model, mv = r.moved;
  if (mo) {
    note(dom(mo.wall) === 'red' && dom(mo.box) === 'blue' && dom(mo.green) === 'green' && dom(mo.greenWall) === 'green',
      'a splat MODEL draws as the same capture did (wall, box over it, green over both)', `${fmt(mo.wall)} ${fmt(mo.box)} ${fmt(mo.green)} ${fmt(mo.greenWall)}`);
    note(dom(mo.foot) === 'red' && dom(mo.above) !== 'red', 'unmoved, the wall stands from 0.2 m to 1.8 m', `foot ${fmt(mo.foot)}, above ${fmt(mo.above)}`);
  }
  if (mv) note(dom(mv.foot) !== 'red' && dom(mv.above) === 'red', 'the model raised 0.6 m raises the wall (its matrix reaches the engine)', `foot ${fmt(mv.foot)}, above ${fmt(mv.above)}`);
  const ur = r.url, ub = r.urlbig, uo = r.urloff;
  if (ur) note(dom(ur.wall) === 'red' && dom(ur.box) === 'blue' && dom(ur.green) === 'green' && dom(ur.above) !== 'red', 'a scan OPENED FROM A URL draws as from its file (wall, box over it, green over both)', `${fmt(ur.wall)} ${fmt(ur.box)} ${fmt(ur.green)} ${fmt(ur.above)} — ${ur.requests} range requests, ${(ur.served / 1e6).toFixed(2)} of ${(ur.size / 1e6).toFixed(2)} MB`);
  if (ub) {
    note(dom(ub.wall) === 'red' && ub.streamed, 'the big scan streamed through a 4 MB/s link: drawn, from a page pool', `wall ${fmt(ub.wall)}, ${(ub.served / 1e6).toFixed(1)} of ${(ub.size / 1e6).toFixed(1)} MB served`);
    note(ub.readMs >= 0 && ub.readMs < 0.25 * ub.size / 4e3 && ub.upMs > 0, 'COARSE FIRST: the engine had the venue (its header and root) long before the scan could have downloaded', `header + root in ${ub.readMs} ms, first frame ready ${ub.upMs} ms after asked; the whole file takes ${(ub.size / 4e3).toFixed(0)} ms at 4 MB/s`);
    note(ub.frameP99 > 0 && ub.frameP99 < 34, 'the frames kept their pace while the nodes arrived (p99 under 2 frames at 60 Hz, after the window’s own start)', `frame p99 ${ub.frameP99} ms while streaming`);
  }
  if (uo) note(dom(uo.wall) === 'red' && dom(uo.box) === 'blue' && dom(uo.above) !== 'red', 'OFFLINE (the server down) the scan opens from what this machine fetched before', `${fmt(uo.wall)} ${fmt(uo.box)} ${fmt(uo.above)}`);
  const lsg = r.lodsog, lu = r.lodsogurl, lo2 = r.lodsogoff;
  if (lsg) note(dom(lsg.wall) === 'red' && dom(lsg.box) === 'blue' && dom(lsg.green) === 'green' && dom(lsg.above) !== 'red', 'a Streamed SOG folder (lod-meta.json) draws as the scan (its finest level)', `${fmt(lsg.wall)} ${fmt(lsg.box)} ${fmt(lsg.green)} ${fmt(lsg.above)}`);
  if (lu) {
    note(lu.builds?.length >= 2 && lu.builds[0] < lu.builds[1], 'a hosted Streamed SOG: the COARSE level built first, then the finest', `builds ${JSON.stringify(lu.builds)}`);
    note(lu.loads?.length >= 2 && lu.loads[0] < 10000 && lu.loads[lu.loads.length - 1] > 30000, 'the engine drew the coarse scan, then took the full one when it was ready', `the engine drew ${JSON.stringify(lu.loads)} splats, in that order`);
    note(dom(lu.wall) === 'red' && dom(lu.box) === 'blue' && dom(lu.above) !== 'red', 'and the full scan stands where the scan does', `${fmt(lu.wall)} ${fmt(lu.box)} ${fmt(lu.above)}`);
  }
  if (lo2) note(dom(lo2.wall) === 'red' && dom(lo2.box) === 'blue' && dom(lo2.above) !== 'red', 'OFFLINE, a hosted Streamed SOG opens from what was fetched', `${fmt(lo2.wall)} ${fmt(lo2.box)} ${fmt(lo2.above)}`);
  // G9-3: a Spark .rad and a 3D Tiles tileset — the same three proofs.
  for (const [what, disk, url, off] of [['a Spark .rad', r.rad, r.radurl, r.radoff], ['a 3D Tiles tileset (SPZ tiles, an external tileset, placed on the globe)', r.tiles, r.tilesurl, r.tilesoff]]) {
    if (disk) note(dom(disk.wall) === 'red' && dom(disk.box) === 'blue' && dom(disk.green) === 'green' && dom(disk.above) !== 'red', `${what} on disk draws as the scan (its finest)`, `${fmt(disk.wall)} ${fmt(disk.box)} ${fmt(disk.green)} ${fmt(disk.above)}`);
    if (url) {
      note(url.builds?.length >= 2 && url.builds[0] < url.builds[1], `${what} from a URL: the COARSE look built first, then the finest`, `builds ${JSON.stringify(url.builds)}`);
      note(url.loads?.length >= 2 && url.loads[0] < 10000 && url.loads[url.loads.length - 1] > 30000, `${what} from a URL: the engine drew the coarse scan, then the full one`, `the engine drew ${JSON.stringify(url.loads)} splats, in that order`);
      note(dom(url.wall) === 'red' && dom(url.box) === 'blue' && dom(url.above) !== 'red', `${what} from a URL: the full scan stands where the scan does`, `${fmt(url.wall)} ${fmt(url.box)} ${fmt(url.above)}`);
    }
    if (off) note(dom(off.wall) === 'red' && dom(off.box) === 'blue' && dom(off.above) !== 'red', `OFFLINE, ${what} opens from what was fetched`, `${fmt(off.wall)} ${fmt(off.box)} ${fmt(off.above)}`);
  }
  const fx = r.framedRelit, fx1 = r.framedRelit1;
  if (fx?.edPts) {
    const e = fx.edPts, lum = (c) => (c[0] + c[1] + c[2]) / 3;
    const said = `editor: pool ${fmt(e.pool)}, away ${fmt(e.away)}, wall ${fmt(e.wall)} · engine: pool ${fmt(fx.pool)}, away ${fmt(fx.away)}, wall ${fmt(fx.wall)}`;
    note(lum(e.pool) > 150 && lum(e.away) < 70 && lum(e.wall) < 70, 'the EDITOR lights a relit scan (Rendered, house 0): a pool under the wash, the rest dark — as the engine', said);
  }
  if (fx1?.edPts) {
    const e = fx1.edPts;
    note(dom(e.wall) === 'red' && Math.abs(e.wall[0] - fx1.wall[0]) < 30, 'the EDITOR at house 1 shows the capture again (the wall as the engine shows it)', `editor wall ${fmt(e.wall)}, pool ${fmt(e.pool)} · engine wall ${fmt(fx1.wall)}, pool ${fmt(fx1.pool)}`);
  }
  for (const [ft, fm] of [['framed', r.framed], ['framedSH', r.framedSH]]) {
  if (fm) {
    const e = fm.edRed, g = fm.enRed;
    const ok = !!(e && g && e.area > 0 && g.area > 0);
    const d = ok ? Math.hypot(e.cx - g.cx, e.cy - g.cy) : NaN, ar = ok ? e.area / g.area : NaN;
    const said = ok ? `editor centroid ${e.cx.toFixed(3)},${e.cy.toFixed(3)} area ${e.area.toFixed(3)} · engine ${g.cx.toFixed(3)},${g.cy.toFixed(3)} area ${g.area.toFixed(3)} (in view heights)` : 'no red in one of the views';
    note(ok && d <= 0.02, `${ft}: the editor and the engine frame the scan at the SAME PLACE (wall centroid within 2 % of the view)`, said);
    note(ok && ar > 0.95 && ar < 1.05, `${ft}: the editor draws the scan as SOLID as the engine (its area within 5 %)`, said);
    if (ft === 'framedSH') {
      const sides = ok ? `red − blue, left / right half: editor ${e.rbL.toFixed(0)} / ${e.rbR.toFixed(0)} · engine ${g.rbL.toFixed(0)} / ${g.rbR.toFixed(0)}` : '';
      note(ok && e.rbR - e.rbL > 25 && g.rbR - g.rbL > 25 && Math.abs((e.rbR - e.rbL) - (g.rbR - g.rbL)) < 0.25 * (g.rbR - g.rbL),
        'the editor shows a scan’s VIEW-DEPENDENT colour as the engine does (its SH: the halves turn the same ways, within 25 %)', sides);
    }
  }
  }
  console.log(failures.length ? `\nFAILED: ${failures.join('; ')}` : '\nall splat checks passed');
  process.exit(failures.length ? 1 : 0);
})();
