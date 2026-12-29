// A proposal in a few lines that a beginner can read: what comes, what goes, and what follows what. The whole of it is one click away on the canvas.
import type { Arrow, Cond, Machine, Project } from '@artlux/ix-contracts';
import { SAYS } from '../preload/chat-says.ts';
import type { Says } from '../preload/chat-says.ts';
import type { Mark } from '@artlux/ix-canvas';
import { plain } from '@artlux/ix-mcp/border';
import { graphAt, nodeName } from '@artlux/ix-project';

const name = (s: string) => plain(s, 40);
function cond(p: Project, c: Cond, t: Says['tell']): string { const l = 'all' in c ? c.all : c.any, x = l[0]; return x ? `${name(p.channels[x.channel]?.name ?? x.channel)} ${t[x.op]} ${plain(String(x.value), 20)}${l.length > 1 ? ' …' : ''}` : t.always; }
function when(p: Project, a: Arrow, m: Machine, t: Says['tell']): string { const w = a.when; return 'word' in w ? `${t.on} "${name(w.word)}"` : 'after' in w ? `${t.after} ${w.after / 1000} s` : 'value' in w ? `${t.when} ${cond(p, w.value, t)}` : `${t.when} ${name(m.states[a.from]?.name ?? t.it)} ${t.ended}`; }

/** `first`: what must not hide (new code, cut wires, the room). At most `max` lines; the last one says how many more there are. */
export function tellLines(was: Project, is: Project, marks: readonly Mark[], first: readonly string[], max = 3, says: Says = SAYS.en): string[] {
  const out: string[] = [], add = (s: string) => { if (!out.includes(s)) out.push(s); }, played = new Set<string>();
  const machineOf = (p: Project, path: string, node: string, state?: string, arrow?: string): Machine | null => { const find = (m: Machine | undefined): Machine | null => (!m ? null : (state !== undefined && m.states[state]) || (arrow !== undefined && m.arrows.some(a => a.id === arrow)) ? m : Object.values(m.states).reduce<Machine | null>((r, s) => r ?? find(s.inside), null)); return find(graphAt(p, path)?.nodes[node]?.machine); };
  for (const m of marks) {
    if ('channel' in m && m.channel !== undefined) { add(`${Object.hasOwn(was.channels, m.channel) ? '~' : '+'} ${says.tell.value} ${name(is.channels[m.channel]!.name)}`); continue; }
    if (!('node' in m) || m.node === undefined) continue;
    const path = m.part ?? 'root', old = graphAt(was, path);
    // The inside of a block that is new says nothing more than the block.
    if (!old) continue;
    if (m.state !== undefined) { const s = machineOf(is, path, m.node, m.state)?.states[m.state]; if (!s) continue; if (s.play) played.add(`${path}/${s.play}`); add(`${machineOf(was, path, m.node, m.state) ? '~' : '+'} ${name(s.name)}`); }
    else if (m.arrow !== undefined) { const g = machineOf(is, path, m.node, undefined, m.arrow), a = g?.arrows.find(x => x.id === m.arrow); if (g && a) add(`${machineOf(was, path, m.node, undefined, m.arrow) ? '~' : '+'} ${name(g.states[a.from]?.name ?? a.from)} → ${name(g.states[a.to]?.name ?? a.to)}, ${when(is, a, g, says.tell)}`); }
  }
  for (const m of marks) if ('node' in m && m.node !== undefined && m.state === undefined && m.arrow === undefined) {
    const path = m.part ?? 'root', old = graphAt(was, path), n = graphAt(is, path)?.nodes[m.node];
    if (!old || !n || played.has(`${path}/${m.node}`)) continue;
    // An Automata whose states are named above is not named once more.
    if (n.machine && marks.some(x => 'node' in x && x.node === m.node && x.part === m.part && (x.state !== undefined || x.arrow !== undefined))) continue;
    add(`${Object.hasOwn(old.nodes, m.node) ? '~' : '+'} ${name(nodeName(is, n, m.node))}`);
  }
  for (const path of ['root', ...Object.keys(was.blocks).map(b => `block:${b}`), ...Object.keys(was.pucks).map(b => `puck:${b}`)]) { const a = graphAt(was, path), b = graphAt(is, path); if (a !== b) for (const [id, n] of Object.entries(a?.nodes ?? {})) if (!b || !Object.hasOwn(b.nodes, id)) add(`− ${name(nodeName(was, n, id))}`); }
  const all = [...first, ...out];
  return all.length > max ? [...all.slice(0, max - 1), says.more(all.length - max + 1)] : all;
}
