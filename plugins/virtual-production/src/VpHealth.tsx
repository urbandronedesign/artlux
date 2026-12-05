// UX1 (plans/vp-ux.md §5.2): the VP HEALTH dock tab — per tracked camera, rolling 10 s graphs of packet rate, jitter
// (position σ mm and angle σ ° over 1 s, computed ENGINE-side from the raw samples: trackin.rs `Cam::jitter`), packet
// age and the timecode lock strip, plus the delay in use against the last measured one — each with a one-line verdict
// in WORDS ("Tracking steady: 50 Hz, jitter 0.04 mm").
//
// HOW IT DRAWS — THE LIVE-PREVIEW PATTERN (docs/WORKSPACE.md "Live previews", contexts/panels/preview.tsx): one
// requestAnimationFrame loop owned by this panel, capped at HEALTH_HZ (20), started on mount and cancelled on unmount,
// and SKIPPING the draw while the panel is not visible (a background dock tab is laid out at 0×0, a hidden window has
// document.hidden). It is not a frame loop — it only reads vpStore's history rings (typed arrays the store fills per
// vpPose) and paints a <canvas>; the verdict words are written into a DOM node's textContent at ≤ 4 Hz. NOTHING here
// sets React state per frame: React renders the STRUCTURE (which cameras), on vpStore's ≤ 4 Hz pump, and that is all.
// Guarded by verify:invariants.
//
// Colour is status only (DESIGN-SYSTEM.md): the traces are the neutral text tier; amber/red only where a threshold is
// breached, and every colour is paired with words in the verdict.

import React, { memo, useEffect, useRef, useSyncExternalStore } from 'react';
import type { PanelProps } from '@artlux/sdk/renderer';
import type { TrackedCamera } from '../../../shared/protocol';
import * as vpStore from './vpStore';
import { isFixed, portOf } from './vpModel';

const HEALTH_HZ = 20;
/** Verdict words are re-written every Nth draw (20 Hz / 5 = 4 Hz). */
const WORDS_EVERY = 5;
/** Noise thresholds for the verdict (plan §6.6: sub-millimetre and sub-0.05° keep the inner frustum still on a wall). */
const JIT_POS_MM = 0.5, JIT_ANG_DEG = 0.05;
/** A rate that dips below this fraction of its 10 s peak reads "uneven". */
const RATE_DIP = 0.85;
/** Age above this (ms) is late for a 50 Hz tracker. */
const AGE_LATE_MS = 60;

const LANES = ['Rate', 'Jitter', 'Age', 'TC'] as const;
const LANE_H = 30, LABEL_W = 46;

function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }

function css(name: string, fallback: string): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

const fmtAgo = (ms: number): string => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min ago` : ms < 48 * 3600e3 ? `${Math.round(ms / 3600e3)} h ago` : `${Math.round(ms / 86400e3)} d ago`);

/** The verdict for one camera, in words, plus its level (for the glyph). Pure: reads the store and the ring. */
export function verdictOf(cam: TrackedCamera): { level: vpStore.VpLevel; text: string; delay: string } {
  const m = cam.delayMeasured;
  const delay = `Delay ${Math.round(cam.delayMs)} ms in use · ${m ? `measured ${Math.round(m.ms)} ms, ${fmtAgo(Date.now() - m.at)}` : 'never measured — Measure delay in the camera’s Timing section'}`;
  if (isFixed(cam)) return { level: 'ok', text: 'Fixed stage eye — nothing to track.', delay: '' };
  const tr = vpStore.trackOf(cam.id);
  const p = vpStore.pose(cam.id);
  if (tr === 'none') return { level: 'warn', text: `No tracking yet — nothing received on UDP port ${portOf(cam) ?? '?'}.`, delay };
  if (tr === 'stale' || !p) return { level: 'bad', text: `Tracking LOST — no fresh pose for ${p ? ((performance.now() - p.at + p.ageMs) / 1000).toFixed(1) : '?'} s.`, delay };
  // Rate steadiness over the 10 s window.
  const h = vpStore.historyOf(cam.id);
  let lo = Infinity, hi = 0;
  if (h) {
    // Over the CURRENT receiving run only, minus its first 1.2 s: the engine's rate is a 1 s count, so it ramps up from
    // 0 after a (re)start — that ramp is not a dropping network, and calling it "uneven" for 10 s would be a false alarm.
    const from = performance.now() - vpStore.HISTORY_S * 1000;
    const run: number[] = [];
    for (let k = 0; k < h.n; k++) { const i = (h.head - 1 - k + h.t.length) % h.t.length; if (h.t[i] < from || h.hz[i] <= 0) break; run.push(i); }
    const runStart = run.length ? h.t[run[run.length - 1]] : 0;
    for (const i of run) if (h.t[i] > runStart + 1200) { lo = Math.min(lo, h.hz[i]); hi = Math.max(hi, h.hz[i]); }
  }
  const hz = Math.round(p.hz);
  const jp = p.jit?.posMm, ja = p.jit?.angDeg;
  const jit = jp === undefined ? 'jitter —' : `jitter ${jp < 0.1 ? jp.toFixed(3) : jp.toFixed(2)} mm / ${(ja ?? 0) < 0.01 ? (ja ?? 0).toFixed(4) : (ja ?? 0).toFixed(3)}°`;
  const bad = p.bad ? `, ${p.bad} bad packet${p.bad === 1 ? '' : 's'}` : '';
  const noisy = (jp ?? 0) > JIT_POS_MM || (ja ?? 0) > JIT_ANG_DEG;
  const uneven = hi > 0 && lo < hi * RATE_DIP;
  const late = p.ageMs > AGE_LATE_MS;
  if (noisy) return { level: 'warn', text: `Tracking noisy: ${hz} Hz, ${jit}${bad} — check the tracker’s mount and its view of the markers.`, delay };
  if (uneven) return { level: 'warn', text: `Tracking uneven: ${Math.round(lo)}–${Math.round(hi)} Hz, ${jit}${bad} — the network or the tracker is dropping packets.`, delay };
  if (late) return { level: 'warn', text: `Tracking late: ${hz} Hz, packets ${Math.round(p.ageMs)} ms old, ${jit}${bad}.`, delay };
  return { level: p.bad ? 'warn' : 'ok', text: `Tracking steady: ${hz} Hz, ${jit}${bad}.`, delay };
}

/** Paint one camera's 10 s lanes. `w`/`h` are the canvas's CSS box; the backing store matches it. */
function paint(cv: HTMLCanvasElement, cam: TrackedCamera, colors: Record<string, string>): void {
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const w = cv.clientWidth, hgt = cv.clientHeight;
  if (w > 0 && hgt > 0 && (cv.width !== w || cv.height !== hgt)) { cv.width = w; cv.height = hgt; }
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.font = '10px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const h = vpStore.historyOf(cam.id);
  const now = performance.now();
  const span = vpStore.HISTORY_S * 1000;
  const gw = cv.width - LABEL_W;
  const xOf = (t: number): number => LABEL_W + gw * (1 - (now - t) / span);
  LANES.forEach((name, li) => {
    const y0 = li * LANE_H;
    ctx.fillStyle = colors.surface;
    ctx.fillRect(LABEL_W, y0 + 2, gw, LANE_H - 4);
    ctx.fillStyle = colors.fg3;
    ctx.fillText(name, 2, y0 + LANE_H / 2);
  });
  if (!h || !h.n) return;
  // Series, newest backwards, oldest first for the path. Scales: rate 0..max(60, peak); jitter 0..max(2× threshold,
  // peak); age 0..max(100 ms, peak).
  const idx: number[] = [];
  for (let k = 0; k < h.n; k++) { const i = (h.head - 1 - k + h.t.length) % h.t.length; if (h.t[i] < now - span) break; idx.push(i); }
  idx.reverse();
  const lane = (li: number, get: (i: number) => number, floor: number, warnAt: number | null, unit: string): void => {
    let peak = floor;
    for (const i of idx) { const v = get(i); if (Number.isFinite(v)) peak = Math.max(peak, v); }
    const y0 = li * LANE_H + 3, hh = LANE_H - 6;
    if (warnAt !== null && warnAt < peak) {
      ctx.strokeStyle = colors.warn; ctx.globalAlpha = 0.5; ctx.setLineDash([3, 3]);
      const wy = y0 + hh * (1 - warnAt / peak);
      ctx.beginPath(); ctx.moveTo(LABEL_W, wy); ctx.lineTo(cv.width, wy); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = colors.fg; ctx.lineWidth = 1.25;
    ctx.beginPath();
    let pen = false, last = NaN;
    for (const i of idx) {
      const v = get(i);
      if (!Number.isFinite(v)) { pen = false; continue; }
      const x = xOf(h.t[i]), y = y0 + hh * (1 - Math.min(1, v / peak));
      if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
      last = v;
    }
    ctx.stroke();
    ctx.fillStyle = colors.fg3;
    ctx.textAlign = 'right';
    ctx.fillText(Number.isFinite(last) ? `${last < 1 ? last.toFixed(3) : last.toFixed(1)} ${unit}` : '—', cv.width - 3, y0 + 6);
    ctx.textAlign = 'left';
  };
  lane(0, (i) => h.hz[i], 60, null, 'Hz');
  lane(1, (i) => h.posMm[i], JIT_POS_MM * 2, JIT_POS_MM, 'mm');
  lane(2, (i) => h.ageMs[i], 100, AGE_LATE_MS, 'ms');
  // TC strip: locked (ok) / configured but no signal (warn) / off (neutral). Words are in the verdict.
  const y0 = 3 * LANE_H + 8;
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k], x = xOf(h.t[i]), x1 = k + 1 < idx.length ? xOf(h.t[idx[k + 1]]) : cv.width;
    ctx.fillStyle = h.tc[i] === 1 ? colors.ok : h.tc[i] === 0 ? colors.warn : colors.line;
    ctx.fillRect(x, y0, Math.max(1, x1 - x), LANE_H - 16);
  }
}

const GLYPH: Record<vpStore.VpLevel, [string, string]> = { ok: ['✓', 'text-ok'], warn: ['!', 'text-warn'], bad: ['✕', 'text-danger'], off: ['–', 'text-fg-3'] };

/** One camera's block. The canvas and the verdict are written by the panel's loop through these refs. */
const CameraHealth = memo(function CameraHealth({ cam, register }: { cam: TrackedCamera; register: (id: string, el: { cv: HTMLCanvasElement | null; words: HTMLSpanElement | null; glyph: HTMLSpanElement | null; delay: HTMLDivElement | null } | null) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), words = useRef<HTMLSpanElement>(null), glyph = useRef<HTMLSpanElement>(null), delay = useRef<HTMLDivElement>(null);
  useEffect(() => { register(cam.id, { cv: cv.current, words: words.current, glyph: glyph.current, delay: delay.current }); return () => register(cam.id, null); }, [cam.id, register]);
  const fixed = isFixed(cam);
  return (
    <section className="space-y-1 min-w-[260px] flex-1">
      <div className="text-mini uppercase text-fg-2">{cam.name}</div>
      <div className="flex items-start gap-1.5 text-mini text-fg-1">
        <span ref={glyph} aria-hidden className="w-3 text-center" />
        <span ref={words} data-testid="vp-health-verdict" data-camera={cam.id} role="status" aria-live="polite" />
      </div>
      {!fixed && <div ref={delay} className="text-micro text-fg-2" />}
      {!fixed && <canvas ref={cv} className="w-full block" style={{ height: LANES.length * LANE_H }} aria-label={`${cam.name}: rate, jitter, age and timecode over the last 10 seconds`} />}
    </section>
  );
});

export const VpHealthPanel = memo(function VpHealthPanel(_props: PanelProps) {
  useVp();
  // UX4 §6: the 3D view draws the latency ghost while this tab is open (where latency is being judged).
  useEffect(() => vpStore.healthMounted(), []);
  const vp = vpStore.doc();
  const rootRef = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, { cv: HTMLCanvasElement | null; words: HTMLSpanElement | null; glyph: HTMLSpanElement | null; delay: HTMLDivElement | null }>());
  const register = useRef((id: string, el: { cv: HTMLCanvasElement | null; words: HTMLSpanElement | null; glyph: HTMLSpanElement | null; delay: HTMLDivElement | null } | null) => {
    if (el) els.current.set(id, el); else els.current.delete(id);
  }).current;

  // THE PANEL'S OWN BLIT LOOP (the Program Preview pattern): ≤ 20 Hz, only while mounted, idle while not visible.
  useEffect(() => {
    let raf = 0, last = -1e9, n = 0;
    let colors: Record<string, string> | null = null;
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / HEALTH_HZ) return;
      last = now;
      const root = rootRef.current;
      // Not visible (a background dock tab is 0×0, a minimised window is hidden): draw nothing, cost nothing.
      if (!root || document.hidden || root.clientWidth === 0 || root.clientHeight === 0) return;
      colors ??= { fg: css('--text-2', '#9a9a9a'), fg3: css('--text-3', '#8a8a8a'), ok: css('--ok', '#3fb950'), warn: css('--warn', '#e3b341'), line: css('--line-2', '#383838'), surface: css('--surface-2', '#1e1e1e') };
      const words = n++ % WORDS_EVERY === 0;
      for (const cam of vpStore.doc().cameras) {
        const el = els.current.get(cam.id);
        if (!el) continue;
        if (el.cv) paint(el.cv, cam, colors);
        if (words) {
          const v = verdictOf(cam);
          // textContent only when it changed — a polite live region re-announces on every write.
          if (el.words && el.words.textContent !== v.text) el.words.textContent = v.text;
          if (el.glyph) { const [g, c] = GLYPH[v.level]; if (el.glyph.textContent !== g) { el.glyph.textContent = g; el.glyph.className = `w-3 text-center ${c}`; } }
          if (el.delay && el.delay.textContent !== v.delay) el.delay.textContent = v.delay;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const e = vpStore.engineStatus();
  const l = vpStore.doc().ltc?.device;
  return (
    <div ref={rootRef} className="h-full overflow-auto p-2 space-y-2">
      {e.state !== 'unknown' && !e.on && (
        <div className="text-mini text-fg-2"><span className="text-warn mr-1" aria-hidden>!</span>The native engine is off for this run — nothing is tracked, so there is nothing to graph.</div>
      )}
      {vp.cameras.length === 0
        ? <div className="text-mini text-fg-2">No tracked camera yet. Add one in the Tracked cameras list (Virtual Production context); its health appears here.</div>
        : <div className="flex flex-wrap gap-4">{vp.cameras.map((c) => <CameraHealth key={c.id} cam={c} register={register} />)}</div>}
      <div className="text-micro text-fg-3">Last 10 s. Rate = packets per second · Jitter = the tracker’s noise (σ over 1 s, position) · Age = how old the newest packet is · TC strip = {l ? 'green locked, amber no signal' : 'timecode off (no LTC input set)'}.</div>
    </div>
  );
});
