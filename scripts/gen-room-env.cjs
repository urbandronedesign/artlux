// D2b (plans/engine-d2-many-lights.md) — THE EDITOR'S ENVIRONMENT, AS A FILE THE ENGINE SHIPS.
//
// The editor's Rendered look lights its PBR materials with three's RoomEnvironment, prefiltered by three's WebGPU
// PMREMGenerator (`fromScene(new RoomEnvironment(), 0.04)`, RenderedMode.tsx) at environmentIntensity 0.08. The
// engine does not re-implement the generator (a scene render + a GGX importance-sampled convolution per level): it
// samples THE SAME ATLAS, made by three itself, exactly as the SMAA lookup textures are three's own images.
//
// This runs that generator in Electron on the build machine's GPU, reads the half-float cube-UV atlas back, and
// writes it to engine/artlux-engine/assets/room-env.png as a 16-bit RGBA PNG whose channels ARE the half-float bit
// patterns (lossless; the engine uploads them as Rgba16Float). Re-run it only when three is upgraded:
//
//   npx electron scripts/gen-room-env.cjs        (ELECTRON_RUN_AS_NODE must be unset)
//
// A scratch profile, its own window, nothing of the app's — it touches no user data.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'engine', 'artlux-engine', 'assets', 'room-env.png');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-roomenv-'));
app.setPath('userData', scratch);

const three = (p) => pathToFileURL(path.join(ROOT, 'node_modules', 'three', p)).href;
const PAGE = `<!doctype html><meta charset="utf-8">
<script type="importmap">${JSON.stringify({ imports: {
  'three': three('build/three.webgpu.js'),
  'three/webgpu': three('build/three.webgpu.js'),
  'three/addons/': three('examples/jsm/'),
} })}</script>
<script type="module">
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
try {
  const r = new THREE.WebGPURenderer();
  await r.init();
  if (!r.backend.isWebGPUBackend) throw new Error('not the WebGPU backend — the editor\\'s Rendered look needs it');
  // RenderedMode.tsx, as written there.
  const pm = new THREE.PMREMGenerator(r);
  const rt = pm.fromScene(new RoomEnvironment(), 0.04);
  const px = await r.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height);
  const u16 = new Uint16Array(px.buffer, px.byteOffset, px.byteLength / 2);
  let s = ''; const b = new Uint8Array(u16.buffer, u16.byteOffset, u16.byteLength);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  window.__env = { w: rt.width, h: rt.height, type: rt.texture.type, n: u16.length, rev: THREE.REVISION, b64: btoa(s) };
} catch (e) { window.__env = { error: String(e && e.stack || e) }; }
</script>`;

// A 16-bit RGBA PNG (colour type 6, depth 16), filter "Up" per row — the atlas is smooth, so it deflates well.
function png16(w, h, u16) {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (buf) => { let c = -1; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const stride = w * 8;
  const raw = Buffer.alloc((stride + 1) * h);
  const row = Buffer.alloc(stride), prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < w * 4; i++) row.writeUInt16BE(u16[y * w * 4 + i], i * 2);   // PNG is big-endian
    raw[y * (stride + 1)] = 2;
    for (let i = 0; i < stride; i++) raw[y * (stride + 1) + 1 + i] = (row[i] - prev[i]) & 255;
    row.copy(prev);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 16; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

app.whenReady().then(async () => {
  const html = path.join(scratch, 'room-env.html');
  fs.writeFileSync(html, PAGE);
  const win = new BrowserWindow({ show: false, width: 64, height: 64 });
  await win.loadFile(html);
  let env = null;
  for (let i = 0; i < 300 && !env; i++) {
    env = await win.webContents.executeJavaScript('window.__env || null');
    if (!env) await new Promise((r) => setTimeout(r, 100));
  }
  if (!env || env.error) { console.error('room-env: failed —', env ? env.error : 'timed out'); app.exit(1); return; }
  const u16 = new Uint16Array(Buffer.from(env.b64, 'base64').buffer.slice(0));
  if (u16.length !== env.w * env.h * 4) { console.error(`room-env: ${u16.length} values for ${env.w} x ${env.h} RGBA`); app.exit(1); return; }
  fs.writeFileSync(OUT, png16(env.w, env.h, u16));
  console.log(`room-env: three r${env.rev}, ${env.w} x ${env.h} half-float (type ${env.type}) -> ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`);
  app.exit(0);
});
