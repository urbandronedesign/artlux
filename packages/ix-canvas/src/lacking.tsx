// What still lacks, in one line at the bottom of the first page. Nothing lacks: no line. A click goes there.
import { memo, useContext, useDeferredValue, useMemo, useState } from 'react';
import type { Project } from '@artlux/ix-contracts';
import { lacking } from '@artlux/ix-project';
import { useApi } from './api.ts';
import { BlocksContext } from './library.tsx';

export const Lacking = memo(function Lacking({ project }: { project: Project }) {
  const api = useApi(), side = useContext(BlocksContext), late = useDeferredValue(project), list = useMemo(() => (side ? lacking(late, api.pins) : []), [late, side, api]), [all, setAll] = useState(false);
  if (!list.length) return null;
  // As many as one reads at a glance; the others with a click.
  const shown = all ? list : list.slice(0, 3);
  return <div className={`lacking ${all ? 'all' : ''}`} role="group" aria-label="Things to do"><b>{list.length === 1 ? '1 thing to do' : `${list.length} things to do`}</b>
    {shown.map(l => <button key={`${l.node} ${l.state ?? ''} ${l.pin ?? ''} ${l.text}`} title={l.text} onClick={() => api.show(l.graph, l.node, l.state !== undefined ? { state: l.state } : undefined)}>{l.text}</button>)}
    {list.length > 3 && <button className="rest" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'less' : `${list.length - 3} more`}</button>}</div>;
});
