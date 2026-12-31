// What is true at one moment of a visit, in words: the running piece and the simulated one are told in the same way.
import { areaMap, HANDS, inputOf, isRef, LIBRARY, lightLooks, pictureSize, PUCKS } from '@artlux/ix-contracts';
import type { AreaMap, Cond, CondLine, Layer, LightLook, Machine, NumberedArea, Picture, PlayOut, Project, PuckId, RoomFrame, Run, Transform, Value, Visit } from '@artlux/ix-contracts';
import { areaFor } from '@artlux/ix-graph';
import { isTrue } from '@artlux/ix-logic';
import { blockButtons, shownPage, touchable } from '@artlux/ix-play';
import { graphAt, nodeName } from '@artlux/ix-project';
import { arrowText, find, sentBy } from './say.ts';
import { inFrames, spans } from './runs.ts';
import { id, line, only, pin, quote, some, value } from './text.ts';

/** A floor of a tried visit that nobody has measured: as high as the picture, so 1000 units are its height. */
export const FLOOR = { width: 6.4, height: 3.6 };
/** One area of the room as a visit is played on it. `id` is that of the project, `name` what the nodes hear. `wide`: half of the width of its picture, in units. `map` null: nothing says where its picture lies. */
export interface Spot { id: string; name: string; touch: boolean; width: number; height: number; wide: number; map: AreaMap | null; screens: { id: string; pieces?: NonNullable<Extract<Project['room']['outputs'][string], { kind: 'screen' }>['pieces']> }[]; size: { width: number; height: number }; /** The one floor of a room without areas: it stands for every floor that is named. */ all?: true }
/** The floors first, then the walls for hands, each by its id: the order of the app, so that an empty *Where* means the same. A room without a floor has one of its own, as there. */
export function spots(p: Project): Spot[] {
  const own = p.room.areas ?? {}, l = Object.keys(own).sort().map((id): Spot => {
    const a = own[id]!, screens = a.screens.flatMap(s => { const o = p.room.outputs[s]; return o?.kind === 'screen' ? [{ id: s, ...(o.pieces && { pieces: o.pieces }), of: o }] : []; }), size = screens[0] ? pictureSize(screens[0].of) : { width: 1920, height: 1080 };
    const metres = a.place.by === 'numbers' ? a.place : FLOOR;
    return { id, name: a.name, touch: a.kind === 'touch', width: metres.width, height: metres.height, wide: Math.round(500 * size.width / size.height), map: areaMap(a, size), screens, size: { width: size.width, height: size.height } };
  });
  const floors = l.filter(s => !s.touch);
  if (!floors.length) {
    // With two screens or more the floor may be the picture of two beside each other.
    const wide = Object.values(p.room.outputs).filter(o => o.kind === 'screen').length > 1 ? 1778 : 889;
    floors.push({ id: 'Floor', name: 'Floor', touch: false, width: FLOOR.width * wide / 889, height: FLOOR.height, wide, map: null, screens: [], size: { width: 1920, height: 1080 }, ...(!l.length && { all: true }) });
  }
  return [...floors, ...l.filter(s => s.touch)];
}
/** The area that a node which hears the sensor listens to, by the rule of the nodes themselves. */
export function spotOf(p: Project, n: { use: string; set?: Record<string, unknown> }): Spot | undefined {
  const facts = Object.fromEntries(spots(p).map(s => [s.name, { width: 1, height: 1, heard: true, people: [], ...(s.touch && { touch: true }), ...(s.all && { all: true }), of: s } as unknown as NumberedArea]));
  return (areaFor({ set: n.set ?? {}, people: facts } as unknown as Parameters<typeof areaFor>[0], n.use === HANDS ? 'touch' : 'people').area as unknown as { of: Spot } | undefined)?.of;
}

const own = <T>(r: Record<string, T> | undefined, k: string): T | undefined => (r && Object.hasOwn(r, k) ? r[k] : undefined);
export const runsOf = (v: Visit, path: string, puck?: number): Run[] => Object.values(v.runs).filter(r => r.part === path && (puck === undefined || puckOf(v, r) === puck)).sort((a, b) => a.id - b.id);
export function puckOf(v: Visit, r: Run | undefined): PuckId | undefined { for (let n = 0; r && n < 100; n++) { if (r.puck) return r.puck; r = r.parent === null ? undefined : v.runs[r.parent]; } return undefined; }

/** The machine behind `<run>/<node>/<state>…`, and the same place as an author writes it. */
function machineOf(p: Project, v: Visit, key: string): { m: Machine; at: string; run: Run } | null {
  const [r, node, ...chain] = key.split('/') as [string, string, ...string[]], run = v.runs[r];
  let m = run && own(graphAt(p, run.part)?.nodes, node)?.machine;
  for (const s of chain) m = own(m?.states, s)?.inside;
  return m && run ? { m, at: [run.part, node, ...chain].join('/'), run } : null;
}
/** What a line of a condition looks at, as it is now. */
function valueNow(p: Project, v: Visit, l: CondLine): string {
  const c = own(p.channels, l.channel);
  if (!c) return `${id(l.channel)} does not exist`;
  if (c.of === 'table') return `${id(l.channel)} is ${value(own(v.channels, l.channel) ?? c.start, 40)}`;
  return PUCKS.filter(k => v.pucks[k]?.here).map(k => `${id(l.channel)} of puck ${k} is ${value(own(v.pucks[k]!.channels, l.channel) ?? c.start, 40)}`).join(', ') || 'no puck is here';
}
/** The logic itself says if it is true. What is false comes first: that is what the arrow waits for. */
function condNow(p: Project, v: Visit, c: Cond, run: Run): string {
  const lines = 'all' in c ? c.all : c.any, no = lines.filter(l => !isTrue(p, v, { all: [l] }, run.id)), yes = lines.filter(l => !no.includes(l));
  return `${isTrue(p, v, c, run.id) ? 'TRUE' : 'FALSE'} now${lines.length ? `: ${some([...new Set([...no, ...yes].map(l => valueNow(p, v, l)))], 8, 'more values')}` : ''}`;
}

/** Every active state, and what each of its arrows waits for: the answer to "why does nothing happen". */
export function states(p: Project, v: Visit): string[] {
  const out: string[] = [];
  for (const key of Object.keys(v.machines).sort((a, b) => Number(a.split('/')[0]) - Number(b.split('/')[0]) || (a < b ? -1 : 1))) {
    const f = machineOf(p, v, key), now = v.machines[key]!, s = own(f?.m.states, now.at);
    if (!f || !s) continue;
    const puck = puckOf(v, f.run), since = v.now - now.since;
    out.push(`${line(f.at, 200)}${puck ? ` (puck ${puck})` : ''} is in ${id(now.at)} ${quote(s.name, 60)} for ${value(since / 1000)} s${s.end ? ' (end)' : ''}`);
    for (const a of f.m.arrows) if (a.from === now.at) {
      const w = a.when, more = ['after' in w ? (since >= w.after ? 'time is over' : `${value((w.after - since) / 1000)} s left`) : 'block' in w ? (now.blockFinished ? 'it has finished' : 'not finished yet') : 'states' in w ? (now.statesFinished ? 'they have finished' : 'not finished yet') : 'value' in w ? condNow(p, v, w.value, f.run) + (!w.already && isTrue(p, v, w.value, f.run.id) ? '; it was true before, and only BECOMING true counts: with "already": true in its when it leaves at once' : '') : '', a.if ? condNow(p, v, a.if, f.run) : ''].filter(Boolean);
      out.push(`  ${id(a.id)} -> ${id(a.to)}: ${line(arrowText(a), 1000)}${more.length ? ` [${more.join('; ')}]` : ''}`);
    }
  }
  return out.length ? out : ['no Automata is active'];
}

/** All of them, or only those that are no longer at their first value. */
export function channels(p: Project, v: Visit, all: boolean): string[] {
  const out: string[] = [], put = (k: string, tail: string, x: Value | undefined) => { const c = p.channels[k]!; if (all || JSON.stringify(x ?? c.start) !== JSON.stringify(c.start)) out.push(`${id(k)}${tail} = ${value(x ?? c.start, 60)}`); };
  for (const k of Object.keys(p.channels).sort()) {
    if (p.channels[k]!.of === 'table') put(k, '', own(v.channels, k));
    else for (const n of PUCKS) if (v.pucks[n]?.here) put(k, ` of puck ${n}`, own(v.pucks[n]!.channels, k));
  }
  return out;
}

/** A Button of a block that plays lies flat on the table, on no page. */
export const onTable = (p: Project, v: Visit, values: PlayOut['values'], r: Run, node: string): boolean => blockButtons(p, v, values).some(b => b.run === r.id && b.node === node && !b.off);
/** The page each puck shows, and what a hand can touch: the rule is the one of the app (ix-play). */
export function pucks(p: Project, v: Visit, values: PlayOut['values'] | null, waiting?: PlayOut['waiting']): string[] {
  const all = values ? touchable(p, v, values) : [], touch = (part: string, nodes: string[][]) => some(nodes.map(([n, item]) => (item === undefined ? `${line(part, 80)}/${id(n!)}` : quote(`${part}/${n}/${item}`, 200))), 16);
  const list = PUCKS.filter(k => v.pucks[k]?.here).map(k => {
    const r = Object.values(v.runs).find(x => x.puck === k), page = r && values ? shownPage(p, v, values, r) : null;
    if (!r) return `puck ${k}: on the table, no puck UI`;
    return `puck ${k}: ${line(r.part, 80)}${page !== null ? ` shows page ${quote(page, 40)}, to touch: ${touch(r.part, all.filter(x => x.run === r.id).flatMap(x => (x.items ? [...(x.kind === 'dial' ? [[x.node]] : []), ...(x.front !== undefined ? [x.front] : x.items).map(i => [x.node, i])] : [[x.node]])))}` : values ? ' shows no page (no PuckPage): nothing to touch' : ''}`;
  });
  // A block has its own buttons, flat on the table, for as long as it runs.
  const flat = values ? blockButtons(p, v, values).filter(b => !b.off) : [], parts = [...new Set(flat.map(b => v.runs[b.run]!.part))].sort().map(part => ({ part, buttons: [...new Set(flat.filter(b => v.runs[b.run]!.part === part).map(b => b.node))].sort() }));
  return [...list, ...(waiting ?? []).map(q => `puck ${q.puck}: lies there and waits, for two others play`), ...parts.filter(x => x.buttons.length).map(x => `${line(x.part, 80)} runs, to touch on the table: ${touch(x.part, x.buttons.map(b => [b]))}`)];
}

const rgb = (b: number[], i: number, order: string) => ['r', 'g', 'b'].map(c => b[i * 3 + order.indexOf(c)] ?? 0).join(' ');
/** Where a picture stands on its screen, as Transform (SRT) 2D says it: seen from above, X to the right and Z down. */
function placed({ m }: Transform): string {
  const n = (i: number) => m[i] ?? 0, r = (v: number, k = 1) => value(Math.round(v * k) / k + 0), w = Math.hypot(n(0), n(1), n(2)), h = Math.hypot(n(8), n(9), n(10)), turned = Math.round(Math.atan2(n(2), n(0)) * 1800 / Math.PI) / 10;
  return ` moved to ${r(n(12))},${r(n(14))}${turned ? `, turned ${value(turned)} degrees` : ''}${Math.abs(w - 1) > 0.005 || Math.abs(h - 1) > 0.005 ? `, size ${r(w, 100)}${Math.abs(w - h) > 0.005 ? ` x ${r(h, 100)}` : ''}` : ''} (0,0 = middle, 1000 = height of the screen)`;
}
/** What stands behind a name on a wire: a Box "Tower" (root/box). */
function drawn(p: Project, v: Visit, r: { run: number; node: string }): string {
  const part = v.runs[r.run]?.part ?? (r.run === 0 ? 'root' : undefined), n = part === undefined ? undefined : own(graphAt(p, part)?.nodes, r.node);
  if (!n) return 'something that is not there any more';
  const what = LIBRARY[n.use]?.name ?? line(n.use, 80), name = nodeName(p, n, r.node);
  return `${/^[AEIOU]/.test(what) ? 'an' : 'a'} ${what}${name !== what ? ` ${quote(name, 40)}` : ''} (${line(part!, 80)}/${id(r.node)})`;
}
/** Things that are drawn by their name, a long list by its beginning. */
function said(p: Project, v: Visit, x: Value | undefined): string {
  if (isRef(x)) return drawn(p, v, x);
  if (Array.isArray(x) && x.length && x.every(isRef)) return some(x.map(r => drawn(p, v, r)), 6);
  if (typeof x === 'object' && x !== null && 'kind' in x && x.kind === 'transform') { const m = (x as Transform).m.map(n => Math.round((n ?? 0) * 100) / 100 + 0); return `at ${m.slice(12, 15).join(',')}${m[0] === 1 && m[5] === 1 && m[10] === 1 ? '' : ', turned or sized'}`; }
  if (Array.isArray(x) && x.length) return `a list of ${x.length}: ${x.slice(0, 6).map(y => said(p, v, y as Value)).join(' | ')}${x.length > 6 ? ' | …' : ''}`;
  if (typeof x === 'object' && x !== null && 'kind' in x && x.kind === 'scene') return picture(p, v, x as Picture);
  return value(x, 80);
}
function picture(p: Project, v: Visit, x: Picture): string {
  switch (x.kind) {
    case 'film': return `film ${quote(x.file, 80)} at ${value(x.time / 1000)} s${x.playing ? '' : ' (still)'}`;
    case 'image': return `image ${quote(x.file, 80)}`;
    case 'fill': return `colour ${value(x.colour)}`;
    case 'page': return `page ${quote(x.page, 40)}`;
    case 'mix': return `a mix, ${Math.round(x.amount * 100)} % of the second picture`;
    case 'live': return `live picture ${quote(x.source, 80)} by ${x.from === 'ndi' ? 'NDI' : 'Spout'}`;
    // What has no light is only getting ready: said, or a film would look as if it were seen.
    case 'stack': return `a stack, the lowest first: ${some(x.layers.map(l => `${picture(p, v, l.picture)}${l.opacity > 0.995 ? '' : l.opacity > 0.005 ? ` ${Math.round(l.opacity * 100)} %` : ' (not seen)'}`), 8)}`;
    case 'scene': return `drawn by ${drawn(p, v, x)}`;
    case 'placed': return `${picture(p, v, x.picture)}${placed(x.transform)}`;
  }
}
/** What arrives at the node *Table*: the room frame does not have it, whoever hosts the 3D scene reads the inputs itself. */
function table(p: Project, output: string, v: Visit, values: PlayOut['values']): string {
  const node = Object.keys(p.root.nodes).sort().find(k => p.root.nodes[k]!.use === 'artlux/table@1' && p.root.nodes[k]!.set?.Output === output);
  if (node === undefined) return 'no Table node shows on it';
  // The values of a room node are its inputs: several wires are already one list there, in the order that counts.
  const into = (name: string) => [own(values[`0/${node}`], name) ?? []].flat().filter(x => x !== null && typeof x === 'object') as Picture[];
  const pages = into('Puck UI').map(x => { const k = x.kind === 'page' ? puckOf(v, v.runs[x.run]) : undefined; return `${k ? `puck ${k} ` : ''}${picture(p, v, x)}`; });
  const under = into('Background').map(x => picture(p, v, x)).join(', ');
  return `${under ? `Background: ${under}; ` : ''}3D Scene: ${into('3D Scene').map(x => said(p, v, x)).join(', ') || 'nothing'}; around the pucks: ${pages.join(', ') || (p.root.wires.some(w => w.to[0] === node && w.to[1] === 'Puck UI') ? 'nothing' : 'nothing (no wire into Puck UI)')}`;
}
const layersOf = (p: Project, v: Visit) => (list: Layer[]): string => { const l = some(list.filter(x => x.opacity > 0.005).map(({ picture: x, opacity, transform }) => `${picture(p, v, x)}${transform ? placed(transform) : ''}${opacity > 0.995 ? '' : ` ${Math.round(opacity * 100)} %`}`), 8); return l === 'none' ? 'black' : l; };
export function room(p: Project, r: RoomFrame, v: Visit, values: PlayOut['values']): string[] {
  const layers = layersOf(p, v);
  return Object.keys(p.room.outputs).sort().flatMap(k => {
    const o = p.room.outputs[k]!;
    if (o.kind === 'table') return [`${id(k)} (table): ${table(p, k, v, values)}`];
    if (o.kind === 'strip') {
      const b = r.strips[k] ?? [], n = Math.floor(b.length / 3), at = [...new Set([0, Math.floor(n / 2), n - 1].map(i => rgb(b, Math.max(0, i), o.order)))];
      const under = !n ? 'nothing' : at.length === 1 ? `rgb ${at[0]}` : `rgb from ${at.join(' through ')}`, s = own(r.sampled, k), xy = (q: { x: number; y: number }) => `${value(q.x)},${value(q.y)}`;
      // Its lights are read on the graphics card: here nobody knows them, and black would be a wrong answer.
      return [`${id(k)} (strip): ${s ? `reads ${layers(s.layers)} from ${xy(s.from)} to ${xy(s.to)}; those colours are known only while the engine draws. Under the picture: ` : ''}${under}`];
    }
    if (o.kind === 'light') {
      const l = lightLooks(o, r.strips[k] ?? []), one = (x: LightLook) => (x.level < 0.005 ? 'dark' : `rgb ${[x.colour.r, x.colour.g, x.colour.b].map(c => Math.round(c * 255)).join(',')} at ${Math.round(x.level * 100)} %`) + (x.pan !== null ? `, pan ${Math.round(x.pan)}` : '') + (x.tilt !== null ? `, tilt ${Math.round(x.tilt)}` : '');
      return [`${id(k)} (DMX light): ${new Set(l.map(one)).size === 1 ? one(l[0]!) + (l.length > 1 ? `, all ${l.length}` : '') : some(l.map((x, i) => `${i + 1}: ${one(x)}`), 8)}`];
    }
    // A projector that lights several objects: each has a picture of its own, and the screen as a whole has none.
    const each = own(r.pieces, k);
    if (each && o.kind === 'screen') return (o.pieces ?? []).map(x => `${id(k)} (screen), object ${quote(x.name, 60)}${x.input !== undefined || x.part ? ` (a slice: ${x.part ? `the part ${x.part.map(n => value(n)).join(',')} of ` : ''}input ${quote(inputOf(x), 60)})` : ''}: ${layers(own(each, inputOf(x)) ?? [])}${x.hidden ? ' (hidden: no light)' : ''}`);
    return [`${id(k)} (${o.kind === 'sender' ? `${sentBy(o.by)} sender` : 'screen'}): ${layers(r.screens[k] ?? [])}`];
  });
}

/** What comes out of some nodes now. */
export function outputs(p: Project, v: Visit, values: PlayOut['values'], at: string[]): string[] {
  return at.flatMap(a => {
    // In a ForEach: one run by its number, or the first of them with how far all of them go.
    const many = inFrames(p, v, values, a);
    if (many) {
      const [first] = many.runs; if (!first) return [`${line(a, 200)}: ${many.sent ? 'no such run now' : 'its runs are not seen from here: simulate a visit and look there'}`];
      const all = many.runs.map(r => r.values), more = many.runs.length > 1;
      return [`${line(first.label, 200)}: ${some(Object.keys(first.values).sort().map(n => `${pin(n)} = ${said(p, v, first.values[n])}${more ? spans(all, n) : ''}`), 16)}${more ? ` (the first of ${many.runs.length} runs; one of them: ${line(many.runs[1]!.label, 200)})` : ''}`];
    }
    const f = find(p, a), runs = runsOf(v, f.path).filter(r => own(values, `${r.id}/${f.id}`));
    if (!runs.length) return [`${line(a, 200)}: not running now`];
    const names = Object.keys(values[`${runs[0]!.id}/${f.id}`]!).sort(), one = f.pin === undefined ? undefined : only(f.pin, names.map(id => ({ id }))), note = f.pin !== undefined && one === undefined ? ` (${pin(f.pin)} does not come out of it; this does)` : '';
    return [...runs.slice(0, 4).map(r => { const k = puckOf(v, r), x = values[`${r.id}/${f.id}`]!; return `${line(a, 200)}${k ? ` (puck ${k})` : ''}${note}: ${some(Object.keys(x).filter(n => one === undefined || n === one).sort().map(n => `${pin(n)} = ${said(p, v, x[n])}`), 16)}`; }), ...(runs.length > 4 ? [`… ${runs.length - 4} more copies of ${line(a, 200)} are running`] : [])];
  });
}
