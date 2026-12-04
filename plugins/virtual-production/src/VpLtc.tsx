// VP4 §5.3 — the LTC TIMECODE section of the Virtual Production context (the camera list's column, under the cameras).
//
// What the operator needs from it: which sound-card input (and channel) the LTC cable is in, and proof it is being
// read — the timecode ticking, at what rate, and LOCKED. The engine reads the input itself (ltc.rs); this only picks
// it (saved with the project, ProjectData.vp.ltc) and shows the engine's 30 Hz report, re-rendered at the store's
// ≤4 Hz — a display that updates four times a second is plenty to see it run, and a native <select> re-rendered per
// frame drops the pick (CLAUDE.md). Status is glyph + colour (DESIGN-SYSTEM.md §6): ✓ ok locked · ! warn no signal.

import React, { memo, useEffect, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { IconButton, Field, Select } from '@/components/ui'; // host UI primitives (presentational)
import * as vpStore from './vpStore';

function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }

export const VpLtcSection = memo(function VpLtcSection() {
  useVp();
  const vp = vpStore.doc();
  const cfg = vp.ltc;
  const devs = vpStore.ltcDevices();
  const live = vpStore.ltc();
  const engineUp = vpStore.engineStatus().on && vpStore.engineStatus().state === 'up';
  // The list once the engine is up (and again on demand: an interface plugged in after the context opened).
  useEffect(() => { if (engineUp && devs === null) void vpStore.refreshLtcDevices(); }, [engineUp, devs]);

  const set = (device: string, channel: number): void => {
    const { ltc: _drop, ...rest } = vp;
    vpStore.setDoc(device ? { ...rest, ltc: { device, channel } } : rest);
  };
  // The saved input stays listed even when this machine does not have it (a project opened on another PC).
  const names = [...(devs ?? []).map((d) => d.name)];
  if (cfg?.device && !names.includes(cfg.device)) names.push(cfg.device);
  const channels = devs?.find((d) => d.name === cfg?.device)?.channels ?? Math.max(2, (cfg?.channel ?? 0) + 1);

  const status = !cfg?.device ? null
    : live?.locked ? { glyph: '✓', cls: 'text-ok', text: 'locked' }
    : { glyph: '!', cls: 'text-warn', text: live?.err ? live.err : 'no signal' };

  return (
    <section className="space-y-1 pt-2 border-t border-line-1">
      <div className="flex items-center justify-between">
        <div className="text-mini uppercase text-fg-2">LTC timecode</div>
        <IconButton title="Refresh the input list" onClick={() => void vpStore.refreshLtcDevices()}><RefreshCw size={11} /></IconButton>
      </div>
      <Field label="Input">
        <Select value={cfg?.device ?? ''} onChange={(e) => set(e.target.value, cfg?.channel ?? 0)}>
          <option value="">Off</option>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </Field>
      {cfg?.device && (
        <Field label="Channel">
          <Select value={String(cfg.channel)} onChange={(e) => set(cfg.device, Number(e.target.value))}>
            {Array.from({ length: channels }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
          </Select>
        </Field>
      )}
      {cfg?.device && (
        <div className="bg-surface-2 border border-line-1 rounded p-2 space-y-1">
          <div className={`font-mono tabular-nums text-sm font-semibold ${live?.locked ? 'text-fg-1' : 'text-fg-3'}`} aria-live="off">
            {live?.locked && live.tc ? live.tc : '--:--:--:--'}
          </div>
          <div className="flex items-center justify-between text-micro">
            {status && <span className={status.cls} title={status.text}>{status.glyph} {status.text}</span>}
            <span className="font-mono text-fg-2">{live?.fps ? `${live.fps} fps${live.df ? ' DF' : ''}` : '—'}</span>
          </div>
        </div>
      )}
      {!cfg?.device && (
        <div className="text-micro text-fg-3">Wire the timecode generator's LTC output into a sound-card input and pick it here — every tracking sample is then stamped with its timecode.</div>
      )}
      {devs !== null && devs.length === 0 && engineUp && (
        <div className="text-micro text-fg-3">The engine found no sound-card input on this machine.</div>
      )}
    </section>
  );
});
