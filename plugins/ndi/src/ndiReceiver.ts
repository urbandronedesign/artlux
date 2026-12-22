import type { NdiFrame } from './types';

// Receives NDI frames (downscaled RGBA) from the plugin's main entry over the generic plugin IPC
// bridge and assembles them into a canvas usable as surface content — mirrors spoutReceiver.ts.
// Channels: 'ndi:configure' (send), 'ndi:frame' (on). Discovery: ndiDiscovery.ts.

// ONE ENTRY PER STREAM, keyed by stream name ('' = first discovered source). Main runs a receiver per
// entry and tags each frame with that key, so two layers on two different streams each see their own
// picture instead of fighting over the single receiver this used to be.
interface Stream {
  // OffscreenCanvas, not a DOM element: this is never displayed — it exists to be sampled — and an
  // OffscreenCanvas is the version that can live in a worker once the engine moves there. Falls back to
  // a detached <canvas> where the API is missing.
  canvas: OffscreenCanvas | HTMLCanvasElement | null;
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  imageData: ImageData | null;
  latest: NdiFrame | null;
  // `seq` counts arrivals, `painted` records which one the canvas holds. getNdiCanvas() is called once
  // per consuming surface AND again inside the GPU sampler's per-surface closure, so without this the
  // same unchanged bytes were re-packed and re-uploaded several times per frame — and on every frame
  // while the source sat idle.
  seq: number;
  painted: number;
}
const streams = new Map<string, Stream>();
let unsub: (() => void) | null = null;

export function startNdi(name: string): void {
  if (typeof window === 'undefined' || !window.artlux) return;
  if (!streams.has(name)) streams.set(name, { canvas: null, ctx: null, imageData: null, latest: null, seq: 0, painted: -1 });
  window.artlux.pluginSend?.('ndi:configure', { id: name, enabled: true, name });
  if (!unsub) {
    unsub = window.artlux.pluginOn?.('ndi:frame', (id, f) => {
      const st = streams.get(id as string);
      if (st) { st.latest = f as NdiFrame; st.seq++; }
    }) ?? null;
  }
}

export function stopNdi(name: string): void {
  if (!streams.delete(name)) return;
  window.artlux?.pluginSend?.('ndi:configure', { id: name, enabled: false });
  if (streams.size === 0) { unsub?.(); unsub = null; }
}

// The size getNdiCanvas would hand over, without painting it (the native engine link's question every tick).
export function getNdiSize(name: string): [number, number] | null {
  const l = streams.get(name)?.latest;
  return l && l.width > 0 && l.height > 0 ? [l.width, l.height] : null;
}

// Discovery ('ndi:list' / 'ndi:available') moved to ndiDiscovery.ts: it holds no stream, and the
// editor fragment that uses it must be importable without this receiver (the plugin's UI half, E5/W5).

// A stream's true aspect ratio (w/h), or null until a frame arrives.
export function getNdiAspect(name: string): number | null {
  const latest = streams.get(name)?.latest;
  if (!latest || !latest.srcWidth || !latest.srcHeight) return null;
  return latest.srcWidth / latest.srcHeight;
}

// Returns a canvas with stream `name`'s latest frame, or null if none yet.
export function getNdiCanvas(name: string): OffscreenCanvas | HTMLCanvasElement | null {
  const st = streams.get(name);
  if (!st?.latest) return null;
  const { width, height, data } = st.latest;
  if (width <= 0 || height <= 0) return null;
  if (!st.canvas || st.canvas.width !== width || st.canvas.height !== height) {
    st.canvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });
    st.ctx = st.canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
    st.imageData = null;
    st.painted = -1; // a new canvas holds nothing
  }
  if (!st.ctx) return null;
  if (st.painted === st.seq) return st.canvas; // no new frame since the last paint
  if (!st.imageData) st.imageData = st.ctx.createImageData(width, height);
  st.imageData.data.set(data);
  st.ctx.putImageData(st.imageData, 0, 0);
  st.painted = st.seq;
  return st.canvas;
}
