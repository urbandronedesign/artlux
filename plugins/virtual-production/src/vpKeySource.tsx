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
import { Field, Select, Segmented, Slider, Toggle } from '@/components/ui'; // host UI primitives (presentational)
import * as vpStore from './vpStore';

export const VP_KEY = 'VP_KEY';
type Key = NonNullable<SurfaceContent['key']>;
export const KEY_VIEWS: { value: NonNullable<Key['view']>; label: string; title: string }[] = [
  { value: 'comp', label: 'Composite', title: 'The keyed camera over the background' },
  { value: 'matte', label: 'Matte', title: 'The matte: white = kept, black = keyed out — fog in the screen or holes in the actor show here' },
  { value: 'plate', label: 'Plate', title: 'The camera picture as it arrives' },
  { value: 'screen', label: 'Screen', title: 'The screen colour the keyer compares each pixel with — dark or patchy areas of the screen show here' },
  { value: 'despill', label: 'Foreground', title: 'The kept foreground alone, unmixed and despilled, over black' },
];

const W = 1280, H = 720;
const cards = new Map<string, { canvas: HTMLCanvasElement; sig: string; gen: number }>();
function token(name: string, fallback: string): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}
const nameOf = (id: string | undefined): string | null => (id ? vpStore.surfaceList().find((s) => s.id === id)?.name ?? null : null);

/** The browser path's picture: a card naming what is keyed over what. */
export function getDrawable(key: string, content: SurfaceContent): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const k = content.key;
  const title = `Key — ${nameOf(k?.plate) ?? 'no plate'} over ${nameOf(k?.background) ?? 'black'}`;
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
        <Select value={k.background ?? ''} onChange={(e) => set({ background: e.target.value || undefined })}>
          <option value="">Black</option>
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
      <div className="text-micro text-fg-3">
        Keys the camera's green screen by the native engine. Look at <span className="text-fg-1">Matte</span> while you set Strength: no grey in the
        screen, no holes in the actor. <span className="text-fg-1">Screen</span> shows the screen colour it compares with — the dark areas there are where more light helps.
      </div>
    </div>
  );
});
