// Hears the tracking program of a LiDAR over OSC and UDP, in a process of its own: a flood can slow down this one, not the picture. main/hears.ts starts it and watches it.
// It only listens: nothing here ever puts a packet on the network. Whatever comes in has a size, a rate and a shape, and nothing in it is trusted.
import { createSocket } from 'node:dgram';
import type { Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { decodePacket, ingest, isTrackingAddress, newBlobStore } from './osc.js';
import type { OscMessage } from './osc.js';
import type { HearsArea, HearsNow, HearsPlace } from '../preload/hears.ts';

/** Bytes of a packet; bundles in bundles; messages in a second; surfaces; places on each; letters of the name of a surface. */
export const MOST = { size: 8192, depth: 4, second: 60_000, surfaces: 16, slots: 256, name: 64 };
/** After this long without a message nobody is there (as ArtLux Show), and a dot that nobody repeats is gone. A surface that says nothing for much longer is forgotten: another one may then take its place. */
const SILENT_MS = 1200, FORGET_MS = 10_000;

/** What came in: counted, checked, kept. No socket and no clock here, so that a test can play both. */
export function createGate(from?: string) {
  const store = newBlobStore(), last = new Map<string, number>();
  let since = -Infinity, many = 0, rate = 0, dropped = 0, heard = -Infinity;
  const second = (now: number) => { if (now - since >= 1000) { rate = now - since < 2000 ? many : 0; since = now; many = 0; } };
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
        if (typeof v !== 'number' || !Number.isFinite(v) || address.length > MOST.name + 40 || !isTrackingAddress(address)) continue;
        const [, name = '', what] = address.split('/');
        if (name.length > MOST.name || (what!.toLowerCase() === 'specs' && !(v >= 0.1 && v <= 100))) continue;
        ingest(store, address, v, now, MOST);
        if (store.has(name)) { last.set(name, now); heard = now; }
      }
    },
    now(now: number): { there: boolean; perSecond: number; dropped: number; surfaces: HearsArea[] } {
      second(now);
      const surfaces: HearsArea[] = [];
      for (const [name, s] of store) {
        if (now - last.get(name)! > FORGET_MS) { store.delete(name); last.delete(name); continue; }
        let dots = 0;
        // Farther from the middle than one and a half times the half size is no dot of this floor. A size not yet said judges nothing.
        for (const d of s.blobs.values()) if (d.id !== 0 && now - d.updatedAt <= SILENT_MS && !(s.scaleX && Math.abs(d.tx) > s.scaleX * 0.75) && !(s.scaleY && Math.abs(d.ty) > s.scaleY * 0.75)) dots++;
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
  /** For a test. */ ms?: { again?: number; tell?: number };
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

/** The socket: opened on one address, never shared, tried again when it does not work. */
export function createEar(o: EarOptions, tell: (now: HearsNow) => void, cards: () => Record<string, string> = () => o.cards ?? ownCards(), clock: () => number = () => performance.now()) {
  const { port, card, from } = o.place, again = o.ms?.again ?? 5000, gate = createGate(from);
  let socket: Socket | null = null, fault: Fault | null = null, host: string | undefined, later: ReturnType<typeof setTimeout> | undefined, over = false, said = '';
  const addressNow = () => (card === null ? '127.0.0.1' : cards()[card]);
  const close = () => new Promise<void>(done => { const s = socket; socket = null; if (!s) return done(); try { s.close(() => done()); } catch { done(); } });
  const fail = (f: Fault) => { fault = f; clearTimeout(later); if (!over) later = setTimeout(() => void open(), again); };
  const open = async (): Promise<void> => {
    if (over) return;
    host = addressNow();
    if (host === undefined) return fail({ is: 'wrong', why: `The network card "${card}" is not there.` });
    // Another program on all cards would go silent without a word if one card were opened beside it, so the port is tried there first.
    if (card !== null || o.probeThisPc) { const no = await tryPort(o.wide ?? '0.0.0.0', port); if (over) return; if (no) return fail(faultOf(no, port)); }
    // Room for a moment in which this process is busy: thirty people are 600 packets in a frame.
    const s = socket = createSocket({ type: 'udp4', recvBufferSize: 1 << 21 });
    s.on('message', (b, r) => gate.take(b, r.address, clock()));
    s.on('error', e => { if (socket !== s) return; void close(); fail(faultOf(e, port)); });
    s.bind({ port, address: host, exclusive: true }, () => { fault = null; });
  };
  // A card that is pulled out, or gets another address, leaves the socket open and deaf.
  const watch = setInterval(() => { if (socket && card !== null && addressNow() !== host) void close().then(open); }, again);
  const telling = setInterval(() => {
    const g = gate.now(clock()), now: HearsNow = { is: fault?.is ?? (g.there ? 'there' : 'waits'), why: fault?.why ?? null, perSecond: g.perSecond, dropped: g.dropped, surfaces: g.surfaces };
    const text = JSON.stringify(now); if (text !== said) { said = text; tell(now); }
  }, o.ms?.tell ?? 250);
  void open();
  return { stop(): Promise<void> { over = true; clearTimeout(later); clearInterval(watch); clearInterval(telling); return close(); } };
}

// Only as the process of the app: a test takes the parts above.
const parent = process.parentPort as typeof process.parentPort | undefined;
if (parent) {
  const ear = createEar(JSON.parse(process.argv[2]!) as EarOptions, now => parent.postMessage({ now }));
  setInterval(() => parent.postMessage({ alive: true }), 1000);
  parent.on('message', ({ data }) => { if ((data as { end?: boolean }).end) void ear.stop().then(() => process.exit(0)); });
}
