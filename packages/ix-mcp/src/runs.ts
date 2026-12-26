// The runs of a ForEach or Repeat, by the name an author gives them: root/fish[12]/damper is that node in run 12. The first run is 0, as its pin Index says.
import type { PlayOut, Project, Value, Visit } from '@artlux/ix-contracts';
import { isLane, lanesIn, valuesAt } from '@artlux/ix-graph';
import { graphAt, regionOf } from '@artlux/ix-project';
import { nodeNames } from './say.ts';
import { only, refuse, quote } from './text.ts';

const AT = /^(.*?)(?:\[(\d{1,7})\])?$/s;
/** Null: this place is in no frame. `runs`: those that have it now, `label` says which. */
export function inFrames(p: Project, v: Visit, values: PlayOut['values'], at: string): { runs: { label: string; values: Record<string, Value> }[]; sent: boolean } | null {
  const [first, ...rest] = at.split('/'), [, path0 = '', pick0] = AT.exec(first!)!, graph0 = graphAt(p, path0); if (!graph0 || !rest.length) return null;
  const lanes = lanesIn(values), deep = !!regionOf(p, path0); if (!deep && rest.length < 2) return null;
  let path = path0, graph = graph0, runs: { run: number; label: string }[] = [...Object.values(v.runs).filter(r => r.part === path).map(r => ({ run: r.id, label: path })), ...(path === 'root' && !Object.values(v.runs).some(r => r.part === 'root') ? [{ run: 0, label: 'root' }] : []),
    ...[...lanes?.lanes.values() ?? []].filter(l => isLane(l.id) && l.ix.path === path && (pick0 === undefined || l.index === Number(pick0))).map(l => ({ run: l.id, label: `${path}[${l.index}]` }))];
  for (const [i, seg] of rest.entries()) {
    const [, want = '', pick] = AT.exec(seg)!, node = only(want, nodeNames(p, graph)); if (node === undefined) return null;
    if (i === rest.length - 1) { if (pick !== undefined) return refuse(`${quote(at)}: the number goes behind a ForEach or Repeat, and a node in it follows: "${path}/${node}[${pick}]/<node>".`); return { runs: runs.flatMap(r => { const x = valuesAt(values as never, `${r.run}/${node}`); return x ? [{ label: `${r.label}/${node}`, values: x as Record<string, Value> }] : []; }), sent: !!lanes }; }
    const use = graph.nodes[node]!.use, inside = regionOf(p, use) && graphAt(p, use); if (!inside) return null;
    runs = runs.flatMap(r => (lanes?.frames.get(`${r.run}/${node}`) ?? []).flatMap(id => { const l = lanes!.lanes.get(id); return l && (pick === undefined || l.index === Number(pick)) ? [{ run: id, label: `${r.label}/${node}[${l.index}]` }] : []; }));
    path = use; graph = inside;
  }
  return null;
}
/** Is this a node in a frame, before anything runs? */
export const framePlace = (p: Project, at: string): boolean => inFrames(p, { runs: {} } as unknown as Visit, {}, at) !== null;
/** Of many runs: what each number is at least and at most. */
export function spans(all: Record<string, Value>[], name: string): string {
  const l = all.map(x => x[name]).filter((x): x is number => typeof x === 'number'); if (l.length < 2 || l.length < all.length) return '';
  const lo = l.reduce((a, b) => Math.min(a, b)), hi = l.reduce((a, b) => Math.max(a, b)), n = (x: number) => String(Math.round(x * 1000) / 1000); return lo === hi ? ' in all' : `, from ${n(lo)} to ${n(hi)}`;
}
