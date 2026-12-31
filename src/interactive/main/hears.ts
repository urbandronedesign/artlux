// The door for sensors: starts the process that hears them (hears.worker.ts) when somebody needs it, closes it and its port when nobody does, and starts it again when it ends or hangs. No Electron here: a test runs it as it is.
import type { EarOptions } from './hears.worker.ts';
import type { TakeFrame } from './osc.js';
import type { HandsAt, HearsAsk, HearsMessage, HearsNeed, HearsNow, HearsPage, HearsPlace, HearsTold, TakeState } from '../preload/hears.ts';
import type { TrackingSnapshot } from '@artlux/ix-puck';

/** A `utilityProcess`, as far as it is used here. */
export interface HearsProcess { readonly pid?: number; postMessage(m: unknown): void; on(event: 'message', f: (m: unknown) => void): unknown; on(event: 'exit', f: (code: number) => void): unknown; kill(): unknown }
export interface HearsOptions extends Omit<EarOptions, 'place'> {
  /** Asked at every look: another place opens another door. */ place: () => HearsPlace;
  /** The ports on which devices of the room listen already (talk.ts). */ devices: () => { port: number; name: string }[];
  start: (arg: string) => HearsProcess;
  tell: (now: HearsNow) => void; log?: (text: string) => void;
  /** The newest dots, and what the hands did since the last word. The next come after `got`. */ snap?: (s: TrackingSnapshot | null, hands?: HandsAt[]) => void;
  /** The list of what arrives, while it is asked for. */ messages?: (l: HearsMessage[]) => void;
  /** An image of a take that is recorded. */ frame?: (f: TakeFrame) => void;
  /** For a test. */ wait?: { look?: number; hung?: number; again?: number[] };
}
const HUNG_MS = 5000, LOOK_MS = 1000, AGAIN = [1000, 2000, 5000], /** One that ran this long begins again with a short wait. */ GOOD_MS = 30_000, END_MS = 1000;
const still = (is: HearsNow['is'], why: string | null = null): HearsNow => ({ is, why, perSecond: 0, dropped: 0, surfaces: [] });

export function createHears(o: HearsOptions) {
  interface One { p: HearsProcess; place: string; born: number; heard: number; gone: Promise<void> }
  let wanted = false, over = false, listed = false, one: One | null = null, closing: Promise<void> | null = null, tries = 0, looks: ReturnType<typeof setInterval> | undefined, later: ReturnType<typeof setTimeout> | undefined, now = still('off'), said = JSON.stringify(now);
  /** What a new process must be told too. */
  let playing: TakeFrame[] | null = null, since: number | null = null;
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
    p.on('message', m => { x.heard = Date.now(); const { now: n, snap, hands, messages, frame } = m as { now?: HearsNow; snap?: TrackingSnapshot | null; hands?: HandsAt[]; messages?: HearsMessage[]; frame?: TakeFrame }; if (one !== x) return; if (n) say(n); if (frame) o.frame?.(frame); if (snap !== undefined) o.snap?.(snap, hands); if (messages && listed) o.messages?.(messages); });
    // One that begins anew knows nothing of who looks.
    if (listed) p.postMessage({ list: true });
    if (playing) p.postMessage({ play: playing });
    if (since !== null) p.postMessage({ rec: since });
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
    // A take needs no port.
    const place = o.place(), held = playing ? undefined : o.devices().find(d => d.port === place.port);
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
    /** Whether what arrives is to be listed. */
    list(on: boolean) { if (on === listed) return; listed = on; one?.p.postMessage({ list: on }); },
    /** A take instead of the sensor (main/takes.ts), or the sensor again. */
    play(frames: TakeFrame[] | null) { playing = frames; one?.p.postMessage({ play: frames }); },
    seek(seconds: number) { one?.p.postMessage({ seek: seconds }); },
    record(at: number | null) { since = at; one?.p.postMessage({ rec: at }); },
    /** The window has the last dots. */
    got() { one?.p.postMessage({ got: true }); },
    /** The window is a new one. */
    again() { one?.p.postMessage({ again: true }); },
    /** The place may be another one now: looked at once, and not only at the next tick. */
    look() { if (wanted) follow(); },
    /** For the tests. */ pid: () => one?.p.pid,
    stop(): Promise<void> { const done = me.need(false); over = true; return done; },
  };
  return me;
}

/** Who wants the sensor, and where it is heard for them. The window says which visits have people; one door serves them: the one of the show on the screens first, then another of a show, then the studio's.
 *  Those at the same port and card hear it too. The others are told why they do not. */
export interface SensorDoorOptions extends Omit<HearsOptions, 'place' | 'tell' | 'snap' | 'messages' | 'frame'> {
  /** What records and plays takes: the visit for which the door stays open, what is said of it, the images that are recorded. */ takes?: { holds(): number | null; told(): TakeState; frame(f: TakeFrame): void };
  /** Of the project of this visit on this PC. `chosen`: somebody has said where it is heard. */ placeOf: (n: number) => { place: HearsPlace; chosen: boolean };
  /** Kept on this PC. */ setPlace?: (n: number, place: HearsPlace) => void;
  cardList?: () => HearsPage['cards'];
  give: (m: HearsTold) => void;
}
const RANK = { air: 2, stage: 1, studio: 0 } as const, NOWHERE: HearsPlace = { port: 0, card: null };
export function createSensorDoor(o: SensorDoorOptions) {
  let needs: HearsNeed[] = [], said = '', logged = '', page: { n: number; messages: HearsMessage[] | null } | null = null, cards: HearsPage['cards'] = [];
  // The page *Sensor* opens the door by itself only while no visit asks for it: it never takes it from a show.
  // A take that is recorded or played keeps the door open for its project, also with the page left; a show still comes first.
  const winner = (): HearsNeed | undefined => {
    const first = needs.filter(n => n.on).sort((a, b) => RANK[b.by] - RANK[a.by])[0], held = o.takes?.holds() ?? null;
    if (held !== null && (!first || first.by === 'studio')) return { n: held, on: true, by: 'studio' };
    return first ?? (page ? { n: page.n, on: true, by: 'studio' } : undefined);
  };
  const where = (p: HearsPlace) => `${p.card ?? ''} ${p.port} ${p.from ?? ''}`;
  const status = () => {
    const w = winner(), at = w && o.placeOf(w.n).place, chosen: Record<number, boolean> = {}, other: Record<number, string> = {};
    for (const n of page && !needs.some(x => x.n === page!.n) ? [...needs, { n: page.n, on: false, by: 'studio' as const }] : needs) {
      const is = o.placeOf(n.n); chosen[n.n] = is.chosen;
      if (at && where(is.place) !== where(at)) other[n.n] = w.by === 'studio' ? 'the sensor is heard at another port for another visit' : 'the show hears the sensor at another port: this visit does not hear it';
    }
    const m: HearsTold = { is: 'status', now: hears.now(), chosen, other, page: page && { n: page.n, place: o.placeOf(page.n).place, cards, messages: page.messages }, ...(o.takes && { take: o.takes.told() }) }, t = JSON.stringify(m);
    if (t !== said) { said = t; o.give(m); }
  };
  const hears = createHears({ ...o, place: () => { const w = winner(); return w ? o.placeOf(w.n).place : NOWHERE; },
    // Once for each change, not for each packet.
    tell: now => { const l = `${now.is} ${now.why ?? ''}`; if (l !== logged) { logged = l; o.log?.(`sensor: ${now.why ?? now.is}`); } status(); },
    snap: (snap, hands) => o.give({ is: 'dots', snap, ...(hands && { hands }) }), messages: l => { if (page?.messages) { page.messages = l; status(); } }, frame: f => o.takes?.frame(f) });
  const follow = () => { void hears.need(!!winner()); hears.list(!!page?.messages); hears.look(); status(); };
  return {
    hear(m: HearsAsk) {
      if (m.do === 'got') return hears.got();
      // A new page of the window knows nothing of the old one: nothing is wanted, and no dots are on the way to it.
      if (m.do === 'hello') { needs = []; page = null; said = ''; hears.again(); hears.got(); }
      else if (m.do === 'need') needs = m.needs;
      else if (m.do === 'place') o.setPlace?.(m.n, m.place);
      else if (m.do === 'watch') {
        page = m.n === null ? null : { n: m.n, messages: m.messages ? page?.messages ?? [] : null };
        // Looked up when somebody begins to look: a card may have come or gone.
        if (page) cards = o.cardList?.() ?? [];
      }
      follow();
    },
    /** For takes.ts: the door's own, and `changed` when who wants it or what is said of takes is another. */
    play: hears.play, seek: hears.seek, record: hears.record, changed: follow,
    pid: () => hears.pid(), stop: () => hears.stop(),
  };
}
