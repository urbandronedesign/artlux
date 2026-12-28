// Things that may stand on the table and are no pucks: a stone, a cup, a model. A list in the inspector of the table, and the same one thing below the settings of the node that looks for it.
import { useState } from 'react';
import { badThing, MAX_THING, MIN_THING, NEW_THING, TABLE_OBJECT } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Id, Project, TableThing } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { useApi } from './api.ts';
import type { CanvasApi } from './api.ts';
import { Act, Num, Txt, Cross } from './fields.tsx';
import { freshId, freshName, nodeName, own } from './model.ts';

export const objectsOf = (p: Project): [Id, TableThing][] => Object.entries(p.room.objects ?? {}).sort(([a, x], [b, y]) => x.name.localeCompare(y.name) || (a < b ? -1 : 1));
export function newObject(p: Project): { id: Id; edit: Edit } {
  const all = p.room.objects ?? {}, id = freshId(all, 'object');
  return { id, edit: { do: 'setObject', id, object: { name: freshName(Object.values(all).map(o => o.name), 'Object'), width: NEW_THING, depth: NEW_THING } } };
}
export const objectUsers = (p: Project, id: Id) => graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([node, n]) => (n.use === TABLE_OBJECT && n.set?.Object === id ? [{ path, node, name: nodeName(p, n, node) }] : [])));
export const objectOptions = (p: Project): [string, string][] => [['+', '+ new object…'], ...objectsOf(p).map(([id, o]): [string, string] => [id, o.name])];
/** `+`: a new one, and the node names it. */
export function chooseObject(api: CanvasApi, p: Project, path: string, id: Id, to: string): void {
  const n = to === '+' ? newObject(p) : null;
  api.send([...(n ? [n.edit] : []), { do: 'setSetting', graph: path, id, name: 'Object', value: n?.id ?? to }]);
}
export const objectOfNode = (p: Project, node: GraphNode): Id | undefined => (node.use === TABLE_OBJECT && typeof node.set?.Object === 'string' && own(p.room.objects, node.set.Object) ? node.set.Object : undefined);

/** Its name and its size, seen from above. */
export function ObjectPanel({ project, id }: { project: Project; id: Id }) {
  const api = useApi(), o = own(project.room.objects, id);
  if (!o) return null;
  const put = (object: TableThing, merge?: string) => { const bad = badThing(object); if (bad) api.say(bad); else api.send([{ do: 'setObject', id, object }], merge); }, whole = (v: number) => Math.min(MAX_THING, Math.max(MIN_THING, Math.round(v)));
  return <><div className="row"><span className="k">Name</span><Txt label="Name of the object" value={o.name} onDone={name => name && put({ ...o, name })} /></div>
    <div className="row"><span className="k" title="Seen from above: from left to right, and from its front to its back">Size, mm</span><span className="size"><Num whole label="Width" value={o.width} min={MIN_THING} max={MAX_THING} onChange={(v, g) => put({ ...o, width: whole(v) }, g)} />×<Num whole label="Depth" value={o.depth} min={MIN_THING} max={MAX_THING} onChange={(v, g) => put({ ...o, depth: whole(v) }, g)} /></span></div></>;
}
export function ObjectsList({ project }: { project: Project }) {
  const api = useApi(), [at, setAt] = useState<Id | null>(null), all = objectsOf(project);
  return <div className="objects"><h4>Objects</h4>
    {!all.length && <p className="mute">Things on the table that are no pucks.</p>}
    {all.map(([id, o]) => { const by = objectUsers(project, id); return <section key={id} data-object={id}><div className="line"><button type="button" className="one" aria-expanded={at === id} onClick={() => setAt(at === id ? null : id)}><i aria-hidden>{at === id ? '▾' : '▸'}</i><b>{o.name}</b><span className="mute">{o.width} × {o.depth}</span></button>{!by.length && <Cross title={`Remove ${o.name}`} onClick={() => api.send([{ do: 'removeObject', id }])} />}</div>
      {at === id && <><ObjectPanel project={project} id={id} /><div className="row"><span className="k">Canvas</span>{by.length ? by.slice(0, 6).map(s => <button key={s.path + s.node} className="chip" title="Show it on the canvas" onClick={() => api.show(s.path, s.node)}>{s.name}</button>) : <span className="mute">not used yet</span>}</div></>}</section>; })}
    <p className="buttons"><Act title="A stone, a cup, a model: anything that the node TableObject shall find" onClick={() => { const n = newObject(project); if (api.send([n.edit])) setAt(n.id); }}>+ Object</Act></p></div>;
}
