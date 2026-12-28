// The devices of the room, by OSC (UDP) and WebSocket. The only place where a port is opened or a message leaves. No Electron here: a test runs it as it is.
// What comes from outside is never trusted: it has a size, a rate and a shape, and nothing in it can stop the app. The window gets it in batches, and says when it has read one.
import { createSocket } from 'node:dgram';
import type { Socket } from 'node:dgram';
import { lookup } from 'node:dns';
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import { isIP, isIPv4 } from 'node:net';
import type { WebSocket } from 'ws';
import { badDevice, isHere, MAX_TEXT, MAX_VALUES, MAX_WORD, oscAddress, PLAIN_NAME, socketHost } from '@artlux/ix-contracts';
import type { Id, Project, RoomDevice, Said, TalkValue } from '@artlux/ix-contracts';
import { decodePacket, encodeTyped } from './osc.js';
import type { OscMessage, OscTypedArg } from './osc.js';
import type { Came, DeviceNow, TalkAct, TalkBatch, TalkNow, TalkTell } from '../preload/talk.ts';

type Devices = NonNullable<Project['room']['devices']>;
/** What the person at this PC allowed for one project: by the id of the device, the keys of `needOf`. `name`: of the project as it is saved. Another project that comes to lie in the same folder has another one, and is asked. */
export interface Grant { name: string; ok: Record<Id, string[]> }
export interface TalkOptions {
  /** *Send to the room* is on: without it nothing leaves. */
  live: () => boolean;
  /** What is kept on this PC for the project in this folder. Whatever is no `Grant` is none. */
  allowed: (path: string) => unknown; allow: (path: string, grant: Grant) => void;
  give: (b: TalkBatch) => void; tell: (session: number, now: TalkNow) => void; log: (text: string) => void;
  /** The addresses of this PC, the best one first. */
  mine: () => string[];
  /** For a test, which never opens a port to the network: there instead, and what goes to another PC by OSC goes there too. */ wide?: string; ms?: { again?: number; beat?: number };
}
/** Bytes of one message; messages and bytes of one device in a second; messages in one batch; names of one device; names in one message; boards on one port. */
export const MOST = { size: 65_536, second: 2000, bytes: 8_000_000, batch: 500, names: 1000, fields: 100, links: 16 };
const AGAIN = 2000, BEAT = 4000, FLUSH = 4, TELL = 250, /** A log line of one device not more often than this. */ QUIET = 10_000, /** Of a board that reads too slowly. */ BEHIND = 65_536, /** And of one that never reads: it is sent away. */ DEAF = 1_000_000;

const word = (s: string) => s.slice(0, MAX_WORD), good = (x: unknown): x is number | string | boolean => typeof x === 'string' || typeof x === 'boolean' || typeof x === 'number' && Number.isFinite(x);
/** One value out of JSON, or undefined when it is none that a wire can hold. `null` says only that something came. */
function valueOf(v: unknown): TalkValue | undefined {
  if (v === null) return [];
  if (Array.isArray(v)) return v.slice(0, MAX_VALUES).filter(good).map(x => (typeof x === 'string' ? x.slice(0, MAX_TEXT / 10) : x));
  return good(v) ? (typeof v === 'string' ? v.slice(0, MAX_TEXT) : v) : undefined;
}
/** The text of one WebSocket message: an object with names, or one plain value. Null: it cannot be read. */
export function readMessage(text: string): { name: string; value: TalkValue }[] | null {
  let v: unknown;
  try { v = JSON.parse(text); } catch { const t = text.trim(); return /^[{["]/.test(t) || /[\u0000-\u0008\u000e-\u001f\ufffd]/.test(t) ? null : [{ name: PLAIN_NAME, value: t.slice(0, MAX_TEXT) }]; }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) { const value = valueOf(v); return value === undefined ? null : [{ name: PLAIN_NAME, value }]; }
  const out: { name: string; value: TalkValue }[] = [];
  for (const k in v) {
    if (out.length >= MOST.fields) break;
    const value = k !== '__proto__' && k.length <= MAX_WORD ? valueOf((v as Record<string, unknown>)[k]) : undefined;
    if (value !== undefined) out.push({ name: k, value });
  }
  return out;
}
export const writeMessage = ({ name, value }: Pick<Said, 'name' | 'value'>): string => JSON.stringify(name ? Object.fromEntries([[name, value]]) : value);
export function readOsc(b: Buffer): { name: string; value: TalkValue }[] {
  const l: OscMessage[] = []; decodePacket(b, l);
  return l.slice(0, MOST.batch).flatMap(({ address, args }) => { const a = args.filter(good).slice(0, MAX_VALUES).map(x => (typeof x === 'string' ? x.slice(0, MAX_TEXT) : x)); return address.length > MAX_WORD ? [] : [{ name: address, value: a.length === 1 ? a[0]! : a }]; });
}
/** A number always as a float: whoever reads it must not find another type when it is whole. A switch as 1 or 0, which every program knows. */
export const writeOsc = ({ name, value }: Pick<Said, 'name' | 'value'>): Buffer => encodeTyped(name, (Array.isArray(value) ? value : [value]).map((v): OscTypedArg => (typeof v === 'string' ? { t: 's', v } : typeof v === 'boolean' ? { t: 'i', v: v ? 1 : 0 } : { t: 'f', v: Math.max(-3.4e38, Math.min(3.4e38, v)) })));

/** What this device needs the person at the PC for. Null: nothing, or it has no address yet. Another port or another address is another question. */
/** `sends`: the other half of an OSC device, for an address that is not this PC. A name is one, for who knows where it leads. */
export function needOf(d: RoomDevice, sends = false): string | null {
  if (badDevice(d)) return null;
  if (sends) return d.kind === 'osc' && d.host && d.port !== undefined && !isHere(d.host) ? `osc out ${d.host}:${d.port}` : null;
  if (d.kind === 'osc') return d.listen === undefined ? null : `osc in ${d.listen}`;
  if (d.way === 'in') return `websocket in ${d.port}`;
  const host = socketHost(d.url); return host === null || isHere(host) ? null : `websocket out ${d.url}`;
}
/** A page in a browser says where it is from, and may not speak to a port of this PC. The best known library for Arduino says `file://`, which no page of the web can; and a browser gives itself away by what else it sends. */
export function fromPage(h: IncomingMessage['headers']): boolean {
  if (h.origin === undefined && !h['sec-websocket-origin']) return Object.keys(h).some(k => k.startsWith('sec-fetch-'));
  return h.origin !== 'file://' || /^mozilla/i.test(h['user-agent'] ?? '') || h['accept-language'] !== undefined || Object.keys(h).some(k => k.startsWith('sec-fetch-'));
}
const whyNot = (e: unknown, port: number): string => { const c = (e as NodeJS.ErrnoException).code; return c === 'EADDRINUSE' ? `port ${port} is taken by another program on this PC: close that one, or choose another port` : c === 'EACCES' ? `this PC does not let the app use port ${port}: choose another one` : `port ${port} cannot be opened (${c ?? String(e)})`; };
const farWhy = (e: unknown): string => { const c = (e as NodeJS.ErrnoException).code; return c === 'ECONNREFUSED' ? 'it is there, but nothing listens on this port' : c === 'ENOTFOUND' || c === 'EAI_AGAIN' ? 'nothing with this name is in the network' : c === 'ETIMEDOUT' || c === 'EHOSTUNREACH' || c === 'ENETUNREACH' || /timed out/.test(String(e)) ? 'it does not answer: is it on, and in the same network?' : `the connection failed (${c ?? (e instanceof Error ? e.message : String(e)).slice(0, 80)})`; };

/** What is open, by its key: it stays while its device changes its name, and while a show goes from one project to the next. */
interface Link { host: string; users: Set<Id>; wrong: string | null; links: number; /** Counts every new connection. */ made: number; say(m: Said): boolean; stop(): Promise<void> }
interface Heard { (users: Set<Id>, bytes: number, read: () => { name: string; value: TalkValue }[] | null, from?: string): void }

export function createTalk(o: TalkOptions) {
  const again = o.ms?.again ?? AGAIN, beat = o.ms?.beat ?? BEAT, links = new Map<string, Link>(), closing = new Map<string, Promise<void>>();
  let session = -1, path: string | null = null, devices: Devices = {}, /** Of the project as it is saved. */ name = '', /** What is allowed now, by device. */ ok = new Map<Id, string[]>(), over = false;
  interface One { kind: RoomDevice['kind']; now: Map<string, TalkValue>; heard: { name: string; value: TalkValue }[]; changed: Set<string>; fresh: boolean; at: number; said: { at: number; text: string } | null; last: () => string; since: number; many: number; bytes: number; rate: number; late: (() => { name: string; value: TalkValue }[] | null) | null; /** In a flood: the last of each name. */ flood: Map<string, TalkValue> }
  const ones = new Map<Id, One>(), told = new Map<Id, string>(), logged = new Map<string, { text: string; at: number }>();
  /** Visits that listen. In a show one begins before its project has the room. */
  const listens = new Set<number>();
  let turn = 0, waits = false, ready = false, due: ReturnType<typeof setTimeout> | undefined, shown: ReturnType<typeof setTimeout> | undefined;

  const own = (id: Id): RoomDevice | undefined => (Object.hasOwn(devices, id) ? devices[id] : undefined);
  /** By a device that is there: one port is one question, also when two devices share it. */
  const allowed = (d: RoomDevice, sends = false): boolean => { const need = needOf(d, sends); return need !== null && [...ok].some(([id, l]) => { const x = own(id); return !!x && l.includes(need) && needOf(x, sends) === need; }); };
  /** It waits for the word of the person here, and until then nothing goes there. */
  const asks = (d: RoomDevice): boolean => { const sends = d.kind === 'osc'; return (sends || d.way === 'out') && needOf(d, sends) !== null && !allowed(d, sends); };
  const kept = (to: string): Map<Id, string[]> | null => { const g = o.allowed(to) as Partial<Grant> | null | undefined; return typeof g !== 'object' || g === null || Array.isArray(g) || g.name !== name || typeof g.ok !== 'object' || g.ok === null ? null : new Map(Object.entries(g.ok).filter(([, l]) => Array.isArray(l))); };
  const keep = () => { if (path !== null && (ok.size || o.allowed(path))) o.allow(path, { name, ok: Object.fromEntries(ok) }); };
  const log = (name: string, text: string | null) => { const was = logged.get(name); if (text === null || was?.text === text || was && Date.now() - was.at < QUIET) return; logged.set(name, { text, at: Date.now() }); if (logged.size > 100) logged.delete(logged.keys().next().value!); o.log(`${name}: ${text}`); };

  // ── what comes in ──
  const take = (one: One, l: { name: string; value: TalkValue }[] | null, flood = false) => {
    if (!flood) { for (const [name, value] of one.flood) one.heard.push({ name, value }); one.flood.clear(); }
    for (const m of l ?? []) {
      if (!one.now.has(m.name) && one.now.size >= MOST.names) { log('devices', `more than ${MOST.names} names from one device: the others are not heard`); continue; }
      one.now.set(m.name, m.value); one.changed.add(m.name); if (flood) one.flood.set(m.name, m.value); else one.heard.push(m);
    }
    // The last value of each name is kept apart, so only the events of a flood are lost: the oldest.
    if (one.heard.length > MOST.batch) one.heard.splice(0, one.heard.length - MOST.batch);
  };
  const heard: Heard = (users, bytes, read, from) => {
    for (const id of users) {
      const one = ones.get(id), d = own(id); if (!one || !d) continue;
      // Several devices share this port: one with an address of its own hears only that.
      if (from !== undefined && users.size > 1 && d.kind === 'osc' && d.host) { const is = isIP(d.host) ? d.host : names.get(d.host)?.address; if (is && is !== from) continue; }
      const t = Date.now(); one.at = t;
      if (t - one.since >= 1000) { one.rate = one.many; one.since = t; one.many = one.bytes = 0; }
      one.many++; one.bytes += bytes;
      // Too many: of each name only the newest counts, as a console may send a hundred faders one by one. Far too much: only the newest message is read, when the batch goes.
      const flood = one.many > MOST.second; if (one.many === MOST.second + 1) log(d.name, `more than ${MOST.second} messages in a second: only the last ones count`);
      if (one.many > MOST.second * 10 || one.bytes > MOST.bytes) one.late = read; else { if (one.late) { take(one, one.late(), true); one.late = null; } const l = read(); take(one, l, flood); one.last = () => (l ? l.map(m => (m.name === PLAIN_NAME && d.kind === 'websocket' ? shortly(m.value) : `${m.name} ${shortly(m.value)}`)).join(', ').slice(0, 120) : 'a message that is no JSON and no value'); }
      soon();
    }
  };
  const shortly = (v: TalkValue): string => (Array.isArray(v) ? v.slice(0, 8).map(String).join(' ') + (v.length > 8 ? ' …' : '') : String(v)).slice(0, 60);

  // ── to the window ──
  const soon = () => { look(); if (!waits && ready && !over) due ??= setTimeout(flush, FLUSH); };
  const stateOf = (id: Id, d: RoomDevice): Omit<Came, 'now' | 'heard' | 'fresh'> => {
    const l = links.get(keyOf(d) ?? ''), wrong = l?.wrong ?? null, osc = d.kind === 'osc', there = osc ? (ones.get(id)?.at ?? 0) > 0 : !!l?.links;
    return { kind: d.kind, there, open: o.live() && (osc ? !!d.host && d.port !== undefined && !asks(d) : there), ...(asks(d) && { asks: true as const }), links: l?.made ?? 0, wrong: wrong && `"${d.name}": ${wrong}` };
  };
  const flush = () => {
    due = undefined; if (waits || !ready || over) return;
    const out: Record<Id, Came> = {};
    for (const [id, one] of ones) {
      const d = own(id)!; if (one.late) { take(one, one.late(), true); one.late = null; } take(one, null);
      const s = stateOf(id, d), print = JSON.stringify(s);
      if (!one.fresh && !one.changed.size && !one.heard.length && told.get(id) === print) continue;
      told.set(id, print);
      const names = one.fresh ? [...one.now.keys()] : [...one.changed];
      out[id] = { ...s, ...(one.fresh && { fresh: true }), ...(names.length && { now: Object.fromEntries(names.map(n => [n, one.now.get(n)!])) }), ...(one.heard.length && { heard: one.heard }) };
      one.fresh = false; one.changed = new Set(); one.heard = [];
    }
    const all = [...ones.keys()], list = JSON.stringify(all);
    if (!Object.keys(out).length && told.get('') === list) return;
    told.set('', list); waits = true; o.give({ session, turn: ++turn, devices: out, all });
  };
  /** For the list: not more than a few times a second. */
  const look = () => { if (!over) shown ??= setTimeout(() => { shown = undefined; o.tell(session, me.now()); for (const d of Object.values(devices)) { const l = links.get(keyOf(d) ?? ''); const why = l?.wrong ?? (asks(d) && o.live() ? 'nothing is sent to it: nobody at this PC has allowed it yet' : null); if (why) log(d.name, why); } }, TELL); };

  // ── what is open ──
  /** By which socket a device hears: another key is another socket. */
  const keyOf = (d: RoomDevice): string | null => (badDevice(d) ? null : d.kind === 'osc' ? (d.listen === undefined ? null : `udp ${d.listen}`) : d.way === 'in' ? `tcp ${d.port}` : d.url && (allowed(d) || isHere(socketHost(d.url)!)) ? `out ${d.url}` : null);
  /** Only this computer, until the person here has said otherwise. */
  const hostOf = (key: string) => (Object.values(devices).some(d => keyOf(d) === key && allowed(d)) ? o.wide ?? '0.0.0.0' : '127.0.0.1');
  const follow = () => {
    for (const id of [...ones.keys()]) { const d = own(id); if (!d || d.kind !== ones.get(id)!.kind) ones.delete(id); }
    const want = new Map<string, Set<Id>>();
    for (const [id, d] of Object.entries(devices)) {
      if (!ones.has(id)) ones.set(id, { kind: d.kind, now: new Map(), heard: [], changed: new Set(), fresh: true, at: 0, said: null, last: () => '', since: 0, many: 0, bytes: 0, rate: 0, late: null, flood: new Map() });
      const key = keyOf(d); if (key) want.set(key, (want.get(key) ?? new Set<Id>()).add(id));
    }
    for (const [key, l] of [...links]) if (!want.has(key) || l.host !== hostOf(key)) { links.delete(key); const p = l.stop().finally(() => { if (closing.get(key) === p) closing.delete(key); }); closing.set(key, p); }
    for (const [key, users] of want) {
      const had = links.get(key);
      if (had) { had.users = users; continue; }
      let gone = false; const link: Link = { host: hostOf(key), users, wrong: null, links: 0, made: 0, say: () => false, stop: async () => { gone = true; } }; links.set(key, link);
      // The port may still be closing: then it is opened just after.
      void Promise.resolve(closing.get(key)).then(() => { if (!gone && !over) open(link, key); });
    }
    soon();
  };
  const open = (link: Link, key: string) => { const [how, ...rest] = key.split(' '), at = rest.join(' '); if (how === 'udp') hearOsc(link, Number(at), link.host); else if (how === 'tcp') wait(link, Number(at), link.host); else connect(link, at); };

  function hearOsc(link: Link, port: number, host: string) {
    let s: Socket | null = null, later: ReturnType<typeof setTimeout> | undefined, gone = false;
    const bind = () => {
      const x = s = createSocket('udp4');
      x.on('message', (b, from) => heard(link.users, b.length, () => readOsc(b), from.address));
      x.on('error', e => { try { x.close(); } catch { /* It was closed by the error. */ } if (gone || s !== x) return; s = null; link.wrong = whyNot(e, port); soon(); later = setTimeout(bind, again); });
      x.bind({ port, address: host, exclusive: true }, () => { if (link.wrong) { link.wrong = null; soon(); } });
    };
    link.stop = () => { gone = true; clearTimeout(later); return new Promise(r => { if (!s) return r(); try { s.close(() => r()); } catch { r(); } }); };
    bind();
  }

  /** One connection, whoever began it. `alive`: something came since the last ping. */
  interface Wire { ws: WebSocket; alive: boolean; /** What a slow board has not got yet: the last of each name. */ late: Map<string, string> }
  const wire = (link: Link, all: Set<Wire>, ws: WebSocket, ended: () => void): void => {
    const w: Wire = { ws, alive: true, late: new Map() }; all.add(w); link.links = all.size; link.made++; link.wrong = null;
    const timer = setInterval(() => { if (!w.alive) { ws.terminate(); return; } w.alive = false; try { ws.ping(); } catch { /* It closes. */ } pour(w); }, beat);
    ws.on('pong', () => { w.alive = true; }); ws.on('ping', () => { w.alive = true; if (ws.bufferedAmount > DEAF) ws.terminate(); });
    ws.on('message', (data: Buffer, binary: boolean) => { w.alive = true; heard(link.users, data.length, () => (binary ? null : readMessage(data.toString('utf8')))); });
    // Garbage, half a frame, too large a message: this connection ends, and only this one.
    ws.on('error', e => log('websocket', `a connection was closed: ${(e as NodeJS.ErrnoException).code ?? e.message}`));
    ws.on('close', () => { clearInterval(timer); if (all.delete(w)) { link.links = all.size; ended(); soon(); } });
    soon();
  };
  const pour = (w: Wire) => { for (const [k, t] of w.late) { if (w.ws.bufferedAmount > BEHIND || w.ws.readyState !== 1) return; w.late.delete(k); w.ws.send(t, () => pour(w)); } };
  const sayTo = (all: Set<Wire>) => (m: Said): boolean => {
    const text = writeMessage(m); let any = false;
    for (const w of all) {
      if (w.ws.readyState !== 1) continue; any = true;
      if (w.ws.bufferedAmount > BEHIND || w.late.size) { if (w.late.has(m.name) || w.late.size < MOST.names) w.late.set(m.name, text); } else w.ws.send(text, () => pour(w));
    }
    return any;
  };
  /** Politely, so that the board knows it at once; and for sure. */
  const endAll = (all: Set<Wire>) => { for (const w of all) { w.ws.close(1001); setTimeout(() => w.ws.terminate(), 200); } };

  function wait(link: Link, port: number, host: string) {
    const all = new Set<Wire>(); let server: Server | null = null, later: ReturnType<typeof setTimeout> | undefined, gone = false;
    link.say = sayTo(all);
    const listen = async () => {
      const { WebSocketServer } = await import('ws'); if (gone) return;
      const sockets = new WebSocketServer({ noServer: true, maxPayload: MOST.size, perMessageDeflate: false });
      const s = server = createServer({ headersTimeout: 5000, requestTimeout: 5000, maxHeaderSize: 8192 }, (_q, r) => { r.writeHead(426, { 'content-type': 'text/plain', connection: 'close' }); r.end('Only WebSocket here.'); });
      s.maxConnections = MOST.links * 2;
      sockets.on('wsClientError', (_e: Error, socket: { destroy(): void }) => socket.destroy());
      s.on('upgrade', (q, socket, head) => {
        socket.on('error', () => socket.destroy());
        const no = fromPage(q.headers) ? '403 Forbidden' : all.size >= MOST.links ? '503 Service Unavailable' : null;
        if (no) { log('websocket', no.startsWith('403') ? 'a page in a browser wanted to connect: refused' : `more than ${MOST.links} boards on one port: refused`); socket.end(`HTTP/1.1 ${no}\r\nConnection: close\r\n\r\n`); /* Who does not hang up would keep a place. */ setTimeout(() => socket.destroy(), 500).unref(); return; }
        sockets.handleUpgrade(q, socket, head, ws => { if (gone) ws.terminate(); else wire(link, all, ws, () => {}); });
      });
      s.on('error', e => { if (gone || server !== s) return; server = null; s.close(); link.wrong = whyNot(e, port); soon(); later = setTimeout(() => void listen(), again); });
      s.listen({ port, host, exclusive: true }, () => { if (link.wrong) { link.wrong = null; soon(); } });
    };
    link.stop = () => { gone = true; clearTimeout(later); endAll(all); return new Promise(r => { if (!server) return r(); server.close(() => r()); server.closeAllConnections(); }); };
    void listen();
  }

  function connect(link: Link, url: string) {
    const all = new Set<Wire>(); let ws: WebSocket | null = null, later: ReturnType<typeof setTimeout> | undefined, gone = false, tries = 0;
    link.say = sayTo(all);
    // Soon at first, then calmer: a board that starts again is back in two seconds.
    const next = () => { if (!gone) { clearTimeout(later); later = setTimeout(() => void go(), Math.min(again * 2.5, again / 4 * 2 ** Math.min(tries++, 6))); } };
    const go = async () => {
      const { WebSocket } = await import('ws'); if (gone) return;
      let x: WebSocket;
      try { x = ws = new WebSocket(url, { handshakeTimeout: 5000, maxPayload: MOST.size, perMessageDeflate: false }); } catch (e) { link.wrong = farWhy(e); soon(); return next(); }
      let up = false;
      x.on('open', () => { up = true; tries = 0; if (gone) x.terminate(); else wire(link, all, x, next); });
      x.on('error', e => { if (up || gone) return; link.wrong = farWhy(e); soon(); });
      x.on('close', () => { if (!up) next(); });
    };
    link.stop = async () => { gone = true; clearTimeout(later); endAll(all); ws?.on('error', () => {}); ws?.terminate(); };
    void go();
  }

  // ── what goes out by OSC ──
  let out: Socket | null = null;
  /** By name. A name is looked up once in ten seconds, not for each message. */
  const names = new Map<string, { address?: string; wrong?: string; at: number; asks?: true }>();
  const late = new Map<string, Said>();   // While a name is looked up: the last message for each address.
  const sender = (): Socket => { if (out) return out; const s = out = createSocket('udp4'); s.on('error', e => { log('osc', `sending failed: ${(e as NodeJS.ErrnoException).code ?? e.message}`); try { s.close(); } catch { /* It is closed. */ } if (out === s) out = null; }); s.bind(0, () => { try { s.setBroadcast(true); } catch { /* Then no broadcast. */ } }); s.unref(); return s; };
  const sayOsc = (d: RoomDevice & { kind: 'osc' }, m: Said): boolean => {
    if (!d.host || d.port === undefined || asks(d)) return false;
    let to = o.wide !== undefined && !isHere(d.host) ? o.wide : isIPv4(d.host) ? d.host : undefined;
    if (!to) {
      const n = names.get(d.host), t = Date.now(), host = d.host; to = n?.address;
      if (!n?.asks && (!n || t - n.at > 10_000)) {
        names.set(host, { ...n, at: t, asks: true });
        lookup(host, { family: 4 }, (failed, address) => {
          // `localhost` asks nobody, so it has to be this PC.
          const e = failed ?? (isHere(host) && !address.startsWith('127.'));
          // The network forgets a name now and then: where it was is still the best guess.
          if (names.size > 100) names.clear(); names.set(host, { at: Date.now(), ...(!e ? { address } : to ? { address: to } : { wrong: 'nothing with this name is in the network' }) });
          for (const [k, x] of [...late]) { const at = own(x.device); if (at?.kind !== 'osc' || at.host !== host) continue; late.delete(k); if (!e && o.live() && !over) say(x); }
          soon();
        });
      }
      if (!to) { const k = JSON.stringify([m.device, m.name]); if (names.get(host)?.asks && (late.has(k) || late.size < MOST.names)) late.set(k, m); return false; }
    }
    const b = writeOsc(m); if (b.length > 65_000) { log(d.name, 'a message is too long for OSC'); return false; }
    sender().send(b, d.port, to, e => { if (e) log(d.name, `sending failed: ${(e as NodeJS.ErrnoException).code ?? e.message}`); });
    return true;
  };
  const say = (m: unknown): void => {
    if (typeof m !== 'object' || m === null) return;
    const { device, name, value: raw } = m as Said, d = typeof device === 'string' ? own(device) : undefined, value = valueOf(raw);
    if (!d || typeof name !== 'string' || name.length > MAX_WORD || value === undefined || badDevice(d)) return;
    const s: Said = { device, value, name: d.kind === 'osc' ? oscAddress(name) : name };
    if (d.kind === 'osc' && !/^\/[!-~]*$/.test(s.name)) return;
    const went = d.kind === 'osc' ? sayOsc(d, s) : links.get(keyOf(d) ?? '')?.say(s) ?? false;
    if (went) { ones.get(device)!.said = { at: Date.now(), text: `${s.name ? `${word(s.name)} ` : ''}${shortly(value)}` }; look(); }
  };

  const begin = (n: number, to: string | null, called: string, d: Devices | undefined) => { session = n; path = to; name = called; ok = (to !== null && kept(to)) || new Map(); devices = d ?? {}; ones.clear(); told.clear(); late.clear(); waits = false; ready = listens.has(n); clearTimeout(due); due = undefined; follow(); };
  const me = {
    /** Another project has the room, or null: none. Its values are none of the one before; a connection that both have stays. `room`: known at once in a show, else it comes with `room`. */
    opened(n: number, to: string | null, stays: boolean, called = '', room?: Project['room']) { /* After a crash of the whole app nothing is here that could stay. */ if (stays && session >= 0 && to === path) { listens.delete(session); session = n; waits = ready = false; for (const one of ones.values()) one.fresh = true; return; } begin(n, to, called, room?.devices); },
    /** It was saved, perhaps in another folder or under another name: what was allowed goes along, for it is the same person and the same work. */
    moved(to: string, called: string) { path = to; name = called; keep(); },
    room(n: number, r: Project['room']) { if (n !== session || typeof r !== 'object' || r === null || r.devices === devices) return; devices = r.devices ?? {};
      // With a device its permission goes. Undo asks again: a new device looks just like the one that was removed.
      const gone = [...ok.keys()].filter(id => !own(id)); for (const id of gone) ok.delete(id); if (gone.length) keep(); follow(); },
    hear(t: TalkTell) {
      if (typeof t !== 'object' || t === null) return;
      if (t.is === 'got') { if (t.turn === turn) { waits = false; soon(); } return; }
      if (t.is === 'ready' && typeof t.session === 'number') { if (listens.size > 50) listens.clear(); listens.add(t.session); }
      if (t.session !== session) return;
      if (t.is === 'ready') { ready = true; waits = false; told.clear(); for (const one of ones.values()) one.fresh = true; soon(); }
      else if (t.is === 'said' && Array.isArray(t.said) && o.live()) for (const m of t.said.slice(0, 2000)) say(m);
    },
    act(n: number, a: TalkAct) {
      const d = n === session && typeof a === 'object' && a !== null && typeof a.device === 'string' ? own(a.device) : undefined; if (!d) return;
      if (a.do === 'try') { if (o.live()) say({ device: a.device, name: String(a.name), value: a.value }); return; }
      const need = needOf(d, a.sends === true); if (a.do !== 'allow' || need === null) return;
      for (const [id, l] of [...ok]) { const left = l.filter(k => k !== need); if (left.length) ok.set(id, left); else ok.delete(id); }
      // The earlier ports of this device stay, for Undo; not all there ever were.
      if (a.on === true) ok.set(a.device, [...(ok.get(a.device) ?? []).slice(-9), need]);
      keep(); follow();
    },
    /** *Send to the room* went on or off. */
    changed() { soon(); },
    now(): TalkNow {
      const mine = o.mine(), t = Date.now();
      return Object.fromEntries(Object.entries(devices).map(([id, d]): [Id, DeviceNow] => {
        const one = ones.get(id)!, l = links.get(keyOf(d) ?? ''), s = stateOf(id, d), bad = badDevice(d), need = needOf(d), net = allowed(d), osc = d.kind === 'osc', port = osc ? d.listen : d.way === 'in' ? d.port : undefined;
        const lost = osc && d.host ? names.get(d.host)?.wrong ?? null : null, why = bad ?? l?.wrong ?? lost;
        const is: DeviceNow['is'] = why ? 'wrong' : asks(d) ? 'asks' : osc && d.listen === undefined ? (d.host && d.port !== undefined ? 'there' : 'off') : !osc && d.way === 'out' && !d.url ? 'off' : s.there ? 'there' : 'waits';
        const said = one.said && { ago: t - one.said.at, text: one.said.text }, rate = t - one.since < 2000 ? Math.max(one.rate, one.many) : 0;
        return [id, { is, why, allowed: need !== null && net, sends: needOf(d, true) === null ? null : allowed(d, true), at: port === undefined ? [] : (net ? mine : ['127.0.0.1']).map(a => (osc ? `${a}:${port}` : `ws://${a}:${port}`)), links: l?.links ?? 0, heard: one.at ? { ago: t - one.at, text: one.last(), perSecond: rate } : null, said }];
      }));
    },
    async stop() { over = true; clearTimeout(due); clearTimeout(shown); const l = [...links.values()]; links.clear(); await Promise.race([Promise.all([...l.map(x => x.stop()), ...closing.values()]), new Promise(r => setTimeout(r, 500))]); if (out) try { out.close(); } catch { /* It is closed. */ } out = null; },
  };
  return me;
}
