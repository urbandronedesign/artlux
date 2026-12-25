// The line to the PC: what is said, what is pressed, and the truth about both. No React here, so that nothing drawn can stop it.
import type { ShowAsk, ShowFile } from '@artlux/ix-show';
import type { Clock, Paired, Press, Reply, Said } from '../types.ts';

export interface View {
  /** `opens`: the first time. `lost`: it was there, and it tries again. `out`: this phone needs the PIN. */ phase: 'opens' | 'here' | 'lost' | 'out';
  said: Said | null; /** What this phone has just changed, until the PC says it itself. */ mine: ShowFile | null;
  note: { text: string; n: number } | null; busy: string | null; /** Goes up with each connection. */ opens: number;
}
let view: View = { phase: 'opens', said: null, mine: null, note: null, busy: null, opens: 0 };
const ears = new Set<() => void>(), set = (v: Partial<View>) => { view = { ...view, ...v }; for (const e of ears) e(); };
export const link = { get: () => view, on: (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; } };

// ── the clock of the PC ──
let ahead: number | null = null;
/** An answer can only be late, never early: the largest difference is the best one. It also grows when this phone slept and its count stood still. */
const heard = (c: Clock) => { const d = c.clock - performance.now(); if (ahead === null || d > ahead || ahead - d > 1500) ahead = d; };
/** ms, as on the PC. */
export const pcTime = () => performance.now() + (ahead ?? 0);

// ── the stream ──
const QUIET = 12_000; let es: EventSource | null = null, last = 0, tries = 0, again: number | undefined, pin = /[#&]pin=(\d{4})\b/.exec(location.hash)?.[1] ?? '';
// Out of the address at once: a bookmark or a photo of the phone must not carry it.
if (location.hash) history.replaceState(null, '', location.pathname);

/** What this page was made of, as its server names it (server.ts). */
const MADE = [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(e => e.getAttribute('src') ?? e.getAttribute('href')!).filter(f => f.startsWith('/assets/')).join(' ');
let renews = false;
/** The app on the PC is another version now. Once for each: a browser that keeps an old page would load it for ever. */
function renew(page: string): void {
  if (page === MADE || !page || renews) return;
  const old = (() => { try { const o = sessionStorage.getItem('page'); sessionStorage.setItem('page', page); return o === page; } catch { return true; } })();
  renews = true;
  if (old) return say('This page is older than the app on the PC. Reload it.');
  say('The app on the PC is a new one. The page loads again…'); setTimeout(() => location.reload(), 1200);
}
function close() { es?.close(); es = null; clearTimeout(again); }
function open() {
  close(); last = Date.now(); const s = es = new EventSource('/events'), mine = () => es === s;
  s.addEventListener('state', e => { if (!mine()) return; last = Date.now(); tries = 0; pin = ''; const said = JSON.parse(e.data) as Said; heard(said); set({ phase: 'here', said, mine: null, opens: view.phase === 'here' ? view.opens : view.opens + 1 }); renew(said.page); });
  s.addEventListener('beat', e => { if (!mine()) return; last = Date.now(); const c = JSON.parse(e.data) as Clock; heard(c); if (view.said && c.wall !== view.said.wall) set({ said: { ...view.said, ...c } }); });
  s.addEventListener('out', () => { if (!mine()) return; close(); const p = pin; pin = ''; if (p) void pair(p); else set({ phase: 'out', said: null, mine: null, note: null }); });
  s.addEventListener('error', () => { if (mine()) retry(); });
}
/** By our own count: a browser gives up for good after some errors, and waits long after others. */
function retry() { close(); if (view.phase === 'here') set({ phase: 'lost' }); again = window.setTimeout(open, Math.min(4000, 500 * 2 ** tries++)); }
/** The phone was asleep, or the page behind another one: its line is dead, but nothing says so. */
function wake() { if (view.phase === 'out' || document.visibilityState !== 'visible') return; if (!es || Date.now() - last > 7000) { if (view.phase === 'here') set({ phase: 'lost' }); tries = 0; open(); } }
export function start() {
  document.addEventListener('visibilitychange', wake); window.addEventListener('focus', wake); window.addEventListener('online', wake); window.addEventListener('pageshow', wake);
  window.setInterval(() => { if (es && Date.now() - last > QUIET) retry(); }, 1000); open();
}

// ── the PIN ──
const device = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android phone' : 'Android tablet') : 'Browser'; };
async function post<T>(path: string, body: unknown): Promise<{ code: number; got: T }> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 6000);
  try { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal }); return { code: r.status, got: await r.json() as T }; } finally { clearTimeout(t); }
}
/** What went wrong, in words, or null. */
export async function pair(p: string): Promise<string | null> {
  let r: Paired; try { r = (await post<Paired>('/pair', { pin: p, name: device() })).got; } catch { r = { ok: false, why: 'closed' }; const text = 'The PC does not answer. Is this phone on the same network?'; set({ phase: 'out', note: null }); return text; }
  if (r.ok) { set({ phase: 'opens', note: null }); tries = 0; open(); return null; }
  set({ phase: 'out' });
  return r.why === 'wrong' ? (r.left ? `This is not the PIN. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left.` : 'This is not the PIN. Wait a minute, then try again.')
    : r.why === 'wait' ? `Too many tries. Wait ${r.seconds > 90 ? `${Math.ceil(r.seconds / 60)} minutes` : `${r.seconds} s`}, then try again.`
    : r.why === 'full' ? 'Too many phones are paired. Remove one on the PC.' : 'Too many wrong PINs. Press New PIN on the PC, then try the new one.';
}

// ── a press ──
/** Of the show only what a phone can change, and of the hours only those that are not as they were. */
const slim = (a: ShowAsk): Press['ask'] => { if (a.do !== 'edit') return a; const was = new Set(view.said?.now?.file.hours); return { do: 'edit', rev: a.rev, file: { rows: a.file.rows.map(({ id, project, stays }) => ({ id, project, stays })), hours: a.file.hours.map(h => was.has(h) ? { id: h.id } : h) } }; };
let n = 0;
export const say = (text: string | null) => set({ note: text ? { text, n: ++n } : null });
/** One press, once. It is never kept for later: what is wanted now may be wrong in a minute. True when the PC did it. */
export async function press(ask: ShowAsk, name: string): Promise<boolean> {
  if (view.busy) return false;
  if (view.phase !== 'here') { say(`No connection: "${name}" was not sent.`); return false; }
  if (view.said?.locked) { say(`Locked: "${name}" was not done.`); return false; }
  const sent: Press = { ask: slim(ask), clock: Math.round(pcTime()), run: view.said?.run ?? '' };
  set({ busy: name, note: null, ...(ask.do === 'edit' ? { mine: ask.file } : {}) });
  try {
    const { code, got } = await post<Reply>('/ask', sent);
    set({ busy: null }); if (got.ok) return true;
    set({ mine: null }); if (code === 401) { open(); return false; }
    say(got.lost ? got.reason : `"${name}" was not done. ${got.reason}`); return false;
  } catch (e) {
    set({ busy: null, mine: null });
    // Without an answer nobody knows. To say "it did not arrive" could make somebody press Next twice.
    say(e instanceof DOMException && e.name === 'AbortError' ? `No answer to "${name}". Look at what plays before you press again.` : `"${name}" did not arrive. Press again if you still want it.`); return false;
  }
}
