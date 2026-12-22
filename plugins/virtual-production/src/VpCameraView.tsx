// VP-UX §5.1 — the CAMERA VIEW: what the tracked camera sees (plans/vp-ux.md §5.1, UX2).
//
// The picture is the engine's: a Virtual camera (VP_CAMERA) surface is drawn ONLY by the native engine (Simple look in
// vpworld.rs, Full look through the offscreen view3d presenter), and the app never renders it — its browser drawable is
// a card. So this panel shows the engine's own picture, through the ONE door the engine already has for handing the
// editor a picture it drew: the film previews (engine preview.rs, main enginePreview.ts, the SDK's
// createEnginePreviews). A surface becomes a WATCHED preview (kind "surface", ≤ 960 px, ≤ 20 Hz, throttled in the
// engine) for exactly as long as a Camera View is mounted, visible, and names it — `vp:watchPictures` with the set,
// [] when none. Unlike a film preview it replaces nothing the app draws, so it is not gated on who owns the wire.
//
// DRAWING DISCIPLINE (the Program Preview rule, docs/WORKSPACE.md "Live previews"): the picture and the overlays are
// drawn on the panel's OWN rAF loop, capped at 20 Hz, straight onto two canvases — never through React state. React
// renders only on a pick or an overlay toggle (and the store's ≤ 4 Hz tick for the header words). The loop also says
// whether the view is VISIBLE (a hidden dock tab, a 0-wide pane): a view nobody sees asks the engine for nothing.
//   • picture canvas — the engine's preview, letterboxed, blitted only when a NEW frame arrived (its `gen` moved);
//   • overlay canvas over it — frame lines, safe areas, the overscan band, timecode, name/status/delay, centre cross.
// verify:invariants holds this file to no per-frame React state.
//
// THE OVERSCAN BAND: a Virtual camera is rendered WIDER than the real lens by the camera's `overscan` (VP3-3: tangents
// × (1 + overscan)), so the wall keeps picture under the lens while tracking lags. The real lens frame is therefore the
// inner 1 / (1 + overscan) rectangle of the picture; everything outside it is shaded — it will NOT be in the shot.

import React, { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Camera } from 'lucide-react';
import { createEnginePreviews } from '@artlux/sdk/renderer';
import type { PanelProps, RendererPluginContext, EnginePreviews } from '@artlux/sdk/renderer';
import type { TrackedCamera } from '../../../shared/protocol';
import { Select } from '@/components/ui'; // host UI primitives (presentational)
import * as vpStore from './vpStore';
import { isFixed } from './vpModel';

/** The dock tab and the companion viewport (the same component; the viewport is full-bleed). */
export const CAMERA_VIEW_PANEL = 'vp.cameraView';
export const CAMERA_VIEW_VIEWPORT = 'vp.viewport.camera';

const VIEW_HZ = 20;

// ── The engine's pictures (one receiver for the plugin) ──────────────────────────────────────────
let previews: EnginePreviews | null = null;
/** The plugin's one receiver of engine pictures — the Camera View's, and the AI assist's (vpAssist.ts). */
export function receiver(): EnginePreviews {
  // NO freshness window: the engine redraws a Virtual camera only when its pose (or a picture it shows) changes, so a
  // still camera sends nothing for as long as it stays still — and its last frame is still exactly what it sees. (A
  // film's receiver times out to fall back to its own decoder; here there is nothing to fall back to.) The engine
  // being down is answered by the engine status card instead.
  if (!previews) previews = createEnginePreviews('surface', Number.POSITIVE_INFINITY);
  return previews;
}

// ── What the engine is asked to send: the union of every MOUNTED + VISIBLE view's surface ─────────
let ipcRef: RendererPluginContext['ipc'] | null = null;
let hostRef: RendererPluginContext['host'] | null = null;
const wants = new Map<string, string>();   // view instance → surface id
let sentWatch = '';
function syncWatch(): void {
  const ids = [...new Set(wants.values())].sort();
  const sig = ids.join('\n');
  if (sig === sentWatch) return;
  sentWatch = sig;
  ipcRef?.send('vp:watchPictures', ids);
}
/** Ask the engine for `surfaceId`'s picture on behalf of `view` (null = no longer) — the union is sent. */
export function want(view: string, surfaceId: string | null): void {
  if (surfaceId) { if (wants.get(view) === surfaceId) return; wants.set(view, surfaceId); }
  else if (!wants.delete(view)) return;
  syncWatch();
}

// ── A host PREVIEW of an engine-drawn surface (SDK previewDrawable — the Output Preview card) ─────────
// Asked by being called: each call renews a lease on the surface's picture (a `want` of its own), and a lease not
// renewed for LEASE_MS is dropped, so a card that unmounts or scrolls away stops the engine sending without telling
// anyone. The same receiver as the Camera View's: one picture per surface, however many look at it.
const LEASE_MS = 1500;
const leases = new Map<string, number>();
let leaseSweep: ReturnType<typeof setInterval> | null = null;
/** The engine's latest picture of `surfaceId` for a host preview, or null (none yet, or a window without the link). */
export function previewPicture(surfaceId: string): CanvasImageSource | null {
  if (!ipcRef) return null;   // a projector window: no link to the engine's pictures
  leases.set(surfaceId, performance.now());
  want(`preview:${surfaceId}`, surfaceId);
  leaseSweep ??= setInterval(() => {
    const now = performance.now();
    for (const [id, at] of leases) if (now - at > LEASE_MS) { leases.delete(id); want(`preview:${id}`, null); }
    if (!leases.size && leaseSweep) { clearInterval(leaseSweep); leaseSweep = null; }
  }, 500);
  return receiver().fresh(surfaceId)?.canvas ?? null;
}

/** What the view can show for this camera, read on render (≤ 4 Hz): the Virtual camera surfaces showing the world
 *  from it first (the default — unchanged), then every KEY (VP-K K2: the composite) and CAMERA FEED surface (VP-K K1: the real camera's picture —
 *  `feed: true`, so the overlays that only mean something for a render, the overscan band, are left off). */
function viewerSurfaces(cameraId: string): { id: string; name: string; feed: boolean }[] {
  const all = (hostRef?.surfaces.list() ?? []) as { id: string; name?: string; content?: { type?: string; vpCameraId?: string } }[];
  return [
    ...all.filter((s) => s.content?.type === 'VP_CAMERA' && s.content.vpCameraId === cameraId).map((s) => ({ id: s.id, name: s.name || s.id, feed: false })),
    ...all.filter((s) => s.content?.type === 'VP_KEY').map((s) => ({ id: s.id, name: `Key: ${s.name || s.id}`, feed: true })),
    ...all.filter((s) => s.content?.type === 'VP_SDI').map((s) => ({ id: s.id, name: `Feed: ${s.name || s.id}`, feed: true })),
  ];
}

// ── A test hook (scripts/test-vp-camera-view.cjs): blits counted, never read by the app ───────────
interface ViewStats { blits: number; ticks: number; surface: string | null; lastGen: number }
const stats: Record<string, ViewStats> = {};
if (typeof window !== 'undefined') (window as unknown as { __vpCameraView?: unknown }).__vpCameraView = stats;

// ── Overlays (persisted per panel, per machine) ───────────────────────────────────────────────────
interface Overlays { frame: boolean; safe: boolean; overscan: boolean; tc: boolean; info: boolean; cross: boolean }
const DEFAULT_OVERLAYS: Overlays = { frame: true, safe: true, overscan: true, tc: true, info: true, cross: true };
const OVERLAY_LABELS: [keyof Overlays, string, string][] = [
  ['frame', 'Frame', 'Frame lines for the sensor aspect'],
  ['safe', 'Safe', '90 % action-safe and 80 % title-safe areas'],
  ['overscan', 'Overscan', 'Shade the overscan band — the area outside the real lens, which will not be in the shot'],
  ['tc', 'TC', 'Timecode burn-in (while LTC is locked)'],
  ['info', 'Info', 'Camera name, tracking status and the delay in use'],
  ['cross', 'Cross', 'Centre cross'],
];
interface Prefs { camera: string | null; surface: string | null; overlays: Overlays }
const prefKey = (panel: string): string => `artlux.vp.cameraView.${panel}`;
function loadPrefs(panel: string): Prefs {
  try {
    const o = JSON.parse(localStorage.getItem(prefKey(panel)) ?? 'null') as Partial<Prefs> | null;
    if (o && typeof o === 'object') return { camera: typeof o.camera === 'string' ? o.camera : null, surface: typeof o.surface === 'string' ? o.surface : null, overlays: { ...DEFAULT_OVERLAYS, ...(o.overlays ?? {}) } };
  } catch { /* storage refused (a private profile): defaults */ }
  return { camera: null, surface: null, overlays: DEFAULT_OVERLAYS };
}
function savePrefs(panel: string, p: Prefs): void { try { localStorage.setItem(prefKey(panel), JSON.stringify(p)); } catch { /* not kept */ } }

function token(name: string, fallback: string): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

/** The overlay pass — pure drawing over the picture's rectangle (x, y, w, h) on the overlay canvas. */
function drawOverlays(g: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, cam: TrackedCamera, o: Overlays, colors: { ok: string; warn: string; fg: string }): void {
  const dpr = window.devicePixelRatio || 1;
  // The real lens: the inner 1 / (1 + overscan) of the picture (overscan widens the tangents, so linear in the image).
  const k = 1 / (1 + Math.max(0, cam.overscan ?? 0));
  const lens = { w: r.w * k, h: r.h * k, x: 0, y: 0 };
  lens.x = r.x + (r.w - lens.w) / 2; lens.y = r.y + (r.h - lens.h) / 2;
  if (o.overscan && k < 0.999) {
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath();
    g.rect(r.x, r.y, r.w, r.h);
    g.rect(lens.x + lens.w, lens.y, -lens.w, lens.h);   // counter-wound: a hole
    g.fill('evenodd');
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = dpr; g.setLineDash([4 * dpr, 4 * dpr]);
    g.strokeRect(lens.x + 0.5, lens.y + 0.5, lens.w - 1, lens.h - 1);
    g.setLineDash([]);
  }
  // The shooting format inside the lens: the sensor's recording aspect (resolution), fitted to the lens frame.
  const [rw, rh] = cam.sensor?.resolution ?? [16, 9];
  const aspect = rw > 0 && rh > 0 ? rw / rh : 16 / 9;
  let fw = lens.w, fh = lens.w / aspect;
  if (fh > lens.h) { fh = lens.h; fw = lens.h * aspect; }
  const f = { x: lens.x + (lens.w - fw) / 2, y: lens.y + (lens.h - fh) / 2, w: fw, h: fh };
  g.lineWidth = dpr;
  if (o.frame) { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1); }
  if (o.safe) {
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    for (const s of [0.9, 0.8]) g.strokeRect(f.x + (f.w * (1 - s)) / 2 + 0.5, f.y + (f.h * (1 - s)) / 2 + 0.5, f.w * s - 1, f.h * s - 1);
  }
  if (o.cross) {
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2, a = Math.max(8, Math.min(f.w, f.h) * 0.03);
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.beginPath(); g.moveTo(cx - a, cy); g.lineTo(cx + a, cy); g.moveTo(cx, cy - a); g.lineTo(cx, cy + a); g.stroke();
  }
  const fs = Math.round(Math.max(10, Math.min(16, f.h * 0.035)) * dpr);
  g.font = `600 ${fs}px ui-monospace, monospace`;
  g.textBaseline = 'top';
  const pad = 6 * dpr;
  const label = (text: string, x: number, y: number, align: CanvasTextAlign, color = colors.fg): number => {
    g.textAlign = align;
    const w = g.measureText(text).width;
    const bx = align === 'right' ? x - w - pad : align === 'center' ? x - w / 2 - pad : x;
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(bx, y, w + 2 * pad, fs + pad);
    g.fillStyle = color; g.fillText(text, align === 'right' ? x - pad : align === 'center' ? x : x + pad, y + pad / 2);
    return w + 2 * pad;
  };
  if (o.info) {
    const p = vpStore.pose(cam.id);
    const fixed = isFixed(cam);
    const stale = !fixed && vpStore.isStale(p);
    const glyph = fixed ? '■ fixed' : !p ? '○ no data' : stale ? '▲ stale' : `● ${Math.round(p.hz)} Hz`;
    const x0 = f.x + pad, y0 = f.y + pad;
    const w = label(cam.name, x0, y0, 'left');
    label(glyph, x0 + w + pad, y0, 'left', fixed || (p && !stale) ? colors.ok : colors.warn);
    label(`delay ${Math.round(cam.delayMs ?? 0)} ms${cam.predictMs ? ` · predict ${Math.round(cam.predictMs)} ms` : ''}`, f.x + f.w - pad, y0, 'right');
  }
  if (o.tc) {
    const l = vpStore.ltc();
    const tc = l?.locked ? (vpStore.pose(cam.id)?.tc ?? l.tc) : null;
    if (tc) label(tc, f.x + f.w / 2, f.y + f.h - fs - 2 * pad, 'center');
  }
}

// ── The view ─────────────────────────────────────────────────────────────────────────────────────
function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }
let instances = 0;

const CameraView = memo(function CameraView({ panel, bleed }: { panel: string; bleed: boolean }) {
  useVp();
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs(panel));
  const patch = (p: Partial<Prefs>): void => setPrefs((cur) => { const next = { ...cur, ...p }; savePrefs(panel, next); return next; });
  const viewKey = useRef(`${panel}#${++instances}`).current;
  const picRef = useRef<HTMLCanvasElement>(null);
  const ovRef = useRef<HTMLCanvasElement>(null);
  const waitRef = useRef<HTMLDivElement>(null);

  const cams = vpStore.doc().cameras;
  const cam = cams.find((c) => c.id === prefs.camera) ?? cams.find((c) => c.id === vpStore.selectedId()) ?? cams[0] ?? null;
  const surfaces = cam ? viewerSurfaces(cam.id) : [];
  const surface = surfaces.find((s) => s.id === prefs.surface) ?? surfaces[0] ?? null;
  const engine = vpStore.engineStatus();
  const engineOff = engine.state !== 'unknown' && !engine.on;
  // A restarting engine: its last frame is no longer what the camera sees (the receiver keeps frames forever).
  const engineDown = !engineOff && engine.state !== 'unknown' && engine.state !== 'up';
  const live = !!(cam && surface && !engineOff && !engineDown);

  // What the loop reads — through refs, so a pick does not restart it.
  const overlays = surface?.feed ? { ...prefs.overlays, overscan: false } : prefs.overlays;
  const curRef = useRef({ cam, surfaceId: surface?.id ?? null, overlays, live });
  curRef.current = { cam, surfaceId: surface?.id ?? null, overlays, live };

  useEffect(() => {
    const rx = receiver();
    const st: ViewStats = stats[viewKey] = { blits: 0, ticks: 0, surface: null, lastGen: -1 };
    const colors = { ok: token('--ok', '#3fb950'), warn: token('--warn', '#e3b341'), fg: token('--text-1', '#e8e8e8') };
    let raf = 0, last = -1e9;
    let drawnGen = -1, drawnFor: string | null = null, drawnW = 0, drawnH = 0;
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / VIEW_HZ) return;
      last = now;
      const pic = picRef.current, ov = ovRef.current;
      const cur = curRef.current;
      // VISIBLE = laid out with a size (a hidden dock tab or a collapsed pane has none): only then ask the engine.
      const visible = !!pic && pic.isConnected && pic.clientWidth > 0 && pic.clientHeight > 0 && !document.hidden;
      want(viewKey, visible && cur.live ? cur.surfaceId : null);
      if (!visible || !pic || !ov) return;
      st.ticks++; st.surface = cur.surfaceId;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(pic.clientWidth * dpr), h = Math.round(pic.clientHeight * dpr);
      let resized = false;
      for (const c of [pic, ov]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; resized = true; }
      const p = cur.live && cur.surfaceId ? rx.fresh(cur.surfaceId) : null;
      if (waitRef.current) waitRef.current.style.display = p || !cur.live ? 'none' : '';
      const g = pic.getContext('2d'), o = ov.getContext('2d');
      if (!g || !o) return;
      // The picture's rectangle in the view: letterboxed, never distorted (what the operator judges).
      const sw = p?.canvas.width ?? 16, sh = p?.canvas.height ?? 9;
      const s = Math.min(w / sw, h / sh);
      const rect = { w: sw * s, h: sh * s, x: 0, y: 0 };
      rect.x = (w - rect.w) / 2; rect.y = (h - rect.h) / 2;
      // BLIT only a NEW frame (or after a resize / a surface change) — the 20 Hz loop otherwise only redraws overlays.
      if (!p) { if (drawnGen !== -1 || resized) { g.clearRect(0, 0, w, h); drawnGen = -1; } }
      else if (p.gen !== drawnGen || drawnFor !== cur.surfaceId || resized || drawnW !== w || drawnH !== h) {
        g.clearRect(0, 0, w, h);
        try { g.drawImage(p.canvas, rect.x, rect.y, rect.w, rect.h); st.blits++; st.lastGen = p.gen; } catch { /* a canvas mid-resize — next tick */ }
        drawnGen = p.gen; drawnFor = cur.surfaceId; drawnW = w; drawnH = h;
      }
      o.clearRect(0, 0, w, h);
      if (p && cur.cam) drawOverlays(o, rect, cur.cam, cur.overlays, colors);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); want(viewKey, null); delete stats[viewKey]; };
  }, [viewKey]);

  const header = (
    <div className="h-7 shrink-0 flex items-center gap-1.5 px-2 border-b border-line-1 bg-surface-1 text-fg-2">
      <Camera size={12} className="text-fg-2 shrink-0" />
      {bleed && <span className="text-micro font-bold uppercase tracking-wider shrink-0">Camera View</span>}
      {cams.length > 0 && (
        <div className="w-32 shrink-0">
          <Select value={cam?.id ?? ''} onChange={(e) => patch({ camera: e.target.value || null, surface: null })} aria-label="Tracked camera">
            {cams.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
      )}
      {surfaces.length > 1 && (
        <div className="w-32 shrink-0">
          <Select value={surface?.id ?? ''} onChange={(e) => patch({ surface: e.target.value || null })} aria-label="Picture">
            {surfaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </div>
      )}
      <div className="flex-1" />
      {OVERLAY_LABELS.map(([k, label, title]) => (
        <button key={k} type="button" title={title} aria-pressed={prefs.overlays[k]}
          onClick={() => patch({ overlays: { ...prefs.overlays, [k]: !prefs.overlays[k] } })}
          className={`h-5 px-1.5 rounded-sm text-micro shrink-0 ${prefs.overlays[k] ? 'bg-accent-dim text-fg-1' : 'text-fg-3'}`}>
          {label}
        </button>
      ))}
    </div>
  );

  let empty: React.ReactNode = null;
  if (engineOff) {
    empty = (<><div className="text-xs text-fg-1 font-medium">Camera View needs the native engine</div>
      <div className="text-mini text-fg-2 max-w-sm">Only the engine renders a Virtual camera picture. It is off for this run ({engine.why || 'not available'}); the view comes back on a machine where it runs (Windows, not switched off in Preferences).</div></>);
  } else if (engineDown) {
    empty = <div className="text-mini text-warn">The engine is {engine.state} — the picture returns when it is up.</div>;
  } else if (!cam) {
    empty = (<><div className="text-xs text-fg-1 font-medium">No tracked camera yet</div>
      <div className="text-mini text-fg-2 max-w-sm">Add a tracked camera in the Virtual Production workspace's camera list, then make a Virtual camera surface that shows it.</div></>);
  } else if (!surface) {
    empty = (<><div className="text-xs text-fg-1 font-medium">No Virtual camera surface renders from {cam.name}</div>
      <div className="text-mini text-fg-2 max-w-sm">Make one: add a surface, set its content to <span className="text-fg-1">Virtual cam</span> and choose {cam.name}. Its picture appears here.</div></>);
  }

  return (
    <div className={`w-full h-full flex flex-col ${bleed ? 'bg-surface-0' : 'min-h-[200px]'}`} data-vp-camera-view={panel}>
      {header}
      <div className="relative flex-1 min-h-0 bg-black">
        <canvas ref={picRef} className="absolute inset-0 w-full h-full block" data-vp-camera-picture="" />
        <canvas ref={ovRef} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {empty
          ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center p-4 bg-surface-0">{empty}</div>
          : <div ref={waitRef} className="absolute inset-0 flex items-center justify-center text-micro text-fg-3 pointer-events-none">Waiting for the engine's picture…</div>}
      </div>
    </div>
  );
});

const CameraViewTab = memo(function CameraViewTab(_p: PanelProps) { return <CameraView panel={CAMERA_VIEW_PANEL} bleed={false} />; });
const CameraViewViewport = memo(function CameraViewViewport(_p: PanelProps) { return <CameraView panel={CAMERA_VIEW_VIEWPORT} bleed />; });

/**
 * Register the Camera View: the dock tab `vp.cameraView` and the full-bleed viewport `vp.viewport.camera` (a context
 * names it as its `companion`, so split view shows it beside the one 3D scene). Main window only.
 */
export function registerCameraView(ctx: RendererPluginContext): void {
  if (ctx.window !== 'main') return;
  ipcRef = ctx.ipc; hostRef = ctx.host;
  const icon = React.createElement(Camera, { size: 12 });
  ctx.panels.register({ id: CAMERA_VIEW_PANEL, mount: 'dock', title: 'Camera View', icon, Component: CameraViewTab });
  ctx.panels.register({ id: CAMERA_VIEW_VIEWPORT, mount: 'viewport', title: 'Camera View', icon, Component: CameraViewViewport });
  // A reloaded renderer starts with no watch: tell main so (it keeps the last set for a restarted engine).
  sentWatch = '\u0000';
  syncWatch();
}
