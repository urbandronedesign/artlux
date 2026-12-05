// UX6 (plans/vp-ux.md §5.3) — SHOOT MODE: the VP workspace while the camera rolls. A MODE INSIDE VP (owner, 2026-12-05),
// not its own rail entry: the browser column becomes this panel, the inspector a lock note, the 3D placement handle
// goes away — nothing that sets the stage up is reachable — and the Camera View / Health tabs stay as they are.
//
// THE CONTROLS ARE FEW, BIG AND SAFE (§2.3): the world presets as large buttons, inner / outer exposure with Reset,
// Freeze and Hide inner as toggles that say their state in words. Each calls vpShootActions.ts — the same action OSC calls.
// LEAVING never changes the output (one key: Esc, or the button): a frozen or hidden camera stays so, and says so on the
// status chip, until it is switched back here or over OSC.
//
// React.memo + useSyncExternalStore on vpStore (≤ 4 Hz), as the other VP panels. Colour is status or selection only.

import React, { memo, useEffect, useRef, useSyncExternalStore } from 'react';
import { Button, Field, Select, Slider } from '@/components/ui'; // host UI primitives (presentational)
import { useToast } from '@/components/ui/feedback';
import { help as helpTip } from '@/services/helpBus';
import * as vpStore from './vpStore';
import { shootStage, switchWorld, setExposure, freeze, hideInner, recordTake, keyState, setKeyView, setKeyAssist, setOffScreen, type ShootResult } from './vpShootActions';
import { activeWorld, EXPOSURE_RANGE, isGreen } from './vpStage';

function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }
const fmt = (v: number): string => `${v > 0 ? '+' : ''}${v.toFixed(1)} stops`;
const THROTTLE_MS = 100;
/** m:ss (the REC length — whole seconds; the panel re-renders ≤ 4 Hz, never per frame). */
const fmtTime = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The live status in words + glyph + colour (the status chip's own summary). */
function StatusLine(): React.ReactElement {
  const s = useSyncExternalStore(vpStore.subscribeStatus, vpStore.getStatus);
  // The house status glyphs (VpHealth's GLYPH): ✓ ok, ! warn, ✕ bad.
  const cls = s.level === 'bad' ? 'text-danger' : s.level === 'warn' ? 'text-warn' : s.level === 'ok' ? 'text-ok' : 'text-fg-2';
  const glyph = s.level === 'bad' ? '✕' : s.level === 'warn' ? '!' : s.level === 'ok' ? '✓' : '–';
  return <div className={`text-mini ${cls}`} title={s.detail}>{glyph} {s.text || 'VP: nothing configured'}</div>;
}

/** A big two-state control whose label says the state ("Frozen" / "Freeze"), status-coloured when on. */
function BigToggle({ on, onLabel, offLabel, title, onClick, disabled, id }: { on: boolean; onLabel: string; offLabel: string; title: string; onClick: () => void; disabled?: boolean; id: string }): React.ReactElement {
  return (
    <button type="button" data-vp-shoot={id} aria-pressed={on} disabled={disabled} title={title} onClick={onClick}
      className={`min-h-12 rounded border px-3 text-sm font-medium disabled:opacity-40 ${on ? 'border-warn text-warn bg-surface-3' : 'border-line-2 text-fg-1 bg-surface-2'}`}>
      {on ? `▲ ${onLabel}` : offLabel}
    </button>
  );
}

export const VpShootPanel = memo(function VpShootPanel() {
  useVp();
  const toast = useToast();
  const say = (r: ShootResult): void => { if (r.ok === false) toast.warn('Not done', r.why); };
  const st = shootStage();
  const stages = vpStore.stages();
  const last = useRef(0);

  // Esc leaves — never while typing, never over a dialog (its own Esc), never twice.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      vpStore.setShoot(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const live = (which: 'inner' | 'outer') => (v: number): void => {
    const now = performance.now();
    if (now - last.current < THROTTLE_MS) return;
    last.current = now;
    setExposure(which, v);
  };
  const cam = st?.camera ?? '';
  const frozen = !!cam && vpStore.isFrozen(cam);
  const hidden = !!cam && vpStore.isInnerHidden(cam);
  const active = st ? activeWorld(st) : undefined;
  const outerHas = st?.outer.mode === 'stageEye' && !isGreen(st);
  const run = vpStore.takeRunning(), prog = vpStore.takeProgress(), busy = vpStore.isTakeBusy();
  const ks = keyState();   // K7: a green-screen Stage's key (undefined for a wall)
  const green = !!st && isGreen(st);
  const seg = (id: string, value: string, items: [string, string, string][], onPick: (v: string) => void): React.ReactElement => (
    <div className="grid grid-cols-3 gap-2" data-vp-shoot-seg={id}>
      {items.map(([v, label, title]) => (
        <button key={v} type="button" aria-pressed={value === v} title={title} onClick={() => onPick(v)}
          className={`min-h-12 rounded border px-2 text-sm font-medium ${value === v ? 'border-accent text-accent bg-surface-3' : 'border-line-2 text-fg-1 bg-surface-2'}`}>{label}</button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 p-2" data-vp-shoot-panel>
      <div className="flex items-center gap-2">
        <span className="text-mini font-semibold uppercase text-accent">● Shoot</span>
        <span className="flex-1" />
        <Button size="sm" onClick={() => vpStore.setShoot(false)} {...helpTip('vp.shoot')}>Leave (Esc)</Button>
      </div>
      <StatusLine />
      {stages.length > 1 && (
        <Field label="Stage">
          <Select value={st?.id ?? ''} onChange={(e) => vpStore.setShootStage(e.target.value)}>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
      )}
      {!st ? (
        <div className="text-mini text-fg-2">No Stage to shoot. Leave Shoot mode and make one with <b>New stage</b>.</div>
      ) : (
        <>
          <section className="space-y-2" {...helpTip('vp.shoot.world')}>
            <div className="text-mini uppercase text-fg-2">World</div>
            {(st.worlds ?? []).length === 0
              ? <div className="text-micro text-fg-3">No world presets. Leave Shoot mode, tick a world in the Stage and use <b>Save as world preset</b>.</div>
              : (
                <div className="grid grid-cols-2 gap-2">
                  {(st.worlds ?? []).map((w, i) => {
                    const on = active?.id === w.id;
                    return (
                      <button key={w.id} type="button" data-vp-shoot-world={w.name} aria-pressed={on}
                        title={`Switch the world to ${w.name} — a cut (OSC /artlux/vp/world ${i + 1})`}
                        onClick={() => say(switchWorld(w.id))}
                        className={`min-h-14 rounded border px-2 text-sm font-medium truncate ${on ? 'border-accent text-accent bg-surface-3' : 'border-line-2 text-fg-1 bg-surface-2'}`}>
                        {on ? '● ' : ''}{w.name}
                      </button>
                    );
                  })}
                </div>
              )}
          </section>

          {/* K7: THE KEY of a green-screen Stage — what the monitor shows, the AI, and what is off the screen. */}
          {green && (ks ? (
            <section className="space-y-2" data-vp-shoot-key>
              <div className="text-mini uppercase text-fg-2">Key</div>
              {seg('view', ks.view, [['comp', 'Composite', 'The key over the world (OSC /artlux/vp/key/view comp)'], ['matte', 'Matte', 'Judge the key: white = kept, black = the world'], ['plate', 'Plate', 'The camera’s picture as shot']], (v) => say(setKeyView(v)))}
              <BigToggle id="ai" on={ks.assist} onLabel="AI assist on" offLabel="AI assist" title="The AI finds the person: no holes in a costume, no stands left on the screen (OSC /artlux/vp/key/ai)" onClick={() => say(setKeyAssist(!ks.assist))} />
              <div className="text-micro text-fg-2">Off the screen</div>
              {seg('off', ks.off, [['keyed', 'Keyed', 'Keyed like the rest'], ['plate', 'Plate', 'Never keyed: the picture as shot'], ['world', 'World', 'The virtual world (a person the AI sees kept)']], (v) => say(setOffScreen(v)))}
            </section>
          ) : <div className="text-micro text-warn">This green-screen Stage has no key yet — leave Shoot mode and open the Stage.</div>)}

          <section className="space-y-2" {...helpTip('vp.shoot.exposure')}>
            <div className="text-mini uppercase text-fg-2">Exposure</div>
            <Slider label="Inside the lens" value={st.inner.exposure ?? 0} min={-EXPOSURE_RANGE} max={EXPOSURE_RANGE} step={0.1} format={fmt}
              onInput={live('inner')} onChange={(v) => say(setExposure('inner', v))} />
            <Slider label="Outside the lens" value={st.outer.exposure ?? 0} min={-EXPOSURE_RANGE} max={EXPOSURE_RANGE} step={0.1} format={fmt}
              disabled={!outerHas} onInput={live('outer')} onChange={(v) => say(setExposure('outer', v))} />
            <Button size="sm" onClick={() => { say(setExposure('inner', 0)); if (outerHas) say(setExposure('outer', 0)); }}>Reset exposure</Button>
          </section>

          {/* UX6: RECORD TAKE — the camera's tracking + timecode, every sample, to a file in the project (the Takes tab).
              Red while it runs: recording is the one state an operator must never be unsure of. */}
          <section {...helpTip('vp.take')}>
            <button type="button" data-vp-shoot="record" aria-pressed={!!run} disabled={busy}
              title={run ? 'Stop recording — the take is saved in the project (Takes tab)' : 'Record the tracking of every tracked camera, with timecode, for post'}
              onClick={() => { void recordTake(!run).then(say); }}
              className={`w-full min-h-14 rounded border px-3 text-sm font-semibold disabled:opacity-40 ${run ? 'border-danger text-danger bg-surface-3' : 'border-line-2 text-fg-1 bg-surface-2'}`}>
              {run ? `■ Stop — REC ${run.name} · ${fmtTime(prog?.secs ?? 0)}` : busy ? 'Recorder…' : '● Record take'}
            </button>
          </section>
          <section className="grid grid-cols-2 gap-2">
            <BigToggle id="freeze" on={frozen} onLabel="Frozen" offLabel="Freeze" disabled={!cam}
              title={frozen ? 'The wall holds the pose taken when frozen. Click to follow the camera again.' : 'Hold the picture at the camera’s current pose — for a locked-off shot'}
              onClick={() => say(freeze(!frozen))} />
            {!green && <BigToggle id="hide" on={hidden} onLabel="Inner hidden" offLabel="Hide inner" disabled={!cam || st.outer.mode === 'none'}
              title={st.outer.mode === 'none' ? 'Needs an outside view (the Stage’s Outside the lens)' : hidden ? 'The screens show the outside view only. Click to show the camera’s picture again.' : 'Show only the outside view on the screens — for lighting reference shots'}
              onClick={() => say(hideInner(!hidden))} />}
          </section>
        </>
      )}
    </div>
  );
});

/** The inspector while shooting: setup is out of reach, and the way out. */
export const VpShootLock = memo(function VpShootLock() {
  return (
    <div className="flex flex-col gap-2 p-2 text-mini text-fg-2">
      <div className="text-fg-1 font-medium">Shoot mode</div>
      <div>Setup is locked while the camera rolls: cameras, Stages and placement return when you leave. Leaving does not
        change what is on the screens.</div>
      <Button size="sm" onClick={() => vpStore.setShoot(false)}>Leave Shoot mode (Esc)</Button>
    </div>
  );
});
