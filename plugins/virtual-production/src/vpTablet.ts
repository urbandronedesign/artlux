// UX6 — SHOOT MODE ON THE TABLET (owner, 2026-12-05: the DP drives from the tablet too). The VP plugin's own tab on the
// show-control remote, through show-control's tablet-section seam (tabletExt.ts): the controls described as DATA, the
// presses answered by vpShootActions.ts — the same actions as the Shoot panel and OSC, so the three can never mean
// different things.
//
// What the DP gets: the Stage's state in words, the world presets, inner / outer exposure, Freeze, Hide inner. NOT
// Shoot mode itself (that is the operator's screen, not the take's) and nothing that changes the setup. The operator's
// Lock on the Show Control panel freezes these like every other remote command (the server answers 423).
//
// THE VIEW MUST BE STABLE (tabletExt.ts): it is re-sent to every tablet whenever it changes, so it says the tracking
// state in words (tracking / LOST / none), never the rate, which wobbles 49–50 Hz and would repaint the tablet twice a
// second for nothing.

import { registerTabletSection, type TabletControl, type TabletResult } from '@artlux/plugin-show-control/renderer';
import * as vpStore from './vpStore';
import { shootStage, switchWorld, setExposure, freeze, hideInner, recordTake, keyState, setKeyView, setKeyAssist, setOffScreen } from './vpShootActions';
import { activeWorld, EXPOSURE_RANGE, isGreen } from './vpStage';

function view(): { title?: string; controls: TabletControl[] }[] | null {
  const st = shootStage();
  if (!st) return null;   // no Stage: no tab (nothing a DP could drive)
  const stages = vpStore.stages();
  const cam = st.camera ? vpStore.doc().cameras.find((c) => c.id === st.camera) : undefined;
  const tr = cam ? vpStore.trackOf(cam.id) : 'none';
  const frozen = !!cam && vpStore.isFrozen(cam.id), hidden = !!cam && vpStore.isInnerHidden(cam.id);
  const words = [!cam ? 'no tracked camera' : frozen ? 'FROZEN' : tr === 'receiving' ? 'tracking' : tr === 'stale' ? 'tracking LOST' : 'no tracking yet'];
  if (hidden) words.push('INNER HIDDEN');
  const level = !cam || tr === 'stale' ? 'bad' : frozen || hidden || tr === 'none' ? 'warn' : 'ok';
  const active = activeWorld(st);
  const groups: { title?: string; controls: TabletControl[] }[] = [
    { controls: [{ kind: 'status', text: `${st.name} — ${words.join(' · ')}`, level }] },
  ];
  if (stages.length > 1) groups.push({ title: 'Stage', controls: [{ kind: 'choices', id: 'stage', items: stages.map((s) => ({ value: s.id, label: s.name, active: s.id === st.id })) }] });
  // K7: a green-screen Stage's key — what the monitor shows, the AI, and what is off the screen.
  const ks = keyState();
  if (ks) groups.push({ title: 'Key', controls: [
    { kind: 'choices', id: 'keyview', items: [{ value: 'comp', label: 'Composite' }, { value: 'matte', label: 'Matte' }, { value: 'plate', label: 'Plate' }].map((x) => ({ ...x, active: ks.view === x.value })) },
    { kind: 'toggle', id: 'keyai', label: 'AI assist', onLabel: 'AI assist on', on: ks.assist },
    { kind: 'choices', id: 'offscreen', items: [{ value: 'keyed', label: 'Keyed' }, { value: 'plate', label: 'Plate' }, { value: 'world', label: 'World' }].map((x) => ({ ...x, active: ks.off === x.value })) },
  ] });
  groups.push(
    { title: 'World', controls: [{ kind: 'choices', id: 'world', items: (st.worlds ?? []).map((w) => ({ value: w.id, label: w.name, active: active?.id === w.id })),
      empty: 'No world presets — the operator saves them in the Stage.' }] },
    { title: 'Exposure', controls: [
      { kind: 'slider', id: 'inner', label: 'Inside the lens', value: st.inner.exposure ?? 0, min: -EXPOSURE_RANGE, max: EXPOSURE_RANGE, step: 0.1, unit: 'stops' },
      { kind: 'slider', id: 'outer', label: 'Outside the lens', value: st.outer.exposure ?? 0, min: -EXPOSURE_RANGE, max: EXPOSURE_RANGE, step: 0.1, unit: 'stops',
        ...(st.outer.mode !== 'stageEye' || isGreen(st) ? { disabled: 'Only the world from a stage eye has an exposure here.' } : {}) },
      { kind: 'button', id: 'reset', label: 'Reset exposure' },
    ] },
    { title: 'Take', controls: [
      // Record first: it is the one the DP / AC reaches for at "roll". Says the take's name while it runs.
      { kind: 'toggle', id: 'record', label: 'Record take', onLabel: `REC ${vpStore.takeRunning()?.name ?? ''}`.trim(), on: !!vpStore.takeRunning(),
        ...(vpStore.isTakeBusy() ? { disabled: 'The recorder is busy — a moment.' } : !vpStore.takeRunning() && !vpStore.doc().cameras.some((c) => c.source.kind !== 'fixed' && !vpStore.isStale(vpStore.pose(c.id))) ? { disabled: 'No camera is receiving tracking.' } : {}) },
      { kind: 'toggle', id: 'freeze', label: 'Freeze', onLabel: 'Frozen', on: frozen,
        ...(!cam ? { disabled: 'The Stage has no tracked camera.' } : !frozen && tr !== 'receiving' ? { disabled: 'The camera is not receiving tracking.' } : {}) },
      ...(isGreen(st) ? [] : [{ kind: 'toggle' as const, id: 'hide', label: 'Hide inner', onLabel: 'Inner hidden', on: hidden,
        ...(!cam ? { disabled: 'The Stage has no tracked camera.' } : st.outer.mode === 'none' && !hidden ? { disabled: 'The Stage has no outside view.' } : {}) }]),
    ] },
  );
  return groups;
}

function act(control: string, value: string | number | boolean | undefined): TabletResult | Promise<TabletResult> {
  switch (control) {
    case 'stage': vpStore.setShootStage(String(value ?? '')); return { ok: true };
    case 'world': return switchWorld(String(value ?? ''));
    case 'inner': case 'outer': return setExposure(control, Number(value));
    case 'reset': { const r = setExposure('inner', 0); const st = shootStage(); return st?.outer.mode === 'stageEye' && !isGreen(st) && r.ok ? setExposure('outer', 0) : r; }
    case 'freeze': return freeze(!!value);
    case 'hide': return hideInner(!!value);
    case 'record': return recordTake(!!value);
    case 'keyview': return setKeyView(String(value ?? ''));
    case 'keyai': return setKeyAssist(!!value);
    case 'offscreen': return setOffScreen(String(value ?? ''));
    default: return { ok: false, why: `unknown control "${control}"` };
  }
}

/** Register the VP tab on the tablet. Returns the unregister. */
export function registerVpTablet(): () => void {
  return registerTabletSection({
    id: 'vp', title: 'Virtual production', view, act,
    // The document / poses (≤ 4 Hz) and the tracking summary (on change) — the snapshot is re-sent only if the view moved.
    subscribe: (cb) => { const a = vpStore.subscribe(cb), b = vpStore.subscribeStatus(cb), c = vpStore.subscribeLive(cb); return () => { a(); b(); c(); }; },
  });
}
