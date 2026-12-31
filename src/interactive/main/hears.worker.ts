// Hears the tracking program of a LiDAR over OSC and UDP, in a process of its own: a flood can slow down this one, not the picture. main/hears.ts starts it and watches it.
// It only listens: nothing here ever puts a packet on the network. Whatever comes in has a size, a rate and a shape, and nothing in it is trusted.
import { execFile } from 'node:child_process';
import { createSocket } from 'node:dgram';
import type { Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { createHands } from './hands.ts';
import { createPlayer, takeFrame } from './take-play.ts';
import { decodePacket, ingest, isTrackingAddress, newBlobStore } from './osc.js';
import type { OscMessage, TakeFrame } from './osc.js';
import type { TrackingSnapshot } from '@artlux/ix-puck';
import type { HandsAt, HearsArea, HearsMessage, HearsNow, HearsPlace } from '../preload/hears.ts';

/** Bytes of a packet; bundles in bundles; messages in a second; surfaces; places on each; letters of the name of a surface. */
export const MOST = { size: 8192, depth: 4, second: 60_000, surfaces: 16, slots: 256, name: 64, /** Of the list of what arrives, and of an address in it. */ lines: 200, letters: 100 };
/** So many dots of a surface go to the window at most: a hundred people. More would cost it time that the picture needs. */
const MOST_DOTS = 200;
/** The window hears the newest dots at most so often, and at least this often while somebody sends. */
const SEND_MS = 16, ALIVE_MS = 250;
// Farther from the middle than one and a half times the half size is no dot of this floor. A size not yet said judges nothing.
const onFloor = (s: { scaleX: number; scaleY: number }, d: { id: number; tx: number; ty: number; updatedAt: number }, now: number) => d.id !== 0 && now - d.updatedAt <= SILENT_MS && !(s.scaleX && Math.abs(d.tx) > s.scaleX * 0.75) && !(s.scaleY && Math.abs(d.ty) > s.scaleY * 0.75);
/** After this long without a message nobody is there (as ArtLux Show), and a dot that nobody repeats is gone. A surface that says nothing for much longer is forgotten: another one may then take its place. */
const SILENT_MS = 1200, FORGET_MS = 10_000;

/** What came in: counted, checked, kept. No socket and no clock here, so that a test can play both. */
export function createGate(from?: string) {
  const store = newBlobStore(), last = new Map<string, number>();
  let since = -Infinity, many = 0, rate = 0, dropped = 0, heard = -Infinity, news = 0;
  const second = (now: number) => { if (now - since >= 1000) { rate = now - since < 2000 ? many : 0; since = now; many = 0; } };
  /** What arrives, by address, while somebody looks at it: also what is no good for a floor, which is what one looks for when nothing is heard. Null: nobody looks. */
  let list: Map<string, { value: string; n: number; rate: number }> | null = null, listed = -Infinity;
  const note = (address: string, v: unknown) => {
    const key = address.slice(0, MOST.letters);
    let e = list!.get(key);
    if (!e) { if (list!.size >= MOST.lines) return; list!.set(key, e = { value: '', n: 0, rate: 0 }); }
    e.value = typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : String(v ?? '').slice(0, 40); e.n++;
  };
  return {
    take(b: Buffer, sender: string, now: number): void {
      // Before anything is read: what another address says costs nothing.
      if (from !== undefined && sender !== from) return;
      if (b.length > MOST.size) return;
      second(now);
      // Far too much is not even read: each packet of it counts as one.
      if (many >= MOST.second) { dropped++; return; }
      const l: OscMessage[] = []; decodePacket(b, l, { depth: MOST.depth, messages: MOST.size });
      for (const { address, args } of l) {
        if (many >= MOST.second) { dropped++; continue; }
        many++;
        const v = args[0];
        if (list) note(address, v);
        if (typeof v !== 'number' || !Number.isFinite(v) || address.length > MOST.name + 40 || !isTrackingAddress(address)) continue;
        const [, name = '', what] = address.split('/');
        if (name.length > MOST.name || (what!.toLowerCase() === 'specs' && !(v >= 0.1 && v <= 100))) continue;
        ingest(store, address, v, now, MOST);
        if (store.has(name)) { last.set(name, now); heard = now; news++; }
      }
    },
    /** Somebody looks at what arrives, or no longer: then it begins anew. */
    listing(on: boolean): void { if (on !== !!list) { list = on ? new Map() : null; listed = -Infinity; } },
    /** By address, with what each had last and how often in the last whole second. */
    messages(now: number): HearsMessage[] {
      if (!list) return [];
      if (listed === -Infinity) listed = now; else if (now - listed >= 1000) { for (const e of list.values()) { e.rate = Math.round(e.n * 1000 / (now - listed)); e.n = 0; } listed = now; }
      return [...list].map(([address, e]) => ({ address, value: e.value, perSecond: e.rate })).sort((a, b) => a.address < b.address ? -1 : 1);
    },
    /** When a surface last said something. */
    heard: (surface: string) => last.get(surface),
    /** Counts up with each message that is kept. */
    get news() { return news; },
    /** The dots as they are now, for the window. Null: nobody sends. */
    dots(now: number): TrackingSnapshot | null {
      if (!(now - heard <= SILENT_MS)) return null;
      return { surfaces: [...store.values()].filter(s => s.scaleX > 0 && s.scaleY > 0).map(s => {
        const blobs: TrackingSnapshot['surfaces'][number]['blobs'] = [];
        for (const d of s.blobs.values()) { if (blobs.length >= MOST_DOTS) break; if (onFloor(s, d, now)) blobs.push({ slot: d.slot, id: d.id, tx: d.tx, ty: d.ty, u: d.u, v: d.v, updatedAt: d.updatedAt }); }
        return { surface: s.surface, scaleX: s.scaleX, scaleY: s.scaleY, blobs };
      }) };
    },
    now(now: number): { there: boolean; perSecond: number; dropped: number; surfaces: HearsArea[] } {
      second(now);
      const surfaces: HearsArea[] = [];
      for (const [name, s] of store) {
        if (now - last.get(name)! > FORGET_MS) { store.delete(name); last.delete(name); continue; }
        let dots = 0;
        for (const d of s.blobs.values()) if (onFloor(s, d, now)) dots++;
        surfaces.push({ surface: name, width: s.scaleX, height: s.scaleY, dots });
      }
      return { there: now - heard <= SILENT_MS, perSecond: rate, dropped, surfaces };
    },
  };
}

export interface EarOptions {
  place: HearsPlace;
  /** Try the port on all cards also for *this PC only*. Off: on Windows the try may bring up the question of the firewall. A day with the sensor may change it. */
  probeThisPc?: boolean;
  /** All cards, for that try. For a test, which opens nothing to the network. */ wide?: string;
  /** For a test: the network cards in the place of those of this PC. */ cards?: Record<string, string>;
  /** For a test. */ ms?: { again?: number; tell?: number; send?: number; watch?: number; list?: number };
}
const ownCards = (): Record<string, string> => Object.fromEntries(Object.entries(networkInterfaces()).flatMap(([name, l]) => { const a = l?.find(x => x.family === 'IPv4'); return a ? [[name, a.address]] : []; }));
type Fault = Pick<HearsNow, 'is' | 'why'>;
export const takenWords = (port: number) => `Another program on this PC already listens on port ${port}. Close it there, or let the sensor send to another port.`;
const faultOf = (e: unknown, port: number): Fault => {
  const c = (e as NodeJS.ErrnoException).code;
  return c === 'EADDRINUSE' ? { is: 'taken', why: takenWords(port) } : { is: 'wrong', why: c === 'EACCES' ? `This PC does not let the app use port ${port}: choose another one.` : `Port ${port} cannot be opened (${c ?? String(e)}).` };
};
/** Bound for a moment and closed again, without sharing. Null: it was free. */
const tryPort = (address: string, port: number) => new Promise<unknown>(done => {
  const s = createSocket('udp4');
  s.once('error', e => { s.close(); done(e); });
  s.bind({ port, address, exclusive: true }, () => s.close(() => done(null)));
});

/** The programs that hold a UDP port, from what `netstat -ano` of Windows says. Its words are in the language of the PC: only address, port and number of the program are read. Null: it is not such a list. */
export function udpHolders(text: string): { address: string; port: number; pid: number }[] | null {
  const l = [...text.matchAll(/^\s*UDP\s+(\[[^\]\r\n]*\]|[\d.]+):(\d+)\s+\*:\*\s+(\d+)\s*$/gm)].map(m => ({ address: m[1]!, port: Number(m[2]), pid: Number(m[3]) }));
  return l.length ? l : null;
}
const LOOK_MS = 2000, WATCH_MS = 10_000;
/** Whether another program holds this port on this address or on all cards. Looked up, never bound: Windows lets a second program bind one card beside one that holds all of them,
 *  and then gives it the packets without a word to the first (ArtLux Show on this PC would go deaf). Null: it cannot be told. */
export type Held = (address: string, port: number) => Promise<boolean | null>;
const netstat = (proto: 'UDP' | 'UDPv6') => new Promise<string | null>(done => {
  execFile(`${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\netstat.exe`, ['-ano', '-p', proto], { timeout: LOOK_MS, windowsHide: true, maxBuffer: 4e6, encoding: 'latin1' }, (e, out) => done(e ? null : out));
});
// Other systems refuse the bind themselves.
const heldHere: Held | undefined = process.platform !== 'win32' ? undefined : async (address, port) => {
  const [four, six] = await Promise.all([netstat('UDP'), netstat('UDPv6')]), l = four === null ? null : udpHolders(four);
  if (!l) return null;
  return [...l, ...udpHolders(six ?? '') ?? []].some(h => h.port === port && h.pid !== process.pid && [address, '0.0.0.0', '[::]'].includes(h.address));
};

/** The socket: opened on one address, never shared, tried again when it does not work. */
export function createEar(o: EarOptions, tell: (now: HearsNow) => void, cards: () => Record<string, string> = () => o.cards ?? ownCards(), clock: () => number = () => performance.now(), give?: (snap: TrackingSnapshot | null, hands?: HandsAt[]) => void, held: Held | undefined = heldHere) {
  const { port, card, from } = o.place, again = o.ms?.again ?? 5000, gate = createGate(from);
  let socket: Socket | null = null, fault: Fault | null = null, host: string | undefined, later: ReturnType<typeof setTimeout> | undefined, over = false, said = '';
  const addressNow = () => (card === null ? '127.0.0.1' : cards()[card]);
  const close = () => new Promise<void>(done => { const s = socket; socket = null; if (!s) return done(); try { s.close(() => done()); } catch { done(); } });
  const fail = (f: Fault) => { fault = f; clearTimeout(later); if (!over) later = setTimeout(() => void open(), again); };
  let blind = false, looking = false;
  /** Null from the look: it goes on as if nobody held it, and says so once. */
  const another = async (address: string) => {
    if (!held || !port) return false;
    const is = await held(address, port).catch(() => null);
    if (is === null && !blind) { blind = true; console.error(`[sensors] it cannot be told whether another program holds port ${port}`); }
    return is === true;
  };
  /** A take stands in for the sensor: the port is closed meanwhile. */
  let player: ReturnType<typeof createPlayer> | null = null;
  const open = async (): Promise<void> => {
    if (over || player) return;
    host = addressNow();
    if (host === undefined) return fail({ is: 'wrong', why: `The network card "${card}" is not there.` });
    // Another program on all cards would go silent without a word if one card were opened beside it: on Windows that is looked up, and nothing is bound for it.
    const busy = await another(host); if (over || player) return; if (busy) return fail({ is: 'taken', why: takenWords(port) });
    // With a card, and where it is asked for, the port is tried on all cards too.
    if (card !== null || o.probeThisPc) { const no = await tryPort(o.wide ?? '0.0.0.0', port); if (over || player) return; if (no) return fail(faultOf(no, port)); }
    // Room for a moment in which this process is busy: thirty people are 600 packets in a frame.
    const s = socket = createSocket({ type: 'udp4', recvBufferSize: 1 << 21 });
    s.on('message', (b, r) => gate.take(b, r.address, clock()));
    s.on('error', e => { if (socket !== s) return; void close(); fail(faultOf(e, port)); });
    s.bind({ port, address: host, exclusive: true }, () => { fault = null; });
  };
  // A card that is pulled out, or gets another address, leaves the socket open and deaf.
  const watch = setInterval(() => { if (socket && card !== null && addressNow() !== host) void close().then(open); }, again);
  // The other program may come later: looked for at a slow pace, and then the port is given up to it.
  const giveWay = held && setInterval(() => {
    const s = socket; if (!s || host === undefined || looking) return;
    looking = true;
    void another(host).then(busy => { looking = false; if (busy && socket === s && !over) { void close(); fail({ is: 'taken', why: takenWords(port) }); } });
  }, o.ms?.watch ?? WATCH_MS);
  /** Of the take that plays, in the words of the gate. */
  const played = (p: NonNullable<typeof player>): HearsNow => ({ is: 'there', why: null, perSecond: 0, dropped: 0, play: Math.round(p.at(clock()) * 10) / 10,
    surfaces: (p.snap?.surfaces ?? []).map(s => ({ surface: s.surface, width: s.scaleX, height: s.scaleY, dots: s.blobs.length })) });
  const tellNow = () => {
    // Not open and not refused yet: the port is still looked up.
    if (!player && !socket && !fault) return;
    const g = gate.now(clock()), now: HearsNow = player ? played(player) : { is: fault?.is ?? (g.there ? 'there' : 'waits'), why: fault?.why ?? null, perSecond: g.perSecond, dropped: g.dropped, surfaces: g.surfaces };
    const text = JSON.stringify(now); if (text !== said) { said = text; tell(now); }
  };
  const telling = setInterval(tellNow, o.ms?.tell ?? 250);
  // Only the newest, and the next one when the last has arrived: a slow window never has a line of them.
  let waits = false, sent = 0, sentAt = -Infinity, there = false;
  // The hands are looked for at every turn, also while the window has not taken the last word.
  const hands = createHands();
  /** While a take is recorded: where its images go, and the news of the last one. */
  let recording: { since: number; news: number | null; out: (f: TakeFrame) => void } | null = null;
  const sending = setInterval(() => {
    const t = clock();
    player?.step(t);
    // A take stands in the place of the gate: hands, tracker, areas and edges are those of the live sensor. Its news count below zero, so that no two are alike.
    const news = player ? -1 - player.news : gate.news, snap = player ? player.snap : gate.dots(t);
    // An image for each news, and one when all have gone: before any tracking.
    if (recording && !player && recording.news !== (snap ? news : null)) { recording.news = snap ? news : null; recording.out(takeFrame(snap, gate.heard, Date.now() - recording.since, t)); }
    if (!give) return;
    hands.step(t, snap, player ? player.heard : gate.heard);
    if (waits || !hands.waits && news === sent && t - sentAt < ALIVE_MS) return;
    if (!snap && !there && !hands.waits) return;
    // That it is there comes before its first dots: a window that still hears "waits" takes the hands away again, and one that holds still is not told twice.
    if (snap && !there) tellNow();
    there = !!snap; sent = news; sentAt = t; waits = true; give(snap, hands.waits ? hands.take() : undefined);
  }, o.ms?.send ?? SEND_MS);
  /** The list for the page, five times a second while it is looked at. */
  let listing: ReturnType<typeof setInterval> | undefined;
  void open();
  return {
    messages(give: ((l: HearsMessage[]) => void) | null) { clearInterval(listing); listing = undefined; gate.listing(!!give); if (give) listing = setInterval(() => give(gate.messages(clock())), o.ms?.list ?? 200); },
    /** The window has the last dots. */
    got() { waits = false; },
    /** These images instead of the sensor, over and over; null: the sensor again. */
    play(frames: TakeFrame[] | null) {
      if (frames) { player = createPlayer(frames, clock()); clearTimeout(later); fault = null; void close(); }
      else if (player) { player = null; void open(); }
    },
    seek(seconds: number) { player?.seek(seconds, clock()); },
    /** `since` (the clock of the wall): the images of the sensor are given to `out` from now on. Null: no longer. */
    record(since: number | null, out: (f: TakeFrame) => void) { recording = since === null ? null : { since, news: -Infinity, out }; },
    /** A new window asks: it knows of no hand. */
    again() { hands.again(); },
    stop(): Promise<void> { over = true; clearTimeout(later); clearInterval(watch); clearInterval(giveWay); clearInterval(listing); clearInterval(telling); clearInterval(sending); return close(); },
  };
}

// Only as the process of the app: a test takes the parts above.
const parent = process.parentPort as typeof process.parentPort | undefined;
if (parent) {
  const ear = createEar(JSON.parse(process.argv[2]!) as EarOptions, now => parent.postMessage({ now }), undefined, undefined, (snap, hands) => parent.postMessage({ snap, ...(hands && { hands }) }));
  setInterval(() => parent.postMessage({ alive: true }), 1000);
  parent.on('message', ({ data }) => { const d = data as { end?: boolean; got?: boolean; list?: boolean; again?: boolean; play?: TakeFrame[] | null; seek?: number; rec?: number | null };
    if (d.play !== undefined) ear.play(d.play); if (d.seek !== undefined) ear.seek(d.seek); if (d.rec !== undefined) ear.record(d.rec, frame => parent.postMessage({ frame }));
    if (d.list !== undefined) ear.messages(d.list ? messages => parent.postMessage({ messages }) : null); if (d.again) ear.again(); if (d.got) ear.got(); if (d.end) void ear.stop().then(() => process.exit(0)); });
}
