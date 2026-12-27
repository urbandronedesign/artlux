// What a 3D scene costs to draw, told from the nodes alone, without a card: how many drawings, how many triangles, and why so many. The rules for what is drawn together are those of `shape` in ix-draw/src/three-d/stage.ts: when they change there, they change here.
import type { Graph, GraphNode, Id, Project, Weight } from '@artlux/ix-contracts';
import { cardText, LIBRARY } from '@artlux/ix-contracts';
import type { Drawn } from './code.ts';
import { graphs } from '@artlux/ix-project';
import { alike as joinable } from './one.ts';
import { plural, quote, some } from './text.ts';

/** Above these a line says why. Signs to look at, no measured limits. */
export const HIGH = { alike: 8, calls: 500, triangles: 5e6 } as const;
const SHAPES = new Set(['box', 'sphere', 'plane', 'cylinder', 'torus', 'capsule', 'quad', 'text-3d', 'path-3d', 'curve-3d', 'model-file']), SIZES = new Set(['Transform', 'Material', 'Shadow', 'Enabled', 'Size X', 'Size Y', 'Size Z', 'Size', 'Radius', 'Width', 'Height', 'Time', 'Opacity']), SPREADS = new Set(['linear-spread', 'random-spread', 'circular-spread']), CODE = new Set(['shader-material', 'glass-material']);
const short = (use: string): string => /^artlux\/(.+)@\d+$/.exec(use)?.[1] ?? '';
type Why = 'material' | 'own' | 'clear' | 'moves' | null;
interface Thing { path: string; id: Id; name: string; kind: string; file: string; form: string; material: string; why: Why; pieces: number; copies: number; sure: boolean; triangles: number; shadow: boolean }

/** `value`: what stands on a pin without a wire. Undefined: a wire or a channel decides. */
function reader(g: Graph) {
  const into = new Map<string, Id[]>(); for (const w of g.wires) { const k = `${w.to[0]}\n${w.to[1]}`, l = into.get(k); if (l) l.push(w.from[0]); else into.set(k, [w.from[0]]); }
  const node = (id: Id): GraphNode | undefined => (Object.hasOwn(g.nodes, id) ? g.nodes[id] : undefined), from = (id: Id, pin: string): Id[] => into.get(`${id}\n${pin}`) ?? [];
  const value = (id: Id, pin: string): unknown => { const n = node(id); if (!n || from(id, pin).length) return undefined; const x = n.in?.[pin]; return x ? ('value' in x ? x.value : undefined) : LIBRARY[n.use]?.in.find(p => p.name === pin)?.value; };
  return { node, from, value };
}
type Reader = ReturnType<typeof reader>;
/** How long the lists on these pins are; `sure`: nothing on the way is only known while it plays. */
function many(r: Reader, id: Id, pins: readonly string[], deep = 0): { n: number; sure: boolean } {
  let n = 1, sure = deep < 12; if (!sure) return { n, sure };
  const take = (x: { n: number; sure: boolean }) => { n = Math.max(n, x.n); sure &&= x.sure; };
  for (const pin of pins) {
    const v = r.value(id, pin); if (Array.isArray(v)) n = Math.max(n, v.length);
    for (const f of r.from(id, pin)) {
      const x = r.node(f), is = short(x?.use ?? '');
      if (!x || !is) sure = false;
      else if (SPREADS.has(is) || is === 'scatter' || is === 'flock' || is === 'particle-system') { const c = r.value(f, 'Count'); if (typeof c === 'number') n = Math.max(n, c); else sure = false; }
      // Everything else makes as many as arrive.
      else { const l = LIBRARY[x.use]!; if (is === 'get-slice' || is === 'sum') continue; take(many(r, f, l.in.map(p => p.name), deep + 1)); if (l.in.some(p => p.kind === 'list' && r.from(f, p.name).length) || /spread|cons/.test(is)) sure = false; }
    }
  }
  return { n, sure };
}
const plain = (v: unknown): boolean => v !== undefined && !Array.isArray(v);
function thing(r: Reader, path: string, id: Id, times: { n: number; sure: boolean; crowd: string }, weights: Record<string, Weight>): Thing {
  const n = r.node(id)!, kind = short(n.use), l = LIBRARY[n.use]!, own = many(r, id, l.in.filter(p => !['Material', 'Picture', 'Time', 'Enabled', 'Shadow'].includes(p.name) && !(kind === 'curve-3d' && p.name !== 'Transform')).map(p => p.name));
  const file = String(n.set?.File ?? ''), w = weights[file], m = r.from(id, 'Material')[0], mat = m === undefined ? undefined : r.node(m), is = short(mat?.use ?? '');
  const lists = mat ? ['Colour', 'Opacity', 'Metalness', 'Roughness', 'Glow'].some(p => { const v = LIBRARY[mat.use]?.in.some(x => x.name === p) ? r.value(m!, p) : 0; return Array.isArray(v) || v === undefined && many(r, m!, [p]).n > 1; }) : false, thin = mat ? r.value(m!, 'Opacity') : 1, clear = thin === undefined || typeof thin === 'number' && thin < 1;
  // A model with another material gets a shape of its own for its pictures: it is never joined.
  const why: Why = w?.moves ? 'moves' : clear ? 'clear' : lists || CODE.has(is) || !!mat && !is || times.crowd !== '' || kind === 'curve-3d' || kind === 'quad' || kind === 'model-file' && !!mat ? 'own' : null;
  const form = JSON.stringify([kind, file, ...l.in.filter(p => !SIZES.has(p.name)).map(p => { const v = r.value(id, p.name); return plain(v) || Array.isArray(v) ? v : ['wire', r.from(id, p.name)]; })]);
  const copies = own.n * times.n, detail = (d: number) => { const v = r.value(id, 'Detail'); return typeof v === 'number' ? v : d; };
  const each = kind === 'model-file' ? w?.triangles ?? 0 : kind === 'sphere' ? detail(48) ** 2 : kind === 'cylinder' ? detail(48) * 4 : kind === 'torus' ? detail(64) * 48 : kind === 'plane' ? 2 * detail(1) ** 2 : kind === 'capsule' ? 1700 : kind === 'box' ? 12 : kind === 'quad' ? 2 : 0;
  return { path, id, name: `${path}/${id}`, kind, file, form, material: m === undefined ? '' : `${path}/${m}`, why, pieces: Math.max(1, w?.pieces ?? 1), copies, sure: own.sure && times.sure && (kind !== 'model-file' || !!w), triangles: each * copies, shadow: r.value(id, 'Shadow') !== false && !clear };
}
/** All that the renderers of a piece draw. A block that stands in several places counts once: only one of them is known to be seen. */
function things(p: Project, weights: Record<string, Weight>): { all: Thing[][]; lamps: number } {
  const all: Thing[][] = []; let lamps = 0;
  for (const { path, graph } of graphs(p)) {
    const r = reader(graph);
    for (const [k, n] of Object.entries(graph.nodes)) {
      const pin = short(n.use) === 'renderer-3d' ? 'Scene' : short(n.use) === 'table' ? '3D Scene' : null; if (!pin) continue;
      const out: Thing[] = []; let shadows = 0, steps = 0;
      const walk = (id: Id, times: { n: number; sure: boolean; crowd: string }, deep: number): void => {
        const x = r.node(id), is = short(x?.use ?? ''); if (!x || deep > 40 || ++steps > 20_000 || r.value(id, 'Enabled') === false) return;
        if (SHAPES.has(is)) { out.push(thing(r, path, id, times, weights)); return; }
        // All dots of a system are one drawing, whatever there is of them; no other thing is joined with them, and they give no shadow.
        if (is === 'particle-system') { const c = r.value(id, 'Count'), sure = typeof c === 'number', copies = sure ? Math.max(0, c) : 1; out.push({ path, id, name: `${path}/${id}`, kind: is, file: '', form: `${path}/${id}`, material: '', why: 'own', pieces: 1, copies, sure, triangles: 2 * copies, shadow: false }); return; }
        if (/^(directional|spot|point)-light$/.test(is)) { if (r.value(id, 'Shadow') !== false && r.value(id, 'Intensity') !== 0) shadows++; return; }
        let next = times;
        if (is === 'group-3d') { const c = many(r, id, ['Transform']); next = { n: times.n * c.n, sure: times.sure && c.sure, crowd: times.crowd }; }
        if (is === 'copy-to-points') { const c = many(r, id, ['Points']); next = { n: times.n * c.n, sure: times.sure && c.sure, crowd: c.n >= 1000 || !c.sure || r.from(id, 'Points').some(f => ['flock', 'particle-system'].includes(short(r.node(f)?.use ?? ''))) ? `${path}/${id}` : times.crowd }; }
        for (const f of r.from(id, 'Entities')) walk(f, next, deep + 1);
      };
      for (const f of r.from(k, pin)) walk(f, { n: 1, sure: true, crowd: '' }, 0);
      if (out.length) { all.push(out); lamps = Math.max(lamps, Math.min(4, shadows)); }
    }
  }
  return { all, lamps };
}
const callsOf = (l: readonly Thing[]): number => { const seen = new Set<string>(); let n = 0; for (const x of l) { const k = x.why ? x.name : `${x.form} ${x.material} ${x.shadow}`; if (!seen.has(k)) { seen.add(k); n += x.pieces; } } return n; };
const round = (n: number): string => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : n >= 1000 ? `${Math.round(n / 1000)},000` : String(n));
const called = (x: Thing): string => (x.file ? `the model ${quote(x.file.replace(/^assets\//i, ''), 80)}` : `a ${LIBRARY[`artlux/${x.kind}@1`]?.name ?? x.kind}`);

/** One line of numbers; behind it the largest reason and what to do, only when something is high. Empty: no 3D. `brief`: only what is high. */
/** What a page that drew it has counted. Its numbers come from a page that runs code of the piece: only what is a number is said. */
export function drawnLine(d: Drawn | undefined): string[] {
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  return d && ok(d.calls) && ok(d.triangles) ? [`COUNTED up to a second before the end: ${plural(Math.round(d.calls), 'drawing')}, ${round(d.triangles)} triangles${ok(d.bytes) && d.bytes ? `, ${cardText(d.bytes)} on the graphics card` : ''}. All renderers and shadows together, without what the page of the table draws itself.`] : [];
}
export function costLines(p: Project, weights: Record<string, Weight>, brief = false): string[] {
  const { all, lamps } = things(p, weights); if (!all.length) return [];
  // The largest one: several renderers are often places that are seen one after the other.
  const sums = all.map(l => ({ l, calls: callsOf(l), triangles: l.reduce((n, x) => n + x.triangles, 0) })), top = sums.reduce((a, b) => (b.calls > a.calls ? b : a)), full = sums.reduce((a, b) => (b.triangles > a.triangles ? b : a)), out: string[] = [];
  const sure = full.l.every(x => x.sure), shade = lamps ? `, and once more for each of the ${plural(lamps, 'lamp')} with Shadow` : '';
  // Of the same shape, and still each by itself.
  const alike = new Map<string, Thing[]>(); for (const x of new Map(all.flat().map(y => [y.name, y])).values()) { const k = `${x.path} ${x.form}`; alike.set(k, [...alike.get(k) ?? [], x]); }
  const worst = [...alike.values()].map(l => ({ l, calls: callsOf(l) })).filter(x => x.l.length >= HIGH.alike && x.calls >= HIGH.alike).sort((a, b) => b.calls - a.calls)[0];
  if (worst) {
    const { l, calls } = worst, x = l[0]!, mats = new Set(l.map(y => y.material)).size, how = x.why === 'moves' ? 'The model moves by itself, so each node is a drawing. One node with a list on its Transform is one, but then all its copies move in step'
      : x.why === 'clear' ? 'They are clear (Opacity below 1), and such things are never joined. One node with lists on its Transform is one drawing'
        : `${mats > 1 ? 'They have different materials. ' : ''}Use ONE node instead: lists on its transform-3d${mats > 1 ? ', and the colours as a list on the Colour of one material' : ''}; or copy-to-points. That is ${plural(x.pieces, 'drawing')}`;
    // A group that one edit can join. Asked of the first ones only: each question tries all others.
    let joins: { y: Thing; n: number } | null = null; if (x.why !== 'moves') for (const y of l.slice(0, 3)) { const n = joinable(p, y.path, y.id).length; if (n >= HIGH.alike) { joins = { y, n }; break; } }
    out.push(`MANY SINGLE NODES: ${l.length} nodes show ${called(x)} (${some(l.map(y => y.name), 3)}): ${calls} drawings. ${joins ? `One edit makes one node of ${joins.n} of them, each copy with its own place, size and colour as it is now: {"do":"makeOne"${joins.y.path === 'root' ? '' : `,"graph":${JSON.stringify(joins.y.path)}`},"nodes":[${JSON.stringify(joins.y.id)}],"name":"<what they are>"}. ` : ''}${how}. More: find "scene many copies".`);
  }
  if (full.triangles > HIGH.triangles) { const x = full.l.reduce((a, b) => (b.triangles > a.triangles ? b : a)); out.push(`MANY TRIANGLES: most are ${called(x)}, ${x.name}: ${round(x.triangles / x.copies)} each, ${round(x.copies)} ${x.copies === 1 ? 'copy' : 'copies'}. ${x.file ? 'Only the author can save a lighter model; you can show fewer copies' : 'Take fewer copies, or a lower Detail'}.`); }
  if (!worst && top.calls > HIGH.calls) out.push('MANY DRAWINGS: things of the same shape and the same material are drawn together, so share materials, and take one node with lists for many copies.');
  return brief ? out : [`3D, counted from the nodes, not measured: about ${plural(top.calls, 'drawing')} in one image${shade}; ${full.triangles ? `${sure ? 'about' : 'at least'} ${round(full.triangles)} triangles` : 'the triangles are not known'}.`, ...out];
}
