// VP3-2 — the VIRTUAL CAMERA content source (`SurfaceContent.type = 'VP_CAMERA'`, plans/virtual-production.md §6.1b).
//
// A surface whose picture IS the virtual world (the `vpWorld` models) seen from a tracked camera. Projected from the same
// camera onto the screen mesh (VP3-1, `uvProjFrom = 'vp:<id>'`), it is the projection-VP inner frustum.
//
// THE ENGINE DRAWS IT. nativeLink adds the world to the surface's content in the engine's document (`content.world`,
// built by venueLink.vpWorldDoc in world space); the engine renders it from its own tracker at its own rate, so no pose
// ever crosses IPC. Here there is only:
//   • the NATIVE answer: `none` (the engine reads the surface's content, not a source kind — the source list stays the
//     SDK's, which verify:invariants holds equal to the engine's parser), or `unsupported` with no camera chosen, so the
//     app's card below is shown instead of black;
//   • the BROWSER drawable: a placeholder CARD — the browser path (macOS / Linux, or the engine switched off) does not
//     render the world, and a surface that is silently black reads as a dead output. The card says what it is and why.
//   • the inspector fragment: which tracked camera, and the Look (VP3-4: Simple / Full).

import React, { memo, useSyncExternalStore } from 'react';
import type { NativeSource } from '@artlux/sdk/renderer';
import type { SurfaceContent } from '@/types';
import { Field, Select, Segmented } from '@/components/ui'; // host UI primitives (presentational)
import { vpWorldSkipped } from '@/engine/nativeLink';
import * as vpStore from './vpStore';

export const VP_CAMERA = 'VP_CAMERA';

const W = 1280, H = 720;
const cards = new Map<string, { canvas: HTMLCanvasElement; sig: string; gen: number }>();

/** The card's colours from the design tokens (tokens.css), with their values as the fallback (a test page). */
function token(name: string, fallback: string): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

function cameraName(content: SurfaceContent): string | null {
  const id = content.vpCameraId;
  if (!id) return null;
  return vpStore.doc().cameras.find((c) => c.id === id)?.name ?? null;
}

function draw(canvas: HTMLCanvasElement, title: string, line: string): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.fillStyle = token('--surface-1', '#161616');
  g.fillRect(0, 0, W, H);
  g.strokeStyle = token('--line-2', '#383838');
  g.lineWidth = 4;
  g.strokeRect(24, 24, W - 48, H - 48);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = token('--text-1', '#e8e8e8');
  g.font = '600 44px system-ui, sans-serif';
  g.fillText(title, W / 2, H / 2 - 30);
  g.fillStyle = token('--text-2', '#9a9a9a');
  g.font = '28px system-ui, sans-serif';
  g.fillText(line, W / 2, H / 2 + 34);
}

/** The browser path's picture: a card naming the camera and saying who renders the world. */
export function getDrawable(key: string, content: SurfaceContent): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const name = cameraName(content);
  const title = name ? `Virtual world from ${name}` : content.vpCameraId ? 'Virtual world — camera missing' : 'Virtual world — choose a tracked camera';
  const line = 'Rendered by the native engine';
  const sig = `${title}|${line}`;
  let c = cards.get(key);
  if (!c) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    c = { canvas, sig: '', gen: 0 };
    cards.set(key, c);
  }
  if (c.sig !== sig) { draw(c.canvas, title, line); c.sig = sig; c.gen++; }
  return c.canvas;
}
export const getDrawableGeneration = (key: string): number | undefined => cards.get(key)?.gen;
export const release = (key: string): void => { cards.delete(key); };

/** What the engine draws: the world from the camera (content.world), or the app's card when there is no camera. */
export function nativeSource(_key: string, content: SurfaceContent): NativeSource {
  if (!content.vpCameraId) return { kind: 'unsupported', why: 'a Virtual camera surface with no tracked camera chosen' };
  if (!vpStore.doc().cameras.some((c) => c.id === content.vpCameraId)) return { kind: 'unsupported', why: 'a Virtual camera surface whose tracked camera is gone' };
  return { kind: 'none' };
}

/** The content editor's fragment: the tracked camera, and what the world leaves out. Memo'd: the editor repaints per
 *  frame during playback, and a native <select> would otherwise drop the pick mid-interaction. */
export const VpCameraContentEditor = memo(function VpCameraContentEditor({ content, onChange }: { content: SurfaceContent; onChange: (p: Partial<SurfaceContent>) => void }) {
  useSyncExternalStore(vpStore.subscribe, vpStore.getRev);
  const cams = vpStore.doc().cameras;
  const id = content.vpCameraId ?? '';
  const missing = id !== '' && !cams.some((c) => c.id === id);
  const world = vpStore.world();
  const skipped = vpWorldSkipped();
  return (
    <div className="space-y-1 pt-1">
      <Field label="Camera">
        <Select value={id} onChange={(e) => onChange({ vpCameraId: e.target.value || undefined })}>
          <option value="">— choose a tracked camera —</option>
          {cams.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          {missing && <option value={id}>(missing camera)</option>}
        </Select>
      </Field>
      {/* VP3-4: HOW the engine draws the world. Simple = VP3-2's unlit look (content.world); Full = the 3D view's renderer
          over the world models (content.world3d, built by the 3D view — nativeLink). Absent = Simple. */}
      <Field label="Look">
        <Segmented<'simple' | 'full'> value={content.look === 'full' ? 'full' : 'simple'} onChange={(v) => onChange({ look: v === 'full' ? 'full' : undefined })}
          options={[
            { value: 'simple', label: 'Simple', title: 'Fast, unlit: the world in its own materials — any GPU' },
            { value: 'full', label: 'Full', title: "The 3D view's renderer: the scene's lights, HDRI, splats, haze — RTX recommended" },
          ]} />
      </Field>
      {content.look === 'full' && <div className="text-micro text-fg-3">Lit as the 3D view's Rendered look. Heavier on the GPU — keep Simple when the picture only needs the world's own colours.</div>}
      {cams.length === 0 && <div className="text-micro text-fg-3">No tracked camera yet — add one in the Virtual Production workspace.</div>}
      <div className="text-micro text-fg-3">
        {world.length
          ? `Shows the virtual world (${world.map((m) => m.name).join(', ')}) as this camera sees it. Rendered by the native engine.`
          : 'No model is marked as the virtual world yet — turn on Virtual world (VP) on a model in the 3D scene.'}
      </div>
      {skipped.map((k) => <div key={k.id} className="text-micro text-warn">Left out: {k.name} — {k.why}</div>)}
    </div>
  );
});
