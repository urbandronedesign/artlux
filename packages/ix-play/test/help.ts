// A table with real feet and fingers, and a player that keeps what was said.
import assert from 'node:assert/strict';
import type { Hand, LogLine, PlayOut, Project, PuckId, PuckShape, Run, TableSettings, TouchFrame, Visit } from '@artlux/ix-contracts';
import { changeProject, playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import type { Play } from '../src/index.ts';

export type P = TouchFrame['points'][number];
export const SHAPES: Record<PuckId, PuckShape> = { 1: { puck: 1, feet: [{ x: -18.3, y: -6.7 }, { x: 15.7, y: -6.7 }, { x: 2.6, y: 13.41 }], tolerance: 2 }, 2: { puck: 2, feet: [{ x: -25.17, y: -6.37 }, { x: 19.83, y: -6.37 }, { x: 5.33, y: 12.75 }], tolerance: 2 }, 3: { puck: 3, feet: [{ x: -27.74, y: 8.45 }, { x: 26.26, y: 8.45 }, { x: 4.9, y: -25.37 }], tolerance: 2 } };
/** Not a multiple of any frame here: 30 and 60 images per second must see it end in the same image. */
export const TABLE: TableSettings = { pucks: [SHAPES[1], SHAPES[2]], keepMs: 990, maxFingers: 4 };
/** Of a project that knows three pucks: two of them play at once. */
export const TABLE_OF_THREE: TableSettings = { ...TABLE, pucks: [SHAPES[1], SHAPES[2], SHAPES[3]], atOnce: 2 };
/** The three feet, built without the code under test (as in the tests of ix-table). */
export function feet(puck: PuckId, x: number, y: number, angle = 0, id = puck * 100): P[] {
  const r = angle * Math.PI / 180;
  return SHAPES[puck].feet.map((f, i) => ({ id: id + i, x: x + f.x * Math.cos(r) - f.y * Math.sin(r), y: y + f.x * Math.sin(r) + f.y * Math.cos(r) }));
}
export const rng = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export function freeze<T>(v: T): T { if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) freeze(x); } return v; }
export const runOf = (v: Visit, part: string, puck?: PuckId): Run | undefined => Object.values(v.runs).find(r => r.part === part && (puck === undefined || r.puck === puck));

export class Stage {
  play: Play; out: PlayOut; log: LogLine[]; t: number; touch: P[] = []; hands: Hand[] = [];
  constructor(project: Project, t = 0, table: TableSettings = TABLE) { const r = startPlay(freeze(project), t, { table }); this.play = r.play; this.out = r.out; this.log = [...r.out.log]; this.t = t; }
  /** One image. What goes in is frozen: nobody may change it. */
  frame(dt = 1000 / 60): this { this.t += dt; const r = playFrame(freeze(this.play), freeze({ t: this.t, touch: this.touch, hands: this.hands })); this.hands = []; this.play = r.play; this.out = r.out; this.log.push(...r.out.log); return this; }
  wait(ms: number, dt = 1000 / 60): this { for (const end = this.t + ms; this.t < end - 1e-6;) this.frame(Math.min(dt, end - this.t)); return this; }
  press(part: string, node: string, puck?: PuckId, t = this.t): this { const r = runOf(this.play.visit, part, puck); assert.ok(r, `${part} is not running`); this.hands.push({ t, kind: 'press', run: r.id, node, pin: 'Pressed' }); return this; }
  turn(value: number, t = this.t): this { this.hands.push({ t, kind: 'turn', channel: 'hour', value, puck: 1 }); return this; }
  edit(p: Project): this { this.play = changeProject(this.play, freeze(p)); return this; }
  restore(project = this.play.project, table: TableSettings = TABLE): this { const r = restorePlay(project, json(savePlay(this.play)), { table }); assert.ok(r.ok, r.ok ? '' : r.reason); this.play = r.play; return this; }
  at(key = '0/logic') { return this.play.visit.machines[key]?.at; }
  said(kind: LogLine['kind'], re = /./) { return this.log.filter(l => l.kind === kind && re.test(l.text)); }
  layers(id: string) { return this.out.room.screens[id]!.map(l => [l.key, l.picture.kind === 'film' ? l.picture.file : l.picture.kind, l.opacity]); }
}
export const strip = (o: PlayOut) => o.room.strips.strip!;
