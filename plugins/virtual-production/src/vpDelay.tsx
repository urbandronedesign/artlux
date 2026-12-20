// VP4 §5.4 — MEASURE A CAMERA'S TRACKING DELAY (the inspector's Timing section; engine autodelay.rs does the work).
//
// The operator picks the surface showing this camera's feed, presses Measure and pans the real camera sharply for N
// seconds; the engine correlates the tracker's angular speed with the feed's image motion and answers ONE result. The
// result is SHOWN, never applied: Apply writes `delayMs` only when the operator says so — a bad measurement (a feed
// that is not this camera, a pan too gentle) must never silently move a camera that was right.
//
// State is module-level (one measurement per camera, kept across re-renders and a context switch) with its own tiny
// subscription, so the inspector re-renders on a measurement's progress without touching vpStore's ≤4 Hz pump.
// Colour is status only (docs/DESIGN-SYSTEM.md): glyph + colour, red confined to the glyph.

import React, { memo, useEffect, useState, useSyncExternalStore } from 'react';
import type { TrackedCamera } from '../../../shared/protocol';
import { Button, Field, Select } from '@/components/ui'; // host UI primitives (presentational)
import { help as helpTip } from '@/services/helpBus';
import * as vpStore from './vpStore';
import { patchCamera } from './vpModel';

/** The engine's answer (`vpDelay`). */
export interface VpDelayResult { ok: boolean; delayMs?: number | null; confidence?: number; peakCorr?: number; why?: string; frames?: number; samples?: number }
type Run = { phase: 'measuring'; surface: string; started: number; seconds: number } | { phase: 'done'; surface: string; result: VpDelayResult };

const runs = new Map<string, Run>();
const subs = new Set<() => void>();
let rev = 0;
const bump = (): void => { rev++; subs.forEach((s) => s()); };
const subscribe = (cb: () => void): (() => void) => { subs.add(cb); return () => { subs.delete(cb); }; };
const getRev = (): number => rev;
/** The feed surface last picked per camera (a re-measure keeps it). */
const picked = new Map<string, string>();

/** How long a measurement listens. 8 s holds four or five sharp pans and a pause or two. */
const SECONDS = 8;
/** Confidence bands (autodelay.rs: peak height × separation from the next-best lag; a clean synthetic pan reads ~0.5). */
const GOOD = 0.3, FAIR = 0.15;

async function measure(cameraId: string, surface: string): Promise<void> {
  const ipc = vpStore.pluginIpc();
  if (!ipc) return;
  runs.set(cameraId, { phase: 'measuring', surface, started: performance.now(), seconds: SECONDS });
  bump();
  let result: VpDelayResult;
  try {
    const r = (await ipc.invoke('vp:measureDelay', { camera: cameraId, surface, seconds: SECONDS })) as Partial<VpDelayResult> | undefined;
    result = { ok: !!r?.ok, delayMs: typeof r?.delayMs === 'number' ? r.delayMs : null, confidence: Number(r?.confidence) || 0, peakCorr: Number(r?.peakCorr) || 0,
      why: typeof r?.why === 'string' ? r.why : '', frames: Number(r?.frames) || 0, samples: Number(r?.samples) || 0 };
  } catch (e) {
    result = { ok: false, why: String(e) };
  }
  // A cancel already cleared the run: the late answer has nowhere to go.
  if (runs.get(cameraId)?.phase !== 'measuring') return;
  runs.set(cameraId, { phase: 'done', surface, result });
  bump();
}

function cancel(cameraId: string): void {
  runs.delete(cameraId);
  vpStore.pluginIpc()?.send('vp:cancelDelay', cameraId);
  bump();
}

/** Live inputs first: a camera feed is a CAMERA / NDI / SPOUT surface or (VP-K K1) a Camera feed — the DeckLink — but any surface the engine draws can be read. */
const LIVE = new Set(['VP_SDI', 'CAMERA', 'NDI', 'SPOUT']);

function Countdown({ run }: { run: Extract<Run, { phase: 'measuring' }> }): React.ReactElement {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  const left = Math.max(0, run.seconds - (performance.now() - run.started) / 1000);
  return (
    <div className="text-mini text-fg-1" role="status">
      {left > 0
        ? <>Pan the camera sharply left and right a few times, with short pauses — <span className="font-mono">{Math.ceil(left)} s</span></>
        : 'Working it out…'}
    </div>
  );
}

function Result({ cam, run }: { cam: TrackedCamera; run: Extract<Run, { phase: 'done' }> }): React.ReactElement {
  const r = run.result;
  if (!r.ok || typeof r.delayMs !== 'number') {
    return (
      <div className="text-mini text-fg-2" role="status">
        <span className="text-danger mr-1" aria-hidden>✕</span>No measurement — {r.why || 'the engine gave no reason'}
      </div>
    );
  }
  const c = r.confidence ?? 0;
  const [glyph, cls, word] = c >= GOOD ? ['✓', 'text-ok', 'good'] : c >= FAIR ? ['!', 'text-warn', 'fair — measure again'] : ['✕', 'text-danger', 'poor — do not trust'];
  const delay = Math.max(0, Math.round(r.delayMs));
  const same = Math.round(cam.delayMs) === delay;
  return (
    <div className="space-y-1" role="status">
      <div className="flex items-center gap-2 text-mini text-fg-1">
        <span className={cls} aria-hidden>{glyph}</span>
        <span>Measured <span className="font-mono">{r.delayMs.toFixed(1)} ms</span></span>
        <span className="text-fg-2">confidence {Math.round(c * 100)} % · {word}</span>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={same} title={same ? 'The camera already uses this delay' : `Set this camera's Delay to ${delay} ms`}
          onClick={() => vpStore.setDoc(patchCamera(vpStore.doc(), cam.id, { delayMs: delay, delayMeasured: { at: Date.now(), ms: r.delayMs as number } }))}>
          {same ? 'Applied' : `Apply ${delay} ms`}
        </Button>
        {r.delayMs < 0 && <span className="text-mini text-fg-2">The picture leads the tracker — check the feed is this camera.</span>}
      </div>
    </div>
  );
}

/** The Measure delay block — goes in the camera inspector's Timing section (tracked cameras only). */
export const MeasureDelay = memo(function MeasureDelay({ cam }: { cam: TrackedCamera }) {
  useSyncExternalStore(subscribe, getRev);
  const surfaces = vpStore.surfaceList();
  const live = surfaces.filter((s) => LIVE.has(s.type));
  const choice = picked.get(cam.id) ?? (live[0] ?? surfaces[0])?.id ?? '';
  const run = runs.get(cam.id);
  const measuring = run?.phase === 'measuring';
  const engine = vpStore.engineStatus();
  const can = engine.on && engine.state === 'up' && !!choice && !!vpStore.pose(cam.id);
  const why = !engine.on || engine.state !== 'up' ? 'needs the native engine running' : !choice ? 'make a surface showing this camera first' : !vpStore.pose(cam.id) ? 'no tracking received yet' : '';
  return (
    <div className="space-y-1 pt-1">
      <div className="text-mini text-fg-2">Measure delay — from the camera's own picture</div>
      <Field label="Camera feed">
        <Select value={choice} disabled={measuring} onChange={(e) => { picked.set(cam.id, e.target.value); bump(); }}>
          {!surfaces.length && <option value="">No surfaces</option>}
          {live.length > 0 && <optgroup label="Live inputs">{live.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
          {surfaces.filter((s) => !LIVE.has(s.type)).length > 0 && (
            <optgroup label="Other surfaces">{surfaces.filter((s) => !LIVE.has(s.type)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
          )}
        </Select>
      </Field>
      <div className="flex items-center gap-2">
        {measuring
          ? <Button size="sm" onClick={() => cancel(cam.id)}>Cancel</Button>
          : <Button size="sm" disabled={!can} title={why || `Listen for ${SECONDS} s while you pan`} onClick={() => void measure(cam.id, choice)} {...helpTip('vp.measure-delay')}>Measure delay</Button>}
        {!measuring && why && <span className="text-mini text-fg-2">{why}</span>}
      </div>
      {run?.phase === 'measuring' && <Countdown run={run} />}
      {run?.phase === 'done' && <Result cam={cam} run={run} />}
    </div>
  );
});
