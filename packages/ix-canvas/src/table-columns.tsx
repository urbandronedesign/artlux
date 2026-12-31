// The columns of a sheet, at its TableFile: each one is ticked to become an output. They come from the file, so nobody has to type a name.
import { useContext, useEffect, useState } from 'react';
import { readColumns, sameName, TABLE_FILE } from '@artlux/ix-contracts';
import type { GraphNode, GraphPath, Id } from '@artlux/ix-contracts';
import { useApi } from './api.ts';
import { Look } from './fields.tsx';
import { ContentContext } from './library-page.tsx';
import { tickColumn } from './table-lines.ts';

export function TableColumns({ path, id, node }: { path: GraphPath; id: Id; node: GraphNode }) {
  const api = useApi(), look = useContext(Look), side = useContext(ContentContext), file = node.use === TABLE_FILE && typeof node.set?.File === 'string' ? node.set.File : '', [lines, setLines] = useState<readonly string[]>([]);
  useEffect(() => {
    if (!side || !file) { setLines([]); return; }
    let on = true; const ask = () => { side.list().then(r => { if (on) setLines(r.items.find(i => i.file === file)?.table?.columns ?? []); }, () => { if (on) setLines([]); }); };
    ask(); const off = side.onChange(ask); return () => { on = false; off(); };
  }, [side, file]);
  if (!lines.length) return null;
  const has = new Set(readColumns(node.set?.Columns).columns.map(c => sameName(c.column)));
  return <><h4>Columns of the table</h4><div className="uses names">{lines.map(l => { const c = readColumns(l).columns[0]!, on = has.has(sameName(c.column)); return <button key={l} aria-pressed={on} disabled={look} title={on ? 'Takes this output away' : `Makes an output of it: ${c.kind}`} onClick={() => api.send([{ do: 'setSetting', graph: path, id, name: 'Columns', value: tickColumn(node.set?.Columns, l) }])}>{c.column}</button>; })}</div></>;
}
