// The half of the rehearsal that needs a page that draws: own code and things on the table are known only there. Fingers are put on each thing that takes one, and it is asked what of it is seen, what covers it, and what comes to rest where nobody sees it.
import { pucksOf, SENDERS } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import type { Host } from './host.ts';
import type { Found } from './rehearse.ts';
import { hasCode } from './outline.ts';
import { uisOf } from './people.ts';
import type { Move } from './simulate.ts';
import { plural, some } from './text.ts';

export interface Thing { key: string; node: string | null; name: string; touch: boolean; x: number; y: number; w: number; h: number; high: number; seen: number; tap: { x: number; y: number } | null; by?: string; ghost?: true; pose: string }
export interface Listed { t: number; things: Thing[]; cut: boolean; taken: number; said: string[] }
const TAPS = /\b(tap|touch|press|finger|tipp|berühr|finger|touche[rnz]?|appu|doigt)/i, /** Less of a thing than this is not found by a visitor. */ LITTLE = 0.5, SMALL = 15, /** A ring or a shadow on the ground may lie under things. */ FLAT = 8, FAR = 40, MOST = 8;

const call = (t: Thing) => `the ${/^(box|sphere|cylinder|circle|plane|shape|cone|torus|ring|extrude|lathe|tube|capsule|icosahedron|dodecahedron|octahedron|group of \d+ shapes)$/.test(t.name) ? t.name : `"${t.name}"`} at ${t.x}, ${t.y} mm (${t.w} x ${t.h})`;
const size = (t: Thing) => t.w * t.h;

const TABLE = /touch[- ]?(table|screen)s?/gi, HEAVY = /Too heavy: the graphics card/;
/** A screen on which nothing is ever seen: with nobody there, with a puck, and after a tap on things that answer. Said as a question: a wall may wait for something that this visit did not do. */
async function looked(p: Project, see: NonNullable<Host['see']>, signal: AbortSignal | undefined, r: Pick<Found, 'hints' | 'tried' | 'untried'>, wrong: (l: readonly string[]) => void, on: Thing[]): Promise<void> {
  // Only a screen or a sender that a wire goes to: the room can have more of them than the piece needs.
  const shows = Object.values(p.root.nodes).flatMap(n => (n.use === 'artlux/screen@1' || Object.hasOwn(SENDERS, n.use) ? [String(n.set?.Output ?? '')] : [])).flatMap(k => { const x = p.room.outputs[k]; return (x?.kind === 'screen' || x?.kind === 'sender') && Object.entries(p.root.nodes).some(([i, n]) => n.set?.Output === k && p.root.wires.some(w => w.to[0] === i)) ? [x] : []; }), table = Object.values(p.room.outputs).find(x => x.kind === 'table'), L: Move = { look: true }; if (!shows.length) return;
  const at = (x: number, y: number): Move => ({ tap: [Math.round(x), Math.round(y)] }), taps = !table ? [] : on.length ? on.slice(0, 3).map(t => at(t.tap!.x, t.tap!.y)) : [[0.5, 0.5], [0.3, 0.4], [0.7, 0.6]].map(([x, y]) => at(table.widthMm * x!, table.heightMm * y!)), puck: Move[] = table ? [{ place: 1, at: [Math.round(table.widthMm * 0.4), Math.round(table.heightMm * 0.6)] }, { wait: 1 }] : [];
  // Each picture takes most of a second. The first and the last one say enough, unless a screen is black in both.
  const visit = (all: boolean) => see({ project: p, quick: true, script: [{ wait: 2 }, L, ...puck, ...taps.flatMap((m): Move[] => [m, { wait: 0.7 }, ...(all ? [L] : [])]), { wait: 6 }, L], maxMs: 60_000 }, signal).catch(() => null), black = (l: readonly string[], s: { name: string }) => { const mine = l.filter(t => t.startsWith(`${s.name}, `)); return mine.length > 0 && mine.every(t => /NOTHING TO SEE/.test(t)); };
  let x = await visit(false); if (x && x.refused === undefined && shows.some(s => black(x!.says, s))) x = await visit(true);
  if (!x || x.refused !== undefined) { r.untried.push('the pictures: the page that draws gave no answer'); return; }
  // Here it is drawn without a graphics card, so "too heavy" says nothing about the room; and a node that was stopped for it is black for no other reason.
  wrong(x.problems); if (x.problems.some(t => HEAVY.test(t))) { r.untried.push('what the screens show: too much to draw without a graphics card'); return; }
  let any = false; for (const s of shows) { if (!x.says.some(t => t.startsWith(`${s.name}, `))) continue; any = true; if (black(x.says, s)) r.hints.push(`The ${s.kind} ${JSON.stringify(s.name.slice(0, 60))} showed nothing in this visit, neither at rest nor with somebody there. If it should: follow its wire back. Does the last node draw, and does its own code put its things into the group that it gives back?`); }
  if (any) r.tried.push('whether each screen shows anything');
}

type Drawn = Pick<Found, 'faults' | 'hints' | 'tried' | 'untried'> & { did: boolean };
/** The words of the wish change nothing else in it. */
export const touches = (wish: string): boolean => TAPS.test(wish.replace(TABLE, ''));
export async function rehearseDrawn(p: Project, see: NonNullable<Host['see']>, given: { wish?: string; signal?: AbortSignal }): Promise<Drawn> {
  // The "touch table" is where it is, not what one does there.
  const o = { ...given, wish: (given.wish ?? '').replace(TABLE, '') }, r: Drawn = { faults: [], hints: [], tried: [], untried: [], did: false };
  // What the page complains of while hands are there: a code that breaks only at a tap runs well in every other test.
  const wrong = (l: readonly string[]) => { for (const t of l) { if (HEAVY.test(t)) continue; const at = /light is off/.test(t) ? r.hints : r.faults; if (!at.includes(t)) at.push(t); } };
  await looked(p, see, o.signal, r, wrong, await onTable(p, see, o, r, wrong)); return r;
}
/** Without the words of makeRest: they go at the first touch, so they hide nothing, and that they go is no answer of the piece. */
const bare = (l: Listed): Listed => { const ours = new Set(l.things.filter(t => /(^|\/)invitation(-plate)?(-\d+)?$/.test(t.node ?? '')).map(t => t.key)); return ours.size ? { ...l, things: l.things.filter(t => !ours.has(t.key)).map(t => (t.by !== undefined && ours.has(t.by) ? { ...t, seen: 1 } : t)) } : l; };
/** Gives back the things that answered a finger. */
async function onTable(p: Project, see: NonNullable<Host['see']>, o: { wish: string; signal?: AbortSignal }, r: Drawn, wrong: (l: readonly string[]) => void): Promise<Thing[]> {
  const table = Object.values(p.room.outputs).some(x => x.kind === 'table'), node = Object.entries(p.root.nodes).find(([, n]) => n.use === 'artlux/table@1')?.[0];
  if (!table || !p.root.wires.some(w => w.to[0] === node && w.to[1] === '3D Scene')) return [];
  const visit = async (script: Move[]): Promise<Listed[] | null> => { const x = await see({ project: p, script, maxMs: 60_000, things: true, quick: true }, o.signal).catch(() => null); if (!x || x.refused !== undefined || !x.listed?.length) return null; wrong(x.problems); return x.listed.map(bare); };
  const own = graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => hasCode(n.use))), pucks = uisOf(p).length || graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => n.use === 'artlux/puck@1' || /\bpucks\b/.test(String(n.set?.Code ?? '')))) ? pucksOf(p).slice(0, 2) : [], L: Move = { look: true };
  const first = await visit([{ wait: 2 }, L, { wait: 1 }, L, ...pucks.map((k): Move => ({ place: k })), ...(pucks.length ? [{ wait: 2 }, L] : [])]); if (!first) { r.untried.push('things on the table: the page that draws gave no answer'); return []; }
  r.did = true; const [a, b, put] = first, of = (l: Listed, key: string | undefined) => l.things.find(t => t.key === key), byWhat = (l: Listed, t: Thing) => { const c = of(l, t.by); return t.by === 'edge' ? 'lies over the edge of the table' : c ? `is covered by ${call(c)}` : 'is covered by many small things'; };
  const still = (key: string) => { const x = of(a!, key), y = of(b ?? a!, key); return !!x && !!y && Math.hypot(x.x - y.x, x.y - y.y) < FAR / 4; }, quiet = !!b && a!.things.length === b.things.length && a!.things.every(t => of(b, t.key)?.pose === t.pose);
  // Hidden from the beginning. A place for fingers that is not drawn at all is meant so.
  const targets = a!.things.filter(t => t.touch && t.tap), hidden = targets.filter(t => !t.ghost && t.seen < LITTLE && Math.min(t.w, t.h) >= SMALL && still(t.key));
  const order = [...targets].sort((x, y) => Number(hidden.includes(y)) - Number(hidden.includes(x))).slice(0, MOST), beat: Move[] = [{ wait: 0.5 }, L, { wait: 3.5 }, L];
  const ground = Object.values(p.room.outputs).reduce((n, x) => (x.kind === 'table' ? x.widthMm * x.heightMm : n), 0), middles = hidden.slice(0, 5), at = (t: Thing, middle: boolean): Move => ({ tap: middle ? [t.x, t.y] : [t.tap!.x, t.tap!.y] });
  let deaf = 0, spoke = 0, unsure = 0; const told = new Map<string, boolean>(), covers = new Set<string>(), sinks = new Map<string, string>();
  if (order.length) {
    const l = await visit([{ wait: 2 }, L, ...order.flatMap(t => [at(t, false), ...beat]), ...middles.flatMap(t => [at(t, true), ...beat])]);
    if (!l || l.length < 3) r.untried.push('a finger on the things of the table: the visit was too slow'); else {
      const base = l[0]!, answer = (n: number) => { const [was, soon, late] = [l[n * 2]!, l[n * 2 + 1], l[n * 2 + 2]]; if (!soon || !late) return null; const said = soon.said.length + late.said.length > 0, moved = quiet && [soon, late].some(x => x.things.length !== was.things.length || x.things.some(t => of(was, t.key)?.pose !== t.pose)), far = [soon, late].some(x => x.things.some(t => { const q = of(was, t.key); return q ? still(t.key) && Math.hypot(q.x - t.x, q.y - t.y) > FAR : t.seen > LITTLE && size(t) > 2000; })); return { said, moved, far, was, late }; };
      order.forEach((t, n) => {
        const x = answer(n); if (!x) { unsure++; return; } const yes = x.said || x.moved || x.far; told.set(t.key, yes); if (yes) spoke++; else if (quiet && l[n * 2 + 1]!.taken) deaf++; else unsure++;
        // What the tap has sent somewhere must be seen where it ends.
        for (const m of x.late.things) { const line = Math.max(m.w, m.h) > 4 * Math.min(m.w, m.h); const q = of(x.was, m.key), new1 = !q; if (/* a line between two things begins under them */ !line && !m.touch && !m.ghost && m.high >= FLAT && m.seen < LITTLE && Math.min(m.w, m.h) >= SMALL && size(m) < 60_000 && /* the ground, a sea */ !(size(of(x.late, m.by) ?? m) > ground / 2) && (new1 ? size(m) > 4000 : still(m.key) && Math.hypot(q!.x - m.x, q!.y - m.y) > FAR && q!.seen >= LITTLE)) { const key = m.key; if (!sinks.has(key)) sinks.set(key, `After a tap on ${call(t)}, ${call(m)} ${new1 ? 'appears' : 'goes there'} and ${byWhat(x.late, m)}: only ${Math.round(m.seen * 100)} % of it is seen. Let it end beside, or higher (y up).`); } }
        for (const q of targets) { const m = of(x.late, q.key), was = of(base, q.key); if (m && was && q.key !== t.key && was.seen >= 0.7 && m.seen < 0.3) covers.add(`After a tap on ${call(t)}, ${call(q)} ${byWhat(x.late, m)}, so the next finger does not find it.`); }
      });
      middles.forEach((t, i) => { const x = answer(order.length + i); if (x && !(x.said || x.moved || x.far)) told.set(`${t.key} mid`, false); });
      r.tried.push(`a finger on ${plural(order.length, 'thing')} of the table`);
      if (targets.length > order.length) r.untried.push(`${targets.length - order.length} more things that take a finger`);
    }
  }
  // Two parts of one thing: a finger on the upper one does what it should.
  const lost = hidden.filter(t => told.get(`${t.key} mid`) === false || !of(a!, t.by)?.touch), mid = lost.find(t => told.get(t.key)) ?? lost[0];
  if (mid) {
    const same = lost.filter(t => t.by === mid.by && told.get(t.key) === told.get(mid.key)), text = `${same.length > 1 ? `${same.length} things that a finger should find, such as ${call(mid)}, are` : `${call(mid).replace(/^t/, 'T')} should be found by a finger, and is`} mostly out of sight: seen from above it ${byWhat(a!, mid)}, and only ${Math.round(mid.seen * 100)} % of it is seen.`, deafMid = same.some(t => told.get(`${t.key} mid`) === false);
    if (deafMid && same.some(t => told.get(t.key))) r.faults.push(`${text} A tap on its middle does nothing. The table is seen from above: y is up. Move ${same.length > 1 ? 'them' : 'it'} out from under it, or lower what lies over it.`); else r.hints.push(text);
  }
  r.hints.push(...[...sinks.values()].slice(0, 2), ...[...covers].slice(0, 2));
  if (deaf && !spoke && !unsure) (TAPS.test(o.wish ?? '') ? r.faults : r.hints).push(`${some(order.map(call), 2)}: ${plural(deaf, 'thing takes', 'things take')} a finger, and none of them answers: nothing moves, and nothing is told.`);
  else if (deaf && spoke) r.hints.push(`${plural(deaf, 'thing')} of ${order.length} ${deaf === 1 ? 'takes' : 'take'} a finger and ${deaf === 1 ? 'answers' : 'answer'} nothing: ${some(order.filter(t => told.get(t.key) === false).map(call), 2)}. No harm if ${deaf === 1 ? 'it is' : 'they are'} only there to be looked at.`);
  if (unsure) r.untried.push(`whether ${plural(unsure, 'thing')} really ${unsure === 1 ? 'answers' : 'answer'} a finger: too much moves by itself to be sure`);
  if (TAPS.test(o.wish ?? '') && !targets.length && !pucks.length && !/finger|touch-|userData\.touch/i.test(JSON.stringify([p.root, p.blocks]))) r.hints.push('The author speaks of touching, and no thing on the table takes a finger at the start.');
  // Two hands at once, on two things that each answered alone.
  const two = order.filter(t => told.get(t.key)).slice(0, 2);
  if (two.length === 2) { const [x, y] = two as [Thing, Thing], l = await visit([{ wait: 2 }, L, { down: 'ana', at: [x.tap!.x, x.tap!.y] }, { down: 'ben', at: [y.tap!.x, y.tap!.y] }, { wait: 0.2 }, { up: 'ana' }, { up: 'ben' }, { wait: 0.5 }, L]); if (l && l.length === 2) { if (l[1]!.taken >= 2) r.tried.push('two fingers on two things at once'); else r.hints.push(`Two fingers at once on ${call(x)} and ${call(y)}: only one is taken.`); } }
  if (put && pucks.length) for (const t of put.things) { const q = of(a!, t.key); if (t.touch && !t.ghost && q && q.seen >= 0.7 && t.seen < 0.3) { r.hints.push(`When the pucks lie there, ${call(t)} ${byWhat(put, t)}.`); break; } }
  if (first.some(x => x.cut)) r.untried.push('some of the many things on the table');
  if (own) r.untried.push('whether pictures and words that your own code draws are right: look at them with see');
  return order.filter(t => told.get(t.key));
}
