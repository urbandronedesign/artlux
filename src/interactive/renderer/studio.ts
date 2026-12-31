// The studio, seen from the visit: a hidden page draws the pictures of the nodes that draw (main/studio.ts), and this window shows them. It stands only while the project has such nodes.
import type { LookView } from '@artlux/ix-canvas';
import { DRAW, THREE_CODE, codeScene } from '@artlux/ix-contracts';
import type { Id, PlayOut, Problem, Project, RunId, Value } from '@artlux/ix-contracts';
import type { Untimed } from '@artlux/ix-puck';
import { createStudioLink } from '@artlux/ix-scene/studio-link';
import type { Way } from '@artlux/ix-room/touch';
import type { CodeLook } from '@artlux/ix-scene/table-link';
import type { Finger, LinkFiles, Look, StudioOptions } from '@artlux/ix-scene/studio-link';
import { STUDIO_PORT } from '../preload/bridge.ts';
import type { Who } from '../preload/bridge.ts';
import { liveLook } from './av.ts';

/** *Undo* brings the last one back a moment later: the page waits that long before it goes. */
const LINGER_MS = 10_000;
export type Measure = NonNullable<Parameters<NonNullable<StudioOptions['drawn']>>[0]['measure']>;
export interface StudioSide {
  project(p: Project, table: { width: number; height: number }): void;
  image(o: PlayOut): void;
  /** The newest picture of a node, about `width` pixels wide. Asking is what keeps it drawn; the image is only lent until the next one. */
  look(run: RunId, node: Id, width?: number, mine?: boolean): Look;
  /** What is on a wire, drawn alone. */
  lookAt(value: Value, size: number): Look;
  /** A short click on its picture, as a finger on the table. `at`: in units, from the middle, y down. */
  tap(run: RunId, node: Id, at: { x: number; y: number }): void;
  /** The same for one that stays and moves. Null: nothing in this picture can be touched. `null` for `up`: it was lost. `finger`: another number for each that is down at once. */
  hold(run: RunId, node: Id, at: { x: number; y: number }, finger: number): { move(at: { x: number; y: number }): void; up(at: { x: number; y: number } | null): void } | null;
  /** A finger on a screen of the room, over several drawings: the first one that has something there takes it, and keeps it. False: nothing in them can be touched. */
  press(finger: number, kind: Finger, ways: Way[]): boolean;
  /** For the page of the table, which shows the pictures of code and does not run it. */
  readonly code: CodeLook;
  /** How the author looks into it: only here, never on an output. */
  view(key: string, v: LookView | null): void;
  /** Of the last second, for all pictures together. */
  readonly measure: Measure | null;
  /** Ask for the card's time of each node (`measure.times`), or no longer. */
  probe(on: boolean): void;
  changed(files: string[]): void;
  readonly on: boolean;
  /** What its page is still reading or building, in words; before it has said anything: the page itself. */
  readonly waiting: readonly string[];
  /** It has drawn at least once, or has nothing to draw. */
  readonly shown: boolean;
  /** It stopped too often, and waits for a hand. */
  readonly rests: boolean;
  again(): void;
  stop(): void;
}
const hearing = new Map<Who, (what: 'wants' | 'lost') => void>();
let heard = false;
/** What the room needs, by whose pictures they are: the help never reaches it. */
type OnSheet = (s: Parameters<Parameters<typeof window.ix.onSheet>[0]>[0]['sheet']) => void;
const sheets = new Map<Who, OnSheet>();

/** Has this project something to draw there? Read once for each version of it. */
const draws = new WeakMap<object, boolean>();
export function drawsIn(p: Project): boolean {
  return [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(u => u.graph)].some(g => {
    let d = draws.get(g);
    if (d === undefined) draws.set(g, d = Object.values(g.nodes).some(n => Object.hasOwn(DRAW, n.use) || (n.use === THREE_CODE && codeScene(n.set).space !== 'Table')));
    return d;
  });
}

export function createStudioSide(who: Who, o: { files: LinkFiles; table: () => boolean; hands: (l: Untimed[]) => void; problems: (p: readonly Problem[]) => void }): StudioSide {
  let on = false, measure: Measure | null = null, sheeted = false, drew = false, off: ReturnType<typeof setTimeout> | undefined;
  const link = createStudioLink({ files: o.files, /* The pictures of the help are little. */ ...(who !== 'help' && { fit: true }), hands: o.hands, problems: o.problems, table: o.table, alone: () => sheeted, live: liveLook, drawn: d => { drew = true; if (d.measure) measure = d.measure; if (sheeted) window.ix.studioDrew(who, d.sheet); }, dead: () => window.ix.studioDead(who) });
  if (!heard) { heard = true; window.ix.onStudio(n => hearing.get(n.who)?.(n.what)); window.ix.onSheet(n => sheets.get(n.who)?.(n.sheet)); }
  hearing.set(who, what => {
    if (what === 'lost') { drew = false; link.lost(); return; }
    if (!on) return;
    const c = new MessageChannel();
    link.connect(c.port1); window.postMessage({ is: STUDIO_PORT, who }, location.origin, [c.port2]);
  });
  link.start({ strict: true });
  const sheet: OnSheet = s => { sheeted = s !== null; link.sheet(s); };
  if (who !== 'help') sheets.set(who, sheet);
  const mine = hearing.get(who);
  return {
    project(p, table) {
      const need = drawsIn(p);
      if (need) { clearTimeout(off); off = undefined; if (!on) { on = true; window.ix.studio(who, true); } }
      else if (on) off ??= setTimeout(() => { on = false; off = undefined; link.closed(); window.ix.studio(who, false); }, LINGER_MS);
      link.project(p, table);
    },
    image(out) { if (on) link.image(out); },
    lookAt: (value, size) => link.lookAt(value, size), get measure() { return measure; },
    probe(on) { link.probe(on); if (!on && measure?.times) delete measure.times; },
    look: (run, node, width, mine) => link.look(run, node, width, 0, mine),
    // Below 0, so it is never one of the fingers on the table. Down and up in one turn: the node says both, one after the other.
    tap(run, node, at) { link.tap(run, node, at, 'down', -1); link.tap(run, node, at, 'up', -1); },
    hold(run, node, at, finger) {
      if (!on || !link.touchable(run, node)) return null;
      const id = -2 - finger; let last = at; link.tap(run, node, at, 'down', id);
      return { move(to) { last = to; link.tap(run, node, to, 'move', id); }, up(to) { link.tap(run, node, to ?? last, to ? 'up' : 'cancel', id); } };
    },
    press(finger, kind, ways) { if (!on || kind === 'down' && !ways.some(w => link.touchable(w.run, w.node))) return false; link.press(finger, kind, ways); return true; },
    // Far from the numbers of the fingers on the screens, which may press the same picture.
    code: { look: link.code, tap: (run, node, at, kind, finger) => link.tap(run, node, at, kind, 1_000_000 + finger) },
    view(key, v) { const i = key.indexOf('/'); link.view(Number(key.slice(0, i)), key.slice(i + 1), v && { ...(v.camera && { camera: v.camera.matrix, angle: v.camera.angle }), helpers: v.helpers }); },
    changed: files => link.changed(files),
    get on() { return on; }, get shown() { return !on || drew; }, get waiting() { return drew ? link.waiting : ['the page of the pictures']; }, get rests() { return link.rests; }, again: link.again,
    // The next visit may stand already: then the page is its own.
    stop() { clearTimeout(off); link.stop(); if (sheets.get(who) === sheet) sheets.delete(who); if (hearing.get(who) === mine) { hearing.delete(who); if (on) window.ix.studio(who, false); } on = false; },
  };
}
