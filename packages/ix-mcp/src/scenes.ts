// makeScene and bringProject: several scenes in one project, each one block that a state plays. ix-project does the work; here is what a model writes, what it hears, and where the other project comes from.
import { bringProject, makeScene } from '@artlux/ix-project';
import type { Project } from '@artlux/ix-contracts';
import type { Host } from './host.ts';
import { among, id as word, only, plural, quote, sentence, some } from './text.ts';

type Loose = Record<string, any>;
type No = (t: string) => never;
/** The other project as the host has read it. In place of its name in the edit: only code of ours can make one, never a text of a model. */
export class Other {
  readonly name: string; readonly project: Project; /** What each of its files is called here. */ readonly names: Readonly<Record<string, string>>; readonly missing: readonly string[];
  constructor(name: string, project: Project, names: Readonly<Record<string, string>>, missing: readonly string[]) { this.name = name; this.project = project; this.names = names; this.missing = missing; }
  toJSON() { return this.name; }
}
export const MAKE_SCENE = '{"do":"makeScene","name":"House"}', BRING = '{"do":"bringProject","project":"Garden","name":"Garden"}';
export const SCENES_TEXT = `Several scenes in one project: each is ONE block, played by a state of the Automata "scenes". Only the scene that plays runs and is drawn.
${MAKE_SCENE} makes one scene of all that stands in root, with "nodes": [ids] of only these. The screens, the table, the strips and the puck UIs stay in root. The puck UIs are there only while this scene plays ("during"). What stands in root beside a scene is always there, so make a scene of it before the second one comes.
${BRING} brings another project in as one scene. "project" is the name of a folder that lies beside the folder of this project. With "block": "pond" only this one block of it comes. "play": false: no state plays it, "play": "logic": this Automata does. Its patches, puck UIs, channels and files come along. A name that is taken gets a new one, and every use of it follows. A file that is here already, with the same content, is not copied. The table, the screens and the pucks stay those of this project. The other project stays as it is. The answer says what got another name and what is NOT WIRED.
Then add the arrows between the states, with a soft change: {"do":"addArrow","machine":{"node":"scenes"},"arrow":{"id":"next","from":"house","to":"garden","when":{"word":"next"},"fade":800}}. Views of ONE place, such as a map and a close look, are no scenes: one camera flies there without a cut. More: find "several scenes", "one camera three views".`;
const NOT_HERE = 'bringProject works only where the folders of the projects can be read: in the app ArtLux Interactive, with a project that was saved. Nothing was changed.';

/** Reads the projects that the edits name. Before anything is tried: the edits themselves cannot wait for a disk. */
export async function withOthers(edits: unknown[], host: Host, refuse: No): Promise<unknown[]> {
  const read = new Map<string, Other>(), out: unknown[] = [];
  for (const [i, e] of edits.entries()) {
    const x = e as Loose | null; if (x?.do !== 'bringProject' || x.project instanceof Other) { out.push(e); continue; }
    const at = `Edit ${i + 1} (bringProject): `; if (!host.others || !host.other) return refuse(NOT_HERE);
    const l = await host.others(), said = String(x.project ?? x.from ?? ''), name = l.includes(said) ? said : only(said, l.map(id => ({ id, name: id }))); if (name === undefined) return refuse(`${at}${said ? `no project ${quote(said, 60)} lies beside this one. ` : 'say which "project". '}${l.length ? `There is: ${some(l.map(x => quote(x, 60)), 20)}.` : 'None does: the author puts its folder there first.'} Nothing was changed.`);
    let o = read.get(name); if (!o) { const r = await host.other(name); if (!r.ok) return refuse(`${at}${r.reason}. Nothing was changed.`); read.set(name, o = new Other(name, r.project, r.names, r.missing)); }
    const { from: _, ...rest } = x; out.push({ ...rest, project: o });
  }
  return out;
}
/** What came in from another project: nobody wrote it by hand, so the limit for a call does not count it. */
export const CAME = new WeakSet<object>();
const came = (l: Loose[]): Loose[] => { for (const e of l) CAME.add(e); return l; };
export function sceneEdits(now: Project, x: Loose, no: No): { edits: Loose[]; said: string } {
  const name = typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : undefined, arrows = (logic: string, state: string, alone: boolean) => `The state ${word(state)} of the Automata ${word(logic)} plays it.${alone ? '' : ' No arrow leads to it yet: add one to it and one from it, with "fade" for a soft change.'}`;
  if (x.do === 'makeScene') {
    const all = Object.entries(now.root.nodes).map(([id, n]) => ({ id, name: n.name })), nodes = x.nodes === undefined ? undefined : ([x.nodes].flat() as unknown[]).map(n => only(String(n).replace(/^root[/.]/, ''), all) ?? no(among('node', String(n), all)));
    if (!name) no(`say its "name", such as ${MAKE_SCENE}.`);
    const r = makeScene(now, name!, nodes, undefined, typeof x.id === 'string' && /^[A-Za-z][\w-]*$/.test(x.id) ? x.id : undefined); if ('reason' in r) return no(`${sentence(now, r.reason, 400)}.`);
    return { edits: came(r.edits as Loose[]), said: `Scene ${quote(name!, 60)}: the block ${word(r.node)}. ${arrows(r.logic, r.state, !now.root.nodes[r.logic])}${r.notes.map(n => ` ${n}`).join('')}` };
  }
  const o = x.project as Other; if (!(o instanceof Other)) return no(NOT_HERE);
  const autos = Object.keys(now.root.nodes).filter(k => now.root.nodes[k]!.machine), play = x.play === false || x.play === null ? null : typeof x.play === 'string' ? { graph: 'root' as const, node: only(x.play.replace(/^root\//, ''), autos.map(id => ({ id, name: now.root.nodes[id]!.name }))) ?? no(among('Automata', x.play, autos.map(id => ({ id, name: now.root.nodes[id]!.name })))) } : undefined;
  const of = Object.entries(o.project.blocks).map(([id, b]) => ({ id, name: b.name })), only1 = x.block === undefined ? undefined : only(String(x.block).replace(/^block:/, ''), of) ?? no(among('block of that project', String(x.block), of));
  const r = bringProject(now, o.project, { ...(name && { name }), ...(only1 !== undefined && { only: only1 }), ...(play !== undefined && { play }), files: new Map(Object.entries(o.names)) }); if ('reason' in r) return no(`${sentence(o.project, r.reason, 400)}.`);
  const busy = r.notes.filter(n => /Make a scene of that first/.test(n)); if (busy.length) no(`${busy.slice(0, 3).join(' ')} Such as ${MAKE_SCENE}, in the same list, before bringProject.`);
  const other = r.files.filter(f => o.names[f] !== undefined && o.names[f] !== f), gone = r.files.filter(f => o.missing.includes(f)), codes = other.filter(f => namesInCode(o.project, f));
  // A device that connects to us waits on a port: that one is opened by the author, so here it comes without.
  const edits = r.edits.map(e => (e.do === 'setDevice' && e.device.kind === 'websocket' && e.device.way === 'in' ? { ...e, device: { kind: 'websocket' as const, name: e.device.name, way: 'out' as const, url: '' } } : e)), devices = edits.flatMap(e => (e.do === 'setDevice' ? [e.device.name] : []));
  return { edits: came(edits as Loose[]), said: [`${only1 === undefined ? `The project ${quote(o.name, 60)}` : `The block ${quote(only1, 60)} of ${quote(o.name, 60)}`} is the block ${word(r.node)} here.${r.logic === undefined ? ' No state plays it.' : ` ${arrows(r.logic, r.state!, !now.root.nodes[r.logic])}`}${r.pucks.length ? ` Its puck UIs, there only while it plays: ${r.pucks.map(word).join(', ')}.` : ''}`,
    r.renamed.length || other.length ? `OTHER NAMES, because these were taken: ${some([...r.renamed, ...other.map(f => `file ${quote(f, 120)} is ${quote(o.names[f]!, 120)} here`)], 20)}. Every use of them follows. Tell the author.` : 'Nothing had to get another name.',
    ...(codes.length ? [`The code of a node still names ${some(codes.map(f => quote(f, 120)), 5)}: write that code again with the new name.`] : []),
    ...(r.files.length ? [`${plural(r.files.length, 'file')} belong to it; those that are not here yet are copied when it is done.`] : []), ...(gone.length ? [`MISSING in that project too: ${some(gone.map(f => quote(f, 120)), 8)}.`] : []), ...(devices.length ? [`DEVICES WITHOUT AN ADDRESS: ${some(devices.map(d => quote(d, 60)), 8)}. The author writes it, with the button Devices on the page Outputs.`] : []), ...r.notes].join('\n') };
}
const namesInCode = (p: Project, file: string): boolean => [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(b => b.graph)].some(g => Object.values(g.nodes).some(n => typeof n.set?.Code === 'string' && n.set.Code.includes(file)));
