// Plays a project with hands: image after image, a press on a page of the puck, a touch on something drawn.
import type { Folders, Id, PeopleFacts, Project, Tables, Value } from '@artlux/ix-contracts';
import type { Hand } from '@artlux/ix-contracts';
import { playFrame, startPlay, TEST_TABLE, testFeet } from '@artlux/ix-play';
import type { Played } from '@artlux/ix-play';

export class Player {
  now: Played; readonly project: Project; t = 0; puck: number | null; angle = 0; /** Who is on the floor, for the node People. */ people?: PeopleFacts; hands: Hand[] = []; /** A finger on the table, mm from its corner. */ down: { x: number; y: number } | null = null; /** More fingers, in units of a picture on the table. */ fingers: { id: number; x: number; y: number }[] = []; readonly said = new Set<string>(); step: number; readonly films: Record<string, number>; readonly files: { tables?: Tables; folders?: Folders };
  constructor(project: Project, { puck = false, step = 1000 / 30, films = {} as Record<string, number>, ...files }: { puck?: boolean; step?: number; films?: Record<string, number>; tables?: Tables; folders?: Folders } = {}) { this.films = films; this.files = files; this.project = project; this.puck = puck ? 1 : null; this.step = step; this.now = startPlay(project, 0, { table: TEST_TABLE, films, ...files }); this.hear(); }
  private hear(): void { for (const x of this.now.out.problems) this.said.add(x.text); }
  /** `ms` more. */
  go(ms: number): this {
    for (const end = this.t + ms; this.t < end - 0.01;) {
      this.t = Math.min(end, this.t + this.step);
      this.now = playFrame(this.now.play, { t: this.t, touch: [...(this.puck ? testFeet(1, 830, 465, this.angle) : []), ...(this.down ? [{ id: 77, ...this.down }] : []), ...this.fingers.map(f => ({ id: f.id, x: 830 + f.x * 0.93, y: 465 + f.y * 0.93 }))], hands: this.hands.splice(0), films: this.films, ...(this.people && { people: this.people }), ...this.files });
      this.hear();
    }
    return this;
  }
  /** The run of a part, the newest one. `node`: the one this node stands for. */
  run(part: string, node?: Id): number {
    const r = Object.values(this.now.out.visit.runs).filter(r => r.part === part && (node === undefined || r.node === node)).sort((a, b) => b.id - a.id)[0];
    if (!r) throw new Error(`${part} does not run now. ${Object.values(this.now.out.visit.runs).map(r => r.part).join(', ')}`);
    return r.id;
  }
  press(node: Id, pin = 'Pressed', part = 'puck:menu'): this { this.hands.push({ t: this.t, kind: 'press', run: this.run(part), node, pin }); return this; }
  /** `of`: the node this copy of the part stands for. */
  tap(part: string, which = 0, of?: Id): this { const run = this.run(part, of); this.hands.push({ t: this.t, kind: 'gave', run, node: 'touch', values: { Which: which } }, { t: this.t, kind: 'press', run, node: 'touch', pin: 'Tapped' }); return this; }
  /** What the page that draws says of a finger on the Touchable of this part: `x` in units, from the middle. Null: it was lost. */
  finger(part: string, kind: 'down' | 'move' | 'up' | 'lost', x = 0, tapped = false): this {
    const run = this.run(part), at: Record<string, Value> = kind === 'lost' ? {} : { At: { x, y: 0 } };
    this.hands.push({ t: this.t, kind: 'gave', run, node: 'touch', values: { ...(kind === 'down' && { Which: 0, Down: true }), ...at, ...((kind === 'up' || kind === 'lost') && { Down: false }) } }); if (tapped) this.hands.push({ t: this.t, kind: 'press', run, node: 'touch', pin: 'Tapped' });
    return this;
  }
  of(node: Id, run = 0): Record<string, Value> { const v = this.now.out.values[`${run}/${node}`]; if (!v) throw new Error(`${node} is not there`); return v; }
  /** The name of the state an Automata on the first page is in. */
  get state(): Value { return this.of('logic').State!; }
}
