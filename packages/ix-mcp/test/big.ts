// The test project n times over: everything twice named, one logic with n times the states.
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Project } from '@artlux/ix-contracts';

export function big(n: number): Project {
  const p = autumn(), one = autumn(), logic = p.root.nodes.logic!.machine!, m = one.root.nodes.logic!.machine!;
  for (let k = 1; k < n; k++) {
    const to = (id: string) => `${id}${k}`, shift = k * 1000;
    for (const [id, b] of Object.entries(one.blocks)) p.blocks[to(id)] = { ...structuredClone(b), id: to(id), name: `${b.name} ${k}` };
    for (const [id, c] of Object.entries(one.channels)) p.channels[to(id)] = { ...c, name: `${c.name}${k}` };
    for (const [id, o] of Object.entries(one.room.outputs)) if (o.kind === 'screen') p.room.outputs[to(id)] = { ...o, name: `${o.name} ${k}` };
    for (const [id, x] of Object.entries(one.root.nodes)) {
      if (['puck', 'logic', 'table', 'strip', 'switch'].includes(id)) continue;
      p.root.nodes[to(id)] = { ...structuredClone(x), at: [x.at[0], x.at[1] + shift], use: x.use.startsWith('block:') ? to(x.use) : x.use, ...(x.set?.Output && { set: { Output: to(x.set.Output as string) } }) };
    }
    for (const w of one.root.wires) if (['dunes', 'sea', 'forest'].includes(w.from[0])) p.root.wires.push({ from: [to(w.from[0]), w.from[1]], to: [to(w.to[0]), w.to[1]] });
    for (const [id, s] of Object.entries(m.states)) logic.states[to(id)] = { ...s, name: `${s.name} ${k}`, at: [s.at[0], s.at[1] + k * 400], play: to(s.play!) };
    for (const a of m.arrows) logic.arrows.push({ ...structuredClone(a), id: to(a.id), from: to(a.from), to: to(a.to) });
    // From one round into the next, so that every state can be reached.
    logic.arrows.push({ id: `next${k}`, from: k === 1 ? 'rest' : `rest${k - 1}`, to: `rest${k}`, when: { after: 60000 } });
  }
  return p;
}
