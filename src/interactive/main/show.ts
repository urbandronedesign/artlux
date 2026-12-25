// The show control: the folder of the show, its player, the change of projects (stage.ts) and the phones, put together. The rules are in ix-show, the server is ix-remote.
// The show itself is in its folder. What belongs to this PC stays here: which show is open, where it was, the PIN and the paired phones.
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { checkShow, createPlayer, newProjects } from '@artlux/ix-show';
import type { Mark, Player, ShowAnswer, ShowAsk, ShowDo, ShowFile, ShowNow } from '@artlux/ix-show';
import { addProject, listProjects, makeShow, projectFolder, readShow, saveShow } from '@artlux/ix-show/folder';
import type { ShowRead } from '@artlux/ix-show/folder';
import { createRemote } from '@artlux/ix-remote';
import type { Kept } from '@artlux/ix-remote';
import type { ShowAct, ShowDone, ShowSays, StageSaid } from '../preload/stage.ts';
import { why, writeSafe } from './files.ts';
import type { Stage } from './stage.ts';

type Picture = { type: string; bytes: Uint8Array } | null;
export interface ShowOptions {
  /** On this PC. */ file: string; /** Of the phones. */ page: string; stage: Stage;
  tell(s: ShowSays): void;
  /** null: the author gave up. */ choose(what: 'make' | 'open' | 'add'): Promise<string | null>;
  /** One picture of a project, if it has one. */ picture(path: string): Promise<Picture>;
  copying(done: number, total: number): void;
  /** The author has a project on the screens now. */ room(): boolean;
  /** Nothing of the show runs any more. */ ended(): void;
  /** The browser of this PC. */ browse(url: string): void;
  /** In a test: this PC only, and a port that is free. */ listen?: { port: number; host: string };
  /** ms, in a test: when a port that was taken is tried again, and how long the countdown is. */ again?: number; count?: number;
  log(text: string): void;
}
interface State { dir: string | null; mark: Mark | null; /** It plays, and nobody has stopped it: after a crash it goes on. */ plays: boolean; /** When it went on by itself, the last times. */ again: number[]; on: boolean; /** A phone was here: Windows has asked. */ asked: boolean; kept: Kept | undefined }
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const no = (reason: string): { ok: false; reason: string } => ({ ok: false, reason }), NONE = 'No show is open.';
/** ms. So long after a change the next project begins to get ready: this one shall first come to rest. And so long before a time that is known. */
const REST = 10_000, BEFORE = 60_000, /** The port is taken, perhaps only by this app before a crash: so often it is tried again. */ AGAIN = 5000;
/** After a crash the show goes on by itself, so long (ms) after somebody can see that it will. When that was needed so often in such a time, the show itself may be the reason: then it stays dark. */
const COUNT = 10_000, OFTEN = 3, SPAN = 600_000;

export async function createShow(o: ShowOptions) {
  const raw: unknown = await readFile(o.file, 'utf8').then(JSON.parse).catch(() => null), s = isObj(raw) ? raw : {}, m = s.mark;
  const state: State = { dir: typeof s.dir === 'string' ? s.dir : null, on: s.on === true, plays: s.plays === true, again: Array.isArray(s.again) ? s.again.filter((t): t is number => typeof t === 'number') : [], asked: s.asked === true, kept: s.kept as Kept | undefined,
    mark: isObj(m) && (m.row === null || typeof m.row === 'string') && typeof m.dark === 'boolean' && Number.isFinite(m.at) ? m as unknown as Mark : null };
  let player: Player | null = null, dir: string | null = null, /** The file as it was read or written last. */ text = '', over = false, changedAt = 0, adding: AbortController | null = null, /** Undoes itself when nobody waits. */ line: Promise<unknown> = Promise.resolve(), written = '', saves: Promise<unknown> = Promise.resolve(), noted: Mark | null = null, said = '', /** Who can reach the server: the network, or only the browser of this PC. That one is never kept: at the next start it is shut. */ way: 'off' | 'net' | 'here' = 'off', theirs: NonNullable<ShowSays['theirs']> = [], edits = 0;
  let comes: { at: number; timer: NodeJS.Timeout } | null = null, /** Why it did not go on, and the room is dark. */ gave: string | null = null, /** It should go on, and its folder is not there yet: a stick, or a network that comes late. */ waits: { why: string; timer?: NodeJS.Timeout } | null = null, /** The room is being given back. A start waits for it: else the end would take away what has just begun. */ ending: Promise<void> | null = null, presses = 0, /** The change that the stage works on. */ busy_: { id: number; row: string } | null = null;
  const save = () => { const t = JSON.stringify(state, null, 1); if (t === written) return; written = t; saves = saves.then(() => writeSafe(o.file, t)).catch(e => { written = ''; console.error('[show]', e); }); };
  /** Edits: each is made from what the one before has written. */
  const inLine = <T>(f: () => Promise<T>): Promise<T> => { const p = line.then(f, f); line = p.catch(() => {}); return p; };
  const now = (): ShowNow | null => player?.now() ?? null;

  const pictures = new Map<string, Promise<Picture>>();
  function picture(project: string): Promise<Picture> {
    const at = dir;
    if (at === null || !now()?.file.rows.some(r => r.project === project)) return Promise.resolve(null);
    let p = pictures.get(project);
    if (!p) pictures.set(project, p = projectFolder(at, project).then(f => (f.ok ? o.picture(f.path) : null)).catch(() => null));
    return p;
  }
  const remote = createRemote({ now, page: o.page, kept: state.kept, keep: k => { state.kept = k; save(); }, ...(o.listen && { listen: o.listen }), changed: () => tell(),
    ask: (a, from) => { o.log(`${from.name}: ${a.do}`); return ask(a, true); },
    picture: row => { const p = now()?.file.rows.find(r => r.id === row)?.project; return p === undefined ? null : picture(p); } });
  const says = (): ShowSays => {
    const r = remote.state(), net = way === 'net', trouble = (net || !r.on ? r.problem : null) ?? (r.pairing === 'closed' ? 'Too many wrong PINs. Make a new one.' : null);
    if (r.reached && !state.asked) { state.asked = true; save(); }
    return { now: now(), ...(theirs.length && { theirs }), ...(comes && { comes: { at: comes.at } }), ...(gave !== null && { gave }), ...(waits && { waits: waits.why }), remote: { on: r.on && net, ...(state.on && !(r.on && net) && { tries: true as const }), ...(r.on && way === 'here' && { here: `http://127.0.0.1:${r.port}/` }), locked: r.locked, pin: r.pin, help: r.help, ways: (net ? r.addresses : []).map(a => ({ name: a.name, address: a.url, qr: `data:image/svg+xml,${encodeURIComponent(a.qr)}`, ...(a.virtual && { vpn: true as const }) })), devices: r.devices.map(({ id, name, here }) => ({ id, name, here })),
      ...(trouble !== null && { trouble }), ...(!state.asked && process.platform === 'win32' && { asks: true as const }) } };
  };
  /** On 127.0.0.1 no other device can come, and Windows asks nothing. */
  const reach = async (to: 'net' | 'here') => {
    if (over) return;
    way = to; await remote.start({ host: to === 'here' ? '127.0.0.1' : o.listen?.host ?? '0.0.0.0' });
    if (!remote.state().on) way = 'off';
    later();
  }, shut = async () => { way = 'off'; await remote.stop(); later(); };
  let retry: NodeJS.Timeout | undefined;
  /** The phones shall reach it and do not: nobody may be there to press anything. The browser of this PC is not thrown out for it. */
  function later(): void {
    clearTimeout(retry);
    if (over || !state.on || way === 'net') return;
    retry = setTimeout(() => { if (way !== 'off') { later(); return; } void reach('net').then(tell); }, o.again ?? AGAIN); retry.unref();
  }
  function tell(): void { if (over) return; const x = says(), t = JSON.stringify([x.now?.rev, dir, x.remote, edits, x.comes, x.gave, x.waits]); if (t === said) return; said = t; o.tell(x); remote.tell(); }

  function giveBack(ms: number): Promise<void> { const p: Promise<void> = ending = o.stage.end(ms).then(o.ended).catch(e => console.error('[show]', e)).then(() => { if (ending === p) ending = null; }); return p; }
  /** What the player wants done. When a later change has taken the place of one, the stage says nothing about the first. */
  function carry(todo: readonly ShowDo[]): void {
    for (const d of todo) {
      if (d.do === 'change') { busy_ = d; void o.stage.go(d, d.fade).catch((e): Awaited<ReturnType<Stage['go']>> => { console.error('[show]', e); return { done: false, reason: 'It could not be put on the screens.' }; }).then(r => {
        if (busy_ === d) busy_ = null;
        if (r === null) return;
        if (!r.done && 'left' in r) { hear({ is: 'left', id: d.id }); return; }
        changedAt = Date.now();
        o.log(r.done ? `${d.project}: ready after ${r.ms.ready} ms, black for ${r.ms.black} ms${r.left.length ? `, without ${r.left.join(', ')}` : ''}` : `${d.project}: ${r.reason}`);
        hear(r.done ? { is: 'changed', id: d.id } : { is: 'failed', id: d.id, reason: r.reason, ...(r.broken && { broken: true as const }) });
      }); }
      else if (d.do === 'black') void o.stage.black(d.fade).then(ok => { if (ok) hear({ is: 'changed', id: d.id }); });
      else if (d.do === 'dark') void o.stage.dark(d.on, d.fade);
      else if (d.do === 'check') void o.stage.check(d.project).catch(e => ({ reason: String(e) })).then(r => hear({ is: 'checked', row: d.row, ...r }));
      else { busy_ = null; void giveBack(500); }
    }
    // Somebody has chosen another one: they do not wait for the first.
    if (busy_ && player && player.now().row !== busy_.row) o.stage.leave();
  }
  function hear(e: Parameters<Player['tell']>[0]): void { if (!player || over) return; const t = Date.now(); carry(player.tell(e, t)); after(t); }
  function after(t: number): void {
    const k = state.mark = player?.mark(t) ?? (comes || gave !== null ? state.mark : null), plays = !!player?.now().plays || comes !== null || gave !== null;
    if (plays !== state.plays) { state.plays = plays; save(); }
    // Its time changes each second: once a minute is enough for a crash.
    if (!k || !noted || k.row !== noted.row || k.dark !== noted.dark || k.at - noted.at > 60_000) { if (k || noted) { noted = k; save(); } }
    tell();
  }
  const beat = setInterval(() => {
    if (!player || over) return;
    hear({ is: 'tick' });
    const n = player.now(), r = n.file.rows.find(r => r.id === n.next);
    if (!r || !n.plays || n.changes || Date.now() - changedAt < REST || (n.ends !== null && n.ends - Date.now() > BEFORE)) return;
    void o.stage.prepare({ row: r.id, project: r.project }).catch(e => console.error('[show]', e));
  }, 1000);

  /** As the projects call themselves. */
  const names = async (d: string, projects: string[]): Promise<Record<string, string>> => Object.fromEntries((await Promise.all([...new Set(projects)].map(async (p): Promise<[string, string][]> => {
    const f = await projectFolder(d, p), j: unknown = f.ok ? await readFile(join(f.path, 'project.json'), 'utf8').then(JSON.parse).catch(() => null) : null;
    return isObj(j) && typeof j.name === 'string' && j.name.trim() ? [[p, j.name]] : [];
  }))).flat());
  const look = async () => { const n = now(), d = dir; if (!n || d === null) return; pictures.clear(); const all = await names(d, n.file.rows.map(r => r.project)); if (d === dir) hear({ is: 'names', names: all }); };
  async function take(r: ShowRead, still = () => true): Promise<ShowDone> {
    if (!r.ok) return r;
    const all = await names(r.dir, r.file.rows.map(x => x.project));
    if (!still()) return no('');
    calm();
    pictures.clear(); theirs = []; dir = r.dir; text = r.text; noted = null;
    player = createPlayer({ file: r.file, at: Date.now(), names: all, was: state.dir === r.dir ? state.mark : null });
    const { mark } = state;
    state.dir = r.dir;
    for (const [row, reason] of Object.entries(r.missing)) player.tell({ is: 'checked', row, reason }, Date.now());
    // Until it plays, where it was is still the news of last time.
    state.mark = mark; save(); tell();
    return { ok: true };
  }

  async function ask(a: ShowAsk, far: boolean, /** From inside the app, and made from this one. */ from: ShowFile | null = null): Promise<ShowAnswer> {
    if (!player) return no(NONE);
    if (a.do === 'edit') return inLine(async () => {
      const p = player, d = dir;
      if (!p || d === null) return no(NONE);
      const fresh = newProjects(p.now().file, a.file).length > 0;
      // A phone knows no folder of this PC, and may not name one.
      if (far && fresh) return no('Projects are added on the PC.');
      const may = p.mayEdit(a.rev, a.file);
      if (!may.ok) return may;
      const s = await saveShow(d, a.file, text);
      if (!s.ok) return no(s.changed ? `${s.reason} Close the show and open it again.` : s.reason);
      text = s.text;
      if (p !== player) return no(NONE);
      const t = Date.now(), r = p.ask({ ...a, rev: p.now().rev }, t);
      if (from && r.answer.ok) theirs = [...theirs.slice(-19), { n: ++edits, was: from, is: p.now().file }];
      carry(r.todo); after(t);
      if (fresh) void look();
      return r.answer;
    });
    // Whoever presses something now has said what shall be.
    const mine = a.do === 'start' || a.do === 'stop' ? ++presses : presses;
    if (a.do === 'start' || a.do === 'stop') quiet();
    if (a.do === 'start' && ending) await ending;
    if (a.do === 'start' && mine === presses && !player?.now().plays) await look();
    // Somebody has pressed something since: that counts.
    if (a.do === 'start' && mine !== presses) return { ok: true };
    if (a.do === 'stop' && gave !== null) { gave = null; await giveBack(0); after(Date.now()); return { ok: true }; }
    const p = player, was = p?.now().plays, t = Date.now();
    if (!p) return no(NONE);
    const r = p.ask(a, t);
    if (!was && p.now().plays) { gave = null; o.stage.begin(dir!, o.room()); }
    carry(r.todo); after(t);
    return r.answer;
  }
  function quiet(): void { if (comes) { clearTimeout(comes.timer); comes = null; } }
  function calm(): void { clearTimeout(waits?.timer); waits = null; }
  /** Looked for again and again: perhaps nobody is there who could open it. */
  function waitFor(at: string, reason: string): void {
    const me = waits = { why: `The show was stopped by accident and cannot go on yet: ${reason} It is tried again every few seconds. (${at})` } as NonNullable<typeof waits>, still = () => waits === me && !over;
    console.error('[show]', me.why);
    const next = () => { me.timer = setTimeout(() => void (async () => {
      const r = await readShow(at);
      if (!still()) return;
      if (r.ok && (await take(r, still)).ok) { await goOn(); tell(); } else if (still()) next();
    })().catch(e => { console.error('[show]', e); if (still()) next(); }), o.again ?? AGAIN); };
    next();
  }
  /** The app or the PC stopped in the middle of the show, and perhaps nobody is there. */
  async function goOn(): Promise<void> {
    const t = Date.now(), late = state.again.filter(x => t - x < SPAN && x <= t);
    if (late.length >= OFTEN) {
      gave = `The app stopped ${OFTEN} times in ${SPAN / 60_000} minutes while this show played. So it did not start again, and the room is dark. Start the show, or go back.`;
      const { row } = state.mark ?? { row: null }, rows = now()?.file.rows ?? [];
      console.error(`[show] ${gave}`);
      await o.stage.empty(dir!, (rows.find(r => r.id === row) ?? rows[0])?.project ?? null).catch(e => console.error('[show]', e));
      return;
    }
    count(late);
  }
  let counted: number[] = [], shown = false;
  function count(late: number[]): void {
    const wait = o.count ?? COUNT; counted = late; quiet();
    comes = { at: Date.now() + wait, timer: setTimeout(() => {
      if (over || !comes) return;
      comes = null; state.again = [...late, Date.now()]; save();
      o.log('goes on by itself');
      void ask({ do: 'start' }, false).then(r => { if (!r.ok) o.log(r.reason); after(Date.now()); });
    }, wait) };
  }
  /** For callers inside the app, such as the assistant: they read the show, and may change its file after a click of the person. Nothing else: they start, stop and darken nothing. */
  const inside = {
    /** null: no show is open. `projects`: all in its folder, also those that are not in the list. */
    async read(): Promise<{ now: ShowNow; file: ShowFile; projects: { project: string; name: string }[]; more: boolean } | null> {
      const n = now(), d = dir;
      if (!n || d === null) return null;
      const { projects, more } = await listProjects(d), all = await names(d, projects.map(p => p.project));
      return { now: n, file: n.file, projects: projects.map(({ project, name }) => ({ project, name: all[project] ?? name })), more };
    },
    /** `rev`: of the `now` that it was made from. *Undo* in the tab Show takes it back. */
    async ask(a: Extract<ShowAsk, { do: 'edit' }>): Promise<ShowAnswer> {
      // Looked at here too: the types say nothing about what comes from a model.
      if (a?.do !== 'edit') return no('Only the list, the hours and the rules can be changed from here.');
      const c = checkShow(a.file), was = now()?.file, d = dir;
      if (!c.ok) return c;
      if (!was || d === null) return no(NONE);
      for (const p of newProjects(was, c.file)) { const f = await projectFolder(d, p); if (!f.ok) return no(`"${p}": ${f.reason}`); }
      return ask({ do: 'edit', rev: a.rev, file: c.file }, false, was);
    },
  };
  /** A show that plays is not closed by accident. */
  const busy = () => (now()?.plays || comes || gave !== null ? no('Stop the show first.') : null);

  return {
    says, ask, picture, inside, get dir() { return dir; }, get plays() { return now()?.plays ?? false; },
    /** The show of last time, and the phones. It goes on by itself only when it was stopped by accident. */
    async open(): Promise<void> { const went = state.plays; if (state.dir !== null) { const r = await take(await readShow(state.dir)); if (!r.ok) { if (went && !over) waitFor(state.dir, r.reason); else console.error('[show]', r.reason); } else if (went && !over) await goOn(); } if (state.on) await reach('net'); tell(); },
    async act(a: ShowAct): Promise<ShowDone> {
      try {
        if (a.do === 'ask') return await ask(a.ask, false);
        if (a.do === 'comes' && waits) { if (!a.on) { calm(); state.plays = false; save(); tell(); } return { ok: true }; }
        if (a.do === 'comes') { if (!comes) return { ok: true }; if (a.on) return await ask({ do: 'start' }, false); quiet(); after(Date.now()); return { ok: true }; }
        if (a.do === 'where') { const r = now()?.file.rows.find(r => r.id === a.row); if (!r || dir === null) return no('This project is not in the list any more.'); const f = await projectFolder(dir, r.project); return f.ok ? { ok: true, path: f.path } : f; }
        if (a.do === 'remote') {
          const w = a.what;
          if (w.do === 'on') { state.on = w.on; save(); if (w.on) await reach('net'); else await shut(); } else if (w.do === 'here') {
            if (!w.on) { if (way === 'here') await shut(); } else {
              if (way === 'off' && state.on) await reach('net');
              if (way === 'off') await reach('here');
              const r = remote.state();
              // As the code on the screen of the PC: the PIN behind #, and the page takes it out of its address at once.
              if (r.on) o.browse(`http://127.0.0.1:${r.port}/#pin=${r.pin}`);
            }
          } else if (w.do === 'lock') remote.lock(w.on); else if (w.do === 'pin') remote.newPin(); else remote.kick(w.device);
          tell();
          const p = remote.state().problem;
          return (w.do === 'on' || w.do === 'here') && w.on && p !== null && (w.do === 'on' || !remote.state().on) ? no(p) : { ok: true };
        }
        if (a.do === 'add') {
          if (dir === null) return no(NONE);
          if (adding) return no('Another project is being copied. One after the other.');
          const to = dir, stop = adding = new AbortController();
          try { const from = await o.choose('add'); if (from === null) return no(''); const r = await addProject({ dir: to, from, signal: stop.signal, progress: o.copying }); return r.ok ? { ok: true, project: r.project, ...(r.copied && { copied: true as const }) } : r; } finally { adding = null; }
        }
        if (busy()) return busy()!;
        if (a.do === 'close') { calm(); state.plays = false; player = null; dir = null; text = ''; theirs = []; state.dir = null; state.mark = noted = null; pictures.clear(); save(); tell(); return { ok: true }; }
        const at = await o.choose(a.do);
        if (at === null) return no('');
        const r = a.do === 'make' ? await makeShow(at) : await readShow(at);
        const t = busy() ?? await take(r);
        // Another one than the one that should go on.
        if (t.ok && state.plays) { state.plays = false; save(); }
        return t;
      } catch (e) { return no(`${why(e)}.`); }
    },
    /** From the project that plays. */
    said(w: Exclude<StageSaid, { is: 'waits' | 'save' | 'rests' }>): void { hear(w.is === 'wish' ? { is: 'signal', ...w.wish } : w); },
    /** The window has its first picture: only now somebody can press *Do not start*, so it counts from here. Once: a window that comes again and again must not hold the show back. */
    seen(): void { if (shown) return; shown = true; if (comes) { count(counted); tell(); } },
    /** Its pages died too often. */
    broken(row: string, reason: string): void { o.log(`${now()?.file.rows.find(r => r.id === row)?.project ?? row}: ${reason}`); hear({ is: 'broken', row, reason }); },
    /** The app ends: at once for the phones. `closed`: by a person, and not because the PC goes down. Then the show does not go on by itself. */
    async stop(closed = true): Promise<void> { over = true; quiet(); calm(); if (closed && state.plays) { state.plays = false; save(); } clearInterval(beat); clearTimeout(retry); adding?.abort(); await Promise.all([remote.stop(), saves]); },
  };
}
export type Show = Awaited<ReturnType<typeof createShow>>;
