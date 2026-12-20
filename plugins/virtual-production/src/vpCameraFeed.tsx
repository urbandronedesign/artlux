// VP-K K1 — the CAMERA FEED content source (`SurfaceContent.type = 'VP_SDI'`, plans/vp-keyer.md §3).
//
// A surface whose picture is the real camera's: 10-bit 4:2:2 from a DeckLink SDI input, a recorded plate played as if
// it were live (the K0 footage — the keyer is built and judged on it), or the built-in test pattern. It is what the
// keyer (K2) will key, what Measure delay reads as the camera's picture, and what the Camera View can show.
//
// THE ENGINE READS IT (engine plate.rs + sdi.rs + v210.rs). Only the engine can open a DeckLink, so — as for VP_CAMERA —
// the engine reads the surface's CONTENT (`sdi`), and the native answer is `none`. The browser path (macOS / Linux, or
// the engine off) draws a CARD that says so: a surface that is silently black reads as a dead camera.
//
// The editor: which input, the file (+ loop), and the input's live status from the engine (vpStore.plateLive: format,
// rate, timecode, signal / reference lock, frames, why it cannot run).

import React, { memo, useEffect, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import type { NativeSource } from '@artlux/sdk/renderer';
import type { SurfaceContent } from '@/types';
import { Field, Select, Button, IconButton } from '@/components/ui'; // host UI primitives (presentational)
import * as vpStore from './vpStore';

export const VP_SDI = 'VP_SDI';
type Sdi = NonNullable<SurfaceContent['sdi']>;

const W = 1280, H = 720;
const cards = new Map<string, { canvas: HTMLCanvasElement; sig: string; gen: number }>();

function token(name: string, fallback: string): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

/** What the input is, in words (the card, the Camera View's list). */
export function inputLabel(sdi: Sdi | undefined): string {
  const s = sdi ?? { input: 'pattern' };
  if (s.input === 'decklink') {
    const d = vpStore.plateDevices()?.decklink.find((x) => x.id === s.device || x.name === s.device);
    return `DeckLink — ${d?.name ?? (s.device || 'first card')}`;
  }
  if (s.input === 'file') return `Recorded plate — ${(s.path ?? '').split(/[\\/]/).pop() || 'no file'}`;
  return 'Test pattern';
}

/** The browser path's picture: a card naming the input and saying who reads it. */
export function getDrawable(key: string, content: SurfaceContent): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const title = `Camera feed — ${inputLabel(content.sdi)}`;
  const line = 'Read by the native engine (not running here)';
  const sig = `${title}|${line}`;
  let c = cards.get(key);
  if (!c) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    c = { canvas, sig: '', gen: 0 };
    cards.set(key, c);
  }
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

/** The engine reads the content itself (plate.rs); an input that cannot run draws black and reports why. */
export function nativeSource(_key: string, _content: SurfaceContent): NativeSource { return { kind: 'none' }; }

/** The live status, in one line: format · rate · timecode · locks — or why it is not running. */
export function statusWords(p: vpStore.VpPlateLive | undefined): { text: string; level: 'ok' | 'warn' | 'bad' | 'off' } {
  if (!p) return { text: 'Not running — the native engine opens the input when this surface is in the show.', level: 'off' };
  if (p.state === 'error') return { text: p.err ?? 'the input failed', level: 'bad' };
  if (p.state === 'starting') return { text: 'Opening…', level: 'off' };
  if (p.state === 'ended') return { text: 'The plate ended (loop is off).', level: 'warn' };
  const fmt = p.w && p.h ? `${p.w}×${p.h} · ${Number(p.fps ?? 0).toFixed(Number.isInteger(p.fps) ? 0 : 2)} fps · ${p.format ?? ''}` : '';
  if (p.state === 'nosignal') return { text: `No signal on ${p.device ?? 'the input'}${p.mode ? ` (last: ${p.mode})` : ''}`, level: 'bad' };
  const parts = [fmt, p.tc ? `TC ${p.tc}` : 'no timecode'];
  if (p.reference === true) parts.push('reference locked');
  if (p.reference === false) parts.push('reference NOT locked');
  if (p.dropped) parts.push(`${p.dropped} dropped`);
  return { text: parts.filter(Boolean).join(' · '), level: p.reference === false || p.dropped ? 'warn' : 'ok' };
}

/** The content editor's fragment. Memo'd: the editor repaints per frame during playback. */
export const VpCameraFeedEditor = memo(function VpCameraFeedEditor({ content, onChange }: { content: SurfaceContent; onChange: (p: Partial<SurfaceContent>) => void }) {
  useSyncExternalStore(vpStore.subscribe, vpStore.getRev);
  useEffect(() => { if (!vpStore.plateDevices()) void vpStore.refreshPlateDevices(); }, []);
  const sdi: Sdi = content.sdi ?? { input: 'pattern' };
  const devs = vpStore.plateDevices();
  const set = (p: Partial<Sdi>): void => onChange({ sdi: { ...sdi, ...p } });
  // One select for every input: each DeckLink by its persistent ID, the plate, the pattern.
  const value = sdi.input === 'decklink' ? `decklink:${sdi.device ?? ''}` : sdi.input;
  const known = devs?.decklink.some((d) => (d.id ?? d.name) === sdi.device) ?? false;
  const live = vpStore.plateLive(vpStore.plateKey(sdi));
  const st = statusWords(live);
  const glyph = { ok: '✓', warn: '!', bad: '✕', off: '–' }[st.level];
  const colour = { ok: 'text-ok', warn: 'text-warn', bad: 'text-danger', off: 'text-fg-3' }[st.level];
  const pick = async (): Promise<void> => {
    const p = await vpStore.pluginIpc()?.invoke('vp:pickPlate') as string | null | undefined;
    if (p) set({ input: 'file', path: p });
  };
  return (
    <div className="space-y-1 pt-1">
      <Field label="Input">
        <div className="flex items-center gap-1">
          <Select value={value} onChange={(e) => {
            const v = e.target.value;
            if (v.startsWith('decklink:')) set({ input: 'decklink', device: v.slice(9) });
            else set({ input: v as Sdi['input'] });
          }}>
            {(devs?.decklink ?? []).map((d) => <option key={d.id ?? d.name} value={`decklink:${d.id ?? d.name}`}>{d.name}{d.model && d.model !== d.name ? ` (${d.model})` : ''}</option>)}
            {sdi.input === 'decklink' && !known && <option value={value}>{sdi.device ? `DeckLink ${sdi.device} (not found)` : 'DeckLink — first card'}</option>}
            <option value="file">Recorded plate (file)</option>
            <option value="pattern">Test pattern</option>
          </Select>
          <IconButton title="Look for DeckLink cards again" onClick={() => { void vpStore.refreshPlateDevices(); }}><RefreshCw size={12} /></IconButton>
        </div>
      </Field>
      {devs && devs.decklink.length === 0 && (
        <div className="text-micro text-fg-3">No DeckLink card found{devs.decklinkWhy ? ` — ${devs.decklinkWhy}` : ''}.</div>
      )}
      {sdi.input === 'file' && (
        <>
          <Field label="File">
            <div className="flex items-center gap-1 min-w-0">
              <span className="flex-1 truncate text-micro text-fg-2" title={sdi.path}>{sdi.path || 'none'}</span>
              <Button size="sm" onClick={() => { void pick(); }}>Choose…</Button>
            </div>
          </Field>
          <Field label="Loop">
            <Select value={sdi.loop === false ? 'off' : 'on'} onChange={(e) => set({ loop: e.target.value !== 'off' })}>
              <option value="on">Loop</option>
              <option value="off">Play once</option>
            </Select>
          </Field>
          {devs && !devs.ffmpeg && sdi.path && !/\.v210plate$/i.test(sdi.path) && (
            <div className="text-micro text-warn">Playing a camera file (ProRes, DNxHR…) needs ffmpeg on this machine (on PATH, or ARTLUX_FFMPEG).</div>
          )}
        </>
      )}
      <div className={`text-micro ${colour}`} data-vp-feed-status>{glyph} {st.text}</div>
      <div className="text-micro text-fg-3">
        The camera's own picture, 10-bit 4:2:2 with its timecode, read by the native engine. Measure delay and the Camera View can use it.
      </div>
    </div>
  );
});
