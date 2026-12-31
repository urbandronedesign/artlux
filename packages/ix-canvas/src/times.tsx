// The labels with the time of each node, while a wire is pointed at. Nothing of this stands on the page otherwise, and nothing is measured.
import { useEffect, useRef } from 'react';
import type { Graph, Id } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import type { NodeBox } from './geometry.ts';
import { inView, useLive, write } from './live.ts';
import { useRun } from './machine.tsx';
import { label, labelled, timeOf } from './times.ts';
import type { Asked } from './times.ts';

/** The pointer may slip off a wire for a moment: the measuring goes on so long, or the numbers would take another half second. */
const LINGER_MS = 1000;

/** Once in the canvas: says when times are asked for. A finger cannot hover, so a tapped wire asks as long as it is selected. */
export function TimesSwitch() {
  const api = useApi(), wire = useStore(api.now, n => n.wire), sel = useStore(api.now, n => n.sel), finger = useRef(false), off = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const down = (e: PointerEvent) => { finger.current = e.pointerType === 'touch'; };
    addEventListener('pointerdown', down, true);
    return () => { removeEventListener('pointerdown', down, true); clearTimeout(off.current); api.painter.watch(false); };
  }, [api]);
  const tapped = finger.current && sel?.is === 'wire' ? sel : null, path = wire?.path ?? tapped?.path, id = wire?.id ?? tapped?.wire;
  useEffect(() => {
    api.now.set({ timing: path === undefined || id === undefined ? null : { path, id } });
    if (path === undefined) return;
    clearTimeout(off.current); api.painter.watch(true);
    return () => { off.current = setTimeout(() => api.painter.watch(false), LINGER_MS); };
  }, [api, path, id]);
  return null;
}

interface Props { lay: ReadonlyMap<Id, NodeBox>; graph: Graph; path: string; trail: Id[] }
/** In the world of each level, over its nodes. */
export function Times(p: Props) {
  const api = useApi(), asked = useStore(api.now, n => n.timing);
  return asked ? <Labels {...p} asked={asked} /> : null;
}
function Labels({ lay, graph, path, trail, asked }: Props & { asked: Asked }) {
  const api = useApi(), run = useRun(trail), root = useRef<HTMLDivElement>(null), made = useRef(new Map<Id, HTMLElement>());
  useLive(f => {
    const box = root.current, world = box?.parentElement;
    if (!box || !world) return;
    const r = run(), wanted = new Set(labelled(graph, asked));
    for (const [id, e] of made.current) if (!wanted.has(id) || !lay.has(id)) { e.remove(); made.current.delete(id); }
    // In the order of the page, and only what one can see: a node that comes into view is painted at once (live.ts, useSight).
    for (const e of world.children as HTMLCollectionOf<HTMLElement>) {
      const id = e.dataset.n, b = id === undefined ? undefined : lay.get(id);
      if (!b || !wanted.has(id!) || !inView(e)) continue;
      let s = made.current.get(id!);
      if (!s) { s = box.appendChild(document.createElement('span')); s.dataset.of = id!; made.current.set(id!, s); }
      const left = `${b.x + b.w}px`, top = `${b.y}px`;
      if (s.style.left !== left || s.style.top !== top) { s.style.left = left; s.style.top = top; }
      // A frame of an ended or not yet started block has no run.
      const t = !f || r === undefined ? null : !f.times ? undefined : timeOf(api.project, { times: f.times, visit: f.visit, values: f.values, gpu: f.gpu, scripts: f.scripts }, trail, path, r, id!) ?? 'rests';
      const l = label(b.node.use, t);
      write(s, l.text);
      const cls = `${l.slow ? 'slow' : ''} ${l.quiet ? 'low' : ''}`.trim();
      if (s.className !== cls) s.className = cls;
    }
  });
  return <div ref={root} className="times" aria-hidden />;
}
