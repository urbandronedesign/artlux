// VP-K K2 — the KEY content source (`SurfaceContent.type = 'VP_KEY'`, plans/vp-keyer.md §3–§4).
//
// A surface whose picture is ANOTHER surface keyed over a third: the camera feed (a Camera feed surface — the green
// screen) over the virtual world (a Virtual camera surface). The native engine keys it (engine keyer.rs): the screen
// colour found by itself, compared with the LOCAL screen colour at every pixel (a badly lit screen keys as well as a
// good one), the edge unmixed against it, spill removed, the matte shrunk / grown / softened.
//
// As for the feed and the Virtual camera, the engine reads the surface's CONTENT (`key`); the native answer is `none`,
// and the browser path shows a card. The editor: the plate, the background, the VIEW (the composite, or the matte /
// plate / screen estimate / foreground to judge the key), Strength, local screen colour on / off, Shrink, Soften, Spill.

import React, { memo, useSyncExternalStore } from 'react';
import type { NativeSource } from '@artlux/sdk/renderer';
import type { SurfaceContent } from '@/types';
import { Button, Field, Select, Segmented, Slider, Toggle } from '@/components/ui'; // host UI primitives (presentational)
import { help as helpTip } from '@/services/helpBus';
import * as vpStore from './vpStore';
import { assistError, assistStats } from './vpAssist';

export const VP_KEY = 'VP_KEY';
type Key = NonNullable<SurfaceContent['key']>;
export const KEY_VIEWS: { value: NonNullable<Key['view']>; label: string; title: string }[] = [
  { value: 'comp', label: 'Composite', title: 'The keyed camera over the background' },
  { value: 'matte', label: 'Matte', title: 'The matte: white = kept, black = keyed out — fog in the screen or holes in the actor show here' },
  { value: 'plate', label: 'Plate', title: 'The camera picture as it arrives' },
  { value: 'screen', label: 'Screen', title: 'The screen colour the keyer compares each pixel with — dark or patchy areas of the screen show here' },
  { value: 'despill', label: 'Foreground', title: 'The kept foreground alone, unmixed and despilled, over black' },
  { value: 'assist', label: 'AI', title: 'The AI assist’s person mask: white = sure of a person' },
];

const W = 1280, H = 720;
const cards = new Map<string, { canvas: HTMLCanvasElement; sig: string; gen: number }>();
function token(name: string, fallback: string): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}
/** KC1: the Over list's value for a TRANSPARENT key (no world behind) — never a surface id. */
const TRANSPARENT = '__transparent__';
const nameOf = (id: string | undefined): string | null => (id ? vpStore.surfaceList().find((s) => s.id === id)?.name ?? null : null);

/** The browser path's picture: a card naming what is keyed over what. */
export function getDrawable(key: string, content: SurfaceContent): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const k = content.key;
  const title = `Key — ${nameOf(k?.plate) ?? 'no plate'} over ${k?.transparent ? 'nothing (transparent)' : nameOf(k?.background) ?? 'black'}`;
  const line = 'Keyed by the native engine (not running here)';
  const sig = `${title}|${line}`;
  let c = cards.get(key);
  if (!c) { const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; c = { canvas, sig: '', gen: 0 }; cards.set(key, c); }
  if (c.sig !== sig) {
    const g = c.canvas.getContext('2d');
    if (g) {
      g.fillStyle = token('--surface-1', '#161616'); g.fillRect(0, 0, W, H);
      g.strokeStyle = token('--line-2', '#383838'); g.lineWidth = 4; g.strokeRect(24, 24, W - 48, H - 48);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = token('--text-1', '#e8e8e8'); g.font = '600 40px system-ui, sans-serif'; g.fillText(title, W / 2, H / 2 - 30);
      g.fillStyle = token('--text-2', '#9a9a9a'); g.font = '28px system-ui, sans-serif'; g.fillText(line, W / 2, H / 2 + 34);
    }
    c.sig = sig; c.gen++;
  }
  return c.canvas;
}
export const getDrawableGeneration = (key: string): number | undefined => cards.get(key)?.gen;
export const release = (key: string): void => { cards.delete(key); };

/** The engine reads the content itself (keyer.rs) — never the app's to draw. */
export function nativeSource(_key: string, _content: SurfaceContent): NativeSource { return { kind: 'none' }; }

/** K4 — the AI ASSIST: on / off, and how it is doing (masks arriving, how old the last one is, the segmenter's time). */
function AssistSection({ k, set }: { k: Key; set: (p: Partial<Key>) => void }) {
  const on = k.assist === true;
  const err = assistError();
  const st = assistStats();
  // The engine's line for THIS Key: the one whose masks it reports (the editor knows the content, not the surface — a
  // project has one or two Keys; the first with a line stands in).
  const line = vpStore.assistLines()[0];
  let text = 'Off. On: an AI finds the person and fixes what the colour cannot decide — green clothes, deep shadow, a stand in the screen.';
  let cls = 'text-fg-3';
  if (on && !line) { text = 'Starting the AI…'; }
  else if (on && line?.source === 'engine' && line.err) { text = line.err; cls = 'text-danger'; }
  else if (on && line?.source === 'engine' && !line.masks) { text = line.state === 'loading' ? 'Loading the AI model in the engine…' : 'AI running in the engine — waiting for a picture.'; }
  else if (on && line?.source === 'engine') {
    const fresh = line.ageMs !== null && line.ageMs < 400;
    text = fresh ? `AI on, in the engine (DirectML) · ${line.inferMs?.toFixed(1) ?? '?'} ms a picture · ${Math.round(line.lagMs ?? 0)} ms behind the camera` : 'AI on, but its masks are late — the key goes on without them.';
    cls = fresh ? 'text-ok' : 'text-warn';
  } else if (on && line) {
    const fresh = line.ageMs !== null && line.ageMs < 400 && line.masks > 0;
    if (err) { text = err; cls = 'text-danger'; }
    else text = fresh ? `AI on, in the app (fallback: ${line.engineWhy ?? 'the engine has no AI here'}) · ${st.inferMs.toFixed(0)} ms a picture · a few frames late` : `Starting the app's AI (the engine's: ${line.engineWhy ?? 'not available'})…`;
    cls = err ? 'text-danger' : fresh ? 'text-warn' : 'text-fg-3';
  }
  return (
    <div className="space-y-1 pt-1 border-t border-line-1">
      <Toggle label="AI assist" checked={on} onChange={(v) => set({ assist: v ? true : undefined })}
        title="A person mask from an AI segmenter: where it is sure of a person the matte cannot have holes, where it is sure of none it is cleared. The colour key keeps the edges and the hair." />
      <div className={`text-micro ${cls}`} data-vp-assist-status>{text}</div>
    </div>
  );
}

/** K3 — LEARN THE SCREEN: which tracked camera the plate comes from, which models are the green screen, Learn / Clear, and
 *  what the engine has learned (frames, how much of the screen in view). */
// K5: the same camera + models give the GARBAGE MATTE (GarbageSection, below Learn) — learned or not.
function LearnSection({ k, set }: { k: Key; set: (p: Partial<Key>) => void }) {
  const cams = vpStore.doc().cameras.filter((c) => c.source.kind !== 'fixed');
  const models = vpStore.stageDoc().models.filter((m) => m.kind !== 'splat');
  const ids = k.screenIds ?? [];
  const live = vpStore.learnOf(k.uid);
  const ready = !!k.camera && ids.length > 0;
  const uid = (): Partial<Key> => (k.uid ? {} : { uid: `key-${Math.random().toString(36).slice(2, 10)}` });
  const learning = k.learn === true;
  let line: { text: string; cls: string };
  if (!ready) line = { text: 'Pick the tracked camera and the models that are the green screen, then Learn.', cls: 'text-fg-3' };
  else if (!live) line = { text: 'Waiting for the engine…', cls: 'text-fg-3' };
  else if (live.state === 'loading') line = { text: 'Loading the screen models…', cls: 'text-fg-3' };
  else if (live.state === 'error') line = { text: live.err || 'The screens could not be read.', cls: 'text-danger' };
  else if (live.state === 'empty') line = { text: learning ? 'Learning — walk the camera over the EMPTY set.' : 'Nothing learned yet — the key uses its estimate.', cls: learning ? 'text-warn' : 'text-fg-3' };
  else line = { text: `${learning ? 'Learning · ' : ''}${live.frames} frames learned · ${Math.round((live.coverage ?? 0) * 100)} % of the screen in view${live.msg ? ` · ${live.msg}` : ''}`, cls: learning ? 'text-warn' : 'text-ok' };
  return (
    <div className="space-y-1 pt-1 border-t border-line-1">
      <div className="text-mini uppercase text-fg-2">The green screen</div>
      <Field label="Camera">
        <Select value={k.camera ?? ''} onChange={(e) => set({ camera: e.target.value || undefined, ...uid() })}>
          <option value="">— the tracked camera —</option>
          {cams.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <div className="text-micro text-fg-2">The green screen is:</div>
      <div className="max-h-28 overflow-auto space-y-0.5">
        {models.length === 0 && <div className="text-micro text-fg-3">No model in the 3D scene — add the screen's model (a plane, or the cyc's mesh) first.</div>}
        {models.map((m) => (
          <Toggle key={m.id} label={m.name || m.id} checked={ids.includes(m.id)}
            onChange={(on) => set({ screenIds: on ? [...ids, m.id] : ids.filter((x) => x !== m.id), ...uid() })} />
        ))}
      </div>
      <div className="flex gap-1">
        <Button size="sm" disabled={!ready} onClick={() => set({ learn: !learning, ...uid() })} {...helpTip('vp.learn')}>
          {learning ? <span className="text-warn">■ Stop learning</span> : '● Learn the screen'}
        </Button>
        <Button size="sm" disabled={!ready || !live || live.state !== 'ok'} onClick={() => set({ clear: (k.clear ?? 0) + 1, learn: false })}>Forget</Button>
      </div>
      <div className={`text-micro ${line.cls}`} data-vp-learn-status>{line.text}</div>
      {ready && !vpStore.projectPath() && <div className="text-micro text-warn">This project has never been saved: what is learned is kept for this run only. Save the project to keep it.</div>}
      <GarbageSection k={k} set={set} ready={ready} />
    </div>
  );
}

const GARBAGE: { value: 'off' | 'keep' | 'world'; label: string; title: string }[] = [
  { value: 'off', label: 'Keyed', title: 'Off the screen is keyed like the rest (the studio around it may stay in the picture)' },
  { value: 'keep', label: 'Plate', title: 'Off the screen is never keyed: the camera’s picture as shot' },
  { value: 'world', label: 'World', title: 'Off the screen is the virtual world (set extension) — a person the AI sees there is kept' },
];

/** K5 — THE GARBAGE MATTE: what is OFF the green screen — its models seen through the same tracked lens as Learn. */
function GarbageSection({ k, set, ready }: { k: Key; set: (p: Partial<Key>) => void; ready: boolean }) {
  const mode = k.garbage ?? 'off';
  return (
    <div className="space-y-1 pt-1" data-vp-garbage>
      <Field label="Off the screen">
        <Segmented<'off' | 'keep' | 'world'> value={mode} onChange={(v) => set({ garbage: v === 'off' ? undefined : v })} options={GARBAGE} />
      </Field>
      {mode !== 'off' && <>
        <Slider label="Screen edge" value={k.garbageGrow ?? 8} min={-32} max={32} step={1} format={(v) => `${v > 0 ? '+' : ''}${v} px`} onChange={(v) => set({ garbageGrow: v })} />
        <div className="text-micro text-fg-3">Grows (+) or shrinks (−) the screen’s outline — room for the tracking and the lens. Grow until no green shows at the screen’s border.</div>
        <Slider label="Edge softness" value={k.garbageSoft ?? 4} min={0} max={32} step={1} format={(v) => `${v} px`} onChange={(v) => set({ garbageSoft: v })} />
        {!ready && <div className="text-micro text-warn">Needs the tracked camera and the screen models above.</div>}
        {ready && mode === 'world' && k.assist !== true && <div className="text-micro text-fg-3">Turn on AI assist to keep a person who steps past the screen’s edge — without it everything there is the world.</div>}
      </>}
    </div>
  );
}

/** K6 — THE FINISHING: the world's light on the actor's edge (light wrap) and the actor's shadow carried onto the world. */
function FinishSection({ k, set }: { k: Key; set: (p: Partial<Key>) => void }) {
  const wrap = k.wrap ?? 0, shadow = k.shadow ?? 0;
  const learned = vpStore.learnOf(k.uid)?.state === 'ok';
  return (
    <div className="space-y-1 pt-1 border-t border-line-1" data-vp-finish>
      <div className="text-mini uppercase text-fg-2">Finishing</div>
      <Slider label="Light wrap" value={wrap} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => set({ wrap: v || undefined })} />
      {wrap > 0 && <Slider label="Wrap reach" value={k.wrapRadius ?? 12} min={1} max={64} step={1} format={(v) => `${v} px`} onChange={(v) => set({ wrapRadius: v })} />}
      <Slider label="Shadow" value={shadow} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => set({ shadow: v || undefined })} />
      {shadow > 0 && !learned && <div className="text-micro text-warn">The shadow needs a learned screen (above): only the empty screen, measured, says what is shadow.</div>}
      <div className="text-micro text-fg-3">Light wrap lets the world’s light spill onto the actor’s edge. Shadow keeps the actor’s shadow on the floor, over the world.</div>
    </div>
  );
}

/** The content editor's fragment. Memo'd: the editor repaints per frame during playback. */
export const VpKeyEditor = memo(function VpKeyEditor({ content, onChange }: { content: SurfaceContent; onChange: (p: Partial<SurfaceContent>) => void }) {
  useSyncExternalStore(vpStore.subscribe, vpStore.getRev);
  const k: Key = content.key ?? {};
  const set = (p: Partial<Key>): void => onChange({ key: { ...k, ...p } });
  const all = vpStore.surfaceList().filter((s) => s.type !== VP_KEY);
  // The plate list: Camera feeds first (what a key is for), then everything else; the background: Virtual cameras first.
  const plates = [...all.filter((s) => s.type === 'VP_SDI'), ...all.filter((s) => s.type !== 'VP_SDI')];
  const backs = [...all.filter((s) => s.type === 'VP_CAMERA'), ...all.filter((s) => s.type !== 'VP_CAMERA')];
  const missing = (id: string | undefined): boolean => !!id && !all.some((s) => s.id === id);
  return (
    <div className="space-y-1 pt-1">
      <Field label="Plate">
        <Select value={k.plate ?? ''} onChange={(e) => set({ plate: e.target.value || undefined })}>
          <option value="">— the camera's surface —</option>
          {plates.map((s) => <option key={s.id} value={s.id}>{s.name}{s.type === 'VP_SDI' ? ' (Camera feed)' : ''}</option>)}
          {missing(k.plate) && <option value={k.plate}>(missing surface)</option>}
        </Select>
      </Field>
      <Field label="Over">
        <Select value={k.transparent ? TRANSPARENT : k.background ?? ''}
          onChange={(e) => set(e.target.value === TRANSPARENT ? { transparent: true, background: undefined } : { transparent: undefined, background: e.target.value || undefined })}>
          <option value="">Black</option>
          <option value={TRANSPARENT} title="Nothing behind: the keyed person alone, transparent around them — for a 3D screen set to Cut out">Transparent (a cutout)</option>
          {backs.map((s) => <option key={s.id} value={s.id}>{s.name}{s.type === 'VP_CAMERA' ? ' (Virtual camera)' : ''}</option>)}
          {missing(k.background) && <option value={k.background}>(missing surface)</option>}
        </Select>
      </Field>
      <Field label="View">
        <Segmented<NonNullable<Key['view']>> value={k.view ?? 'comp'} onChange={(v) => set({ view: v === 'comp' ? undefined : v })} options={KEY_VIEWS} />
      </Field>
      <Slider label="Strength" value={k.strength ?? 0.5} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => set({ strength: v })} />
      <Toggle label="Local screen colour" checked={k.local !== false} onChange={(v) => set({ local: v ? undefined : false })}
        title="Compare each pixel with the screen colour around it — keys a badly lit screen. Off: one colour for the whole frame (the classic key), to compare." />
      <Slider label="Shrink" value={k.shrink ?? 0} min={-8} max={8} step={0.5} format={(v) => `${v > 0 ? '+' : ''}${v} px`} onChange={(v) => set({ shrink: v })} />
      <Slider label="Soften" value={k.soften ?? 0} min={0} max={16} step={0.5} format={(v) => `${v} px`} onChange={(v) => set({ soften: v })} />
      <Slider label="Spill" value={k.spill ?? 1} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => set({ spill: v })} />
      <AssistSection k={k} set={set} />
      <LearnSection k={k} set={set} />
      {/* The finishing blends the world into the actor's edge — with nothing behind (Transparent) there is none. */}
      {!k.transparent && <FinishSection k={k} set={set} />}
      <div className="text-micro text-fg-3">
        Keys the camera's green screen by the native engine. Look at <span className="text-fg-1">Matte</span> while you set Strength: no grey in the
        screen, no holes in the actor. <span className="text-fg-1">Screen</span> shows the screen colour it compares with — the dark areas there are where more light helps.
      </div>
    </div>
  );
});
