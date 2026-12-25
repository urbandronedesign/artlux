// The help patches as the canvas really draws them: nothing on anything, and no wire behind a node, or it seems to come out of that node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graphs } from '@artlux/ix-project';
import { HELP, LESSONS } from '@artlux/ix-help';
import { layout, socket } from '../../packages/ix-canvas/src/geometry.ts';

test('help: boxes apart, wires in sight', () => {
  const bad: string[] = [];
  for (const h of [...Object.values(HELP), ...LESSONS]) for (const { path, graph } of graphs(h.project)) {
    const b = layout(h.project, path, graph), all = [...b.values()], say = (what: string) => bad.push(`${h.title}, ${path}: ${what}`);
    all.forEach((a, i) => { for (const c of all.slice(i + 1)) if (a.x < c.x + c.w + 8 && c.x < a.x + a.w + 8 && a.y < c.y + c.h + 8 && c.y < a.y + a.h + 8) say(`${a.id} and ${c.id} touch`); });
    // Spread out, it cannot be read at once. The words above are not counted.
    const l = all.filter(x => graph.nodes[x.id]!.use !== 'artlux/note@1'), high = Math.max(...l.map(x => x.y + x.h)) - Math.min(...l.map(x => x.y)), wide = Math.max(...l.map(x => x.x + x.w)) - Math.min(...l.map(x => x.x));
    // The page of the help is about as high as it is wide: a wide patch is made smaller anyway, and may be higher too.
    if (high > Math.max(510, wide * 0.75)) say(`${high} px high`);
    for (const w of graph.wires) {
      const p = socket(b.get(w.from[0]), 'out', w.from[1]), q = socket(b.get(w.to[0]), 'in', w.to[1]);
      if (!p || !q) { say(`${w.from.join('.')} > ${w.to.join('.')} has no socket`); continue; }
      if (q[0] < p[0]) continue;   // one that goes back passes below, on purpose
      const d = Math.max(36, (q[0] - p[0]) * 0.45), behind = new Set<string>();
      for (let t = 0.01; t < 1; t += 0.01) { const u = 1 - t, x = u ** 3 * p[0] + 3 * u * u * t * (p[0] + d) + 3 * u * t * t * (q[0] - d) + t ** 3 * q[0], y = (u ** 3 + 3 * u * u * t) * p[1] + (3 * u * t * t + t ** 3) * q[1]; for (const o of all) if (o.id !== w.from[0] && o.id !== w.to[0] && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) behind.add(o.id); }
      if (behind.size) say(`${w.from.join('.')} > ${w.to.join('.')} runs behind ${[...behind].join(', ')}`);
    }
  }
  assert.deepEqual(bad, []);
});
