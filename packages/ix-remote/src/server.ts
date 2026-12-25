// The show on phones and tablets: a small server for the local network. One page, one stream of what is, one address for what is asked. Nothing else is reachable here: no file, no project.
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { comesOf, endOf, sayWhen } from '@artlux/ix-show';
import type { ShowAnswer, ShowAsk, ShowNow } from '@artlux/ix-show';
import { clean } from './ask.ts';
import { Pairing, type Kept } from './pair.ts';
import { hm, toSvg, ymd } from './show.js';
import type { Clock, Paired, Reply, Said } from './types.ts';
import { adapters as ofThisPc, near, type Adapter } from './where.ts';

/** Beside that of ArtLux Show (8788): both may run on one PC. */
export const PORT = 8789;
export interface RemoteOptions {
  /** Null: no show is open. */ now(): ShowNow | null;
  /** `from`: the phone, for the log of the app. */ ask(ask: ShowAsk, from: { id: string; name: string }): ShowAnswer | Promise<ShowAnswer>;
  /** A small picture of a row. PNG, JPEG or WebP, 2 MB at most. */ picture(row: string): Promise<{ type: string; bytes: Uint8Array } | null> | { type: string; bytes: Uint8Array } | null;
  /** The folder of the built page (vite.config.ts). It is read once, at the start. */ page: string;
  /** What `keep` was given the last time. */ kept?: unknown; keep(kept: Kept): void;
  listen?: { port?: number; host?: string };
  /** Something in `state()` is another: a phone came, went, or was paired. */ changed?(): void;
  /** Only for tests. */ adapters?(): Adapter[];
}
export interface RemoteState {
  on: boolean; port: number; pin: string; locked: boolean;
  /** One for each network of the PC, the best one first. `qr` is an SVG with the address and the PIN. */ addresses: { name: string; address: string; url: string; virtual: boolean; qr: string }[];
  devices: { id: string; name: string; /** ms */ paired: number; /** It looks at the page now. */ here: boolean }[];
  /** `closed`: too many wrong PINs. Nobody new comes in before *New PIN*. */ pairing: 'open' | 'wait' | 'closed';
  /** A phone has reached this PC since the start: the network is right. */ reached: boolean;
  /** In words for the person at the PC. */ problem: string | null; help: string[];
}
export interface Remote {
  /** Never throws: what went wrong is in `problem`. */ start(listen?: { port?: number; host?: string }): Promise<RemoteState>;
  stop(): Promise<void>;
  /** Call it after every change of `now()`. */ tell(): void;
  state(): RemoteState; lock(on: boolean): void; /** Without an id: all. The PIN is another one afterwards: who was sent away knows the old one. */ kick(id?: string): void; newPin(): void;
}

const HELP = [
  'The phone must be on the same network as this PC: the same Wi-Fi or router. The internet is not needed.',
  'Several codes? Scan the one with the name of the network that the phone is on.',
  'Windows asks once if this app may use the network. Choose Allow, for private networks.',
  'The phone finds nothing? In Windows, open "Allow an app through firewall" and tick ArtLux Interactive.',
  'Still nothing? A guest Wi-Fi often keeps phones away from the PC: use another one. Switch off a VPN on the phone and on the PC.',
];
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const HEAD = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store',
};
const BEAT = 5000, /** ms between a press and its arrival */ LATE = 8000, BODY = { '/pair': 1024, '/ask': 256 * 1024 } as Record<string, number>;
const CONNECTIONS = 300, /** Several phones may stand behind one router. */ OF_ONE = 60, STREAMS = 4, PRESSES = 20;

type Stream = { res: ServerResponse; device: string; rev: number | null };
const clock = (now: ShowNow | null): Clock => { const d = new Date(), c = now && comesOf(now); return { clock: d.getTime(), wall: `${ymd(d)} ${hm(d)}`, comes: c && { ...c, when: sayWhen(c.at, d.getTime()) }, end: now && endOf(now) }; };
const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

export function createRemote(o: RemoteOptions): Remote {
  const pairing = new Pairing(o.kept, o.keep), streams = new Set<Stream>(), from = new Map<string, number>(), presses = new Map<string, { n: number; at: number }>(), pictures = new Map<string, { at: number; got: ReturnType<typeof draw> }>();
  let server: Server | null = null, port = o.listen?.port ?? PORT, host = o.listen?.host ?? '0.0.0.0', reached = false, problem: string | null = null, beat: NodeJS.Timeout | undefined, soon: NodeJS.Timeout | undefined, files = new Map<string, Buffer>(), line: Promise<unknown> = Promise.resolve();
  let nets: Adapter[] = [], netsAt = -Infinity, netsWere = '', fileWas = '', fileRev = 0, run = randomUUID(), revWas = 0, /** The names of its files say which page it is. */ made = '';
  const changed = () => { try { o.changed?.(); } catch (e) { console.error('[remote]', e); } };
  /** Asked again after 2 s: the router may have given another address. */
  const mine = () => { if (performance.now() - netsAt > 2000) { nets = (o.adapters ?? ofThisPc)(); netsAt = performance.now(); } return nets; };

  /** What is, and since which change the list and the hours are as they are: *Next* on another phone must not spoil an edit. */
  const look = (): ShowNow | null => { const now = o.now(), f = now ? JSON.stringify(now.file) : ''; if (!now || now.rev < revWas) run = randomUUID(); revWas = now?.rev ?? 0; if (f !== fileWas) { fileWas = f; fileRev = now?.rev ?? 0; } return now; };
  const said = (device: string, now: ShowNow | null): Said => ({ ...clock(now), now, run, page: made, locked: pairing.kept.locked, you: pairing.kept.devices.find(d => d.id === device)?.name ?? '' });
  const write = (s: Stream, text: string) => { // A phone that takes nothing any more must not fill the memory of the PC.
    if (s.res.writableLength > 2_000_000) s.res.destroy(); else s.res.write(text); };
  const send = () => { clearTimeout(soon); soon = undefined; if (!streams.size) return; let now: ShowNow | null; try { now = look(); } catch (e) { console.error('[remote]', e); return; } for (const s of streams) { s.rev = now?.rev ?? null; write(s, event('state', said(s.device, now))); } };
  /** Many changes at once are said once. */
  const tell = () => { if (streams.size) soon ??= setTimeout(send, 30); else try { look(); } catch (e) { console.error('[remote]', e); } };
  const out = (s: Stream) => { streams.delete(s); s.res.end(event('out', {})); };

  const reply = (res: ServerResponse, code: number, body: string | Buffer, type = 'application/json; charset=utf-8', more: Record<string, string> = {}) => { res.writeHead(code, { ...HEAD, 'Content-Type': type, ...more }); res.end(body); };
  const no = (res: ServerResponse, code: number, reason: string, more?: Record<string, string>) => reply(res, code, JSON.stringify({ ok: false, reason } satisfies Reply), undefined, more);
  const cookie = () => `ix_remote_${port}`; // With the port: a cookie counts for all ports of one address.
  const who = (req: IncomingMessage) => { const c = (req.headers.cookie ?? '').split(/;\s*/).find(c => c.startsWith(`${cookie()}=`)); return pairing.who(c ? c.slice(cookie().length + 1) : null); };

  function draw(row: string) { return (async () => { const p = await o.picture(row); return p && /^image\/(png|jpeg|webp)$/.test(p.type) && p.bytes.length <= 2_000_000 ? { type: p.type, bytes: Buffer.from(p.bytes), tag: `"${createHash('sha256').update(p.bytes).digest('hex').slice(0, 24)}"` } : null; })(); }
  async function picture(req: IncomingMessage, res: ServerResponse, row: string) {
    if (!o.now()?.file.rows.some(r => r.id === row)) return no(res, 404, 'There is no such picture.');
    let p = pictures.get(row); if (!p || performance.now() - p.at > 5000) { if (pictures.size > 500) pictures.clear(); p = { at: performance.now(), got: draw(row) }; pictures.set(row, p); }
    const g = await p.got.catch(() => null); if (!g) return no(res, 404, 'There is no such picture.');
    const more = { ETag: g.tag, 'Cache-Control': 'private, no-cache' };
    if (req.headers['if-none-match'] === g.tag) { res.writeHead(304, { ...HEAD, ...more }).end(); return; }
    reply(res, 200, g.bytes, g.type, more);
  }

  /** Null: too long, too slow, or no JSON; it is answered already. */
  const body = (req: IncomingMessage, res: ServerResponse, most: number) => new Promise<{ x: unknown } | null>(done => {
    const parts: Buffer[] = []; let n = 0, over = false;
    const end = (code: number, why: string) => { if (over) return; over = true; no(res, code, why, { Connection: 'close' }); res.on('finish', () => req.destroy()); done(null); };
    if (Number(req.headers['content-length'] ?? 0) > most) return end(413, 'This is too much.');
    req.on('data', (d: Buffer) => { if (over) return; n += d.length; if (n > most) end(413, 'This is too much.'); else parts.push(d); });
    req.on('end', () => { if (over) return; try { const x: unknown = JSON.parse(Buffer.concat(parts).toString('utf8')); over = true; done({ x }); } catch { end(400, 'This is not a press.'); } });
    req.on('error', () => { over = true; done(null); }); req.on('close', () => { if (!over) { over = true; done(null); } });
  });

  function open(req: IncomingMessage, res: ServerResponse) {
    const d = who(req);
    res.writeHead(200, { ...HEAD, 'Content-Type': 'text/event-stream; charset=utf-8', ...(d ? {} : { Connection: 'close' }) });
    // In words and not by a number: an EventSource does not tell its page the number of an answer.
    if (!d) { res.end(event('out', {})); return; }
    const s: Stream = { res, device: d.id, rev: null }, same = [...streams].filter(x => x.device === d.id);
    for (const x of same.slice(0, Math.max(0, same.length - STREAMS + 1))) { streams.delete(x); x.res.end(); }
    streams.add(s); res.on('close', () => { streams.delete(s); changed(); });
    // Fresh, never what was said last: a show that nobody changes says nothing for hours.
    const now = look(); s.rev = now?.rev ?? null; write(s, event('state', said(d.id, now))); changed();
  }

  async function ask(req: IncomingMessage, res: ServerResponse) {
    if (!who(req)) return no(res, 401, 'This phone is not paired.', { Connection: 'close' });
    const got = await body(req, res, BODY['/ask']!); if (!got) return;
    // Again: it may have been sent away while its press was on the way.
    const d = who(req), x = got.x as { ask?: { do?: unknown; rev?: unknown }; clock?: unknown; run?: unknown } | null; if (!d) return no(res, 401, 'This phone is not paired.');
    if (pairing.kept.locked) return no(res, 423, 'Locked on the PC. You can look, but not press.');
    const t = performance.now(), p = presses.get(d.id) ?? { n: 0, at: t }; p.n = Math.max(0, p.n - (t - p.at) / 100); p.at = t; presses.set(d.id, p); if (p.n >= PRESSES) return no(res, 429, 'Too many presses at once.'); p.n++;
    if (typeof x?.clock !== 'number' || !(Math.abs(Date.now() - x.clock) < LATE)) return no(res, 409, 'It came too late, so it was not done. Press again if you still want it.');
    const now = look(); if (!now) return no(res, 409, 'No show is open on the PC.');
    const lost = () => reply(res, 409, JSON.stringify({ ok: false, lost: true, reason: 'Somebody else changed it first. This is how it is now.' } satisfies Reply));
    if (typeof x.run !== 'string') return no(res, 409, 'This page is older than the app on the PC. Reload it.');
    if (x.ask?.do === 'edit' && !(x.run === run && typeof x.ask.rev === 'number' && x.ask.rev >= fileRev && x.ask.rev <= now.rev)) return lost();
    const a = clean(x.ask, now); if (typeof a === 'string') return no(res, 400, a);
    const answer = await o.ask(a, { id: d.id, name: d.name });
    // The new state first, then "done": the page must not jump back for a moment.
    if (answer.ok) { send(); return reply(res, 200, JSON.stringify({ ok: true } satisfies Reply)); }
    look(); if (a.do === 'edit' && fileRev > a.rev) { send(); return lost(); }
    no(res, 409, answer.reason);
  }

  async function pair(req: IncomingMessage, res: ServerResponse) {
    const got = await body(req, res, BODY['/pair']!); if (!got) return;
    const x = (got.x ?? {}) as { pin?: unknown; name?: unknown }, { token, ...r } = pairing.pair(x.pin, x.name, req.socket.remoteAddress ?? '');
    changed();
    // HttpOnly: no script can read it. Set by the server, so Safari does not throw it away after a week.
    reply(res, r.ok ? 200 : 403, JSON.stringify(r satisfies Paired), undefined, token ? { 'Set-Cookie': `${cookie()}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=34560000` } : {});
  }

  /** Only by a number that is this PC: a foreign page that lets its own name point here (DNS rebinding) sends that name. */
  function ours(req: IncomingMessage): string | null {
    const h = req.headers.host ?? '', here = (req.socket.localAddress ?? '').replace(/^::ffff:/, ''), names = [here, ...mine().map(a => a.address), ...(here === '127.0.0.1' ? ['localhost'] : [])];
    return names.some(n => h === `${n}:${port}` || (port === 80 && h === n)) ? h : null;
  }
  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const h = ours(req), path = (req.url ?? '').split('?')[0]!, off = { Connection: 'close' };
    if (!h) return no(res, 421, 'Open the address that the PC shows.', off);
    if (!reached && !/^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress ?? '')) { reached = true; changed(); }
    if (req.method === 'POST' && BODY[path]) {
      // A browser always says where a POST comes from. Without it, it is not our page.
      if (req.headers.origin !== `http://${h}`) return no(res, 403, 'This is not from our page.', off);
      if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return no(res, 415, 'This is not a press.', off);
      return path === '/ask' ? ask(req, res) : pair(req, res);
    }
    if (req.method !== 'GET') return no(res, 405, 'Not here.', off);
    if (path === '/events') return open(req, res);
    if (path.startsWith('/picture/')) { if (!who(req)) return no(res, 401, 'This phone is not paired.'); let row = ''; try { row = decodeURIComponent(path.slice(9)); } catch { /* no such row */ } return picture(req, res, row); }
    const f = files.get(path === '/' ? '/index.html' : path);
    return f ? reply(res, 200, f, TYPES[extname(path) || '.html']) : no(res, 404, 'Not here.');
  }

  /** All of it in memory: a request can name a file, never a way to one. */
  function read(): Map<string, Buffer> {
    const m = new Map<string, Buffer>();
    for (const f of readdirSync(o.page, { recursive: true }) as string[]) { const at = join(o.page, f); if (TYPES[extname(f)] && statSync(at).isFile()) m.set(`/${f.replace(/\\/g, '/')}`, readFileSync(at)); }
    if (!m.has('/index.html')) throw new Error('no index.html'); return m;
  }
  const close = async () => {
    clearInterval(beat); clearTimeout(soon); soon = undefined; const s = server; server = null; if (!s) return;
    const done = new Promise<void>(ok => s.close(() => ok())); streams.clear(); s.closeAllConnections(); await done; from.clear();
  };
  const begin = async (l?: { port?: number; host?: string }) => {
    await close(); port = l?.port ?? port; host = l?.host ?? host; problem = null; reached = false;
    try { files = read(); made = [...files.get('/index.html')!.toString('utf8').matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]).join(' '); } catch { problem = 'The page for the phones is missing in this copy of the app.'; return; }
    const s = createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 10_000, keepAliveTimeout: 5000, connectionsCheckingInterval: 1000 }, (req, res) => {
      res.on('error', () => {}); route(req, res).catch(e => { console.error('[remote]', e); if (!res.headersSent) no(res, 500, 'Something went wrong on the PC.', { Connection: 'close' }); else res.destroy(); });
    });
    s.maxConnections = CONNECTIONS;
    // Nobody answers a page that takes nothing. The stream says something every 5 s, so it is never still.
    s.setTimeout(20_000);
    s.on('connection', c => {
      const a = c.remoteAddress ?? '', n = (from.get(a) ?? 0) + 1; c.on('error', () => {});
      if (n > OF_ONE || !near(a, mine())) { c.destroy(); return; }
      from.set(a, n); c.on('close', () => { const k = (from.get(a) ?? 1) - 1; if (k > 0) from.set(a, k); else from.delete(a); });
    });
    s.on('clientError', (_, c) => { c.destroy(); });
    const failed = await new Promise<NodeJS.ErrnoException | null>(ok => { s.once('error', ok); s.listen(port, host, () => { s.off('error', ok); ok(null); }); });
    if (failed) { problem = failed.code === 'EADDRINUSE' ? `Another program uses the port ${port}.` : failed.code === 'EACCES' ? `This PC does not allow the port ${port}.` : `The phones cannot connect: ${failed.message}`; return; }
    s.on('error', e => { problem = `The phones cannot connect: ${e.message}`; changed(); });
    server = s; const a = s.address(); if (a && typeof a === 'object') port = a.port;
    beat = setInterval(() => {
      // Also a change that nobody told: a phone must not show for hours what was.
      let now: ShowNow | null = null;
      try { now = look(); const rev = now?.rev ?? null; if ([...streams].some(x => x.rev !== rev)) send(); } catch (e) { console.error('[remote]', e); }
      const b = event('beat', clock(now)); for (const x of streams) write(x, b);
      const is = JSON.stringify(mine()); if (is !== netsWere) { netsWere = is; changed(); }
    }, BEAT); beat.unref();
  };
  const inLine = <T>(f: () => Promise<T>): Promise<T> => { const r = line.then(f); line = r.catch(() => {}); return r; };

  const codes = new Map<string, string>(), qr = (text: string) => { let s = codes.get(text); if (!s) { if (codes.size > 50) codes.clear(); codes.set(text, s = toSvg(text)); } return s; };
  const state = (): RemoteState => {
    const list = server ? mine() : [], here = new Set([...streams].map(s => s.device));
    return {
      on: !!server, port, pin: pairing.kept.pin, locked: pairing.kept.locked, pairing: pairing.state, reached,
      // Behind #, so the PIN is never sent as a part of an address.
      addresses: list.map(a => { const url = `http://${a.address}:${port}/`; return { name: a.name, address: a.address, virtual: a.virtual, url, qr: qr(`${url}#pin=${pairing.kept.pin}`) }; }),
      devices: pairing.kept.devices.map(d => ({ id: d.id, name: d.name, paired: d.paired, here: here.has(d.id) })),
      problem: problem ?? (server && !list.length ? 'This PC is on no network. Connect it to the Wi-Fi or the router that the phones use.' : null) ?? (pairing.state === 'closed' ? 'Too many wrong PINs. Press New PIN before a new phone can come in. The paired ones go on.' : null) ?? pairing.problem,
      help: HELP,
    };
  };
  return {
    start: l => inLine(async () => { await begin(l); changed(); return state(); }), stop: () => inLine(async () => { await close(); changed(); }), tell, state,
    lock: on => { pairing.lock(on); send(); changed(); },
    kick: id => { pairing.kick(id); pairing.newPin(); for (const s of [...streams]) if (!pairing.has(s.device)) out(s); changed(); },
    newPin: () => { pairing.newPin(); changed(); },
  };
}
