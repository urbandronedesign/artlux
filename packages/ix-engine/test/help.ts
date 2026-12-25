// A false engine and a clock moved by hand: 10 minutes of deaths and restarts take a millisecond.
import type { Child, Clock, EngineEvent } from '../src/index.ts';

export class Hand implements Clock {
  t = 0; private jobs: { at: number; f: () => void }[] = [];
  now = () => this.t;
  after = (ms: number, f: () => void) => { const j = { at: this.t + ms, f }; this.jobs.push(j); return () => { this.jobs = this.jobs.filter(x => x !== j); }; };
  get waiting() { return this.jobs.length; }
  go(ms: number, each?: () => void) {
    for (const end = this.t + ms; ;) {
      const next = this.jobs.filter(j => j.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) { this.t = end; return; }
      this.t = Math.max(this.t, next.at); this.jobs = this.jobs.filter(j => j !== next); next.f(); each?.();
    }
  }
  /** The PC slept: time jumps, and what was due comes all at once. */
  sleep(ms: number) { this.t += ms; }
}

type Msg = Record<string, any>;
export class Fake implements Child {
  static pids = 100;
  pid: number | undefined = ++Fake.pids; heard: Msg[] = []; ended = false; dead = false; kills = 0;
  /** How it behaves. */
  answers = true; draws = true; diesWhenKilled = true; quits = true;
  private out: (d: Buffer) => void = () => {}; private err: (d: Buffer) => void = () => {}; private onExit: (c: number | null, s: string | null) => void = () => {}; private onError: (e: Error) => void = () => {};
  stdin = {
    writableLength: 0, on: () => {}, end: () => { this.ended = true; },
    write: (l: string) => {
      if (!l.endsWith('\n') || l.indexOf('\n') !== l.length - 1) throw new Error('one line for each message');
      if (this.dead) throw new Error('EPIPE');
      const m = JSON.parse(l) as Msg; this.heard.push(m);
      if (m.quit && this.quits) this.exit(0);
      else if (m.ping && this.answers) this.say({ type: 'pong', n: m.ping });
      else if (m.type === 'doc') this.say({ type: 'owns', rev: m.doc.rev, owns: true, why: '' });
      else if (m.type === 'tick' && this.draws) this.say({ type: 'sent', n: this.of('tick').length, d: 1, pps: 44, u: 2 });
    },
  };
  stdout = { on: (_: 'data', f: (d: Buffer) => void) => { this.out = f; } };
  stderr = { on: (_: 'data', f: (d: Buffer) => void) => { this.err = f; } };
  on(e: 'exit' | 'error', f: any) { if (e === 'exit') this.onExit = f; else this.onError = f; }
  kill() { this.kills++; if (this.diesWhenKilled) this.exit(null, 'SIGTERM'); }
  exit(code: number | null, signal: string | null = null) { if (!this.dead) { this.dead = true; this.onExit(code, signal); } }
  fail(code: string) { this.pid = undefined; this.dead = true; this.onError(Object.assign(new Error(code), { code })); }
  /** In small pieces, as a pipe may give it. */
  say(m: Msg) { const b = Buffer.from(JSON.stringify(m) + '\n'); for (let i = 0; i < b.length; i += 7) this.out(b.subarray(i, i + 7)); }
  print(l: string) { this.err(Buffer.from(l + '\r\n')); }
  hello() { this.say({ type: 'hello', adapter: 'Fàke', pid: this.pid }); }
  of(type: string) { return this.heard.filter(m => m.type === type); }
}
export const stage = () => {
  const clock = new Hand(), made: Fake[] = [], events: EngineEvent[] = [];
  const next: { with: (f: Fake) => void } = { with: () => {} };
  return { clock, made, events, next, now: () => made.at(-1)!, alive: () => made.filter(f => !f.dead).length, texts: (k: EngineEvent['kind']) => events.filter(e => e.kind === k).map(e => e.text),
    options: { path: 'engine.exe', clock, on: (e: EngineEvent) => { events.push(e); }, spawn: () => { const f = new Fake(); made.push(f); next.with(f); return f; } } };
};
