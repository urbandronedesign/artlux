// The sketches of a project: a picture to build from. They stand apart from the content, for no screen ever shows one.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import type { ContentSide, Done, Reference, Work } from '@artlux/ix-contracts';
import { base, Sign, TRASH } from './parts.tsx';

export type Sketches = NonNullable<ContentSide['sketches']>;
/** `run`: one thing after the other, with its progress and its faults in the page. */
export function SketchBar({ of, readOnly, busy, run }: { of: Sketches; readOnly: boolean; busy: boolean; run: (what: string, f: (w: Work) => Promise<Done<object>>) => void }) {
  const [list, setList] = useState<{ is: Reference; url: string | null }[]>([]), [over, setOver] = useState(false), alive = useRef(true), urls = useRef(new Map<string, string>());
  const load = useCallback(async () => {
    const all = await of.list().catch(() => []), next = await Promise.all(all.map(async is => { const k = `${is.size} ${is.file}`; if (!urls.current.has(k)) { const b = await of.read(is.file).catch(() => null); /* Read after the bar was closed: nobody would ever free it. Two readings at once: one address. */ if (b && alive.current && !urls.current.has(k)) urls.current.set(k, URL.createObjectURL(new Blob([b as BlobPart], { type: /\.svg$/i.test(is.file) ? 'image/svg+xml' : '' }))); } return { is, url: urls.current.get(k) ?? null }; }));
    if (alive.current) setList(next);
  }, [of]);
  useEffect(() => { alive.current = true; void load(); const again = () => void load(); addEventListener('focus', again); const all = urls.current; return () => { alive.current = false; removeEventListener('focus', again); for (const u of all.values()) URL.revokeObjectURL(u); all.clear(); }; }, [load]);
  const bring = (from: File[] | null) => run('Copying', async w => { const r = await of.bring(from, w); await load(); return r; });
  const files = (e: DragEvent) => !readOnly && !busy && e.dataTransfer.types.includes('Files');
  if (readOnly && !list.length) return null;
  return <div className={`f-sketches${over ? ' f-drop' : ''}`} role="group" aria-label="Sketches"
    onDragOver={e => { e.preventDefault(); e.stopPropagation(); const ok = files(e); e.dataTransfer.dropEffect = ok ? 'copy' : 'none'; setOver(ok); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); e.stopPropagation(); const ok = files(e); setOver(false); if (ok && e.dataTransfer.files.length) bring([...e.dataTransfer.files]); }}>
    <span title="An assistant builds from them. No screen ever shows them.">Sketches</span>
    <ul>{list.map(({ is, url }) => <li key={is.file} title={base(is.file)}>{url ? <img src={url} alt={base(is.file)} /> : <span>{base(is.file)}</span>}{!readOnly && <button type="button" disabled={busy} aria-label={`Remove ${base(is.file)}`} title={`To the ${TRASH}`} onClick={() => run('Removing', async () => { const r = await of.remove([is.file]); await load(); return r; })}><Sign of="close" /></button>}</li>)}</ul>
    {!readOnly && <button type="button" className="f-bt" disabled={busy} title="A picture or an SVG drawing that an assistant builds from. It is copied into the project" onClick={() => bring(null)}>Add a sketch…</button>}
  </div>;
}
