// Shapes and lands (shelf SDF): what is wired rightly and still does not do what was meant. No error, and no picture says why. Hints only, each with the edit that helps where there is one.
import { ERODE, LAND_NODE, LIBRARY, SDF_THING, WORLD, WORLD_POINT } from '@artlux/ix-contracts';
import type { Graph, GraphNode, Project } from '@artlux/ix-contracts';
import { graphs, nodeName } from '@artlux/ix-project';
import { id, quote, some } from './text.ts';

/** More than one SDFThing draws (ix-draw src/sdf/list.ts). */
const MOST = 256;
/** What runs without a stop. A number that jumps, such as that of a Counter, may well choose another land. */
const RUNS = /^artlux\/(lfo|stopwatch|damper|map-range|sine|wanderer|puck|dial|arc-slider)@/, SHAPE = /^artlux\/sdf-(sphere|box|cylinder|capsule|cone|torus|plane|shape)@/, SPREAD = /^artlux\/(linear|random|circular)-spread@/;
const from = (g: Graph, to: string, pin: string): string[] => g.wires.filter(w => w.to[0] === to && w.to[1] === pin && g.nodes[w.from[0]]).map(w => w.from[0]);
const literal = (n: GraphNode, pin: string): unknown => (n.in?.[pin] as { value?: unknown } | undefined)?.value;

/** How long the list is that a node gives, as far as it can be read without running the piece: never more than it really is. */
function long(g: Graph, node: string, seen: ReadonlySet<string> = new Set()): number {
  const n = g.nodes[node]; if (!n || seen.has(node)) return 1;
  if (SPREAD.test(n.use)) { const c = from(g, node, 'Count').length ? 1 : literal(n, 'Count') ?? LIBRARY[n.use]!.in.find(p => p.name === 'Count')!.value; return typeof c === 'number' ? Math.max(1, Math.round(c)) : 1; }
  // Another node may join, filter or pick: only those are read whose lists go through one by one.
  if (!SHAPE.test(n.use) && !/^artlux\/(transform-3d|sdf-transform|map-range|multiply|add)@/.test(n.use)) return 1;
  const on = new Set([...seen, node]);
  return Math.max(1, ...Object.keys(n.in ?? {}).map(k => literal(n, k)).filter(Array.isArray).map(v => v.length), ...g.wires.filter(w => w.to[0] === node && w.to[1] !== 'SDF').map(w => long(g, w.from[0], on)));
}
/** How many shapes the SDF of a node is made of. Repeat, Ring and Mirror count theirs once. */
function shapes(g: Graph, node: string, seen: ReadonlySet<string> = new Set()): number {
  const n = g.nodes[node]; if (!n?.use.startsWith('artlux/sdf-') || seen.has(node)) return 0;
  if (SHAPE.test(n.use)) return long(g, node);
  const on = new Set([...seen, node]), all = g.wires.filter(w => w.to[0] === node && /^(SDFs?|Cutters)$/.test(w.to[1])).reduce((k, w) => k + shapes(g, w.from[0], on), 0);
  return n.use === 'artlux/sdf-transform@1' ? all * long(g, node) : all;
}
/** All that stands before a node on the wire `land`, nearest first. */
function before(g: Graph, node: string): string[] { const l: string[] = []; for (let at = from(g, node, 'Land')[0]; at && !l.includes(at); at = from(g, at, 'Land')[0]) l.push(at); return l; }

export function sdfHints(p: Project): Map<string, string> {
  const l = new Map<string, string>();
  for (const { path, graph: g } of graphs(p)) {
    const say = (k: string) => `${quote(nodeName(p, g.nodes[k]!, k), 60)} (${path}/${id(k)})`, edit = (e: object) => { const { do: verb, ...rest } = e as { do: string }; return JSON.stringify({ do: verb, ...(path !== 'root' && { graph: path }), ...rest }); };
    const free = (k: string) => { let s = k; for (let i = 2; g.nodes[s]; i++) s = `${k}_${i}`; return s; };
    for (const [k, n] of Object.entries(g.nodes)) {
      if (n.use === SDF_THING) {
        const into = g.wires.filter(w => w.to[0] === k && w.to[1] === 'SDFs' && g.nodes[w.from[0]]), melt = free('melt');
        if (into.length > 1) l.set(`apart ${path}/${k}`, `${into.length} shapes go straight into ${say(k)}: they do not melt into each other. Right if each stands alone. To let them melt: ${[...into.map(w => edit({ do: 'disconnect', from: w.from.join('.'), to: w.to.join('.') })), edit({ do: 'addNode', id: melt, use: 'artlux/sdf-melt@1' }), ...into.map(w => edit({ do: 'connect', from: w.from.join('.'), to: `${melt}.SDFs` })), edit({ do: 'connect', from: `${melt}.SDF`, to: `${k}.SDFs` })].slice(0, 12).join(', ')}.`);
        const count = into.reduce((a, w) => a + shapes(g, w.from[0]), 0);
        if (count > MOST) l.set(`shapes ${path}/${k}`, `${say(k)} gets ${count} shapes and shows only ${MOST}. Rows and circles of one shape: artlux/sdf-repeat or artlux/sdf-ring, which count it once. Else fewer, or several SDFThings.`);
        for (const m of from(g, k, 'Material')) {
          const a = g.nodes[m]!, pictures = g.wires.filter(w => w.to[0] === m && LIBRARY[a.use]?.in.some(x => x.name === w.to[1] && x.kind === 'picture')).map(w => quote(w.to[1], 40));
          if (/^artlux\/(glass|shader)-material@/.test(a.use) || pictures.length) l.set(`skin ${path}/${k}`, `${say(k)} takes only the colour, Roughness, Metalness and Glow of a PBRMaterial: ${pictures.length ? `the ${some(pictures, 4)} of ${say(m)} ${pictures.length > 1 ? 'are' : 'is'}` : `${say(m)} is`} left out. A rough skin comes from artlux/sdf-displace or artlux/sdf-ripples before it.`);
        }
      }
      if (n.use === LAND_NODE || n.use === ERODE) for (const w of g.wires) if (w.to[0] === k && ['Kind', 'Seed', 'Valleys'].includes(w.to[1]) && RUNS.test(g.nodes[w.from[0]]?.use ?? '')) l.set(`anew ${path}/${k} ${w.to[1]}`, `${quote(w.to[1], 40)} of ${say(k)} is another land with each new number, and that land is counted anew: ${say(w.from[0])} changes it all the time, so it never gets finished. What may change in every image: Size and Height of Land, Strength of Erode, all of Biomes.`);
      if (n.use === 'artlux/transform-3d@1' && g.wires.some(w => w.from[0] === k && w.to[1] === 'Transform' && g.nodes[w.to[0]]?.use.startsWith('artlux/sdf-') && g.nodes[w.to[0]]!.use !== SDF_THING)) {
        const axes = ['Scale X', 'Scale Y', 'Scale Z'], given = axes.filter(a => literal(n, a) !== undefined || from(g, k, a).length), one = given[0]; if (one && given.length < 3) {
          const w = g.wires.find(x => x.to[0] === k && x.to[1] === one); l.set(`even ${path}/${k}`, `An SDF shape has one size for all three directions, and ${say(k)} has only ${some(given.map(a => quote(a, 40)), 3)}: the middle of the three is taken. ${axes.filter(a => !given.includes(a)).map(a => edit(w ? { do: 'connect', from: w.from.join('.'), to: `${k}.${a}` } : { do: 'setInput', id: k, name: a, input: literal(n, one) })).join(', ')}. Longer in one direction only: artlux/sdf-stretch.`);
        }
      }
      // Biomes only covers the ground. After an Erode the ground is another one.
      if (n.use === WORLD_POINT) {
        const mine = from(g, k, 'Land')[0] ?? null;
        for (const [x, y] of Object.entries(g.nodes)) if (y.use === WORLD) { const chain = before(g, x), at = mine ? chain.indexOf(mine) : -1, later = chain.slice(0, Math.max(0, at)).filter(z => g.nodes[z]!.use === ERODE); if (later.length) l.set(`ground ${path}/${k}`, `${say(k)} measures the land before ${say(later[0]!)}, and ${say(x)} shows the one after it: things float or sink. ${edit({ do: 'connect', from: `${chain[0]}.Land`, to: `${k}.Land` })}`); }
      }
      if (n.use === 'artlux/sea-3d@1' && literal(n, 'Wave Height') === undefined && literal(n, 'Scale') === undefined && !['Wave Height', 'Scale'].some(x => from(g, k, x).length) && g.wires.some(w => w.from[0] === k && g.wires.some(o => o.to.join() === w.to.join() && g.nodes[o.from[0]]?.use === WORLD)))
        l.set(`water ${path}/${k}`, `${say(k)} has the waves of an aquarium: beside a World they are as high as houses. ${[['Wave Height', 4], ['Scale', 120], ['Clear', 40]].map(([name, input]) => edit({ do: 'setInput', id: k, name, input })).join(', ')}.`);
    }
  }
  return l;
}
