import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NdiFrame } from './types';

// Loads the native NDI addon (native/ndi/ndi.node) in the main process — the sandboxed
// renderer can't require a .node, so frames cross via IPC. Mirrors spoutManager for receive;
// adds multi-instance send (one named NDI source per projector output). Degrades gracefully
// if the addon or the NDI runtime is absent (NDI features become unavailable, not crashes).

interface NdiNative {
  runtimeAvailable(): boolean;
  setRecvCap(w: number, h: number): void;
  listSources(): string[];
  recvConnect(name: string): void;
  recvDisconnect(): void;
  recvFrame(): NdiFrame | null;
  // Keyed receivers (one per stream). Absent from an addon built before multi-receive: then only the
  // legacy single receiver above exists, and startRecv falls back to it — see `multi`.
  recvOpen?(id: string, name: string): void;
  recvClose?(id: string): void;
  recvFrameOf?(id: string): NdiFrame | null;
  sendCreate(id: string, name: string): void;
  sendFrame(id: string, width: number, height: number, data: Buffer): void;
  sendDestroy(id: string): void;
}

const req = createRequire(__filename);

// The addon links Processing.NDI.Lib.x64.dll — make sure it's on the DLL search path before
// loading. The NDI Runtime installer sets NDI_RUNTIME_DIR_V6; also try the SDK + known paths
// so NDI works even if the system PATH wasn't refreshed since install.
function ensureNdiOnPath(): void {
  if (process.platform !== 'win32') return;
  const sdk = process.env.NDI_SDK_DIR;
  const dirs = [
    process.env.NDI_RUNTIME_DIR_V6,
    process.env.NDI_RUNTIME_DIR_V5,
    'C:\\Program Files\\NDI\\NDI 6 Runtime\\v6',
    sdk ? join(sdk, 'Bin', 'x64') : undefined,
  ].filter((d): d is string => !!d && existsSync(d));
  if (dirs.length) process.env.PATH = `${dirs.join(';')};${process.env.PATH ?? ''}`;
}

function loadNative(): NdiNative | null {
  ensureNdiOnPath();
  const candidates = [
    join(process.resourcesPath ?? '', 'ndi.node'), // packaged
    join(process.cwd(), 'native/ndi/ndi.node'),
    join(__dirname, '../../native/ndi/ndi.node'),
  ];
  for (const p of candidates) {
    try {
      if (existsSync(p)) return req(p) as NdiNative;
    } catch (e) {
      console.warn('[ndi] native load failed at', p, e);
    }
  }
  return null;
}

const native = loadNative();
console.log(native ? '[ndi] native addon loaded' : '[ndi] native addon unavailable');
if (native) {
  try { console.log(`[ndi] runtime available: ${native.runtimeAvailable()}`); }
  catch (e) { console.log('[ndi] runtimeAvailable threw:', e); }
}

// runtimeAvailable() throws/returns false if the NDI runtime DLL isn't installed.
export function available(): boolean {
  try { return native ? native.runtimeAvailable() : false; } catch { return false; }
}

// ---- Receive (one receiver per stream) ----
// Several NDI streams can play at once — one per timeline layer or surface. Each receiver is keyed by an
// id the renderer chooses (the stream name), so two layers on the SAME stream share one receiver and two
// layers on different streams each get their own. One poll timer drains all of them.

// Set the aspect-preserving receive cap (broadcast mode lifts it to 1080p).
export function setRecvCap(w: number, h: number): void {
  if (native) { try { native.setRecvCap(w, h); } catch (e) { console.warn('[ndi] setRecvCap failed', e); } }
}

export function listSources(): string[] {
  try { return native ? native.listSources() : []; } catch { return []; }
}

// Does the loaded addon have keyed receivers? An older prebuilt does not — then the LAST stream asked
// for wins, exactly as before multi-receive, and we say so once in the log.
const multi = !!native && typeof native.recvOpen === 'function' && typeof native.recvFrameOf === 'function';
let warnedSingle = false;

interface RecvState { name: string; connected: boolean; onFrame: (frame: NdiFrame) => void }
const receivers = new Map<string, RecvState>();
const retries = new Map<string, NodeJS.Timeout>();
let recvTimer: NodeJS.Timeout | null = null;

function poll(): void {
  if (!native) return;
  for (const [id, r] of receivers) {
    if (!r.connected) continue;
    try {
      const f = multi ? native.recvFrameOf!(id) : native.recvFrame();
      if (f) r.onFrame(f);
    } catch { /* transient receive error */ }
  }
}

function ensurePoll(): void {
  const any = [...receivers.values()].some(r => r.connected);
  if (any && !recvTimer) recvTimer = setInterval(poll, 16); // ~60 Hz poll
  else if (!any && recvTimer) { clearInterval(recvTimer); recvTimer = null; }
}

// ⚠ A SOURCE THAT IS NOT THERE YET IS RETRIED, NOT GIVEN UP ON. recvConnect throws "ndi source not
// found" when nothing matching is on the network at the moment the surface starts, and this used to log
// that and return — so the surface stayed dark for the life of the process even after the sender came
// up. Boot order at a venue is not something an operator controls: measured 2026-10-24 with NDI Tools ▸
// Test Patterns, a sender started 15 s after ArtLux was never picked up (still dark 20 s later), while
// the same sender started first worked at once. Retry every RECV_RETRY_MS until it connects or the
// surface lets go; log the first failure, then about once a minute, so a machine log shows the wait
// without being flooded by it.
const RECV_RETRY_MS = 2000;

// Start (or re-point) receiver `id` on stream `name` ('' = first discovered source).
export function startRecv(id: string, name: string, onFrame: (frame: NdiFrame) => void): void {
  if (!native) return;
  const prev = receivers.get(id);
  if (prev && prev.name === name && prev.connected) { prev.onFrame = onFrame; return; }
  stopRecv(id);
  if (!multi) {
    // Legacy addon: one receiver for the whole app — drop the others so the poll reads only this one.
    if (receivers.size && !warnedSingle) { warnedSingle = true; console.warn('[ndi] this ndi.node has a single receiver — only the last NDI stream asked for plays. Rebuild it (npm run build:ndi).'); }
    for (const other of [...receivers.keys()]) stopRecv(other);
  }
  const st: RecvState = { name, connected: false, onFrame };
  receivers.set(id, st);
  let attempts = 0;
  const attempt = (): void => {
    retries.delete(id);
    if (receivers.get(id) !== st) return;                     // stopped or re-pointed while waiting
    attempts++;
    try { if (multi) native.recvOpen!(id, name); else native.recvConnect(name); } catch (e) {
      if (attempts === 1 || attempts % 30 === 0) console.error(`[ndi] connect "${name || 'first source'}" failed (attempt ${attempts}, retrying every ${RECV_RETRY_MS / 1000}s)`, e);
      retries.set(id, setTimeout(attempt, RECV_RETRY_MS));
      return;
    }
    if (attempts > 1) console.info(`[ndi] connected to "${name || 'first source'}" after ${attempts} attempts`);
    st.connected = true;
    ensurePoll();
  };
  attempt();
}

// Stop receiver `id`, or every receiver when no id is given.
export function stopRecv(id?: string): void {
  const ids = id === undefined ? [...receivers.keys()] : [id];
  for (const k of ids) {
    const t = retries.get(k);
    if (t) { clearTimeout(t); retries.delete(k); }
    if (!receivers.delete(k)) continue;
    if (native) { try { if (multi) native.recvClose!(k); else native.recvDisconnect(); } catch { /* */ } }
  }
  ensurePoll();
}

// ---- Send (one named NDI source per projector output) ----
// `wanted`: every sender the renderer configured (outputId → source name). `senders`: those that exist in the
// addon now. They differ only while SUSPENDED (E6f): the native engine shows the outputs and sends them itself,
// under the same names, so the app's senders are released — and re-created from `wanted` when it stops.
const wanted = new Map<string, string>();
const senders = new Set<string>();
// E6f / E6i step 2: the outputs whose NDI the native engine sends (by output id) — the app's sender stands down for those.
let suspended: ReadonlySet<string> = new Set();

function create(outputId: string, name: string): void {
  if (!native || senders.has(outputId)) return;
  try { native.sendCreate(outputId, name); senders.add(outputId); }
  catch (e) { console.error('[ndi] send create failed', e); }
}
function release(outputId: string): void {
  if (!senders.has(outputId)) return;
  senders.delete(outputId);
  if (native) { try { native.sendDestroy(outputId); } catch { /* */ } }
}

export function sendConfigure(outputId: string, enabled: boolean, name: string): void {
  if (!native) return;
  if (enabled) {
    wanted.set(outputId, name);
    if (!suspended.has(outputId)) create(outputId, name);
  } else {
    sendDestroy(outputId);
  }
}

export function sendFrame(outputId: string, width: number, height: number, data: Buffer): void {
  if (!native || !senders.has(outputId)) return;
  try { native.sendFrame(outputId, width, height, data); } catch { /* transient send error */ }
}

export function sendDestroy(outputId: string): void {
  wanted.delete(outputId);
  release(outputId);
}

export function stopAllSenders(): void {
  for (const id of [...wanted.keys()]) sendDestroy(id);
  for (const id of [...senders]) release(id);
}

/** E6f / E6i step 2: the outputs the native engine shows (and so sends): their app senders are released, every other
 *  wanted sender is (re)created. */
export function setSendersSuspended(outputs: ReadonlySet<string>): void {
  suspended = new Set(outputs);
  let down = 0, up = 0;
  for (const id of [...senders]) if (suspended.has(id)) { release(id); down++; }
  for (const [id, name] of wanted) if (!suspended.has(id) && !senders.has(id)) { create(id, name); up++; }
  if (down) console.log(`[ndi] the engine sends ${down} projector output(s) — the app's sender(s) stood down`);
  if (up) console.log(`[ndi] the app sends ${up} projector output(s) again`);
}
