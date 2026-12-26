// The node Channel, checked: is its channel there, may it write, and does another one write into the same channel all the time?
import type { Graph, GraphNode, Id, Problem, Project } from '@artlux/ix-contracts';
import { CHANNEL_NODE } from '@artlux/ix-contracts';
import { get, sorted } from './core.ts';

const into = (g: Graph, id: Id, pin: string): boolean => g.wires.some(w => w.to[0] === id && w.to[1] === pin);
/** With nothing on Value and Write it only reads. */
export const writesChannel = (g: Graph, id: Id, n: GraphNode): boolean => n.use === CHANNEL_NODE && (into(g, id, 'Value') || into(g, id, 'Write') || 'channel' in (get(n.in, 'Value') ?? {}));

type Say = (level: Problem['level'], text: string, at: Partial<Problem>) => void;
/** `inPuck`: this graph is a puck UI, or a block that is used in one. */
export function checkChannelNodes(p: Project, path: string, g: Graph, inPuck: boolean, title: (id: Id) => string, say: Say): void {
  const always = new Map<string, Id>();
  for (const id of sorted(g.nodes)) {
    const n = g.nodes[id]!; if (n.use !== CHANNEL_NODE) continue;
    const q = `"${title(id)}"`, where = { part: path, node: id }, channel = get(n.set, 'Channel');
    if (typeof channel !== 'string' || !channel) { say('warning', `${q} has no channel yet: choose one in the Inspector`, where); continue; }
    const c = get(p.channels, channel), at = { ...where, channel };
    if (!c) { say('error', `${q} names a channel that is not there ("${channel}")`, where); continue; }
    if (c.of === 'puck' && !inPuck) say('error', `${q}: each puck has its own value of "${c.name}", so this node must stand in a puck UI`, at);
    if (!writesChannel(g, id, n)) continue;
    if (c.write === 'logic') say('warning', `${q} writes nothing: only the logic may change "${c.name}"`, at);
    // One that writes only at an event may share a channel. Two blocks may too: often only one of them plays.
    if (into(g, id, 'Write')) continue;
    const other = always.get(channel);
    if (other === undefined) always.set(channel, id); else say('warning', `"${title(other)}" and ${q} both write into "${c.name}": the last change wins. Wire an event into Write of one of them`, at);
  }
}
