// The door for sensors: starts the process that hears them (hears.worker.ts) when somebody needs it, closes it and its port when nobody does, and starts it again when it ends or hangs. No Electron here: a test runs it as it is.
import type { EarOptions } from './hears.worker.ts';
import type { HearsNow, HearsPlace } from '../preload/hears.ts';

/** A `utilityProcess`, as far as it is used here. */
export interface HearsProcess { readonly pid?: number; postMessage(m: unknown): void; on(event: 'message', f: (m: unknown) => void): unknown; on(event: 'exit', f: (code: number) => void): unknown; kill(): unknown }
export interface HearsOptions extends Omit<EarOptions, 'place'> {
  /** Asked at every look: another place opens another door. */ place: () => HearsPlace;
  /** The ports on which devices of the room listen already (talk.ts). */ devices: () => { port: number; name: string }[];
  start: (arg: string) => HearsProcess;
  tell: (now: HearsNow) => void; log?: (text: string) => void;
  /** For a test. */ wait?: { look?: number; hung?: number; again?: number[] };
}
const HUNG_MS = 5000, LOOK_MS = 1000, AGAIN = [1000, 2000, 5000], /** One that ran this long begins again with a short wait. */ GOOD_MS = 30_000, END_MS = 1000;
const still = (is: HearsNow['is'], why: string | null = null): HearsNow => ({ is, why, perSecond: 0, dropped: 0, surfaces: [] });

export function createHears(o: HearsOptions) {
  interface One { p: HearsProcess; place: string; born: number; heard: number; gone: Promise<void> }
  let wanted = false, over = false, one: One | null = null, closing: Promise<void> | null = null, tries = 0, looks: ReturnType<typeof setInterval> | undefined, later: ReturnType<typeof setTimeout> | undefined, now = still('off'), said = JSON.stringify(now);
  const say = (n: HearsNow) => { const t = JSON.stringify(n); now = n; if (t !== said) { said = t; o.tell(n); } };
  const stopRetry = () => { clearTimeout(later); later = undefined; };

  /** It ended by itself, or it does not answer. */
  const lost = (x: One, why: string) => {
    if (one !== x) return;
    one = null; o.log?.(why);
    if (Date.now() - x.born > GOOD_MS) tries = 0;
    say(still('waits'));
    const steps = o.wait?.again ?? AGAIN;
    later = setTimeout(() => { later = undefined; follow(); }, steps[Math.min(tries++, steps.length - 1)]);
  };
  const begin = (place: HearsPlace) => {
    const arg: EarOptions = { place, probeThisPc: o.probeThisPc, wide: o.wide, cards: o.cards, ms: o.ms };
    let p: HearsProcess;
    say(still('waits'));
    try { p = o.start(JSON.stringify(arg)); } catch (e) { const x = { born: Date.now() } as One; one = x; return lost(x, `it cannot be started: ${String(e)}`); }
    let ended!: () => void;
    const x: One = one = { p, place: JSON.stringify(place), born: Date.now(), heard: Date.now(), gone: new Promise<void>(r => { ended = r; }) };
    p.on('message', m => { x.heard = Date.now(); const n = (m as { now?: HearsNow }).now; if (n && one === x) say(n); });
    p.on('exit', code => { ended(); lost(x, `it ended (${code})`); });
  };
  /** On purpose. Its port is free when its process is gone. */
  const end = () => {
    const x = one; if (!x) return;
    one = null; x.p.postMessage({ end: true });
    const late = setTimeout(() => x.p.kill(), END_MS);
    const c: Promise<void> = closing = Promise.race([x.gone, new Promise<void>(r => setTimeout(r, 2 * END_MS).unref())]).then(() => { clearTimeout(late); if (closing === c) { closing = null; follow(); } });
  };
  const follow = () => {
    if (!wanted || over) return;
    const place = o.place(), held = o.devices().find(d => d.port === place.port);
    if (held) { end(); stopRetry(); say(still('taken', `The device "${held.name}" of the room already listens on port ${place.port}. Give it another port, or let the sensor send to another one.`)); return; }
    if (one && one.place !== JSON.stringify(place)) end();
    else if (one) { if (Date.now() - one.heard > (o.wait?.hung ?? HUNG_MS)) { const x = one; x.p.kill(); lost(x, 'it does not answer'); } return; }
    if (!closing && !later) begin(place);
  };
  const me = {
    /** Somebody needs it, or nobody does any more. Done when what was to close is closed. */
    need(on: boolean): Promise<void> {
      if (over) return Promise.resolve();
      if (on !== wanted) {
        wanted = on;
        if (on) { looks = setInterval(follow, o.wait?.look ?? LOOK_MS); follow(); }
        else { clearInterval(looks); stopRetry(); tries = 0; end(); say(still('off')); }
      }
      return closing ?? Promise.resolve();
    },
    now: (): HearsNow => now,
    /** For the tests. */ pid: () => one?.p.pid,
    stop(): Promise<void> { const done = me.need(false); over = true; return done; },
  };
  return me;
}
