// Which project plays, and when it gives way. The clock is handed in and the pictures are somebody else's work: this says what has to be done, and hears how it went.
// Nobody's hand is needed for it to go on, so each state here must have a way out: a change that nobody answers, a project that cannot be opened, a clock that is put right.
import { checkShow } from './check.ts';
import { closedOn, lastHour, nextHour, turnsOf } from './hours.ts';
import type { Came } from './hours.ts';
import type { Row, ShowAnswer, ShowAsk, ShowFile, ShowNow, Stays } from './types.ts';

/**
 * What has to be done now.
 * `change`: read and check this project; only if it can play, fade out, put it there, fade in. Then say `changed`, or `failed` with what played before still there. `black`: fade to black, and say `changed`.
 * There is never a second one of these before the answer, except when there was none for a minute: then the new one takes the place of the old one. Black needs no project: after a minute it counts as done. After `stop` no answer is expected.
 * `dark`: the blackout by hand, over whatever plays. `check`: only look if this project could play, and say `checked`.
 */
export type ShowDo = { do: 'change'; id: number; row: string; project: string; fade: number } | { do: 'black'; id: number; fade: number } | { do: 'dark'; on: boolean; fade: number } | { do: 'check'; row: string; project: string } | { do: 'stop' };
export type ShowEvent =
  /** Once a second or so. */ | { is: 'tick' }
  /** A visit in the project that plays. */ | { is: 'visit'; on: boolean }
  /** Somebody uses the table, or nobody does any more. */ | { is: 'use'; on: boolean }
  /** From the node *Show* of the project that plays. `to`: the name of a project in the list. */ | { is: 'signal'; do: 'next' | 'back' | 'go'; to?: string }
  | { is: 'changed'; id: number } | { is: 'failed'; id: number; reason: string; /** As `broken`. */ broken?: true }
  /** It was given up before anything of it was seen, because somebody chose another one: what played before plays on. */ | { is: 'left'; id: number }
  /** Its pages died again and again. Its files say nothing about that, so to look at them does not make it good: it comes in the next round, or when it has been saved. */ | { is: 'broken'; row: string; reason: string }
  /** Also without being asked. `reason`: why it cannot play; null: it can. */ | { is: 'checked'; row: string; reason: string | null; /** Since it was broken. */ saved?: true }
  /** By project. One without a name here has that of its folder. */ | { is: 'names'; names: Record<string, string> };
/** What to keep on this PC, so that the show comes back where it was after a crash. */
export interface Mark { row: string | null; dark: boolean; at: number }
export interface Player {
  now(): ShowNow;
  tell(e: ShowEvent, at: number): ShowDo[];
  /** `edit` changes the list that plays; to save it is the work of who asks. */ ask(a: ShowAsk, at: number): { answer: ShowAnswer; todo: ShowDo[] };
  /** Would `edit` be taken? To be asked before the file is saved. */ mayEdit(rev: number, file: ShowFile): ShowAnswer;
  /** Null: the show does not play. */ mark(at: number): Mark | null;
}

const MINUTE = 60_000;
/** Two fades of 10 s and 10 s for the films are 30 s. */
const LATE = MINUTE, AGAIN = MINUTE;
/** A project that says *Next* in its first moment, and one after it that does the same, would flash. */
const FIRST = 1000;
/** null: black. */
type To = string | null;
interface Way { to: To; why: 'start' | 'hour' | 'order' | 'hand' | 'go'; /** Of `hand`: if this one cannot play, the one after it. */ dir?: 1 | -1; /** Of an hour: its id, for who takes turns from now on. */ by?: string }
interface Going extends Way { id: number; since: number; /** Who said it before. */ was: string | null }
/** How long this row stays: as the turns say, or the list. */
export const staysNow = (now: Pick<ShowNow, 'file' | 'turns'>, row: string | null): Stays | undefined => now.turns?.find(t => t.row === row)?.stays ?? now.file.rows.find(r => r.id === row)?.stays;

export function createPlayer({ file: first, at: begun, names: known = {}, was = null }: { /** One that `checkShow` let pass. */ file: ShowFile; at: number; names?: Record<string, string>; /** The show starts where it was, unless an hour has come since. */ was?: Mark | null }): Player {
  let file = first, fileRev = 1, names = new Map(Object.entries(known)), last = begun;
  let plays = false, paused = false, dark = false, /** An hour puts an end to the blackout, as soon as there is a picture. */ lift = false;
  /** What is on the screens. Black: on purpose. */
  let row: string | null = null, black = false, began = 0, stopped = 0, visits = 0, said = false;
  let visit = false, use = false, waits: number | null = null, /** It has waited, and does not begin to wait again when the next project cannot be opened. */ waited = false;
  /** Where the order goes on when no row plays: after this one. -1: from the top. */
  let place = -1, /** The hour that said who takes turns. Read from the file each time, so that an edit counts at once. */ by: string | null = null;
  let ids = 0, going: Going | null = null, /** Nobody answered in time, and nothing has begun since: if it comes late after all, its pictures are on the screens. */ lost: Going | null = null, wish: Way | null = null, due: Came | null = null, seen = begun, soon = nextHour(file, begun);
  const bad = new Map<string, { reason: string; at: number; /** Since when, if its pages died. */ broken?: number }>(), looked = new Set<string>();
  let looks: { row: string; since: number } | null = null;

  const rowOf = (id: string | null): Row | undefined => file.rows.find(r => r.id === id), turns = () => turnsOf(file, by);
  /** Who comes one after the other now: the turns of the hour, or the whole list. */
  const line = (): Row[] => turns()?.map(t => rowOf(t.row)!) ?? file.rows, index = (id: string) => line().findIndex(r => r.id === id);
  const good = (r: Row) => !r.off && !bad.has(r.id), nameOf = (r: Row) => names.get(r.project) ?? r.project.split('/').at(-1)!;
  /** Of several that take turns the first one that can play. */
  const toOf = ({ hour: { do: d } }: Came): To => { if ('black' in d) return null; const l = d.turns?.map(t => rowOf(t.row)).filter(r => r && !r.off) ?? []; return (l.find(r => good(r!)) ?? l[0])?.id ?? d.start; };

  /** The first good row from there on, the one at `from` last. `end`: after the last row. undefined: there is no other. */
  const forward = (from: number, end: ShowFile['after']): To | undefined => {
    const l = line(), n = l.length;
    for (let k = 1; k <= n; k++) { if (from + k === n && end !== 'again') return end === 'black' ? null : undefined; const r = l[(from + k + n) % n]!; if (good(r)) return r.id; }
    return undefined;
  };
  const other = (id: To | undefined) => (id !== undefined && id === row ? undefined : id);
  /** What comes by the order. */
  const order = () => other(forward(index(row!), file.after));
  /** Nothing plays, and nobody wanted black: anything that can. */
  const any = () => forward(Math.max(0, place) - 1, 'again') ?? file.rows.find(good)?.id;
  /** What *Next* and *Back* mean, seen from where the show is on its way to: two quick presses are two rows. */
  function hand(dir: 1 | -1): To | undefined {
    const on = wish ?? going, here = on ? on.to : row, l = line(), n = l.length, t = here === null ? place : index(here);
    // By hand one also gets on from the last row of a show that stays there.
    if (dir === 1) { const x = forward(t, here !== null && file.after === 'black' ? 'black' : 'again'); return x === here ? undefined : x; }
    for (let k = here === null || t < 0 ? 0 : 1; k < n; k++) { const r = l[(((t - k) % n) + n) % n]!; if (good(r)) return r.id; }
    return undefined;
  }
  const staysOf = (id: string | null) => staysNow({ file, turns: turns() ?? undefined }, id);
  const played = (at: number) => (paused ? stopped : at) - began;
  const dies = () => row !== null && bad.get(row)?.broken !== undefined;
  /** A round is over for those that were broken when what came after them gives way. */
  const mend = (at: number) => { for (const [id, b] of bad) if (b.broken !== undefined && id !== row && b.broken <= at) { bad.delete(id); looked.delete(id); } };
  function up(at: number): boolean {
    const s = staysOf(row)!;
    return said || (s.for === 'minutes' ? played(at) >= s.n * MINUTE : s.for === 'visits' && visits >= s.n);
  }
  /** From one that dies: somewhere else, also when the order would stay here. */
  const away = () => { const to = order(); if (to !== undefined) return to; const x = other(any()); if (x === undefined) mend(began); return x ?? other(any()); };
  const again = (at: number) => { began = stopped = at; visits = 0; said = waited = false; };

  function begin(w: Way, at: number, todo: ShowDo[]): void {
    waits = lost = null; waited = true; going = { ...w, id: ++ids, since: at, was: by };
    if (w.by !== undefined) { by = w.by; if (row === null && turns()) place = -1; }
    if (w.why === 'hour') lift = w.to !== null;
    const r = rowOf(w.to);
    todo.push(r ? { do: 'change', id: ids, row: r.id, project: r.project, fade: r.fade ?? file.fade } : { do: 'black', id: ids, fade: file.fade });
  }
  function came(at: number): void {
    const { to } = going!;
    if (to === null) { if (row !== null) place = index(row); black = true; } else { black = false; bad.delete(to); place = index(to); }
    row = to; going = null; visit = false; looked.clear(); again(at);
  }
  function failed(reason: string, at: number, broken = false): void {
    const { to, why, dir, was } = going!;
    going = null;
    // Black needs no project, so it cannot fail.
    if (to === null) { going = { to, why, id: ids, since: at, was }; return came(at); }
    bad.set(to, { reason, at, ...(broken && { broken: at }) }); looked.add(to);
    // A new project was due and there is only black: then another one is better than none. What plays goes on.
    if (row === null && (why === 'hour' || why === 'start')) { black = false; place = index(to); }
    // One of several that take turns: then the next of them. If none can, all is as before.
    else if (why === 'hour' && !wish) { const r = turns()?.find(t => good(rowOf(t.row)!)); if (r && r.row !== row) wish = { to: r.row, why }; else if (!r) by = was; }
    if (dir && !wish) { const t = hand(dir); if (t !== undefined) wish = { to: t, why, dir }; }
  }
  /** The clock of the PC was put back: what has passed has passed. */
  function clock(at: number): number {
    if (!Number.isFinite(at)) return last;
    const back = last - at;
    if (back > 0) {
      began -= back; stopped -= back; if (waits !== null) waits -= back; if (going) going.since -= back; if (looks) looks.since -= back; for (const b of bad.values()) { b.at -= back; if (b.broken !== undefined) b.broken -= back; }
      // By more than a moment: the hours of the time that comes again count again.
      if (back > MINUTE) seen = at;
      soon = nextHour(file, at);
    }
    return (last = at);
  }
  function hours(at: number): void {
    if (!soon || at < soon.at) return;
    const c = lastHour(file, at);
    soon = nextHour(file, at);
    if (!plays || !c || c.at <= seen) return;
    seen = at; due = c; wish = null; mend(at);
    // A pause that somebody forgot in the evening must not hold up the next morning.
    if (paused) { began += at - stopped; paused = false; }
  }
  /** One thing at a time, the most pressing first. */
  function step(at: number, todo: ShowDo[]): void {
    hours(at);
    if (!plays) return;
    if (going && at - going.since >= LATE) { const g = going; failed('It did not answer.', at); lost = g; }
    if (!going) {
      // It plays already: nobody sees a change, only its time begins again.
      if (due && !wish && toOf(due) === row && (row !== null || black)) { by = due.hour.id; if (row !== null) { place = index(row); again(at); lift = true; } due = null; }
      // Known to be bad (looked at each minute): there is nothing to wait for, and what plays goes on.
      if (due && !wish && row !== null && bad.has(toOf(due) ?? '')) { due = null; lift = true; }
      if (wish) { const w = wish; wish = null; begin(w, at, todo); } else {
        const next: Way | null = due ? { to: toOf(due), why: 'hour', by: due.hour.id } : null, after = row === null ? (black ? undefined : any()) : dies() ? away() : !paused && up(at) ? (mend(began), order()) : undefined, w = next ?? (after === undefined ? null : { to: after, why: row === null ? 'start' : 'order' });
        if (!w) { waits = null; waited = false; }
        else if (row !== null && file.polite > 0 && !waited && (visit || use) && !dies() && (due || !said) && at < (waits ?? at) + file.polite * MINUTE) waits ??= at;
        else { due = null; begin(w, at, todo); }
      }
    }
    if (lift && !going && row !== null) { lift = false; if (dark) { dark = false; todo.push({ do: 'dark', on: false, fade: file.fade }); } }
    look(at, todo);
  }
  /** The next one is looked at before its turn, and a bad one again each minute: somebody may have put it right. One at a time, and not while the pictures change. */
  function look(at: number, todo: ShowDo[]): void {
    if (looks && at - looks.since >= LATE) looks = null;
    if (looks || going) return;
    const next = due ? toOf(due) : hand(1), hour = soon ? toOf(soon) : null, fresh = [next, hour].find(id => id != null && id !== row && !looked.has(id) && !bad.has(id));
    const old = [...bad].filter(([, b]) => at - b.at >= AGAIN).sort((a, b) => a[1].at - b[1].at)[0]?.[0], r = rowOf(fresh ?? old ?? null);
    if (r) { looks = { row: r.id, since: at }; looked.add(r.id); todo.push({ do: 'check', row: r.id, project: r.project }); }
  }

  let shown: ShowNow, key = '';
  function show(at: number): void {
    const on = wish ?? going, s = staysOf(row), then = plays && !on && row !== null ? order() : undefined, who = plays ? turns() : null, shut = closedOn(file, at), next = !plays ? undefined : due && !going ? toOf(due) : hand(1);
    const now = {
      plays, paused, dark, row: on ? on.to : row, began: on || row === null ? null : began, visitsLeft: s?.for === 'visits' && then !== undefined && !on ? Math.max(0, s.n - visits) : null,
      ends: s?.for === 'minutes' && then !== undefined && !paused && waits === null ? began + s.n * MINUTE : null, left: s?.for === 'minutes' && then !== undefined && paused ? Math.max(0, s.n * MINUTE - played(at)) : null,
      waits: waits === null ? null : waits + file.polite * MINUTE, changes: !!on, ...who && { turns: who }, ...shut && { closed: shut }, next: next ?? null, hour: soon && { id: soon.hour.id, at: soon.at },
      bad: Object.fromEntries([...bad].map(([id, b]) => [id, b.reason])), names: Object.fromEntries(file.rows.map(r => [r.id, nameOf(r)])),
    }, k = `${fileRev}${JSON.stringify(now)}`;
    if (k !== key) { key = k; shown = { rev: (shown?.rev ?? 0) + 1, file, at, ...now }; }
  }
  show(begun);

  const no = (reason: string): ShowAnswer => ({ ok: false, reason }), yes: ShowAnswer = { ok: true };
  function mayEdit(rev: number, next: ShowFile): ShowAnswer {
    // Not each `rev`: that a project has changed since is no reason to refuse the hours.
    if (!(rev >= fileRev && rev <= shown.rev)) return no('Somebody else has just changed this show. Look at it again, and then change it.');
    for (const id of plays ? [row, going?.to, wish?.to] : []) {
      const was = rowOf(id ?? null), r = was && next.rows.find(r => r.id === was.id);
      if (was && r?.project !== was.project) return no(`"${nameOf(was)}" plays now. Go to another project first, and then ${r ? 'change' : 'remove'} it.`);
    }
    return yes;
  }
  function edit(rev: number, raw: ShowFile, at: number): ShowAnswer {
    const c = checkShow(raw);
    if (!c.ok) return no(c.reason);
    const may = mayEdit(rev, c.file), old = file;
    if (!may.ok || JSON.stringify(c.file) === JSON.stringify(old)) return may;
    const before = line(), at0 = before[place]?.id;
    file = c.file; fileRev = shown.rev + 1;
    for (const r of old.rows) if (rowOf(r.id)?.project !== r.project) { bad.delete(r.id); looked.delete(r.id); if (looks?.row === r.id) looks = null; }
    // Its row is gone: the order goes on with the one that has its place now.
    if (at0 !== undefined) { const n = index(at0); place = n >= 0 ? n : before.slice(0, place).filter(r => index(r.id) >= 0).length - 1; }
    // A closed day is not an hour of the file. One that is written down for today begins now.
    const c0 = lastHour(file, at);
    if (due?.hour.id === '' || (closedOn(file, at) && !closedOn(old, at))) due = plays && c0?.hour.id === '' ? c0 : null;
    else if (due) { const h = file.hours.find(h => h.id === due!.hour.id), to = toOf(due); if (!h || JSON.stringify(h) !== JSON.stringify(due.hour) || (to !== null && (!rowOf(to) || rowOf(to)!.off))) due = null; }
    // An hour that is written down now for this morning is for tomorrow.
    seen = at; soon = nextHour(file, at);
    return yes;
  }
  function start(id: string | undefined, at: number, todo: ShowDo[]): ShowAnswer {
    if (id !== undefined && !rowOf(id)) return no('This project is not in the list any more.');
    if (plays) { if (id !== undefined) go(id); return yes; }
    if (id === undefined && file.rows.every(r => r.off)) return no(file.rows.length ? 'All projects of this show are switched off.' : 'There is no project in this show yet.');
    const c = lastHour(file, at), kept = id === undefined && was && (!c || c.at <= was.at) && (was.row === null || (rowOf(was.row) && !rowOf(was.row)!.off)) ? was : null;
    clear(); plays = true; by = c?.hour.id ?? null; seen = at; dark = kept?.dark ?? false; was = null;
    if (dark) todo.push({ do: 'dark', on: true, fade: 0 });
    const to = id !== undefined ? id : kept ? kept.row : c ? toOf(c) : undefined;
    if (to !== undefined) wish = { to, why: 'start' };
    return yes;
  }
  /** Not `use`: the table does not know if a show plays. */
  function clear(): void { plays = paused = dark = lift = black = visit = said = waited = false; row = going = wish = due = waits = looks = lost = by = null; place = -1; visits = 0; bad.clear(); looked.clear(); }
  function go(id: string): void { if ((wish ?? going)?.to !== id) { wish = { to: id, why: 'go' }; due = null; } }

  return {
    now: () => shown, mayEdit,
    // Nothing could play: then the start looks for something again.
    mark: at => (plays && (row !== null || black || going || wish) ? { row: wish ? wish.to : going ? going.to : row, dark, at } : null),
    tell(e, t) {
      const at = clock(t), todo: ShowDo[] = [];
      if (e.is === 'use') use = e.on;
      else if (e.is === 'visit') { if (visit && !e.on && !paused && !going && row !== null) visits++; visit = e.on; }
      else if (e.is === 'names') names = new Map(Object.entries(e.names));
      else if (e.is === 'changed') { 
        if (going?.id === e.id) came(at);
        else if (lost?.id === e.id) {
          const l = lost;
          lost = null;
          if (l.to === null || rowOf(l.to)) { if (l.by !== undefined) by = l.by; going = l; came(at); } else if (row !== null) wish ??= { to: row, why: 'go' };
        }
      }
      else if (e.is === 'failed') { if (going?.id === e.id) failed(e.reason, at, e.broken); }
      else if (e.is === 'left') { if (going?.id === e.id) { by = going.was; going = null; /* Back to the one that is still there: nobody needs to see it begin again. */ if (wish && row !== null && wish.to === row) { wish = null; again(at); } } }
      else if (e.is === 'broken') { const p = rowOf(e.row)?.project; if (plays) for (const r of file.rows) if (r.project === p) { bad.set(r.id, { reason: e.reason, at, broken: at }); looked.add(r.id); } }
      else if (e.is === 'checked') { if (looks?.row === e.row) looks = null; if (rowOf(e.row)) { looked.add(e.row); const b = bad.get(e.row); if (e.reason !== null) bad.set(e.row, { reason: e.reason, at }); else if (b?.broken === undefined || e.saved) bad.delete(e.row); else b.at = at; } }
      // What a project says while it goes, or while the operator holds the show, does not count.
      else if (e.is === 'signal' && plays && row !== null && !going && !wish && !paused && at - began >= FIRST) {
        // The hour waits for the visitor, and the project says that it is done with them.
        if (due) waited = true;
        else if (e.do === 'next') said = true;
        else if (e.do === 'back') { const to = hand(-1); if (to !== undefined) wish = { to, why: 'hand', dir: -1 }; } else {
          const n = file.rows.length, i = file.rows.findIndex(r => r.id === row), want = (e.to ?? '').trim().toLowerCase(), r = Array.from({ length: Math.max(0, n - 1) }, (_, k) => file.rows[(i + 1 + k) % n]!).find(r => good(r) && nameOf(r).trim().toLowerCase() === want);
          if (r) wish = { to: r.id, why: 'go' };
        }
      }
      step(at, todo); show(at);
      return todo;
    },
    ask(a, t) {
      const at = clock(t), todo: ShowDo[] = [];
      // An hour that came just before the press counts first: the press is the later one.
      hours(at);
      const answer = ((): ShowAnswer => {
        if (a.do === 'start') return start(a.row, at, todo);
        if (a.do === 'edit') return edit(a.rev, a.file, at);
        if (a.do === 'stop') { if (plays) { clear(); todo.push({ do: 'stop' }); } return yes; }
        if (!plays) return no('The show does not play.');
        if (a.do === 'go') { if (!rowOf(a.row)) return no('This project is not in the list any more.'); go(a.row); return yes; }
        if (a.do === 'pause') { if (a.on !== paused) { if (a.on) stopped = at; else began += at - stopped; paused = a.on; } return yes; }
        if (a.do === 'dark') { lift = false; if (a.on !== dark) { dark = a.on; todo.push({ do: 'dark', on: dark, fade: file.fade }); } return yes; }
        // It waits for a visitor, and the operator does not.
        if (a.do === 'next' && due && !going) { wish = { to: toOf(due), why: 'hour', by: due.hour.id }; due = null; return yes; }
        const dir = a.do === 'next' ? 1 : -1;
        let to = hand(dir);
        // Nobody else is left: then those that were broken get another try.
        if (to === undefined) { mend(began); to = hand(dir); }
        if (to === undefined) return no('There is no other project that can play.');
        wish = { to, why: 'hand', dir }; due = null;
        return yes;
      })();
      step(at, todo); show(at);
      return { answer, todo };
    },
  };
}
