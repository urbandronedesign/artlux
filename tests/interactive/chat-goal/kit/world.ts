// A room that plays a project with a false clock, false pucks and false fingers, and says in plain data what a visitor sees.
// The same code runs in Node (fast, nothing is drawn) and in the page of the eye (page/main.tsx), where own code is really drawn and can answer.
import { clockLater, daysLater, libraryPins, NOON, THREE_CODE } from '@artlux/ix-contracts';
import type { Drawn, Graph, Hand, Id, Layer, PlayOut, Point, Project, PuckId, Value, WallClock } from '@artlux/ix-contracts';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { blockButtons, handsOf, playFrame, shownPage, startPlay, testTable, testFeet, touchable } from '@artlux/ix-play';
import type { Play, Touchable } from '@artlux/ix-play';

export type RGB = [number, number, number];
/** One thing that a node draws, `copies` times. `at`: the middle of each copy in the units of its scene. */
export interface Thing { node: string; use: string; name: string; opacity: number; in: Record<string, unknown>; at: [number, number, number][]; colour?: RGB[]; glow?: number }
export interface Says { text: string; opacity: number; size?: number; at?: [number, number, number]; colour?: RGB; /** From the text of a code: nobody knows if it is really drawn. */ code?: true }
export interface Film { file: string; time: number; playing: boolean; opacity: number; /** Fills the output by itself, not inside a scene. */ whole: boolean }
export interface Seen { kind: 'table' | 'screen' | 'strip'; words: Says[]; films: Film[]; images: { file: string; opacity: number; whole: boolean }[]; fills: { colour: RGB; opacity: number }[]; things: Thing[]; /** Nodes with own code or a shader that draw here. */ codes: { node: string; use: string; opacity: number }[]; layers: number; /** Of a strip. Null: it reads a picture, and only the eye knows its colours. */ leds?: RGB[] | null }
export interface PuckSeen { here: boolean; page: string | null; words: string[]; widgets: { name: string; kind: Touchable['kind']; items?: string[]; front?: string; channel?: string; use: string }[] }
export interface Look { t: number; /** By name of the output. */ outputs: Record<string, Seen>; pucks: Partial<Record<PuckId, PuckSeen>>; /** `machine` → the names of its states now, from the outermost to the innermost. */ states: Record<string, string[]>; channels: Record<string, Value>; problems: string[]; visit: number; values: Record<string, Record<string, unknown>> }
export interface WorldOptions { clock?: WallClock; films?: Record<string, number>; /** Draws this image and comes back when it is done. */ draw?: (p: Project, out: PlayOut) => Promise<void> }

type Untimed = Hand extends infer H ? (H extends unknown ? Omit<H, 't'> : never) : never;
/** A judge says only the hour and the day of the week: the date is then one of the first week of 2024, which began on a Monday. */
const withDate = (c: WallClock): WallClock => ({ ...c, date: c.date ?? daysLater(NOON.date!, c.day - 1) });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isColour = (v: unknown): v is { r: number; g: number; b: number } => isObj(v) && 'r' in v && 'g' in v && 'b' in v;
const rgb = (c: { r: number; g: number; b: number }): RGB => [c.r, c.g, c.b];
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);
const most = (v: unknown): number => Math.max(...listOf(v).map(x => (typeof x === 'number' ? x : 1)), 0);
type M = number[];
const ONE: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const times = (a: M, b: M): M => Array.from({ length: 16 }, (_, i) => { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + (i & 3)]! * b[(i >> 2) * 4 + k]!; return s; });
/** The places of the copies of a node: `Transform` or `At`, one or a list. */
function placesOf(d: Drawn, flat: boolean): M[] {
  const t = listOf(d.in.Transform).map(x => (isObj(x) && Array.isArray(x.m) ? x.m as M : ONE)), at = 'At' in d.in ? listOf(d.in.At) as Point[] : [null], n = Math.max(1, t.length, at.length, ...Object.values(d.in).map(v => (Array.isArray(v) && v.length && !(isObj(v[0]) && 'kind' in v[0] && (v[0].kind as string) === 'ref') ? v.length : 1)));
  return Array.from({ length: Math.min(n, 2000) }, (_, i) => { const m = t[i % Math.max(1, t.length)] ?? ONE, p = at.length ? at[i % at.length] : null; return p ? times(m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.x ?? 0, 0, p.y ?? 0, 1]) : m; });
}
const SHAPE = /^artlux\/(text-2d|text-3d|rectangle|circle|arc|line|polygon|star|points|path|draw-picture|box|sphere|plane|cylinder|torus|capsule|quad|curve-3d|model-file)@/, LIGHT = /-light@|\/fog@/;
const literals = (code: string): string[] => [...code.replace(/\/\*[^]*?\*\/|(^|\s)\/\/[^\n]*/g, ' ').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map(m => (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\(.)/g, '$1')).filter(s => /\p{L}{2}|\d/u.test(s));
const partOf = (p: Project, part: string): Graph | undefined => (part === 'root' ? p.root : part.startsWith('block:') ? p.blocks[part.slice(6)]?.graph : p.pucks[part.slice(5)]?.graph);
/** Only plain data leaves here. */
const plain = (v: unknown, deep = 0): unknown => (typeof v !== 'object' || v === null ? v : Array.isArray(v) ? v.slice(0, 200).map(x => plain(x, deep + 1)) : 'kind' in v ? (v as { kind: string }).kind === 'transform' ? v : `<${String((v as { of?: string }).of ?? v.kind)}>` : v);

export class World {
  readonly project: Project; t = 0; play: Play; out: PlayOut; readonly faults = new Set<string>(); hands: Untimed[] = [];
  /** What own code has said, as `press <node>.<event>` and `gave <node>`. The judge may empty it. */
  heard: string[] = [];
  readonly clock: WallClock; readonly films: Record<string, number>;
  private readonly draw: WorldOptions['draw'];
  private pucks = new Map<PuckId, { x: number; y: number; angle: number }>(); private fingers = new Map<number, Point>(); private ids = 7; private state = nothingDrawn();
  constructor(project: Project, o: WorldOptions = {}) {
    this.project = project; this.clock = withDate(o.clock ?? NOON); this.films = o.films ?? {}; this.draw = o.draw;
    ({ play: this.play, out: this.out } = startPlay(project, 0, { table: testTable(project), clock: this.clock, films: this.films })); this.hear();
  }
  private hear(): void { for (const p of this.out.problems) this.faults.add(p.text); }
  private wall(): WallClock { return clockLater(this.clock, this.t); }
  async start(): Promise<void> { await this.draw?.(this.project, this.out); }
  private async frame(dt: number): Promise<void> {
    this.t += dt;
    const touch = [...this.pucks].flatMap(([k, p]) => testFeet(k, p.x, p.y, p.angle)); for (const [id, p] of this.fingers) touch.push({ id, ...p });
    const hands = this.hands.splice(0).map(h => ({ ...h, t: this.t }) as Hand);
    ({ play: this.play, out: this.out } = playFrame(this.play, { t: this.t, touch, hands, clock: this.wall(), films: this.films })); this.hear();
    // As the pages do it: what a fading block still shows is remembered.
    this.state = drawn(this.out.values, { values: this.wanted() }, this.state, this.t).state;
    await this.draw?.(this.project, this.out);
  }
  private wanted(): Value[] { const out: Value[] = []; for (const [id, n] of Object.entries(this.project.root.nodes)) if (/^artlux\/(table|screen|led-strip)@/.test(n.use)) out.push(...Object.values(this.out.values[`0/${id}`] ?? {})); return out; }
  /** Long waits go in larger steps: nothing in a project depends on the number of images. */
  async wait(ms: number): Promise<void> { const end = this.t + ms, step = ms > 6000 ? 100 : 1000 / 30; while (this.t < end - 0.01) await this.frame(Math.min(step, end - this.t)); }
  async place(k: PuckId, x = k === 1 ? 600 : 1060, y = 465, angle = 0): Promise<void> { this.pucks.set(k, { x, y, angle }); await this.wait(400); }
  async lift(k: PuckId): Promise<void> { this.pucks.delete(k); await this.wait(1400); }
  async move(k: PuckId, x: number, y: number, ms = 400): Promise<void> { const p = this.pucks.get(k); if (!p) return; const n = Math.max(1, Math.round(ms / 33)), a = { ...p }; for (let i = 1; i <= n; i++) { p.x = a.x + (x - a.x) * i / n; p.y = a.y + (y - a.y) * i / n; await this.frame(1000 / 30); } }
  /** Clockwise, in degrees. */
  async turn(k: PuckId, degrees: number, ms = Math.max(200, Math.abs(degrees) * 4)): Promise<void> { const p = this.pucks.get(k); if (!p) return; const n = Math.max(1, Math.round(ms / 33)), a = p.angle; for (let i = 1; i <= n; i++) { p.angle = a + degrees * i / n; await this.frame(1000 / 30); } await this.wait(200); }
  async finger(x: number, y: number, ms = 150): Promise<void> { const id = this.ids++; this.fingers.set(id, { x, y }); await this.wait(ms); this.fingers.delete(id); await this.wait(150); }
  async newVisit(): Promise<void> { this.hands.push({ kind: 'newVisit' }); await this.wait(100); }

  // ── what is seen ──────────────────────────────────────────────────
  look(): Look {
    const p = this.project, { values, visit, room } = this.out, outputs: Look['outputs'] = {}, all = this.state.all.size ? this.state.all : drawn(values, { values: this.wanted() }, nothingDrawn(), this.t).all;
    const see = (kind: Seen['kind']): Seen => ({ kind, words: [], films: [], images: [], fills: [], things: [], codes: [], layers: 0 });
    for (const [id, o] of Object.entries(p.room.outputs)) {
      if (o.kind === 'light' || o.kind === 'sender') continue;
      const s = see(o.kind); outputs[o.name] = s;
      if (o.kind === 'screen') { const layers = [...(room.screens[id] ?? []), ...Object.values(room.pieces?.[id] ?? {}).flat()]; s.layers = layers.length; for (const l of layers) this.picture(s, l, all); }
      else if (o.kind === 'strip') { const b = room.strips[id] ?? [], order = o.order ?? 'rgb', flat: RGB[] = []; for (let i = 0; i + 2 < b.length; i += 3) { const c: RGB = [0, 0, 0]; for (let k = 0; k < 3; k++) c['rgb'.indexOf(order[k]!)] = b[i + k]! / 255; flat.push(c); }
        const sampled = room.sampled?.[id]; for (const l of sampled?.layers ?? []) this.picture(s, l, all);
        const top = sampled?.layers.filter(l => l.opacity > 0.01), only = top?.length && top.every(l => l.picture.kind === 'fill');
        s.leds = !top?.length ? flat : only ? flat.map(c => top.reduce<RGB>((a, l) => { const f = rgb((l.picture as { colour: { r: number; g: number; b: number } }).colour); return [0, 1, 2].map(k => a[k]! * (1 - l.opacity) + f[k]! * l.opacity) as RGB; }, c)) : null; }
      else for (const [nid, n] of Object.entries(p.root.nodes)) if (n.use === 'artlux/table@1' && (n.set?.Output === id || !n.set?.Output)) { const v = values[`0/${nid}`] ?? {}; this.walk(s, v.Background, 1, true, all); this.walk(s, v['3D Scene'], 1, false, all); }
    }
    const states: Look['states'] = {}, chain = (m: { states: Record<Id, { name: string; inside?: unknown }> } | undefined, key: string): string[] => { const at = visit.machines[key]; if (!m || !at) return []; const s = m.states[at.at]; return s ? [s.name, ...(s.inside ? chain(s.inside as typeof m, `${key}/${at.at}`) : [])] : []; };
    for (const r of Object.values(visit.runs)) for (const [id, n] of Object.entries(partOf(p, r.part)?.nodes ?? {})) if (n.machine && visit.machines[`${r.id}/${id}`]) states[`${r.part}${r.puck ? `#${r.puck}` : ''}/${n.name ?? id}`] = chain(n.machine, `${r.id}/${id}`);
    const pucks: Look['pucks'] = {}, touch = touchable(p, visit, values);
    for (const k of [1, 2] as const) { const here = visit.pucks[k]?.here === true; if (!here) continue; pucks[k] = { here, page: null, words: [], widgets: [] };
      for (const r of Object.values(visit.runs).filter(r => r.puck === k && r.part.startsWith('puck:'))) { const page = shownPage(p, visit, values, r); if (page === null) continue; const me = pucks[k]!; me.page ??= page;
        const mine = touch.filter(x => x.run === r.id); me.widgets.push(...mine.map(({ name, kind, items, front, channel, node }) => ({ name, kind, use: partOf(p, r.part)!.nodes[node]!.use, ...(items && { items }), ...(front !== undefined && { front }), ...(channel && { channel }) })));
        me.words.push(...mine.flatMap(x => x.items ?? [x.name]));
        // A name of a node is not read by anybody, but a label without a text shows none either.
        for (const [id, n] of Object.entries(partOf(p, r.part)!.nodes)) if (/^artlux\/(label|card|arc-label)@/.test(n.use) && (!n.set?.['On Page'] || n.set['On Page'] === page)) { const v = values[`${r.id}/${id}`]; if (v && v.Show !== false && typeof v.Text === 'string' && v.Text) me.words.push(v.Text); } } }
    const channels: Look['channels'] = {}; for (const [id, c] of Object.entries(p.channels)) channels[c.name] = c.of === 'puck' ? ([1, 2] as const).map(k => visit.pucks[k]?.channels[id] ?? null) : visit.channels[id] ?? null;
    return { t: this.t, outputs, pucks, states, channels, problems: [...this.faults], visit: visit.visit, values: Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith('0/')).map(([k, v]) => [k.slice(2), Object.fromEntries(Object.entries(v).map(([n, x]) => [n, plain(x)]))])) };
  }
  private picture(s: Seen, l: Layer, all: ReadonlyMap<string, Drawn>): void { this.walk(s, l.picture as Value, l.opacity, true, all); }
  private walk(s: Seen, v: Value | undefined, op: number, whole: boolean, all: ReadonlyMap<string, Drawn>, m: M = ONE, deep = 0): void {
    if (typeof v !== 'object' || v === null || deep > 40) return;
    if (Array.isArray(v)) { for (const x of v) this.walk(s, x, op, whole, all, m, deep + 1); return; }
    if (!('kind' in v)) return;
    const x = v as unknown as { kind: string; run: number; node: string; file: string; time: number; playing: boolean; colour: { r: number; g: number; b: number }; a: Value; b: Value; amount: number; picture: Value; layers: { picture: Value; opacity: number }[] };
    switch (x.kind) {
      case 'film': s.films.push({ file: x.file, time: x.time, playing: x.playing, opacity: op, whole }); return;
      case 'image': s.images.push({ file: x.file, opacity: op, whole }); return;
      case 'fill': s.fills.push({ colour: rgb(x.colour), opacity: op }); return;
      case 'mix': this.walk(s, x.a, op * (1 - x.amount), whole, all, m, deep + 1); this.walk(s, x.b, op * x.amount, whole, all, m, deep + 1); return;
      case 'placed': this.walk(s, x.picture, op, false, all, m, deep + 1); return;
      case 'stack': for (const l of x.layers) this.walk(s, l.picture, op * l.opacity, whole, all, m, deep + 1); return;
      case 'scene': case 'ref': this.node(s, `${x.run}/${x.node}`, op, all, m, deep + 1);
    }
  }
  private node(s: Seen, key: string, op: number, all: ReadonlyMap<string, Drawn>, m: M, deep: number): void {
    const d = all.get(key); if (!d || deep > 40 || d.in.Enabled === false || (Array.isArray(d.in.Enabled) && !d.in.Enabled.some(Boolean))) return;
    const part = this.out.visit.runs[d.run]?.part, name = (part && partOf(this.project, part)?.nodes[d.node]?.name) || d.node, code = typeof d.set.Code === 'string' ? d.set.Code : '';
    let mine = op * (SHAPE.test(d.use) || !('Opacity' in d.in) ? 1 : most(d.in.Opacity));
    if (d.use === THREE_CODE || /\/shader@/.test(d.use)) { s.codes.push({ node: name, use: d.use, opacity: mine }); if (d.use === THREE_CODE) { for (const t of [...literals(code), ...Object.values(d.in).flatMap(listOf).filter((t): t is string => typeof t === 'string')]) s.words.push({ text: t, opacity: mine, code: true }); } }
    const own = SHAPE.test(d.use) || LIGHT.test(d.use) ? placesOf(d, true).map(x => times(m, x)) : [m];
    if (SHAPE.test(d.use) || LIGHT.test(d.use)) {
      const paints = [...listOf(d.in.Paint), d.in.Material].filter(isObj).map(r => all.get(`${(r as { run: number }).run}/${(r as { node: string }).node}`)).filter((x): x is Drawn => !!x).map(x => (x.in.Paint && isObj(x.in.Paint) ? all.get(`${(x.in.Paint as { run: number }).run}/${(x.in.Paint as { node: string }).node}`) ?? x : x));
      const see = paints.length ? Math.max(...paints.map(x => most(x.in.Opacity ?? 1))) : 1, colours = (paints.length ? paints.flatMap(x => listOf(x.in.Colour ?? x.in.From)) : listOf(d.in.Colour)).filter(isColour).map(rgb), at = own.map(x => [x[12]!, x[13]!, x[14]!] as [number, number, number]);
      const opacity = mine * see * ('Opacity' in d.in ? most(d.in.Opacity) : 1), glow = Math.max(0, ...paints.map(x => (isColour(x.in.Glow) ? Math.max(...rgb(x.in.Glow)) * most(x.in['Glow Amount'] ?? 1) : 0)));
      s.things.push({ node: name, use: d.use.slice(7, -2), name, opacity, at, in: Object.fromEntries(Object.entries(d.in).map(([k, v]) => [k, plain(v)])), ...(colours.length && { colour: colours }), ...(glow && { glow }) });
      if (/\/text-/.test(d.use)) listOf(d.in.Text).forEach((text, i, l) => { if (typeof text === 'string' && text.trim()) s.words.push({ text, opacity: mine * (paints.length ? Math.max(...paints.map(x => { const o = listOf(x.in.Opacity ?? 1); return Number(o[i % o.length]); })) : 1), size: Number(listOf(d.in.Size)[i % listOf(d.in.Size).length]), at: at[i % at.length]!, ...(colours.length && { colour: colours[i % colours.length]! }) }); void l; });
    }
    const f = typeof d.in.Fader === 'number' ? d.in.Fader : null, into = /\/group-3d@|\/group-2d@/.test(d.use) ? placesOf({ ...d, in: { Transform: d.in.Transform ?? null } }, true).map(x => times(m, x)) : [m];
    for (const [k, v] of Object.entries(d.in)) if (k !== 'Paint' && k !== 'Material' && k !== 'Transform' && k !== 'Camera' && k !== 'Effects') for (const g of into.slice(0, 200)) this.walk(s, v, mine * (f === null ? 1 : k === 'Picture' ? 1 - f : k === 'Picture 2' ? f : 1), false, all, g, deep + 1);
  }

  // ── what a visitor can touch ──────────────────────────────────────
  /** Every thing on the table that a finger can touch: the copies of a *Touchable* in their order, with the words on or beside them. */
  spots(): { run: number; node: string; which: number; at: [number, number, number]; words: string[] }[] {
    const all = this.state.all, table = Object.values(this.look().outputs).filter(o => o.kind === 'table').flatMap(o => o.words), out: ReturnType<World['spots']> = [];
    const wanted = new Set<string>(), add = (v: unknown): void => { if (Array.isArray(v)) v.forEach(add); else if (isObj(v) && (v.kind === 'ref' || v.kind === 'scene')) { const k = `${v.run}/${v.node}`; if (wanted.has(k)) return; wanted.add(k); const d = all.get(k); if (d) Object.values(d.in).forEach(add); } };
    for (const [id, n] of Object.entries(this.project.root.nodes)) if (n.use === 'artlux/table@1') add(this.out.values[`0/${id}`]?.['3D Scene']);
    for (const k of wanted) { const d = all.get(k); if (d?.use !== 'artlux/touch-3d@1' || d.in.Enabled === false) continue;
      const s: Seen = { kind: 'table', words: [], films: [], images: [], fills: [], things: [], codes: [], layers: 0 }; this.walk(s, d.in.Entities as Value, 1, false, all);
      let which = 0; for (const x of s.things) { if (/light|fog/.test(x.use)) continue; const texts = /^text/.test(x.use) ? listOf(x.in.Text).map(String) : null; x.at.forEach((at, i) => { out.push({ run: d.run, node: d.node, which: which++, at, words: [...(texts ? [texts[i % texts.length]!] : []), x.name, d.node] }); }); } }
    // A text that lies on a thing, or beside it, belongs to the nearest one.
    for (const w of table) if (w.at && !out.some(o => o.words.includes(w.text))) { const near = out.map(o => ({ o, far: Math.hypot(o.at[0] - w.at![0], o.at[2] - w.at![2]) })).sort((a, b) => a.far - b.far)[0]; if (near && near.far < 220) near.o.words.unshift(w.text); }
    return out;
  }
  /** Touches what has this word on it: a button or an item around a puck, or a thing on the table. False: a visitor finds nothing of that name. */
  async press(word: string, { puck, flags = 'i' }: { puck?: PuckId; flags?: string } = {}): Promise<boolean> {
    const re = new RegExp(word, flags), all = touchable(this.project, this.out.visit, this.out.values).filter(x => puck === undefined || x.puck === puck);
    const does = async (x: Touchable, a: { item?: string; to?: Value }): Promise<boolean> => { const h = handsOf(this.project, x, a); if (typeof h === 'string') return false; this.hands.push(...h); await this.wait(150); return true; };
    for (const x of all) { const item = x.items?.find(i => re.test(i)); if (item === undefined) continue; if (x.front !== undefined && x.front !== item) { await does(x, { to: item }); const now = touchable(this.project, this.out.visit, this.out.values).find(y => y.run === x.run && y.node === x.node); return now ? does(now, { item }) : true; } return does(x, { item }); }
    for (const x of all) if (x.kind === 'button' && re.test(x.name)) return does(x, {});
    for (const x of all) if (x.kind === 'toggle' && re.test(x.name)) return does(x, { to: !(this.look().channels[this.project.channels[x.channel ?? '']?.name ?? ''] === true) });
    if (puck !== undefined) return false;
    const lies = blockButtons(this.project, this.out.visit, this.out.values).find(b => !b.off && re.test(b.name)); if (lies) { this.hands.push({ kind: 'press', run: lies.run, node: lies.node, pin: 'Pressed' }); await this.wait(150); return true; }
    const at = this.spots().find(o => o.words.some(w => re.test(w))); if (!at) return false;
    await this.tap(at); return true;
  }
  private async tap(o: { run: number; node: string; which: number }): Promise<void> {
    this.hands.push({ kind: 'gave', run: o.run, node: o.node, values: { Which: o.which, Down: true } }); await this.wait(80);
    this.hands.push({ kind: 'gave', run: o.run, node: o.node, values: { Which: o.which, Down: false } }, { kind: 'press', run: o.run, node: o.node, pin: 'Tapped' }); await this.wait(150);
  }
  /** Touches the n-th thing on the table. */
  async pressAt(n: number): Promise<boolean> { const o = this.spots()[n]; if (!o) return false; await this.tap(o); return true; }
  /** Brings a slider, a dial or a step ring to a part of its way (0 to 1). `word` is optional: the only one there. */
  async slide(to: number, { puck, word }: { puck?: PuckId; word?: string } = {}): Promise<boolean> {
    const x = touchable(this.project, this.out.visit, this.out.values).find(x => x.kind === 'dial' && (puck === undefined || x.puck === puck) && (!word || new RegExp(word, 'i').test(x.name))); if (!x?.channel) return false;
    const c = this.project.channels[x.channel], n = partOf(this.project, this.out.visit.runs[x.run]!.part)!.nodes[x.node]!, lo = Number(n.set?.Min ?? 0), hi = Number(n.set?.Max ?? 0), [a, b] = lo !== hi ? [lo, hi] : [c?.min ?? 0, c?.max ?? 1];
    const h = handsOf(this.project, x, { to: a + (b - a) * to }); if (typeof h === 'string') return false; this.hands.push(...h); await this.wait(150); return true;
  }
  give(h: Untimed[]): void { this.hands.push(...h); for (const x of h) this.heard.push(x.kind === 'press' ? `press ${x.node}.${x.pin}` : `${x.kind} ${(x as { node?: string }).node ?? ''}`); }
}
export const pinsOf = (use: string, set: Record<string, Value>) => libraryPins(use, set);
