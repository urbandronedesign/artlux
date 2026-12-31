// Live values reach the page without React: whoever runs the piece pushes an image, small painters write texts and classes.
import { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { LiveFrame } from './values.ts';
import { Api } from './api.ts';
import { lanesIn } from '@artlux/ix-graph';
import { heard } from './model.ts';
import type { Project } from '@artlux/ix-contracts';

/** Given once to the canvas; pushing to it renders nothing. */
export interface Live { readonly now: LiveFrame | null; push: (f: LiveFrame | null) => void; subscribe: (fn: (f: LiveFrame | null) => void) => () => void;
  /** Somebody looks at the times of the nodes: whoever runs the piece measures them while this is so, and gives them in `LiveFrame.times`. */ readonly wanted: boolean; watch: (on: boolean) => void }
export function createLive(): Live {
  const fns = new Set<(f: LiveFrame | null) => void>();
  let now: LiveFrame | null = null, wanted = false;
  return { get now() { return now; }, get wanted() { return wanted; }, watch(on) { wanted = on; }, push(f) { now = f; for (const fn of fns) fn(f); }, subscribe(fn) { fns.add(fn); return () => { fns.delete(fn); }; } };
}

/** The oldest go first: a table that stays open for a season must not remember every press. */
export function note(list: Map<string, number>, key: string, t: number, most = 500): void { list.delete(key); list.set(key, t); if (list.size > most) list.delete(list.keys().next().value!); }
export type Paint = (f: LiveFrame | null) => void;
/** A number that changes 60 times a second cannot be read (parts.md): texts take turns, each one about ten times a second. What is active is painted in every image. */
const TURNS = 6;
export class Painter {
  readonly fast = new Set<Paint>();
  readonly slow = new Set<Paint>();
  /** When an output fired last, by `<run>/<node>.<pin>`, and when an arrow was taken, by `<machine> <arrow>`. On the clock of the visit. */
  readonly fired = new Map<string, number>();
  readonly taken = new Map<string, number>();
  private at = 0;
  private turn: Iterator<Paint> | null = null;
  private rest: ReturnType<typeof setTimeout> | undefined;
  private live: Live;
  private project: () => Project;
  constructor(live: Live, project: () => Project) { this.live = live; this.project = project; }
  get now() { return this.live.now; }
  watch(on: boolean): void { this.live.watch(on); }
  start(): () => void {
    const stop = this.live.subscribe(this.image);
    this.all();
    return () => { stop(); clearTimeout(this.rest); };
  }
  private image = (f: LiveFrame | null) => {
    const t = f?.visit.now ?? 0;
    // Another visit: what happened in the last one says nothing here.
    if (t < this.at) { this.fired.clear(); this.taken.clear(); }
    this.at = t;
    for (const e of f?.fired ?? []) for (const k of heard(this.project(), f!.visit, e)) note(this.fired, k, t);
    if (f) for (const e of lanesIn(f.values)?.fired ?? []) note(this.fired, `${e.run}/${e.node}.${e.pin}`, t);
    for (const l of f?.log ?? []) if (l.kind === 'enter' && l.arrow !== undefined && l.machine !== undefined) note(this.taken, `${l.machine} ${l.arrow}`, t);
    for (const p of this.fast) p(f);
    for (let n = Math.ceil(this.slow.size / TURNS); n > 0; n--) {
      this.turn ??= this.slow.values();
      const p = this.turn.next();
      if (p.done) { this.turn = null; break; }
      p.value(f);
    }
    // The last image before a pause must still be written everywhere.
    clearTimeout(this.rest);
    this.rest = setTimeout(this.all, 200);
  };
  all = () => { for (const p of this.fast) p(this.now); for (const p of this.slow) p(this.now); };
}

export const useIsoEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** `paint` runs with each image (or in turn), and once now. It writes on the page itself; it never sets a state. */
export function useLive(paint: Paint, speed: 'fast' | 'slow' = 'slow'): void {
  const { painter } = useContext(Api)!, last = useRef(paint);
  useIsoEffect(() => { last.current = paint; paint(painter.now); });
  useIsoEffect(() => {
    const p: Paint = f => last.current(f), set = painter[speed];
    set.add(p);
    return () => { set.delete(p); };
  }, [painter, speed]);
}
// Is a node painted now? A text that nobody can see still makes the browser lay out and paint again, and most nodes of a large graph are outside their view.
/** So far outside its view a node is painted already, so that panning shows no old value. */
const MARGIN = 200;
const away = new WeakSet<Element>(), eyes = new WeakMap<Element, IntersectionObserver>();
/** In its view, or near it. True while nothing is known, and for what is no node. */
export const inView = (node: Element | null): boolean => !node || !away.has(node);
/** The zoom hides the values (canvas.css, `.less`). Marks that stay visible are not asked. */
export const zoomedOut = (node: Element | null): boolean => !!node?.closest('.cv.less');
/** For a painter of values: may somebody read them here? */
export const valuesSeen = (node: Element | null): boolean => inView(node) && !zoomedOut(node);
/** Watches a node against its view. One that comes back is painted at once, also when no image arrives. */
export function useSight(node: RefObject<HTMLElement | null>): void {
  const { painter } = useContext(Api)!;
  useIsoEffect(() => {
    const e = node.current, root = e?.closest('.cv');
    if (!e || !root || typeof IntersectionObserver === 'undefined') return;
    let eye = eyes.get(root);
    if (!eye) eyes.set(root, eye = new IntersectionObserver(list => {
      let back = false;
      for (const x of list) if (x.isIntersecting) back = away.delete(x.target) || back; else away.add(x.target);
      // All painters, not only the node's own: its fields and pictures have theirs. Those that are away return at once.
      if (back) painter.all();
    }, { root, rootMargin: `${MARGIN}px` }));
    eye.observe(e);
    return () => { eye.unobserve(e); away.delete(e); };
  }, [painter]);
}

/** Writes only what changed: the page then has nothing to lay out again. */
export const write = (e: HTMLElement | null, text: string) => { if (e && e.textContent !== text) e.textContent = text; };
