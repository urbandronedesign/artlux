// The rehearsal before "done": played by the program, never by the model. Visits on copies, each compared with one in which nobody does that, at the same moment: what moves by itself is no answer.
// It says what it has seen, and what it could not try. A fault is only what is sure; the rest is a hint, for the author may want it so.
import { CHANNEL_NODE, hasKeyIn, HEARS_FINGERS, HEARS_SENSOR, hearsSensor, KEY_IN, keysAsked, libraryPins, PUCKS, pucksOf, stateOn, TABLE_OBJECT } from '@artlux/ix-contracts';
import type { Hand, Id, PhoneShown, PlayOut, Point, Project, Registry, PuckId, Folders, Tables, Value, Visit } from '@artlux/ix-contracts';
import { shownPage, touchable } from '@artlux/ix-play';
import type { Touchable } from '@artlux/ix-play';
import { graphAt, graphs, machines, nodeName, pinsOfNode } from '@artlux/ix-project';
import { deafKeys, keyNodes, keyOf } from './keys.ts';
import { loose } from './loose.ts';
import { hasCode } from './outline.ts';
import { people, uisOf, wayHome } from './people.ts';
import { phoneNodes } from './phones.ts';
import { makeRest } from './rest.ts';
import { uses } from './say.ts';
import { simulate } from './simulate.ts';
import type { Act, Eyes, Move } from './simulate.ts';
import { line, plural, quote, some, value } from './text.ts';
import { puckOf, spotOf, spots } from './visit.ts';
import type { Spot } from './visit.ts';

export interface RehearseOptions { /** The words of the person: what they asked for is a fault when it is missing, the rest a hint. */ wish?: string; signal?: AbortSignal; maxMs: number; now: () => number; /** The sheets of the project, for *TableFile*. */ tables?: Tables; folders?: Folders; /** For tests, as in `SimulateOptions`. */ registry?: Registry }
/** The same wherever it is computed. */
export type Rehearse = (p: Project, o: Omit<RehearseOptions, 'now'>) => Promise<Found>;
export interface Found { faults: string[]; hints: string[]; tried: string[]; untried: string[]; words: string[]; /** A question of the plan, asked once. */ plan?: string; /** The room has no table. */ bare?: true }

/** Who speaks of one puck, and of nobody else. */
/** That the invitation goes is no answer to a puck. */ const WELCOME = /^(channel resting|state root\/at-rest|(words )?root\/(invitation|at-rest|fingers))/;
export const onePuck = (wish: string): boolean => ONE.test(wish) && !BOTH.test(wish) && !SEVERAL.test(wish);
const own = <T>(r: Record<string, T> | undefined, k: string): T | undefined => (r && Object.hasOwn(r, k) ? r[k] : undefined);
/** In the languages of our authors. Only used to tell a fault from a hint. */
const TURNS = /(turn|rotat|dreh|tourn)[^.!?]{0,60}(puck|palet|knopf)|(puck|palet)[^.!?]{0,80}(turn|rotat|dreh|tourn)/i,
  RETURNS = /\b(nobody|no one|niemand|personne)\b|(back to the start|start(s)? (again|over)|returns? to|von vorn|zurück zum anfang|recommence|revient au d[ée]but)/i,
  SPEAKS = /(words?|says?|tells?|names?|texts?|cards?|mots?|dit|carte|worte?|sagt|karte)\b/i, SEVERAL = /\b(visitors|everybody|everyone|together|people|persons|family|group|players|besucher|alle|gemeinsam|zusammen|leute|visiteurs|ensemble|tous|personnes|famille)\b/i,
  /** Who speaks of one puck means one. */ ONE = /\b(the|a|one|my|this|der|den|dem|ein|einen|einem|le|un|du|au) (puck|palet)\b/i, BOTH = /\b(pucks|palets|both|two|second|other|each|every|beide[nr]?|zwei|zweite[nr]?|jede[rnms]?|deux|chaque|autre)\b/i,
  ENDS = /\b(at the end|final|finale|in the end|result|score|how many were right|am ende|zum schluss|à la fin|résultat)\b/i,
  /** Keys that are pressed one by one at most. */ KEYS_MOST = 8,
  /** A letter is about so wide for each unit of Size, and a wide picture has so many units. */ LETTER = 0.62, /** From one line to the next. */ STEP = 1.75, WIDE = 1778, STAYS = 1e-3, SENSES = /^artlux\/(key-in|phone|puck|table-object|idle|touches|touch-gesture|touch-orbit|puck-page|local-time)@/, TEXTS: Record<string, string[]> = { 'artlux/text-2d@1': ['Text'], 'artlux/text-3d@1': ['Text'], 'artlux/label@1': ['Text'], 'artlux/arc-label@1': ['Text'], 'artlux/card@1': ['Title', 'Text'] };

/** What one sees and what holds at one moment, by names that are the same in every visit. */
interface Shot { t: number; states: Map<string, string>; channels: Map<string, Value>; words: Map<string, string>; values: Map<string, Value>; pages: Map<PuckId, string>; things: Touchable[]; visit: Visit }
interface Played { shots: Shot[]; acts: Act[]; enters: { t: number; key: string; at: string }[]; stopped: boolean; end: Shot | undefined }

const near = (a: Value | undefined, b: Value | undefined, deep = 0): boolean => {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= STAYS * Math.max(1, Math.abs(a), Math.abs(b));
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || deep > 8) return false;
  const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => near((a as never)[x], (b as never)[x], deep + 1));
};
function namer(v: Visit): (run: number) => string {
  const seen = new Map<string, number>(), names = new Map<number, string>();
  for (const r of Object.values(v.runs).sort((a, b) => a.id - b.id)) { const k = puckOf(v, r), base = `${r.part}${k ? `#${k}` : ''}`, n = seen.get(base) ?? 0; seen.set(base, n + 1); names.set(r.id, n ? `${base}~${n}` : base); }
  return run => names.get(run) ?? (run === 0 ? 'root' : `run${run}`);
}
/** What arrives on an input now. */
function arrives(p: Project, out: PlayOut, run: { id: number; part: string }, node: Id, name: string): { is: Value | undefined; live: boolean } {
  const g = graphAt(p, run.part), n = g?.nodes[node], w = g?.wires.find(w => w.to[0] === node && w.to[1] === name), i = n?.in?.[name];
  if (w) return { is: own(own(out.values, `${run.id}/${w.from[0]}`), w.from[1]), live: true };
  if (i && 'channel' in i) { const c = p.channels[i.channel], k = i.puck ?? puckOf(out.visit, out.visit.runs[run.id]) ?? 1; return { is: c && (own(c.of === 'puck' ? out.visit.pucks[k]?.channels : out.visit.channels, i.channel) ?? c.start), live: true }; }
  if (i && 'states' in i) return { is: i.states.some(s => stateOn(out.visit, s, run.id)), live: true };
  return { is: i && 'value' in i ? i.value : undefined, live: false };
}
const isRef = (v: unknown): boolean => typeof v === 'object' && v !== null && (v as { kind?: unknown }).kind === 'ref';
function shotOf(p: Project, out: PlayOut, t: number): Shot {
  const v = out.visit, name = namer(v), s: Shot = { t, states: new Map(), channels: new Map(), words: new Map(), values: new Map(), pages: new Map(), things: touchable(p, v, out.values), visit: v };
  for (const [k, m] of Object.entries(v.machines)) { const [r, ...rest] = k.split('/'); s.states.set(`${name(Number(r))}/${rest.join('/')}`, m.at); }
  for (const [k, c] of Object.entries(p.channels)) if (c.of === 'table') s.channels.set(k, own(v.channels, k) ?? c.start); else for (const n of PUCKS) if (v.pucks[n]?.here) s.channels.set(`${k}#${n}`, own(v.pucks[n]!.channels, k) ?? c.start);
  for (const r of Object.values(v.runs)) if (r.puck) { const u = shownPage(p, v, out.values, r); if (u !== null) s.pages.set(r.puck, u); }
  for (const r of Object.values(v.runs)) for (const [i, n] of Object.entries(graphAt(p, r.part)?.nodes ?? {})) {
    const at = `${name(r.id)}/${i}`, x = own(out.values, `${r.id}/${i}`);
    if (x && !SENSES.test(n.use) && !HEARS_SENSOR.has(n.use)) for (const [q, y] of Object.entries(x)) s.values.set(`${at}.${q}`, y);
    // What draws gives no number that could be compared, so a puck wired straight to it is heard on its inputs.
    if (Object.values(x ?? {}).every(isRef) && graphAt(p, r.part)!.wires.some(w => w.from[0] === i)) for (const w of graphAt(p, r.part)!.wires) if (w.to[0] === i && (u => HEARS_SENSOR.has(u) || u.startsWith('artlux/puck@'))(graphAt(p, r.part)!.nodes[w.from[0]]?.use ?? '')) { const y = arrives(p, out, r, i, w.to[1]).is; if (y !== undefined) s.values.set(`${at}<${w.to[1]}`, y); }
    if (TEXTS[n.use] && x?.Show !== false && (!n.set?.['On Page'] || n.set['On Page'] === s.pages.get(r.puck!) || !r.puck)) for (const q of TEXTS[n.use]!) { const y = arrives(p, out, r, i, q); if (y.live && typeof y.is === 'string') s.words.set(`${at}${q === 'Text' ? '' : `.${q}`}`, y.is); }
  }
  return s;
}

/** All that is not the same. `but`: names that say nothing, such as the dial that was turned itself. */
function differs(a: Shot, b: Shot, but: (key: string) => boolean = () => false): string[] {
  const l: string[] = [], both = <T>(x: Map<string, T>, y: Map<string, T>, same: (p: T | undefined, q: T | undefined) => boolean, as: (k: string) => string) => { for (const k of new Set([...x.keys(), ...y.keys()])) if (!same(x.get(k), y.get(k)) && !but(as(k))) l.push(as(k)); };
  both(a.states, b.states, (p, q) => p === q, k => `state ${k}`); both(a.channels, b.channels, near, k => `channel ${k}`); both(a.words, b.words, (p, q) => p === q, k => `words ${k}`); both(a.values, b.values, near, k => k);
  return l;
}

export async function rehearse(p: Project, o: RehearseOptions): Promise<Found> {
  const found: Found = { faults: [], hints: [], tried: [], untried: [], words: [] }, began = o.now(), wish = o.wish ?? '', left = () => o.maxMs - (o.now() - began), over = () => o.signal?.aborted === true || left() < 200;
  const fault = (t: string) => { if (!found.faults.includes(t)) found.faults.push(t); }, hint = (t: string) => { if (!found.hints.includes(t)) found.hints.push(t); }, not = (t: string) => { if (!found.untried.includes(t)) found.untried.push(t); };
  const codes = graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => hasCode(n.use)).map(([i, n]) => ({ at: `${path}/${i}`, name: nodeName(p, n, i), code: String(n.set?.Code ?? ''), use: n.use })));
  const seenWords = new Map<string, Set<string>>(), heardWords = (s: Shot): Shot => { for (const [k, w] of s.words) { const q = k.replace(/#\d|~\d+/g, ''); (seenWords.get(q) ?? seenWords.set(q, new Set()).get(q)!).add(w); } return s; };
  const play = async (script: Move[], more?: (out: PlayOut, t: number) => Move | null, /** Sees every image. */ each?: (out: PlayOut) => void): Promise<Played> => {
    const r: Played = { shots: [], acts: [], enters: [], stopped: false, end: undefined }; let last: Visit['machines'] | null = null, was = new Map<string, string>();
    const eyes: Eyes = { hands: (): Hand[] => [], async image(_, out, t) { each?.(out); if (out.visit.machines === last) return; last = out.visit.machines; const name = namer(out.visit), now = new Map<string, string>(); for (const [k, m] of Object.entries(out.visit.machines)) { const [q, ...rest] = k.split('/'), key = `${name(Number(q))}/${rest.join('/')}`; now.set(key, m.at); if (was.get(key) !== m.at) r.enters.push({ t, key, at: m.at }); } was = now; }, async look(_, out, t) { r.shots.push(heardWords(shotOf(p, out, t))); } };
    if (over()) { r.stopped = true; return r; }
    const text = await simulate(p, script, { eyes, acts: r.acts, ...(more && { more }), ...(o.signal && { signal: o.signal }), maxMs: Math.min(left(), 20_000), now: o.now, ...(o.tables && { tables: o.tables }), ...(o.folders && { folders: o.folders }), ...(o.registry && { registry: o.registry }) }); for (const a of r.acts) if (a.answered) answered.add(a.what.replace(/ to .*$/, '')); r.stopped = / s: STOPPED: /.test(text); r.end = r.shots.at(-1); if (r.stopped) not('some visits took too long to compute, and were cut short'); return r;
  };
  const say = (v: Value | undefined) => value(v as never, 40), L: Move = { look: true }, label = (t: Touchable, item?: string) => `${quote(item ?? t.name, 40)}${item === undefined ? '' : ` of ${quote(t.name, 40)}`}`;
  /** Everything a hand can do on it. */
  const doings = (s: Shot, t: Touchable): { key: string; move: Move; says: string; widget: string }[] => {
    const r = s.visit.runs[t.run]!, at = `${r.part}/${t.node}`, base = { widget: `${r.part}#${t.puck}/${t.node}` }, n = graphAt(p, r.part)?.nodes[t.node], c = t.channel === undefined ? undefined : p.channels[t.channel], num = (v: unknown, or: number) => (typeof v === 'number' ? v : or), lo = num(n?.set?.Min, num(c?.min, 0)), hi = num(n?.set?.Max, num(c?.max, 1)), now = t.channel === undefined ? undefined : s.channels.get(c?.of === 'puck' ? `${t.channel}#${t.puck}` : t.channel);
    if (t.kind === 'button') return [{ ...base, key: at, move: { press: at, puck: t.puck }, says: `pressing ${label(t)}` }];
    if (t.kind === 'toggle') return t.channel ? [{ ...base, key: at, move: { turn: at, to: now !== true, puck: t.puck }, says: `switching ${label(t)}` }] : [];
    if (t.kind === 'items' && t.front !== undefined) return [{ ...base, key: `${at}/front`, move: { press: `${at}/${t.front}`, puck: t.puck }, says: `pressing ${label(t, t.front)}` }];
    if (t.kind === 'items') return (t.items ?? []).slice(0, 12).map(i => ({ ...base, key: `${at}/${i}`, move: { press: `${at}/${i}`, puck: t.puck }, says: `pressing ${label(t, i)}` }));
    if (t.kind === 'pad') return t.channel ? [{ ...base, key: at, move: { turn: at, to: { x: 0.9, y: 0.1 }, puck: t.puck }, says: `moving on ${label(t)}` }] : [];
    return t.channel && hi > lo ? [{ ...base, key: at, move: { turn: at, to: typeof now === 'number' && now > (lo + hi) / 2 ? lo : hi, puck: t.puck }, says: `moving ${label(t)}` }] : [];
  };
  const unread = new Set(Object.keys(p.channels).filter(k => { const u = uses(p, k); return !u.reads.length; })), silent = (widget: string) => (k: string) => k.startsWith(`${widget}.`) || k.startsWith('channel ') && unread.has(k.slice(8).replace(/#\d$/, ''));
  const put = (k: PuckId, at?: [number, number]): Move => ({ place: k, ...(at && { at }) }), uis = uisOf(p), all = pucksOf(p), codeSees = codes.some(c => /\bpucks\b/.test(c.code)), usesPucks = uis.length > 0 || codeSees || graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => n.use === 'artlux/puck@1'));

  async function onAreas(): Promise<void> {
    const zones = zonesOf(p), L: Move = { look: true };
    if (over()) { not('people on the floor'); return; }
    // Where somebody goes: the middle of each zone, and all over the area where nobody can say where a zone is.
    const places: { spot: Spot; at: [number, number]; zone: boolean }[] = [], add = (spot: Spot, x: number, y: number, zone: boolean) => { const at: [number, number] = [Math.round(Math.max(-spot.wide, Math.min(spot.wide, x))), Math.round(Math.max(-500, Math.min(500, y)))]; if (!places.some(q => q.spot.id === spot.id && Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < 2)) places.push({ spot, at, zone }); };
    for (const z of zones) for (const m of z.middles) add(z.spot, m.x, m.y, true);
    // Who only tells a zone behind it, or only draws where somebody is, needs no walk of its own when there are places already.
    const nowhere = !places.length;
    for (const z of zones) if (!z.middles.length && (nowhere || z.placed || z.wired && !zones.some(q => q.source === z.key && q !== z))) for (const y of [-333, 0, 333]) for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) add(z.spot, x * z.spot.wide, y, false);
    // Only pictures hear them: nothing that can be judged here changes, so who may look is told how.
    if (!places.length) { hint('Only a picture follows who is there, and no zone or state hears them. Look at it with the tool see and {"person": "ana", "at": [-300, 100]}.'); return; }
    if (places.length > 24) { not(`${places.length - 24} places of the floor`); places.length = 24; }
    // As long as the slowest zone or arrow needs before it counts somebody. What waits for Stays is waited for too.
    let slow = 0, away = 0; const idle: number[] = [];
    for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) for (const x of pinsOfNode(p, path, i, libraryPins)?.in ?? []) {
      const given = n.in?.[x.name], v = given ? 'value' in given ? given.value : undefined : x.value; if (typeof v !== 'number') continue;
      if (x.name === 'In After' || x.name === 'After' || x.name === 'Stay For' && graph.wires.some(w => w.from[0] === i && w.from[1] === 'Stays')) slow = Math.max(slow, v);
      if (x.name === 'Empty For' && graph.wires.some(w => w.from[0] === i && /Empty/.test(w.from[1]))) away = Math.max(away, v);
    }
    for (const n of graphs(p).flatMap(g => Object.values(g.graph.nodes))) if (n.use === 'artlux/idle@1') idle.push(typeof n.set?.Seconds === 'number' ? n.set.Seconds : 60);
    const dwell = Math.min(6, slow + 0.4), rest = Math.min(70, Math.max(away, ...(idle.length ? idle : [5])) + 2);
    const go = (who: string, q: { spot: Spot; at: [number, number] }, within = 0.5): Move => ({ person: who, at: q.at, where: q.spot.id, within });
    /** The same moves with nobody, as long. */
    const nobody = (script: Move[]): Move[] => { const there = new Map<string, string>(); return script.map(m => { if (m.person !== undefined) { const was = there.get(m.person) === m.where; there.set(m.person, m.where!); return { wait: was ? m.within ?? 0.5 : 0.2 }; } if (m.take !== undefined) { there.delete(m.take); return { wait: 0.2 }; } return m; }); };
    // What each zone did: its switches that were on and its events, by name; and whether it ran at all.
    const watch = (seen: Set<string>) => (out: PlayOut) => {
      for (const r of Object.values(out.visit.runs)) for (const z of zones) if (z.path === r.part) { const x = own(out.values, `${r.id}/${z.node}`); if (!x) continue; seen.add(z.key); for (const q of z.switches) if ([x[q]].flat().includes(true)) seen.add(`${z.key}.${q}`); }
      for (const e of out.fired) { const part = out.visit.runs[e.run]?.part; if (part !== undefined) seen.add(`${part}/${e.node}.${e.pin}`); }
    };
    const there = new Set<string>(), none = new Set<string>(), ran = new Set<string>(); let changed = false, played = false;
    const zoneValue = (k: string) => zones.some(z => k.replace(/#\d|~\d+/g, '').startsWith(`${z.key}.`));
    const stuckAt = (x: Shot, without: Shot) => {
      for (const [k, at] of x.states) {
        if (!roots(k) || without.states.get(k) === at || moving.has(`state ${k}`)) continue;
        const [part, node] = bare(k), g = graphAt(p, part!), m = node === undefined ? undefined : g?.nodes[node]?.machine;
        if (m && at !== m.first && m.states[at] && !m.states[at].end && wayHome(g!, node!, m, at) === 'no') fault(`After everybody has left, ${quote(nodeName(p, g!.nodes[node!]!, node!), 60)} stays in ${quote(m.states[at].name, 40)} for ever. Give it an arrow back, such as {"do":"makeRest"}.`);
      }
    };
    const visit = async (script: Move[]): Promise<boolean> => {
      if (over()) return false;
      const x = await play(script, undefined, watch(there)), y = await play(nobody(script), undefined, watch(none));
      if (x.stopped || y.stopped || !x.end || !y.end) return false;
      if (x.shots.some((s, i) => y.shots[i] && differs(s, y.shots[i]!, zoneValue).length)) changed = true;
      stuckAt(x.end, y.end); return true;
    };
    const first = places[0]!, other = places.filter(q => q !== first && q.spot === first.spot).sort((a, b) => Math.hypot(b.at[0] - first.at[0], b.at[1] - first.at[1]) - Math.hypot(a.at[0] - first.at[0], a.at[1] - first.at[1]))[0]
      ?? { spot: first.spot, at: [first.at[0] + (first.at[0] > 0 ? -150 : 150), first.at[1]] as [number, number], zone: false };
    if (await visit([{ wait: 1 }, ...places.flatMap((q): Move[] => [go('ana', q), { wait: dwell }, L]), { take: 'ana' }, { wait: rest }, L])) {
      played = true;
      for (const hand of [false, true]) { const l = places.filter(q => q.spot.touch === hand), named = l.filter(q => q.zone).length === l.length; if (l.length) found.tried.push(`one ${hand ? 'hand on' : 'person through'} ${named ? plural(l.length, hand ? 'place' : 'zone') : plural(l.length, 'place')}`); }
    } else not('the walk through the floor');
    if (await visit([{ wait: 1 }, go('ana', first), go('ben', other), { wait: dwell }, L, { take: 'ana' }, { take: 'ben' }, { wait: rest }, L])) found.tried.push(first.spot.touch ? 'two hands at once' : 'two people at once', first.spot.touch ? 'all hands gone' : 'all left');
    else not('two people at once, and all leaving');
    if (played && !changed) hint(first.spot.touch && places.every(q => q.spot.touch) ? 'Hands come on the wall, and no state, word or thing changes. If only a picture follows them, look at it with the tool see.' : 'Two people come on the floor, and no state, word or thing changes. If only a picture follows Points, look at it with the tool see and {"person": "ana", "at": [-300, 100]}.');
    // A zone that did nothing is tried once more with a crowd on it, for it may ask for many. One that a wire switches off is not judged.
    for (const z of zones) {
      if (!played || !there.has(z.key) || z.switched || [...there].some(k => (k.startsWith(`${z.key}.`)) && !none.has(k)) || over()) continue;
      const at = places.find(q => q.spot === z.spot); if (!at) continue;
      const middle = z.middles[0] ? places.find(q => q.spot === z.spot && Math.hypot(q.at[0] - z.middles[0]!.x, q.at[1] - z.middles[0]!.y) < 2) ?? at : at, crowd = Array.from({ length: 12 }, (_, i) => go(`p${i}`, middle));
      const x = await play([{ wait: 1 }, ...crowd, { wait: 6 }, L], undefined, watch(ran));
      if (!x.stopped && ![...ran].some(k => k.startsWith(`${z.key}.`) && !none.has(k))) fault(`Nobody can bring ${quote(z.name, 60)} to life: it changes nothing anywhere on the ${z.spot.touch ? 'wall' : 'floor'}.`);
    }
    // At the edge of a zone a sensor trembles: a state that comes and goes with it is seen by nobody.
    for (const z of zones.filter(z => z.waits && z.middles.length === 1 && z.wide > 0 && Math.abs(z.middles[0]!.x) <= z.spot.wide && Math.abs(z.middles[0]!.y) <= 500).slice(0, 4)) {
      if (over()) { not('the edges of the zones'); break; }
      const m = z.middles[0]!, side = m.x + z.wide / 2 + 20 <= z.spot.wide ? 1 : -1, edge = (d: number): { spot: Spot; at: [number, number] } => ({ spot: z.spot, at: [Math.round(Math.max(-z.spot.wide, Math.min(z.spot.wide, m.x + side * (z.wide / 2 + d)))), Math.round(m.y)] });
      const x = await play([{ wait: 1 }, go('ana', edge(-20)), { wait: dwell }, ...[0, 1, 2, 3].flatMap((): Move[] => [go('ana', edge(20), 0.1), { wait: 0.2 }, go('ana', edge(-20), 0.1), { wait: 0.2 }]), L]), g = graphAt(p, z.path)!;
      const short = x.enters.find((e, i) => {
        const [part, node] = bare(e.key), m = part === z.path ? g.nodes[node!]?.machine : undefined;
        return !!m && e.at !== m.first && m.arrows.some(a => a.to === e.at && 'word' in a.when && g.wires.some(w => w.from[0] === z.node && w.to[0] === node && w.to[1] === (a.when as { word: string }).word)) && x.enters.slice(i + 1).some(n => n.key === e.key && n.t - e.t < 500);
      });
      if (short) fault(`${nameOf(short.key, short.at)} begins and ends within half a second at the edge of ${quote(z.name, 60)}: give the zone In After 0.3 and Out After 0.5.`);
    }
  }

  /** Does the move change anything, against the same time without it? `before`: what is done first. Null: could not be played. */
  const answers = async (before: Move[], move: Move): Promise<boolean | null> => {
    const lead: Move[] = [{ wait: 1 }, ...before.flatMap((m): Move[] => [m, { wait: 1 }])], tail: Move[] = [L, { wait: 1.5 }, L], x = await play([...lead, move, ...tail]), upTo = await play([...lead, L]); if (x.stopped || !x.shots[0] || !upTo.end) return null;
    const y = await play([...lead, { wait: Math.max(0, x.shots[0].t - upTo.end.t) / 1000 }, ...tail]);
    return !y.end || y.stopped ? null : x.shots.some((s, i) => y.shots[i] && differs(s, y.shots[i]!, k => moving.has(k)).length > 0);
  };
  /** Each key that a node asks for, and a code: against a visit in which nobody does that, for as long. */
  async function onKeys(): Promise<void> {
    const a = keysAsked(p), deaf = deafKeys(p);
    for (const [, t] of deaf) fault(t);
    // Only those that a KeyIn can hear: the others are said above.
    const keys = Object.values(a.keys).flat().filter(k => typeof keyOf(p, k) !== 'string'), moves: { move: Move; says: string }[] = keys.slice(0, KEYS_MOST).map(k => ({ move: { key: k }, says: `the key ${quote(k, 40)}` }));
    if (keys.length > KEYS_MOST) not(`${keys.length - KEYS_MOST} of the keys`);
    for (const code of a.reader ? codesFor() : []) moves.push({ move: { code }, says: `the code ${quote(code, 60)}` });
    let tried = 0, read = 0; const good: Move[] = [], dead: typeof moves = [];
    for (const m of moves) {
      if (over()) { not('some of the keys'); break; }
      const is = await answers([], m.move); if (is === null) continue;
      if (m.move.code === undefined) tried++; else read++;
      if (is) good.push(m.move); else dead.push(m);
    }
    // What is heard only in the second step of a story: tried once more behind one that does something.
    const still: typeof moves = [];
    for (const m of dead) { let is = false; for (const g of good.slice(0, 2)) if (!over() && await answers([g], m.move)) { is = true; break; } if (!is) still.push(m); }
    // One code of several that fits is how a choice works: the others are no fault of the piece.
    const silent = still.filter(m => m.move.code === undefined || !good.some(g => g.code !== undefined));
    if (silent.length) hint(`${some(silent.map(m => m.says), 4)}: nothing changes, at the start or after another press. Wire ${silent.some(m => m.move.code === undefined) ? 'Pressed of its KeyIn' : 'Read of the reader'} to a word that the first state waits for, or ${silent.some(m => m.move.code === undefined) ? 'Down' : 'Text'} to a thing.`);
    if (tried) found.tried.push(`${plural(tried, 'key')} one by one`); if (read) found.tried.push(plural(read, 'code read', 'codes read'));
    not('a real button box and a real reader');
  }
  /** Made-up phones: three come in, one does what the page offers, and many vote at once. Against a visit in which nobody does that, for as long. */
  async function onPhones(): Promise<void> {
    let page = null as PhoneShown | null;
    if (over()) { not('the phones'); return; }
    await play([{ wait: 1 }, L], undefined, out => { page ??= out.phone ?? null; });
    if (!page) { not('the phones: no page is shown at the start'); return; }
    const { words } = page, kind = page.page, one: Move = { join: 1 }, moves: { before: Move[]; move: Move; says: string }[] = [{ before: [], move: { join: 3 }, says: 'three phones coming in' }];
    if (kind === 'Slider') moves.push(...[1, 0].map(to => ({ before: [one], move: { phone: 1, to }, says: `the slider at ${to}` })));
    else if (kind === 'Pad') moves.push({ before: [one], move: { phone: 1, to: { x: 0.9, y: 0.1 }, hold: 3 }, says: 'a finger on the field' });
    else moves.push(...words.map((w, i) => ({ before: [one], move: { phone: 1, to: w.trim() ? w : i + 1, hold: 3 }, says: `a tap on ${quote(w, 60)}` })), ...(words.length ? [{ before: [], move: { vote: words.length > 1 ? [12, 5] : [12], hold: 3 }, says: 'many votes at once' }] : []));
    let tried = 0; const good: Move[] = [], dead: typeof moves = [];
    for (const m of moves) {
      if (over()) { not('some of what phones can do'); break; }
      const is = await answers(m.before, m.move); if (is === null) continue;
      tried++;
      if (is) good.push(m.move); else dead.push(m);
    }
    // What is heard only in the second step of a story: tried once more behind one that does something.
    const still: typeof moves = [];
    for (const m of dead) { let is = false; for (const g of good.filter(g => g.phone !== undefined).slice(0, 2)) if (!over() && await answers([...m.before, g], m.move)) { is = true; break; } if (!is) still.push(m); }
    if (still.length) hint(`Phones, ${some(still.map(m => m.says), 4)}: nothing changes. Wire Count, Votes, Value or Points of Phone to a thing, or Pressed to a word that the first state waits for.`);
    if (tried) found.tried.push(`the phones (${kind}): ${plural(tried, 'act')} with made-up ones`);
    not('real phones on a real network');
  }
  /** The codes that the piece knows: what a channel is compared with that the reader writes, and texts beside it. And one that it does not know. */
  function codesFor(): string[] {
    const known = new Set<string>(), channels = new Set<string>();
    for (const k of keyNodes(p).filter(k => k.source === 'Reader')) {
      const g = graphAt(p, k.path)!;
      for (const w of g.wires.filter(w => w.from[0] === k.node && w.from[1] === 'Text')) {
        const n = g.nodes[w.to[0]]; if (!n) continue;
        if (n.use === CHANNEL_NODE && typeof n.set?.Channel === 'string') channels.add(n.set.Channel);
        for (const v of Object.values(n.in ?? {})) if ('value' in v && typeof v.value === 'string' && v.value) known.add(v.value);
      }
    }
    for (const n of graphs(p).flatMap(g => Object.values(g.graph.nodes))) for (const { machine } of n.machine ? machines(n.machine) : []) for (const a of machine.arrows) for (const c of [a.if, 'value' in a.when ? a.when.value : undefined]) for (const l of c ? ('all' in c ? c.all : c.any) : []) if (channels.has(l.channel) && typeof l.value === 'string' && l.value) known.add(l.value);
    return [...[...known].slice(0, 3), ...(known.size ? [] : ['4006381333931'])];
  }

  // 0. The buttons play well in every visit, but no wire takes them to a table.
  for (const u of uis) if (u.graph === 'root' && p.pucks[u.part.slice(5)]?.outputs.some(o => o.name === 'Puck UI') && !p.root.wires.some(w => w.from[0] === u.id && w.from[1] === 'Puck UI')) {
    const t = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === 'artlux/table@1'); fault(`Nobody sees ${quote(u.name, 60)}: its Puck UI goes to no table. ${JSON.stringify([...(t ? [] : [{ do: 'addNode', id: 'table', use: 'artlux/table@1' }]), { do: 'connect', from: `${u.id}.Puck UI`, to: `${t ?? 'table'}.Puck UI` }])}`);
  }
  // 1. At rest.
  const rest = await play([{ wait: 2 }, L, { wait: 60 }, L]);
  const start = rest.shots[0]; if (!start) { not('anything: the piece is too heavy to be played here'); return found; }
  const moving = new Set(rest.shots[1] ? [...differs(start, rest.shots[1])] : []);

  // 2. Each puck, and each thing around it.
  const alive = new Map<PuckId, 'yes' | 'no' | 'code'>(), turns = new Map<PuckId, string[]>(), first = new Map<PuckId, Shot>(), dead: { key: string; move: Move; says: string; widget: string }[] = [], good = new Set<string>(), never: { key: string; says: string; k: PuckId }[] = [], answered = new Set<string>(); let things = 0;
  const steps = (deg: number) => Math.max(1, Math.ceil(Math.abs(deg) / 8)) + 1, still = (deg: number): Move => ({ wait: steps(deg) * (1000 / 30) / 1000 });
  for (const k of usesPucks ? all : []) {
    if (over()) { not(`puck ${k}`); continue; }
    const there = await play([put(k), { wait: 1 }, L, { wait: 1 }, L]), none = await play([{ wait: there.shots[0] ? (there.shots[0].t - 1000 / 30) / 1000 : 1.2 }, L]), a = there.shots[0], b = none.shots[0]; if (!a || !b) continue;
    first.set(k, a); const shows = a.pages.has(k) || differs(a, b, k => WELCOME.test(k)).length > 0; alive.set(k, shows ? 'yes' : codeSees ? 'code' : 'no');
    // Turned, against one that lies still for just as long.
    const by = [300, -120], heard = new Set<string>(); let compared = false;
    for (const d of by) { const x = await play([put(k), { wait: 1 }, { turn: 'puck', puck: k, to: d }, L, { wait: 1.5 }, L]), y = await play([put(k), { wait: 1 }, still(d), L, { wait: 1.5 }, L]); for (const [i, s] of x.shots.entries()) if (y.shots[i]) { compared = true; for (const q of differs(s, y.shots[i]!, q => silent('-')(q))) heard.add(q); } }
    // A piece that only answers when the puck is turned does answer: "nothing appears" would send the model on a repair of what is right.
    if (!shows && !codeSees) { if (!heard.size) continue; alive.set(k, 'yes'); }
    if (compared) turns.set(k, [...heard]);
    const same = [...first].some(([q, s]) => q < k && s.pages.get(q) === a.pages.get(k) && uis.some(u => u.pucks.includes(q) && u.pucks.includes(k)));
    if (!same) for (const t of a.things.filter(t => t.puck === k)) for (const d of doings(a, t)) {
      if (over()) { not('some of the buttons'); break; }
      things++; const x = await play([put(k), { wait: 1 }, d.move, { wait: 0.1 }, L, { wait: 0.6 }, L, { wait: 1.5 }, L]), y = await play([put(k), { wait: 1 + 2 / 30 }, { wait: 0.1 }, L, { wait: 0.6 }, L, { wait: 1.5 }, L]);
      if (x.shots.length < 3 || y.shots.length < 3) continue;
      if (x.shots.some((s, i) => differs(s, y.shots[i]!, silent(d.widget)).length)) good.add(d.key); else dead.push(d);
    }
    // A choice that is chosen already changes nothing: tried once more behind another one.
    for (const d of dead.splice(0)) {
      const other = [...good].find(g => g !== d.key && g.startsWith(`${d.key.split('/').slice(0, 2).join('/')}/`)), pre = other ? [{ press: other, puck: k }, { wait: 1 }] : [];
      if (other) { const x = await play([put(k), { wait: 1 }, ...pre, d.move, { wait: 0.7 }, L]), y = await play([put(k), { wait: 1 }, ...pre, { wait: 2 / 30 }, { wait: 0.7 }, L]); if (x.end && y.end && differs(x.end, y.end, silent(d.widget)).length) { good.add(d.key); continue; } }
      never.push({ ...d, k });
    }
  }
  const fingerOnly = [...loose(p)].filter(([k]) => k.startsWith('finger ')).map(([k, t]) => ({ part: k.slice(7), text: t }));
  for (const [k, h] of turns) {
    const mine = uis.filter(u => u.pucks.includes(k)), f = fingerOnly.find(f => mine.some(u => u.part === f.part)), fix = f ? /(Then .*)$/.exec(f.text)?.[1] ?? '' : '';
    if (h.length) continue;
    if (codeSees) { not(`what your own code does when puck ${k} is turned`); continue; }
    if ([...turns.values()].some(l => l.length)) hint(`Turning puck ${k} changes nothing, turning the other one does. A node Puck looks at one puck only: a second one with "Which": "${k}", or a dial with "Turned By": "The puck" in a puck UI for both.`);
    else if (TURNS.test(wish)) fault(`Turning puck ${k} changes nothing, and the author asked for that${f ? `: only a finger moves its dial. ${fix.replace(/^Then /, 'Repair: ')}` : '. Take a dial with "set": {"Turned By": "The puck"}, or the Turns of a node Puck.'}`);
    else if (f) hint(`Turning puck ${k} changes nothing, only a finger moves its dial. ${fix.replace(/^Then /, 'If the puck should turn it: ')}`);
  }
  if (usesPucks) for (const [k, l] of alive) if (l === 'no' && k === 1 && ![...alive.values()].includes('yes')) fault(`Puck ${k} is put down, and nothing appears.`);

  // Each thing that a TableObject looks for, against a table where it never comes.
  const looked = new Set(graphs(p).flatMap(({ graph }) => Object.values(graph.nodes).flatMap(n => (n.use === TABLE_OBJECT && typeof n.set?.Object === 'string' && p.room.objects?.[n.set.Object] ? [n.set.Object] : []))));
  for (const o of [...looked].sort()) {
    if (over()) { not(`the object ${quote(p.room.objects![o]!.name, 60)}`); continue; }
    const there = await play([{ wait: 1 }, { put: o }, { wait: 0.8 }, L, { wait: 1.5 }, L]), none = await play([{ wait: 1 }, { wait: 0.2 }, { wait: 0.8 }, L, { wait: 1.5 }, L]);
    if (there.shots.length > 1 && none.shots.length > 1 && !there.shots.some((s, i) => none.shots[i] && differs(s, none.shots[i]!).length)) hint(`${quote(p.room.objects![o]!.name, 60)} is put on the table at the start, and nothing changes. Wire Placed or Here of its TableObject to a word that the first state waits for, or its At to a thing.`);
  }

  const bare = (key: string) => key.replace(/#\d|~\d+/g, '').split('/'), nameOf = (key: string, s: string) => { const [part, node, ...chain] = bare(key); let m = graphAt(p, part!)?.nodes[node!]?.machine; for (const c of chain) m = m?.states[c]?.inside; return quote(m?.states[s]?.name ?? s, 40); }, roots = (key: string) => !key.startsWith('puck:') && key.split('/').length === 2, firstOf = (key: string) => { const [part, node, ...chain] = bare(key); let m = graphAt(p, part!)?.nodes[node!]?.machine; for (const c of chain) m = m?.states[c]?.inside; return m?.first; };

  // Somebody on the floor, or hands on a wall, against nobody.
  if (hearsSensor(p)) await onAreas();
  if (hasKeyIn(p)) await onKeys();
  if (phoneNodes(p).length) await onPhones();

  // 3. Words: at the ends of every number, and after a jump.
  const numbers: { says: string; k: PuckId; to(v: number): Move; at(v: number): string; channel: string | undefined }[] = [];
  for (const [k, a] of first) {
    if (k > 1 && uis.some(u => u.pucks.length > 1 && u.pucks.includes(k))) continue;
    if (turns.get(k)?.length) { const d = a.things.find(t => t.puck === k && t.kind === 'dial'); numbers.push({ says: `puck ${k} turned`, k, to: v => ({ turn: 'puck', puck: k, to: Math.round(-330 + 660 * v) }), at: v => (v === 0 ? 'far to the left' : v === 1 ? 'far to the right' : 'a little'), channel: d?.channel }); }
    else for (const t of a.things.filter(t => t.puck === k && t.kind === 'dial' && t.channel)) { const r = a.visit.runs[t.run]!, n = graphAt(p, r.part)!.nodes[t.node]!, c = p.channels[t.channel!]!, num = (v: unknown, or: number) => (typeof v === 'number' ? v : or), lo = num(n.set?.Min, num(c.min, 0)), hi = num(n.set?.Max, num(c.max, 1)); if (hi > lo) numbers.push({ says: `${label(t)}`, k, to: v => ({ turn: `${r.part}/${t.node}`, to: lo + (hi - lo) * v, puck: k }), at: v => `at ${say(lo + (hi - lo) * v)}`, channel: t.channel }); }
  }
  const stuck = [...loose(p)].filter(([k]) => k.startsWith('stuck '));
  for (const n of numbers.slice(0, 4)) {
    if (over()) { not('words at the ends of every dial'); break; }
    const ends: [string, Shot][] = [];
    for (const v of [0, 0.5, 1]) { const x = await play([put(n.k), { wait: 1 }, ...(v === 0.5 ? [] : [n.to(v)]), { wait: 2 }, L]); if (x.end) { ends.push([v === 0.5 ? 'untouched' : n.at(v), x.end]); } }
    const keys = new Set(ends.flatMap(([, s]) => [...s.words.keys()]));
    for (const w of keys) { const says = ends.map(([a, s]) => [a, s.words.get(w) ?? '(gone)'] as const); if (new Set(says.map(x => x[1])).size > 1) { found.words.push(`${n.says}: ${w} ${says.map(([a, t]) => `${a} ${quote(t, 60)}`).join(', ')}`); if (says[0]![1] === says[2]![1]) hint(`${w} says ${quote(says[0]![1], 60)} at both ends of ${n.says}, and something else between. Right for an hour or a wheel; for weak to strong one end is wrong.`); } }
    // The same number must give the same words, whichever way it was reached: in one go, in small steps, or from the other end.
    ways: for (const v of [1, 0]) {
      const steps = Array.from({ length: 10 }, (_, i) => 0.5 + (v - 0.5) * (i + 1) / 10), quick0 = await play([put(n.k), { wait: 1 }, n.to(v), L]), spent = (quick0.end?.t ?? 0) / 1000;
      for (const [how, way] of [['in small steps', steps.flatMap(q => [n.to(q), { wait: 0.3 }])], ['from the other end', [n.to(1 - v), { wait: 1.5 }, n.to(v)]]] as const) {
        const slow = await play([put(n.k), { wait: 1 }, ...way, { wait: 1.5 }, L]); if (!slow.end) continue;
        const quick = await play([put(n.k), { wait: Math.max(1, 1 + slow.end.t / 1000 - spent - 1.5) }, n.to(v), { wait: 1.5 }, L]); if (!quick.end) continue;
        const bad = [...slow.end.words].filter(([k, w]) => quick.end!.words.get(k) !== undefined && quick.end!.words.get(k) !== w), st = [...slow.end.states].filter(([k, s]) => quick.end!.states.get(k) !== s);
        if (!bad.length && !st.length) continue;
        const fix = stuck.find(([k]) => st.some(([s]) => k.includes(` ${bare(s).slice(0, 2).join('/')}/`)))?.[1], what = bad.length ? bad.slice(0, 2).map(([k, w]) => `the words ${k} say ${quote(quick.end!.words.get(k), 60)} after one quick turn, and ${quote(w, 60)} ${how}`).join('; ') : st.slice(0, 2).map(([k, s]) => `${k} is in ${nameOf(k, quick.end!.states.get(k) ?? '')} after one quick turn, and in ${nameOf(k, s)} ${how}`).join('; ');
        if (fix) fault(`${n.says}, ${n.at(v)}: ${what}. ${/Give each .*/.exec(fix)?.[0] ?? fix}`); else hint(`${n.says}, ${n.at(v)}: ${what}. Is that meant?`);
        break ways;
      }
    }
  }
  // 4. The people: alone, two together, one who is silent, late, one who leaves, nobody. Everyone does what they have not done yet.
  const acting = [...first.keys()].filter(k => k < 3 && alive.get(k) === 'yes'), many = SEVERAL.test(wish);
  type Do = { t: number; go: (s: Shot) => Move | null };
  /** `once`: each thing one time, then only looks. */ const person = (k: PuckId, once = false) => { const done = new Map<string, number>(); let far = 0; return (s: Shot): Move | null => { const l = s.things.filter(t => t.puck === k).flatMap(t => doings(s, t)); if (turns.get(k)?.length && s.visit.pucks[k]?.here) l.push({ key: 'turn', move: { turn: 'puck', puck: k, to: (far + 1) % 4 * 100 }, says: '', widget: '' }); if (!l.length) return null; if (once) { l.splice(0, l.length, ...l.filter(x => !done.has(x.key))); if (!l.length) return null; } const d = l.reduce((a, b) => ((done.get(b.key) ?? 0) < (done.get(a.key) ?? 0) ? b : a)); done.set(d.key, (done.get(d.key) ?? 0) + 1); if (d.key === 'turn') far++; return d.move; }; };
  const scene = (list: Do[], end: number) => { const q = [...list].sort((a, b) => a.t - b.t); let done = false; return play([], (out, t) => { for (;;) { const n = q[0]; if (!n) { if (t < end * 1000 - 40) return { wait: (end * 1000 - t) / 1000 }; if (done) return null; done = true; return L; } if (n.t * 1000 > t + 40) return { wait: (n.t * 1000 - t) / 1000 }; q.shift(); const m = n.go(heardWords(shotOf(p, out, t))); if (m) return m; } }); };
  const at = (t: number, go: Do['go'] | Move): Do => ({ t, go: typeof go === 'function' ? go : () => go }), every = (from: number, to: number, by: number, go: Do['go']): Do[] => Array.from({ length: Math.max(0, Math.floor((to - from) / by)) }, (_, i) => at(from + i * by, go));
  const arrowsOf = (key: string) => { const [part, node] = bare(key); return graphAt(p, part!)?.nodes[node!]?.machine?.arrows ?? []; };
  /** One that only says whether a puck is there. */ const counts = (key: string) => { const [part, node] = bare(key), w = graphAt(p, part!)?.wires.filter(w => w.to[0] === node) ?? []; return w.length > 0 && w.every(w => graphAt(p, part!)!.nodes[w.from[0]]?.use === 'artlux/puck@1') && arrowsOf(key).every(a => !('value' in a.when)); };
  const been = (x: Played) => new Set(x.enters.filter(e => roots(e.key)).map(e => `${e.key} ${e.at}`));
  const idles = Object.values(p.root.nodes).filter(n => n.use === 'artlux/idle@1').map(n => (typeof n.set?.Seconds === 'number' ? n.set.Seconds : 60)), rests = Math.min(240, Math.max(75, ...idles.map(s => s + 15)));
  if (acting.length) {
    const [a, b] = acting as [PuckId, PuckId | undefined];
    const alone = await scene([at(0.2, put(a)), ...every(1.5, 60, 2, person(a))], 61), own1 = been(alone);
    const last = alone.acts.slice(-6); if (alone.acts.length > 8 && last.every(x => x.answered === false)) hint(`One person alone: after ${Math.round((alone.acts.findLast(x => x.answered !== false)?.t ?? 0) / 1000)} s nothing answers any more, though they go on.`);
    if (b !== undefined) {
      const two = await scene([at(0.2, put(a)), at(0.4, put(b)), ...every(2, 60, 4, person(a)), ...every(2.4, 60, 4, person(b))], 61);
      for (const e of two.enters.filter(e => roots(e.key))) { const next = two.enters.find(x => x.key === e.key && x.t > e.t && x.t - e.t < 900), by = next && two.acts.find(x => Math.abs(x.t - next.t) < 150), was = two.acts.find(x => Math.abs(x.t - e.t) < 150); if (next && by && was && by.who !== was.who && arrowsOf(e.key).some(a => a.from === e.at && a.to === next.at && 'word' in a.when)) { const t = `Two people act 0.4 s apart: the act of the second leaves ${nameOf(e.key, e.at)}, which came only through the first, before anybody could see it (${e.key}). Give each puck its own answer: recipe "Everybody answers".`; if (many) fault(t); else hint(t); break; } }
      const more = [...been(two)].filter(s => { const [k, x] = s.split(' ') as [string, string]; return !own1.has(s) && !counts(k) && /* A step on the way to what one person sees as well is no loss. */ !arrowsOf(k).some(a => a.from === x && a.to !== firstOf(k) && own1.has(`${k} ${a.to}`) && !arrowsOf(k).some(c => c.from === a.to && c.to === x)); }); if (more.length && been(two).size > 2) hint(`One person alone never came to ${some(more.map(s => nameOf(s.split(' ')[0]!, s.split(' ')[1]!)), 3)} in a minute, two people did. Somebody who is alone needs a way too.`);
      const q1 = person(a, true), q2 = person(a, true), acts = (q: Do['go']) => [2, 3.5, 5, 6.5, 8].map(t => at(t, q)), quiet = await scene([at(0.2, put(a)), at(0.4, put(b)), ...acts(q1)], 45), sole = await scene([at(0.2, put(a)), ...acts(q2)], 45), held = quiet.enters.filter(e => roots(e.key)).at(-1), missed = [...been(sole)].filter(s => !been(quiet).has(s));
      if (missed.length && held && held.t < 12_000 && held.at !== firstOf(held.key)) { const t = `One of two people does nothing: the piece stays in ${nameOf(held.key, held.at)} for more than 30 s, and the other waits. One person alone comes to ${nameOf(missed[0]!.split(' ')[0]!, missed[0]!.split(' ')[1]!)}. Beside the arrow with "every" put one with {"after": 20000}.`; if (many) fault(t); else hint(t); }
      const back = (with1: Played, without: Played, or?: Shot) => (with1.end && without.end ? [...without.end.states].filter(([k, s]) => (roots(k) || k.includes(`#${a}`)) && with1.end!.states.has(k) && with1.end!.states.get(k) !== s && [firstOf(k), or?.states.get(k)].includes(with1.end!.states.get(k))) : []), goes = (l: [string, string][]) => l.slice(0, 2).map(([k, s]) => `${k} goes back from ${nameOf(k, s)} to where it was`).join('; ');
      const soon = () => { const q = person(a); return [at(0.2, put(a)), at(2, q), at(4, q)]; }, lost = back(await scene([...soon(), at(10, put(b))], 11.5), await scene(soon(), 11.5)); if (lost.length) hint(`Somebody comes late with puck ${b}: ${goes(lost)}, so the first person loses what they had.`);
      const both = () => [at(0.2, put(a)), at(0.4, put(b)), at(3, person(a)), at(3.4, person(b))], gone = back(await scene([...both(), at(6, { lift: b })], 11), await scene(both(), 11), first.get(a)); if (gone.length) hint(`One of two lifts the puck: ${goes(gone)} within 5 s, and the other begins again. Wait 10 s before it ends: they may only look at the puck.`);
      // The same thing in two hands.
      const shared = new Set(first.get(a)!.things.filter(t => t.puck === a && t.channel && p.channels[t.channel]?.of === 'table' && t.kind !== 'items').map(t => t.channel!)), too = first.get(b)!.things.filter(t => t.puck === b && t.channel && shared.has(t.channel)); if (too.length) hint(`Both pucks change the same ${some([...new Set(too.map(t => quote(p.channels[t.channel!]!.name, 40)))], 3)}: the last hand wins. Right for one thing that all share; else a channel with "of": "puck".`);
      found.tried.push('one person alone, two together, one who is silent, one who comes late, one who leaves');
    } else found.tried.push('one person alone');
    // Everybody leaves in the middle.
    let kept = false, home = true;
    for (const n of [1, 2, 3, 5]) {
      if (kept || over()) break;
      const q = person(a), T = 2 * n + 3, empty = await scene([at(0.2, put(a)), ...(b === undefined ? [] : [at(0.4, put(b))]), ...Array.from({ length: n }, (_, i) => at(2 + 2 * i, q)), ...(b === undefined ? [] : [at(2 * n + 0.4, person(b))]), ...[a, b].flatMap((k, i) => (k === undefined ? [] : [at(T + i * 0.1, { lift: k })])), at(T + rests, L), at(T + rests + 1, put(a))], T + rests + 2.2), calm = empty.shots[0], again = empty.end;
      if (!calm) { home = false; continue; }
      const st = [...calm.states].filter(([k, s]) => start.states.has(k) && start.states.get(k) !== s && !moving.has(`state ${k}`) && firstOf(k) !== s), ch = [...calm.channels].filter(([k, v]) => start.channels.has(k) && !near(start.channels.get(k), v) && !near(p.channels[k.replace(/#\d$/, '')]?.start, v) && say(v) !== say(start.channels.get(k)) && !moving.has(`channel ${k}`) && !unread.has(k)).filter(([k], _, l) => p.channels[k]!.write !== 'logic' || l.every(([k]) => p.channels[k]!.write === 'logic'));
      if (st.length || ch.length) { kept = true; const t = `Everybody left after ${plural(n, 'act')}, and ${Math.round(rests)} s later the next visitor still meets what the last one left: ${some([...st.map(([k, s]) => `${k} is in ${nameOf(k, s)}`), ...ch.map(([k, v]) => `${quote(p.channels[k]!.name, 40)} is ${say(v)}, at the start ${say(p.channels[k]!.start)}`)], 4)}. ${/* The edit is named only where it has something to do. */ makeRest(p, {}) ? '{"do":"makeRest","seconds":60} brings it back; your own code needs' : 'Your own code can put it back: give it'} an input Rest for it (switch: true while nobody is there).`; if (RETURNS.test(wish) || /* A story for several people that stays in its middle; a menu may keep what was chosen. */ many && st.some(([k]) => arrowsOf(k).some(a => 'after' in a.when))) fault(t); else hint(`${t} A scene may stay as it is.`); }
      const pg = first.get(a)?.pages.get(a); if (again && pg !== undefined && again.pages.get(a) !== pg) { kept = true; fault(`Somebody comes with puck ${a} after a rest: it shows ${quote(again.pages.get(a) ?? 'nothing', 40)}, and ${quote(pg, 40)} for the first visitor.`); }
    }
    if (!kept && home && !over()) found.tried.push(`everybody leaves in the middle: after ${Math.round(rests)} s it is as at the start`);
    // The puck was left lying there, and somebody else comes to it.
    if (idles.length) { const q = person(a), r = person(a), then = await scene([at(0.2, put(a)), at(2, q), at(4, q), at(4 + rests, r), at(6 + rests, r)], 7 + rests), end = then.acts.slice(-2); if (end.length === 2 && end.every(x => x.answered === false) && then.acts[0]?.answered === true) fault(`The puck was left lying there, the piece went to rest, and now nothing it can do is answered: ${end.map(x => x.what).join(', ')}. Lead out of the rest with "Goes Active" of Idle.`); }
  }
  // Dead at the start, and used later: that is no fault, only a button that shows itself too early.
  const mute = (key: string) => { const c = graphAt(p, key.slice(0, key.indexOf('/')))?.nodes[key.split('/')[1]!]?.set?.Channel; return typeof c === 'string' && unread.has(c); }, later = never.filter(d => /* a value that nobody reads is no answer, whenever it comes */ !mute(d.key) && (answered.has(`press ${d.key}`) || answered.has(`turn ${d.key}`) || awaited(p, d.key))); for (const d of never) if (!later.includes(d)) fault(`${d.says[0]!.toUpperCase()}${d.says.slice(1)} (puck ${d.k}) changes nothing. ${deadWhy(p, d.key)}`);
  if (later.length) hint(`${some(later.map(d => d.says.replace(/^\w+ /, '')), 4)}: at the start ${later.length === 1 ? 'it answers' : 'they answer'} nothing, only later. A visitor who begins there thinks that it is broken: hide ${later.length === 1 ? 'it' : 'them'} until then (input Show), or let every one of them begin.`);
  // Words that a wire or a channel brings, and that are the same whatever was done.
  const live = new Set<string>(); for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) for (const q of TEXTS[n.use] ?? []) if (graph.wires.some(w => w.to[0] === i && w.to[1] === q) || n.in?.[q] && 'channel' in n.in[q]!) { const at = `${path}/${i}${q === 'Text' ? '' : `.${q}`}`; if (madeByCode(p, path, i, q)) { if (seenWords.has(at)) not(`the words of ${at}: your own code makes them`); } else live.add(at); }
  // A line that is longer than its picture: both ends are cut, on the wall where everybody reads. Also the texts that no visit came to.
  for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) if (n.use === 'artlux/text-2d@1' && !graph.wires.some(w => w.to[0] === i && ['Transform', 'Size', 'Break', 'At'].includes(w.to[1]))) {
    const v = (k: string) => { const x = n.in?.[k]; return !x ? undefined : 'value' in x ? x.value : null; }, size = v('Size') ?? 80, from = n.in?.Text, c = from && 'channel' in from ? from.channel : undefined; if (v('Size') === null || v('Transform') !== undefined || typeof size !== 'number') continue;
    const all = [...seenWords.get(`${path}/${i}`) ?? [], ...(c === undefined ? [] : graphs(p).flatMap(g => Object.values(g.graph.nodes)).flatMap(m => (m.machine ? machines(m.machine).flatMap(x => Object.values(x.machine.states).flatMap(s => s.sets ?? [])) : [])).flatMap(s => (s.channel === c && 'to' in s && typeof s.to === 'string' ? [s.to] : [])))], long = all.flatMap(t => t.split('\n')).reduce((a, b) => (b.length > a.length ? b : a), '');
    // Broken into lines it can be too high for its place, so the first or the last one is cut.
    const wide = Number(v('Break')) || (long.length * size * LETTER > WIDE ? 1500 : 0), at = v('At') as { x?: number; y?: number } | undefined, y = typeof at?.y === 'number' ? at.y : 0, lines = Math.max(0, ...all.map(t => t.split('\n').reduce((n, l) => n + (wide ? Math.max(1, Math.ceil(l.length * size * LETTER / wide)) : 1), 0))), high = (lines - 1) * size * STEP + size, most = Math.max(0, 470 - high / 2);
    if (v('At') !== null && Math.abs(y) + high / 2 > 500 + size / 4) fault(`${plural(lines, 'line')} of ${path}/${i} do not fit at their place, so the first or the last one is cut. ${high > 940 ? 'Make Size smaller, or the text shorter.' : `${JSON.stringify({ do: 'setInput', graph: path, id: i, name: 'At', input: { value: { x: at?.x ?? 0, y: Math.round(Math.sign(y) * most) } } })}.`}`);
    if (!v('Break') && long.length * size * LETTER > WIDE) fault(`The line ${quote(long, 80)} of ${path}/${i} is wider than its picture, and both ends are cut. ${JSON.stringify({ do: 'setInput', graph: path, id: i, name: 'Break', input: { value: 1500 } })}: then it goes on in a second line.`);
  }
  if (numbers.length || good.size > 1) for (const [k, l] of seenWords) if (live.has(k) && l.size === 1) { const t = `The words of ${k} are always ${quote([...l][0], 60)}, whatever is turned or pressed: ${wordsWhy(p, k)}`; if (SPEAKS.test(wish)) fault(t); else hint(t); }
  for (const x of people(p)) if (x.key.startsWith('alone')) { if (!onePuck(wish)) found.plan = x.text; } else if (/^(twice|asleep|beginning)/.test(x.key) && !(x.key.startsWith('twice') && [...found.faults, ...found.hints].some(t => t.startsWith('Two people act')))) hint(x.text);
  if (ENDS.test(wish) && !graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => n.machine)) && !codes.length) hint('The author speaks of an end or a result, and nothing here has states that could come to one.');

  // 5. What nobody has tried.
  const felt = graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => /^artlux\/(touch-3d|touch-2d|touches|touch-gesture|touch-orbit)@/.test(n.use)).map(([i]) => `${path}/${i}`)), byHand = codes.filter(c => /\b(tap|finger)\s*\(|userData\.touch/.test(c.code));
  if (felt.length || byHand.length) not(`a finger on things of the picture (${some([...felt, ...byHand.map(c => c.at)], 4)})`);
  if (codes.length) not(`what is seen of your own code (${some(codes.map(c => c.name), 3)})`);
  if (all.length > 2) not('three pucks on one table'); const has = (r: RegExp) => graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => r.test(n.use)));
  if (has(/^artlux\/(audio|\w+-sound|video-in|ndi-receiver|spout-receiver|local-time)/)) not('sound, cameras, live pictures and other times of the day');
  if (has(/^artlux\/(osc|websocket)-receiver@/)) not('what boards and other programs say: simulate it with {"message": "device/name", "to": 12.3}');
  const table = Object.values(p.room.outputs).some(o => o.kind === 'table'), sensed = hearsSensor(p), walls = spots(p).filter(s => s.touch);
  if (table || !sensed && !walls.length) not(table || !sensed ? 'more than two people, real hands and a real table' : 'more than two people and a real sensor');
  else {
    // No table, so none is named. Hands are those on a wall that somebody waits for.
    found.bare = true;
    const hands = walls.length > 0 && (graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => HEARS_FINGERS.includes(n.use))) || zonesOf(p).some(z => z.spot.touch));
    if (sensed) not('real people and a real sensor'); else if (!hands) not('more than two people and real hands');
    if (hands) not('real hands on the wall');
  }
  if (things) found.tried.push(`${plural(things, 'button or dial', 'buttons and dials')} one by one`); if (turns.size) found.tried.push('each puck put down and turned');
  return found;
}
/** Both halves in few lines: a small model reads the first ones. `drawn` null: no page that draws was there. */
export function told(f: Found, drawn: (Pick<Found, 'faults' | 'hints' | 'tried' | 'untried'> & { did: boolean }) | null): string {
  const faults = [...f.faults, ...drawn?.faults ?? []], hints = [...f.hints, ...drawn?.hints ?? []], tried = [...f.tried, ...drawn?.tried ?? []], cut = (l: string[], n: number) => [...l.slice(0, n).map(x => `- ${line(x, 700)}`), ...(l.length > n ? [`- … ${l.length - n} more`] : [])], untried = [...f.untried.filter(x => !(drawn?.did && drawn.tried.length && x.startsWith('a finger on things of the picture'))), ...drawn?.untried ?? []];
  return [`REHEARSED: ${faults.length ? plural(faults.length, 'fault') : 'no fault found'}. Played on a copy: ${tried.join('; ') || (f.bare ? 'nobody there' : 'nobody at the table')}.`, ...(faults.length ? ['Faults, to be repaired:', ...cut(faults, 6)] : []), ...(hints.length ? ['Perhaps meant so (no faults; change them only when the author wants it otherwise):', ...cut(hints, 5)] : []), ...(f.words.length ? ['Words that change. Do they fit?', ...cut(f.words, 4)] : []), ...(f.plan ? [`One question of the plan: ${f.plan}`] : []), `NOT TRIED: ${untried.map(x => line(x, 200)).join('; ')}.`].join('\n');
}
/** Does own code make these words? Followed back through wires and channels. */
function madeByCode(p: Project, path: string, node: string, name: string, deep = 0): boolean {
  if (deep > 12) return false; const g = graphAt(p, path), w = g?.wires.find(w => w.to[0] === node && w.to[1] === name), i = g?.nodes[node]?.in?.[name];
  if (w) { const n = g!.nodes[w.from[0]]; return !!n && (hasCode(n.use) || [...Object.keys(n.in ?? {}), ...g!.wires.filter(x => x.to[0] === w.from[0]).map(x => x.to[1])].some(q => madeByCode(p, path, w.from[0], q, deep + 1))); }
  if (i && 'channel' in i) return graphs(p).some(({ path: q, graph }) => Object.entries(graph.nodes).some(([k, n]) => n.use === 'artlux/channel@1' && n.set?.Channel === i.channel && madeByCode(p, q, k, 'Value', deep + 1)));
  return false;
}
function wordsWhy(p: Project, at: string): string {
  const [path, rest] = [at.slice(0, at.indexOf('/')), at.slice(at.indexOf('/') + 1)], [node, pin = 'Text'] = rest.split('.'), i = graphAt(p, path)?.nodes[node!]?.in?.[pin];
  if (i && 'channel' in i && !uses(p, i.channel).writes.length) return `nothing writes the channel ${quote(p.channels[i.channel]?.name ?? i.channel, 40)}. Write it with a node Channel (setting Channel ${JSON.stringify(i.channel)}, the words into its Value), or let the states of an Automata set it.`;
  return 'nothing that moves reaches the node that chooses them. Follow the wires back from there: an input that should follow the number has none.';
}
/** The likely reason, as the loose ends know it. */
/** An arrow waits for the word of this button, in a state that no visit came to: "Play again" at the end of a long quiz. */
function awaited(p: Project, key: string): boolean {
  const cut = key.indexOf('/'), path = key.slice(0, cut), g = graphAt(p, path), node = key.slice(cut + 1).split('/')[0]!; if (!g) return false;
  const hears = (h: typeof g, to: readonly [string, string]) => { const m = h.nodes[to[0]]?.machine; return !!m && machines(m).some(x => x.machine.arrows.some(a => 'word' in a.when && a.when.word === to[1])); };
  return g.wires.some(w => w.from[0] === node && (hears(g, w.to) || w.to[0] === 'out' && Object.entries(p.root.nodes).some(([i, n]) => n.use === path && p.root.wires.some(r => r.from[0] === i && r.from[1] === w.to[1] && hears(p.root, r.to)))));
}
function deadWhy(p: Project, key: string): string {
  const [part, node] = [key.slice(0, key.indexOf('/')), key.split('/')[1]!], l = loose(p); for (const [k, t] of l) if (k.startsWith(`event ${part}/${node}`) || k.startsWith('unread ')) return t;
  return 'Wire its event to a word that the Automata waits for, or let something read its channel.';
}

/** A node that hears the sensor, or is fed by one, and tells by a switch or an event: what a visit has to reach. */
interface Zone { key: string; path: string; node: Id; name: string; spot: Spot; /** The key of the node that hears for it; its own. */ source: string; switches: string[]; /** Where its own settings put it, in units of the picture. Empty: nobody can say. */ middles: Point[]; /** It has a place, and a wire brings it. */ placed: boolean; /** Something hangs on its events or switches. */ wired: boolean; /** A wire turns it off and on. */ switched: boolean; wide: number; /** It waits before it counts somebody in. */ waits: boolean }
function zonesOf(p: Project): Zone[] {
  return graphs(p).flatMap(({ kind, path, graph }) => (kind === 'puck' ? [] : Object.entries(graph.nodes).flatMap(([i, n]): Zone[] => {
    const into = (name: string) => graph.wires.find(w => w.to[0] === i && w.to[1] === name), hears = HEARS_SENSOR.has(n.use);
    // Fed with its places: a zone. What only gets an event may answer much later, such as a film that finishes, so it is not judged here.
    const from = hears ? i : graph.wires.find(w => w.to[0] === i && HEARS_SENSOR.has(graph.nodes[w.from[0]]?.use ?? '') && libraryPins(graph.nodes[w.from[0]]!.use, graph.nodes[w.from[0]]!.set ?? {})?.out.find(o => o.name === w.from[1])?.kind === 'point' && pinsOfNode(p, path, i, libraryPins)?.in.find(x => x.name === w.to[1])?.kind === 'point')?.from[0];
    const pins = from === undefined ? null : pinsOfNode(p, path, i, libraryPins); if (!pins || !pins.out.some(o => !o.many && o.kind === 'event' || o.kind === 'switch')) return [];
    const source = graph.nodes[from!]!, spot = spotOf(p, source); if (!spot) return [];
    const value = (name: string) => { const given = n.in?.[name], pin = pins.in.find(x => x.name === name); return into(name) || !pin ? undefined : given ? 'value' in given ? given.value : undefined : pin.value; };
    // Millimetres of the floor, where its source speaks so.
    const k = source.set?.Units === 'Millimetres' ? 1 / spot.height : 1, points = pins.in.filter(x => x.kind === 'point'), free = points.find(x => value(x.name) !== undefined), width = value('Width');
    const middles = free ? [value(free.name)].flat().filter((q): q is Point => typeof (q as Point | null)?.x === 'number').map(q => ({ x: q.x * k, y: q.y * k })) : [];
    return [{ key: `${path}/${i}`, path, node: i, name: nodeName(p, n, i), spot, source: `${path}/${from}`, switches: pins.out.filter(o => o.kind === 'switch' && !o.optional).map(o => o.name), middles, placed: points.length > 0 && !free, wired: graph.wires.some(w => w.from[0] === i && pins.out.some(o => o.name === w.from[1] && (o.kind === 'event' || o.kind === 'switch'))),
      switched: pins.in.some(x => x.kind === 'switch' && !!into(x.name)), wide: typeof width === 'number' ? width * k : 0, waits: pins.in.some(x => x.name === 'In After') }];
  })));
}
