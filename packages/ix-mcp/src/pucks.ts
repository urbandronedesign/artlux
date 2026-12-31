// The interface around a puck: one edit that makes all of it, and what the page looks like in numbers, because a model that writes nodes does not see that two buttons lie on each other.
import { hasItems, itemsOf, LIBRARY, libraryPins, PUCKS, pucksOf as knownPucks, TAPS, WRITES } from '@artlux/ix-contracts';
import type { Edit, Project, Value } from '@artlux/ix-contracts';
import { freshId, graphs, writesChannel } from '@artlux/ix-project';
import { arrange, doubts, extent, FINGER_MM, isRing, KINDS, PAGE, thingsOf } from '@artlux/ix-puck/layout';
import { channelNames } from './say.ts';
import { asStates } from './states.ts';
import { among, id as word, json, only, quote, some } from './text.ts';

type Loose = Record<string, any>;
const LIKE: Record<string, string> = { slider: 'arc-slider', 'round slider': 'arc-slider', 'circular slider': 'arc-slider', knob: 'dial', timeline: 'time-ring', 'time line': 'time-ring', ring: 'button-ring', buttons: 'button-ring', menu: 'radial-menu', switch: 'toggle', text: 'label', title: 'label', timer: 'countdown', image: 'picture' };
const USES = Object.keys(KINDS).filter(u => u !== 'artlux/group@1'), short = (u: string) => u.replace(/^artlux\/|@\d+$/g, ''), pagesIn = (p: Project, id: string): string[] => {
  const l = [...new Set(Object.values(p.pucks[id]!.graph.nodes).filter(n => KINDS[n.use]).map(n => String(n.set?.['On Page'] ?? '')))]; return l.some(Boolean) ? l.filter(Boolean) : [''];
};
export const MAKE_PUCK = `{"do":"makePuck","name":"Menu","things":[{"use":"button-ring","items":["Sea","Forest"]},{"use":"arc-slider","name":"Light","channel":"light","min":0,"max":100,"start":50},{"use":"button","name":"Back"}]}`;

/** The outline of a drawing as text, and not the name of a sign. */
const ICON_PATH = /^\s*m\s*[-+.\d]/i;
/** `was`: with the edits before it. `no` refuses. */
export function makePuck(was: Project, x: Loose, no: (t: string) => never): { edits: Loose[]; said: string } {
  const things = (Array.isArray(x.things) ? x.things : []) as Loose[], nr = PUCKS.find(n => n === Number(x.puck)) ?? null;
  if (!things.length || things.some(t => typeof t !== 'object' || t === null)) no(`"things" is what stands around the puck: ${MAKE_PUCK}`);
  // One that has an interface keeps it, unless that is taken away first.
  // Another scene has its own: only those of the same one are in the way.
  const during = typeof x.during === 'string' ? x.during.replace(/^root\//, '') : undefined; if (during !== undefined && !was.root.nodes[during]?.use.startsWith('block:')) no(`"during" is the node of a block in root, the scene that this puck UI is there for: ${some(Object.entries(was.root.nodes).filter(([, n]) => n.use.startsWith('block:')).map(([k]) => word(k)), 12)}.`);
  const wait = (v: unknown, path: string) => (v === undefined || v === null ? undefined : asStates(was, v, path)), states = wait(x.states ?? x.while, 'root'); if (states && during !== undefined) no('"during" is a block and "states" are states: say only one of them');
  const there = Object.entries(was.root.nodes).filter(([, n]) => n.use.startsWith('puck:') && !states && !n.states && n.during === during), mine = there.find(([, n]) => nr !== null && n.puck === nr), all = there.find(([, n]) => !n.puck), edits: Loose[] = [], notes: string[] = [];
  if (mine) no(`puck ${nr} has the interface ${word(mine[0])} (${mine[1].use}) already. Change that one: look at "${mine[1].use}", then addNode with "graph": "${mine[1].use}" for one more thing. Or remove ${word(mine[0])} first.`);
  if (all && nr === null) no(`all pucks have the interface ${word(all[0])} (${all[1].use}) already. Say "puck": 2 or 3 for a different one, or change that one.`);
  // One for the third puck, or beside a third: the one for all pucks still serves the others.
  if (all && nr !== null && nr !== 3 && !knownPucks(was).includes(3)) { edits.push({ do: 'setPuck', graph: 'root', id: all[0], puck: 3 - nr }); notes.push(`${word(all[0])} was for both pucks, and is for puck ${3 - nr} only now.`); }
  const name = String(x.name ?? 'Panel').slice(0, 60), id = freshId([...Object.keys(was.pucks), ...Object.keys(was.blocks), ...Object.keys(was.root.nodes)], (typeof x.id === 'string' ? x.id.replace(/^puck:/, '') : name).normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 30) || 'panel');
  const nodes: Record<string, Loose> = {}, wires: Loose[] = [], outs: { name: string; kind: string }[] = [], values: string[] = [], out = (from: [string, string], want: string, kind = 'event') => { let n = want; for (let i = 2; outs.some(o => o.name === n) || n === 'Puck UI'; i++) n = `${want} ${i}`; outs.push({ name: n, kind }); wires.push({ from, to: ['out', n] }); };
  for (const t of things) {
    const asked = String(t.use ?? t.what ?? t.kind ?? '').trim(), low = short(asked.toLowerCase()), use = only(LIKE[low] ? `artlux/${LIKE[low]}@1` : asked, USES.flatMap(u => [{ id: u, name: LIBRARY[u]!.name }, { id: u, name: short(u) }])) ?? no(among('thing', asked, USES.map(u => ({ id: short(u) })))), spec = LIBRARY[use]!;
    const label = String(t.name ?? t.text ?? (t.items ? 'Choices' : spec.name)).slice(0, 60), set: Loose = { 'On Page': 'Menu', ...t.set }, at = freshId([...Object.keys(nodes), 'page', 'out', 'in'], label.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 24) || 'thing'), inp: Loose = { ...t.in }; if (t.while !== undefined) inp.Show = { states: wait(t.while, `puck:${id}`) };
    // Beside "set" or in it: only what this thing has.
    for (const [k, v] of Object.entries(t)) if (!['use', 'what', 'kind', 'name', 'text', 'set', 'in', 'items', 'channel', 'start', 'of', 'puck', 'icons', 'words', 'unit', 'while'].includes(k)) { const s = only(k, spec.set!.map(y => ({ id: y.name }))), i = only(k, spec.in.map(y => ({ id: y.name }))); if (s) set[s] = v; else if (i) inp[i] = v; else if (!(k === 'min' || k === 'max')) no(`${short(use)} has no ${quote(k)}. It has: ${some(spec.set!.map(y => y.name), 20)}.`); }
    if (hasItems(use)) {
      const raw = t.items ?? set.Items, l = itemsOf(Array.isArray(raw) ? raw.map(i => (typeof i === 'object' && i ? i.name ?? i.text : i)).join('\n') : raw); if (raw === undefined || l.wrong) no(`${short(use)}: ${l.wrong ?? '"items" is missing'}, such as "items": ["Sea", "Forest"].`);
      set.Items = l.items.join('\n');
      // One that keeps its choice gives it to the project as a value; the others say it with an event for each item.
      if (use !== 'artlux/carousel@1' && String(set.Tap ?? TAPS[0]) !== TAPS[0]) out([at, 'Chosen'], 'Chosen', 'text'); else for (const i of l.items) out([at, i], i);
      if (Array.isArray(t.icons)) t.icons.forEach((v: unknown, i: number) => { if (i < l.items.length && v) set[/\.svg$/i.test(String(v)) ? `Icon File ${i + 1}` : ICON_PATH.test(String(v)) ? `Icon Path ${i + 1}` : `Icon ${i + 1}`] = v; });
      if (t.words !== undefined) inp.Words = { value: Array.isArray(t.words) ? t.words.join('\n') : String(t.words) };
    }
    if (use === 'artlux/button@1') out([at, 'Pressed'], label);
    const kind = WRITES[use];
    if (kind || t.channel !== undefined && spec.set!.some(y => y.name === 'Channel')) {
      const want = String(t.channel ?? set.Channel ?? label), known = only(want, channelNames(was)), made = edits.find(e => e.do === 'setChannel' && e.id === want), k = kind ?? 'text';
      if (known !== undefined) { set.Channel = known; if (kind && was.channels[known]!.kind !== kind) no(`the channel ${word(known)} holds a ${was.channels[known]!.kind}, and ${short(use)} needs a ${kind}. Take another name.`); if (was.channels[known]!.write === 'logic') { edits.push({ do: 'setChannel', id: known, channel: { ...was.channels[known], write: 'all' } }); notes.push(`The channel ${word(known)} was for the logic only: a hand may change it now.`); }
        // A choice writes its place, 1 for the first: a channel that ends before the last one would give two items the same number.
        const c = was.channels[known]!, n = hasItems(use) ? itemsOf(set.Items).items.length : 0, low = set.Tap === TAPS[2] ? 0 : 1;
        if (n && c.kind === 'number') { const old = edits.findIndex(e => e.do === 'setChannel' && e.id === known), had = old < 0 ? c : edits[old]!.channel; if ((c.max ?? n) < n || (c.min ?? low) > low) { if (old >= 0) edits.splice(old, 1); edits.push({ do: 'setChannel', id: known, channel: { ...had, min: Math.min(c.min ?? low, low), max: Math.max(c.max ?? n, n) } }); } notes.push(`${word(known)} becomes ${itemsOf(set.Items).items.map((i, k) => `${k + 1} for ${quote(i)}`).join(', ')}${low ? '' : ', 0 for none'}.`); } }
      else if (made) set.Channel = made.id;
      else {
        const c = freshId([...Object.keys(was.channels), ...edits.filter(e => e.do === 'setChannel').map(e => e.id)], want.normalize('NFD').toLowerCase().replace(/^.*\//, '').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'value'), lo = Number(t.min ?? 0), hi = Number(t.max ?? 1);
        const start: Value = kind === 'number' ? Math.min(hi, Math.max(lo, Number(t.start ?? (use === 'artlux/time-ring@1' ? lo : (lo + hi) / 2)))) : kind === 'switch' ? t.start === true : kind === 'point' ? { x: 0.5, y: 0.5 } : typeof t.start === 'string' ? t.start : '';
        edits.push({ do: 'setChannel', id: c, channel: { name: want, kind: k, start, ...(kind === 'number' && { min: lo, max: hi, ...(t.unit && { unit: t.unit }) }), of: t.of === 'puck' ? 'puck' : 'table', write: 'all' } }); set.Channel = c;
      }
      if (!values.includes(set.Channel)) values.push(set.Channel);
      // The limits are those of the channel; written once more they would only drift apart.
      if (known === undefined) for (const m of ['Min', 'Max']) delete set[m];
    }
    nodes[at] = { use, name: label, set, ...(Object.keys(inp).length && { in: inp }) };
  }
  nodes.page = { use: PAGE, in: { Page: { value: 'Menu' } }, /* Nobody stands north. */ set: { Faces: 'Nearest side, not north', ...x.set } }; wires.push({ from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] });
  edits.push({ do: 'addPart', as: 'puck', part: { id, name, outputs: [{ name: 'Puck UI', kind: 'picture' }, ...outs], graph: { nodes, wires } } }, { do: 'addNode', graph: 'root', id, node: { use: `puck:${id}`, name, ...(nr && { puck: nr }), ...(during !== undefined && { during }), ...(states !== undefined && { states }) } });
  const ofPuck = (c: string) => (edits.findLast(e => e.do === 'setChannel' && e.id === c)?.channel ?? was.channels[c])?.of === 'puck', kept = outs.filter(o => o.kind === 'text'), events = outs.filter(o => o.kind === 'event');
  return { edits, said: [`Puck UI ${word(id)} for ${nr ? `puck ${nr}` : 'every puck'}.`, ...(kept.length ? [`What is chosen: ${kept.map(o => `${id}.${o.name}`).join(', ')}, a text, empty for none. Wire it to what takes a text. For a condition of an Automata, give the ring a "channel" too.`] : []), ...(events.length ? [`Its events: ${events.map(o => `${id}.${o.name}`).join(', ')}. Connect each one to a word of the Automata, or nothing happens when one presses.`] : []), ...(values.length ? [`It changes the channels ${values.map(word).join(', ')}. To use one, on any input of any node: ${json({ do: 'setInput', graph: 'block:<id>', id: '<node>', name: '<Pin>', input: { channel: values[0], ...(ofPuck(values[0]!) && { puck: 1 }) } })}${ofPuck(values[0]!) ? ', and "puck": 2 for the other person' : ''}`] : []), ...notes].join(' ') };
}

/** A channel that a hand changes must be open to hands. Of these edits only: one that the author has closed stays closed, and the check says it.
 *  Gives the new channels that did not say who writes them: `openNodes` looks at those again, when the wires are there. */
export function openHands(p: Project, edits: (Loose | null)[]): Set<string> {
  const unsaid = new Set<string>();
  const by = new Set<string>(), take = (n: Loose | undefined) => { if (n && WRITES[String(n.use)] && n.set?.Channel) by.add(String(n.set.Channel)); };
  for (const g of graphs(p)) if (g.kind === 'puck') for (const n of Object.values(g.graph.nodes)) take(n);
  for (const e of edits) { if (e?.do === 'addNode') take(e.node); if (e?.do === 'addPart') for (const n of Object.values((e.part?.graph?.nodes ?? {}) as Loose)) take(n as Loose); if (e?.do === 'setSetting' && e.name === 'Channel') by.add(String(e.value)); }
  for (const e of edits) if (e?.do === 'setChannel' && typeof e.channel === 'object' && e.channel) { const c = e.channel as Loose; c.of ??= 'table'; if (c.write === undefined && !Object.hasOwn(p.channels, e.id)) unsaid.add(String(e.id)); const hand = by.has(e.id) || by.has(c.name); if (hand && !Object.hasOwn(p.channels, e.id)) c.write = 'all'; else c.write ??= hand ? 'all' : 'logic'; }
  return unsaid;
}
/** A new channel that was closed to nodes only because nothing was said, and that a node Channel of this piece writes: it was made to be written. */
export function openNodes(is: Project, unsaid: ReadonlySet<string>): { edits: Loose[]; said: string[] } {
  const ids = [...unsaid].filter(id => Object.hasOwn(is.channels, id) && is.channels[id]!.write === 'logic' && graphs(is).some(({ graph }) => Object.entries(graph.nodes).some(([k, n]) => n.set?.Channel === id && writesChannel(graph, k, n))));
  return { edits: ids.map(id => ({ do: 'setChannel', id, channel: { ...is.channels[id]!, write: 'all' } })), said: ids.map(id => `Taken as "write": "all" for the channel ${word(id)}: a node writes into it. For the states of an Automata only, say "write": "logic".`) };
}

const mm = (v: number) => Math.round(v);
/** They show their own name when no other text arrives. */
const NAMED = new Set(['button', 'dial', 'arc-slider', 'step-ring', 'time-ring', 'toggle', 'xy-pad', 'label', 'gauge', 'arc-label']);
/** Of the short side of the table, for all that stands around one puck: beside it is another one, with its own person. */
const ROOM = 0.45;
/** How wide each thing around each puck is, in mm. */
function widths(p: Project): Map<string, { of: string; mm: number }> {
  return new Map(Object.keys(p.pucks).flatMap(id => pagesIn(p, id).flatMap(page => arrange(thingsOf(p, p.pucks[id]!.graph, page)).filter(t => !t.group && !t.hidden).map(t => [`${id}/${t.node}`, { of: p.pucks[id]!.graph.nodes[t.node]?.name ?? t.node, mm: mm(isRing(t) ? t.w + 2 * t.band! : t.w) }] as const))));
}
const LARGE_STEP = ' THAT IS A LARGE STEP: "bigger" and "easier to read" mean 25 to 30 %.';
/** What became larger or smaller, counted here: a model says "about a third" of anything. */
export function resized(was: Project, is: Project): string[] {
  const a = widths(was); return [...widths(is)].flatMap(([k, x]) => { const o = a.get(k), by = o ? Math.round((x.mm / o.mm - 1) * 100) : 0; return Math.abs(by) < 3 ? [] : [`${quote(x.of, 60)} (${k}) was ${o!.mm} mm wide and is ${x.mm} mm now: ${Math.abs(by)} % ${by > 0 ? 'larger' : 'smaller'}. If you speak of the size, use these numbers.${by > 50 ? LARGE_STEP : ''}`]; }).slice(0, 8);
}
/** What looks wrong now and did not before. */
export const spoiled = (was: Project, is: Project): string[] => { const steps = resized(was, is).filter(t => t.endsWith(LARGE_STEP)), l = (p: Project) => Object.keys(p.pucks).flatMap(id => pageLines(p, id)).filter(t => t.startsWith('LOOKS WRONG')), old = new Set(l(was)); return [...l(is).filter(t => !old.has(t)), ...steps]; };
/** A choice that this node does not have. The app would take the first one without a word. */
export function noChoice(was: Project, is: Project): string[] {
  const l = (p: Project) => graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([k, n]) => { if (!n.use.startsWith('artlux/')) return []; const pins = libraryPins(n.use, n.set ?? {}); return [...(pins?.set ?? []).map(x => [x, n.set?.[x.name]] as const), ...(pins?.in ?? []).map(x => [x, (n.in?.[x.name] as Loose | undefined)?.value] as const)].flatMap(([x, v]) => (x.kind === 'choice' && x.choices && typeof v === 'string' && !x.choices.includes(v) ? [`${path}/${k}: ${x.name} cannot be ${quote(v, 40)}. It is one of: ${x.choices.slice(0, 40).join(', ')}.`] : [])); }));
  const old = new Set(l(was)); return l(is).filter(t => !old.has(t));
}
/** The smallest step that brings a page into its room, and first of all shows each word whole, computed: a model that only hears "too large" or "cut" turns one number after the other, and mostly not the one that counts. */
function intoRoom(p: Project, id: string, page: string, most: number): string {
  const g = p.pucks[id]!.graph, at = (l: { id: string; name: string; to: number }[]) => { const nodes = { ...g.nodes }; for (const c of l) nodes[c.id] = { ...nodes[c.id]!, set: { ...nodes[c.id]!.set, [c.name]: c.to } }; return arrange(thingsOf(p, { ...g, nodes }, page)).filter(t => !t.group && !t.hidden); };
  type Step = { id: string; name: string; was: number; min: number; to: number }; const now = at([]), whole: Step[] = [], cuts = [...new Set(now.filter(t => t.cut).map(t => t.node))];
  // A word that is cut needs a larger button or a larger plate. Letters are not made smaller for it: they are read from 60 cm.
  for (const n of cuts) {
    const pins = libraryPins(g.nodes[n]!.use, g.nodes[n]!.set ?? {})?.set ?? [], pin = pins.find(x => x.name === 'Button Size') ?? pins.find(x => x.name === 'Size'), t = now.find(t => t.node === n)!; if (!pin) return NO_WAY;
    const was = Number(g.nodes[n]!.set?.[pin.name] ?? 0) || (pin.name === 'Size' ? mm(isRing(t) ? t.w + 2 * t.band! : t.w) : FINGER_MM); let to = mm(was) + 1; const end = Math.min(pin.max ?? 600, Math.max(was * 1.7, was + 40)); while (to <= end && at([...whole, { id: n, name: pin.name, to }]).some(t => t.node === n && t.cut)) to++;
    if (to > end) return NO_WAY; whole.push({ id: n, name: pin.name, was, min: 0, to });
  }
  const first = at(whole), bad = doubts(first).length, fits = (l: ReturnType<typeof at>) => { const e = extent(l); return Math.max(mm(e.w), mm(e.h)) <= most && doubts(l).length <= bad; }; if (whole.length && fits(first)) return said(whole);
  const all = [...new Set(now.map(t => t.node))].flatMap(n => ['Size', 'Distance', 'Button Size', 'Card Size', 'Text Letters'].flatMap(name => { const pins = libraryPins(g.nodes[n]!.use, g.nodes[n]!.set ?? {})?.set ?? [], was = Number(g.nodes[n]!.set?.[name] ?? pins.find(x => x.name === name)?.value ?? 0); return pins.some(x => x.name === name) && was > 0 ? [{ id: n, name, was, min: pins.find(x => x.name === name)!.min ?? 0 }] : []; })).filter(c => !whole.some(w => w.id === c.id));
  const step = (c: (typeof all)[number], f: number) => ({ ...c, to: Math.max(c.min, mm(c.was * f)) });
  for (let f = 0.97; f > 0.6; f -= 0.03) {
    for (const c of all) { const l = [...whole, step(c, f)]; if (fits(at(l))) return said(l); }
    for (const [i, c] of all.entries()) for (const d of all.slice(i + 1)) { const l = [...whole, step(c, f), step(d, f)]; if (fits(at(l))) return said(l); }
  }
  return whole.length ? NO_WAY : ' Take something away, or put it on a second page.';
  function said(l: ReturnType<typeof step>[]): string { return ` The smallest step that fits, computed with all your other changes in it: ${l.map(c => json({ do: 'setSetting', graph: `puck:${id}`, id: c.id, name: c.name, value: c.to })).join(', ')} (${l.map(c => `${mm(c.was)} now`).join(', ')}).`; }
}
const NO_WAY = ' No size shows every word whole here: take shorter words, fewer things, or a second page. A radial-menu has room for longer words than a button-ring.';
/** A page as it is drawn, in mm. What lies under the hand or on something else is said first. */
export function pageLines(p: Project, id: string): string[] {
  const g = p.pucks[id]?.graph; if (!g) return [];
  const table = Object.values(p.room.outputs).find(o => o.kind === 'table'), short_ = table?.kind === 'table' ? Math.min(table.widthMm, table.heightMm) : 930, /* As it is said: "420 mm, and at most 420" was refused. */ most = mm(short_ * ROOM / 10) * 10;
  return pagesIn(p, id).flatMap(page => {
    const l = arrange(thingsOf(p, g, page)).filter(t => !t.group && !t.hidden), all = extent(l), bad = doubts(l), name = (n: string) => word(n), head = `puck:${id}${page ? `, page ${quote(page, 40)}` : ''}`;
    /** The size of a ring is that of all of it, and is mostly taken for that of one button. */
    const own = (n: string) => { const s = Number(g.nodes[n]?.set?.Size ?? 0), t = l.find(t => t.node === n); if (!t || !isRing(t) || !s) return ''; const free = arrange(thingsOf(p, { ...g, nodes: { ...g.nodes, [n]: { ...g.nodes[n]!, set: { ...g.nodes[n]!.set, Size: 0 } } } }, page)).find(t => t.node === n)!; return ` Its Size is the width of the WHOLE ring in mm, not of one button: 0 gives its own, which is ${mm(free.w + 2 * free.band!)}; larger is ${mm((free.w + 2 * free.band!) * 1.25 / 10) * 10}.`; };
    // One way out for both faults, or the second step would undo the first.
    const cut = bad.find(d => l.some(t => t.node === d.node && t.cut) && /cut/.test(d.text)), way = cut ? intoRoom(p, id, page, most) : '';
    if (!l.length) return [`${head}: NOTHING stands there, so one sees nothing around the puck.`];
    return [`${head}, measured: ${l.map(t => (isRing(t) ? `${name(t.node)} a ring around the puck, ${mm(t.w + 2 * t.band!)} mm wide with all that is on it (${g.nodes[t.node]?.set?.Size ? 'its ring width (setting Size); 0: its own width)' : `its ring width (setting Size) is 0: its own width; for a larger ring set it to ${mm((t.w + 2 * t.band!) * 1.25 / 10) * 10})`}` : `${name(t.node)} ${mm(t.w)} x ${mm(t.h)} mm${t.kind === 'button' ? ` (${t.h < 28 ? 'Size 22 is usual, 32 is large' : 'large'})` : ''}, ${t.x || t.y ? `${mm(Math.hypot(t.x, t.y))} mm from the middle` : 'on the middle'}`)).join('; ')}. All of it, with the puck, is ${mm(all.w)} x ${mm(all.h)} mm; the puck is 70, the table ${mm(short_)} high.`,
      ...l.filter(t => t.kind === 'button' && t.h > 60).map(t => `LOOKS WRONG: ${name(t.node)} is ${mm(t.h)} mm high, too large for a button: Size 32 is large enough.`), ...bad.slice(0, 8).map(d => `LOOKS WRONG: ${name(d.node)}: ${d.text}.${own(d.node)}${d === cut ? way : ''}`), ...l.filter(t => { const n = g.nodes[t.node]; return n && NAMED.has(short(n.use)) && !(n.in as Loose | undefined)?.Text && (n.name ?? LIBRARY[n.use]?.name) === LIBRARY[n.use]?.name; }).map(t => `NOT NAMED: ${name(t.node)} has no name of its own, so visitors read "${LIBRARY[g.nodes[t.node]!.use]!.name}" on the table: renameNode, in the language of the person.`), ...(Math.max(mm(all.w), mm(all.h)) > most ? [`LOOKS WRONG: ${head} is too large for this table, where two people stand side by side: ${mm(all.w)} x ${mm(all.h)} mm, and at most ${most} mm.${way && way !== NO_WAY ? ' The step above is enough for that too.' : way ? '' : intoRoom(p, id, page, most)}`] : [])];
  });
}
/** Of the puck UIs that these edits touch. */
export function pucksOf(p: Project, edits: readonly Edit[]): string[] {
  const ids = new Set<string>(); for (const e of edits as readonly Loose[]) { const g = typeof e.graph === 'string' && e.graph.startsWith('puck:') ? e.graph.slice(5) : e.do === 'addPart' && e.as === 'puck' ? e.part?.id : e.machine?.graph?.startsWith?.('puck:') ? e.machine.graph.slice(5) : undefined; if (g && Object.hasOwn(p.pucks, g)) ids.add(g); }
  const twice = Object.entries(p.root.nodes).filter(([, n]) => n.use.startsWith('puck:')).flatMap(([k, n], i, all) => all.slice(i + 1).filter(([, m]) => !n.states && !m.states && n.during === m.during && (!n.puck || !m.puck || m.puck === n.puck)).map(([j]) => `LOOKS WRONG: ${word(k)} and ${word(j)} stand around the same puck. Give each its own with setPuck.`));
  return [...[...ids].flatMap(i => pageLines(p, i)), ...(ids.size ? twice : [])];
}
