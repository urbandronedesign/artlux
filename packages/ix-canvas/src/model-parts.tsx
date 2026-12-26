// The names of the parts of a model or of a drawing, where one needs them: at its ModelFile or SVGFile, and at the ModelParts that it is wired to. They come from the file, so nobody has to open Blender to look.
import { useContext, useEffect, useState } from 'react';
import type { GraphNode, GraphPath, Id, Project } from '@artlux/ix-contracts';
import { graphAt } from './model.ts';
import { DRAWING, FILE, modelFile, PARTS, withLines } from './names.ts';
import { useApi } from './api.ts';
import { toClipboard } from './clipboard.ts';
import { Bt, Look } from './fields.tsx';
import { ContentContext } from './library-page.tsx';

export function ModelNames({ project, path, id, node }: { project: Project; path: GraphPath; id: Id; node: GraphNode }) {
  const api = useApi(), look = useContext(Look), side = useContext(ContentContext), file = node.use === FILE || node.use === PARTS ? modelFile(project, path, id) : node.use === DRAWING && typeof node.set?.File === 'string' ? node.set.File : '', [names, setNames] = useState<readonly string[]>([]);
  useEffect(() => {
    if (!side || !file) { setNames([]); return; }
    let on = true; const ask = () => { side.list().then(r => { if (on) setNames(r.items.find(i => i.file === file)?.parts ?? []); }, () => { if (on) setNames([]); }); };
    ask(); const off = side.onChange(ask); return () => { on = false; off(); };
  }, [side, file]);
  if (!names.length) return null;
  const now = node.in?.Words, words = now && 'value' in now && typeof now.value === 'string' ? now.value : '', full = withLines(words, names), wired = graphAt(project, path)?.wires.some(w => w.to[0] === id && w.to[1] === 'Words');
  // Of a drawing one part is shown at a time, so a click is enough. The same again: all of it.
  const shown = node.in?.['Part Name'], one = shown && 'value' in shown ? shown.value : '', set = node.use === DRAWING && !look && !graphAt(project, path)?.wires.some(w => w.to[0] === id && w.to[1] === 'Part Name');
  return <><h4>Parts of the {node.use === DRAWING ? 'drawing' : 'model'}</h4>
    <div className="uses names">{names.map(n => set ? <button key={n} aria-pressed={n === one} title={n === one ? 'Shows all of it again' : 'Shows only this part'} onClick={() => api.send([{ do: 'setInput', graph: path, id, name: 'Part Name', input: { value: n === one ? '' : n } }])}>{n}</button> : <button key={n} title="Copies the name" onClick={() => void toClipboard(n).then(ok => api.say(ok ? `"${n}" is copied.` : 'This window may not copy.'))}>{n}</button>)}</div>
    {node.use === PARTS && !look && !wired && full !== words && <p className="buttons"><Bt title="Adds the names that have no line in Words yet" onClick={() => api.send([{ do: 'setInput', graph: path, id, name: 'Words', input: { value: full } }])}>Write a line for each</Bt></p>}</>;
}
