// A beginning and an end for a piece: a few words while nobody is there, and the way back when everybody has gone. One edit makes all of it, as nodes that the author sees and changes like any others.
// It only adds. Where the author has an invitation, a way home or a state that puts a value back, that one stays and nothing is made beside it.
import { hasItems, WRITES } from '@artlux/ix-contracts';
import type { Project, PuckId } from '@artlux/ix-contracts';
import { freshId, graphs, machines } from '@artlux/ix-project';
import { hasCode } from './outline.ts';
import { people, sendersOf, uisOf, wayHome } from './people.ts';
import { id as word, plural, quote, some } from './text.ts';

type Loose = Record<string, any>;
export const MAKE_REST = '{"do":"makeRest","text":"Put a puck on the table","seconds":60}';
export const REST_TEXT = `${MAKE_REST} gives the piece a beginning and an end. "text" is seen while nobody is there: on the table, or on the wall when nothing is on the table; it goes at the first touch. When nobody has used the table for "seconds", each Automata that waits for people goes back to its first state, and what was turned or switched goes back to its start. Your own code goes back too if it has an input {"name": "Rest", "kind": "switch"}: true while nobody is there. Leave "text" out for the way back alone. What the piece has already is not made twice.`;

/** An invitation says what to do: a verb in front of something, in the languages of our authors. */
const INVITES = /(^|[\n.!?:,–-]\s*|\b(please|bitte|to begin|to start|zum start(en)?|pour commencer),?\s+)(put|place|lay|set|touch|tap|press|slide|swipe|drag|pick|choose|turn|move|leg(e|t|en)?|stell(e|t|en)?|setz(e|t|en)?|berühr(e|t|en)?|tipp(e|t|en)?|drück(e|t|en)?|wähl(e|t|en)?|schieb(e|t|en)?|zieh(e|t|en)?|dreh(e|t|en)?|pose[rz]?|place[rz]|touche[rz]?|appuie[rz]?|appuyez|choisi(s|r|ssez)|glisse[rz]?|tourne[rz]?|met(s|tez)|pon|toca|elige|gira|metti|tocca|scegli)\s+\p{L}/iu;
const NO_WORDS = /\b(no|without( any)?) (words?|texts?|writing|instructions?|invitation)\b|\bohne (worte|text|schrift)|\bkeine? (worte|text|schrift)|\bsans (textes?|mots|paroles)\b|\baucun (texte|mot)\b/i,
  NO_WAY = /\b(never|not|n't) (be )?(reset|go(es)? back|starts? (again|over))|\b(stays?|remains?) (as (it|they)|for good|until|all day|there)|\bfor ?ever\b|\b(all|whole) day\b|\bkeeps? (growing|everything|all|what)|\b(bleib(t|en)?|behält)\b.{0,40}\b(stehen|erhalten|für immer|den ganzen tag)|\bden ganzen tag\b|\breste(nt)?\b.{0,30}\b(en place|toujours)|\btoute la journée\b/i;
/** Which language, by its small words. Null: another one, and then the model writes the text. */
const SMALL: Record<string, RegExp> = { en: /\b(the|and|with|when|of|is|to|on|it|each)\b/gi, de: /\b(der|die|das|und|mit|wenn|ein|eine|ist|auf|den|sich)\b/gi, fr: /\b(le|la|les|et|avec|quand|une?|des|est|sur|qui|du)\b/gi };
const TEXTS: Record<string, Record<Way, string>> = { en: { puck: 'Put a puck on the table', table: 'Touch the table', wall: 'Touch the picture' }, de: { puck: 'Stell einen Puck auf den Tisch', table: 'Berühre den Tisch', wall: 'Berühre das Bild' }, fr: { puck: 'Pose un palet sur la table', table: 'Touche la table', wall: "Touche l'image" } };
type Way = 'puck' | 'table' | 'wall';
export function languageOf(wish: string): string | null {
  const l = Object.entries(SMALL).map(([k, r]) => [k, wish.match(r)?.length ?? 0] as const).sort((a, b) => b[1] - a[1]); return l[0]![1] > 1 && l[0]![1] > l[1]![1] ? l[0]![0] : null;
}

const codeOf = (n: { set?: Record<string, unknown> }) => String(n.set?.Code ?? '');
/** What a visitor does first. Null: nobody does anything here, so nobody is invited. */
export function firstAct(p: Project): Way | null {
  const all = graphs(p).flatMap(g => Object.values(g.graph.nodes).map(n => ({ n, puck: g.kind === 'puck' })));
  if (uisOf(p).length || all.some(({ n, puck }) => !puck && n.use === 'artlux/puck@1' || hasCode(n.use) && /\bpucks\b/.test(codeOf(n)))) return 'puck';
  if (!all.some(({ n }) => /^artlux\/(touch-3d|touch-2d|touches|touch-gesture)@/.test(n.use) || hasCode(n.use) && /\b(tap|finger)\s*[(:]/.test(codeOf(n)))) return null;
  return onTable(p) ? 'table' : 'wall';
}
const tableOf = (p: Project) => { const k = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === 'artlux/table@1'), out = Object.keys(p.room.outputs).find(k => p.room.outputs[k]!.kind === 'table'), o = p.room.outputs[String(k && p.root.nodes[k]!.set?.Output || out)] ?? p.room.outputs[out ?? '']; return k && o?.kind === 'table' ? { node: k, o } : null; };
const onTable = (p: Project) => { const t = tableOf(p); return !!t && p.root.wires.some(w => w.to[0] === t.node); };
/** Everything that can be read before somebody has done something, also in own code. */
export function invites(p: Project): boolean {
  const l: unknown[] = Object.values(p.channels).map(c => c.start);
  for (const { kind, graph } of graphs(p)) if (kind !== 'puck') for (const n of Object.values(graph.nodes)) {
    for (const i of Object.values(n.in ?? {})) if ('value' in i) l.push(i.value);
    if (n.machine) for (const { machine: m } of machines(n.machine)) for (const s of m.states[m.first]?.sets ?? []) if ('to' in s) l.push(s.to);
    if (hasCode(n.use)) l.push(...[...codeOf(n).matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.){6,160})\1/g)].map(x => x[2]!.replace(/\\n/g, '\n')));
  }
  return l.some(t => typeof t === 'string' && INVITES.test(t));
}
/** In which states of root a piece can stay for ever once somebody was there. */
function stays(p: Project): { node: string; states: string[]; first: string }[] {
  return Object.entries(p.root.nodes).flatMap(([node, n]) => {
    const m = n.machine; if (!m || Object.keys(m.states).length < 2) return [];
    const by = m.arrows.flatMap(a => ('word' in a.when ? sendersOf(p, p.root, node, a.when.word) : []));
    // Two small states that only say whether a puck is there: they follow the puck, not the time.
    if (!by.some(s => s.as === 'hand' || s.as === 'placed' || s.as === 'back') || by.some(s => s.as === 'gone') && by.every(s => s.as === 'placed' || s.as === 'gone') && !m.arrows.some(a => 'value' in a.when)) return [];
    const reached = new Set([m.first]); for (let was = 0; was !== reached.size;) { was = reached.size; for (const a of m.arrows) if (reached.has(a.from)) reached.add(a.to); }
    // Time alone brings it home, or it listens to Idle in this very state. A step of a moment needs no arrow.
    const hears = (s: string) => m.arrows.some(a => a.from === s && !a.if && ('word' in a.when ? sendersOf(p, p.root, node, a.when.word).some(x => x.as === 'idle') : 'after' in a.when && a.when.after <= 1000));
    /** Where Idle leads is a rest of its own, though it is not the first state. */ const asleep = (s: string) => m.arrows.some(a => a.to === s && 'word' in a.when && sendersOf(p, p.root, node, a.when.word).some(x => x.as === 'idle'));
    const states = [...reached].filter(s => s !== m.first && m.states[s] && !m.states[s]!.end && !hears(s) && !asleep(s) && wayHome(p, p.root, node, m, s, true) !== 'yes'); return states.length ? [{ node, states, first: m.first }] : [];
  });
}
/** What a hand has changed, or a state has counted, and nothing puts back. */
function kept(p: Project): string[] {
  const all = graphs(p), sets = all.flatMap(g => Object.values(g.graph.nodes)).flatMap(n => (n.machine ? machines(n.machine).flatMap(({ machine: m }) => Object.entries(m.states).flatMap(([k, s]) => (s.sets ?? []).map(x => ({ ...x, first: k === m.first })))) : []));
  const by = new Set<string>(sets.filter(s => 'add' in s).map(s => s.channel)); for (const { kind, graph } of all) for (const n of Object.values(graph.nodes)) if ((WRITES[n.use] || kind === 'puck' && hasItems(n.use)) && typeof n.set?.Channel === 'string') by.add(n.set.Channel);
  // Computed from a puck, and written by a node: it stands where the puck was lifted.
  for (const { graph } of all) for (const [i, n] of Object.entries(graph.nodes)) if (n.use === 'artlux/channel@1' && typeof n.set?.Channel === 'string') {
    const seen = new Set([i]), next = [i]; let hand = false; while (next.length) { const k = next.pop()!; for (const w of graph.wires) if (w.to[0] === k && !seen.has(w.from[0])) { const u = graph.nodes[w.from[0]]?.use ?? ''; seen.add(w.from[0]); next.push(w.from[0]); if (/^(artlux\/puck@|puck:)/.test(u)) hand = true; } }
    if (hand) by.add(n.set.Channel);
  }
  // Chosen with a button that leads through a small state.
  for (const [i, n] of Object.entries(p.root.nodes)) if (n.machine) for (const a of n.machine.arrows) if ('word' in a.when && sendersOf(p, p.root, i, a.when.word).some(s => s.as === 'hand')) for (const s of n.machine.states[a.to]?.sets ?? []) if ('to' in s) by.add(s.channel);
  // A state puts it back only if somebody comes there when nobody plays: a first state, or one that Idle leads to. "Scarf full" is no way back.
  const idles = new Set(Object.entries(p.root.nodes).flatMap(([i, n]) => (n.machine?.arrows ?? []).filter(a => 'word' in a.when && sendersOf(p, p.root, i, a.when.word).some(s => s.as === 'idle')).flatMap(a => (n.machine!.states[a.to]?.sets ?? []).flatMap(s => ('to' in s ? [s.channel] : [])))));
  return [...by].filter(k => p.channels[k] && !p.channels[k]!.keep && !idles.has(k) && !sets.some(s => s.channel === k && 'to' in s && s.first));
}
/** Inputs of own code that wait to be told. */
const waits = (p: Project) => graphs(p).filter(g => g.path === 'root').flatMap(({ graph }) => Object.entries(graph.nodes).filter(([k, n]) => { if (!hasCode(n.use)) return false; let l: Loose[] = []; try { l = JSON.parse(String(n.set?.Pins || '{}')).inputs ?? []; } catch { /* a code that is not right yet */ } return l.some(i => i?.name === 'Rest' && i.kind === 'switch') && !n.in?.Rest && !graph.wires.some(w => w.to[0] === k && w.to[1] === 'Rest'); }).map(([k]) => k));

export interface Rest { edits: Loose[]; said: string; text: string | null; back: boolean }
/** Null: it has all of it. `back` false: only the words. */
export function makeRest(p: Project, o: { text?: string; seconds?: number; back?: boolean }): Rest | null {
  const way = firstAct(p); if (way === null) return null;
  const back = o.back !== false, stay = back ? stays(p) : [], put = back ? kept(p) : [], codes = waits(p), text = o.text?.trim() && !invites(p) ? o.text.trim().slice(0, 120) : null;
  if (!stay.length && !put.length && !codes.length && !text) return null;
  const nodes = new Set(Object.keys(p.root.nodes)), fresh = (want: string) => { const k = freshId([...nodes], want); nodes.add(k); return k; }, edits: Loose[] = [], add = (want: string, use: string, more: Loose = {}) => { const id = fresh(want); edits.push({ do: 'addNode', graph: 'root', id, node: { use: use === 'automata' ? use : `artlux/${use}@1`, ...more } }); return id; }, wire = (from: [string, string], to: [string, string]) => edits.push({ do: 'connect', graph: 'root', from, to });
  const had = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === 'artlux/idle@1'), seconds = Math.min(600, Math.max(10, Number(o.seconds) || 60)), idle = had ?? add('idle', 'idle', { set: { Seconds: seconds } }), after = had ? Number(p.root.nodes[had]!.set?.Seconds ?? 60) : seconds;
  for (const { node, states, first } of stay) {
    const m = p.root.nodes[node]!.machine!, heard = p.root.wires.find(w => w.from[0] === idle && w.from[1] === 'Goes Idle' && w.to[0] === node)?.to[1] ?? 'nobody', ids = m.arrows.map(a => a.id);
    for (const s of states) { const id = freshId(ids, `home-${s}`); ids.push(id); edits.push({ do: 'addArrow', machine: { graph: 'root', node }, arrow: { id, from: s, to: first, when: { word: heard } } }); }
    if (!p.root.wires.some(w => w.from[0] === idle && w.to[0] === node && w.to[1] === heard)) wire([idle, 'Goes Idle'], [node, heard]);
  }
  if (put.length || codes.length || text) {
    const channel = freshId(Object.keys(p.channels), 'resting'), sets = put.map(k => ({ channel: k, to: p.channels[k]!.start }));
    edits.push({ do: 'setChannel', id: channel, channel: { name: channel, kind: 'switch', start: true, of: 'table', write: 'logic' } });
    const at = add('at-rest', 'automata', { name: 'Nobody there', machine: { first: 'rest', states: { rest: { name: 'At rest', sets: [{ channel, to: true }, ...sets] }, busy: { name: 'In use', sets: [{ channel, to: false }] } }, arrows: [{ id: 'a1', from: 'rest', to: 'busy', when: { word: 'somebody' } }, { id: 'a2', from: 'busy', to: 'rest', when: { word: 'nobody' } }] } });
    wire([idle, 'Goes Idle'], [at, 'nobody']); wire([idle, 'Goes Active'], [at, 'somebody']);
    // Idle says "active" only after it was idle: the very first visitor is heard by the puck and the finger themselves.
    if (way === 'puck') for (const n of [1, 2]) wire([Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === 'artlux/puck@1' && p.root.nodes[k]!.set?.Which === String(n)) ?? add(`person${n}`, 'puck', { set: { Which: String(n) } }), 'Placed'], [at, 'somebody']);
    wire([add('fingers', 'touches', way === 'wall' ? { set: { Where: 'All' } } : {}), 'Down'], [at, 'somebody']);
    for (const k of codes) edits.push({ do: 'setInput', graph: 'root', id: k, name: 'Rest', input: { channel } });
    if (text) words(p, text, channel, add, wire);
  }
  const said = [...(text ? [`${quote(text, 120)} is seen while nobody is there`] : []), ...(stay.length || put.length || codes.length ? [`after ${after} s with nobody ${[...(stay.length ? [`${some(stay.map(s => word(s.node)), 3)} goes back to its first state`] : []), ...(put.length ? [`${some(put.map(word), 5)} ${put.length === 1 ? 'goes' : 'go'} back to the start`] : []), ...(codes.length ? [`${plural(codes.length, 'code')} hears it on Rest`] : [])].join(', ')}`] : [])].join('; ');
  return { edits, said: `A beginning and an end: ${said}.`, text, back: stay.length + put.length + codes.length > 0 };
}
/** The words, light on a dark plate, for nobody knows what lies behind them. */
function words(p: Project, text: string, channel: string, add: (id: string, use: string, more?: Loose) => string, wire: (from: [string, string], to: [string, string]) => void): void {
  const long = Math.max(...text.split('\n').map(t => t.length)), shown = { Enabled: { channel } }, t = tableOf(p), black = { r: 0.02, g: 0.02, b: 0.03 }, white = { r: 1, g: 1, b: 1 };
  if (t && onTable(p)) {
    // Near the south edge, where most people come from, and above what stands there. The eye hangs over the middle with a lens of 15 degrees, so what is lifted looks further out: it is put that much further in, or the edge cuts it.
    const size = Math.round(Math.min(44, t.o.widthMm * 0.7 / (long * 0.6))), half = t.o.heightMm / 2, eye = half / Math.tan(Math.PI / 24), at = (y: number, lie = false) => ({ in: { At: { value: { x: Math.round(t.o.widthMm / 2), y: Math.round(half + (half - size * 1.8) * (1 - y / eye)) } }, 'Translate Y': { value: y }, ...(lie && { 'Rotate X': { value: 90 } }) } });
    const a = add('invitation-place', 'transform-3d', at(320, true)), b = add('invitation-plate-place', 'transform-3d', at(300)), ink = add('invitation-ink', 'colour-material', { in: { Colour: { value: white } } }), dark = add('invitation-dark', 'colour-material', { in: { Colour: { value: black }, Opacity: { value: 0.7 } } });
    const w = add('invitation', 'text-3d', { name: 'Invitation', in: { Text: { value: text }, Size: { value: size }, Shadow: { value: false }, ...shown } }), plate = add('invitation-plate', 'plane', { in: { Width: { value: Math.round(long * size * 0.6 + size * 2) }, Height: { value: Math.round(size * 2.2) }, Shadow: { value: false }, ...shown } });
    wire([a, 'Transform'], [w, 'Transform']); wire([ink, 'Material'], [w, 'Material']); wire([b, 'Transform'], [plate, 'Transform']); wire([dark, 'Material'], [plate, 'Material']); wire([plate, 'Entity'], [t.node, '3D Scene']); wire([w, 'Entity'], [t.node, '3D Scene']); return;
  }
  const last = p.root.wires.find(w => p.root.nodes[w.to[0]]?.use === 'artlux/screen@1' && w.to[1] === 'Picture'); if (!last) return;
  // At the bottom, or at the top when the piece has its own words there.
  const taken = (y: number) => Object.values(p.root.nodes).some(n => { const a = n.use === 'artlux/text-2d@1' && n.in?.At, v = a && 'value' in a ? (a.value as { y?: number }).y : undefined; return typeof v === 'number' && Math.abs(v - y) < 180; });
  const size = Math.round(Math.min(56, 1400 / (long * 0.6))), y = taken(440) && !taken(-440) ? -440 : 440, plate = add('invitation-plate', 'rectangle', { in: { At: { value: { x: 0, y } }, Width: { value: Math.round(long * size * 0.6 + size * 2) }, Height: { value: Math.round(size * 1.8) }, ...shown } }), dark = add('invitation-dark', 'fill-paint', { in: { Colour: { value: black }, Opacity: { value: 0.7 } } }), w = add('invitation', 'text-2d', { name: 'Invitation', in: { Text: { value: text }, Size: { value: size }, At: { value: { x: 0, y } }, ...shown } }), sheet = add('invitation-sheet', 'renderer-2d'), over = add('invitation-over', 'blend-fx', { in: { Fader: { value: 1 } } });
  wire([dark, 'Paint'], [plate, 'Paint']); wire([plate, 'Layer'], [sheet, 'Layers']); wire([w, 'Layer'], [sheet, 'Layers']); wire([last.from[0], last.from[1]], [over, 'Picture']); wire([sheet, 'Picture'], [over, 'Picture 2']); wire([over, 'Picture'], [last.to[0], last.to[1]]);
}

/** For a piece that is new: what is missing of a beginning, an end and the second person, as edits. `none`: the wish wants it otherwise, or nothing is missing. */
export function missing(p: Project, wish: string, one: (wish: string) => boolean): { edits: Loose[]; said: string[]; /** Its words are for the model to write. */ asks: boolean } {
  const edits: Loose[] = [], said: string[] = [], way = firstAct(p), lang = languageOf(wish), wants = !NO_WORDS.test(wish) && way !== null && !invites(p), back = !NO_WAY.test(wish);
  if (way !== null && (wants && lang || back)) { const r = makeRest(p, { back, ...(wants && lang && { text: TEXTS[lang]![way] }) }); if (r) { edits.push({ do: 'makeRest', back, ...(r.text && { text: r.text }) }); said.push(r.said); } }
  const u = uisOf(p), k = u[0]?.pucks; if (u.length === 1 && k!.length === 1 && !one(wish)) {
    const n = p.root.nodes[u[0]!.id];
    // Not where its buttons lead a story: the second tap would answer what nobody has read. And not where root itself looks at the one puck: the other one would show a page and turn nothing.
    const leads = p.root.wires.some(w => w.from[0] === u[0]!.id && p.root.nodes[w.to[0]]?.machine) || Object.entries(p.root.nodes).some(([i, x]) => x.use === 'artlux/puck@1' && p.root.wires.some(w => w.from[0] === i && /^(At|Angle|Turns)$/.test(w.from[1])));
    if (n && !leads && people(p).some(x => x.key === `alone ${other(k![0]!)}`)) { edits.push({ do: 'setPuck', graph: 'root', id: u[0]!.id, puck: null }); said.push(`${quote(u[0]!.name, 60)} is there for both pucks now, so a second person has something to do.`); }
  }
  return { edits, said, asks: wants && !lang };
}
const other = (k: PuckId): PuckId => (k === 1 ? 2 : 1);
