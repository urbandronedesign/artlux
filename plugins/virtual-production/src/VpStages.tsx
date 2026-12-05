// UX3 (plans/vp-ux.md §3–4) — the VP STAGE in the Virtual Production workspace: the Stage outline at the top of the
// browser, and the Stage inspector. The operator states intent here once — camera, screens, world, inside and outside
// the lens — and vpStore.saveStage compiles it into the surfaces and model fields VP1–VP3 already read (vpStage.ts).
//
// Same rules as the camera panels (VpPanels.tsx): read vpStore through useSyncExternalStore (≤ 4 Hz, never per packet),
// React.memo, colour = status only, every status in words + glyph + colour, a refusal is a toast.

import React, { memo, useSyncExternalStore } from 'react';
import { Plus, Trash2, Clapperboard } from 'lucide-react';
import type { VpStage, TrackedCamera, SceneModel } from '../../../shared/protocol';
import { isMeshModel } from '../../../shared/protocol';
import { Button, IconButton, Field, NumberField, Select, ListRow, Segmented, Toggle } from '@/components/ui'; // host UI primitives (presentational)
import { useToast, useConfirm, usePrompt } from '@/components/ui/feedback';
import { help as helpTip } from '@/services/helpBus';
import { nextNumberedName } from '@artlux/sdk';
import * as vpStore from './vpStore';
import { newStage, isEye, managedCount, STAGE_PRESETS, activeWorld, isGreen, SDI_MODES } from './vpStage';
import { isFixed } from './vpModel';

function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }

// ── Status ──────────────────────────────────────────────────────────────────────────────────────
type Level = 'ok' | 'warn' | 'bad' | 'off';
export interface StageStatus { level: Level; glyph: string; word: string; why: string }

/** A Stage's state, worst first: no camera → camera gone → tracking lost → modified outside → incomplete → Ready. */
export function stageStatus(st: VpStage): StageStatus {
  const vp = vpStore.doc();
  const cam = vp.cameras.find((c) => c.id === st.camera);
  if (!st.camera) return { level: 'warn', glyph: '▲', word: 'No camera', why: 'Choose the tracked camera this Stage shoots with.' };
  if (!cam) return { level: 'bad', glyph: '■', word: 'Camera gone', why: 'The Stage\'s tracked camera was deleted — choose another.' };
  const drift = vpStore.driftFor(st.id);
  if (!isFixed(cam)) {
    const p = vpStore.pose(cam.id);
    if (p && vpStore.isStale(p)) return { level: 'bad', glyph: '■', word: 'Tracking lost', why: `${cam.name}: no fresh pose from the tracker.` };
    if (!p) return { level: 'warn', glyph: '○', word: 'No tracking', why: `${cam.name}: nothing received yet — check the tracker's FreeD destination and port.` };
  }
  if (drift.length) return { level: 'warn', glyph: '▲', word: 'Modified', why: `Modified outside the Stage: ${drift[0].what}${drift.length > 1 ? ` (+${drift.length - 1})` : ''}` };
  if (!st.screens.length) return { level: 'warn', glyph: '▲', word: 'No screens', why: isGreen(st) ? 'Tick the models that are the green screen.' : 'Tick the screens the camera looks at.' };
  if (!st.world.models.length) return { level: 'warn', glyph: '▲', word: 'No world', why: 'Tick the models that are the virtual world.' };
  return { level: 'ok', glyph: '●', word: 'Ready', why: 'Tracking, screens and world in place, and the document matches the Stage.' };
}
const levelCls: Record<Level, string> = { ok: 'text-ok', warn: 'text-warn', bad: 'text-err', off: 'text-fg-3' };

function StatusText({ s }: { s: StageStatus }): React.ReactElement {
  return <span className={`shrink-0 text-micro ${levelCls[s.level]}`} title={s.why} aria-label={`${s.word}: ${s.why}`}>{s.glyph} {s.word}</span>;
}

const modelName = (id: string): string => vpStore.stageDoc().models.find((m) => m.id === id)?.name || id;
const cameraName = (id: string): string => vpStore.doc().cameras.find((c) => c.id === id)?.name || '—';

// ── Browser: the Stage outline ────────────────────────────────────────────────────────────────────
/** The STAGES block at the top of the Virtual Production browser: each Stage with its status and what it binds. */
export const VpStageOutline = memo(function VpStageOutline() {
  useVp();
  const toast = useToast();
  const list = vpStore.stages();
  const sel = vpStore.selectedStageId();
  const add = (): void => {
    if (!vpStore.canApplyStages()) { toast.error('Stages need a newer host', 'This window cannot create surfaces for a Stage.'); return; }
    const vp = vpStore.doc();
    const id = `stage-${Date.now().toString(36)}`;
    const st = newStage(vp, id, nextNumberedName('Stage', list.map((s) => ({ name: s.name }))));
    vpStore.saveStage(st);
    vpStore.selectStage(id);
    if (!st.camera) toast.info('Stage added', 'Add a tracked camera, then choose it in the Stage.');
  };
  return (
    <section className="space-y-1">
      <div className="text-mini uppercase text-fg-2" {...helpTip('vp.stage')}>Stages</div>
      {list.length === 0 && (
        <div className="text-micro text-fg-3">No Stage yet. A Stage says which camera looks at which screens and what world they show — ArtLux makes the surfaces and settings for you.</div>
      )}
      {list.map((st) => {
        const s = stageStatus(st);
        const outer = st.outer.mode === 'stageEye' ? 'Stage eye' : st.outer.mode === 'surface' ? 'Surface' : 'Black';
        return (
          <div key={st.id}>
            <ListRow selected={st.id === sel} onClick={() => vpStore.selectStage(st.id)} ariaLabel={st.name} icon={<Clapperboard size={12} />}>
              <span className="flex items-center gap-2 min-w-0 w-full">
                <span className="truncate flex-1">{st.name}</span>
                <StatusText s={s} />
              </span>
            </ListRow>
            {st.id === sel && (
              <div className="pl-6 pr-1 pb-1 space-y-0.5 text-micro text-fg-2">
                <Line k="Camera" v={cameraName(st.camera)} />
                <Line k="Screens" v={st.screens.map(modelName).join(', ') || '—'} />
                <Line k="World" v={st.world.models.length ? `${st.world.models.map(modelName).join(', ')} (${st.world.look === 'full' ? 'Full' : 'Simple'})` : '—'} />
                <Line k="Outside" v={outer} />
              </div>
            )}
          </div>
        );
      })}
      <Button size="sm" onClick={add} {...helpTip('vp.stage')}><Plus size={12} className="inline mr-1" />New stage</Button>
    </section>
  );
});

function Line({ k, v }: { k: string; v: string }): React.ReactElement {
  return <div className="flex gap-2 min-w-0"><span className="w-14 shrink-0 text-fg-3">{k}</span><span className="truncate text-fg-1">{v}</span></div>;
}

// ── Inspector: the selected Stage ─────────────────────────────────────────────────────────────────
function SectionHead({ children }: { children: React.ReactNode }): React.ReactElement {
  return <div className="text-mini uppercase text-fg-2 pt-1">{children}</div>;
}

/** A tick list of models (screens, world). Memo'd rows are not needed: the list re-renders at ≤ 4 Hz. */
function ModelChecklist({ models, chosen, onChange, empty, helpId, list }: { models: SceneModel[]; chosen: string[]; onChange: (ids: string[]) => void; empty: string; helpId: string; list: 'screens' | 'world' }): React.ReactElement {
  if (!models.length) return <div className="text-micro text-fg-3">{empty}</div>;
  return (
    <div className="flex flex-col" data-vp-stage-list={list} {...helpTip(helpId)}>
      {models.map((m) => {
        const on = chosen.includes(m.id);
        return (
          <label key={m.id} className="flex items-center gap-2 text-mini text-fg-1 pressable rounded-sm px-1 py-0.5 cursor-pointer">
            <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked ? [...chosen, m.id] : chosen.filter((x) => x !== m.id))} />
            <span className="truncate">{m.name || m.id}</span>
          </label>
        );
      })}
    </div>
  );
}

/**
 * UX6: the Stage's WORLD PRESETS — what Shoot mode's world buttons switch between. "Save as world preset" names the
 * world ticked above; clicking a preset switches to it here too (the same Stage edit as in Shoot mode). A preset's
 * models stay the virtual world while another is on, hidden (vpStage.ts), so they never show in the physical venue.
 */
function WorldPresets({ st, save }: { st: VpStage; save: (p: Partial<VpStage>) => void }): React.ReactElement {
  const prompt = usePrompt();
  const ws = st.worlds ?? [];
  const active = activeWorld(st);
  const add = async (): Promise<void> => {
    const name = await prompt({ title: 'Save as world preset', initial: nextNumberedName('World', ws), confirmLabel: 'Save' });
    if (!name) return;
    save({ worlds: [...ws, { id: `w-${Date.now().toString(36)}`, name, models: [...st.world.models] }] });
  };
  return (
    <div className="space-y-1" {...helpTip('vp.shoot.world')}>
      {ws.map((w) => (
        <div key={w.id} className="flex items-center gap-1">
          <button type="button" className={`flex-1 text-left text-xs truncate rounded px-1 ${active?.id === w.id ? 'text-accent' : 'text-fg-1'}`}
            title={`Switch to ${w.name}: ${w.models.length} model${w.models.length === 1 ? '' : 's'}`}
            onClick={() => save({ world: { ...st.world, models: [...w.models] } })}>
            {active?.id === w.id ? '● ' : '○ '}{w.name}
          </button>
          <IconButton title={`Remove the preset ${w.name} (its models leave the Stage unless the active world has them)`}
            onClick={() => { const rest = ws.filter((x) => x.id !== w.id); save(rest.length ? { worlds: rest } : { worlds: undefined }); }}>
            <Trash2 size={12} />
          </IconButton>
        </div>
      ))}
      <Button size="sm" disabled={!st.world.models.length} onClick={() => { void add(); }}>Save as world preset</Button>
      {ws.length > 0 && <div className="text-micro text-fg-3">The other presets’ models are hidden while one is on. Shoot mode switches them with one click.</div>}
    </div>
  );
}

export const VpStageInspector = memo(function VpStageInspector({ id }: { id: string }) {
  useVp();
  const toast = useToast();
  const confirm = useConfirm();
  const st = vpStore.stages().find((s) => s.id === id);
  if (!st) return <div className="p-2 text-mini text-fg-2">This Stage was removed.</div>;
  const vp = vpStore.doc();
  const save = (patch: Partial<VpStage>): void => {
    if (!vpStore.canApplyStages()) { toast.error('Stages need a newer host', 'This window cannot create surfaces for a Stage.'); return; }
    vpStore.saveStage({ ...st, ...patch });
  };
  const tracked: TrackedCamera[] = vp.cameras.filter((c) => !isEye(vp, c.id));
  const models = vpStore.stageDoc().models as SceneModel[];
  // Screens are venue MESHES (projection needs a mesh's geometry); the world is anything not a screen.
  const screenCandidates = models.filter((m) => isMeshModel(m) && !st.world.models.includes(m.id));
  const worldCandidates = models.filter((m) => !st.screens.includes(m.id));
  const drift = vpStore.driftFor(st.id);
  const status = stageStatus(st);
  const surfaces = vpStore.surfaceList().filter((s) => s.id !== st.managed.innerSurface && s.id !== st.managed.outerSurface);
  const green = isGreen(st);
  const sName = (id: string | undefined, fb: string): string | false => !!id && `${vpStore.surfaceList().find((s) => s.id === id)?.name ?? fb} (surface)`;
  // K7: switching the kind removes what the other kind made (a wall's stage eye; a green screen's feed + key, with the
  // operator's key settings) — said first.
  const setKind = async (k: 'wall' | 'greenscreen'): Promise<void> => {
    if ((k === 'greenscreen') === green) return;
    const lose = k === 'greenscreen'
      ? [st.managed.eye && 'the stage eye and its outside view'].filter(Boolean)
      : [st.managed.keySurface && 'the key (and its settings)', st.managed.feedSurface && 'the camera feed'].filter(Boolean);
    if (lose.length && !await confirm({ title: k === 'greenscreen' ? 'Make it a green screen?' : 'Make it an LED / projection wall?',
      message: `${k === 'greenscreen' ? 'Its screens stop being projected onto (they are the green). ' : 'Its screens are projected onto again. '}This removes ${lose.join(' and ')}. Stage edits are not undoable.`,
      confirmLabel: 'Switch', danger: true })) return;
    save({ kind: k === 'greenscreen' ? 'greenscreen' : undefined });
  };
  const eye = st.managed.eye ? vp.cameras.find((c) => c.id === st.managed.eye) : undefined;

  const remove = async (): Promise<void> => {
    const d = vpStore.stageDoc();
    const n = managedCount(st, d);
    if (n === 0) {
      if (!await confirm({ title: `Delete "${st.name}"?`, message: 'It created nothing that still exists; its screens and world keep their settings.', confirmLabel: 'Delete', danger: true })) return;
      vpStore.removeStage(st.id, false);
      return;
    }
    const ans = await confirm({
      title: `Delete "${st.name}"?`,
      message: `It created ${n} thing${n > 1 ? 's' : ''} (${[st.managed.innerSurface && 'the camera-view surface', st.managed.outerSurface && 'the outside-view surface', eye && 'the stage eye', st.managed.feedSurface && 'the camera feed', st.managed.keySurface && 'the key'].filter(Boolean).join(', ')}). Remove ${n > 1 ? 'them' : 'it'} too, and release its screens — or keep ${n > 1 ? 'them' : 'it'} as ordinary surfaces you edit by hand? Stage edits are not undoable.`,
      confirmLabel: 'Remove them too', altLabel: 'Keep them', danger: true,
    });
    if (!ans) return;
    vpStore.removeStage(st.id, ans === true);
  };

  return (
    <div className="flex flex-col gap-3 p-2">
      <section className="space-y-1">
        <div className="flex items-center gap-2">
          <input className="flex-1 min-w-0 bg-surface-2 border border-line-1 rounded px-1 text-xs text-fg-1" value={st.name} aria-label="Stage name"
            onChange={(e) => vpStore.saveStage({ ...st, name: e.target.value })} />
          <IconButton title="Delete this Stage" onClick={() => { void remove(); }}><Trash2 size={12} /></IconButton>
        </div>
        <div className="text-micro"><StatusText s={status} /> <span className="text-fg-3">{status.why}</span></div>
      </section>

      {/* The "Modified outside the Stage" banner (plans/vp-ux.md §3.2): a hand edit is never silently reverted. */}
      {drift.length > 0 && (
        <div className="text-mini bg-surface-2 border border-line-1 rounded p-2 space-y-1" role="status">
          <div className="text-warn font-medium">▲ Modified outside the Stage</div>
          <ul className="list-disc pl-4 text-fg-2 space-y-0.5">{drift.slice(0, 6).map((d, i) => <li key={i}>{d.what}</li>)}</ul>
          {drift.length > 6 && <div className="text-fg-3">…and {drift.length - 6} more.</div>}
          <div className="text-fg-3">A scene recall or a hand edit changed what the Stage set. Re-apply puts the Stage back; Keep makes the Stage take the change.</div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => vpStore.reapplyStage(st.id)} {...helpTip('vp.stage.reapply')}>Re-apply</Button>
            <Button size="sm" onClick={() => vpStore.keepStage(st.id)} {...helpTip('vp.stage.reapply')}>Keep</Button>
          </div>
        </div>
      )}

      <section className="space-y-1" data-vp-stage-kind>
        <Field label="Kind">
          <Segmented<'wall' | 'greenscreen'> value={green ? 'greenscreen' : 'wall'} onChange={(v) => { void setKind(v); }}
            options={[
              { value: 'wall', label: 'LED / projection', title: 'The screens SHOW the world, projected from the tracked camera' },
              { value: 'greenscreen', label: 'Green screen', title: 'The screens are the green: the camera’s picture is keyed over the world' },
            ]} />
        </Field>
      </section>

      <section className="space-y-1">
        <SectionHead>Camera</SectionHead>
        <Field label="Tracked camera">
          <Select value={st.camera} {...helpTip('vp.stage.camera')} onChange={(e) => save({ camera: e.target.value })}>
            <option value="">— choose —</option>
            {tracked.map((c) => <option key={c.id} value={c.id}>{c.name}{isFixed(c) ? ' (fixed)' : ''}</option>)}
            {st.camera && !vp.cameras.some((c) => c.id === st.camera) && <option value={st.camera}>(missing camera)</option>}
          </Select>
        </Field>
        {st.camera && vp.cameras.some((c) => c.id === st.camera) && (
          <button type="button" className="text-micro text-accent hover:underline" onClick={() => vpStore.select(st.camera)}>Edit {cameraName(st.camera)} (tracking, lens, delay)</button>
        )}
        {tracked.length === 0 && <div className="text-micro text-fg-3">No tracked camera yet — add one under Cameras.</div>}
      </section>

      <section className="space-y-1">
        <SectionHead>Screens</SectionHead>
        <div className="text-micro text-fg-3">{green ? 'The models that ARE the green screen, placed where it really is — the key measures and masks with them. Nothing is projected onto them.' : 'The physical screens the camera looks at. Each is projected from the camera.'}</div>
        <ModelChecklist models={screenCandidates} chosen={st.screens} onChange={(ids) => save({ screens: ids })} helpId="vp.stage.screens" list="screens"
          empty="No venue mesh in the 3D scene — load the screens as a model first (3D workspace)." />
      </section>

      <section className="space-y-1">
        <SectionHead>World</SectionHead>
        <div className="text-micro text-fg-3">What the camera sees through the screens. Ticked models are marked as the virtual world: projectors leave them out.</div>
        <ModelChecklist models={worldCandidates} chosen={st.world.models} onChange={(ids) => save({ world: { ...st.world, models: ids } })} helpId="vp.stage.world" list="world"
          empty="No model to use as the world — load one in the 3D workspace." />
        <WorldPresets st={st} save={save} />
        <Field label="Look">
          <Segmented<'simple' | 'full'> value={st.world.look} onChange={(v) => save({ world: { ...st.world, look: v } })}
            options={[
              { value: 'simple', label: 'Simple', title: 'Fast, unlit: the world in its own materials — any GPU' },
              { value: 'full', label: 'Full', title: "The 3D view's renderer: lights, HDRI, splats, haze — RTX recommended" },
            ]} />
        </Field>
      </section>

      {green && (
        <section className="space-y-1">
          <SectionHead>The key</SectionHead>
          <div className="text-micro text-fg-3">
            The camera’s picture comes in on <b className="text-fg-1">{sName(st.managed.feedSurface, 'the camera feed') || 'the camera feed'}</b> (pick the DeckLink input there) and is keyed
            over the world by <b className="text-fg-1">{sName(st.managed.keySurface, 'the key') || 'the key'}</b> — its strength, AI assist, Learn the screen and finishing are set on that surface, and in Shoot mode.
          </div>
          <Toggle label="Record plate + matte with takes" checked={st.recordMedia !== false} onChange={(v) => save({ recordMedia: v ? undefined : false })}
            title="Each take also keeps the camera's picture and the key's matte (H.264 references, beside the take file) — about 360 MB a minute at 1080p" />
        </section>
      )}

      {!green && <section className="space-y-1">
        <SectionHead>Inside the lens</SectionHead>
        <NumberField label="Overscan (%)" value={Math.round(st.inner.overscan * 100)} step={1} min={0} max={100}
          onChange={(v) => save({ inner: { ...st.inner, overscan: Math.max(0, Math.min(1, v / 100)) } })} />
        <NumberField label="Edge feather" value={st.inner.feather} step={0.01} min={0} max={0.5}
          onChange={(v) => save({ inner: { ...st.inner, feather: Math.max(0, Math.min(0.5, v)) } })} />
        <div className="flex gap-2" {...helpTip('vp.stage.inner')}>
          <Button size="sm" onClick={() => save({ inner: { ...STAGE_PRESETS.handheld } })}>Handheld (20 %)</Button>
          <Button size="sm" onClick={() => save({ inner: { ...STAGE_PRESETS.tripod } })}>Tripod (10 %)</Button>
        </div>
      </section>}

      {!green && <section className="space-y-1">
        <SectionHead>Outside the lens</SectionHead>
        <div {...helpTip('vp.stage.outer')}><Segmented<VpStage['outer']['mode']> value={st.outer.mode}
          onChange={(m) => save({ outer: m === 'surface' ? { mode: 'surface', surfaceId: st.outer.surfaceId } : { mode: m } })}
          options={[
            { value: 'stageEye', label: 'Stage eye', title: 'The world seen from a fixed point on the stage' },
            { value: 'surface', label: 'Surface', title: 'Any surface, laid on the screens through their own UVs' },
            { value: 'none', label: 'Black', title: 'Nothing outside the camera’s view' },
          ]} /></div>
        {st.outer.mode === 'stageEye' && eye && (
          <div className="text-micro text-fg-3">
            The world from <b className="text-fg-1">{eye.name}</b>. Place it in the middle of the acting area at head height —{' '}
            <button type="button" className="text-accent hover:underline" onClick={() => vpStore.select(eye.id)}>edit the stage eye</button>.
          </div>
        )}
        {st.outer.mode === 'surface' && (
          <Field label="Surface">
            <Select value={st.outer.surfaceId ?? ''} onChange={(e) => save({ outer: { mode: 'surface', ...(e.target.value ? { surfaceId: e.target.value } : {}) } })}>
              <option value="">— choose —</option>
              {surfaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        )}
      </section>}

      <ProgramOut st={st} save={save} />

      <section className="space-y-1">
        <SectionHead>Made by this Stage</SectionHead>
        <div className="text-micro text-fg-3">
          {[st.managed.innerSurface && `${vpStore.surfaceList().find((s) => s.id === st.managed.innerSurface)?.name ?? 'camera view'} (surface)`,
            st.managed.outerSurface && `${vpStore.surfaceList().find((s) => s.id === st.managed.outerSurface)?.name ?? 'outside view'} (surface)`,
            eye && `${eye.name} (fixed camera)`, sName(st.managed.feedSurface, 'camera feed'), sName(st.managed.keySurface, 'key')].filter(Boolean).join(' · ') || 'Nothing yet.'}
        </div>
        <div className="text-micro text-fg-3">They carry a “Managed by {st.name}” badge where they are edited. Change them here; a change made there shows as Modified.</div>
      </section>
    </div>
  );
});

/** VP-K K7-3 — PROGRAM OUT (SDI): the Stage's picture on a DeckLink's SDI — a green screen's key (or its key & fill for a
 *  vision mixer), a wall's camera view. The engine plays it out; the line under it says what the card is doing. */
function ProgramOut({ st, save }: { st: VpStage; save: (p: Partial<VpStage>) => void }): React.ReactElement {
  const po = st.programOut;
  const green = isGreen(st);
  const devs = vpStore.plateDevices();
  const outs = devs?.decklinkOut ?? [];
  const live = vpStore.sdiOutOf(st.id);
  const sel = outs.find((d) => (d.id ?? d.name) === po?.device || d.name === po?.device);
  React.useEffect(() => { if (po && !devs) void vpStore.refreshPlateDevices(); }, [!!po, !!devs]);
  let line: { text: string; cls: string } | null = null;
  if (po) {
    if (!live) line = { text: 'Waiting for the engine…', cls: 'text-fg-3' };
    else if (live.state === 'error') line = { text: live.why || 'The card could not play out.', cls: 'text-danger' };
    else if (live.state === 'opening') line = { text: 'Opening the card…', cls: 'text-fg-3' };
    else line = { text: `${live.device || 'DeckLink'} · ${live.mode}${live.keyFill ? ' · key & fill' : ''} · ${live.frames ?? 0} frames${live.dropped ? ` · ${live.dropped} dropped` : ''}${live.reference === true ? ' · reference locked' : live.reference === false ? ' · NO reference' : ''}`, cls: live.reference === false ? 'text-warn' : 'text-ok' };
  }
  return (
    <section className="space-y-1" data-vp-program-out>
      <SectionHead>Program out (SDI)</SectionHead>
      <Toggle label={green ? 'Play the key out on SDI' : 'Play the camera view out on SDI'} checked={!!po} onChange={(v) => save({ programOut: v ? {} : undefined })} />
      {po && <>
        <Field label="Card">
          <Select value={po.device ?? ''} onChange={(e) => save({ programOut: { ...po, device: e.target.value || undefined } })}>
            <option value="">The first DeckLink that can play out</option>
            {outs.map((d) => <option key={d.id ?? d.name} value={d.id ?? d.name}>{d.name}{d.model && d.model !== d.name ? ` (${d.model})` : ''}</option>)}
            {po.device && !sel && <option value={po.device}>{po.device} (not found)</option>}
          </Select>
        </Field>
        <Field label="Format">
          <Select value={po.mode ?? ''} onChange={(e) => save({ programOut: { ...po, mode: e.target.value || undefined } })}>
            <option value="">Auto — the camera’s own format</option>
            {SDI_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </Field>
        {green && <Toggle label="Key & fill (for a vision mixer)" checked={po.keyFill === true} onChange={(v) => save({ programOut: { ...po, keyFill: v || undefined } })}
          title="The keyed foreground on one SDI and its matte on the next, from the card's own keyer — the mixer keys it over its own picture. Off: the finished composite." />}
        {green && po.keyFill && sel && !sel.keying && <div className="text-micro text-warn">{sel.name} cannot key & fill — the card has no external keyer.</div>}
        {line && <div className={`text-micro ${line.cls}`} data-vp-program-out-status>{line.text}</div>}
        {devs?.decklinkWhy && !outs.length && <div className="text-micro text-fg-3">{devs.decklinkWhy}</div>}
      </>}
    </section>
  );
}
