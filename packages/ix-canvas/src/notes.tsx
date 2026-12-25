// What a pasted scene could not do, line by line. It stays until it is closed: one repairs with it, or gives it back to the assistant.
import { useEffect, useState } from 'react';
import { useApi, useStore } from './api.ts';
import { toClipboard } from './clipboard.ts';
import { Bt } from './fields.tsx';

export function Notes() {
  const api = useApi(), n = useStore(api.now, x => x.notes ?? null), [said, setSaid] = useState(''), close = () => api.now.set({ notes: null });
  useEffect(() => { setSaid(''); }, [n]);
  if (!n) return null;
  return <section className="notes" aria-label="Notes on what was pasted" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
    <header><b>{n.title}</b><span className="sp" /><Bt title="These lines, for the assistant" onClick={() => void toClipboard(n.lines.map(l => `- ${l}`).join('\n')).then(ok => setSaid(ok ? 'Copied' : 'Not copied'))}>{said || 'Copy'}</Bt><button className="x" title="Close (Esc)" aria-label="Close the notes" onClick={close}>✕</button></header>
    <ul>{n.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></section>;
}
