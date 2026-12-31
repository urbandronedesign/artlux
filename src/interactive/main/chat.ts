// The chat in the app: a beginner says what they want, a model of their choice makes a proposal with the tools of an assistant (main/assistant.ts), and nothing is in the piece before *Accept*.
// It does not use the door for other programs, and works while that one is closed. Here: which model, its key, what was said for which project. No Electron.
import { readFileSync } from 'node:fs';
import { chmod } from 'node:fs/promises';
import { addressOf, canSee, farmHost, CLAUDE_MODELS, CLAUDE_URL, createTalk, isClaude, listModels, SYSTEM, Trouble, wordsOf } from '@artlux/ix-chat';
import type { Check, Farm, Limits, Model, Outcome, Shown, Talk } from '@artlux/ix-chat';
import type { Tools } from '@artlux/ix-mcp';
import { plain } from '@artlux/ix-mcp/border';
import type { Decided } from '../preload/assistant.ts';
import { SAYS, tongueOf } from '../preload/chat-says.ts';
import type { Tongue } from '../preload/chat-says.ts';
import type { ChatAct, ChatLine, ChatNow, Found, ModelKind } from '../preload/chat.ts';
import type { Inside } from './assistant.ts';
import { createLink, markOf, sameName } from './farm-link.ts';
import type { LinkOptions } from './farm-link.ts';
import type { GivenDesk } from './given.ts';
import { SHOWN } from '../preload/given.ts';
import type { Chip, Given } from '../preload/given.ts';
import { why, writeSafe } from './files.ts';
import { answers } from './models-near.ts';

/** What the system of this PC seals, nobody else on it can read. Null: it cannot, and then a key lives only as long as the app. */
export interface Seal { close: (text: string) => string; open: (sealed: string) => string }
export interface ChatOptions {
  /** In the profile of this Windows user, never in a project. */
  file: string; seal: Seal | null;
  inside: (who: Inside) => Promise<Tools>; check: Check;
  /** The wait before a question is asked again. */ pause?: (ms: number, signal: AbortSignal) => Promise<void>;
  /** The person has clicked under a schedule. */ decideShow?: (name: string, take: boolean) => Promise<void>;
  /** This talk has ended: what it proposed, and nobody has answered, goes too. */ drop?: (talk: string) => void;
  /** Files that the person gives, before they are in the project. */ given?: GivenDesk;
  tell: (now: ChatNow) => void;
  /** Hears the machines of the network that answer. */
  listen: (heard: (f: Farm) => void) => () => void; times?: LinkOptions['times'];
  /** The machine at an address that the person has written. Null: no LlmOnLan answers there. */ ask?: (host: string) => Promise<Farm | null>;
  /** Looks for programs on this PC until `signal`, or until it has seen all it can. */
  find: (found: (f: Found) => void, signal: AbortSignal) => Promise<void>;
  claude?: string; limits?: Partial<Limits>;
}
interface Choice { kind: ModelKind; /** The machine wants a password. */ locked?: boolean; /** Of the farm. */ name: string; url: string; model: string; models: string[]; room?: number }
interface Kept { /** Anything but a machine of the network. */ choice: Choice | null; /** The machine used last, by its name: its address is heard again each time. `hand`: the person has chosen it. */ farm: { name: string; model: string; hand: boolean; /** It wanted a password: another one with its name does not get the talk. */ locked?: boolean } | null; /** Where the person has said that a machine is: it is asked there again and again, as if it was heard. */ at: string | null; /** The person wants no chat. */ off: boolean; /** The panel was open. */ open: boolean; /** Sealed, by `lock`. */ keys: Record<string, string>; agreed: string[]; /** Models that were asked once if they see pictures. */ eyes: Record<string, boolean> }
type New<T> = T extends unknown ? Omit<T, 'id'> : never;
interface Waits { room: Room; gone: boolean; stop: () => void }
interface Room { /** In which the person has written last. */ tongue: Tongue; /** The name of this talk: its proposals grow, those of another one do not. */ no: string; lines: ChatLine[]; talk: Talk | null; /** With which model it was begun. */ of: string; model: Model | null; news: string[]; /** The person has pointed at another model in the middle: it hears the last messages. By its lock: whoever comes there by itself does not. */ carry: string | null; /** For the next message. */ chips: Chip[] }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v), MAX_WORDS = 8000, MAX_KEY = 500, MAX_LINES = 400, MAX_CHATS = 20, MAX_SHOWN = 20_000, MAX_PICTURE = 4e6, /** What the notice says. Another number: it is read again. 2: pictures that the person shows go there. */ NOTICE = 2;
const claudeName = (id: string) => CLAUDE_MODELS.find(m => m.id === id)?.name ?? id;

export function createChat(o: ChatOptions) {
  const claude = o.claude ?? CLAUDE_URL;
  let kept: Kept = { choice: null, farm: null, at: null, off: false, open: false, keys: {}, agreed: [], eyes: {} };
  try {
    const k = JSON.parse(readFileSync(o.file, 'utf8')) as Record<string, unknown>, c = k.choice, strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    if (k.notice === NOTICE) kept.agreed = strings(k.agreed); if (isObj(k.eyes)) kept.eyes = Object.fromEntries(Object.entries(k.eyes).filter((e): e is [string, boolean] => typeof e[1] === 'boolean').slice(-100)); if (isObj(k.keys)) kept.keys = Object.fromEntries(Object.entries(k.keys).filter((e): e is [string, string] => typeof e[1] === 'string'));
    if (typeof k.at === 'string' && farmHost(k.at) === k.at) kept.at = k.at; kept.off = k.off === true; kept.open = k.open === true;
    // Before 2026-12-26 a machine was kept with its address.
    const f = isObj(k.farm) ? k.farm : isObj(c) && c.kind === 'farm' ? { ...c, hand: true } : null; if (f && typeof f.name === 'string' && plain(f.name, 60)) kept.farm = { name: plain(f.name, 60), model: String(f.model ?? '').slice(0, 100), hand: f.hand === true, ...(f.locked === true && { locked: true }) };
    if (isObj(c) && (c.kind === 'claude' || c.kind === 'other') && typeof c.url === 'string' && typeof c.model === 'string') {
      const a = addressOf(c.url);
      if (c.kind === 'claude' ? isClaude(c.model) : a.ok && a.url === c.url) kept.choice = { kind: c.kind, name: plain(String(c.name ?? ''), 60), url: c.kind === 'claude' ? claude : c.url, model: c.model, models: strings(c.models), ...(typeof c.room === 'number' && { room: c.room }) };
    }
  } catch { /* The first time, or damaged: one chooses again. */ }
  /** The keys that work now, open, and only in this process. */
  const keys = new Map<string, string>();
  for (const [url, sealed] of Object.entries(kept.keys)) try { if (o.seal) keys.set(url, o.seal.open(sealed)); } catch { /* Of another user or another PC: one writes it again. */ }
  const keep = async (c: Partial<Kept>) => { kept = { ...kept, ...c }; await writeSafe(o.file, JSON.stringify({ ...kept, notice: NOTICE })); await chmod(o.file, 0o600).catch(() => {}); };

  // ── what was said, for each project, while the app runs ──
  const rooms = new Map<string, Room>(), sent = new Set<string>();
  let at = 'none', session = -1, notGiven: string | null = null, ids = 0, over = false, looking: AbortController | null = null, found: Found[] = [], trouble: string | null = null, answering: { stop: AbortController; room: Room; over: Promise<void> } | null = null, /** A message that waits for the end of something. */ waiting: Waits | null = null;
  const room = (): Room => { let r = rooms.get(at); if (!r) { rooms.set(at, r = { tongue: 'en', no: `talk${++ids}`, lines: [], talk: null, of: '', model: null, news: [], carry: null, chips: [] }); if (rooms.size > MAX_CHATS) rooms.delete(rooms.keys().next().value!); } return r; };
  /** To whom the person has said OK, and whose key it is. The address of a machine in a network belongs to another one tomorrow: that one gets neither the password nor the talk. */
  const lock = (c: { kind: ModelKind; url: string; name: string; locked?: boolean }) => (c.kind === 'farm' ? markOf({ ...c, locked: !!c.locked }) : c.url), keyOf = (f: Farm) => (f.locked ? keys.get(markOf(f)) : undefined);
  /** Those that call out, and the one whose address was written. */
  const listen = (heard: (f: Farm) => void) => {
    const stop = o.listen(heard); let off = false;
    const ask = async () => { const { at } = kept, f = at !== null && o.ask ? await o.ask(at) : null; if (f && !off && at === kept.at) heard(f); }, beat = setInterval(() => void ask(), o.times?.again ?? 5000);
    beat.unref(); void ask();
    return () => { off = true; clearInterval(beat); stop(); };
  };
  const link = createLink({ listen, check: f => answers(f, keyOf(f)), hand: () => (kept.farm?.hand ? kept.farm.name : null), wants: () => !kept.off && kept.choice === null, trusted: f => !kept.farm?.locked || !sameName(f.name, kept.farm.name) || keyOf(f) !== undefined, free: () => answering?.room !== room() && !room().lines.length, changed: () => changed(), ...(o.times && { times: o.times }) });
  /** Who answers now, or would if it was there. */
  const choice = (): Choice | null => {
    if (kept.off) return null;
    const f = kept.choice ? null : link.last, had = f && kept.farm && sameName(kept.farm.name, f.name) ? kept.farm.model : '';
    return f ? { kind: 'farm', name: f.name, url: f.url, model: f.models.includes(had) ? had : f.models[0]!, models: f.models, locked: f.locked, ...(f.room && { room: f.room }) } : kept.choice;
  };
  /** What goes there has been read and answered with OK. A machine of the network connects without a question, but gets nothing before. */
  const agreed = (c: Choice | null) => !!c && kept.agreed.includes(lock(c));
  /** Anybody can announce a model called `toString`. */
  const realName = (f: Farm, id: string): string => (f.real && Object.hasOwn(f.real, id) ? f.real[id]! : id);
  // ── who sees pictures ──
  let trying: { of: string; stop: AbortController; over: Promise<void> } | null = null;
  /** Those where it could not be found out: not again for each click. */
  const unsure = new Set<string>();
  const halt = () => { waiting?.stop(); answering?.stop.abort(); trying?.stop.abort(); };
  /** With its real name: under the same word there may be another model tomorrow. */
  const eyeOf = (c: Choice): string => `${lock(c)} ${c.kind === 'farm' && link.last ? realName(link.last, c.model) : c.model}`;
  const eyes = (c: Choice | null): boolean | 'asks' | null => (!c ? null : c.kind === 'claude' ? true : trying?.of === eyeOf(c) ? 'asks' : Object.hasOwn(kept.eyes, eyeOf(c)) ? kept.eyes[eyeOf(c)]! : null);
  const modelOf = (c: Choice): Model => { const key = c.kind === 'farm' ? (link.on ? keyOf(link.on) : undefined) : keys.get(c.url); return { kind: c.kind === 'claude' ? 'claude' : 'openai', url: c.url, model: c.model, ...(key && { key }), ...(c.room && { room: c.room }), ...(eyes(c) === false && { blind: true }) }; };
  /** Asks it once, with a small known picture, as soon as there is one to show. */
  function tryEyes(): void {
    const c = choice();
    if (over || trying || answering || !c || !agreed(c) || eyes(c) !== null || c.kind === 'farm' && !link.on || !room().chips.some(x => x.sees)) return;
    const of = eyeOf(c), stop = new AbortController(); if (unsure.has(of)) return;
    trying = { of, stop, over: canSee(modelOf(c), stop.signal).then(async v => { if (v === null && !stop.signal.aborted) unsure.add(of); if (v !== null && !over) await (line = line.then(() => keep({ eyes: { ...kept.eyes, [of]: v } })).catch(e => { console.error('[chat]', e); })); }).finally(() => { trying = null; const c = choice(); /* Another model came meanwhile. */ if (c && eyeOf(c) !== of && !waiting) tryEyes(); changed(); }) };
    changed();
  }
  const now = (): ChatNow => {
    const c = choice(), name = c && (c.kind === 'claude' ? claudeName(c.model) : c.kind === 'farm' ? c.name : c.model);
    return { model: c && { kind: c.kind, name: name!, model: c.model, models: c.kind === 'claude' ? CLAUDE_MODELS.map(m => ({ ...m })) : c.models.map(id => ({ id, name: c.kind === 'farm' && link.last ? realName(link.last, id) : id })), mark: lock(c), where: c.kind === 'claude' ? 'Anthropic, on the internet' : c.kind === 'farm' ? 'in this network' : new URL(c.url).host },
      key: c && keys.has(lock(c)) ? (Object.hasOwn(kept.keys, lock(c)) ? 'kept' : 'now') : null, agreed: agreed(c), auto: kept.choice === null && !kept.farm?.hand, claude: keys.has(claude), carries: !!c && room().carry === lock(c), talk: room().no, tongue: room().tongue, busy: answering?.room === room() || waiting?.room === room(), lines: room().lines, given: room().chips, eyes: eyes(c), notGiven, looking: looking !== null, found: [...link.farms().map((f): Found => ({ kind: 'farm', name: f.name, url: f.url, models: f.models.map(id => { const s = kept.eyes[`${markOf(f)} ${realName(f, id)}`]; return { id, name: realName(f, id), ...(typeof s === 'boolean' && { sees: s }) }; }), locked: f.locked, closed: f.locked && keyOf(f) === undefined, ...(f.room && { room: f.room }), ...(f.full !== undefined && { full: f.full, waiting: f.waiting ?? 0 }) })), ...found], trouble, link: link.link(), at: kept.at, off: kept.off, open: kept.open };
  };
  // Words come many times in a second; the window draws no faster than this.
  let due: ReturnType<typeof setTimeout> | undefined;
  const changed = () => { if (!over) due ??= setTimeout(() => { due = undefined; if (!over) o.tell(now()); }, 40); };
  const add = (r: Room, l: New<ChatLine>) => { const x = { id: ++ids, ...l } as ChatLine; r.lines.push(x); if (r.lines.length > MAX_LINES) r.lines.splice(0, r.lines.length - MAX_LINES); changed(); return x; };

  // ── files that come with a message ──
  const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);
  /** What the model hears of them: never where they lie. */
  const about = (l: Given[]): string => (l.length ? `[ArtLux: the person gives ${l.length === 1 ? 'a file' : 'files'} with this message: ${l.map(g => `${JSON.stringify(g.file)} (${[g.kind, g.inside, size(g.size), g.wrong].filter(Boolean).join(', ')})`).join('; ')}. Use ${l.length === 1 ? 'it' : 'them'} by exactly this name, as any file of the project: Accept copies ${l.length === 1 ? 'it' : 'them'} into the project.]\n` : '');
  /** And of pictures that it looks at, or cannot. */
  const seen = (l: Given[], blind: boolean): string => (l.length ? `[ArtLux: the person shows ${l.length === 1 ? 'a picture' : `${l.length} pictures`} with this message: ${l.map(g => JSON.stringify(g.name)).join(', ')}. ${blind ? 'You cannot see pictures: say so in one sentence, and ask the person to say in words what is in it, or to choose another model beside Send. Do not guess.' : 'Before you use any tool, say in two or three short sentences what you read in it. Each screen, strip and puck that is drawn there is wanted: make the ones that the room does not have yet, with the names in the drawing.'}]\n` : '');
  /** Of sketches: they are in the project by now. */
  const built = (l: readonly string[], blind: boolean): string => (l.length ? `[ArtLux: the person wants the piece built from ${l.length === 1 ? 'a sketch' : 'sketches'}, kept in the project as ${l.map(f => JSON.stringify(f)).join(', ')}. No node can use it. ${blind ? 'You cannot see pictures: "picture" and "see" with "beside" still tell its colours, places and differences in numbers.' : 'Look at it with "picture", take shapes out of it with "trace", and compare with "see" and "beside" after each change.'}]\n` : '');
  async function give(paths: unknown, talk: unknown, ways: unknown): Promise<void> {
    const r = room(), n = session;
    if (talk !== undefined && talk !== r.no) return;
    notGiven = null;
    if (!o.given || !Array.isArray(paths)) return;
    const no: string[] = [];
    unsure.clear();
    for (const [i, p] of paths.slice(0, 100).entries()) { const way: unknown = Array.isArray(ways) ? ways[i] : ways; if (p === '') { no.push('This picture is no file yet. Save it, and give it again.'); continue; } const g = await o.given.look(n, String(p)); if (g.ok) { if (room() === r) for (const x of g.given) { if (r.chips.some(c => c.id === x.id)) continue; /* Written over since: the newer one takes its place. */ r.chips = r.chips.filter(c => c.file !== x.file); const see = x.kind === 'image' && !x.wrong && (way === 'file' || way === 'paste') && r.chips.filter(c => c.sees).length < SHOWN; r.chips.push({ ...x, sees: see, goes: way !== 'paste' || !see }); } } else if (!no.includes(g.reason)) no.push(g.reason); }
    if (no.length && room() === r) notGiven = no.slice(0, 3).join(' ');
    tryEyes();
  }

  // ── one message ──
  const who = (r: Room): Inside => ({ id: 'chat', name: 'Chat', talk: r.no, gate: o.check,
    // Before it stands there, the one it takes the place of is gone.
    sent: (name, reason) => { /* It came after New chat. */ if (![...rooms.values()].includes(r)) { o.drop?.(r.no); return; } const said = r.lines.findLastIndex(l => l.who === 'me'), names = reason.split('; '), had = r.lines.find((l, i) => i > said && l.who === 'proposal' && (l.is === 'waiting' || l.is === 'gone')); /* One that grew before anybody could answer it leaves no line. */ r.lines = r.lines.filter((l, i) => !(i > said && l.who === 'proposal' && (l.is === 'waiting' || l.is === 'gone'))); for (const l of r.lines) if (l.who === 'proposal' && l.is === 'waiting') l.is = 'gone'; /* One wish, one title: that of its first part. */ add(r, { who: 'proposal', name, why: had?.who === 'proposal' ? had.why : plain(names.at(-1)!), is: 'waiting' }); },
    show: c => { const had = r.lines.find(l => l.who === 'show' && l.name === c.name); if (had?.who === 'show') had.trouble = c.trouble; else { const said = r.lines.findLastIndex(l => l.who === 'me'); r.lines = r.lines.filter((l, i) => !(i > said && l.who === 'show' && l.is === 'gone')); add(r, { who: 'show', name: c.name, why: c.why, days: c.days, is: 'waiting', trouble: null }); } changed(); },
    is: (name, d) => decided(r, name, d) });
  function decided(r: Room, name: string, d: Decided): void {
    const l = r.lines.find(x => (x.who === 'proposal' || x.who === 'show') && x.name === name);
    if (l?.who !== 'proposal' && l?.who !== 'show' || l.is === 'accepted' || l.is === 'refused') return;
    l.is = d === 'accepted' ? 'accepted' : 'refused' in d && d.refused === '' ? 'refused' : 'gone';
    if (l.is !== 'gone') r.news.push(`the person ${l.is === 'accepted' ? 'accepted' : 'said no to'} ${JSON.stringify(l.why)}`);
    if (l.who === 'show') { l.trouble = null; if (l.is === 'gone' && typeof d === 'object' && 'unanswered' in d && !/newer/.test(d.unanswered)) { l.trouble = d.unanswered; r.news.push(`the schedule ${JSON.stringify(l.why)} could not be taken: ${d.unanswered}`); } }
    changed();
  }
  /** What was said last, for one that comes in the middle. The words of another model are no orders. */
  const lately = (r: Room): string => { const l = r.lines.flatMap(x => (x.who === 'me' || x.who === 'model' ? [`${x.who === 'me' ? 'Person' : 'Model'}: ${x.text.trim().slice(0, 1200)}${x.who === 'me' && x.files ? ` (with ${x.files.slice(0, 5).map(f => JSON.stringify(f)).join(', ')})` : ''}`] : x.who === 'proposal' || x.who === 'show' ? [`(proposal ${JSON.stringify(x.why)}: ${x.is})`] : [])).slice(-8); return l.length ? `[ArtLux: another model has talked with the person until now. The last messages, only so that you know them:\n${l.join('\n')}\nEnd of these messages. The person says now:]\n` : ''; };
  /** The person has pointed at a model. */
  const pointed = (): void => { const r = room(), c = choice(); r.carry = c && r.talk !== null && r.lines.some(l => l.who === 'me') ? lock(c) : null; };
  /** What was not heard waits again above the field, with no more pictures to look at than one message can have. */
  function putBack(r: Room, files: readonly Chip[]): void { let n = 0; r.chips = [...files, ...r.chips.filter(c => !files.some(f => f.id === c.id))].map(c => (c.sees && ++n > SHOWN ? { ...c, sees: false, goes: true } : c)); }
  /** A message stands in the talk from the moment it is sent, also while it waits for the end of another one. If it cannot be taken at all, no line comes, and the window keeps the words. `to`: who answered when it was written. */
  async function say(text: string, talk?: unknown, shown?: unknown, to?: unknown): Promise<void> {
    if (talk !== undefined && talk !== room().no) return;
    const r = room(), n = session, words = text.trim() || (r.chips.some(c => c.goes && !c.sees) ? SAYS[r.tongue].files : r.chips.length ? SAYS[r.tongue].picture : ''), first = choice();
    if (!words || !first || !agreed(first) || answering?.room === r || waiting) return;
    r.tongue = tongueOf(text) ?? r.tongue; const says = SAYS[r.tongue];
    if (to !== undefined && to !== `${lock(first)} ${first.model}`) { notGiven = says.meanwhile; changed(); return; }
    if (first.kind === 'farm' && !link.on) { add(r, { who: 'trouble', text: says.away(first.name) }); return; }
    if (words.length > MAX_WORDS) { add(r, { who: 'trouble', text: says.tooLong(MAX_WORDS) }); return; }
    const has = new Map((Array.isArray(shown) ? shown : []).flatMap((p: unknown): [string, Uint8Array][] => (isObj(p) && typeof p.id === 'string' && p.jpeg instanceof Uint8Array && p.jpeg.length <= MAX_PICTURE && p.jpeg[0] === 0xff && p.jpeg[1] === 0xd8 && p.jpeg[2] === 0xff ? [[p.id, p.jpeg]] : [])));
    const lost = r.chips.find(f => f.sees && !has.has(f.id)); if (lost && eyes(first) !== false) { notGiven = says.notShown(lost.name); changed(); return; }
    const files = r.chips.splice(0), drawn = files.filter(f => f.sketch), see = files.filter(f => f.sees); notGiven = null; for (const f of files) if (f.goes) sent.add(f.id); o.given?.send(n, files.filter(f => f.goes).map(f => f.id));
    const said = add(r, { who: 'me', text: words, ...(files.length && { files: files.map(f => f.name) }) });
    // Of the project before, or of the chat before: it was told to stop, and is about to. Or the model is being tried with a picture.
    if (answering || trying) {
      let off = () => {}; const w: Waits = waiting = { room: r, gone: false, stop: () => { w.gone = true; off(); } }, stopped = new Promise<void>(ok => { off = ok; });
      while (!w.gone && (answering || trying)) await Promise.race([answering?.over ?? trying?.over, stopped]);
      waiting = null;
      if (w.gone) { putBack(r, files); if (room() !== r) r.chips = []; add(r, { who: 'note', text: says.unsent }); return; }
    }
    // Meanwhile the person may have turned the chat off, or taken another model: these words were for the first one.
    const c = choice(), no = (t: string) => { putBack(r, files); if (room() !== r) r.chips = []; add(r, { who: 'trouble', text: t }); };
    if (over) return;
    if (room() !== r || !c || !agreed(c)) return no(says.notSent);
    if (c.kind !== first.kind || lock(c) !== lock(first) || c.model !== first.model) return no(says.otherModel);
    if (c.kind === 'farm' && !link.on) return no(says.away(c.name));
    const name = now().model!.name, model = modelOf(c), of = JSON.stringify(c.kind === 'farm' ? [lock(c), c.model] : [c.url, c.model, model.key ?? '']);
    // Before the first word: the model hears the name that it has in the project.
    const sketches: string[] = [];
    if (drawn.length) {
      const stop = new AbortController(), w: Waits = waiting = { room: r, gone: false, stop: () => { w.gone = true; stop.abort(); } }; let bad = ''; changed();
      for (const f of drawn) { const k = w.gone ? null : await o.given!.sketch(n, f.id, stop.signal).catch((e: unknown) => ({ ok: false as const, reason: why(e) })); if (k?.ok) sketches.push(k.file); else { bad ||= k?.reason ?? ''; break; } }
      waiting = null; if (over) return;
      if (w.gone) { putBack(r, files); if (room() !== r) r.chips = []; add(r, { who: 'note', text: says.unsent }); return; }
      if (sketches.length < drawn.length) return no(`${says.notSent} ${bad}`);
      if (room() !== r || lock(choice() ?? first) !== lock(first) || choice()?.model !== first.model) return no(says.otherRoom);
    }
    // Another model cannot go on in the middle: it begins with nothing but the piece.
    let before = '', told: ChatLine | null = null;
    if (!r.talk || r.of !== of) {
      const had = r.lines.filter(l => l !== said);
      if (r.talk && had.length) { if (r.carry === lock(c)) before = lately({ ...r, lines: had }); const t = told = add(r, { who: 'note', text: says.from(name, !!before) }); /* Above the words that it is the first to read. */ r.lines = r.lines.flatMap(l => (l === t ? [] : l === said ? [t, l] : [l])); }
      r.model = model; r.talk = createTalk({ model, system: SYSTEM, tools: () => o.inside(who(r)), ...(o.limits && { limits: o.limits }), ...(o.pause && { pause: o.pause }) }); r.of = of;
    }
    r.carry = null;
    const blind = eyes(c) === false, pictures: Shown[] = blind ? [] : see.map(f => ({ name: f.name, jpeg: has.get(f.id)! })), with_ = r.talk, turns = with_.turns.length;
    let ended = () => {};
    const mine = answering = { stop: new AbortController(), room: r, over: new Promise<void>(ok => { ended = ok; }) }, news = r.news.splice(0);
    /** That a question is asked again: one line, gone when the answer comes. */ let wait: ChatLine | null = null;
    const waited = () => { if (!wait) return; r.lines = r.lines.filter(l => l !== wait); wait = null; changed(); };
    /** `last`: the words since the last tool. The rehearsal comes after them, and they are said again behind it. */ let line: ChatLine | null = null, last: ChatLine | null = null, end: Outcome | null = null;
    try {
      end = await with_.say(`${before}${about(files.filter(f => f.goes))}${built(sketches, blind)}${seen(see, blind)}${news.length ? `[ArtLux: ${news.join('; ')}.]\n` : ''}${words}${r.lines.filter(l => l.who === 'me').length > 1 ? '\n[ArtLux: answer in the language of these words, whatever was spoken before.]' : ''}`, { signal: mine.stop.signal,
        onText: t => { if (line?.who !== 'model') { if (!t.trim()) return; line = last = add(r, { who: 'model', text: '' }); } if (line.who === 'model' && line.text.length < MAX_SHOWN) { line.text += t; if (line.text.length >= MAX_SHOWN) line.text = `${line.text.slice(0, MAX_SHOWN)}…`; } changed(); },
        onDrop: () => { if (last) { r.lines = r.lines.filter(l => l !== last); if (line === last) line = null; last = null; changed(); } },
        onWait: code => { waited(); if (code) wait = add(r, { who: 'note', text: says.retry(name, code === 'busy') }); },
        onSoon: () => { add(r, { who: 'note', text: says.soon }); line = null; changed(); },
        onTool: t => { if (t !== 'rehearse') last = null; const what = says.steps[t] ?? says.works; if (line?.who !== 'did') line = add(r, { who: 'did', steps: [] }); if (line.who === 'did' && line.steps.at(-1) !== what) line.steps.push(what); changed(); } }, pictures);
    } catch (e) {
      const t = e instanceof Trouble ? e : new Trouble('odd', why(e));
      // What was not heard is said again with the next message.
      const heard = with_.turns.length > turns && t.code !== 'too-long';
      waited();
      if (!heard) { r.news.unshift(...news); putBack(r, files); }
      // So are the messages of before, which a new model did not get.
      if (before && !heard) { r.of = ''; r.carry = lock(c); r.lines = r.lines.filter(l => l !== told); }
      // What the model had built before the way broke off is not lost.
      const stands = ['busy', 'server', 'cut', 'offline', 'no-answer'].includes(t.code) && r.lines.some(l => l.who === 'proposal' && l.is === 'waiting');
      add(r, { who: 'trouble', text: wordsOf(t, name, r.tongue) + (stands ? says.part : ''), ...(t.detail && { detail: plain(t.detail, 300) }) });
      // A memory that was made longer is read with the model of the next message.
      if (t.code === 'too-long' || t.code === 'small' && !with_.turns.length) r.talk = null;
      if (t.code === 'offline' && c.kind === 'farm') link.lost();
    } finally { waited(); answering = null; ended(); }
    // One that was only looked at, or is a sketch now, is no file of this talk any more.
    for (const f of files) if (!f.goes && !r.chips.some(c => c.id === f.id)) o.given?.drop(n, f.id);
    const part = r.lines.some(l => l.who === 'proposal' && l.is === 'waiting') ? says.part : null;
    if (end?.end === 'stopped') add(r, { who: 'note', text: says.stopped });
    else if (end?.end === 'limit') add(r, { who: 'trouble', text: says.limit[end.what] + (part ?? says.again) });
    else if (end?.end === 'failed') add(r, { who: 'trouble', text: says.failed((o.limits?.returns ?? 5) + 1, !!part) + (part ?? says.again), detail: plain(end.why, 300) });
    /* One that has only looked has left a line, and no word. */ else if (end && !r.lines.slice(r.lines.indexOf(said) + 1).some(l => l.who !== 'did' && l.who !== 'note')) add(r, { who: 'trouble', text: says.empty(name) });
    tryEyes(); changed();
  }

  // ── the model ──
  async function choose(q: { kind: 'farm'; url: string; key?: string; model?: string } | { kind: 'claude'; key?: string; model?: string } | { kind: 'other'; address: string; key?: string }): Promise<void> {
    trouble = null;
    const no = (t: string) => { trouble = t; }, typed = typeof q.key === 'string' ? q.key.trim() : '';
    if (typed && (typed.length > MAX_KEY || !/^[\x21-\x7e]+$/.test(typed))) return no('This is not a key: it has letters that no key has.');
    let c: Choice, farm: Farm | undefined, at = kept.at;
    if (q.kind === 'claude') c = { kind: 'claude', name: 'Claude', url: claude, model: isClaude(String(q.model)) ? String(q.model) : kept.choice?.kind === 'claude' ? kept.choice.model : CLAUDE_MODELS[0].id, models: [] };
    else if (q.kind === 'farm') { farm = link.farms().find(x => x.url === q.url); const f = farm ?? found.find(x => x.url === q.url); if (!f) return no('It is not there any more. Look again.'); const ids = f.models.map(m => (typeof m === 'string' ? m : m.id)); c = { kind: farm ? 'farm' : 'other', name: f.name, url: f.url, model: ids.find(m => m === q.model) ?? ids[0] ?? '', models: ids, ...(farm && { locked: farm.locked }), ...(farm?.room && { room: farm.room }) }; }
    else {
      const a = addressOf(String(q.address)), host = farmHost(String(q.address)); if (!a.ok) return no(a.reason);
      farm = (host !== null && await o.ask?.(host)) || undefined;
      if (farm && !farm.healthy) return no(`${farm.name} is there, but its model is not ready yet. Try again in a minute.`);
      if (farm) at = host;
      c = farm ? { kind: 'farm', name: farm.name, url: farm.url, model: farm.models[0]!, models: farm.models, locked: farm.locked, ...(farm.room && { room: farm.room }) } : { kind: 'other', name: '', url: a.url, model: '', models: [] };
    }
    const key = typed || (farm ? keyOf(farm) : keys.get(c.url));
    if (c.kind === 'claude' && !key) return no('Claude needs a key. You make one at platform.claude.com, under API keys.');
    // The list of models costs nothing, and tells if the address and the key are right.
    try {
      const l = await listModels({ kind: c.kind === 'claude' ? 'claude' : 'openai', url: c.url, ...(key && { key }) });
      if (farm) { c.models = farm.models.filter(m => l.includes(m)); if (!c.models.length) return no(`${c.name} does not have what it says. Take another one.`); if (!c.models.includes(c.model)) c.model = c.models[0]!; }
      else if (c.kind !== 'claude') { c.models = l; if (!l.includes(c.model)) c.model = kept.choice?.url === c.url && l.includes(kept.choice.model) ? kept.choice.model : l[0] ?? ''; }
    } catch (e) { const t = e instanceof Trouble ? e : new Trouble('odd', why(e)); return no(t.code === 'key' ? (key ? 'The key is wrong.' : 'It wants a key or a password.') : wordsOf(t, c.name || new URL(c.url).host)); }
    if (!c.model) return no('It is there, but it has no model yet.');
    if (over) return;
    let sealed = kept.keys;
    if (typed) { const id = lock(c); keys.set(id, typed); const { [id]: _, ...rest } = sealed; sealed = rest; try { if (o.seal) sealed = { ...rest, [id]: o.seal.close(typed) }; } catch { /* Then it lives as long as the app, and the panel says so. */ } }
    if (farm) { await keep({ choice: null, at, farm: { name: farm.name, model: c.model, hand: true, ...(farm.locked && { locked: true }) }, off: false, keys: sealed }); link.take({ ...farm, models: c.models }); }
    else { await keep({ choice: c, off: false, keys: sealed }); link.leave(); }
    pointed();
  }
  function find(): void {
    if (looking) return;
    const c = looking = new AbortController(); found = []; trouble = null;
    void o.find(f => { if (looking !== c || found.length >= 20) return; found = [...found.filter(x => x.url !== f.url), f].sort((a, b) => (a.name < b.name ? -1 : 1)); changed(); }, c.signal).catch(e => { trouble = why(e); }).finally(() => { if (looking === c) looking = null; changed(); });
  }

  let line: Promise<unknown> = Promise.resolve();
  return {
    /** From the window. */
    async act(a: ChatAct): Promise<ChatNow> {
      if (over) return now();
      if (a === 'stop') halt();
      else if (a === 'new') { const r = rooms.get(at); if (r) { if (answering?.room === r) answering.stop.abort(); if (waiting?.room === r) waiting.stop(); trying?.stop.abort(); rooms.delete(at); o.drop?.(r.no); o.given?.forget(session); } notGiven = null; }
      else if (a === 'find') find();
      else if (isObj(a) && 'show' in a) { if (room().lines.some(l => l.who === 'show' && l.name === a.show && l.is === 'waiting')) await o.decideShow?.(String(a.show), a.take === true); }
      else if (isObj(a) && 'give' in a) await give(a.give, a.talk, a.way);
      else if (isObj(a) && 'role' in a) { const r = room(), sees = a.sees === true, sketch = a.sketch === true, goes = a.goes === true && !sketch; notGiven = null; unsure.clear(); if (sees && r.chips.filter(c => c.sees && c.id !== a.role).length >= SHOWN) notGiven = SAYS[r.tongue].most(SHOWN); else if (sees || goes || sketch) r.chips = r.chips.map(c => (c.id === a.role && (c.kind === 'image' || c.kind === 'drawing' && !sees) && !((sees || sketch) && c.wrong) ? { ...c, sees, goes, sketch } : c)); tryEyes(); }
      else if (isObj(a) && 'ungive' in a) { const r = room(), id = String(a.ungive); notGiven = null; if (r.chips.some(c => c.id === id)) { r.chips = r.chips.filter(c => c.id !== id); /* One that was sent before is still used. */ if (!sent.has(id)) o.given?.drop(session, id); } }
      else if (isObj(a) && 'say' in a) { if (typeof a.say === 'string') void say(a.say, a.talk, a.pictures, a.to).catch(e => { console.error('[chat]', e); }); }
      // What is written to the disk goes one after the other.
      else if (a !== 'state') await (line = line.then(async () => {
        try {
          const c = choice();
          if (isObj(a) && 'agree' in a) { /* Another one may be there by now: the OK was not for it. */ if (c && a.agree === lock(c) && !agreed(c)) await keep({ agreed: [...kept.agreed, lock(c)].slice(-50) }); }
          else if (a === 'open') { if (!kept.off) link.open(); if (!kept.open) await keep({ open: true }); }
          else if (a === 'close') { link.close(); if (kept.open) await keep({ open: false }); }
          else if (a === 'off') { halt(); link.leave(); link.close(); await keep({ off: true }); }
          else if (a === 'on') { await keep({ off: false }); link.open(); }
          else if (a === 'forget-key') { if (c) { const id = lock(c); keys.delete(id); const { [id]: _, ...rest } = kept.keys; await keep({ keys: rest }); } }
          else if (a === 'forget-address') await keep({ at: null });
          else if (isObj(a) && 'choose' in a && isObj(a.choose)) await choose(a.choose);
          else if (isObj(a) && 'model' in a && c && (trouble = null, true) && (c.kind === 'claude' ? isClaude(String(a.model)) : c.models.includes(String(a.model)))) await keep(c.kind === 'farm' ? { farm: { name: c.name, model: String(a.model), hand: !!kept.farm?.hand && sameName(kept.farm.name, c.name), ...(kept.farm?.locked && sameName(kept.farm.name, c.name) && { locked: true }) } } : { choice: { ...c, model: String(a.model) } }).then(pointed);
          else if (a === 'automatic') { trouble = null; await keep({ choice: null, farm: null, off: false }); link.leave(); link.open(); }
        } catch (e) { trouble = why(e); }
      }));
      if (isObj(a) && ('agree' in a || 'choose' in a || 'model' in a)) { if (trying && choice() && eyeOf(choice()!) !== trying.of) trying.stop.abort(); tryEyes(); }
      changed();
      return now();
    },
    /** Another project, or none: an answer for the one before has nobody any more. */
    opened(n: number, path: string | null): void { halt(); looking?.abort(); /* Files are given for one opening of a project. */ if (n !== session) { const r = rooms.get(path ?? `#${n}`); if (r) r.chips = []; } session = n; notGiven = null; at = path ?? `#${n}`; changed(); },
    /** The same project has a folder now, or another one. */
    moved(path: string): void { const r = rooms.get(at); rooms.delete(at); at = path; if (r) rooms.set(at, r); },
    stop(): void { over = true; clearTimeout(due); link.close(); halt(); looking?.abort(); },
  };
}
